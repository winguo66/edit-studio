import {staticFile} from 'remotion';
import {isVideoFile, listSegments, segWindow} from '../segments.js';
import {toFrames} from '../timeline.js';

// 预览时用工作台的媒体地址，导出时用 staticFile（项目目录即 public 目录）
// 工作台里播放用轻量预览版（asset.preview，540 宽、低码率，播放流畅）；
// master 一律不取声音（母版没有音轨），要声音（withAudio）时用代理
export const assetSrc = (asset, mediaBase, withAudio = false) =>
  mediaBase ? `${mediaBase}/${asset.preview ?? asset.proxy}` : staticFile(!withAudio && asset.master ? asset.master : asset.proxy);

// 一段视频素材（源素材 from ~ to 秒）用什么地址、怎么裁：
// 导出：原地址 + 绝对裁切；工作台：服务器切好的小片段（@seg，起止取整到秒，见 vite.config.js makeSeg）+ 相对裁切。
// 小片段会被工作台预先整个下载到内存（mediaSegments + App.jsx），播放时不等网络，预览和导出一样不闪。
const segUrl = (mediaBase, id, a, b) => `${mediaBase}/@seg/${encodeURIComponent(id)}/${a}_${b}.mp4`;
export const videoRange = (project, asset, mediaBase, from, to, fps, withAudio = false) => {
  const f0 = toFrames(from, fps);
  const f1 = Math.max(f0 + 1, toFrames(to, fps));
  const id = mediaBase && project?.assets ? Object.keys(project.assets).find((k) => project.assets[k] === asset) : null;
  if (!id || !isVideoFile(asset.preview ?? asset.proxy)) return {src: assetSrc(asset, mediaBase, withAudio), trimBefore: f0, trimAfter: f1};
  const [a, b] = segWindow(from, to);
  return {src: segUrl(mediaBase, id, a, b), trimBefore: f0 - a * fps, trimAfter: f1 - a * fps};
};
// 时间线上会用到的所有小片段地址（工作台预先下载）：主轨片段、B roll、章节金字背景、双窗对照
export const mediaSegments = (project, mediaBase) => listSegments(project).map(({id, a, b}) => segUrl(mediaBase, id, a, b));

// 某一时刻主视频轨的片段画面变换（和 Main.jsx 的 ClipView 一致：平移 % + 从 scale 缓推到 zoomTo）
// 抠像类动效用它把抠出来的人对齐到同一时刻的片段（跳剪交替推镜时不会错位）
export const clipTransformAt = (clips, t) => {
  const c = clips.find((x) => t >= x.start && t < x.start + x.duration) ?? clips[clips.length - 1];
  if (!c) return 'none';
  const k = Math.min(1, Math.max(0, (t - c.start) / Math.max(1e-6, c.duration)));
  const s0 = c.scale ?? 1;
  const s = s0 + ((c.zoomTo ?? s0) - s0) * k;
  return `translate(${c.x ?? 0}%, ${c.y ?? 0}%) scale(${s})`;
};

// 抠像帧：工作台预览读半尺寸帧（<目录>/p/，tools/cutout.py 会一起生成），导出读全尺寸帧
export const cutoutFrameSrc = (dir, n, ext, mediaBase) => {
  const file = `${String(n).padStart(4, '0')}.${ext}`;
  return mediaBase ? `${mediaBase}/${dir}/p/${file}` : staticFile(`${dir}/${file}`);
};
