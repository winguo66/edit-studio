import {Easing} from 'remotion';

// 录屏等横屏素材放进竖屏：片段的 cam 关键帧决定「镜头」看源画面的哪一块。
// clip.cam = [{t, cx, cy, w, dur}]，按源素材时间（秒）排列，同一素材的片段可以共用一份（分割片段不受影响）
//   t：从这一秒开始移动；dur：移动用时（默认 0.8 秒），二次方缓入缓出（不是线性）
//   cx / cy：镜头中心在源画面里的位置（0~1）
//   w：镜头宽度占源画面宽度的比例。录屏 1920×1080 → 竖屏铺满高度时 w ≈ 0.316；更小 = 放大，更大 = 拉远（上下露底）
// 第一个关键帧之前保持第一个关键帧的位置
const ease = Easing.out(Easing.quad);
const easeInOut = Easing.inOut(Easing.quad); // 二次方缓出：快起慢收
export const FILL_W = (srcW, srcH, W, H) => (srcH * W) / H / srcW;

export function camAt(cam, t) {
  if (!cam?.length) return null;
  let cur = {cx: cam[0].cx ?? 0.5, cy: cam[0].cy ?? 0.5, w: cam[0].w ?? 1};
  for (const k of cam) {
    if (t < k.t) break;
    const dur = k.dur ?? 0.8;
    // k.ease = 'inOut'：二次方缓入缓出，缩放按比例（几何）插值，推拉匀称有惯性
    // 默认就是缓入缓出 + 按比例缩放；只有写 ease: 'out' 才用旧的二次方缓出
    const io = k.ease !== 'out';
    const p = dur > 0 ? (io ? easeInOut : ease)(Math.min(1, (t - k.t) / dur)) : 1;
    const to = {cx: k.cx ?? cur.cx, cy: k.cy ?? cur.cy, w: k.w ?? cur.w};
    // 移动中途又来了下一个关键帧：从当时所在的位置接着走，不跳
    const w = io && cur.w > 0 && to.w > 0 ? cur.w * Math.pow(to.w / cur.w, p) : cur.w + (to.w - cur.w) * p;
    cur = {cx: cur.cx + (to.cx - cur.cx) * p, cy: cur.cy + (to.cy - cur.cy) * p, w};
  }
  return cur;
}

// 返回源画面在输出画面里的位置和大小（px）
// free = true（片段放在纯色底上，clip.bg）：画面比输出小时也按 cx / cy 往对应方向挪，只保证不出画（cy = 0.5 时和居中一样）
export function camRect(view, srcW, srcH, W, H, free = false) {
  const s = W / (view.w * srcW);
  const vw = srcW * s;
  const vh = srcH * s;
  const clamp = (v, size, out) => (size >= out ? Math.min(0, Math.max(out - size, v)) : free ? Math.max(0, Math.min(out - size, v)) : (out - size) / 2);
  return {
    left: clamp(W / 2 - view.cx * vw, vw, W),
    top: clamp(H / 2 - view.cy * vh, vh, H),
    width: vw,
    height: vh,
  };
}

// 镜头框的样式：一律用 transform（translate3d + scale）画，尺寸固定成片段第一帧（startView）的大小。
// 不要逐帧改 left / top / width / height：布局属性会被取整到整像素，慢推镜时画面一抖一抖
// 。Main.jsx 的片段和 BRoll.jsx 都走这里
export function camStyle(view, startView, srcW, srcH, W, H, free = false) {
  const rect = camRect(view, srcW, srcH, W, H, free);
  const base = camRect(startView ?? view, srcW, srcH, W, H, free);
  const s = rect.width / base.width;
  // 元素本身固定在第一帧的位置（整数像素），只围绕画面中心那个点做 scale；平移量一般是 0，
  // 只有镜头横移 / 碰到边被夹住时才有 —— 浏览器给移动中的视频层取整像素会来回抖 1px，这样避开
  const bx = Math.round(base.left), by = Math.round(base.top);
  const ox = W / 2 - bx, oy = H / 2 - by;
  const dx = rect.left - (bx + ox * (1 - s)), dy = rect.top - (by + oy * (1 - s));
  const move = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01 ? `translate3d(${dx}px, ${dy}px, 0) ` : '';
  return {
    position: 'absolute', left: bx, top: by, width: base.width, height: base.height,
    transformOrigin: `${ox}px ${oy}px`, willChange: 'transform', backfaceVisibility: 'hidden',
    transform: `${move}scale(${s})`,
  };
}

// 拉远时露出来的底：黑底点阵（和开头对比画面一致）
export const DOT_BG = {
  backgroundColor: '#0b0b0b',
  backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 1.6px, transparent 2px)',
  backgroundSize: '39px 39px',
};
