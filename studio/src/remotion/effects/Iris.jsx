import {AbsoluteFill, useVideoConfig} from 'remotion';

export const Iris = ({params: p}) => {
  const {width, height} = useVideoConfig();
  const r = (p.radius / 100) * width;
  const cx = (p.x / 100) * width;
  const cy = (p.y / 100) * height;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle ${r + p.feather}px at ${cx}px ${cy}px, transparent ${r - p.feather}px, ${p.color} ${r + p.feather}px)`,
        opacity: p.darkness,
      }}
    />
  );
};

export const iris = {
  label: '圆形聚光',
  desc: '画面只留中间的圆，圆外压黑，边缘柔和',
  component: Iris,
  duration: 3,
  defaults: {radius: 46, feather: 40, x: 50, y: 40, color: '#03090b', darkness: 0.95},
  schema: [
    {key: 'radius', label: '半径', type: 'number', min: 10, max: 100, step: 0.5, unit: '% 宽', group: '外观'},
    {key: 'feather', label: '边缘柔和', type: 'number', min: 0, max: 200, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '圆心 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '外观'},
    {key: 'y', label: '圆心 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '外观'},
    {key: 'color', label: '圆外颜色', type: 'color', group: '外观'},
    {key: 'darkness', label: '压黑程度', type: 'number', min: 0, max: 1, step: 0.01, group: '外观'},
  ],
};
