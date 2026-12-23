// 人声轨单独处理：node scripts/voice-proc.mjs <项目> [--target -13] [--ratio 4] [--thresh -26] [--asset v1]
//   --from <文件> [--offset 秒] --plain：直接用用户给的音频（比如剪映里调好导出的 mp3）当人声轨，不做任何处理，只对齐 + 转码
//   --dji [--target -17]：大疆领夹麦对标链路（EQ 补厚度、压冲 + 轻压缩，链路在 voice-presets.mjs；单个文件用 voice-file.mjs）
//   --loud [--target -9]：广播级链路：
//     高通 → 齿音抑制（先压 s / 嘶，不然压缩后刺耳）→ 慢压缩拉平句子（2.5:1）→ 快压缩压最响音节（4:1）→ dynaudnorm 把轻句子逐渐抬起 → 抬到目标响度 → 真峰值限幅 -1 dBTP
// 从外录原始 WAV（24-bit，动态最完整）按对齐偏移做一条和代理同步的人声轨 media/<id>.voice.m4a：
//   高通 80Hz（去桌子 / 手的低频）→ 压缩器（只压最响的音节，让人声变"密"）→ 两遍 loudnorm 抬到目标响度（线性增益，峰值 ≤ -1.5 dBTP）
// 写进 project.assets[id].voice；预览和导出的口播声音都改用它（Main.jsx ClipView），听到的和导出的一样。
// 为什么不直接加增益：prepare 做的 loudnorm 已经把人声抬到峰值上限（-1.5 dBTP），再乘增益只能靠限幅器削峰，会"爆"。
// 剪映的「响度统一 / 人声美化」做的就是压缩 + 归一这一套。
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {readProject, resolveProject} from './lib.mjs';
import {DJI_CHAIN, DJI_TARGET} from './voice-presets.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const dir = resolveProject(args[0]);
const id = opt('--asset', 'v1');
const dji = args.includes('--dji');
const TARGET = Number(opt('--target', dji ? DJI_TARGET : -13));
const RATIO = Number(opt('--ratio', 4));
const THRESH = Number(opt('--thresh', -26));
const project = readProject(dir);
const a = project.assets[id];
if (!a) throw new Error(`没有素材 ${id}`);
const fromFile = opt('--from', null);
const plain = args.includes('--plain');
const loud = args.includes('--loud');
// --dry：麦离嘴远的录音（比如大疆放桌上）压缩后房间混响会被抬起来听着「回荡」：压缩前先用扩展器把字与字之间的尾音压下去，
// dynaudnorm 的最大增益也压低（它会把安静的尾音抬起来）
const dry = args.includes('--dry');
// --light [--target -16]：保持原生质感：只高通 + 一道 3:1 轻压缩（只碰最响的音节）+ 抬到目标 + 限幅兜底
const light = args.includes('--light');
// --gain：只加增益（峰值抬到 -1.5 dBTP），不压缩，原生质感
const gainOnly = args.includes('--gain');
// --track <轨id> --label <名字>：存成一条独立人声轨 media/voice/<轨id>.m4a（带波形图），登记到 project.voiceTracks，
// 工作台时间线上一条一行，可静音 / 独听；不写 assets.<id>.voice
const trackId = opt('--track', null);
const label = opt('--label', trackId);
const src = fromFile ? path.resolve(fromFile) : path.resolve(dir, a.audio?.source ?? a.proxy);
const offset = Number(opt('--offset', a.audio?.offset ?? 0));
const {drift, span} = fromFile ? {drift: 0, span: 0} : a.audio;
const vdur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.resolve(dir, a.proxy)], {encoding: 'utf8'}).trim().replace(/,+$/, '');
const out = trackId ? `media/voice/${trackId}.m4a` : `media/${id}.voice.m4a`;
fs.mkdirSync(path.join(dir, 'media/voice'), {recursive: true});
const abs = path.join(dir, out);
const tmp = abs.replace(/\.m4a$/, '.tmp.m4a');
// 对齐：视频时间 = 音频时间 + offset → 音频前面补 offset 秒静音（用 adelay 而不是 itsoffset，容器里 start_time 保持 0，播放器不会各自理解）
const align = [offset > 0 ? `adelay=${Math.round(offset * 1000)}:all=1` : null, offset < 0 ? `atrim=start=${-offset}` : null, Math.abs(drift) > 0.015 && span > 0 ? `atempo=${(1 / (1 + drift / span)).toFixed(6)}` : null].filter(Boolean);
const chain = plain || gainOnly
  ? [...align]
  : dji
    ? [...align, ...DJI_CHAIN]
  : light
    ? [...align, 'highpass=f=80', 'acompressor=threshold=-30dB:ratio=3:attack=10:release=200:knee=6']
    : loud
    ? [...align, 'highpass=f=80', ...(dry ? ['agate=threshold=0.02:ratio=2.5:attack=2:release=90:knee=6:detection=rms'] : []), 'deesser=i=0.5:m=0.5:f=0.5', 'acompressor=threshold=-28dB:ratio=2.5:attack=15:release=250:knee=6', 'acompressor=threshold=-18dB:ratio=4:attack=2:release=80:knee=3', dry ? 'dynaudnorm=f=300:g=21:p=0.9:m=3:s=15' : 'dynaudnorm=f=200:g=15:p=0.9:m=8:s=10', 'acompressor=threshold=-10dB:ratio=8:attack=0.3:release=40:knee=2']
    : [...align, 'highpass=f=80', `acompressor=threshold=${THRESH}dB:ratio=${RATIO}:attack=4:release=150:knee=4`];
const LIMIT = loud ? '0.8913' : '0.8414'; // -1 dBTP / -1.5 dBTP
// 第一遍：量压缩后的响度 → 算要抬多少 dB；第二遍：固定增益 + 限幅器兜住最响的几个峰（压缩过的人声再限 3~5 dB 听不出来）
let af;
if (plain) {
  console.log(`step 人声轨：直接用 ${path.basename(src)}（偏移 ${offset}s，不处理）`);
  af = [...chain, 'aresample=48000'].join(',');
} else if (gainOnly) {
  const pk = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${src}" -t ${vdur} -af "${[...chain, 'ebur128=peak=true'].join(',')}" -f null - 2>&1 | grep -E "Peak:" | tail -1`], {encoding: 'utf8'});
  const tp = Number(pk.match(/-?[\d.]+/)[0]);
  const g = -1.5 - tp;
  console.log(`step 人声轨：只加增益 ${g.toFixed(1)} dB（峰值 ${tp} → -1.5 dBTP，不压缩）`);
  af = [...chain, `volume=${g.toFixed(2)}dB`, 'aresample=48000'].join(',');
} else {
console.log(dji ? `step 人声轨：大疆对标链路（EQ + 3:1 轻压缩）→ ${TARGET} LUFS（第一遍测量）` : light ? `step 人声轨：轻处理（高通 + 3:1 轻压缩）→ ${TARGET} LUFS（第一遍测量）` : loud ? `step 人声轨：广播级链路 → ${TARGET} LUFS（第一遍测量）` : `step 人声轨：压缩 ${RATIO}:1 @ ${THRESH} dB → ${TARGET} LUFS（第一遍测量）`);
const measure = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${src}" -t ${vdur} -af "${[...chain, 'loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json'].join(',')}" -f null - 2>&1`], {encoding: 'utf8'});
const m = JSON.parse(measure.slice(measure.lastIndexOf('{'), measure.lastIndexOf('}') + 1));
const gain = TARGET - Number(m.input_i);
console.log(`step 压缩后 ${m.input_i} LUFS · 峰值 ${m.input_tp} dBTP → 抬 ${gain.toFixed(1)} dB，峰值限到 -1.5 dBTP（最响处限 ${Math.max(0, Number(m.input_tp) + gain + 1.5).toFixed(1)} dB）`);
af = [...chain, `volume=${gain.toFixed(2)}dB`, loud ? `alimiter=limit=${LIMIT}:attack=1:release=25:asc=1:level=false` : `alimiter=limit=${LIMIT}:attack=5:release=120:level=false`, 'aresample=48000'].join(',');
}
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-t', vdur, '-af', af, '-ac', '2', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp]);
fs.renameSync(tmp, abs);
const check = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${abs}" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\\s+I:|Peak:" | tail -2`], {encoding: 'utf8'});
console.log(`step 结果 ${check.replace(/\s+/g, ' ').trim()}`);
const params = plain ? {from: path.basename(src), offset} : gainOnly ? {mode: 'gain'} : dji ? {mode: 'dji', target: TARGET} : light ? {mode: 'light', target: TARGET} : loud ? {mode: dry ? 'loud+dry' : 'loud', target: TARGET} : {target: TARGET, ratio: RATIO, thresh: THRESH};
const saved = readProject(dir);
if (trackId) {
  // 波形图（时间线上显示）
  const wave = out.replace(/\.m4a$/, '.wave.png');
  const n = Math.ceil(Number(vdur));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', abs, '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=${n * 40}x80:colors=#e9c46a:scale=sqrt`, '-frames:v', '1', path.join(dir, wave)]);
  saved.voiceTracks ??= [];
  const prev = saved.voiceTracks.find((t) => t.id === trackId);
  const entry = {id: trackId, asset: id, file: out, wave, label, duration: Number(vdur), params, muted: prev ? prev.muted : saved.voiceTracks.length > 0};
  if (prev) Object.assign(prev, entry);
  else saved.voiceTracks.push(entry);
} else {
  saved.assets[id].voice = out;
  saved.assets[id].voiceParams = params;
}
saved.voiceGain = 1;
fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(saved, null, 2) + '\n');
console.log(`output ${abs}`);
