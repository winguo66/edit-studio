import {AbsoluteFill, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {toFrames} from '../timeline.js';
import {assetSrc} from './media.js';
import {StarField} from '../StarField.jsx';

// 「AI剪辑」「原始素材」两个白色粗体标签 + 手绘卷圈箭头从「原始素材」指向「AI剪辑」，字幕在两窗下方。
// 坐标按参考 720×1280 量的，统一用 viewBox 0 0 720 1280 / 百分比换算到成片尺寸。
// 几组对比首尾相接放：只有第一组 intro > 0（标签浮起、箭头画出来），后面几组 intro = 0 直接接上，看起来是同一个画面换了内容
const R = (x, y, w, h) => ({left: `${(x / 720) * 100}%`, top: `${(y / 1280) * 100}%`, width: `${(w / 720) * 100}%`, height: `${(h / 1280) * 100}%`});
const ARROW = 'M 492 317 C 470 311, 452 296, 457 282 C 462 263, 489 250, 502 263 C 513 279, 496 293, 478 289 C 456 285, 441 270, 432 250 C 421 224, 417 196, 400 179 C 386 166, 368 165, 348 168';
const HEAD = 'M 364 155 L 347 168 L 361 184';

const Panel = ({asset, from, speed, durationInFrames, rect, radius, mediaBase, pop = 0, flash = 0, sweep = -1}) => {
  const {fps} = useVideoConfig();
  if (!asset) return <div style={{position: 'absolute', ...rect, borderRadius: radius, background: '#222'}} />;
  return (
    <div style={{position: 'absolute', ...rect, borderRadius: radius, overflow: 'hidden', background: '#111', boxShadow: '0 10px 36px rgba(0,0,0,0.55)', transform: `scale(${1 + pop})`}}>
      <OffthreadVideo
        src={assetSrc(asset, mediaBase)}
        trimBefore={toFrames(from, fps)}
        trimAfter={toFrames(from, fps) + Math.ceil(durationInFrames * speed) + 1}
        playbackRate={speed}
        muted
        style={{width: '100%', height: '100%', objectFit: 'cover'}}
        pauseWhenBuffering
      />
      {flash > 0 ? <div style={{position: 'absolute', inset: 0, background: '#fff', opacity: flash}} /> : null}
      {sweep >= 0 && sweep <= 1 ? (
        <div
          style={{
            position: 'absolute',
            top: '-20%',
            bottom: '-20%',
            width: '38%',
            left: `${-45 + sweep * 150}%`,
            background: 'linear-gradient(100deg, transparent 0%, rgba(255,240,200,0.0) 20%, rgba(255,240,200,0.55) 50%, rgba(255,240,200,0) 80%, transparent 100%)',
            transform: 'skewX(-18deg)',
            mixBlendMode: 'screen',
          }}
        />
      ) : null}
    </div>
  );
};

export const CompareSplit = ({params: p, project, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const k = width / 720;
  const intro = p.intro * fps;
  const pA = intro > 0 ? progress(frame, 0, intro * 0.6) : 1;
  const pB = intro > 0 ? progress(frame, intro * 0.25, intro * 0.6) : 1;
  const draw = intro > 0 ? interpolate(frame, [intro * 0.3, intro], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
  const head = intro > 0 ? progress(frame, intro * 0.9, intro * 0.25) : 1;
  // 开场一拳：整个画面从 punch 倍冲回 1，带一下闪白（只在第一组）
  const punchK = intro > 0 && p.punch > 0 ? interpolate(frame, [0, 0.35 * fps], [1, 0], {extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 3)}) : 0;
  const whole = 1 + p.punch * punchK;
  const wholeFlash = intro > 0 ? 0.55 * punchK * punchK : 0;
  // 换组：左大窗弹一下 + 闪白 + 一道斜光扫过（第一组在开场冲击之后扫）
  const popK = interpolate(frame, [0, 0.25 * fps], [1, 0], {extrapolateRight: 'clamp'});
  const pop = p.accent ? (intro > 0 ? 0 : 0.05 * popK * popK) : 0;
  const flash = p.accent && intro <= 0 ? 0.35 * popK * popK : 0;
  const sweepStart = intro > 0 ? 0.35 : 0.05;
  const sweep = p.accent ? interpolate(frame, [sweepStart * fps, (sweepStart + 0.55) * fps], [0, 1], {extrapolateLeft: 'extend', extrapolateRight: 'extend'}) : -1;
  const label = (text, cx, cy, size, pr) => (
    <div
      style={{
        position: 'absolute',
        left: `${(cx / 720) * 100}%`,
        top: `${(cy / 1280) * 100}%`,
        transform: `translate(-50%, -50%) translateY(${(1 - pr) * 24 * k}px)`,
        opacity: pr,
        fontFamily: FONTS.shuhei,
        fontWeight: 700,
        fontSize: size * k,
        color: '#fff',
        whiteSpace: 'nowrap',
        letterSpacing: '0.02em',
      }}
    >
      {text}
    </div>
  );
  return (
    <AbsoluteFill style={{backgroundColor: '#050505', transform: `scale(${whole})`}}>
      {/* 底比画面大一圈，边上不透出下面的画面 */}
      <div style={{position: 'absolute', inset: '-3%', background: '#050505'}} />
      {/* 方点阵（参考里是 27.3px 间距的灰色方点）：会浮动、会呼吸、少数点闪一下 */}
      <StarField shape="square" gap={41} size={3.45} offsetX={-7} offsetY={6} color="255,255,255" baseOpacity={0.18} twinkle={0.08} twinkleBright={0.25} float={3} glow={false} bg="#050505" />
      {/* 参考里四周还有一圈若有若无的旧胶片虚线边：在竖屏里看着像底没铺满，去掉了 */}
      <Panel asset={project.assets[p.leftAsset]} from={p.leftFrom} speed={p.speed} durationInFrames={durationInFrames} rect={R(35, 232, 362, 643)} radius={p.radius * (width / 1080)} mediaBase={mediaBase} pop={pop} flash={flash} sweep={sweep} />
      <Panel asset={project.assets[p.rightAsset]} from={p.rightFrom} speed={p.speed} durationInFrames={durationInFrames} rect={R(425, 411, 261, 464)} radius={p.radius * 0.8 * (width / 1080)} mediaBase={mediaBase} />
      {label(p.labelA, 218, 176, 48, pA)}
      {label(p.labelB, 552, 358, 56, pB)}
      <svg viewBox="0 0 720 1280" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}>
        <path d={ARROW} pathLength="1" fill="none" stroke="#f7f4ec" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={1 - draw} />
        <path d={HEAD} fill="none" stroke="#f7f4ec" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity={head} />
      </svg>
      {wholeFlash > 0.01 ? <AbsoluteFill style={{background: '#fff', opacity: wholeFlash}} /> : null}
    </AbsoluteFill>
  );
};

export const compareSplit = {
  label: 'AI剪辑对比',
  desc: '参考「用AI自动剪视频」开头：左大窗 AI 剪辑成片 / 右小窗原始素材 + 手绘箭头，几组首尾相接',
  component: CompareSplit,
  duration: 2,
  defaults: {
    leftAsset: '',
    leftFrom: 0,
    rightAsset: '',
    rightFrom: 0,
    speed: 1,
    labelA: 'AI剪辑',
    labelB: '原始素材',
    intro: 0.5,
    radius: 34,
    punch: 0,
    accent: false,
    subtitleY: 24.5,
  },
  schema: [
    {key: 'leftAsset', label: '左（成片）素材 id', type: 'text', group: '素材'},
    {key: 'leftFrom', label: '左起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '素材'},
    {key: 'rightAsset', label: '右（原始）素材 id', type: 'text', group: '素材'},
    {key: 'rightFrom', label: '右起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '素材'},
    {key: 'speed', label: '播放速度', type: 'number', min: 0.25, max: 4, step: 0.05, group: '素材'},
    {key: 'labelA', label: '左标签', type: 'text', group: '文字'},
    {key: 'labelB', label: '右标签', type: 'text', group: '文字'},
    {key: 'punch', label: '开场冲击（放大倍数）', type: 'number', min: 0, max: 0.5, step: 0.01, group: '动画', hint: '只在第一组（入场时长 > 0）'},
    {key: 'accent', label: '换组弹一下 + 扫光', type: 'bool', group: '动画'},
    {key: 'radius', label: '窗口圆角', type: 'number', min: 0, max: 120, step: 1, unit: 'px', group: '画面', hint: '小窗按 0.8 倍'},
    {key: 'intro', label: '入场时长（0 = 接上一组）', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'subtitleY', label: '字幕高度（距底部）', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '文字'},
  ],
};
