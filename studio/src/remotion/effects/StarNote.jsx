import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {useUserFonts} from '../userFonts.js';

const BOLD_SANS = '"UF_SourceHanSansSC", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif';

// 星号黄字注释：
// 无底框、左上安全区左对齐、略斜体粗黄字 + 外黑描边与柔和阴影，字号比正文字幕小一号，逐行以 * 开头补充说明/强调
export const StarNote = ({params: p, durationInFrames}) => {
  useUserFonts();
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const lines = String(p.text ?? '').split('\n').filter(Boolean);
  const out = p.exitDur > 0 ? 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps) : 1;
  const alignStyle =
    p.align === 'center'
      ? {left: `${p.x}%`, transform: 'translateX(-50%)', textAlign: 'center'}
      : p.align === 'right'
        ? {left: `${p.x}%`, transform: 'translateX(-100%)', textAlign: 'right'}
        : {left: `${p.x}%`, textAlign: 'left'};
  const enter = p.enter ?? 'fade';

  return (
    <div
      style={{
        position: 'absolute',
        top: `${p.y}%`,
        ...alignStyle,
        opacity: out,
        maxWidth: `${p.maxWidth ?? 78}%`,
      }}
    >
      {lines.map((line, idx) => {
        const a = progress(frame, idx * (p.stagger ?? 0.35) * fps, (p.enterDur ?? 0.45) * fps);
        const slant = `skewX(-${p.slant ?? 9}deg)`;
        const animCss =
          enter === 'softRise'
            ? {opacity: a, transform: `translateY(${(1 - a) * 16 * s}px) ${slant}`}
            : enter === 'wipe'
              ? {
                  opacity: Math.min(1, a * 2.2),
                  transform: slant,
                  clipPath: `inset(-20% ${(1 - a) * 100}% -20% -5%)`,
                }
              : {opacity: a, transform: slant}; // fade：纯渐现
        return (
          <div
            key={idx}
            style={{
              fontFamily: FONTS[p.font] ?? BOLD_SANS,
              fontWeight: 700,
              fontSize: (p.fontSize ?? 44) * s,
              lineHeight: p.lineHeight ?? 1.38,
              letterSpacing: '0.03em',
              color: p.color ?? '#ffe01b',
              whiteSpace: 'nowrap',
              WebkitTextStroke: p.strokeWidth ? `${p.strokeWidth * 2 * s}px ${p.strokeColor ?? '#000000'}` : undefined,
              paintOrder: 'stroke fill',
              textShadow: `0 ${3 * s}px ${10 * s}px rgba(0,0,0,0.82), 0 ${1 * s}px ${3 * s}px rgba(0,0,0,0.9)`,
              transformOrigin: 'left center',
              ...animCss,
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

export const starNote = {
  label: '星号黄字注释',
  desc: '无底框、左上安全区斜体粗黄字 + 细黑描边（比正文字幕小一号），以 * 开头做屏幕补充说明/强调，支持渐现/柔浮/扫出',
  component: StarNote,
  duration: 3.2,
  defaults: {
    text: '*名词一：一句话解释\n*名词二：一句话解释',
    font: 'hei',
    fontSize: 44,
    color: '#ffe01b',
    strokeWidth: 3,
    strokeColor: '#000000',
    slant: 9,
    lineHeight: 1.38,
    maxWidth: 78,
    x: 13,
    y: 11.5,
    align: 'left',
    enter: 'fade',
    enterDur: 0.45,
    stagger: 0.35,
    exitDur: 0.25,
  },
  schema: [
    {key: 'text', label: '注释内容（换行分行）', type: 'textarea', group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 22, max: 90, step: 1, unit: 'px', group: '文字'},
    {key: 'color', label: '文字颜色', type: 'color', group: '文字'},
    {key: 'slant', label: '右斜角度', type: 'number', min: 0, max: 20, step: 0.5, unit: '°', group: '文字'},
    {key: 'lineHeight', label: '行高', type: 'number', min: 1.0, max: 2.0, step: 0.02, group: '文字'},
    {key: 'strokeWidth', label: '黑边粗细', type: 'number', min: 0, max: 10, step: 0.5, unit: 'px', group: '描边'},
    {key: 'strokeColor', label: '描边颜色', type: 'color', group: '描边'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'align', label: '对齐', type: 'select', options: [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']], group: '位置'},
    {key: 'enter', label: '入场动效', type: 'select', options: [['fade', '渐现'], ['softRise', '轻浮渐现'], ['wipe', '从左扫出']], group: '动画'},
    {key: 'enterDur', label: '入场时长', type: 'number', min: 0.05, max: 1.5, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '逐行间隔', type: 'number', min: 0, max: 1.5, step: 0.02, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出时长', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画'},
  ],
};
