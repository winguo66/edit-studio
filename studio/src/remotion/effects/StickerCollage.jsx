import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {layoutClips} from '../timeline.js';
import {clipTransformAt, cutoutFrameSrc} from './media.js';

// 复古版画撕纸贴纸一张一张弹出来铺满背景（约 0.15~0.25 秒一张）
// 抠像帧用 studio/tools/cutout.py 生成，贴纸用 studio/tools/stickers.py 生成（每张是全画布透明 SVG，贴纸画在它自己的位置）
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

export const StickerCollage = ({params: p, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const stickers = String(p.stickers)
    .split('\n')
    .map((l) => l.trim().split('|'))
    .filter((a) => a.length >= 4)
    .map(([file, cx, cy, at]) => ({file, cx: Number(cx), cy: Number(cy), at: Number(at)}));
  const fno = String(Math.min(p.frameCount, frame + 1)).padStart(4, '0');
  const dir = p.dir.replace(/\/$/, '');

  return (
    <AbsoluteFill>
      <Img src={src(`${dir}/${p.paper}`, mediaBase)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      {stickers.map((s, i) => {
        const local = t - s.at;
        if (local < 0) return null;
        // 弹出：小 → 略大 → 回正，同时带一点旋转
        const k = interpolate(local, [0, p.popDur * 0.6, p.popDur], [p.popFrom, 1.06, 1], {extrapolateRight: 'clamp'});
        const rot = interpolate(local, [0, p.popDur], [(i % 2 ? 1 : -1) * p.popRotate, 0], {extrapolateRight: 'clamp'});
        const op = interpolate(local, [0, Math.min(p.popDur, 2 / fps)], [0, 1], {extrapolateRight: 'clamp'});
        return (
          <Img
            key={i}
            src={src(`${dir}/${s.file}`, mediaBase)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              opacity: op,
              transformOrigin: `${s.cx}px ${s.cy}px`,
              transform: `scale(${k}) rotate(${rot}deg)`,
            }}
          />
        );
      })}
      {/* 主讲人抠像在最前面（不描边，和参考一致） */}
      {/* 抠像帧是没缩放的原画面，套上同一时刻片段的推镜，和前后口播画面对齐 */}
      <Img
        src={cutoutFrameSrc(p.frames, fno, p.frameExt, mediaBase)}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          transform: clipTransformAt(layoutClips(project), overlay.start + t),
        }}
      />
    </AbsoluteFill>
  );
};

export const stickerCollage = {
  label: '贴画拼贴',
  desc: '参考 AI 剪辑教程 0:04：米黄纸底 + 复古版画撕纸贴纸逐层弹出铺满背景，主讲人抠像在最前',
  component: StickerCollage,
  duration: 2.8,
  defaults: {
    frames: 'media/cutout/c2',
    frameCount: 84,
    frameExt: 'webp',
    dir: 'media/stickers',
    paper: 'paper.svg',
    stickers:
      's1.svg|165|225|0.1\ns2.svg|934|210|0.28\ns3.svg|529|221|0.46\ns4.svg|126|470|0.62\ns5.svg|143|543|0.78\ns6.svg|972|522|0.96\ns7.svg|930|628|1.14',
    popDur: 0.16,
    popFrom: 0.55,
    popRotate: 6,
  },
  schema: [
    {key: 'stickers', label: '贴纸', type: 'textarea', group: '内容', hint: '一行一张：文件|中心x|中心y|出现秒（相对动效开始）'},
    {key: 'dir', label: '贴纸目录', type: 'text', group: '内容'},
    {key: 'paper', label: '纸底', type: 'text', group: '内容'},
    {key: 'frames', label: '抠像帧目录', type: 'text', group: '抠像', hint: 'tools/cutout.py 的输出目录（相对项目）'},
    {key: 'frameCount', label: '抠像帧数', type: 'number', min: 1, max: 9999, step: 1, group: '抠像'},
    {
      key: 'frameExt',
      label: '抠像帧格式',
      type: 'select',
      options: [
        ['webp', 'webp'],
        ['png', 'png'],
      ],
      group: '抠像',
    },
    {key: 'popDur', label: '弹出时长', type: 'number', min: 0, max: 1, step: 0.01, unit: 's', group: '动画'},
    {key: 'popFrom', label: '弹出起始大小', type: 'number', min: 0, max: 1, step: 0.01, group: '动画'},
    {key: 'popRotate', label: '弹出旋转', type: 'number', min: 0, max: 30, step: 0.5, unit: '°', group: '动画'},
  ],
};
