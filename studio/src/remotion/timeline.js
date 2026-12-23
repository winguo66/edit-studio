// 时间线计算（预览和导出共用）。所有时间单位为秒。

export function layoutClips(project) {
  let t = 0;
  return project.clips.map((c) => {
    const duration = Math.max(0, (c.out - c.in) / (c.speed ?? 1)); // 变速片段：画面长度 / 倍速 = 占的时间
    const r = {...c, start: t, duration};
    t += duration;
    return r;
  });
}

// 主视频轨的长度
export function videoDuration(project) {
  const clips = layoutClips(project);
  const last = clips[clips.length - 1];
  return Math.max(1, last ? last.start + last.duration : 0);
}

// 整条片子的长度 = 所有轨道里最晚结束的那个：音频 / 音乐 / 动效 / 字幕超出视频时自动续长，
// 超出部分画面是黑的、声音照常播；导出也按这个长度
export function projectDuration(project) {
  const ends = [videoDuration(project)];
  for (const a of project.audioClips ?? []) ends.push(a.at + (a.out - a.in));
  for (const m of project.musicCues ?? []) ends.push(m.at + m.dur);
  for (const x of project.sfx ?? []) ends.push(x.at + (x.dur ?? 2));
  for (const o of project.overlays ?? []) if (!o.hidden) ends.push(o.start + o.duration);
  for (const t of project.subtitles?.items ?? []) ends.push(t.end);
  return Math.max(1, ...ends.filter((x) => Number.isFinite(x)));
}

export const toFrames = (sec, fps) => Math.round(sec * fps);
