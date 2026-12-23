import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {J, body, list, nums} from './tech.jsx';

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  return {frame, fps, W, t: frame / fps, s: W / 1080, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
const popScale = (a) => interpolate(a, [0, 0.6, 1], [0.3, 1.08, 1]);
const outEnv = (frame, total, fps, dur = 0.25) => 1 - progress(frame, total - dur * fps, dur * fps);
const typed = (text, t, at, cps) => {
  const chars = [...String(text ?? '')];
  return chars.slice(0, Math.max(0, Math.floor((t - at) * cps))).join('');
};
const HAND = '"HanziPen SC", "Hannotate SC", "Bradley Hand", "Noteworthy", cursive';

// ---------- 手写标注：手写字一笔一笔写出来，下面一条蓝线 + 一行蓝色小字说明 ----------
export const TechHandwrite = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const rows = list(p.rows).map((r) => {
    const [text, note] = r.split('|');
    return {text: (text ?? '').trim(), note: (note ?? '').trim()};
  });
  const ts = nums(p.times, rows.length, 1.2, p.delay);
  return (
    <AbsoluteFill style={{background: p.bg || undefined, opacity: outEnv(frame, durationInFrames, fps)}}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: '9%', right: '9%', display: 'flex', flexDirection: 'column', gap: 54 * s}}>
        {rows.map((r, i) => {
          const w = P(ts[i], p.writeDur);
          return (
            <div key={i}>
              <div style={{fontFamily: HAND, fontSize: p.fontSize * s, color: '#3c4043', lineHeight: 1.2, clipPath: `inset(-20% ${(1 - w) * 100}% -20% 0)`, whiteSpace: 'nowrap'}}>{r.text}</div>
              <div style={{height: 4 * s, background: '#8ab4f8', marginTop: 8 * s, transform: `scaleX(${P(ts[i] - 0.15, 0.3)})`, transformOrigin: '0 50%'}} />
              {r.note ? <div style={{...body(34, s, {color: '#4a86e8', fontWeight: 500, marginTop: 10 * s}), opacity: P(ts[i] + p.writeDur * 0.6)}}>{r.note}</div> : null}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techHandwrite = {
  label: '手写标注（Tech）',
  desc: '手写字从左往右一笔一笔写出来，下面一条浅蓝线 + 一行蓝色小字说明',
  component: TechHandwrite,
  duration: 5,
  defaults: {rows: '客户满意度提升|做成了什么; 三个月内提升 22%|用什么衡量; 重新设计了线上服务流程|怎么做到的', times: '', delay: 0.2, writeDur: 0.8, fontSize: 64, bg: '#ffffff', y: 26},
  schema: [
    {key: 'rows', label: '行（手写字|蓝色说明，; 分隔）', type: 'textarea', group: '内容'},
    {key: 'bg', label: '底色（空 = 透明，叠在画面上）', type: 'text', group: '外观'},
    {key: 'fontSize', label: '字号', type: 'number', min: 24, max: 140, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '起始位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'times', label: '各行开始写（逗号分隔，空 = 等间隔）', type: 'text', group: '动画'},
    {key: 'delay', label: '第一行开始', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'writeDur', label: '一行写多久', type: 'number', min: 0.1, max: 4, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 打字输入框：米白圆角输入框里一个字一个字打出来，光标闪，打完右下角出「发送」 ----------
export const TechTyping = ({params: p, durationInFrames}) => {
  const {frame, fps, t, s, P} = useT();
  const a = P(0, 0.25);
  const txt = typed(p.text, t, p.typeAt, p.cps);
  const done = txt.length >= [...p.text].length;
  const blink = Math.floor(t * 2) % 2 === 0 || !done;
  return (
    <div style={{position: 'absolute', left: '6%', right: '6%', top: `${p.y}%`, opacity: a * outEnv(frame, durationInFrames, fps), transform: `translateY(${(1 - a) * 24 * s}px)`}}>
      {p.label ? <div style={body(30, s, {color: p.dark ? '#c7c7cc' : '#5f6368', marginBottom: 12 * s})}>{p.label}</div> : null}
      <div style={{background: p.dark ? '#2b2b2e' : '#f3efe9', borderRadius: 26 * s, padding: `${34 * s}px ${36 * s}px ${90 * s}px`, minHeight: 200 * s, boxShadow: `0 ${8 * s}px ${30 * s}px rgba(0,0,0,0.18)`, position: 'relative'}}>
        <span style={body(46, s, {color: p.dark ? '#fff' : '#202124', lineHeight: 1.45})}>
          {txt}
          <span style={{opacity: blink ? 1 : 0, color: '#1a73e8', marginLeft: 2 * s}}>|</span>
        </span>
        <div style={{position: 'absolute', right: 28 * s, bottom: 24 * s, background: '#0b57d0', color: '#fff', borderRadius: 999, padding: `${10 * s}px ${30 * s}px`, ...body(32, s, {color: '#fff', fontWeight: 600}), opacity: done ? P(p.typeAt + [...p.text].length / p.cps, 0.2) : 0}}>
          {p.button}
        </div>
      </div>
    </div>
  );
};
export const techTyping = {
  label: '打字输入框（Tech）',
  desc: '圆角输入框里一个字一个字打出来（光标闪），打完右下角出「发送」——演示提示词 / 私信 / 邮件怎么写',
  component: TechTyping,
  duration: 4,
  defaults: {text: '你好！想约你喝杯咖啡，聊聊你们团队现在在招的岗位～', label: '', button: '发送', typeAt: 0.3, cps: 14, dark: false, y: 38},
  schema: [
    {key: 'text', label: '打出来的字', type: 'textarea', group: '内容'},
    {key: 'label', label: '框上方小标题', type: 'text', group: '内容'},
    {key: 'button', label: '按钮文字', type: 'text', group: '内容'},
    {key: 'dark', label: '深色输入框', type: 'bool', group: '外观'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'typeAt', label: '开始打字', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'cps', label: '每秒几个字', type: 'number', min: 2, max: 60, step: 1, group: '动画'},
  ],
};

// ---------- 勾选框：白卡片上一个问题 + 几个选项，到点勾上其中一个（蓝勾，文字变灰划掉） ----------
export const TechCheckbox = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const opts = list(p.options, '/');
  const a = P(0, 0.25);
  const c = P(p.checkAt, 0.18);
  return (
    <div style={{position: 'absolute', left: '7%', right: '7%', top: `${p.y}%`, background: '#fff', borderRadius: 10 * s, padding: `${44 * s}px ${48 * s}px`, boxShadow: `0 ${10 * s}px ${36 * s}px rgba(0,0,0,0.25)`, opacity: a * outEnv(frame, durationInFrames, fps), transform: `scale(${0.96 + 0.04 * a})`}}>
      <div style={body(46, s, {color: '#202124', fontWeight: 600, marginBottom: 26 * s})}>{p.question}</div>
      {opts.map((o, i) => {
        const on = p.check === i + 1;
        return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 20 * s, margin: `${14 * s}px 0`}}>
            <div style={{width: 40 * s, height: 40 * s, border: `${3 * s}px solid ${on && c > 0 ? '#1a73e8' : '#3c4043'}`, background: on ? `rgba(26,115,232,${c})` : '#fff', borderRadius: 4 * s, color: '#fff', fontSize: 30 * s, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: on ? `scale(${1 + 0.15 * Math.sin(Math.PI * c)})` : undefined}}>
              {on && c > 0.3 ? '✓' : ''}
            </div>
            <div style={body(40, s, {color: on && c > 0.5 ? '#80868b' : '#202124', textDecoration: on && p.strike && c > 0.5 ? 'line-through' : 'none'})}>{o}</div>
          </div>
        );
      })}
    </div>
  );
};
export const techCheckbox = {
  label: '勾选框（Tech）',
  desc: '白卡片：一个问题 + 几个选项，到点勾上其中一个（蓝勾一弹，文字变灰）——讲「对方会看到 / 会选什么」',
  component: TechCheckbox,
  duration: 3.5,
  defaults: {question: '你对这个人的工作熟悉吗？', options: '非常熟悉/有点熟悉/不熟悉/我不认识这个人', check: 4, checkAt: 1.4, strike: true, y: 34},
  schema: [
    {key: 'question', label: '问题', type: 'text', group: '内容'},
    {key: 'options', label: '选项（/ 分隔）', type: 'text', group: '内容'},
    {key: 'check', label: '勾第几个（0 = 不勾）', type: 'number', min: 0, max: 10, step: 1, group: '内容'},
    {key: 'strike', label: '勾上后文字划掉', type: 'bool', group: '外观'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'checkAt', label: '勾选时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 评论弹出：一张张白色评论卡（@用户名 + 一句话）在画面四周依次弹出、叠在一起 ----------
export const TechComments = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const items = list(p.comments).map((c) => {
    const [user, text] = c.split('|');
    return {user: (user ?? '').trim(), text: (text ?? '').trim()};
  });
  const pos = list(p.positions).map((x) => list(x, ',').map(Number));
  return (
    <AbsoluteFill style={{opacity: outEnv(frame, durationInFrames, fps)}}>
      {items.map((c, i) => {
        const a = P(p.delay + i * p.stagger, 0.2);
        const [x, y] = pos[i] ?? [i % 2 ? 54 : 6, 18 + i * 9];
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              maxWidth: '44%',
              background: '#fff',
              borderRadius: 10 * s,
              padding: `${14 * s}px ${20 * s}px`,
              boxShadow: `0 ${6 * s}px ${22 * s}px rgba(0,0,0,0.28)`,
              opacity: Math.min(1, a * 2),
              transform: `scale(${popScale(a)})`,
            }}
          >
            <div style={body(28, s, {color: '#202124', fontWeight: 700})}>@{c.user}</div>
            <div style={body(30, s, {color: '#3c4043'})}>{c.text}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
export const techComments = {
  label: '评论弹出（Tech）',
  desc: '白色评论卡（@用户名 + 一句话）在画面四周一张张弹出叠起来——讲「评论区好多人问……」',
  component: TechComments,
  duration: 3.5,
  defaults: {
    comments: '小鱼不吃香菜|没有量化指标怎么办？; momo_2026|哪些指标才算数？; 阿杰|能举个例子吗; 豆豆|我的岗位很难量化啊; 林林|新人也适用吗？',
    positions: '5,14; 52,10; 8,30; 55,26; 30,44',
    delay: 0.1,
    stagger: 0.3,
  },
  schema: [
    {key: 'comments', label: '评论（用户名|内容，; 分隔）', type: 'textarea', group: '内容'},
    {key: 'positions', label: '位置（左,上 %；; 分隔）', type: 'textarea', group: '位置'},
    {key: 'delay', label: '第一张弹出', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '间隔', type: 'number', min: 0, max: 2, step: 0.02, unit: 's', group: '动画'},
  ],
};

// ---------- 语音输入条：背景压白虚化，中间一个「✕ ·····波形 ✓」深色胶囊，下面白色输入框跟着说话出字 ----------
export const TechVoice = ({params: p, durationInFrames}) => {
  const {frame, fps, t, s, P} = useT();
  const a = P(0, 0.3) * outEnv(frame, durationInFrames, fps);
  const txt = typed(p.text, t, p.typeAt, p.cps);
  const bars = [...Array(13)].map((_, i) => 0.25 + 0.75 * Math.abs(Math.sin(t * 9 + i * 1.3) * Math.sin(t * 3.7 + i)));
  const circle = (ch, bg) => (
    <div style={{width: 58 * s, height: 58 * s, borderRadius: '50%', background: bg, color: bg === '#fff' ? '#202124' : '#fff', fontSize: 30 * s, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{ch}</div>
  );
  return (
    <AbsoluteFill style={{opacity: a}}>
      <AbsoluteFill style={{backdropFilter: `blur(${10 * s}px)`, WebkitBackdropFilter: `blur(${10 * s}px)`, background: 'rgba(240,243,248,0.55)'}} />
      <div style={{position: 'absolute', top: `${p.y}%`, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 * s}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 22 * s, background: '#1f1f1f', borderRadius: 999, padding: `${12 * s}px ${14 * s}px`, transform: `scale(${0.9 + 0.1 * a})`}}>
          {circle('✕', '#3c3c3f')}
          <div style={{display: 'flex', alignItems: 'center', gap: 6 * s, height: 40 * s}}>
            {bars.map((h, i) => (
              <div key={i} style={{width: 6 * s, height: 40 * s * h, borderRadius: 3 * s, background: '#fff'}} />
            ))}
          </div>
          {circle('✓', '#fff')}
        </div>
        <div style={body(26, s, {color: '#5f6368'})}>{p.hint}</div>
      </div>
      <div style={{position: 'absolute', top: `${p.y + 9}%`, left: '6%', right: '6%', background: '#fff', borderRadius: 30 * s, padding: `${30 * s}px ${36 * s}px`, minHeight: 120 * s, boxShadow: `0 ${8 * s}px ${30 * s}px rgba(60,64,67,0.18)`, ...body(42, s, {color: '#202124'})}}>
        {txt}
      </div>
    </AbsoluteFill>
  );
};
export const techVoice = {
  label: '语音输入条（Tech）',
  desc: '背景压白虚化，中间「✕ 波形 ✓」深色胶囊在跳，下面白色输入框跟着说话一个字一个字出来——演示「我直接跟 AI 说」',
  component: TechVoice,
  duration: 5,
  defaults: {text: '帮我把这周世界杯每场比赛做成一张表格，再把我上次会议的记录拉进来', hint: '语音输入中', typeAt: 0.5, cps: 8, y: 38},
  schema: [
    {key: 'text', label: '说的话（打出来的字）', type: 'textarea', group: '内容'},
    {key: 'hint', label: '胶囊下面的小字', type: 'text', group: '内容'},
    {key: 'y', label: '胶囊位置', type: 'number', min: 0, max: 80, step: 0.5, unit: '%', group: '位置'},
    {key: 'typeAt', label: '开始出字', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
    {key: 'cps', label: '每秒几个字', type: 'number', min: 1, max: 40, step: 1, group: '动画'},
  ],
};

// ---------- 画面来源标签：左下角深色圆角小标签（白描边），写着现在画面是什么，整段挂着 ----------
export const TechSourceTag = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(0, 0.3) * outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, display: 'flex', alignItems: 'center', gap: 16 * s, opacity: a, transform: `translateX(${(1 - a) * -40 * s}px)`}}>
      {p.icon !== 'none' ? (
        <div style={{width: 64 * s, height: 64 * s, borderRadius: '50%', background: p.icon === 'bad' ? J.red : J.green, color: '#fff', fontSize: 34 * s, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 ${5 * s}px rgba(255,255,255,0.85)`}}>{p.icon === 'bad' ? '✕' : '✓'}</div>
      ) : null}
      <div style={{background: 'rgba(32,33,36,0.88)', border: `${2 * s}px solid rgba(255,255,255,0.85)`, borderRadius: 14 * s, padding: `${10 * s}px ${22 * s}px`, ...body(p.fontSize, s, {color: '#fff', fontWeight: 500})}}>{p.text}</div>
    </div>
  );
};
export const techSourceTag = {
  label: '画面来源标签（Tech）',
  desc: '左下角深色圆角小标签（白描边）写明现在画面是什么（哪个工具 / 哪种做法），可带绿 ✓ / 红 ✕，整段挂着',
  component: TechSourceTag,
  duration: 4,
  defaults: {text: '剪辑工作台', icon: 'good', fontSize: 36, x: 4, y: 74},
  schema: [
    {key: 'text', label: '标签文字', type: 'text', group: '内容'},
    {key: 'icon', label: '左边图标', type: 'select', options: [['good', '绿 ✓'], ['bad', '红 ✕'], ['none', '无']], group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 16, max: 80, step: 1, unit: 'px', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 链接在下方：黑底窄体粗白字小牌子从下面弹上来，下面一个往下跳的箭头 ----------
export const TechLinkBelow = ({params: p, durationInFrames}) => {
  const {frame, fps, t, s, P} = useT();
  const a = P(0, 0.25) * outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, ${(1 - a) * 60 * s}px)`, opacity: a, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 * s}}>
      <div style={{background: '#0b0b0c', color: '#fff', fontFamily: FONTS.dinc, fontWeight: 700, fontSize: p.fontSize * s, letterSpacing: '0.06em', padding: `${12 * s}px ${30 * s}px`, borderRadius: 6 * s, boxShadow: `0 0 0 ${2 * s}px rgba(255,255,255,0.7)`}}>{p.text}</div>
      <div style={{color: '#fff', fontSize: p.fontSize * 0.9 * s, lineHeight: 1, transform: `translateY(${Math.abs(Math.sin(t * 5)) * 12 * s}px)`, textShadow: `0 ${2 * s}px ${8 * s}px rgba(0,0,0,0.5)`}}>↓</div>
    </div>
  );
};
export const techLinkBelow = {
  label: '链接在下方（Tech）',
  desc: '黑底窄体粗白字小牌子从下面弹上来，下面一个往下跳的箭头——「链接放在评论区 / 简介里」',
  component: TechLinkBelow,
  duration: 2.5,
  defaults: {text: '链接在评论区', fontSize: 56, x: 50, y: 72},
  schema: [
    {key: 'text', label: '文字', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 20, max: 140, step: 2, unit: 'px', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 画面标注：在画面里的某个东西上点一个黄点，拉一根细线到白色圆角小标签 ----------
export const TechLabel = ({params: p, durationInFrames}) => {
  const {frame, fps, s, W, P} = useT();
  const {height: H} = useVideoConfig();
  const out = outEnv(frame, durationInFrames, fps);
  const d = P(p.delay, 0.2);
  const l = P(p.delay + 0.1, 0.3);
  const b = P(p.delay + 0.3, 0.25);
  const x1 = (p.dotX / 100) * W;
  const y1 = (p.dotY / 100) * H;
  const x2 = (p.x / 100) * W;
  const y2 = (p.y / 100) * H;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
        <line x1={x1} y1={y1} x2={x1 + (x2 - x1) * l} y2={y1 + (y2 - y1) * l} stroke="#fff" strokeWidth={3 * s} />
        <circle cx={x1} cy={y1} r={14 * s * d} fill="#fbbc04" stroke="#fff" strokeWidth={3 * s * d} />
      </svg>
      <div style={{position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * b})`, opacity: b, background: '#fff', borderRadius: 14 * s, padding: `${14 * s}px ${26 * s}px`, ...body(p.fontSize, s, {color: '#202124', whiteSpace: 'nowrap'}), boxShadow: `0 ${4 * s}px ${16 * s}px rgba(0,0,0,0.3)`}}>{p.text}</div>
    </AbsoluteFill>
  );
};
export const techLabel = {
  label: '画面标注（Tech）',
  desc: '在画面里某个东西上点一个黄点，拉一根白色细线到白色圆角小标签——给 B roll / 比喻画面贴注释（「面糊 = 输入」）',
  component: TechLabel,
  duration: 3,
  defaults: {text: '麦克风 = 输入', dotX: 52, dotY: 46, x: 28, y: 36, fontSize: 40, delay: 0.1},
  schema: [
    {key: 'text', label: '标签文字', type: 'text', group: '内容'},
    {key: 'dotX', label: '黄点 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'dotY', label: '黄点 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'x', label: '标签 x', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '标签 y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'fontSize', label: '字号', type: 'number', min: 16, max: 100, step: 1, unit: 'px', group: '外观'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};

// ---------- 通知条：底部深灰圆角提示条从下面滑上来，一行说明 + 右边浅蓝「撤销」 ----------
export const TechToast = ({params: p, durationInFrames}) => {
  const {frame, fps, s, P} = useT();
  const a = P(p.delay, 0.3) * outEnv(frame, durationInFrames, fps);
  return (
    <div style={{position: 'absolute', left: '5%', right: '5%', top: `${p.y}%`, transform: `translateY(${(1 - a) * 80 * s}px)`, opacity: a, background: '#303134', borderRadius: 14 * s, padding: `${30 * s}px ${36 * s}px`, display: 'flex', alignItems: 'center', gap: 30 * s, boxShadow: `0 ${8 * s}px ${30 * s}px rgba(0,0,0,0.4)`}}>
      <div style={body(38, s, {color: '#e8eaed', flex: 1, lineHeight: 1.35})}>{p.text}</div>
      {p.action ? <div style={body(38, s, {color: '#8ab4f8', fontWeight: 600, flex: 'none'})}>{p.action}</div> : null}
      <div style={{color: '#e8eaed', fontSize: 34 * s, flex: 'none'}}>✕</div>
    </div>
  );
};
export const techToast = {
  label: '通知条（Tech）',
  desc: '底部深灰圆角提示条从下面滑上来：一行说明 + 浅蓝「撤销」——演示「AI 已经自动帮你做好了」',
  component: TechToast,
  duration: 3,
  defaults: {text: '「口播.mov」已移动到「整理好的素材」', action: '撤销', delay: 0.1, y: 76},
  schema: [
    {key: 'text', label: '提示文字', type: 'text', group: '内容'},
    {key: 'action', label: '右边按钮', type: 'text', group: '内容'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'delay', label: '出现时间', type: 'number', min: 0, max: 10, step: 0.05, unit: 's', group: '动画'},
  ],
};
