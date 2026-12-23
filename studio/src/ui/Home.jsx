import {useEffect, useState} from 'react';
import {api, eventsUrl, openProject, projectName} from '../lib/api.js';

// 项目列表（没有 ?p= 时显示）
export const Home = () => {
  const [list, setList] = useState(null);
  const [styles, setStyles] = useState([]);
  const [name, setName] = useState('');
  const [videos, setVideos] = useState('');
  const [refs, setRefs] = useState('');
  const [audios, setAudios] = useState('');
  const [style, setStyle] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    api.global.get('projects').then(setList);
    api.global.get('styles').then((s) => {
      setStyles(s);
      if (s[0]) setStyle(s[0].id);
    });
  }, []);
  const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
  const create = async () => {
    const n = name.trim();
    if (!n) return setErr('先给项目起个名字');
    const r = await api.global.post('projects/create', {name: n, videos: lines(videos), audios: lines(audios), references: lines(refs), style: style || null});
    if (r.error) return setErr(r.error);
    openProject(n);
  };
  return (
    <div className="home">
      <div className="home-card">
        <h1>
          <span className="logo">✦</span> 剪辑工作台
          <a className="home-guide" href="/guide" target="_blank" rel="noreferrer">剪辑流程 ↗</a>
        </h1>
        <div className="home-new-form">
          <label>项目名称</label>
          <input className="home-input" placeholder="比如：十月第二期" value={name} onChange={(e) => setName(e.target.value)} />
          <label>原视频路径（每行一个，按顺序排到时间线；可以从访达把文件拖进来，或右键「拷贝为路径」）</label>
          <textarea
            rows={2}
            placeholder="~/Movies/十月第二期/原视频.mov"
            value={videos}
            onChange={(e) => setVideos(e.target.value)}
            onDrop={(e) => {
              // 浏览器拿不到本地绝对路径，拖进来时提示用户用「拷贝为路径」
              e.preventDefault();
              setErr('浏览器拿不到拖进来的文件路径：请在访达里选中文件，按 ⌥⌘C（拷贝为路径）再粘贴');
            }}
          />
          <label>外录音频路径（可选，每行一个；会自动和视频对齐并替换视频里的声音）</label>
          <textarea rows={1} placeholder="~/Movies/录音.wav" value={audios} onChange={(e) => setAudios(e.target.value)} />
          <label>参考视频路径（可选）</label>
          <textarea rows={1} placeholder="~/Movies/参考.mp4" value={refs} onChange={(e) => setRefs(e.target.value)} />
          <label>风格包</label>
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="">不用风格包</option>
          </select>
          {err && <div className="err">{err}</div>}
          <button className="primary" onClick={create}>新建项目</button>
          <div className="muted small">原视频不会被复制或移动，项目里只记路径。不填路径的话，会打开项目文件夹让你把视频放进去。</div>
        </div>
        <div className="home-list">
          {list === null && <div className="muted">加载中…</div>}
          {list?.length === 0 && <div className="muted">还没有项目</div>}
          {list?.map((p) => (
            <button key={p.name} className="home-item" onClick={() => openProject(p.name)}>
              <b>{p.name}</b>
              <span className="muted small">{p.ready ? '已初始化' : `待初始化 · ${p.videos} 个视频${p.audios ? ` · ${p.audios} 个音频` : ''}`}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// 项目还没初始化（只有视频文件，没有 project.json）
export const Setup = ({onReady}) => {
  const [info, setInfo] = useState(null);
  const [job, setJob] = useState(null);
  const refresh = () => api.get('info').then(setInfo);
  useEffect(() => {
    refresh();
    api.get('jobs').then((j) => j.init && setJob(j.init));
    const es = new EventSource(eventsUrl());
    es.addEventListener('job', (e) => {
      const j = JSON.parse(e.data);
      if (j.id !== 'init') return;
      setJob(j);
      if (j.status === 'done') onReady();
    });
    return () => es.close();
  }, []);
  const running = job?.status === 'running';
  return (
    <div className="home">
      <div className="home-card">
        <h1>{projectName}</h1>
        <ol className="steps">
          <li>
            原视频：新建时填的路径会自动加入；也可以直接把视频（和外录音频）放进项目文件夹
            <button className="ghost small" onClick={() => info && api.global.post('reveal', {file: info.dir})}>打开文件夹</button>
          </li>
          <li>参考视频（可选）放进文件夹里的「参考」子文件夹</li>
          <li>
            点击初始化：对齐外录音频、生成预览代理、缩略图、波形，并自动语音转写
            <span className="muted small">（当前检测到 {info?.videos ?? 0} 个视频</span>
            <button className="ghost small" onClick={refresh}>刷新</button>
            <span className="muted small">）</span>
          </li>
        </ol>
        <button className="primary block" disabled={running || !info?.videos} onClick={() => api.post('jobs/init')}>
          {running ? `${job.step || '处理中'}… ${Math.round(job.progress * 100)}%` : '初始化项目'}
        </button>
        {job?.status === 'error' && <pre className="err">{job.log.slice(-800)}</pre>}
        <a className="muted small back" href="/">← 所有项目</a>
      </div>
    </div>
  );
};
