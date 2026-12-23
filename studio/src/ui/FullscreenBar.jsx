import {useEffect, useRef, useState} from 'react';
import {playhead, usePlayhead} from '../lib/playhead.js';
import {clamp, tc} from '../lib/util.js';
import {Icon} from './Icon.jsx';

// 全屏预览：进入全屏的是播放器外面那一层（player-wrap），所以底下能叠一条自己的控制条——
// 播放 / 暂停、时间、可拖动的进度条（点哪跳哪，按住拖动边拖边看）、退出全屏。
// 播放中鼠标不动 2.5 秒控制条和鼠标都藏起来，一动就出来。
export const useFullscreen = (ref) => {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(!!ref.current && document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [ref]);
  return on;
};

// 只有这几个小组件订阅播放头，播放时整条控制条不用每帧重画
const Fill = ({total}) => {
  const f = usePlayhead((s) => s.frame);
  const p = `${clamp((f / Math.max(1, total)) * 100, 0, 100)}%`;
  return (
    <>
      <div className="fs-fill" style={{width: p}} />
      <div className="fs-knob" style={{left: p}} />
    </>
  );
};
const Now = ({fps}) => <span>{tc(usePlayhead((s) => s.frame) / fps, fps)}</span>;

export const FullscreenBar = ({ctx, playing, togglePlay, hostRef}) => {
  const {duration, fps, seek} = ctx;
  const total = Math.round(duration * fps);
  const [shown, setShown] = useState(true);
  const [hover, setHover] = useState(null); // 鼠标悬停在进度条上的时间（秒）+ 位置
  const dragging = useRef(false);
  const timer = useRef(0);
  const track = useRef(null);

  // 鼠标动一下就显示，播放中静止 2.5 秒后隐藏
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const poke = () => {
      setShown(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => !dragging.current && setShown(false), 2500);
    };
    host.addEventListener('pointermove', poke);
    poke();
    return () => {
      host.removeEventListener('pointermove', poke);
      clearTimeout(timer.current);
    };
  }, [hostRef]);
  const visible = shown || !playing;
  useEffect(() => {
    if (hostRef.current) hostRef.current.style.cursor = visible ? '' : 'none';
  }, [visible, hostRef]);

  const secAt = (e) => {
    const r = track.current.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * duration;
  };
  const onDown = (e) => {
    e.preventDefault();
    dragging.current = true;
    seek(secAt(e));
    try {
      track.current.setPointerCapture(e.pointerId); // 拖出进度条外也继续跟着
    } catch {}
  };
  const onMove = (e) => {
    const r = track.current.getBoundingClientRect();
    setHover({t: secAt(e), x: clamp(e.clientX - r.left, 0, r.width)});
    if (dragging.current) seek(secAt(e));
  };
  const onUp = (e) => {
    dragging.current = false;
    try {
      track.current.releasePointerCapture(e.pointerId);
    } catch {}
  };
  const step = (d) => seek(clamp(playhead.get().frame / fps + d, 0, duration));

  return (
    <div className={`fs-bar ${visible ? '' : 'hide'}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="fs-track" ref={track} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => !dragging.current && setHover(null)}>
        <div className="fs-rail" />
        <Fill total={total} />
        {hover ? (
          <div className="fs-tip" style={{left: hover.x}}>
            {tc(hover.t, fps)}
          </div>
        ) : null}
      </div>
      <div className="fs-row">
        <button className="fs-btn" onClick={() => step(-5)} title="后退 5 秒">
          −5s
        </button>
        <button className="fs-btn play" onClick={togglePlay} title="播放 / 暂停 空格">
          <Icon name={playing ? 'pause' : 'play'} size={20} fill />
        </button>
        <button className="fs-btn" onClick={() => step(5)} title="前进 5 秒">
          +5s
        </button>
        <span className="fs-time">
          <Now fps={fps} /> / {tc(duration, fps)}
        </span>
        <span className="fs-gap" />
        <button className="fs-btn" onClick={() => document.exitFullscreen()} title="退出全屏 Esc">
          <Icon name="full" />
        </button>
      </div>
    </div>
  );
};
