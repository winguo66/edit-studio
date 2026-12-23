import {StarField} from '../StarField.jsx';

// 星空点阵底：铺满整个画面，会呼吸、会浮动、星星闪烁（章节卡等背后不想露出原画面时垫一层）
export const Backdrop = ({params: p}) => <StarField gap={p.gap} twinkle={p.twinkle} glow={p.glow} />;

export const backdrop = {
  label: '星空点阵底',
  desc: '深色底 + 呼吸浮动的点阵 + 闪烁星星 + 淡红蓝光晕，垫在章节卡等后面',
  component: Backdrop,
  duration: 3,
  defaults: {gap: 40, twinkle: 0.12, glow: true},
  schema: [
    {key: 'gap', label: '点间距', type: 'number', min: 16, max: 120, step: 1, unit: 'px', group: '背景'},
    {key: 'twinkle', label: '闪烁的点占比', type: 'number', min: 0, max: 1, step: 0.01, group: '背景'},
    {key: 'glow', label: '红蓝光晕', type: 'bool', group: '背景'},
  ],
};
