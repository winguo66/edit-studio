import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player} from '@remotion/player';
import {Main} from './remotion/Main.jsx';
import {projectDuration} from './remotion/timeline.js';
import './phone.css';

const name = new URLSearchParams(location.search).get('p');
const base = `/api/p/${encodeURIComponent(name)}`;
// 已有独立人声音轨的口播画面，手机加载无声画面，避免重复解码素材内的音轨。
const phoneProject = (data) => {
  const next = {...data, assets: {...data.assets}};
  for (const id of new Set(data.clips.filter((c) => c.voice).map((c) => c.asset))) {
    const asset = data.assets[id];
    if (asset && /\.(mp4|mov|m4v|webm)$/i.test(asset.preview ?? asset.proxy ?? '')) next.assets[id] = {...asset, preview: `@phone-video/${encodeURIComponent(id)}.mp4?picture=1`};
  }
  return next;
};
// 流畅版：电脑渲好的整条 MP4（phone-share.mjs 的 cut），手机系统播放器直接放，不卡；渲好之前可以先看实时预览
const CutPlayer = ({cut, onLive}) => {
  const video = useRef(null);
  const [src, setSrc] = useState(cut.url);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!cut.url || cut.url === src) return;
    const v = video.current;
    if (v && !v.paused) { setWaiting(true); return; }
    swap();
  }, [cut.url]);
  const swap = () => {
    const v = video.current; const t = v?.currentTime ?? 0;
    setSrc(cut.url); setWaiting(false);
    requestAnimationFrame(() => { if (video.current) { video.current.currentTime = t; } });
  };
  return <>
    {waiting && <button className="phone-update" onClick={swap}>新版已生成 · 点此换成新版（从当前位置继续）</button>}
    {!cut.current && !waiting && <div className="phone-note">电脑有新修改，正在生成新版 {Math.round((cut.progress ?? 0) * 100)}% · 先看上一版</div>}
    <section className="phone-stage"><video ref={video} src={src} controls playsInline preload="auto" style={{width: '100%', display: 'block', aspectRatio: '9/16', background: '#000'}} onEnded={() => waiting && swap()} /></section>
    <nav className="phone-actions"><button onClick={() => { const v = video.current; if (v) v.currentTime = Math.max(0, v.currentTime - 10); }}>退后 10 秒</button><button onClick={onLive}>实时预览</button><button onClick={() => { const v = video.current; if (v) v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); }}>前进 10 秒</button></nav>
  </>;
};
const PhoneWatch = () => {
  const [cut, setCut] = useState(null);
  const [mode, setMode] = useState('cut');
  const [project, setProject] = useState(null);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState(null);
  const player = useRef(null);
  const current = useRef(null);
  const savedFrame = useRef(0);
  const pendingRef = useRef(null);
  const accept = (next) => {
    if (player.current?.isPlaying()) { pendingRef.current = {...pendingRef.current, ...next}; setPending(pendingRef.current); return; }
    apply(next);
  };
  const apply = (next) => {
    savedFrame.current = player.current?.getCurrentFrame() ?? 0;
    if (next.project) { current.current = next.project; setProject(phoneProject(next.project)); }
    if (next.revision !== undefined) setRevision(next.revision);
    pendingRef.current = null; setPending(null); setUpdated(new Date());
  };
  const load = async () => {
    const response = await fetch(`${base}/project`, {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || '当前项目暂时无法读取。');
    accept({project: data, revision: Date.now()});
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
    const source = new EventSource(`${base}/events`);
    source.onopen = () => { setConnected(true); setError(''); load().catch((e) => setError(e.message)); };
    source.onerror = () => setConnected(false);
    source.addEventListener('project', (event) => { try { accept({project: JSON.parse(event.data)}); } catch {} });
    source.addEventListener('media', () => accept({revision: Date.now()}));
    return () => source.close();
  }, []);
  useEffect(() => {
    let stop = false;
    const poll = async () => {
      try { const r = await fetch(`${base}/phone-cut`, {cache: 'no-store'}); const d = await r.json(); if (!stop && !d.error) setCut(d); } catch {}
      if (!stop) setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; };
  }, []);
  useEffect(() => {
    if (!project) return;
    const frame = Math.min(savedFrame.current, Math.round(projectDuration(project) * project.meta.fps) - 1);
    const id = requestAnimationFrame(() => player.current?.seekTo(Math.max(0, frame)));
    return () => cancelAnimationFrame(id);
  }, [project, revision]);
  const inputProps = useMemo(() => ({project, mediaBase: `/files/${encodeURIComponent(name)}/@v${revision}`}), [project, revision]);
  const update = () => { player.current?.pause(); pending ? apply(pending) : load().catch((e) => setError(e.message)); };
  const jump = (seconds) => {
    if (!project) return;
    const total = Math.round(projectDuration(project) * project.meta.fps);
    player.current?.seekTo(Math.max(0, Math.min(total - 1, player.current.getCurrentFrame() + seconds * project.meta.fps)));
  };
  return <main className="phone-watch">
    <header className="phone-head"><span className="phone-brand">剪辑工作台</span><span className={`phone-status ${connected ? 'online' : ''}`}>{connected ? '已连接电脑' : '正在连接…'}</span></header>
    <h1>{project?.meta.name ?? name ?? '手机观看'}</h1>
    <p className="phone-description">{mode === 'cut' && cut?.ready ? '流畅版 · 电脑渲好的整条视频，点播放就能看完。' : '直接观看当前剪辑，画面与声音一起试听。'}</p>
    {error && <div className="phone-error">{error}<button onClick={() => location.reload()}>重新连接</button></div>}
    {mode === 'cut' && cut?.ready ? <CutPlayer cut={cut} onLive={() => setMode('live')} /> : <>
    {mode === 'cut' && <div className="phone-note">{cut?.status === 'error' ? `流畅版生成失败：${cut.error}` : cut?.status === 'waiting' ? '电脑正在导出，导完就生成流畅版…' : `正在生成流畅版 ${Math.round((cut?.progress ?? 0) * 100)}%（约几分钟），好了自动切换。下面先放实时预览，可能会卡。`}</div>}
    {mode === 'live' && cut?.ready && <button className="phone-update" onClick={() => setMode('cut')}>切回流畅版</button>}
    {pending && <button className="phone-update" onClick={update}>电脑有新修改 · 点此载入新版</button>}
    <section className="phone-stage">{project ? <Player ref={player} component={Main} inputProps={inputProps} durationInFrames={Math.max(1, Math.round(projectDuration(project) * project.meta.fps))} fps={project.meta.fps} compositionWidth={project.meta.width} compositionHeight={project.meta.height} controls showVolumeControls style={{width: '100%', aspectRatio: `${project.meta.width}/${project.meta.height}`}} acknowledgeRemotionLicense errorFallback={({error: e}) => <div className="phone-error">画面暂时无法播放：{e.message}<button onClick={() => location.reload()}>重新载入</button></div>} /> : <div className="phone-loading">正在准备预览…</div>}</section>
    <nav className="phone-actions"><button onClick={() => jump(-10)} disabled={!project}>退后 10 秒</button><button onClick={update}>载入最新版</button><button onClick={() => jump(10)} disabled={!project}>前进 10 秒</button></nav>
    </>}
    <footer><p>点画面上的播放键开始观看。</p><p>{updated ? `本次载入 ${updated.toLocaleTimeString('zh-CN', {hour12: false})} · ` : ''}电脑保存后会自动收到更新，播放中先保留当前版本。</p><p>请保持电脑运行，并与手机连接同一个 Wi-Fi。</p></footer>
  </main>;
};
createRoot(document.getElementById('root')).render(<PhoneWatch />);
