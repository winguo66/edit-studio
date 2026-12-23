import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {layoutClips} from '../timeline.js';
import {clipTransformAt, cutoutFrameSrc} from './media.js';
import {SpeakerView, imageSrc} from './SpeakerView.jsx';

// 图解页 风格
// 图解页 + 抠像让位 / 抠像回场 + 页面虚拟镜头推拉，一个组件做完整段：
//  进场（A 抠像让位）：人抠出来留在原位，身后房间换成深色水印墙 + 图解页，人往前推近一下，然后缩小淡出，角落弹出圆形头像小窗继续讲
//  中段（G 图解页推拉）：cam 关键帧让整张图解页推近 / 拉远，像镜头在一张大桌面上移动
//  出场（C 抠像回场）：头像收起，人以抠像从侧面滑进来站在图解页前，图解页压暗后淡出，露出真实房间，无缝回到口播
// 抠像帧：node studio/scripts/cutout-overlay.mjs <项目> <动效id>（覆盖整段，进场 / 出场都要用）
const parseCam = (s) =>
  String(s ?? '')
    .split(/[;；\n]/)
    .map((x) => x.trim().split(/[\s,，]+/).map(Number))
    .filter((a) => a.length >= 2 && a.every((v) => Number.isFinite(v)))
    .map(([t, k, x = 50, y = 50]) => ({t, k, x, y}))
    .sort((a, b) => a.t - b.t);

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.pow(1 - u, 3));
// 关键帧之间：从上一个值移到这个值，用 move 秒（缓出），到位后停住
const camAt = (keys, t, move) => {
  let cur = {k: 1, x: 50, y: 50};
  for (const key of keys) {
    if (t < key.t) break;
    const u = ease((t - key.t) / Math.max(0.01, move));
    cur = {k: cur.k + (key.k - cur.k) * u, x: cur.x + (key.x - cur.x) * u, y: cur.y + (key.y - cur.y) * u};
  }
  return cur;
};

// 深色水印墙：斜铺两种字样（实心 + 描边斜体），很淡
const Wall = ({text, word, s, color}) => {
  const rows = [];
  for (let r = 0; r < 16; r++) {
    const cells = [];
    for (let c = 0; c < 6; c++) {
      const alt = (r + c) % 2 === 1;
      cells.push(
        <span
          key={c}
          style={{
            fontFamily: alt ? FONTS.dinc : FONTS.hei,
            fontWeight: 900,
            fontStyle: alt ? 'italic' : 'normal',
            fontSize: (alt ? 92 : 84) * s,
            letterSpacing: alt ? '0.06em' : '0.01em',
            color: alt ? 'transparent' : 'rgba(255,255,255,0.075)',
            WebkitTextStroke: alt ? `${1.6 * s}px rgba(255,255,255,0.09)` : undefined,
            marginRight: 46 * s,
            whiteSpace: 'nowrap',
          }}
        >
          {alt ? word : text}
        </span>,
      );
    }
    rows.push(
      <div key={r} style={{display: 'flex', marginLeft: (r % 2 ? -120 : -20) * s, height: 150 * s, alignItems: 'center'}}>
        {cells}
      </div>,
    );
  }
  return (
    <AbsoluteFill style={{background: color, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: '-20%', top: '-8%', width: '140%', transform: 'rotate(-8deg)'}}>{rows}</div>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.55) 100%)'}} />
    </AbsoluteFill>
  );
};

export const TzPage = ({params: p, durationInFrames, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const t = frame / fps;
  const T = durationInFrames / fps;
  const hasCut = Boolean(p.frames) && p.frameCount > 1;
  const enterCut = p.enterCutout && hasCut;
  const exitCut = p.exitCutout && hasCut;
  const e0 = T - p.exitDur;

  // ---- 背景 + 图解页的显隐 ----
  const bgIn = progress(t * fps, 0, (enterCut ? 0.22 : 0.3) * fps);
  const bgOut = exitCut ? progress(t * fps, (e0 + p.exitDur * 0.5) * fps, p.exitDur * 0.45 * fps) : progress(t * fps, (T - 0.3) * fps, 0.3 * fps);
  const bgA = bgIn * (1 - bgOut);
  const pageIn = progress(t * fps, 0.1 * fps, 0.45 * fps);

  // ---- 抠出来的人 ----
  const fno = Math.min(p.frameCount, frame + 1);
  const clipTf = clipTransformAt(layoutClips(project), overlay.start + t);
  const av = {d: p.avatarSize * s, left: p.avatarSide === 'bl' ? p.avatarMargin * s : W - p.avatarMargin * s - p.avatarSize * s, top: (H * p.avatarY) / 100};
  const avCx = ((av.left + av.d / 2) / W) * 100;
  const avCy = ((av.top + av.d / 2) / H) * 100;
  let person = null;
  const mini = p.avatarShape === 'cutout' && hasCut;
  if (mini) {
    // 变体：不缩成圆头像，而是缩成角落里的小人（抠像一直在，脚底对齐角落）
    const mx = p.avatarSide === 'bl' ? p.miniX : 100 - p.miniX;
    const goIn = enterCut ? progress(t * fps, p.enterDur * 0.5 * fps, p.enterDur * 0.5 * fps) : 1;
    const push = enterCut ? progress(t * fps, 0, p.enterDur * 0.5 * fps) * (1 - goIn) : 0;
    const back = exitCut ? progress(t * fps, e0 * fps, p.exitDur * 0.5 * fps) : 0;
    const m = goIn * (1 - back);
    const k = (1 + (p.push - 1) * push) * (1 - m) + p.miniScale * m;
    const fadeA = enterCut ? 1 : progress(t * fps, 0.1 * fps, 0.25 * fps);
    const endA = exitCut ? 1 : 1 - progress(t * fps, (T - 0.3) * fps, 0.3 * fps);
    person = {k, dx: (mx - 50) * m, dy: (p.miniY - 100) * m, a: fadeA * endA, x0: 0, origin: '50% 100%'};
  } else if (enterCut && t < p.enterDur + 0.4) {
    const push = progress(t * fps, 0, p.enterDur * 0.6 * fps);
    const leave = progress(t * fps, p.enterDur * 0.6 * fps, p.enterDur * 0.4 * fps);
    const k = (1 + (p.push - 1) * push) * (1 - 0.72 * leave);
    // 推近绕人物中下方；离场时往头像位置缩过去
    const dx = (avCx - 50) * leave;
    const dy = (avCy - 58) * leave;
    person = {k, dx, dy, a: 1 - leave, x0: 0, origin: '50% 58%'};
  } else if (exitCut && t >= e0) {
    const pin = progress(t * fps, (e0 + 0.05) * fps, p.exitDur * 0.4 * fps);
    const sideSign = p.avatarSide === 'bl' ? -1 : 1;
    person = {k: 1, dx: 0, dy: 0, a: pin, x0: (1 - pin) * 32 * sideSign, origin: '50% 100%'};
  }

  // ---- 头像小窗 ----
  const avIn = progress(t * fps, (enterCut ? p.enterDur * 0.75 : 0.15) * fps, 0.25 * fps);
  const avOut = exitCut ? progress(t * fps, e0 * fps, 0.15 * fps) : progress(t * fps, (T - 0.3) * fps, 0.2 * fps);
  const avA = mini ? 0 : avIn * (1 - avOut);

  // ---- 图解页推拉 ----
  const cam = camAt(parseCam(p.cam), t, p.camMove);
  const dim = exitCut ? 1 - 0.35 * progress(t * fps, e0 * fps, 0.35 * fps) : 1;

  const label = String(p.label ?? '');
  const title = String(p.title ?? '');
  return (
    <AbsoluteFill>
      {/* 水印墙 + 图解页（一起淡入淡出；图解页单独推拉） */}
      <AbsoluteFill style={{opacity: bgA}}>
        <Wall text={p.wallText} word={p.wallWord} s={s} color={p.wallColor} />
        <AbsoluteFill style={{transform: `scale(${cam.k})`, transformOrigin: `${cam.x}% ${cam.y}%`, filter: dim < 1 ? `brightness(${dim})` : undefined}}>
          {label || title ? (
            <div style={{position: 'absolute', left: 72 * s, top: H * (p.titleY / 100), opacity: pageIn, transform: `translateY(${(1 - pageIn) * 30 * s}px)`}}>
              {label ? (
                <div style={{fontFamily: FONTS.din, fontSize: 26 * s, letterSpacing: '0.42em', color: p.accent, fontWeight: 700, marginBottom: 10 * s}}>{label}</div>
              ) : null}
              {title ? (
                <div style={{fontFamily: FONTS.hei, fontWeight: 900, fontSize: p.titleSize * s, color: '#fff', lineHeight: 1.18, whiteSpace: 'pre-line'}}>{title}</div>
              ) : null}
            </div>
          ) : null}
          {p.image ? (
            <div
              style={{
                position: 'absolute',
                left: (W * (100 - p.imageW)) / 200,
                top: H * (p.imageY / 100),
                width: (W * p.imageW) / 100,
                borderRadius: 26 * s,
                overflow: 'hidden',
                background: '#232328',
                border: `${2 * s}px solid rgba(255,255,255,0.1)`,
                boxShadow: `0 ${24 * s}px ${60 * s}px rgba(0,0,0,0.55)`,
                opacity: pageIn,
                transform: `translateY(${(1 - pageIn) * 60 * s}px) scale(${0.96 + 0.04 * pageIn})`,
              }}
            >
              <Img src={imageSrc(p.image, mediaBase)} style={{width: '100%', display: 'block'}} />
            </div>
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* 头像小窗：主轨同一时刻的口播画面 */}
      {avA > 0.001 ? (
        <div
          style={{
            position: 'absolute',
            left: av.left,
            top: av.top,
            width: av.d,
            height: av.d,
            borderRadius: '50%',
            overflow: 'hidden',
            background: '#000',
            border: `${p.ringWidth * s}px solid ${p.ringColor}`,
            boxShadow: `0 ${10 * s}px ${30 * s}px rgba(0,0,0,0.5)`,
            opacity: avA,
            transform: `scale(${0.6 + 0.4 * avIn})`,
          }}
        >
          <SpeakerView project={project} mediaBase={mediaBase} overlay={overlay} objectPosition={p.avatarFocus} style={{inset: 0, width: '100%', height: '100%'}} />
        </div>
      ) : null}

      {/* 抠出来的人（进场推近 → 缩向头像；出场从侧面滑进来） */}
      {person && person.a > 0.001 ? (
        <AbsoluteFill
          style={{
            opacity: person.a,
            transform: `translate(${person.dx + person.x0}%, ${person.dy}%) scale(${person.k})`,
            transformOrigin: person.origin,
            filter: `drop-shadow(0 ${16 * s}px ${36 * s}px rgba(0,0,0,0.45))`,
          }}
        >
          <AbsoluteFill style={{transform: clipTf}}>
            <Img src={cutoutFrameSrc(p.frames, fno, p.frameExt, mediaBase)} style={{width: '100%', height: '100%'}} />
          </AbsoluteFill>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const tzPage = {
  label: '图解页 · 抠像让位 / 回场（图解页）',
  desc: '人抠出来留在原位，身后换成深色水印墙 + 图解页，推近后缩成圆形头像让位；结尾人从侧面滑回、图解页淡出回到口播；图解页可用 cam 关键帧推拉',
  component: TzPage,
  duration: 7,
  defaults: {
    frames: '',
    frameCount: 1,
    frameExt: 'webp',
    enterCutout: true,
    exitCutout: true,
    enterDur: 0.7,
    exitDur: 1.0,
    push: 1.15,
    label: 'GOING GLOBAL',
    title: '为什么要出海？',
    titleSize: 76,
    titleY: 14,
    image: '',
    imageW: 86,
    imageY: 27,
    accent: '#5cc8ff',
    wallText: 'EDIT',
    wallWord: 'ORIGINAL',
    wallColor: '#1b1b1f',
    avatarSide: 'br',
    avatarShape: 'circle',
    miniScale: 0.36,
    miniX: 16,
    miniY: 66,
    avatarSize: 250,
    avatarMargin: 56,
    avatarY: 55,
    avatarFocus: '50% 25%',
    ringWidth: 5,
    ringColor: '#ffffff',
    cam: '',
    camMove: 0.5,
  },
  schema: [
    {key: 'label', label: '英文小标签', type: 'text', group: '内容'},
    {key: 'title', label: '标题', type: 'textarea', group: '内容', hint: '可换行'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 30, max: 160, step: 1, unit: 'px', group: '内容'},
    {key: 'titleY', label: '标题位置', type: 'number', min: 0, max: 60, step: 0.5, unit: '%', group: '内容'},
    {key: 'image', label: '图解页图片', type: 'text', group: '内容', hint: '项目内路径（截图 / 做好的图解），留空只显示标题'},
    {key: 'imageW', label: '图片宽度', type: 'number', min: 30, max: 100, step: 1, unit: '%', group: '内容'},
    {key: 'imageY', label: '图片位置', type: 'number', min: 0, max: 70, step: 0.5, unit: '%', group: '内容'},
    {key: 'accent', label: '强调色', type: 'color', group: '内容'},
    {key: 'wallText', label: '水印字', type: 'text', group: '背景墙'},
    {key: 'wallWord', label: '水印描边字', type: 'text', group: '背景墙'},
    {key: 'wallColor', label: '背景色', type: 'color', group: '背景墙'},
    {key: 'enterCutout', label: '进场抠像让位', type: 'bool', group: '进出场', hint: 'A：人推近后缩成头像'},
    {key: 'exitCutout', label: '出场抠像回场', type: 'bool', group: '进出场', hint: 'C：人滑回来、图解页淡出'},
    {key: 'enterDur', label: '进场时长', type: 'number', min: 0.3, max: 2, step: 0.05, unit: 's', group: '进出场'},
    {key: 'exitDur', label: '出场时长', type: 'number', min: 0.4, max: 2.5, step: 0.05, unit: 's', group: '进出场'},
    {key: 'push', label: '推近倍数', type: 'number', min: 1, max: 1.5, step: 0.01, group: '进出场'},
    {key: 'avatarSide', label: '头像位置', type: 'select', options: [['br', '右下'], ['bl', '左下']], group: '头像', hint: 'B：内容在右就放左下'},
    {key: 'avatarShape', label: '头像样式', type: 'select', options: [['circle', '圆形头像'], ['cutout', '角落小人（抠像）']], group: '头像'},
    {key: 'miniScale', label: '小人大小', type: 'number', min: 0.15, max: 0.7, step: 0.01, group: '头像', hint: '角落小人时用'},
    {key: 'miniX', label: '小人离边', type: 'number', min: 5, max: 45, step: 0.5, unit: '%', group: '头像'},
    {key: 'miniY', label: '小人脚底高度', type: 'number', min: 40, max: 100, step: 0.5, unit: '%', group: '头像'},
    {key: 'avatarSize', label: '头像大小', type: 'number', min: 120, max: 420, step: 2, unit: 'px', group: '头像'},
    {key: 'avatarY', label: '头像高度', type: 'number', min: 30, max: 66, step: 0.5, unit: '%', group: '头像', hint: '字幕在 70~80%，别压上去'},
    {key: 'avatarMargin', label: '离边距', type: 'number', min: 0, max: 200, step: 2, unit: 'px', group: '头像'},
    {key: 'avatarFocus', label: '头像取景', type: 'text', group: '头像', hint: '竖屏口播往上取，比如 50% 25%'},
    {key: 'ringWidth', label: '描边粗细', type: 'number', min: 0, max: 14, step: 0.5, unit: 'px', group: '头像'},
    {key: 'ringColor', label: '描边颜色', type: 'color', group: '头像'},
    {key: 'cam', label: '页面推拉关键帧', type: 'textarea', group: '推拉', hint: 'G：每行「秒 倍数 X% Y%」，如 0.8 1.6 50 35 ↵ 3.5 1 50 50'},
    {key: 'camMove', label: '每次推拉用时', type: 'number', min: 0.15, max: 2, step: 0.05, unit: 's', group: '推拉'},
    {key: 'frames', label: '抠像帧目录', type: 'text', group: '抠像', hint: 'node studio/scripts/cutout-overlay.mjs <项目> <动效id> 生成'},
    {key: 'frameCount', label: '抠像帧数', type: 'number', min: 1, max: 9999, step: 1, group: '抠像'},
    {key: 'frameExt', label: '抠像帧格式', type: 'select', options: [['webp', 'webp'], ['png', 'png']], group: '抠像'},
  ],
};
