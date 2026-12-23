import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS} from '../anim.js';
import {layoutClips} from '../timeline.js';
import {clipTransformAt, cutoutFrameSrc} from './media.js';

// 图标环绕：几个图标沿一条倾斜的发光椭圆轨道绕着主讲人转，转到身后时被抠像挡住（变小、变暗、略模糊），
// 转到身前时变大变亮；开头从人身后向外飞出并加速，结尾收回；身后一圈柔光 + 光尾 + 闪烁光点
// 可选黑底 + 闪烁点阵背景（backdrop），此时人物可缩小（personScale），轨道围着身体转
// 抠像帧用 scripts/cutout-overlay.mjs 按时间线生成；图标没给图片时画成带配色的圆标占位
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const list = (v) =>
  String(v ?? '')
    .split(',')
    .map((s) => s.trim());

export const AiOrbit = ({params: p, durationInFrames, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = frame / fps;
  const s = W / 1080;
  const names = list(p.names).filter(Boolean);
  const icons = list(p.icons);
  const colors = list(p.colors);
  const n = Math.max(1, names.length);

  // 入场：半径从 0 张开、转速从快到稳；出场：收回
  const open = ease(t / p.enterDur) * (1 - ease((t - (durationInFrames / fps - p.exitDur)) / p.exitDur));
  const spin = p.speed * t + p.spinBoost * (1 - ease(t / (p.enterDur * 1.6))) * 0.6; // 开头多转一点，像被甩出来
  const cx = W * (p.cx / 100);
  const cy = H * (p.cy / 100);
  const rx = p.rx * s * open;
  const ry = p.ry * s * open;
  const tilt = (p.tilt * Math.PI) / 180;
  const pos = (a) => {
    const x0 = Math.cos(a) * rx;
    const y0 = Math.sin(a) * ry;
    return {x: cx + x0 * Math.cos(tilt) - y0 * Math.sin(tilt), y: cy + x0 * Math.sin(tilt) + y0 * Math.cos(tilt), z: Math.sin(a)}; // z>0 在人前面
  };

  const items = names.map((name, i) => {
    const a = (spin * Math.PI * 2) + (i / n) * Math.PI * 2;
    return {i, name, a, ...pos(a)};
  });

  const icon = (it) => {
    const depth = (it.z + 1) / 2; // 0 = 最后面, 1 = 最前面
    const k = (0.62 + 0.5 * depth) * Math.min(1, open * 1.4);
    const size = p.iconSize * s;
    const color = colors[it.i] || '#888';
    const img = icons[it.i];
    // 光尾：沿轨道往回取几个点
    const trail = Array.from({length: 6}, (_, j) => pos(it.a - (j + 1) * 0.07));
    return (
      <div key={it.i}>
        {trail.map((q, j) => (
          <div
            key={j}
            style={{
              position: 'absolute',
              left: q.x - (size * k * (0.7 - j * 0.09)) / 2,
              top: q.y - (size * k * (0.7 - j * 0.09)) / 2,
              width: size * k * (0.7 - j * 0.09),
              height: size * k * (0.7 - j * 0.09),
              borderRadius: '50%',
              background: color,
              opacity: (0.22 - j * 0.035) * open * (0.5 + depth * 0.5),
              filter: `blur(${10 * s}px)`,
            }}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            left: it.x,
            top: it.y,
            transform: `translate(-50%, -50%) scale(${k})`,
            opacity: (0.55 + 0.45 * depth) * Math.min(1, open * 2),
            filter: depth < 0.5 ? `blur(${(0.5 - depth) * 5 * s}px) brightness(${0.6 + depth * 0.8})` : undefined,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              width: size,
              height: size,
              borderRadius: p.round ? '50%' : size * 0.24,
              overflow: 'hidden',
              background: img ? '#fff' : `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.55), transparent 45%), ${color}`,
              boxShadow: `0 0 ${36 * s}px ${color}aa, 0 ${10 * s}px ${24 * s}px rgba(0,0,0,0.45), inset 0 0 0 ${3 * s}px rgba(255,255,255,0.35)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {img ? (
              <Img src={src(img, mediaBase)} style={{width: '100%', height: '100%', objectFit: 'contain'}} />
            ) : (
              <span style={{fontFamily: FONTS.hei, fontWeight: 800, fontSize: size * 0.42, color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.3)'}}>{it.name.slice(0, 1)}</span>
            )}
          </div>
          {p.showNames ? (
            <div style={{marginTop: 12 * s, fontFamily: FONTS.hei, fontWeight: 700, fontSize: 30 * s, color: '#fff', letterSpacing: '0.04em', textShadow: '0 2px 10px rgba(0,0,0,0.7)', whiteSpace: 'nowrap'}}>
              {it.name}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  // 轨道线：画成一圈细点，分前半 / 后半，后半在人身后
  const ring = (front) =>
    Array.from({length: 140}, (_, j) => {
      const a = (j / 140) * Math.PI * 2;
      const q = pos(a);
      if (front !== q.z > 0) return null;
      const flick = 0.55 + 0.45 * Math.sin(a * 3 - t * 6);
      return (
        <div
          key={j}
          style={{
            position: 'absolute',
            left: q.x - 4 * s,
            top: q.y - 4 * s,
            width: 8 * s,
            height: 8 * s,
            borderRadius: '50%',
            background: p.ringColor,
            boxShadow: `0 0 ${10 * s}px ${p.ringColor}`,
            opacity: open * flick * (front ? 0.95 : 0.5),
          }}
        />
      );
    });

  // 闪烁光点（固定位置，按各自节奏一闪一闪）
  const sparks = Array.from({length: 18}, (_, j) => {
    const a = j * 2.399;
    const r = 0.55 + ((j * 37) % 100) / 220;
    const x = cx + Math.cos(a) * p.rx * s * r * 1.15;
    const y = cy + Math.sin(a) * p.ry * s * r * 3.2;
    const tw = Math.max(0, Math.sin(t * (3 + (j % 5)) + j));
    return <div key={j} style={{position: 'absolute', left: x, top: y, width: 5 * s, height: 5 * s, borderRadius: '50%', background: '#fff', boxShadow: `0 0 ${12 * s}px #fff`, opacity: tw * open * 0.8}} />;
  });

  const fno = String(Math.min(p.frameCount, frame + 1)).padStart(4, '0');
  // 人物大小：开头从原大小缩到 personScale，结尾放回原大小（前后和口播画面无缝衔接）；背景同步淡入淡出
  const total = durationInFrames / fps;
  const shrink = ease(t / p.enterDur) * (1 - ease((t - (total - p.exitDur)) / p.exitDur));
  const k = 1 + (p.personScale - 1) * shrink;
  const fade = `${p.sideFade * shrink}%`;
  const bgIn = 1; // 黑底硬切出现 / 消失（渐变的话，原画面里原大小的人会和缩小的人叠出重影）
  // 流星：在头顶上方的区域（meteorTop~meteorBottom）从右上往左下划过，错开时间出现，带渐隐的尾巴
  const meteors = [];
  if (p.backdrop && p.meteors > 0) {
    const ang = (p.meteorAngle * Math.PI) / 180; // 和水平方向的夹角（往左下）
    const len = p.meteorLength * s;
    const travel = W * 1.25;
    for (let i = 0; i < p.meteors; i++) {
      const h = Math.sin(i * 91.7 + 3.1) * 43758.5453;
      const rnd = h - Math.floor(h);
      const period = p.meteorEvery;
      const local = (t + i * (period / p.meteors) * 0.97 + rnd * 0.3) % period; // 每颗流星按自己的节奏重复
      const dur = p.meteorDur * (0.8 + rnd * 0.5);
      if (local > dur) continue;
      const k = local / dur;
      const y0 = H * (p.meteorTop / 100 + (p.meteorBottom - p.meteorTop) / 100 * ((i * 0.37 + rnd) % 1));
      const x0 = W * (0.75 + rnd * 0.45);
      const hx = x0 - Math.cos(ang) * travel * k;
      const hy = y0 + Math.sin(ang) * travel * k;
      const fadeM = Math.sin(Math.PI * k); // 中间最亮，两头淡
      const l = len * (0.6 + 0.4 * fadeM);
      meteors.push(
        <g key={`m${i}`} opacity={fadeM} transform={`translate(${hx} ${hy}) rotate(${180 - p.meteorAngle})`}>
          {/* 局部坐标里 +x 是前进方向，尾巴画在 -x 那边（身后），越往后越淡 */}
          <rect x={-l} y={-2.4 * s} width={l} height={4.8 * s} rx={2.4 * s} fill="url(#meteorTail)" />
          <circle r={5.5 * s} fill="#fff" style={{filter: `drop-shadow(0 0 ${12 * s}px #cfe3ff)`}} />
        </g>,
      );
    }
  }
  // 点阵：每个点暗暗地亮着，少数点按各自的节奏闪一下（像星星）
  const dots = [];
  if (p.backdrop) {
    const g = p.dotGap * s;
    for (let y = g / 2, r = 0; y < H; y += g, r++)
      for (let x = g / 2, c = 0; x < W; x += g, c++) {
        const h = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
        const rnd = h - Math.floor(h);
        const tw = rnd < p.twinkle ? Math.pow(Math.max(0, Math.sin(t * (1.5 + rnd * 9) + rnd * 40)), 6) : 0;
        if (tw > 0.02) dots.push(<circle key={`${r}-${c}`} cx={x} cy={y} r={p.dotSize * s * (1 + tw * 0.8)} fill="#fff" opacity={p.dotOpacity + tw * (0.9 - p.dotOpacity)} />);
      }
  }
  return (
    <AbsoluteFill>
      {p.backdrop ? (
        <>
          {/* 黑底 + 闪烁点阵（像星星），人缩小后盖住原画面里原大小的人 */}
          <AbsoluteFill style={{background: '#000', opacity: bgIn}} />
          {/* 静态点阵底纹（一次画好）；下面的 svg 只画正在闪的点和流星 */}
          <AbsoluteFill
            style={{
              opacity: bgIn,
              backgroundImage: `radial-gradient(circle, rgba(255,255,255,${p.dotOpacity}) ${p.dotSize * s}px, transparent ${p.dotSize * s + 0.8}px)`,
              backgroundSize: `${p.dotGap * s}px ${p.dotGap * s}px`,
            }}
          />
          <svg width={W} height={H} style={{position: 'absolute', inset: 0, opacity: bgIn}}>
            <defs>
              <linearGradient id="meteorTail" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0" />
                <stop offset="0.75" stopColor="#cfe3ff" stopOpacity="0.55" />
                <stop offset="1" stopColor="#fff" stopOpacity="1" />
              </linearGradient>
            </defs>
            {dots}
            {meteors}
          </svg>
        </>
      ) : (
        <>
          {/* 压暗 + 人身后一圈柔光 */}
          <AbsoluteFill style={{background: `rgba(0,0,0,${p.dim * open})`}} />
          <div
            style={{
              position: 'absolute',
              left: cx - p.rx * s * 1.1,
              top: cy - p.rx * s * 0.9,
              width: p.rx * s * 2.2,
              height: p.rx * s * 1.8,
              borderRadius: '50%',
              background: `radial-gradient(closest-side, ${p.glowColor} 0%, transparent 100%)`,
              opacity: 0.55 * open,
            }}
          />
          {sparks}
        </>
      )}
      {ring(false)}
      {items.filter((it) => it.z <= 0).map(icon)}
      {/* 主讲人抠像：挡住转到身后的图标；可以缩小（以底边中点），两侧渐隐避免肩膀切出直边 */}
      {p.frames ? (
        <AbsoluteFill
          style={{
            transform: `scale(${k})`,
            transformOrigin: '50% 100%',
            WebkitMaskImage: k < 1 ? `linear-gradient(to right, transparent 0, #000 ${fade}, #000 calc(100% - ${fade}), transparent 100%)` : undefined,
          }}
        >
          <AbsoluteFill style={{transform: clipTransformAt(layoutClips(project), overlay.start + t)}}>
            <Img src={cutoutFrameSrc(p.frames, fno, p.frameExt, mediaBase)} style={{width: '100%', height: '100%'}} />
          </AbsoluteFill>
        </AbsoluteFill>
      ) : null}
      {ring(true)}
      {items.filter((it) => it.z > 0).map(icon)}
    </AbsoluteFill>
  );
};

export const aiOrbit = {
  label: '图标环绕',
  desc: '几个图标沿发光椭圆轨道绕着主讲人转，转到身后被抠像挡住；开头甩出、结尾收回',
  component: AiOrbit,
  duration: 3,
  defaults: {
    names: 'AI 1,AI 2,AI 3,AI 4',
    icons: '',
    colors: '#10a37f,#d97757,#5b7cf0,#4d6bfe',
    showNames: true,
    round: false,
    frames: '',
    frameCount: 1,
    frameExt: 'webp',
    cx: 50,
    cy: 21,
    rx: 420,
    ry: 250,
    tilt: -8,
    iconSize: 165,
    speed: 0.32,
    spinBoost: 1,
    enterDur: 0.55,
    exitDur: 0.35,
    ringColor: '#ffe7a8',
    glowColor: 'rgba(255,210,140,0.55)',
    dim: 0.25,
    backdrop: false,
    personScale: 1,
    sideFade: 9,
    dotGap: 34,
    dotSize: 2.2,
    dotOpacity: 0.16,
    twinkle: 0.12,
    meteors: 6,
    meteorEvery: 1.6,
    meteorDur: 0.55,
    meteorLength: 260,
    meteorAngle: 28,
    meteorTop: 0,
    meteorBottom: 24,
  },
  schema: [
    {key: 'names', label: '名字', type: 'text', group: '内容', hint: '逗号隔开，几个就转几个'},
    {key: 'icons', label: '图标图片', type: 'textarea', group: '内容', hint: '项目内图片路径，逗号隔开、和名字一一对应；留空画占位圆标'},
    {key: 'colors', label: '光晕颜色', type: 'text', group: '内容', hint: '逗号隔开，和名字一一对应'},
    {key: 'showNames', label: '显示名字', type: 'bool', group: '内容'},
    {key: 'round', label: '圆形图标', type: 'bool', group: '外观'},
    {key: 'iconSize', label: '图标大小', type: 'number', min: 40, max: 400, step: 1, unit: 'px', group: '外观'},
    {key: 'ringColor', label: '轨道颜色', type: 'color', group: '外观'},
    {key: 'backdrop', label: '黑底点阵背景', type: 'bool', group: '背景', hint: '打开后换成黑底 + 闪烁点阵，人物可以缩小'},
    {key: 'personScale', label: '人物大小', type: 'number', min: 0.4, max: 1, step: 0.01, group: '背景', hint: '以底边中点缩放；不换背景时保持 1'},
    {key: 'dotGap', label: '点间距', type: 'number', min: 10, max: 300, step: 1, unit: 'px', group: '背景'},
    {key: 'dotSize', label: '点大小', type: 'number', min: 0.5, max: 12, step: 0.1, unit: 'px', group: '背景'},
    {key: 'dotOpacity', label: '点亮度', type: 'number', min: 0, max: 1, step: 0.01, group: '背景'},
    {key: 'twinkle', label: '闪烁比例', type: 'number', min: 0, max: 1, step: 0.01, group: '背景'},
    {key: 'meteors', label: '流星数量', type: 'number', min: 0, max: 20, step: 1, group: '背景', hint: '0 = 不要流星'},
    {key: 'meteorEvery', label: '流星周期', type: 'number', min: 0.3, max: 6, step: 0.05, unit: 's', group: '背景', hint: '每颗流星多久划过一次'},
    {key: 'meteorDur', label: '划过时长', type: 'number', min: 0.15, max: 2, step: 0.05, unit: 's', group: '背景'},
    {key: 'meteorLength', label: '尾巴长度', type: 'number', min: 40, max: 800, step: 5, unit: 'px', group: '背景'},
    {key: 'meteorAngle', label: '划过角度', type: 'number', min: 0, max: 80, step: 1, unit: '°', group: '背景'},
    {key: 'meteorTop', label: '流星区域上沿', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '背景'},
    {key: 'meteorBottom', label: '流星区域下沿', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '背景'},
    {key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 0.9, step: 0.01, group: '外观'},
    {key: 'cx', label: '轨道中心 X', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '轨道'},
    {key: 'cy', label: '轨道中心 Y', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '轨道'},
    {key: 'rx', label: '轨道宽', type: 'number', min: 100, max: 800, step: 1, unit: 'px', group: '轨道'},
    {key: 'ry', label: '轨道高', type: 'number', min: 20, max: 500, step: 1, unit: 'px', group: '轨道'},
    {key: 'tilt', label: '轨道倾斜', type: 'number', min: -45, max: 45, step: 0.5, unit: '°', group: '轨道'},
    {key: 'speed', label: '转速', type: 'number', min: 0, max: 2, step: 0.01, unit: '圈/秒', group: '动画'},
    {key: 'spinBoost', label: '开头加速', type: 'number', min: 0, max: 3, step: 0.05, group: '动画'},
    {key: 'enterDur', label: '甩出时长', type: 'number', min: 0.05, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'exitDur', label: '收回时长', type: 'number', min: 0.05, max: 2, step: 0.05, unit: 's', group: '动画'},
    {key: 'frames', label: '抠像帧目录', type: 'text', group: '抠像', hint: 'node studio/scripts/cutout-overlay.mjs <项目> <动效id> 生成'},
    {key: 'frameCount', label: '抠像帧数', type: 'number', min: 1, max: 9999, step: 1, group: '抠像'},
  ],
};
