import {AbsoluteFill, interpolate, interpolateColors, useCurrentFrame} from 'remotion';

// 参考里段落之间的「胶片烧灼」转场（约 8 帧）：
// 左奶白 → 黄 → 橙 → 红 → 右侧黑，一条白色竖光，左上角一个黑色打孔；颜色从橙到亮白再到暗红
const STOPS = [
  ['#ffd892', '#ffb53e', '#e9531f', '#5a0b0b'],
  ['#fffbea', '#ffeaa6', '#ffa63d', '#b2291b'],
  ['#ff9a9a', '#ff4b3c', '#c4121d', '#220303'],
];

export const FilmBurn = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const t = durationInFrames > 1 ? frame / (durationInFrames - 1) : 1;
  const c = (i) => interpolateColors(t, [0, 0.45, 1], STOPS.map((s) => s[i]));
  const blackFrom = interpolate(t, [0, 0.5, 1], [90, 94, 80]);
  const opacity = interpolate(t, [0, 0.15, 0.85, 1], [p.edge, 1, 1, p.edge]);
  const streak = interpolate(t, [0, 1], [17, 23]);
  return (
    <AbsoluteFill style={{opacity}}>
      <AbsoluteFill
        style={{
          background: `linear-gradient(${p.angle}deg, ${c(0)} 0%, ${c(1)} 32%, ${c(2)} 66%, ${c(3)} ${blackFrom - 6}%, #000 ${blackFrom}%)`,
        }}
      />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 20% 45%, rgba(255,255,255,0.35), transparent 55%)', mixBlendMode: 'screen'}} />
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${streak}%`,
          width: 6,
          background: '#fff',
          boxShadow: '0 0 18px 6px rgba(255,255,255,0.75), 0 0 60px 20px rgba(255,220,180,0.4)',
        }}
      />
      <div style={{position: 'absolute', left: '7%', top: '8%', width: '8%', aspectRatio: '1', borderRadius: '50%', background: '#0a0a0a'}} />
    </AbsoluteFill>
  );
};

export const filmBurn = {
  label: '胶片烧灼转场',
  desc: '参考里段落之间的橙白闪光（约 0.27 秒），放在两段画面的切点上',
  component: FilmBurn,
  duration: 0.27,
  defaults: {angle: 90, edge: 0.85, hideSubtitles: true},
  schema: [
    {key: 'angle', label: '方向', type: 'number', min: 0, max: 360, step: 1, unit: '°', group: '外观', hint: '90 = 从左到右'},
    {key: 'edge', label: '首尾帧不透明度', type: 'number', min: 0, max: 1, step: 0.01, group: '外观'},
    {key: 'hideSubtitles', label: '期间隐藏字幕', type: 'bool', group: '外观'},
  ],
};
