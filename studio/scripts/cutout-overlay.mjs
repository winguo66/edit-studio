// 按剪辑后的时间线给动效抠像：node scripts/cutout-overlay.mjs <项目> <动效id…>
// 动效跨了切点也没关系：逐帧按「成片第几帧 → 哪个片段 → 代理视频第几帧」抽帧（和渲染用同一个代理、同一套取整），再抠像，
// 输出到 media/cutout/<动效id>/0001.webp…，并把 frames / frameCount 写回这个动效的参数
// （片段的推镜缩放由动效组件按同一时刻的片段自己套上，见 effects/media.js 的 clipTransformAt）
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {layoutClips} from '../src/remotion/timeline.js';
import {STUDIO, readProject, resolveProject} from './lib.mjs';

const [proj, ...ids] = process.argv.slice(2);
const dir = resolveProject(proj);
const project = readProject(dir);
const fps = project.meta.fps;
const clips = layoutClips(project);
const proxyOf = (asset) => path.join(dir, project.assets[asset].proxy);
const F = (sec) => Math.round(sec * fps);

for (const id of ids) {
  const o = project.overlays.find((x) => x.id === id);
  if (!o) throw new Error(`没有动效 ${id}`);
  const f0 = Math.round(o.start * fps);
  const n = Math.round(o.duration * fps);
  // 连续落在同一个片段里的帧合成一段一起抽
  const runs = [];
  for (let f = 0; f < n; f++) {
    const g = f0 + f; // 成片帧号（Main.jsx 里每个片段是 Sequence from=F(start)、trimBefore=F(in)）
    const c = clips.find((x) => g >= F(x.start) && g < F(x.start) + F(x.duration)) ?? clips[clips.length - 1];
    const sf = F(c.in) + (g - F(c.start));
    const last = runs[runs.length - 1];
    if (last && last.clip === c && last.sf + last.count === sf) last.count++;
    else runs.push({clip: c, sf, count: 1});
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-'));
  let k = 1;
  console.log(`step 抽帧 ${id}：${runs.length} 段`);
  for (const r of runs) {
    const seg = path.join(tmp, `seg${k}`);
    fs.mkdirSync(seg);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', (r.sf / fps - 0.0005).toFixed(4), '-i', proxyOf(r.clip.asset), '-frames:v', String(r.count), path.join(seg, '%04d.png')]);
    for (const f of fs.readdirSync(seg).sort()) fs.renameSync(path.join(seg, f), path.join(tmp, `${String(k++).padStart(4, '0')}.png`));
    fs.rmdirSync(seg);
  }
  const rel = `media/cutout/${id}`;
  console.log(`step 抠像 ${id}：${k - 1} 帧`);
  execFileSync('python3', [path.join(STUDIO, 'tools/cutout.py'), '--from-frames', tmp, '--out', path.join(dir, rel)], {stdio: 'inherit'});
  fs.rmSync(tmp, {recursive: true, force: true});
  // 写回参数（重新读一遍，避免覆盖工作台里刚做的修改）
  const p = readProject(dir);
  const t = p.overlays.find((x) => x.id === id);
  t.params = {...t.params, frames: rel, frameCount: k - 1, frameExt: 'webp'};
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  console.log(`output ${rel}`);
}
