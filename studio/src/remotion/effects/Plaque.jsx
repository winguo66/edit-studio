import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD, progress} from '../anim.js';

// 青绿→藏蓝渐变的圆角牌子 + 细金边，金色斜体宋体字（/ 换行）+ 斜体细字距英文
export const Plaque = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fade = Math.min(progress(frame, 0, p.enterDur * fps), 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps));
  const lines = p.text.split('/');
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)', opacity: fade}}>
      <div
        style={{
          padding: `${p.fontSize * 0.32}px ${p.fontSize * 0.9}px ${p.fontSize * (p.sub ? 0.22 : 0.32)}px`,
          borderRadius: p.shape === 'pill' ? 999 : p.fontSize * 0.22,
          background: `linear-gradient(100deg, ${p.colorLeft} 0%, ${p.colorRight} 100%)`,
          border: `2px solid ${p.borderColor}`,
          boxShadow: '0 8px 28px rgba(0,0,0,0.4)',
          textAlign: 'center',
          whiteSpace: 'nowrap',
        }}
      >
        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              fontFamily: FONTS.song,
              fontWeight: 700,
              fontSize: p.fontSize * (lines.length > 1 ? 0.8 : 1),
              letterSpacing: `${p.letterSpacing}em`,
              marginRight: `-${p.letterSpacing}em`,
              lineHeight: 1.35,
              transform: p.italic ? 'skewX(-10deg)' : undefined,
              ...GOLD,
              filter: 'drop-shadow(-1px 2px 0 rgba(0,0,0,0.45))',
            }}
          >
            {l}
          </div>
        ))}
        {p.sub ? (
          <div style={{fontFamily: FONTS.didot, fontStyle: 'italic', fontSize: p.fontSize * 0.28, letterSpacing: '0.3em', marginRight: '-0.3em', color: '#e6cf8f', marginTop: 4}}>{p.sub}</div>
        ) : null}
      </div>
    </div>
  );
};

export const plaque = {
  label: '金字横牌',
  desc: '「一病万事空」：青绿到藏蓝的圆角牌 + 细金边 + 金色斜体字',
  component: Plaque,
  duration: 3,
  defaults: {
    text: '一病万事空',
    sub: 'ALL IS VOID WHEN SICK',
    shape: 'rect',
    italic: true,
    fontSize: 84,
    letterSpacing: 0.45,
    colorLeft: '#3d7466',
    colorRight: '#2f3f72',
    borderColor: '#d8c48d',
    x: 50,
    y: 66,
    enterDur: 0.15,
    exitDur: 0.15,
  },
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '文字', hint: '用 / 换行'},
    {key: 'sub', label: '英文', type: 'text', group: '文字'},
    {key: 'italic', label: '中文倾斜', type: 'bool', group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 30, max: 200, step: 1, unit: 'px', group: '文字'},
    {key: 'letterSpacing', label: '字距', type: 'number', min: 0, max: 1, step: 0.01, unit: 'em', group: '文字'},
    {key: 'shape', label: '形状', type: 'select', options: [['rect', '圆角矩形'], ['pill', '胶囊']], group: '外观'},
    {key: 'colorLeft', label: '左侧颜色', type: 'color', group: '外观'},
    {key: 'colorRight', label: '右侧颜色', type: 'color', group: '外观'},
    {key: 'borderColor', label: '金边', type: 'color', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'enterDur', label: '淡入', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
