import {useVideoConfig} from 'remotion';
import {FONTS} from '../anim.js';

// 素材来源小字：右上角一行低透明度的字
export const SourceCredit = ({params: p}) => {
  const {width} = useVideoConfig();
  const s = width / 1080;
  return (
    <div style={{position: 'absolute', right: `${p.right}%`, top: `${p.y}%`, opacity: p.opacity, color: p.color, fontFamily: FONTS.shuhei, fontWeight: 700, fontSize: p.fontSize * s, letterSpacing: '0.04em', textShadow: `0 ${1 * s}px ${4 * s}px rgba(0,0,0,0.55)`, whiteSpace: 'nowrap'}}>
      {p.text}
    </div>
  );
};
export const sourceCredit = {
  label: '素材来源小字',
  desc: '右上角一行低透明度小字，写画面素材来源，整段挂着',
  component: SourceCredit,
  duration: 4,
  defaults: {text: '素材来源：', fontSize: 22, right: 4, y: 3.2, opacity: 0.25, color: '#ffffff'},
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 12, max: 60, step: 1, unit: 'px', group: '外观'},
    {key: 'opacity', label: '不透明度', type: 'number', min: 0.1, max: 1, step: 0.05, group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'right', label: '离右边', type: 'number', min: 0, max: 50, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  ],
};
