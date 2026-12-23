// 风格库预览：node scripts/style-preview.mjs <风格包id> [预设名…] [--index-only]
// 为每个预设生成：ref.jpg / ref.mp4、preview.jpg / preview.mp4、README.md，
// 然后重建 styles/<风格包>/index.html 和 styles/index.html（双击就能在浏览器里快速预览）
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {EFFECTS_META} from './effects-meta.mjs';
import {STUDIO, bundleFor, readProject, resolveProject} from './lib.mjs';

import {STYLES} from '../styles-dir.mjs';
const args = process.argv.slice(2);
const indexOnly = args.includes('--index-only');
const [packId, ...only] = args.filter((a) => !a.startsWith('--'));
const packDir = path.join(STYLES, packId);
const pack = JSON.parse(fs.readFileSync(path.join(packDir, 'pack.json'), 'utf8'));

export function loadPresets(dir, p) {
  const names = fs
    .readdirSync(dir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'preset.json')))
    .map((d) => d.name);
  const order = p.order ?? [];
  names.sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
  return names.map((n) => ({...JSON.parse(fs.readFileSync(path.join(dir, n, 'preset.json'), 'utf8')), folder: n}));
}

const presets = loadPresets(packDir, pack);
const todo = indexOnly ? [] : presets.filter((p) => !only.length || only.includes(p.name));
// 不是动效组件的条目（主轨运镜写在 clip.cam 里）没有登记名，单独给个说法
const typeLabel = (t) => EFFECTS_META[t] ?? (t === 'clipCam' ? '主轨运镜（clip.cam）' : t);
const ff = (a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);

// 每个条目本身 + 它的每个变体都要出预览：
//  条目本身 → <条目>/ref.jpg|mp4、preview.jpg|mp4；变体 → <条目>/variants/<变体>-ref.jpg|mp4、<变体>.jpg|mp4
const targets = [];
for (const p of todo) {
  targets.push({...p, label: p.name, dir: path.join(packDir, p.folder), refName: 'ref', prevName: 'preview'});
  for (const v of p.variants ?? []) {
    targets.push({
      ...p,
      ...v,
      demo: v.demo ?? p.demo,
      label: `${p.name} · ${v.name}`,
      dir: path.join(packDir, p.folder, 'variants'),
      refName: `${v.name}-ref`,
      prevName: v.name,
    });
  }
}
for (const t of targets) fs.mkdirSync(t.dir, {recursive: true});

for (const t of targets) {
  const refVideo = t.refVideo ?? pack.reference?.path; // 某个效果出自风格包参考片以外的视频时，在 preset.json 里写 refVideo
  const [a, b] = t.refTime ?? [];
  if (!refVideo || !fs.existsSync(refVideo) || a == null) continue;
  console.log(`step 参考片段：${t.label}`);
  if (b != null && t.motion) {
    ff(['-ss', String(a), '-i', refVideo, '-t', String(b - a), '-vf', 'scale=-2:540', '-c:v', 'libx264', '-crf', '26', '-preset', 'fast', '-an', '-movflags', '+faststart', path.join(t.dir, `${t.refName}.mp4`)]);
  }
  ff(['-ss', String(b != null ? (a + b) / 2 : a), '-i', refVideo, '-frames:v', '1', '-vf', 'scale=-2:540', '-q:v', '3', path.join(t.dir, `${t.refName}.jpg`)]);
}

const byProject = {};
for (const t of targets) if (t.demo?.project) (byProject[t.demo.project] ??= []).push(t);
for (const [projName, list] of Object.entries(byProject)) {
  const dir = resolveProject(projName);
  const base = readProject(dir);
  const serveUrl = await bundleFor(dir);
  for (const t of list) {
    console.log(`step 预览预览：${t.label}`);
    const fps = base.meta.fps;
    const at = t.demo.at;
    const project = structuredClone(base);
    if (t.demo.asIs) {
      // 几层动效配合才成立的效果（比如字藏在人身后 = 标题 + 抠像前景），直接按示例项目原样渲染
    } else if (t.type === 'subtitles') {
      project.overlays = [];
      project.subtitles.style = t.params;
    } else if (t.type === 'clipCam') {
      // 主轨运镜（凑近镜头这类）：不加动效，把 params.cam 的关键帧（t 是相对 demo.at 的秒数）换算成源素材时间写进那一段的 clip.cam
      project.overlays = [];
      let start = 0;
      for (const c of project.clips) {
        const len = (c.out - c.in) / (c.speed ?? 1);
        if (at >= start && at < start + len) {
          const src = c.in + (at - start) * (c.speed ?? 1);
          c.cam = t.params.cam.map((k) => ({...k, t: src + k.t}));
          // 素材没记尺寸时 camRect 会按 1920×1080 算：竖屏口播素材按成片尺寸补上
          const a = project.assets[c.asset];
          if (!a.width || !a.height) Object.assign(a, {width: project.meta.width, height: project.meta.height});
        }
        start += len;
      }
    } else {
      // 头像这类效果连同同一时刻的 B-roll 一起展示
      const extra = base.overlays.filter((o) => (t.demo.with ?? ['broll']).includes(o.type) && o.start <= at + 0.01 && o.start + o.duration > at);
      // demo.extra：示例项目里没有、但演示需要垫在下面的画面（比如荧光笔要垫一张静止的文档截图）
      const pad = (t.demo.extra ?? []).map((o, k) => ({id: `pad${k}`, start: at, duration: t.duration, track: 1, ...o}));
      project.overlays = [...extra, ...pad, {id: 'preview', type: t.type, start: at, duration: t.duration, track: t.demo.track ?? 9, params: t.params}];
    }
    const inputProps = {project};
    const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
    const stillAt = t.demo.stillAt != null ? t.demo.stillAt : t.type === 'subtitles' ? at : t.motion ? at + Math.min(1.2, t.duration * 0.6) : at + Math.max(0, t.duration - 0.5);
    await renderStill({composition, serveUrl, inputProps, frame: Math.round(stillAt * fps), output: path.join(t.dir, `${t.prevName}.jpg`), imageFormat: 'jpeg', scale: 0.5});
    if (t.motion) {
      const from = Math.max(0, Math.round((at - 0.4) * fps));
      const to = Math.min(composition.durationInFrames - 1, Math.round((at + t.duration + 0.4) * fps));
      await renderMedia({composition, serveUrl, inputProps, codec: 'h264', crf: 24, scale: 0.5, frameRange: [from, to], muted: true, outputLocation: path.join(t.dir, `${t.prevName}.mp4`)});
    }
  }
}

// ---------- README.md ----------
const paramList = (params) =>
  Object.entries(params ?? {})
    .filter(([, v]) => typeof v !== 'object' || v === null)
    .map(([k, v]) => `- \`${k}\`: ${JSON.stringify(v)}`)
    .join('\n');
for (const p of todo) {
  const label = typeLabel(p.type);
  const variants = (p.variants ?? [])
    .map((v) => `### ${v.name}\n\n${v.desc ?? ''}\n\n- 参考：${v.ref ?? ''}\n- 预览：\`variants/${v.name}-ref.*\`（参考）/ \`variants/${v.name}.*\`\n\n<details><summary>参数</summary>\n\n${paramList(v.params)}\n\n</details>\n`)
    .join('\n');
  fs.writeFileSync(
    path.join(packDir, p.folder, 'README.md'),
    `# ${p.name}\n\n${p.desc ?? ''}\n\n- 风格包：${pack.name}\n- 动效类型：${label}（\`${p.type}\`）\n- 参考出处：${pack.reference?.note ?? ''} ${p.ref ?? ''}\n- 什么时候用：${p.when ?? ''}\n` +
      (p.aliases?.length ? `- 也可以叫：${p.aliases.join('、')}\n` : '') +
      `\n预览：\`ref.*\` 是参考原片，\`preview.*\` 是预览效果。\n\n` +
      (variants ? `## 变体\n\n${variants}\n` : `## 参数\n\n${paramList(p.params) || '（用默认参数）'}\n`),
  );
}

// ---------- index.html ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const enc = (s) => s.split('/').map(encodeURIComponent).join('/');
const media = (folder, file, alt) => {
  const mp4 = `${folder}/${file}.mp4`;
  const jpg = `${folder}/${file}.jpg`;
  if (fs.existsSync(path.join(packDir, mp4))) return `<video src="${enc(mp4)}" poster="${enc(jpg)}" autoplay muted loop playsinline></video>`;
  if (fs.existsSync(path.join(packDir, jpg))) return `<img src="${enc(jpg)}" alt="${esc(alt)}" loading="lazy">`;
  return `<div class="none">暂无</div>`;
};
const CSS = `
:root{--bg:#111214;--card:#1a1b1f;--line:#2b2d33;--text:#e8e8e8;--muted:#8d919a;--gold:#d9b46a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.6 -apple-system,"PingFang SC",sans-serif}
header{padding:32px 24px 8px;max-width:1280px;margin:0 auto}h1{margin:0;font:600 26px/1.3 "Songti SC",serif;color:var(--gold)}
header p{color:var(--muted);margin:6px 0 0}main{max-width:1280px;margin:0 auto;padding:16px 24px 64px;display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px;align-items:start}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden;display:flex;flex-direction:column}
.pair{display:grid;grid-template-columns:1.6fr 1fr;gap:2px;background:#000}.pair figure{margin:0;position:relative;display:flex;align-items:center;justify-content:center;background:#000;min-height:150px}
.pair figcaption{position:absolute;left:6px;top:6px;font-size:11px;padding:1px 6px;border-radius:8px;background:#000a;color:#fff}
.pair img,.pair video{width:100%;height:100%;max-height:300px;object-fit:contain;display:block}
.none{color:var(--muted);font-size:12px}.body{padding:12px 14px 14px}.name{font:600 17px/1.3 "Songti SC",serif}
.meta{color:var(--muted);font-size:12px;margin:2px 0 8px}.desc{margin:0 0 6px}.when{color:#cfc3a3;font-size:13px;margin:0}
.when b{color:var(--gold);font-weight:600}code{background:#25272c;border-radius:4px;padding:0 5px;font-size:12px}
a{color:var(--gold)}.alias{color:var(--muted);font-size:12px;margin:6px 0 0}
.variants{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;padding:0 14px 14px}
.variant{background:#111;border-radius:6px;overflow:hidden}.vpair{display:grid;grid-template-columns:1.6fr 1fr;gap:1px;background:#000}
.vpair figure{margin:0;display:flex;align-items:center;justify-content:center;min-height:70px}.vpair img,.vpair video{width:100%;max-height:120px;object-fit:contain;display:block}
.vname{font-size:12px;padding:4px 8px;display:flex;justify-content:space-between;gap:6px}.vname span{color:var(--muted)}.genre{display:inline-block;font-size:13px;font-weight:600;padding:2px 10px;border-radius:999px;background:#c9a25a;color:#111;vertical-align:middle;margin-left:8px}.ghead{margin:28px 0 12px;font-size:18px}.packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
@media (max-width:480px){main{grid-template-columns:1fr;padding:12px 16px 48px}header{padding:24px 16px 4px}}`;

const cards = presets
  .map(
    (p) => `<article class="card">
  <div class="pair"><figure>${media(p.folder, 'ref', '参考')}<figcaption>参考 ${esc(p.ref ?? '')}</figcaption></figure><figure>${media(p.folder, 'preview', '预览')}<figcaption>预览</figcaption></figure></div>
  <div class="body"><div class="name">${esc(p.name)}</div><div class="meta">${esc(typeLabel(p.type))} · <code>${esc(p.folder)}/</code>${p.duration ? ` · ${p.duration}s` : ''}</div>
  <p class="desc">${esc(p.desc)}</p><p class="when"><b>什么时候用</b>　${esc(p.when)}</p>
  ${p.aliases?.length ? `<p class="alias">也可以叫：${esc(p.aliases.join('、'))}</p>` : ''}</div>
  ${
    p.variants?.length
      ? `<div class="variants">${p.variants
          .map(
            (v) => `<div class="variant"><div class="vpair"><figure>${media(`${p.folder}/variants`, `${v.name}-ref`, '参考')}</figure><figure>${media(`${p.folder}/variants`, v.name, '预览')}</figure></div><div class="vname">${esc(v.name)}<span>${esc(v.ref ?? '')}</span></div></div>`,
          )
          .join('')}</div>`
      : ''
  }
</article>`,
  )
  .join('\n');
fs.writeFileSync(
  path.join(packDir, 'index.html'),
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(pack.name)} · 风格预览</title><style>${CSS}</style></head><body>
<header><h1>${esc(pack.name)}${pack.genre ? ` <span class="genre">${esc(pack.genre)}</span>` : ''}</h1>${pack.tone ? `<p>${esc(pack.tone)} · 适合：${esc(pack.fitsFor ?? '')}</p>` : ''}<p>${esc(pack.reference?.note ?? '')} · ${presets.length} 个效果 · 左边是参考原片，右边是预览效果，下面一排是变体 · 规则见 <a href="style.md">style.md</a> · <a href="../index.html">← 所有风格</a></p></header>
<main>${cards}</main></body></html>\n`,
);

// 全部风格包总览
// 按内容类型分组（pack.json 的 genre）：拿到文稿先判断是哪一类，再从对应的风格包里挑
const GENRES = ['科技炫酷', '心理', '知识科普', '通用'];
const packDirs = fs
  .readdirSync(STYLES, {withFileTypes: true})
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(STYLES, d.name, 'pack.json')))
  .map((d) => ({d, pk: JSON.parse(fs.readFileSync(path.join(STYLES, d.name, 'pack.json'), 'utf8'))}));
const genreOf = (pk) => pk.genre ?? '未分类';
const packCard = ({d, pk}) => {
  const list = loadPresets(path.join(STYLES, d.name), pk);
  const cover = list.find((x) => x.type !== 'subtitles' && fs.existsSync(path.join(STYLES, d.name, x.folder, 'preview.jpg')));
  return `<a class="card" href="${enc(d.name)}/index.html" style="text-decoration:none;color:inherit">
  ${cover ? `<div class="pair" style="grid-template-columns:1fr"><figure><img src="${enc(`${d.name}/${cover.folder}/preview.jpg`)}" alt=""></figure></div>` : ''}
  <div class="body"><div class="name">${esc(pk.name)} <span class="genre">${esc(genreOf(pk))}</span></div><div class="meta"><code>${esc(d.name)}/</code> · ${list.length} 个条目</div>${pk.tone ? `<p class="desc">${esc(pk.tone)}<br>适合：${esc(pk.fitsFor ?? '')}</p>` : ''}<p class="desc">${esc(list.map((x) => x.name).join('、'))}</p></div></a>`;
};
const genres = [...GENRES, ...new Set(packDirs.map((x) => genreOf(x.pk)).filter((g) => !GENRES.includes(g)))];
const packs = genres
  .map((g) => {
    const inG = packDirs.filter((x) => genreOf(x.pk) === g);
    return inG.length ? `<h2 class="ghead">${esc(g)}</h2><div class="packs">${inG.map(packCard).join('\n')}</div>` : '';
  })
  .join('\n');
fs.writeFileSync(
  path.join(STYLES, 'index.html'),
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>风格库</title><style>${CSS}</style></head><body>
<header><h1>风格库</h1><p>按内容类型分组：拿到文稿先看它是哪一类（科技炫酷 / 心理 / 知识科普），再用对应风格包的效果；通用效果哪类都能配。每个风格包里每个效果一个文件夹，点名字就能在剪辑时直接引用。</p></header>
<main>${packs}</main></body></html>\n`,
);
console.log('done');
