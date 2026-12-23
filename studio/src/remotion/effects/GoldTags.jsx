import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Vid} from '../Vid.jsx';
import {FONTS, GOLD, progress} from '../anim.js';
import {StarField, Sparkles} from '../StarField.jsx';
import {SpeakerView} from './SpeakerView.jsx';
import {assetSrc, videoRange} from './media.js';

// 共同点：深色底（或压暗画面），细金边 / 金底，中文金色宋体 + 下面一行小号英文大写，动作舒缓（0.4 秒浮起 / 渐显）
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
const list = (s, sep = ';') =>
  String(s ?? '')
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean);
const nums = (s, n, step) => {
  const a = list(s, ',').map(Number).filter((x) => !Number.isNaN(x));
  return [...Array(n)].map((_, i) => a[i] ?? (a.length ? a[a.length - 1] + (i - a.length + 1) * step : i * step));
};
const outEnv = (frame, total, fps, dur = 0.35) => 1 - progress(frame, total - dur * fps, dur * fps);

const DotGrid = ({s, gap = 11, opacity = 0.22}) => (
  <AbsoluteFill
    style={{
      backgroundImage: `linear-gradient(rgba(255,255,255,${opacity}), rgba(255,255,255,${opacity}))`,
      backgroundSize: `${1.6 * s}px ${3.2 * s}px`,
      WebkitMaskImage: `radial-gradient(circle, #000 ${1.2 * s}px, transparent ${1.6 * s}px)`,
      maskImage: `radial-gradient(circle, #000 ${1.2 * s}px, transparent ${1.6 * s}px)`,
      WebkitMaskSize: `${gap * s}px ${gap * s}px`,
      maskSize: `${gap * s}px ${gap * s}px`,
    }}
  />
);

// 背景：star = 星空点阵；dim = 原画面 5 帧内虚化 + 压暗 + 一层密点阵；black = 纯黑 + 稀疏小点（金框引言）；none = 直接压在画面上
const Back = ({mode, frame, fps, s, hard}) => {
  const a = hard ? 1 : progress(frame, 0, 0.18 * fps);
  const fadeIn = hard ? 1 : progress(frame, 0, 0.4 * fps);
  if (mode === 'star')
    return (
      <AbsoluteFill style={{opacity: fadeIn}}>
        <StarField gap={40} twinkle={0.12} glow />
      </AbsoluteFill>
    );
  if (mode === 'sparkle')
    return (
      <AbsoluteFill style={{opacity: fadeIn}}>
        <StarField gap={40} twinkle={0.18} twinkleBright={0.5} glow />
        <Sparkles />
      </AbsoluteFill>
    );
  if (mode === 'black')
    return (
      <AbsoluteFill style={{opacity: progress(frame, 0, 0.3 * fps), background: '#020202'}}>
        <DotGrid s={s} gap={26} opacity={0.5} />
      </AbsoluteFill>
    );
  if (mode === 'dim')
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{backdropFilter: `blur(${16 * s * a}px)`, WebkitBackdropFilter: `blur(${16 * s * a}px)`, background: `rgba(14,10,7,${0.55 * a})`}} />
        <AbsoluteFill style={{opacity: a}}>
          <DotGrid s={s} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  return null;
};

// 金底方签（逐像素量过）：左上 #f5e8b0 → 中间 #ecd98d → 右下 #dac248 的斜向渐变
const GOLD_FILL = 'linear-gradient(150deg, #f6eab4 0%, #f0e0a0 25%, #ecd98d 50%, #e3cc6c 75%, #d9c046 100%)';

// ---------- 金框方签：一组方签（暗底金框 / 金底 / 紫色竖签），可以用箭头串成流程，第一格可以放主讲人小窗 ----------
export const GoldTags = ({params: p, durationInFrames, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const items = list(p.items).map((x) => {
    const [text, sub, icon] = x.split('|').map((y) => (y ?? '').trim());
    return {text, sub, icon};
  });
  const pos = list(p.positions).map((x) => list(x, ',').map(Number));
  // spread：按这一段的时长把几张签依次排开（第一张一进来就出，最后一张在 70% 处出），跟着口播慢慢出现，不一下全出来
  const ds = p.spread
    ? items.map((_, i) => 0.15 + (i * Math.max(0.3, (durationInFrames / fps) * 0.7 - 0.15)) / Math.max(1, items.length - 1))
    : nums(p.delays, items.length, 0.6);
  const out = p.noFadeOut ? 1 : outEnv(frame, durationInFrames, fps);
  const vertical = p.shape === 'vertical' || p.shape === 'tall';
  const w = (p.shape === 'tall' ? p.size * 0.62 : vertical ? p.size * 0.55 : p.size) * s;
  const h = (p.shape === 'tall' ? p.size * 1.6 : vertical ? p.size * 1.15 : p.size * 0.9) * s;
  const theme = (i) => (p.highlight && p.highlight === i + 1 ? p.highlightTheme : p.theme);
  const box = (it, i) => {
    const th = theme(i);
    const isGold = th === 'gold';
    const isPurple = th === 'purple';
    // 金底：亮奶白细边 + 往里一点的一圈细暗线 + 外面柔和的暖色光晕
    const r = Math.min(w, h) * 0.035;
    return {
      width: w,
      height: h,
      radius: r,
      background: isGold ? GOLD_FILL : isPurple ? 'linear-gradient(170deg, #4a2552 0%, #2a1433 100%)' : 'linear-gradient(170deg, rgba(28,24,18,0.92) 0%, rgba(12,10,8,0.92) 100%)',
      border: isGold ? `${1.6 * s}px solid #fbf3cf` : `${2.5 * s}px solid #c9a548`,
      boxShadow: isGold
        ? `0 0 ${5 * s}px ${1 * s}px rgba(255,244,200,0.55), 0 0 ${16 * s}px ${3 * s}px rgba(240,215,140,0.3), 0 0 ${34 * s}px rgba(230,200,120,0.14)`
        : `0 0 ${18 * s}px rgba(233,200,110,0.28), inset 0 0 0 ${5 * s}px rgba(0,0,0,0.35), inset 0 0 0 ${6.5 * s}px rgba(201,165,72,0.35)`,
      innerLine: isGold,
      textColor: isGold ? {color: '#43444a'} : GOLD,
      subColor: isGold ? '#4d4a3e' : '#d9c07a',
    };
  };
  const centers = items.map((_, i) => pos[i] ?? [50, 50]);
  // 箭头：相邻两个方签之间
  const arrows =
    p.connector === 'none'
      ? []
      : centers.slice(1).map((c, i) => {
          const [x1, y1] = centers[i];
          const [x2, y2] = c;
          return {x1, y1, x2, y2, at: ds[i + 1] - 0.15};
        });
  return (
    <AbsoluteFill style={{opacity: out}}>
      <Back mode={p.backdrop} frame={frame} fps={fps} s={s} hard={p.noFadeIn} />
      {p.pip ? (
        <div style={{position: 'absolute', left: `${p.pipX}%`, top: `${p.pipY}%`, width: `${p.pipW}%`, aspectRatio: '3 / 4', transform: 'translate(-50%, -50%)', border: `${3 * s}px solid #e2c47a`, boxShadow: `0 0 ${16 * s}px rgba(233,200,110,0.35)`, overflow: 'hidden', opacity: progress(frame, 0, 0.4 * fps)}}>
          <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} style={{inset: 0}} />
        </div>
      ) : null}
      <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {arrows.map((a, i) => {
          const q = progress(frame, a.at * fps, 0.35 * fps);
          if (q <= 0) return null;
          // 从前一个方签的边到后一个方签的边
          const dx = ((a.x2 - a.x1) / 100) * W;
          const dy = ((a.y2 - a.y1) / 100) * H;
          const len = Math.hypot(dx, dy);
          const ux = dx / len;
          const uy = dy / len;
          const pad = (Math.abs(ux) > Math.abs(uy) ? w : h) / 2 + 18 * s;
          const sx = (a.x1 / 100) * W + ux * pad;
          const sy = (a.y1 / 100) * H + uy * pad;
          const ex = (a.x2 / 100) * W - ux * pad;
          const ey = (a.y2 / 100) * H - uy * pad;
          const cx = sx + (ex - sx) * q;
          const cy = sy + (ey - sy) * q;
          if (p.connector === 'triangle') {
            const mx = (sx + ex) / 2;
            const my = (sy + ey) / 2;
            const r = 22 * s;
            return <polygon key={i} points={`${mx - r * 0.6},${my - r} ${mx - r * 0.6},${my + r} ${mx + r},${my}`} fill="none" stroke="#e2c47a" strokeWidth={3 * s} opacity={q} />;
          }
          return (
            <g key={i}>
              <line x1={sx} y1={sy} x2={cx} y2={cy} stroke="#e8e2d0" strokeWidth={3 * s} strokeDasharray={p.connector === 'dashed' ? `${10 * s} ${8 * s}` : undefined} />
              {q > 0.95 ? <polygon points={`${ex},${ey} ${ex - ux * 20 * s - uy * 11 * s},${ey - uy * 20 * s + ux * 11 * s} ${ex - ux * 20 * s + uy * 11 * s},${ey - uy * 20 * s - ux * 11 * s}`} fill="#e8e2d0" /> : null}
            </g>
          );
        })}
      </svg>
      {items.map((it, i) => {
        const a = progress(frame, ds[i] * fps, p.enterDur * fps);
        if (a <= 0) return null;
        const k = frame - ds[i] * fps;
        const flash = p.entrance === 'flash';
        const fx = flash
          ? {
              opacity: interpolate(k, [0, 1], [0.85, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
              filter: `brightness(${interpolate(k, [0, 1, 2, 4], [2.4, 1.7, 1.2, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}) blur(${interpolate(k, [0, 1, 2, 3], [9, 4, 1.2, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * s}px)`,
            }
          : {opacity: a, transform: `translateY(${(1 - a) * 30 * s}px)`};
        const textIn = flash ? interpolate(k, [0, 1, 3], [0.1, 0.45, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
        const b = box(it, i);
        const [x, y] = centers[i];
        const chars = Array.from(it.text);
        const fs = (vertical ? Math.min(w * 0.6, (h * (it.icon ? 0.36 : 0.62)) / Math.max(1, chars.length)) : Math.min((w * (theme(i) === 'gold' ? 0.99 : 0.86)) / Math.max(1, Math.max(...String(it.text).split('/').map((l) => Array.from(l).length))), h * (String(it.text).includes('/') ? 0.3 : 0.42))) / s;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: b.width,
              height: b.height,
              marginLeft: -b.width / 2,
              marginTop: -b.height / 2,
              background: b.background,
              border: b.border,
              boxShadow: b.boxShadow,
              borderRadius: b.radius,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10 * s,
              ...fx,
            }}
          >
            {b.innerLine ? <div style={{position: 'absolute', inset: w * 0.028, borderRadius: b.radius * 0.6, border: `${1.2 * s}px solid rgba(196,176,92,0.55)`, pointerEvents: 'none'}} /> : null}
            {/* 竖卡顶上的小英文：在卡片里居中，太长（AUDIENCE FIRST / CLEAR STRUCTURE）自动缩小，不伸出卡片 */}
            {p.shape === 'tall' && it.sub ? (
              <div style={{position: 'absolute', left: 0, right: 0, top: 14 * s, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONTS.optima, fontSize: Math.min(18 * s, (w * 0.84) / (String(it.sub).length * 0.82)), letterSpacing: '0.12em', marginRight: '-0.12em', color: b.subColor}}>{it.sub}</div>
            ) : null}
            <div
              style={{
                fontFamily: theme(i) === 'gold' ? FONTS.meihei : FONTS.song,
                fontWeight: theme(i) === 'gold' ? 400 : 600,
                fontSize: fs * s,
                lineHeight: 1.12,
                letterSpacing: vertical ? 0 : theme(i) === 'gold' ? '0.01em' : '0.12em',
                marginRight: vertical ? 0 : theme(i) === 'gold' ? '-0.01em' : '-0.12em',
                transform: theme(i) === 'gold' && !vertical ? `skewX(-${p.slant}deg)` : undefined,
                opacity: textIn,
                writingMode: vertical ? 'vertical-rl' : 'horizontal-tb',
                whiteSpace: 'nowrap',
                textAlign: 'center',
                ...b.textColor,
                filter: theme(i) === 'gold' ? 'none' : `drop-shadow(0 ${2 * s}px ${3 * s}px rgba(0,0,0,0.6))`,
              }}
            >
              {String(it.text).split('/').map((l, k) => (
                <div key={k}>{l}</div>
              ))}
            </div>
            {it.icon ? <Img src={src(it.icon, mediaBase)} style={{width: w * 0.8, height: w * 0.8, objectFit: 'contain', marginTop: 6 * s}} /> : null}
            {p.shape !== 'tall' && it.sub ? (
              theme(i) === 'gold' && !vertical ? (
                <div style={{position: 'absolute', left: 0, right: 0, top: h * 0.84, fontFamily: '"Avenir Next Condensed", "DIN Condensed", sans-serif', fontWeight: 400, fontSize: w * 0.112, letterSpacing: '0.015em', color: b.subColor, textAlign: 'center', whiteSpace: 'nowrap', opacity: textIn}}>{it.sub}</div>
              ) : (
                <div style={{fontFamily: FONTS.optima, fontSize: (vertical ? 16 : 22) * s, letterSpacing: '0.18em', color: b.subColor, textAlign: 'center', padding: `0 ${8 * s}px`}}>{it.sub}</div>
              )
            ) : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
export const goldTags = {
  label: '金框方签',
  desc: '一组金色方签：暗底细金框 / 金底 / 紫色竖签，中文金色宋体 + 小号英文；依次浮起，可以用虚线 / 实线 / 三角串成流程，第一格可以放主讲人小窗',
  component: GoldTags,
  duration: 4,
  defaults: {
    items: '学到知识|ACQUIRE KNOWLEDGE; 获得意义|GAIN MEANING; 长脑子|USE YOUR BRAIN',
    positions: '20,46; 50,46; 80,46',
    delays: '0.1,0.7,1.3',
    shape: 'square',
    theme: 'gold',
    highlight: 0,
    highlightTheme: 'gold',
    connector: 'none',
    backdrop: 'dim',
    pip: false,
    pipX: 22,
    pipY: 40,
    pipW: 30,
    size: 280,
    enterDur: 0.45,
    entrance: 'flash',
    slant: 5,
  },
  schema: [
    {key: 'items', label: '方签（中文|英文|图标，; 分隔；/ 换行）', type: 'textarea', group: '内容'},
    {key: 'positions', label: '中心位置（x,y %；; 分隔）', type: 'textarea', group: '位置'},
    {key: 'shape', label: '形状', type: 'select', options: [['square', '方块'], ['vertical', '竖签'], ['tall', '长竖卡（目录）']], group: '外观'},
    {key: 'theme', label: '质感', type: 'select', options: [['frame', '暗底细金框'], ['gold', '金底'], ['purple', '紫色竖签']], group: '外观'},
    {key: 'highlight', label: '高亮第几个（0 = 不）', type: 'number', min: 0, max: 10, step: 1, group: '外观'},
    {key: 'highlightTheme', label: '高亮那个的质感', type: 'select', options: [['gold', '金底'], ['frame', '暗底细金框'], ['purple', '紫色']], group: '外观'},
    {key: 'connector', label: '串联', type: 'select', options: [['none', '不连'], ['dashed', '虚线箭头'], ['solid', '实线箭头'], ['triangle', '中间空心三角']], group: '外观'},
    {key: 'backdrop', label: '背景', type: 'select', options: [['dim', '画面虚化压暗 + 密点阵'], ['star', '星空点阵'], ['sparkle', '星空 + 星星闪烁'], ['black', '纯黑 + 稀疏小点'], ['none', '直接压在画面上']], group: '外观'},
    {key: 'size', label: '方签大小', type: 'number', min: 80, max: 600, step: 5, unit: 'px', group: '外观'},
    {key: 'pip', label: '第一格放主讲人小窗', type: 'bool', group: '小窗'},
    {key: 'pipX', label: '小窗 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小窗'},
    {key: 'pipY', label: '小窗 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小窗'},
    {key: 'pipW', label: '小窗宽', type: 'number', min: 10, max: 80, step: 0.5, unit: '%', group: '小窗'},
    {key: 'delays', label: '各个出现时间（逗号分隔）', type: 'text', group: '动画'},
    {key: 'entrance', label: '入场', type: 'select', options: [['flash', '过曝一闪'], ['rise', '浮起']], group: '动画'},
    {key: 'spread', label: '按时长依次出现', type: 'bool', group: '动画', hint: '打开后忽略「依次出现」的时间，按这段时长平均排开'},
    {key: 'slant', label: '金底字右倾', type: 'number', min: 0, max: 15, step: 0.5, unit: '°', group: '外观'},
    {key: 'enterDur', label: '浮起用时', type: 'number', min: 0.1, max: 1.5, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 竖排诗句：几列金色小宋体竖排（从右往左读），一列一列淡入，压在电影画面暗处 ----------
export const VerticalVerse = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const cols = String(p.text).split('/').filter(Boolean);
  const out = outEnv(frame, durationInFrames, fps);
  // 逐字显示（reveal = 'char'）：所有字按顺序（从右列往左列、从上往下）在 revealSpan 比例的时长里一个个浮现
  const total = cols.reduce((n, c) => n + [...c].length, 0);
  const span = Math.max(0.3, (durationInFrames / fps) * (p.revealSpan ?? 0.75) - p.delay);
  let k = 0;
  const charAlpha = () => progress(frame, (p.delay + (k++ * span) / Math.max(1, total)) * fps, 0.35 * fps);
  // 背景：把下面的画面模糊压暗（导出同样生效），跟着字一起淡入淡出
  const bg = p.blur > 0 ? progress(frame, 0, 0.4 * fps) * out : 0;
  return (
    <>
      {p.blur > 0 ? <div style={{position: 'absolute', inset: 0, backdropFilter: `blur(${p.blur * bg * s}px)`, WebkitBackdropFilter: `blur(${p.blur * bg * s}px)`, background: `rgba(0,0,0,${(p.dim ?? 0.35) * bg})`}} /> : null}
      <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: p.center ? 'translate(-50%, -50%)' : 'translate(-50%, 0)', display: 'flex', flexDirection: 'row-reverse', gap: p.fontSize * 0.7 * s, opacity: out}}>
        {cols.map((c, i) => {
          const a = progress(frame, (p.delay + i * p.stagger) * fps, 0.6 * fps);
          const style = {writingMode: 'vertical-rl', fontFamily: FONTS.song, fontWeight: 500, fontSize: p.fontSize * s, letterSpacing: '0.35em', lineHeight: 1, ...GOLD, filter: `drop-shadow(0 ${2 * s}px ${4 * s}px rgba(0,0,0,0.7))`};
          if (p.reveal === 'char')
            return (
              // 金色渐变是 background-clip: text，要给每个字单独上（套在列上时，单独变换的字会变透明）
              <div key={i} style={{writingMode: 'vertical-rl', fontFamily: FONTS.song, fontWeight: 500, fontSize: p.fontSize * s, letterSpacing: '0.35em', lineHeight: 1}}>
                {[...c].map((ch, j) => {
                  const b = charAlpha();
                  return (
                    <span key={j} style={{...style, display: 'inline-block', opacity: b, transform: `translateY(${(1 - b) * -10 * s}px)`}}>
                      {ch}
                    </span>
                  );
                })}
              </div>
            );
          return (
            <div key={i} style={{...style, opacity: a, transform: `translateY(${(1 - a) * -16 * s}px)`}}>
              {c}
            </div>
          );
        })}
      </div>
    </>
  );
};
export const verticalVerse = {
  label: '竖排诗句',
  desc: '几列金色小宋体竖排（从右往左读，/ 分列），一列一列淡入（或逐字浮现），压在画面暗处 / 模糊背景上——开场 / 转场时的一段旁白金句',
  component: VerticalVerse,
  duration: 5,
  defaults: {text: '人总在接近幸福时/倍感幸福/在幸福进行时/却患得患失', fontSize: 46, x: 50, y: 16, center: false, delay: 0.2, stagger: 0.5, reveal: 'column', revealSpan: 0.75, blur: 0, dim: 0.35},
  schema: [
    {key: 'text', label: '诗句（/ 分列，从右往左）', type: 'textarea', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 16, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'blur', label: '背景模糊', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '外观', hint: '0 = 不模糊；模糊时整个画面压暗当底'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 1, step: 0.05, group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '顶端位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'center', label: '以中心定位', type: 'bool', group: '位置', hint: '打开后 x / y 是整组字的中心（放画面正中用）'},
    {key: 'reveal', label: '出现方式', type: 'select', options: [['column', '一列一列淡入'], ['char', '逐字浮现']], group: '动画'},
    {key: 'revealSpan', label: '逐字铺满比例', type: 'number', min: 0.2, max: 1, step: 0.05, group: '动画', hint: '逐字浮现时，所有字在动效时长的这个比例内出完'},
    {key: 'delay', label: '第一列出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '每列间隔', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 金框引言 ----------
// - 框：一根发光的金线（中段偏白亮、两头偏黄），往里约 8px 再有一圈很细的虚线；右上、左下是小圆角
// - 左上 / 右下各一个粗胖的浅金引号（#e5e09e，带一圈光晕），框线在引号处断开
// - 字：金属质感（中间一道亮白高光、两边古铜），偏粗的仿宋、字距约 0.24 字
// - 底：纯黑 + 稀疏小点；也可以直接压在画面上
// - 入场：整组从下面浮上来 0.4 秒
export const GoldQuote = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const out = p.noFadeOut ? 1 : outEnv(frame, durationInFrames, fps);   // noFadeOut：片尾的金句停在最后一帧，不淡出露底
  const a = progress(frame, 0, 0.4 * fps);
  const lines = String(p.text).split('/');
  const fs = p.fontSize * s;
  const t = 3.6 * s; // 金线粗细
  const r = 9 * s; // 右上 / 左下圆角
  const qs = fs * 2.3; // 引号字号（Georgia 的引号只占字身上半部分，所以要放很大）
  const gap = fs * 0.95; // 框线在引号处断开的长度
  const lineH = 'linear-gradient(90deg, #d7cf93 0%, #efeacb 25%, #fbfaf2 42%, #e2dba8 62%, #cdc477 100%)';
  const glow = `0 0 ${4 * s}px rgba(240,232,190,0.55), 0 0 ${10 * s}px rgba(150,140,100,0.45)`;
  const seg = (style) => <div style={{position: 'absolute', boxShadow: glow, ...style}} />;
  const corner = (style) => <div style={{position: 'absolute', width: r, height: r, borderColor: '#e2dba8', borderStyle: 'solid', borderWidth: 0, filter: `drop-shadow(0 0 ${3 * s}px rgba(240,232,190,0.6))`, ...style}} />;
  const quoteMark = (ch, style) => (
    <div
      style={{
        position: 'absolute',
        fontFamily: '"Georgia", "Times New Roman", serif',
        fontWeight: 700,
        fontSize: qs,
        lineHeight: 1,
        color: '#e5e09e',
        textShadow: `0 0 ${10 * s}px rgba(255,240,170,0.8), 0 0 ${28 * s}px rgba(255,230,150,0.45)`,
        ...style,
      }}
    >
      {ch}
    </div>
  );
  const ins = 8 * s; // 内圈虚线往里缩的距离
  return (
    <AbsoluteFill style={{opacity: out}}>
      <Back mode={p.backdrop} frame={frame} fps={fps} s={s} />
      <div style={{position: 'absolute', left: '50%', top: `${p.y}%`, transform: `translate(-50%, -50%) translateY(${(1 - a) * H * 0.06}px)`, opacity: a}}>
        <div style={{position: 'relative', padding: `${fs * 0.8}px ${fs * 0.95}px`}}>
          {/* 外圈金线：左上、右下在引号处断开；右上、左下是小圆角 */}
          {seg({top: 0, left: gap, right: r, height: t, background: lineH})}
          {corner({top: 0, right: 0, borderTopWidth: t, borderRightWidth: t, borderTopRightRadius: r})}
          {seg({right: 0, top: r, bottom: gap, width: t, background: '#d6cf96'})}
          {seg({bottom: 0, left: r, right: gap, height: t, background: lineH})}
          {corner({bottom: 0, left: 0, borderBottomWidth: t, borderLeftWidth: t, borderBottomLeftRadius: r})}
          {seg({left: 0, top: gap, bottom: r, width: t, background: '#d6cf96'})}
          {/* 内圈细虚线（同样在引号处让开） */}
          <div
            style={{
              position: 'absolute',
              inset: ins,
              border: `${1.2 * s}px dotted rgba(225,222,200,0.6)`,
              borderRadius: r * 0.6,
              clipPath: `polygon(${gap - ins}px 0, 100% 0, 100% calc(100% - ${gap - ins}px), calc(100% - ${gap - ins}px) 100%, 0 100%, 0 ${gap - ins}px)`,
            }}
          />
          {quoteMark('“', {left: -qs * 0.2, top: -qs * 0.27})}
          {quoteMark('”', {right: -qs * 0.2, bottom: -qs * 0.68})}
          {lines.map((l, k) => (
            <div
              key={k}
              style={{
                position: 'relative',
                textAlign: 'center',
                fontFamily: FONTS.fangsong,
                fontSize: fs,
                lineHeight: 1.45,
                letterSpacing: `${p.letterSpacing}em`,
                marginRight: `-${p.letterSpacing}em`,
                whiteSpace: 'nowrap',
                // reveal（秒）> 0：框先出来，字一行一行从左往右展开
                ...(p.reveal > 0
                  ? (() => {
                      const per = p.reveal / lines.length;
                      const k0 = interpolate(frame, [(0.35 + k * per) * fps, (0.35 + (k + 1) * per) * fps], [-20, 110], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
                      const m = `linear-gradient(90deg, #000 ${k0}%, transparent ${k0 + 18}%)`;
                      return {WebkitMaskImage: m, maskImage: m};
                    })()
                  : {}),
                WebkitTextStroke: `${fs * 0.034}px #c9b089`,
                paintOrder: 'stroke fill',
                backgroundImage: 'linear-gradient(165deg, #a88e66 0%, #d2bb92 28%, #faecd0 45%, #fffcf0 50%, #d8c29a 58%, #c0a77d 76%, #8f7752 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                filter: `drop-shadow(0 ${2 * s}px ${2 * s}px rgba(0,0,0,0.65))`,
              }}
            >
              {l}
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
export const goldQuote = {
  label: '金框引言',
  desc: '纯黑点阵底：发光金线框（内圈细虚线、小圆角）+ 左上右下粗胖的浅金引号（带光晕），中间金属质感仿宋——一句结论 / 金句',
  component: GoldQuote,
  duration: 3.5,
  defaults: {text: '矛盾是永远存在的', fontSize: 76, letterSpacing: 0.12, y: 45, backdrop: 'black', reveal: 0},
  schema: [
    {key: 'text', label: '句子（/ 换行）', type: 'textarea', group: '内容'},
    {key: 'reveal', label: '逐行展开用时（0 = 整块出现）', type: 'number', min: 0, max: 6, step: 0.1, unit: 's', group: '动画'},
    {key: 'backdrop', label: '背景', type: 'select', options: [['black', '纯黑 + 稀疏小点'], ['star', '星空点阵'], ['dim', '画面虚化压暗 + 密点阵'], ['none', '直接压在画面上']], group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 24, max: 140, step: 1, unit: 'px', group: '外观'},
    {key: 'letterSpacing', label: '字距（em）', type: 'number', min: 0, max: 1, step: 0.02, group: '外观'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 双窗对照：星空底上两个金边窗口——主讲人小窗 + 一张电影画面 / 图片（上面压一个金色关键词） ----------
export const DualWindow = ({params: p, durationInFrames, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const out = outEnv(frame, durationInFrames, fps);
  const a = progress(frame, 0, 0.45 * fps);
  const b = progress(frame, 0.25 * fps, 0.45 * fps);
  const k = progress(frame, 0.7 * fps, 0.45 * fps);
  const frameStyle = {position: 'absolute', border: `${3 * s}px solid #e2c47a`, boxShadow: `0 0 ${18 * s}px rgba(233,200,110,0.35)`, overflow: 'hidden', background: '#000'};
  const asset = p.asset ? project.assets?.[p.asset] : null;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{opacity: a}}>
        <StarField gap={40} twinkle={0.12} glow />
      </AbsoluteFill>
      <div style={{...frameStyle, left: '6%', top: `${p.y}%`, width: '40%', aspectRatio: '3 / 4', opacity: a, transform: `translateY(${(1 - a) * 30 * s}px)`}}>
        <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} style={{inset: 0}} />
      </div>
      <div style={{...frameStyle, left: '50%', top: `${p.y}%`, width: '44%', aspectRatio: '3 / 4', opacity: b, transform: `translateY(${(1 - b) * 30 * s}px)`}}>
        {asset ? (
          <Vid mediaBase={mediaBase} project={project} {...videoRange(project, asset, mediaBase, p.from ?? 0, (p.from ?? 0) + (durationInFrames + 1) / fps, fps)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
        ) : p.image ? (
          <Img src={src(p.image, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
        ) : null}
        {p.text ? (
          <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTS.song, fontWeight: 600, fontSize: p.fontSize * s, letterSpacing: '0.3em', marginRight: '-0.3em', ...GOLD, opacity: k, transform: `translateY(${(1 - k) * 20 * s}px)`, filter: `drop-shadow(0 ${3 * s}px ${6 * s}px rgba(0,0,0,0.8))`}}>
            {p.text}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
export const dualWindow = {
  label: '双窗对照',
  desc: '星空底上两个金边窗口：左边主讲人小窗，右边一段电影画面 / 图片，右窗上压一个金色关键词——「我说的这个，就像这个画面」',
  component: DualWindow,
  duration: 4,
  defaults: {asset: '', from: 0, image: 'media/scene.jpg', text: '反人性', fontSize: 110, y: 28},
  schema: [
    {key: 'asset', label: '右窗视频素材 id（留空用图片）', type: 'text', group: '内容'},
    {key: 'from', label: '素材从第几秒开始', type: 'number', min: 0, max: 9999, step: 0.1, unit: 's', group: '内容'},
    {key: 'image', label: '右窗图片', type: 'text', group: '内容'},
    {key: 'text', label: '右窗上的金色关键词', type: 'text', group: '内容'},
    {key: 'fontSize', label: '关键词字号', type: 'number', min: 30, max: 240, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '窗口顶端', type: 'number', min: 0, max: 80, step: 0.5, unit: '%', group: '位置'},
  ],
};
