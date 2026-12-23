import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {progress} from '../anim.js';
import {useUserFonts} from '../userFonts.js';
import {SpeakerView} from './SpeakerView.jsx';

export const Q = {
  lime: '#a2ff0f', // 章节签 / 绿块（chapter.jpg、green.jpg 取样 #a2ff0f ~ #a3ff12）
  red: '#900001', // 「耗时长」红签（chips.jpg 取样）
  chip: '#f2f2f2', // 白签（略灰的白，chips_mid.jpg）
  yellow: '#f4e413', // 胶囊下面的副标题（capsule2.jpg）
  gold: '#f6ea7c', // 「AI解决」浅黄斜体（chips.jpg 亮像素中位数）
  callout: '#f5ec2b', // 录屏上的黄色斜体标注（callout.jpg）
  cream: '#feffe6', // 3D 亮字 / 多模态Agent 的字心（glow3d.jpg、green.jpg）
  paper: '#efefef', // 缩卡片清单的纸底（shrink.jpg）
  // 编号方块，从上到下、左列到右列（shrink.jpg 逐个取样）
  nums: ['#e60237', '#ef8424', '#fbe90d', '#a0ff0f', '#10b7c7', '#0d80f5', '#c0c1f7', '#8b42f4'],
};
const SHU = '"UF_ShuHeiTi", "Alimama ShuHeiTi", "PingFang SC", sans-serif'; // 数黑：胶囊、章节大字
const GUAN = '"UF_XinYiGuanHei", "PingFang SC", sans-serif'; // 欣意冠黑：窄体斜，签子、标注、清单
const HAN = '"UF_SourceHanSansSC", "Source Han Sans SC", "PingFang SC", sans-serif'; // 思源黑 Bold：3D 亮字

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  return {frame, fps, W, H, s: W / 1080, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
// 按帧的线性进度 / 缓出 / 缓入缓出
const lin = (frame, startF, durF) => Math.max(0, Math.min(1, (frame - startF) / Math.max(1, durF)));
const eOut = (x) => 1 - (1 - x) ** 2;
const eInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const outOf = (frame, total, fps, exitDur) => (exitDur > 0 ? 1 - progress(frame, total - exitDur * fps, exitDur * fps) : 1);
const bold = (em, color) => ({WebkitTextStroke: `${em}em ${color}`, paintOrder: 'stroke fill'});
// pb = 去模糊进度，ps = 字距收拢进度
const trackIn = (pb, ps, s, blurPx = 16, spread = 0.45) => ({
  opacity: Math.min(1, pb * 3),
  letterSpacing: `${(1 - ps) * spread}em`,
  filter: pb < 0.999 ? `blur(${(1 - pb) * blurPx * s}px)` : undefined,
});

export const QzCapsule = ({params: p, durationInFrames}) => {
  useUserFonts();
  const {frame, fps, s, P} = useT();
  const kb = lin(frame, p.delay * fps, 5);
  const k = eOut(lin(frame, p.delay * fps, 10));
  const sub = P(p.subAt, 0.12);
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{background: `rgba(0,0,0,${p.dim})`}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: `${p.y}%`, transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: p.gap * s}}>
        <div
          style={{
            background: '#fff',
            color: '#000',
            borderRadius: 0.24 * p.size * s,
            padding: `${0.2 * p.size * s}px ${0.4 * p.size * s}px ${0.24 * p.size * s}px`,
            fontFamily: SHU,
            fontWeight: 700,
            fontSize: p.size * s,
            lineHeight: 1,
            whiteSpace: 'nowrap',
            transform: `scale(${1 + (1 - k) * 0.08})`,
            boxShadow: `0 0 ${(14 + (1 - k) * 50) * s}px rgba(255,255,255,${0.3 + (1 - k) * 0.5})`,
            ...trackIn(kb, k, s, 18, 0.35),
          }}
        >
          {p.text}
        </div>
        {p.sub ? (
          <div
            style={{
              fontFamily: SHU,
              fontWeight: 700,
              fontSize: p.subSize * s,
              lineHeight: 1,
              color: p.subColor,
              letterSpacing: '0.04em',
              opacity: sub,
              transform: `scale(${interpolate(sub, [0, 0.6, 1], [0.7, 1.06, 1])})`,
            }}
          >
            {p.sub}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// ---------- 章节卡：A「能力 1 / 本地文件操作」、B「实测 1 / 批量操作」 ----------
export const QzChapter = ({params: p, durationInFrames}) => {
  useUserFonts();
  const {frame, fps, s, P} = useT();
  const k0 = (p.delay + 1 / fps) * fps;
  const k = lin(frame, k0, 4);
  const ks = eOut(lin(frame, k0, 5));
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  return (
    <AbsoluteFill style={{background: p.bg, opacity: out}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: `${p.y}%`, transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        <div
          style={{
            background: Q.lime,
            color: '#000',
            fontFamily: GUAN,
            fontSize: p.tagSize * s,
            lineHeight: 1,
            padding: `${0.08 * p.tagSize * s}px ${0.16 * p.tagSize * s}px ${0.06 * p.tagSize * s}px`,
            letterSpacing: '0.12em',
            whiteSpace: 'nowrap',
            opacity: frame >= p.delay * fps ? 1 : 0,
            ...bold(0.05, '#000'),
          }}
        >
          {p.tag}
        </div>
        <div style={{fontFamily: SHU, fontWeight: 700, fontSize: p.titleSize * s, lineHeight: 1, color: '#fff', marginTop: 0.22 * p.titleSize * s, whiteSpace: 'nowrap', ...trackIn(k, ks, s, 14, 0.3)}}>
          {p.title}
        </div>
        {p.sub ? <div style={{fontFamily: SHU, fontSize: 0.24 * p.titleSize * s, color: 'rgba(255,255,255,0.85)', marginTop: 0.5 * p.titleSize * s, opacity: k}}>{p.sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

// rows：一行一排签，同一排用 / 隔开；每个签「文字#颜色@秒」，颜色 white / lime / red / black，@秒 不写就按 step 依次出
const CHIP = {
  white: {bg: Q.chip, fg: '#000'},
  lime: {bg: Q.lime, fg: '#000'},
  red: {bg: Q.red, fg: '#fff'},
  black: {bg: '#000', fg: '#fff'},
};
export const parseRows = (rows, step, delay) => {
  let n = 0;
  return String(rows ?? '')
    .split('\n')
    .map((line) =>
      line
        .split('/')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((raw) => {
          const m = raw.match(/^(.*?)(?:#(\w+))?(?:@([\d.]+))?$/);
          const at = m[3] != null ? Number(m[3]) : delay + n * step;
          n++;
          return {text: m[1].trim(), color: CHIP[m[2]] ? m[2] : 'white', at};
        }),
    )
    .filter((r) => r.length);
};
const Chip = ({c, size, s, frame, fps, enter}) => {
  const f = frame - c.at * fps;
  if (f < 0) return <div style={{visibility: 'hidden', fontSize: size * s, padding: `0 ${0.2 * size * s}px`, fontFamily: GUAN, lineHeight: 1.24}}>{c.text}</div>;
  const {bg, fg} = CHIP[c.color];
  const box = {background: bg, color: fg, fontFamily: GUAN, fontSize: size * s, lineHeight: 1.24, padding: `0 ${0.2 * size * s}px`, borderRadius: 0.11 * size * s, whiteSpace: 'nowrap', ...bold(0.055, fg)};
  if (enter === 'reveal') {
    // 第 0~1 帧只有底边一条细线（宽度 = 签子宽），第 2~5 帧签子从底边往上长出来，字跟着被揭开
    const grow = Math.max(0, Math.min(1, (f - 2) / 4));
    const e = 1 - (1 - grow) ** 2;
    return (
      <div style={{position: 'relative'}}>
        <div style={{...box, clipPath: `inset(${(1 - e) * 100}% 0 0 0 round ${0.11 * size * s}px)`, opacity: grow > 0 ? 1 : 0}}>{c.text}</div>
        {grow < 1 ? <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 0.07 * size * s, background: bg, borderRadius: 0.04 * size * s, opacity: 1 - grow}} /> : null}
      </div>
    );
  }
  const k = Math.min(1, f / 3);
  return <div style={{...box, transform: `scale(${1 + (1 - k) * 0.12})`, opacity: Math.min(1, 0.4 + k)}}>{c.text}</div>;
};
export const QzTags = ({params: p, durationInFrames}) => {
  useUserFonts();
  const {frame, fps, s, P} = useT();
  const rows = parseRows(p.rows, p.step, p.delay);
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  const big = P(p.bigAt, 0.25);
  const firstAt = Math.min(...rows.flat().map((c) => c.at), p.big ? p.bigAt : 99);
  const dim = p.dim * P(firstAt - 0.15, 0.2);
  const align = {left: 'flex-start', center: 'center', right: 'flex-end'}[p.align] ?? 'center';
  const anchor = p.align === 'left' ? {left: `${p.x}%`} : p.align === 'right' ? {right: `${100 - p.x}%`} : {left: `${p.x}%`, transform: 'translateX(-50%)'};
  return (
    <AbsoluteFill style={{opacity: out}}>
      {p.dim > 0 ? <AbsoluteFill style={{background: `rgba(0,0,0,${dim})`}} /> : null}
      <div style={{position: 'absolute', top: `${p.y}%`, ...anchor, display: 'flex', flexDirection: 'column', alignItems: align, gap: p.gap * s}}>
        {rows.map((r, i) => (
          <div key={i} style={{display: 'flex', gap: p.colGap * s, alignItems: 'flex-end', justifyContent: align}}>
            {r.map((c, j) => (
              <Chip key={j} c={c} size={p.size} s={s} frame={frame} fps={fps} enter={p.enter} />
            ))}
          </div>
        ))}
        {p.big ? (
          <div
            style={{
              marginTop: p.bigGap * s,
              fontFamily: GUAN,
              fontSize: p.bigSize * s,
              lineHeight: 1,
              color: p.bigColor,
              whiteSpace: 'nowrap',
              alignSelf: p.bigAlign === 'center' ? 'center' : align,
              opacity: Math.min(1, big * 2),
              filter: big < 0.999 ? `blur(${(1 - big) * 10 * s}px)` : undefined,
              transform: `translateY(${(1 - big) * 30 * s}px)`,
              textShadow: `0 0 ${10 * s}px ${p.bigColor}${p.bigGlow > 0.6 ? 'cc' : '88'}, 0 0 ${36 * p.bigGlow * s}px ${p.bigColor}88, 0 0 ${80 * p.bigGlow * s}px ${p.bigColor}44`,
              ...bold(0.02, p.bigColor),
            }}
          >
            {p.big}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

export const QzCallout = ({params: p, durationInFrames}) => {
  useUserFonts();
  const {frame, fps, s} = useT();
  const lines = String(p.text ?? '').split('\n').filter(Boolean);
  const ats = String(p.ats ?? '').split(',').map(Number).filter((x) => !Number.isNaN(x));
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%) rotate(${p.rotate}deg)`, display: 'flex', flexDirection: 'column', alignItems: p.align === 'left' ? 'flex-start' : p.align === 'right' ? 'flex-end' : 'center', opacity: out}}>
      {lines.map((t, i) => {
        const f = frame - (ats[i] ?? p.delay + i * p.lineGap) * fps;
        if (f < 0) return <div key={i} style={{fontFamily: GUAN, fontSize: p.size * s, lineHeight: 1.12, visibility: 'hidden'}}>{t}</div>;
        const k = Math.min(1, f / 3);
        return (
          <div
            key={i}
            style={{
              fontFamily: GUAN,
              fontSize: p.size * s,
              lineHeight: 1.12,
              color: p.color,
              whiteSpace: 'nowrap',
              transform: `scale(${1 + (1 - k) * 0.18})`,
              textShadow: `0 ${4 * s}px ${14 * s}px rgba(0,0,0,0.75), 0 0 ${3 * s}px rgba(0,0,0,0.6)`,
              ...bold(0.045, p.color),
            }}
          >
            {t}
          </div>
        );
      })}
    </div>
  );
};

// 「给白领的」那种是白字往下渐隐（底部透明）。放在抠像前景（cutoutLayer）下面的轨道 = 字藏在人身后
export const QzGlowText = ({params: p, durationInFrames}) => {
  useUserFonts();
  const {frame, fps, s} = useT();
  // 连着的英文字母算一个单位，汉字一个字一个单位
  const chars = String(p.text ?? '').match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) ?? [];
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  const g = p.glow;
  const glow = `0 0 ${8 * s}px rgba(255,252,220,${0.9 * g}), 0 0 ${30 * s}px rgba(255,246,200,${0.55 * g}), 0 0 ${70 * s}px rgba(255,240,190,${0.3 * g})`;
  const fadeMask = p.fade === 'bottom' ? {WebkitMaskImage: 'linear-gradient(180deg, #000 35%, rgba(0,0,0,0.15) 100%)', maskImage: 'linear-gradient(180deg, #000 35%, rgba(0,0,0,0.15) 100%)'} : {};
  return (
    <div
      style={{
        position: 'absolute',
        left: `${(100 - p.width) / 2 + p.x}%`,
        width: `${p.width}%`,
        top: `${p.y}%`,
        transform: `translateY(-50%) perspective(${1400 * s}px) rotateY(${p.tilt}deg)`,
        display: 'flex',
        justifyContent: chars.length > 1 ? 'space-between' : 'center',
        alignItems: 'center',
        opacity: out,
      }}
    >
      {chars.map((c, i) => {
        const f = frame - (p.delay + i * p.stagger) * fps;
        const k = Math.max(0, Math.min(1, f / (p.riseDur * fps)));
        const e = 1 - (1 - k) ** 3;
        return (
          <span
            key={i}
            style={{
              fontFamily: HAN,
              fontWeight: 700,
              fontSize: p.fontSize * s,
              lineHeight: 1,
              color: p.color,
              opacity: f < 0 ? 0 : Math.min(1, k * 2.5),
              transform: `translateY(${(1 - e) * p.fontSize * 0.55 * s}px) scale(${0.85 + 0.15 * e})`,
              filter: k < 0.999 ? `blur(${(1 - e) * 12 * s}px)` : undefined,
              textShadow: glow,
              ...fadeMask,
            }}
          >
            {c}
          </span>
        );
      })}
    </div>
  );
};

// 先出黑色数字，2 帧后彩色方块 + 黑条从左往右伸出来（4 帧），字再一个个打出来；条与条隔约 5 帧。左列出完再出右列
// 字太长放不进黑条就缩小：按「汉字 1em、英文数字 0.56em」估宽度
const fit = (chars, px, room) => {
  const em = chars.reduce((n, c) => n + (/[\x00-\x7F]/.test(c) ? 0.56 : 1), 0);
  return Math.min(px, room / Math.max(1, em));
};
export const QzShrinkList = ({params: p, durationInFrames, project, mediaBase, overlay}) => {
  useUserFonts();
  const {frame, fps, s, W, H, P} = useT();
  const items = String(p.items ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const side = W > H;
  const k = eInOut(lin(frame, 0, p.shrinkDur * fps));
  const card = side ? {x: 4, y: 6.5, w: 30, h: 87} : {x: p.cardX, y: p.cardY, w: p.cardW, h: p.cardH};
  const lerp = (a, b) => a + (b - a) * k;
  const out = outOf(frame, durationInFrames, fps, p.exitDur);
  const per = Math.ceil(items.length / 2);
  const rowH = side ? 13 : p.rowH; // 一条的高度（% of 画面高）
  const listTop = side ? 13 : p.listY;
  const colX = side ? [36.5, 66.7] : [5, 51];
  const colW = side ? 27.6 : 44;
  const barH = rowH * 0.68;
  const fontPx = (barH / 100) * H * 0.78;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{background: Q.paper, opacity: Math.min(1, k * 4), backgroundImage: 'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1.4px)', backgroundSize: `${5 * s}px ${5 * s}px`}} />
      <div
        style={{
          position: 'absolute',
          left: `${lerp(0, card.x)}%`,
          top: `${lerp(0, card.y)}%`,
          width: `${lerp(100, card.w)}%`,
          height: `${lerp(100, card.h)}%`,
          borderRadius: lerp(0, 34) * s,
          overflow: 'hidden',
          boxShadow: k > 0.05 ? `0 ${6 * s}px ${24 * s}px rgba(0,0,0,${0.18 * k})` : undefined,
        }}
      >
        <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} objectPosition={p.focus} style={{inset: 0, width: '100%', height: '100%'}} />
      </div>
      {items.map((t, i) => {
        const col = Math.floor(i / per);
        const row = i % per;
        const t0 = (p.listAt + i * p.itemGap) * fps;
        const f = frame - t0;
        if (f < 0) return null;
        const bar = Math.max(0, Math.min(1, (f - 3) / 4));
        const chars = [...t];
        const shown = Math.max(0, Math.min(chars.length, Math.floor(f - 7))); // 黑条伸完才开始打字，1 帧 1 个字
        const sq = barH * (H / 100); // 方块边长 px
        return (
          <div key={i} style={{position: 'absolute', left: `${colX[col]}%`, top: `${listTop + row * rowH}%`, width: `${colW}%`, height: `${barH}%`}}>
            {/* 黑条：从方块右边往右伸出去 */}
            <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: `${bar * 100}%`, background: '#000', borderRadius: 6 * s, opacity: bar > 0 ? 1 : 0}} />
            <div style={{position: 'absolute', left: 3 * s, top: 3 * s, width: sq * 0.86, bottom: 3 * s, background: Q.nums[i % Q.nums.length], borderRadius: 4 * s, opacity: bar > 0 ? 1 : 0}} />
            <div style={{position: 'absolute', left: 3 * s, width: sq * 0.86, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: GUAN, fontSize: fontPx * 1.05, color: '#000', ...bold(0.04, '#000')}}>{i + 1}</div>
            <div style={{position: 'absolute', left: sq * 0.86 + 18 * s, top: 0, bottom: 0, display: 'flex', alignItems: 'center', fontFamily: GUAN, fontSize: fit(chars, fontPx, (colW / 100) * W - sq * 0.86 - 34 * s), color: '#fff', whiteSpace: 'nowrap', ...bold(0.035, '#fff')}}>{chars.slice(0, shown).join('')}</div>
          </div>
        );
      })}
      {p.title ? (
        <div
          style={{
            position: 'absolute',
            left: side ? '48%' : '50%',
            top: side ? '73%' : `${p.titleY}%`,
            transform: `translateX(-50%) scale(${interpolate(P(p.titleAt, 0.2), [0, 0.6, 1], [0.6, 1.06, 1])})`,
            opacity: P(p.titleAt, 0.12),
            fontFamily: SHU,
            fontWeight: 700,
            fontSize: p.titleSize * s,
            color: '#f8f5c8',
            whiteSpace: 'nowrap',
            textShadow: `${8 * s}px ${10 * s}px ${14 * s}px rgba(0,0,0,0.7), ${2 * s}px ${3 * s}px ${3 * s}px rgba(0,0,0,0.5)`,
          }}
        >
          {p.title}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const EXIT = {key: 'exitDur', label: '淡出时长', type: 'number', min: 0, max: 1.5, step: 0.05, unit: 's', group: '动画'};
const Y = (d = '垂直位置') => ({key: 'y', label: d, type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'});

export const qzCapsule = {
  label: '黑场白胶囊标题',
  desc: '压暗 / 黑场中间一个白底黑字圆角胶囊，模糊 + 宽字距 0.3 秒收清楚；下一句再弹一行黄色副标题',
  component: QzCapsule,
  duration: 4,
  defaults: {text: '“会用Agent”', sub: '重点关注话题', subAt: 1.2, subColor: Q.yellow, size: 106, subSize: 136, gap: 50, y: 38, dim: 0.82, delay: 0, exitDur: 0},
  schema: [
    {key: 'text', label: '胶囊文字', type: 'text', group: '内容'},
    {key: 'sub', label: '副标题（空 = 不要）', type: 'text', group: '内容'},
    {key: 'subAt', label: '副标题出现', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'subColor', label: '副标题颜色', type: 'color', group: '外观'},
    {key: 'size', label: '胶囊字号', type: 'number', min: 40, max: 220, step: 2, unit: 'px', group: '外观'},
    {key: 'subSize', label: '副标题字号', type: 'number', min: 40, max: 220, step: 2, unit: 'px', group: '外观'},
    {key: 'dim', label: '背景压暗（1 = 全黑）', type: 'number', min: 0, max: 1, step: 0.02, group: '外观'},
    Y(),
    {key: 'gap', label: '两行间距', type: 'number', min: 0, max: 200, step: 2, unit: 'px', group: '位置'},
    {key: 'delay', label: '胶囊出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    EXIT,
  ],
};

export const qzChapter = {
  label: '章节卡 · 绿签白字',
  desc: '全黑底，荧光绿直角小签（能力 1 / 实测 1）+ 白色粗大字，大字 4 帧从模糊收清楚',
  component: QzChapter,
  duration: 2.2,
  defaults: {tag: '能力 1', title: '本地文件操作', sub: '', tagSize: 104, titleSize: 156, y: 44, bg: '#000000', delay: 0, exitDur: 0},
  schema: [
    {key: 'tag', label: '绿签', type: 'text', group: '内容'},
    {key: 'title', label: '大字', type: 'text', group: '内容'},
    {key: 'sub', label: '底下小字（可空）', type: 'text', group: '内容'},
    {key: 'tagSize', label: '绿签字号', type: 'number', min: 30, max: 200, step: 2, unit: 'px', group: '外观'},
    {key: 'titleSize', label: '大字字号', type: 'number', min: 50, max: 260, step: 2, unit: 'px', group: '外观'},
    {key: 'bg', label: '底色', type: 'color', group: '外观'},
    Y(),
    {key: 'delay', label: '出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    EXIT,
  ],
};

export const qzTags = {
  label: '标签堆叠',
  desc: '一排排圆角小签跟着话一个个出（白 / 荧光绿 / 暗红 / 黑），最后可加一行发光斜体大字；可选「从绿线里长出来」入场和背景压暗',
  component: QzTags,
  duration: 6,
  defaults: {
    rows: '简单#lime@3.9 / 耗时长#red@4.5\n剪口播@0.1 / 调音量@1.0\n改画幅@1.8 / 加字幕@2.5',
    step: 0.6,
    delay: 0.1,
    enter: 'cut',
    size: 86,
    gap: 22,
    colGap: 22,
    align: 'center',
    x: 50,
    y: 42,
    dim: 0,
    big: 'AI解决',
    bigAt: 5.2,
    bigColor: Q.gold,
    bigSize: 124,
    bigGlow: 0.5,
    bigGap: 14,
    bigAlign: 'center',
    exitDur: 0,
  },
  schema: [
    {key: 'rows', label: '签子（一行一排，/ 隔开；文字#white|lime|red|black@秒）', type: 'textarea', group: '内容'},
    {key: 'big', label: '下面的发光大字（可空）', type: 'text', group: '内容'},
    {key: 'enter', label: '签子入场', type: 'select', options: [['cut', '说到就出（带一点放大）'], ['reveal', '先闪绿线、从线里长出来']], group: '动画'},
    {key: 'step', label: '没写 @秒 时依次间隔', type: 'number', min: 0, max: 3, step: 0.05, unit: 's', group: '动画'},
    {key: 'delay', label: '第一个签出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'bigAt', label: '大字出现', type: 'number', min: 0, max: 30, step: 0.05, unit: 's', group: '动画'},
    {key: 'size', label: '签子字号', type: 'number', min: 30, max: 200, step: 2, unit: 'px', group: '外观'},
    {key: 'bigColor', label: '大字颜色', type: 'color', group: '外观'},
    {key: 'bigSize', label: '大字字号', type: 'number', min: 40, max: 300, step: 2, unit: 'px', group: '外观'},
    {key: 'bigGlow', label: '大字柔光', type: 'number', min: 0, max: 2, step: 0.05, group: '外观'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 1, step: 0.02, group: '外观'},
    {key: 'align', label: '对齐', type: 'select', options: [['right', '靠右'], ['center', '居中'], ['left', '靠左']], group: '位置'},
    {key: 'x', label: '对齐点（水平）', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    Y('顶边位置'),
    {key: 'gap', label: '行距', type: 'number', min: 0, max: 120, step: 2, unit: 'px', group: '位置'},
    {key: 'colGap', label: '同排间距', type: 'number', min: 0, max: 120, step: 2, unit: 'px', group: '位置'},
    {key: 'bigGap', label: '大字离签子', type: 'number', min: 0, max: 200, step: 2, unit: 'px', group: '位置'},
    {key: 'bigAlign', label: '大字对齐', type: 'select', options: [['center', '居中'], ['same', '跟签子一样']], group: '位置'},
    EXIT,
  ],
};

export const qzCallout = {
  label: '黄色斜体标注',
  desc: '压在录屏上的窄体斜黄字 + 黑色柔影，一行一行说到才出（1 帧到位带回弹）',
  component: QzCallout,
  duration: 4,
  defaults: {text: '985 & 211\n近三年分数线', ats: '', delay: 0.1, lineGap: 0.85, size: 120, color: Q.callout, x: 66, y: 46, align: 'left', rotate: 0, exitDur: 0},
  schema: [
    {key: 'text', label: '文字（一行一句）', type: 'textarea', group: '内容'},
    {key: 'ats', label: '每行出现秒数（逗号隔开，空 = 按行间隔）', type: 'text', group: '动画'},
    {key: 'delay', label: '第一行出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'lineGap', label: '行与行间隔', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'size', label: '字号', type: 'number', min: 40, max: 260, step: 2, unit: 'px', group: '外观'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    Y(),
    {key: 'align', label: '对齐', type: 'select', options: [['left', '靠左'], ['center', '居中'], ['right', '靠右']], group: '位置'},
    {key: 'rotate', label: '旋转', type: 'number', min: -20, max: 20, step: 0.5, unit: '°', group: '位置'},
    EXIT,
  ],
};

export const qzGlowText = {
  label: '3D 亮字',
  desc: '奶白发光粗字铺满一行，逐字从下方带模糊升上来；放在抠像前景下面 = 字在人身后。fade=bottom 是「给白领的」那种往下渐隐',
  component: QzGlowText,
  duration: 2,
  defaults: {text: 'AI用AI', color: Q.cream, glow: 1, fontSize: 330, width: 92, x: 0, y: 26, tilt: 0, fade: 'none', delay: 0, stagger: 0.05, riseDur: 0.15, exitDur: 0},
  schema: [
    {key: 'text', label: '文字（一行）', type: 'text', group: '内容'},
    {key: 'color', label: '颜色', type: 'color', group: '外观'},
    {key: 'glow', label: '柔光强度', type: 'number', min: 0, max: 2, step: 0.05, group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 80, max: 700, step: 5, unit: 'px', group: '外观'},
    {key: 'fade', label: '渐隐', type: 'select', options: [['none', '不渐隐'], ['bottom', '往下渐隐（给白领的）']], group: '外观'},
    {key: 'tilt', label: '透视转角', type: 'number', min: -40, max: 40, step: 1, unit: '°', group: '外观'},
    {key: 'width', label: '铺开宽度', type: 'number', min: 10, max: 100, step: 1, unit: '%', group: '位置'},
    {key: 'x', label: '水平偏移', type: 'number', min: -50, max: 50, step: 0.5, unit: '%', group: '位置'},
    Y(),
    {key: 'delay', label: '第一个字出现', type: 'number', min: 0, max: 10, step: 0.03, unit: 's', group: '动画'},
    {key: 'stagger', label: '字与字间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'riseDur', label: '每个字升起用时', type: 'number', min: 0.05, max: 1, step: 0.01, unit: 's', group: '动画'},
    EXIT,
  ],
};

export const qzShrinkList = {
  label: '口播缩成卡片 + 编号清单',
  desc: '口播画面缩成一张圆角卡片露出纸底，旁边彩色编号 + 黑条清单逐条伸出、字一个个打出来；横屏左右排，竖屏上下排',
  component: QzShrinkList,
  duration: 4,
  defaults: {
    items: '本地文件操作\n浏览器操控\nAgent 集群\nGoal模式\n插件\nSkill\nAGENTS.md\n定时任务',
    title: '8大能力',
    titleAt: 2.6,
    titleSize: 180,
    titleY: 83,
    shrinkDur: 0.33,
    listAt: 0.45,
    itemGap: 0.12,
    focus: '50% 22%',
    cardX: 5,
    cardY: 4,
    cardW: 90,
    cardH: 34,
    listY: 41.5,
    rowH: 6.5,
    exitDur: 0,
  },
  schema: [
    {key: 'items', label: '清单（一行一条，前一半左列、后一半右列）', type: 'textarea', group: '内容'},
    {key: 'title', label: '底下大字（可空）', type: 'text', group: '内容'},
    {key: 'shrinkDur', label: '画面缩小用时', type: 'number', min: 0.1, max: 1.5, step: 0.03, unit: 's', group: '动画'},
    {key: 'listAt', label: '第一条出现', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'itemGap', label: '条与条间隔', type: 'number', min: 0.03, max: 2, step: 0.01, unit: 's', group: '动画'},
    {key: 'titleAt', label: '大字出现', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'titleSize', label: '大字字号', type: 'number', min: 40, max: 300, step: 2, unit: 'px', group: '外观'},
    {key: 'focus', label: '卡片里取景（object-position）', type: 'text', group: '外观'},
    {key: 'cardX', label: '竖屏卡片 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    {key: 'cardY', label: '竖屏卡片 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    {key: 'cardW', label: '竖屏卡片宽', type: 'number', min: 10, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    {key: 'cardH', label: '竖屏卡片高', type: 'number', min: 10, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    {key: 'listY', label: '竖屏清单顶边', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    {key: 'rowH', label: '竖屏每条高度', type: 'number', min: 2, max: 20, step: 0.1, unit: '%', group: '竖屏排版'},
    {key: 'titleY', label: '竖屏大字位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '竖屏排版'},
    EXIT,
  ],
};
