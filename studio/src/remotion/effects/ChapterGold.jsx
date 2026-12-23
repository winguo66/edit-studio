import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {Vid} from '../Vid.jsx';
import {FONTS, GOLD, progress} from '../anim.js';
import {toFrames} from '../timeline.js';
import {videoRange} from './media.js';

// 章节金字：
// 背景是一段素材画面，模糊 + 压暗 + 缓推，让人知道「他在演讲」但不抢字；
// 上面金色宋体大字逐字浮起，序号 #1/4 先渐显，英文最后浮上来；结尾整体淡出
export const ChapterGold = ({params: p, project, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const asset = project.assets[p.asset];
  const chars = Array.from(p.title);
  // 标题太长时自动缩小，保证一行放得下
  const titleW = chars.length * p.fontSize * (1 + p.letterSpacing);
  const fs = titleW > width * 0.9 ? (p.fontSize * width * 0.9) / titleW : p.fontSize;
  const bgIn = p.noFadeIn ? 1 : progress(frame, 0, 0.35 * fps); // 和前一段整屏画面严丝合缝时背景一上来就实
  const out = p.noFadeOut ? 1 : 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  const zoom = 1 + (p.zoom - 1) * (frame / Math.max(1, durationInFrames));
  const kickerIn = progress(frame, 0.1 * fps, 0.35 * fps);
  const charIn = (i) => progress(frame, (p.delay + i * p.stagger) * fps, Math.max(1, p.enterDur * fps));
  const subIn = progress(frame, (p.delay + chars.length * p.stagger + p.enterDur * 0.5) * fps, 0.4 * fps);
  const shadow = 'drop-shadow(0 4px 10px rgba(0,0,0,0.65))';
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{background: '#000', opacity: bgIn}}>
        {asset ? (
          <Vid
            mediaBase={mediaBase}
            project={project}
            {...videoRange(project, asset, mediaBase, p.from, p.from + (durationInFrames + 1) / fps, fps)}
            muted
            style={{
              position: 'absolute',
              inset: `-${p.blur * 2}px`,
              width: `calc(100% + ${p.blur * 4}px)`,
              height: `calc(100% + ${p.blur * 4}px)`,
              objectFit: 'cover',
              filter: `blur(${p.blur * bgIn}px) brightness(${1 - p.dim * bgIn})`,
              transform: `scale(${zoom})`,
            }}
            pauseWhenBuffering
          />
        ) : null}
        <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 50%, transparent 30%, rgba(0,0,0,0.55) 100%)'}} />
      </AbsoluteFill>
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', transform: `translateY(${p.y - 50}%)`}}>
        <div style={{textAlign: 'center'}}>
          <div style={{fontFamily: FONTS.optima, fontWeight: 700, fontSize: p.kickerSize, letterSpacing: '0.12em', marginBottom: fs * 0.12, opacity: kickerIn, ...GOLD, filter: shadow}}>{p.kicker}</div>
          <div style={{display: 'flex', justifyContent: 'center', gap: fs * p.letterSpacing}}>
            {chars.map((ch, i) => {
              const e = charIn(i);
              return (
                <span
                  key={i}
                  style={{
                    fontFamily: FONTS.song,
                    fontWeight: 900,
                    fontSize: fs,
                    lineHeight: 1.15,
                    opacity: e,
                    transform: `translateY(${(1 - e) * fs * 0.35}px)`,
                    filter: e < 1 ? `blur(${(1 - e) * 10}px) ${shadow}` : shadow,
                    ...GOLD,
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </div>
          <div style={{fontFamily: FONTS.optima, fontSize: p.subSize, letterSpacing: '0.32em', marginRight: '-0.32em', marginTop: p.subGap, whiteSpace: 'nowrap', opacity: subIn, transform: `translateY(${(1 - subIn) * 14}px)`, ...GOLD, filter: shadow}}>
            {p.sub}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const chapterGold = {
  label: '章节金字',
  desc: '章节开头：素材画面模糊压暗当背景，金色宋体大字逐字浮起，序号和英文渐显；结尾淡出',
  component: ChapterGold,
  duration: 2.8,
  defaults: {
    asset: '',
    from: 0,
    blur: 18,
    dim: 0.45,
    zoom: 1.06,
    kicker: '#1/4',
    title: '听众为先',
    sub: 'AUDIENCE FIRST',
    fontSize: 170,
    letterSpacing: 0.12,
    kickerSize: 46,
    subSize: 36,
    subGap: 18,
    y: 46,
    delay: 0.2,
    stagger: 0.1,
    enterDur: 0.45,
    exitDur: 0.3,
  },
  schema: [
    {key: 'kicker', label: '序号', type: 'text', group: '文字'},
    {key: 'title', label: '标题', type: 'text', group: '文字'},
    {key: 'sub', label: '英文', type: 'text', group: '文字'},
    {key: 'fontSize', label: '标题字号', type: 'number', min: 60, max: 300, step: 1, unit: 'px', group: '文字'},
    {key: 'letterSpacing', label: '字距', type: 'number', min: 0, max: 0.6, step: 0.01, unit: 'em', group: '文字'},
    {key: 'kickerSize', label: '序号字号', type: 'number', min: 16, max: 120, step: 1, unit: 'px', group: '文字'},
    {key: 'subSize', label: '英文字号', type: 'number', min: 12, max: 100, step: 1, unit: 'px', group: '文字'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '文字'},
    {key: 'asset', label: '背景素材 id', type: 'text', group: '背景', hint: 'project.json 里 assets 的 id'},
    {key: 'from', label: '素材起点', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '背景'},
    {key: 'blur', label: '模糊', type: 'number', min: 0, max: 60, step: 1, unit: 'px', group: '背景'},
    {key: 'dim', label: '压暗', type: 'number', min: 0, max: 0.9, step: 0.05, group: '背景'},
    {key: 'zoom', label: '缓推到', type: 'number', min: 1, max: 1.3, step: 0.01, group: '背景'},
    {key: 'delay', label: '标题开始', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '逐字间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'enterDur', label: '浮起时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
