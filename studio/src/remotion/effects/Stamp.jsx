import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD} from '../anim.js';

// 金色印章：从大到小「砸」在画面上（带一点过冲和震动），双圈环 + 中间大字 + 上下小字
// 用在「全程我没有做任何的编辑」这类强调结论的地方，比如「0 次手动剪辑」
export const Stamp = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const k = width / 1080;
  const t = frame / fps - p.delay;
  if (t < 0) return null;
  const slam = p.slamDur;
  // 2.4 倍 → 0.92（过冲）→ 1
  const scale = interpolate(t, [0, slam, slam + 0.12], [p.fromScale, 0.92, 1], {extrapolateRight: 'clamp'});
  const opacity = interpolate(t, [0, slam * 0.5], [0, 1], {extrapolateRight: 'clamp'}) * interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // 砸下去那一刻抖几下
  const shakeT = t - slam;
  const shake = shakeT > 0 && shakeT < 0.25 ? Math.sin(shakeT * 90) * (1 - shakeT / 0.25) * 9 * k : 0;
  const D = p.size * k;
  const ring = (inset, w) => ({position: 'absolute', inset: inset * k, borderRadius: '50%', border: `${w * k}px solid ${p.color}`, boxShadow: `0 0 ${16 * k}px ${p.color}55, inset 0 0 ${12 * k}px ${p.color}33`});
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        width: D,
        height: D,
        marginLeft: -D / 2 + shake,
        marginTop: -D / 2,
        transform: `rotate(${p.rotate}deg) scale(${scale})`,
        opacity,
        filter: `drop-shadow(0 ${10 * k}px ${26 * k}px rgba(0,0,0,0.65))`,
      }}
    >
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle, rgba(20,16,8,0.92) 0%, rgba(10,8,4,0.86) 70%)'}} />
      <div style={ring(0, 7)} />
      <div style={ring(16, 2.5)} />
      <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center'}}>
        <div style={{fontFamily: FONTS.din, fontWeight: 700, fontSize: p.topSize * k, letterSpacing: '0.28em', color: p.color, marginBottom: 2 * k}}>{p.top}</div>
        <div style={{fontFamily: FONTS.din, fontWeight: 800, fontSize: p.bigSize * k, lineHeight: 0.95, ...GOLD}}>{p.big}</div>
        <div style={{fontFamily: FONTS.shuhei, fontWeight: 700, fontSize: p.textSize * k, color: '#fbefc8', marginTop: 6 * k, letterSpacing: '0.08em'}}>{p.text}</div>
        <div style={{fontFamily: FONTS.din, fontSize: p.subSize * k, letterSpacing: '0.3em', color: p.color, marginTop: 4 * k}}>{p.sub}</div>
      </div>
    </div>
  );
};

export const stamp = {
  label: '金色印章',
  desc: '金色双圈印章从大到小砸下来（过冲 + 震动），中间大字，适合强调结论：「0 次手动剪辑」',
  component: Stamp,
  duration: 2.5,
  defaults: {
    top: 'MANUAL EDITS',
    big: '0',
    text: '次手动剪辑',
    sub: 'ALL BY AI',
    x: 74,
    y: 63,
    size: 330,
    rotate: -10,
    color: '#e6c785',
    delay: 0,
    slamDur: 0.18,
    fromScale: 2.4,
    topSize: 22,
    bigSize: 150,
    textSize: 40,
    subSize: 20,
  },
  schema: [
    {key: 'big', label: '中间大字', type: 'text', group: '文字'},
    {key: 'text', label: '大字下面', type: 'text', group: '文字'},
    {key: 'top', label: '上方英文', type: 'text', group: '文字'},
    {key: 'sub', label: '下方英文', type: 'text', group: '文字'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'size', label: '直径', type: 'number', min: 120, max: 800, step: 1, unit: 'px', group: '位置'},
    {key: 'rotate', label: '倾斜', type: 'number', min: -45, max: 45, step: 1, unit: '°', group: '位置'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'delay', label: '延迟', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'slamDur', label: '砸下时长', type: 'number', min: 0.05, max: 1, step: 0.01, unit: 's', group: '动画'},
  ],
};
