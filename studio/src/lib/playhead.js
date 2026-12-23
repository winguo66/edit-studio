import {useSyncExternalStore} from 'react';

// 播放头单独成一个小 store：播放时每秒更新 30 次，但只有订阅它的组件（播放头、时间码、当前字幕高亮……）跟着刷新，
// 整个界面（时间线上的片段、字幕、属性面板）不用每帧重画。
//   view  = 画面当前显示的帧
//   frame = 播放头所在帧（预览轴悬停时画面会跳，但播放头不动）
//   skim  = 预览轴悬停时，播放头停在哪一帧（不悬停为 null）
let state = {view: 0, frame: 0, skim: null};
const listeners = new Set();

export const playhead = {
  get: () => state,
  set(next) {
    const s = {...state, ...next};
    if (s.view === state.view && s.frame === state.frame && s.skim === state.skim) return;
    state = s;
    for (const l of listeners) l();
  },
  subscribe(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

// 订阅播放头的一部分：selector 要返回数字 / 字符串 / 布尔这类简单值，值变了组件才会刷新
export const usePlayhead = (selector) => useSyncExternalStore(playhead.subscribe, () => selector(state));
