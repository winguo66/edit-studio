import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {SpeakerView} from './SpeakerView.jsx';

// 整页带轻微透视（右侧更近）；顶部花饰 + 金色标题 + 灰色英文；右侧价格刻度（USD 下拉框、整 500 加粗、黄色当前价标签）
// 金色折线从左往右画出（下方金色渐变填充）→ 红色箭头沿下跌方向画出；左下圆形主讲人小窗，字幕在小窗右侧

// 可复现的伪随机（同一个 seed 每帧画出来都一样）
const rand = (seed) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

// anchors："位置:价格" 用逗号隔开（位置 0~1），中间按 points 插值并叠加抖动
export const buildSeries = (anchors, points, jitter, seed) => {
  const a = String(anchors)
    .split(',')
    .map((s) => s.split(':').map(Number))
    .filter((v) => v.length === 2 && v.every(Number.isFinite))
    .sort((m, n) => m[0] - n[0]);
  if (a.length < 2) return [];
  const r = rand(seed);
  const out = [];
  let walk = 0;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    let k = 0;
    while (k < a.length - 2 && t > a[k + 1][0]) k++;
    const [t0, v0] = a[k];
    const [t1, v1] = a[k + 1];
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
    const base = v0 + (v1 - v0) * (0.5 - Math.cos(u * Math.PI) / 2);
    // 短周期毛刺 + 慢漂移，首尾两点不抖（终点要对上当前价标签）
    walk = walk * 0.55 + (r() - 0.5) * jitter;
    const spike = r() < 0.05 ? (r() - 0.3) * jitter * 3.5 : 0;
    const edge = Math.min(1, i / 3, (points - 1 - i) / 3);
    out.push(base + (walk + (r() - 0.5) * jitter * 0.6 + spike) * edge);
  }
  return out;
};

const fmt = (v, d) => v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

export const TrendChart = ({params: p, durationInFrames, project, mediaBase, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = frame / fps;

  // ---- 刻度 ----
  const ticks = [];
  for (let v = p.max; v >= p.min - 1e-6; v -= p.step) ticks.push(v);
  const top = H * p.axisTop;
  const bottom = H * p.axisBottom;
  const yOf = (v) => top + ((p.max - v) / (p.max - p.min)) * (bottom - top);

  // ---- 折线 ----
  const series = buildSeries(p.anchors, p.points, p.jitter, p.seed);
  const x0 = W * p.plotLeft;
  const x1 = W * p.plotRight;
  const pts = series.map((v, i) => [x0 + (i / (series.length - 1)) * (x1 - x0), yOf(v)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const fillBottom = H * p.fillBottom;
  const area = `${line}L${x1},${fillBottom}L${x0},${fillBottom}Z`;
  const draw = interpolate(t, [p.drawDelay, p.drawDelay + p.drawDur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const revealX = x0 - 4 + draw * (x1 - x0 + 8);
  const last = series[series.length - 1] ?? p.min;

  // ---- 红色箭头 ----
  const ar = progress(frame, p.arrowDelay * fps, p.arrowDur * fps);
  const ax0 = W * p.arrowFrom[0];
  const ay0 = H * p.arrowFrom[1];
  const ax1 = W * p.arrowTo[0];
  const ay1 = H * p.arrowTo[1];
  const ang = Math.atan2(ay1 - ay0, ax1 - ax0);
  const hx = ax0 + (ax1 - ax0) * ar;
  const hy = ay0 + (ay1 - ay0) * ar;
  const head = p.arrowWidth * 3.6;
  const wing = (k) => `${hx - head * Math.cos(ang + k * 0.42)},${hy - head * Math.sin(ang + k * 0.42)}`;

  const s = W / 1080; // 以 1080 宽为基准的字号缩放
  // 入场：花饰 + 标题先浮上来，英文副标题晚一点，价格刻度最后淡入（整页是硬切进来的，文字不硬切）
  const tIn = progress(frame, 0, 0.4 * fps);
  const subIn = progress(frame, 0.12 * fps, 0.4 * fps);
  const axisIn = progress(frame, 0.2 * fps, 0.45 * fps);
  const D = p.avatarSize;
  const avW = D * p.avatarZoom;
  const avH = (avW * H) / W;

  return (
    <AbsoluteFill style={{background: '#050505', overflow: 'hidden'}}>
      {/* 背景：主讲人画面虚化压暗 */}
      {p.bgVideo ? (
        <SpeakerView
          project={project}
          mediaBase={mediaBase}
          overlay={overlay}
          style={{inset: -60, filter: `blur(${p.bgBlur}px) brightness(${p.bgBrightness}) saturate(0.6)`}}
        />
      ) : null}
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0.6) 100%)'}} />

      {/* 透视页面：右侧更靠近镜头 */}
      <AbsoluteFill style={{perspective: W * 1.6}}>
        <AbsoluteFill
          style={{
            transform: `rotateY(${-p.tilt}deg) rotateZ(${-p.tilt * 0.12}deg) scale(${p.pageScale})`,
            transformOrigin: '50% 45%',
          }}
        >
          {/* 花饰 */}
          <svg
            width={340 * s}
            height={62 * s}
            viewBox="0 0 240 44"
            style={{opacity: tIn, position: 'absolute', left: W * p.titleX - 170 * s, top: H * p.titleY - 165 * s}}
          >
            <defs>
              <linearGradient id="tcOrn" x1="0" x2="1">
                <stop offset="0" stopColor="#b89656" stopOpacity="0" />
                <stop offset="0.5" stopColor="#ead29b" />
                <stop offset="1" stopColor="#b89656" stopOpacity="0" />
              </linearGradient>
            </defs>
            <g fill="none" stroke="url(#tcOrn)" strokeWidth="1.4">
              <path d="M6 34 H234" />
              <path d="M30 34 C60 30 88 30 104 26 M210 34 C180 30 152 30 136 26" />
              <path d="M104 26 C110 22 114 30 120 30 C126 30 130 22 136 26" />
            </g>
            <g fill="#e7cf98">
              <path d="M120 4 C123 12 127 16 128 22 C126 26 123 28 120 30 C117 28 114 26 112 22 C113 16 117 12 120 4Z" opacity="0.9" />
              <path d="M108 14 C112 18 114 22 114 26 C110 25 106 21 104 16Z" opacity="0.75" />
              <path d="M132 14 C128 18 126 22 126 26 C130 25 134 21 136 16Z" opacity="0.75" />
            </g>
          </svg>

          {/* 标题 */}
          <div
            style={{
              position: 'absolute',
              left: W * p.titleX,
              top: H * p.titleY,
              transform: `translate(-50%, -50%) translateY(${(1 - tIn) * 40 * s}px)`,
              opacity: tIn,
              textAlign: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            <div
              style={{
                fontFamily: FONTS[p.titleFont] ?? FONTS.hei,
                fontWeight: 600,
                fontSize: p.titleSize,
                letterSpacing: '0.08em',
                lineHeight: 1.1,
                transform: 'skewX(-6deg)',
                backgroundImage: 'linear-gradient(180deg, #fff3cf 0%, #f0d595 38%, #c9a253 62%, #f2dca2 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.6))',
              }}
            >
              {p.title}
            </div>
            <div
              style={{
                marginTop: 14 * s,
                fontFamily: FONTS.optima,
                fontWeight: 700,
                fontSize: 30 * s,
                letterSpacing: '0.16em',
                opacity: subIn,
                color: '#6d6a64',
              }}
            >
              {p.subtitle}
            </div>
          </div>

          {/* 折线 + 填充（从左往右画出） */}
          <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
            <defs>
              <linearGradient id="tcFill" x1="0" y1={yOf(p.max)} x2="0" y2={fillBottom} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#e3bd58" stopOpacity="0.75" />
                <stop offset="0.5" stopColor="#9c7430" stopOpacity="0.42" />
                <stop offset="1" stopColor="#5a4116" stopOpacity="0" />
              </linearGradient>
              <clipPath id="tcReveal">
                <rect x={-W} y={-H} width={revealX + W} height={H * 3} />
              </clipPath>
              <filter id="tcGlow" x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation={1.6 * s} result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g clipPath="url(#tcReveal)">
              <path d={area} fill="url(#tcFill)" />
              <path d={line} fill="none" stroke={p.lineColor} strokeWidth={p.lineWidth} strokeLinejoin="round" filter="url(#tcGlow)" />
            </g>
          </svg>

          {/* 右侧价格刻度 */}
          <div style={{position: 'absolute', left: W * p.axisX, top: 0, opacity: axisIn}}>
            <div
              style={{
                position: 'absolute',
                top: top - 52 * s,
                left: -6 * s,
                width: 140 * s,
                height: 40 * s,
                boxSizing: 'border-box',
                border: `${1.5 * s}px solid rgba(255,255,255,0.35)`,
                borderRadius: 7 * s,
                background: 'rgba(30,30,30,0.6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: `0 ${10 * s}px`,
                fontFamily: FONTS.hei,
                fontSize: 23 * s,
                color: '#f2f2f2',
              }}
            >
              <span>{p.unit}</span>
              <span style={{fontSize: 15 * s, opacity: 0.8}}>⌄</span>
            </div>
            {ticks.map((v) => {
              const major = Math.abs(v / p.majorEvery - Math.round(v / p.majorEvery)) < 1e-6;
              return (
                <div
                  key={v}
                  style={{
                    position: 'absolute',
                    top: yOf(v),
                    transform: 'translateY(-50%)',
                    fontFamily: FONTS.din,
                    fontSize: (major ? 23 : 21) * s,
                    fontWeight: major ? 700 : 400,
                    color: major ? '#ffffff' : 'rgba(235,235,235,0.78)',
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fmt(v, p.decimals)}
                </div>
              );
            })}
            {/* 当前价标签 */}
            <div
              style={{
                position: 'absolute',
                top: yOf(last),
                left: -10 * s,
                transform: 'translateY(-50%)',
                background: '#f6d23a',
                color: '#1d1a10',
                fontFamily: FONTS.din,
                fontSize: 22 * s,
                padding: `${3 * s}px ${8 * s}px`,
                borderRadius: 3 * s,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
              }}
            >
              {fmt(last, p.decimals)}
            </div>
            {/* 设置小图标 */}
            <svg width={26 * s} height={26 * s} viewBox="0 0 26 26" style={{position: 'absolute', top: bottom + 52 * s, left: 44 * s}}>
              <path d="M13 2 L22.5 7.5 V18.5 L13 24 L3.5 18.5 V7.5 Z" fill="none" stroke="#cfcfcf" strokeWidth="1.8" />
              <circle cx="13" cy="13" r="3.6" fill="none" stroke="#cfcfcf" strokeWidth="1.8" />
            </svg>
          </div>

          {/* 底部时间刻度 */}
          {String(p.xLabels)
            .split(',')
            .map((label, i, arr) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: x0 + ((i + 0.02) / Math.max(1, arr.length - 1)) * (x1 - x0) * 0.92,
                  top: H * p.xLabelY + i * 6 * s,
                  fontFamily: FONTS.hei,
                  fontSize: 20 * s,
                  color: 'rgba(225,225,225,0.8)',
                  whiteSpace: 'nowrap',
                }}
              >
                {label.trim()}
              </div>
            ))}

          {/* 红色下跌箭头 */}
          {p.arrow && ar > 0 ? (
            <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
              <g
                stroke={p.arrowColor}
                strokeWidth={p.arrowWidth}
                strokeLinecap="round"
                fill="none"
                filter="drop-shadow(0 0 3px rgba(0,0,0,0.5))"
              >
                <path d={`M${ax0},${ay0} L${hx},${hy}`} />
                {ar > 0.25 ? <path d={`M${wing(1)} L${hx},${hy} L${wing(-1)} Z`} fill={p.arrowColor} strokeLinejoin="round" /> : null}
              </g>
            </svg>
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* 左下圆形主讲人小窗 */}
      {p.avatar ? (
        <div
          style={{
            position: 'absolute',
            left: W * p.avatarX - D / 2,
            top: H * p.avatarY - D / 2,
            width: D,
            height: D,
            borderRadius: '50%',
            overflow: 'hidden',
            border: `${5 * s}px solid #f4f1ea`,
            boxShadow: '0 6px 24px rgba(0,0,0,0.55)',
            background: '#000',
          }}
        >
          <div
            style={{
              position: 'absolute',
              width: avW,
              height: avH,
              left: D / 2 - (p.avatarFocusX / 100) * avW,
              top: D / 2 - (p.avatarFocusY / 100) * avH,
            }}
          >
            <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} style={{inset: 0, width: '100%', height: '100%'}} />
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const trendChart = {
  label: '行情走势图',
  desc: '参考 财经图表 1:42 黄金价格走势：暗底全屏行情图，金色折线从左往右画出 + 红色箭头 + 圆形主讲人小窗',
  component: TrendChart,
  duration: 5,
  defaults: {
    title: '黄金价格走势',
    subtitle: 'Gold Price',
    titleFont: 'hei',
    titleSize: 92,
    titleX: 0.44,
    titleY: 0.15,
    unit: 'USD',
    min: 3800,
    max: 5600,
    step: 100,
    majorEvery: 500,
    decimals: 3,
    anchors:
      '0:4380,0.04:4520,0.1:5460,0.12:4620,0.16:4980,0.2:4860,0.26:5320,0.31:5180,0.33:4560,0.38:4720,0.45:4820,0.5:4600,0.55:4700,0.62:4520,0.66:4560,0.7:4210,0.76:4080,0.8:4180,0.86:4040,0.92:4140,0.96:4060,1:4094.977',
    points: 420,
    jitter: 60,
    seed: 7,
    xLabels: '2026,4月,5月,6月,7月',
    xLabelY: 0.715,
    plotLeft: -0.01,
    plotRight: 0.86,
    fillBottom: 0.72,
    axisX: 0.875,
    axisTop: 0.15,
    axisBottom: 0.715,
    lineColor: '#ffe066',
    lineWidth: 2.1,
    tilt: 9,
    pageScale: 0.98,
    drawDelay: 0,
    drawDur: 2,
    arrow: true,
    arrowColor: '#e5322d',
    arrowWidth: 7,
    arrowFrom: [0.43, 0.34],
    arrowTo: [0.74, 0.5],
    arrowDelay: 2.15,
    arrowDur: 0.45,
    avatar: true,
    avatarX: 0.225,
    avatarY: 0.63,
    avatarSize: 300,
    avatarZoom: 1.6,
    avatarFocusX: 50,
    avatarFocusY: 30,
    bgVideo: true,
    bgBlur: 22,
    bgBrightness: 0.5,
  },
  schema: [
    {key: 'title', label: '标题', type: 'text', group: '内容'},
    {key: 'subtitle', label: '英文副标题', type: 'text', group: '内容'},
    {key: 'unit', label: '单位', type: 'text', group: '内容'},
    {key: 'anchors', label: '走势关键点', type: 'textarea', group: '数据', hint: '位置(0~1):价格，逗号隔开；最后一个点 = 当前价标签'},
    {key: 'min', label: '刻度最低', type: 'number', min: 0, max: 100000, step: 1, group: '数据'},
    {key: 'max', label: '刻度最高', type: 'number', min: 0, max: 100000, step: 1, group: '数据'},
    {key: 'step', label: '刻度间隔', type: 'number', min: 1, max: 10000, step: 1, group: '数据'},
    {key: 'majorEvery', label: '加粗间隔', type: 'number', min: 1, max: 10000, step: 1, group: '数据'},
    {key: 'decimals', label: '小数位数', type: 'number', min: 0, max: 4, step: 1, group: '数据'},
    {key: 'points', label: '点数', type: 'number', min: 20, max: 800, step: 1, group: '数据'},
    {key: 'jitter', label: '波动', type: 'number', min: 0, max: 500, step: 1, group: '数据'},
    {key: 'seed', label: '随机种子', type: 'number', min: 1, max: 9999, step: 1, group: '数据'},
    {key: 'xLabels', label: '时间刻度', type: 'text', group: '数据', hint: '逗号隔开'},
    {key: 'lineColor', label: '折线颜色', type: 'color', group: '外观'},
    {key: 'lineWidth', label: '折线粗细', type: 'number', min: 1, max: 10, step: 0.1, unit: 'px', group: '外观'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 160, step: 1, unit: 'px', group: '外观'},
    {key: 'tilt', label: '透视角度', type: 'number', min: 0, max: 30, step: 0.5, unit: '°', group: '外观'},
    {key: 'bgVideo', label: '背景用虚化主讲人画面', type: 'bool', group: '外观'},
    {key: 'bgBrightness', label: '背景亮度', type: 'number', min: 0, max: 1, step: 0.01, group: '外观'},
    {key: 'drawDur', label: '折线画出时长', type: 'number', min: 0, max: 6, step: 0.05, unit: 's', group: '动画'},
    {key: 'arrow', label: '红色箭头', type: 'bool', group: '动画'},
    {key: 'arrowDelay', label: '箭头开始', type: 'number', min: 0, max: 8, step: 0.05, unit: 's', group: '动画'},
    {key: 'arrowDur', label: '箭头画出时长', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'avatar', label: '主讲人小窗', type: 'bool', group: '小窗'},
    {key: 'avatarSize', label: '小窗直径', type: 'number', min: 100, max: 600, step: 1, unit: 'px', group: '小窗'},
    {key: 'avatarZoom', label: '小窗放大', type: 'number', min: 1, max: 6, step: 0.05, group: '小窗'},
    {key: 'avatarFocusX', label: '取景中心 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小窗'},
    {key: 'avatarFocusY', label: '取景中心 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '小窗'},
  ],
};
