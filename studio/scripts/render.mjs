// 导出成片：node scripts/render.mjs <项目>  → <项目>/exports/<名称>-<时间>.mp4
// 只导出一段：node scripts/render.mjs <项目> --from 4.4 --to 9.4  → 用户文件夹里的 <名称>_片段_4.4-9.4.mp4（不动完整成片）
import {renderMedia, selectComposition} from '@remotion/renderer';
import {execFile, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {DEFAULT_RES, EXPORT, resOf} from './export-settings.mjs';
import {attachExportSources, bundleFor, deliverDir, localStamp, prodDir, readProject, resolveProject} from './lib.mjs';
import {mixAudio} from './audio-mix.mjs';
import {renderVideoCached} from './video-cache.mjs';
import os from 'node:os';

const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? Number(args[i + 1]) : null;
};
const [from, to] = [opt('--from'), opt('--to')];
// --res 4k | 2k | 1080p（工作台导出面板里选；不写就用 project.exportRes，再没有就是默认）
const resArg = args.includes('--res') ? args[args.indexOf('--res') + 1] : null;
// 试编码参数用（不改设置文件）：--sw（软件 x264，crf + preset）/ --hw（VideoToolbox）· --preset fast · --crf 18 · --concurrency 10 · --gl angle（Chrome 用显卡画）· --suffix x264（文件名后缀，几版放一起对比）
const str = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const HW = args.includes('--sw') ? false : args.includes('--hw') ? true : EXPORT.hw;
const PRESET = str('--preset') ?? EXPORT.x264Preset;
const CRF = opt('--crf') ?? EXPORT.crf;
const CONC = opt('--concurrency') ?? EXPORT.concurrency ?? null;
const GL = str('--gl') ?? EXPORT.gl ?? null;
const suffix = str('--suffix') ? `_${str('--suffix')}` : '';
const noDeliver = args.includes('--no-deliver'); // 测速用：只留在 exports/，不往用户文件夹复制
// 分块并行：--chunks K 把整条片子切成 K 段，K 个独立进程（各自的浏览器 + 编码器）同时渲，渲完无损拼接；
// 单个 Remotion 进程再多开页也只能用到一半 CPU，多进程才能把机器压满。
// 子进程：--child --serve-url <打包目录> --frames a-b --out <分块文件>（只渲画面，不做响度 / 交付）
const CHUNKS = opt('--chunks') ?? EXPORT.chunks ?? 1;
const isChild = args.includes('--child');
const serveUrlArg = str('--serve-url');
const outArg = str('--out');
const framesArg = str('--frames');

// ---- 残留进程：导出被强杀时，Remotion 起的 chrome-headless-shell 会变成孤儿一直占 CPU
// 。每次导出开始先清掉没有父进程的那些，
// 收到停止信号时把自己起的子进程一起带走；顺手删掉 6 小时前的临时打包目录。
const REMOTION_BIN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../.remotion');
const psList = () => execFileSync('ps', ['-axo', 'pid=,ppid=,command='], {encoding: 'utf8'}).split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map((m) => ({pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3]}));
const descendants = (root) => {
  const ps = psList();
  const out = [];
  const walk = (p) => ps.filter((x) => x.ppid === p).forEach((x) => (out.push(x.pid), walk(x.pid)));
  walk(root);
  return out;
};
if (!isChild) {
  try {
    const orphans = psList().filter((x) => x.ppid === 1 && x.cmd.includes(REMOTION_BIN) && x.cmd.includes('chrome-headless-shell'));
    for (const x of orphans) try { process.kill(x.pid, 'SIGKILL'); } catch {}
    if (orphans.length) console.log(`step 清掉 ${orphans.length} 个上次导出残留的浏览器进程`);
    const tmp = os.tmpdir();
    for (const d of fs.readdirSync(tmp)) if (d.startsWith('remotion-webpack-bundle-')) { const f = path.join(tmp, d); try { if (Date.now() - fs.statSync(f).mtimeMs > 6 * 3600e3) fs.rmSync(f, {recursive: true, force: true}); } catch {} }
  } catch {}
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(sig, () => {
      for (const pid of descendants(process.pid).reverse()) try { process.kill(pid, 'SIGKILL'); } catch {}
      process.exit(130);
    });
}
// proxyPicture 在 RES 定好之后再算（见下面）
// 找瓶颈用的开关：--chrome-mode chrome-for-testing（带 GPU 的 Chrome）· --offthread（导出也用 OffthreadVideo，一个解码器供所有页）· --no-blur（关掉模糊滤镜看它占多少）
const CHROME = str('--chrome-mode') ?? EXPORT.chromeMode ?? null;
const OFFTHREAD = args.includes('--offthread') || EXPORT.offthread === true;
const NOBLUR = args.includes('--no-blur');
const clip = from !== null || to !== null;
const dir = resolveProject(args[0]);
const project = readProject(dir);
const resKey = resArg ?? project.exportRes ?? DEFAULT_RES;
// --phone-out <文件>：手机观看用的流畅版（540×960、低码率、带混好的声音），工作台的手机观看页自动调用；不写进度条、不交付到用户文件夹
const phoneOut = str('--phone-out');
const RES = phoneOut ? {label: '手机', scale: 0.5, bitrate: '3M'} : resOf(resKey);
const proxyPicture = !!phoneOut || args.includes('--proxy-picture') || (EXPORT.proxyFor1080 && RES.scale === 1 && !args.includes('--full-source'));
console.log(`step 导出 ${RES.label}（${Math.round(project.meta.width * RES.scale)}×${Math.round(project.meta.height * RES.scale)}）· ${HW ? `硬件编码 ${RES.bitrate}` : `x264 ${PRESET} crf ${CRF}`}${CONC ? ` · 并行 ${CONC}` : ''}${GL ? ` · gl ${GL}` : ''}${CHROME ? ` · ${CHROME}` : ''}${OFFTHREAD ? ' · offthread' : ''}${NOBLUR ? ' · 无模糊' : ''}`);
const outDir = path.join(dir, 'exports');
fs.mkdirSync(outDir, {recursive: true});
// 进度文件 exports/.progress.json：工作台看着它显示进度条（从命令行启动的导出也能看到），每 0.5 秒最多写一次
if (!isChild && !phoneOut) {
  const pf = path.join(outDir, '.progress.json');
  const st = {id: 'render', status: 'running', progress: 0, step: '', warnings: [], startedAt: Date.now(), pid: process.pid, res: RES.label};
  let last = 0;
  const flush = (force) => {
    if (!force && Date.now() - last < 500) return;
    last = Date.now();
    try {
      fs.writeFileSync(pf + '.tmp', JSON.stringify(st));
      fs.renameSync(pf + '.tmp', pf);
    } catch {}
  };
  const log = console.log;
  console.log = (...a) => {
    const line = a.join(' ');
    const m = line.match(/^progress ([\d.]+)/);
    if (m) st.progress = Number(m[1]);
    else if (line.startsWith('step ')) st.step = line.slice(5);
    else if (line.startsWith('warn ')) st.warnings.push(line.slice(5));
    else if (line.startsWith('output ')) st.output = line.slice(7);
    flush(!m);
    log(...a);
  };
  const end = (status, err) => {
    st.status = status;
    if (status === 'done') st.progress = 1;
    if (err) st.log = String(err?.stack ?? err).slice(-2000);
    st.endedAt = Date.now();
    flush(true);
  };
  process.on('exit', (code) => st.status === 'running' && end(code === 0 ? 'done' : 'error'));
  process.on('uncaughtException', (e) => (end('error', e), log(e), process.exit(1)));
  process.on('unhandledRejection', (e) => (end('error', e), log(e), process.exit(1)));
  flush(true);
}
const tag = clip ? `_片段_${from ?? 0}-${to ?? 'end'}` : '';
// 非默认分辨率的成片文件名带 _4K / _2K，默认（1080p）不带，几个分辨率可以同时留着对比
const resTag = `_${RES.label}` + suffix; // 文件名一律带分辨率
const output = phoneOut ? phoneOut.replace(/\.mp4$/, '') + '.render.mp4' : path.join(outDir, `${project.meta.name}${tag}${resTag}-${localStamp()}.mp4`);

// --stems：剪映分轨包→ prod/<名称>_分轨/：
//   画面_无声_<分辨率>.mp4 · 人声_<每条人声轨>.wav · 原声.wav· 音乐音效.wav
//   全部从 0 秒开始、和成片同长，剪映里拖到时间线 0 对齐
const STEMS = args.includes('--stems') && !isChild;
if (proxyPicture) console.log('step 画面用 1080p 代理');
else attachExportSources(dir, project); // 画面用原视频，找不到才用 1080p 代理
if (!isChild) console.log('step 打包');
const serveUrl = serveUrlArg ?? (await bundleFor(dir));
project.exportScale = RES.scale; // 给 Vid.jsx：解码的帧不用比导出尺寸大
// --track <人声轨id>：导出时只开这一条人声轨（project.voiceTracks，其他静音），不改项目文件
const trackPick = str('--track');
if (trackPick && project.voiceTracks?.length) {
  if (!project.voiceTracks.some((t) => t.id === trackPick)) throw new Error(`没有人声轨 ${trackPick}`);
  project.voiceTracks.forEach((t) => (t.muted = t.id !== trackPick));
  console.log(`step 人声轨：${project.voiceTracks.find((t) => t.id === trackPick).label}`);
}
// --voice <素材id>：人声换成另一条同时录的录音（assets.<id>.syncTo = {asset, offset}：这条时间 = 那条时间 + offset），画面和其他都不动
const voiceSwap = str('--voice');
if (voiceSwap) {
  const va = project.assets[voiceSwap];
  if (!va) throw new Error(`没有素材 ${voiceSwap}`);
  const off = va.syncTo?.offset ?? 0;
  let n = 0;
  for (const c of project.clips) {
    if (!c.voice || (va.syncTo && c.voice.asset !== va.syncTo.asset && c.voice.asset !== voiceSwap)) continue;
    c.voice = {asset: voiceSwap, in: c.voice.in + off, out: c.voice.out + off};
    n++;
  }
  console.log(`step 人声换成 ${va.name ?? voiceSwap}（${n} 段，偏移 ${off}s）`);
}
if (OFFTHREAD) project.exportOffthread = true;
if (NOBLUR) project.exportNoBlur = true;
const inputProps = {project};
const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
// 要渲的帧范围（含首尾）
const f0 = framesArg ? Number(framesArg.split('-')[0]) : clip ? Math.round((from ?? 0) * composition.fps) : 0;
const f1 = framesArg ? Number(framesArg.split('-')[1]) : clip ? Math.min(composition.durationInFrames, Math.round((to ?? Infinity) * composition.fps)) - 1 : composition.durationInFrames - 1;
const nFrames = f1 - f0 + 1;
const encOpts = {
  codec: EXPORT.codec,
  scale: RES.scale,
  pixelFormat: EXPORT.pixFmt,
  // 硬件编码（macOS VideoToolbox）：快，但不认 crf，用固定高码率；软件编码走 crf
  ...(HW ? {hardwareAcceleration: 'if-possible', videoBitrate: RES.bitrate} : {crf: CRF, x264Preset: PRESET}),
  ...(CONC ? {concurrency: CONC} : {}),
  ...(GL ? {chromiumOptions: {gl: GL}} : {}),
  ...(CHROME ? {chromeMode: CHROME} : {}),
};
const t0 = Date.now();
if (STEMS) {
  const deliver = deliverDir(dir);
  const pack = path.join(!noDeliver && deliver && fs.existsSync(deliver) ? prodDir(dir) : outDir, `${project.meta.name}_分轨`);
  fs.mkdirSync(pack, {recursive: true});
  const wav = async (label, patch) => {
    const file = path.join(pack, `${label}.wav`);
    console.log(`step 分轨：${label}`);
    // ffmpeg 直接按剪辑表混（audio-mix.mjs），几秒钟；以前是让浏览器把整条时间线跑一遍，一条 5~20 分钟
    const p = {...project, ...patch};
    const t1 = Date.now();
    const r = mixAudio(dir, p, {stem: patch.renderStem, out: file});
    if (clip) {
      const tmp = file.replace(/\.wav$/, '.clip.wav');
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(f0 / composition.fps), '-t', String(nFrames / composition.fps), '-i', file, '-c:a', 'pcm_s24le', tmp]);
      fs.renameSync(tmp, file);
    }
    console.log(`step ${label}：${r.events} 段，${((Date.now() - t1) / 1000).toFixed(1)} 秒`);
    console.log(`output ${file}`);
  };
  // --voice-only：只补一条人声 wav（比如用户后来又要 iPhone 那条），原声 / 音乐音效 / 画面不重做
  const voiceOnly = args.includes('--voice-only');
  // --stem voice|orig|bed|video：只出这一种
  const only = str('--stem');
  // --track <轨id> 时只出这一条人声（每条 wav 要渲几分钟，用户一般只要正在用的那条）
  for (const t of (project.voiceTracks ?? []).filter((x) => (!only || only === 'voice') && (!trackPick || x.id === trackPick))) await wav(`人声_${t.label.replace(/[\s·]+/g, '')}`, {renderStem: 'voice', voiceTracks: project.voiceTracks.map((x) => ({...x, muted: x.id !== t.id}))});
  if (!project.voiceTracks?.length && (!only || only === 'voice')) await wav('人声', {renderStem: 'voice'});
  if (!voiceOnly && (!only || only === 'orig') && project.clips.some((c) => project.assets[c.asset]?.kind !== 'video' && !c.voice)) await wav('原声', {renderStem: 'orig'});
  if (!voiceOnly && (!only || only === 'bed')) await wav('音乐音效', {renderStem: 'bed'});
  // 无声画面默认不做；要的话加 --with-video
  if ((args.includes('--with-video') && !voiceOnly && !only) || only === 'video') {
    console.log(`step 画面（无声）`);
    const vid = path.join(pack, `画面_无声_${RES.label}.mp4`);
    if (clip) await renderMedia({composition, serveUrl, ...encOpts, outputLocation: vid, inputProps, muted: true, frameRange: [f0, f1], onProgress: ({progress}) => console.log(`progress ${progress.toFixed(3)}`)});
    else await renderVideoCached({dir, project, composition, serveUrl, encOpts, inputProps, out: vid, cacheTag: RES.label});
    console.log(`output ${vid}`);
  }
  console.log(`step 分轨包完成：${pack}（${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
  process.exit(0);
}
let audioFile = null; // 分块模式：声音单独渲一遍（wav），最后和拼好的画面合在一起
if (isChild) {
  // 子进程：只渲自己那一段画面
  await renderMedia({composition, serveUrl, ...encOpts, outputLocation: outArg, inputProps, frameRange: [f0, f1], muted: true, onProgress: ({progress}) => console.log(`progress ${progress.toFixed(3)}`)});
  console.log(`step 子进程 ${f0}-${f1} 渲染耗时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
  process.exit(0);
} else if (CHUNKS > 1) {
  const K = Math.min(CHUNKS, Math.max(1, Math.floor(nFrames / 60)));
  const perChild = CONC ?? 2;
  console.log(`step 渲染（${K} 个进程并行，每个 ${perChild} 页）`);
  const tmpDir = path.join(outDir, '.chunks');
  fs.rmSync(tmpDir, {recursive: true, force: true});
  fs.mkdirSync(tmpDir, {recursive: true});
  const ranges = [];
  for (let i = 0; i < K; i++) ranges.push([f0 + Math.floor((nFrames * i) / K), f0 + Math.floor((nFrames * (i + 1)) / K) - 1]);
  const prog = ranges.map(() => 0);
  let lastP = -1;
  const report = () => {
    const p = ranges.reduce((a, [x, y], i) => a + prog[i] * (y - x + 1), 0) / nFrames;
    if (Math.abs(p - lastP) >= 0.005) {
      lastP = p;
      console.log(`progress ${p.toFixed(3)}`);
    }
  };
  // 子进程继承本次的参数（分辨率、编码、画面来源…），去掉分块相关的
  const passArgs = args.slice(1).filter((a, i, arr) => !['--chunks', '--concurrency', '--suffix'].includes(a) && !['--chunks', '--concurrency', '--suffix'].includes(arr[i - 1]) && a !== '--no-deliver');
  const children = ranges.map(
    ([a, b], i) =>
      new Promise((resolve, reject) => {
        const out = path.join(tmpDir, `chunk${String(i).padStart(2, '0')}.mp4`);
        const child = execFile('node', [process.argv[1], dir, ...passArgs, '--child', '--serve-url', serveUrl, '--frames', `${a}-${b}`, '--out', out, '--concurrency', String(perChild)], {maxBuffer: 1 << 26}, (err) => (err ? reject(new Error(`分块 ${i} 失败：${err.message}`)) : resolve(out)));
        child.stdout.on('data', (buf) => {
          for (const m of String(buf).matchAll(/progress ([\d.]+)/g)) prog[i] = Number(m[1]);
          report();
        });
        child.stderr.on('data', (buf) => process.stderr.write(buf));
      }),
  );
  // 声音：整条一起渲成 wav（不出画面，很快），和分块同时进行
  audioFile = path.join(tmpDir, 'audio.wav');
  const audio = Promise.resolve(mixAudio(dir, project, {out: audioFile}));
  const parts = await Promise.all(children);
  await audio;
  // 无损拼接（同一套编码参数，直接拷贝码流）
  const list = path.join(tmpDir, 'list.txt');
  fs.writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-an', output]);
  console.log(`step 渲染耗时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒 · ${(nFrames / ((Date.now() - t0) / 1000)).toFixed(1)} fps（${K} 进程）`);
} else {
  console.log('step 渲染');
  if (clip) await renderMedia({composition, serveUrl, ...encOpts, outputLocation: output, inputProps, frameRange: [f0, f1], onProgress: ({progress}) => console.log(`progress ${progress.toFixed(3)}`)});
  else {
    // 画面按块缓存（video-cache.mjs），声音用 ffmpeg 按剪辑表混（audio-mix.mjs），浏览器只管画面
    await renderVideoCached({dir, project, composition, serveUrl, encOpts, inputProps, out: output, cacheTag: RES.label});
    const t1 = Date.now();
    audioFile = path.join(outDir, `.audio-${process.pid}`, 'mix.wav');
    const r = mixAudio(dir, project, {out: audioFile});
    console.log(`step 混音：${r.events} 段，${((Date.now() - t1) / 1000).toFixed(1)} 秒`);
  }
  console.log(`step 渲染耗时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒 · ${(nFrames / ((Date.now() - t0) / 1000)).toFixed(1)} fps`);
}
// 响度标准化（两遍 loudnorm，画面不重编码，音频裁到和画面一样长）。默认 -16 LUFS，project.loudness 可以改（比如原声偏小要整体 +5 dB 就填 -11）
if (project.loudness === false) {
  // 不归一（人声单独调过，整体别再动），只做 true-peak 限幅防削波
  const vdur = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=duration', '-of', 'csv=p=0', output], {encoding: 'utf8'}).trim().replace(/,+$/, '');
  const tmp = output.replace(/\.mp4$/, '.ln.mp4');
  const lim = Math.pow(10, EXPORT.truePeak / 20).toFixed(3);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', output, ...(audioFile ? ['-i', audioFile, '-map', '0:v', '-map', '1:a'] : []), '-c:v', 'copy', '-af', `alimiter=limit=${lim}:attack=5:release=50,aresample=${EXPORT.sampleRate},atrim=0:${vdur}`, '-c:a', EXPORT.audioCodec, '-b:a', EXPORT.audioBitrate, '-t', vdur, '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, output);
  if (audioFile) fs.rmSync(path.dirname(audioFile), {recursive: true, force: true});
  console.log(`step 响度不归一（人声 ${(20 * Math.log10(project.voiceGain ?? 1)).toFixed(1)} dB，音乐音效 ${(20 * Math.log10(project.bedGain ?? 1)).toFixed(1)} dB），限幅 ${EXPORT.truePeak} dBTP`);
} else {
  const LUFS = project.loudness ?? EXPORT.lufs;
  const LN = `I=${LUFS}:TP=${EXPORT.truePeak}:LRA=${EXPORT.lra}`;
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-nostats', ...args], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  const aSrc = audioFile ?? output;
  let log = '';
  try {
    ff(['-i', aSrc, '-af', `loudnorm=${LN}:print_format=json`, '-f', 'null', '-']);
  } catch (e) {
    log = String(e.stderr ?? '');
  }
  if (!log) log = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${aSrc}" -af loudnorm=${LN}:print_format=json -f null - 2>&1`], {encoding: 'utf8'});
  const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1));
  const vdur = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=duration', '-of', 'csv=p=0', output], {encoding: 'utf8'}).trim().replace(/,+$/, ''); // ffprobe 的 csv 末尾可能带逗号
  const tmp = output.replace(/\.mp4$/, '.ln.mp4');
  const af = `loudnorm=${LN}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=${EXPORT.sampleRate},atrim=0:${vdur}`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', output, ...(audioFile ? ['-i', audioFile, '-map', '0:v', '-map', '1:a'] : []), '-c:v', 'copy', '-af', af, '-c:a', EXPORT.audioCodec, '-b:a', EXPORT.audioBitrate, '-t', vdur, '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, output);
  if (audioFile) fs.rmSync(path.dirname(audioFile), {recursive: true, force: true});
  console.log(`step 响度 ${m.input_i} → ${LUFS} LUFS`);
}
if (phoneOut) {
  fs.renameSync(output, phoneOut);
  console.log(`output ${phoneOut}`);
  process.exit(0);
}
// 工作台里只留最新一版；成片复制一份到用户的文件夹（固定文件名，覆盖旧的）
for (const f of fs.readdirSync(outDir))
  if (f.endsWith('.mp4') && f.includes('_片段_') === clip && f.replace(/-\d[\d-]*\.mp4$/, '') === path.basename(output).replace(/-\d[\d-]*\.mp4$/, '') && path.join(outDir, f) !== output) fs.rmSync(path.join(outDir, f));
const deliver = deliverDir(dir);
if (!noDeliver && deliver && fs.existsSync(deliver)) {
  // 成品统一放用户文件夹里的 05_prod/，没有就建
  const prod = prodDir(dir);
  const target = path.join(prod, `${project.meta.name}${clip ? tag : '_成片'}${resTag}.mp4`);
  fs.copyFileSync(output, target);
  console.log(`output ${target}`);
} else console.log(`output ${output}`);
