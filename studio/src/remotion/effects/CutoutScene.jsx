import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS} from '../anim.js';
import {layoutClips} from '../timeline.js';
import {clipTransformAt, cutoutFrameSrc} from './media.js';

// 抠像换背景：主讲人抠出来留在前面，身后轮换几张插画风景（圆形从人物身后扩散切换 + 缓推）
// 抠像帧由 studio/tools/cutout.py 生成（frames 目录里 0001.png… 对应动效开始后的每一帧），风景图由 studio/tools/scenery.py 生成或填自己的图片
const src = (rel, mediaBase) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
const ease = (t) => 1 - Math.pow(1 - t, 3);

export const CutoutScene = ({params: p, durationInFrames, mediaBase, project, overlay}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const images = String(p.images)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const labels = String(p.labels ?? '')
    .split(',')
    .map((s) => s.trim());
  const n = Math.max(1, images.length);
  const per = durationInFrames / n;
  const tf = Math.max(1, p.transition * fps);
  const idx = Math.min(n - 1, Math.floor(frame / per));
  const cx = W * (p.originX / 100);
  const cy = H * (p.originY / 100);
  const maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
  const fno = String(Math.min(p.frameCount, frame + 1)).padStart(4, '0');

  // 每张图：从它的开始帧起圆形扩散盖住上一张，并在自己的时段里从 zoom 缓推到 1
  const scene = (i) => {
    const start = i * per;
    const local = frame - start;
    if (local < 0) return null;
    const reveal = ease(Math.min(1, local / tf));
    const k = interpolate(local, [0, per + tf], [p.zoom, 1], {
      extrapolateRight: 'clamp',
    });
    const r = reveal * maxR;
    return (
      <AbsoluteFill
        key={i}
        style={{
          clipPath: reveal < 1 ? `circle(${r}px at ${cx}px ${cy}px)` : undefined,
        }}
      >
        <Img
          src={src(images[i], mediaBase)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${k})`,
          }}
        />
        {/* 扩散边缘的一圈柔光 */}
        {reveal < 1 ? (
          <div
            style={{
              position: 'absolute',
              left: cx - r,
              top: cy - r,
              width: r * 2,
              height: r * 2,
              borderRadius: '50%',
              boxShadow: `inset 0 0 ${60 * (W / 1080)}px ${20 * (W / 1080)}px rgba(255,255,255,${0.55 * (1 - reveal)})`,
            }}
          />
        ) : null}
      </AbsoluteFill>
    );
  };

  const s = W / 1080;
  const lab = labels[idx];
  const labIn = ease(Math.min(1, (frame - idx * per - tf * 0.5) / (0.25 * fps)));
  const stroke = p.outline * s;
  // 人物大小：开头随第一张图扩散从原大小缩到 personScale，结尾 0.3 秒放回原大小，和前后原画面无缝衔接
  const out = Math.max(1, 0.3 * fps);
  const shrink = ease(Math.min(1, frame / (tf * 1.4))) * (1 - ease(Math.min(1, Math.max(0, (frame - (durationInFrames - out)) / out))));
  const k = 1 + (p.personScale - 1) * shrink;
  const fade = `${p.sideFade * shrink}%`;
  // 抠像帧是没缩放的原画面，先套上同一时刻片段的推镜，才能和前后的口播画面对齐
  const clipTf = clipTransformAt(layoutClips(project), overlay.start + frame / fps);
  return (
    <AbsoluteFill>
      {/* 第一张也用圆形扩散，从原视频画面里「长」出来；之前不画背景 */}
      {images.map((_, i) => (i <= idx + 1 ? scene(i) : null))}

      {/* 抠出来的人：白色贴纸描边 + 落地阴影；左右两侧渐隐，避免肩膀被画面边缘切出直边 */}
      <AbsoluteFill
        style={{
          transform: `scale(${k})`,
          transformOrigin: '50% 100%',
          WebkitMaskImage: `linear-gradient(to right, transparent 0, #000 ${fade}, #000 calc(100% - ${fade}), transparent 100%)`,
        }}
      >
        <AbsoluteFill style={{transform: clipTf}}>
          <Img
            src={cutoutFrameSrc(p.frames, fno, p.frameExt, mediaBase)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              filter: [
                stroke > 0
                  ? [`${stroke}px 0`, `-${stroke}px 0`, `0 ${stroke}px`, `0 -${stroke}px`]
                      .map((o) => `drop-shadow(${o} 0 ${p.outlineColor})`)
                      .join(' ')
                  : '',
                `drop-shadow(0 ${18 * s}px ${30 * s}px rgba(0,0,0,${p.shadow}))`,
              ].join(' '),
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* 角标：序号 + 地点 */}
      {p.showLabels && lab ? (
        <div
          style={{
            position: 'absolute',
            left: 70 * s,
            top: H * 0.09,
            opacity: labIn,
            transform: `translateY(${(1 - labIn) * 24 * s}px)`,
            color: '#fff',
            textShadow: '0 2px 12px rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              fontFamily: FONTS.didot,
              fontSize: 30 * s,
              letterSpacing: '0.2em',
              opacity: 0.9,
            }}
          >
            {String(idx + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
          </div>
          <div
            style={{
              width: 64 * s,
              height: 2 * s,
              background: '#fff',
              margin: `${14 * s}px 0`,
              opacity: 0.85,
            }}
          />
          <div
            style={{
              fontFamily: FONTS.song,
              fontWeight: 700,
              fontSize: 64 * s,
              letterSpacing: '0.18em',
            }}
          >
            {lab.split('|')[0]}
          </div>
          {lab.split('|')[1] ? (
            <div
              style={{
                fontFamily: FONTS.didot,
                fontStyle: 'italic',
                fontSize: 30 * s,
                letterSpacing: '0.12em',
                marginTop: 8 * s,
                opacity: 0.9,
              }}
            >
              {lab.split('|')[1]}
            </div>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const cutoutScene = {
  label: '抠像换背景',
  desc: '主讲人抠像留在前面，身后轮换几张插画风景（圆形从人物身后扩散切换 + 缓推 + 白色贴纸描边）；抠像帧用 tools/cutout.py 生成',
  component: CutoutScene,
  duration: 2.6,
  defaults: {
    frames: 'media/cutout/c1',
    frameCount: 78,
    frameExt: 'webp',
    images: 'media/scenery/sunset.svg,media/scenery/seaside.svg,media/scenery/forest.svg,media/scenery/snownight.svg',
    labels: '日落|Sunset,海边|Seaside,森林|Forest,雪夜|Snow Night',
    showLabels: true,
    originX: 50,
    originY: 30,
    transition: 0.32,
    zoom: 1.12,
    outline: 6,
    outlineColor: '#ffffff',
    shadow: 0.35,
    personScale: 0.84,
    sideFade: 9,
  },
  schema: [
    {
      key: 'images',
      label: '背景图片',
      type: 'textarea',
      group: '内容',
      hint: '项目内图片路径，逗号隔开，按顺序轮换（3~5 张）',
    },
    {
      key: 'labels',
      label: '角标文字',
      type: 'text',
      group: '内容',
      hint: '每张一个，逗号隔开；中文|English',
    },
    {key: 'showLabels', label: '显示角标', type: 'bool', group: '内容'},
    {
      key: 'frames',
      label: '抠像帧目录',
      type: 'text',
      group: '抠像',
      hint: 'tools/cutout.py 的输出目录（相对项目）',
    },
    {
      key: 'frameCount',
      label: '抠像帧数',
      type: 'number',
      min: 1,
      max: 9999,
      step: 1,
      group: '抠像',
    },
    {
      key: 'outline',
      label: '描边粗细',
      type: 'number',
      min: 0,
      max: 20,
      step: 0.5,
      unit: 'px',
      group: '抠像',
    },
    {key: 'outlineColor', label: '描边颜色', type: 'color', group: '抠像'},
    {
      key: 'personScale',
      label: '人物大小',
      type: 'number',
      min: 0.4,
      max: 1.2,
      step: 0.01,
      group: '抠像',
      hint: '以底边中点缩放',
    },
    {
      key: 'sideFade',
      label: '两侧渐隐',
      type: 'number',
      min: 0,
      max: 30,
      step: 0.5,
      unit: '%',
      group: '抠像',
    },
    {
      key: 'shadow',
      label: '阴影',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      group: '抠像',
    },
    {
      key: 'transition',
      label: '切换时长',
      type: 'number',
      min: 0.05,
      max: 1.5,
      step: 0.01,
      unit: 's',
      group: '动画',
    },
    {
      key: 'zoom',
      label: '缓推起始缩放',
      type: 'number',
      min: 1,
      max: 1.5,
      step: 0.01,
      group: '动画',
    },
    {
      key: 'originX',
      label: '扩散中心 X',
      type: 'number',
      min: 0,
      max: 100,
      step: 0.5,
      unit: '%',
      group: '动画',
    },
    {
      key: 'originY',
      label: '扩散中心 Y',
      type: 'number',
      min: 0,
      max: 100,
      step: 0.5,
      unit: '%',
      group: '动画',
    },
  ],
};
