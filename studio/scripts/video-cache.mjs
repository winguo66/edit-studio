// 画面按 10 秒一块渲染并缓存，下次导出只重渲变了的块，再用 ffmpeg 无损拼起来。
// 处理一轮反馈通常只动一两处：整条 4 分钟的片子从每次 3~4 分钟变成只渲改到的那 10~20 秒。
//
// 每块的缓存键 = 渲染代码版本 + 导出参数 + 项目里的全局画面设置 + 这一块前后各 1 秒内出现的所有片段 / 动效 / 字幕（时间换算成相对这一块的起点）
//   + 它们用到的素材文件（路径、大小、修改时间）。任何一项变了，这一块就重渲；没变就直接用上次的。
// 前后各留 1 秒：动效的入场出场、B roll 首尾相接时多压的 8 帧、不透明 B roll 的判断都看相邻元素，留够余量。
// 缓存在 <项目>/exports/.cache/<分辨率>/，每次导出后只留这次用到的块。
import {openBrowser, renderMedia} from '@remotion/renderer';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {layoutClips, toFrames} from '../src/remotion/timeline.js';

const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHUNK_SEC = 10;
const MARGIN = 1;
const sha = (x) => createHash('sha1').update(x).digest('hex');

// 渲染代码的版本：src/remotion/ 下所有文件 + 它引用到的 src/ 下的几个公共模块（工作台界面的代码改了不影响）
let codeHashCache = null;
export function codeHash() {
  if (codeHashCache) return codeHashCache;
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(jsx?|mjs|css|json|ttf|otf|woff2?)$/.test(e.name)) files.push(f);
    }
  };
  walk(path.join(STUDIO, 'src/remotion'));
  for (const e of fs.readdirSync(path.join(STUDIO, 'src')))
    if (/\.(jsx?)$/.test(e) && !/^(App|main|phone)\.jsx?$/.test(e)) files.push(path.join(STUDIO, 'src', e));
  const h = createHash('sha1');
  for (const f of files.sort()) h.update(f).update(fs.readFileSync(f));
  return (codeHashCache = h.digest('hex'));
}

const fileStat = (dir, rel) => {
  if (!rel) return null;
  const f = path.resolve(dir, rel);
  try {
    const s = fs.statSync(f);
    return `${rel}|${s.size}|${Math.round(s.mtimeMs)}`;
  } catch {
    return `${rel}|missing`;
  }
};

// 每一块的缓存键
export function chunkKeys(dir, project, {fps, durationInFrames, encKey}) {
  const clips = layoutClips(project);
  const per = CHUNK_SEC * fps;
  const assetSig = (id) => {
    const a = project.assets[id];
    if (!a) return null;
    return {id, a: {...a, thumbs: undefined, wave: undefined, preview: undefined, previewV: undefined}, f: [fileStat(dir, a.master), fileStat(dir, a.proxy)]};
  };
  const global = {
    code: codeHash(),
    encKey,
    meta: project.meta,
    grade: project.grade,
    subStyle: project.subtitles?.style,
    subOn: project.subtitles?.enabled,
    flags: [project.exportNoBlur, project.exportOffthread, project.hideMainVideo, project.renderLayer, project.exportScale],
  };
  const gHash = sha(JSON.stringify(global));
  const out = [];
  for (let a = 0, i = 0; a < durationInFrames; a += per, i++) {
    const b = Math.min(durationInFrames, a + per) - 1;
    const t0 = a / fps;
    const w0 = t0 - MARGIN;
    const w1 = (b + 1) / fps + MARGIN;
    const rel = (x) => Math.round((x - t0) * 1000) / 1000;
    // 只管画面的字段：音量、人声取自哪段（voice）只影响声音，不让画面块重渲
    const cs = clips.filter((c) => c.start < w1 && c.start + c.duration > w0).map(({volume, voice, _lineIn, _lineOut, _lines, ...c}) => ({...c, start: rel(c.start), _a: assetSig(c.asset)}));
    const os = (project.overlays ?? []).filter((o) => o.start < w1 && o.start + o.duration > w0).map((o) => ({...o, start: rel(o.start), _a: o.params?.asset ? assetSig(o.params.asset) : null}));
    const ss = (project.subtitles?.items ?? []).filter((s) => s.start < w1 && s.end > w0).map((s) => ({...s, start: rel(s.start), end: rel(s.end)}));
    out.push({i, a, b, key: sha(gHash + JSON.stringify([a - per * i, b - a, cs, os, ss]))});
  }
  return out;
}

// 渲染画面（无声）到 out：命中缓存的块直接用，其余重渲，最后无损拼接
export async function renderVideoCached({dir, project, composition, serveUrl, encOpts, inputProps, out, cacheTag, log = console.log}) {
  const fps = composition.fps;
  const encKey = JSON.stringify({...encOpts, chromiumOptions: undefined, concurrency: undefined});
  const chunks = chunkKeys(dir, project, {fps, durationInFrames: composition.durationInFrames, encKey});
  const cacheDir = path.join(dir, 'exports', '.cache', cacheTag);
  fs.mkdirSync(cacheDir, {recursive: true});
  const fileOf = (c) => path.join(cacheDir, `${c.key}.mp4`);
  const todo = chunks.filter((c) => !fs.existsSync(fileOf(c)));
  const todoFrames = todo.reduce((x, c) => x + c.b - c.a + 1, 0);
  log(`step 画面分块：${chunks.length} 块，${chunks.length - todo.length} 块没变直接用，重渲 ${todo.length} 块（${(todoFrames / fps).toFixed(1)} 秒）`);
  if (todo.length) {
    // 一个浏览器给所有块用，不用每块重开
    const browser = await openBrowser(encOpts.chromeMode === 'chrome-for-testing' ? 'chrome' : 'chrome', {chromiumOptions: encOpts.chromiumOptions ?? {}, ...(encOpts.chromeMode ? {chromeMode: encOpts.chromeMode} : {})});
    try {
      let done = 0;
      for (const c of todo) {
        const tmp = fileOf(c).replace(/\.mp4$/, '.tmp.mp4');
        const n = c.b - c.a + 1;
        await renderMedia({composition, serveUrl, ...encOpts, puppeteerInstance: browser, outputLocation: tmp, inputProps, frameRange: [c.a, c.b], muted: true, onProgress: ({progress}) => log(`progress ${((done + progress * n) / todoFrames).toFixed(3)}`)});
        fs.renameSync(tmp, fileOf(c));
        done += n;
      }
    } finally {
      await browser.close({silent: true}).catch(() => {});
    }
  }
  const list = path.join(cacheDir, 'list.txt');
  fs.writeFileSync(list, chunks.map((c) => `file '${fileOf(c).replace(/'/g, "'\\''")}'`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-an', '-movflags', '+faststart', out]);
  fs.rmSync(list, {force: true});
  // 只留这次用到的块
  const keep = new Set(chunks.map((c) => `${c.key}.mp4`));
  for (const f of fs.readdirSync(cacheDir)) if (!keep.has(f)) fs.rmSync(path.join(cacheDir, f), {force: true});
  return {chunks: chunks.length, rendered: todo.length};
}
