import {useId} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';

// 会呼吸、会浮动的点阵星空底：横屏录屏放进竖屏、上下露出来的地方用它，开场对比画面的方点阵也用它
// 性能：点阵用一个 SVG pattern 画（一层），不再每个点一个元素（之前 1000+ 个元素每帧重画，工作台预览会卡住不动）
//  - 浮动：整层点阵缓慢漂移（float px）
//  - 呼吸：整层明暗慢慢起伏 + 一道更亮的波从左上往右下扫过（第二层点阵 + 移动的渐变遮罩）
//  - 星星：少数点（twinkle 比例）各自闪一下，只画正在闪的那几个
// shape: 'round' 圆点 / 'square' 方点（开场对比参考里是方点）
export const StarField = ({gap = 40, size = 2, shape = 'round', color = '255,255,255', baseOpacity = 0.12, twinkle = 0.12, breath = 4, float = 3, twinkleBright = 0.3, glow = true, bg = '#040407', offsetX = 0, offsetY = 0}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = frame / fps;
  const s = W / 1080;
  const g = gap * s;
  const z = size * s;
  const ox = (((offsetX * s) % g) + g) % g;
  const oy = (((offsetY * s) % g) + g) % g;
  const dx = Math.sin(t * 0.7) * float * s;
  const dy = Math.cos(t * 0.55) * float * s;
  const breathe = 0.75 + 0.25 * Math.sin((t / breath) * Math.PI * 2);
  const wp = ((t / (breath * 2)) % 1) * 160 - 30; // 亮波位置（%）
  const waveMask = `linear-gradient(135deg, transparent ${wp - 18}%, black ${wp}%, transparent ${wp + 18}%)`;
  const BW = W * 1.06;
  const BH = H * 1.06;
  const pid = `sf${useId().replace(/:/g, '')}`; // 每个实例自己的 pattern id，几层同时在时不会串
  const mark = (op) =>
    shape === 'square' ? (
      <rect x={g / 2 - z} y={g / 2 - z} width={z * 2} height={z * 2} fill={`rgba(${color},${op})`} />
    ) : (
      <circle cx={g / 2} cy={g / 2} r={z} fill={`rgba(${color},${op})`} />
    );
  const layer = (key, op, style) => (
    <svg key={key} width={BW + 2 * g} height={BH + 2 * g} style={{position: 'absolute', left: -g, top: -g, ...style}}>
      <defs>
        <pattern id={`${pid}-${key}`} width={g} height={g} patternUnits="userSpaceOnUse" x={ox + dx} y={oy + dy}>
          {mark(op)}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${pid}-${key})`} />
    </svg>
  );
  // 闪烁的星星：按格子算，只画正在闪的
  const stars = [];
  const cols = Math.ceil(BW / g) + 1;
  const rows = Math.ceil(BH / g) + 1;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const h = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
      const rnd = h - Math.floor(h);
      if (rnd >= twinkle) continue;
      const tw = Math.pow(Math.max(0, Math.sin(t * (1.2 + rnd * 7) + rnd * 40)), 6);
      if (tw < 0.05) continue;
      const x = g / 2 + c * g + ox + dx;
      const y = g / 2 + r * g + oy + dy;
      const zz = z * (1 + tw * 0.4);
      stars.push(
        shape === 'square' ? (
          <rect key={`${r}-${c}`} x={x - zz} y={y - zz} width={zz * 2} height={zz * 2} fill={`rgb(${color})`} opacity={tw * twinkleBright} />
        ) : (
          <circle key={`${r}-${c}`} cx={x} cy={y} r={zz} fill={`rgb(${color})`} opacity={tw * twinkleBright} />
        ),
      );
    }
  return (
    // 比画面大一圈（四边各多 3%）：下面的画面不会从边上透出来
    <AbsoluteFill style={{background: bg, top: -0.03 * H, left: -0.03 * W, width: BW, height: BH, overflow: 'hidden'}}>
      {glow ? (
        <>
          <div style={{position: 'absolute', left: -W * 0.35, top: H * 0.05, width: W, height: H * 0.5, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(190,40,70,0.22), transparent)', filter: `blur(${24 * s}px)`, opacity: 0.75 + 0.25 * Math.sin(t * 0.9)}} />
          <div style={{position: 'absolute', right: -W * 0.35, top: H * 0.45, width: W, height: H * 0.5, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(50,80,230,0.22), transparent)', filter: `blur(${24 * s}px)`, opacity: 0.75 + 0.25 * Math.cos(t * 0.8)}} />
        </>
      ) : null}
      {layer('a', baseOpacity, {opacity: breathe})}
      {layer('b', Math.min(1, baseOpacity * 1.7), {WebkitMaskImage: waveMask, maskImage: waveMask})}
      {stars.length ? (
        <svg width={BW} height={BH} style={{position: 'absolute', inset: 0}}>
          {stars}
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};

// 闪烁亮星：随机撒 count 颗星，各自按自己的周期一明一暗，
// 大星带十字光芒；位置用固定种子算，每次渲染一样
export const Sparkles = ({count = 70, seed = 7, color = '255,244,214', maxSize = 7, period = [1.6, 3.4]}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = frame / fps;
  const s = W / 1080;
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const stars = Array.from({length: count}, () => ({x: rnd() * W, y: rnd() * H, size: (1.5 + rnd() * (maxSize - 1.5)) * s, per: period[0] + rnd() * (period[1] - period[0]), ph: rnd()}));
  return (
    <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
      {stars.map((st, i) => {
        const k = Math.max(0, Math.sin(((t / st.per + st.ph) % 1) * Math.PI * 2)) ** 3; // 亮的时间短、暗的时间长，像在眨眼
        if (k < 0.02) return null;
        const big = st.size > maxSize * s * 0.6;
        const a = `rgba(${color},${k})`;
        return (
          <g key={i} transform={`translate(${st.x} ${st.y})`}>
            <circle r={st.size * (0.6 + 0.6 * k)} fill={a} style={{filter: `drop-shadow(0 0 ${st.size * 2}px rgba(${color},${k * 0.9}))`}} />
            {big ? <path d={`M ${-st.size * 4 * k} 0 L ${st.size * 4 * k} 0 M 0 ${-st.size * 4 * k} L 0 ${st.size * 4 * k}`} stroke={a} strokeWidth={1.2 * s} /> : null}
          </g>
        );
      })}
    </svg>
  );
};
