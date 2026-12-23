import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';

// 梯度时间线：
// 白底上一条灰线从左往右画出来，线上方是小号大写宽字距的分档标签（绿 / 蓝 / 灰）；
// 每说到一个就从线上的圆点垂下一个节点：细连线 → 图标方块（淡入 + 去模糊 + 微放大）→ 名字 → 彩色胶囊。
// 方块左大右小；主角（第一个）出现后约 0.4 秒加一圈蓝色选中框。
// 聚焦：其余节点、标签、线淡出，主角滑到画面中间（focusAt），再放大强调（growAt）。
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

const TONE = {
  green: {label: '#1e8e3e', pillBg: 'rgba(52,168,83,0.16)', pillFg: '#188038', dot: '#1a73e8', size: 1},
  blue: {label: '#1a73e8', pillBg: 'rgba(26,115,232,0.14)', pillFg: '#1967d2', dot: '#1a73e8', size: 0.72},
  gray: {label: '#9aa0a6', pillBg: 'rgba(95,99,104,0.1)', pillFg: '#5f6368', dot: '#9aa0a6', size: 0.5},
};

// nodes：一行一个节点「名字|图标|分档标签|胶囊文字|green/blue/gray」，用 ; 分隔；没有图标就在方块里写名字
const parseNodes = (s) =>
  s
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const [name, icon, tier, pill, tone] = x.split('|').map((y) => (y ?? '').trim());
      return {name, icon, tier, pill, tone: TONE[tone] ? tone : 'gray'};
    });
const nums = (s, n, fill) => {
  const a = String(s ?? '')
    .split(',')
    .map(Number)
    .filter((x) => !Number.isNaN(x));
  return [...Array(n)].map((_, i) => a[i] ?? (a.length ? a[a.length - 1] + (i - a.length + 1) * fill : i * fill));
};

export const TechTimeline = ({params: p, mediaBase}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const nodes = parseNodes(p.nodes);
  const xs = nums(p.xs, nodes.length, 18);
  const ts = nums(p.nodeTimes, nodes.length, 0.45);
  const t = frame / fps;
  const P = (at, dur) => progress(frame, at * fps, dur * fps);

  const hasFocus = p.focusAt > 0;
  const pf = hasFocus ? P(p.focusAt, 0.55) : 0; // 主角滑到中间
  const fadeOthers = hasFocus ? 1 - P(p.focusAt - 0.1, 0.35) : 1;
  const grow = p.growAt > 0 ? interpolate(P(p.growAt, 0.4), [0, 1], [1, p.growScale]) : 1;
  const shift = (50 - xs[0]) * pf; // 主角往中间挪的距离（%），线和标签一起跟着

  // 线：从左端画到「已出现的最右一个节点再往右一点」，全部出现后画到右端
  const shown = nodes.filter((_, i) => t >= ts[i]).length;
  const lineTarget = shown >= nodes.length ? p.lineTo : shown ? xs[shown - 1] + 6 : p.lineFrom;
  const lineIn = P(ts[0] - 0.25, 0.3);
  const lineEnd = p.lineFrom + (lineTarget - p.lineFrom) * lineIn;

  // 分档标签：同一档的连着几个节点只写一次，放在这一组的正中
  const tiers = [];
  nodes.forEach((n, i) => {
    const last = tiers[tiers.length - 1];
    if (last && last.tier === n.tier) last.to = i;
    else if (n.tier) tiers.push({tier: n.tier, tone: n.tone, from: i, to: i});
  });

  const y = p.y;
  const nodeEl = (n, i) => {
    const tone = TONE[n.tone];
    const a = P(ts[i], 0.28);
    if (a <= 0) return null;
    const isMain = i === 0;
    const op = isMain ? 1 : fadeOthers;
    const side = p.tile * tone.size * s;
    const x = isMain ? xs[0] + shift : xs[i];
    const ring = isMain ? P(ts[0] + 0.4, 0.2) : 0;
    const conn = P(ts[i], 0.15);
    return (
      <div key={i} style={{position: 'absolute', left: `${x}%`, top: `${y}%`, opacity: op}}>
        {/* 线上的圆点 */}
        <div
          style={{
            position: 'absolute',
            left: -9 * s,
            top: -9 * s,
            width: 18 * s,
            height: 18 * s,
            borderRadius: '50%',
            background: tone.dot,
            boxShadow: `0 0 0 ${5 * s}px ${tone.dot}22`,
            opacity: a,
          }}
        />
        {/* 垂下来的细连线 */}
        <div style={{position: 'absolute', left: -1 * s, top: 9 * s, width: 2 * s, height: p.drop * s * conn, background: '#dadce0'}} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: (9 + p.drop) * s,
            transform: `translateX(-50%) scale(${(0.92 + 0.08 * a) * (isMain ? grow : 1)})`,
            transformOrigin: '50% 30%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            opacity: a,
            filter: a < 1 ? `blur(${(1 - a) * 8 * s}px)` : undefined,
          }}
        >
          <div
            style={{
              width: side,
              height: side,
              borderRadius: side * 0.22,
              background: '#fff',
              boxShadow: `0 ${4 * s}px ${18 * s}px rgba(32,33,36,0.1), 0 0 0 ${3 * s * ring}px #fff, 0 0 0 ${6 * s * ring}px #4285f4`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              fontFamily: FONTS.dinc,
              fontWeight: 700,
              fontSize: side * 0.34,
              color: '#5f6368',
            }}
          >
            {n.icon ? <Img src={src(n.icon, mediaBase)} style={{width: '86%', height: '86%', objectFit: 'contain'}} /> : n.name}
          </div>
          <div style={{marginTop: 18 * s * tone.size + 6 * s, fontFamily: FONTS.hei, fontWeight: isMain ? 700 : 600, fontSize: (isMain ? 56 : 40) * s, color: isMain ? '#202124' : '#5f6368', whiteSpace: 'nowrap'}}>
            {n.name}
          </div>
          {n.pill ? (
            <div
              style={{
                marginTop: 16 * s,
                padding: `${8 * s}px ${20 * s}px`,
                borderRadius: 999,
                background: tone.pillBg,
                color: tone.pillFg,
                fontFamily: FONTS.hei,
                fontWeight: 600,
                fontSize: (isMain ? 36 : 30) * s,
                whiteSpace: 'nowrap',
                opacity: P(ts[i] + 0.12, 0.25),
              }}
            >
              {n.pill}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{background: p.bg}}>
      {/* 主线：聚焦后缩成主角上方的一小段 */}
      <div
        style={{
          position: 'absolute',
          top: `${y}%`,
          height: 4 * s,
          marginTop: -2 * s,
          borderRadius: 2 * s,
          background: '#e3e5e8',
          left: `${interpolate(pf, [0, 1], [p.lineFrom, 50 - 9])}%`,
          width: `${Math.max(0, interpolate(pf, [0, 1], [lineEnd - p.lineFrom, 18]))}%`,
        }}
      />
      {tiers.map((g, k) => {
        const isMainTier = g.from === 0;
        const a = P(ts[g.from] - 0.1, 0.3) * (isMainTier ? 1 : fadeOthers);
        const cx = isMainTier ? xs[0] + shift : (xs[g.from] + xs[g.to]) / 2;
        return (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: `${cx}%`,
              top: `${y}%`,
              transform: `translate(-50%, ${-100 - 60}%)`,
              fontFamily: FONTS.hei,
              fontWeight: 700,
              fontSize: 32 * s,
              letterSpacing: '0.14em',
              color: TONE[g.tone].label,
              whiteSpace: 'nowrap',
              opacity: a,
            }}
          >
            {g.tier}
          </div>
        );
      })}
      {nodes.map(nodeEl)}
    </AbsoluteFill>
  );
};

export const techTimeline = {
  label: '梯度时间线',
  desc: '白底一条线画出来，分档标签 + 节点逐个垂下（图标方块 / 名字 / 彩色胶囊）；最后其余淡出、主角滑到中间放大（Tech 开场）',
  component: TechTimeline,
  duration: 5,
  defaults: {
    nodes: '第一名|media/icons/icon1.png|说明文字|✓ 推荐|green; 第二名|media/icons/icon2.png|说明文字|中等|blue; 第三名|media/icons/icon3.png|说明文字||gray; 第四名||说明文字||gray',
    xs: '21,51,73,90',
    nodeTimes: '0.3,0.75,1.2,1.5',
    focusAt: 3,
    growAt: 3.6,
    growScale: 1.3,
    y: 36,
    tile: 300,
    drop: 110,
    lineFrom: 6,
    lineTo: 95,
    bg: '#f6f7f9',
  },
  schema: [
    {key: 'nodes', label: '节点（名字|图标|分档|胶囊|green/blue/gray，; 分隔，第一个是主角）', type: 'textarea', group: '内容'},
    {key: 'xs', label: '各节点水平位置（%，逗号分隔）', type: 'text', group: '位置'},
    {key: 'y', label: '主线高度', type: 'number', min: 5, max: 80, step: 0.5, unit: '%', group: '位置'},
    {key: 'tile', label: '主角方块边长', type: 'number', min: 80, max: 400, step: 5, unit: 'px', group: '外观'},
    {key: 'drop', label: '连线长度', type: 'number', min: 20, max: 300, step: 5, unit: 'px', group: '外观'},
    {key: 'lineFrom', label: '线起点', type: 'number', min: 0, max: 50, step: 0.5, unit: '%', group: '位置'},
    {key: 'lineTo', label: '线终点', type: 'number', min: 50, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'bg', label: '底色', type: 'color', group: '外观'},
    {key: 'nodeTimes', label: '各节点出现时间（秒，逗号分隔）', type: 'text', group: '动画'},
    {key: 'focusAt', label: '其余淡出、主角滑到中间（0 = 不聚焦）', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'growAt', label: '主角放大（0 = 不放大）', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'growScale', label: '放大倍数', type: 'number', min: 1, max: 2, step: 0.05, group: '动画'},
  ],
};
