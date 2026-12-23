import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';

// 角标：左上角一枚小胶囊（✻ 图标慢慢转 + 文字），开头从左边滑入，全片挂着
export const Badge = ({params: p}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const pin = progress(frame, p.delay * fps, 0.45 * fps);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        opacity: pin * p.opacity,
        // 居中（画面中间的一行注释，比如手稿上「✻ 做了很多笔记」）：以中心定位、轻轻上浮；默认左上角从左滑入
        transform: p.center ? `translate(-50%, -50%) translateY(${(1 - pin) * 24 * s}px)` : `translateX(${(1 - pin) * -40 * s}px)`,
        display: 'flex',
        alignItems: 'center',
        gap: 12 * s,
        padding: `${10 * s}px ${22 * s}px ${10 * s}px ${16 * s}px`,
        borderRadius: 999,
        background: 'rgba(15,15,18,0.55)',
        border: `${1.5 * s}px solid rgba(255,255,255,0.28)`,
        backdropFilter: 'blur(8px)',
        boxShadow: '0 4px 18px rgba(0,0,0,0.25)',
      }}
    >
      <span style={{display: 'inline-block', color: p.iconColor, fontSize: p.fontSize * 1.15 * s, lineHeight: 1, transform: `rotate(${(frame / fps) * 40}deg)`}}>✻</span>
      <span style={{fontFamily: FONTS.hei, fontWeight: 600, fontSize: p.fontSize * s, color: p.textColor || '#fff', letterSpacing: '0.04em', whiteSpace: 'nowrap'}}>{p.text}</span>
    </div>
  );
};

export const badge = {
  label: '角标',
  desc: '左上角小胶囊：旋转的 ✻ + 一行字，全片挂着（比如「AI 剪辑」）',
  component: Badge,
  duration: 10,
  defaults: {text: 'AI 剪辑', x: 4.5, y: 3.2, fontSize: 30, iconColor: '#e8875b', textColor: '#ffffff', center: false, opacity: 0.95, delay: 0.3},
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'iconColor', label: '图标颜色', type: 'color', group: '内容'},
    {key: 'textColor', label: '文字颜色', type: 'color', group: '内容'},
    {key: 'center', label: '居中定位', type: 'bool', group: '位置', hint: '打开后位置按中心算（放画面中间用）'},
    {key: 'fontSize', label: '字号', type: 'number', min: 14, max: 80, step: 1, unit: 'px', group: '外观'},
    {key: 'opacity', label: '不透明度', type: 'number', min: 0.1, max: 1, step: 0.05, group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};
