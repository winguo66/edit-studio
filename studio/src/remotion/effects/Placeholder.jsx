import {AbsoluteFill} from 'remotion';
import {FONTS} from '../anim.js';

// B roll 占位：素材还没到时先盖在画面上，写清楚这里要放什么（分镜预览、粗剪时用）
export const Placeholder = ({params: p}) => (
  <AbsoluteFill
    style={{
      backgroundColor: '#17191d',
      backgroundImage:
        'linear-gradient(#ffffff0d 1px, transparent 1px), linear-gradient(90deg, #ffffff0d 1px, transparent 1px), linear-gradient(160deg, #262a32 0%, #121418 100%)',
      backgroundSize: '60px 60px, 60px 60px, 100% 100%',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <div
      style={{
        width: '78%',
        padding: '60px 48px',
        border: '4px dashed #e2876a',
        borderRadius: 36,
        textAlign: 'center',
        color: '#f1f1f1',
        fontFamily: FONTS.hei,
        marginTop: `${p.y - 50}%`,
      }}
    >
      <div style={{display: 'inline-block', padding: '6px 22px', borderRadius: 12, background: '#e2876a', color: '#111', font: `700 38px/1.4 ${FONTS.din}`, letterSpacing: '0.08em'}}>B ROLL</div>
      <div style={{fontSize: 64, fontWeight: 600, lineHeight: 1.45, marginTop: 34, whiteSpace: 'pre-line'}}>{p.text}</div>
      {p.note ? <div style={{fontSize: 36, color: '#e2876a', marginTop: 22}}>{p.note}</div> : null}
    </div>
  </AbsoluteFill>
);

export const placeholder = {
  label: 'B roll 占位',
  desc: '素材还没到时先占位，写清楚这里要放什么画面',
  component: Placeholder,
  duration: 3,
  defaults: {text: '这里放 B roll 素材', note: '需要你提供', y: 42},
  schema: [
    {key: 'text', label: '画面说明', type: 'textarea', group: '内容'},
    {key: 'note', label: '备注', type: 'text', group: '内容'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '内容'},
  ],
};
