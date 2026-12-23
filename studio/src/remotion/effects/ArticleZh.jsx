import {AbsoluteFill, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';

// 报道翻译卡：引用英文报道时——
//   整页是英文原文（白纸 + 衬线正文 + 红色小标题，照 Yahoo 文章页的样子）→ 先给整页 0.6 秒 → 推近到关键句
//   → 关键句的英文从左往右「擦掉」变成中文 → 荧光笔刷过中文。观众是中国观众，只有关键句变中文，其余保持原文证明出处。
// 排版是自己算的：按词换行，字宽用 canvas measureText 量（和 DOM 渲染同一字体），所以关键句的位置、擦除框、荧光笔都精确对上。

const SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';
const TOKEN = /[⺀-鿿＀-￯　-〿]|[^\s⺀-鿿＀-￯　-〿]+|\s+/g;
const isCjk = (s) => /[⺀-鿿＀-￯　-〿]/.test(s);
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9⺀-鿿]/g, '');

let _ctx = null;
const measure = (text, font) => {
  if (typeof document === 'undefined') return text.length * 16;
  if (!_ctx) _ctx = document.createElement('canvas').getContext('2d');
  _ctx.font = font;
  return _ctx.measureText(text).width;
};

// 段落 → 行（按词换行）；每个 token 带它在行里的 x 和宽。结果按参数缓存：每帧重排 + 量几百个词的宽度会让播放卡
const layoutCache = new Map();
function layout(paras, fs, maxW, fontOf, atomic) {
  const key = JSON.stringify([paras, fs, maxW, atomic ?? null]);
  if (layoutCache.has(key)) return layoutCache.get(key);
  const lines = [];
  const re = atomic ? new RegExp(atomic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '|' + TOKEN.source, 'g') : TOKEN;
  paras.forEach((para, pi) => {
    const toks = para.match(re) ?? [];
    let cur = [];
    let x = 0;
    const flush = () => {
      while (cur.length && cur[cur.length - 1].space) cur.pop();
      if (cur.length) lines.push({toks: cur, para: pi, first: !lines.length || lines[lines.length - 1].para !== pi, w: cur[cur.length - 1].x + cur[cur.length - 1].w});
      cur = [];
      x = 0;
    };
    for (const tk of toks) {
      const space = /^\s+$/.test(tk);
      const w = space ? measure(' ', fontOf(tk)) * tk.length : measure(tk, fontOf(tk));
      if (!space && x + w > maxW + 0.5 && cur.length) flush();
      if (space && !cur.length) continue;
      cur.push({t: tk, space, x, w, n: norm(tk)});
      x += w;
    }
    flush();
  });
  if (layoutCache.size > 50) layoutCache.clear();
  layoutCache.set(key, lines);
  return lines;
}

export const ArticleZh = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const fs = p.fontSize;
  const lineH = fs * p.lineHeight;
  const pad = fs * 2.2;
  const pageW = W;
  const maxW = pageW - pad * 2;
  const bodyFont = (tk) => (isCjk(tk) ? `${fs}px ${FONTS.song}` : `${fs}px ${SERIF}`);
  const paras = String(p.paras).split('/').map((s) => s.trim()).filter(Boolean);
  const lines = layout(paras, fs, maxW, bodyFont);
  const headerH = pad * 0.8 + fs * 0.9 + fs * 1.5 + fs * 0.5 + (p.heading ? fs * 1.5 + fs * 0.5 : 0);
  const paraGap = fs * 0.7;
  let y = headerH;
  const rows = lines.map((l, i) => {
    if (l.first && i > 0) y += paraGap;
    const r = {...l, y};
    y += lineH;
    return r;
  });
  const pageH = y + pad;
  // 关键句（英文）在哪几行：按去掉标点的词序列找
  const want = (String(p.key ?? '').match(TOKEN) ?? []).map(norm).filter(Boolean);
  const rects = [];
  let keyCenter = {x: pageW / 2, y: headerH + lineH};
  if (want.length) {
    const all = rows.flatMap((r, ri) => r.toks.map((tk, ti) => ({...tk, ri, ti})).filter((tk) => tk.n));
    let hit = -1;
    for (let i = 0; i + want.length <= all.length; i++) {
      let ok = true;
      for (let k = 0; k < want.length; k++) if (all[i + k].n !== want[k]) { ok = false; break; }
      if (ok) { hit = i; break; }
    }
    if (hit >= 0) {
      const byRow = new Map();
      for (let k = 0; k < want.length; k++) {
        const a = all[hit + k];
        if (!byRow.has(a.ri)) byRow.set(a.ri, [a, a]);
        byRow.get(a.ri)[1] = a;
      }
      for (const [ri, [a, b]] of byRow) rects.push({x: pad + a.x, y: rows[ri].y, w: b.x + b.w - a.x, h: lineH, lineRight: pad + rows[ri].w});
      // 跨行时中文放在最宽的那一段上（从行尾开始的句子第一段只有一两个词），镜头对准那一段
      const host = rects.reduce((m, r) => (r.w > m.w ? r : m), rects[0]);
      rects.sort((p1, p2) => (p1 === host ? -1 : p2 === host ? 1 : p1.y - p2.y));
      keyCenter = {x: host.x + host.w / 2, y: host.y + lineH / 2};
    }
  }
  // 英文擦掉 → 中文露出 → 荧光笔
  const eraseAt = p.hold + p.zoomDur + p.eraseDelay;
  const erase = progress(frame, eraseAt * fps, Math.max(1, p.eraseDur * fps));
  const hlAt = eraseAt + p.eraseDur + p.hlDelay;
  const hl = progress(frame, hlAt * fps, Math.max(1, p.hlDur * fps));
  const fadeIn = 1; // 硬切进（和 B roll 一样）：淡入那几帧会露出底下的口播
  const fadeOut = 1; // 出场也硬切：淡出那几帧同样露口播
  const zh = String(p.zh ?? '');
  // 中文要「在行里」：关键句所在的段落按「英文换成中文」重排一版（后面的词自然顶上来），擦除时这一段从英文版淡到中文版
  const keyStr = String(p.key ?? '');
  const pi = paras.findIndex((q) => keyStr && q.includes(keyStr));
  const parasNew = paras.map((q, i) => (i === pi ? q.replace(keyStr, zh) : q));
  const linesNew = layout(parasNew, fs, maxW, bodyFont, zh || null);
  let y2 = headerH;
  const rowsNew = linesNew.map((l, i) => {
    if (l.first && i > 0) y2 += paraGap;
    const r = {...l, y: y2};
    y2 += lineH;
    return r;
  });
  // 中文版里中文在哪一行（跨行时取第一行那一段）
  let zhRect = null;
  if (zh) {
    for (const r of rowsNew) {
      const tk = r.toks.find((x) => x.t === zh);
      if (tk) {
        zhRect = {x: pad + tk.x, y: r.y, w: tk.w};
        break;
      }
    }
  }
  // 擦除时镜头跟着中文的位置轻轻平移（重排后中文可能换了行）
  if (zhRect) keyCenter = {x: keyCenter.x + (zhRect.x + zhRect.w / 2 - keyCenter.x) * erase, y: keyCenter.y + (zhRect.y + lineH / 2 - keyCenter.y) * erase};
  // 镜头：整页（居中、缩到画面高的 88%）→ 推近到关键句（关键句中心停在画面 46% 高；纸的左右边不进画面）
  const s0 = Math.min(1, (H * 0.88) / pageH);
  const s1 = p.zoom;
  const z = Easing.out(Easing.quad)(progress(frame, p.hold * fps, Math.max(1, p.zoomDur * fps)));
  const s = s0 + (s1 - s0) * z;
  const tx0 = (W - pageW * s0) / 2;
  const ty0 = (H - pageH * s0) / 2;
  const tx1 = Math.min(0, Math.max(W - pageW * s1, W * 0.5 - keyCenter.x * s1));
  const ty1 = H * 0.46 - keyCenter.y * s1;
  const tx = tx0 + (tx1 - tx0) * z;
  const ty = ty0 + (ty1 - ty0) * z;
  const totalErase = rects.reduce((a, r) => a + r.w, 0);
  let eraseLeft = erase * totalErase;
  const rowEl = (r, i, opacity) => (
    <div key={i} style={{position: 'absolute', left: pad, top: r.y, height: lineH, width: maxW, opacity}}>
      {r.toks.filter((tk) => !tk.space).map((tk, ti) => (
        <span key={ti} style={{position: 'absolute', left: tk.x, top: 0, font: bodyFont(tk.t), lineHeight: `${lineH}px`, whiteSpace: 'pre'}}>{tk.t}</span>
      ))}
    </div>
  );
  return (
    <AbsoluteFill style={{background: '#0d0d10', opacity: fadeIn * fadeOut}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: pageW, height: pageH, background: '#fff', transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${s})`, boxShadow: '0 30px 80px rgba(0,0,0,0.6)', color: '#1a1a1a'}}>
        <div style={{position: 'absolute', left: pad, top: pad * 0.8, fontFamily: FONTS.hei, fontSize: fs * 0.62, letterSpacing: '0.04em', color: '#6a3fd8', fontWeight: 700}}>{p.source}</div>
        <div style={{position: 'absolute', left: pad, top: pad * 0.8 + fs * 0.9, fontFamily: FONTS.hei, fontWeight: 700, fontSize: fs * 1.1, lineHeight: 1.35, color: '#111', whiteSpace: 'pre'}}>{p.headline}</div>
        {p.heading ? <div style={{position: 'absolute', left: pad, top: pad * 0.8 + fs * 0.9 + fs * 1.5 + fs * 0.5, fontFamily: FONTS.hei, fontWeight: 700, fontSize: fs * 1.05, color: '#b3261e', whiteSpace: 'pre'}}>{p.heading}</div> : null}
        {/* 关键句所在段落之前的行两版一样，画一次；之后的行：英文版淡出、中文版淡入 */}
        {rows.map((r, i) => (pi < 0 || r.para < pi ? rowEl(r, `o${i}`, 1) : rowEl(r, `o${i}`, 1 - erase)))}
        {/* 擦除感：白块从左往右扫过英文关键句 */}
        {rects.map((r, i) => {
          const w = Math.max(0, Math.min(r.w, eraseLeft));
          eraseLeft -= r.w;
          return <div key={`e${i}`} style={{position: 'absolute', left: r.x, top: r.y, width: w, height: lineH, background: '#fff', opacity: 1 - erase}} />;
        })}
        {pi >= 0 ? rowsNew.map((r, i) => (r.para < pi ? null : rowEl(r, `n${i}`, erase))) : null}
        {/* 荧光笔：擦完之后从左往右刷过中文 */}
        {zhRect ? <div style={{position: 'absolute', left: zhRect.x - fs * 0.1, top: zhRect.y + lineH * 0.12, width: hl * (zhRect.w + fs * 0.2), height: lineH * 0.78, background: 'rgba(251,220,80,0.85)', mixBlendMode: 'multiply', borderRadius: fs * 0.08}} /> : null}
      </div>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 46%, transparent 55%, rgba(0,0,0,0.35) 100%)', opacity: z}} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(13,13,16,0) 58%, rgba(13,13,16,0.92) 76%, #0d0d10 100%)'}} />
    </AbsoluteFill>
  );
};

export const articleZh = {
  label: '报道翻译卡',
  desc: '引用英文报道：整页英文原文（白纸 + 衬线 + 红色小标题），先给整页，再推近到关键句；关键句的英文从左往右擦掉变成中文，然后荧光笔刷过中文',
  component: ArticleZh,
  duration: 4,
  defaults: {
    source: 'THE DAILY SAMPLE',
    headline: 'A quiet morning in the city',
    heading: 'The first train',
    paras: 'The first train leaves before sunrise. Most of the seats are empty, and the driver knows every regular by sight. By seven o’clock there is no room left to stand, and the quiet morning is over.',
    key: 'there is no room left to stand',
    zh: '连站的地方都没有了',
    fontSize: 30,
    lineHeight: 1.75,
    zoom: 1.9,
    hold: 0.6,
    zoomDur: 0.5,
    eraseDelay: 0.15,
    eraseDur: 0.45,
    hlDelay: 0.1,
    hlDur: 0.5,
  },
  schema: [
    {key: 'source', label: '来源（紫色小字）', type: 'text', group: '内容'},
    {key: 'headline', label: '文章标题', type: 'text', group: '内容'},
    {key: 'heading', label: '红色小标题', type: 'text', group: '内容'},
    {key: 'paras', label: '正文（英文原文，/ 分段）', type: 'textarea', group: '内容'},
    {key: 'key', label: '关键句（正文里的英文原句）', type: 'text', group: '内容'},
    {key: 'zh', label: '关键句中文', type: 'text', group: '内容'},
    {key: 'fontSize', label: '正文字号', type: 'number', min: 18, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'lineHeight', label: '行距', type: 'number', min: 1.2, max: 2.4, step: 0.05, group: '外观'},
    {key: 'zoom', label: '推近倍数', type: 'number', min: 1.2, max: 4, step: 0.1, group: '镜头'},
    {key: 'hold', label: '整页停留', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'zoomDur', label: '推近时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'eraseDelay', label: '推近后多久开始擦', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'eraseDur', label: '擦除时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'hlDelay', label: '擦完多久刷荧光笔', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'hlDur', label: '荧光笔时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
