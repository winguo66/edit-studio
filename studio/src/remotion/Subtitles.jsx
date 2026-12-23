import {useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, animStyle, progress} from './anim.js';
import {useUserFonts} from './userFonts.js';

export const Subtitles = ({subtitles, hidden = [], moved = []}) => {
  useUserFonts(); // 字幕字体可能是用户字体（后现代体）
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const mv = moved.find(([a, b]) => t >= a && t < b);
  const s = mv ? {...subtitles.style, y: mv[2]} : subtitles.style;
  const item = subtitles.items.find((it) => !it.hidden && t >= it.start && t < it.end);
  if (!item || hidden.some(([a, b]) => t >= a && t < b)) return null;
  const p = progress(frame, item.start * fps, 0.15 * fps);
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: `${s.y}%`,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          ...animStyle(s.animate, p),
          position: 'relative',
          maxWidth: `${s.maxWidth}%`,
          textAlign: 'center',
          fontFamily: FONTS[s.font],
          fontWeight: s.weight,
          fontSize: s.fontSize,
          lineHeight: 1.35,
          whiteSpace: 'pre-line', // 文字里的 \n = 手动换行（长句按语义均分两行，不让最后一个字单独掉下去）
          color: s.color,
          letterSpacing: `${s.letterSpacing}em`,
          WebkitTextStroke: s.strokeWidth ? `${s.strokeWidth * 2}px ${s.strokeColor}` : undefined,
          paintOrder: 'stroke fill',
          textShadow:
            [
              s.hardShadow ? `${s.hardShadow}px ${s.hardShadow}px 0 rgba(0,0,0,0.7)` : '',
              s.shadow ? `0 2px ${s.shadow}px rgba(0,0,0,0.85)` : '',
              // glow：一圈柔和的暗光，压在白色界面上也看得清（style.glow = 半径 px）
              s.glow ? `0 0 ${s.glow}px rgba(0,0,0,0.9), 0 0 ${s.glow * 2}px rgba(0,0,0,0.6)` : '',
            ]
              .filter(Boolean)
              .join(', ') || undefined,
          background: s.box ? `rgba(0,0,0,${s.boxOpacity})` : undefined,
          padding: s.box ? '6px 18px' : 0,
          borderRadius: 8,
        }}
      >
        {/* 【关键词】高亮成金色、略放大（文稿 sub 里用【】标） */}
        {item.text.split(/(【[^】]*】)/).map((part, i) =>
          part.startsWith('【') ? (
            <span key={i} style={{color: s.highlightColor ?? '#ffd54a', fontSize: '1.08em'}}>
              {part.slice(1, -1)}
            </span>
          ) : (
            part
          ),
        )}
        {/* 原声双语字幕：中文留在普通字幕的位置（下三分之一），英文挂在中文下面，不把中文往上顶 */}
        {item.en ? (
          <div style={{position: 'absolute', left: '50%', top: '100%', transform: 'translateX(-50%)', width: '100vw', maxWidth: `${s.maxWidth * 1.15}%`, fontFamily: FONTS.optima, fontWeight: 500, fontSize: '0.56em', letterSpacing: '0.02em', lineHeight: 1.3, marginTop: 6, opacity: 0.92}}>{item.en}</div>
        ) : null}
      </div>
    </div>
  );
};
