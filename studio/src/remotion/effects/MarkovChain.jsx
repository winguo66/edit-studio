import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';

// 马尔可夫链讲解页
// 整页盖住画面（讲解页风格：米白纸底 + 粗黑体标题），下面一条状态链「过去 → 现在 → 未来」跟着口播逐个出来，
// 说到「不取决于过去」时给「过去」打红叉、那条箭头变灰。时间参数都是「这一页开始后第几秒」。
// 字幕照常在底部（内容收在安全区 82% 里，底部到 y≈1450）。
const C = {bg: '#F3EFE6', ink: '#1d1d1b', sub: '#77736b', red: '#c8372d', navy: '#2f5a85', card: '#fffdf8', line: 'rgba(29,29,27,0.16)'};
const HEI = '"Source Han Sans SC", "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = '"SF Mono", "Menlo", monospace';
const out = Easing.out(Easing.cubic);
const back = Easing.bezier(0.34, 1.56, 0.64, 1);

const MarkovChain = ({params: p, durationInFrames}) => {
  const f = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const t = f / fps;
  const k = (at, d = 0.45, ease = out) => interpolate(t, [at, at + d], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
  // 整页：硬切进、硬切出（盖住前后画面）
  // 结尾硬切（不淡出）：淡出那几帧会露出底下的画面
  const pageOut = 1;
  const names = String(p.nodes).split(',');
  const subs = String(p.nodeSubs).split(',');
  const times = String(p.nodeTimes).split(',').map(Number);
  const R = 118, gapX = 300, cy = 820;
  const xs = [-gapX, 0, gapX].map((d) => W / 2 + d);
  const cross = k(p.crossAt, 0.35);
  const rise = (a, d = 30) => ({opacity: a, transform: `translateY(${(1 - a) * d}px)`});
  return (
    <AbsoluteFill style={{background: C.bg, opacity: pageOut}}>
      <AbsoluteFill style={{transform: `translateX(${p.safeShiftX}px) scale(${p.safeScale})`, transformOrigin: '50% 45%'}}>
        {/* 页眉 */}
        <div style={{position: 'absolute', left: 90, top: 250, fontFamily: MONO, fontSize: 30, letterSpacing: 4, color: C.sub, ...rise(k(0, 0.4))}}>{p.kicker}</div>
        <div style={{position: 'absolute', left: 90, right: 90, top: 300, height: 2, background: C.line, transform: `scaleX(${k(0, 0.6)})`, transformOrigin: 'left'}} />
        {/* 标题 */}
        <div style={{position: 'absolute', left: 90, top: 350, fontFamily: HEI, fontWeight: 900, fontSize: p.titleSize, color: C.ink, letterSpacing: 2, ...rise(k(0.1, 0.5), 40)}}>
          {p.title}
        </div>
        <div style={{position: 'absolute', left: 94, top: 350 + p.titleSize * 1.25, fontFamily: HEI, fontWeight: 500, fontSize: 44, color: C.red, letterSpacing: 3, ...rise(k(0.35, 0.5))}}>{p.titleEn}</div>
        {/* 箭头 */}
        {[0, 1].map((i) => {
          const a = k(Math.max(times[i], times[i + 1]) + 0.15, 0.45);
          const dim = i === 0 ? 1 - 0.75 * cross : 1;
          const x0 = xs[i] + R + 16, x1 = xs[i + 1] - R - 16;
          return (
            <svg key={i} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}} width={W} height={1920}>
              <line x1={x0} y1={cy} x2={x0 + (x1 - x0 - 14) * a} y2={cy} stroke={C.ink} strokeOpacity={dim} strokeWidth={7} strokeLinecap="round" strokeDasharray={i === 0 && cross > 0 ? '14 14' : 'none'} />
              {a > 0.95 ? <path d={`M${x1 - 26} ${cy - 18} L${x1} ${cy} L${x1 - 26} ${cy + 18}`} fill="none" stroke={C.ink} strokeOpacity={dim} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /> : null}
            </svg>
          );
        })}
        {/* 三个状态 */}
        {names.map((n, i) => {
          const a = k(times[i], 0.5, back);
          const hot = i === 1;
          const faded = i === 0 ? 1 - 0.55 * cross : 1;
          return (
            <div key={i} style={{position: 'absolute', left: xs[i] - R, top: cy - R, width: R * 2, height: R * 2, borderRadius: '50%',
              background: hot ? C.red : C.card, border: `4px solid ${hot ? C.red : C.ink}`, boxShadow: '0 12px 30px rgba(0,0,0,0.08)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: Math.min(1, a * 1.6) * faded, transform: `scale(${0.5 + 0.5 * a})`}}>
              <div style={{fontFamily: HEI, fontWeight: 900, fontSize: 64, color: hot ? '#fff' : C.ink, letterSpacing: 2}}>{n}</div>
              <div style={{fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: hot ? 'rgba(255,255,255,0.85)' : C.sub, marginTop: 4}}>{subs[i]}</div>
            </div>
          );
        })}
        {/* 过去：红叉 */}
        {cross > 0 ? (
          <svg style={{position: 'absolute', left: xs[0] - R, top: cy - R, overflow: 'visible'}} width={R * 2} height={R * 2}>
            <path d={`M${R * 0.35} ${R * 0.35} L${R * 1.65} ${R * 1.65}`} stroke={C.red} strokeWidth={14} strokeLinecap="round" strokeDasharray={R * 1.9} strokeDashoffset={R * 1.9 * (1 - Math.min(1, cross * 2))} />
            <path d={`M${R * 1.65} ${R * 0.35} L${R * 0.35} ${R * 1.65}`} stroke={C.red} strokeWidth={14} strokeLinecap="round" strokeDasharray={R * 1.9} strokeDashoffset={R * 1.9 * (1 - Math.max(0, cross * 2 - 1))} />
          </svg>
        ) : null}
        {/* 一句话结论 */}
        <div style={{position: 'absolute', left: 90, right: 90, top: cy + R + 120, textAlign: 'center', fontFamily: HEI, fontWeight: 700, fontSize: 56, color: C.ink, ...rise(k(p.noteAt, 0.5))}}>
          {String(p.note).split(/(【[^】]*】)/).map((s, i) => (s.startsWith('【') ? <span key={i} style={{color: C.red}}>{s.slice(1, -1)}</span> : <span key={i}>{s}</span>))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const markovChain = {
  label: '状态链讲解页（马尔可夫链）',
  desc: '米白讲解页：标题 + 「过去 → 现在 → 未来」三个状态跟着口播逐个出现，「过去」打红叉，底部一句结论（【】红字）',
  component: MarkovChain,
  duration: 5.5,
  defaults: {
    kicker: 'MACHINE LEARNING · 一个概念',
    title: '马尔可夫链',
    titleEn: 'Markov Chain',
    titleSize: 120,
    nodes: '过去,现在,未来',
    nodeSubs: 'PAST,NOW,FUTURE',
    nodeTimes: '1.6,0.9,0.5',
    crossAt: 3.6,
    note: '未来只取决于【现在】',
    noteAt: 2.0,
    safeScale: 0.82,
    safeShiftX: -10,
  },
  schema: [
    {key: 'kicker', label: '页眉', type: 'text', group: '文字'},
    {key: 'title', label: '标题', type: 'text', group: '文字'},
    {key: 'titleEn', label: '英文', type: 'text', group: '文字'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 60, max: 200, step: 2, unit: 'px', group: '文字'},
    {key: 'nodes', label: '三个状态（逗号分隔）', type: 'text', group: '链'},
    {key: 'nodeSubs', label: '英文小字', type: 'text', group: '链'},
    {key: 'nodeTimes', label: '各自出现时间（秒）', type: 'text', group: '时间'},
    {key: 'crossAt', label: '「过去」打叉（秒）', type: 'number', min: 0, max: 20, step: 0.1, unit: 's', group: '时间'},
    {key: 'note', label: '结论（【】红字）', type: 'text', group: '文字'},
    {key: 'noteAt', label: '结论出现（秒）', type: 'number', min: 0, max: 20, step: 0.1, unit: 's', group: '时间'},
  ],
};
