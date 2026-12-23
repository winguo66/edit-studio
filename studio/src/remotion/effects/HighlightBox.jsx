import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';

// - 底：从左到右的浅金渐变 #f4ebb3 → #e8d481 → #ddc150（上下一样亮），圆角约为条高的 10%
// - 边：一圈 1.5px 的亮奶白描边 + 外面一圈柔和的浅色光晕（不是黑色投影）
// - 字：深橄榄灰 #423c22，中等粗细、笔画带锋、微微右倾，字距很宽（约 0.6 个字）
// - 入场：从下方约一个条高的位置升上来，0.25 秒缓出
export const HighlightBox = ({params: p0, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  // 字多时自动缩小，保证整条放得进画面（左右各留 4%）
  const n = Array.from(p0.text).length;
  const est = p0.fontSize * (n * (1 + p0.letterSpacing) - p0.letterSpacing + 2 * p0.padX);
  const p = est > width * 0.92 ? {...p0, fontSize: (p0.fontSize * width * 0.92) / est} : p0;
  const fs = p.fontSize;
  const r = progress(frame, 0, p.enterDur * fps);
  const out = p.exitDur > 0 ? 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps) : 1;
  const h = fs * 1.95;
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        transform: `translate(-50%, -50%) translateY(${(1 - r) * h * 1.1}px)`,
        opacity: Math.min(interpolate(r, [0, 0.35], [0, 1], {extrapolateRight: 'clamp'}), out),
      }}
    >
      <div
        style={{
          height: h,
          display: 'flex',
          alignItems: 'center',
          padding: `0 ${fs * p.padX}px`,
          borderRadius: h * 0.1,
          background: 'linear-gradient(90deg, #f4ebb3 0%, #f0e09b 30%, #e8d481 55%, #ddc150 100%)',
          boxShadow: `0 0 0 ${fs * 0.02}px rgba(253,248,222,0.95), 0 0 ${fs * 0.16}px ${fs * 0.03}px rgba(255,250,225,0.35), 0 0 ${fs * 0.45}px rgba(255,248,215,0.18)`,
        }}
      >
        <div
          style={{
            fontFamily: FONTS[p.font] ?? FONTS.meihei,
            fontSize: fs,
            lineHeight: 1,
            letterSpacing: `${p.letterSpacing}em`,
            marginRight: `-${p.letterSpacing}em`,
            color: p.color,
            whiteSpace: 'nowrap',
            transform: `skewX(${-p.slant}deg)`,
          }}
        >
          {p.text}
        </div>
      </div>
    </div>
  );
};

export const highlightBox = {
  label: '黄底黑字条',
  desc: '「畏威不畏德」：浅金横向渐变圆角条 + 亮边柔光，深橄榄灰字微右倾、字距宽，从下方升上来',
  component: HighlightBox,
  duration: 3,
  defaults: {text: '畏威不畏德', font: 'meihei', fontSize: 78, color: '#423c22', letterSpacing: 0.34, slant: 6, padX: 0.95, x: 50, y: 70, enterDur: 0.25, exitDur: 0},
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 24, max: 200, step: 1, unit: 'px', group: '内容'},
    {key: 'font', label: '字体', type: 'select', options: [['meihei', '美黑'], ['song', '宋体'], ['hei', '黑体']], group: '外观'},
    {key: 'color', label: '字色', type: 'color', group: '外观'},
    {key: 'letterSpacing', label: '字距（em）', type: 'number', min: 0, max: 1.5, step: 0.02, group: '外观'},
    {key: 'slant', label: '右倾角度', type: 'number', min: 0, max: 15, step: 0.5, unit: '°', group: '外观'},
    {key: 'padX', label: '左右留白（em）', type: 'number', min: 0.2, max: 3, step: 0.05, group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'enterDur', label: '升起时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
