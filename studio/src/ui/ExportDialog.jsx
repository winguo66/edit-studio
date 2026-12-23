import {useEffect, useState} from 'react';
import {api} from '../lib/api.js';
import {tc} from '../lib/util.js';

// 点「导出 MP4」/ ⌘E 先弹出这个面板：画面、声音参数、画面来源、上一次成片的实测参数，确认后才开始导出。
// 参数来自 scripts/export-settings.mjs（render.mjs 也按它导出），所以这里看到的就是导出出来的样子。
const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${Math.round(n / 1e6)} MB`);
const when = (ms) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 记住上次选的分辨率（每个浏览器自己记）
const savedRes = () => {
  try {
    return localStorage.getItem('exportRes');
  } catch {
    return null;
  }
};

export const ExportDialog = ({open, onClose, onStart, busy}) => {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(savedRes);
  useEffect(() => {
    if (!open) return;
    setErr('');
    api.get(`export-info${res ? `?res=${res}` : ''}`).then((r) => (r.error ? setErr(r.error) : (setInfo(r), setRes(r.res))), (e) => setErr(String(e)));
  }, [open, res]);
  useEffect(() => {
    if (!open) return;
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  const pick = (k) => {
    setRes(k);
    try {
      localStorage.setItem('exportRes', k);
    } catch {}
  };
  if (!open) return null;
  const rows = (list) =>
    list.map(([k, v]) => (
      <div className="xp-row" key={k}>
        <span className="xp-k">{k}</span>
        <span className="xp-v">{v}</span>
      </div>
    ));
  return (
    <div className="xp-backdrop" onPointerDown={onClose}>
      <div className="xp-dialog" onPointerDown={(e) => e.stopPropagation()}>
        <div className="xp-head">
          <b>导出参数</b>
          {info ? <span className="muted small">时长 {tc(info.duration, 30).slice(3, 8)}</span> : null}
        </div>
        {err ? <div className="xp-err">读取参数失败：{err}</div> : null}
        {!info && !err ? <div className="muted small xp-loading">读取中…</div> : null}
        {info ? (
          <>
            <div className="xp-sec">分辨率</div>
            <div className="xp-res">
              {info.resolutions.map((r) => (
                <button key={r.key} className={`xp-res-btn ${r.key === info.res ? 'on' : ''}`} onClick={() => pick(r.key)}>
                  <b>{r.label}</b>
                  <span>{r.size}</span>
                  <span className="muted">{r.note}</span>
                </button>
              ))}
            </div>
            <div className="xp-sec">画面</div>
            {rows(info.video)}
            <div className="xp-sec">声音</div>
            {rows(info.audio)}
            <div className="xp-sec">画面来源</div>
            {info.sources.map((s) => (
              <div className="xp-row" key={s.name}>
                <span className="xp-k" title={s.name}>
                  {s.name}
                </span>
                <span className="xp-v">
                  {s.spec}
                  <span className="muted small"> → {s.use}</span>
                </span>
              </div>
            ))}
            <div className="xp-sec">B roll 清晰度（素材多大 → 在这个分辨率里放大几倍）</div>
            {info.broll.map((b) => (
              <div className="xp-row" key={b.name}>
                <span className="xp-k" title={b.name}>
                  {b.name}
                </span>
                <span className="xp-v">
                  {b.spec} · {b.use}
                  <span className={b.up > 2.2 ? 'xp-warn' : b.up > 1.05 ? 'muted' : 'xp-ok'}>
                    {' '}
                    → {b.up > 1.05 ? `放大 ${b.up} 倍${b.up > 2.2 ? '，会明显比口播软' : '，略软'}` : '原生清晰'}
                  </span>
                </span>
              </div>
            ))}
            <div className="muted small xp-note">B roll 素材本身多清楚就是多清楚，导出分辨率再高也只是放大；文字、动效、口播画面才会随分辨率变清楚。</div>
            <div className="xp-sec">上一次导出的成片（实测）</div>
            {info.last ? (
              rows([
                ['时间', `${when(info.last.when)} · ${mb(info.last.size)} · ${tc(info.last.duration, 30).slice(3, 8)}`],
                ['画面', info.last.video ?? '—'],
                ['声音', info.last.audio ?? '—'],
              ])
            ) : (
              <div className="muted small xp-row">还没有导出过</div>
            )}
            <div className="xp-out muted small" title={info.output}>
              保存到：{info.output}
            </div>
          </>
        ) : null}
        <div className="xp-foot">
          <button className="ghost" onClick={onClose}>
            取消
          </button>
          <button className="primary" disabled={busy || !info} onClick={() => onStart(info.res)}>
            {busy ? '正在导出…' : `开始导出 ${info?.resolutions.find((r) => r.key === info.res)?.label ?? ''}`}
          </button>
        </div>
      </div>
    </div>
  );
};
