import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';

// 白底编号卡片页：
// 浅灰白底，顶部小图标 + 粗体标题（【】里的字带下划线），下面 01 / 02 / 03 卡片逐张浮现，
// 卡片里是蓝色编号方块 + 一行标题 + 灰色骨架线。常接在「图标翻转过场」后面（底色一致）。
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

const Title = ({text, s}) =>
  text.split(/(【[^】]*】)/).map((seg, i) =>
    seg.startsWith('【') ? (
      <span key={i} style={{borderBottom: `${4 * s}px solid #202124`, paddingBottom: 2 * s}}>
        {seg.slice(1, -1)}
      </span>
    ) : (
      <span key={i}>{seg}</span>
    ),
  );

export const TechCards = ({params: p, durationInFrames, mediaBase}) => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  const s = W / 1080;
  const items = p.items.split('/').map((x) => x.trim());
  const outF = p.exitDur * fps;
  const pOut = outF > 0 ? 1 - progress(frame, durationInFrames - outF, outF) : 1;
  const ph = progress(frame, p.headerAt * fps, 0.35 * fps);
  return (
    <AbsoluteFill style={{background: p.bg, opacity: pOut}}>
      <div
        style={{
          position: 'absolute',
          top: `${p.y}%`,
          left: '7%',
          right: '7%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18 * s,
          opacity: ph,
          transform: `translateY(${(1 - ph) * 24 * s}px)`,
        }}
      >
        {p.icon ? <Img src={src(p.icon, mediaBase)} style={{width: 84 * s, height: 84 * s, objectFit: 'contain'}} /> : null}
        <div style={{fontFamily: FONTS.hei, fontWeight: 700, fontSize: p.titleSize * s, color: '#202124', letterSpacing: '0.02em'}}>
          <Title text={p.title} s={s} />
        </div>
      </div>
      {items.map((it, i) => {
        const pc = progress(frame, (p.cardsAt + i * p.stagger) * fps, 0.4 * fps);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: '9%',
              right: '9%',
              top: `${p.y + 8 + i * p.gap}%`,
              background: '#ffffff',
              borderRadius: 22 * s,
              boxShadow: `0 ${6 * s}px ${26 * s}px rgba(32,33,36,0.08), 0 0 0 ${1.5 * s}px rgba(32,33,36,0.06)`,
              padding: `${40 * s}px ${44 * s}px`,
              display: 'flex',
              gap: 28 * s,
              alignItems: 'flex-start',
              opacity: pc,
              transform: `translateY(${(1 - pc) * 30 * s}px)`,
            }}
          >
            <div
              style={{
                flex: 'none',
                width: 96 * s,
                height: 96 * s,
                borderRadius: 16 * s,
                background: p.accent,
                color: '#fff',
                fontFamily: FONTS.din,
                fontWeight: 700,
                fontSize: 46 * s,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {String(i + 1).padStart(2, '0')}
            </div>
            <div style={{flex: 1, paddingTop: 4 * s}}>
              <div style={{fontFamily: FONTS.hei, fontWeight: 600, fontSize: 50 * s, color: '#202124', marginBottom: 22 * s}}>{it}</div>
              <div style={{height: 16 * s, borderRadius: 8 * s, background: '#e8eaed', width: '92%', marginBottom: 14 * s}} />
              <div style={{height: 16 * s, borderRadius: 8 * s, background: '#e8eaed', width: '64%'}} />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const techCards = {
  label: '白底编号卡片页',
  desc: '浅灰白底 + 顶部标题（【】下划线）+ 01/02/03 卡片逐张浮现（Tech 开场后的目录页）',
  component: TechCards,
  duration: 5,
  defaults: {
    title: '先剪文稿的【3 个原因】',
    items: '改字最快 / 不用反复看片 / 画面跟着文稿走',
    icon: '',
    bg: '#f6f7f9',
    accent: '#1a73e8',
    titleSize: 54,
    y: 22,
    gap: 15.5,
    headerAt: 0.15,
    cardsAt: 0.8,
    stagger: 0.25,
    exitDur: 0,
  },
  schema: [
    {key: 'title', label: '标题（【】= 下划线）', type: 'text', group: '内容'},
    {key: 'items', label: '卡片（/ 分隔）', type: 'text', group: '内容'},
    {key: 'icon', label: '标题前小图标', type: 'text', group: '内容'},
    {key: 'bg', label: '底色', type: 'color', group: '外观'},
    {key: 'accent', label: '编号颜色', type: 'color', group: '外观'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 24, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'y', label: '标题位置', type: 'number', min: 0, max: 80, step: 0.5, unit: '%', group: '位置'},
    {key: 'gap', label: '卡片间距', type: 'number', min: 5, max: 30, step: 0.5, unit: '%', group: '位置'},
    {key: 'headerAt', label: '标题出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'cardsAt', label: '第一张卡出现', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '卡片间隔', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '淡出时长', type: 'number', min: 0, max: 2, step: 0.05, unit: 's', group: '动画'},
  ],
};
