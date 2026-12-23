import {useEffect, useState} from 'react';
import {api, fileUrl, openProject, projectName} from '../lib/api.js';
import {Icon} from './Icon.jsx';
import {PhoneShare} from './PhoneShare.jsx';

// 项目切换：⌘ 点击在新标签页打开，可以同时开多个项目
const ProjectSwitcher = () => {
  const [list, setList] = useState([]);
  useEffect(() => {
    api.global.get('projects').then(setList);
  }, []);
  return (
    <select
      className="project-select"
      value={projectName}
      onFocus={() => api.global.get('projects').then(setList)}
      onChange={(e) => (e.target.value === '__home' ? (location.href = '/') : openProject(e.target.value))}
      title="切换项目（想同时开多个项目：在新标签页打开 http://localhost:5173）"
    >
      {list.map((p) => (
        <option key={p.name} value={p.name}>
          {p.name}
          {p.ready ? '' : '（待初始化）'}
        </option>
      ))}
      <option value="__home">＋ 新建 / 所有项目…</option>
    </select>
  );
};

// AI 动态：顶栏显示最新一条（正在做 = 转圈，做完 = ✓），点开看最近的记录，点某一条跳到改动的位置
const Activity = ({ctx}) => {
  const [open, setOpen] = useState(false);
  const list = ctx.activity ?? [];
  const last = list[list.length - 1];
  if (!last) return null;
  const ago = (t) => {
    const s = Math.round((Date.now() - new Date(t).getTime()) / 1000);
    return s < 60 ? '刚刚' : s < 3600 ? `${Math.floor(s / 60)} 分钟前` : `${Math.floor(s / 3600)} 小时前`;
  };
  const mark = (x) => (x.state === 'busy' ? <span className="act-spin" /> : x.state === 'done' ? <span className="act-ok">✓</span> : <span className="act-dot">•</span>);
  const jump = (x) => x.at != null && ctx.seek(x.at);
  return (
    <div className="activity">
      <button className={`chip act ${last.state}`} onClick={() => setOpen((o) => !o)} title="AI 正在做什么（点开看最近的记录）">
        {mark(last)}
        <span className="act-label">AI</span>
        <span className="act-text">{last.text}</span>
      </button>
      {open && (
        <div className="act-pop" onMouseLeave={() => setOpen(false)}>
          {[...list].reverse().map((x) => (
            <div key={x.id} className={`act-row ${x.at != null ? 'link' : ''}`} onClick={() => jump(x)} title={x.at != null ? '点一下跳到这个位置' : ''}>
              {mark(x)}
              <span className="act-row-text">{x.text}</span>
              {x.at != null && <span className="act-at">▶ {Math.floor(x.at / 60)}:{String(Math.floor(x.at % 60)).padStart(2, '0')}</span>}
              <span className="act-time">{ago(x.time)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 导出进度条：顶栏底边一条线 + 按钮上的「导出中 68% · 渲染 · 剩 2:10」。剩余时间按渲染阶段的速度估（打包阶段还没有进度，先不估）
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const ExportProgress = ({render}) => {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!render || render.status !== 'running') return null;
  const elapsed = (Date.now() - (render.startedAt ?? Date.now())) / 1000;
  const p = render.progress ?? 0;
  const eta = p > 0.02 ? (elapsed / p) * (1 - p) : null;
  return (
    <>
      <div className="export-line" style={{width: `${Math.round(p * 100)}%`}} />
      <span className="export-eta muted small">
        {render.step || '准备'} · 已用 {fmt(elapsed)}
        {eta !== null ? ` · 剩 ${fmt(eta)}` : ''}
      </span>
    </>
  );
};

export const TopBar = ({ctx, connected}) => {
  const {project, store, jobs} = ctx;
  const [hasScript, setHasScript] = useState(false);
  useEffect(() => {
    api.get('info').then((i) => setHasScript(!!i.hasScript));
  }, []);
  const render = jobs.render;
  const busy = render?.status === 'running';
  return (
    <header className="topbar">
      <div className="brand">
        <a className="logo" href="/" title="所有项目">✦</a>
        <a className="ghost small btn-link" href="/guide" target="_blank" rel="noreferrer" title="口播剪辑流程">流程</a>
        {hasScript && (
          <a className="ghost small btn-link" href={fileUrl('文稿.html')} target="_blank" rel="noreferrer" title="这个项目的文稿">
            文稿
          </a>
        )}
        <ProjectSwitcher />
        <input
          className="title-input"
          value={project.meta.name}
          title="成片名称（导出文件名）"
          onChange={(e) => store.update((p) => (p.meta.name = e.target.value))}
        />
      </div>
      <div className="topbar-mid">
        <span className={`dot ${connected ? 'ok' : 'off'}`} title={connected ? '已与 project.json 实时同步' : '同步断开'} />
        <span className="muted">{store.saveState === 'saving' ? '保存中…' : '已保存'}</span>
        <button className="ghost" onClick={store.undo} title="撤销 ⌘Z">↶</button>
        <button className="ghost" onClick={store.redo} title="重做 ⌘⇧Z">↷</button>
        {ctx.rate !== 1 && <span className="chip">{ctx.rate}×</span>}
        <Activity ctx={ctx} />
        {ctx.hasPending && (
          <button className="chip pending" onClick={ctx.applyPending} title="你在播放，AI 的修改先不打扰你；暂停后自动应用，点这里立即应用">
            AI 有更新 · 暂停后自动应用
          </button>
        )}
        {/* 顶栏正中：工作台名字 + 「自制」标记 */}
        <span className="maker" title="剪辑工作台">
          <span className="maker-name">剪辑工作台</span>
          <span className="maker-tag">自制</span>
        </span>
      </div>
      <div className="topbar-right">
        <PhoneShare />
        <button
          className={`ghost layout-toggle ${ctx.vertical ? 'on' : ''}`}
          onClick={ctx.toggleLayout}
          title={ctx.vertical ? '切换到横屏布局（播放器在中间）' : '切换到竖屏布局（播放器占左边一整列，适合剪竖屏视频）'}
        >
          <Icon name={ctx.vertical ? 'layoutV' : 'layoutH'} size={18} />
          <span>{ctx.vertical ? '竖屏布局' : '横屏布局'}</span>
        </button>
        {render?.warnings?.length > 0 && (
          <span className="job-msg warn" title={render.warnings.join('\n')}>
            ⚠ {render.warnings.length} 段素材没找到原视频，用了 1080p 代理（悬停看是哪些）
          </span>
        )}
        {render && render.status !== 'running' && (
          <span className={`job-msg ${render.status}`}>
            {render.status === 'done' ? (
              <a onClick={() => api.global.post('reveal', {file: render.output})} title="在访达中显示成片">✓ 已导出 · 打开</a>
            ) : (
              <span title={render.log}>导出失败（悬停看日志）</span>
            )}
          </span>
        )}
        <ExportProgress render={render} />
        <button className="primary" disabled={busy} onClick={ctx.ops.exportVideo} title={busy && render.step ? render.step : '导出 ⌘E（画面用原视频）'}>
          {busy ? `导出中 ${Math.round(render.progress * 100)}%${render.res ? ` · ${render.res}` : ''}` : '导出 MP4'}
        </button>
      </div>
    </header>
  );
};
