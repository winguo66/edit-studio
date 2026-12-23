import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, at, envelope} from '../anim.js';
import {animFields, fontField, posFields} from '../schemas.js';
import {useUserFonts} from '../userFonts.js';

// 大字标题：参考里的「人生」「感觉相通」「存在之前」，支持逐字错开入场
export const BigTitle = ({params: p, durationInFrames}) => {
  useUserFonts(); // 用户字体（后现代体等）按文件加载，导出时等字体加载完
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  let i = 0;
  const chars = Array.from(p.text).map((ch, k) => {
    if (ch === '\n') return <br key={k} />;
    const style = envelope(frame, durationInFrames, fps, p, i++ * p.stagger * fps);
    return (
      <span key={k} style={{display: 'inline-block', ...style}}>
        {ch === ' ' ? ' ' : ch}
      </span>
    );
  });
  const fade = p.fadeMask;
  return (
    <div style={{...at(p.x, p.y), width: '100%', textAlign: 'center'}}>
      <div
        style={{
          fontFamily: FONTS[p.font],
          fontWeight: p.weight,
          fontSize: p.fontSize,
          lineHeight: 1.1,
          color: p.color,
          opacity: p.opacity,
          letterSpacing: `${p.letterSpacing}em`,
          writingMode: p.vertical ? 'vertical-rl' : 'horizontal-tb',
          display: 'inline-block',
          whiteSpace: 'pre',
          // strokeOutside：描边画在字外面（paint-order: stroke），字身不被描边吃掉，像剪映的描边；描边宽度要翻倍才和原来看着一样粗
          WebkitTextStroke: p.strokeWidth ? `${p.strokeOutside ? p.strokeWidth * 2 : p.strokeWidth}px ${p.strokeColor}` : undefined,
          paintOrder: p.strokeOutside ? 'stroke fill' : undefined,
          textShadow: p.shadow ? `0 4px ${p.shadow}px rgba(0,0,0,0.55)` : undefined,
          WebkitMaskImage: fade ? `linear-gradient(to bottom, #000 ${(1 - fade) * 100}%, transparent)` : undefined,
        }}
      >
        {chars}
      </div>
    </div>
  );
};

export const bigTitle = {
  label: '大字标题',
  desc: '巨型文字，可逐字入场、竖排、渐隐',
  component: BigTitle,
  duration: 2.5,
  defaults: {
    text: '人生',
    font: 'song',
    weight: '900',
    fontSize: 320,
    color: '#ffffff',
    opacity: 0.9,
    letterSpacing: 0.1,
    vertical: false,
    strokeWidth: 0,
    strokeColor: '#000000',
    strokeOutside: false,
    shadow: 30,
    fadeMask: 0,
    x: 50,
    y: 40,
    stagger: 0.12,
    enter: 'blur',
    enterDur: 0.6,
    exit: 'fade',
    exitDur: 0.4,
  },
  schema: [
    {key: 'text', label: '文字', type: 'textarea', group: '文字'},
    fontField(),
    {key: 'weight', label: '字重', type: 'select', options: [['400', '常规'], ['700', '粗'], ['900', '特粗']], group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 40, max: 900, step: 1, unit: 'px', group: '文字'},
    {key: 'color', label: '颜色', type: 'color', group: '文字'},
    {key: 'opacity', label: '不透明度', type: 'number', min: 0, max: 1, step: 0.01, group: '文字'},
    {key: 'letterSpacing', label: '字间距', type: 'number', min: -0.2, max: 1, step: 0.01, unit: 'em', group: '文字'},
    {key: 'vertical', label: '竖排', type: 'bool', group: '文字'},
    {key: 'strokeWidth', label: '描边', type: 'number', min: 0, max: 20, step: 0.5, unit: 'px', group: '描边与阴影'},
    {key: 'strokeColor', label: '描边颜色', type: 'color', group: '描边与阴影'},
    {key: 'strokeOutside', label: '描边在字外面', type: 'bool', group: '描边与阴影'},
    {key: 'shadow', label: '阴影', type: 'number', min: 0, max: 80, step: 1, unit: 'px', group: '描边与阴影'},
    {key: 'fadeMask', label: '底部渐隐', type: 'number', min: 0, max: 1, step: 0.01, group: '描边与阴影'},
    ...posFields,
    {key: 'stagger', label: '逐字间隔', type: 'number', min: 0, max: 0.6, step: 0.01, unit: 's', group: '动画'},
    ...animFields,
  ],
};
