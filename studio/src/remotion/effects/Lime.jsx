import {AbsoluteFill, Easing, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';
import {SpeakerView, imageSrc} from './SpeakerView.jsx';
import {list, nums} from './tech.jsx';

export const L = {
  page: '#f2f3ea', // 图解页米白（偏一点绿）
  ink: '#1b1c19',
  sub: '#6e7069',
  lime: '#d5f26b',
  soft: '#e2e8d8', // 图解页里的浅绿灰指令条
  dark: '#171c18', // 数据卡墨绿黑
  red: '#e8735f',
  line: '#5d7a6a', // 图解里的箭头
};
const HEI = '"Source Han Sans SC", "PingFang SC", "Noto Sans SC", sans-serif'; // 粗体（本机思源黑体只装了 Bold）
const THIN = '"PingFang SC", "Noto Sans SC", sans-serif'; // 常规字重
const GROT = '"Arial Black", "Helvetica Neue", Arial, sans-serif'; // 数据卡的大数字 / Personal Agent
const LATIN = '"Helvetica Neue", Arial, sans-serif'; // 英文小标签

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  return {frame, fps, s: W / 1080, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
const rise = (a, s, d = 24) => ({opacity: a, transform: `translateY(${(1 - a) * d * s}px)`});

// ---------- 划线标题：说话人左上角白色粗体，约 1 秒后一条荧光绿细线从左往右画出 ----------
export const LimeTitle = ({params: p, durationInFrames}) => {
  const {s, P, frame, fps} = useT();
  const a = P(0, p.enterDur);
  const line = interpolate(frame, [p.lineAt * fps, (p.lineAt + p.lineDur) * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const out = p.exitDur > 0 ? 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps) : 1;
  const font = {fontFamily: HEI, fontWeight: 700, fontSize: p.size * s, lineHeight: 1.32, letterSpacing: '0.01em', textShadow: `0 ${2 * s}px ${8 * s}px rgba(0,0,0,0.35)`};
  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, ...rise(a, s, 18)}}>
        <div style={{...font, color: '#fff', whiteSpace: 'nowrap'}}>{p.text}</div>
        {p.text2 ? <div style={{...font, color: L.lime, whiteSpace: 'nowrap', marginLeft: p.indent2 * s}}>{p.text2}</div> : null}
      </div>
      {p.underline ? (
        <div
          style={{
            position: 'absolute',
            left: `${p.x}%`,
            top: `calc(${p.y}% + ${(p.text2 ? 2 : 1) * p.size * 1.32 * s + p.lineGap * s}px)`,
            width: `${p.lineWidth * line}%`,
            height: p.lineThick * s,
            background: L.lime,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

export const limeTitle = {
  label: '划线标题（Lime）',
  desc: '左上角白色粗体标题（可加第二行荧光绿），约 1 秒后荧光绿细线从左往右画出',
  component: LimeTitle,
  duration: 3.4,
  defaults: {text: '从 AI 产品的视角', text2: '', indent2: 0, underline: true, size: 51, x: 6.1, y: 12, lineAt: 1.0, lineDur: 0.57, lineWidth: 58, lineThick: 6, lineGap: 10, enterDur: 0.3, exitDur: 0},
  schema: [
    {key: 'text', label: '第一行（白）', type: 'text', group: '文字'},
    {key: 'text2', label: '第二行（荧光绿，可空）', type: 'text', group: '文字'},
    {key: 'indent2', label: '第二行缩进', type: 'number', min: 0, max: 200, step: 2, unit: 'px', group: '文字'},
    {key: 'size', label: '字号', type: 'number', min: 24, max: 120, step: 1, unit: 'px', group: '文字'},
    {key: 'underline', label: '下划线', type: 'bool', group: '下划线'},
    {key: 'lineAt', label: '划线开始', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '下划线', hint: '原片在字出现后 1.0 秒'},
    {key: 'lineDur', label: '划线用时', type: 'number', min: 0.1, max: 2, step: 0.01, unit: 's', group: '下划线'},
    {key: 'lineWidth', label: '线长', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '下划线', hint: '占画面宽度，原片比字长一截'},
    {key: 'lineThick', label: '线粗', type: 'number', min: 2, max: 20, step: 1, unit: 'px', group: '下划线'},
    {key: 'lineGap', label: '线离字', type: 'number', min: -20, max: 60, step: 1, unit: 'px', group: '下划线'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置', hint: '9:16 口播顶部 2~10% 有固定标题，默认放在下面'},
    {key: 'enterDur', label: '入场', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画', hint: '原片硬切；规则要求文字有入场，默认 0.3 秒浮起'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 全屏数据卡：墨绿黑底，大号荧光绿数字滚动，右边手机样机滑进来 ----------
// 手机 0.1 秒后从右边带 8° 倾斜、放大 8% 滑进来摆正（0.25 秒）；约 2 秒后硬切回口播
export const LimeData = ({params: p, mediaBase}) => {
  const {s, P, frame, fps} = useT();
  const target = Number(p.number);
  const dec = String(p.number).includes('.') ? String(p.number).split('.')[1].length : 0;
  const k = interpolate(frame, [p.countAt * fps, (p.countAt + p.countDur) * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });
  const shown = Number.isNaN(target) ? p.number : (Number(p.from) + (target - Number(p.from)) * k).toFixed(dec);
  const base = P(0, 0.15);
  const lead = P(0, 0.27);
  const rule = P(0.03, 0.15);
  const ph = P(p.phoneAt, 0.25);
  const left = 75 * s;
  return (
    <AbsoluteFill style={{background: L.dark}}>
      <div style={{position: 'absolute', left, top: `${p.y}%`, opacity: base, fontFamily: LATIN, fontSize: 29 * s, letterSpacing: '0.02em', color: L.lime}}>{p.kicker}</div>
      <div style={{position: 'absolute', left, top: `calc(${p.y}% + ${118 * s}px)`, opacity: lead, fontFamily: HEI, fontWeight: 700, fontSize: 86 * s, color: '#fff', lineHeight: 1}}>{p.lead}</div>
      <div style={{position: 'absolute', left: left - 6 * s, top: `calc(${p.y}% + ${232 * s}px)`, display: 'flex', alignItems: 'baseline', color: L.lime, lineHeight: 1, whiteSpace: 'nowrap'}}>
        <span style={{fontFamily: GROT, fontWeight: 900, fontSize: p.numberSize * s, letterSpacing: '-0.03em'}}>{shown}</span>
        <span style={{fontFamily: HEI, fontWeight: 700, fontSize: p.numberSize * 0.33 * s, marginLeft: 6 * s, opacity: base}}>{p.unit}</span>
      </div>
      <div style={{position: 'absolute', left, top: `calc(${p.y}% + ${(310 + p.numberSize) * s}px)`, opacity: base, fontFamily: HEI, fontWeight: 700, fontSize: 68 * s, color: '#fff', lineHeight: 1}}>{p.after}</div>
      <div style={{position: 'absolute', left, top: `calc(${p.y}% + ${(492 + p.numberSize) * s}px)`, width: 458 * s * rule, height: 6 * s, background: L.red}} />
      <div style={{position: 'absolute', left, top: `calc(${p.y}% + ${(552 + p.numberSize) * s}px)`, opacity: base, width: 560 * s}}>
        <div style={{fontFamily: GROT, fontWeight: 900, fontSize: 60 * s, color: '#fff', lineHeight: 1.2}}>{p.title}</div>
        <div style={{fontFamily: THIN, fontWeight: 400, fontSize: 43 * s, color: '#fff', marginTop: 16 * s, lineHeight: 1.35}}>{p.sub}</div>
      </div>
      {p.source ? (
        <div style={{position: 'absolute', left, right: left, top: `calc(${p.y}% + ${(800 + p.numberSize) * s}px)`, opacity: base, fontFamily: THIN, fontSize: 24 * s, color: '#9a9f98'}}>{p.source}</div>
      ) : null}
      {p.phone !== 'none' ? (
        <div
          style={{
            position: 'absolute',
            left: 653 * s,
            top: `calc(${p.y}% + ${170 * s}px)`,
            width: 367 * s,
            height: 757 * s,
            borderRadius: 52 * s,
            background: '#fff',
            border: `${5 * s}px solid #1d1f1c`,
            boxShadow: `0 0 0 ${3 * s}px #f4f4f1, 0 ${18 * s}px ${50 * s}px rgba(0,0,0,0.45)`,
            overflow: 'hidden',
            opacity: ph,
            transform: `translateX(${(1 - ph) * 90 * s}px) rotate(${(1 - ph) * 8}deg) scale(${1 + (1 - ph) * 0.08})`,
            transformOrigin: '50% 60%',
          }}
        >
          {p.phone ? <Img src={imageSrc(p.phone, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : <PhoneSketch s={s} />}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

// 没给截图时的手机界面：一个聊天界面的骨架（标题、两条消息、一张卡片、输入框）
const PhoneSketch = ({s}) => {
  const bar = (w, extra = {}) => ({height: 12 * s, width: `${w}%`, borderRadius: 6 * s, background: '#e4e5e0', ...extra});
  return (
    <div style={{position: 'absolute', inset: 0, padding: `${40 * s}px ${26 * s}px`, display: 'flex', flexDirection: 'column', gap: 16 * s}}>
      <div style={{alignSelf: 'center', width: 54 * s, height: 54 * s, borderRadius: '50%', background: '#e9dcc8', marginTop: 20 * s}} />
      <div style={{...bar(30), alignSelf: 'center'}} />
      <div style={{flex: 1}} />
      <div style={{background: '#f1f1ee', borderRadius: 18 * s, padding: 16 * s, display: 'flex', flexDirection: 'column', gap: 10 * s}}>
        <div style={bar(80)} />
        <div style={bar(60)} />
      </div>
      <div style={{height: 150 * s, borderRadius: 18 * s, background: 'linear-gradient(180deg, #f6e9e6, #e6ecf5)'}} />
      <div style={{background: '#f1f1ee', borderRadius: 18 * s, padding: 16 * s, display: 'flex', flexDirection: 'column', gap: 10 * s}}>
        <div style={bar(70)} />
        <div style={bar(45)} />
      </div>
      <div style={{height: 54 * s, borderRadius: 27 * s, border: `${2 * s}px solid #e4e5e0`, marginTop: 10 * s}} />
    </div>
  );
};

export const limeData = {
  label: '数据卡（Lime）',
  desc: '墨绿黑全屏：英文小标签、「一周，」、大号荧光绿数字滚动、红线、要点，右边手机样机滑进来',
  component: LimeData,
  duration: 2.4,
  defaults: {kicker: 'THE FIRST WEEK', lead: '一周，', number: '50', from: 0, unit: '万+', after: '人试用', title: 'Personal Agent', sub: '开始被更多人使用。', source: '数据来源写在这里', phone: '', numberSize: 270, countAt: 0, countDur: 0.6, phoneAt: 0.1, y: 10.5},
  schema: [
    {key: 'kicker', label: '英文小标签', type: 'text', group: '文字'},
    {key: 'lead', label: '数字上面一行', type: 'text', group: '文字'},
    {key: 'number', label: '数字', type: 'text', group: '数字', hint: '可以带小数，比如 2.5'},
    {key: 'from', label: '从几开始滚', type: 'number', min: 0, max: 100000, step: 1, group: '数字'},
    {key: 'unit', label: '单位', type: 'text', group: '数字'},
    {key: 'numberSize', label: '数字字号', type: 'number', min: 120, max: 400, step: 5, unit: 'px', group: '数字'},
    {key: 'after', label: '数字下面一行', type: 'text', group: '文字'},
    {key: 'title', label: '要点（英文粗体）', type: 'text', group: '文字'},
    {key: 'sub', label: '要点说明', type: 'text', group: '文字'},
    {key: 'source', label: '数据来源', type: 'text', group: '文字'},
    {key: 'phone', label: '手机截图（media/…，空 = 示意界面，none = 不要手机）', type: 'text', group: '手机'},
    {key: 'countAt', label: '开始滚动', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'countDur', label: '滚动用时', type: 'number', min: 0.1, max: 3, step: 0.05, unit: 's', group: '动画', hint: '原片 0.6 秒'},
    {key: 'phoneAt', label: '手机进场', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'y', label: '整体上下', type: 'number', min: 0, max: 40, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 图解页 + 主讲人小窗 ----------
// 图标写成函数：工作台打包用经典 JSX，React 是运行时才挂的全局，模块顶层直接写 JSX 会报 React is not defined
const ICONS = {
  calendar: () => (
    <>
      <rect x="8" y="10" width="32" height="30" rx="4" />
      <path d="M8 18h32M16 6v8M32 6v8" />
      <path d="M15 25h.01M21 25h.01M27 25h.01M33 25h.01M15 32h.01M21 32h.01M27 32h.01" strokeWidth="3.4" />
    </>
  ),
  plane: () => <path d="M24 4c2 0 3 2 3 4v10l14 8v4l-14-4v9l4 3v3l-7-2-7 2v-3l4-3v-9l-14 4v-4l14-8V8c0-2 1-4 3-4z" fill="currentColor" stroke="none" />,
  hotel: () => (
    <>
      <rect x="14" y="5" width="20" height="38" rx="3" />
      <path d="M20 13h.01M28 13h.01M20 21h.01M28 21h.01M20 29h.01M28 29h.01" strokeWidth="3.4" />
    </>
  ),
  card: () => (
    <>
      <rect x="6" y="13" width="36" height="24" rx="3" />
      <rect x="30" y="21" width="12" height="8" rx="2" />
    </>
  ),
  brain: () => (
    <>
      <circle cx="18" cy="15" r="7" />
      <circle cx="30" cy="15" r="7" />
      <circle cx="12" cy="25" r="7" />
      <circle cx="36" cy="25" r="7" />
      <circle cx="18" cy="34" r="7" />
      <circle cx="30" cy="34" r="7" />
      <path d="M24 9v32" />
    </>
  ),
  lock: () => (
    <>
      <rect x="11" y="21" width="26" height="21" rx="3" />
      <path d="M16 21v-6a8 8 0 0 1 16 0v6M24 29v5" />
    </>
  ),
  bank: () => <path d="M6 17 24 6l18 11zM12 21v16M24 21v16M36 21v16M5 42h38" />,
  user: () => (
    <>
      <circle cx="24" cy="15" r="7" />
      <path d="M10 42c0-9 6-14 14-14s14 5 14 14" />
    </>
  ),
  agent: () => <circle cx="24" cy="24" r="14" fill="currentColor" stroke="none" />,
  box: () => <path d="M24 5 41 14v20L24 43 7 34V14zM7 14l17 9 17-9M24 23v20" />,
  chat: () => <path d="M8 10h32v22H20l-8 7v-7H8z" />,
  check: () => (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="m16 24 6 6 11-12" />
    </>
  ),
  doc: () => (
    <>
      <path d="M12 5h17l9 9v29H12z" />
      <path d="M29 5v9h9M18 23h14M18 30h14M18 37h9" />
    </>
  ),
  search: () => (
    <>
      <circle cx="21" cy="21" r="12" />
      <path d="m30 30 11 11" />
    </>
  ),
  phone: () => (
    <>
      <rect x="13" y="4" width="22" height="40" rx="4" />
      <path d="M21 38h6" />
    </>
  ),
  car: () => (
    <>
      <path d="M8 30v-7l5-9h22l5 9v7z" />
      <circle cx="15" cy="34" r="4" />
      <circle cx="33" cy="34" r="4" />
    </>
  ),
};
export const Icon = ({name, size, color = L.ink}) => (
  <svg viewBox="0 0 48 48" width={size} height={size} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{color, display: 'block'}}>
    {(ICONS[name] ?? ICONS.doc)()}
  </svg>
);

export const LimePage = ({params: p, project, mediaBase, overlay}) => {
  const {s, P, frame, fps} = useT();
  const pad = 66 * s;
  const head = P(0, 0.35);
  const lines = String(p.title).split('/');
  const items = list(p.steps).map((x) => {
    const [icon, label] = x.split('|');
    return {icon: (icon ?? '').trim(), label: (label ?? '').trim()};
  });
  const ts = nums(p.times, items.length, 0.7, 0.6);
  const cur = ts.filter((x) => frame / fps >= x).length - 1;
  // 图标排一行、两端对齐：相邻两个图标中心的距离（箭头从这个图标右边画到下一个左边）
  const {width: W} = useVideoConfig();
  const step = items.length > 1 ? (W - 2 * pad - 52 * s - 150 * s) / (items.length - 1) : 0;
  const pipLeft = p.pipSide === 'left';
  const pipW = 35;
  const pip = P(0.05, 0.3);
  const cap = P(0.15, 0.35);
  const bar = P(p.barAt, 0.3);
  const foot = P(p.footAt, 0.3);
  return (
    <AbsoluteFill style={{background: L.page}}>
      {/* 标签 + 标题 */}
      <div style={{position: 'absolute', left: pad, right: pad, top: `${p.y}%`}}>
        <div style={{fontFamily: LATIN, fontSize: 24 * s, letterSpacing: '0.02em', color: L.sub, ...rise(head, s, 12)}}>{p.kicker}</div>
        <div style={{marginTop: 34 * s}}>
          {lines.map((ln, i) => (
            <div key={i} style={{fontFamily: HEI, fontWeight: 700, fontSize: p.titleSize * s, lineHeight: 1.3, color: L.ink, WebkitTextStroke: `${1.2 * s}px ${L.ink}`, whiteSpace: 'nowrap', ...rise(P(0.04 + i * 0.08, 0.35), s, 22)}}>
              {ln}
            </div>
          ))}
        </div>
      </div>

      {/* 中间图解：指令条 + 一排图标（逐个出现，箭头画过去）+ 底部一句；或者一张图 */}
      <div style={{position: 'absolute', left: pad, right: pad, top: `${p.bodyY}%`}}>
        {p.bar ? (
          <div style={{display: 'flex', alignItems: 'center', gap: 26 * s, padding: `${22 * s}px ${28 * s}px`, borderRadius: 10 * s, background: p.barLime ? L.lime : L.soft, fontFamily: HEI, fontWeight: 700, fontSize: 30 * s, color: L.ink, ...rise(bar, s, 14)}}>
            <Icon name={p.barIcon} size={40 * s} />
            {p.bar}
          </div>
        ) : null}
        {items.length ? (
          <div style={{position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 96 * s, padding: `0 ${26 * s}px`}}>
            {items.map((it, i) => {
              const a = P(ts[i], 0.3);
              const arrow = p.arrows && i < items.length - 1 ? P(ts[i + 1] - 0.2, 0.3) : 0;
              const on = i === cur && p.focus;
              return (
                <div key={i} style={{position: 'relative', width: 150 * s, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 * s}}>
                  <div style={{height: 96 * s, display: 'flex', alignItems: 'center', opacity: a, transform: `scale(${(0.7 + 0.3 * a) * (on ? 1.18 : 1)})`}}>
                    <Icon name={it.icon} size={(on ? 96 : 84) * s} />
                  </div>
                  <div style={{fontFamily: THIN, fontSize: 32 * s, color: L.ink, opacity: a, whiteSpace: 'nowrap'}}>{it.label}</div>
                  {arrow > 0 ? <Arrow s={s} k={arrow} from={(75 + 46) * s} len={step - 92 * s} /> : null}
                </div>
              );
            })}
            {p.cursor && cur >= 0 ? <Cursor s={s} x={(26 + 75 + 34) * s + (Math.max(0, cur - 1) + (cur > 0 ? P(ts[cur], 0.3) : 0)) * step} /> : null}
          </div>
        ) : null}
        {p.image ? (
          <Img src={imageSrc(p.image, mediaBase)} style={{display: 'block', margin: `${30 * s}px auto 0`, width: `${p.imageW}%`, borderRadius: 14 * s, opacity: P(p.imageAt, 0.35), transform: `translateY(${(1 - P(p.imageAt, 0.35)) * 20 * s}px)`}} />
        ) : null}
        {p.foot ? (
          <div style={{marginTop: 50 * s, textAlign: 'center', fontFamily: HEI, fontWeight: 700, fontSize: 32 * s, color: L.ink, ...rise(foot, s, 12)}}>{p.foot}</div>
        ) : null}
      </div>

      {/* 底部：主讲人小窗 + 另一边的小结 */}
      <div
        style={{
          position: 'absolute',
          top: `${p.pipY}%`,
          [pipLeft ? 'left' : 'right']: pad,
          width: `${pipW}%`,
          height: `${p.pipH}%`,
          borderRadius: 10 * s,
          overflow: 'hidden',
          background: '#d9d6cc',
          opacity: pip,
          transform: `scale(${0.96 + 0.04 * pip})`,
        }}
      >
        <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} objectPosition={p.pipFocus} style={{inset: 0, width: '100%', height: '100%'}} />
      </div>
      <div style={{position: 'absolute', top: `calc(${p.pipY}% + ${66 * s}px)`, [pipLeft ? 'right' : 'left']: pad, width: `calc(${100 - pipW}% - ${pad * 3}px)`, ...rise(cap, s, 14)}}>
        <div style={{fontFamily: LATIN, fontSize: 22 * s, letterSpacing: '0.02em', color: L.sub}}>{p.capKicker}</div>
        <div style={{marginTop: 34 * s}}>
          {String(p.caption)
            .split('/')
            .map((ln, i) => (
              <div key={i} style={{fontFamily: HEI, fontWeight: 700, fontSize: 41 * s, lineHeight: 1.6, color: L.ink, WebkitTextStroke: `${0.8 * s}px ${L.ink}`}}>
                {ln}
              </div>
            ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// 鼠标指针（手动操作那一遍）
const Cursor = ({s, x}) => (
  <svg style={{position: 'absolute', left: x, top: 62 * s}} width={34 * s} height={40 * s} viewBox="0 0 17 20">
    <path d="M1 1v15l4-4 3 7 3-1-3-7h6z" fill={L.ink} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

// 图标之间的细箭头：从左往右画出来
const Arrow = ({s, k, from, len}) => (
  <svg style={{position: 'absolute', left: from, top: 41 * s, overflow: 'visible'}} width={len} height={14 * s}>
    <path d={`M0 ${7 * s}H${len * k}`} stroke={L.line} strokeWidth={2.2 * s} fill="none" />
    {k > 0.95 ? <path d={`M${len - 10 * s} ${1 * s}L${len} ${7 * s}L${len - 10 * s} ${13 * s}`} stroke={L.line} strokeWidth={2.2 * s} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
  </svg>
);

export const limePage = {
  label: '图解页 + 小窗（Lime）',
  desc: '米白全屏：英文小标签 + 两行黑色粗体标题，中间一排线条图标逐个出现，底部主讲人小窗（左 / 右）+ 两行小结',
  component: LimePage,
  duration: 6,
  defaults: {
    kicker: 'ONE GOAL / TWO WAYS',
    title: '我要出差。/谁来拆解和执行？',
    titleSize: 81,
    bar: '下周出差，请帮我安排好。',
    barIcon: 'plane',
    barLime: false,
    barAt: 0.3,
    steps: 'calendar|查日历; plane|查航班; hotel|订酒店; card|安排交通',
    times: '0.8,1.5,2.2,2.9',
    arrows: true,
    focus: true,
    cursor: true,
    image: '',
    imageW: 80,
    imageAt: 0.4,
    foot: '你负责：理解 → 拆解 → 操作',
    footAt: 3.4,
    capKicker: 'WALKTHROUGH',
    caption: '一个真实需求。/两种操作方式。',
    pipSide: 'right',
    pipFocus: '50% 20%',
    y: 10.5,
    bodyY: 30,
    pipY: 53.5,
    pipH: 17.5,
  },
  schema: [
    {key: 'kicker', label: '英文小标签', type: 'text', group: '标题'},
    {key: 'title', label: '标题（/ 换行）', type: 'text', group: '标题'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 140, step: 1, unit: 'px', group: '标题'},
    {key: 'bar', label: '指令条（可空）', type: 'text', group: '图解'},
    {key: 'barIcon', label: '指令条图标', type: 'select', options: Object.keys(ICONS).map((k) => [k, k]), group: '图解'},
    {key: 'barLime', label: '指令条荧光绿（Agent 版）', type: 'bool', group: '图解'},
    {key: 'barAt', label: '指令条出现', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '图解'},
    {key: 'steps', label: '图标（图标名|文字，; 分隔）', type: 'textarea', group: '图解', hint: `图标：${Object.keys(ICONS).join(' ')}`},
    {key: 'times', label: '各图标出现时间（秒，逗号分隔）', type: 'text', group: '图解'},
    {key: 'arrows', label: '图标之间画箭头', type: 'bool', group: '图解'},
    {key: 'focus', label: '当前图标放大', type: 'bool', group: '图解'},
    {key: 'cursor', label: '鼠标点过去（手动那一遍）', type: 'bool', group: '图解'},
    {key: 'image', label: '图片（media/…，代替图标）', type: 'text', group: '图解'},
    {key: 'imageW', label: '图片宽度', type: 'number', min: 20, max: 100, step: 1, unit: '%', group: '图解'},
    {key: 'imageAt', label: '图片出现', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '图解'},
    {key: 'foot', label: '底部一句（可空）', type: 'text', group: '图解'},
    {key: 'footAt', label: '底部一句出现', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '图解'},
    {key: 'capKicker', label: '小窗旁英文标签', type: 'text', group: '小窗'},
    {key: 'caption', label: '小窗旁小结（/ 换行）', type: 'text', group: '小窗'},
    {key: 'pipSide', label: '小窗在哪边', type: 'select', options: [['right', '右'], ['left', '左']], group: '小窗', hint: '原片一页右一页左交替'},
    {key: 'pipFocus', label: '小窗取景', type: 'text', group: '小窗', hint: '竖屏口播往上取，比如 50% 20%'},
    {key: 'pipY', label: '小窗位置', type: 'number', min: 30, max: 80, step: 0.5, unit: '%', group: '位置', hint: '字幕在 70~80%，小窗别压上去'},
    {key: 'pipH', label: '小窗高度', type: 'number', min: 10, max: 40, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '标题位置', type: 'number', min: 0, max: 40, step: 0.5, unit: '%', group: '位置'},
    {key: 'bodyY', label: '图解位置', type: 'number', min: 15, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};
