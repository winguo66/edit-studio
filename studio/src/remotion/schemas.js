import {ANIM_OPTIONS, FONT_OPTIONS} from './anim.js';

// 参数面板由这些 schema 自动生成。字段类型：
// text | textarea | number(min,max,step) | color | select(options) | bool
export const animFields = [
  {key: 'enter', label: '入场', type: 'select', options: ANIM_OPTIONS, group: '动画'},
  {key: 'enterDur', label: '入场时长', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
  {key: 'exit', label: '出场', type: 'select', options: ANIM_OPTIONS, group: '动画'},
  {key: 'exitDur', label: '出场时长', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
];

export const posFields = [
  {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
];

export const fontField = (key = 'font', label = '字体') => ({key, label, type: 'select', options: FONT_OPTIONS, group: '文字'});

export const clipSchema = [
  {key: 'in', label: '入点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '裁剪'},
  {key: 'out', label: '出点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '裁剪'},
  {key: 'volume', label: '音量', type: 'number', min: 0, max: 2, step: 0.05, group: '音频'},
  {key: 'fadeIn', label: '声音淡入', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '音频'},
  {key: 'fadeOut', label: '声音淡出', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '音频'},
  {key: 'fit', label: '画面适配', type: 'select', options: [['cover', '铺满裁切'], ['blurFill', '横屏素材 · 中间横画面 + 上下模糊铺底']], group: '画面'},
  {key: 'scale', label: '缩放', type: 'number', min: 1, max: 3, step: 0.01, group: '画面'},
  {key: 'zoomTo', label: '推镜到', type: 'number', min: 1, max: 3, step: 0.01, group: '画面', hint: '片段结束时的缩放，与「缩放」不同即形成缓推'},
  {key: 'x', label: '水平偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '画面'},
  {key: 'y', label: '垂直偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '画面'},
];

export const gradeSchema = [
  {key: 'brightness', label: '亮度', type: 'number', min: 0.5, max: 1.5, step: 0.01, group: '调色'},
  {key: 'contrast', label: '对比度', type: 'number', min: 0.5, max: 1.5, step: 0.01, group: '调色'},
  {key: 'saturate', label: '饱和度', type: 'number', min: 0, max: 2, step: 0.01, group: '调色'},
  {key: 'temperature', label: '色温', type: 'number', min: -1, max: 1, step: 0.01, group: '调色', hint: '负值偏冷，正值偏暖'},
  {key: 'vignette', label: '暗角', type: 'number', min: 0, max: 1, step: 0.01, group: '调色'},
];

export const subtitleStyleSchema = [
  fontField(),
  {key: 'weight', label: '字重', type: 'select', options: [['400', '常规'], ['600', '中粗'], ['800', '粗'], ['900', '特粗']], group: '文字'},
  {key: 'fontSize', label: '字号', type: 'number', min: 24, max: 140, step: 1, unit: 'px', group: '文字'},
  {key: 'color', label: '颜色', type: 'color', group: '文字'},
  {key: 'letterSpacing', label: '字间距', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 'em', group: '文字'},
  {key: 'y', label: '距底部', type: 'number', min: 0, max: 60, step: 0.5, unit: '%', group: '位置'},
  {key: 'maxWidth', label: '最大宽度', type: 'number', min: 40, max: 100, step: 1, unit: '%', group: '位置'},
  {key: 'strokeWidth', label: '描边', type: 'number', min: 0, max: 16, step: 0.5, unit: 'px', group: '描边与阴影'},
  {key: 'strokeColor', label: '描边颜色', type: 'color', group: '描边与阴影'},
  {key: 'shadow', label: '柔和阴影', type: 'number', min: 0, max: 40, step: 1, unit: 'px', group: '描边与阴影'},
  {key: 'hardShadow', label: '硬投影', type: 'number', min: 0, max: 12, step: 0.5, unit: 'px', group: '描边与阴影', hint: '参考视频字幕右下方的实心投影'},
  {key: 'box', label: '底框', type: 'bool', group: '描边与阴影'},
  {key: 'boxOpacity', label: '底框透明度', type: 'number', min: 0, max: 1, step: 0.05, group: '描边与阴影'},
  {key: 'animate', label: '出现方式', type: 'select', options: [['none', '直接'], ['fade', '淡入'], ['pop', '弹出'], ['rise', '上浮']], group: '动画'},
];
