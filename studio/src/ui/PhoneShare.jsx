import {useEffect, useState} from 'react';
import {api} from '../lib/api.js';

export const PhoneShare = () => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);
  const show = async () => {
    setOpen(true); setError(''); setCopied(false); setData(null); setSelected(0);
    try { const value = await api.post('phone-share'); if (value.error) throw new Error(value.error); setData(value); }
    catch (e) { setError(e.message || '手机观看暂时无法开启。'); }
  };
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  const link = data?.links[selected];
  const copy = async () => { try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setError('请长按下面的观看地址复制。'); } };
  return <>
    <button className="ghost phone-share-button" onClick={show} title="手机扫码，直接观看当前项目"><span aria-hidden="true">▦</span> 手机观看</button>
    {open && <div className="phone-share-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="phone-share-title" className="phone-share-dialog"><button className="phone-share-close ghost" onClick={() => setOpen(false)} aria-label="关闭手机观看">×</button><p className="phone-share-eyebrow">手机观看</p><h2 id="phone-share-title">扫码，随时看当前剪辑</h2><p className="phone-share-hint">手机与电脑连接同一个 Wi-Fi，用相机扫码。</p>{!data && !error && <p className="phone-share-loading">正在准备二维码…</p>}{link && <><div className="phone-share-qr"><img src={link.qr} alt="当前项目手机观看二维码" /></div><p className="phone-share-project">{data.project}</p>{data.links.length > 1 && <label className="phone-share-network">电脑网络地址<select value={selected} onChange={(e) => { setSelected(Number(e.target.value)); setCopied(false); }}>{data.links.map((x, i) => <option key={x.address} value={i}>{x.address}</option>)}</select></label>}<div className="phone-share-link"><input readOnly value={link.url} aria-label="手机观看地址" onFocus={(e) => e.target.select()} /><button className="primary" onClick={copy}>{copied ? '已复制' : '复制地址'}</button></div><p className="phone-share-note">直接预览画面与声音，无需导出。<br />电脑保存后，手机会收到新版提示。</p><a className="phone-share-open" href={link.url} target="_blank" rel="noreferrer">打开观看页面 ↗</a></>}{error && <div className="phone-share-error">{error}<button className="ghost" onClick={show}>重试</button></div>}<p className="phone-share-bottom">保持电脑运行；重启工作台后重新扫码。</p></section></div>}
  </>;
};
