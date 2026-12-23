import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD_YELLOW, progress} from '../anim.js';

// 背后一个半透明灰白大号数字，前面金黄宋体标题 + 细字距英文；通常紧跟在胶片烧灼转场后面，硬切出现
export const NumberCard = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fade = p.enterDur > 0 ? progress(frame, 0, p.enterDur * fps) : 1;
  const out = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  // 砸入：数字从大到正常、带一点模糊（配合抠像挡在数字前面用）
  const slam = p.numberEnter === 'slam' ? progress(frame, 0, 0.28 * fps) : 1;
  return (
    <AbsoluteFill style={{opacity: Math.min(fade, out)}}>
      {p.dim > 0 && <AbsoluteFill style={{background: '#000', opacity: p.dim}} />}
      <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)', textAlign: 'center'}}>
        <div
          style={{
            fontFamily: FONTS.din,
            fontWeight: 700,
            fontSize: p.numberSize,
            lineHeight: 1,
            color: p.numberColor,
            ...(p.numberGold ? GOLD_YELLOW : {}),
            opacity: p.numberOpacity * Math.min(1, slam * 3),
            letterSpacing: '-0.02em',
            whiteSpace: 'nowrap', // 容器是 left:50% 的绝对定位，不加会被压到半屏宽、「千万美元」断成两行
            transform: `scale(${1 + (1 - slam) * 0.45})`,
            filter: slam < 1 ? `blur(${(1 - slam) * 18}px)` : undefined,
          }}
        >
          {p.number}
        </div>
        <div style={{position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap'}}>
          <div
            style={{
              fontFamily: FONTS.song,
              fontWeight: 900,
              fontSize: p.titleSize,
              letterSpacing: '0.06em',
              lineHeight: 1.2,
              ...GOLD_YELLOW,
              filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.5))',
            }}
          >
            {p.title}
          </div>
          <div style={{fontFamily: FONTS.didot, fontSize: p.subSize, letterSpacing: '0.42em', marginRight: '-0.42em', color: '#e9bd3a', marginTop: 10}}>{p.sub}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const numberCard = {
  label: '数字章节卡',
  desc: '「03 尽量诚实」：半透明大号数字在后，金黄标题 + 英文在前',
  component: NumberCard,
  duration: 2.5,
  defaults: {number: '03', title: '尽量诚实', sub: 'AS HONEST AS POSSIBLE', numberSize: 460, numberOpacity: 0.3, titleSize: 96, subSize: 26, x: 50, y: 42, dim: 0.2, enterDur: 0.25, exitDur: 0, numberColor: '#e9e9e9', numberGold: false, numberEnter: 'none'},
  schema: [
    {key: 'number', label: '数字', type: 'text', group: '文字'},
    {key: 'title', label: '标题', type: 'text', group: '文字'},
    {key: 'sub', label: '英文', type: 'text', group: '文字'},
    {key: 'numberSize', label: '数字字号', type: 'number', min: 100, max: 900, step: 1, unit: 'px', group: '文字'},
    {key: 'numberColor', label: '数字颜色', type: 'color', group: '文字'},
    {key: 'numberGold', label: '数字金色渐变', type: 'bool', group: '文字'},
    {key: 'numberEnter', label: '数字入场', type: 'select', options: [['none', '硬切'], ['slam', '砸入']], group: '动画'},
    {key: 'numberOpacity', label: '数字不透明度', type: 'number', min: 0, max: 1, step: 0.01, group: '文字'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 30, max: 220, step: 1, unit: 'px', group: '文字'},
    {key: 'subSize', label: '英文字号', type: 'number', min: 10, max: 80, step: 1, unit: 'px', group: '文字'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 0.9, step: 0.01, group: '位置'},
    {key: 'enterDur', label: '淡入', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画', hint: '参考是 0（硬切）'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
