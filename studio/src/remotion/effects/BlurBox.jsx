import {AbsoluteFill} from 'remotion';

// 局部高斯模糊
// 用 backdrop-filter 把框后面已经画好的画面就地模糊，框越小越好、刚好盖住每个字；工作台预览上可拖位置、右下角改大小，不烧进素材
// x / y = 框中心（成片画面 %），w / h = 框大小（%），radius = 模糊半径（px，1080 宽画面）
export const BlurBox = ({params: p}) => (
  <AbsoluteFill style={{pointerEvents: 'none'}}>
    <div
      style={{
        position: 'absolute', left: `${p.x - p.w / 2}%`, top: `${p.y - p.h / 2}%`, width: `${p.w}%`, height: `${p.h}%`,
        backdropFilter: `blur(${p.radius}px)`, WebkitBackdropFilter: `blur(${p.radius}px)`,
        borderRadius: p.round, outline: p.outline ? '3px dashed #ffd400' : undefined,
        // 边缘羽化：框四周 feather px 渐变，不留硬边
        maskImage: p.feather ? `linear-gradient(to right, transparent, #000 ${p.feather}px, #000 calc(100% - ${p.feather}px), transparent), linear-gradient(to bottom, transparent, #000 ${p.feather}px, #000 calc(100% - ${p.feather}px), transparent)` : undefined,
        maskComposite: p.feather ? 'intersect' : undefined, WebkitMaskComposite: p.feather ? 'source-in' : undefined,
      }}
    />
  </AbsoluteFill>
);

export const blurBox = {
  label: '局部模糊',
  desc: '在画面一小块上做高斯模糊（盖片方水印 / 时间码 / 台标），不裁画面；预览上可拖位置、右下角改大小',
  component: BlurBox,
  duration: 2,
  defaults: {x: 50, y: 50, w: 30, h: 3, radius: 10, feather: 4, round: 4, outline: false},
  schema: [
    {key: 'x', label: '框中心 x', type: 'number', min: 0, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'y', label: '框中心 y', type: 'number', min: 0, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'w', label: '框宽', type: 'number', min: 0.5, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'h', label: '框高', type: 'number', min: 0.5, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'radius', label: '模糊强度', type: 'number', min: 1, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'feather', label: '边缘羽化', type: 'number', min: 0, max: 30, step: 1, unit: 'px', group: '外观'},
    {key: 'round', label: '圆角', type: 'number', min: 0, max: 30, step: 1, unit: 'px', group: '外观'},
    {key: 'outline', label: '显示框线（调位置用）', type: 'bool', group: '外观'},
  ],
};
