import {Img, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {SpeakerView, imageSrc} from './SpeakerView.jsx';

// 左边圆形人像（白边、蓝底黑白照）压在一个白色细线圆角框的左端，框里两行白色宋体名言；淡入
export const QuoteBar = ({params: p, durationInFrames, project, mediaBase, overlay}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fade = Math.min(progress(frame, 0, p.enterDur * fps), 1 - progress(frame, durationInFrames - p.exitDur * fps, p.exitDur * fps));
  const D = p.portraitSize;
  const lines = p.text.split('/');
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)', opacity: fade, display: 'flex', alignItems: 'center'}}>
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: D,
          height: D,
          borderRadius: '50%',
          overflow: 'hidden',
          border: `${Math.max(3, D * 0.035)}px solid #f4f1ea`,
          background: '#3b6f9e',
          boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
          flex: '0 0 auto',
        }}
      >
        {p.image ? (
          <Img src={imageSrc(p.image, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'cover', filter: 'grayscale(1) contrast(1.15)', mixBlendMode: 'luminosity'}} />
        ) : (
          <SpeakerView
            project={project}
            mediaBase={mediaBase}
            overlay={overlay}
            style={{width: D * 2.2, height: D * 2.2 * 16 / 9, left: D / 2 - D * 1.1, top: D / 2 - D * 2.2 * 16 / 9 * 0.24}}
          />
        )}
      </div>
      <div
        style={{
          marginLeft: -D * 0.25,
          padding: `${p.fontSize * 0.45}px ${p.fontSize * 0.9}px ${p.fontSize * 0.45}px ${D * 0.25 + p.fontSize * 0.5}px`,
          border: '2px solid rgba(255,255,255,0.9)',
          borderRadius: p.fontSize * 0.3,
          background: 'rgba(0,0,0,0.12)',
        }}
      >
        {lines.map((l, i) => (
          <div key={i} style={{fontFamily: FONTS.song, fontWeight: 700, fontSize: p.fontSize, letterSpacing: '0.16em', lineHeight: 1.6, color: '#fff', whiteSpace: 'nowrap', textShadow: '0 2px 6px rgba(0,0,0,0.5)'}}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

export const quoteBar = {
  label: '名言条',
  desc: ' 叔本华「人生就像钟摆一样」：圆形人像 + 白线框两行名言，淡入',
  component: QuoteBar,
  duration: 4,
  defaults: {text: '人生就像钟摆一样/在痛苦与无聊之间来回摆动', image: '', portraitSize: 190, fontSize: 46, x: 50, y: 72, enterDur: 0.3, exitDur: 0.2},
  schema: [
    {key: 'text', label: '名言', type: 'textarea', group: '内容', hint: '用 / 换行'},
    {key: 'image', label: '人像图片', type: 'text', group: '内容', hint: '项目文件夹内的图片路径，如 media/schopenhauer.jpg；留空则用主讲人画面'},
    {key: 'portraitSize', label: '人像直径', type: 'number', min: 60, max: 400, step: 1, unit: 'px', group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 20, max: 100, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'enterDur', label: '淡入', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
