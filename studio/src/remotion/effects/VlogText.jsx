import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';

// vlog 小字（花字）：一套小而精致的文字，都带入场 / 出场（不硬切）
//  · title 片头标题：细宋体大字逐字浮现 + 英文手写体 + 两侧细线
//  · stamp 日期戳：老式相机的橙色数字日期，打字机式逐字出现
//  · place 地点标：定位小图标 + 中文地名 + 英文小字，从左滑入
//  · note  手写小字：楷体一句话 + 手绘下划线慢慢画出来，可带一个小 emoji
//  · chapter 章节标题：粉笔手绘感大写「CHAPTER 3」+ 副标题，从左往右写出来，画面稍微压暗（参考博主 CHAPTER3 / LEMON-SCENTED SUMMER DAYS）
//  · poster 海报大字：压缩高反差衬线英文，逐字母浮起 + 小英文 + 中文
//  地点标的英文也用同款压缩衬线大写
const SCRIPT = '"Snell Roundhand", "Savoye LET", "Apple Chancery", cursive';
const SERIF = '"Songti SC", "STSong", serif';
const KAI = '"Kaiti SC", "STKaiti", "KaiTi", serif';
const MONO = '"DIN Alternate", "Menlo", monospace';
// 压缩版高反差衬线：Didot 粗体纵向拉高
const DIDONE = '"Didot", "Bodoni 72", serif';
const Didone = ({text, size, stretch = 1.9, spacing = 0.08, style}) => (
  <span style={{display: 'inline-block', fontFamily: DIDONE, fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: `${spacing}em`, transform: `scaleY(${stretch})`, transformOrigin: '50% 100%', whiteSpace: 'nowrap', ...style}}>
    {text}
  </span>
);

export const VlogText = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const t = frame / fps;
  const out = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  // 投影要够深：vlog 画面常常很亮（天空、沙地），白色细字不加投影看不清
  const shadow = p.shadow ? '0 2px 14px rgba(0,0,0,0.75), 0 0 3px rgba(0,0,0,0.7), 0 1px 1px rgba(0,0,0,0.5)' : 'none';
  const box = {position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, opacity: out, color: p.color, textShadow: shadow};
  const align = p.align === 'right' ? {transform: 'translateX(-100%)', textAlign: 'right'} : p.align === 'center' ? {transform: 'translateX(-50%)', textAlign: 'center'} : {};

  if (p.kind === 'title') {
    const chars = Array.from(p.text);
    const fadeMode = p.enter === 'fade';
    const wholeIn = progress(frame, 0, 0.16 * fps);
    const subIn = fadeMode
      ? progress(frame, 0.04 * fps, 0.16 * fps)
      : progress(frame, (0.25 + chars.length * 0.09) * fps, 0.6 * fps);
    const line = progress(frame, 0, (fadeMode ? 0.2 : 0.8) * fps);
    return (
      <div style={{...box, ...align, transform: 'translate(-50%, -50%)', textAlign: 'center'}}>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22 * s}}>
          <span style={{width: 70 * s * line, height: 1.5 * s, background: p.color, opacity: 0.8 * (fadeMode ? wholeIn : 1)}} />
          <div style={{
            fontFamily: SERIF, fontWeight: 300, fontSize: p.size * s, letterSpacing: '0.32em', marginRight: '-0.32em', whiteSpace: 'nowrap',
            ...(fadeMode ? {opacity: wholeIn, transform: `translateY(${(1 - wholeIn) * 14 * s}px)`} : {}),
          }}>
            {fadeMode ? p.text : chars.map((ch, i) => {
              const e = progress(frame, (0.15 + i * 0.09) * fps, 0.45 * fps);
              return (
                <span key={i} style={{display: 'inline-block', opacity: e, transform: `translateY(${(1 - e) * 26 * s}px)`, filter: e < 1 ? `blur(${(1 - e) * 8 * s}px)` : undefined}}>
                  {ch}
                </span>
              );
            })}
          </div>
          <span style={{width: 70 * s * line, height: 1.5 * s, background: p.color, opacity: 0.8 * (fadeMode ? wholeIn : 1)}} />
        </div>
        {p.sub ? (
          <div style={{fontFamily: SCRIPT, fontSize: p.size * 0.5 * s, marginTop: 6 * s, opacity: subIn, transform: `translateY(${(1 - subIn) * 10 * s}px)`, color: p.accent}}>{p.sub}</div>
        ) : null}
      </div>
    );
  }

  if (p.kind === 'chapter') {
    // 章节标题（参考博主「CHAPTER3 / LEMON-SCENTED SUMMER DAYS」）：粉笔手绘感大写（Chalkduster），画面稍微压暗；
    // 字像用笔写出来一样从左往右显出来，副标题晚一点
    const CHALK = '"Chalkduster", "Chalkboard SE", "Marker Felt", cursive';
    const fadeMode = p.enter === 'fade';
    const dim = Math.min(progress(frame, 0, (fadeMode ? 0.15 : 0.25) * fps), out) * p.dim;
    const w1 = progress(frame, 0, (fadeMode ? 0.16 : 0.6) * fps);
    const w2 = progress(frame, (fadeMode ? 0.04 : 0.35) * fps, (fadeMode ? 0.16 : 0.6) * fps);
    const reveal = (e) => fadeMode
      ? {opacity: e, transform: `translateY(${(1 - e) * 10 * s}px)`}
      : {clipPath: `inset(-20% ${(1 - e) * 100}% -20% -5%)`, opacity: Math.min(1, e * 3), transform: `translateY(${(1 - e) * 10 * s}px)`};
    return (
      <>
        <div style={{position: 'absolute', inset: 0, background: '#000', opacity: dim}} />
        <div style={{...box, transform: 'translate(-50%, -50%)', textAlign: 'center', whiteSpace: 'nowrap'}}>
          <div style={{fontFamily: CHALK, fontSize: p.size * s, letterSpacing: '0.06em', lineHeight: 1.1, ...reveal(w1)}}>{p.text}</div>
          {p.sub ? (
            <div style={{fontFamily: CHALK, fontSize: p.size * 0.42 * s, letterSpacing: '0.08em', marginTop: p.size * 0.2 * s, ...reveal(w2)}}>{String(p.sub).toUpperCase()}</div>
          ) : null}
        </div>
      </>
    );
  }

  if (p.kind === 'poster') {
    // 海报大字：压缩衬线英文逐个字母浮起（或整体渐显），下面一行小英文，再下面一行中文
    const letters = Array.from(String(p.text));
    const fadeMode = p.enter === 'fade';
    const wholeIn = progress(frame, 0, 0.16 * fps);
    const subIn = fadeMode
      ? progress(frame, 0.04 * fps, 0.16 * fps)
      : progress(frame, (0.2 + letters.length * 0.07) * fps, 0.5 * fps);
    const zhIn = fadeMode
      ? progress(frame, 0.07 * fps, 0.16 * fps)
      : progress(frame, (0.45 + letters.length * 0.07) * fps, 0.5 * fps);
    return (
      <div style={{...box, transform: 'translate(-50%, -50%)', textAlign: 'center'}}>
        <div style={{whiteSpace: 'nowrap', ...(fadeMode ? {opacity: wholeIn, transform: `translateY(${(1 - wholeIn) * 16 * s}px)`} : {})}}>
          {fadeMode ? (
            <Didone text={String(p.text)} size={p.size * s} stretch={p.stretch ?? 2.1} spacing={0.04} />
          ) : letters.map((ch, i) => {
            const e = progress(frame, (0.1 + i * 0.07) * fps, 0.45 * fps);
            return (
              <span key={i} style={{display: 'inline-block', opacity: e, transform: `translateY(${(1 - e) * 40 * s}px)`, filter: e < 1 ? `blur(${(1 - e) * 8 * s}px)` : undefined}}>
                <Didone text={ch === ' ' ? '\u00a0' : ch} size={p.size * s} stretch={p.stretch ?? 2.1} spacing={0.04} />
              </span>
            );
          })}
        </div>
        {p.sub ? (
          <div style={{marginTop: p.size * 0.35 * s, opacity: subIn, transform: `translateY(${(1 - subIn) * 12 * s}px)`, color: p.accent}}>
            <Didone text={String(p.sub).toUpperCase()} size={p.size * 0.42 * s} stretch={1.8} spacing={0.3} />
          </div>
        ) : null}
        {p.zh ? <div style={{marginTop: 18 * s, fontFamily: SERIF, fontSize: p.size * 0.3 * s, letterSpacing: '0.5em', opacity: zhIn * 0.95}}>{p.zh}</div> : null}
      </div>
    );
  }

  if (p.kind === 'stamp') {
    const text = String(p.text);
    const fadeMode = p.enter === 'fade';
    if (fadeMode) {
      const e = progress(frame, 0, 0.16 * fps);
      return (
        <div style={{...box, ...align, opacity: out * e, fontFamily: MONO, fontWeight: 700, fontSize: p.size * s, letterSpacing: '0.08em', color: p.accent, textShadow: `0 0 ${8 * s}px rgba(255,140,40,0.55), ${shadow}`}}>
          {text}
          {p.sub ? <div style={{fontSize: p.size * 0.55 * s, letterSpacing: '0.2em', opacity: 0.9}}>{p.sub}</div> : null}
        </div>
      );
    }
    const shown = Math.floor(interpolate(t, [0.05, 0.05 + text.length * 0.06], [0, text.length], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
    const blink = shown >= text.length ? (Math.floor(t * 2) % 2 ? 0 : 1) : 1;
    return (
      <div style={{...box, ...align, fontFamily: MONO, fontWeight: 700, fontSize: p.size * s, letterSpacing: '0.08em', color: p.accent, textShadow: `0 0 ${8 * s}px rgba(255,140,40,0.55), ${shadow}`}}>
        {text.slice(0, shown)}
        <span style={{opacity: blink * 0.9}}>▌</span>
        {p.sub ? <div style={{fontSize: p.size * 0.55 * s, letterSpacing: '0.2em', opacity: shown >= text.length ? 0.9 : 0}}>{p.sub}</div> : null}
      </div>
    );
  }

  if (p.kind === 'place') {
    const fadeMode = p.enter === 'fade';
    const e = progress(frame, 0, (fadeMode ? 0.16 : 0.45) * fps);
    const e2 = progress(frame, (fadeMode ? 0.04 : 0.15) * fps, (fadeMode ? 0.16 : 0.45) * fps);
    return (
      <div style={{...box, ...align, opacity: out * e, transform: `${align.transform ?? ''} translateX(${(1 - e) * -40 * s}px)`, filter: e < 1 ? `blur(${(1 - e) * 6 * s}px)` : undefined}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10 * s}}>
          <svg width={p.size * 0.8 * s} height={p.size * 1.05 * s} viewBox="0 0 24 32" style={{filter: p.shadow ? 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))' : undefined}}>
            <path d="M12 1C6 1 1.5 5.4 1.5 11.2 1.5 19 12 31 12 31s10.5-12 10.5-19.8C22.5 5.4 18 1 12 1z" fill={p.accent} />
            <circle cx="12" cy="11.2" r="4" fill="#fff" />
          </svg>
          <span style={{fontFamily: SERIF, fontWeight: 600, fontSize: p.size * s, letterSpacing: '0.12em', whiteSpace: 'nowrap'}}>{p.text}</span>
        </div>
        {p.sub ? (
          <div style={{marginTop: 14 * s, marginLeft: p.size * 0.8 * s + 10 * s, opacity: e2}}>
            <Didone text={String(p.sub).toUpperCase()} size={p.size * 0.5 * s} stretch={1.7} spacing={0.16} />
          </div>
        ) : null}
      </div>
    );
  }

  // note：手写小字
  const fadeMode = p.enter === 'fade';
  const e = progress(frame, 0, (fadeMode ? 0.16 : 0.5) * fps);
  const draw = progress(frame, (fadeMode ? 0.05 : 0.3) * fps, (fadeMode ? 0.25 : 0.7) * fps);
  const w = Array.from(p.text).length * p.size * s * 1.02;
  return (
    <div style={{...box, ...align, opacity: out * e, transform: `${align.transform ?? ''} translateY(${(1 - e) * 18 * s}px) rotate(${p.rotate}deg)`}}>
      <div style={{fontFamily: KAI, fontWeight: 700, fontSize: p.size * s, letterSpacing: '0.06em', whiteSpace: 'nowrap', WebkitTextStroke: `${0.6 * s}px rgba(255,255,255,0.9)`}}>
        {p.text}
        {p.emoji ? <span style={{marginLeft: 8 * s, display: 'inline-block', transform: `scale(${progress(frame, 0.55 * fps, 0.35 * fps)})`}}>{p.emoji}</span> : null}
      </div>
      <svg width={w} height={14 * s} viewBox={`0 0 ${w} ${14 * s}`} style={{display: 'block', marginTop: 2 * s, overflow: 'visible'}}>
        <path
          d={`M2 ${8 * s} C ${w * 0.25} ${2 * s}, ${w * 0.5} ${12 * s}, ${w * 0.75} ${6 * s} S ${w - 4} ${7 * s}, ${w - 2} ${5 * s}`}
          fill="none"
          stroke={p.accent}
          strokeWidth={3 * s}
          strokeLinecap="round"
          strokeDasharray={w * 1.2}
          strokeDashoffset={w * 1.2 * (1 - draw)}
        />
      </svg>
    </div>
  );
};

export const vlogText = {
  label: 'vlog 小字',
  desc: 'vlog 花字：片头标题（逐字浮现）/ 日期戳（打字机）/ 地点标（左滑入）/ 手写小字（下划线画出），都带入场出场',
  component: VlogText,
  duration: 3,
  defaults: {
    kind: 'note',
    text: '今天天气很好',
    sub: '',
    emoji: '',
    x: 8,
    y: 70,
    align: 'left',
    size: 52,
    color: '#ffffff',
    accent: '#ffcf6b',
    rotate: -2,
    dim: 0.3,
    shadow: true,
    enter: 'char',
    exitDur: 0.35,
  },
  schema: [
    {key: 'kind', label: '样式', type: 'select', options: [['title', '片头标题'], ['chapter', '章节标题（粉笔手绘）'], ['poster', '海报大字（压缩衬线）'], ['stamp', '日期戳'], ['place', '地点标'], ['note', '手写小字']], group: '内容'},
    {key: 'enter', label: '入场方式', type: 'select', options: [['char', '逐字出现'], ['fade', '整体渐显']], group: '动画'},
    {key: 'zh', label: '中文小字（海报大字）', type: 'text', group: '内容'},
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'sub', label: '副文字', type: 'text', group: '内容', hint: '标题的英文 / 地点的英文 / 日期下面一行'},
    {key: 'emoji', label: 'emoji（手写小字）', type: 'text', group: '内容'},
    {key: 'size', label: '字号', type: 'number', min: 16, max: 200, step: 1, unit: 'px', group: '外观'},
    {key: 'color', label: '文字颜色', type: 'color', group: '外观'},
    {key: 'accent', label: '点缀色', type: 'color', group: '外观', hint: '日期戳 / 定位图标 / 下划线 / 英文手写'},
    {key: 'dim', label: '背景压暗（章节标题）', type: 'number', min: 0, max: 0.9, step: 0.01, group: '外观'},
    {key: 'rotate', label: '倾斜（手写）', type: 'number', min: -15, max: 15, step: 0.5, unit: '°', group: '外观'},
    {key: 'shadow', label: '投影', type: 'bool', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'align', label: '对齐', type: 'select', options: [['left', '左'], ['center', '中'], ['right', '右']], group: '位置'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
