import {OffthreadVideo, Sequence, staticFile, useVideoConfig} from 'remotion';
import {layoutClips, toFrames} from '../timeline.js';
import {assetSrc} from './media.js';

// 主视频轨在同一时刻的画面（静音），用于头像小窗、名言头像、人物资料页
// objectPosition：竖屏口播放进方形小窗时往上取景（如 '50% 20%'），不然头顶被裁掉
export const SpeakerView = ({project, mediaBase, overlay, style, objectPosition}) => {
  const {fps} = useVideoConfig();
  return (
    <div style={{position: 'absolute', overflow: 'hidden', ...style}}>
      {layoutClips(project).map((c) => {
        const d = toFrames(c.start + c.duration, fps) - toFrames(c.start, fps);
        if (d <= 0) return null;
        return (
          <Sequence key={c.id} from={toFrames(c.start - overlay.start, fps)} durationInFrames={d}>
            <OffthreadVideo
              src={assetSrc(project.assets[c.asset], mediaBase)}
              trimBefore={toFrames(c.in, fps)}
              trimAfter={toFrames(c.out, fps)}
              muted
              style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}}
              pauseWhenBuffering
            />
          </Sequence>
        );
      })}
    </div>
  );
};

// 图片：项目内相对路径（如 media/portrait.jpg）
// 导出 / 截图时走 staticFile（项目文件夹是 public 目录），工作台预览走 mediaBase
export const imageSrc = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : /^(https?:|data:)/.test(rel) ? rel : staticFile(rel));
