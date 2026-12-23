// 用 ffmpeg 直接按剪辑表混音，不经过浏览器。
// 之前音频也是 Remotion 在 Chrome 里把整条时间线一帧一帧跑一遍再录出来：一条分轨要 5~20 分钟；这里 5~10 秒。
// 规则和 src/remotion/Main.jsx 的声音逻辑一一对应，改那边的声音规则时这里要一起改：
//   · 主轨片段（ClipView）：音量 = clip.volume × voiceGain（口播 / 人声片段才乘）× 人声轨 gain；
//     首尾各 2 帧淡入淡出，和前后片段声音连着（同一条声音首尾相接）的那一头不淡；音量 0 的片段不出声
//   · clip.voice + project.voiceTracks：每条没静音的人声轨各出一路，别的设备录的那条按 assets.<轨素材>.syncTo.offset 平移
//   · 其他片段：声音取 asset.voice ?? asset.proxy（插入的原声等）
//   · 背景音乐 project.music（整条）/ project.musicCues（分段）：volume × bedGain × musicGain，各自淡入淡出
//   · 音效 project.sfx：volume × bedGain × sfxGain
//   · 分轨 stem：'voice' 口播人声 / 'orig' 插入的原声 / 'bed' 音乐 + 音效；不传 = 全部
// 所有起止点都按帧取整（和 Remotion 的 Sequence / trimBefore 一致），这样声音和画面帧对齐。
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {layoutClips, projectDuration, toFrames} from '../src/remotion/timeline.js';

const RATE = 48000;

// 把一个项目里所有要发声的片段列出来：{file, from(源秒), dur(秒), at(成片秒), gain, fadeIn, fadeOut(秒), tempo}
export function audioEvents(dir, project, stem = null) {
  const fps = project.meta.fps;
  const ev = [];
  const file = (rel) => path.resolve(dir, rel);
  const want = (s) => !stem || stem === s;
  const clips = layoutClips(project);
  const voiceIn = (c) => !!c.voice;
  // 和 Main.jsx 的 cont() 一样：同一条声音首尾相接就不淡
  const cont = (a, b) =>
    !!(a && b && (a.volume ?? 1) > 0 && (b.volume ?? 1) > 0 &&
      (a.voice && b.voice ? a.voice.asset === b.voice.asset && Math.abs(a.voice.out - b.voice.in) < 0.002
        : !a.voice && !b.voice && a.asset === b.asset && Math.abs(a.out - b.in) < 0.002 && (a.speed ?? 1) === (b.speed ?? 1)));
  if (!project.muted)
    clips.forEach((c, i) => {
      const asset = project.assets[c.asset];
      if (!asset || (c.volume ?? 1) === 0) return;
      const isVoice = asset.kind === 'video' || voiceIn(c);
      if (!want(isVoice ? 'voice' : 'orig')) return;
      const f0 = toFrames(c.start, fps);
      const d = toFrames(c.start + c.duration, fps) - f0;
      if (d <= 0) return;
      const fade = 3 / fps;
      // 用户在时间线上拉的淡入淡出（clip.fadeIn / fadeOut 秒）优先
      const fadeIn = Math.max(c.fadeIn ?? 0, cont(clips[i - 1], c) ? 0 : fade);
      const fadeOut = Math.max(c.fadeOut ?? 0, cont(c, clips[i + 1]) ? 0 : fade);
      const gain = (c.volume ?? 1) * (isVoice ? project.voiceGain ?? 1 : 1);
      const speed = c.speed ?? 1;
      if (c.voice && project.voiceTracks?.length) {
        for (const t of project.voiceTracks.filter((x) => x.enabled !== false && !x.muted)) {
          const sync = project.assets[t.asset]?.syncTo;
          const off = t.asset === c.voice.asset ? 0 : sync?.asset === c.voice.asset ? sync.offset : 0;
          const a = toFrames(c.voice.in + off, fps);
          const b = toFrames(c.voice.out + off, fps);
          ev.push({file: file(t.file), from: a / fps, dur: Math.min(d, b - a) / fps, at: f0 / fps, gain: gain * (t.gain ?? 1), fadeIn, fadeOut});
        }
        return;
      }
      const vAsset = c.voice ? project.assets[c.voice.asset] : null;
      const rel = vAsset ? vAsset.voice ?? vAsset.proxy : asset.voice ?? asset.proxy;
      if (!rel) return;
      const vIn = c.voice ? c.voice.in : c.in;
      const vOut = c.voice ? c.voice.out : c.out;
      const a = toFrames(vIn, fps);
      const b = toFrames(vOut, fps);
      // 声音另取（c.voice / asset.voice）时不变速；从视频本身取声音时跟着画面变速
      const tempo = c.voice || asset.voice ? 1 : speed;
      ev.push({file: file(rel), from: a / fps, dur: Math.min(d * tempo, b - a) / fps / tempo, at: f0 / fps, gain, fadeIn, fadeOut, tempo});
    });
  // 分离出来的音频（project.audioClips，右键「分离音频」）：口播的算 voice，别的算 orig
  if (!project.muted)
    for (const a of (project.audioClips ?? []).filter((x) => !x.muted)) {
      if (!want(a.voice ? 'voice' : 'orig')) continue;
      const fa = toFrames(a.in, fps);
      const fb = toFrames(a.out, fps);
      ev.push({file: file(a.src), from: fa / fps, dur: (fb - fa) / fps, at: toFrames(a.at, fps) / fps, gain: (a.volume ?? 1) * (a.voice ? project.voiceGain ?? 1 : 1), fadeIn: Math.max(a.fadeIn ?? 0, 3 / fps), fadeOut: Math.max(a.fadeOut ?? 0, 3 / fps)});
    }
  const total = projectDuration(project);
  const bed = project.bedGain ?? 1;
  const mg = project.musicGain ?? 1;
  if (want('bed')) {
    if (project.music?.src && !project.music.muted)
      ev.push({file: file(project.music.src), from: toFrames(project.music.from ?? 0, fps) / fps, dur: toFrames(total, fps) / fps, at: 0, gain: (project.music.volume ?? 1) * bed * mg, fadeIn: project.music.fadeIn ?? 1, fadeOut: project.music.fadeOut ?? 2, fadeFromZero: true});
    for (const m of (project.musicCues ?? []).filter((x) => !x.muted))
      ev.push({file: file(m.src), from: toFrames(m.from ?? 0, fps) / fps, dur: Math.max(1, toFrames(m.dur, fps)) / fps, at: toFrames(m.at, fps) / fps, gain: (m.volume ?? 0.15) * bed * mg, fadeIn: m.fadeIn ?? 1, fadeOut: m.fadeOut ?? 1.5, fadeFromZero: true});
    if (!project.sfxMuted)
      for (const s of (project.sfx ?? []).filter((x) => !x.hidden))
        ev.push({file: file(s.src), from: s.from ?? 0, dur: toFrames(s.dur ?? 2, fps) / fps, at: toFrames(s.at, fps) / fps, gain: (s.volume ?? 1) * bed * (project.sfxGain ?? 1), fadeIn: 0, fadeOut: 0});
  }
  // B roll 自己带声音（params.volume > 0）的算「原声」
  if (want('orig'))
    for (const o of project.overlays ?? []) {
      if (o.type !== 'broll' || o.hidden || !(o.params?.volume > 0)) continue;
      const asset = project.assets[o.params.asset];
      const rel = asset && (asset.voice ?? asset.proxy);
      if (!rel) continue;
      const f0 = toFrames(o.start, fps);
      const d = toFrames(o.start + o.duration, fps) - f0;
      const speed = o.params.speed ?? 1;
      ev.push({file: file(rel), from: o.params.from ?? 0, dur: d / fps, at: f0 / fps, gain: o.params.volume, fadeIn: 0, fadeOut: 0, tempo: speed});
    }
  return {events: ev.filter((e) => e.dur > 0.005 && e.gain > 0 && fs.existsSync(e.file)), total: toFrames(total, fps) / fps};
}

const atempo = (t) => {
  // atempo 每级只能 0.5~2，超出就串几级
  const out = [];
  while (t > 2) (out.push('atempo=2'), (t /= 2));
  while (t < 0.5) (out.push('atempo=0.5'), (t /= 0.5));
  if (Math.abs(t - 1) > 1e-4) out.push(`atempo=${t.toFixed(5)}`);
  return out;
};

// 混成一个 wav（48k 立体声 24 位）。每段单独用 -ss 快速定位读取（同一个文件切很多段时，用 asplit 分流在段落相隔很远时会提前结束，
const BATCH = 60;
const mixBatch = (events, total, out) => {
  const graph = [];
  const labels = [];
  events.forEach((e, i) => {
    const tempo = e.tempo ?? 1;
    const chain = ['asetpts=PTS-STARTPTS', `aresample=${RATE}`, 'aformat=sample_fmts=fltp:channel_layouts=stereo', ...atempo(tempo), `volume=${e.gain.toFixed(6)}`];
    // Remotion 的淡入是 (f+1)/3 起步（第一帧不是 0）；音乐的淡入从 0 开始。差别在几毫秒以内，统一用线性淡入淡出
    const fi = Math.min(e.fadeIn, e.dur / 2);
    const fo = Math.min(e.fadeOut, e.dur / 2);
    if (fi > 0) chain.push(`afade=t=in:st=0:d=${fi.toFixed(4)}`);
    if (fo > 0) chain.push(`afade=t=out:st=${Math.max(0, e.dur - fo).toFixed(4)}:d=${fo.toFixed(4)}`);
    chain.push(`apad=whole_dur=${e.dur.toFixed(5)}`, `atrim=0:${e.dur.toFixed(5)}`, `adelay=${Math.round(e.at * 1000)}:all=1`);
    graph.push(`[${i}:a]${chain.join(',')}[e${i}]`);
    labels.push(`[e${i}]`);
  });
  // 垫一条从 0 秒开始、整条长度的静音：adelay 只会把时间戳往后挪，第一段不在 0 秒时 amix 的输出会从第一段开始，整条声音往前错位
  // 
  graph.push(`[${events.length}:a]aformat=sample_fmts=fltp:channel_layouts=stereo[base]`);
  graph.push(`[base]${labels.join('')}amix=inputs=${labels.length + 1}:normalize=0:dropout_transition=0,apad=whole_dur=${total.toFixed(4)},atrim=0:${total.toFixed(4)}[out]`);
  const script = out.replace(/\.wav$/, '') + '.filter.txt';
  fs.writeFileSync(script, graph.join(';\n'));
  const inputs = [...events.flatMap((e) => ['-ss', e.from.toFixed(5), '-t', ((e.dur + 0.1) * (e.tempo ?? 1)).toFixed(5), '-i', e.file]), '-f', 'lavfi', '-t', total.toFixed(4), '-i', `anullsrc=r=${RATE}:cl=stereo`];
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-/filter_complex', script, '-map', '[out]', '-ar', String(RATE), '-ac', '2', '-c:a', 'pcm_f32le', out], {maxBuffer: 1 << 26});
  fs.rmSync(script, {force: true});
};
export function mixAudio(dir, project, {stem = null, out}) {
  const {events, total} = audioEvents(dir, project, stem);
  fs.mkdirSync(path.dirname(out), {recursive: true});
  if (!events.length) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `anullsrc=r=${RATE}:cl=stereo`, '-t', total.toFixed(4), '-c:a', 'pcm_s24le', out]);
    return {out, events: 0, total};
  }
  const parts = [];
  for (let i = 0; i < events.length; i += BATCH) {
    const part = out.replace(/\.wav$/, '') + `.part${parts.length}.wav`;
    mixBatch(events.slice(i, i + BATCH), total, part);
    parts.push(part);
  }
  const ins = parts.flatMap((p) => ['-i', p]);
  const merge = parts.length > 1 ? ['-filter_complex', `${parts.map((_, i) => `[${i}:a]`).join('')}amix=inputs=${parts.length}:normalize=0:dropout_transition=0[out]`, '-map', '[out]'] : [];
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...ins, ...merge, '-ar', String(RATE), '-ac', '2', '-c:a', 'pcm_s24le', out]);
  for (const p of parts) fs.rmSync(p, {force: true});
  return {out, events: events.length, total};
}
