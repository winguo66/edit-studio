// 隐私打码：把素材里某些字（tools/redact_scan.py 逐帧找到的位置，存在 asset.redact）就地模糊
// 框是按「素材画面」的坐标放的，跟视频放在同一个位置 / 大小里，所以推进、滚动、缩放时模糊框会跟着走
// t = 当前显示的是素材第几秒；rect = 视频在画面上的位置和大小（px）
// 取前后两次采样的并集：画面在滚动时，两次采样之间文字移动过的地方也盖住
export const Redact = ({asset, t, rect}) => {
  const r = asset?.redact;
  if (!r?.boxes?.length) return null;
  const f = (t - r.t0) * r.fps;
  const i0 = Math.floor(f);
  const k = f - i0;
  const A = r.boxes[i0] ?? [];
  const B = r.boxes[i0 + 1] ?? [];
  // 两次采样之间：同一个词（横向位置差不多、离得最近的那对）按时间比例滑过去，滚得快也跟得上；配不上的就原地盖住
  const used = new Set();
  const set = [];
  // 逐帧扫过的素材（fps ≥ 24）：视频本身是一帧一帧跳的，不要滑动，直接盖住这一帧和下一帧的位置
  if (r.fps >= 24) set.push(...A, ...B);
  else for (const a of A) {
    let best = -1;
    let bd = 1e9;
    B.forEach((b, j) => {
      if (used.has(j) || Math.abs(a[0] - b[0]) > 0.02) return;
      const d = Math.abs(a[1] - b[1]);
      if (d < bd) (bd = d), (best = j);
    });
    if (best >= 0) {
      used.add(best);
      const b = B[best];
      set.push(a.map((v, n) => v + (b[n] - v) * k));
    } else set.push(a);
  }
  if (r.fps < 24) B.forEach((b, j) => !used.has(j) && set.push(b));
  if (!set.length) return null;
  return (
    <div style={{position: 'absolute', left: rect.left, top: rect.top, width: rect.width, height: rect.height, pointerEvents: 'none'}}>
      {set.map(([x, y, w, h], k) => {
        const ph = h * rect.height; // 字高（px）
        const pad = ph * 0.3; // 上下多盖一圈；左右少一点，不碰到旁边的字
        const padX = ph * 0.25;
        return (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: x * rect.width - padX,
              top: y * rect.height - pad,
              width: w * rect.width + 2 * padX,
              height: ph + 2 * pad,
              // 边缘羽化：模糊块没有硬边，看起来不像一个「框」，尽量不显眼
              // 羽化宽度 = 多出来的那圈边距，所以字本身始终在完全模糊的区域里
              WebkitMaskImage: `linear-gradient(to right, transparent 0, black ${padX}px, black calc(100% - ${padX}px), transparent 100%), linear-gradient(to bottom, transparent 0, black ${pad}px, black calc(100% - ${pad}px), transparent 100%)`,
              maskImage: `linear-gradient(to right, transparent 0, black ${padX}px, black calc(100% - ${padX}px), transparent 100%), linear-gradient(to bottom, transparent 0, black ${pad}px, black calc(100% - ${pad}px), transparent 100%)`,
              WebkitMaskComposite: 'source-in',
              maskComposite: 'intersect',
              backdropFilter: `blur(${Math.max(3, ph * 0.28)}px)`,
              WebkitBackdropFilter: `blur(${Math.max(3, ph * 0.28)}px)`,
            }}
          />
        );
      })}
    </div>
  );
};
