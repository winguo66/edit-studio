// 简单线条图标（currentColor），工具栏和面板用
const P = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  layoutV: 'M3 4h18v16H3zM9 4v16M9 12h12M15 4v8',
  layoutH: 'M3 4h18v16H3zM3 14h18M8 4v10M16 4v10',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  split: 'M12 3v18M8 6l4 3 4-3M8 18l4-3 4 3',
  splitAll: 'M12 2v20M7 5h10M7 19h10M5 12h4M15 12h4',
  trimLeft: 'M6 4v16M10 12h10M14 8l-4 4 4 4',
  trimRight: 'M18 4v16M4 12h10M10 8l4 4-4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  magnet: 'M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4',
  skim: 'M12 3v18M8 3h8M4 12h3M17 12h3',
  zoomIn: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4M8 11h6M11 8v6',
  zoomOut: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4M8 11h6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9 9 0 0 0 4.4-1.1',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6',
  media: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  fx: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  ref: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  props: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  chat: 'M4 5h16v11H9l-5 4z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  start: 'M6 5v14M18 5l-9 7 9 7',
  loop: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  // 轨道头图标（照剪映：文字轨 TT、视频轨、音频轨带音符的圆）
  tt: 'M3 7V5h9v2M7.5 5v14M6 19h3M13 11v-1.5h8V11M17 9.5V19M15.5 19h3',
  video: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  audioTrack: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM11 15.5V8l4.5-1.2M11 15.5a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0z',
  wave: 'M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
};

export const Icon = ({name, size = 16, fill = false}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={P[name]} />
  </svg>
);
