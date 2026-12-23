import {useRef} from 'react';
import {usePlayhead} from '../lib/playhead.js';
import {round2} from '../lib/util.js';
import {EFFECTS} from '../remotion/effects/index.js';

// 选中动效时，在预览画面上显示一个可拖动的定位点（对应参数 x / y）
export const PositionHandle = ({ctx}) => {
  const {project, selection, store, fps} = ctx;
  const boxRef = useRef(null);
  const o = selection?.kind === 'overlay' ? project.overlays.find((x) => x.id === selection.id) : null;
  // 只订阅「播放头在不在这个动效里」，进出时才刷新
  const active = usePlayhead((s) => !!o && s.frame / fps >= o.start && s.frame / fps < o.start + o.duration);
  if (!o) return null;
  const p = {...EFFECTS[o.type]?.defaults, ...o.params};
  if (p.x === undefined || p.y === undefined) return null;

  const onDown = (e) => {
    e.preventDefault();
    const rect = boxRef.current.parentElement.getBoundingClientRect();
    let started = false;
    const move = (ev) => {
      if (!started) {
        store.beginGesture();
        started = true;
      }
      const x = round2(Math.min(100, Math.max(0, ((ev.clientX - rect.left) / rect.width) * 100)));
      const y = round2(Math.min(100, Math.max(0, ((ev.clientY - rect.top) / rect.height) * 100)));
      store.update(
        (pr) => {
          const t = pr.overlays.find((x2) => x2.id === o.id);
          t.params.x = x;
          t.params.y = y;
        },
        {record: false},
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 马赛克（w / h 参数）：画出框，右下角拖动改大小（框中心不动）
  const sized = (o.type === 'mosaic' || o.type === 'blurBox') && p.w !== undefined && p.h !== undefined;
  const onResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = boxRef.current.parentElement.getBoundingClientRect();
    let started = false;
    const move = (ev) => {
      if (!started) {
        store.beginGesture();
        started = true;
      }
      const cx = ((ev.clientX - rect.left) / rect.width) * 100;
      const cy = ((ev.clientY - rect.top) / rect.height) * 100;
      store.update(
        (pr) => {
          const t = pr.overlays.find((x2) => x2.id === o.id);
          t.params.w = round2(Math.max(0.5, Math.min(100, 2 * Math.abs(cx - (t.params.x ?? p.x)))));
          t.params.h = round2(Math.max(0.5, Math.min(100, 2 * Math.abs(cy - (t.params.y ?? p.y)))));
        },
        {record: false},
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="pos-layer" ref={boxRef}>
      {sized ? (
        <>
          <div className={`pos-box ${active ? '' : 'inactive'}`} style={{left: `${p.x - p.w / 2}%`, top: `${p.y - p.h / 2}%`, width: `${p.w}%`, height: `${p.h}%`}} />
          <div className={`pos-handle pos-resize ${active ? '' : 'inactive'}`} style={{left: `${p.x + p.w / 2}%`, top: `${p.y + p.h / 2}%`}} onPointerDown={onResize} title="拖动改大小" />
        </>
      ) : null}
      <div
        className={`pos-handle ${active ? '' : 'inactive'}`}
        style={{left: `${p.x}%`, top: `${p.y}%`}}
        onPointerDown={onDown}
        title="拖动调整位置"
      />
    </div>
  );
};
