import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {fileUrl} from '../lib/api.js';
import {usePlayhead} from '../lib/playhead.js';
import {clamp, fmt, round2, tc} from '../lib/util.js';
import {EFFECTS} from '../remotion/effects/index.js';
import {layoutClips} from '../remotion/timeline.js';
import {Icon} from './Icon.jsx';

// 标签列宽度：拖标尺行标签的右边缘可以调，记在 localStorage
const LABEL_KEY = 'tl.labelW';
const clampLabelW = (w) => Math.min(280, Math.max(60, Number(w) || 96));
let LABEL_W = (() => {
  try {
    return clampLabelW(localStorage.getItem(LABEL_KEY));
  } catch {
    return 96;
  }
})();
const THUMB_H = 44;
const THUMB_W = (54 * THUMB_H) / 96;

// 不同元素的时间范围读写
const range = {
  overlay: {
    get: (o) => [o.start, o.start + o.duration],
    set: (o, s, e) => {
      o.start = round2(s);
      o.duration = round2(e - s);
    },
    list: (p) => p.overlays,
  },
  // 音效：拖动挪位置；拉右头改长度；拉左头 = 从音效更后面开始
  sfx: {
    get: (o) => [o.at, o.at + (o.dur ?? 2)],
    set: (o, s, e) => {
      const end = o.at + (o.dur ?? 2);
      if (Math.abs(end - e) < 1e-6 && Math.abs(s - o.at) > 1e-6) o.from = round2(Math.max(0, (o.from ?? 0) + (s - o.at)));
      o.at = round2(s);
      o.dur = round2(e - s);
    },
    list: (p) => p.sfx ?? [],
  },
  subtitle: {
    get: (o) => [o.start, o.end],
    set: (o, s, e) => {
      o.start = round2(s);
      o.end = round2(e);
    },
    list: (p) => p.subtitles.items,
  },
};

const ToolBtn = ({icon, title, onClick, on, disabled}) => (
  <button className={`tool ${on ? 'on' : ''}`} title={title} onClick={onClick} disabled={disabled}>
    <Icon name={icon} />
  </button>
);

// 播放头单独订阅，播放时时间线上其他东西不重画
const Playhead = ({pps, fps}) => {
  const f = usePlayhead((s) => s.frame);
  return (
    <div className="playhead" style={{left: LABEL_W + (f / fps) * pps}}>
      <span className="playhead-cap" />
    </div>
  );
};

// 「B roll」轨显示所有整屏盖住口播的画面（B roll、章节金字、目录竖卡、资料页…），不只 B roll
const COVER_TYPES = new Set(['broll', 'chapterGold', 'goldTags', 'profilePage', 'cutoutScene', 'stickerCollage', 'screenFocus', 'backdrop', 'compareSplit']);

// 分段背景音乐的波形：服务器切好的 png 是每秒 40 px，按时间线比例缩放、对到 from
const CueWave = ({src, from, pps, muted}) => {
  const [w, setW] = useState(0);
  const url = fileUrl(`@wave/${src}.png`);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setW(img.naturalWidth);
    img.src = url;
  }, [url]);
  if (!w) return null;
  const sec = w / 40;
  return <div className={`wave ${muted ? 'muted-wave' : ''}`} style={{backgroundImage: `url(${url})`, backgroundSize: `${sec * pps}px 100%`, backgroundPosition: `-${from * pps}px 0`}} />;
};

// 音频段上的音量线和淡入淡出：
// 横线高度 = 音量（顶 = 100%），线中间的圆点上下拖改音量；左上 / 右上的圆点左右拖改淡入 / 淡出长度，两头画成斜坡
const AudioShape = ({w, fadeIn, fadeOut, vol, onFade, onVol, style}) => {
  const fi = Math.min(fadeIn, w);
  const fo = Math.min(fadeOut, Math.max(0, w - fi));
  const y = (1 - vol) * 100; // 百分比
  return (
    <div className="audio-shape" style={style}>
      <svg className="audio-shape-svg" viewBox={`0 0 ${Math.max(1, w)} 100`} preserveAspectRatio="none">
        {/* 压暗的是斜坡上方那一块：淡入 = 从左下角升到音量线（越往右越响），淡出 = 从音量线降到右下角 */}
        {fi > 0 ? <polygon className="fade-mask" points={`0,0 0,100 ${fi},${y} ${fi},0`} /> : null}
        {fo > 0 ? <polygon className="fade-mask" points={`${w},0 ${w},100 ${w - fo},${y} ${w - fo},0`} /> : null}
        <polyline className="vol-line" points={`0,100 ${fi},${y} ${w - fo},${y} ${w},100`} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="fade-dot" style={{left: fi, top: 0}} title="左右拖改淡入长度" onPointerDown={onFade('in')} />
      <span className="fade-dot" style={{left: w - fo, top: 0}} title="左右拖改淡出长度" onPointerDown={onFade('out')} />
      <span className="vol-dot" style={{left: (fi + w - fo) / 2, top: `${y}%`}} title={`音量 ${Math.round(vol * 100)}%（上下拖改音量）`} onPointerDown={onVol} />
    </div>
  );
};

// 素材卡片拖到时间线时的数据类型（素材 id）
export const ASSET_MIME = 'application/x-studio-asset';

export const Timeline = ({ctx}) => {
  const {project, duration, getTime, seek, selection, select, store, feedback, zoom, setZoom, snapping, setSnapping, skimming, setSkimming, ops, fps} =
    ctx;
  const scrollRef = useRef(null);
  // 横向滚动位置写成 CSS 变量 --sl：音频片段的名字标签跟着滚动停在可见区域的左边（照剪映，片段开头滚出去了名字还看得见）
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const on = () => el.style.setProperty('--sl', `${el.scrollLeft}px`);
    on();
    el.addEventListener('scroll', on, {passive: true});
    return () => el.removeEventListener('scroll', on);
  }, []);
  const [width, setWidth] = useState(800);
  const [hoverT, setHoverT] = useState(null);
  const [marquee, setMarquee] = useState(null); // 框选矩形（tl-inner 坐标）
  const [dropTrack, setDropTrack] = useState(null); // 正在往哪条音频轨上拖文件
  const [dropVideo, setDropVideo] = useState(false); // 正在往主视频上拖素材卡片
  const [labelW, setLabelW] = useState(LABEL_W);
  // 老项目的音乐段没有 id：补上，才能单独选中 / 删除
  useEffect(() => {
    if (project.musicCues?.some((c) => !c.id)) store.update((p) => p.musicCues.forEach((c, i) => (c.id ??= `mc${i}`)), {record: false});
  }, [project.musicCues]);
  // 点轨道名选中整条轨（主视频 / 某条人声轨 / 音效 / 背景音乐）→ 属性面板调这条轨的整体音量
  const laneSel = (id) => (selection?.kind === 'lane' && selection.id === id ? ' sel' : '');
  const pickLane = (id) => (e) => {
    if (e.target.closest('button')) return;
    select({kind: 'lane', id});
  };
  const startLabelResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = LABEL_W;
    const move = (ev) => {
      const w = clampLabelW(w0 + ev.clientX - x0);
      LABEL_W = w;
      setLabelW(w);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        localStorage.setItem(LABEL_KEY, String(LABEL_W));
      } catch {}
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  useEffect(() => {
    const el = scrollRef.current;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pps = ((width - LABEL_W - 40) / duration) * zoom; // 每秒像素
  const clips = layoutClips(project);
  const trackCount = Math.max(1, ...project.overlays.map((o) => (o.track ?? 0) + 1)) + 1; // 多留一条空轨
  const xToTime = (clientX) => {
    const rect = scrollRef.current.getBoundingClientRect();
    return clamp((clientX - rect.left - LABEL_W + scrollRef.current.scrollLeft) / pps, 0, duration);
  };

  // 吸附点：播放头、片段边界、其他元素边界
  const snapPoints = (exceptId) => {
    const pts = [getTime(), 0];
    clips.forEach((c) => pts.push(c.start, c.start + c.duration));
    project.overlays.forEach((o) => o.id !== exceptId && pts.push(o.start, o.start + o.duration));
    project.subtitles.items.forEach((s) => s.id !== exceptId && pts.push(s.start, s.end));
    return pts;
  };
  const snap = (t, pts) => {
    if (!snapping) return t;
    let best = t;
    let bestD = 7 / pps;
    for (const p of pts) {
      const d = Math.abs(p - t);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  };

  const drag = (e, onMove) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    let started = false;
    const move = (ev) => {
      const dx = (ev.clientX - x0) / pps;
      if (!started) {
        if (Math.abs(ev.clientX - x0) < 3) return;
        store.beginGesture();
        started = true;
      }
      onMove(dx);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 选中的元素列表（单选 = 1 个，多选 = 框选 / ⇧点选的全部）
  const selList = !selection ? [] : selection.kind === 'multi' ? selection.items : [selection];
  const isSel = (kind, id) => selList.some((x) => x.kind === kind && x.id === id);
  const setSelList = (items) => select(items.length === 0 ? null : items.length === 1 ? items[0] : {kind: 'multi', items});

  // ⇧ / ⌘ 点击：加选或取消选中（剪映 / FCP 多选）
  const toggleSel = (e, kind, id) => {
    if (!(e.shiftKey || e.metaKey || e.ctrlKey)) return false;
    e.preventDefault();
    e.stopPropagation();
    setSelList(isSel(kind, id) ? selList.filter((x) => !(x.kind === kind && x.id === id)) : [...selList, {kind, id}]);
    return true;
  };

  // 多选时拖动其中一个：所有选中的动效 / 字幕一起平移（视频片段是首尾相接的，不跟着动）
  const dragGroup = (e, item) => {
    const movable = selList.filter((x) => range[x.kind]); // 视频片段 / 背景音乐不跟着整体平移
    const start = Object.fromEntries(
      movable.map(({kind, id}) => {
        const t = range[kind].list(project).find((x) => x.id === id);
        return [id, t ? range[kind].get(t) : null];
      }),
    );
    const minStart = Math.min(...Object.values(start).filter(Boolean).map(([s]) => s));
    const [s0] = range[item.kind].get(item.data);
    const pts = snapPoints(item.data.id);
    drag(e, (dx) => {
      let d = Math.max(-minStart, dx);
      if (snapping) d = snap(s0 + d, pts) - s0;
      d = Math.max(-minStart, d);
      store.update(
        (p) =>
          movable.forEach(({kind, id}) => {
            const t = range[kind].list(p).find((x) => x.id === id);
            if (t && start[id]) range[kind].set(t, start[id][0] + d, start[id][1] + d);
          }),
        {record: false},
      );
    });
  };

  const dragItem = (e, kind, item, mode) => {
    if (toggleSel(e, kind, item.id)) return;
    if (mode === 'move' && selList.length > 1 && isSel(kind, item.id)) return dragGroup(e, {kind, data: item});
    select({kind, id: item.id});
    const [s0, e0] = range[kind].get(item);
    const pts = snapPoints(item.id);
    drag(e, (dx) =>
      store.update(
        (p) => {
          const t = range[kind].list(p).find((x) => x.id === item.id);
          let s = s0;
          let en = e0;
          if (mode === 'move') {
            s = Math.max(0, s0 + dx);
            const snapped = snap(s, pts);
            const snappedEnd = snap(s + (e0 - s0), pts);
            s = snapped !== s ? snapped : snappedEnd - (e0 - s0);
            en = s + (e0 - s0);
          } else if (mode === 'start') s = clamp(snap(s0 + dx, pts), 0, e0 - 0.1);
          else en = Math.max(s0 + 0.1, snap(e0 + dx, pts));
          range[kind].set(t, s, en);
        },
        {record: false},
      ),
    );
  };

  const dragClip = (e, clip, mode) => {
    if (toggleSel(e, 'clip', clip.id)) return;
    select({kind: 'clip', id: clip.id});
    const asset = project.assets[clip.asset];
    drag(e, (dx) =>
      store.update(
        (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          // 声音另取的片段（clip.voice：口播配画面）：画面和声音一起裁，入点 / 出点挪多少声音也挪多少，不会对不上
          const v = clip.voice;
          const vDur = v ? p.assets[v.asset]?.duration ?? Infinity : Infinity;
          const sp = clip.speed ?? 1;
          if (mode === 'start') {
            let d = clamp(dx, -clip.in, clip.out - clip.in - 0.1);
            if (v) d = clamp(d, -v.in, v.out - v.in - 0.1);
            c.in = round2(clip.in + d);
            if (v) c.voice = {...v, in: round2(v.in + d / sp)};
          } else {
            let d = clamp(dx, clip.in + 0.1 - clip.out, asset.duration - clip.out);
            if (v) d = clamp(d, v.in + 0.1 - v.out, vDur - v.out);
            c.out = round2(clip.out + d);
            if (v) c.voice = {...v, out: round2(v.out + d / sp)};
          }
        },
        {record: false},
      ),
    );
  };

  // 点击 / 拖动空白处：移动播放头
  const scrub = (e) => {
    if (e.button !== 0) return;
    seek(xToTime(e.clientX));
    const move = (ev) => seek(xToTime(ev.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 轨道空白处：单击 = 移动播放头并取消选择；按住拖动 = 框选（⇧ / ⌘ 拖 = 在原有选择上加选）
  const laneDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const inner = scrollRef.current.querySelector('.tl-inner');
    const box = () => inner.getBoundingClientRect();
    const x0 = e.clientX - box().left;
    const y0 = e.clientY - box().top;
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    const base = add ? selList : [];
    let boxing = false;
    const move = (ev) => {
      const x1 = ev.clientX - box().left;
      const y1 = ev.clientY - box().top;
      if (!boxing) {
        if (Math.hypot(x1 - x0, y1 - y0) < 4) return;
        boxing = true;
      }
      const r = {left: Math.min(x0, x1), top: Math.min(y0, y1), right: Math.max(x0, x1), bottom: Math.max(y0, y1)};
      setMarquee(r);
      // 和框相交的元素都选中
      const b = box();
      const hit = [...inner.querySelectorAll('.item[data-kind]')]
        .filter((el) => {
          const q = el.getBoundingClientRect();
          return q.right - b.left > r.left && q.left - b.left < r.right && q.bottom - b.top > r.top && q.top - b.top < r.bottom;
        })
        .map((el) => ({kind: el.dataset.kind, id: el.dataset.id}));
      const merged = [...base.filter((x) => !hit.some((h) => h.kind === x.kind && h.id === x.id)), ...hit];
      setSelList(merged);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setMarquee(null);
      if (!boxing) {
        seek(xToTime(e.clientX));
        if (!add) select(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 预览轴：鼠标悬停时预览画面跟随，不移动播放头
  const onHover = (e) => {
    const rect = scrollRef.current.getBoundingClientRect();
    if (e.clientX - rect.left < LABEL_W || e.buttons) {
      setHoverT(null);
      return;
    }
    const t = xToTime(e.clientX);
    setHoverT(t);
    if (skimming) ctx.skimTo(t);
  };
  const onLeave = () => {
    setHoverT(null);
    ctx.endSkim();
  };

  // 双指捏合（Chrome 发出来的是带 ctrlKey 的 wheel）只缩放时间线，不缩放整个页面：
  // React 的 onWheel 是 passive 的、拦不住浏览器缩放，所以用原生监听（passive: false）；缩放时光标下面的那个时刻不动
  const ppsRef = useRef(pps);
  ppsRef.current = pps;
  const anchor = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const h = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left - LABEL_W;
      const t = (x + el.scrollLeft) / ppsRef.current;
      const factor = Math.exp(-e.deltaY * 0.01);
      setZoom((z) => {
        const nz = clamp(z * factor, 1, 40);
        anchor.current = {t, x};
        return nz;
      });
    };
    el.addEventListener('wheel', h, {passive: false});
    return () => el.removeEventListener('wheel', h);
  }, []);
  useLayoutEffect(() => {
    if (!anchor.current || !scrollRef.current) return;
    const {t, x} = anchor.current;
    anchor.current = null;
    scrollRef.current.scrollLeft = Math.max(0, t * pps - x);
  }, [pps]);
  const onWheel = () => {};

  // 刻度
  const stepChoices = [0.5, 1, 2, 5, 10, 15, 30, 60];
  const step = stepChoices.find((s) => s * pps >= 80) ?? 60;
  const ticks = [];
  for (let t = 0; t <= duration + 0.001; t += step) ticks.push(t);
  const minor = step / 5;

  const innerW = duration * pps + LABEL_W + 40;

  const Handles = ({onStart, onEnd}) => (
    <>
      <span className="h h-l" onPointerDown={onStart} />
      <span className="h h-r" onPointerDown={onEnd} />
    </>
  );

  // 音量线 / 淡入淡出圆点的拖动（背景音乐、视频片段自带的声音、分离出来的音频共用）
  // get(p) 取到要改的那一项（store.update 里的草稿），dur = 这段的长度（秒）
  const fadeDrag = (get, side, cur, other, dur, onSel) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    onSel?.();
    const key = side === 'in' ? 'fadeIn' : 'fadeOut';
    drag(e, (dx) => store.update((p) => (get(p)[key] = round2(clamp(cur + (side === 'in' ? dx : -dx), 0, Math.max(0, dur - other)))), {record: false}));
  };
  const volDrag = (get, v0, onSel) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    onSel?.();
    const y0 = e.clientY;
    let started = false;
    const move = (ev) => {
      if (!started) {
        store.beginGesture();
        started = true;
      }
      store.update((p) => (get(p).volume = Math.round(clamp(v0 - (ev.clientY - y0) / 100, 0, 1) * 100) / 100), {record: false});
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 音频轨编号：分离出来的音频默认 音频1，背景音乐默认 音频2；最下面多留一条空轨（拖文件上去就新开一轨）
  const musicTrack = (m) => m.track ?? 2;
  const usedTracks = [...(project.audioClips ?? []).map((m) => m.track ?? 1), ...(project.musicCues ?? []).map(musicTrack)];
  const maxTrack = Math.max(1, ...usedTracks);
  const audioTracks = Array.from({length: maxTrack + 1}, (_, k) => k + 1);
  // 这条轨是不是正在独听：它自己有声音、别的音频轨全静音
  const soloTrack = (n) => {
    const items = [...(project.musicCues ?? []).map((m) => [m, musicTrack(m)]), ...(project.audioClips ?? []).map((m) => [m, m.track ?? 1])];
    const mine = items.filter(([, t]) => t === n);
    const others = items.filter(([, t]) => t !== n);
    return mine.length > 0 && others.length > 0 && mine.some(([m]) => !m.muted) && others.every(([m]) => m.muted);
  };
  // 拖动音频片段：左右 = 改位置，上下 = 换到鼠标所在的那条音频轨
  const dragTrack = (e, onMove) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    let started = false;
    const laneAt = (y) => {
      for (const el of document.querySelectorAll('[data-audio-track]')) {
        const r = el.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) return Number(el.dataset.audioTrack);
      }
      return null;
    };
    const move = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - x0) < 3 && Math.abs(ev.clientY - e.clientY) < 6) return;
        store.beginGesture();
        started = true;
      }
      onMove((ev.clientX - x0) / pps, laneAt(ev.clientY));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 右键菜单（对齐剪映）：视频片段上右键 →「分离音频」
  const [menu, setMenu] = useState(null); // {x, y, items: [{label, run, disabled}]}
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('blur', close);
    };
  }, [menu]);
  // 右键菜单内容：复制 / 剪切 / 粘贴 / 删除 / 停用，视频片段多一个「分离音频」（照剪映的右键菜单）
  const LISTS = {overlay: (p) => p.overlays, subtitle: (p) => p.subtitles.items, clip: (p) => p.clips, sfx: (p) => p.sfx ?? [], musicCue: (p) => p.musicCues ?? [], audioClip: (p) => p.audioClips ?? []};
  const itemMenu = (e, kind, item) => {
    e.preventDefault();
    e.stopPropagation();
    const multi = selList.length > 1 && isSel(kind, item.id);
    const sel = multi ? {kind: 'multi', items: selList} : {kind, id: item.id};
    if (!multi) select(sel);
    const clipIds = multi ? selList.filter((x) => x.kind === 'clip').map((x) => x.id) : kind === 'clip' ? [item.id] : [];
    const hasSound = (id) => {
      const k = project.clips.find((x) => x.id === id);
      return k && (k.volume ?? 1) > 0;
    };
    const hideKey = kind === 'musicCue' || kind === 'audioClip' ? 'muted' : 'hidden';
    const hidden = !!item[hideKey];
    const items = [
      {label: '复制', key: '⌘ C', run: () => ops.copy(false, sel), disabled: multi},
      {label: '剪切', key: '⌘ X', run: () => ops.copy(true, sel), disabled: multi},
      {label: '粘贴（到播放头）', key: '⌘ V', run: () => ops.paste(), disabled: !ops.hasClipboard()},
      {label: multi ? `删除（${selList.length} 个）` : '删除', key: '⌫', run: () => ops.remove(sel)},
    ];
    if (clipIds.length)
      items.push(
        {sep: true},
        {label: clipIds.length > 1 ? `分离音频（${clipIds.length} 段）` : '分离音频', key: '⇧ ⌃ S', run: () => ops.detachAudio(clipIds), disabled: !clipIds.some(hasSound)},
        {label: '分离全部片段的音频', run: () => ops.detachAudio(project.clips.map((x) => x.id)), disabled: !project.clips.some((x) => hasSound(x.id))},
      );
    if (kind !== 'clip' && !multi)
      items.push({sep: true}, {label: hidden ? (hideKey === 'muted' ? '取消静音' : '启用') : hideKey === 'muted' ? '静音' : '停用', key: 'V', run: () => store.update((p) => {
        const t = LISTS[kind](p).find((x) => x.id === item.id);
        if (t) t[hideKey] = !hidden;
      })});
    setMenu({x: e.clientX, y: e.clientY, items});
  };
  const clipMenu = (e, c) => itemMenu(e, 'clip', c);

  const trackHidden = (tr) => {
    const items = project.overlays.filter((o) => (o.track ?? 0) === tr);
    return items.length > 0 && items.every((o) => o.hidden);
  };
  const toggleTrack = (tr) => {
    const hide = !trackHidden(tr);
    store.update((p) => p.overlays.forEach((o) => (o.track ?? 0) === tr && (o.hidden = hide)));
  };

  return (
    <section className="timeline">
      <div className="tl-resize" onPointerDown={ctx.startResize} title="拖动调整时间线高度" />
      <div className="tl-toolbar">
        <ToolBtn icon="undo" title="撤销 ⌘Z" onClick={store.undo} />
        <ToolBtn icon="redo" title="重做 ⌘⇧Z" onClick={store.redo} />
        <span className="sep" />
        <ToolBtn icon="split" title="分割 ⌘B（选中元素；没选中则分割视频）" onClick={() => ops.split()} />
        <ToolBtn icon="splitAll" title="全部分割 ⇧⌘B" onClick={() => ops.split(true)} />
        <ToolBtn icon="trimLeft" title="向左裁剪 Q" onClick={() => ops.trim('left')} />
        <ToolBtn icon="trimRight" title="向右裁剪 W" onClick={() => ops.trim('right')} />
        <ToolBtn icon="trash" title={selList.length > 1 ? `删除选中的 ${selList.length} 个 ⌫` : '删除 ⌫'} onClick={() => ops.remove()} disabled={!selection} />
        <span className="spacer" />
        <ToolBtn icon="magnet" title={`自动吸附 N（${snapping ? '开' : '关'}）`} on={snapping} onClick={() => setSnapping(!snapping)} />
        <ToolBtn icon="skim" title={`预览轴 S（${skimming ? '开' : '关'}）`} on={skimming} onClick={() => setSkimming(!skimming)} />
        <span className="sep" />
        <ToolBtn icon="zoomOut" title="缩小 ⌘-" onClick={() => setZoom((z) => clamp(z / 1.25, 1, 40))} />
        <input type="range" min={1} max={40} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        <ToolBtn icon="zoomIn" title="放大 ⌘=" onClick={() => setZoom((z) => clamp(z * 1.25, 1, 40))} />
      </div>
      <div className="tl-scroll" ref={scrollRef} style={{'--label-w': `${labelW}px`}} onWheel={onWheel} onPointerMove={onHover} onPointerLeave={onLeave}>
        <div className="tl-inner" style={{width: innerW}}>
          <div className="lane ruler">
            <div className="lane-label">
              <div className="label-resize" title="拖动调整标签列宽度" onPointerDown={startLabelResize} />
            </div>
            <div className="lane-body" onPointerDown={scrub}>
              {ticks.map((t) => (
                <span key={t} className="tick" style={{left: t * pps}}>
                  {fmt(t, false)}
                </span>
              ))}
              {ticks.flatMap((t) =>
                [1, 2, 3, 4].map((i) => <span key={`${t}-${i}`} className="tick-minor" style={{left: (t + i * minor) * pps}} />),
              )}
              {feedback.map((f) => (
                <span
                  key={f.id}
                  className={`fb-marker ${f.status}`}
                  style={{left: f.time * pps}}
                  title={`反馈：${f.text}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    seek(f.time);
                    ctx.setRightTab('feedback');
                  }}
                />
              ))}
            </div>
          </div>

          <div className="tracks">
            {Array.from({length: trackCount}, (_, i) => trackCount - 1 - i).map((tr) => (
              <div className="lane fx-lane" key={tr}>
                <div className="lane-label">
                  <span className="lane-ico" title={`动效 ${tr + 1}`}><Icon name="fx" size={15} /><sub>{tr + 1}</sub></span>
                  <button className="lane-btn" title="显示 / 隐藏这条轨道" onClick={() => toggleTrack(tr)}>
                    <Icon name={trackHidden(tr) ? 'eyeOff' : 'eye'} size={14} />
                  </button>
                </div>
                <div className="lane-body" onPointerDown={laneDown}>
                  {project.overlays
                    .filter((o) => (o.track ?? 0) === tr && !COVER_TYPES.has(o.type))
                    .map((o) => (
                      <div
                        key={o.id}
                        className={`item fx ${isSel('overlay', o.id) ? 'sel' : ''} ${o.hidden ? 'hidden' : ''} ${ctx.flash?.has(o.id) ? 'ai-flash' : ''}`}
                        data-kind="overlay"
                        data-id={o.id}
                        style={{left: o.start * pps, width: o.duration * pps}}
                        onPointerDown={(e) => dragItem(e, 'overlay', o, 'move')}
                      onContextMenu={(e) => itemMenu(e, 'overlay', o)}
                        title={EFFECTS[o.type]?.label}
                      >
                        <span className="item-text">
                          <b>{EFFECTS[o.type]?.label}</b> {o.params.title || o.params.text || o.params.items || (o.params.left ?? '') + (o.params.right ?? '')}
                        </span>
                        <Handles onStart={(e) => dragItem(e, 'overlay', o, 'start')} onEnd={(e) => dragItem(e, 'overlay', o, 'end')} />
                      </div>
                    ))}
                </div>
              </div>
            ))}

            <div className="lane sub-lane">
              <div className="lane-label">
                <span className="lane-ico" title="字幕"><Icon name="tt" size={16} /></span>
                <button
                  className="lane-btn"
                  title="显示 / 隐藏字幕"
                  onClick={() => store.update((p) => (p.subtitles.enabled = p.subtitles.enabled === false))}
                >
                  <Icon name={project.subtitles.enabled === false ? 'eyeOff' : 'eye'} size={14} />
                </button>
              </div>
              <div className="lane-body" onPointerDown={laneDown}>
                {project.subtitles.items.map((s) => (
                  <div
                    key={s.id}
                    className={`item sub ${isSel('subtitle', s.id) ? 'sel' : ''} ${project.subtitles.enabled === false || s.hidden ? 'hidden' : ''} ${ctx.flash?.has(s.id) ? 'ai-flash' : ''}`}
                    data-kind="subtitle"
                    data-id={s.id}
                    style={{left: s.start * pps, width: (s.end - s.start) * pps}}
                    onPointerDown={(e) => dragItem(e, 'subtitle', s, 'move')}
                      onContextMenu={(e) => itemMenu(e, 'subtitle', s)}
                    title={s.text}
                  >
                    <span className="item-text">{s.text}</span>
                    <Handles onStart={(e) => dragItem(e, 'subtitle', s, 'start')} onEnd={(e) => dragItem(e, 'subtitle', s, 'end')} />
                  </div>
                ))}
              </div>
            </div>

            <div className="lane broll-lane">
              <div className="lane-label">
                <span className="lane-ico" title="B roll（盖在主视频上的画面）"><Icon name="video" size={16} /><sub>B</sub></span>
              </div>
              <div className="lane-body" onPointerDown={laneDown}>
                {project.overlays
                  .filter((o) => COVER_TYPES.has(o.type))
                  .map((o) => {
                    const a = o.params.asset ? project.assets[o.params.asset] : null;
                    const w = o.duration * pps;
                    const n = a ? Math.max(1, Math.ceil(w / 96)) : 0;
                    const img = !a && (o.params.image || o.params.portrait || o.params.photo);
                    const label = o.type === 'broll' ? (a?.name ?? o.params.asset) : `${EFFECTS[o.type]?.label ?? o.type}${o.params.title ? ' ' + o.params.title : ''}`;
                    return (
                      <div
                        key={o.id}
                        className={`item broll ${isSel('overlay', o.id) ? 'sel' : ''} ${o.hidden ? 'hidden' : ''} ${ctx.flash?.has(o.id) ? 'ai-flash' : ''}`}
                        data-kind="overlay"
                        data-id={o.id}
                        style={{left: o.start * pps, width: w}}
                        onPointerDown={(e) => dragItem(e, 'overlay', o, 'move')}
                      onContextMenu={(e) => itemMenu(e, 'overlay', o)}
                        title={a ? `${label} · 从 ${o.params.from ?? 0}s` : label}
                      >
                        <div className={`broll-frames ${o.type !== 'broll' ? 'cover' : ''}`}>
                          {Array.from({length: n}, (_, i) => {
                            const t = Math.max(0, (o.params.from ?? 0) + ((i * 96) / pps) * (o.params.speed ?? 1));
                            return <span key={i} style={{left: i * 96, backgroundImage: `url(${fileUrl(`@frame/${o.params.asset}/${t.toFixed(1)}.jpg`)})`}} />;
                          })}
                          {img ? <span style={{left: 0, backgroundImage: `url(${fileUrl(img)})`}} /> : null}
                        </div>
                        <span className="item-text">{label}</span>
                        <Handles onStart={(e) => dragItem(e, 'overlay', o, 'start')} onEnd={(e) => dragItem(e, 'overlay', o, 'end')} />
                      </div>
                    );
                  })}
              </div>
            </div>

            <div
              className={`lane video-lane ${dropVideo ? 'drop-over' : ''}`}
              // 素材卡片拖到主视频上：插在松手位置所在片段的后面（照剪映）
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes(ASSET_MIME)) {
                  e.preventDefault();
                  setDropVideo(true);
                }
              }}
              onDragLeave={() => setDropVideo(false)}
              onDrop={(e) => {
                setDropVideo(false);
                const id = e.dataTransfer.getData(ASSET_MIME);
                if (!id) return;
                e.preventDefault();
                ops.dropAsset(id, xToTime(e.clientX));
              }}
            >
              <div className={`lane-label clickable${laneSel('main')}`} onClick={pickLane('main')} title="点一下选中整条轨，右边可以调整体音量">
                <span className="lane-ico" title="主视频"><Icon name="video" size={16} /></span>
                <button className="lane-btn" title="静音 / 取消静音" onClick={() => store.update((p) => (p.muted = !p.muted))}>
                  <Icon name={project.muted ? 'mute' : 'sound'} size={14} />
                </button>
              </div>
              <div className="lane-body" onPointerDown={laneDown}>
                {clips.map((c) => {
                  const a = project.assets[c.asset];
                  const w = c.duration * pps;
                  const n = Math.ceil(w / THUMB_W);
                  const total = Math.ceil(a.duration);
                  return (
                    <div
                      key={c.id}
                      className={`item clip ${isSel('clip', c.id) ? 'sel' : ''} ${ctx.flash?.has(c.id) ? 'ai-flash' : ''}`}
                      data-kind="clip"
                      data-id={c.id}
                      style={{left: c.start * pps, width: w}}
                      onContextMenu={(e) => clipMenu(e, c)}
                      onPointerDown={(e) => {
                        if (e.button === 2) return;
                        e.stopPropagation();
                        if (toggleSel(e, 'clip', c.id)) return;
                        select({kind: 'clip', id: c.id});
                      }}
                    >
                      <div className="clip-head">
                        <span>{a.name}</span>
                        <span className="muted">{tc(c.duration, fps)}</span>
                      </div>
                      <div className="thumbs">
                        {!a.thumbs &&
                          Array.from({length: Math.max(1, Math.ceil(w / 96))}, (_, i) => (
                            <span key={i} className="frame" style={{left: i * 96, width: 96, backgroundImage: `url(${fileUrl(`@frame/${c.asset}/${Math.max(0, c.in + (i * 96) / pps).toFixed(1)}.jpg`)})`}} />
                          ))}
                        {a.thumbs &&
                          Array.from({length: n}, (_, i) => {
                            const idx = Math.min(total - 1, Math.floor(c.in + (i * THUMB_W) / pps));
                            return (
                              <span
                                key={i}
                                style={{
                                  left: i * THUMB_W,
                                  backgroundImage: `url(${fileUrl(a.thumbs)})`,
                                  backgroundSize: `${total * THUMB_W}px ${THUMB_H}px`,
                                  backgroundPosition: `-${idx * THUMB_W}px 0`,
                                }}
                              />
                            );
                          })}
                      </div>
                      {/* 波形画真正在响的那条声音：片段带 voice（画面和声音来自不同素材）时画人声素材的波形、按人声的入出点对位，不画画面素材自己的声音 */}
                      {(() => {
                        const va = c.voice ? project.assets[c.voice.asset] : null;
                        const wsrc = c.voice ? va?.wave : a.wave;
                        if (!wsrc || c.detached) return null; // 音频已分离：波形在下面的「音频」轨上
                        const wdur = c.voice ? va.duration : a.duration;
                        const win = c.voice ? c.voice.in : c.in;
                        return (
                          <div
                            className={`wave ${project.muted ? 'muted-wave' : ''}`}
                            style={{
                              backgroundImage: `url(${fileUrl(wsrc)})`,
                              backgroundSize: `${wdur * pps}px 100%`,
                              backgroundPosition: `-${win * pps}px 0`,
                            }}
                          />
                        );
                      })()}
                      {(c.volume ?? 1) > 0 ? (
                        <AudioShape
                          style={{top: 'auto', height: 18}}
                          w={w}
                          fadeIn={(c.fadeIn ?? 0) * pps}
                          fadeOut={(c.fadeOut ?? 0) * pps}
                          vol={Math.min(1, c.volume ?? 1)}
                          onFade={(side) => fadeDrag((p) => p.clips.find((x) => x.id === c.id), side, side === 'in' ? c.fadeIn ?? 0 : c.fadeOut ?? 0, side === 'in' ? c.fadeOut ?? 0 : c.fadeIn ?? 0, c.duration, () => select({kind: 'clip', id: c.id}))}
                          onVol={volDrag((p) => p.clips.find((x) => x.id === c.id), Math.min(1, c.volume ?? 1), () => select({kind: 'clip', id: c.id}))}
                        />
                      ) : c.detached ? (
                        <div className="detached-note">音频已分离</div>
                      ) : null}
                      <Handles onStart={(e) => dragClip(e, c, 'start')} onEnd={(e) => dragClip(e, c, 'end')} />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 音频轨：不分「背景音乐 / 音频」，统一叫 音频1、音频2、音频3…，在主视频正下方。
                一般 音频1 放口播（右键视频片段「分离音频」出来的），音频2、音频3 各放一段背景音乐。
                每段可以拖动（上下拖 = 换到别的音频轨）、拉两头裁剪、白点调音量和淡入淡出；最下面总留一条空轨，把音乐文件拖上去就新开一轨 */}
            {audioTracks.map((n) => {
              const mus = (project.musicCues ?? []).map((m, i) => [m, i]).filter(([m]) => musicTrack(m) === n);
              const auds = (project.audioClips ?? []).filter((m) => (m.track ?? 1) === n);
              const all = [...mus.map(([m]) => m), ...auds];
              return (
                <div
                  key={n}
                  data-audio-track={n}
                  className={`lane music-lane audio-track ${dropTrack === n ? 'drop-over' : ''}`}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes(ASSET_MIME) || [...e.dataTransfer.items].some((it) => it.kind === 'file')) {
                      e.preventDefault();
                      setDropTrack(n);
                    }
                  }}
                  onDragLeave={() => setDropTrack(null)}
                  onDrop={(e) => {
                    setDropTrack(null);
                    const aid = e.dataTransfer.getData(ASSET_MIME);
                    if (aid) {
                      e.preventDefault();
                      return ops.dropAsset(aid, xToTime(e.clientX), n);
                    }
                    if (!e.dataTransfer.files.length) return;
                    e.preventDefault();
                    ops.addMusicFiles(e.dataTransfer.files, Math.max(0, xToTime(e.clientX)), n);
                  }}
                >
                  <div className="lane-label" title="把音乐文件拖到这条轨上；上下拖动音频片段可以换轨">
                    <span className="lane-ico" title={`音频${n}`}><Icon name="audioTrack" size={16} /><sub>{n}</sub></span>
                    {all.length ? (
                      <button
                        className="lane-btn"
                        title="这条轨全部静音 / 取消"
                        onClick={() =>
                          store.update((p) => {
                            const items = [...(p.musicCues ?? []).filter((m) => musicTrack(m) === n), ...(p.audioClips ?? []).filter((m) => (m.track ?? 1) === n)];
                            const allMuted = items.every((c) => c.muted);
                            items.forEach((c) => (c.muted = !allMuted));
                          })
                        }
                      >
                        <Icon name={all.every((c) => c.muted) ? 'mute' : 'sound'} size={14} />
                      </button>
                    ) : null}
                    {all.length ? (
                      <button
                        className={`lane-btn solo ${soloTrack(n) ? 'on' : ''}`}
                        title="独听这条轨（其他音频轨静音；再点一下全部恢复）"
                        onClick={() =>
                          store.update((p) => {
                            const items = [...(p.musicCues ?? []).map((m) => [m, musicTrack(m)]), ...(p.audioClips ?? []).map((m) => [m, m.track ?? 1])];
                            const on = soloTrack(n);
                            items.forEach(([m, t]) => (m.muted = on ? false : t !== n));
                          })
                        }
                      >
                        S
                      </button>
                    ) : null}
                  </div>
                  <div className="lane-body" onPointerDown={laneDown}>
                    {!all.length ? <div className="lane-hint">把音频文件（mp3 / m4a / wav / aac / flac / aif）拖到这里</div> : null}
                    {auds.map((m) => {
                      const dur = m.out - m.in;
                      const sel = () => select({kind: 'audioClip', id: m.id});
                      const get = (p) => p.audioClips.find((x) => x.id === m.id);
                      const move = (e) => {
                        if (e.button === 2) return;
                        if (toggleSel(e, 'audioClip', m.id)) return;
                        sel();
                        dragTrack(e, (dx, tr) =>
                          store.update((p) => {
                            const c = get(p);
                            c.at = round2(Math.max(0, snap(m.at + dx, snapPoints(m.id))));
                            if (tr) c.track = tr;
                          }, {record: false}),
                        );
                      };
                      const trim = (side) => (e) => {
                        sel();
                        const fileDur = m.fileDur ?? Infinity;
                        drag(e, (dx) =>
                          store.update((p) => {
                            const c = get(p);
                            if (side === 'start') {
                              const d = clamp(dx, Math.max(-m.in, -m.at), dur - 0.1);
                              c.at = round2(m.at + d);
                              c.in = round2(m.in + d);
                            } else c.out = round2(clamp(m.out + dx, m.in + 0.1, fileDur));
                          }, {record: false}),
                        );
                      };
                      return (
                        <div
                          key={m.id}
                          className={`item audio-clip ${m.muted ? 'muted' : ''} ${isSel('audioClip', m.id) ? 'sel' : ''}`}
                          style={{left: m.at * pps, width: dur * pps, '--x': `${m.at * pps}px`}}
                          title={`${m.label ?? '音频'} · 音量 ${Math.round((m.volume ?? 1) * 100)}%${m.muted ? ' · 已静音（V 打开）' : ''}`}
                          onPointerDown={move}
                          onContextMenu={(e) => itemMenu(e, 'audioClip', m)}
                        >
                          <div className="clip-head">
                            <span>{m.label ?? '音频'}</span>
                            <span className="muted">{Math.round((m.volume ?? 1) * 100)}%</span>
                          </div>
                          <CueWave src={m.src} from={m.in} pps={pps} muted={m.muted} />
                          <AudioShape
                            w={dur * pps}
                            fadeIn={(m.fadeIn ?? 0) * pps}
                            fadeOut={(m.fadeOut ?? 0) * pps}
                            vol={m.volume ?? 1}
                            onFade={(side) => fadeDrag(get, side, side === 'in' ? m.fadeIn ?? 0 : m.fadeOut ?? 0, side === 'in' ? m.fadeOut ?? 0 : m.fadeIn ?? 0, dur, sel)}
                            onVol={volDrag(get, m.volume ?? 1, sel)}
                          />
                          <Handles onStart={trim('start')} onEnd={trim('end')} />
                        </div>
                      );
                    })}
                    {mus.map(([m, i]) => {
                      const name = m.name ?? m.src.split('/').pop().replace(/\.[^.]+$/, '');
                      const mid = m.id ?? `mc${i}`;
                      const sel = () => select({kind: 'musicCue', id: mid});
                      const get = (p) => p.musicCues[i];
                      const moveCue = (e) => {
                        if (e.target.classList.contains('h') || e.button === 2) return;
                        if (toggleSel(e, 'musicCue', mid)) return;
                        sel();
                        dragTrack(e, (dx, tr) =>
                          store.update((p) => {
                            const c = get(p);
                            c.at = round2(Math.max(0, snap(m.at + dx, snapPoints(mid))));
                            if (tr) c.track = tr;
                          }, {record: false}),
                        );
                      };
                      const trim = (side) => (e) => {
                        sel();
                        const o = {...m};
                        const fileDur = m.fileDur ?? Infinity;
                        drag(e, (dx) =>
                          store.update((p) => {
                            const c = get(p);
                            if (side === 'start') {
                              const d = clamp(dx, -(o.from ?? 0), o.dur - 0.3);
                              const d2 = Math.max(d, -o.at);
                              c.at = round2(o.at + d2);
                              c.from = round2((o.from ?? 0) + d2);
                              c.dur = round2(o.dur - d2);
                            } else c.dur = round2(clamp(o.dur + dx, 0.3, fileDur - (o.from ?? 0)));
                          }, {record: false}),
                        );
                      };
                      return (
                        <div
                          key={mid}
                          className={`item music ${m.muted ? 'muted' : ''} ${isSel('musicCue', mid) ? 'sel' : ''}`}
                          style={{left: m.at * pps, width: m.dur * pps, '--x': `${m.at * pps}px`}}
                          title={`${name} · 从音乐的 ${m.from ?? 0}s 起 · 音量 ${Math.round((m.volume ?? 0.15) * 100)}%${m.muted ? ' · 已静音（V 打开）' : ''}`}
                          onPointerDown={moveCue}
                          onContextMenu={(e) => itemMenu(e, 'musicCue', m)}
                        >
                          <div className="clip-head">
                            <span>♪ {name}</span>
                            <span className="muted">{Math.round((m.volume ?? 0.15) * 100)}%</span>
                          </div>
                          <CueWave src={m.src} from={m.from ?? 0} pps={pps} muted={m.muted} />
                          <AudioShape
                            w={m.dur * pps}
                            fadeIn={(m.fadeIn ?? 1) * pps}
                            fadeOut={(m.fadeOut ?? 1.5) * pps}
                            vol={m.volume ?? 0.15}
                            onFade={(side) => fadeDrag(get, side, side === 'in' ? m.fadeIn ?? 1 : m.fadeOut ?? 1.5, side === 'in' ? m.fadeOut ?? 1.5 : m.fadeIn ?? 1, m.dur, sel)}
                            onVol={volDrag(get, m.volume ?? 0.15, sel)}
                          />
                          <Handles onStart={trim('start')} onEnd={trim('end')} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {(project.voiceTracks ?? []).map((t) => {
              const sync = project.assets[t.asset]?.syncTo;
              const anyMuted = project.voiceTracks.some((x) => !x.muted) && project.voiceTracks.filter((x) => !x.muted).length === 1 && !t.muted;
              return (
                <div className={`lane voice-lane ${t.muted ? 'off' : ''}`} key={t.id}>
                  <div className={`lane-label clickable${laneSel(`voice:${t.id}`)}`} onClick={pickLane(`voice:${t.id}`)} title="点一下选中整条轨，右边可以调整体音量">
                    <span title={t.label}>{t.label}</span>
                    <button className="lane-btn" title="静音 / 取消静音" onClick={() => store.update((p) => (p.voiceTracks.find((x) => x.id === t.id).muted = !t.muted))}>
                      <Icon name={t.muted ? 'mute' : 'sound'} size={14} />
                    </button>
                    <button className={`lane-btn solo ${anyMuted ? 'on' : ''}`} title="独听这一条（其他人声轨静音）" onClick={() => store.update((p) => p.voiceTracks.forEach((x) => (x.muted = x.id !== t.id)))}>
                      S
                    </button>
                  </div>
                  <div className="lane-body" onPointerDown={laneDown}>
                    {clips
                      .filter((c) => c.voice)
                      .map((c) => {
                        const off = t.asset === c.voice.asset ? 0 : sync?.asset === c.voice.asset ? sync.offset : 0;
                        return (
                          <div
                            key={c.id}
                            className={`item voice ${t.muted ? 'hidden' : ''} ${isSel('clip', c.id) ? 'sel' : ''}`}
                            style={{left: c.start * pps, width: c.duration * pps}}
                            title={`${t.label} · 拉两头裁剪这一段（画面跟着一起裁）`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (toggleSel(e, 'clip', c.id)) return;
                              select({kind: 'clip', id: c.id});
                            }}
                          >
                            <Handles onStart={(e) => dragClip(e, c, 'start')} onEnd={(e) => dragClip(e, c, 'end')} />
                            {t.wave ? (
                              <div className={`wave ${t.muted ? 'muted-wave' : ''}`} style={{backgroundImage: `url(${fileUrl(t.wave)})`, backgroundSize: `${(t.duration ?? 1) * pps}px 100%`, backgroundPosition: `-${(c.voice.in + off) * pps}px 0`}} />
                            ) : null}
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })}

            {project.sfx?.length ? (
              <div className="lane sfx-lane">
                <div className={`lane-label clickable${laneSel('sfx')}`} onClick={pickLane('sfx')} title="点一下选中整条轨，右边可以调整体音量">
                  <span className="lane-ico" title="音效"><Icon name="wave" size={16} /></span>
                  <button className="lane-btn" title="静音 / 取消静音" onClick={() => store.update((p) => (p.sfxMuted = !p.sfxMuted))}>
                    <Icon name={project.sfxMuted ? 'mute' : 'sound'} size={14} />
                  </button>
                </div>
                <div className="lane-body">
                  {project.sfx.map((x) => (
                    <div
                      key={x.id}
                      className={`item sfx ${project.sfxMuted || x.hidden ? 'muted' : ''} ${isSel('sfx', x.id) ? 'sel' : ''} ${ctx.flash?.has(x.id) ? 'ai-flash' : ''}`}
                      style={{left: x.at * pps, width: Math.max(6, (x.dur ?? 2) * pps)}}
                      title={`${x.name} · ${tc(x.at, fps)} · 音量 ${x.volume}${x.hidden ? ' · 已隐藏（V 显示）' : ''}`}
                      onPointerDown={(e) => dragItem(e, 'sfx', x, 'move')}
                      onContextMenu={(e) => itemMenu(e, 'sfx', x)}
                    >
                      <span className="item-text">♫ {x.name.replace(/^.*\//, '').replace(/\.[^.]+$/, '')}</span>
                      <Handles onStart={(e) => dragItem(e, 'sfx', x, 'start')} onEnd={(e) => dragItem(e, 'sfx', x, 'end')} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {project.music?.src ? (
              <div className="lane music-lane">
                <div className={`lane-label clickable${laneSel('music')}`} onClick={pickLane('music')} title="点一下选中整条轨，右边可以调整体音量">
                  <span>♪</span>
                  <button className="lane-btn" title="静音 / 取消静音" onClick={() => store.update((p) => (p.music.muted = !p.music.muted))}>
                    <Icon name={project.music.muted ? 'mute' : 'sound'} size={14} />
                  </button>
                </div>
                <div className="lane-body">
                  {(() => {
                    const end = clips.length ? clips[clips.length - 1].start + clips[clips.length - 1].duration : 0;
                    const m = project.music;
                    const name = (m.source ?? m.src).split('/').pop().replace(/\.[^.]+$/, '');
                    return (
                      <div
                        className={`item music ${m.muted ? 'muted' : ''} ${isSel('music', 'music') ? 'sel' : ''}`}
                        style={{left: 0, width: end * pps}}
                        title={`${name} · 从 ${m.from ?? 0}s 开始 · 音量 ${m.volume ?? 1}${m.muted ? ' · 已隐藏（V 显示）' : ''}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (toggleSel(e, 'music', 'music')) return;
                          select({kind: 'music', id: 'music'});
                        }}
                      >
                        <div className="clip-head">
                          <span>♪ {name}</span>
                          <span className="muted">音量 {Math.round((m.volume ?? 1) * 100)}% · 淡入 {m.fadeIn ?? 1}s / 淡出 {m.fadeOut ?? 2}s</span>
                        </div>
                        {m.wave ? (
                          <div
                            className={`wave ${m.muted ? 'muted-wave' : ''}`}
                            style={{backgroundImage: `url(${fileUrl(m.wave)})`, backgroundSize: `${(m.waveDur ?? end) * pps}px 100%`, backgroundPosition: '0 0'}}
                          />
                        ) : null}
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : null}
          </div>

          {menu && (
            <div
              className="ctx-menu"
              // 靠近窗口底部 / 右边时往上 / 往左弹，不被窗口切掉（时间线在最下面，几乎总要往上弹）
              style={(() => {
                const h = menu.items.reduce((n, it) => n + (it.sep ? 9 : 32), 10);
                return {left: Math.min(menu.x, window.innerWidth - 230), top: menu.y + h > window.innerHeight - 8 ? Math.max(8, menu.y - h) : menu.y};
              })()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {menu.items.map((it, i) =>
                it.sep ? (
                  <div key={`sep${i}`} className="ctx-sep" />
                ) : (
                  <button
                    key={it.label}
                    disabled={it.disabled}
                    onClick={() => {
                      setMenu(null);
                      it.run();
                    }}
                  >
                    <span>{it.label}</span>
                    {it.key ? <span className="ctx-key">{it.key}</span> : null}
                  </button>
                ),
              )}
            </div>
          )}
          {marquee && (
            <div
              className="marquee"
              style={{left: marquee.left, top: marquee.top, width: marquee.right - marquee.left, height: marquee.bottom - marquee.top}}
            />
          )}
          {hoverT !== null && skimming && (
            <div className="skimmer" style={{left: LABEL_W + hoverT * pps}}>
              <span className="skimmer-label">{tc(hoverT, fps)}</span>
            </div>
          )}
          <Playhead pps={pps} fps={fps} />
        </div>
      </div>
    </section>
  );
};
