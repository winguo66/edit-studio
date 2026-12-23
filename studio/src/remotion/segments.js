// 工作台播放用的小片段（@seg）清单：前端（media.js 取地址 / App.jsx 预下载）和开发服务器（vite.config.js 提前切好）共用同一份算法，
// 不依赖 remotion，node 和浏览器都能 import。
// 一段素材用到 from~to 秒 → 切成整秒对齐的 [a, b) 小文件（b 多留 1 秒），时间线小改动时窗口往往不变，片段可以复用。
export const segWindow = (from, to) => [Math.max(0, Math.floor(from + 1e-6)), Math.ceil(to - 1e-6) + 1];
export const isVideoFile = (rel) => /\.(mp4|mov|m4v|webm)$/i.test(rel ?? '');

// 时间线上会用到的所有小片段：主轨片段、B roll、章节金字背景、双窗对照
export const listSegments = (project) => {
  const out = new Map(); // key → {id, a, b}
  const add = (id, from, to) => {
    const asset = project.assets?.[id];
    if (!asset || !isVideoFile(asset.preview ?? asset.proxy) || !(to > from)) return;
    const [a, b] = segWindow(from, to);
    out.set(`${id}/${a}_${b}`, {id, a, b});
  };
  let t = 0;
  for (const c of project.clips ?? []) {
    const d = Math.max(0, c.out - c.in);
    add(c.asset, c.in, c.out);
    t += d;
  }
  for (const o of project.overlays ?? []) {
    if (o.hidden || !o.params?.asset) continue;
    const p = o.params;
    if (o.type === 'broll') add(p.asset, p.from ?? 0, (p.from ?? 0) + o.duration * (p.speed ?? 1));
    else if (o.type === 'chapterGold' || o.type === 'dualWindow' || o.type === 'screenMagnify') add(p.asset, p.from ?? 0, (p.from ?? 0) + o.duration);
  }
  return [...out.values()];
};
