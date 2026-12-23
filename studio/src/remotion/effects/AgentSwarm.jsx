import {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';

// agent 群光标：叠在剪映窗口录屏上，再全屏播放用手机翻拍
// （光标带 {类型}编号 标签、从素材面板拉线到时间线、片段发光选中框）；按原理重做，不照搬对方画面。
// 坐标一律是画面 %（0~100），按剪映窗口录屏量：src = 素材面板 / 工具栏区域（取素材的起点），tl = 时间线轨道区域。
// events 为空时按 seed 自动排；正式用时由差分脚本写 events：{t(秒,相对动效开始), kind: fetch|click|box, x, y, w, h, x2, y2, sx, sy, tag}
// 一切按当前帧纯函数算（Remotion 逐帧渲染，不能有累积状态）。

const PALETTE = {
  video: '#2dd4bf', caption: '#a3e635', sticker: '#f472b6', sfx: '#fbbf24', beat: '#38bdf8',
  effect: '#c084fc', transition: '#fb923c', filter: '#f87171', text: '#facc15', audio: '#60a5fa',
};
const DEFAULT_TAGS = 'video,caption,sticker,sfx,beat,effect,transition,filter';

const rng = (seed) => {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eo = (t) => 1 - Math.pow(1 - t, 3);
const bez = (a, c, b, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
const arcCtrl = (a, b, r, lift) => [(a[0] + b[0]) / 2 + (r() - 0.5) * lift, Math.min(a[1], b[1]) - lift * (0.3 + r() * 0.5)];

function autoEvents(p, dur, r) {
  const {src, tl} = p;
  const tracks = Math.max(1, p.tracks);
  const rowH = tl.h / tracks;
  const out = [];
  for (let i = 0; i < p.count; i++) {
    const u = (i + r()) / p.count;
    const t = dur * (0.06 + 0.9 * Math.pow(u, p.ramp));
    const front = tl.x + tl.w * (0.12 + 0.8 * (t / dur));
    const k = Math.floor(r() * tracks);
    const x = clamp(front - r() * tl.w * 0.28, tl.x + 1, tl.x + tl.w - 4);
    const y = tl.y + rowH * (k + 0.5);
    const q = r();
    if (q < p.boxRatio) {
      const span = 1 + Math.floor(r() * 2);
      const k0 = Math.min(k, tracks - span);
      out.push({t, kind: 'box', x: x - tl.w * 0.04, y: tl.y + rowH * k0 + rowH * 0.05, x2: x + tl.w * (0.06 + r() * 0.1), y2: tl.y + rowH * (k0 + span + 1) - rowH * 0.05});
    } else if (q < p.boxRatio + p.fetchRatio) {
      out.push({t, kind: 'fetch', x, y, w: tl.w * (0.02 + r() * 0.06), h: rowH * 0.72, sx: src.x + r() * src.w, sy: src.y + r() * src.h});
    } else {
      out.push({t, kind: 'click', x, y, w: tl.w * (0.015 + r() * 0.04), h: rowH * 0.72});
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

// 把事件分给各个 agent，排成每个 agent 的动作段 + 画面标记（线 / 发光框 / 框选 / 涟漪）
function plan(p, W, H, dur) {
  const r = rng(p.seed);
  const px = (x, y) => [(x / 100) * W, (y / 100) * H];
  const tags = String(p.tags || DEFAULT_TAGS).split(',').map((s) => s.trim()).filter(Boolean);
  const n = Math.max(1, Math.round(p.agents));
  const agents = Array.from({length: n}, (_, i) => {
    const tag = tags[i % tags.length];
    const edge = r();
    const start = edge < 0.5 ? [W * (0.2 + r() * 0.7), H + 40] : [W + 40, H * (0.5 + r() * 0.5)];
    return {i, tag, color: PALETTE[tag] || '#ffffff', base: 1 + Math.floor(r() * 40), free: 0, pos: start, segs: [], taskStarts: [], phase: r() * 6.28};
  });
  const events = (p.events && p.events.length ? p.events : autoEvents(p, dur, r)).map((e) => ({...e}));
  const marks = [];
  const lift = H * 0.18;
  for (const e of events) {
    const kind = e.kind || 'click';
    const lead = kind === 'fetch' ? 0.95 : kind === 'box' ? 0.75 : 0.4;
    const ts = e.t - lead;
    let pool = e.tag ? agents.filter((a) => a.tag === e.tag) : agents;
    if (!pool.length) pool = agents;
    const idle = pool.filter((a) => a.free <= ts);
    const a = (idle.length ? idle : pool).reduce((m, x) => (x.free < m.free ? x : m));
    const tgt = px(e.x, e.y);
    const flyTo = kind === 'fetch' ? px(e.sx, e.sy) : kind === 'box' ? px(e.x, e.y) : tgt;
    const flyEnd = kind === 'fetch' ? e.t - 0.5 : kind === 'box' ? e.t - 0.6 : e.t - 0.04;
    const flyStart = Math.min(Math.max(a.free, flyEnd - 0.6), flyEnd - 0.12);
    a.segs.push({k: 'fly', t0: flyStart, t1: flyEnd, a: a.pos, b: flyTo, c: arcCtrl(a.pos, flyTo, r, lift)});
    a.taskStarts.push(flyStart);
    const color = a.color;
    const w = ((e.w || 3) / 100) * W, h = ((e.h || 4) / 100) * H;
    if (kind === 'fetch') {
      a.segs.push({k: 'hold', t0: flyEnd, t1: e.t - 0.42, p: flyTo, press: true});
      a.segs.push({k: 'carry', t0: e.t - 0.42, t1: e.t, a: flyTo, b: tgt, c: arcCtrl(flyTo, tgt, r, lift * 0.6), press: true});
      a.segs.push({k: 'hold', t0: e.t, t1: e.t + 0.16, p: tgt, click: e.t});
      marks.push({k: 'line', agent: a.i, color, src: flyTo, tgt, tGrab: e.t - 0.42, tDrop: e.t});
      marks.push({k: 'glow', color, x: tgt[0] - w / 2, y: tgt[1] - h / 2, w, h, t: e.t});
      a.pos = tgt; a.free = e.t + 0.16;
    } else if (kind === 'box') {
      const b2 = px(e.x2, e.y2);
      a.segs.push({k: 'hold', t0: flyEnd, t1: flyEnd + 0.1, p: flyTo, press: true});
      a.segs.push({k: 'drag', t0: flyEnd + 0.1, t1: e.t, a: flyTo, b: b2, press: true});
      a.segs.push({k: 'hold', t0: e.t, t1: e.t + 0.2, p: b2});
      marks.push({k: 'box', agent: a.i, color, a: flyTo, b: b2, t0: flyEnd + 0.1, t1: e.t});
      marks.push({k: 'glow', color, x: Math.min(flyTo[0], b2[0]), y: Math.min(flyTo[1], b2[1]), w: Math.abs(b2[0] - flyTo[0]), h: Math.abs(b2[1] - flyTo[1]), t: e.t, soft: true});
      a.pos = b2; a.free = e.t + 0.2;
    } else {
      a.segs.push({k: 'hold', t0: e.t - 0.04, t1: e.t + 0.18, p: tgt, click: e.t});
      marks.push({k: 'ring', color, p: tgt, t: e.t});
      marks.push({k: 'glow', color, x: tgt[0] - w / 2, y: tgt[1] - h / 2, w, h, t: e.t});
      a.pos = tgt; a.free = e.t + 0.18;
    }
  }
  for (const a of agents) a.segs.sort((x, y) => x.t0 - y.t0);
  return {agents, marks};
}

// agent 在 t 秒的位置和按压状态；第一段动作之前不出现
function stateAt(a, t, unit) {
  const segs = a.segs;
  if (!segs.length || t < segs[0].t0) return null;
  let s = segs[0];
  for (const x of segs) { if (x.t0 <= t) s = x; else break; }
  const drift = (pos) => [pos[0] + Math.sin(t * 1.7 + a.phase) * 5 * unit, pos[1] + Math.cos(t * 1.3 + a.phase) * 4 * unit];
  let pos, press = false, scale = 1;
  if (t > s.t1) {
    const end = s.k === 'hold' ? s.p : s.b;
    pos = drift(end);
  } else {
    const q = clamp((t - s.t0) / Math.max(1e-3, s.t1 - s.t0));
    if (s.k === 'fly') pos = bez(s.a, s.c, s.b, ease(q));
    else if (s.k === 'carry') pos = bez(s.a, s.c, s.b, ease(q));
    else if (s.k === 'drag') { const e = ease(q); pos = [lerp(s.a[0], s.b[0], e) + Math.sin(q * 9) * 2 * unit, lerp(s.a[1], s.b[1], e)]; }
    else pos = s.p;
    press = !!s.press;
  }
  if (press) scale = 0.86;
  if (s.click != null) { const d = t - s.click; if (d >= -0.04 && d < 0.18) scale = d < 0.05 ? 0.82 : lerp(0.82, 1, clamp((d - 0.05) / 0.13)); }
  const n = a.taskStarts.filter((x) => x <= t).length;
  return {pos, scale, label: `{${a.tag}}${String(a.base + Math.max(0, n - 1)).padStart(2, '0')}`};
}

const ARROW = 'M0 0 L0 17 L4.5 13 L7.5 20 L10.5 18.6 L7.6 12 L13 12 Z';

const Cursor = ({x, y, color, s, opacity = 1, white}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
    <path d={ARROW} fill={white ? '#ffffff' : color} stroke="#ffffff" strokeWidth={1.6} strokeLinejoin="round" filter={white ? undefined : 'url(#asShadow)'} />
  </g>
);

export const AgentSwarm = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const dur = durationInFrames / fps;
  const t = frame / fps;
  const unit = W / 1920;
  const cs = unit * p.cursorScale;
  const {agents, marks} = useMemo(() => plan(p, W, H, dur), [p, W, H, dur]);
  const states = agents.map((a) => stateAt(a, t, unit));
  const fadeOut = clamp((dur - t) / 0.3);

  return (
    <AbsoluteFill style={{pointerEvents: 'none', opacity: fadeOut}}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
        <defs>
          <filter id="asGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={5 * unit} result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="asShadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodOpacity="0.45" />
          </filter>
        </defs>

        {p.lines && marks.filter((m) => m.k === 'line' && t >= m.tGrab && t <= m.tDrop + p.linger).map((m, i) => {
          const st = states[m.agent];
          const end = t < m.tDrop && st ? st.pos : m.tgt;
          const op = t <= m.tDrop ? 0.95 : 0.95 * (1 - (t - m.tDrop) / p.linger);
          return (
            <g key={`l${i}`} opacity={op} filter="url(#asGlow)">
              <line x1={m.src[0]} y1={m.src[1]} x2={end[0]} y2={end[1]} stroke={m.color} strokeWidth={2.6 * unit} strokeLinecap="round" />
              <circle cx={m.src[0]} cy={m.src[1]} r={4 * unit} fill={m.color} />
            </g>
          );
        })}

        {marks.filter((m) => m.k === 'box' && t >= m.t0 && t <= m.t1 + 0.35).map((m, i) => {
          const st = states[m.agent];
          const b = t < m.t1 && st ? st.pos : m.b;
          const op = t <= m.t1 ? 1 : 1 - (t - m.t1) / 0.35;
          const x = Math.min(m.a[0], b[0]), y = Math.min(m.a[1], b[1]);
          return <rect key={`b${i}`} x={x} y={y} width={Math.abs(b[0] - m.a[0])} height={Math.abs(b[1] - m.a[1])} fill={m.color} fillOpacity={0.14 * op} stroke={m.color} strokeOpacity={op} strokeWidth={2 * unit} strokeDasharray={`${8 * unit} ${6 * unit}`} />;
        })}

        {p.glow && marks.filter((m) => m.k === 'glow' && t >= m.t && t <= m.t + p.glowLife).map((m, i) => {
          const d = t - m.t;
          const s = d < 0.12 ? lerp(1.18, 1, eo(d / 0.12)) : 1;
          const op = d < p.glowLife * 0.55 ? 1 : 1 - (d - p.glowLife * 0.55) / (p.glowLife * 0.45);
          const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
          return (
            <g key={`g${i}`} opacity={op} transform={`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`} filter="url(#asGlow)">
              <rect x={m.x} y={m.y} width={m.w} height={m.h} rx={5 * unit} fill={m.soft ? '#ffffff' : m.color} fillOpacity={m.soft ? 0.06 : 0.22} stroke={m.soft ? '#ffffff' : m.color} strokeWidth={(m.soft ? 2 : 2.6) * unit} />
            </g>
          );
        })}

        {marks.filter((m) => m.k === 'ring' && t >= m.t && t <= m.t + 0.45).map((m, i) => {
          const d = (t - m.t) / 0.45;
          return <circle key={`r${i}`} cx={m.p[0]} cy={m.p[1]} r={(8 + d * 34) * unit} fill="none" stroke={m.color} strokeWidth={3 * unit} opacity={1 - d} />;
        })}

        {agents.map((a, i) => {
          const st = states[i];
          if (!st) return null;
          const carrying = a.segs.some((s) => s.k === 'carry' && t >= s.t0 && t <= s.t1);
          // 拖尾 = 最近几帧走过的路径画成一条渐隐的细线（逐帧画箭头残影在快速飞行时会散成一串灰箭头）
          const trail = [];
          if (p.trail) {
            const N = p.trailLen * 2;
            let prev = null;
            for (let k = N; k >= 0; k--) {
              const sp = k === 0 ? st : stateAt(a, t - k * (0.5 / fps), unit);
              if (sp && prev) {
                const f = 1 - k / N;
                trail.push(<line key={`t${k}`} x1={prev[0]} y1={prev[1]} x2={sp.pos[0]} y2={sp.pos[1]} stroke="#ffffff" strokeOpacity={0.55 * f} strokeWidth={(1 + 4 * f) * unit} strokeLinecap="round" />);
              }
              prev = sp ? sp.pos : null;
            }
          }
          const [x, y] = st.pos;
          const fs = 13 * unit * p.labelScale;
          const lw = st.label.length * fs * 0.62 + fs * 0.9;
          return (
            <g key={`a${i}`}>
              {trail}
              {carrying && <rect x={x - 40 * cs} y={y + 6 * cs} width={46 * cs} height={26 * cs} rx={4 * cs} fill={a.color} fillOpacity={0.35} stroke={a.color} strokeWidth={1.5 * unit} />}
              <Cursor x={x} y={y} color={a.color} s={cs * st.scale} />
              {p.labels && (
                <g transform={`translate(${x + 15 * cs} ${y + 19 * cs})`}>
                  <rect width={lw} height={fs * 1.55} rx={fs * 0.3} fill={a.color} />
                  <text x={fs * 0.45} y={fs * 1.12} fontSize={fs} fontFamily="'SF Mono', Menlo, 'JetBrains Mono', monospace" fontWeight={600} fill="#111">{st.label}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

export const agentSwarm = {
  label: 'agent 群光标',
  desc: '一群带 {类型}编号 标签的彩色光标在剪映时间线上取素材、点击、框选，片段发光；叠在剪映窗口录屏上，全屏播放再翻拍',
  component: AgentSwarm,
  duration: 6,
  defaults: {
    agents: 8, count: 60, ramp: 0.75, seed: 7,
    fetchRatio: 0.45, boxRatio: 0.15,
    src: {x: 2, y: 5, w: 30, h: 34}, tl: {x: 13, y: 71, w: 76, h: 22}, tracks: 4,
    tags: DEFAULT_TAGS, events: [],
    cursorScale: 1.6, labelScale: 1, labels: true, lines: true, linger: 0.7, glow: true, glowLife: 0.9, trail: true, trailLen: 4,
  },
  schema: [
    {key: 'agents', label: 'agent 数量', type: 'number', min: 1, max: 16, step: 1, group: '节奏'},
    {key: 'count', label: '动作总数（自动排时）', type: 'number', min: 5, max: 200, step: 1, group: '节奏'},
    {key: 'ramp', label: '越到后面越密（<1）', type: 'number', min: 0.3, max: 1.5, step: 0.05, group: '节奏'},
    {key: 'seed', label: '随机种子', type: 'number', min: 1, max: 999, step: 1, group: '节奏'},
    {key: 'fetchRatio', label: '取素材比例', type: 'number', min: 0, max: 1, step: 0.05, group: '节奏'},
    {key: 'boxRatio', label: '框选比例', type: 'number', min: 0, max: 1, step: 0.05, group: '节奏'},
    {key: 'tracks', label: '时间线轨道数', type: 'number', min: 1, max: 12, step: 1, group: '区域'},
    {key: 'tags', label: '标签（逗号分隔）', type: 'text', group: '外观'},
    {key: 'cursorScale', label: '光标大小', type: 'number', min: 0.5, max: 4, step: 0.1, group: '外观'},
    {key: 'labelScale', label: '标签大小', type: 'number', min: 0.5, max: 3, step: 0.1, group: '外观'},
    {key: 'labels', label: '显示标签', type: 'bool', group: '外观'},
    {key: 'lines', label: '取素材连线', type: 'bool', group: '外观'},
    {key: 'linger', label: '连线停留', type: 'number', min: 0, max: 3, step: 0.1, unit: 's', group: '外观'},
    {key: 'glow', label: '片段发光框', type: 'bool', group: '外观'},
    {key: 'glowLife', label: '发光时长', type: 'number', min: 0.2, max: 3, step: 0.1, unit: 's', group: '外观'},
    {key: 'trail', label: '拖尾', type: 'bool', group: '外观'},
    {key: 'trailLen', label: '拖尾长度', type: 'number', min: 1, max: 12, step: 1, group: '外观'},
  ],
};
