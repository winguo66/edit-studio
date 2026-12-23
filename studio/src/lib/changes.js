import {EFFECTS} from '../remotion/effects/index.js';
import {layoutClips} from '../remotion/timeline.js';

// 比较 AI 改之前 / 之后的项目，给工作台用：
//   summary  一句话说明改了什么（「新加 2 个动效 · 改了 3 条字幕」）
//   ids      要在时间线上闪一下的元素 id（新加的、内容改了的；整体跟着挪的不闪，免得满屏都在闪）
//   firstAt  第一处改动在成片的第几秒（点提示跳过去）
// 视频片段的 id 是按顺序编号的（build-edit 生成 c001、c002…），删掉前面一段后面的编号全变，
// 所以片段按「素材 + 入点 + 出点」比较，而不是按 id。
const TIME_KEYS = new Set(['start', 'duration', 'end', 'track', 'at']);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function diffById(before = [], after = []) {
  const old = new Map(before.map((x) => [x.id, x]));
  const added = [];
  const edited = [];
  const moved = [];
  for (const x of after) {
    const o = old.get(x.id);
    if (!o) added.push(x);
    else if (!same(o, x)) {
      const keys = new Set([...Object.keys(o), ...Object.keys(x)].filter((k) => !same(o[k], x[k])));
      ([...keys].every((k) => TIME_KEYS.has(k)) ? moved : edited).push(x);
    }
    old.delete(x.id);
  }
  return {added, edited, moved, removed: [...old.values()]};
}

export function diffProjects(prev, next) {
  if (!prev || !next) return null;
  const parts = [];
  const ids = [];
  const times = [];
  // labelOf：只动了一个时写出它的名字（「改了 1 个动效（两侧大字）」）
  const count = (d, unit, name, labelOf = null) => {
    const one = (list) => (labelOf && list.length === 1 ? `（${labelOf(list[0])}）` : '');
    if (d.added.length) parts.push(`新加 ${d.added.length} ${unit}${name}${one(d.added)}`);
    if (d.edited.length) parts.push(`改了 ${d.edited.length} ${unit}${name}${one(d.edited)}`);
    if (d.removed.length) parts.push(`删了 ${d.removed.length} ${unit}${name}${one(d.removed)}`);
    // 少量挪动才单独说、单独闪；大批一起挪（前面剪辑变了，后面整体跟着走）只说一句
    if (d.moved.length && d.moved.length <= 5) parts.push(`挪了 ${d.moved.length} ${unit}${name}${one(d.moved)}`);
    const flash = [...d.added, ...d.edited, ...(d.moved.length <= 5 ? d.moved : [])];
    ids.push(...flash.map((x) => x.id));
    times.push(...flash.map((x) => x.start ?? x.at).filter((t) => t != null));
    return d.moved.length > 5;
  };

  const rippleFx = count(diffById(prev.overlays, next.overlays), '个', '动效', (o) => EFFECTS[o.type]?.label ?? o.type);
  const rippleSub = count(diffById(prev.subtitles?.items, next.subtitles?.items), '条', '字幕');
  count(diffById(prev.sfx, next.sfx), '个', '音效');

  const key = (c) => `${c.asset}|${c.in}|${c.out}|${c.scale ?? 1}|${c.zoomTo ?? 1}|${c.x ?? 0}|${c.y ?? 0}`;
  const oldClips = new Set((prev.clips ?? []).map(key));
  const newClips = new Set((next.clips ?? []).map(key));
  const laid = layoutClips(next);
  const changedClips = laid.filter((c) => !oldClips.has(key(c)));
  const goneClips = (prev.clips ?? []).filter((c) => !newClips.has(key(c))).length;
  if (changedClips.length || goneClips) {
    parts.push(`剪辑改了 ${Math.max(changedClips.length, goneClips)} 处`);
    ids.push(...changedClips.map((c) => c.id));
    times.push(...changedClips.map((c) => c.start));
  }
  if (rippleFx || rippleSub) parts.push('后面的字幕 / 动效跟着挪了');
  if (!same(prev.grade, next.grade)) parts.push('调了颜色');
  if (!same(prev.music, next.music)) parts.push('改了背景音乐');
  if (!same(prev.subtitles?.style, next.subtitles?.style)) parts.push('改了字幕样式');

  return {
    summary: parts.length ? parts.join(' · ') : '改了项目设置',
    ids,
    firstAt: times.length ? Math.min(...times) : null,
  };
}
