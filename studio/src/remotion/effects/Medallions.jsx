import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD, progress} from '../anim.js';

const list = (s) => (s || '').split(/[,，]/).map((x) => x.trim());

// 参考里的圆章（深青蓝 + 细金边 + 金字）：
export const Medallions = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const items = list(p.items).filter(Boolean);
  const subs = list(p.subs);
  const pos = (p.positions || '').split(/[;；]/).map((xy) => xy.split(',').map(Number));
  const delays = list(p.delays).map(Number);
  const out = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  const at = (i) => {
    const [x = 50, y = 65] = pos[i] ?? [];
    return {x, y, px: (x / 100) * width, py: (y / 100) * height};
  };
  const lineDur = 0.35 * fps;

  // 虚线箭头：第 i 个圆章出现前先从上一个画过来
  const arrows =
    p.connect === 'arrow'
      ? items.slice(1).map((_, k) => {
          const i = k + 1;
          const a = at(i - 1);
          const b = at(i);
          const start = (delays[i] || 0) * fps - lineDur;
          const d = progress(frame, start, lineDur);
          if (d <= 0) return null;
          const r = p.size / 2 + 14;
          const ang = Math.atan2(b.py - a.py, b.px - a.px);
          const x1 = a.px + Math.cos(ang) * r;
          const y1 = a.py + Math.sin(ang) * r;
          const x2 = b.px - Math.cos(ang) * r;
          const y2 = b.py - Math.sin(ang) * r;
          const xe = x1 + (x2 - x1) * d;
          const ye = y1 + (y2 - y1) * d;
          const deg = (ang * 180) / Math.PI;
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={xe} y2={ye} stroke={p.lineColor} strokeWidth={4} strokeDasharray="10 9" strokeLinecap="round" />
              <path d="M -16 -11 L 0 0 L -16 11 Z" fill={p.lineColor} transform={`translate(${xe} ${ye}) rotate(${deg})`} />
            </g>
          );
        })
      : null;

  // 钟摆三角：在第 1、2 个圆章之间来回走，方向跟着翻转
  let pointer = null;
  if (p.pointer === 'pendulum' && items.length >= 2) {
    const a = at(0);
    const b = at(1);
    const start = Math.max(delays[0] || 0, delays[1] || 0) * fps;
    if (frame >= start) {
      const period = p.pointerPeriod * fps;
      const ph = ((frame - start) % period) / period; // 0..1
      const goingRight = ph < 0.5;
      const t = goingRight ? ph * 2 : 2 - ph * 2;
      const e = interpolate(t, [0, 1], [0, 1], {easing: (x) => x * x * (3 - 2 * x)});
      const margin = p.size / 2 + 50;
      const x = a.px + margin + (b.px - a.px - margin * 2) * e;
      const y = a.py + (b.py - a.py) * e;
      pointer = <path d="M -18 -22 L 22 0 L -18 22 Z" fill="#fff" opacity={0.95} transform={`translate(${x} ${y}) scale(${goingRight ? 1 : -1} 1)`} />;
    }
  }

  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
        {arrows}
        {pointer}
      </svg>
      {items.map((t, i) => {
        const {x, y} = at(i);
        const start = (delays[i] || 0) * fps;
        if (frame < start) return null;
        const r = progress(frame, start, p.riseDur * fps);
        const rise = p.enter !== 'fade';
        const travel = height * (1 - y / 100) + p.size; // 从画面底部以下升到位置
        const lines = t.split('/');
        const longest = Math.max(...lines.map((l) => Array.from(l).length));
        const fs = p.size * (lines.length > 1 ? 0.22 : Math.min(0.31, 0.62 / Math.max(2, longest)) * (longest > 2 ? 1.12 : 1));
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: p.size,
              height: p.size,
              marginLeft: -p.size / 2,
              marginTop: -p.size / 2,
              transform: rise ? `translateY(${(1 - r) * travel}px)` : `scale(${0.85 + 0.15 * r})`,
              opacity: rise ? interpolate(r, [0, 0.3], [0.6, 1], {extrapolateRight: 'clamp'}) : r,
              borderRadius: '50%',
              background: `linear-gradient(160deg, ${p.fillTop} 0%, ${p.fillBottom} 100%)`,
              border: `${p.borderWidth}px solid ${p.borderColor}`,
              // 参考里金边外面还有一圈柔和的金色光晕
              boxShadow: `0 0 ${p.size * 0.09}px ${p.size * 0.02}px ${p.glowColor}, 0 0 ${p.size * 0.02}px rgba(255,236,180,0.35), 0 6px 18px rgba(0,0,0,0.22)`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                fontFamily: FONTS.song,
                fontWeight: 400,
                fontSize: fs,
                letterSpacing: '0.2em',
                marginRight: '-0.2em',
                marginTop: p.size * 0.04,
                lineHeight: 1.15,
                textAlign: 'center',
                // 字的质感：金色（默认，深色圆章）/ 深色（奶黄实心圆章）/ 白色（紫色玻璃球）
                ...(p.textStyle === 'dark' ? {color: '#3a2c12'} : p.textStyle === 'white' ? {color: '#fff'} : GOLD),
                filter: p.textStyle === 'dark' ? 'none' : `drop-shadow(-${p.size * 0.008}px ${p.size * 0.011}px 0 rgba(0,0,0,0.7))`,
              }}
            >
              {lines.map((l, k) => (
                <div key={k}>{l}</div>
              ))}
            </div>
            {subs[i] ? (
              <div style={{fontFamily: FONTS.optima, fontSize: p.size * 0.078, letterSpacing: '0.26em', marginRight: '-0.26em', color: p.textStyle === 'dark' ? '#6b5523' : p.textStyle === 'white' ? 'rgba(255,255,255,0.8)' : '#e3c98b', marginTop: p.size * 0.14}}>
                {subs[i]}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

export const medallions = {
  label: '圆章',
  desc: '深青蓝圆章细金边；可从下升起、虚线箭头串联、或中间三角来回摆',
  component: Medallions,
  duration: 5,
  defaults: {
    items: '幸福,痛苦',
    subs: 'HAPPINESS,PAIN',
    positions: '24,64;76,64',
    delays: '0,1.5',
    size: 300,
    enter: 'rise',
    connect: 'none',
    pointer: 'none',
    pointerPeriod: 2.4,
    lineColor: '#f2d36b',
    textStyle: 'gold',
    fillTop: '#4e6b79',
    fillBottom: '#2c3a5e',
    borderColor: '#efdba3',
    borderWidth: 2.5,
    glowColor: 'rgba(238,208,140,0.42)',
    riseDur: 0.45,
    exitDur: 0.25,
  },
  schema: [
    {key: 'items', label: '文字（逗号分隔）', type: 'text', group: '内容', hint: '用 / 换行，比如 想要/得到'},
    {key: 'subs', label: '英文（逗号分隔）', type: 'text', group: '内容'},
    {key: 'positions', label: '位置 x,y;x,y', type: 'text', group: '内容', hint: '每个圆章的中心位置（%），分号分隔'},
    {key: 'delays', label: '出现时间（逗号分隔）', type: 'text', group: '动画', hint: '相对本动效开始的秒数，对齐口播'},
    {key: 'enter', label: '出现方式', type: 'select', options: [['rise', '从下往上升起'], ['fade', '淡入（配合箭头）']], group: '动画'},
    {key: 'connect', label: '连接', type: 'select', options: [['none', '无'], ['arrow', '黄色虚线箭头']], group: '动画'},
    {key: 'pointer', label: '三角指针', type: 'select', options: [['none', '无'], ['pendulum', '在前两个圆章间来回摆']], group: '动画'},
    {key: 'pointerPeriod', label: '摆动周期', type: 'number', min: 0.5, max: 8, step: 0.1, unit: 's', group: '动画'},
    {key: 'size', label: '直径', type: 'number', min: 100, max: 600, step: 1, unit: 'px', group: '外观'},
    {key: 'lineColor', label: '箭头颜色', type: 'color', group: '外观'},
    {key: 'textStyle', label: '字的质感', type: 'select', options: [['gold', '金色（深色圆章）'], ['dark', '深色（奶黄实心）'], ['white', '白色（紫色玻璃球）']], group: '外观'},
    {key: 'fillTop', label: '填充（上）', type: 'color', group: '外观'},
    {key: 'fillBottom', label: '填充（下）', type: 'color', group: '外观'},
    {key: 'borderColor', label: '金边颜色', type: 'color', group: '外观'},
    {key: 'glowColor', label: '外圈光晕', type: 'text', group: '外观', hint: 'CSS 颜色，比如 rgba(238,208,140,0.42)'},
    {key: 'borderWidth', label: '金边粗细', type: 'number', min: 0, max: 12, step: 0.5, unit: 'px', group: '外观'},
    {key: 'riseDur', label: '出现时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '消失时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
