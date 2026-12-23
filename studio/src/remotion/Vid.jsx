import {Video as MediaVideo} from '@remotion/media';
import {OffthreadVideo, useVideoConfig} from 'remotion';

// 视频画面统一从这里出：
// - 工作台预览（有 mediaBase）：OffthreadVideo —— 在 Player 里它就是普通 <video>，已经稳定，不动
// - 导出（没有 mediaBase）：@remotion/media 的 <Video> —— Chrome 里用 WebCodecs 硬件解码、帧留在显存里直接画；
//   OffthreadVideo 导出时每一帧都要在外面解码再把整张位图送进 Chrome（4K 一帧 30 MB），是导出最慢的一环
//   。
//   maxCanvasSinkFrameSize 把解出来的帧限制在导出尺寸（project.exportScale 由 render.mjs 写入），不白画多余像素。
//   @remotion/media 不支持的格式会自动退回 OffthreadVideo（fallbackOffthreadVideoProps）。
export const Vid = ({mediaBase, project, pauseWhenBuffering, style, ...props}) => {
  const {width} = useVideoConfig();
  if (mediaBase || project?.exportOffthread) return <OffthreadVideo {...props} style={style} pauseWhenBuffering={pauseWhenBuffering} />;
  const scale = project?.exportScale ?? 1;
  const {objectFit, ...rest} = style ?? {};
  return (
    <MediaVideo
      {...props}
      style={rest}
      {...(objectFit ? {objectFit} : {})}
      maxCanvasSinkFrameSize={{width: Math.round(width * scale)}}
      fallbackOffthreadVideoProps={{pauseWhenBuffering: false}}
    />
  );
};
