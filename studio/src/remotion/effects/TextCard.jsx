import {AbsoluteFill} from 'remotion';
import {useUserFonts} from '../userFonts.js';

// 浅蓝底 + 左上大引号 + 深灰粗黑字逐行 + 强调词底下半截黄色马克笔条 + 右下一小段横条。铺满整个画面，适合 3:4 封面静帧
// lines 用 \n 分行，【】里的字是强调词
const FONT = '"UF_SourceHanSansSC", "Source Han Sans SC", "PingFang SC", sans-serif';

export const TextCard = ({params: p}) => {
  useUserFonts();
  const fs = p.fontSize;
  const lines = String(p.lines).split('\n');
  const renderLine = (line, li) => {
    const parts = line.split(/(【[^】]*】)/).filter(Boolean);
    return (
      <div key={li} style={{whiteSpace: 'nowrap', lineHeight: p.lineHeight}}>
        {parts.map((s, i) => {
          const hl = s.startsWith('【');
          const t = hl ? s.slice(1, -1) : s;
          return (
            <span
              key={i}
              style={
                hl
                  ? {
                      backgroundImage: `linear-gradient(${p.hlColor}, ${p.hlColor})`,
                      backgroundRepeat: 'no-repeat',
                      backgroundSize: `100% ${p.hlHeight * 100}%`,
                      backgroundPosition: `0 ${p.hlBottom * 100}%`,
                    }
                  : undefined
              }
            >
              {t}
            </span>
          );
        })}
      </div>
    );
  };
  return (
    <AbsoluteFill style={{background: p.bg}}>
      <div style={{position: 'absolute', left: `${p.quoteX}%`, top: `${p.quoteY}%`, fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 900, fontSize: p.quoteSize, lineHeight: 1, color: p.quoteColor}}>“</div>
      <div
        style={{
          position: 'absolute',
          left: `${p.x}%`,
          top: `${p.y}%`,
          transform: 'translateY(-50%)',
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: fs,
          color: p.color,
          letterSpacing: `${p.letterSpacing}em`,
          WebkitTextStroke: p.stroke > 0 ? `${p.stroke}px ${p.color}` : undefined,
          paintOrder: 'stroke fill',
        }}
      >
        {lines.map(renderLine)}
      </div>
      <div style={{position: 'absolute', left: `${p.barX}%`, top: `${p.barY}%`, width: `${p.barW}%`, height: p.barH, background: p.quoteColor}} />
    </AbsoluteFill>
  );
};

export const textCard = {
  label: '文字卡',
  desc: '浅蓝底、左上大引号、深灰粗黑字、【强调词】下半截黄色马克笔条、右下小横条；铺满画面，做 3:4 封面静帧',
  component: TextCard,
  duration: 3,
  defaults: {
    lines: '把【重点】\n写在这里',
    bg: '#d3eefb',
    color: '#383d42',
    fontSize: 122,
    stroke: 3,
    letterSpacing: 0,
    lineHeight: 1.42,
    x: 12,
    y: 55,
    hlColor: '#f2f57f',
    hlHeight: 0.4,
    hlBottom: 0.86,
    quoteColor: '#9dcdec',
    quoteSize: 330,
    quoteX: 10.5,
    quoteY: 3.5,
    barX: 81,
    barY: 89.5,
    barW: 7,
    barH: 14,
  },
  schema: [
    {key: 'lines', label: '文字（换行分行，【】= 强调词）', type: 'text', group: '文字'},
    {key: 'color', label: '字色', type: 'color', group: '文字'},
    {key: 'fontSize', label: '字号', type: 'number', min: 40, max: 300, step: 1, unit: 'px', group: '文字'},
    {key: 'stroke', label: '加粗描边', type: 'number', min: 0, max: 10, step: 0.5, unit: 'px', group: '文字'},
    {key: 'lineHeight', label: '行距', type: 'number', min: 1, max: 2.5, step: 0.02, group: '文字'},
    {key: 'x', label: '左边距', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直中心', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'hlColor', label: '强调条颜色', type: 'color', group: '强调'},
    {key: 'hlHeight', label: '强调条高度（占字高）', type: 'number', min: 0.1, max: 1, step: 0.02, group: '强调'},
    {key: 'hlBottom', label: '强调条位置（1 = 贴底）', type: 'number', min: 0, max: 1, step: 0.02, group: '强调'},
    {key: 'bg', label: '底色', type: 'color', group: '装饰'},
    {key: 'quoteColor', label: '引号 / 横条颜色', type: 'color', group: '装饰'},
    {key: 'quoteSize', label: '引号大小', type: 'number', min: 50, max: 600, step: 1, unit: 'px', group: '装饰'},
  ],
};
