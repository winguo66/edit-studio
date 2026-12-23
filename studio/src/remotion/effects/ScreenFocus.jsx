import {AbsoluteFill, Easing, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {StarField} from '../StarField.jsx';
import {toFrames} from '../timeline.js';
import {assetSrc} from './media.js';
import {Redact} from './Redact.jsx';

// Tech 风格「推进」（参考 tech动效参考.mp4，30fps 逐帧量的）：
//   先给整个界面一眼（hold，0.5~0.8 秒），观众认出在哪个软件 / 窗口，上下露星空点阵底
//   然后 0.43s 快速推进到讲解要强调的那一块，二次方缓入缓出，按缩放比例匀速（像镜头推，不像拉伸）
//   金框默认不画（border: false）；需要时可以打开：从目标左边中点分两路沿边画一圈，画完停 borderHold 秒淡出
// target = 目标在源画面里的位置（0~1：x, y 是左上角，w, h 是宽高）
const ease = Easing.inOut(Easing.quad);

// 圆角矩形的两半路径：都从左边中点出发，一条走上边，一条走下边，在右边中点会合
const halves = (x, y, w, h, r) => {
  const m = y + h / 2;
  const top = `M ${x} ${m} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${m}`;
  const bottom = `M ${x} ${m} L ${x} ${y + h - r} Q ${x} ${y + h} ${x + r} ${y + h} L ${x + w - r} ${y + h} Q ${x + w} ${y + h} ${x + w} ${y + h - r} L ${x + w} ${m}`;
  return [top, bottom];
};

export const ScreenFocus = ({params: p, project, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const asset = project.assets[p.asset];
  if (!asset) return null;
  const sw = asset.width ?? 1920;
  const sh = asset.height ?? 1080;
  const t = frame / fps;

  // 起点：全景，屏幕中心放在画面 startY 处；终点：目标区域放进画面（留 pad 边距），中心放在 focusY 处
  const s0 = W / (sw * p.startW);
  const fitW = (W * (1 - 2 * p.pad)) / (p.w * sw);
  const fitH = (H * (1 - 2 * p.pad)) / (p.h * sh);
  const s1 = Math.min(fitW, fitH) * p.zoomBoost;
  const k = ease(interpolate(t, [p.hold, p.hold + p.zoomDur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const s = s0 * Math.pow(s1 / s0, k); // 缩放按比例插值
  // 以「固定点」缩放：找一个源画面上的点，它在起点和终点画面里的屏幕位置相同，镜头就绕着它推（参考就是这样，像真的推镜头）
  const c0 = {x: sw / 2, y: sh / 2};
  const c1 = {x: (p.x + p.w / 2) * sw, y: (p.y + p.h / 2) * sh};
  const o0 = {x: W / 2, y: (H * p.startY) / 100};
  const o1 = {x: W / 2, y: (H * p.focusY) / 100};
  let left;
  let top;
  if (Math.abs(s1 - s0) < 1e-6) {
    left = o0.x - c0.x * s + (o1.x - c1.x * s - (o0.x - c0.x * s)) * k;
    top = o0.y - c0.y * s + (o1.y - c1.y * s - (o0.y - c0.y * s)) * k;
  } else {
    const fx = (c0.x * s0 - c1.x * s1 + o1.x - o0.x) / (s0 - s1);
    const fy = (c0.y * s0 - c1.y * s1 + o1.y - o0.y) / (s0 - s1);
    const Fx = (fx - c0.x) * s0 + o0.x; // 固定点在屏幕上的位置
    const Fy = (fy - c0.y) * s0 + o0.y;
    left = Fx - fx * s;
    top = Fy - fy * s;
  }

  // 金框：跟着目标走（推进还没完全结束时就开始画）
  const bx = left + p.x * sw * s - p.borderGap;
  const by = top + p.y * sh * s - p.borderGap;
  const bw = p.w * sw * s + p.borderGap * 2;
  const bh = p.h * sh * s + p.borderGap * 2;
  const r = Math.min(p.radius, bw / 2, bh / 2);
  const b0 = p.hold + p.zoomDur * p.borderAt;
  const draw = interpolate(t, [b0, b0 + p.borderDur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  // 金框只强调那一下：画完停 borderHold 秒后淡出（画面滚走了 / 讲到下一件事就不该还框着）；borderHold < 0 = 一直留着
  const bEnd = b0 + p.borderDur + p.borderHold;
  const borderFade = p.borderHold < 0 ? 1 : interpolate(t, [bEnd, bEnd + 0.3], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const outF = Math.max(1, toFrames(p.exitDur, fps));
  const fade = interpolate(frame, [durationInFrames - outF, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const [pTop, pBottom] = halves(bx, by, bw, bh, r);
  const stroke = {
    fill: 'none',
    stroke: p.borderColor,
    strokeWidth: p.borderWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    pathLength: 1,
    strokeDasharray: 1,
    strokeDashoffset: 1 - draw,
  };

  return (
    <AbsoluteFill style={{opacity: fade}}>
      <StarField />
      <OffthreadVideo
        src={assetSrc(asset, mediaBase)}
        trimBefore={toFrames(p.from, fps)}
        trimAfter={toFrames(p.from, fps) + Math.ceil(durationInFrames * p.speed) + 1}
        playbackRate={p.speed}
        muted
        style={{position: 'absolute', left, top, width: sw * s, height: sh * s, borderRadius: p.screenRadius, boxShadow: '0 18px 60px rgba(0,0,0,0.6)'}}
      />
      <Redact asset={asset} t={p.from + t * p.speed} rect={{left, top, width: sw * s, height: sh * s}} />
      {p.border && draw > 0 && borderFade > 0 ? (
        <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible', opacity: borderFade, filter: `drop-shadow(0 0 ${p.glow}px ${p.borderColor}) drop-shadow(0 0 ${p.glow / 3}px ${p.borderColor})`}}>
          <path d={pTop} {...stroke} />
          <path d={pBottom} {...stroke} />
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};

export const screenFocus = {
  label: 'Tech 推进',
  desc: '参考 tech动效参考：先给整个界面 0.5~0.8 秒 → 0.43 秒快速推进到讲解要强调的位置（默认不加金框）',
  component: ScreenFocus,
  duration: 3.4,
  defaults: {
    asset: '',
    from: 0,
    speed: 1,
    x: 0.1,
    y: 0.2,
    w: 0.4,
    h: 0.6,
    startW: 1,
    startY: 45,
    focusY: 45,
    pad: 0.05,
    zoomBoost: 1,
    hold: 0.6,
    border: false,
    zoomDur: 0.43,
    borderAt: 0.6,
    borderDur: 0.55,
    borderHold: 1.4,
    borderColor: '#ffc93c',
    borderWidth: 7,
    borderGap: 6,
    radius: 22,
    glow: 14,
    screenRadius: 0,
    exitDur: 0,
  },
  schema: [
    {key: 'asset', label: '素材 id', type: 'text', group: '素材', hint: '横屏录屏'},
    {key: 'from', label: '素材起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '素材'},
    {key: 'speed', label: '播放速度', type: 'number', min: 0.25, max: 4, step: 0.05, group: '素材'},
    {key: 'x', label: '目标左边', type: 'number', min: 0, max: 1, step: 0.005, group: '目标区域', hint: '占源画面宽的比例'},
    {key: 'y', label: '目标上边', type: 'number', min: 0, max: 1, step: 0.005, group: '目标区域'},
    {key: 'w', label: '目标宽', type: 'number', min: 0.02, max: 1, step: 0.005, group: '目标区域'},
    {key: 'h', label: '目标高', type: 'number', min: 0.02, max: 1, step: 0.005, group: '目标区域'},
    {key: 'startW', label: '全景宽（源画面比例）', type: 'number', min: 0.3, max: 1.5, step: 0.01, group: '镜头', hint: '1 = 整个屏幕铺满竖屏宽'},
    {key: 'startY', label: '全景中心高度', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '镜头'},
    {key: 'focusY', label: '推进后中心高度', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '镜头'},
    {key: 'pad', label: '推进后边距', type: 'number', min: 0, max: 0.3, step: 0.005, group: '镜头'},
    {key: 'zoomBoost', label: '推进后再放大', type: 'number', min: 0.5, max: 3, step: 0.05, group: '镜头', hint: '>1 = 目标超出画面（只看局部）'},
    {key: 'hold', label: '全景停留', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'zoomDur', label: '推进时长', type: 'number', min: 0.1, max: 3, step: 0.01, unit: 's', group: '动画'},
    {key: 'borderAt', label: '描边开始（推进进度）', type: 'number', min: 0, max: 2, step: 0.05, group: '动画'},
    {key: 'borderHold', label: '金框停留（之后淡出）', type: 'number', min: -1, max: 10, step: 0.1, unit: 's', group: '动画', hint: '-1 = 一直留着'},
    {key: 'borderDur', label: '描边时长', type: 'number', min: 0.1, max: 3, step: 0.01, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画'},
    {key: 'border', label: '加金框', type: 'bool', group: '描边', hint: 'Tech 推进默认不加'},
    {key: 'borderColor', label: '描边颜色', type: 'color', group: '描边'},
    {key: 'borderWidth', label: '描边粗细', type: 'number', min: 1, max: 30, step: 0.5, unit: 'px', group: '描边'},
    {key: 'borderGap', label: '描边外扩', type: 'number', min: -20, max: 40, step: 1, unit: 'px', group: '描边'},
    {key: 'radius', label: '描边圆角', type: 'number', min: 0, max: 80, step: 1, unit: 'px', group: '描边'},
    {key: 'glow', label: '发光', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '描边'},
    {key: 'screenRadius', label: '屏幕圆角', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '镜头'},
  ],
};
