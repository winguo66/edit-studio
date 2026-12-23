import {AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {J, body, darkPage, fileSrc, headline, list, marked} from './tech.jsx';

const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  return {frame, fps, t: frame / fps, s: W / 1080, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
const rise = (a, s, d = 24) => ({opacity: a, transform: `translateY(${(1 - a) * d * s}px)`});
const popScale = (a) => interpolate(a, [0, 0.6, 1], [0.6, 1.05, 1]);

// ---------- 书籍推荐：深色底，几本书的封面一本本弹出来（带阴影），下面一段说明（【】蓝色） ----------
// 没有封面图就用纯色画一个：书名 + 作者
export const TechBooks = ({params: p, mediaBase}) => {
  const {s, P} = useT();
  const books = list(p.books).map((b) => {
    const [title, author, color, img] = b.split('|').map((x) => (x ?? '').trim());
    return {title, author, color: color || '#1f3b73', img};
  });
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 40 * s}}>
        {books.map((b, i) => {
          const a = P(0.15 + i * 0.3, 0.3);
          const w = p.coverW * s;
          return (
            <div key={i} style={{width: w, height: w * 1.48, opacity: Math.min(1, a * 1.5), transform: `scale(${popScale(a)}) rotate(${(i % 2 ? 1 : -1) * 1.5}deg)`, boxShadow: `0 ${18 * s}px ${40 * s}px rgba(0,0,0,0.55)`, borderRadius: 4 * s, overflow: 'hidden', background: b.color}}>
              {b.img ? (
                <Img src={fileSrc(b.img, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              ) : (
                <div style={{height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: `${30 * s}px ${22 * s}px`, borderLeft: `${10 * s}px solid rgba(0,0,0,0.18)`}}>
                  <div style={{fontFamily: FONTS.song, fontWeight: 700, fontSize: 52 * s, lineHeight: 1.15, color: '#fff'}}>{b.title}</div>
                  <div style={{height: 3 * s, background: 'rgba(255,255,255,0.6)', width: '60%'}} />
                  <div style={{fontFamily: FONTS.hei, fontSize: 26 * s, color: 'rgba(255,255,255,0.85)', letterSpacing: '0.08em'}}>{b.author}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', top: `${p.y + 30}%`, left: '8%', right: '8%', ...body(46, s, {lineHeight: 1.45}), ...rise(P(0.8), s)}}>{marked(p.caption, J.blue)}</div>
    </AbsoluteFill>
  );
};
export const techBooks = {
  label: '书籍推荐（Tech）',
  desc: '深色底：几本书的封面一本本弹出来（带阴影，微微歪一点），下面一段说明，【】蓝色',
  component: TechBooks,
  duration: 4,
  defaults: {books: '书名一|作者|#24467a; 书名二|作者|#8a2d2d', caption: '用一句话说明【为什么推荐】', coverW: 320, y: 16},
  schema: [
    {key: 'books', label: '书（书名|作者|封面色|封面图（可空），; 分隔）', type: 'textarea', group: '内容'},
    {key: 'caption', label: '说明（【】= 蓝色）', type: 'textarea', group: '内容'},
    {key: 'coverW', label: '封面宽', type: 'number', min: 120, max: 600, step: 10, unit: 'px', group: '外观'},
    {key: 'y', label: '封面位置', type: 'number', min: 0, max: 70, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 截图浮窗：深色底上浮着一张文章 / 网页截图（白边 + 阴影），弹进来后慢慢推近 ----------
export const TechScreenshot = ({params: p, mediaBase, durationInFrames}) => {
  const {frame, s, P} = useT();
  const a = P(0, 0.35);
  const zoom = 1 + (p.zoom - 1) * Math.min(1, frame / Math.max(1, durationInFrames));
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', left: '50%', top: `${p.y}%`, width: `${p.w}%`, transform: `translate(-50%, -50%) scale(${(0.9 + 0.1 * a) * zoom})`, transformOrigin: `${p.originX}% ${p.originY}%`, opacity: a, background: '#fff', padding: 10 * s, borderRadius: 6 * s, boxShadow: `0 ${24 * s}px ${60 * s}px rgba(0,0,0,0.6)`}}>
        {p.src ? <Img src={fileSrc(p.src, mediaBase)} style={{width: '100%', display: 'block'}} /> : null}
      </div>
      {p.caption ? <div style={{position: 'absolute', left: '8%', right: '8%', top: `${p.y + 24}%`, textAlign: 'center', ...body(40, s, {color: '#d1d1d6'}), ...rise(P(0.4), s)}}>{p.caption}</div> : null}
    </AbsoluteFill>
  );
};
export const techScreenshot = {
  label: '截图浮窗（Tech）',
  desc: '深色底上浮着一张文章 / 网页截图（白边 + 阴影），弹进来后慢慢推近——引用新闻、数据、网页时',
  component: TechScreenshot,
  duration: 4,
  defaults: {src: 'media/article.jpg', caption: '', w: 86, y: 40, zoom: 1.12, originX: 30, originY: 30},
  schema: [
    {key: 'src', label: '截图（项目内路径）', type: 'text', group: '内容'},
    {key: 'caption', label: '下方说明', type: 'text', group: '内容'},
    {key: 'w', label: '宽度', type: 'number', min: 20, max: 100, step: 1, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '位置'},
    {key: 'zoom', label: '慢慢推近到', type: 'number', min: 1, max: 2, step: 0.01, group: '动画'},
    {key: 'originX', label: '推近中心 x', type: 'number', min: 0, max: 100, step: 1, unit: '%', group: '动画'},
    {key: 'originY', label: '推近中心 y', type: 'number', min: 0, max: 100, step: 1, unit: '%', group: '动画'},
  ],
};

// ---------- 深色两栏对比：两栏窄体斜标题 + 人头图标，下面各自的流程框（虚线连起来）一个个出现，底部蓝色标签 ----------
const PersonIcon = ({s}) => (
  <svg width={90 * s} height={90 * s} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10.6" fill="none" stroke="#fff" strokeWidth="1.6" />
    <circle cx="12" cy="9.4" r="3.6" fill="#fff" />
    <path d="M5.6 18.6c1.3-2.9 3.8-4.4 6.4-4.4s5.1 1.5 6.4 4.4" fill="#fff" />
  </svg>
);
export const TechVersus = ({params: p}) => {
  const {s, P} = useT();
  const cols = [p.left, p.right].map((c) => {
    const [title, steps, tag] = String(c).split('|');
    return {title: (title ?? '').trim(), steps: list(steps, '/'), tag: (tag ?? '').trim()};
  });
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: '4%', right: '4%', display: 'flex', justifyContent: 'space-around'}}>
        {cols.map((c, ci) => {
          const base = 0.2 + ci * p.colGap;
          return (
            <div key={ci} style={{width: '46%', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
              <div style={{...headline(p.titleSize, s, {textAlign: 'center'}), ...rise(P(base), s)}}>{c.title}</div>
              <div style={{marginTop: 30 * s, ...rise(P(base + 0.15), s)}}>
                <PersonIcon s={s} />
              </div>
              {c.steps.map((st, i) => {
                const a = P(base + 0.4 + i * 0.3, 0.25);
                return (
                  <div key={i} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: a}}>
                    <div style={{width: 0, height: 34 * s * a, borderLeft: `${3 * s}px dotted #fff`}} />
                    <div style={{background: '#fff', color: '#202124', borderRadius: 10 * s, padding: `${10 * s}px ${26 * s}px`, ...body(36, s, {color: '#202124'}), transform: `scale(${0.85 + 0.15 * a})`}}>{st}</div>
                  </div>
                );
              })}
              {c.tag ? (
                <div style={{marginTop: 40 * s, background: '#1a56db', color: '#fff', borderRadius: 8 * s, padding: `${10 * s}px ${24 * s}px`, ...body(32, s, {color: '#fff', fontWeight: 600}), opacity: P(base + 0.5 + c.steps.length * 0.3)}}>{c.tag}</div>
              ) : null}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techVersus = {
  label: '深色两栏对比（Tech）',
  desc: '深色底两栏：窄体斜标题 + 人头图标，下面各自的流程框用虚线连起来一个个出现，底部蓝色结果标签——对比两条路的难度 / 步骤',
  component: TechVersus,
  duration: 5,
  defaults: {left: '外包岗位|一轮面试|录用 / 不录用', right: '正式岗位|一面/二面/笔试/终面|录用 / 不录用', colGap: 0.9, titleSize: 96, y: 18},
  schema: [
    {key: 'left', label: '左栏（标题|步骤 / 分隔|底部标签）', type: 'text', group: '内容'},
    {key: 'right', label: '右栏（标题|步骤 / 分隔|底部标签）', type: 'text', group: '内容'},
    {key: 'colGap', label: '右栏晚多少', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '标题位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 白底双卡对比：浅灰白底两张白卡（图标 + 名字 + 一句说明 + 绿 ✓ / 红 ✕ 胶囊），下面一行粗体结论带下划线 ----------
export const TechCompareLight = ({params: p, mediaBase}) => {
  const {s, P} = useT();
  const cards = [p.left, p.right].map((c) => {
    const [title, icon, note, pill, ok] = String(c).split('|').map((x) => (x ?? '').trim());
    return {title, icon, note, pill, ok: ok !== 'bad'};
  });
  return (
    <AbsoluteFill style={{background: '#f6f7f9'}}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: '6%', right: '6%', display: 'flex', flexDirection: 'column', gap: 40 * s}}>
        {cards.map((c, i) => {
          const a = P(0.15 + i * p.gap, 0.35);
          return (
            <div key={i} style={{background: '#fff', borderRadius: 26 * s, padding: `${40 * s}px ${44 * s}px`, boxShadow: `0 ${6 * s}px ${26 * s}px rgba(32,33,36,0.08)`, display: 'flex', alignItems: 'center', gap: 36 * s, ...rise(a, s, 30)}}>
              <div style={{width: 150 * s, height: 150 * s, flex: 'none', borderRadius: 30 * s, background: '#f1f3f4', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden'}}>
                {c.icon ? <Img src={fileSrc(c.icon, mediaBase)} style={{width: '80%', height: '80%', objectFit: 'contain'}} /> : null}
              </div>
              <div style={{flex: 1}}>
                <div style={body(50, s, {color: '#202124', fontWeight: 700})}>{c.title}</div>
                <div style={body(32, s, {color: '#5f6368', margin: `${6 * s}px 0 ${16 * s}px`})}>{c.note}</div>
                {c.pill ? (
                  <span style={{display: 'inline-block', borderRadius: 999, padding: `${8 * s}px ${22 * s}px`, background: c.ok ? 'rgba(52,168,83,0.14)' : 'rgba(234,67,53,0.12)', ...body(30, s, {color: c.ok ? '#188038' : '#c5221f', fontWeight: 600}), opacity: P(0.4 + i * p.gap)}}>
                    {c.ok ? '✓ ' : '✕ '}
                    {c.pill}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
        {p.conclusion ? (
          <div style={{textAlign: 'center', marginTop: 20 * s, ...body(48, s, {color: '#202124', fontWeight: 700}), ...rise(P(0.5 + p.gap * 2), s)}}>
            {String(p.conclusion)
              .split(/(【[^】]*】)/)
              .map((seg, i) => (seg.startsWith('【') ? <span key={i} style={{borderBottom: `${4 * s}px solid #202124`}}>{seg.slice(1, -1)}</span> : <span key={i}>{seg}</span>))}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
export const techCompareLight = {
  label: '白底双卡对比（Tech）',
  desc: '浅灰白底两张白卡：图标 + 名字 + 一句说明 + 绿 ✓ / 红 ✕ 胶囊，下面一行粗体结论（【】下划线）——「A 能做到，B 做不到」',
  component: TechCompareLight,
  duration: 5,
  defaults: {
    left: '剪辑工作台|media/icons/app1.png|在云端跑，电脑关了也行|任务照常执行|good',
    right: '手动剪辑|media/icons/icon1.png|必须守在电脑前|电脑一关就停|bad',
    conclusion: '【电脑关了】AI 照样在帮你剪',
    gap: 0.6,
    y: 24,
  },
  schema: [
    {key: 'left', label: '上卡（名字|图标|说明|胶囊|good/bad）', type: 'text', group: '内容'},
    {key: 'right', label: '下卡（名字|图标|说明|胶囊|good/bad）', type: 'text', group: '内容'},
    {key: 'conclusion', label: '结论（【】= 下划线）', type: 'text', group: '内容'},
    {key: 'gap', label: '第二张卡晚多少', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'y', label: '起始位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 视频引用卡：深色底上一张视频画面（圆角），底部频道条：头像 + 标题 + 订阅数 + 红色「订阅」 ----------
export const TechVideoCard = ({params: p, mediaBase}) => {
  const {s, P} = useT();
  const a = P(0, 0.35);
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', left: '50%', top: `${p.y}%`, width: '88%', transform: `translate(-50%, -50%) scale(${0.92 + 0.08 * a})`, opacity: a, borderRadius: 18 * s, overflow: 'hidden', boxShadow: `0 ${20 * s}px ${50 * s}px rgba(0,0,0,0.55)`, background: '#000'}}>
        {p.src ? <Img src={fileSrc(p.src, mediaBase)} style={{width: '100%', display: 'block', aspectRatio: '16 / 9', objectFit: 'cover'}} /> : <div style={{aspectRatio: '16 / 9'}} />}
        <div style={{background: 'linear-gradient(transparent, rgba(0,0,0,0.85))', position: 'absolute', left: 0, right: 0, bottom: 0, padding: `${60 * s}px ${26 * s}px ${22 * s}px`}}>
          <div style={body(38, s, {color: '#fff', fontWeight: 700, marginBottom: 14 * s})}>{p.title}</div>
          <div style={{display: 'flex', alignItems: 'center', gap: 16 * s}}>
            <div style={{width: 56 * s, height: 56 * s, borderRadius: '50%', background: '#4a86ff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', ...body(28, s, {fontWeight: 700})}}>{p.letter}</div>
            <div style={{flex: 1}}>
              <div style={body(30, s, {color: '#fff', fontWeight: 600, lineHeight: 1.2})}>{p.channel}</div>
              <div style={body(24, s, {color: '#aaa', lineHeight: 1.2})}>{p.subs}</div>
            </div>
            <div style={{background: '#cc0000', color: '#fff', borderRadius: 999, padding: `${10 * s}px ${26 * s}px`, ...body(28, s, {fontWeight: 700}), transform: `scale(${popScale(P(0.4, 0.25))})`}}>{p.button}</div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
export const techVideoCard = {
  label: '视频引用卡（Tech）',
  desc: '深色底上一张视频画面（圆角 + 阴影），底部频道条：头像 + 标题 + 订阅数 + 红色「订阅」——引用自己 / 别人之前的视频',
  component: TechVideoCard,
  duration: 4,
  defaults: {src: 'media/thumb.jpg', title: '视频标题写在这里', channel: '剪辑工作台', subs: '12.3 万粉丝', letter: 'A', button: '关注', y: 42},
  schema: [
    {key: 'src', label: '视频截图（项目内路径）', type: 'text', group: '内容'},
    {key: 'title', label: '视频标题', type: 'text', group: '内容'},
    {key: 'channel', label: '频道名', type: 'text', group: '内容'},
    {key: 'subs', label: '粉丝数', type: 'text', group: '内容'},
    {key: 'letter', label: '头像字', type: 'text', group: '内容'},
    {key: 'button', label: '按钮', type: 'text', group: '内容'},
    {key: 'y', label: '垂直位置', type: 'number', min: 10, max: 90, step: 0.5, unit: '%', group: '位置'},
  ],
};
