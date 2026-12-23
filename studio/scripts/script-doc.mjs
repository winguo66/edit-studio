// 文稿页：node scripts/script-doc.mjs <项目>
// 读 projects/<项目>/script.json（AI 审定后的文稿），生成 projects/<项目>/文稿.html：
// 最终文稿表（一行一句，可试听）+ 删掉的内容（按原因）+ 需补录 + 待确认问题
import fs from 'node:fs';
import path from 'node:path';
import {docDir, readProject, resolveProject} from './lib.mjs';

const dir = resolveProject(process.argv[2]);
const project = readProject(dir);
const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));
const asset = project.assets[script.asset];
const fbFile = path.join(dir, 'feedback.json');
const feedback = fs.existsSync(fbFile) ? JSON.parse(fs.readFileSync(fbFile, 'utf8')) : [];
const fbOf = (id) => feedback.filter((f) => f.line === id);
const S = script.sentences;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const fmtDur = (t) => (t >= 60 ? `${Math.floor(t / 60)} 分 ${Math.round(t % 60)} 秒` : `${t.toFixed(1)} 秒`);

// 成片里这句的时长：句内超过 0.5 秒的停顿压到 0.2 秒
const spoken = (s) => {
  let d = s.end - s.start;
  const ws = s.words ?? [];
  for (let i = 1; i < ws.length; i++) {
    const gap = ws[i].s - ws[i - 1].e;
    if (gap > 0.5) d -= gap - 0.2;
  }
  return Math.max(0.3, d);
};
const kept = S.filter((s) => s.status === 'keep');
let total = 0;
kept.forEach((s, i) => {
  s._dur = spoken(s);
  total += s._dur + (i ? 0.15 : 0);
});
const cut = S.filter((s) => s.status !== 'keep');
const byReason = {};
for (const s of cut) (byReason[s.reason ?? '其他'] ??= []).push(s);
const rowOf = new Map(kept.map((s, i) => [s.id, i + 1]));
const keptInGroup = (g) => kept.find((s) => s.group === g);

const play = (s) => `<button class="play" data-s="${s.start.toFixed(2)}" data-e="${s.end.toFixed(2)}" title="试听 ${mmss(s.start)}">▶</button>`;
// 第五列「动效」：B roll（素材说明）+ 文字动效 + 转场 / 头像
const fxCell = (s) => {
  const parts = [];
  if (s.roll === 'B') parts.push(`<div class="broll"><span class="tag b">B roll</span>${esc(s.broll ?? '')}</div>`);
  for (const c of (script.sfxCues ?? []).filter((c) => c.line === s.id)) {
    parts.push(`<div class="fxline"><span class="fx snd">🔊 ${esc(c.name)}</span> <span class="fxd">${mmss(c.time)} · 配 ${esc(c.fx)}</span></div>`);
  }
  for (const f of s.fx ?? []) {
    const cls = f.kind === 'text' ? 'fx' : 'fx minor';
    parts.push(`<div class="fxline"><span class="${cls}">${esc(f.name)}</span>${f.detail ? ` <span class="fxd">${esc(f.detail)}</span>` : ''}</div>`);
  }
  return parts.join('') || '<span class="none">—</span>';
};
const hasText = (s) => (s.fx ?? []).some((f) => f.kind === 'text');
// 第六列「预览」：按语义分组，组内几行合并成一格，放一张分镜预览图
// 组的范围用句子 id 定义，换算成当前的行号（删句后行号会变，组不会乱）
const rowOfId = new Map(kept.map((s, i) => [s.id, i + 1]));
const startOfId = new Map(script.sentences.map((s) => [s.id, s.start]));
const groupAt = new Map();
for (const g of script.groups ?? []) {
  const inside = kept.map((s, i) => [s, i + 1]).filter(([s]) => s.start >= startOfId.get(g.lines[0]) - 0.001 && s.start <= startOfId.get(g.lines[1]) + 0.001);
  if (inside.length) groupAt.set(inside[0][1], {...g, rows: [inside[0][1], inside[inside.length - 1][1]]});
}
const sbFile = (g) => path.join(dir, 'storyboard', `${g.id}.jpg`);
const previewCell = (n) => {
  const g = groupAt.get(n);
  if (!g) return '';
  const span = g.rows[1] - g.rows[0] + 1;
  const img = fs.existsSync(sbFile(g)) ? `<img src="__IMG__${g.id}.jpg?v=${Math.round(fs.statSync(sbFile(g)).mtimeMs)}" alt="${esc(g.title)}" >` : '<div class="noimg">还没渲染</div>';
  return `<td class="pv" rowspan="${span}"><div class="pvbox"><div class="gid">${esc(g.id)} · ${esc(g.title)}</div>${img}<div class="gsum">${esc(g.summary ?? '')}</div></div></td>`;
};
const grouped = (script.groups ?? []).length > 0;
const planned = kept.some((s) => s.fx?.length || s.roll === 'B') || (script.sfxCues ?? []).length > 0;
const rows = kept
  .map(
    (s, i) => `<tr class="${s.section ? 'sec-start' : ''}${groupAt.has(i + 1) && i ? ' grp-start' : ''}">
  <td class="n">${i + 1}</td>
  <td class="txt">${s.section ? `<div class="sec">${esc(s.section)}</div>` : ''}${esc(s.text)}${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}${s.retakeCount ? `<div class="note">这句录了 ${s.retakeCount} 遍，用的是第 ${s.retakeCount} 遍</div>` : ''}${fbOf(s.id)
    .map((f) => `<div class="fb ${f.status === 'done' ? 'done' : ''}">💬 ${esc(f.text)}${f.reply ? `<div class="fbr">AI：${esc(f.reply)}</div>` : ''}</div>`)
    .join('')}</td>
  <td class="dur">${s._dur.toFixed(1)}s</td>
  <td class="src">${play(s)}<span>${mmss(s.start)}</span></td>
  ${planned ? `<td class="fxc${hasText(s) ? ' on' : ''}">${fxCell(s)}</td>` : ''}
  ${grouped ? previewCell(i + 1) : ''}
</tr>`,
  )
  .join('\n');

const cutBlocks = Object.entries(byReason)
  .map(
    ([reason, list]) => `<div class="card">
  <div class="label">${esc(reason)} · ${list.length} 处</div>
  <ul class="cutlist">${list
    .map((s) => {
      const k = s.ref ? kept.find((x) => x.id === s.ref) : s.group && keptInGroup(s.group);
      return `<li>${play(s)}<span class="t">${mmss(s.start)}</span><span class="x">${esc(s.raw ? s.raw.replace(/\s+/g, '') : s.text)}</span>${k ? `<span class="keep">→ 用的是第 ${rowOf.get(k.id)} 行那遍</span>` : ''}${s.note ? `<span class="keep">${esc(s.note)}</span>` : ''}</li>`;
    })
    .join('')}</ul>
</div>`,
  )
  .join('\n');

const list = (arr, cls) => (arr?.length ? `<ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">无</p>');

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(project.meta.name)} · 文稿</title>
<style>
:root{--bg:#111214;--surface:#191a1e;--surface-2:#202227;--line:#2c2e34;--text:#e9e9ea;--muted:#9a9ea8;--gold:#dcb872;--gold-soft:#dcb87222;--red:#e2876a;--red-soft:#e2876a1f;--green:#7fc9b0;--blue:#8fa8ff;color-scheme:dark}
@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){--bg:#f6f4ef;--surface:#fff;--surface-2:#f3f0e9;--line:#e4dfd4;--text:#1f1e1c;--muted:#6f6b63;--gold:#9a7330;--gold-soft:#9a73301a;--red:#c4583a;--red-soft:#c4583a14;--green:#2f8a6d;--blue:#4d63c9;color-scheme:light}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.75 -apple-system,"PingFang SC",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:980px;margin:0 auto;padding:48px 24px 120px}
h1{font:700 30px/1.3 "Songti SC",serif;margin:0 0 6px}h2{font:700 21px/1.3 "Songti SC",serif;margin:56px 0 12px}
.sub{color:var(--muted);margin:0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:24px 0}
.stat{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 16px}.stat b{display:block;font:600 22px/1.3 ui-monospace,"SF Mono",Menlo,monospace;color:var(--gold)}.stat span{color:var(--muted);font-size:13px}
.table-wrap{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--surface)}
table{width:100%;border-collapse:collapse}th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:var(--surface-2);color:var(--muted);font-weight:600;font-size:13px;position:sticky;top:0}tr:last-child td{border-bottom:none}
td.txt{min-width:240px}td.n{width:40px;color:var(--muted);font:600 12px/2 ui-monospace,Menlo,monospace}td.txt{font-size:16px;line-height:1.7}
td.dur{width:64px;font:600 13px/2 ui-monospace,Menlo,monospace;color:var(--green);white-space:nowrap}
td.src{width:96px;white-space:nowrap;color:var(--muted);font:12px/2 ui-monospace,Menlo,monospace}
tr.sec-start td{border-top:2px solid var(--gold)}.sec{font-size:12px;font-weight:600;color:var(--gold);letter-spacing:.06em;margin-bottom:2px}
.note{font-size:12.5px;color:var(--muted);margin-top:2px}
tr.playing td{background:var(--gold-soft)}
.play{width:24px;height:24px;border-radius:50%;border:1px solid var(--line);background:var(--surface-2);color:var(--text);font-size:10px;cursor:pointer;margin-right:6px;vertical-align:middle}
.play:hover{border-color:var(--gold);color:var(--gold)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 18px;margin:12px 0}
.label{font-size:13px;font-weight:600;color:var(--red);margin-bottom:6px}
.cutlist{list-style:none;padding:0;margin:0}.cutlist li{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;padding:6px 0;border-bottom:1px dashed var(--line)}.cutlist li:last-child{border-bottom:none}
.cutlist .t{font:12px ui-monospace,Menlo,monospace;color:var(--muted)}.cutlist .x{text-decoration:line-through;color:var(--muted)}.cutlist .keep{font-size:12.5px;color:var(--green)}
.todo li,.ask li{margin:6px 0}.ask li::marker{color:var(--blue)}.todo li::marker{color:var(--red)}
.muted{color:var(--muted)}.hint{color:var(--muted);font-size:13px;margin:8px 0 0}
.table-wrap{overflow-x:auto}td.fxc{min-width:200px;font-size:13px;line-height:1.6}td.fxc.on{background:var(--gold-soft)}
.fx{display:inline-block;padding:0 7px;border-radius:6px;font-weight:600;color:var(--gold);background:var(--gold-soft)}td.fxc.on .fx{background:var(--surface)}
.fx.snd{color:var(--blue);background:color-mix(in srgb,var(--blue) 14%,transparent)}.fx.minor{color:var(--muted);background:var(--surface-2);font-weight:500}.fxd{color:var(--text)}.fxline+.fxline,.broll+.fxline{margin-top:4px}
.tag{display:inline-block;padding:0 6px;border-radius:5px;font:700 11px/1.7 ui-monospace,Menlo,monospace;margin-right:6px}.tag.b{color:var(--bg);background:var(--red)}
.none{color:var(--muted)}
.rhythm{display:flex;gap:2px;margin:6px 0 6px}.rhythm span{flex:1;height:14px;border-radius:2px;background:var(--surface-2)}.rhythm span.on{background:var(--gold)}.rhythm span.b{background:var(--red)}
.gold{color:var(--gold)}.redt{color:var(--red)}
main{max-width:1240px}td.pv{width:170px;min-width:150px;padding:10px;vertical-align:top;border-left:1px solid var(--line);background:var(--surface-2)}
.pvbox{position:sticky;top:44px}.pv img{width:100%;border-radius:8px;display:block;border:1px solid var(--line);cursor:zoom-in}
.gid{font-size:12px;font-weight:600;color:var(--gold);margin-bottom:6px;line-height:1.4}.gsum{font-size:12px;color:var(--muted);margin-top:6px;line-height:1.5}
.noimg{aspect-ratio:9/16;display:grid;place-items:center;border:1px dashed var(--line);border-radius:8px;color:var(--muted);font-size:12px}
tr.grp-start td{border-top:2px solid color-mix(in srgb,var(--gold) 35%,transparent)}
#zoom{position:fixed;inset:0;background:#000c;display:none;align-items:center;justify-content:center;z-index:9;cursor:zoom-out}#zoom img{max-height:92vh;max-width:92vw;border-radius:10px}
.fb{margin-top:6px;padding:6px 10px;border-left:3px solid var(--red);background:var(--red-soft);font-size:13px;border-radius:0 6px 6px 0}.fb.done{opacity:.55;border-left-color:var(--green)}.fbr{color:var(--green);margin-top:3px}
.log{list-style:none;padding:0;margin:0}.log li{padding:8px 0;border-bottom:1px dashed var(--line)}.log li:last-child{border-bottom:none}.log .t{font:12px ui-monospace,Menlo,monospace;color:var(--muted);margin-right:10px}
@media (max-width:640px){main{padding:28px 16px 80px}td.src span{display:none}td.src{width:40px}}
</style></head><body><main>
<h1>${esc(project.meta.name)} · 文稿</h1>
<p class="sub">整理后的最终文稿，一行一句。点 ▶ 试听原声（删掉的句子也能听）。${planned ? '第五列是动效和 B roll 方案（大部分行故意留空），第六列是按语义分组的粗略预览图，点图片可以放大。' : '这一版只对文稿；动效下一步再定。'}</p>
<div class="stats">
  <div class="stat"><b>${mmss(script.duration)}</b><span>原始录音</span></div>
  <div class="stat"><b>${mmss(total)}</b><span>整理后（估算）</span></div>
  <div class="stat"><b>${kept.length}</b><span>保留的句子</span></div>
  <div class="stat"><b>${cut.length}</b><span>删掉的片段</span></div>
  ${planned ? `<div class="stat"><b>${kept.filter(hasText).length}</b><span>文字动效</span></div><div class="stat"><b>${kept.filter((s, i) => s.roll === 'B' && kept[i - 1]?.roll !== 'B').length}</b><span>B roll 段</span></div>${script.sfxCues?.length ? `<div class="stat"><b>${script.sfxCues.length}</b><span>音效（在剪映里加）</span></div>` : ''}` : ''}
</div>
${script.resolved?.length ? `<p class="hint">已确认：${esc(script.resolved.join('；'))}</p>` : ''}
${script.questions?.length ? `<h2>需要你确认</h2><div class="card">${list(script.questions, 'ask')}</div>` : ''}
${script.retakesNeeded?.length ? `<h2>需补录</h2><div class="card">${list(script.retakesNeeded, 'todo')}</div>` : ''}
<h2>最终文稿</h2>
${planned ? `<div class="rhythm" title="每一格是一句，金色 = 有文字动效，红色 = B roll">${kept.map((s, i) => `<span class="${hasText(s) ? 'on' : s.roll === 'B' ? 'b' : ''}" title="第 ${i + 1} 行"></span>`).join('')}</div>
<p class="hint" style="margin:0 0 12px">节奏条：每一格是一句话，<b class="gold">金色</b> = 有文字动效，<b class="redt">红色</b> = B roll。${esc(script.rhythm ?? '')}</p>` : ''}
<div class="table-wrap"><table><thead><tr><th>#</th><th>文稿</th><th>时长</th><th>原位置</th>${planned ? '<th>动效</th>' : ''}${grouped ? '<th>预览（按语义分组）</th>' : ''}</tr></thead><tbody>
${rows}
</tbody></table></div>
<p class="hint">时长按逐字时间计算，句内超过 0.5 秒的停顿按压到 0.2 秒算。</p>
${script.log?.length ? `<h2>修改记录</h2><div class="card"><ul class="log">${[...script.log]
  .reverse()
  .map((l) => `<li><span class="t">${esc(l.time)}</span>${l.note ? `<b>${esc(l.note)}</b>` : ''}${l.absorbed?.length ? `<div class="muted">从工作台回收：${esc(l.absorbed.join('；'))}</div>` : ''}</li>`)
  .join('')}</ul></div>` : ''}
<h2>删掉的内容</h2>
${cutBlocks || '<p class="muted">无</p>'}
<p class="hint">转写模型：${esc(script.model ?? '')} · 素材：${esc(path.basename(asset.source))}${asset.audio ? ` + ${esc(path.basename(asset.audio.source))}（已对齐，偏移 ${asset.audio.offset}s）` : ''}</p>
</main>
<div id="zoom"><img alt=""></div>
<audio id="au" src="__AUDIO__" preload="auto"></audio>
<script>
const au = document.getElementById('au');
const SHIFT = __SHIFT__; // 文稿时间（视频时间）→ 这个音频文件里的时间
let stopAt = null, row = null;
const zoom = document.getElementById('zoom');
zoom.addEventListener('click', () => (zoom.style.display = 'none'));
document.addEventListener('click', (e) => {
  const im = e.target.closest('td.pv img');
  if (im) { zoom.querySelector('img').src = im.src; zoom.style.display = 'flex'; return; }
  const b = e.target.closest('.play'); if (!b) return;
  if (row) row.classList.remove('playing');
  row = b.closest('tr'); if (row) row.classList.add('playing');
  au.currentTime = Number(b.dataset.s) + SHIFT; stopAt = Number(b.dataset.e) + SHIFT + 0.15; au.play();
});
au.addEventListener('timeupdate', () => { if (stopAt && au.currentTime >= stopAt) { au.pause(); stopAt = null; if (row) row.classList.remove('playing'); } });
</script>
</body></html>
`;
// 工作台里的一份：用代理视频的声音，时间不用换算
fs.writeFileSync(path.join(dir, '文稿.html'), html.replaceAll('__IMG__', 'storyboard/').replace('__AUDIO__', encodeURI(asset.proxy)).replace('__SHIFT__', '0'));
// 用户文件夹里的一份（02_script/，老项目在根）：用用户自己的外录音频（没有就用原视频），预览图复制到「文稿预览」
const deliver = docDir(dir);
if (deliver && fs.existsSync(deliver)) {
  const srcAudio = asset.audio ? path.resolve(dir, asset.audio.source) : path.resolve(dir, asset.source);
  const rel = path.relative(deliver, srcAudio);
  const audioUrl = rel.startsWith('..') ? `file://${encodeURI(srcAudio)}` : encodeURI(rel);
  const shift = asset.audio ? -asset.audio.offset : 0; // 视频时间 = 音频时间 + offset
  const sbDir = path.join(dir, 'storyboard');
  if (fs.existsSync(sbDir)) {
    const outImg = path.join(deliver, '文稿预览');
    fs.mkdirSync(outImg, {recursive: true});
    for (const f of fs.readdirSync(sbDir)) if (f.endsWith('.jpg')) fs.copyFileSync(path.join(sbDir, f), path.join(outImg, f));
  }
  // 同一个文件夹里有几个项目时，用 project.docName 区分（默认 文稿.html）
  fs.writeFileSync(path.join(deliver, project.docName ?? '文稿.html'), html.replaceAll('__IMG__', '文稿预览/').replace('__AUDIO__', audioUrl).replace('__SHIFT__', String(shift)));
}
console.log(`文稿.html：保留 ${kept.length} 句，删掉 ${cut.length} 处，估算 ${fmtDur(total)}`);
