import {Easing, interpolate} from 'remotion';

export const FONTS = {
  song: '"Songti SC", "STSong", "Noto Serif SC", serif',
  hei: '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif',
  kai: '"Kaiti SC", "STKaiti", "KaiTi", serif',
  serif: '"Times New Roman", "Songti SC", serif',
  din: '"DIN Alternate", "Helvetica Neue", Arial, sans-serif',
  shuhei: '"Alimama ShuHeiTi", "PingFang SC", sans-serif',
  didot: '"Didot", "Bodoni 72", "Times New Roman", serif',
  optima: '"Optima", "Gill Sans", "Helvetica Neue", sans-serif',
  dinc: '"DIN Condensed", "Alimama ShuHeiTi", "PingFang SC", sans-serif',
  meihei: '"青鸟华光简美黑", "JMH", "Songti SC", serif',
  // 金框引言的字：粗一点的仿宋（青鸟仿宋 + 描边加粗）
  fangsong: '"青鸟华光简仿宋", "JFS", "STFangsong", "Songti SC", serif',
  // 后现代体：字体文件放进 remotion/fonts/ 并在 userFonts.js 登记成 UF_HouXianDai 后生效，没有时退回数黑体
  houxiandai: '"UF_HouXianDai", "后现代体", "Alimama ShuHeiTi", "PingFang SC", sans-serif',
};
export const FONT_OPTIONS = [
  ['song', '宋体'],
  ['hei', '黑体'],
  ['kai', '楷体'],
  ['serif', '英文衬线'],
  ['din', '数字 DIN'],
  ['shuhei', '数黑体（参考字幕）'],
  ['didot', '英文 Didot'],
  ['optima', '英文 Optima'],
  ['dinc', '窄体 DIN Condensed（Tech 标题）'],
  ['meihei', '美黑'],
  ['fangsong', '仿宋'],
  ['houxiandai', '后现代体（剪映收藏）'],
];

export const GOLD = {
  backgroundImage: 'linear-gradient(180deg, #fbefc8 0%, #e6c785 36%, #b88c47 52%, #d6b06a 70%, #f4dfa6 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
};
export const GOLD_YELLOW = {
  backgroundImage: 'linear-gradient(180deg, #ffe58a 0%, #f2c232 55%, #d9a21c 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
};
export const SILVER = {
  backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #f1f3f6 30%, #c3c8cf 70%, #949ba4 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
};
export const isLatin = (s) => /^[\x00-\x7F]*$/.test(s || '');

export const ANIM_OPTIONS = [
  ['fade', '淡入淡出'],
  ['rise', '上浮'],
  ['drop', '下落'],
  ['zoom', '缩放'],
  ['blur', '模糊聚焦'],
  ['pop', '弹出'],
  ['softRise', '轻轻上浮（字幕）'],
  ['fromLeft', '从左滑入'],
  ['fromRight', '从右滑入'],
  ['none', '无'],
];

const ease = Easing.bezier(0.22, 1, 0.36, 1);

export function progress(frame, start, dur) {
  if (dur <= 0) return frame >= start ? 1 : 0;
  return interpolate(frame, [start, start + dur], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });
}

// p: 0 = 完全隐藏, 1 = 完全显示
export function animStyle(kind, p) {
  const q = 1 - p;
  switch (kind) {
    case 'none':
      return {};
    case 'softRise':
      return {opacity: p, transform: `translateY(${q * 26}px)`};
    case 'fromLeft':
      return {opacity: p, transform: `translateX(${-q * 140}px)`, filter: q > 0.01 ? `blur(${q * 10}px)` : undefined};
    case 'fromRight':
      return {opacity: p, transform: `translateX(${q * 140}px)`, filter: q > 0.01 ? `blur(${q * 10}px)` : undefined};
    case 'rise':
      return {opacity: p, transform: `translateY(${q * 80}px)`};
    case 'drop':
      return {opacity: p, transform: `translateY(${-q * 80}px)`};
    case 'zoom':
      return {opacity: p, transform: `scale(${1 + q * 0.5})`};
    case 'blur':
      return {opacity: p, filter: `blur(${q * 30}px)`, transform: `scale(${1 + q * 0.1})`};
    case 'pop':
      return {
        opacity: Math.min(1, p * 2.5),
        transform: `scale(${interpolate(p, [0, 0.6, 1], [0.2, 1.12, 1])})`,
      };
    case 'fade':
    default:
      return {opacity: p};
  }
}

// 入场 + 出场，delay 只影响入场（用于逐字/逐个错开）
export function envelope(frame, total, fps, params, delayFrames = 0) {
  const inF = (params.enterDur ?? 0.5) * fps;
  const outF = (params.exitDur ?? 0.4) * fps;
  const pOut = 1 - progress(frame, total - outF, outF);
  if (pOut < 1) return animStyle(params.exit ?? 'fade', pOut);
  return animStyle(params.enter ?? 'fade', progress(frame, delayFrames, inF));
}

export const at = (x, y) => ({
  position: 'absolute',
  left: `${x}%`,
  top: `${y}%`,
  transform: 'translate(-50%, -50%)',
});
