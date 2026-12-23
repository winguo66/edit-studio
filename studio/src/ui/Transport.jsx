import {playhead, usePlayhead} from '../lib/playhead.js';
import {tc} from '../lib/util.js';
import {Icon} from './Icon.jsx';

// 时间码单独订阅播放头，播放时只有这几个字在变
const NowTC = ({fps}) => <span className="tc-now">{tc(usePlayhead((s) => s.frame) / fps, fps)}</span>;
const SkimTC = ({fps}) => {
  const v = usePlayhead((s) => (s.skim !== null ? s.view : null));
  return v !== null ? <span className="tc-skim" title="预览轴位置">预览 {tc(v / fps, fps)}</span> : null;
};

export const Transport = ({ctx, playing, togglePlay, loop, setLoop}) => {
  const {duration, seek, fps, playerRef} = ctx;
  const frame = () => playhead.get().frame;
  return (
    <div className="transport">
      <div className="tp-left">
        <NowTC fps={fps} />
        <span className="tc-sep">/</span>
        <span className="tc-total">{tc(duration, fps)}</span>
        <SkimTC fps={fps} />
      </div>
      <div className="tp-mid">
        <button className="tool" onClick={() => seek(0)} title="回到开头 Home">
          <Icon name="start" />
        </button>
        <button className="tool" onClick={() => seek((frame() - 1) / fps)} title="上一帧 ←">
          <Icon name="prev" />
        </button>
        <button className="tool play" onClick={togglePlay} title="播放 / 暂停 空格">
          <Icon name={playing ? 'pause' : 'play'} size={18} fill />
        </button>
        <button className="tool" onClick={() => seek((frame() + 1) / fps)} title="下一帧 →">
          <Icon name="next" />
        </button>
        <button className={`tool ${loop ? 'on' : ''}`} onClick={() => setLoop(!loop)} title="循环播放">
          <Icon name="loop" />
        </button>
      </div>
      <div className="tp-right">
        <button className="tool" onClick={() => (ctx.enterFullscreen ? ctx.enterFullscreen() : playerRef.current?.requestFullscreen())} title="全屏">
          <Icon name="full" />
        </button>
      </div>
    </div>
  );
};
