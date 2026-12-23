import {AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {J, darkPage, fileSrc} from './tech.jsx';

// 章节卡：
// 深色底，窄体粗白字标题 + 下面一行蓝色「STRATEGY #1」，可选标题上方小图标、背景里慢慢划过的橙色细斜线。
// 入场两种：
//   v    — 上一个画面只剩一个倒三角（顶边铺满、尖朝下），三角往上缩成一个点，深色底从两边合拢（0.3 秒）
//   line — 上一个画面先收成中间一条竖带 → 一根白竖线 → 竖线缩没，接着一根白横线从中间展开再淡掉（0.5 秒）
export const TechChapter = ({params: p, mediaBase}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const t = frame / fps;
  let clip = 'none';
  let lineEl = null;
  let contentAt = 0.05;
  if (p.wipe === 'v') {
    const q = progress(frame, 0, 0.3 * fps);
    const a = 50 * q; // 三角顶边从两侧往中间收
    const h = 100 * (1 - q); // 尖从底部往上收
    clip = `polygon(0 0, ${a}% 0, 50% ${h}%, ${100 - a}% 0, 100% 0, 100% 100%, 0 100%)`;
    contentAt = 0.28;
  } else if (p.wipe === 'line') {
    const q = progress(frame, 0, 0.18 * fps);
    const half = 50 * (1 - q);
    clip = `polygon(0 0, ${50 - half}% 0, ${50 - half}% 100%, ${50 + half}% 100%, ${50 + half}% 0, 100% 0, 100% 100%, 0 100%)`;
    const vh = interpolate(t, [0.16, 0.34], [100, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    const hw = interpolate(t, [0.3, 0.46, 0.62], [0, 26, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    lineEl = (
      <>
        {vh > 0 && t >= 0.16 ? <div style={{position: 'absolute', left: '50%', top: `${50 - vh / 2}%`, width: 3 * s, height: `${vh}%`, marginLeft: -1.5 * s, background: '#fff'}} /> : null}
        {hw > 0 ? <div style={{position: 'absolute', top: '50%', left: `${50 - hw / 2}%`, width: `${hw}%`, height: 3 * s, background: '#fff', opacity: 0.8}} /> : null}
      </>
    );
    contentAt = 0.5;
  }
  const pt = progress(frame, contentAt * fps, 0.28 * fps);
  const ps = progress(frame, (contentAt + 0.25) * fps, 0.3 * fps);
  const pi = progress(frame, (contentAt - 0.05) * fps, 0.3 * fps);
  // 背景里的橙色细斜线：几条平行线从左下往右上慢慢划过
  const streaks = p.streaks
    ? [0, 1, 2].map((k) => {
        const off = ((t * 0.12 + k * 0.37) % 1) * 160 - 30;
        return (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: `${off - 40}%`,
              top: `${18 + k * 27}%`,
              width: '80%',
              height: 2.4 * s,
              background: `linear-gradient(90deg, transparent, ${p.streakColor} 30%, ${p.streakColor} 70%, transparent)`,
              opacity: 0.7,
              transform: 'rotate(-28deg)',
            }}
          />
        );
      })
    : null;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{...darkPage(s), clipPath: clip, WebkitClipPath: clip, overflow: 'hidden'}}>
        {streaks}
        <div style={{position: 'absolute', left: '6%', right: '6%', top: `${p.y}%`, transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
          {p.icon ? (
            <Img src={fileSrc(p.icon, mediaBase)} style={{width: 120 * s, height: 120 * s, objectFit: 'contain', borderRadius: 26 * s, marginBottom: 36 * s, opacity: pi, transform: `scale(${0.7 + 0.3 * pi})`}} />
          ) : null}
          <div
            style={{
              fontFamily: FONTS.dinc,
              fontWeight: 700,
              fontSize: p.titleSize * s,
              letterSpacing: '0.04em',
              color: J.white,
              lineHeight: 1.05,
              opacity: pt,
              transform: `scale(${1.12 - 0.12 * pt})`,
            }}
          >
            {p.title}
          </div>
          {p.sub ? (
            <div style={{marginTop: 24 * s, fontFamily: FONTS.dinc, fontWeight: 700, fontSize: p.titleSize * 0.52 * s, letterSpacing: '0.06em', color: J.blue, opacity: ps}}>{p.sub}</div>
          ) : null}
        </div>
      </AbsoluteFill>
      {lineEl}
    </AbsoluteFill>
  );
};

export const techChapter = {
  label: '章节卡（Tech）',
  desc: '深色底 + 窄体白字标题 + 蓝色「STRATEGY #1」；倒三角收拢 / 竖线收拢两种入场',
  component: TechChapter,
  duration: 2.6,
  defaults: {title: '先进门再说', sub: 'STRATEGY #1', icon: '', wipe: 'v', streaks: false, streakColor: '#e8892b', titleSize: 110, y: 46},
  schema: [
    {key: 'title', label: '标题', type: 'text', group: '内容'},
    {key: 'sub', label: '副标题（蓝）', type: 'text', group: '内容'},
    {key: 'icon', label: '标题上方图标', type: 'text', group: '内容'},
    {key: 'wipe', label: '入场', type: 'select', options: [['v', '倒三角收拢'], ['line', '竖线收拢'], ['none', '直接切']], group: '动画'},
    {key: 'streaks', label: '背景橙色斜线', type: 'bool', group: '外观'},
    {key: 'streakColor', label: '斜线颜色', type: 'color', group: '外观'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 220, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '位置'},
  ],
};
