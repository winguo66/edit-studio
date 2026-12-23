import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, GOLD, SILVER, progress} from '../anim.js';
import {useUserFonts} from '../userFonts.js';

// 封面标题（参考「驭人之术 / THE ART OF MANAGING PEOPLE」）：一行拉开字距的粗黑体中文 + 下面一行粗斜体英文，
// 两行左右对齐（谁宽按谁，另一行均匀撑开），整体居中对称；整组带一层柔和的暗投影，压在亮背景上也看得清
const TITLE_FONTS = {
  sourceHan: '"UF_SourceHanSansSC", "Source Han Sans SC", "PingFang SC", sans-serif',
  xinyi: '"UF_XinYiGuanHei", "FontquanXinYiGuanHeiTi", "PingFang SC", sans-serif',
  shuhei: '"UF_ShuHeiTi", ' + FONTS.shuhei,
  pingfang: FONTS.hei,
  song: FONTS.song,
};
const SUB_FONTS = {
  avenir: '"Avenir Next", "Avenir", "Helvetica Neue", sans-serif',
  futura: '"Futura", "Avenir Next", sans-serif',
  didot: FONTS.didot,
};
const FILL = {silver: SILVER, gold: GOLD};

export const CoverTitle = ({params: p}) => {
  useUserFonts();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const chars = Array.from(p.text);
  const sub = Array.from(p.sub ?? '');
  const fill = FILL[p.variant] ?? {color: p.color};
  const rise = p.entrance !== 'none';
  const charIn = (i) => (rise ? progress(frame, (p.delay + i * p.stagger) * fps, Math.max(1, p.enterDur * fps)) : 1);
  const subIn = rise ? progress(frame, (p.delay + chars.length * p.stagger + p.enterDur * 0.4) * fps, Math.max(1, 0.4 * fps)) : 1;
  const fs = p.fontSize;
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        transform: 'translate(-50%, -50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: p.subGap,
        // 两层：贴字的实影（往右下偏一点，把字和背景切开）+ 外圈柔光（参考里字周围那层暗晕）
        filter:
          p.shadow > 0
            ? `drop-shadow(${fs * p.shadowOffset * 0.5}px ${fs * p.shadowOffset}px ${fs * 0.02}px rgba(0,0,0,${p.shadow})) drop-shadow(0 ${fs * 0.03}px ${fs * p.shadowBlur}px rgba(0,0,0,${p.shadow * 0.8}))`
            : undefined,
      }}
    >
      <div style={{display: 'flex', justifyContent: 'space-between', gap: fs * p.letterGap}}>
        {chars.map((ch, i) => {
          const e = charIn(i);
          return (
            <span
              key={i}
              style={{
                fontFamily: TITLE_FONTS[p.font] ?? TITLE_FONTS.sourceHan,
                fontWeight: p.weight,
                fontSize: fs,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                opacity: e,
                transform: e < 1 ? `translateY(${(1 - e) * fs * 0.3}px)` : undefined,
                filter: e < 1 ? `blur(${(1 - e) * 10}px)` : undefined,
                ...fill,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
      {sub.length ? (
        <div style={{display: 'flex', justifyContent: 'space-between', opacity: subIn, transform: `translateY(${(1 - subIn) * 16}px)`}}>
          {sub.map((ch, i) => (
            <span
              key={i}
              style={{
                fontFamily: SUB_FONTS[p.subFont] ?? SUB_FONTS.avenir,
                fontWeight: p.subWeight,
                fontStyle: p.subItalic ? 'italic' : 'normal',
                fontSize: p.subSize,
                lineHeight: 1,
                minWidth: ch === ' ' ? p.subSize * 0.35 : undefined,
                color: p.subColor || p.color,
              }}
            >
              {ch === ' ' ? ' ' : ch}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const coverTitle = {
  label: '封面标题',
  desc: '参考「驭人之术」封面：拉开字距的粗黑体中文 + 一行粗斜体英文，两行等宽、居中对称，整组柔和暗投影；逐字浮起，英文随后淡入',
  component: CoverTitle,
  duration: 3,
  defaults: {
    text: '沟通表达',
    sub: 'THE ART OF COMMUNICATION',
    font: 'sourceHan',
    weight: 700,
    variant: 'solid',
    color: '#ffffff',
    fontSize: 200,
    letterGap: 0.18,
    subFont: 'avenir',
    subWeight: 800,
    subItalic: true,
    subSize: 46,
    subColor: '',
    subGap: 18,
    shadow: 0.95,
    shadowOffset: 0.035,
    shadowBlur: 0.1,
    x: 50,
    y: 60,
    entrance: 'rise',
    delay: 0.1,
    stagger: 0.08,
    enterDur: 0.45,
  },
  schema: [
    {key: 'text', label: '中文标题', type: 'text', group: '文字'},
    {key: 'sub', label: '英文副标题', type: 'text', group: '文字'},
    {key: 'font', label: '中文字体', type: 'select', options: [['sourceHan', '思源黑体'], ['xinyi', '欣意冠黑'], ['shuhei', '数黑体'], ['pingfang', '苹方'], ['song', '宋体']], group: '文字'},
    {key: 'weight', label: '中文粗细', type: 'number', min: 300, max: 900, step: 100, group: '文字'},
    {key: 'variant', label: '质感', type: 'select', options: [['solid', '纯色'], ['silver', '银色渐变'], ['gold', '金色渐变']], group: '文字'},
    {key: 'color', label: '颜色', type: 'color', group: '文字'},
    {key: 'fontSize', label: '中文字号', type: 'number', min: 40, max: 500, step: 1, unit: 'px', group: '文字'},
    {key: 'letterGap', label: '中文字距', type: 'number', min: 0, max: 1, step: 0.01, unit: 'em', group: '文字'},
    {key: 'shadow', label: '浓度', type: 'number', min: 0, max: 1, step: 0.05, group: '阴影', hint: '0 = 没有阴影'},
    {key: 'shadowOffset', label: '偏移（往右下）', type: 'number', min: 0, max: 0.1, step: 0.005, unit: 'em', group: '阴影'},
    {key: 'shadowBlur', label: '柔和度（外圈暗晕）', type: 'number', min: 0, max: 0.3, step: 0.01, unit: 'em', group: '阴影'},
    {key: 'subFont', label: '英文字体', type: 'select', options: [['avenir', 'Avenir Next'], ['futura', 'Futura'], ['didot', 'Didot']], group: '英文'},
    {key: 'subWeight', label: '英文粗细', type: 'number', min: 300, max: 900, step: 100, group: '英文'},
    {key: 'subItalic', label: '英文斜体', type: 'bool', group: '英文'},
    {key: 'subSize', label: '英文字号', type: 'number', min: 12, max: 160, step: 1, unit: 'px', group: '英文'},
    {key: 'subColor', label: '英文颜色（空 = 同中文）', type: 'color', group: '英文'},
    {key: 'subGap', label: '两行间距', type: 'number', min: -40, max: 120, step: 1, unit: 'px', group: '英文'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'entrance', label: '入场', type: 'select', options: [['rise', '逐字浮起'], ['none', '无（封面静帧）']], group: '动画'},
    {key: 'delay', label: '开始', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '逐字间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'enterDur', label: '浮起时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
