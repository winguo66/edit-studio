import {AbsoluteFill, Img, Loop, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {SpeakerView} from './SpeakerView.jsx';

// 排名卡牌：一排竖卡 NO.3 → NO.2 → NO.1，
// 卡片上方金色窄体粗字「NO.x」，黑底卡片 + 奶金细边框（带柔光）+ 内圈暗色细线，卡里插画，底部金色窄体大字压在插画上；
// 第一名的卡片微微逆时针倾斜、字更大更高、边框更亮。只有静帧参考，动画（依次弹出 + 第一名光晕）是按榜单节奏设计的
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
const list = (v) =>
  String(v ?? '')
    .split(',')
    .map((s) => s.trim());
const COND = '"DIN Condensed", "Impact", "Arial Narrow", sans-serif';
const hasCJK = (t) => /[\u3400-\u9fff]/.test(t ?? '');
// 卡里放的可以是图片，也可以是视频（.mp4 / .mov：静音，卡片弹出的那一刻从第 0 秒开始放，铺满；loop 秒数 > 0 时循环）
const CardMedia = ({rel, mediaBase, fit, at = 0, loop = 0}) => {
  const {fps} = useVideoConfig();
  if (/\.(mp4|mov|webm)$/i.test(rel)) {
    const v = <OffthreadVideo src={src(rel, mediaBase)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
    return (
      <Sequence from={Math.round(at)} layout="none">
        {loop > 0 ? <Loop durationInFrames={Math.round(loop * fps)}>{v}</Loop> : v}
      </Sequence>
    );
  }
  return <Img src={src(rel, mediaBase)} style={{width: '100%', height: '100%', objectFit: fit}} />;
};
// 金属金：上亮、中间深金、下半回亮，外加细暗边
const GOLD_TEXT = {
  backgroundImage: 'linear-gradient(180deg, #fff4cf 0%, #f0d692 28%, #b88b3e 55%, #e8c779 78%, #fbe9b4 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
  filter: 'drop-shadow(0 2px 0 rgba(40,25,5,0.85)) drop-shadow(0 4px 10px rgba(0,0,0,0.6))',
};

// 没给插画时的占位：几何人像（低多边形风格的头 + 肩）
const Placeholder = ({hue, s}) => (
  <svg viewBox="0 0 100 120" style={{width: '78%', height: '78%'}}>
    <polygon points="50,14 68,24 70,46 60,60 40,60 30,46 32,24" fill={`hsl(${hue},45%,62%)`} />
    <polygon points="50,14 68,24 50,34" fill={`hsl(${hue},55%,72%)`} />
    <polygon points="32,24 50,34 40,60 30,46" fill={`hsl(${hue},40%,50%)`} />
    <polygon points="20,118 26,80 44,66 56,66 74,80 80,118" fill={`hsl(${hue + 20},45%,42%)`} />
    <polygon points="44,66 56,66 50,96" fill={`hsl(${hue + 20},50%,58%)`} />
  </svg>
);

export const RankCards = ({params: p, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const ranks = list(p.ranks);
  const labels = list(p.labels);
  const images = list(p.images);
  const n = ranks.length;
  const cw = p.cardW * s;
  const ch = cw * p.cardRatio;
  const gap = p.gap * s;
  // 网格：cols 列（默认一排放完），多行时上下间距 rowSpace（要留出排名字的高度）；y = 整组的垂直中心
  const cols = Math.max(1, Math.min(n, p.cols || n));
  const rows = Math.ceil(n / cols);
  const rowSpace = p.rowSpace * s;
  const gridH = rows * ch + (rows - 1) * rowSpace;
  const top0 = H * (p.y / 100) - gridH / 2;
  const cellX = (i) => {
    const inRow = Math.min(cols, n - Math.floor(i / cols) * cols);
    return (W - (inRow * cw + (inRow - 1) * gap)) / 2 + (i % cols) * (cw + gap);
  };
  const dim = p.dim * progress(frame, 0, 0.25 * fps);

  // 可选背景：黑底点阵 + 红 / 蓝霓虹光晕（参考里卡片后面是红蓝霓虹人脸 + 点阵）
  const g = p.dotGap * s;
  const dots = [];
  if (p.backdrop)
    for (let y = g / 2, r = 0; y < H; y += g, r++)
      for (let x = g / 2, c = 0; x < W; x += g, c++) {
        const h = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
        const rnd = h - Math.floor(h);
        const tw = rnd < 0.1 ? Math.pow(Math.max(0, Math.sin(frame / fps * (1.5 + rnd * 9) + rnd * 40)), 6) : 0;
        if (tw > 0.02) dots.push(<circle key={`${r}-${c}`} cx={x} cy={y} r={2 * s * (1 + tw)} fill="#fff" opacity={0.14 + tw * 0.7} />); // 静态的点在下面的 CSS 底纹里
      }
  const aIn = progress(frame, 0, 0.35 * fps);
  // 竖排列表：每张是横向长方形，框内左边排名、中间人物在上字母在下、右边中文名 + 英文；
  // 第一项在最上面（第一名），揭晓从最下面开始往上（revealFromBottom），卡片从右边滑入
  const names = list(p.names);
  const subNames = list(p.subNames);
  const listCards =
    p.layout === 'list'
      ? ranks.map((rank, i) => {
          const lw = p.listW * s;
          const lh = p.listH * s;
          const lgap = p.listGap * s;
          const totalH = n * lh + (n - 1) * lgap;
          const ly = H * (p.y / 100) - totalH / 2 + i * (lh + lgap);
          const order = p.revealFromBottom ? n - 1 - i : i;
          const at = (p.firstDelay + order * p.stagger) * fps;
          if (frame < at) return null;
          const pin = progress(frame, at, p.popDur * fps);
          const isTop = i === 0 && p.highlightLast;
          const glow = isTop ? 0.5 + 0.5 * Math.sin(((frame - at) / fps) * 4) : 0;
          const label = labels[i] ?? '';
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: (W - lw) / 2,
                top: ly,
                width: lw,
                height: lh,
                opacity: Math.min(1, pin * 2),
                transform: `translateX(${(1 - pin) * 180 * s}px) scale(${isTop ? 1 + 0.03 * pin : 1})`,
                filter: pin < 0.95 ? `blur(${(1 - pin) * 10 * s}px)` : undefined,
                borderRadius: 8 * s,
                background: 'linear-gradient(90deg, rgba(8,8,12,0.95), rgba(18,16,10,0.92))',
                border: `${3 * s}px solid ${isTop ? '#fff1c4' : '#e3d19c'}`,
                boxShadow: `0 0 ${(10 + glow * 22) * s}px ${(1 + glow * 3) * s}px rgba(255,226,150,${0.4 + glow * 0.4}), inset 0 0 ${14 * s}px rgba(255,226,150,0.1)`,
                overflow: 'hidden',
              }}
            >
              <div style={{position: 'absolute', inset: 9 * s, border: `${1.5 * s}px solid rgba(190,180,150,0.3)`, borderRadius: 4 * s}} />
              {/* 左：排名 */}
              <div style={{position: 'absolute', left: 0, width: lw * 0.27, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <div style={{fontFamily: COND, fontWeight: 700, fontSize: p.rankSize * s * (isTop ? 1.08 : 1), lineHeight: 1, ...GOLD_TEXT}}>{rank}</div>
              </div>
              {/* 中：人物在上，字母在下 */}
              <div style={{position: 'absolute', left: lw * 0.29, width: lw * 0.34, top: lh * 0.05, height: lh * 0.66, display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>
                {images[i] ? <Img src={src(images[i], mediaBase)} style={{maxWidth: '100%', maxHeight: '100%', objectFit: 'contain'}} /> : <Placeholder hue={150 + i * 25} s={s} />}
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: lw * 0.29,
                  width: lw * 0.34,
                  top: lh * 0.71,
                  textAlign: 'center',
                  fontFamily: COND,
                  fontWeight: 700,
                  fontSize: p.labelSize * s,
                  lineHeight: 1,
                  letterSpacing: '0.06em',
                  ...GOLD_TEXT,
                }}
              >
                {label}
              </div>
              {/* 右：中文名 + 英文 */}
              <div style={{position: 'absolute', left: lw * 0.65, right: lw * 0.04, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center'}}>
                <div style={{fontFamily: '"Songti SC", "STSong", serif', fontWeight: 900, fontSize: p.nameSize * s, letterSpacing: '0.12em', color: '#f4e6bd', textShadow: '0 2px 8px rgba(0,0,0,0.6)', whiteSpace: 'nowrap'}}>
                  {names[i] ?? ''}
                </div>
                <div style={{marginTop: 10 * s, fontFamily: '"Didot", "Bodoni 72", serif', fontSize: p.nameSize * 0.36 * s, letterSpacing: '0.32em', color: '#c9a95f', whiteSpace: 'nowrap'}}>
                  {subNames[i] ?? ''}
                </div>
              </div>
            </div>
          );
        })
      : null;
  const D = p.avatarSize * s;
  const avW = D * p.avatarZoom;
  const avH = (avW * H) / W;
  return (
    <AbsoluteFill>
      {p.backdrop ? (
        <AbsoluteFill style={{background: '#030306', top: -0.03 * H, left: -0.03 * W, width: W * 1.06, height: H * 1.06}}>
          <div style={{position: 'absolute', left: -W * 0.3, top: H * 0.18, width: W * 0.9, height: H * 0.55, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(200,30,50,0.45), transparent)', filter: `blur(${20 * s}px)`}} />
          <div style={{position: 'absolute', right: -W * 0.3, top: H * 0.28, width: W * 0.9, height: H * 0.55, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(40,70,220,0.4), transparent)', filter: `blur(${20 * s}px)`}} />
          <AbsoluteFill style={{backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.14) ${2 * s}px, transparent ${2 * s + 0.8}px)`, backgroundSize: `${g}px ${g}px`}} />
          <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
            {dots}
          </svg>
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill style={{background: '#000', opacity: dim}} />
      {/* 可选：圆形主讲人头像（实时画面） */}
      {p.avatar && project ? (
        <div
          style={{
            position: 'absolute',
            left: W / 2 - D / 2,
            top: H * (p.avatarY / 100) - D / 2,
            width: D,
            height: D,
            borderRadius: '50%',
            overflow: 'hidden',
            border: `${5 * s}px solid #f1dc9f`,
            boxShadow: `0 0 ${30 * s}px rgba(255,220,140,0.55), 0 ${8 * s}px ${24 * s}px rgba(0,0,0,0.6)`,
            background: '#000',
            opacity: aIn,
            transform: `scale(${0.8 + 0.2 * aIn})`,
          }}
        >
          <div style={{position: 'absolute', width: avW, height: avH, left: D / 2 - (p.avatarFocusX / 100) * avW, top: D / 2 - (p.avatarFocusY / 100) * avH}}>
            <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} style={{inset: 0, width: '100%', height: '100%'}} />
          </div>
        </div>
      ) : null}
      {p.layout === 'list' ? listCards : null}
      {p.layout !== 'list' && ranks.map((rank, i) => {
        const isTop = i === n - 1 && p.highlightLast; // 最右边是第一名
        const at = (p.firstDelay + i * p.stagger) * fps;
        const pin = progress(frame, at, p.popDur * fps);
        if (frame < at) return null;
        const pop = interpolate(pin, [0, 0.7, 1], [0.82, 1.04, 1]);
        const glow = isTop ? 0.5 + 0.5 * Math.sin((frame - at) / fps * 4) : 0;
        const label = labels[i] ?? '';
        const labelSize = Math.min(p.labelSize * s, (cw * 0.95) / Math.max(1, label.length * 0.42)); // 字多就自动缩小，不超出卡宽
        const rot = isTop ? p.tiltLast : 0;
        const lift = isTop ? p.liftLast * s : 0;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: cellX(i),
              top: top0 + Math.floor(i / cols) * (ch + rowSpace) - lift,
              width: cw,
              height: ch,
              opacity: Math.min(1, pin * 2.5),
              transform: `scale(${pop}) rotate(${rot}deg)`,
              transformOrigin: '50% 60%',
            }}
          >
            {/* NO.x */}
            <div
              style={{
                position: 'absolute',
                left: -cw * 0.1,
                right: -cw * 0.1,
                bottom: ch + p.rankGap * s,
                textAlign: 'center',
                fontFamily: COND,
                fontWeight: 700,
                fontSize: p.rankSize * s * (isTop ? 1.06 : 1),
                lineHeight: 1.15,
                padding: '0.06em 0 0.04em',
                letterSpacing: '0.02em',
                ...GOLD_TEXT,
              }}
            >
              {rank}
            </div>
            {/* 卡片：黑底 + 奶金外框（柔光）+ 内圈暗线 */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 7 * s,
                background: 'rgba(4,4,6,0.92)',
                border: `${3 * s}px solid ${isTop ? '#fff1c4' : '#e9d9a6'}`,
                boxShadow: `0 0 ${(10 + glow * 18) * s}px ${(1 + glow * 3) * s}px rgba(255,226,150,${0.45 + glow * 0.35}), inset 0 0 ${14 * s}px rgba(255,226,150,0.12)`,
                overflow: 'hidden',
              }}
            >
              <div style={{position: 'absolute', inset: 9 * s, border: `${1.5 * s}px solid rgba(190,180,150,0.35)`, borderRadius: 3 * s}} />
              <div style={{position: 'absolute', left: '6%', right: '6%', top: '5%', bottom: p.labelBelow ? '25%' : '14%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 3 * s}}>
                {images[i] ? (
                  <CardMedia rel={images[i]} mediaBase={mediaBase} fit={p.labelBelow ? 'cover' : 'contain'} at={at} loop={p.mediaLoop} />
                ) : (
                  <Placeholder hue={150 + i * 25} s={s} />
                )}
              </div>
            </div>
            {/* 底部大字：默认压在插画上；labelBelow 时放在画面下方单独一行。中文用数黑体（窄体英文字体没有中文，会掉到别的字体） */}
            <div
              style={{
                position: 'absolute',
                left: -cw * 0.05,
                right: -cw * 0.05,
                bottom: p.labelBelow ? ch * 0.04 : ch * 0.075,
                ...(p.labelBelow ? {height: ch * 0.2, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: hasCJK(label) ? '0.06em' : '0.2em'} : {}),
                textAlign: 'center',
                fontFamily: hasCJK(label) ? FONTS.shuhei : COND,
                fontWeight: hasCJK(label) ? 900 : 700,
                fontSize: p.labelBelow ? Math.min(labelSize, ch * 0.16) * (hasCJK(label) ? 0.92 : 1.05) : labelSize,
                lineHeight: p.labelBelow ? 1.15 : 0.9,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
                ...GOLD_TEXT,
              }}
            >
              {label}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const rankCards = {
  label: '排名卡牌',
  desc: '金色人文 376 集榜单：一排金框黑卡 NO.3 → NO.1 依次弹出，金色窄体排名 + 卡底大字，第一名倾斜带光',
  component: RankCards,
  duration: 4,
  defaults: {
    ranks: 'NO.3,NO.2,NO.1',
    labels: '第三名,第二名,第一名',
    images: '',
    cardW: 290,
    cardRatio: 1.42,
    gap: 48,
    cols: 0,
    layout: 'cards',
    names: '',
    subNames: '',
    listW: 900,
    listH: 230,
    listGap: 26,
    nameSize: 64,
    revealFromBottom: true,
    rowSpace: 150,
    y: 44,
    rankSize: 142,
    rankGap: 26,
    labelSize: 150,
    tiltLast: -2,
    liftLast: 10,
    highlightLast: true,
    labelBelow: false,
    mediaLoop: 0,
    dim: 0.55,
    firstDelay: 0.1,
    stagger: 0.5,
    popDur: 0.3,
    backdrop: false,
    dotGap: 34,
    avatar: false,
    avatarY: 19,
    avatarSize: 300,
    avatarZoom: 1.7,
    avatarFocusX: 50,
    avatarFocusY: 24,
  },
  schema: [
    {key: 'ranks', label: '排名', type: 'text', group: '内容', hint: '逗号隔开，从左到右；最右边当第一名'},
    {key: 'labels', label: '卡底大字', type: 'text', group: '内容', hint: '逗号隔开，和排名一一对应；字多会自动缩小'},
    {key: 'images', label: '卡内插画', type: 'textarea', group: '内容', hint: '项目内图片路径（最好是透明底 PNG），逗号隔开；留空画占位人像'},
    {key: 'labelBelow', label: '大字放在画面下方', type: 'bool', group: '版式', hint: '不压在插画 / 视频上'},
    {key: 'highlightLast', label: '第一名高亮倾斜', type: 'bool', group: '内容'},
    {key: 'cardW', label: '卡片宽', type: 'number', min: 120, max: 600, step: 1, unit: 'px', group: '版式'},
    {key: 'cardRatio', label: '卡片高宽比', type: 'number', min: 1, max: 2, step: 0.01, group: '版式'},
    {key: 'layout', label: '版式', type: 'select', options: [['cards', '竖卡并排'], ['list', '横卡竖排列表']], group: '版式'},
    {key: 'names', label: '中文名（列表版）', type: 'text', group: '内容', hint: '逗号隔开，比如 指挥官,总经理'},
    {key: 'subNames', label: '英文名（列表版）', type: 'text', group: '内容'},
    {key: 'listW', label: '列表卡宽', type: 'number', min: 300, max: 1060, step: 1, unit: 'px', group: '版式'},
    {key: 'listH', label: '列表卡高', type: 'number', min: 100, max: 500, step: 1, unit: 'px', group: '版式'},
    {key: 'listGap', label: '列表间距', type: 'number', min: 0, max: 120, step: 1, unit: 'px', group: '版式'},
    {key: 'nameSize', label: '中文名字号', type: 'number', min: 20, max: 140, step: 1, unit: 'px', group: '版式'},
    {key: 'revealFromBottom', label: '从下往上揭晓', type: 'bool', group: '动画'},
    {key: 'cols', label: '每行几张', type: 'number', min: 0, max: 6, step: 1, group: '版式', hint: '0 = 一排放完；4 张卡填 2 就是 2×2'},
    {key: 'rowSpace', label: '行间距', type: 'number', min: 40, max: 400, step: 1, unit: 'px', group: '版式', hint: '要留出排名字的高度'},
    {key: 'gap', label: '卡片间距', type: 'number', min: 0, max: 200, step: 1, unit: 'px', group: '版式'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '版式'},
    {key: 'rankSize', label: '排名字号', type: 'number', min: 40, max: 260, step: 1, unit: 'px', group: '版式'},
    {key: 'labelSize', label: '卡底字号', type: 'number', min: 40, max: 260, step: 1, unit: 'px', group: '版式'},
    {key: 'tiltLast', label: '第一名倾斜', type: 'number', min: -10, max: 10, step: 0.5, unit: '°', group: '版式'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 0.95, step: 0.01, group: '版式'},
    {key: 'backdrop', label: '黑底点阵 + 霓虹光晕', type: 'bool', group: '背景'},
    {key: 'dotGap', label: '点间距', type: 'number', min: 10, max: 200, step: 1, unit: 'px', group: '背景'},
    {key: 'avatar', label: '圆形主讲人头像', type: 'bool', group: '头像'},
    {key: 'avatarY', label: '头像位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '头像'},
    {key: 'avatarSize', label: '头像直径', type: 'number', min: 100, max: 700, step: 1, unit: 'px', group: '头像'},
    {key: 'avatarZoom', label: '头像放大', type: 'number', min: 1, max: 5, step: 0.05, group: '头像'},
    {key: 'avatarFocusY', label: '取景中心 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '头像'},
    {key: 'firstDelay', label: '第一张出现', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '依次间隔', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画', hint: '0 = 同时出现'},
    {key: 'popDur', label: '弹出时长', type: 'number', min: 0, max: 1, step: 0.01, unit: 's', group: '动画'},
  ],
};
