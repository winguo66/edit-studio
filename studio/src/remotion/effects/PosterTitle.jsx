import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';

// 双拼海报标题：上下两张画面各压一个超大英文单词，
// 字体是压缩版高反差衬线（Didone：粗竖笔 + 发丝细线），主体（树 / 大象）挡在字前面，字在景物后面。
// 这里用 Didot 粗体纵向拉高来模拟压缩 Didone；主体抠图用 tools/subject_mask.js（Vision 拎出主体）
// 动画：画面缓推，字母逐个从下往上浮起（文字都要有入场），主体始终在最前面
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
const FONTS = {
  didot: '"Didot", "Bodoni 72", "Times New Roman", serif',
  bodoni: '"Bodoni 72", "Didot", serif',
};

const Half = ({img, subject, word, color, top, h, focusX = 50, focusY, base = 1, zoom, p, frame, fps, W, mediaBase, delay}) => {
  const s = W / 1080;
  const letters = Array.from(word);
  const k = base * (1 + (zoom - 1) * Math.min(1, frame / (p.zoomDur * fps))); // 缓推（base > 1 时可以配合 focusX 把画面一侧的东西挤出去）
  const layer = (file) => (
    <Img
      src={src(file, mediaBase)}
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `50% ${focusY}%`, transform: `scale(${k})`, transformOrigin: `${focusX}% ${focusY}%`}}
    />
  );
  // 每个词都撑满画面宽度、高度一致：字母多的词字号小一点、拉得更高 → 越长的词越「压缩」（AFRICA 比 VLOG 更窄就是这样）
  const fontSize = Math.min(p.fontSize * s, (W * 0.92) / (letters.length * p.letterEm));
  const stretch = (p.capHeight * s) / (0.7 * fontSize);
  return (
    <div style={{position: 'absolute', left: 0, top, width: W, height: h, overflow: 'hidden'}}>
      {layer(img)}
      {/* 大字：在画面和主体之间 */}
      <div
        style={{
          position: 'absolute',
          left: W * 0.04,
          right: W * 0.04,
          top: h * p.wordY,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        {letters.map((ch, i) => {
          const e = progress(frame, (delay + i * p.stagger) * fps, p.enterDur * fps);
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                fontFamily: FONTS[p.font] ?? FONTS.didot,
                fontWeight: 700,
                fontSize,
                lineHeight: 1,
                color,
                textShadow: p.shadow ? `0 ${2 * s}px ${12 * s}px rgba(0,0,0,0.35)` : undefined,
                opacity: e,
                transform: `translateY(${(1 - e) * 60 * s}px) scaleY(${stretch})`,
                transformOrigin: '50% 0%',
                filter: e < 1 ? `blur(${(1 - e) * 10 * s}px)` : undefined,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
      {/* 主体挡在字前面 */}
      {subject ? layer(subject) : null}
    </div>
  );
};

export const PosterTitle = ({params: p, mediaBase, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const split = H * (p.split / 100);
  const out = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  return (
    <AbsoluteFill style={{background: '#000', opacity: out}}>
      <Half
        img={p.topImage}
        subject={p.topSubject}
        word={p.topWord}
        color={p.topColor}
        top={0}
        h={split}
        focusY={p.topFocusY}
        focusX={p.topFocusX}
        base={p.topScale}
        zoom={p.zoom}
        p={{...p, wordY: p.topWordY}}
        frame={frame}
        fps={fps}
        W={W}
        mediaBase={mediaBase}
        delay={0.1}
      />
      <Half
        img={p.bottomImage}
        subject={p.bottomSubject}
        word={p.bottomWord}
        color={p.bottomColor}
        top={split}
        h={H - split}
        focusY={p.bottomFocusY}
        focusX={p.bottomFocusX}
        base={p.bottomScale}
        zoom={p.zoom}
        p={{...p, wordY: p.bottomWordY}}
        frame={frame}
        fps={fps}
        W={W}
        mediaBase={mediaBase}
        delay={0.1 + Array.from(p.topWord).length * p.stagger * 0.6}
      />
    </AbsoluteFill>
  );
};

export const posterTitle = {
  label: '双拼海报标题',
  desc: '参考 金色人文 vlog 封面：上下两张画面各压一个超大压缩衬线英文单词（红 VLOG / 黑 AFRICA），主体挡在字前面；字母逐个浮起',
  component: PosterTitle,
  duration: 3,
  defaults: {
    topImage: '',
    topSubject: '',
    bottomImage: '',
    bottomSubject: '',
    topWord: 'VLOG',
    bottomWord: 'AFRICA',
    topColor: '#d3141c',
    bottomColor: '#0b0b0b',
    font: 'didot',
    fontSize: 330,
    capHeight: 560,
    letterEm: 0.78,
    shadow: true,
    topWordY: 0.1,
    bottomWordY: 0.12,
    topFocusY: 40,
    bottomFocusY: 55,
    topFocusX: 50,
    bottomFocusX: 50,
    topScale: 1,
    bottomScale: 1,
    split: 50,
    zoom: 1.08,
    zoomDur: 3,
    stagger: 0.09,
    enterDur: 0.45,
    exitDur: 0.25,
  },
  schema: [
    {key: 'topWord', label: '上半单词', type: 'text', group: '文字'},
    {key: 'bottomWord', label: '下半单词', type: 'text', group: '文字'},
    {key: 'topColor', label: '上半颜色', type: 'color', group: '文字'},
    {key: 'bottomColor', label: '下半颜色', type: 'color', group: '文字'},
    {key: 'font', label: '字体', type: 'select', options: [['didot', 'Didot（拉高模拟压缩 Didone）'], ['bodoni', 'Bodoni 72']], group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 80, max: 600, step: 1, unit: 'px', group: '文字'},
    {key: 'capHeight', label: '字高', type: 'number', min: 100, max: 1200, step: 5, unit: 'px', group: '文字', hint: '两个词一样高，字母多的自动更窄'},
    {key: 'letterEm', label: '字宽估算', type: 'number', min: 0.4, max: 1.2, step: 0.01, unit: 'em', group: '文字'},
    {key: 'shadow', label: '字投影', type: 'bool', group: '文字'},
    {key: 'topWordY', label: '上半字位置', type: 'number', min: -0.5, max: 1, step: 0.01, group: '文字'},
    {key: 'bottomWordY', label: '下半字位置', type: 'number', min: -0.5, max: 1, step: 0.01, group: '文字'},
    {key: 'topImage', label: '上半画面', type: 'text', group: '画面'},
    {key: 'topSubject', label: '上半主体（抠图）', type: 'text', group: '画面'},
    {key: 'bottomImage', label: '下半画面', type: 'text', group: '画面'},
    {key: 'bottomSubject', label: '下半主体（抠图）', type: 'text', group: '画面'},
    {key: 'topFocusY', label: '上半取景 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '画面'},
    {key: 'bottomFocusY', label: '下半取景 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '画面'},
    {key: 'topFocusX', label: '上半取景 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '画面'},
    {key: 'topScale', label: '上半放大', type: 'number', min: 1, max: 3, step: 0.01, group: '画面'},
    {key: 'bottomFocusX', label: '下半取景 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '画面'},
    {key: 'bottomScale', label: '下半放大', type: 'number', min: 1, max: 3, step: 0.01, group: '画面'},
    {key: 'split', label: '上下分界', type: 'number', min: 20, max: 80, step: 0.5, unit: '%', group: '画面'},
    {key: 'zoom', label: '缓推到', type: 'number', min: 1, max: 1.5, step: 0.01, group: '动画'},
    {key: 'stagger', label: '字母间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'enterDur', label: '字母浮起时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
