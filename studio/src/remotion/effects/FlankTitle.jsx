import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, FONT_OPTIONS, GOLD, GOLD_YELLOW, SILVER, isLatin, progress} from '../anim.js';

// 参考里最常用的一类：大字分在人物两侧，中间留给人
// 质感：silver 银色渐变（宋体 Black）/ cream 奶黄斜体宋体（存在 之前）/ creamHei 奶黄黑体（人生 底色、# 2）/ red 暗红 / solid 自定义纯色
const VARIANTS = {
  silver: {weight: 900, italic: false, style: SILVER},
  gold: {weight: 900, italic: false, style: GOLD},
  cream: {weight: 700, italic: true, style: {color: '#fbf09a', textShadow: '0 2px 8px rgba(0,0,0,0.35)'}},
  red: {weight: 900, italic: false, style: {color: '#9b1c2c'}},
  creamHei: {font: 'hei', weight: 400, italic: false, style: {color: '#f6eb9a', textShadow: '0 2px 8px rgba(0,0,0,0.35)'}},
};

const Group = ({chars, x, top, p, layout, frameWidth, frame, fps, side}) => {
  const v = VARIANTS[p.variant] ?? {weight: 900, italic: false, style: {color: p.color, textShadow: '0 2px 10px rgba(0,0,0,0.25)'}};
  const italic = p.italic ?? v.italic;
  // 封面大字（参考「如何 去爱」）：描边 + 右下硬投影，压在亮背景上也看得清；用 drop-shadow 叠出来，渐变字（background-clip）也能用
  const o = p.outline ?? 0;
  const oc = p.outlineColor ?? '#111';
  const sh = p.hardShadow ?? 0;
  const edge = [
    ...(o > 0 ? [`${o}px 0`, `-${o}px 0`, `0 ${o}px`, `0 -${o}px`].map((d) => `drop-shadow(${d} 0 ${oc})`) : []),
    ...(sh > 0 ? [`drop-shadow(${sh}px ${sh * 1.2}px 0 rgba(0,0,0,0.85))`] : []),
  ].join(' ');
  const list = Array.from(chars);
  const spread = layout === 'row' && x === 50 && list.length > 2; // 整行宽距标题：铺满画面宽度
  return (
    <div
      style={{
        position: 'absolute',
        left: spread ? 0 : `${x}%`,
        right: spread ? 0 : undefined,
        top,
        transform: spread ? undefined : 'translateX(-50%)',
        display: 'flex',
        flexDirection: layout === 'row' ? 'row' : 'column',
        justifyContent: spread ? 'space-evenly' : 'center',
        alignItems: 'center',
        gap: layout === 'row' && !spread ? p.fontSize * p.letterGap : 0,
        padding: spread ? `0 ${frameWidth * 0.03}px` : 0,
      }}
    >
      {list.map((ch, i) => {
        // 入场：charRise 逐字从下往上浮起（左组先、右组错开一点）；slide 左组从左、右组从右滑入；fade 渐显
        const delay = (side === 'right' ? p.sideDelay : 0) + (p.entrance === 'charRise' ? i * p.enterStagger : 0);
        const e = p.entrance === 'none' ? 1 : progress(frame, delay * fps, Math.max(1, p.enterDur * fps));
        const q = 1 - e;
        const move =
          p.entrance === 'charRise'
            ? `translateY(${q * p.fontSize * 0.35}px)`
            : p.entrance === 'slide'
              ? `translateX(${(side === 'right' ? 1 : -1) * q * p.fontSize * 0.6}px)`
              : '';
        return (
        <div
          key={i}
          style={{
            fontFamily: FONTS[p.font || v.font || 'song'],
            fontWeight: v.weight,
            fontSize: p.fontSize,
            lineHeight: layout === 'row' ? 1.15 : `${p.rowGap}px`,
            opacity: p.opacity * e,
            transform: `${move} ${italic ? 'skewX(-12deg)' : ''}`.trim() || undefined,
            filter: [q > 0.01 && p.entrance !== 'fade' ? `blur(${q * 12}px)` : '', edge].filter(Boolean).join(' ') || undefined,
            whiteSpace: 'nowrap',
            ...v.style,
          }}
        >
          {ch}
        </div>
        );
      })}
    </div>
  );
};

const Caption = ({text, sub, x, top, p, show, frameWidth, enter = 1}) => {
  if (!text || !show) return null;
  const latin = isLatin(text);
  // 标注太长会超出画面（竖屏里尤其明显）：按估算宽度自动缩小
  const est = Array.from(text).length * p.capSize * (latin ? 0.8 : 1.18);
  const room = (2 * Math.min(x, 100 - x) * frameWidth) / 100 - 40;
  const fit = Math.min(1, room / est);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${x}%`,
        top,
        transform: `translate(-50%, -50%) translateY(${(1 - enter) * 30}px)`,
        opacity: enter,
        textAlign: 'center',
        whiteSpace: 'nowrap',
      }}
    >
      <div
        style={{
          fontFamily: latin ? FONTS.didot : FONTS.song,
          fontWeight: 700,
          fontSize: p.capSize * fit,
          letterSpacing: latin ? '0.02em' : '0.06em',
          lineHeight: 1,
          ...GOLD_YELLOW,
          filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))',
        }}
      >
        {text}
      </div>
      {sub ? (
        <div style={{fontFamily: FONTS.didot, fontSize: p.capSize * 0.32 * fit, letterSpacing: '0.3em', color: '#f2c94c', marginTop: 8, opacity: 0.9}}>{sub}</div>
      ) : null}
    </div>
  );
};

export const FlankTitle = ({params: p}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const layout = p.layout ?? 'column';
  const top = (p.y / 100) * height;
  // 标注：竖排时夹在两行大字之间，横排 / 单行时压在大字下半部
  const rows = layout === 'row' ? 1 : Math.max(Array.from(p.left).length, Array.from(p.right).length);
  const lineH = layout === 'row' ? p.fontSize * 1.15 : p.rowGap;
  const capTop = top + lineH * (rows > 1 ? 0.97 : 0.72) + p.capShift;
  const shown = (d) => frame >= (d ?? 0) * fps;
  // 标注：大字入场差不多结束时（或自己的出现时间）浮上来
  const capIn = (d) => {
    const chars = Math.max(Array.from(p.left).length, Array.from(p.right ?? '').length);
    const after = p.entrance === 'none' ? 0 : p.sideDelay + p.enterDur * 0.6 + (p.entrance === 'charRise' ? (chars - 1) * p.enterStagger : 0);
    return p.entrance === 'none' ? 1 : progress(frame, Math.max(d ?? 0, after) * fps, 0.3 * fps);
  };
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Group chars={p.left} x={p.leftX} top={top} p={p} layout={layout} frameWidth={width} frame={frame} fps={fps} side="left" />
      {p.right ? <Group chars={p.right} x={p.rightX} top={top} p={p} layout={layout} frameWidth={width} frame={frame} fps={fps} side="right" /> : null}
      {/* 中间符号（参考「患得患失」1:32「人生 ≈ 上班」）：和大字同一种质感，放在两组中间 */}
      {p.midSymbol ? <Group chars={p.midSymbol} x={50} top={top} p={p} layout={layout} frameWidth={width} frame={frame} fps={fps} side="left" /> : null}
      <Caption text={p.leftCap} sub={p.leftCapSub} x={p.leftX} top={capTop} p={p} show={shown(p.leftCapDelay)} enter={capIn(p.leftCapDelay)} frameWidth={width} />
      <Caption text={p.midCap} sub={p.midCapSub} x={50} top={capTop} p={p} show={shown(p.midCapDelay)} enter={capIn(p.midCapDelay)} frameWidth={width} />
      <Caption text={p.rightCap} sub={p.rightCapSub} x={p.rightX} top={capTop} p={p} show={shown(p.rightCapDelay)} enter={capIn(p.rightCapDelay)} frameWidth={width} />
    </div>
  );
};

export const flankTitle = {
  label: '两侧大字',
  desc: '大字分列人物两侧（竖排或横排），可加金色标注；默认逐字从下往上浮起',
  component: FlankTitle,
  duration: 3,
  defaults: {
    left: '心学',
    right: '理家',
    layout: 'column',
    variant: 'silver',
    color: '#f7e8a6',
    font: '',
    outline: 0,
    outlineColor: '#111111',
    hardShadow: 0,
    italic: null,
    fontSize: 250,
    rowGap: 270,
    letterGap: 0.15,
    opacity: 0.95,
    leftX: 15,
    rightX: 85,
    y: 14,
    leftCap: 'LEFT',
    leftCapSub: '',
    midSymbol: '',
    midCap: '',
    midCapSub: '',
    rightCap: 'RIGHT',
    rightCapSub: '',
    capSize: 64,
    capShift: 0,
    leftCapDelay: 0,
    midCapDelay: 0,
    rightCapDelay: 0,
    enterDur: 0.45,
    entrance: 'charRise',
    enterStagger: 0.09,
    sideDelay: 0.12,
  },
  schema: [
    {key: 'left', label: '左边文字', type: 'text', group: '大字', hint: '竖排时从上往下，横排时从左往右'},
    {key: 'right', label: '右边文字', type: 'text', group: '大字', hint: '留空 + 横排 + 左位置 50 = 整行宽距标题'},
    {key: 'layout', label: '排列', type: 'select', options: [['column', '竖排两列（心理学家）'], ['row', '横排两组（存在 之前）']], group: '大字'},
    {key: 'variant', label: '质感', type: 'select', options: [['silver', '银色渐变'], ['gold', '金色渐变'], ['cream', '奶黄斜体宋体'], ['creamHei', '奶黄黑体'], ['red', '暗红'], ['solid', '自定义纯色']], group: '大字'},
    {key: 'color', label: '纯色颜色', type: 'color', group: '大字'},
    {key: 'font', label: '字体', type: 'select', options: [['', '按质感默认'], ...FONT_OPTIONS], group: '大字'},
    {key: 'outline', label: '描边', type: 'number', min: 0, max: 20, step: 1, unit: 'px', group: '大字', hint: '封面大字压在亮背景上时用'},
    {key: 'outlineColor', label: '描边颜色', type: 'color', group: '大字'},
    {key: 'hardShadow', label: '硬投影', type: 'number', min: 0, max: 30, step: 1, unit: 'px', group: '大字'},
    {key: 'italic', label: '倾斜', type: 'bool', group: '大字', hint: '奶黄默认倾斜，其他默认不倾斜'},
    {key: 'fontSize', label: '字号', type: 'number', min: 60, max: 500, step: 1, unit: 'px', group: '大字'},
    {key: 'rowGap', label: '行距（竖排）', type: 'number', min: 80, max: 600, step: 1, unit: 'px', group: '大字'},
    {key: 'letterGap', label: '字距（横排）', type: 'number', min: 0, max: 1, step: 0.01, unit: 'em', group: '大字'},
    {key: 'opacity', label: '不透明度', type: 'number', min: 0, max: 1, step: 0.01, group: '大字'},
    {key: 'leftX', label: '左组位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'rightX', label: '右组位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '顶部位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'leftCap', label: '左标注', type: 'text', group: '金色标注'},
    {key: 'leftCapSub', label: '左标注英文', type: 'text', group: '金色标注'},
    {key: 'midSymbol', label: '中间符号（≈ = → 等）', type: 'text', group: '大字'},
    {key: 'midCap', label: '中间标注', type: 'text', group: '金色标注', hint: '「谈论人生」'},
    {key: 'midCapSub', label: '中间标注英文', type: 'text', group: '金色标注'},
    {key: 'rightCap', label: '右标注', type: 'text', group: '金色标注'},
    {key: 'rightCapSub', label: '右标注英文', type: 'text', group: '金色标注'},
    {key: 'capSize', label: '标注字号', type: 'number', min: 20, max: 160, step: 1, unit: 'px', group: '金色标注'},
    {key: 'capShift', label: '标注上下微调', type: 'number', min: -300, max: 300, step: 1, unit: 'px', group: '金色标注'},
    {key: 'leftCapDelay', label: '左标注出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画', hint: '相对本动效开始，配合口播出现'},
    {key: 'midCapDelay', label: '中间标注出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'rightCapDelay', label: '右标注出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'entrance', label: '入场', type: 'select', options: [['charRise', '逐字浮起'], ['slide', '两侧滑入'], ['fade', '渐显'], ['none', '硬切']], group: '动画'},
    {key: 'enterDur', label: '入场时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画', hint: '逐字浮起时是每个字的时长'},
    {key: 'enterStagger', label: '逐字间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'sideDelay', label: '右组晚出', type: 'number', min: 0, max: 1, step: 0.01, unit: 's', group: '动画'},
  ],
};
