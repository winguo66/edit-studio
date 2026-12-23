import {layoutClips} from '../remotion/timeline.js';
import {round2, uid} from './util.js';

const PUNCT = /[，。！？、,.!?;；:：“”"‘’…]+/g;
const hasPunct = (s) => /[，。！？、,!?;；:：…]/.test(s);

const clean = (ws) => ws.map((w) => w.text).join('').replace(PUNCT, '');
const latinEnd = (w) => /[A-Za-z0-9]$/.test(w.text);
const latinStart = (w) => /^[A-Za-z0-9]/.test(w.text);

// 词级时间戳 → 字幕行：遇标点/长停顿断开；超长时在停顿最大处断开，且不拆英文单词
function splitWords(words, maxChars, maxGap) {
  const lines = [];
  let cur = [];
  const flush = (ws) => {
    const text = clean(ws).trim();
    if (text) lines.push({start: ws[0].start, end: ws[ws.length - 1].end, text});
  };
  for (const w of words) {
    if (cur.length && w.start - cur[cur.length - 1].end > maxGap) {
      flush(cur);
      cur = [];
    }
    cur.push(w);
    if (hasPunct(w.text)) {
      flush(cur);
      cur = [];
    } else if (clean(cur).length > maxChars) {
      // 停顿越长越好；没有明显停顿时尽量从中间断，两行长度均衡
      const half = clean(cur).length / 2;
      let best = -1;
      let bestScore = -Infinity;
      for (let k = 1; k < cur.length; k++) {
        const before = clean(cur.slice(0, k)).length;
        if (before < 4 || before > maxChars) continue;
        if (latinEnd(cur[k - 1]) && latinStart(cur[k])) continue;
        const score = cur[k].start - cur[k - 1].end - 0.02 * Math.abs(before - half);
        if (score > bestScore) {
          bestScore = score;
          best = k;
        }
      }
      if (best < 0) best = cur.length - 1;
      flush(cur.slice(0, best));
      cur = cur.slice(best);
    }
  }
  if (cur.length) flush(cur);
  return lines;
}

// 根据时间线上的片段，把每个素材的转写映射成成片时间轴上的字幕
export function subtitlesFromTranscripts(project, transcripts, {maxChars = 16, maxGap = 0.45} = {}) {
  const items = [];
  for (const clip of layoutClips(project)) {
    const tr = transcripts[clip.asset];
    if (!tr) continue;
    const words = tr.words.filter((w) => w.start >= clip.in - 0.05 && w.end <= clip.out + 0.05);
    for (const line of splitWords(words, maxChars, maxGap)) {
      const s = Math.max(line.start, clip.in);
      const e = Math.min(line.end, clip.out);
      if (e - s < 0.1) continue;
      items.push({id: uid('s'), start: round2(clip.start + s - clip.in), end: round2(clip.start + e - clip.in), text: line.text});
    }
  }
  // 字幕之间的小空隙补齐，避免闪烁
  for (let i = 0; i < items.length; i++) {
    const next = items[i + 1];
    const target = next ? Math.min(next.start, items[i].end + 0.4) : items[i].end + 0.3;
    if (target > items[i].end) items[i].end = round2(target);
  }
  return items;
}
