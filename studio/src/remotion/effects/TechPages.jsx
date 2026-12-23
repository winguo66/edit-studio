import {AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS, progress} from '../anim.js';
import {J, body, darkPage, fileSrc, headline, list, marked, nums} from './tech.jsx';

// 要点清单 2:40 · 名言卡 3:40 · 步骤流程 5:12 · 分类方格 8:46 · 对错对比 6:42 · 人头阵列 0:32
const useT = () => {
  const frame = useCurrentFrame();
  const {fps, width: W} = useVideoConfig();
  return {frame, fps, s: W / 1080, P: (at, dur = 0.3) => progress(frame, at * fps, dur * fps)};
};
const rise = (a, s, d = 24) => ({opacity: a, transform: `translateY(${(1 - a) * d * s}px)`});

// ---------- 要点清单：标题 + 1/2/3 逐条出现；当前这条「开头一句」蓝色 + 展开说明，之前的只留开头一句 ----------
export const TechList = ({params: p}) => {
  const {s, P, frame, fps} = useT();
  const items = list(p.items).map((x) => {
    const [lead, detail] = x.split('|');
    return {lead: (lead ?? '').trim(), detail: (detail ?? '').trim()};
  });
  const ts = nums(p.times, items.length, 1.6, 0.5);
  const cur = ts.filter((x) => frame / fps >= x).length - 1;
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: 0, right: 0, textAlign: 'center', ...rise(P(0.05), s)}}>
        <span style={headline(p.titleSize, s)}>{p.title}</span>
      </div>
      <div style={{position: 'absolute', top: `${p.y + 9}%`, left: '8%', right: '8%', display: 'flex', flexDirection: 'column', gap: 44 * s}}>
        {items.map((it, i) => {
          const a = P(ts[i]);
          if (a <= 0) return null;
          const isCur = i === cur;
          return (
            <div key={i} style={{display: 'flex', gap: 26 * s, ...rise(a, s)}}>
              <div style={headline(64, s, {color: isCur ? J.blue : J.white, width: 46 * s, flex: 'none'})}>{i + 1}</div>
              <div style={body(52, s, {fontWeight: 500})}>
                <span style={{color: isCur ? J.blue : J.white}}>{it.lead}</span>
                {isCur && it.detail ? <span style={{color: J.white, opacity: P(ts[i] + 0.25)}}> {it.detail}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techList = {
  label: '要点清单（Tech）',
  desc: '深色底：标题 + 1/2/3 逐条出现，当前这条开头一句变蓝并展开说明，之前的只留开头一句',
  component: TechList,
  duration: 6,
  defaults: {title: '3 个理由', items: '门槛更低|外包岗位面试轮数更少，标准也更宽松; 先拿到内部视角|能直接接触公司文化、内部工具，最重要的是能内推你的人; 转正率更高|外包转正的成功率是外部候选人的 2~3 倍', times: '0.6,2.2,3.8', titleSize: 110, y: 22},
  schema: [
    {key: 'title', label: '标题', type: 'text', group: '内容'},
    {key: 'items', label: '要点（开头一句|展开说明，; 分隔）', type: 'textarea', group: '内容'},
    {key: 'times', label: '各条出现时间（秒，逗号分隔）', type: 'text', group: '动画'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '标题位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 名言卡：大段引言（【】蓝色）先灰后亮，下面圆头像 + 人名 ----------
export const TechQuote = ({params: p, mediaBase}) => {
  const {s, P} = useT();
  const a = P(0.05, 0.45);
  const lit = P(0.35, 0.6);
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div
        style={{
          position: 'absolute',
          top: `${p.y}%`,
          left: '8%',
          right: '8%',
          transform: 'translateY(-50%)',
          textAlign: 'center',
          ...body(p.fontSize, s, {fontWeight: 500, lineHeight: 1.4}),
          color: `rgba(245,245,247,${0.35 + 0.65 * lit})`,
          opacity: a,
        }}
      >
        “{marked(p.quote, `rgba(74,134,255,${0.35 + 0.65 * lit})`)}”
      </div>
      <div style={{position: 'absolute', top: `${p.y + 17}%`, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 * s, ...rise(P(0.5), s)}}>
        {p.avatar ? <Img src={fileSrc(p.avatar, mediaBase)} style={{width: 150 * s, height: 150 * s, borderRadius: '50%', objectFit: 'cover', background: '#fff'}} /> : null}
        <div style={{fontFamily: FONTS.dinc, fontWeight: 700, fontSize: 40 * s, letterSpacing: '0.12em', color: J.dim}}>{p.name}</div>
      </div>
    </AbsoluteFill>
  );
};
export const techQuote = {
  label: '名言卡（Tech）',
  desc: '深色底大段引言，几个字蓝色强调，先灰后亮；下面圆头像 + 人名',
  component: TechQuote,
  duration: 5,
  defaults: {quote: '系统也许需要修，但在那之前你得先适应它。更好的做法是，【学会在系统里如鱼得水的技能和策略】。', avatar: '', name: 'SPEAKER NAME', fontSize: 64, y: 40},
  schema: [
    {key: 'quote', label: '引言（【】= 蓝色）', type: 'textarea', group: '内容'},
    {key: 'avatar', label: '头像图片', type: 'text', group: '内容'},
    {key: 'name', label: '人名', type: 'text', group: '内容'},
    {key: 'fontSize', label: '字号', type: 'number', min: 30, max: 100, step: 1, unit: 'px', group: '外观'},
    {key: 'y', label: '引言位置', type: 'number', min: 10, max: 80, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 步骤流程：窄体斜标题 ···> 下一步 ···> 再下一步，逐个出现，下面一行灰色说明 ----------
const DottedArrow = ({s, a}) => (
  <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: a, height: 90 * s, justifyContent: 'center'}}>
    <div style={{width: 0, height: 56 * s * a, borderLeft: `${4 * s}px dotted ${J.white}`}} />
    <div style={{width: 0, height: 0, borderLeft: `${12 * s}px solid transparent`, borderRight: `${12 * s}px solid transparent`, borderTop: `${16 * s}px solid ${J.white}`}} />
  </div>
);
export const TechSteps = ({params: p}) => {
  const {s, P} = useT();
  const steps = list(p.steps).map((x) => {
    const [title, desc] = x.split('|');
    return {title: (title ?? '').trim(), desc: (desc ?? '').trim()};
  });
  const ts = nums(p.times, steps.length, 1.2, 0.3);
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: '8%', right: '8%', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        {steps.map((st, i) => {
          const a = P(ts[i]);
          return (
            <div key={i} style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
              {i > 0 ? <DottedArrow s={s} a={P(ts[i] - 0.2, 0.25)} /> : null}
              <div style={{...headline(p.titleSize, s), ...rise(a, s, 18)}}>{st.title}</div>
              {st.desc ? <div style={{...body(42, s, {color: '#c7c7cc', textAlign: 'center', marginTop: 14 * s}), opacity: P(ts[i] + 0.2)}}>{st.desc}</div> : null}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techSteps = {
  label: '步骤流程（Tech）',
  desc: '深色底：窄体斜标题一步一步出现，中间虚线箭头连起来，每步下面一行灰色说明',
  component: TechSteps,
  duration: 5,
  defaults: {steps: '聊一次|问 AI 搜不到答案的好问题; 说谢谢|24 小时内发感谢，提到聊天里的具体内容; 跟进|「上次你说的那个，我已经照做了」', times: '0.3,1.5,2.7', titleSize: 120, y: 24},
  schema: [
    {key: 'steps', label: '步骤（标题|说明，; 分隔）', type: 'textarea', group: '内容'},
    {key: 'times', label: '各步出现时间（秒，逗号分隔）', type: 'text', group: '动画'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 180, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '起始位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 分类方格：标题 + 虚线框里两列白色方格，到点某一格变黄 ----------
export const TechGrid = ({params: p}) => {
  const {s, P} = useT();
  const tiles = list(p.tiles, '/');
  const hl = P(p.highlightAt, 0.25);
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: 0, right: 0, textAlign: 'center', ...rise(P(0.05), s)}}>
        <div style={headline(p.titleSize, s, {display: 'inline-block'})}>{p.title}</div>
        {p.sub ? <div style={body(36, s, {color: '#d1d1d6', marginTop: 8 * s})}>{p.sub}</div> : null}
      </div>
      <div
        style={{
          position: 'absolute',
          top: `${p.y + 11}%`,
          left: '8%',
          right: '8%',
          border: `${4 * s}px dotted ${J.white}`,
          borderRadius: 10 * s,
          padding: 26 * s,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 22 * s,
          opacity: P(0.25),
        }}
      >
        {tiles.map((t, i) => {
          const on = p.highlight === i + 1;
          const full = tiles.length % 2 === 1 && i === tiles.length - 1;
          const a = P(0.3 + i * p.stagger, 0.25);
          return (
            <div
              key={i}
              style={{
                gridColumn: full ? '1 / span 2' : undefined,
                background: on ? `rgb(${interpolate(hl, [0, 1], [255, 251])},${interpolate(hl, [0, 1], [255, 188])},${interpolate(hl, [0, 1], [255, 4])})` : '#fff',
                borderRadius: 8 * s,
                padding: `${30 * s}px ${10 * s}px`,
                textAlign: 'center',
                ...body(48, s, {color: '#202124', fontWeight: on ? 600 : 500}),
                opacity: a,
                transform: `scale(${(0.94 + 0.06 * a) * (on ? 1 + 0.04 * Math.sin(Math.PI * hl) : 1)})`,
              }}
            >
              {t}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techGrid = {
  label: '分类方格（Tech）',
  desc: '深色底：标题 + 虚线框里两列白色方格逐个出现，到点某一格变成黄色',
  component: TechGrid,
  duration: 5,
  defaults: {title: '面试题库', sub: '（看起来是「随机」抽题）', tiles: '综合能力/岗位知识/领导力/文化契合/「有意思」的问题', highlight: 5, highlightAt: 2.4, stagger: 0.12, titleSize: 120, y: 24},
  schema: [
    {key: 'title', label: '标题', type: 'text', group: '内容'},
    {key: 'sub', label: '副标题', type: 'text', group: '内容'},
    {key: 'tiles', label: '方格（/ 分隔）', type: 'text', group: '内容'},
    {key: 'highlight', label: '变黄的第几格（0 = 不变）', type: 'number', min: 0, max: 20, step: 1, group: '内容'},
    {key: 'highlightAt', label: '变黄时间', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '方格间隔', type: 'number', min: 0, max: 1, step: 0.02, unit: 's', group: '动画'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'y', label: '标题位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 对错对比：✕ 错误写法 → ✓ 正确写法（【】蓝色），上面再弹出几个白框标签 ----------
const Badge = ({ok, s, a}) => (
  <div
    style={{
      flex: 'none',
      width: 72 * s,
      height: 72 * s,
      borderRadius: '50%',
      background: ok ? J.green : J.red,
      color: '#fff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 44 * s,
      fontWeight: 800,
      fontFamily: FONTS.hei,
      transform: `scale(${interpolate(a, [0, 0.6, 1], [0.3, 1.12, 1])})`,
      opacity: Math.min(1, a * 2),
    }}
  >
    {ok ? '✓' : '✕'}
  </div>
);
export const TechWrongRight = ({params: p}) => {
  const {s, P} = useT();
  const tags = list(p.tags, '|');
  const row = (ok, text, at, top) => {
    const a = P(at);
    return (
      <div style={{position: 'absolute', top: `${top}%`, left: '7%', right: '7%', display: 'flex', gap: 30 * s, alignItems: 'flex-start', ...rise(a, s, 16)}}>
        <Badge ok={ok} s={s} a={P(at, 0.25)} />
        <div style={body(54, s, {paddingTop: 4 * s})}>{marked(text, J.blue)}</div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={darkPage(s)}>
      {row(false, p.wrong, 0.1, p.y)}
      <div style={{position: 'absolute', top: `${p.y + 14}%`, left: '17%', right: '6%', display: 'flex', flexWrap: 'wrap', gap: 16 * s}}>
        {tags.map((t, i) => {
          const a = P(p.tagsAt + i * 0.35, 0.25);
          return (
            <div key={i} style={{border: `${2.5 * s}px solid #fff`, borderRadius: 6 * s, padding: `${6 * s}px ${16 * s}px`, ...body(36, s), opacity: a, transform: `scale(${0.8 + 0.2 * a})`}}>
              {t}
            </div>
          );
        })}
      </div>
      {row(true, p.right, p.rightAt, p.y + 20)}
    </AbsoluteFill>
  );
};
export const techWrongRight = {
  label: '对错对比（Tech）',
  desc: '深色底：红 ✕ 错误写法，绿 ✓ 正确写法（【】蓝色），中间弹出几个白框标签点出结构',
  component: TechWrongRight,
  duration: 6,
  defaults: {wrong: '负责了一次市场推广活动……', right: '【用 Meta 相似人群投放，一个季度内把线索量提升了 25%】', tags: '做成了什么|用什么衡量|怎么做到的', rightAt: 1.4, tagsAt: 2.6, y: 28},
  schema: [
    {key: 'wrong', label: '错误写法', type: 'textarea', group: '内容'},
    {key: 'right', label: '正确写法（【】= 蓝色）', type: 'textarea', group: '内容'},
    {key: 'tags', label: '标签（| 分隔）', type: 'text', group: '内容'},
    {key: 'rightAt', label: '✓ 出现时间', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'tagsAt', label: '标签出现时间', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'y', label: '起始位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};

// ---------- 人头阵列：两栏（窄体斜标题 + 括号里的数量），下面一排排小人头逐个弹出，一眼看出比例 ----------
const Person = ({s, size, color}) => (
  <svg width={size * s} height={size * s} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10.6" fill="none" stroke={color} strokeWidth="1.8" />
    <circle cx="12" cy="9.4" r="3.6" fill={color} />
    <path d="M5.6 18.6c1.3-2.9 3.8-4.4 6.4-4.4s5.1 1.5 6.4 4.4" fill={color} />
  </svg>
);
export const TechPeople = ({params: p}) => {
  const {s, P} = useT();
  const cols = list(p.columns).map((x) => {
    const [label, count, note] = x.split('|');
    return {label: (label ?? '').trim(), count: Number(count) || 1, note: (note ?? '').trim()};
  });
  return (
    <AbsoluteFill style={darkPage(s)}>
      <div style={{position: 'absolute', top: `${p.y}%`, left: '6%', right: '6%', display: 'flex', justifyContent: 'space-around'}}>
        {cols.map((c, ci) => {
          const startAt = p.iconsAt + ci * p.colGap;
          return (
            <div key={ci} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', width: `${90 / cols.length}%`}}>
              <div style={{...headline(p.titleSize, s), ...rise(P(0.05 + ci * 0.15), s)}}>{c.label}</div>
              {c.note ? <div style={{...body(30, s, {color: J.dim, marginTop: 6 * s}), opacity: P(0.2 + ci * 0.15)}}>{c.note}</div> : null}
              <div style={{marginTop: 50 * s, display: 'grid', gridTemplateColumns: `repeat(${Math.min(p.perRow, c.count)}, auto)`, gap: 10 * s, justifyContent: 'center'}}>
                {[...Array(c.count)].map((_, k) => {
                  const a = P(startAt + k * p.stagger, 0.15);
                  return (
                    <div key={k} style={{opacity: a, transform: `scale(${interpolate(a, [0, 0.6, 1], [0.2, 1.15, 1])})`}}>
                      <Person s={s} size={p.iconSize} color={J.white} />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
export const techPeople = {
  label: '人头阵列（Tech）',
  desc: '深色底两栏：窄体斜标题 + 数量，下面小人头一个个弹出排成阵列，一眼看出比例（比如 15 : 1）',
  component: TechPeople,
  duration: 5,
  defaults: {columns: '销售|15|15 个岗位; 市场|1|1 个岗位', perRow: 5, iconsAt: 0.5, colGap: 1.0, stagger: 0.05, iconSize: 88, titleSize: 120, y: 26},
  schema: [
    {key: 'columns', label: '栏（标题|人数|备注，; 分隔）', type: 'textarea', group: '内容'},
    {key: 'perRow', label: '每行几个', type: 'number', min: 1, max: 12, step: 1, group: '外观'},
    {key: 'iconSize', label: '人头大小', type: 'number', min: 20, max: 140, step: 2, unit: 'px', group: '外观'},
    {key: 'titleSize', label: '标题字号', type: 'number', min: 40, max: 160, step: 2, unit: 'px', group: '外观'},
    {key: 'iconsAt', label: '人头开始出现', type: 'number', min: 0, max: 20, step: 0.05, unit: 's', group: '动画'},
    {key: 'colGap', label: '第二栏晚多少', type: 'number', min: 0, max: 5, step: 0.05, unit: 's', group: '动画'},
    {key: 'stagger', label: '人头间隔', type: 'number', min: 0, max: 0.5, step: 0.01, unit: 's', group: '动画'},
    {key: 'y', label: '标题位置', type: 'number', min: 5, max: 60, step: 0.5, unit: '%', group: '位置'},
  ],
};
