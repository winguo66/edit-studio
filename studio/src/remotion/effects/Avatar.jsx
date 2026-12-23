import {Loop, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';
import {layoutClips, toFrames} from '../timeline.js';
import {assetSrc} from './media.js';

// 小窗里播放的是主视频轨同一时刻的画面（静音）；
// 填了 asset 时改放另一段素材（比如主画面是录屏，头像用单独拍的口播），从 from 秒到 to 秒循环播放
export const Avatar = ({params: p, project, mediaBase, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const own = p.asset ? project.assets[p.asset] : null;
  const D = p.size;
  const W = D * p.zoom;
  const H = own ? (W * (own.height ?? 1920)) / (own.width ?? 1080) : (W * height) / width;
  const loopF = own ? Math.max(1, toFrames((p.to || own.duration) - (p.from ?? 0), fps)) : 0;
  const pin = progress(frame, 0, p.enterDur * fps);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${p.x}%`,
        top: `${p.y}%`,
        width: D,
        height: D,
        marginLeft: -D / 2,
        marginTop: -D / 2,
        borderRadius: '50%',
        overflow: 'hidden',
        border: `${p.ringWidth}px solid ${p.ringColor}`,
        boxShadow: '0 4px 18px rgba(0,0,0,0.45)',
        background: '#000',
        opacity: pin,
        transform: `scale(${0.85 + 0.15 * pin})`,
      }}
    >
      <div style={{position: 'absolute', width: W, height: H, left: D / 2 - (p.focusX / 100) * W, top: D / 2 - (p.focusY / 100) * H}}>
        {own ? (
          <Loop durationInFrames={loopF}>
            <OffthreadVideo
              src={assetSrc(own, mediaBase)}
              trimBefore={toFrames(p.from ?? 0, fps)}
              trimAfter={toFrames(p.from ?? 0, fps) + loopF}
              muted
              style={{width: '100%', height: '100%', objectFit: 'cover'}}
            />
          </Loop>
        ) : layoutClips(project).map((c) => {
          const d = toFrames(c.start + c.duration, fps) - toFrames(c.start, fps);
          if (d <= 0) return null;
          return (
            <Sequence key={c.id} from={toFrames(c.start - overlay.start, fps)} durationInFrames={d}>
              <OffthreadVideo
                src={assetSrc(project.assets[c.asset], mediaBase)}
                trimBefore={toFrames(c.in, fps)}
                trimAfter={toFrames(c.out, fps)}
                muted
                style={{width: '100%', height: '100%', objectFit: 'cover'}}
                pauseWhenBuffering
              />
            </Sequence>
          );
        })}
      </div>
    </div>
  );
};

export const avatar = {
  label: '主讲人头像',
  desc: '圆形实时小窗 + 奶金色细边，配合 B-roll 用',
  component: Avatar,
  duration: 4,
  defaults: {
    x: 12,
    y: 74,
    size: 170,
    ringColor: '#f1e2b3',
    ringWidth: 4,
    zoom: 2.2,
    focusX: 50,
    focusY: 21,
    enterDur: 0.2,
    asset: '',
    from: 0,
    to: 0,
  },
  schema: [
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'size', label: '直径', type: 'number', min: 60, max: 600, step: 1, unit: 'px', group: '外观'},
    {key: 'ringColor', label: '描边颜色', type: 'color', group: '外观'},
    {key: 'ringWidth', label: '描边粗细', type: 'number', min: 0, max: 16, step: 0.5, unit: 'px', group: '外观'},
    {key: 'zoom', label: '画面放大', type: 'number', min: 1, max: 6, step: 0.05, group: '取景'},
    {key: 'focusX', label: '取景中心 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '取景'},
    {key: 'focusY', label: '取景中心 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '取景'},
    {key: 'asset', label: '头像素材 id', type: 'text', group: '取景', hint: '留空 = 主视频轨同一时刻的画面'},
    {key: 'from', label: '素材起点', type: 'number', min: 0, max: 3600, step: 0.1, unit: 's', group: '取景'},
    {key: 'to', label: '素材终点（循环）', type: 'number', min: 0, max: 3600, step: 0.1, unit: 's', group: '取景', hint: '0 = 到素材结尾'},
    {key: 'enterDur', label: '出现时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
