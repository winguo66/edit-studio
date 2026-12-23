import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';
import {SpeakerView} from './SpeakerView.jsx';
import {StepIllus} from './JJSteps.jsx';

// 讲解页风格（explainer，styles/explainer/style.md）
// 整页换掉画面：页眉 + 粗黑体标题（【】= 红色关键词）+ 每页一种版式，元素卡口播关键词进场；
// 主讲人缩成左下 330×440 小窗，字幕挪进小窗右边的深色胶囊（hideSubtitles，底部字幕不重复出）。
// 翻页：进场淡入 + 轻微放大到 1；出场放大 1.08 + 模糊 + 淡出（0.3 秒）。时间参数都是「页开始后第几秒」。
const C = {ink: '#1d1d1b', sub: '#77736b', red: '#c8372d', navy: '#2f5a85', card: '#fffdf8', line: 'rgba(29,29,27,0.14)'};
const HEI = '"Source Han Sans SC", "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = '"SF Mono", "Menlo", "JetBrains Mono", monospace';
const back = Easing.bezier(0.34, 1.56, 0.64, 1);

const list = (s) => String(s ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const nums = (s, n, first = 0.6, gap = 0.6) => {
  const v = String(s ?? '').split(',').map((x) => parseFloat(x)).filter((x) => !Number.isNaN(x));
  return Array.from({length: n}, (_, i) => v[i] ?? (v.length ? v[v.length - 1] + (i - v.length + 1) * gap : first + i * gap));
};
// 【】标的词换色
const Rich = ({text, color = C.red}) =>
  String(text ?? '').split(/(【[^】]*】)/).map((part, i) => (part.startsWith('【') ? <span key={i} style={{color}}>{part.slice(1, -1)}</span> : <span key={i}>{part}</span>));

const rise = (a, d = 26) => ({opacity: a, transform: `translateY(${(1 - a) * d}px)`});
const pop = (a) => ({opacity: Math.min(1, a * 2), transform: `scale(${0.6 + 0.4 * a})`});

const Card = ({style, children}) => (
  <div style={{background: C.card, border: `2px solid ${C.line}`, borderRadius: 22, boxShadow: '0 10px 30px rgba(0,0,0,0.06)', padding: '30px 34px', ...style}}>{children}</div>
);

const Check = ({k, size = 54, color = C.red}) => (
  <svg width={size} height={size} viewBox="0 0 54 54" style={{flex: 'none'}}>
    <circle cx="27" cy="27" r="24" fill={k > 0 ? color : 'none'} stroke={k > 0 ? color : C.line} strokeWidth="3" opacity={k > 0 ? Math.min(1, k * 2) : 1} />
    <path d="M15 28 L24 36 L40 19" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset={40 * (1 - k)} />
  </svg>
);

const Stamp = ({text, k, style}) =>
  k > 0 ? (
    <div
      style={{
        position: 'absolute', padding: '14px 26px', border: `6px solid ${C.red}`, borderRadius: 14, color: C.red, fontFamily: HEI, fontWeight: 900,
        fontSize: 50, letterSpacing: '0.04em', whiteSpace: 'nowrap', background: 'rgba(255,253,248,0.6)',
        opacity: Math.min(1, k * 3), transform: `rotate(-10deg) scale(${interpolate(k, [0, 0.55, 1], [2.4, 0.92, 1])})`, ...style,
      }}
    >
      {text}
    </div>
  ) : null;

// Xcode 风格的小图标（锤子 + 蓝底），自己画的，不用官方图标
const XIcon = ({size = 150}) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <rect x="6" y="6" width="88" height="88" rx="22" fill="#1f6fe0" />
    <rect x="6" y="6" width="88" height="44" rx="22" fill="#3b8bf5" />
    <path d="M30 70 L58 42" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    <path d="M50 30 L66 26 L76 36 L70 50 Z" fill="#fff" />
  </svg>
);

// ---------- 各页版式 ----------
const TwoWays = ({p, P}) => {
  const cards = list(p.items).map((x) => x.split('|'));
  const ts = nums(p.times, cards.length, 0.8, 0.9);
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 34}}>
      {cards.map(([tag, title, plus, minus], i) => {
        const a = P(ts[i], 0.45);
        return (
          <Card key={i} style={{...rise(a, 40), display: 'flex', gap: 30, alignItems: 'center'}}>
            <div style={{fontFamily: MONO, fontSize: 96, fontWeight: 700, color: i ? C.navy : C.red, lineHeight: 1, width: 130}}>{String(i + 1).padStart(2, '0')}</div>
            <div style={{flex: 1}}>
              <div style={{fontFamily: MONO, fontSize: 24, color: C.sub, letterSpacing: '0.08em'}}>{tag}</div>
              <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 52, color: C.ink, marginTop: 8}}>{title}</div>
              <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 32, color: C.ink, marginTop: 16, opacity: P(ts[i] + 0.35, 0.3)}}>＋ {plus}</div>
              <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 32, color: C.sub, marginTop: 6, opacity: P(ts[i] + 0.55, 0.3)}}>－ {minus}</div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};

const Checklist = ({p, P}) => {
  const rows = list(p.items);
  const show = nums(p.showTimes, rows.length, 0.4, 0.15);
  const tick = nums(p.times, rows.length, 1, 1);
  return (
    <div style={{position: 'relative'}}>
      <Card style={{padding: '18px 34px'}}>
        {rows.map((r, i) => {
          const [main, note] = r.split('|');
          const k = P(tick[i], 0.45);
          const on = tick[i] >= 0 && k > 0;
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 28, padding: '26px 0', borderTop: i ? `2px dashed ${C.line}` : 'none', ...rise(P(show[i], 0.35), 18)}}>
              <Check k={tick[i] >= 0 ? k : 0} size={60} />
              <div style={{fontFamily: MONO, fontSize: 30, color: on ? C.red : C.sub, width: 70}}>{String(i + 1).padStart(2, '0')}</div>
              <div style={{flex: 1}}>
                <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 46, color: on ? C.ink : '#8f8a80'}}>{main}</div>
                {note ? <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 28, color: C.sub, marginTop: 6}}>{note}</div> : null}
              </div>
            </div>
          );
        })}
      </Card>
      <Stamp text={p.stamp} k={p.stamp ? P(p.stampAt, 0.35) : 0} style={{right: -6, bottom: -70}} />
    </div>
  );
};

const Strike = ({p, P}) => {
  const rows = list(p.items);
  const st = nums(p.times, rows.length, 0.8, 0.8);
  const rep = P(p.replaceAt, 0.45);
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40}}>
      <div style={{...pop(P(0.3, 0.45))}}>
        <XIcon size={190} />
      </div>
      <Card style={{width: '100%', boxSizing: 'border-box'}}>
        {rows.map((r, i) => {
          const k = P(st[i], 0.35);
          return (
            <div key={i} style={{margin: '14px 0', ...rise(P(0.45 + i * 0.15, 0.3), 14)}}>
              <span style={{position: 'relative', display: 'inline-block', fontFamily: HEI, fontWeight: 900, fontSize: 54, color: k > 0.5 ? '#a49f95' : C.ink}}>
                {r}
                <span style={{position: 'absolute', left: -6, top: '52%', height: 7, width: `calc(${k * 100}% + 12px)`, background: C.red, borderRadius: 4}} />
              </span>
            </div>
          );
        })}
        <div style={{marginTop: 26, paddingTop: 26, borderTop: `2px dashed ${C.line}`, fontFamily: HEI, fontWeight: 900, fontSize: 64, color: C.navy, ...rise(rep, 30)}}>
          → {p.replace}
        </div>
      </Card>
    </div>
  );
};

const Grow = ({p, P}) => {
  const g = P(p.growAt, 1.1);
  const big = P(p.growAt + 0.55, 0.5);
  const small = P(0.35, 0.4);
  const tags = list(p.items);
  const ts = nums(p.times, tags.length, p.growAt + 0.9, 0.25);
  return (
    <div style={{position: 'relative', height: 900}}>
      {/* 小卡：计数器 */}
      <Card style={{position: 'absolute', left: 0, top: 40, width: 360 + 600 * g, height: 220 + 200 * g, boxSizing: 'border-box', ...pop(small), transformOrigin: 'left top'}}>
        <div style={{fontFamily: MONO, fontSize: 24, color: C.sub, letterSpacing: '0.08em'}}>{big > 0.5 ? p.bigTag : p.smallTag}</div>
        <div style={{position: 'relative'}}>
          <div style={{position: 'absolute', fontFamily: HEI, fontWeight: 900, fontSize: 60, color: C.ink, marginTop: 14, opacity: 1 - big}}>{p.smallText}</div>
          <div style={{position: 'absolute', fontFamily: HEI, fontWeight: 900, fontSize: 80, color: C.red, marginTop: 14, ...rise(big, 30), whiteSpace: 'nowrap'}}>{p.bigText}</div>
        </div>
        <div style={{position: 'absolute', left: 34, right: 34, top: 230, display: 'flex', flexWrap: 'wrap', gap: 22}}>
          {tags.map((t, i) => {
            const a = P(ts[i], 0.35);
            return (
              <div key={i} style={{padding: '22px 30px', borderRadius: 18, background: ['#f4e3df', '#e3ebf3', '#e4efe2', '#f3ecd9'][i % 4], fontFamily: HEI, fontWeight: 900, fontSize: 44, color: C.ink, ...pop(a)}}>
                {t}
              </div>
            );
          })}
        </div>
        <div style={{position: 'absolute', right: 30, bottom: 26, fontFamily: MONO, fontSize: 90, fontWeight: 700, color: C.navy, opacity: 1 - big}}>+1</div>
      </Card>
    </div>
  );
};

const Compare = ({p, P, t}) => {
  const L = P(p.leftAt, 0.45), R = P(p.rightAt, 0.45);
  const n = Math.round(interpolate(t, [p.numAt, p.numAt + 1.1], [0, p.num], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}));
  const typed = Math.max(0, Math.min(p.typeText.length, Math.floor((t - p.typeAt) * 9)));
  const col = (k, accent) => ({flex: 1, ...rise(k, 40), borderTop: `10px solid ${accent}`, minHeight: 640, position: 'relative'});
  return (
    <div style={{display: 'flex', gap: 26}}>
      <Card style={col(L, C.navy)}>
        <div style={{fontFamily: MONO, fontSize: 24, color: C.sub, letterSpacing: '0.08em'}}>{p.leftTag}</div>
        <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 48, color: C.ink, marginTop: 10}}>{p.leftTitle}</div>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 120, color: C.navy, marginTop: 60, lineHeight: 1, opacity: P(p.numAt - 0.1, 0.2)}}>${n}</div>
        <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 36, color: C.sub, marginTop: 12}}>{p.leftUnit}</div>
        <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 32, color: C.ink, marginTop: 40, opacity: P(p.numAt + 0.8, 0.4)}}>{p.leftNote}</div>
      </Card>
      <Card style={col(R, C.red)}>
        <div style={{fontFamily: MONO, fontSize: 24, color: C.sub, letterSpacing: '0.08em'}}>{p.rightTag}</div>
        <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 48, color: C.ink, marginTop: 10}}>{p.rightTitle}</div>
        <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 92, color: C.red, marginTop: 60, lineHeight: 1}}>{p.rightBig}</div>
        <div style={{fontFamily: HEI, fontWeight: 700, fontSize: 36, color: C.sub, marginTop: 12}}>{p.rightUnit}</div>
        <div style={{marginTop: 40, padding: '20px 22px', borderRadius: 14, background: '#f1ede4', fontFamily: MONO, fontSize: 28, lineHeight: 1.45, color: C.ink, minHeight: 92, opacity: t >= p.typeAt - 0.2 ? 1 : 0}}>
          {p.typeText.slice(0, typed)}
          <span style={{opacity: Math.floor(t * 2.5) % 2 ? 0 : 1, color: C.red}}>▍</span>
        </div>
        <Stamp text={p.stamp} k={P(p.stampAt, 0.35)} style={{right: 18, top: 150}} />
      </Card>
    </div>
  );
};

const LAYOUTS = {twoWays: TwoWays, checklist: Checklist, strike: Strike, grow: Grow, compare: Compare};

export const JJPage = ({params: p, project, mediaBase, overlay, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const P = (at, dur = 0.35) => progress(frame, at * fps, dur * fps);
  const outK = progress(frame, durationInFrames - 0.3 * fps, 0.3 * fps);
  const inK = progress(frame, 0, 0.25 * fps);
  const Body = LAYOUTS[p.layout] ?? TwoWays;
  // 小窗旁胶囊：当前时间的字幕（成片时间 = 页开始 + t）
  const now = (overlay?.start ?? 0) + t;
  const sub = (project?.subtitles?.items ?? []).find((s) => !s.hidden && now >= s.start && now < s.end);
  const subIn = sub ? progress((now - sub.start) * fps, 0, 0.22 * fps) : 0;
  const pip = P(0.08, 0.35);
  return (
    <AbsoluteFill style={{opacity: inK * (1 - outK), transform: `scale(${(0.985 + 0.015 * inK) * (1 + 0.08 * outK)})`, filter: outK > 0.01 ? `blur(${outK * 14}px)` : undefined}}>
      <AbsoluteFill style={{background: p.bg}} />
      {/* 安全区：底色铺满，内容整体按 safeScale 往中间收 */}
      <AbsoluteFill style={{transform: `translateX(${p.safeShiftX ?? 0}px) scale(${p.safeScale ?? 1})`, transformOrigin: '50% 50%'}}>
      {/* 章节水印：超大空心等宽数字 */}
      <div style={{position: 'absolute', right: -30, top: 620, fontFamily: MONO, fontWeight: 800, fontSize: 620, lineHeight: 1, color: 'transparent', WebkitTextStroke: '3px rgba(29,29,27,0.07)'}}>{p.chapter}</div>
      {/* 页眉 */}
      <div style={{position: 'absolute', left: 60, right: 60, top: 64, display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 24, color: C.ink, letterSpacing: '0.06em', ...rise(P(0, 0.3), 10)}}>
        <span><span style={{color: C.red}}>●</span> {p.series}</span>
        <span>{p.kicker} / {p.chapter}</span>
      </div>
      <div style={{position: 'absolute', left: 60, right: 60, top: 108, height: 2, background: C.ink, transform: `scaleX(${P(0.05, 0.5)})`, transformOrigin: 'left'}} />
      {/* 标题 */}
      <div style={{position: 'absolute', left: 60, right: 60, top: 160}}>
        {String(p.title).split('/').map((ln, i) => (
          <div key={i} style={{fontFamily: HEI, fontWeight: 900, fontSize: p.titleSize, lineHeight: 1.22, color: C.ink, ...rise(P(0.1 + i * 0.1, 0.4), 30)}}>
            <Rich text={ln} />
          </div>
        ))}
      </div>
      {/* 内容区 */}
      <div style={{position: 'absolute', left: 60, right: 60, top: p.bodyY}}>
        <Body p={p} P={P} t={t} />
      </div>
      {/* 分步小动画（清单页 illus: 'steps'）：讲到第几步演第几步 */}
      {p.layout === 'checklist' && p.illus === 'steps' ? <StepIllus t={t} starts={nums(p.showTimes, list(p.items).length, 0.4, 0.15)} y={p.illusY} height={p.illusH ?? 540} /> : null}
      {/* 主讲人小窗（pip: false = 不要小窗，字幕胶囊挪到底部居中） */}
      {p.pip !== false ? <>
      <div style={{position: 'absolute', left: 60, top: 1400, width: 330, height: 440, borderRadius: 26, overflow: 'hidden', background: '#d9d4c8', boxShadow: '0 12px 34px rgba(0,0,0,0.18)', opacity: pip, transform: `translateY(${(1 - pip) * 30}px)`}}>
        <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} objectPosition={p.pipFocus} style={{inset: 0, width: '100%', height: '100%'}} />
      </div>
      <div style={{position: 'absolute', left: 60, top: 1362, fontFamily: MONO, fontSize: 22, color: C.sub, letterSpacing: '0.06em', opacity: pip}}>{p.pipLabel}</div>
      </> : null}
      {/* 字幕胶囊 */}
      {sub ? (
        <div style={{position: 'absolute', left: p.pip !== false ? 420 : 60, right: p.pip !== false ? 50 : 60, top: p.pip !== false ? 1560 : 1730, display: 'flex', justifyContent: p.pip !== false ? 'flex-start' : 'center'}}>
          <div style={{padding: '22px 30px', borderRadius: 30, background: 'rgba(24,24,22,0.9)', color: '#fff', fontFamily: HEI, fontWeight: 900, fontSize: 40, lineHeight: 1.35, ...rise(subIn, 16)}}>
            <Rich text={sub.text} color="#ffd400" />
          </div>
        </div>
      ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const jjPage = {
  label: '讲解页（整页）',
  desc: '讲解页风格：页眉 + 粗黑体标题（【】红）+ 一种版式（两种方式卡片 / 打勾清单 / 删除线替换 / 小卡变大卡 / 左右对比），主讲人左下小窗，字幕进小窗右边胶囊',
  component: JJPage,
  duration: 5,
  defaults: {
    layout: 'twoWays',
    bg: '#F3EFE6',
    series: '示例 · 做一个 App',
    kicker: 'METHOD',
    chapter: '01',
    title: '【两种方式】/做自己的 App',
    titleSize: 82,
    bodyY: 470,
    items: 'METHOD 01|网页版|快，几分钟就好|要联网; METHOD 02|原生 App|不联网也能用|要装 Xcode',
    times: '1.2,2.2',
    showTimes: '',
    stamp: '',
    stampAt: 3,
    replace: '直接跟 AI 说',
    replaceAt: 3,
    growAt: 2,
    smallTag: 'DEMO',
    smallText: '计数器',
    bigTag: 'YOUR APP',
    bigText: '我的 App',
    leftAt: 0.3, rightAt: 3, numAt: 1, num: 99,
    leftTag: 'FOR OTHERS', leftTitle: '给别人用', leftUnit: '每年 · 开发者账号', leftNote: '上架 App Store',
    rightTag: 'FOR YOURSELF', rightTitle: '自己用', rightBig: '免费', rightUnit: '每 7 天重签名一次',
    typeText: '让 AI 写个脚本，自动续签', typeAt: 5,
    hideSubtitles: true,
    pipFocus: '50% 30%',
    pipLabel: 'A ROLL · 我',
    pip: true,
    // 安全区（1080×1920）：平台把 9:16 铺满更长的手机屏，左右各裁约 9%、顶部压状态栏、右边是按钮列 →
    // 内容收到 0.82 并左移 10px：左边距 ≈136、右边距 ≈156、页眉 y≈225、底部内容在 y≈1560 以上
    safeScale: 0.82,
    safeShiftX: -10,
    illus: '',
    illusY: 1080,
  },
  schema: [
    {key: 'layout', label: '版式', type: 'select', options: [['twoWays', '两种方式卡片'], ['checklist', '打勾清单'], ['strike', '删除线替换'], ['grow', '小卡变大卡'], ['compare', '左右对比']], group: '页面'},
    {key: 'bg', label: '底色', type: 'color', group: '页面'},
    {key: 'series', label: '页眉左', type: 'text', group: '页面'},
    {key: 'kicker', label: '页眉右', type: 'text', group: '页面'},
    {key: 'chapter', label: '章节号', type: 'text', group: '页面'},
    {key: 'title', label: '标题（/ 换行，【】红）', type: 'text', group: '页面'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 140, step: 1, unit: 'px', group: '页面'},
    {key: 'bodyY', label: '内容区位置', type: 'number', min: 300, max: 900, step: 5, unit: 'px', group: '页面'},
    {key: 'items', label: '条目（; 分隔，| 分栏）', type: 'textarea', group: '内容'},
    {key: 'times', label: '条目出现 / 打勾时间（秒，逗号）', type: 'text', group: '内容', hint: '清单里 -1 = 不打勾'},
    {key: 'showTimes', label: '清单行出现时间', type: 'text', group: '内容'},
    {key: 'stamp', label: '盖章文字', type: 'text', group: '内容'},
    {key: 'stampAt', label: '盖章时间', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '内容'},
    {key: 'replace', label: '替换成（删除线页）', type: 'text', group: '内容'},
    {key: 'replaceAt', label: '替换出现', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '内容'},
    {key: 'growAt', label: '变大时间', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '内容'},
    {key: 'smallText', label: '小卡文字', type: 'text', group: '内容'},
    {key: 'bigText', label: '大卡文字', type: 'text', group: '内容'},
    {key: 'numAt', label: '数字滚动开始', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '对比'},
    {key: 'rightAt', label: '右卡出现', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '对比'},
    {key: 'typeText', label: '打字内容', type: 'text', group: '对比'},
    {key: 'typeAt', label: '打字开始', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '对比'},
    {key: 'pipFocus', label: '小窗取景', type: 'text', group: '小窗'},
    {key: 'pipLabel', label: '小窗标签', type: 'text', group: '小窗'},
    {key: 'hideSubtitles', label: '期间隐藏底部字幕', type: 'bool', group: '小窗'},
    {key: 'pip', label: '显示主讲人小窗', type: 'bool', group: '小窗'},
    {key: 'safeScale', label: '内容收进安全区', type: 'number', min: 0.7, max: 1, step: 0.01, group: '页面', hint: '1 = 铺满；平台会盖状态栏、裁左右，默认 0.82'},
    {key: 'safeShiftX', label: '内容左右偏移', type: 'number', min: -100, max: 100, step: 1, unit: 'px', group: '页面', hint: '负数往左，给右边按钮列让位'},
    {key: 'illus', label: '清单下的分步动画', type: 'select', options: [['', '无'], ['steps', '装 App 四步（Xcode / 更新 / 数据线 / 手机）']], group: '内容'},
    {key: 'illusY', label: '分步动画位置', type: 'number', min: 600, max: 1500, step: 5, unit: 'px', group: '内容'},
  ],
};
