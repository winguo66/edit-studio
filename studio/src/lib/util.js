export const uid = (prefix = '') => prefix + Math.random().toString(36).slice(2, 8);

export function fmt(sec, withHundredths = true) {
  if (!Number.isFinite(sec)) return '--:--';
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  const whole = Math.floor(r);
  const base = `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}`;
  return withHundredths ? `${base}.${String(Math.floor((r - whole) * 100)).padStart(2, '0')}` : base;
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round2 = (v) => Math.round(v * 100) / 100;

export const isTyping = (e) => {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

// 剪映风格时间码 hh:mm:ss:ff
export function tc(sec, fps = 30) {
  const total = Math.max(0, Math.round(sec * fps));
  const f = total % fps;
  const s = Math.floor(total / fps);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(f)}`;
}
