import {AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {J, body, fileSrc, list, marked, nums} from './tech.jsx';

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  return {frame, fps, s: W / 1080, W, H, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
const popScale = (a) => interpolate(a, [0, 0.6, 1], [0.3, 1.1, 1]);
const outEnv = (frame, total, fps, dur = 0.25) => 1 - progress(frame, total - dur * fps, dur * fps);

// ---------- 压暗框选：整个画面压暗，一块保持原亮度 + 黄色圆角描边，右上角弹出红 ✕ / 绿 ✓ ----------
export const TechSpotlight = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(0, 0.45) * outEnv(frame, durationInFrames, fps);
  const b = P(0.35, 0.25);
  return (
    <AbsoluteFill style={{opacity: a}}>
      <div
        style={{
          position: 'absolute',
          left: `${p.x}%`,
          top: `${p.y}%`,
          width: `${p.w}%`,
          height: `${p.h}%`,
          borderRadius: 14 * s,
          boxShadow: `0 0 0 ${4 * s}px ${p.color}, 0 0 0 9999px rgba(30,30,32,${p.dim})`,
        }}
      />
      {p.badge !== 'none' ? (
        <div
          style={{
            position: 'absolute',
            left: `${p.x + p.w}%`,
            top: `${p.y}%`,
            width: 76 * s,
            height: 76 * s,
            marginLeft: -38 * s,
            marginTop: -96 * s,
            borderRadius: '50%',
            background: p.badge === 'check' ? J.green : J.red,
            color: '#fff',
            fontSize: 46 * s,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 0 ${5 * s}px rgba(255,255,255,0.9)`,
            opacity: Math.min(1, b * 2),
            transform: `scale(${popScale(b)})`,
          }}
        >
          {p.badge === 'check' ? '✓' : '✕'}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
export const techSpotlight = {
  label: '压暗框选（Tech）',
  desc: '录屏上：整个画面压暗，要讲的那块保持原亮度 + 黄色圆角描边，右上角弹出红 ✕ 或绿 ✓',
  component: TechSpotlight,
  duration: 3,
  defaults: {x: 10, y: 44, w: 80, h: 9, dim: 0.55, color: '#f9ab00', badge: 'x'},
  schema: [
    {key: 'x', label: '框左边', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '框上边', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'w', label: '框宽', type: 'number', min: 1, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'h', label: '框高', type: 'number', min: 1, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'dim', label: '压暗程度', type: 'number', min: 0, max: 0.9, step: 0.05, group: '外观'},
    {key: 'color', label: '描边颜色', type: 'color', group: '外观'},
    {key: 'badge', label: '角标', type: 'select', options: [['x', '红 ✕'], ['check', '绿 ✓'], ['none', '无']], group: '外观'},
  ],
};

// ---------- 荧光笔：黄色半透明色块从左往右刷过一行字，可以几行依次刷 ----------
export const TechHighlighter = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const bands = list(p.bands).map((b) => list(b, ',').map(Number));
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <AbsoluteFill style={{opacity: out}}>
      {bands.map(([x, y, w, h], i) => {
        const q = P(p.delay + i * p.stagger, p.sweep);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${p.style === 'underline' ? y + h : y}%`, // 下划线画在这一行底下
              width: `${w * q}%`,
              height: p.style === 'underline' ? 5 * s : `${h}%`,
              background: p.style === 'underline' ? p.lineColor : p.color,
              opacity: (p.style === 'underline' ? 1 : p.opacity) * (0.35 + 0.65 * q),
              mixBlendMode: p.style === 'underline' ? 'normal' : p.blend, // 白底文档用正片叠底（字照样清楚）；深色界面用 normal
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
export const techHighlighter = {
  label: '荧光笔（Tech）',
  desc: '录屏 / 截图上：黄色半透明色块从左往右刷过一行字（正片叠底，字照样清楚），几行依次刷',
  component: TechHighlighter,
  duration: 3,
  defaults: {bands: '12,40,50,2.6; 12,46,62,2.6', style: 'band', color: '#fbbc04', lineColor: '#4a86e8', opacity: 0.6, blend: 'multiply', delay: 0.15, stagger: 0.6, sweep: 0.4},
  schema: [
    {key: 'bands', label: '色块（左,上,宽,高 %；; 分隔）', type: 'textarea', group: '位置'},
    {key: 'style', label: '样式', type: 'select', options: [['band', '荧光笔色块'], ['underline', '手绘下划线']], group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'lineColor', label: '下划线颜色', type: 'color', group: '外观'},
    {key: 'opacity', label: '浓度', type: 'number', min: 0.1, max: 1, step: 0.05, group: '外观'},
    {key: 'blend', label: '叠加方式', type: 'select', options: [['multiply', '正片叠底（白底文档）'], ['normal', '正常（深色界面）']], group: '外观'},
    {key: 'delay', label: '第一笔开始', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '每笔间隔', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'sweep', label: '一笔刷多久', type: 'number', min: 0.05, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 快进标志：画面正中一个大大的黑色 ▶▶，素材加速播放时挂着 ----------
export const TechFastForward = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(0, 0.12) * outEnv(frame, durationInFrames, fps, 0.12);
  const tri = {width: 0, height: 0, borderTop: `${p.size * 0.5 * s}px solid transparent`, borderBottom: `${p.size * 0.5 * s}px solid transparent`, borderLeft: `${p.size * 0.62 * s}px solid ${p.color}`};
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * a})`, opacity: a, display: 'flex', gap: 6 * s, filter: `drop-shadow(0 0 ${10 * s}px rgba(255,255,255,0.6))`}}>
      <div style={tri} />
      <div style={tri} />
    </div>
  );
};
export const techFastForward = {
  label: '快进标志（Tech）',
  desc: '画面正中一个大黑色 ▶▶，录屏加速 / 跳过等待时挂着',
  component: TechFastForward,
  duration: 1.2,
  defaults: {size: 320, color: '#000000', x: 50, y: 45},
  schema: [
    {key: 'size', label: '大小', type: 'number', min: 60, max: 800, step: 10, unit: 'px', group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 逐词大字：口播时画面左下大号白字，一词一词冒出来，关键词橙色 ----------
export const TechKinetic = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const chunks = String(p.text).split('/').filter((x) => x !== '');
  const ts = nums(p.times, chunks.length, p.step, p.delay);
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, right: '5%', top: `${p.y}%`, transform: 'translateY(-50%)', opacity: out, ...body(p.fontSize, s, {fontWeight: 600, lineHeight: 1.25, textShadow: `0 ${3 * s}px ${14 * s}px rgba(0,0,0,0.45)`})}}>
      {chunks.map((c, i) => {
        const a = P(ts[i], 0.14);
        return (
          <span key={i} style={{opacity: a, display: 'inline-block', transform: `translateY(${(1 - a) * 14 * s}px)`, whiteSpace: 'pre'}}>
            {marked(c, p.accent, `k${i}`)}
          </span>
        );
      })}
    </div>
  );
};
export const techKinetic = {
  label: '逐词大字（Tech）',
  desc: '口播时画面下方大号白字，跟着说话一词一词冒出来（/ 分段），【】里的关键词橙色',
  component: TechKinetic,
  duration: 3,
  defaults: {text: 'AI 时代/真正/拿到/【大结果】/的人', times: '', delay: 0.1, step: 0.32, accent: '#f9ab00', fontSize: 80, x: 6, y: 64},
  schema: [
    {key: 'text', label: '文字（/ 分段，【】= 关键词）', type: 'text', group: '内容'},
    {key: 'times', label: '各段出现时间（逗号分隔，空 = 等间隔）', type: 'text', group: '动画'},
    {key: 'delay', label: '第一段出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'step', label: '等间隔', type: 'number', min: 0.05, max: 2, step: 0.02, unit: 's', group: '动画'},
    {key: 'accent', label: '关键词颜色', type: 'color', group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 30, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'x', label: '左边距', type: 'number', min: 0, max: 50, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 消息气泡：灰色聊天气泡从左下角弹出，上面一行小字发送人，左边字母头像 ----------
export const TechBubble = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(p.delay, 0.22);
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, opacity: Math.min(1, a * 2) * out, transform: `scale(${popScale(a)})`, transformOrigin: '0% 100%'}}>
      <div style={body(26, s, {color: 'rgba(255,255,255,0.75)', marginLeft: 92 * s, marginBottom: 6 * s})}>{p.name}</div>
      <div style={{display: 'flex', alignItems: 'flex-end', gap: 16 * s}}>
        <div style={{width: 60 * s, height: 60 * s, borderRadius: '50%', background: '#8e8e93', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', ...body(28, s, {fontWeight: 600})}}>{p.letter}</div>
        <div style={{background: '#e9e9eb', color: '#111', borderRadius: 34 * s, padding: `${18 * s}px ${30 * s}px`, maxWidth: 720 * s, ...body(40, s, {color: '#111', lineHeight: 1.3}), boxShadow: `0 ${6 * s}px ${20 * s}px rgba(0,0,0,0.2)`}}>{p.text}</div>
      </div>
    </div>
  );
};
export const techBubble = {
  label: '消息气泡（Tech）',
  desc: '口播时旁边弹出一条灰色聊天气泡（发送人 + 字母头像），像把当时的聊天记录拿出来',
  component: TechBubble,
  duration: 2.5,
  defaults: {text: '他那时候就是个工具人哈哈', name: '老同学', letter: 'A', x: 6, y: 30, delay: 0.05},
  schema: [
    {key: 'text', label: '消息', type: 'text', group: '内容'},
    {key: 'name', label: '发送人', type: 'text', group: '内容'},
    {key: 'letter', label: '头像字母', type: 'text', group: '内容'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '弹出时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 黑底大字条：黑色方块里两行窄体粗白字，带一圈淡黄光，压在文档 / 画面上 ----------
export const TechCallout = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(p.delay, 0.18);
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        transform: `translate(-50%, -50%) scale(${0.92 + 0.08 * a})`,
        opacity: a * out,
        background: '#0b0b0c',
        padding: `${20 * s}px ${34 * s}px`,
        borderRadius: 6 * s,
        boxShadow: `0 0 ${18 * s}px rgba(251,188,4,0.45)`,
        textAlign: 'center',
        fontFamily: FONTS.dinc,
        fontWeight: 700,
        fontSize: p.fontSize * s,
        lineHeight: 1.1,
        letterSpacing: '0.03em',
        color: '#fff',
        whiteSpace: 'pre',
      }}
    >
      {String(p.text).split('/').join('\n')}
    </div>
  );
};
export const techCallout = {
  label: '黑底大字条（Tech）',
  desc: '黑色方块里一两行窄体粗白字（/ 换行），一圈淡黄光，压在文档 / 录屏 / 口播画面上点出结论',
  component: TechCallout,
  duration: 2.5,
  defaults: {text: '思考过程/比「标准答案」更重要', fontSize: 76, x: 50, y: 30, delay: 0.05},
  schema: [
    {key: 'text', label: '文字（/ 换行）', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 30, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 图标弹出：一圈 App 图标在人周围一个个弹出来（白色圆角底），轻轻浮动 ----------
export const TechIconPop = ({params: p, durationInFrames, mediaBase}) => {
  const {frame, fps, s, P} = useT();
  const icons = list(p.icons).map((x) => {
    const [src, pos] = x.split('@');
    const [ix, iy] = list(pos, ',').map(Number);
    return {src: src.trim(), x: ix, y: iy};
  });
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <AbsoluteFill style={{opacity: out}}>
      {icons.map((ic, i) => {
        const a = P(p.delay + i * p.stagger, 0.2);
        const bob = Math.sin(frame / fps * 2 + i * 1.7) * 6 * s;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${ic.x}%`,
              top: `${ic.y}%`,
              width: p.size * s,
              height: p.size * s,
              marginLeft: (-p.size / 2) * s,
              marginTop: (-p.size / 2) * s + bob,
              borderRadius: p.size * 0.24 * s,
              background: '#fff',
              boxShadow: `0 ${6 * s}px ${18 * s}px rgba(0,0,0,0.25)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              opacity: Math.min(1, a * 2),
              transform: `scale(${popScale(a)})`,
            }}
          >
            <Img src={fileSrc(ic.src, mediaBase)} style={{width: '78%', height: '78%', objectFit: 'contain'}} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
export const techIconPop = {
  label: '图标弹出（Tech）',
  desc: '口播时一圈 App 图标在人周围一个个弹出（白色圆角底 + 阴影），轻轻上下浮动',
  component: TechIconPop,
  duration: 3,
  defaults: {icons: 'media/icons/app1.png@18,22; media/icons/app2.png@80,18; media/icons/app3.png@14,48; media/icons/app4.png@86,46', size: 150, delay: 0.1, stagger: 0.16},
  schema: [
    {key: 'icons', label: '图标（路径@左,上 %；; 分隔）', type: 'textarea', group: '内容'},
    {key: 'size', label: '图标大小', type: 'number', min: 40, max: 400, step: 5, unit: 'px', group: '外观'},
    {key: 'delay', label: '第一个弹出', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '间隔', type: 'number', min: 0, max: 1, step: 0.02, unit: 's', group: '动画'},
  ],
};

// ---------- 名词解释条：绿底白字的名词先「打」出来，再接「= 解释」白框 ----------
export const TechDefine = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const term = [...p.term];
  const typed = Math.round(term.length * Math.min(1, Math.max(0, (frame / fps - p.delay) / p.typeDur)));
  const d = P(p.delay + p.typeDur + 0.1, 0.25);
  const out = outEnv(frame, durationInFrames, fps);
  if (frame / fps < p.delay) return null;
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, display: 'flex', alignItems: 'stretch', opacity: out, ...body(p.fontSize, s, {lineHeight: 1.2})}}>
      <div style={{background: J.green, color: '#fff', padding: `${10 * s}px ${18 * s}px`, border: `${3 * s}px solid #fff`, borderRight: 'none', whiteSpace: 'pre'}}>
        {term.slice(0, typed).join('')}
        {typed < term.length ? <span style={{opacity: 0.8}}>|</span> : null}
      </div>
      <div style={{background: '#fff', color: '#111', padding: `${10 * s}px ${20 * s}px`, border: `${3 * s}px solid #fff`, clipPath: `inset(0 ${(1 - d) * 100}% 0 0)`, whiteSpace: 'pre'}}>= {p.def}</div>
    </div>
  );
};
export const techDefine = {
  label: '名词解释条（Tech）',
  desc: '口播时冒出一个绿底名词（打字出现），后面展开「= 解释」白框，给黑话 / 新词下定义',
  component: TechDefine,
  duration: 3,
  defaults: {term: '名词', def: '用一句话解释它', fontSize: 50, x: 5, y: 62, delay: 0.1, typeDur: 0.45},
  schema: [
    {key: 'term', label: '名词', type: 'text', group: '内容'},
    {key: 'def', label: '解释', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 20, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'typeDur', label: '打字用时', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 人名条：右下角小号头衔 + 窄体大写人名，左边一道红色竖条，从左往右擦出来 ----------
export const TechNameTag = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(p.delay, 0.4);
  const out = outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', right: `${100 - p.x}%`, top: `${p.y}%`, display: 'flex', gap: 14 * s, alignItems: 'stretch', opacity: out}}>
      <div style={{width: 6 * s, background: J.red, transform: `scaleY(${P(p.delay, 0.2)})`, transformOrigin: '50% 100%'}} />
      <div style={{clipPath: `inset(0 ${(1 - a) * 100}% 0 0)`, textAlign: 'left'}}>
        <div style={{fontFamily: FONTS.dinc, fontWeight: 700, fontSize: 30 * s, letterSpacing: '0.16em', color: 'rgba(255,255,255,0.85)', marginBottom: (p.lineGap || 0) * s}}>{p.title}</div>
        <div style={{fontFamily: FONTS.dinc, fontWeight: 700, fontSize: p.fontSize * s, letterSpacing: '0.04em', color: '#fff', lineHeight: 1, textShadow: `0 ${2 * s}px ${10 * s}px rgba(0,0,0,0.5)`}}>{p.name}</div>
      </div>
    </div>
  );
};
export const techNameTag = {
  label: '人名条（Tech）',
  desc: '采访 / 引用别人时右下角出现：小号头衔 + 窄体大写人名，左边红色竖条，从左往右擦出来',
  component: TechNameTag,
  duration: 3,
  defaults: {name: 'SPEAKER NAME', title: 'JOB TITLE', fontSize: 72, x: 92, y: 74, delay: 0.1, lineGap: 0},
  schema: [
    {key: 'name', label: '人名', type: 'text', group: '内容'},
    {key: 'title', label: '头衔', type: 'text', group: '内容'},
    {key: 'fontSize', label: '人名字号', type: 'number', min: 24, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'lineGap', label: '两行间距', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '右边对齐到', type: 'number', min: 10, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};
