import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {layoutClips} from '../timeline.js';
import {clipTransformAt, cutoutFrameSrc} from './media.js';

// 人物前景层：把同一时刻的抠像叠在最上面，放在文字动效的上一条轨道，文字就「藏」在人身后
// 抠像帧用 scripts/cutout-overlay.mjs 按时间线生成；会自己套上同一时刻片段的推镜
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

export const CutoutLayer = ({params: p, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fno = String(Math.min(p.frameCount, frame + 1)).padStart(4, '0');
  return (
    <AbsoluteFill style={{transform: clipTransformAt(layoutClips(project), overlay.start + frame / fps)}}>
      <Img src={cutoutFrameSrc(p.frames, fno, p.frameExt, mediaBase)} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};

export const cutoutLayer = {
  label: '人物前景（抠像）',
  desc: '同一时刻的抠像叠在上层轨道，让下层的文字动效藏在人身后',
  component: CutoutLayer,
  duration: 3,
  defaults: {frames: '', frameCount: 1, frameExt: 'webp'},
  schema: [
    {key: 'frames', label: '抠像帧目录', type: 'text', group: '抠像', hint: 'node studio/scripts/cutout-overlay.mjs <项目> <动效id> 生成'},
    {key: 'frameCount', label: '抠像帧数', type: 'number', min: 1, max: 9999, step: 1, group: '抠像'},
    {key: 'frameExt', label: '抠像帧格式', type: 'select', options: [['webp', 'webp'], ['png', 'png']], group: '抠像'},
  ],
};
