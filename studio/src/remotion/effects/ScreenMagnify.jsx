import {Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {Vid} from '../Vid.jsx';
import {FONTS} from '../anim.js';
import {posFields} from '../schemas.js';
import {videoRange} from './media.js';

// 放大镜卡片
// 主轨画面不动（烧进去的字幕照样看得清），源画面里的一小块（rx / ry / rw / rh，0~1）从它在画面上的位置
// （fromX / fromY 左上角 px、fromW 宽 px）放大飞出来，变成画面上方一张圆角卡片（x / y 中心 %、w 宽 px），
// 二次方缓入缓出、按比例缩放；卡片里是同一时刻的源画面（同步播放）。labelAt 秒弹出「Medium → Extra High」标签，卡片描边同时亮一下。
// 结尾缩回原位淡掉。原位置上一直画一圈细框，看得出是从哪里放大的。
const io = Easing.inOut(Easing.quad);

export const ScreenMagnify = ({params: p, project, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const asset = project.assets[p.asset];
  if (!asset) return null;
  const sw = asset.width ?? 1920;
  const sh = asset.height ?? 1080;
  const t = frame / fps;
  const T = durationInFrames / fps;

  const kIn = io(interpolate(t, [0, p.inDur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const kOut = io(interpolate(t, [T - p.outDur, T], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const k = kIn * (1 - kOut);

  const cw = p.w;
  const ch = (cw * p.rh * sh) / (p.rw * sw);
  const toC = {x: (p.x / 100) * W, y: (p.y / 100) * H};
  const fh = (p.fromW * ch) / cw;
  const fromC = {x: p.fromX + p.fromW / 2, y: p.fromY + fh / 2};
  const s0 = p.fromW / cw;
  const s = s0 * Math.pow(1 / s0, k);
  const cx = fromC.x + (toC.x - fromC.x) * k;
  const cy = fromC.y + (toC.y - fromC.y) * k;
  const op = Math.min(1, k * 4);

  // 视频在卡片里的尺寸：选中的那块正好铺满卡片
  const vw = cw / p.rw;
  const vh = (vw * sh) / sw;
  const range = videoRange(project, asset, mediaBase, p.from, p.from + (durationInFrames + 1) / fps, fps);

  // 标签：labelAt 秒弹出（缩放回弹 + 渐显），卡片描边同时亮一下
  const lt = t - p.labelAt;
  const lk = interpolate(lt, [0, 0.35], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const lScale = lt < 0 ? 0.6 : 0.6 + 0.4 * Easing.out(Easing.back(2))(lk);
  const flash = lt < 0 ? 0 : Math.exp(-lt * 2.2);
  const glow = p.glow + 18 * flash;
  const r = p.radius;

  return (
    <>
      {/* 原位置细框：从哪里放大的 */}
      <div
        style={{
          position: 'absolute',
          left: p.fromX - 6,
          top: p.fromY - 6,
          width: p.fromW + 12,
          height: fh + 12,
          borderRadius: 12,
          border: `3px solid ${p.color}`,
          boxShadow: `0 0 18px ${p.color}`,
          opacity: op * 0.9,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: toC.x - cw / 2,
          top: toC.y - ch / 2,
          width: cw,
          height: ch,
          transform: `translate3d(${cx - toC.x}px, ${cy - toC.y}px, 0) scale(${s})`,
          transformOrigin: 'center',
          opacity: op,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: r,
            overflow: 'hidden',
            background: '#fff',
            boxShadow: `0 0 0 ${p.border}px ${p.color}, 0 0 ${glow}px ${glow / 3}px ${p.color}, 0 30px 80px rgba(0,0,0,0.55)`,
          }}
        >
          <Vid
            mediaBase={mediaBase}
            project={project}
            {...range}
            muted
            style={{position: 'absolute', left: -p.rx * vw, top: -p.ry * vh, width: vw, height: vh, maxWidth: 'none'}}
            pauseWhenBuffering
          />
        </div>
        {p.labelTo ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: ch + p.labelGap,
              transform: `translateX(-50%) scale(${lScale / Math.max(0.05, s)})`,
              transformOrigin: 'top center',
              opacity: lt < 0 ? 0 : lk * (s > 0.9 ? 1 : 0),
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              padding: '14px 30px',
              borderRadius: 999,
              background: 'rgba(20,20,24,0.82)',
              boxShadow: `0 0 0 2px ${p.color}, 0 12px 30px rgba(0,0,0,0.45)`,
              fontFamily: FONTS.hei,
              fontWeight: 700,
              fontSize: p.fontSize,
              whiteSpace: 'nowrap',
            }}
          >
            {p.labelFrom ? <span style={{color: 'rgba(255,255,255,0.55)', textDecoration: 'line-through', textDecorationThickness: 3}}>{p.labelFrom}</span> : null}
            {p.labelFrom ? <span style={{color: '#fff'}}>→</span> : null}
            <span style={{color: p.color, textShadow: `0 0 16px ${p.color}`}}>{p.labelTo}</span>
          </div>
        ) : null}
      </div>
    </>
  );
};

export const screenMagnify = {
  label: '放大镜卡片',
  desc: '录屏里的一小块（按钮、下拉框）从原位放大飞出成一张卡片，同步播放，弹出「A → B」标签强调改了什么；主轨画面和烧进去的字幕不动',
  component: ScreenMagnify,
  duration: 3,
  defaults: {
    asset: '',
    from: 0,
    rx: 0.48,
    ry: 0.54,
    rw: 0.24,
    rh: 0.07,
    fromX: 520,
    fromY: 956,
    fromW: 260,
    x: 50,
    y: 17.5,
    w: 860,
    radius: 26,
    border: 4,
    glow: 24,
    color: '#ffd45a',
    inDur: 0.6,
    outDur: 0.5,
    labelAt: 1.5,
    labelFrom: 'Medium',
    labelTo: 'Extra High',
    labelGap: 34,
    fontSize: 46,
  },
  schema: [
    {key: 'asset', label: '素材 id', type: 'text', group: '素材'},
    {key: 'from', label: '素材起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '素材'},
    {key: 'rx', label: '放大区域 左', type: 'number', min: 0, max: 1, step: 0.005, group: '放大区域（源画面 0~1）'},
    {key: 'ry', label: '放大区域 上', type: 'number', min: 0, max: 1, step: 0.005, group: '放大区域（源画面 0~1）'},
    {key: 'rw', label: '放大区域 宽', type: 'number', min: 0.02, max: 1, step: 0.005, group: '放大区域（源画面 0~1）'},
    {key: 'rh', label: '放大区域 高', type: 'number', min: 0.02, max: 1, step: 0.005, group: '放大区域（源画面 0~1）'},
    {key: 'fromX', label: '原位置 左', type: 'number', min: 0, max: 1080, step: 1, unit: 'px', group: '原位置（画面上）'},
    {key: 'fromY', label: '原位置 上', type: 'number', min: 0, max: 1920, step: 1, unit: 'px', group: '原位置（画面上）'},
    {key: 'fromW', label: '原位置 宽', type: 'number', min: 10, max: 1080, step: 1, unit: 'px', group: '原位置（画面上）'},
    ...posFields,
    {key: 'w', label: '卡片宽', type: 'number', min: 200, max: 1080, step: 10, unit: 'px', group: '位置'},
    {key: 'radius', label: '圆角', type: 'number', min: 0, max: 80, step: 1, unit: 'px', group: '外观'},
    {key: 'border', label: '描边', type: 'number', min: 0, max: 12, step: 1, unit: 'px', group: '外观'},
    {key: 'glow', label: '光晕', type: 'number', min: 0, max: 80, step: 1, unit: 'px', group: '外观'},
    {key: 'color', label: '强调色', type: 'color', group: '外观'},
    {key: 'inDur', label: '放大用时', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'outDur', label: '收回用时', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'labelAt', label: '标签出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '标签'},
    {key: 'labelFrom', label: '改前', type: 'text', group: '标签'},
    {key: 'labelTo', label: '改后', type: 'text', group: '标签'},
    {key: 'labelGap', label: '离卡片', type: 'number', min: 0, max: 200, step: 2, unit: 'px', group: '标签'},
    {key: 'fontSize', label: '字号', type: 'number', min: 20, max: 120, step: 1, unit: 'px', group: '标签'},
  ],
};
