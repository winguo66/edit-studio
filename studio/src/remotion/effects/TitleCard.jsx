import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD, progress} from '../anim.js';

// 背景压暗偏蓝 + 模糊 + 点阵；金色文字带横向动态模糊入场，模糊淡出
export const TitleCard = ({params: p0, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  // 标题太长时自动缩小，保证一行放得下（竖屏里 5 个字以上很容易超出）
  const titleW = Array.from(p0.title).length * p0.fontSize * (1 + p0.letterSpacing);
  const p = titleW > width * 0.9 ? {...p0, fontSize: (p0.fontSize * width * 0.9) / titleW} : p0;
  const pin = progress(frame, 0, p.enterDur * fps);
  const pout = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  const bg = Math.min(progress(frame, 0, 0.25 * fps), pout);
  const q = 1 - pin; // 入场剩余量
  const textBlur = q * 18 + (1 - pout) * 14;
  const textOpacity = Math.min(interpolate(pin, [0, 0.5, 1], [0, 0.8, 1]), pout);
  const scale = 1 + q * 0.25;
  const ghosts = q > 0.02 ? [-3, -2, -1, 1, 2, 3] : [];

  const block = (extra = {}) => (
    <div style={{textAlign: 'center', ...extra}}>
      <div style={{fontFamily: FONTS.optima, fontWeight: 700, fontSize: p.kickerSize, letterSpacing: '0.08em', ...GOLD, filter: 'drop-shadow(-2px 2px 0 rgba(0,0,0,0.5))'}}>
        {p.kicker}
      </div>
      <div
        style={{
          fontFamily: FONTS.song,
          fontWeight: 700,
          fontSize: p.fontSize,
          letterSpacing: `${p.letterSpacing}em`,
          marginRight: `-${p.letterSpacing}em`,
          lineHeight: 1.25,
          whiteSpace: 'nowrap',
          ...GOLD,
          filter: 'drop-shadow(-3px 4px 0 rgba(0,0,0,0.55))',
        }}
      >
        {p.title}
      </div>
      <div
        style={{
          fontFamily: FONTS.optima,
          fontSize: p.subSize,
          letterSpacing: '0.32em',
          marginRight: '-0.32em',
          marginTop: p.subGap,
          whiteSpace: 'nowrap',
          ...GOLD,
          filter: 'drop-shadow(-1px 2px 0 rgba(0,0,0,0.5))',
        }}
      >
        {p.sub}
      </div>
    </div>
  );

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{backdropFilter: `blur(${p.bgBlur * bg}px) brightness(${1 - p.dim * bg}) saturate(${1 - 0.5 * bg})`}} />
      <AbsoluteFill style={{background: p.tint, opacity: p.tintAmount * bg, mixBlendMode: 'color'}} />
      <AbsoluteFill
        style={{
          opacity: p.dots * bg,
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.9) 1.3px, transparent 1.8px)',
          backgroundSize: `${p.dotGap}px ${p.dotGap}px`,
        }}
      />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', transform: `translateY(${p.y - 50}%)`}}>
        <div style={{position: 'relative', transform: `scale(${scale})`, filter: `blur(${textBlur}px)`, opacity: textOpacity}}>
          {ghosts.map((g) => (
            <div key={g} style={{position: 'absolute', inset: 0, transform: `translateX(${g * q * 70}px)`, opacity: 0.22}}>
              {block()}
            </div>
          ))}
          {block({position: 'relative'})}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const titleCard = {
  label: '章节标题卡',
  desc: '「#1/7 存在即受苦」：背景压暗偏蓝 + 点阵，金字动态模糊入场',
  component: TitleCard,
  duration: 3.5,
  defaults: {
    kicker: '#1/7',
    title: '存在即受苦',
    sub: 'LIFE IS SUFFERING',
    fontSize: 150,
    letterSpacing: 0.32,
    kickerSize: 62,
    subSize: 38,
    subGap: 18,
    y: 42,
    dim: 0.58,
    tint: '#1c4f8f',
    tintAmount: 0.75,
    bgBlur: 6,
    dots: 0.35,
    dotGap: 34,
    enterDur: 0.4,
    exitDur: 0.35,
    hideSubtitles: true,
  },
  schema: [
    {key: 'kicker', label: '序号', type: 'text', group: '文字'},
    {key: 'title', label: '标题', type: 'text', group: '文字'},
    {key: 'sub', label: '英文', type: 'text', group: '文字'},
    {key: 'fontSize', label: '标题字号', type: 'number', min: 60, max: 300, step: 1, unit: 'px', group: '文字'},
    {key: 'letterSpacing', label: '标题字距', type: 'number', min: 0, max: 1, step: 0.01, unit: 'em', group: '文字'},
    {key: 'kickerSize', label: '序号字号', type: 'number', min: 20, max: 150, step: 1, unit: 'px', group: '文字'},
    {key: 'subSize', label: '英文字号', type: 'number', min: 12, max: 100, step: 1, unit: 'px', group: '文字'},
    {key: 'subGap', label: '英文间距', type: 'number', min: 0, max: 100, step: 1, unit: 'px', group: '文字'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '文字'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 0.9, step: 0.01, group: '背景'},
    {key: 'tint', label: '背景色调', type: 'color', group: '背景'},
    {key: 'tintAmount', label: '色调强度', type: 'number', min: 0, max: 1, step: 0.01, group: '背景'},
    {key: 'bgBlur', label: '背景模糊', type: 'number', min: 0, max: 40, step: 0.5, unit: 'px', group: '背景'},
    {key: 'dots', label: '点阵强度', type: 'number', min: 0, max: 1, step: 0.01, group: '背景'},
    {key: 'dotGap', label: '点阵间距', type: 'number', min: 10, max: 80, step: 1, unit: 'px', group: '背景'},
    {key: 'enterDur', label: '入场时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '出场时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'hideSubtitles', label: '期间隐藏字幕', type: 'bool', group: '动画'},
  ],
};
