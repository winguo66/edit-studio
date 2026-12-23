import {interpolate, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, FONT_OPTIONS, progress} from '../anim.js';
import {DOODLE_OPTIONS, doodle} from './doodles.js';

//  · vlogDefine     词典卡：一个词 + 音标 + 词性 + 中英释义，竖排中文收尾，中间手绘图标（爱心会裂开）
//  · vlogDoodle     手绘线稿：比喻画出来（火 → 蛋糕），白线一笔一笔画，带手抖
//  · vlogFrameCanvas 画面里的框当画布：图形只在框里出现，文字沿框边的弧线排
//  · vlogIconChain  图标串线：一条手绘波浪线，说一个长出一个图标，顶上大字跟着换
//  · vlogBuddy      线稿小人：原创的小纸人和你对话（对话气泡 + 姿势）
//  · vlogPlaneText  字长在场景里：四角定位把字贴到地面 / 山坡的透视面上
// 尺寸都按短边 1080 设计（s = 短边 / 1080），竖屏横屏都能用；位置用 %

const useS = () => {
  const {width, height} = useVideoConfig();
  return Math.min(width, height) / 1080;
};
const uid = (overlay, k) => `${k}-${String(overlay?.id ?? 'x').replace(/[^\w-]/g, '')}`;
const list = (s, sep = /[,，、>\n]+/) => String(s ?? '').split(sep).map((x) => x.trim()).filter(Boolean);
const nums = (s) => list(s, /[,，\s]+/).map(Number).filter((n) => !Number.isNaN(n));
const pts = (s) => list(s, /\s+/).map((p) => p.split(/[,，]/).map(Number));

// 手抖：每 4 帧换一次噪声，线条像手画的一样轻轻颤
// freq / amount 用的是所在 svg 的坐标单位：图标 svg 是 0–100 的 viewBox，要按实际像素大小换算（见 Icon）
const Boil = ({id, frame, freq = 0.03, amount = 2.4}) => (
  <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves="2" seed={(Math.floor(frame / 4) % 7) + 1} />
    <feDisplacementMap in="SourceGraphic" scale={amount} />
  </filter>
);
const Defs = ({children}) => (
  <svg width="0" height="0" style={{position: 'absolute'}}>
    <defs>{children}</defs>
  </svg>
);

// 一组路径依次画出：e 0 → 1；erase 0 → 1 反向擦掉。width 是所在坐标系的单位（缩放过的组要自己除以缩放倍数）
const Strokes = ({paths, e, color, width, erase = 0, fill = 'none', fillOpacity = 0}) => {
  const n = paths.length;
  return paths.map((d, i) => {
    const pe = Math.min(1, Math.max(0, e * n - i)) * (1 - erase);
    if (pe <= 0) return null;
    return (
      <path
        key={i}
        d={d}
        pathLength={1}
        fill={fill}
        fillOpacity={fillOpacity}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1 1"
        strokeDashoffset={1 - pe}
      />
    );
  });
};

const SHADOW = 'drop-shadow(0 0 1.5px rgba(0,0,0,0.6)) drop-shadow(0 3px 8px rgba(0,0,0,0.38))';

// 放在 (cx, cy) 像素中心的一个图标
// width 是像素；图标坐标 0–100，按 size 换算线宽和手抖（不然放大后抖动也跟着放大，线会碎）
const Icon = ({name, paths, e, erase, cx, cy, size, color, width, boil, rotate = 0, scale = 1, transform = '', shadow = true}) => {
  const frame = useCurrentFrame();
  const u = size / 100;
  const fid = boil ? `${boil}-${Math.round(size)}` : null;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      style={{position: 'absolute', left: cx - size / 2, top: cy - size / 2, overflow: 'visible', transform: `${transform} rotate(${rotate}deg) scale(${scale})`, filter: shadow ? SHADOW : undefined}}
    >
      {fid ? <defs><Boil id={fid} frame={frame} freq={0.03 * u} amount={2.4 / u} /></defs> : null}
      <g filter={fid ? `url(#${fid})` : undefined}>
        <Strokes paths={paths ?? doodle(name)} e={e} erase={erase} color={color} width={width / u} />
      </g>
    </svg>
  );
};

const fadeOut = (frame, total, fps, dur) => 1 - progress(frame, total - dur * fps, dur * fps);

// ------------------------------------------------------------------ 词典卡
const VlogDefine = ({params: p, durationInFrames, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = useS();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const boil = uid(overlay, 'def');
  const ink = p.color;

  const panelIn = progress(frame, 0, 0.5 * fps);
  const wordChars = Array.from(String(p.word));
  const phon = String(p.phonetic);
  const phonShown = Math.round(interpolate(t, [0.45, 0.45 + phon.length * 0.03], [0, phon.length], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const rule = progress(frame, 0.55 * fps, 0.6 * fps);
  const meanIn = progress(frame, 0.8 * fps, 0.5 * fps);

  // 竖排：固定前半句 + 会换的结尾（「半颗心在 / 过去 → 未来」这种）
  const ends = list(p.ends, /[\/／|]+/);
  const breakAt = (p.breakAt ?? 0.55) * dur;
  const endTimes = nums(p.endsAt).length ? nums(p.endsAt) : ends.map((_, i) => (i === 0 ? 1.2 : p.icon === 'heartBreak' && ends.length === 2 ? breakAt + 0.15 : 1.2 + (i * (dur - 2)) / ends.length));
  let k = 0;
  endTimes.forEach((et, i) => { if (t >= et) k = i; });
  const sideChars = Array.from(String(p.side));
  const endIn = progress(frame, (endTimes[k] ?? 0) * fps, 0.4 * fps);

  // 中间的手绘图标；heartBreak = 先画一颗心，到 breakAt 裂开分成两半
  const iconE = progress(frame, 0.9 * fps, 0.9 * fps);
  const iconSize = p.iconSize * s;
  const icx = (p.iconX / 100) * W, icy = (p.iconY / 100) * H;
  let iconEl = null;
  if (p.icon === 'heartBreak') {
    const crack = progress(frame, breakAt * fps, 0.25 * fps);
    const split = progress(frame, (breakAt + 0.22) * fps, 0.5 * fps);
    const common = {cx: icx, cy: icy, size: iconSize, color: ink, width: p.lineWidth * s, boil};
    iconEl = split > 0 ? (
      <>
        <Icon {...common} paths={doodle('heartL')} e={1} transform={`translate(${-split * 34 * s}px, ${split * 14 * s}px) rotate(${-split * 14}deg)`} />
        <Icon {...common} paths={doodle('heartR')} e={1} transform={`translate(${split * 34 * s}px, ${split * 14 * s}px) rotate(${split * 14}deg)`} />
      </>
    ) : (
      <>
        <Icon {...common} paths={doodle('heart')} e={iconE} />
        {crack > 0 ? <Icon {...common} paths={doodle('crack')} e={crack} /> : null}
      </>
    );
  } else if (p.icon && p.icon !== 'none') {
    iconEl = <Icon name={p.icon} e={iconE} cx={icx} cy={icy} size={iconSize} color={ink} width={p.lineWidth * s} boil={boil} />;
  }

  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <Defs><Boil id={boil} frame={frame} /></Defs>
      <div
        style={{
          position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, color: ink,
          padding: `${34 * s}px ${40 * s}px ${38 * s}px`, borderRadius: 18 * s,
          background: p.tint === 'light' ? `rgba(255,255,255,${p.glass})` : `rgba(14,16,22,${p.glass})`, backdropFilter: `blur(${10 * s}px)`, WebkitBackdropFilter: `blur(${10 * s}px)`,
          border: `${1.5 * s}px solid rgba(255,255,255,0.45)`, boxShadow: `0 ${10 * s}px ${40 * s}px rgba(0,0,0,0.18)`,
          opacity: panelIn, transform: `translateY(${(1 - panelIn) * 30 * s}px) scale(${1.02 - panelIn * 0.02})`, filter: panelIn < 1 ? `blur(${(1 - panelIn) * 8}px)` : undefined,
          textShadow: '0 1px 6px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 22 * s, flexWrap: 'wrap'}}>
          <div style={{fontFamily: FONTS.didot, fontWeight: 700, fontSize: p.wordSize * s, lineHeight: 1, letterSpacing: '-0.01em', whiteSpace: 'nowrap'}}>
            {wordChars.map((ch, i) => {
              const e = progress(frame, (0.15 + i * 0.035) * fps, 0.4 * fps);
              return <span key={i} style={{display: 'inline-block', opacity: e, transform: `translateY(${(1 - e) * 24 * s}px)`}}>{ch === ' ' ? ' ' : ch}</span>;
            })}
          </div>
          {p.pos ? (
            <div style={{border: `${1.5 * s}px solid ${ink}`, padding: `${4 * s}px ${12 * s}px`, fontFamily: FONTS.serif, fontSize: 24 * s, letterSpacing: '0.22em', textTransform: 'uppercase', opacity: progress(frame, 0.5 * fps, 0.4 * fps) * 0.9}}>{p.pos}</div>
          ) : null}
        </div>
        <div style={{fontFamily: '"Menlo", "Courier New", monospace', fontSize: 34 * s, marginTop: 14 * s, opacity: 0.9, minHeight: 40 * s}}>{phon.slice(0, phonShown)}</div>
        <div style={{height: 1.5 * s, background: ink, opacity: 0.7, margin: `${20 * s}px 0 ${16 * s}px`, transformOrigin: 'left', transform: `scaleX(${rule})`}} />
        <div style={{opacity: meanIn, transform: `translateY(${(1 - meanIn) * 14 * s}px)`}}>
          <div style={{fontFamily: FONTS.serif, fontSize: 20 * s, letterSpacing: '0.3em', opacity: 0.75, marginBottom: 8 * s}}>MEANING</div>
          <div style={{fontFamily: FONTS.hei, fontWeight: 600, fontSize: 48 * s, lineHeight: 1.35}}>{p.zh}</div>
          <div style={{fontFamily: FONTS.serif, fontStyle: 'italic', fontSize: 36 * s, lineHeight: 1.35, opacity: 0.92}}>{p.en}</div>
        </div>
      </div>
      {iconEl}
      {sideChars.length || ends.length ? (
        <div style={{position: 'absolute', left: `${p.sideX}%`, top: `${p.sideY}%`, writingMode: 'vertical-rl', fontFamily: FONTS.song, fontWeight: 800, fontSize: p.sideSize * s, lineHeight: 1, letterSpacing: '0.08em', color: ink, textShadow: '0 2px 10px rgba(0,0,0,0.55)'}}>
          {sideChars.map((ch, i) => {
            const e = progress(frame, (0.9 + i * 0.1) * fps, 0.35 * fps);
            return <span key={i} style={{display: 'inline-block', opacity: e, transform: `translateY(${-(1 - e) * 20 * s}px)`}}>{ch}</span>;
          })}
          <span style={{display: 'inline-block', marginTop: 24 * s, opacity: endIn, transform: `translateY(${(1 - endIn) * 26 * s}px)`, filter: endIn < 1 ? `blur(${(1 - endIn) * 6}px)` : undefined, color: p.accent}}>{ends[k] ?? ''}</span>
        </div>
      ) : null}
    </div>
  );
};

export const vlogDefine = {
  label: '词典卡',
  desc: '一个词讲一个概念：半透明玻璃卡上英文词 + 音标 + 词性 + 中英释义，旁边竖排中文收尾（结尾词会换），中间一个手绘图标（爱心会裂成两半）',
  component: VlogDefine,
  duration: 5,
  defaults: {
    word: 'overthinking', phonetic: '/ˌoʊvərˈθɪŋkɪŋ/', pos: 'noun',
    zh: '想得太多；过度思虑', en: 'thinking about something too much, for too long',
    side: '脑子还停在', ends: '昨天／明天', endsAt: '', icon: 'heartBreak', breakAt: 0.55,
    x: 5, y: 8, w: 90, wordSize: 104, glass: 0.34, tint: 'dark', color: '#ffffff', accent: '#ffd98a',
    iconX: 42, iconY: 54, iconSize: 380, lineWidth: 6.5, sideX: 80, sideY: 40, sideSize: 76, exitDur: 0.45,
  },
  schema: [
    {key: 'word', label: '单词', type: 'text', group: '内容'},
    {key: 'phonetic', label: '音标', type: 'text', group: '内容'},
    {key: 'pos', label: '词性', type: 'text', group: '内容', hint: 'noun / adjective / verb…，留空不显示'},
    {key: 'zh', label: '中文释义', type: 'text', group: '内容'},
    {key: 'en', label: '英文释义', type: 'textarea', group: '内容'},
    {key: 'side', label: '竖排前半句', type: 'text', group: '内容'},
    {key: 'ends', label: '竖排结尾（会换）', type: 'text', group: '内容', hint: '用 / 分开，依次替换，比如「过去 / 未来」'},
    {key: 'endsAt', label: '结尾换词时间', type: 'text', group: '内容', hint: '秒，逗号分开；留空 = 爱心裂开时换'},
    {key: 'icon', label: '中间图标', type: 'select', options: [['heartBreak', '爱心裂开'], ['none', '不要'], ...DOODLE_OPTIONS.map((k) => [k, k])], group: '图标'},
    {key: 'breakAt', label: '爱心裂开时刻', type: 'number', min: 0.2, max: 0.95, step: 0.01, group: '图标', hint: '占总时长的比例'},
    {key: 'iconSize', label: '图标大小', type: 'number', min: 80, max: 700, step: 5, unit: 'px', group: '图标'},
    {key: 'iconX', label: '图标水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '图标'},
    {key: 'iconY', label: '图标垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '图标'},
    {key: 'lineWidth', label: '线条粗细', type: 'number', min: 1, max: 12, step: 0.5, unit: 'px', group: '图标'},
    {key: 'wordSize', label: '单词字号', type: 'number', min: 40, max: 160, step: 1, unit: 'px', group: '外观'},
    {key: 'tint', label: '玻璃底', type: 'select', options: [['dark', '深色（亮画面用）'], ['light', '浅色（暗画面用）']], group: '外观'},
    {key: 'glass', label: '玻璃底不透明度', type: 'number', min: 0, max: 0.6, step: 0.01, group: '外观'},
    {key: 'color', label: '文字颜色', type: 'color', group: '外观'},
    {key: 'accent', label: '结尾词颜色', type: 'color', group: '外观'},
    {key: 'sideSize', label: '竖排字号', type: 'number', min: 30, max: 140, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '卡片左边', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '卡片顶部', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'w', label: '卡片宽度', type: 'number', min: 30, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'sideX', label: '竖排水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'sideY', label: '竖排垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ------------------------------------------------------------------ 手绘线稿（比喻画出来）
const VlogDoodle = ({params: p, durationInFrames, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = useS();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const boil = p.boil ? uid(overlay, 'doo') : null;
  const shapes = list(p.shapes);
  const given = nums(p.times);
  const times = shapes.map((_, i) => given[i] ?? 0.15 + (i * (dur - 0.8)) / Math.max(1, shapes.length));
  const size = p.size * s;
  const cx = (p.x / 100) * W, cy = (p.y / 100) * H;
  const labels = list(p.label, /[\/／|]+/);
  let cur = 0;
  times.forEach((tt, i) => { if (t >= tt) cur = i; });
  const labelIn = progress(frame, ((times[cur] ?? 0) + p.drawDur * 0.6) * fps, 0.4 * fps);
  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      {boil ? <Defs><Boil id={boil} frame={frame} /></Defs> : null}
      {shapes.map((name, i) => {
        const e = progress(frame, times[i] * fps, p.drawDur * fps);
        const next = times[i + 1];
        const erase = next != null ? progress(frame, (next - 0.05) * fps, 0.35 * fps) : 0;
        if (e <= 0 || erase >= 1) return null;
        return <Icon key={i} name={name} e={e} erase={erase} cx={cx} cy={cy} size={size} color={p.color} width={p.width * s} boil={boil} rotate={p.rotate} />;
      })}
      {labels.length ? (
        <div style={{position: 'absolute', left: cx, top: cy + size * 0.56, transform: `translateX(-50%) rotate(${p.rotate}deg)`, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONTS.kai, fontSize: p.labelSize * s, color: p.color, opacity: labelIn, textShadow: '0 2px 8px rgba(0,0,0,0.6)'}}>
          {labels[Math.min(cur, labels.length - 1)]}
        </div>
      ) : null}
    </div>
  );
};

export const vlogDoodle = {
  label: '手绘线稿',
  desc: '把比喻画出来：白色手绘线条一笔一笔画在实拍上，可以接连变形（火 → 蛋糕），线条带手抖，下面可加一句手写字',
  component: VlogDoodle,
  duration: 5,
  defaults: {shapes: 'fire > cake', times: '', label: '', x: 64, y: 55, size: 540, color: '#ffffff', width: 6.5, rotate: -3, drawDur: 1.1, labelSize: 52, boil: true, exitDur: 0.45},
  schema: [
    {key: 'shapes', label: '依次画', type: 'text', group: '内容', hint: `用 > 或逗号分开，中英文都行：${DOODLE_OPTIONS.join(' ')}`},
    {key: 'times', label: '每个出现的时间', type: 'text', group: '内容', hint: '秒，逗号分开；留空 = 平均分配'},
    {key: 'label', label: '下面的手写字', type: 'text', group: '内容', hint: '用 / 分开，跟着图形换'},
    {key: 'size', label: '大小', type: 'number', min: 80, max: 1000, step: 5, unit: 'px', group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'width', label: '线条粗细', type: 'number', min: 1, max: 14, step: 0.5, unit: 'px', group: '外观'},
    {key: 'rotate', label: '倾斜', type: 'number', min: -30, max: 30, step: 0.5, unit: '°', group: '外观'},
    {key: 'labelSize', label: '手写字号', type: 'number', min: 20, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'boil', label: '手抖', type: 'bool', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'drawDur', label: '画一个用时', type: 'number', min: 0.2, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ------------------------------------------------------------------ 画面里的框当画布
const inPoly = (x, y, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

const VlogFrameCanvas = ({params: p, durationInFrames, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = useS();
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const boil = p.boil ? uid(overlay, 'fc') : null;
  const clip = uid(overlay, 'fcclip');
  const arcId = uid(overlay, 'fcarc');
  const poly = pts(p.frame).filter((q) => q.length === 2).map(([x, y]) => [(x / 100) * W, (y / 100) * H]);
  if (poly.length < 3) return null;
  const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const palette = list(p.palette);
  const iconSize = p.iconSize * s;

  // 图标在框里随机散开（固定种子，每次一样），互相不挤
  const icons = list(p.icons);
  const placed = [];
  for (let i = 0, tries = 0; placed.length < icons.length && tries < 600; tries++) {
    const x = x0 + iconSize * 0.55 + random(`${p.seed}-x-${tries}`) * (x1 - x0 - iconSize * 1.1);
    const y = y0 + iconSize * 0.55 + random(`${p.seed}-y-${tries}`) * (y1 - y0 - iconSize * 1.1);
    if (!inPoly(x, y, poly)) continue;
    if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < iconSize * 0.95)) continue;
    placed.push({x, y, name: icons[i], rot: (random(`${p.seed}-r-${i}`) - 0.5) * 24});
    i++;
  }
  // 几条彩色飘带，先画，打底
  const ribbons = Array.from({length: p.ribbons}, (_, i) => {
    const r = (k) => random(`${p.seed}-rb-${i}-${k}`);
    const X = (u) => x0 + u * (x1 - x0), Y = (v) => y0 + v * (y1 - y0);
    // 从框的一边飘到另一边，中间打一个圈
    const sy = 0.35 + r(0) * 0.5, ey = 0.2 + r(1) * 0.6, lx = 0.35 + r(2) * 0.3, ly = 0.3 + r(3) * 0.4;
    return `M${X(-0.02)} ${Y(sy)} C${X(lx * 0.6)} ${Y(sy - 0.3)} ${X(lx + 0.12)} ${Y(ly - 0.25)} ${X(lx + 0.1)} ${Y(ly)} C${X(lx + 0.08)} ${Y(ly + 0.22)} ${X(lx - 0.1)} ${Y(ly + 0.12)} ${X(lx - 0.04)} ${Y(ly - 0.02)} C${X(lx + 0.1)} ${Y(ly - 0.2)} ${X(0.8)} ${Y(ey + 0.2)} ${X(1.02)} ${Y(ey)}`;
  });
  const arc = pts(p.arc).filter((q) => q.length === 2).map(([x, y]) => [(x / 100) * W, (y / 100) * H]);
  const arcD = arc.length === 3 ? `M${arc[0][0]} ${arc[0][1]} Q${arc[1][0]} ${arc[1][1]} ${arc[2][0]} ${arc[2][1]}` : null;
  const chars = Array.from(String(p.arcText ?? ''));
  const outline = p.outline ? poly.map((q) => q.join(',')).join(' ') : null;

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0, opacity: out, overflow: 'visible'}}>
      <defs>
        <clipPath id={clip}><polygon points={poly.map((q) => q.join(',')).join(' ')} /></clipPath>
        {boil ? <Boil id={boil} frame={frame} /> : null}
        {arcD ? <path id={arcId} d={arcD} /> : null}
      </defs>
      {outline ? <polygon points={outline} fill="none" stroke="#ff3b30" strokeWidth={3} strokeDasharray="12 8" /> : null}
      <g clipPath={`url(#${clip})`} style={{filter: SHADOW}}>
        <g filter={boil ? `url(#${boil})` : undefined}>
          {ribbons.map((d, i) => (
            <Strokes key={`r${i}`} paths={[d]} e={progress(frame, (0.05 + i * 0.25) * fps, 1.1 * fps)} color={palette[i % palette.length] ?? '#fff'} width={p.width * s * 1.2} />
          ))}
          {placed.map((q, i) => {
            const e = progress(frame, (p.iconStart + i * p.stagger) * fps, 0.7 * fps);
            const pop = interpolate(e, [0, 0.4, 1], [0.6, 1.08, 1]);
            return (
              <g key={i} transform={`translate(${q.x} ${q.y}) rotate(${q.rot}) scale(${(iconSize / 100) * pop}) translate(-50 -50)`}>
                <Strokes paths={doodle(q.name)} e={e} color={palette[(i + 1) % palette.length] ?? '#fff'} width={(p.width * s) / ((iconSize / 100) * pop)} />
              </g>
            );
          })}
        </g>
      </g>
      {arcD && chars.length ? (
        <text fontFamily={FONTS[p.font] ?? FONTS.hei} fontWeight={700} fontSize={p.fontSize * s} fill={p.textColor} stroke="rgba(0,0,0,0.35)" strokeWidth={3 * s} paintOrder="stroke" letterSpacing={p.fontSize * s * 0.08}>
          <textPath href={`#${arcId}`} startOffset="2%">
            {chars.map((ch, i) => {
              const e = progress(frame, (0.2 + i * p.charStagger) * fps, 0.3 * fps);
              return <tspan key={i} opacity={e}>{ch}</tspan>;
            })}
          </textPath>
        </text>
      ) : null}
    </svg>
  );
};

export const vlogFrameCanvas = {
  label: '框里画画',
  desc: '画面里现成的框（车窗 / 门 / 窗户 / 屏幕 / 一片天空）当画布：彩色线稿只在框里一笔笔画出来，文字沿框边的弧线排开',
  component: VlogFrameCanvas,
  duration: 4,
  defaults: {
    frame: '6,14 94,10 94,44 6,48', outline: false,
    arcText: '我等这个「合适的时机」等了好多年', arc: '6,13 50,4 94,10', font: 'hei', fontSize: 52, textColor: '#ffffff', charStagger: 0.035,
    icons: 'house, doc, phone, laptop, clock, medal, plane, book, cup, music, camera, star', palette: '#e8463a, #2f6fd6, #f2b632, #ffffff',
    ribbons: 0, iconSize: 170, width: 5.5, iconStart: 0.45, stagger: 0.16, seed: 3, boil: true, exitDur: 0.4,
  },
  schema: [
    {key: 'frame', label: '框的形状', type: 'textarea', group: '框', hint: '多边形顶点「x,y x,y …」（%），顺时针；打开「显示框线」对位置'},
    {key: 'outline', label: '显示框线（对位置用）', type: 'bool', group: '框'},
    {key: 'icons', label: '框里的图标', type: 'text', group: '图形', hint: DOODLE_OPTIONS.join(' ')},
    {key: 'palette', label: '颜色', type: 'text', group: '图形', hint: '逗号分开，轮流用'},
    {key: 'ribbons', label: '飘带条数', type: 'number', min: 0, max: 6, step: 1, group: '图形'},
    {key: 'iconSize', label: '图标大小', type: 'number', min: 40, max: 400, step: 5, unit: 'px', group: '图形'},
    {key: 'width', label: '线条粗细', type: 'number', min: 1, max: 12, step: 0.5, unit: 'px', group: '图形'},
    {key: 'seed', label: '随机排布', type: 'number', min: 1, max: 99, step: 1, group: '图形', hint: '换个数字换一种摆法'},
    {key: 'boil', label: '手抖', type: 'bool', group: '图形'},
    {key: 'arcText', label: '弧线文字', type: 'text', group: '文字'},
    {key: 'arc', label: '弧线', type: 'text', group: '文字', hint: '起点 控制点 终点「x,y x,y x,y」（%）'},
    {key: 'font', label: '字体', type: 'select', options: FONT_OPTIONS, group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 20, max: 140, step: 1, unit: 'px', group: '文字'},
    {key: 'textColor', label: '文字颜色', type: 'color', group: '文字'},
    {key: 'charStagger', label: '逐字间隔', type: 'number', min: 0, max: 0.3, step: 0.005, unit: 's', group: '动画'},
    {key: 'iconStart', label: '图标开始', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '图标间隔', type: 'number', min: 0, max: 1, step: 0.01, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ------------------------------------------------------------------ 图标串线（讲列表）
const VlogIconChain = ({params: p, durationInFrames, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = useS();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const boil = p.boil ? uid(overlay, 'ic') : null;
  const items = list(p.items, /\n+/).map((line) => {
    const [icon, ...rest] = line.split(/\s+/);
    return {icon, label: rest.join(' ')};
  });
  const n = items.length;
  if (!n) return null;
  const given = nums(p.times);
  const times = items.map((_, i) => given[i] ?? 0.35 + (i * (dur - 1.3)) / n);
  const lx0 = (p.lineStart / 100) * W, lx1 = (p.lineEnd / 100) * W, ly = (p.y / 100) * H;
  const amp = p.wave * s;
  const iconSize = p.iconSize * s;
  const slot = (lx1 - lx0) / n;
  const xs = items.map((_, i) => lx0 + slot * (i + 0.5));
  // 手绘波浪线：每个槽位一个起伏
  let d = `M${lx0} ${ly}`;
  for (let i = 0; i < n * 2; i++) {
    const a = lx0 + (slot / 2) * i, b = a + slot / 2;
    d += ` Q${(a + b) / 2} ${ly + (i % 2 ? amp : -amp)} ${b} ${ly}`;
  }
  // 线跟着长：长到当前图标下面，最后一个出现后一口气画到头
  let cur = -1;
  times.forEach((tt, i) => { if (t >= tt) cur = i; });
  const target = cur < 0 ? 0 : cur === n - 1 ? 1 : (xs[cur] + slot * 0.3 - lx0) / (lx1 - lx0);
  const prevTarget = cur <= 0 ? 0 : (xs[cur - 1] + slot * 0.3 - lx0) / (lx1 - lx0);
  const lineE = cur < 0 ? progress(frame, 0, 0.35 * fps) * 0.04 : prevTarget + (target - prevTarget) * progress(frame, times[cur] * fps, 0.45 * fps);
  const titleIn = cur >= 0 ? progress(frame, times[cur] * fps, 0.35 * fps) : 0;
  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0, overflow: 'visible', filter: SHADOW}}>
        {boil ? <defs><Boil id={boil} frame={frame} /></defs> : null}
        <g filter={boil ? `url(#${boil})` : undefined}>
          <Strokes paths={[d]} e={lineE} color={p.lineColor} width={p.width * s} />
          {items.map((it, i) => {
            const e = progress(frame, times[i] * fps, 0.6 * fps);
            if (e <= 0) return null;
            const pop = interpolate(e, [0, 0.35, 1], [0.5, 1.1, 1]);
            const cy = ly - iconSize * 0.5 - amp * 0.2;
            return (
              <g key={i} transform={`translate(${xs[i]} ${cy}) scale(${(iconSize / 100) * pop}) translate(-50 -50)`}>
                <Strokes paths={doodle(it.icon)} e={e} color={p.color} width={(p.width * s) / ((iconSize / 100) * pop)} />
              </g>
            );
          })}
        </g>
      </svg>
      {p.title && cur >= 0 ? (
        <div
          key={cur}
          style={{
            position: 'absolute', left: `${p.titleX}%`, top: `${p.titleY}%`, transform: `translate(${p.titleAlign === 'center' ? '-50%' : '0'}, ${(1 - titleIn) * 24 * s}px)`,
            whiteSpace: 'nowrap', fontFamily: FONTS[p.titleFont] ?? FONTS.song, fontWeight: 800, fontSize: p.titleSize * s, color: p.color, letterSpacing: '0.04em',
            opacity: titleIn, filter: titleIn < 1 ? `blur(${(1 - titleIn) * 8}px)` : undefined, textShadow: '0 2px 12px rgba(0,0,0,0.55)',
          }}
        >
          {p.titleDash ? <span style={{opacity: 0.85, marginRight: 10 * s}}>—</span> : null}
          {items[cur].label}
        </div>
      ) : null}
    </div>
  );
};

export const vlogIconChain = {
  label: '图标串线',
  desc: '讲列表：一条手绘波浪线，说一个就在线上长出一个线稿图标，线跟着往前长；上方大字跟着换成当前这一项',
  component: VlogIconChain,
  duration: 5,
  defaults: {
    items: 'suitcase 一个行李箱\nslipper 一次性拖鞋\ntoothbrush 一次性牙刷\nbed 一间临时的房间', times: '', title: true, titleDash: true,
    y: 80, lineStart: 4, lineEnd: 96, wave: 18, iconSize: 230, color: '#ffffff', lineColor: '#ffffff', width: 6,
    titleX: 7, titleY: 12, titleSize: 92, titleFont: 'song', titleAlign: 'left', boil: true, exitDur: 0.45,
  },
  schema: [
    {key: 'items', label: '列表', type: 'textarea', group: '内容', hint: `一行一项：「图标 文字」。图标：${DOODLE_OPTIONS.join(' ')}`},
    {key: 'times', label: '每项出现时间', type: 'text', group: '内容', hint: '秒，逗号分开；留空 = 平均分配'},
    {key: 'title', label: '上方大字跟着换', type: 'bool', group: '内容'},
    {key: 'titleDash', label: '大字前加破折号', type: 'bool', group: '内容'},
    {key: 'iconSize', label: '图标大小', type: 'number', min: 60, max: 400, step: 5, unit: 'px', group: '外观'},
    {key: 'color', label: '图标 / 字颜色', type: 'color', group: '外观'},
    {key: 'lineColor', label: '线的颜色', type: 'color', group: '外观'},
    {key: 'width', label: '线条粗细', type: 'number', min: 1, max: 12, step: 0.5, unit: 'px', group: '外观'},
    {key: 'wave', label: '波浪起伏', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'boil', label: '手抖', type: 'bool', group: '外观'},
    {key: 'titleFont', label: '大字字体', type: 'select', options: FONT_OPTIONS, group: '大字'},
    {key: 'titleSize', label: '大字字号', type: 'number', min: 30, max: 200, step: 1, unit: 'px', group: '大字'},
    {key: 'titleAlign', label: '大字对齐', type: 'select', options: [['left', '左'], ['center', '中']], group: '大字'},
    {key: 'titleX', label: '大字水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '大字'},
    {key: 'titleY', label: '大字垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '大字'},
    {key: 'y', label: '线的高度', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'lineStart', label: '线起点', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'lineEnd', label: '线终点', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ------------------------------------------------------------------ 线稿小人（原创角色「小纸人」）
// 圆脑袋 + 头顶一片小叶子 + 一条彩色围巾 + 长外套，黑线白底，和彩色实拍形成反差。viewBox 0 0 100 200
const POSES = {
  stand: {L: 'M34 66 Q24 94 30 120', R: 'M66 66 Q76 94 70 120', hl: [30, 120], hr: [70, 120], mouth: 'M45 40 Q50 43 55 40'},
  wave: {L: 'M34 66 Q24 94 30 120', R: 'M66 66 Q88 56 86 26', hl: [30, 120], hr: [86, 24], mouth: 'M44 39 Q50 45 56 39'},
  point: {L: 'M34 66 Q24 94 30 120', R: 'M66 66 Q84 60 100 46', hl: [30, 120], hr: [101, 45], mouth: 'M45 40 Q50 43 55 40'},
  cross: {L: 'M34 66 Q46 88 68 94', R: 'M66 66 Q54 88 32 94', hl: [69, 94], hr: [31, 94], mouth: 'M45 41 L55 41'},
  shrug: {L: 'M34 66 Q18 80 10 68', R: 'M66 66 Q82 80 90 68', hl: [9, 66], hr: [91, 66], mouth: 'M45 42 Q50 39 55 42'},
  think: {L: 'M34 66 Q24 94 30 120', R: 'M66 66 Q78 86 58 48', hl: [30, 120], hr: [57, 47], mouth: 'M46 41 L54 40'},
  cheer: {L: 'M34 66 Q20 44 18 18', R: 'M66 66 Q80 44 82 18', hl: [18, 16], hr: [82, 16], mouth: 'M43 39 Q50 47 57 39'},
};
const POSE_NAMES = {站: 'stand', 挥手: 'wave', 指: 'point', 叉手: 'cross', 不行: 'cross', 摊手: 'shrug', 思考: 'think', 欢呼: 'cheer'};

const Buddy = ({pose, e, blink, scarf, ink}) => {
  const P = POSES[pose] ?? POSES.stand;
  const fillIn = Math.min(1, Math.max(0, (e - 0.55) / 0.45));
  const w = 2.6;
  const line = {stroke: ink, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round'};
  return (
    <g>
      <Strokes paths={['M42 136 L40 180', 'M58 136 L60 180']} e={e} color={ink} width={w} />
      <path d="M33 186 Q33 177 41 178 L45 186 Z M55 186 L59 178 Q67 177 67 186 Z" fill={ink} opacity={fillIn} />
      <path d="M38 52 Q29 55 29 68 L25 134 Q50 142 75 134 L71 68 Q71 55 62 52 Z" fill="#fff" fillOpacity={fillIn} {...line} style={{strokeDasharray: '1 1', strokeDashoffset: 1 - e}} pathLength={1} />
      <path d="M50 60 L50 136" {...line} strokeWidth={1.6} opacity={fillIn} fill="none" />
      <path d={P.L} fill="none" {...line} opacity={e > 0.3 ? 1 : 0} />
      <path d={P.R} fill="none" {...line} opacity={e > 0.3 ? 1 : 0} />
      <circle cx={P.hl[0]} cy={P.hl[1]} r={3.6} fill="#fff" {...line} opacity={fillIn} />
      <circle cx={P.hr[0]} cy={P.hr[1]} r={3.6} fill="#fff" {...line} opacity={fillIn} />
      {/* 围巾 */}
      <path d="M35 50 Q50 58 65 50 L65 57 Q50 65 35 57 Z M57 57 L61 78 L68 75 L63 55" fill={scarf} fillOpacity={fillIn} {...line} strokeWidth={2} />
      {/* 头 + 叶子 */}
      <circle cx={50} cy={30} r={18} fill="#fff" fillOpacity={fillIn} {...line} pathLength={1} style={{strokeDasharray: '1 1', strokeDashoffset: 1 - e}} />
      <path d="M50 12 C50 7 51 4 54 1" fill="none" {...line} opacity={fillIn} />
      <path d="M53 3 C59 -3 68 0 67 7 C61 10 56 8 53 3 Z" fill="#8fd16a" {...line} strokeWidth={2} opacity={fillIn} />
      <ellipse cx={43.5} cy={29} rx={1.9} ry={2.8 * (blink ? 0.12 : 1)} fill={ink} opacity={fillIn} />
      <ellipse cx={56.5} cy={29} rx={1.9} ry={2.8 * (blink ? 0.12 : 1)} fill={ink} opacity={fillIn} />
      <path d={P.mouth} fill="none" {...line} strokeWidth={2} opacity={fillIn} />
      <ellipse cx={39} cy={35} rx={3} ry={1.6} fill="#ff9c8a" opacity={fillIn * 0.55} />
      <ellipse cx={61} cy={35} rx={3} ry={1.6} fill="#ff9c8a" opacity={fillIn * 0.55} />
    </g>
  );
};

const Bubble = ({text, x, y, size, e, vertical, tail, s, ink}) => {
  const sc = interpolate(e, [0, 0.55, 1], [0.3, 1.1, 1]);
  return (
    <div style={{position: 'absolute', left: x, top: y, transform: `translate(-50%, -100%) scale(${sc})`, transformOrigin: `${tail === 'left' ? '20%' : tail === 'right' ? '80%' : '50%'} 100%`, opacity: Math.min(1, e * 2.5)}}>
      <div
        style={{
          background: '#fff', border: `${4 * s}px solid ${ink}`, borderRadius: '48% / 52%', padding: vertical ? `${26 * s}px ${22 * s}px` : `${22 * s}px ${36 * s}px`,
          fontFamily: FONTS.hei, fontWeight: 800, fontSize: size, lineHeight: 1.15, color: ink, whiteSpace: vertical ? 'normal' : 'nowrap', writingMode: vertical ? 'vertical-rl' : undefined,
          textAlign: 'center', boxShadow: `0 ${4 * s}px ${14 * s}px rgba(0,0,0,0.25)`,
        }}
      >
        {text}
      </div>
      <svg width={40 * s} height={34 * s} viewBox="0 0 40 34" style={{position: 'absolute', top: '100%', marginTop: -6 * s, left: tail === 'left' ? '18%' : tail === 'right' ? '64%' : '42%', overflow: 'visible'}}>
        <path d={tail === 'right' ? 'M6 0 L30 30 L22 0' : 'M14 0 L8 30 L32 0'} fill="#fff" stroke={ink} strokeWidth={4} strokeLinejoin="round" />
        <path d={tail === 'right' ? 'M4 -2 L24 -2' : 'M12 -2 L34 -2'} stroke="#fff" strokeWidth={7} />
      </svg>
    </div>
  );
};

const VlogBuddy = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = useS();
  const t = frame / fps;
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const lines = list(p.lines, /\n+/)
    .map((l) => l.match(/^\s*([\d.]+)\s*(我|它|他|她)(?:[[【(（](.+?)[\]】)）])?\s*[:：]\s*(.*)$/))
    .filter(Boolean)
    .map((m) => ({t: +m[1], who: m[2] === '我' ? 'me' : 'buddy', pose: POSE_NAMES[m[3]] ?? m[3] ?? null, text: m[4]}));
  const latest = (who) => lines.filter((l) => l.who === who && l.t <= t).pop();
  const bLine = latest('buddy'), mLine = latest('me');
  const pose = (bLine?.pose && POSES[bLine.pose] ? bLine.pose : null) ?? p.pose;
  const enter = progress(frame, 0, p.enterDur * fps);
  const blink = t % 2.7 > 2.58;
  const bob = Math.sin(t * 2.4) * 3 * s;
  // 换姿势时轻轻一顿
  const poseT = bLine?.t ?? 0;
  const squash = 1 - 0.05 * Math.max(0, 1 - Math.abs(t - poseT - 0.06) / 0.12);
  const h = p.size * s, w = h / 2;
  const bx = (p.bx / 100) * W, by = (p.by / 100) * H;
  const flip = p.facing === 'left' ? -1 : 1;
  const ink = '#141414';
  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <svg viewBox="-10 -6 120 196" width={w * 1.2} height={h * 0.98} style={{position: 'absolute', left: bx - w * 0.6, top: by - h * 0.95 + bob, overflow: 'visible', transform: `scaleX(${flip}) scaleY(${squash})`, transformOrigin: '50% 100%', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.35))'}}>
        <Buddy pose={pose} e={enter} blink={blink} scarf={p.scarf} ink={ink} />
      </svg>
      {bLine?.text ? (
        <Bubble key={`b${bLine.t}`} text={bLine.text} x={bx + flip * w * 0.62} y={by - h * 0.92} size={p.bubbleSize * s} e={progress(frame, bLine.t * fps, 0.28 * fps)} vertical={p.vertical} tail={flip > 0 ? 'left' : 'right'} s={s} ink={ink} />
      ) : null}
      {mLine?.text ? (
        <Bubble key={`m${mLine.t}`} text={mLine.text} x={(p.meX / 100) * W} y={(p.meY / 100) * H} size={p.bubbleSize * s} e={progress(frame, mLine.t * fps, 0.28 * fps)} vertical={p.vertical} tail={p.meTail} s={s} ink={ink} />
      ) : null}
    </div>
  );
};

export const vlogBuddy = {
  label: '线稿小人对话',
  desc: '原创线稿角色「小纸人」（圆脑袋 + 小叶子 + 彩色围巾）出现在画面里，和你用对话气泡一问一答，会换姿势（挥手 / 指 / 叉手 / 摊手 / 思考 / 欢呼）；把内心的另一个声音变成角色',
  component: VlogBuddy,
  duration: 5,
  defaults: {
    lines: '0.4 我：现在开始呢？\n1.2 它[叉手]：不合适\n2.5 我：那现在呢？\n3.2 它[摊手]：还是不合适',
    pose: 'stand', bx: 78, by: 80, size: 780, facing: 'left', scarf: '#ff7a3d',
    meX: 30, meY: 22, meTail: 'right', bubbleSize: 58, vertical: false, enterDur: 0.8, exitDur: 0.4,
  },
  schema: [
    {key: 'lines', label: '对话', type: 'textarea', group: '内容', hint: '一行一句：「秒 我：文字」或「秒 它[姿势]：文字」。姿势：站 挥手 指 叉手 摊手 思考 欢呼'},
    {key: 'pose', label: '默认姿势', type: 'select', options: [['stand', '站'], ['wave', '挥手'], ['point', '指'], ['cross', '叉手'], ['shrug', '摊手'], ['think', '思考'], ['cheer', '欢呼']], group: '小人'},
    {key: 'facing', label: '朝向', type: 'select', options: [['left', '朝左'], ['right', '朝右']], group: '小人'},
    {key: 'size', label: '身高', type: 'number', min: 200, max: 1400, step: 10, unit: 'px', group: '小人'},
    {key: 'scarf', label: '围巾颜色', type: 'color', group: '小人'},
    {key: 'bx', label: '小人水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小人'},
    {key: 'by', label: '小人脚底高度', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小人'},
    {key: 'meX', label: '我的气泡水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '气泡'},
    {key: 'meY', label: '我的气泡垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '气泡', hint: '气泡尖角指的位置（通常在嘴边）'},
    {key: 'meTail', label: '我的气泡尖角', type: 'select', options: [['left', '左下'], ['center', '正下'], ['right', '右下']], group: '气泡'},
    {key: 'bubbleSize', label: '气泡字号', type: 'number', min: 20, max: 120, step: 1, unit: 'px', group: '气泡'},
    {key: 'vertical', label: '竖排气泡', type: 'bool', group: '气泡'},
    {key: 'enterDur', label: '小人画出来用时', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ------------------------------------------------------------------ 字长在场景里（四角定位透视贴字）
// 单位正方形 → 任意四边形的透视矩阵（Heckbert），换成 CSS matrix3d
function quadMatrix(w, h, q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g, hh;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    [a, b, c, d, e, f, g, hh] = [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0];
  } else {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    hh = (dx1 * dy3 - dx3 * dy1) / det;
    a = x1 - x0 + g * x1; b = x3 - x0 + hh * x3; c = x0;
    d = y1 - y0 + g * y1; e = y3 - y0 + hh * y3; f = y0;
  }
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${c},${f},0,1)`;
}

const VlogPlaneText = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const out = fadeOut(frame, durationInFrames, fps, p.exitDur);
  const q = pts(p.quad).filter((v) => v.length === 2).map(([x, y]) => [(x / 100) * W, (y / 100) * H]);
  if (q.length !== 4) return null;
  const chars = Array.from(String(p.text));
  // 在一块 1600×260 的平面上排字，再整体透视贴到四个角上
  const PW = 1600, PH = 260;
  const em = chars.reduce((n, ch) => n + (/[\x00-\x7F]/.test(ch) ? 0.58 : 1), 0) + chars.length * p.spacing;
  const fs = Math.min(PH * 0.86, (PW * 0.96) / Math.max(1, em));
  const glyphs = (color, extra = {}) =>
    chars.map((ch, i) => {
      const e = progress(frame, (0.1 + i * p.stagger) * fps, 0.55 * fps);
      const grow = p.enter === 'grow' ? {transform: `scaleY(${e})`, transformOrigin: '50% 92%'} : p.enter === 'rise' ? {transform: `translateY(${(1 - e) * PH * 0.5}px)`} : {};
      return (
        <span key={i} style={{display: 'inline-block', opacity: Math.min(1, e * 1.6), marginRight: `${p.spacing}em`, color, ...grow, ...extra}}>
          {ch === ' ' ? ' ' : ch}
        </span>
      );
    });
  const plane = (children, style) => (
    <div style={{position: 'absolute', left: 0, top: 0, width: PW, height: PH, transformOrigin: '0 0', transform: quadMatrix(PW, PH, q), display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', fontFamily: FONTS[p.font] ?? FONTS.song, fontWeight: p.weight, fontSize: fs, lineHeight: 1, ...style}}>
      {children}
    </div>
  );
  const outline = p.outline ? (
    <svg width={W} height={H} style={{position: 'absolute', inset: 0}}><polygon points={q.map((v) => v.join(',')).join(' ')} fill="none" stroke="#ff3b30" strokeWidth={3} strokeDasharray="12 8" /></svg>
  ) : null;
  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      {outline}
      {/* 投在地面上的影子：像刻进去 / 立在上面 */}
      {p.relief > 0 ? plane(glyphs('rgba(0,0,0,0.55)'), {filter: `blur(${2 + p.blur}px)`, mixBlendMode: 'multiply', opacity: p.relief, translate: `${p.relief * 6}px ${p.relief * 8}px`}) : null}
      {plane(glyphs(p.color), {mixBlendMode: p.blend, opacity: p.opacity, filter: p.blur > 0 ? `blur(${p.blur}px)` : undefined})}
      {/* 混合模式在暗处会看不清，叠一层很淡的正常字保住可读性 */}
      {p.blend !== 'normal' && p.keep > 0 ? plane(glyphs(p.color), {opacity: p.keep, filter: p.blur > 0 ? `blur(${p.blur}px)` : undefined}) : null}
    </div>
  );
};

export const vlogPlaneText = {
  label: '场景里的字',
  desc: '字「长」在场景里：四角定位把一行字贴到地面 / 山坡 / 墙面的透视面上，带地面投影和混合模式，像刻在风景里；逐字从地面立起来',
  component: VlogPlaneText,
  duration: 4,
  defaults: {
    text: '在下一次出发之前', quad: '16,22.5 86,21 88,25.5 13,27.5', outline: false,
    font: 'song', weight: 800, color: '#ffffff', opacity: 0.9, blend: 'soft-light', keep: 0.35, relief: 0.8, blur: 0,
    spacing: 0.06, enter: 'grow', stagger: 0.07, exitDur: 0.5,
  },
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'quad', label: '四个角', type: 'text', group: '位置', hint: '左上 右上 右下 左下「x,y x,y x,y x,y」（%）；打开「显示框线」对着画面里的地面 / 山坡调'},
    {key: 'outline', label: '显示框线（对位置用）', type: 'bool', group: '位置'},
    {key: 'font', label: '字体', type: 'select', options: FONT_OPTIONS, group: '外观'},
    {key: 'weight', label: '粗细', type: 'number', min: 100, max: 900, step: 100, group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'spacing', label: '字距', type: 'number', min: -0.2, max: 1, step: 0.01, unit: 'em', group: '外观'},
    {key: 'blend', label: '混合模式', type: 'select', options: [['soft-light', '柔光（像印在地上）'], ['overlay', '叠加'], ['screen', '滤色（发亮）'], ['multiply', '正片叠底（深色字）'], ['normal', '正常']], group: '质感'},
    {key: 'opacity', label: '不透明度', type: 'number', min: 0, max: 1, step: 0.01, group: '质感'},
    {key: 'keep', label: '保底可读性', type: 'number', min: 0, max: 1, step: 0.01, group: '质感', hint: '叠一层正常字，混合模式下也看得清'},
    {key: 'relief', label: '地面投影', type: 'number', min: 0, max: 1, step: 0.01, group: '质感'},
    {key: 'blur', label: '远处虚化', type: 'number', min: 0, max: 8, step: 0.1, unit: 'px', group: '质感'},
    {key: 'enter', label: '入场', type: 'select', options: [['grow', '从地面立起来'], ['rise', '浮上来'], ['fade', '淡入']], group: '动画'},
    {key: 'stagger', label: '逐字间隔', type: 'number', min: 0, max: 0.4, step: 0.005, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
