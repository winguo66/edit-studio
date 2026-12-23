// 初始化 / 更新项目素材：node scripts/prepare.mjs <项目> [--transcribe]
// - 没有 project.json 时：扫描项目文件夹里的视频自动建项目
// - 为每个素材生成：编辑代理 / 缩略图条 / 波形，并回填时长
// - --transcribe：对还没转写的素材跑语音转写
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {STUDIO, hdrTone, resolveProject} from './lib.mjs';
import {STYLES} from '../styles-dir.mjs';

const dir = resolveProject(process.argv[2]);
const transcribe = process.argv.includes('--transcribe');
const PROJECT = path.join(dir, 'project.json');
const VIDEO_EXT = /\.(mov|mp4|m4v|mkv|webm|avi)$/i;
const AUDIO_EXT = /\.(wav|m4a|mp3|aac|flac|aif|aiff)$/i;
const abs = (p) => path.join(dir, p);
// 输出先写到 .tmp 文件，写完再改名：工作台可能正在播这个文件，原地覆盖会读到半截文件而黑屏
const ff = (args) => {
  const out = args[args.length - 1];
  const tmp = out.replace(/(\.[^.\/]+)$/, '.tmp$1');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args.slice(0, -1), tmp], {stdio: 'inherit'});
  fs.renameSync(tmp, out);
};
const probe = (file) =>
  JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,color_transfer:stream_tags=rotate:stream_side_data=rotation:format=duration', '-of', 'json', file]).toString(),
  );

function createProject() {
  const found = [];
  for (const f of fs.readdirSync(dir).sort()) if (VIDEO_EXT.test(f)) found.push({file: f, ref: f.includes('参考')});
  if (fs.existsSync(abs('参考'))) for (const f of fs.readdirSync(abs('参考')).sort()) if (VIDEO_EXT.test(f)) found.push({file: `参考/${f}`, ref: true});
  // 新建项目时填的路径（素材留在原处，只记绝对路径）
  const audios = fs.readdirSync(dir).sort().filter((f) => AUDIO_EXT.test(f));
  if (fs.existsSync(abs('sources.json'))) {
    const src = JSON.parse(fs.readFileSync(abs('sources.json'), 'utf8'));
    for (const f of src.videos ?? []) found.push({file: f, ref: false});
    for (const f of src.references ?? []) found.push({file: f, ref: true});
    audios.push(...(src.audios ?? []));
  }
  const videos = found.filter((v) => !v.ref);
  if (!videos.length) throw new Error('项目文件夹里没有找到视频文件');
  const info = probe(path.resolve(dir, videos[0].file));
  const s = info.streams[0];
  // 旋转角度不一定在第一项（iPhone 素材第一项是杜比视界信息），要在所有 side data / 标签里找
  const rot = s.side_data_list?.find((d) => d.rotation != null)?.rotation ?? s.tags?.rotate ?? 0;
  const rotated = Math.abs(Number(rot)) === 90;
  const portrait = rotated ? s.width > s.height : s.height >= s.width;
  const assets = {};
  found.forEach((v, i) => {
    const id = v.ref ? `ref${i}` : `v${i + 1}`;
    assets[id] = {name: path.basename(v.file).replace(VIDEO_EXT, ''), kind: v.ref ? 'reference' : 'video', source: v.file};
  });
  const styleId = fs.existsSync(abs('sources.json')) ? JSON.parse(fs.readFileSync(abs('sources.json'), 'utf8')).style : null;
  const stylePack = styleId && fs.existsSync(path.join(STYLES, styleId, 'pack.json'))
    ? JSON.parse(fs.readFileSync(path.join(STYLES, styleId, 'pack.json'), 'utf8'))
    : null;
  const project = {
    style: stylePack ? styleId : null,
    meta: {name: path.basename(dir), width: portrait ? 1080 : 1920, height: portrait ? 1920 : 1080, fps: 30},
    transcribeHint: '',
    assets,
    clips: [],
    overlays: [],
    subtitles: {
      enabled: true,
      style: stylePack?.subtitleStyle ?? {font: 'hei', weight: '600', fontSize: 56, color: '#ffffff', letterSpacing: 0.04, y: 24, maxWidth: 86, strokeWidth: 0, strokeColor: '#000000', shadow: 10, hardShadow: 0, box: false, boxOpacity: 0.45, animate: 'fade'},
      items: [],
    },
    grade: {brightness: 1, contrast: 1, saturate: 1, temperature: 0, vignette: 0},
  };
  // 外录音频：先记下来，下面对齐后挂到对应的视频素材上
  project.pendingAudio = audios;
  fs.writeFileSync(path.join(dir, 'feedback.json'), '[]\n');
  return project;
}

const isNew = !fs.existsSync(PROJECT);
const project = isNew ? createProject() : JSON.parse(fs.readFileSync(PROJECT, 'utf8'));
const {width: W, height: H} = project.meta;
fs.mkdirSync(abs('media'), {recursive: true});
// 手动登记的 B roll（kind: 'broll'，比如 prep_broll.py 加的）不做代理 / 预览 / 转写，原样用
const entries = Object.entries(project.assets).filter(([, a]) => a.kind !== 'broll');

// ---------- 外录音频对齐：每条音频挑一个对得最准的视频 ----------
const align = (video, audio) =>
  JSON.parse(execFileSync('python3', [path.join(STUDIO, 'tools/align.py'), video, audio]).toString());
for (const audioFile of project.pendingAudio ?? []) {
  const audioPath = path.resolve(dir, audioFile);
  console.log(`step 对齐外录音频：${path.basename(audioFile)}`);
  let best = null;
  for (const [id, a] of entries) {
    if (a.kind !== 'video' || a.audio) continue;
    const r = align(path.resolve(dir, a.source), audioPath);
    if (!best || r.confidence > best.r.confidence) best = {id, r};
  }
  if (!best || best.r.confidence < 0.3) {
    console.log(`warn 没能把 ${audioFile} 对上任何视频（置信度 ${best?.r.confidence ?? 0}），跳过`);
    continue;
  }
  const a = project.assets[best.id];
  a.audio = {source: audioFile, ...best.r};
  console.log(`step ${path.basename(audioFile)} → ${a.name}：偏移 ${best.r.offset}s，漂移 ${best.r.drift}s，置信度 ${best.r.confidence}`);
  if (fs.existsSync(abs(a.proxy ?? `media/${best.id}.mp4`))) fs.rmSync(abs(a.proxy ?? `media/${best.id}.mp4`)); // 代理要换成外录声音
}
delete project.pendingAudio;

const PREVIEW_V = 2;
entries.forEach(([id, a], i) => {
  const src = path.resolve(dir, a.source);
  const base = i / entries.length;
  a.proxy ??= `media/${id}.mp4`;
  if (!fs.existsSync(abs(a.proxy))) {
    console.log(`step 生成代理：${a.name}`);
    console.log(`progress ${(base * 0.6).toFixed(3)}`);
    // iPhone HDR（HLG / PQ）素材先转成 SDR，不然颜色发灰；npl 稍高一点压住天空高光
    const vs = probe(src).streams[0] ?? {};
    const tone = hdrTone(vs.color_transfer);
    const vf = a.kind === 'reference' ? 'scale=-2:720' : `${tone.vf}scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
    const enc = ['-vf', vf, '-c:v', 'libx264', '-preset', 'fast', '-crf', a.kind === 'reference' ? '26' : '18', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'];
    if (a.audio) {
      // 画面用视频，声音换成对齐后的外录音频（有漂移就微调速度），并统一响度
      const {offset, drift, span} = a.audio;
      const audioIn = offset >= 0 ? ['-itsoffset', String(offset), '-i', path.resolve(dir, a.audio.source)] : ['-ss', String(-offset), '-i', path.resolve(dir, a.audio.source)];
      const af = [Math.abs(drift) > 0.015 && span > 0 ? `atempo=${(1 / (1 + drift / span)).toFixed(6)}` : null, 'loudnorm=I=-16:TP=-1.5:LRA=11', 'aresample=48000'].filter(Boolean).join(',');
      const vdur = probe(src).format.duration;
      ff([...tone.inArgs, '-i', src, ...audioIn, '-map', '0:v:0', '-map', '1:a:0', '-af', af, '-t', String(vdur), ...enc, abs(a.proxy)]);
    } else {
      ff([...tone.inArgs, '-i', src, ...enc, abs(a.proxy)]);
    }
  }
  a.duration = Number(probe(abs(a.proxy)).format.duration);
  if (a.kind === 'reference') return;
  // 轻量预览版：只给工作台播放用（540 宽、低码率），导出不用它。
  // 为了拖动 / 跳剪 / 倒放顺：不要 B 帧（-bf 0）、每 0.5 秒一个关键帧、fastdecode（解码更省力，文件稍大）。
  // 编码参数改了就把 PREVIEW_V 加一，旧项目重跑 prepare 会自动重做预览版
  a.preview ??= `media/${id}.preview.mp4`;
  if (!fs.existsSync(abs(a.preview)) || a.previewV !== PREVIEW_V) {
    console.log(`step 预览版：${a.name}`);
    const g = String(Math.round((project.meta?.fps ?? 30) / 2));
    ff(['-i', abs(a.proxy), '-vf', 'scale=540:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'fastdecode', '-crf', '26', '-bf', '0', '-g', g, '-keyint_min', g, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', abs(a.preview)]);
    a.previewV = PREVIEW_V;
  }
  const n = Math.ceil(a.duration);
  a.thumbs ??= `media/${id}.thumbs.jpg`;
  if (!fs.existsSync(abs(a.thumbs))) {
    console.log(`step 缩略图：${a.name}`);
    ff(['-i', abs(a.proxy), '-vf', `fps=1,scale=54:96:force_original_aspect_ratio=increase,crop=54:96,tile=${n}x1`, '-frames:v', '1', '-q:v', '4', abs(a.thumbs)]);
  }
  a.wave ??= `media/${id}.wave.png`;
  if (!fs.existsSync(abs(a.wave))) {
    console.log(`step 波形：${a.name}`);
    ff(['-i', abs(a.proxy), '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=${n * 40}x80:colors=#7fd1b9:scale=sqrt`, '-frames:v', '1', abs(a.wave)]);
  }
});

for (const [id, a] of Object.entries(project.assets)) {
  if (a.kind !== 'broll' || !/\.(mp4|mov|m4v|webm)$/i.test(a.source ?? '')) continue;
  a.preview ??= `media/broll/${id}.preview.mp4`;
  if (fs.existsSync(abs(a.preview)) && a.previewV === PREVIEW_V) continue;
  console.log(`step B roll 预览版：${a.name ?? id}`);
  const g = String(Math.round((project.meta?.fps ?? 30) / 2));
  ff(['-i', path.resolve(dir, a.source), '-vf', `scale='if(gt(iw,ih),min(iw,640),min(iw,540))':-2,fps=${project.meta?.fps ?? 30}`, '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'fastdecode', '-crf', '27', '-bf', '0', '-g', g, '-keyint_min', g, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', abs(a.preview)]);
  a.previewV = PREVIEW_V;
}

// 照片 / 截图类 B roll（一张静态图，或者做成定格视频的静态图）：另存一张 PNG 记在 assets.<id>.image，
// 工作台和导出都用 <Img> 画、在上面推镜。<video> 推镜时在工作台播放里会被浏览器取整像素，一抖一抖
// 。
const grayAt = (file, t) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-'], {maxBuffer: 1 << 20});
for (const [id, a] of Object.entries(project.assets)) {
  if (a.kind !== 'broll' || a.image === false || (a.image && fs.existsSync(abs(a.image)))) continue;
  const src = path.resolve(dir, a.source ?? '');
  if (!fs.existsSync(src)) continue;
  if (/\.(jpe?g|png|webp)$/i.test(src)) {
    a.image = `media/broll/${id}.still${path.extname(src).toLowerCase()}`;
    fs.mkdirSync(abs('media/broll'), {recursive: true});
    fs.copyFileSync(src, abs(a.image));
    continue;
  }
  if (!VIDEO_EXT.test(src) || !(a.duration > 0.5)) continue;
  try {
    const x = grayAt(src, 0.05), y = grayAt(src, a.duration / 2), z = grayAt(src, Math.max(0.05, a.duration - 0.2));
    const diff = (u, v) => u.reduce((acc, b, i) => acc + Math.abs(b - v[i]), 0) / u.length;
    if (x.length && diff(x, y) < 1.5 && diff(x, z) < 1.5) {
      a.image = `media/broll/${id}.still.png`;
      console.log(`step 静态 B roll 存图：${a.name ?? id}`);
      fs.mkdirSync(abs('media/broll'), {recursive: true});
      ff(['-i', src, '-frames:v', '1', abs(a.image)]);
    }
  } catch {}
}

if (isNew) {
  for (const [id, a] of entries) {
    if (a.kind === 'video') project.clips.push({id: `c_${id}`, asset: id, in: 0, out: Math.round(a.duration * 100) / 100, volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0});
  }
}
fs.writeFileSync(PROJECT, JSON.stringify(project, null, 2) + '\n');

if (transcribe) {
  const todo = entries.filter(([id, a]) => a.kind === 'video' && !fs.existsSync(abs(`transcripts/${id}.json`)));
  fs.mkdirSync(abs('transcripts'), {recursive: true});
  todo.forEach(([id, a], i) => {
    console.log(`step 语音转写：${a.name}（较慢，约为视频时长的 2 倍）`);
    console.log(`progress ${(0.6 + (i / todo.length) * 0.4).toFixed(3)}`);
    // 用代理转写：有外录音频时代理里就是对齐好的外录声音，时间轴和视频一致
    const args = [path.join(STUDIO, 'tools/transcribe.py'), abs(a.proxy), abs(`transcripts/${id}.json`)];
    if (project.transcribeHint) args.push('--hint', project.transcribeHint);
    // 转写脚本自己的 progress 输出会干扰总进度，这里不透传
    const r = spawnSync('python3', args, {stdio: ['ignore', 'ignore', 'inherit']});
    if (r.status !== 0) throw new Error(`转写失败：${a.name}`);
  });
}
console.log('done');
