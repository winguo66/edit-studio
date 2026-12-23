import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, FONT_OPTIONS, progress} from '../anim.js';

// 亮字标题：窄体粗白字 + 一圈柔光，铺满画面宽度，
// 字母乱序一个个「闪亮」——第 1 帧半透明、第 2 帧全亮，相邻字母隔约 2.2 帧（6 个字母一行 0.37 秒）。
// 一行一个动效：放在抠像前景（cutoutLayer）下面的轨道 = 字藏在人身后；放在上面 = 字压在人身上。

// 固定种子的乱序，同一段文字每次渲染顺序一样
const shuffle = (n, seed) => {
  const idx = [...Array(n).keys()];
  let s = seed * 9301 + 49297;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
};

export const GlowTitle = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const chars = [...p.text].filter((c) => c !== ' ');
  const colors = String(p.colors ?? '').split(',').map((c) => c.trim()).filter(Boolean); // 每个字母一个颜色，空 = 统一用 color
  const order = shuffle(chars.length, p.seed);
  const startF = p.delay * fps;
  const step = chars.length > 1 ? (p.spread * fps) / (chars.length - 1) : 0;
  const outF = p.exitDur * fps;
  const pOut = outF > 0 ? 1 - progress(frame, durationInFrames - outF, outF) : 1;
  const g = p.glow;
  const glow = `0 0 ${10 * s}px rgba(255,255,255,${0.55 * g}), 0 0 ${34 * s}px rgba(255,255,255,${0.4 * g}), 0 0 ${80 * s}px rgba(255,255,255,${0.22 * g})`;
  return (
    <div
      style={{
        position: 'absolute',
        left: `${(100 - p.width) / 2 + p.x}%`,
        width: `${p.width}%`,
        top: `${p.y}%`,
        transform: 'translateY(-50%)',
        display: 'flex',
        justifyContent: chars.length > 1 ? 'space-between' : 'center',
        alignItems: 'center',
        opacity: pOut,
      }}
    >
      {chars.map((c, i) => {
        const t0 = startF + order.indexOf(i) * step;
        const k = Math.floor(frame - t0); // 亮起后的第几帧
        const a = k < 0 ? 0 : k === 0 ? 0.45 : 1;
        return (
          <span
            key={i}
            style={{
              fontFamily: FONTS[p.font] ?? FONTS.dinc,
              fontWeight: 700,
              fontSize: p.fontSize * s,
              lineHeight: 1,
              color: colors.length ? colors[i % colors.length] : p.color,
              opacity: a,
              textShadow: a > 0 ? glow : 'none',
              transform: `scaleX(${p.scaleX})`,
              // 半透明的那一帧偏灰，像灯管刚通电
              filter: k === 0 ? 'brightness(0.8)' : undefined,
            }}
          >
            {c}
          </span>
        );
      })}
    </div>
  );
};

export const glowTitle = {
  label: '亮字标题',
  desc: '窄体白字带柔光，铺满一行，字母乱序一个个闪亮（Tech 开场）。一行一个；放在抠像前景下面 = 字在人身后',
  component: GlowTitle,
  duration: 3,
  defaults: {
    text: 'HELLO',
    font: 'dinc',
    fontSize: 400,
    scaleX: 1,
    color: '#ffffff',
    colors: '',
    glow: 1,
    x: 0,
    y: 16,
    width: 92,
    delay: 0.1,
    spread: 0.22,
    seed: 1,
    exitDur: 0,
  },
  schema: [
    {key: 'text', label: '文字（一行）', type: 'text', group: '内容'},
    {key: 'font', label: '字体', type: 'select', options: FONT_OPTIONS, group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 60, max: 900, step: 5, unit: 'px', group: '外观'},
    {key: 'scaleX', label: '横向压缩', type: 'number', min: 0.4, max: 1.4, step: 0.02, group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'colors', label: '逐字母颜色（逗号分隔，空 = 统一）', type: 'text', group: '外观'},
    {key: 'glow', label: '柔光强度', type: 'number', min: 0, max: 2, step: 0.05, group: '外观'},
    {key: 'x', label: '水平偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'width', label: '铺开宽度', type: 'number', min: 10, max: 100, step: 1, unit: '%', group: '位置'},
    {key: 'delay', label: '第一个字亮起', type: 'number', min: 0, max: 10, step: 0.03, unit: 's', group: '动画'},
    {key: 'spread', label: '整行亮完用时', type: 'number', min: 0, max: 3, step: 0.03, unit: 's', group: '动画'},
    {key: 'seed', label: '乱序种子', type: 'number', min: 1, max: 99, step: 1, group: '动画'},
    {key: 'exitDur', label: '淡出时长（0 = 直接切走）', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
