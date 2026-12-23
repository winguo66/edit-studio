import {staticFile} from 'remotion';
import {FONTS} from '../anim.js';

export const J = {
  bg: '#19191b', // 深色信息页的底色（带一点点颗粒，见 darkPage）
  white: '#f5f5f7',
  dim: '#8e8e93',
  blue: '#4a86ff', // 「STRATEGY #1」、名言 / 要点里的强调
  orange: '#f9ab00', // 逐词大字里的关键词、框选描边
  yellow: '#fbbc04', // 荧光笔、分类方格的选中格
  green: '#34a853',
  red: '#ea4335',
};

// 窄体粗斜标题（「3 REASONS TO CONSIDER」「SALES」「CHAT ··> THANK YOU」）
export const headline = (size, s, extra = {}) => ({
  fontFamily: FONTS.dinc,
  fontWeight: 700,
  fontSize: size * s,
  lineHeight: 1.05,
  letterSpacing: '0.03em',
  color: J.white,
  fontStyle: 'italic',
  transform: 'skewX(-6deg)',
  ...extra,
});

export const body = (size, s, extra = {}) => ({fontFamily: FONTS.hei, fontWeight: 500, fontSize: size * s, lineHeight: 1.45, color: J.white, ...extra});

// 深色底：纯色 + 很淡的点阵
export const darkPage = (s) => ({
  background: `radial-gradient(rgba(255,255,255,0.045) ${1.2 * s}px, transparent ${1.4 * s}px) 0 0 / ${26 * s}px ${26 * s}px, ${J.bg}`,
});

// 【】里的字换成强调色
export const marked = (text, color, key = 'm') =>
  String(text ?? '')
    .split(/(【[^】]*】)/)
    .map((seg, i) => (seg.startsWith('【') ? <span key={`${key}${i}`} style={{color}}>{seg.slice(1, -1)}</span> : <span key={`${key}${i}`}>{seg}</span>));

export const fileSrc = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

export const list = (s, sep = ';') =>
  String(s ?? '')
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean);
export const nums = (s, n, step, first = 0) => {
  const a = list(s, ',').map(Number).filter((x) => !Number.isNaN(x));
  return [...Array(n)].map((_, i) => a[i] ?? (a.length ? a[a.length - 1] + (i - a.length + 1) * step : first + i * step));
};
