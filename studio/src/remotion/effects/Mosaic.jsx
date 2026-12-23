import {AbsoluteFill, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Vid} from '../Vid.jsx';
import {camAt, camRect, camStyle} from '../camera.js';
import {PHONE_LOOK} from '../phoneLook.js';
import {layoutClips, toFrames} from '../timeline.js';
import {videoRange} from './media.js';

// 隐私马赛克：时间线上一个普通动效层，盖住画面里的邮箱 / 用户名 / 联系人。
// 做法：在框里把「同一时刻的主轨画面」再画一遍（同样的推镜 / 位置），套 SVG 像素化滤镜，只露框内 ——
// 所以看起来就是底下画面被打了马赛克；工作台预览和导出走同一套（都是 Chrome 渲染）。只对主轨画面有效，盖在讲解页 / B roll 上时没意义。
// 参数（都是成片画面的 %，x / y 是框中心，预览上可拖）：
//   w / h：框大小；block：马赛克格子（px，1080 宽画面）
//   follow：框跟着推镜走（按动效开始那一刻的画面定位，之后画面放大 / 平移时框一起变）
//   keys：画面里的字自己在动（滚动）时的轨迹 "秒:x,y,w,h; 秒:x,y,w,h"（动效开始后的秒数），中间线性插值；
//         实际位置 = x/y/w/h + (轨迹当前值 − 轨迹第一个值)，所以拖动 x / y 会整条轨迹一起挪
const parseKeys = (s) =>
  String(s ?? '')
    .split(';')
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => {
      const [t, v] = k.split(':');
      const [x, y, w, h] = v.split(',').map(Number);
      return {t: Number(t), x, y, w, h};
    })
    .filter((k) => [k.t, k.x, k.y, k.w, k.h].every(Number.isFinite))
    .sort((a, b) => a.t - b.t);

const keyAt = (keys, t) => {
  if (!keys.length) return null;
  if (t <= keys[0].t) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const a = keys[i - 1], b = keys[i];
      const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
      return {x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k};
    }
  }
  return keys[keys.length - 1];
};

// 主轨片段在某一帧（片段内）的源画面位置 + 镜头样式，和 Main.jsx 的 ClipView 一致
const clipView = (clip, asset, frame, fps, W, H) => {
  const view = camAt(clip.cam, clip.in + (frame / fps) * (clip.speed ?? 1));
  if (!view) return {rect: {left: 0, top: 0, width: W, height: H}, style: {position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}};
  const sw = asset.width ?? 1920, sh = asset.height ?? 1080;
  const rect = camRect(view, sw, sh, W, H, !!clip.bg);
  const st = camStyle(view, camAt(clip.cam, clip.in), sw, sh, W, H, !!clip.bg);
  return {rect, style: clip.phone ? {...st, ...PHONE_LOOK, boxShadow: 'none'} : st};
};

// 主轨某个片段的画面（只画框里那一块：外层 div 的 left/top 抵消掉）
const ClipCopy = ({clip, project, mediaBase, box, filterId, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const asset = project.assets[clip.asset];
  if (!asset) return null;
  const {style} = clipView(clip, asset, frame, fps, W, H);
  const speed = clip.speed ?? 1;
  // 照片片段（asset.image）：和 Main.jsx 一样用 <Img> 画
  const imgSrc = asset.image ? (mediaBase ? `${mediaBase}/${asset.image}` : staticFile(asset.image)) : null;
  const {src, ...trim} = imgSrc ? {src: null} : videoRange(project, asset, mediaBase, clip.in, clip.in + ((durationInFrames + 1) / fps) * speed, fps);
  const prog = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  const scale = (clip.scale ?? 1) + ((clip.zoomTo ?? clip.scale ?? 1) - (clip.scale ?? 1)) * Easing.out(Easing.quad)(prog);
  const b = box(frame);
  if (!b) return null;
  return (
    <div style={{position: 'absolute', left: b.left, top: b.top, width: b.width, height: b.height, overflow: 'hidden', filter: `url(#${filterId})`, background: clip.bg ?? '#000'}}>
      <div style={{position: 'absolute', left: -b.left, top: -b.top, width: W, height: H, transform: `translate(${clip.x ?? 0}%, ${clip.y ?? 0}%) scale(${scale})`}}>
        {imgSrc ? <Img src={imgSrc} style={style} /> : <Vid mediaBase={mediaBase} project={project} src={src} {...trim} {...(speed !== 1 ? {playbackRate: speed} : {})} muted style={style} pauseWhenBuffering />}
      </div>
    </div>
  );
};

export const Mosaic = ({params: p, project, mediaBase, overlay, durationInFrames}) => {
  const {fps, width: W, height: H} = useVideoConfig();
  const clips = layoutClips(project);
  const o0 = overlay?.start ?? 0;
  const f0 = toFrames(o0, fps);
  const keys = parseKeys(p.keys);
  const k0 = keys[0];
  const filterId = `mosaic-${String(overlay?.id ?? 'x').replace(/[^\w-]/g, '_')}`;
  const bs = Math.max(2, Math.round(p.block));
  // 动效开始那一刻的源画面位置（follow 的参照）
  const at = (t) => clips.find((c) => t >= c.start - 1e-6 && t < c.start + c.duration) ?? null;
  const c0 = at(o0 + 1e-4);
  const ref = c0 && project.assets[c0.asset] ? clipView(c0, project.assets[c0.asset], toFrames(o0 + 1e-4 - c0.start, fps), fps, W, H).rect : null;
  // 第 f 帧（动效内）框在画面上的 px 位置
  const boxAt = (f) => {
    const t = f / fps;
    const kk = keyAt(keys, t);
    const x = p.x + (kk && k0 ? kk.x - k0.x : 0), y = p.y + (kk && k0 ? kk.y - k0.y : 0);
    const w = p.w + (kk && k0 ? kk.w - k0.w : 0), h = p.h + (kk && k0 ? kk.h - k0.h : 0);
    let L = ((x - w / 2) / 100) * W, T = ((y - h / 2) / 100) * H, BW = (w / 100) * W, BH = (h / 100) * H;
    if (p.follow && ref) {
      const c = at(o0 + t + 1e-4);
      if (c && project.assets[c.asset]) {
        const r = clipView(c, project.assets[c.asset], toFrames(o0 + t + 1e-4 - c.start, fps), fps, W, H).rect;
        const sx = r.width / ref.width, sy = r.height / ref.height;
        L = r.left + (L - ref.left) * sx;
        T = r.top + (T - ref.top) * sy;
        BW *= sx;
        BH *= sy;
      }
    }
    if (BW < 1 || BH < 1) return null;
    return {left: Math.round(L), top: Math.round(T), width: Math.round(BW), height: Math.round(BH)};
  };
  const parts = clips.filter((c) => c.start < o0 + durationInFrames / fps && c.start + c.duration > o0);
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <svg width="0" height="0" style={{position: 'absolute'}}>
        <defs>
          {/* 像素化：每格取中间 2×2 的颜色，再膨胀铺满一格 */}
          <filter id={filterId} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
            <feFlood x={Math.floor(bs / 2) - 1} y={Math.floor(bs / 2) - 1} width="2" height="2" />
            <feComposite width={bs} height={bs} />
            <feTile result="a" />
            <feComposite in="SourceGraphic" in2="a" operator="in" />
            <feMorphology operator="dilate" radius={bs / 2} />
          </filter>
        </defs>
      </svg>
      {parts.map((c) => {
        const cf0 = toFrames(c.start, fps);
        const cd = toFrames(c.start + c.duration, fps) - cf0;
        return (
          <Sequence key={c.id} from={cf0 - f0} durationInFrames={cd} layout="none">
            <ClipCopy clip={c} project={project} mediaBase={mediaBase} filterId={filterId} durationInFrames={cd} box={(f) => boxAt(f + cf0 - f0)} />
          </Sequence>
        );
      })}
      {p.outline ? (() => {
        const b = boxAt(0);
        return b ? <div style={{position: 'absolute', ...b, outline: '3px dashed #ffd400'}} /> : null;
      })() : null}
    </AbsoluteFill>
  );
};

export const mosaic = {
  label: '马赛克（隐私）',
  desc: '盖住画面里的邮箱 / 用户名 / 联系人：框里的主轨画面打马赛克。x / y 是框中心（预览上可拖），跟着推镜走；字在滚动时用「轨迹」',
  component: Mosaic,
  duration: 2,
  defaults: {x: 50, y: 50, w: 30, h: 4, block: 14, follow: true, keys: '', outline: false},
  schema: [
    {key: 'x', label: '框中心 x', type: 'number', min: 0, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'y', label: '框中心 y', type: 'number', min: 0, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'w', label: '框宽', type: 'number', min: 0.5, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'h', label: '框高', type: 'number', min: 0.5, max: 100, step: 0.1, unit: '%', group: '位置'},
    {key: 'block', label: '马赛克格子', type: 'number', min: 4, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'follow', label: '跟着推镜走', type: 'bool', group: '位置'},
    {key: 'keys', label: '轨迹（秒:x,y,w,h; …）', type: 'textarea', group: '位置', hint: '字在画面里移动时用；第一个点 = 开始位置'},
    {key: 'outline', label: '显示框线（调位置用，导出前关掉）', type: 'bool', group: '外观'},
  ],
};
