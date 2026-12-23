// 从转写生成文稿初稿：node scripts/make-script.mjs <项目> [素材id]
// 输出 projects/<项目>/script.json：按标点 / 停顿切句，自动标出疑似重录（之后由 AI 逐句审定）
import fs from 'node:fs';
import path from 'node:path';
import {readProject, resolveProject} from './lib.mjs';

const dir = resolveProject(process.argv[2]);
const project = readProject(dir);
const assetId = process.argv[3] ?? Object.keys(project.assets).find((k) => project.assets[k].kind === 'video');
const tr = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts', `${assetId}.json`), 'utf8'));

const PUNCT = /[，。！？、,.!?;；:：“”"‘’…]/g;
const END = /[。！？!?]/;
const SOFT = /[，、,;；:：]/;
const clean = (s) => s.replace(PUNCT, '').trim();

// ---- 切句：句末标点必断；逗号处句子够长就断；停顿 > 0.7s 必断；太长强制断 ----
const sentences = [];
let cur = [];
const flush = () => {
  if (!cur.length) return;
  const text = cur.map((w) => w.text).join('');
  if (clean(text)) sentences.push({start: cur[0].start, end: cur[cur.length - 1].end, raw: text, words: cur.map((w) => ({t: w.text, s: w.start, e: w.end}))});
  cur = [];
};
for (const w of tr.words) {
  if (cur.length && w.start - cur[cur.length - 1].end > 0.7) flush();
  cur.push(w);
  const len = clean(cur.map((x) => x.text).join('')).length;
  if (END.test(w.text) || (SOFT.test(w.text) && len >= 14) || len >= 34) flush();
}
flush();

// ---- 疑似重录：和后面 4 句内的某句高度相似（或是它的开头），就标成「重录」，保留后面那遍 ----
const bigrams = (s) => {
  const a = Array.from(clean(s));
  const m = new Map();
  for (let i = 0; i < a.length - 1; i++) m.set(a[i] + a[i + 1], (m.get(a[i] + a[i + 1]) ?? 0) + 1);
  return m;
};
const dice = (x, y) => {
  const A = bigrams(x);
  const B = bigrams(y);
  let inter = 0;
  let total = 0;
  for (const [k, v] of A) {
    inter += Math.min(v, B.get(k) ?? 0);
    total += v;
  }
  for (const v of B.values()) total += v;
  return total ? (2 * inter) / total : 0;
};
let gid = 0;
sentences.forEach((s, i) => {
  s.id = `s${String(i + 1).padStart(3, '0')}`;
  s.text = clean(s.raw);
  s.status = 'keep';
});
for (let i = 0; i < sentences.length; i++) {
  const a = sentences[i];
  for (let j = i + 1; j <= Math.min(i + 4, sentences.length - 1); j++) {
    const b = sentences[j];
    const head = a.text.length >= 4 && b.text.startsWith(a.text.slice(0, Math.min(6, a.text.length)));
    if (dice(a.text, b.text) > 0.6 || head) {
      const g = a.group ?? b.group ?? `g${++gid}`;
      a.group = g;
      b.group = g;
      a.status = 'cut';
      a.reason = '重录';
      break;
    }
  }
}

const out = {
  asset: assetId,
  source: tr.source,
  model: tr.model,
  duration: tr.duration,
  note: '自动初稿：status / reason / group / text 需要 AI 逐句审定后再给用户看',
  sentences,
};
fs.writeFileSync(path.join(dir, 'script.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${sentences.length} 句，疑似重录 ${sentences.filter((s) => s.status === 'cut').length} 句`);
