import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, at, envelope} from '../anim.js';
import {animFields, fontField, posFields} from '../schemas.js';

// 质感：cream 奶黄 / teal 青蓝渐变 / solid 自定义颜色
const FILL = {
  cream: {color: '#fbf09a'},
  teal: {backgroundImage: 'linear-gradient(180deg, #1fb0a6 0%, #2b55a8 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent'},
};

export const LabelTag = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const line = <span style={{flex: '0 0 auto', width: p.lineLength, height: 2, background: p.subColor, opacity: 0.8}} />;
  return (
    <div style={at(p.x, p.y)}>
      <div style={{...envelope(frame, durationInFrames, fps, p, (p.enterDelay ?? 0) * fps), textAlign: 'center'}}>
        <div
          style={{
            fontFamily: FONTS[p.font],
            fontWeight: 700,
            fontSize: p.fontSize,
            letterSpacing: '0.25em',
            marginRight: '-0.25em',
            transform: p.italic ? 'skewX(-12deg)' : undefined,
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.4))',
            whiteSpace: 'nowrap',
            ...(FILL[p.variant] ?? {color: p.color}),
          }}
        >
          {/* 用 / 换行（「产品/大师」两行） */}
          {String(p.text).split('/').map((t, i) => (
            <div key={i}>{t}</div>
          ))}
        </div>
        {p.sub ? (
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, marginTop: 2}}>
            {p.lineLength > 0 && line}
            <span
              style={{
                fontFamily: FONTS.didot,
                fontStyle: p.italic ? 'italic' : 'normal',
                fontSize: p.subSize,
                color: p.subColor,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                textShadow: '0 1px 4px rgba(0,0,0,0.5)',
              }}
            >
              {p.sub}
            </span>
            {p.lineLength > 0 && line}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const labelTag = {
  label: '中英标签',
  desc: '「物理 PHYSICAL / 精神 MENTAL」：斜体中文 + 白色斜体英文，硬切出现',
  component: LabelTag,
  duration: 2.5,
  defaults: {
    text: '精神',
    sub: 'MENTAL',
    variant: 'cream',
    italic: true,
    font: 'song',
    fontSize: 84,
    color: '#ffffff',
    subSize: 30,
    subColor: '#ffffff',
    lineLength: 0,
    x: 75,
    y: 22,
    enter: 'softRise',
    enterDur: 0.35,
    enterDelay: 0,
    exit: 'none',
    exitDur: 0,
  },
  schema: [
    {key: 'text', label: '中文', type: 'text', group: '文字', hint: '用 / 换行'},
    {key: 'sub', label: '英文', type: 'text', group: '文字'},
    {key: 'variant', label: '质感', type: 'select', options: [['cream', '奶黄（精神）'], ['teal', '青蓝渐变（物理）'], ['solid', '自定义颜色']], group: '文字'},
    {key: 'italic', label: '倾斜', type: 'bool', group: '文字'},
    fontField(),
    {key: 'fontSize', label: '中文字号', type: 'number', min: 30, max: 300, step: 1, unit: 'px', group: '文字'},
    {key: 'color', label: '自定义颜色', type: 'color', group: '文字'},
    {key: 'subSize', label: '英文字号', type: 'number', min: 12, max: 120, step: 1, unit: 'px', group: '文字'},
    {key: 'subColor', label: '英文颜色', type: 'color', group: '文字'},
    {key: 'lineLength', label: '两侧细线', type: 'number', min: 0, max: 200, step: 1, unit: 'px', group: '文字'},
    ...posFields,
    ...animFields,
    {key: 'enterDelay', label: '入场延迟', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画', hint: '一对标签时，第二个晚一点出来'},
  ],
};
