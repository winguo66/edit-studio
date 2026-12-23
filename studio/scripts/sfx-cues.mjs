// 音效标记：node scripts/sfx-cues.mjs <项目>
// 按 effects/sound-effects/library.json 的配对规则（动效 → 剪映音效名），给成片里每个动效配一个音效，
// 输出「音效标记.srt」到用户文件夹：在剪映里「文本 → 本地字幕 → 导入」，照着标记放音效，删掉标记轨后导出。
// 同时把音效位置写回文稿（script.json 的 sfxCues），文稿.html 里每一行能看到配了什么音效。
// 个别位置想换：script.json 的 sfxOverrides[动效id] = {name: "…"}；不要音效就写 null。
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {STUDIO, docDir, readProject, resolveProject} from './lib.mjs';

const dir = resolveProject(process.argv[2]);
const project = readProject(dir);
const SCRIPT = path.join(dir, 'script.json');
const script = JSON.parse(fs.readFileSync(SCRIPT, 'utf8'));
const lib = JSON.parse(fs.readFileSync(path.resolve(STUDIO, '../effects/sound-effects/library.json'), 'utf8'));
const TYPE_NAME = {filmBurn: '胶片烧灼', titleCard: '章节标题卡', chapterGold: '章节金字', numberCard: '数字章节卡', medallions: '圆章', plaque: '金字横牌', highlightBox: '黄底黑字条', quoteBar: '名言条', flankTitle: '两侧巨字', labelTag: '中英标签', profilePage: '人物资料页'};
const SKIP = new Set(['broll', 'placeholder', 'avatar', 'iris']);
const ov = script.sfxOverrides ?? {};

const pick = (o) => {
  if (o.id in ov) return ov[o.id]?.name ?? null;
  const p = o.preset ?? TYPE_NAME[o.type] ?? '';
  return lib.pairing[p] ?? lib.pairing[p.split('·')[0]] ?? lib.pairing[TYPE_NAME[o.type]] ?? null;
};
const subs = project.subtitles.items;
const lineAt = (t) => (subs.find((s) => t >= s.start && t < s.end) ?? [...subs].reverse().find((s) => s.start <= t) ?? subs[0])?.id.split('_')[0];

const cues = [];
for (const o of project.overlays) {
  if (SKIP.has(o.type) || o.hidden) continue;
  const name = pick(o);
  if (!name) continue;
  const label = o.preset ?? TYPE_NAME[o.type] ?? o.type;
  if (o.type === 'medallions') {
    const items = String(o.params.items ?? '').split(/[,，]/);
    String(o.params.delays ?? '0').split(',').forEach((d, i) => cues.push({time: o.start + Number(d), name, fx: `${label}（第 ${i + 1} 个：${items[i] ?? ''}）`, id: o.id}));
  } else {
    cues.push({time: o.type === 'filmBurn' ? o.start + o.duration / 2 : o.start, name, fx: label, id: o.id});
  }
}
cues.sort((a, b) => a.time - b.time);
// 转场和别的动效几乎同时（< 0.25 秒）时只留转场的音效，避免两个声音撞在一起
const trans = cues.filter((c) => c.fx === '胶片烧灼' || c.fx.startsWith('胶片烧灼'));
for (let i = cues.length - 1; i >= 0; i--) {
  const c = cues[i];
  if (!trans.includes(c) && trans.some((t) => Math.abs(t.time - c.time) < 0.25)) cues.splice(i, 1);
}
for (const c of cues) c.line = lineAt(c.time);

const ts = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const tc = (t, fps = project.meta.fps) => {
  const f = Math.round(t * fps);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(f / fps / 60))}:${p(Math.floor(f / fps) % 60)}:${p(f % fps)}`;
};
const srt = cues
  .map((c, i) => {
    const end = Math.min(c.time + 0.8, (cues[i + 1]?.time ?? 1e9) - 0.02);
    return `${i + 1}\n${ts(c.time)} --> ${ts(Math.max(end, c.time + 0.2))}\n🔊 ${c.name}（${c.fx}）\n`;
  })
  .join('\n');

script.sfxCues = cues.map(({time, name, fx, line}) => ({time: Math.round(time * 1000) / 1000, name, fx, line}));
fs.writeFileSync(SCRIPT, JSON.stringify(script, null, 1) + '\n');
fs.writeFileSync(path.join(dir, '音效标记.srt'), srt);
const deliver = docDir(dir);
if (deliver && fs.existsSync(deliver)) fs.writeFileSync(path.join(deliver, '音效标记.srt'), srt);
execFileSync('node', [path.join(STUDIO, 'scripts/script-doc.mjs'), dir], {stdio: 'ignore'});

console.log(`${cues.length} 个音效标记 → 音效标记.srt${deliver ? `（已放到 ${deliver}）` : ''}`);
for (const c of cues) console.log(`  ${tc(c.time)}  ${c.name.padEnd(12, '　')}  ${c.fx}`);
