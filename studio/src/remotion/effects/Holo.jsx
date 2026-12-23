import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';
import {list} from './tech.jsx';

//   holoPanel  玻璃小组件面板，从指尖飞出来展开
//   holoRibbon 橙色发光光带 + 沿光带滑过的 logo（放在抠像下面一层 = 绕到人身后）
//   holoTips   指尖光点（手的位置来自 tools/hand_pose.js：macOS Vision 手势识别，逐帧）

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  return {frame, fps, W, H, s: W / 1080, t: frame / fps};
};
const HEI = '"PingFang SC", "Noto Sans SC", sans-serif';
const BOLD = '"Helvetica Neue", "PingFang SC", sans-serif';

// ---------- 玻璃面板 ----------
const glass = (s, extra = {}) => ({
  background: 'linear-gradient(135deg, rgba(255,255,255,0.20), rgba(255,255,255,0.06))',
  backdropFilter: `blur(${16 * s}px) saturate(1.4)`,
  WebkitBackdropFilter: `blur(${16 * s}px) saturate(1.4)`,
  border: `${1.5 * s}px solid rgba(255,255,255,0.55)`,
  ...extra,
});
const tile = (s, extra = {}) => ({background: 'rgba(18,20,28,0.62)', border: `${1.2 * s}px solid rgba(255,255,255,0.35)`, borderRadius: 22 * s, padding: 16 * s, color: '#fff', fontFamily: HEI, ...extra});

export const HoloPanel = ({params: p}) => {
  const {s, fps, frame, t, W, H} = useT();
  // 飞出：从指尖（fromX/fromY）缩成一点、带透视翻转和模糊，0.5 秒展开到位；之后轻轻浮动
  const k = interpolate(frame, [p.at * fps, (p.at + p.flyDur) * fps], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  if (k <= 0) return null;
  const speed = k < 1 ? 1 - k : 0;
  const cx = interpolate(k, [0, 1], [p.fromX, p.x]);
  const cy = interpolate(k, [0, 1], [p.fromY, p.y]);
  const bob = Math.sin((t - p.at) * 1.6) * 6 * s;
  const glow = interpolate(k, [0, 0.6, 1], [1, 0.8, 0.35]);
  const w = (p.w / 100) * W;
  return (
    <AbsoluteFill style={{perspective: 1400 * s}}>
      <div
        style={{
          position: 'absolute',
          left: (cx / 100) * W - w / 2,
          top: (cy / 100) * H + bob,
          width: w,
          transform: `translateY(-50%) rotateY(${p.tiltY + speed * 55}deg) rotateX(${p.tiltX + speed * 20}deg) scale(${0.08 + 0.92 * k})`,
          transformOrigin: '50% 50%',
          opacity: Math.min(1, k * 3),
          filter: speed > 0.02 ? `blur(${speed * 10 * s}px)` : undefined,
        }}
      >
        <div style={glass(s, {borderRadius: 40 * s, padding: `${26 * s}px ${30 * s}px`, boxShadow: `0 0 ${60 * s}px rgba(120,190,255,${glow}), inset 0 0 ${30 * s}px rgba(255,255,255,0.12)`})}>
          <div style={{display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', color: '#fff'}}>
            <div style={{fontFamily: BOLD, fontWeight: 800, fontSize: 46 * s, letterSpacing: '0.02em'}}>{p.name}</div>
            <div style={{fontFamily: BOLD, fontWeight: 800, fontStyle: 'italic', fontSize: 34 * s}}>{p.slogan}</div>
          </div>
          <div style={{display: 'flex', gap: 16 * s, marginTop: 18 * s}}>
            <div style={{width: 168 * s, height: 168 * s, borderRadius: '50%', border: `${3 * s}px solid #fff`, background: 'radial-gradient(circle at 50% 40%, #3b4a8f, #141826)', position: 'relative', flex: 'none', overflow: 'hidden'}}>
              <div style={{position: 'absolute', left: '28%', top: '16%', width: '44%', height: '60%', borderRadius: '48% 48% 46% 46%', background: 'linear-gradient(160deg, #3a3d46, #050506 60%)', boxShadow: `inset ${4 * s}px ${4 * s}px ${8 * s}px rgba(255,255,255,0.25)`}} />
              <div style={{position: 'absolute', left: '14%', top: '72%', width: '72%', height: '40%', borderRadius: '50% 50% 0 0', background: '#6d93d6'}} />
            </div>
            <div style={{...tile(s, {width: 150 * s}), display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
              <div style={{fontSize: 46 * s, fontWeight: 600}}>
                {p.day}
                <span style={{fontSize: 20 * s, color: '#ff5b4f', marginLeft: 8 * s}}>{p.week}</span>
              </div>
              <div style={{fontSize: 18 * s, color: '#c9ccd6'}}>{p.agenda}</div>
            </div>
            <div style={{...tile(s, {width: 150 * s, background: 'linear-gradient(160deg, rgba(25,40,80,0.8), rgba(30,120,220,0.55))'}), display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
              <Ring s={s} pct={p.pct * Math.min(1, Math.max(0, (t - p.at - 0.3) / 0.8))} />
              <div style={{fontSize: 40 * s, fontWeight: 500}}>{Math.round(p.pct * Math.min(1, Math.max(0, (t - p.at - 0.3) / 0.8)))}%</div>
            </div>
            <div style={{...tile(s, {width: 150 * s, background: 'linear-gradient(160deg, #ffd54a, #f2b21b)', color: '#fff'}), display: 'flex', alignItems: 'flex-end', fontSize: 24 * s, fontWeight: 600, lineHeight: 1.35}}>{p.note}</div>
          </div>
          <div style={{marginTop: 18 * s, fontFamily: BOLD, fontWeight: 800, fontStyle: 'italic', fontSize: 22 * s, color: '#fff', letterSpacing: '0.02em'}}>{p.motto}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Ring = ({s, pct}) => {
  const r = 30 * s;
  const c = 2 * Math.PI * r;
  return (
    <svg width={76 * s} height={76 * s} style={{display: 'block'}}>
      <circle cx={38 * s} cy={38 * s} r={r} stroke="rgba(255,255,255,0.25)" strokeWidth={6 * s} fill="none" />
      <circle cx={38 * s} cy={38 * s} r={r} stroke="#4ade80" strokeWidth={6 * s} fill="none" strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${38 * s} ${38 * s})`} />
    </svg>
  );
};

export const holoPanel = {
  label: '全息玻璃面板',
  desc: '玻璃质感的小组件面板（头像、日历、进度环、便签），从指尖飞出来带透视翻转展开，之后轻轻浮动',
  component: HoloPanel,
  duration: 3,
  defaults: {name: '剪辑工作台', slogan: 'KEEP BUILDING', motto: 'DO ONE THING AT A TIME, AND DO WELL.', day: '21', week: '周二', agenda: '今天剪 3 条视频', pct: 72, note: '先把 A roll 剪顺', x: 36, y: 17, w: 66, tiltY: 16, tiltX: 6, fromX: 26, fromY: 42, at: 0.1, flyDur: 0.5},
  schema: [
    {key: 'name', label: '名字', type: 'text', group: '内容'},
    {key: 'slogan', label: '右上口号', type: 'text', group: '内容'},
    {key: 'motto', label: '底部一句', type: 'text', group: '内容'},
    {key: 'day', label: '日期', type: 'text', group: '内容'},
    {key: 'week', label: '星期', type: 'text', group: '内容'},
    {key: 'agenda', label: '日程', type: 'text', group: '内容'},
    {key: 'pct', label: '进度环', type: 'number', min: 0, max: 100, step: 1, unit: '%', group: '内容'},
    {key: 'note', label: '黄色便签', type: 'text', group: '内容'},
    {key: 'x', label: '中心 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '中心 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'w', label: '宽度', type: 'number', min: 30, max: 100, step: 1, unit: '%', group: '位置'},
    {key: 'tiltY', label: '左右倾斜', type: 'number', min: -45, max: 45, step: 1, unit: '°', group: '位置'},
    {key: 'tiltX', label: '上下倾斜', type: 'number', min: -45, max: 45, step: 1, unit: '°', group: '位置'},
    {key: 'fromX', label: '飞出点 x（指尖）', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '动画'},
    {key: 'fromY', label: '飞出点 y（指尖）', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '动画'},
    {key: 'at', label: '飞出时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'flyDur', label: '飞出用时', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 发光光带 + logo ----------
// 一条三次贝塞尔曲线（a → c1 → c2 → b，坐标是画面 %），几股细光沿着它扭着走，从左往右画出来；logo 沿曲线滑
const bez = (a, c1, c2, b, u) => {
  const v = 1 - u;
  return [0, 1].map((i) => v * v * v * a[i] + 3 * v * v * u * c1[i] + 3 * v * u * u * c2[i] + u * u * u * b[i]);
};
const pt = (str) => String(str).split(',').map(Number);

export const HoloRibbon = ({params: p}) => {
  const {s, fps, frame, t, W, H} = useT();
  const [a, c1, c2, b] = [p.a, p.c1, p.c2, p.b].map(pt).map(([x, y]) => [(x / 100) * W, (y / 100) * H]);
  const draw = interpolate(frame, [p.at * fps, (p.at + p.drawDur) * fps], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  if (draw <= 0) return null;
  const N = 90;
  const showRibbon = p.showRibbon !== false; // 只要玻璃按钮时关掉（按钮要放在人前面一层，光带在人后面）
  const strand = (k) => {
    const pts = [];
    for (let i = 0; i <= N * draw; i++) {
      const u = i / N;
      const [x, y] = bez(a, c1, c2, b, u);
      const [x2, y2] = bez(a, c1, c2, b, Math.min(1, u + 0.01));
      const len = Math.hypot(x2 - x, y2 - y) || 1;
      const nx = -(y2 - y) / len;
      const ny = (x2 - x) / len;
      // 每股光带离中线的距离按正弦扭动，随时间流动；两端收拢
      const amp = p.width * s * Math.sin(Math.PI * u) * (0.4 + 0.6 * Math.sin(u * 9 + k * 2.1 + t * 3));
      pts.push(`${(x + nx * amp * (k - 1.5) * 0.9).toFixed(1)},${(y + ny * amp * (k - 1.5) * 0.9).toFixed(1)}`);
    }
    return pts.join(' ');
  };
  const logos = list(p.logos);
  const colors = list(p.colors);
  return (
    <AbsoluteFill>
      {showRibbon ? <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <defs>
          <filter id="holoGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={10 * s} result="b1" />
            <feGaussianBlur in="SourceGraphic" stdDeviation={3 * s} result="b2" />
            <feMerge>
              <feMergeNode in="b1" />
              <feMergeNode in="b1" />
              <feMergeNode in="b2" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#holoGlow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {[0, 1, 2, 3].map((k) => (
            <polyline key={`o${k}`} points={strand(k)} stroke="#ff7a00" strokeWidth={9 * s} opacity={0.55} />
          ))}
          {[0, 1, 2, 3].map((k) => (
            <polyline key={`m${k}`} points={strand(k)} stroke="#ffc23d" strokeWidth={4 * s} />
          ))}
          {[1, 2].map((k) => (
            <polyline key={`c${k}`} points={strand(k)} stroke="#fff6d2" strokeWidth={2 * s} />
          ))}
        </g>
      </svg> : null}
      {/* logo：等距排在曲线上一起往前滑；离两端近的淡出，刚画到的地方才出现 */}
      {showRibbon && logos.map((name, i) => {
        const u = (((i / logos.length + (t - p.at) * p.speed) % 1) + 1) % 1;
        if (u > draw) return null;
        const [x, y] = bez(a, c1, c2, b, u);
        const edge = Math.min(1, u / 0.08, (1 - u) / 0.08);
        const size = p.logoSize * s * (0.85 + 0.25 * Math.sin(Math.PI * u));
        const col = colors[i % colors.length] || '#ffffff';
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x - size / 2,
              top: y - size / 2,
              width: size,
              height: size,
              borderRadius: '50%',
              background: `radial-gradient(circle at 35% 30%, #ffffff, ${col} 70%)`,
              boxShadow: `0 0 ${24 * s}px rgba(255,190,80,0.9), inset 0 0 0 ${3 * s}px rgba(255,255,255,0.85)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: BOLD,
              fontWeight: 800,
              fontSize: size * 0.3,
              color: '#1a1a1a',
              opacity: edge,
              filter: `blur(${p.speed > 0.15 ? 1.5 * s : 0}px)`,
            }}
          >
            {name}
          </div>
        );
      })}
      {/* 玻璃按钮：光带画完后浮起 */}
      {p.label ? (
        <div style={{position: 'absolute', left: `${p.lx}%`, top: `${p.ly}%`, transform: `translate(-50%, ${(1 - progress(frame, (p.at + p.drawDur) * fps, 0.35 * fps)) * 20 * s - 50}%)`, opacity: progress(frame, (p.at + p.drawDur) * fps, 0.35 * fps), ...glass(s, {borderRadius: 999, padding: `${16 * s}px ${44 * s}px`, boxShadow: `0 0 ${30 * s}px rgba(255,255,255,0.25)`}), fontFamily: BOLD, fontWeight: 800, fontSize: 40 * s, letterSpacing: '0.08em', color: '#fff', whiteSpace: 'nowrap', textShadow: `0 ${2 * s}px ${6 * s}px rgba(0,0,0,0.5)`}}>
          {p.label}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const holoRibbon = {
  label: '发光光带 + logo',
  desc: '橙色发光光带（几股细光扭着走）沿曲线从左往右画出，logo 沿光带滑过；放在抠像下面一层就是绕到人身后',
  component: HoloRibbon,
  duration: 4,
  defaults: {a: '8,60', c1: '22,14', c2: '78,18', b: '92,56', width: 26, logos: 'AI 1; AI 2; AI 3; AI 4; AI 5; AI 6', colors: '#f3a76b; #9fe3c9; #9cc3ff; #c7c7c7; #ffd36b; #8fb1ff', logoSize: 120, speed: 0.12, at: 0.1, drawDur: 0.7, label: 'CHOOSE YOUR AI', lx: 50, ly: 6, showRibbon: true},
  schema: [
    {key: 'a', label: '起点（x,y %）', type: 'text', group: '曲线'},
    {key: 'c1', label: '控制点 1', type: 'text', group: '曲线'},
    {key: 'c2', label: '控制点 2', type: 'text', group: '曲线'},
    {key: 'b', label: '终点（x,y %）', type: 'text', group: '曲线'},
    {key: 'width', label: '光带宽度', type: 'number', min: 4, max: 80, step: 1, unit: 'px', group: '曲线'},
    {key: 'logos', label: 'logo 文字（; 分隔）', type: 'textarea', group: 'logo'},
    {key: 'colors', label: 'logo 颜色（; 分隔）', type: 'text', group: 'logo'},
    {key: 'logoSize', label: 'logo 大小', type: 'number', min: 40, max: 260, step: 2, unit: 'px', group: 'logo'},
    {key: 'showRibbon', label: '显示光带和 logo', type: 'bool', group: '按钮', hint: '按钮要在人前面时，另放一个只开按钮的到上层'},
    {key: 'label', label: '玻璃按钮文字（可空）', type: 'text', group: '按钮'},
    {key: 'lx', label: '按钮 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '按钮'},
    {key: 'ly', label: '按钮 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '按钮'},
    {key: 'speed', label: '滑动速度', type: 'number', min: 0, max: 1, step: 0.01, unit: '圈/秒', group: '动画'},
    {key: 'at', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'drawDur', label: '画出用时', type: 'number', min: 0.1, max: 3, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 指尖光点 ----------
// params.tracks = [[x,y]|null, …] 的数组（每只手一条，逐帧，0~1），由 tools/hand_pose.js 的结果写进来；windows = 「起,止;起,止」只在这些时间段亮
export const HoloTips = ({params: p}) => {
  const {s, fps, frame, t, W, H} = useT();
  const wins = list(p.windows).map((w) => w.split(',').map(Number));
  const on = Math.max(0, ...wins.map(([a, b]) => Math.min(progress(frame, a * fps, 0.2 * fps), 1 - progress(frame, (b - 0.2) * fps, 0.2 * fps))));
  if (on <= 0) return null;
  return (
    <AbsoluteFill>
      {(p.tracks ?? []).map((tr, i) => {
        const trail = [0, 2, 4, 6, 8].map((d) => tr[frame - d]).filter(Boolean);
        if (!tr[frame]) return null;
        return trail.map(([x, y], j) => {
          const r = (j === 0 ? 26 : 18 - j * 3) * s * (1 + 0.15 * Math.sin(t * 12 + i));
          return (
            <div
              key={`${i}-${j}`}
              style={{
                position: 'absolute',
                left: x * W - r,
                top: y * H - r,
                width: r * 2,
                height: r * 2,
                borderRadius: '50%',
                background: j === 0 ? 'radial-gradient(circle, #ffffff 0%, #ffe7a3 35%, rgba(255,170,40,0.0) 72%)' : 'radial-gradient(circle, rgba(255,210,120,0.8), rgba(255,150,30,0) 70%)',
                boxShadow: j === 0 ? `0 0 ${40 * s}px ${12 * s}px rgba(255,170,40,0.55)` : undefined,
                opacity: on * (1 - j * 0.18),
              }}
            />
          );
        });
      })}
    </AbsoluteFill>
  );
};

export const holoTips = {
  label: '指尖光点',
  desc: '跟着手指走的发光点（带一点拖尾），手的位置用 tools/hand_pose.js（macOS Vision）逐帧算出来写进 tracks',
  component: HoloTips,
  duration: 3,
  defaults: {tracks: [], windows: '0,3'},
  schema: [{key: 'windows', label: '亮的时间段（起,止; 起,止）', type: 'text', group: '动画'}],
};
