import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

// 图标翻转过场：
// 1. 右下角弹出一个白色圆角图标方块（约 5 帧，缓出，没有回弹）
// 2. 到 flipAt：方块一边放大、一边飞向画面中间、一边绕竖轴翻过去——图标转成一条细线，
//    露出纯白的背面，背面继续放大铺满全屏（8 帧），正好接下一个白底画面
// 不设 flipAt（= 0）时只弹出、最后缩回去，当普通图标角标用
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));

export const LogoFlip = ({params: p, durationInFrames, mediaBase}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const s = W / 1080;
  const side = p.size * s;
  const popF = p.popAt * fps;
  const popDur = 5;
  const flipF = p.flipAt > 0 ? p.flipAt * fps : Infinity;
  const flipDur = p.flipDur * fps;

  // 弹出：逐帧量出来的尺寸 0 → 12% → 30% → 60% → 92% → 100%
  const pp = interpolate(frame, [popF, popF + 1, popF + 2, popF + 3, popF + 4, popF + popDur], [0, 0.12, 0.3, 0.6, 0.92, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  // 没有翻转时最后 0.2 秒缩回去
  const outDur = 0.2 * fps;
  const pOut = flipF === Infinity ? interpolate(frame, [durationInFrames - outDur, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;

  // 第 7 帧白色背面盖住大半，第 8 帧铺满
  const lin = Math.min(1, Math.max(0, (frame - flipF) / flipDur));
  const done = frame >= flipF + flipDur;
  if (done) return <AbsoluteFill style={{background: p.backColor}} />;

  const endScale = (Math.max(W, H) * 1.25) / side; // 铺满全屏需要的放大倍数（留点余量盖住圆角）
  const K = [0, 0.25, 0.5, 0.625, 0.75, 0.875, 1];
  const kf = (vals) => interpolate(lin, K, vals);
  const q = kf([0, 0.1, 0.45, 0.6, 0.8, 0.95, 1]); // 往中间飞的进度
  const scale = pp * pOut * kf([1, 1.1, 2.0, 2.4, 3.4, endScale * 0.55, endScale]);
  const cx = interpolate(q, [0, 1], [p.x, 50]);
  const cy = interpolate(q, [0, 1], [p.y, 50]);
  const rot = kf([0, 5, 35, 60, 90, 150, 180]);
  const face = {
    position: 'absolute',
    inset: 0,
    borderRadius: p.radius * s,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
  };
  return (
    <AbsoluteFill style={{perspective: 1400 * s}}>
      <div
        style={{
          position: 'absolute',
          left: `${cx}%`,
          top: `${cy}%`,
          width: side,
          height: side,
          transform: `translate(-50%, -50%) scale(${scale}) rotateY(${rot}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          style={{
            ...face,
            background: '#ffffff',
            boxShadow: `0 ${10 * s}px ${30 * s}px rgba(0,0,0,${0.28 * (1 - q)})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {p.icon ? (
            <Img src={src(p.icon, mediaBase)} style={{width: `${p.iconScale * 100}%`, height: `${p.iconScale * 100}%`, objectFit: 'contain'}} />
          ) : null}
        </div>
        <div style={{...face, background: p.backColor, transform: 'rotateY(180deg)'}} />
      </div>
    </AbsoluteFill>
  );
};

export const logoFlip = {
  label: '图标翻转过场',
  desc: '白色圆角图标方块弹出；到点后翻转放大铺满全屏（背面纯色），接下一个白底画面（Tech 开场）',
  component: LogoFlip,
  duration: 3,
  defaults: {
    icon: 'media/icons/icon1.png',
    iconScale: 0.86,
    size: 230,
    radius: 30,
    x: 82,
    y: 74,
    popAt: 0.3,
    flipAt: 2.5,
    flipDur: 0.27,
    backColor: '#f6f7f9',
  },
  schema: [
    {key: 'icon', label: '图标（项目内路径）', type: 'text', group: '内容'},
    {key: 'iconScale', label: '图标占方块比例', type: 'number', min: 0.3, max: 1, step: 0.02, group: '外观'},
    {key: 'size', label: '方块边长', type: 'number', min: 60, max: 600, step: 5, unit: 'px', group: '外观'},
    {key: 'radius', label: '圆角', type: 'number', min: 0, max: 120, step: 1, unit: 'px', group: '外观'},
    {key: 'backColor', label: '背面 / 铺满颜色', type: 'color', group: '外观'},
    {key: 'x', label: '水平位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'y', label: '垂直位置', type: 'number', min: 0, max: 100, step: 0.5, unit: '%', group: '位置'},
    {key: 'popAt', label: '弹出时间', type: 'number', min: 0, max: 10, step: 0.03, unit: 's', group: '动画'},
    {key: 'flipAt', label: '开始翻转（0 = 不翻转）', type: 'number', min: 0, max: 20, step: 0.03, unit: 's', group: '动画'},
    {key: 'flipDur', label: '翻转铺满用时', type: 'number', min: 0.1, max: 1.5, step: 0.02, unit: 's', group: '动画'},
  ],
};
