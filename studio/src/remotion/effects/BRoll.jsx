import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Vid} from '../Vid.jsx';
import {camAt, camRect, camStyle} from '../camera.js';
import {PHONE_LOOK} from '../phoneLook.js';
import {StarField} from '../StarField.jsx';
import {videoRange} from './media.js';
import {Redact} from './Redact.jsx';

// B-roll（画中画全屏）：盖住主视频画面，主视频的声音继续
// 横屏素材（录屏）可以带 cam 镜头关键帧（按素材时间，和主轨片段的 cam 一样，见 camera.js）
export const BRoll = ({params: p, project, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const asset = project.assets[p.asset];
  if (!asset) return null;
  const cam = typeof p.cam === 'string' ? (p.cam ? JSON.parse(p.cam) : null) : p.cam;
  const view = camAt(cam, p.from + (frame / fps) * p.speed);
  // p.bg：纯色底（手机竖屏录屏完整显示时用，不用星空底）；p.phone：圆角 + 软阴影（和主轨 clip.phone 一样）
  const free = !!p.bg;
  const rect = view ? camRect(view, asset.width ?? 1920, asset.height ?? 1080, W, H, free) : null;
  const camSt = () => ({...camStyle(view, camAt(cam, p.from), asset.width ?? 1920, asset.height ?? 1080, W, H, free), ...(p.phone ? PHONE_LOOK : {})});
  // 缓推：从 scale 慢慢放大到 zoomTo（照片 / 静止画面用）
  // 缓推用二次方缓出
  const kt = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const k = p.zoomTo && p.zoomTo !== p.scale ? p.scale + (p.zoomTo - p.scale) * (1 - (1 - kt) * (1 - kt)) : p.scale;
  // 工作台里用切好的小片段（预先下载到内存），导出用原地址
  const range = (withAudio) => videoRange(project, asset, mediaBase, p.from, p.from + (Math.ceil(durationInFrames * p.speed) + 1) / fps, fps, withAudio);
  // 工作台预览：视频元素下面先垫一张这段素材第一帧的静帧（服务端 @poster 现切、缓存）。两段 B roll 首尾相接时后一段的 <video>
  // 还没画出第一帧的那一两帧，露出来的是这张图而不是口播，B roll 之间就是硬切。导出不用。
  const assetId = mediaBase ? Object.keys(project.assets).find((k) => project.assets[k] === asset) : null;
  const posterSrc = assetId ? `${mediaBase}/@poster/${assetId}/${Number(p.from).toFixed(2)}.jpg` : null;
  const poster = (style) => (posterSrc ? <img src={posterSrc} alt="" draggable={false} style={{...style, pointerEvents: 'none'}} /> : null);
  // 照片 / 截图（asset.image，prepare.mjs 自动存的静态图）用 <Img> 画：<video> 推镜时在工作台播放里会被取整像素，一抖一抖
  const imgSrc = asset.image ? (mediaBase ? `${mediaBase}/${asset.image}` : staticFile(asset.image)) : null;
  const video = (style, muted) => imgSrc ? <Img src={imgSrc} style={style} /> : (
    <Vid
      mediaBase={mediaBase}
      project={project}
      {...range(!muted && p.volume > 0)}
      playbackRate={p.speed}
      volume={muted ? 0 : p.volume}
      muted={muted || undefined}
      style={style}
      pauseWhenBuffering
    />
  );
  // 横屏素材进竖屏：中间完整的横画面（略靠上，给字幕留位置）+ 上下用同一画面放大模糊压暗铺满
  if (p.fit === 'blurFill' && !rect)
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{overflow: 'hidden'}}>
          {poster({position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.15)', filter: `blur(${project.exportNoBlur ? 0 : 40}px) brightness(0.55)`})}
          {video({width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.15)', filter: `blur(${project.exportNoBlur ? 0 : 40}px) brightness(0.55)`}, true)}
        </AbsoluteFill>
        <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', transform: `translate(${p.x}%, ${p.y || -5}%) scale(${k})`}}>
          {/* 前景的盒子按素材比例先定好尺寸（aspectRatio）：video 还没读到元数据时 height:auto 是 0，画面上只剩垫底静帧，看起来「背景在动、清晰的那块不动」 */}
          <div style={{position: 'relative', width: '100%', aspectRatio: `${asset.width ?? 16} / ${asset.height ?? 9}`, boxShadow: '0 20px 60px rgba(0,0,0,0.6)', overflow: 'hidden'}}>
            {poster({position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'})}
            {video({position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}, false)}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  const blurBgStyle = {width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.15)', filter: `blur(${project.exportNoBlur ? 0 : 40}px) brightness(${p.blurBrightness ?? 0.55})`};
  return (
    <AbsoluteFill style={{transform: `translate(${p.x}%, ${p.y}%) scale(${k})`}}>
      {rect ? (
        p.fit === 'blurFill' ? (
          <AbsoluteFill style={{overflow: 'hidden'}}>
            {poster({position: 'absolute', inset: 0, ...blurBgStyle})}
            {video(blurBgStyle, true)}
          </AbsoluteFill>
        ) : p.bg ? (
          <AbsoluteFill style={{background: p.bg}} />
        ) : (
          <StarField />
        )
      ) : null}
      {!rect ? poster({position: 'absolute', left: '-2%', top: '-2%', width: '104%', height: '104%', objectFit: 'cover'}) : null}
      {imgSrc ? (
        <Img src={imgSrc} style={rect ? {...camSt(), ...(p.fit === 'blurFill' ? {boxShadow: '0 20px 60px rgba(0,0,0,0.45)'} : {})} : {position: 'absolute', left: '-2%', top: '-2%', width: '104%', height: '104%', objectFit: 'cover'}} />
      ) : (
      <Vid
          mediaBase={mediaBase}
          project={project}
          {...range(p.volume > 0)}
          playbackRate={p.speed}
          volume={p.volume}
          style={rect ? {...camSt(), ...(p.fit === 'blurFill' ? {boxShadow: '0 20px 60px rgba(0,0,0,0.45)'} : {})} : {position: 'absolute', left: '-2%', top: '-2%', width: '104%', height: '104%', objectFit: 'cover'}}
          pauseWhenBuffering
        />
      )}
      {rect ? <Redact asset={asset} t={p.from + (frame / fps) * p.speed} rect={rect} /> : null}
    </AbsoluteFill>
  );
};

export const broll = {
  label: 'B-roll 画面',
  desc: '用另一段素材盖住主画面（主视频声音不变）',
  component: BRoll,
  duration: 3,
  defaults: {asset: 'sample', from: 0, speed: 1, volume: 0, scale: 1, zoomTo: 1, fit: 'cover', x: 0, y: 0},
  schema: [
    {key: 'asset', label: '素材 id', type: 'text', group: '素材', hint: 'project.json 里 assets 的 id'},
    {key: 'from', label: '素材起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '素材'},
    {key: 'speed', label: '播放速度', type: 'number', min: 0.25, max: 4, step: 0.05, group: '素材', hint: '0.5 = 慢放一半'},
    {key: 'volume', label: '素材音量', type: 'number', min: 0, max: 2, step: 0.05, group: '素材'},
    {key: 'fit', label: '画面适配', type: 'select', options: [['cover', '铺满裁切'], ['blurFill', '横屏素材 · 中间横画面 + 上下模糊铺底']], group: '画面'},
    {key: 'scale', label: '缩放', type: 'number', min: 1, max: 3, step: 0.01, group: '画面'},
    {key: 'zoomTo', label: '缓推到', type: 'number', min: 1, max: 3, step: 0.01, group: '画面', hint: '和「缩放」不同就会慢慢放大'},
    {key: 'x', label: '水平偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '画面'},
    {key: 'y', label: '垂直偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '画面'},
  ],
};
