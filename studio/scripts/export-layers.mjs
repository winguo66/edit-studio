// 分层导出给剪映：node scripts/export-layers.mjs <项目> [输出目录]
//   01_画面底层.mp4        素材 / B roll / 推进 / 卡牌（不含文字动效、字幕、声音）
//   02_动效透明层.mov       文字类动效，ProRes 4444 带透明通道，叠在画面上
//   讲解分段/NN_*.wav       讲解声音按剪辑切点切开（静音段也单独一个），按编号首尾相接 = 口播剪辑
//   03_背景音乐.wav         已经按成片调好音量、淡入淡出、长度
//   04_音效.wav             所有音效按时间混成一条
//   05_字幕.srt            剪映「导入本地字幕」变成可编辑文字
import {renderMedia, selectComposition} from '@remotion/renderer';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {bundleFor, prodDir, readProject, resolveProject} from './lib.mjs';

const dir = resolveProject(process.argv[2]);
const base = readProject(dir);
const out = process.argv[3] || path.join(prodDir(dir), `${base.meta.name}_剪映素材`);
fs.mkdirSync(path.join(out, '讲解分段'), {recursive: true});
const fps = base.meta.fps;
const clipsLen = base.clips.reduce((a, c) => a + (c.out - c.in), 0);
const frames = Math.round(clipsLen * fps);
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const r3 = (x) => Math.round(x * 1000) / 1000;
const only = process.argv.slice(4);
const want = (k) => !only.length || only.includes(k);

// ---------- 声音 ----------
if (want('audio')) {
  const voice = path.join(dir, base.assets[base.clips[0].asset].proxy);
  let t = 0;
  const list = [];
  base.clips.forEach((c, i) => {
    const d = c.out - c.in;
    const name = `${String(i + 1).padStart(2, '0')}_${c.volume === 0 ? '静音' : `${r3(t)}s`}.wav`;
    const f = path.join(out, '讲解分段', name);
    if (c.volume === 0) ff(['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', String(d), '-c:a', 'pcm_s16le', f]);
    // 前后 2 帧淡入淡出，和工作台一样，切点不会「咔」
    else ff(['-ss', String(c.in), '-t', String(d), '-i', voice, '-vn', '-af', `afade=t=in:d=0.066,afade=t=out:st=${Math.max(0, d - 0.066)}:d=0.066,aresample=48000`, '-ac', '2', '-c:a', 'pcm_s16le', f]);
    list.push(`file '${f.replace(/'/g, "'\\''")}'`);
    t += d;
  });
  // 拼起来的整条讲解（核对用）
  fs.writeFileSync(path.join(out, '讲解分段', 'list.txt'), list.join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(out, '讲解分段', 'list.txt'), '-c:a', 'pcm_s16le', path.join(out, '讲解_整条（核对用）.wav')]);
  fs.rmSync(path.join(out, '讲解分段', 'list.txt'));

  const m = base.music;
  if (m?.src) {
    const fo = m.fadeOut ?? 2;
    ff(['-ss', String(m.from ?? 0), '-t', String(clipsLen), '-i', path.join(dir, m.src), '-af', `volume=${m.volume ?? 1},afade=t=in:d=${m.fadeIn ?? 1},afade=t=out:st=${clipsLen - fo}:d=${fo},aresample=48000`, '-ac', '2', '-c:a', 'pcm_s16le', path.join(out, '03_背景音乐.wav')]);
  }
  const sfx = base.sfx ?? [];
  if (sfx.length) {
    const ins = sfx.flatMap((x) => ['-i', path.join(dir, x.src)]);
    const fil = sfx.map((x, i) => `[${i}:a]volume=${x.volume ?? 1},adelay=${Math.round(x.at * 1000)}|${Math.round(x.at * 1000)}[s${i}]`).join(';') + `;${sfx.map((_, i) => `[s${i}]`).join('')}amix=inputs=${sfx.length}:normalize=0,apad,atrim=0:${clipsLen}[o]`;
    ff([...ins, '-filter_complex', fil, '-map', '[o]', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', path.join(out, '04_音效.wav')]);
  }
  // 字幕：【】是工作台里的金色高亮标记，剪映里去掉
  const ts = (x) => {
    const ms = Math.round(x * 1000);
    const p = (n, w = 2) => String(n).padStart(w, '0');
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  const srt = base.subtitles.items.map((s, i) => `${i + 1}\n${ts(s.start)} --> ${ts(s.end)}\n${s.text.replace(/[【】]/g, '')}\n`).join('\n');
  fs.writeFileSync(path.join(out, '05_字幕.srt'), srt);
}

// ---------- 画面：底层 + 透明动效层 ----------
if (want('video')) {
  const serveUrl = await bundleFor(dir);
  const {attachExportSources} = await import('./lib.mjs');
  for (const [layer, file, opts] of [
    ['base', '01_画面底层.mp4', {codec: 'h264', crf: 16}],
    ['fx', '02_动效透明层.mov', {codec: 'prores', proResProfile: '4444', imageFormat: 'png', pixelFormat: 'yuva444p10le'}],
  ]) {
    const project = {...structuredClone(base), renderLayer: layer, muted: true};
    if (attachExportSources) await attachExportSources(dir, project, () => {});
    const inputProps = {project};
    const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
    console.log(`step 渲染 ${file}`);
    await renderMedia({composition, serveUrl, inputProps, muted: true, ...opts, frameRange: [0, frames - 1], outputLocation: path.join(out, file),
      onProgress: ({progress}) => process.stdout.write(`\rprogress ${(progress * 100).toFixed(0)}%   `)});
    console.log('');
  }
}
console.log('done', out);
