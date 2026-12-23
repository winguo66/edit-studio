import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress, animStyle} from '../anim.js';

// 人物介绍卡
// 画面一侧的小卡片：金色细竖线 + 名字（年份）+ 几行身份，逐行浮起（间隔 0.15 s），放在脸旁边不挡脸、在平台安全区里
export const IntroCard = ({params: p, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const lines = (p.lines || '').split('\n').filter(Boolean);
  const out = 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps);
  const bar = progress(frame, 0, 0.25 * fps);
  const right = p.side === 'right';
  const item = (i) => animStyle('softRise', progress(frame, (0.1 + i * p.gap) * fps, 0.35 * fps));
  return (
    <div style={{position: 'absolute', [right ? 'right' : 'left']: `${p.margin}%`, top: `${p.y}%`, maxWidth: `${p.maxWidth}%`, opacity: out,
      display: 'flex', flexDirection: right ? 'row-reverse' : 'row', gap: 18, alignItems: 'stretch'}}>
      <div style={{width: 5, background: 'linear-gradient(#f3d27a, #c8962e)', transform: `scaleY(${bar})`, transformOrigin: '50% 0', borderRadius: 3, boxShadow: '0 0 10px rgba(0,0,0,0.5)'}} />
      <div style={{background: `rgba(10,10,12,${p.bg})`, padding: '18px 24px 20px', borderRadius: 10, backdropFilter: p.bg > 0 ? 'blur(6px)' : undefined,
        textAlign: right ? 'right' : 'left', opacity: Math.min(1, bar * 1.5)}}>
        <div style={{...item(0), fontFamily: FONTS.hei, fontWeight: 700, fontSize: p.nameSize, color: '#fff', lineHeight: 1.15, letterSpacing: '0.04em', textShadow: '0 2px 8px rgba(0,0,0,0.6)'}}>
          {p.name}<span style={{fontWeight: 500, fontSize: p.nameSize * 0.62, color: '#f3d27a', marginLeft: 10}}>{p.years}</span>
        </div>
        {lines.map((l, i) => (
          <div key={i} style={{...item(i + 1), fontFamily: FONTS.hei, fontWeight: 500, fontSize: p.lineSize, color: 'rgba(255,255,255,0.92)', marginTop: 10, lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.6)'}}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

export const introCard = {
  label: '人物介绍卡',
  desc: '人物第一次出现时放在画面一侧：名字（年份）+ 几行身份，逐行浮起，不挡脸',
  component: IntroCard,
  duration: 3,
  defaults: {name: '人物姓名', years: '身份 / 年份', lines: '第一行介绍\n第二行介绍\n第三行介绍', side: 'left', margin: 13, y: 58, maxWidth: 62, nameSize: 52, lineSize: 34, gap: 0.15, bg: 0.55, exitDur: 0.3},
  schema: [
    {key: 'name', label: '名字', type: 'text', group: '内容'},
    {key: 'years', label: '年份', type: 'text', group: '内容'},
    {key: 'lines', label: '身份（一行一条）', type: 'textarea', group: '内容'},
    {key: 'side', label: '放在', type: 'select', options: [['left', '左边'], ['right', '右边']], group: '位置'},
    {key: 'margin', label: '离边', type: 'number', min: 0, max: 40, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '上边位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'maxWidth', label: '最宽', type: 'number', min: 20, max: 90, step: 1, unit: '%', group: '位置'},
    {key: 'nameSize', label: '名字字号', type: 'number', min: 24, max: 100, step: 1, unit: 'px', group: '外观'},
    {key: 'lineSize', label: '身份字号', type: 'number', min: 18, max: 70, step: 1, unit: 'px', group: '外观'},
    {key: 'bg', label: '底色深浅', type: 'number', min: 0, max: 0.9, step: 0.05, group: '外观'},
    {key: 'gap', label: '逐行间隔', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 1, step: 0.05, unit: 's', group: '动画'},
  ],
};
