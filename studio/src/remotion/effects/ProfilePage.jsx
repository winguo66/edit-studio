import {AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {SpeakerView, imageSrc} from './SpeakerView.jsx';

// 名言逐字由浅灰变黑；红色版用横向动态模糊「甩」进来
export const ProfilePage = ({params: p, durationInFrames, project, mediaBase, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const pin = p.enter === 'smear' ? progress(frame, 0, 0.3 * fps) : 1;
  const q = 1 - pin;
  const out = p.noFadeOut ? 1 : 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  const letters = Array.from(p.word);
  const letterSize = Math.min((width * 0.96) / (letters.length * 0.62), height * 0.13);
  const quote = p.quote.split('/');
  const total = quote.join('').length;
  const revealed = interpolate(frame, [p.revealDelay * fps, (p.revealDelay + p.revealDur) * fps], [0, total], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  let k = 0;
  return (
    <AbsoluteFill
      style={{
        opacity: out,
        background: '#f3f3f1',
        backgroundImage: 'linear-gradient(#d8d8d8 1px, transparent 1px), linear-gradient(90deg, #d8d8d8 1px, transparent 1px)',
        backgroundSize: `${p.grid}px ${p.grid}px`,
        filter: q > 0.01 ? `blur(${q * 22}px)` : undefined,
        transform: `translateX(${q * -width * 0.25}px)`,
      }}
    >
      {/* 人像（默认黑白、靠左）——优先用图片，没有就用主讲人画面；portraitAlign 居中时两侧都淡出 */}
      <div
        style={{
          position: 'absolute',
          left: p.portraitAlign === 'center' ? (width * (1 - p.portraitWidth)) / 2 : 0,
          bottom: 0,
          width: width * p.portraitWidth,
          height: height * 0.62,
          WebkitMaskImage:
            p.portraitAlign === 'center'
              ? 'linear-gradient(to top, #000 70%, transparent), linear-gradient(to right, transparent, #000 18%, #000 82%, transparent)'
              : 'linear-gradient(to top, #000 70%, transparent), linear-gradient(to left, transparent, #000 25%)',
          WebkitMaskComposite: 'source-in',
          filter: p.portraitColor ? 'contrast(1.05)' : 'grayscale(1) contrast(1.15) brightness(1.05)',
        }}
      >
        {p.image ? (
          <Img src={imageSrc(p.image, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${p.portraitX ?? 50}% top`}} />
        ) : (
          <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} style={{inset: 0, width: '100%', height: '100%'}} />
        )}
      </div>
      {/* 顶部大字母 */}
      <div style={{position: 'absolute', left: 0, right: 0, top: height * p.wordY, display: 'flex', justifyContent: 'space-evenly', padding: `0 ${width * 0.02}px`}}>
        {letters.map((ch, i) => (
          <span key={i} style={{fontFamily: '"Impact", "DIN Condensed", sans-serif', fontSize: letterSize, lineHeight: 1, color: p.color, letterSpacing: 0}}>
            {ch}
          </span>
        ))}
      </div>
      {/* 名言：逐字由浅变深 */}
      <div style={{position: 'absolute', left: width * p.quoteX, right: width * 0.06, top: height * p.quoteY}}>
        {quote.map((line, li) => (
          <div key={li} style={{fontFamily: FONTS.song, fontWeight: 700, fontSize: p.fontSize, lineHeight: 1.75, letterSpacing: '0.12em', transform: 'skewX(-8deg)', whiteSpace: 'nowrap'}}>
            {Array.from(line).map((ch) => {
              const on = interpolate(revealed - k++, [0, 1.5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
              return (
                <span key={k} style={{color: `rgb(${Math.round(190 - 165 * on)}, ${Math.round(190 - 165 * on)}, ${Math.round(190 - 165 * on)})`}}>
                  {ch}
                </span>
              );
            })}
          </div>
        ))}
        {p.english ? (
          <div style={{fontFamily: FONTS.didot, fontStyle: 'italic', fontSize: p.fontSize * 0.62, color: '#3b4f7a', letterSpacing: '0.12em', marginTop: p.fontSize * 0.6, opacity: interpolate(revealed, [total * 0.8, total], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
            {p.english}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

export const profilePage = {
  label: '人物资料页',
  desc: '方格纸 + 超大字母人名 + 黑白人像 + 名言逐字显现（蓝 / 红两版）',
  component: ProfilePage,
  duration: 4.5,
  defaults: {
    word: 'LEFT',
    color: '#0f4aa8',
    quote: '当一个人为了一个宏大的、/有价值的远期目标，/去忍耐当下的痛苦时，',
    english: '',
    image: '',
    portraitAlign: 'left',
    portraitColor: false,
    portraitX: 50,
    enter: 'cut',
    fontSize: 44,
    grid: 26,
    wordY: 0.04,
    quoteX: 0.08,
    quoteY: 0.2,
    portraitWidth: 0.85,
    revealDelay: 0.2,
    revealDur: 2.2,
    exitDur: 0,
  },
  schema: [
    {key: 'word', label: '大字母', type: 'text', group: '内容'},
    {key: 'color', label: '字母颜色', type: 'color', group: '内容', hint: '蓝 #0f4aa8 / 红 #e60012'},
    {key: 'quote', label: '名言', type: 'textarea', group: '内容', hint: '用 / 换行'},
    {key: 'english', label: '英文', type: 'text', group: '内容'},
    {key: 'image', label: '人像图片', type: 'text', group: '内容', hint: '项目内图片路径（最好是抠好的 PNG）；留空用主讲人画面'},
    {key: 'enter', label: '入场', type: 'select', options: [['cut', '硬切（蓝版）'], ['smear', '动态模糊甩入（红版）']], group: '动画'},
    {key: 'revealDelay', label: '名言开始', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'revealDur', label: '名言显现时长', type: 'number', min: 0, max: 8, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'fontSize', label: '名言字号', type: 'number', min: 20, max: 90, step: 1, unit: 'px', group: '版式'},
    {key: 'grid', label: '方格大小', type: 'number', min: 8, max: 80, step: 1, unit: 'px', group: '版式'},
    {key: 'wordY', label: '字母位置', type: 'number', min: 0, max: 0.5, step: 0.005, group: '版式'},
    {key: 'quoteX', label: '名言左边距', type: 'number', min: 0, max: 0.6, step: 0.005, group: '版式'},
    {key: 'quoteY', label: '名言位置', type: 'number', min: 0, max: 0.8, step: 0.005, group: '版式'},
    {key: 'portraitAlign', label: '人像位置', type: 'select', options: [['left', '靠左（参考原版）'], ['center', '居中']], group: '版式'},
    {key: 'portraitX', label: '人像水平取景', type: 'number', min: 0, max: 100, step: 1, unit: '%', group: '版式', hint: '图片里人不在正中时调这个'},
    {key: 'portraitColor', label: '人像保留彩色', type: 'bool', group: '版式', hint: '默认黑白'},
    {key: 'portraitWidth', label: '人像宽度', type: 'number', min: 0.3, max: 1, step: 0.01, group: '版式'},
  ],
};
