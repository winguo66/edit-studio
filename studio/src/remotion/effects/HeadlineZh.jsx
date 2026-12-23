import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS} from '../anim.js';

// 新闻标题擦成中文：引用英文媒体的标题画面时，先给英文原标题，再从左往右擦成中文。
// 自带一块深色底板盖住原画面里的英文标题（上下模糊版式里横屏画面在 31%~63% 那一条），报头小字保留英文证明出处。
const SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';
export const HeadlineZh = ({params: p}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const s = width / 1080;
  const t = frame / fps;
  const k = interpolate(t, [p.eraseDelay, p.eraseDelay + p.eraseDur], [0, 100], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const fade = interpolate(t, [0, 0.2], [0, 1], {extrapolateRight: 'clamp'});
  const line = {position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: `0 ${70 * s}px`};
  const hl = String(p.zh).replaceAll('\\n', '\n').split(/【|】/).map((x, i) => (i % 2 ? <span key={i} style={{color: p.highlight}}>{x}</span> : x));
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 0, right: 0, top: `${p.top}%`, height: `${p.height}%`, background: p.panel ? 'linear-gradient(180deg, #0a1422 0%, #0d1b2e 55%, #08101c 100%)' : 'transparent', opacity: fade}}>
        <div style={{position: 'absolute', left: 0, right: 0, top: '17%', textAlign: 'center', color: 'rgba(255,255,255,0.82)', fontFamily: SERIF, fontSize: 24 * s, letterSpacing: '0.14em'}}>{p.source}</div>
        <div style={{position: 'absolute', left: 0, right: 0, top: '27%', bottom: '12%'}}>
          <div style={{...line, color: '#fff', fontFamily: SERIF, fontWeight: 700, fontSize: p.enSize * s, lineHeight: 1.22, clipPath: `inset(0 0 0 ${k}%)`}}>{p.en}</div>
          <div style={{...line, color: '#fff', fontFamily: FONTS.song ?? SERIF, fontWeight: 900, fontSize: p.zhSize * s, lineHeight: 1.3, letterSpacing: '0.04em', whiteSpace: 'pre-line', wordBreak: 'keep-all', clipPath: `inset(0 ${100 - k}% 0 0)`}}><span>{hl}</span></div>
          <div style={{position: 'absolute', top: '8%', bottom: '8%', left: `${k}%`, width: 3 * s, background: p.highlight, opacity: k > 0 && k < 100 ? 0.9 : 0}} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
export const headlineZh = {
  label: '新闻标题擦成中文',
  desc: '英文媒体标题先出原文，再从左往右擦成中文（深色底板盖住原画面的英文标题，报头保留英文）',
  component: HeadlineZh,
  duration: 3,
  defaults: {source: 'THE DAILY SAMPLE', en: 'City Opens Its First Night Library', zh: '城里开了第一家【深夜】图书馆', enSize: 58, zhSize: 68, highlight: '#ffd400', top: 30.73, height: 31.67, panel: true, eraseDelay: 0.6, eraseDur: 0.5},
  schema: [
    {key: 'source', label: '报头（英文）', type: 'text', group: '内容'},
    {key: 'en', label: '英文标题', type: 'text', group: '内容'},
    {key: 'zh', label: '中文标题（【】标强调）', type: 'text', group: '内容'},
    {key: 'enSize', label: '英文字号', type: 'number', min: 24, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'zhSize', label: '中文字号', type: 'number', min: 24, max: 140, step: 1, unit: 'px', group: '外观'},
    {key: 'highlight', label: '强调色', type: 'color', group: '外观'},
    {key: 'top', label: '底板上沿', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'height', label: '底板高度', type: 'number', min: 5, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'eraseDelay', label: '多久开始擦', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'eraseDur', label: '擦除时长', type: 'number', min: 0.1, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
