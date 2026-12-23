import {Player} from '@remotion/player';
import {prefetch} from 'remotion';
import {useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {api, eventsUrl, mediaBase, setMediaRev} from './lib/api.js';
import {playhead} from './lib/playhead.js';
import {diffProjects} from './lib/changes.js';
import {clamp, isTyping, round2, uid} from './lib/util.js';
import {EFFECTS} from './remotion/effects/index.js';
import {Main} from './remotion/Main.jsx';
import {mediaSegments} from './remotion/effects/media.js';
import {layoutClips, projectDuration, videoDuration} from './remotion/timeline.js';
import {Setup} from './ui/Home.jsx';
import {LeftPanel, RightPanel} from './ui/Inspector.jsx';
import {ExportDialog} from './ui/ExportDialog.jsx';
import {FullscreenBar, useFullscreen} from './ui/FullscreenBar.jsx';
import {PositionHandle} from './ui/PositionHandle.jsx';
import {Timeline} from './ui/Timeline.jsx';
import {TopBar} from './ui/TopBar.jsx';
import {Transport} from './ui/Transport.jsx';

// project.json 的本地状态：撤销/重做 + 自动保存 + 接收外部修改
function useProjectStore(toast) {
  const [project, setProject] = useState(null);
  const ref = useRef(null);
  const hist = useRef({past: [], future: []});
  const timer = useRef();
  const [saveState, setSaveState] = useState('saved');
  const last = useRef({t: 0, el: null});

  const pending = useRef(null); // 还没写到磁盘的那一版
  const save = (p) => {
    setSaveState('saving');
    clearTimeout(timer.current);
    pending.current = p;
    timer.current = setTimeout(() => {
      pending.current = null;
      api.put('project', p).then(() => setSaveState('saved'));
    }, 250);
  };
  // 刷新 / 关页面时，还没来得及存的修改立刻存掉
  useEffect(() => {
    const flush = () => {
      if (!pending.current) return;
      clearTimeout(timer.current);
      const body = JSON.stringify(pending.current);
      pending.current = null;
      fetch(`/api/p/${encodeURIComponent(new URLSearchParams(location.search).get('p'))}/project`, {method: 'PUT', body, keepalive: body.length < 60000});
    };
    const warn = (e) => {
      if (pending.current && JSON.stringify(pending.current).length >= 60000) {
        flush();
        e.preventDefault();
        e.returnValue = '';
      } else flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', warn);
    };
  }, []);
  const set = (next, {record = true, persist = true} = {}) => {
    // 同一个控件上的连续改动（拖滑块、连续打字）合并成一步撤销
    const el = document.activeElement;
    const now = Date.now();
    const merge = el && el !== document.body && el === last.current.el && now - last.current.t < 800;
    if (record) last.current = {t: now, el};
    if (record && ref.current && !merge) {
      hist.current.past.push(ref.current);
      if (hist.current.past.length > 300) hist.current.past.shift();
      hist.current.future = [];
    }
    ref.current = next;
    setProject(next);
    if (persist) save(next);
  };

  const api_ = useMemo(
    () => ({
      load: (p) => {
        ref.current = p;
        setProject(p);
      },
      update: (fn, opts) => {
        const next = structuredClone(ref.current);
        fn(next);
        set(next, opts);
      },
      // 拖拽等连续操作：开始时记一次历史，过程中不再记录
      beginGesture: () => {
        last.current = {t: 0, el: null};
        hist.current.past.push(ref.current);
        hist.current.future = [];
      },
      external: (p, msg = 'AI 更新了项目') => {
        set(p, {persist: false});
        if (msg) toast(msg);
      },
      undo: () => {
        const h = hist.current;
        last.current = {t: 0, el: null};
        if (!h.past.length) return toast('没有可撤销的操作');
        toast('已撤销');
        h.future.push(ref.current);
        set(h.past.pop(), {record: false});
      },
      redo: () => {
        const h = hist.current;
        last.current = {t: 0, el: null};
        if (!h.future.length) return toast('没有可重做的操作');
        toast('已重做');
        h.past.push(ref.current);
        set(h.future.pop(), {record: false});
      },
      get: () => ref.current,
    }),
    [],
  );
  return {project, saveState, ...api_};
}

export function App() {
  const [toasts, setToasts] = useState([]);
  // toast(文字, {action: 点击时做什么, ms: 显示多久})
  const toast = useCallback((text, {action = null, ms = 2600} = {}) => {
    const id = uid();
    setToasts((t) => [...t, {id, text, action}]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);

  const store = useProjectStore(toast);
  const {project} = store;
  const [feedback, setFeedbackState] = useState([]);
  const [transcripts, setTranscripts] = useState({});
  const [jobs, setJobs] = useState({});
  const [connected, setConnected] = useState(false);
  const [selection, setSelection] = useState(null);
  const [leftTab, setLeftTab] = useState('assets');   // 打开工作台默认停在「素材」
  const [rightTab, setRightTab] = useState('props');
  const [skimming, setSkimming] = useState(true); // 预览轴开关
  const skimRef = useRef(null);
  const skimTime = useRef(null); // 预览轴（黄线）当前指着的时间；鼠标离开时间线 / 点了播放头就清掉
  const skimRaf = useRef(0);
  // 竖屏布局（对齐剪映的布局切换）：播放器单独占左边一整列，右边上面是素材 / 属性、下面是时间线；记在本机
  // 默认一律是播放器在中间：换成新的 key，之前记下的竖屏布局不再生效
  const [vertical, setVertical] = useState(() => {
    try {
      return localStorage.getItem('layoutMode.v2') === 'vertical';
    } catch {
      return false;
    }
  });
  const toggleLayout = () =>
    setVertical((v) => {
      try {
        localStorage.setItem('layoutMode.v2', v ? 'horizontal' : 'vertical');
      } catch {}
      return !v;
    });
  const [tlHeight, setTlHeight] = useState(() => {
    try {
      return Number(localStorage.getItem('tlHeight')) || 280;
    } catch {
      return 280;
    }
  });
  const [draft, setDraft] = useState({text: '', refTime: null, images: []});
  const [playing, setPlaying] = useState(false);
  // 播放时不打扰：AI 的修改（project.json / media 文件）先攒着，顶栏提示「AI 有更新」，一暂停就自动应用
  const playingRef = useRef(false);
  const pending = useRef({project: null, media: 0});
  const [hasPending, setHasPending] = useState(false);
  const [mediaRev, setMediaRevState] = useState(0);
  const applyPending = () => {
    const {project: p, media} = pending.current;
    pending.current = {project: null, media: 0};
    setHasPending(false);
    if (media) {
      setMediaRev(media);
      setMediaRevState(media);
    }
    if (p) {
      // 看得到 AI 改了哪里：和改之前比一下，时间线上闪一下改过的元素，提示里写清楚改了什么，点一下跳到第一处
      const d = diffProjects(store.get(), p);
      store.external(p, null);
      if (d) {
        setFlash(new Set(d.ids));
        clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlash(new Set()), 4000);
        toast(`AI ${d.summary}${d.firstAt != null ? ' · 点这里跳过去' : ''}`, {action: d.firstAt != null ? () => seek(d.firstAt) : null, ms: 6000});
      }
    }
  };
  const [flash, setFlash] = useState(() => new Set()); // 刚被 AI 改过、正在闪的元素 id
  const flashTimer = useRef(null);
  const incoming = (kind, data) => {
    if (kind === 'project') pending.current.project = data;
    else pending.current.media = data.t;
    if (playingRef.current) setHasPending(true);
    else applyPending();
  };
  // AI 动态（activity.json）：顶栏显示 AI 正在做什么，点了跳到改动的位置
  const [activity, setActivity] = useState([]);
  const [loop, setLoop] = useState(false);
  const [exportOpen, setExportOpen] = useState(false); // 导出前先看参数
  const [missing, setMissing] = useState(false); // 项目还没初始化
  const [styles, setStyles] = useState([]); // 风格库
  const [zoom, setZoom] = useState(1); // 时间线缩放，1 = 适应窗口
  const [snapping, setSnapping] = useState(true);
  const [rate, setRate] = useState(1); // J/K/L 变速播放
  const clipboard = useRef(null);
  const reviewAt = useRef(null); // 切点巡检：当前在听的切点
  const stopAt = useRef(null); // 播到这个时间自动停（切点巡检用）
  const playerRef = useRef(null);
  const stageRef = useRef(null);
  const fullscreen = useFullscreen(stageRef);
  const [playerReady, setPlayerReady] = useState(false);

  const setFeedback = (fn) =>
    setFeedbackState((prev) => {
      const next = typeof fn === 'function' ? fn(prev) : fn;
      api.put('feedback', next);
      return next;
    });

  // 初始加载 + 实时同步
  const loadAll = () =>
    api.get('project').then((p) => {
      api.global.get('styles').then(setStyles);
      if (p.error) return setMissing(true);
      setMissing(false);
      store.load(p);
      api.get('feedback').then((f) => setFeedbackState(Array.isArray(f) ? f : [])); // 没有 feedback.json 时后端返回的不是数组
      api.get('transcripts').then(setTranscripts);
      api.get('jobs').then(setJobs);
      api.get('activity').then((a) => setActivity(Array.isArray(a) ? a : []));
    });

  useEffect(() => {
    document.title = `${new URLSearchParams(location.search).get('p')} · 剪辑工作台`;
    loadAll();
    const es = new EventSource(eventsUrl());
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener('project', (e) => incoming('project', JSON.parse(e.data)));
    es.addEventListener('media', (e) => incoming('media', JSON.parse(e.data)));
    es.addEventListener('styles', () => api.global.get('styles').then(setStyles));
    es.addEventListener('feedback', (e) => {
      const f = JSON.parse(e.data);
      setFeedbackState(Array.isArray(f) ? f : []);
      toast('反馈列表已更新');
    });
    es.addEventListener('transcripts', () => api.get('transcripts').then(setTranscripts));
    es.addEventListener('activity', (e) => {
      const a = JSON.parse(e.data);
      setActivity(Array.isArray(a) ? a : []);
      const last = Array.isArray(a) ? a[a.length - 1] : null;
      if (last) toast(`AI：${last.text}`);
    });
    es.addEventListener('job', (e) => {
      const job = JSON.parse(e.data);
      setJobs((j) => ({...j, [job.id]: job}));
      if (job.id === 'style-preview' && job.status === 'done') api.global.get('styles').then(setStyles);
    });
    return () => es.close();
  }, []);

  // 看门狗：播放器里的 <video>/<audio> 偶尔会卡在「选了地址但没开始加载」（readyState 0、networkState 空闲），
  // 多半是项目刚更新、小片段还在切、浏览器放弃了那次请求；这种元素 pauseWhenBuffering 会让整个播放器一直等。
  // 每 2 秒扫一遍，卡住超过 2 秒的重新 load()
  useEffect(() => {
    const stuck = new Map();
    const t = setInterval(() => {
      if (window.__noWatchdog) return;
      for (const el of document.querySelectorAll('.player-box video, .player-box audio, audio')) {
        // 没开始加载的、或加载出错的（比如服务器刚换掉了一个坏片段），都重新 load；正在加载的不管
        if (el.readyState === 0 && (el.error || el.networkState !== 2) && el.currentSrc) {
          const n = (stuck.get(el) ?? 0) + 1;
          stuck.set(el, n);
          if (n >= 2) (el.load(), stuck.set(el, 0));
        } else stuck.delete(el);
      }
    }, 2000);
    return () => clearInterval(t);
  }, []);
  // 整个工作台都不要被双指捏合放大（Chrome 把捏合当成 ctrl+wheel），时间线上的捏合由 Timeline 自己处理成时间线缩放
  useEffect(() => {
    const h = (e) => e.ctrlKey && e.preventDefault();
    document.addEventListener('wheel', h, {passive: false});
    return () => document.removeEventListener('wheel', h);
  }, []);
  useEffect(() => {
    if (project && playerRef.current && !playerReady) setPlayerReady(true);
  }, [project, playerReady]);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const on = () => {
      playingRef.current = true;
      setPlaying(true);
    };
    const off = () => {
      playingRef.current = false;
      setPlaying(false);
      if (pending.current.project || pending.current.media) applyPending();
    };
    p.addEventListener('play', on);
    p.addEventListener('pause', off);
    p.addEventListener('ended', off);
    return () => {
      p.removeEventListener('play', on);
      p.removeEventListener('pause', off);
      p.removeEventListener('ended', off);
    };
  }, [playerReady]);

  const fps = project?.meta.fps ?? 30;
  // 播放器每帧的位置写进 playhead 小 store（不触发整页重画）；切点巡检的自动停也在这里判断
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = () => {
      const f = p.getCurrentFrame();
      playhead.set({view: f, frame: skimRef.current ?? f});
      if (stopAt.current !== null && f / fps >= stopAt.current) {
        stopAt.current = null;
        p.pause();
      }
    };
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('seeked', onFrame);
    return () => {
      p.removeEventListener('frameupdate', onFrame);
      p.removeEventListener('seeked', onFrame);
    };
  }, [playerReady, fps]);
  // 编辑操作要用播放头时间时现读（不让 App 每帧重画）
  const getFrame = () => playhead.get().frame;
  const getTime = () => playhead.get().frame / fps;
  // 剪辑操作（⌘B 分割、Q / W 裁剪）用的时间：黄线（预览轴）在时间线上时优先用黄线，否则用白线播放头
  const editTime = () => (skimTime.current != null ? Math.round(skimTime.current * fps) / fps : getTime());
  const duration = project ? projectDuration(project) : 1;
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const inputProps = useMemo(() => ({project, mediaBase: mediaBase()}), [project, mediaRev]);
  // 音效、背景音乐整个先下载到内存（blob），播放时不再占网络连接。
  // 浏览器对同一个地址最多同时开 6 个连接，主视频、B roll 都在边下边播，占满以后短音效一直等不到连接，
  // 播放器等它缓冲就卡住不动。<Audio> 遇到 prefetch 过的地址会自动用 blob。
  const audioUrls = useMemo(() => {
    if (!project) return '';
    const base = mediaBase();
    const srcs = [project.music?.src, ...(project.musicCues ?? []).map((c) => c.src), ...(project.sfx ?? []).map((x) => x.src), ...Object.values(project.assets ?? {}).map((a) => a.voice), ...(project.voiceTracks ?? []).map((t) => t.file)].filter(Boolean);
    return [...new Set(srcs)].map((x) => `${base}/${x}`).join('\n');
  }, [project, mediaRev]);
  // 视频也一样：时间线用到的每一段（主轨片段、B roll、章节背景）由后端切成小文件，整个下载到内存再播，
  // 不在几百 MB 的大文件里跳着下载 → 不卡、切换不闪，和导出一致（见 media.js videoRange / vite.config.js makeSeg）
  const segUrls = useMemo(() => (project ? [...new Set([...mediaSegments(project, mediaBase()), ...audioUrls.split('\n').filter(Boolean)])].join('\n') : ''), [project, mediaRev, audioUrls]);
  const prefetched = useRef(new Map()); // url → prefetch 句柄；时间线变了只补新的、释放不用的
  useEffect(() => {
    const want = new Set(segUrls.split('\n').filter(Boolean));
    const have = prefetched.current;
    const fresh = [];
    for (const u of want) if (!have.has(u)) (have.set(u, prefetch(u, {method: 'blob-url'})), fresh.push(have.get(u)));
    // 不用的旧片段别立刻释放：等新片段全部下载好再放（正在播的画面还在用旧的 blob，立刻释放会黑一下），
    // 下载失败也照样清理，但多等 8 秒兜底
    const stale = [...have].filter(([u]) => !want.has(u));
    for (const [u] of stale) have.delete(u);
    if (!stale.length) return;
    let done = false;
    const release = () => !done && ((done = true), stale.forEach(([, h]) => h.free()));
    Promise.allSettled(fresh.map((h) => h.waitUntilDone())).then(() => setTimeout(release, 1500));
    setTimeout(release, 8000);
  }, [segUrls]);
  useEffect(() => () => prefetched.current.forEach((h) => h.free()), []);

  const toFrame = (sec) => clamp(Math.round(sec * fps), 0, totalFrames - 1);
  // 移动播放头（会结束预览轴悬停）
  const seek = (sec) => {
    skimTime.current = null;
    cancelAnimationFrame(skimRaf.current);
    skimRef.current = null;
    playhead.set({skim: null, frame: toFrame(sec)});
    playerRef.current?.seekTo(toFrame(sec));
  };
  // 预览轴：画面跳到悬停位置，播放头不动
  const skimTo = (sec) => {
    const pl = playerRef.current;
    if (!pl || pl.isPlaying()) return;
    skimTime.current = sec;
    if (skimRef.current === null) {
      skimRef.current = pl.getCurrentFrame();
      playhead.set({skim: skimRef.current, frame: skimRef.current});
    }
    cancelAnimationFrame(skimRaf.current);
    skimRaf.current = requestAnimationFrame(() => skimRef.current !== null && pl.seekTo(toFrame(sec)));
  };
  // 离开时间线：画面回到播放头
  const endSkim = () => {
    skimTime.current = null;
    if (skimRef.current === null) return;
    cancelAnimationFrame(skimRaf.current);
    const f = skimRef.current;
    skimRef.current = null;
    playhead.set({skim: null, frame: f});
    playerRef.current?.seekTo(f);
  };
  const togglePlay = () => {
    setRate(1);
    endSkim();
    playerRef.current?.toggle();
  };
  const startResize = (e) => {
    e.preventDefault();
    const y0 = e.clientY;
    const h0 = tlHeight;
    const move = (ev) => {
      const h = clamp(h0 - (ev.clientY - y0), 160, window.innerHeight - 260);
      setTlHeight(h);
      try {
        localStorage.setItem('tlHeight', String(h));
      } catch {}
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // J/K/L：L 正向播放（连按加速），J 倒放（连按加速），K 停止
  const shuttle = (dir) => {
    const pl = playerRef.current;
    if (!pl) return;
    if (dir === 0) {
      pl.pause();
      setRate(1);
      return;
    }
    const same = pl.isPlaying() && Math.sign(rate) === dir;
    setRate(same ? dir * Math.min(4, Math.abs(rate) * 2) : dir);
    if (!pl.isPlaying()) pl.play();
  };

  const select = (sel) => {
    setSelection(sel);
    if (sel) setRightTab('props');
  };

  // ---------- 编辑操作 ----------
  const ops = {
    // 分离音频：把视频片段的声音拿出来变成「音频」轨上的独立片段，和画面上下对齐；
    // 视频片段本身静音（volume 0，detached 记着分到哪段）。首尾相接、同一条声音连着的几段合成一段。⌘Z 可撤销
    detachAudio: (ids) => {
      const r4 = (x) => Math.round(x * 10000) / 10000; // 入出点不取到 0.01：几段首尾相接的声音要能对上、合成一段
      const want = new Set(ids);
      const p0 = store.get();
      const laid = layoutClips(p0);
      const made = [];
      store.update((p) => {
        p.audioClips ??= [];
        let prev = null;
        laid.forEach((c) => {
          if (!want.has(c.id) || (c.volume ?? 1) <= 0) {
            prev = null;
            return;
          }
          const asset = p.assets[c.asset];
          const va = c.voice ? p.assets[c.voice.asset] : null;
          const src = va ? va.voice ?? va.proxy : asset.voice ?? asset.proxy;
          if (!src) return;
          const vin = c.voice ? c.voice.in : c.in;
          const vout = c.voice ? c.voice.out : c.out;
          const isVoice = asset.kind === 'video' || !!c.voice;
          const label = va ? va.name ?? '人声' : `${asset.name ?? c.asset} · 原声`;
          let a;
          if (prev && prev.src === src && Math.abs(prev.out - vin) < 0.01 && Math.abs(prev.at + (prev.out - prev.in) - c.start) < 0.02 && (prev.volume ?? 1) === (c.volume ?? 1)) {
            prev.out = r4(vout);
            prev.fadeOut = c.fadeOut ?? 0;
            a = prev;
          } else {
            a = {id: uid('au'), track: 1, src, in: r4(vin), out: r4(vout), at: r4(c.start), volume: c.volume ?? 1, fadeIn: c.fadeIn ?? 0, fadeOut: c.fadeOut ?? 0, voice: isVoice, label, fileDur: (va ?? asset).duration};
            p.audioClips.push(a);
            made.push(a.id);
          }
          prev = a;
          const k = p.clips.find((x) => x.id === c.id);
          k.volume = 0;
          k.detached = a.id;
        });
        p.audioClips.sort((x, y) => x.at - y.at);
      });
      if (made.length) {
        select(made.length === 1 ? {kind: 'audioClip', id: made[0]} : {kind: 'multi', items: made.map((id) => ({kind: 'audioClip', id}))});
        toast(`已分离音频：${made.length} 段，在主视频下面的「音频1」`);
      } else toast('选中的片段没有声音可以分离');
    },
    // 拖进来的背景音乐：上传到项目 media/music/，在播放头（或拖到的位置）放一段，默认铺到片尾、音量 15%、淡入淡出；
    // 一次拖几首就一首接一首往后排。放在时间线最下面的「背景音乐」轨，可以拖动、拉两头裁剪、在属性里调音量
    addMusicFiles: async (files, at = null, track = null) => {
      const list = [...files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|aac|flac|ogg|aif|aiff|aifc|caf|opus|wma)$/i.test(f.name));
      if (!list.length) return false;
      let t = round2(at ?? getTime());
      // 播放头停在片尾（或片尾前 1 秒内）时拖进来：放到片头、铺满整条，不放在片尾后面
      if (at == null && t >= videoDuration(store.get()) - 1) t = 0;
      // 放到哪条音频轨：拖到某条轨上就是那条；拖到别处 = 新开一条（背景音乐最少从 音频2 开始，音频1 留给口播）
      const p0 = store.get();
      const used = [...(p0.audioClips ?? []).map((m) => m.track ?? 1), ...(p0.musicCues ?? []).map((m) => m.track ?? 2)];
      const tr = track ?? Math.max(1, ...used) + 1;
      const total = videoDuration(store.get()); // 默认铺到视频结尾
      for (const f of list) {
        toast(`正在导入音乐「${f.name}」…`);
        const r = await api.uploadMusic(f);
        if (!r.path) {
          toast(r.error ?? '音乐导入失败');
          continue;
        }
        const id = uid('m');
        const dur = round2(Math.max(1, Math.min(r.duration || 1, total - t > 1 ? total - t : r.duration || 1)));
        store.update((p) => {
          p.musicCues ??= [];
          p.musicCues.push({id, src: r.path, name: r.name, at: t, dur, from: 0, volume: 0.15, fadeIn: 1, fadeOut: 1.5, fileDur: r.duration, track: tr});
        });
        select({kind: 'musicCue', id});
        toast(`已导入「${r.name}」：音频${tr}，从 ${t.toFixed(1)} 秒开始，时长 ${dur.toFixed(1)} 秒`);
        t = round2(t + dur);
      }
      return true;
    },
    // 添加动效到播放头；preset 来自风格库（带名字和参数）
    addEffect: (type, preset = null) => {
      const fx = EFFECTS[type];
      if (!fx) return toast(`没有「${type}」这种动效`);
      const start = round2(getTime());
      const dur = preset?.duration ?? fx.duration;
      const busy = new Set(
        store.get().overlays.filter((o) => o.start < start + dur && o.start + o.duration > start).map((o) => o.track ?? 0),
      );
      let track = 0;
      while (busy.has(track)) track++;
      const params = {...structuredClone(fx.defaults), ...structuredClone(preset?.params ?? {})};
      const o = {id: uid('fx'), type, start, duration: dur, track, params, ...(preset ? {preset: preset.name} : {})};
      store.update((p) => p.overlays.push(o));
      select({kind: 'overlay', id: o.id});
    },
    duplicate: () => {
      if (selection?.kind !== 'overlay') return;
      const src = store.get().overlays.find((o) => o.id === selection.id);
      if (!src) return;
      const o = {...structuredClone(src), id: uid('fx'), start: round2(src.start + src.duration)};
      store.update((p) => p.overlays.push(o));
      select({kind: 'overlay', id: o.id});
    },
    remove: (sel = selection) => {
      if (!sel) return;
      // 多选（框选 / ⇧点选）时一次删掉全部，一步撤销
      const list = sel.kind === 'multi' ? sel.items : [sel];
      const ids = (kind) => new Set(list.filter((x) => x.kind === kind).map((x) => x.id));
      const [o, c, s, fx] = [ids('overlay'), ids('clip'), ids('subtitle'), ids('sfx')];
      store.update((p) => {
        p.overlays = p.overlays.filter((x) => !o.has(x.id));
        p.clips = p.clips.filter((x) => !c.has(x.id));
        p.subtitles.items = p.subtitles.items.filter((x) => !s.has(x.id));
        if (p.sfx) p.sfx = p.sfx.filter((x) => !fx.has(x.id));
        if (ids('music').size && p.music) p.music.muted = true; // 背景音乐不删，⌫ 等于隐藏
        const ac = ids('audioClip');
        if (ac.size && p.audioClips) p.audioClips = p.audioClips.filter((x) => !ac.has(x.id));
        const mc = ids('musicCue');
        if (mc.size && p.musicCues) p.musicCues = p.musicCues.filter((x) => !mc.has(x.id));
      });
      setSelection(null);
      if (list.length > 1) toast(`已删除 ${list.length} 个元素`);
    },
    // V（对齐 Final Cut Pro 启用 / 停用）：显示或隐藏选中的动效 / 字幕 / 音效 / 背景音乐，多选时一起切换
    toggleHidden: () => {
      const list = (selection?.kind === 'multi' ? selection.items : selection ? [selection] : []).filter((x) => x.kind !== 'clip' && x.kind !== 'lane');
      if (!list.length) return toast(selection ? '视频片段不能隐藏' : '先选中要显示 / 隐藏的动效、字幕、音效或音乐');
      const p0 = store.get();
      // 背景音乐的「隐藏」就是 music.muted（和轨道头的静音按钮同一个开关）
      const get = (p, x) =>
        x.kind === 'audioClip' ? !!p.audioClips?.find((y) => y.id === x.id)?.muted : x.kind === 'musicCue' ? !!p.musicCues?.find((y) => y.id === x.id)?.muted : x.kind === 'music' ? !!p.music?.muted : (x.kind === 'overlay' ? p.overlays : x.kind === 'sfx' ? p.sfx ?? [] : p.subtitles.items).find((y) => y.id === x.id)?.hidden;
      const hide = !list.every((x) => get(p0, x)); // 有任何一个显示着 → 全部隐藏；全隐藏 → 全部显示
      store.update((p) =>
        list.forEach((x) => {
          if (x.kind === 'music') return p.music && (p.music.muted = hide);
          if (x.kind === 'audioClip') {
            const m = p.audioClips?.find((y) => y.id === x.id);
            return m && (m.muted = hide);
          }
          if (x.kind === 'musicCue') {
            const m = p.musicCues?.find((y) => y.id === x.id);
            return m && (m.muted = hide);
          }
          const t = (x.kind === 'overlay' ? p.overlays : x.kind === 'sfx' ? p.sfx ?? [] : p.subtitles.items).find((y) => y.id === x.id);
          if (t) t.hidden = hide;
        }),
      );
      toast(`${hide ? '已隐藏' : '已显示'} ${list.length > 1 ? list.length + ' 个元素' : ''}`.trim());
    },
    // ⌘A：全选动效和字幕（不含视频片段）
    selectAll: () => {
      const p = store.get();
      const items = [...p.overlays.map((x) => ({kind: 'overlay', id: x.id})), ...p.subtitles.items.map((x) => ({kind: 'subtitle', id: x.id}))];
      if (items.length) select(items.length === 1 ? items[0] : {kind: 'multi', items});
    },
    // ⌘B：分割选中的元素（片段 / 动效 / 字幕）；没选中时分割播放头下的视频片段
    // ⇧⌘B：播放头下的所有东西一起分割
    split: (all = false) => {
      const t = round2(editTime());
      const p0 = store.get();
      const inside = (s, e) => t > s + 0.05 && t < e - 0.05;
      const clipAt = (c) => inside(c.start, c.start + c.duration);
      const clips = layoutClips(p0);
      const targets = {clips: [], overlays: [], subs: [], audios: [], musics: []};
      const audioEnd = (a) => a.at + (a.out - a.in);
      if (all) {
        targets.clips = clips.filter(clipAt).map((c) => c.id);
        targets.overlays = p0.overlays.filter((o) => inside(o.start, o.start + o.duration)).map((o) => o.id);
        targets.subs = p0.subtitles.items.filter((x) => inside(x.start, x.end)).map((x) => x.id);
        targets.audios = (p0.audioClips ?? []).filter((a) => inside(a.at, audioEnd(a))).map((a) => a.id);
        targets.musics = (p0.musicCues ?? []).filter((m) => inside(m.at, m.at + m.dur)).map((m) => m.id);
      } else if (selection?.kind === 'audioClip') {
        // ⌘B 切音频片段：分离出来的音频 / 音乐都能在播放头切开
        const a = (p0.audioClips ?? []).find((x) => x.id === selection.id);
        if (a && inside(a.at, audioEnd(a))) targets.audios = [a.id];
      } else if (selection?.kind === 'musicCue') {
        const m = (p0.musicCues ?? []).find((x) => x.id === selection.id);
        if (m && inside(m.at, m.at + m.dur)) targets.musics = [m.id];
      } else if (selection?.kind === 'overlay') {
        const o = p0.overlays.find((x) => x.id === selection.id);
        if (o && inside(o.start, o.start + o.duration)) targets.overlays = [o.id];
      } else if (selection?.kind === 'subtitle') {
        const x = p0.subtitles.items.find((y) => y.id === selection.id);
        if (x && inside(x.start, x.end)) targets.subs = [x.id];
      } else {
        const c = clips.find((x) => (selection?.kind !== 'clip' || x.id === selection.id) && clipAt(x));
        if (c) targets.clips = [c.id];
      }
      const n = targets.clips.length + targets.overlays.length + targets.subs.length + targets.audios.length + targets.musics.length;
      if (!n) return toast(selection ? '播放头不在选中的元素上' : '播放头下没有可分割的片段');

      let newSel = null;
      store.update((p) => {
        const laid = layoutClips(p);
        for (const id of targets.clips) {
          const i = p.clips.findIndex((x) => x.id === id);
          const local = round2(t - laid[i].start);
          const orig = p.clips[i];
          const tail = {...orig, id: uid('c'), in: round2(orig.in + local)};
          // 缓推（scale → zoomTo）在分割点处保持连续
          if ((orig.zoomTo ?? orig.scale) !== orig.scale) {
            const mid = round2(orig.scale + ((orig.zoomTo - orig.scale) * local) / (orig.out - orig.in));
            tail.scale = mid;
            orig.zoomTo = mid;
          }
          orig.out = round2(orig.in + local);
          // 声音另取的片段（clip.voice）：声音也在同一点切开，不然后半段又从头放一遍
          if (orig.voice) {
            const vcut = Math.round((orig.voice.in + local / (orig.speed ?? 1)) * 10000) / 10000;
            tail.voice = {...orig.voice, in: vcut};
            orig.voice = {...orig.voice, out: vcut};
          }
          delete tail.fadeIn;
          delete orig.fadeOut;
          p.clips.splice(i + 1, 0, tail);
          newSel = {kind: 'clip', id: tail.id};
        }
        for (const id of targets.overlays) {
          const o = p.overlays.find((x) => x.id === id);
          const fx = EFFECTS[o.type];
          const tail = {...structuredClone(o), id: uid('fx'), start: t, duration: round2(o.start + o.duration - t)};
          o.duration = round2(t - o.start);
          // 前半段不出场、后半段不入场，画面在分割点保持连续
          o.params = {...fx?.defaults, ...o.params, exit: 'none', exitDur: 0};
          tail.params = {...fx?.defaults, ...tail.params, enter: 'none', enterDur: 0, stagger: 0};
          p.overlays.push(tail);
          newSel = {kind: 'overlay', id: tail.id};
        }
        for (const id of targets.audios) {
          const a = p.audioClips.find((x) => x.id === id);
          const cut = Math.round((a.in + (t - a.at)) * 10000) / 10000;
          const tail = {...a, id: uid('au'), at: t, in: cut, fadeIn: 0};
          a.out = cut;
          a.fadeOut = 0;
          p.audioClips.push(tail);
          p.audioClips.sort((x, y) => x.at - y.at);
          newSel = {kind: 'audioClip', id: tail.id};
        }
        for (const id of targets.musics) {
          const m = p.musicCues.find((x) => x.id === id);
          const local = round2(t - m.at);
          const tail = {...m, id: uid('m'), at: t, from: round2((m.from ?? 0) + local), dur: round2(m.dur - local), fadeIn: 0};
          m.dur = local;
          m.fadeOut = 0;
          p.musicCues.push(tail);
          newSel = {kind: 'musicCue', id: tail.id};
        }
        for (const id of targets.subs) {
          const i = p.subtitles.items.findIndex((x) => x.id === id);
          const x = p.subtitles.items[i];
          // 文字按时间比例拆成两半（之后可以在字幕面板里改）
          const chars = Array.from(x.text);
          const k = Math.min(chars.length - 1, Math.max(1, Math.round((chars.length * (t - x.start)) / (x.end - x.start))));
          const tail = {...x, id: uid('s'), start: t, text: chars.length > 1 ? chars.slice(k).join('') : x.text};
          if (chars.length > 1) x.text = chars.slice(0, k).join('');
          x.end = t;
          p.subtitles.items.splice(i + 1, 0, tail);
          newSel = {kind: 'subtitle', id: tail.id};
        }
      });
      if (newSel) select(newSel);
      toast(all ? `已分割播放头下的 ${n} 个元素` : '已在播放头分割');
    },
    // 剪映 Q / W，FCP ⌥[ / ⌥]：删掉播放头左边 / 右边的部分
    trim: (side) => {
      const time = editTime();
      const p = store.get();
      if (selection?.kind === 'overlay' || selection?.kind === 'subtitle') {
        const isO = selection.kind === 'overlay';
        const item = (isO ? p.overlays : p.subtitles.items).find((x) => x.id === selection.id);
        const s0 = item?.start;
        const e0 = item && (isO ? item.start + item.duration : item.end);
        if (item && time > s0 + 0.05 && time < e0 - 0.05) {
          store.update((pr) => {
            const t = (isO ? pr.overlays : pr.subtitles.items).find((x) => x.id === item.id);
            const [s, e] = side === 'left' ? [round2(time), e0] : [s0, round2(time)];
            t.start = s;
            if (isO) t.duration = round2(e - s);
            else t.end = e;
          });
          return;
        }
      }
      const c = layoutClips(p).find((x) => time > x.start + 0.05 && time < x.start + x.duration - 0.05);
      if (!c) return;
      const local = round2(time - c.start);
      store.update((pr) => {
        const t = pr.clips.find((x) => x.id === c.id);
        if (side === 'left') t.in = round2(t.in + local);
        else t.out = round2(t.in + local);
      });
      if (side === 'left') seek(c.start);
      select({kind: 'clip', id: c.id});
    },
    // ⌘C / ⌘X / ⌘V，也是右键菜单的复制 / 剪切 / 粘贴：
    // 动效、字幕、视频片段、音效、背景音乐、分离出来的音频都能复制；粘贴到播放头（视频片段插在播放头所在片段的后面）
    copy: (cut = false, sel = selection) => {
      if (sel?.kind === 'multi') return toast('多选暂不支持复制，可以直接拖动或删除');
      const lists = {overlay: (p) => p.overlays, subtitle: (p) => p.subtitles.items, clip: (p) => p.clips, sfx: (p) => p.sfx ?? [], musicCue: (p) => p.musicCues ?? [], audioClip: (p) => p.audioClips ?? []};
      if (!sel || !lists[sel.kind]) return;
      const item = lists[sel.kind](store.get()).find((x) => x.id === sel.id);
      if (!item) return;
      clipboard.current = {kind: sel.kind, data: structuredClone(item)};
      if (cut) ops.remove(sel);
      toast(cut ? '已剪切' : '已复制');
    },
    hasClipboard: () => !!clipboard.current,
    paste: () => {
      const cb = clipboard.current;
      if (!cb) return;
      const start = round2(getTime());
      const d = structuredClone(cb.data);
      if (cb.kind === 'overlay') {
        const o = {...d, id: uid('fx'), start};
        store.update((p) => p.overlays.push(o));
        select({kind: 'overlay', id: o.id});
      } else if (cb.kind === 'subtitle') {
        const s = {...d, id: uid('s'), start, end: round2(start + d.end - d.start)};
        store.update((p) => {
          p.subtitles.items.push(s);
          p.subtitles.items.sort((a, b) => a.start - b.start);
        });
        select({kind: 'subtitle', id: s.id});
      } else if (cb.kind === 'clip') {
        const c = {...d, id: uid('c')};
        delete c.detached;
        store.update((p) => {
          const laid = layoutClips(p);
          const k = laid.findIndex((x) => start >= x.start && start < x.start + x.duration);
          p.clips.splice(k < 0 ? p.clips.length : k + 1, 0, c);
        });
        select({kind: 'clip', id: c.id});
      } else {
        const key = {sfx: 'sfx', musicCue: 'musicCues', audioClip: 'audioClips'}[cb.kind];
        const x = {...d, id: uid(cb.kind === 'sfx' ? 'sx' : cb.kind === 'musicCue' ? 'm' : 'au'), at: start};
        store.update((p) => {
          p[key] ??= [];
          p[key].push(x);
          p[key].sort((a, b) => a.at - b.at);
        });
        select({kind: cb.kind, id: x.id});
      }
    },
    // ↑ / ↓ 跳到上一个 / 下一个剪辑点
    jumpEdit: (dir) => {
      const time = getTime();
      const p = store.get();
      const pts = new Set([0, duration]);
      layoutClips(p).forEach((c) => (pts.add(c.start), pts.add(c.start + c.duration)));
      p.overlays.forEach((o) => (pts.add(o.start), pts.add(o.start + o.duration)));
      const sorted = [...pts].sort((a, b) => a - b);
      const eps = 0.5 / fps;
      const t = dir < 0 ? sorted.filter((x) => x < time - eps).pop() : sorted.find((x) => x > time + eps);
      if (t !== undefined) seek(t);
    },
    // 切点巡检（⇧↓ / ⇧↑）：跳到下一个 / 上一个切点，播放切点前后各 1.5 秒
    playAround: (t, label) => {
      seek(Math.max(0, t - 1.5));
      stopAt.current = t + 1.5;
      setRate(1);
      setTimeout(() => playerRef.current?.play(), 30);
      if (label) toast(label);
    },
    reviewCut: (dir) => {
      const time = getTime();
      const cuts = layoutClips(store.get()).slice(1).map((c) => c.start);
      if (!cuts.length) return toast('只有一个片段，没有切点');
      const ref = reviewAt.current !== null && Math.abs(time - reviewAt.current) < 3.2 ? reviewAt.current : time;
      const t = dir > 0 ? cuts.find((x) => x > ref + 0.05) : cuts.filter((x) => x < ref - 0.05).pop();
      if (t === undefined) return toast(dir > 0 ? '已经是最后一个切点' : '已经是第一个切点');
      reviewAt.current = t;
      ops.playAround(t, `切点 ${cuts.indexOf(t) + 1} / ${cuts.length}`);
    },
    // 导出按钮 / ⌘E：先弹出参数面板，确认后才开始
    exportVideo: () => setExportOpen(true),
    startExport: (res) => {
      api.post('jobs/render', {res});
      setExportOpen(false);
      toast('开始导出');
    },
    // 素材库导入（照剪映）：文件进素材库，不直接上时间线；之后从素材卡片拖到时间线
    importFiles: async (files) => {
      const list = [...files];
      if (!list.length) return;
      for (const f of list) {
        toast(`正在导入「${f.name}」…`);
        const r = await api.importFile(f);
        if (!r.asset) {
          toast(r.error ?? `「${f.name}」导入失败`);
          continue;
        }
        const id = uid('m').replace(/^m/, 'im');
        store.update((p) => (p.assets[id] = r.asset));
        toast(`已导入「${r.asset.name}」，把卡片拖到时间线上就能用`);
      }
    },
    // 素材卡片拖到时间线：视频 / 图片 → 主视频，插在松手位置所在片段的后面；音频 → 松手的那条音频轨（没指定就新开一条）
    dropAsset: (id, t, track = null) => {
      const a = store.get().assets[id];
      if (!a) return;
      t = round2(Math.max(0, t));
      if (a.kind === 'audio' || track) {
        const src = a.voice ?? a.proxy;
        if (!src) return;
        const p0 = store.get();
        const used = [...(p0.audioClips ?? []).map((m) => m.track ?? 1), ...(p0.musicCues ?? []).map((m) => m.track ?? 2)];
        const tr = track ?? Math.max(1, ...used) + 1;
        const nid = uid('au');
        store.update((p) => {
          p.audioClips ??= [];
          p.audioClips.push({id: nid, track: tr, src, in: 0, out: round2(a.duration), at: t, volume: 1, fadeIn: 0, fadeOut: 0, voice: a.kind === 'video', label: a.name, fileDur: a.duration});
          p.audioClips.sort((x, y) => x.at - y.at);
        });
        select({kind: 'audioClip', id: nid});
        return;
      }
      const c = {id: uid('c'), asset: id, in: 0, out: round2(a.duration), volume: a.image ? 0 : 1, scale: 1, zoomTo: a.image ? 1.05 : 1, x: 0, y: 0};
      store.update((p) => {
        const laid = layoutClips(p);
        const k = laid.findIndex((x) => t >= x.start && t < x.start + x.duration);
        p.clips.splice(k < 0 ? p.clips.length : k + 1, 0, c);
      });
      select({kind: 'clip', id: c.id});
    },
    appendAsset: (asset) => {
      const a = store.get().assets[asset];
      store.update((p) =>
        p.clips.push({id: uid('c'), asset, in: 0, out: round2(a.duration), volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0}),
      );
    },
  };
  // 把音乐文件拖进工作台任何地方（反馈输入框里的图片除外）：导入成背景音乐，放在播放头；拖到时间线音乐轨上则放在松手的位置
  const opsRef = useRef(ops);
  opsRef.current = ops;
  useEffect(() => {
    const isAudio = (e) => [...(e.dataTransfer?.items ?? [])].some((it) => it.kind === 'file' && (it.type.startsWith('audio/') || it.type === ''));
    const over = (e) => {
      if (isAudio(e)) e.preventDefault();
    };
    const drop = (e) => {
      if (e.defaultPrevented) return;
      const files = [...(e.dataTransfer?.files ?? [])];
      if (!files.some((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|aac|flac|ogg|aif|aiff)$/i.test(f.name))) return;
      e.preventDefault();
      opsRef.current.addMusicFiles(files);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  // ---------- 快捷键（对齐剪映 / Final Cut Pro）----------
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      // ⌘Z / ⌘⇧Z：无论焦点在哪（包括滑块、输入框）都走项目级撤销
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault();
        e.shiftKey || k === 'y' ? store.redo() : store.undo();
        return;
      }
      if (mod && k === 's' && !(e.ctrlKey && e.shiftKey)) {
        e.preventDefault();
        toast('项目是自动保存的');
        return;
      }
      if (isTyping(e)) return;
      const handled = () => e.preventDefault();
      const stepTo = (n) => {
        playerRef.current?.pause();
        seek((getFrame() + n) / fps);
      };
      // ⇧⌃S 分离音频（剪映同款快捷键）：选中的视频片段
      if (e.ctrlKey && e.shiftKey && k === 's') {
        const ids = (selection?.kind === 'multi' ? selection.items : selection ? [selection] : []).filter((x) => x.kind === 'clip').map((x) => x.id);
        if (ids.length) ops.detachAudio(ids);
        else toast('先选中要分离音频的视频片段');
        return handled();
      }
      if (mod) {
        if (k === 'b') ops.split(e.shiftKey);
        else if (k === 'c') ops.copy();
        else if (k === 'x') ops.copy(true);
        else if (k === 'v') ops.paste();
        else if (k === 'd') ops.duplicate();
        else if (k === 'a') ops.selectAll();
        else if (k === 'e') ops.exportVideo();
        else if (e.key === '=' || e.key === '+') setZoom((z) => clamp(z * 1.25, 1, 40));
        else if (e.key === '-') setZoom((z) => clamp(z / 1.25, 1, 40));
        else return;
        return handled();
      }
      if (e.altKey && e.code === 'BracketLeft') return handled(), ops.trim('left');
      if (e.altKey && e.code === 'BracketRight') return handled(), ops.trim('right');
      switch (e.key) {
        case ' ':
          togglePlay();
          break;
        case 'ArrowLeft':
          stepTo(e.shiftKey ? -10 : -1);
          break;
        case 'ArrowRight':
          stepTo(e.shiftKey ? 10 : 1);
          break;
        case 'ArrowUp':
          e.shiftKey ? ops.reviewCut(-1) : ops.jumpEdit(-1);
          break;
        case 'ArrowDown':
          e.shiftKey ? ops.reviewCut(1) : ops.jumpEdit(1);
          break;
        case 'Home':
          seek(0);
          break;
        case 'End':
          seek(duration);
          break;
        case 'Backspace':
        case 'Delete':
          ops.remove();
          break;
        case 'Escape':
          setSelection(null);
          break;
        default:
          if (k === 'j') shuttle(-1);
          else if (k === 'k') shuttle(0);
          else if (k === 'l') shuttle(1);
          else if (k === 'v') ops.toggleHidden();
          else if (k === 'q') ops.trim('left');
          else if (k === 'w') ops.trim('right');
          else if (k === 'z' && e.shiftKey) setZoom(1);
          else if (k === 's') {
            setSkimming((v) => !v);
            toast(skimming ? '预览轴：关' : '预览轴：开');
          } else if (k === 'n') {
            setSnapping((v) => !v);
            toast(snapping ? '吸附：关' : '吸附：开');
          } else if (k === 'f') {
            setRightTab('feedback');
            setTimeout(() => document.querySelector('.fb-compose textarea')?.focus(), 0);
          } else return;
      }
      handled();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (missing) return <Setup onReady={loadAll} />;
  if (!project) return <div className="loading">加载项目…</div>;

  const ctx = {
    // 全屏：整个播放区（含自己的进度条）进全屏，不是只有播放器
    enterFullscreen: () => stageRef.current?.requestFullscreen(),
    vertical,
    toggleLayout,
    project,
    store,
    feedback,
    setFeedback,
    transcripts,
    jobs,
    selection,
    select,
    getTime,
    getFrame,
    fps,
    duration,
    seek,
    ops,
    leftTab,
    setLeftTab,
    styles,
    flash,
    hasPending,
    applyPending,
    activity,
    reloadStyles: () => api.global.get('styles').then(setStyles),
    rightTab,
    setRightTab,
    skimming,
    setSkimming,
    skimTo,
    endSkim,
    startResize,
    draft,
    setDraft,
    toast,
    playerRef,
    zoom,
    setZoom,
    snapping,
    setSnapping,
    rate,
  };

  return (
    <div className={`app ${vertical ? 'vertical' : ''}`} style={{gridTemplateRows: `46px minmax(0, 1fr) ${tlHeight}px`}}>
      <TopBar ctx={ctx} connected={connected} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} onStart={ops.startExport} busy={jobs.render?.status === 'running'} />
      <LeftPanel ctx={ctx} />
      <section className="preview">
        <div className="pane-head">
          <span>播放器</span>
          <span className="muted small">{project.meta.width}×{project.meta.height}</span>
        </div>
        <div className="player-wrap" ref={stageRef}>
          <div className="player-box" style={{aspectRatio: `${project.meta.width} / ${project.meta.height}`}}>
            <Player
              numberOfSharedAudioTags={32} // 人声（合并成一个）+ 音乐 + 几个叠着的音效 + 预挂载的下一段，默认 5 个不够，超了整个画面报错冻住
              ref={playerRef}
              component={Main}
              inputProps={inputProps}
              durationInFrames={totalFrames}
              fps={fps}
              compositionWidth={project.meta.width}
              compositionHeight={project.meta.height}
              style={{width: '100%', height: '100%'}}
              loop={loop}
              playbackRate={rate}
              clickToPlay={false}
              spaceKeyToPlayOrPause={false}
              moveToBeginningWhenEnded={false}
              acknowledgeRemotionLicense
              // 整个画面都出错时（不是单个动效）：别只给一块黑屏，说清楚怎么回事；代码改好后会自动恢复
              errorFallback={({error}) => (
                <div className="player-error">
                  <b>画面暂时出错（多半是 AI 正在改代码）</b>
                  <span>改好后会自动恢复；一直不好就刷新一下页面</span>
                  <code>{String(error?.message ?? error).slice(0, 200)}</code>
                </div>
              )}
            />
            <PositionHandle ctx={ctx} />
          </div>
          {fullscreen ? <FullscreenBar ctx={ctx} playing={playing} togglePlay={togglePlay} hostRef={stageRef} /> : null}
        </div>
        <Transport ctx={ctx} playing={playing} togglePlay={togglePlay} loop={loop} setLoop={setLoop} />
      </section>
      <RightPanel ctx={ctx} />
      <Timeline ctx={ctx} />
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.action ? 'link' : ''}`} onClick={t.action ?? undefined}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
