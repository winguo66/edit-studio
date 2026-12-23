import {useEffect, useRef, useState} from 'react';
import {api, fileUrl, projectName} from '../lib/api.js';
import {subtitlesFromTranscripts} from '../lib/subtitles.js';
import {playhead, usePlayhead} from '../lib/playhead.js';
import {fmt, round2, tc, uid} from '../lib/util.js';
import {EFFECTS} from '../remotion/effects/index.js';
import {clipSchema, gradeSchema, subtitleStyleSchema} from '../remotion/schemas.js';
import {layoutClips} from '../remotion/timeline.js';
import {ParamField, ParamGroups} from './ParamField.jsx';

import {Icon} from './Icon.jsx';

// 左侧：素材库（像剪映的 素材 / 文本 / 特效 / 字幕）
const LEFT_TABS = [
  ['assets', '素材', 'media'],
  ['effects', '动效', 'fx'],
  ['subtitles', '字幕', 'text'],
  ['reference', '参考', 'ref'],
];

export const LeftPanel = ({ctx}) => {
  const {leftTab, setLeftTab} = ctx;
  const Panel = {assets: AssetsPanel, effects: EffectsPanel, subtitles: SubtitlesPanel, reference: ReferencePanel}[leftTab];
  return (
    <aside className="side left-side">
      <nav className="icon-tabs">
        {LEFT_TABS.map(([k, l, icon]) => (
          <button key={k} className={leftTab === k ? 'on' : ''} onClick={() => setLeftTab(k)}>
            <Icon name={icon} size={20} />
            <span>{l}</span>
          </button>
        ))}
      </nav>
      <div className="panel">
        <Panel ctx={ctx} />
      </div>
    </aside>
  );
};

// 右侧：选中元素的属性 / 反馈
export const RightPanel = ({ctx}) => {
  const {rightTab, setRightTab, feedback} = ctx;
  const open = feedback.filter((f) => f.status !== 'done').length;
  return (
    <aside className="side right-side">
      <nav className="tabs">
        <button className={rightTab === 'props' ? 'on' : ''} onClick={() => setRightTab('props')}>
          属性
        </button>
        <button className={rightTab === 'feedback' ? 'on' : ''} onClick={() => setRightTab('feedback')}>
          反馈给 AI{open > 0 && <span className="badge">{open}</span>}
        </button>
      </nav>
      <div className="panel">{rightTab === 'props' ? <PropsPanel ctx={ctx} /> : <FeedbackPanel ctx={ctx} />}</div>
    </aside>
  );
};

// ---------------- 属性 ----------------
const timeFields = [
  {key: 'start', label: '开始', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's', group: '时间'},
  {key: 'duration', label: '时长', type: 'number', min: 0.1, max: 600, step: 0.01, unit: 's', group: '时间'},
  {key: 'track', label: '轨道', type: 'number', min: 0, max: 9, step: 1, group: '时间'},
];

function PropsPanel({ctx}) {
  const {project, store, ops, seek} = ctx;
  // 选中的元素被撤销/删除后，回到项目设置
  const exists = (sel) =>
    sel &&
    (sel.kind === 'multi' ||
      sel.kind === 'lane' ||
      (sel.kind === 'music' && !!project.music) ||
      (sel.kind === 'musicCue' && !!project.musicCues?.some((x) => x.id === sel.id)) ||
      (sel.kind === 'audioClip' && !!project.audioClips?.some((x) => x.id === sel.id)) ||
      (sel.kind === 'overlay' ? project.overlays : sel.kind === 'clip' ? project.clips : sel.kind === 'sfx' ? project.sfx ?? [] : project.subtitles.items).some((x) => x.id === sel.id));
  const selection = exists(ctx.selection) ? ctx.selection : null;
  if (selection?.kind === 'lane') return <LanePanel ctx={ctx} id={selection.id} />;
  if (selection?.kind === 'multi') {
    const n = (k) => selection.items.filter((x) => x.kind === k).length;
    const parts = [['overlay', '个动效'], ['subtitle', '条字幕'], ['clip', '个片段']].filter(([k]) => n(k)).map(([k, u]) => `${n(k)} ${u}`);
    return (
      <>
        <PanelHead title={`已选 ${selection.items.length} 个元素`} sub={parts.join(' · ')}>
          <button className="ghost small danger" onClick={() => ops.remove()}>全部删除</button>
        </PanelHead>
        <div className="empty">⌫ 删除 · 拖动其中任意一个可整体移动 · ⇧/⌘ 点击加选或取消 · Esc 取消选择</div>
      </>
    );
  }
  // 音频（分离出来的 / 音乐）属性面板：只留剪映「基础」那三项——音量（dB）、淡入时长、淡出时长。
  // 位置、长度、从第几秒开始都在时间线上直接拖
  if (selection?.kind === 'audioClip' || selection?.kind === 'musicCue') {
    const isMusic = selection.kind === 'musicCue';
    const list = (p) => (isMusic ? p.musicCues : p.audioClips);
    const m = list(project).find((x) => x.id === selection.id);
    const name = m.name ?? m.label ?? m.src.split('/').pop().replace(/\.[^.]+$/, '');
    const set = (fn) => store.update((p) => fn(list(p).find((x) => x.id === m.id)));
    const defVol = isMusic ? 0.15 : 1;
    const vol = m.volume ?? defVol;
    const dB = vol <= 0.01 ? -40 : Math.round(20 * Math.log10(vol) * 10) / 10;
    const schema = [
      {key: 'dB', label: '音量', type: 'number', min: -40, max: 0, step: 0.1, unit: 'dB', group: '基础'},
      {key: 'fadeIn', label: '淡入时长', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '基础'},
      {key: 'fadeOut', label: '淡出时长', type: 'number', min: 0, max: 10, step: 0.1, unit: 's', group: '基础'},
    ];
    return (
      <>
        <PanelHead title={`♪ ${name}`} sub={`${fmt(m.at)} – ${fmt(m.at + (isMusic ? m.dur : m.out - m.in))}`}>
          <button className="ghost small" title="恢复默认（音量、淡入淡出）" onClick={() => set((t) => { t.volume = defVol; t.fadeIn = isMusic ? 1 : 0; t.fadeOut = isMusic ? 1.5 : 0; })}>↺</button>
        </PanelHead>
        <ParamGroups
          schema={schema}
          values={{dB, fadeIn: m.fadeIn ?? (isMusic ? 1 : 0), fadeOut: m.fadeOut ?? (isMusic ? 1.5 : 0)}}
          onChange={(k, v) =>
            set((t) => {
              if (k === 'dB') t.volume = v <= -40 ? 0 : Math.round(Math.pow(10, v / 20) * 1000) / 1000;
              else t[k] = round2(v);
            })
          }
        />
      </>
    );
  }
  if (selection?.kind === 'overlay') {
    const o = project.overlays.find((x) => x.id === selection.id);
    if (!o) return <Empty />;
    const fx = EFFECTS[o.type];
    // 工作台还没加载到这个动效（比如代码刚更新、页面没刷新）：给提示，别让整页白屏
    if (!fx) return <div className="empty">不认识的动效类型「{o.type}」，刷新一下页面试试</div>;
    const values = {...fx.defaults, ...o.params};
    const set = (fn) => store.update((p) => fn(p.overlays.find((x) => x.id === o.id)));
    return (
      <>
        <PanelHead title={o.preset ? `${o.preset}` : fx.label} sub={`${o.preset ? fx.label + ' · ' : ''}${fmt(o.start)} – ${fmt(o.start + o.duration)}`}>
          <button className="ghost small" onClick={() => seek(o.start)}>跳到</button>
          <button className="ghost small" onClick={() => ops.split()} title="⌘B">分割</button>
          <button className="ghost small" onClick={() => set((t) => (t.hidden = !t.hidden))}>{o.hidden ? '显示' : '隐藏'}</button>
          <button className="ghost small" onClick={ops.duplicate}>复制</button>
          <button className="ghost small danger" onClick={() => ops.remove()}>删除</button>
        </PanelHead>
        <SavePreset ctx={ctx} overlay={o} />
        <ParamGroups schema={timeFields} values={o} onChange={(k, v) => set((t) => (t[k] = round2(v)))} />
        <ParamGroups schema={fx.schema} values={values} onChange={(k, v) => set((t) => (t.params[k] = v))} />
        <button className="ghost small block" onClick={() => set((t) => (t.params = structuredClone(fx.defaults)))}>
          恢复默认参数
        </button>
      </>
    );
  }
  if (selection?.kind === 'clip') {
    const i = project.clips.findIndex((x) => x.id === selection.id);
    const c = project.clips[i];
    if (!c) return <Empty />;
    const set = (fn) => store.update((p) => fn(p.clips.find((x) => x.id === c.id)));
    const moveBy = (d) =>
      store.update((p) => {
        const j = i + d;
        if (j < 0 || j >= p.clips.length) return;
        [p.clips[i], p.clips[j]] = [p.clips[j], p.clips[i]];
      });
    return (
      <>
        <PanelHead title={`片段 · ${project.assets[c.asset].name}`} sub={`源 ${fmt(c.in)} – ${fmt(c.out)}`}>
          <button className="ghost small" onClick={() => moveBy(-1)}>前移</button>
          <button className="ghost small" onClick={() => moveBy(1)}>后移</button>
          <button className="ghost small" onClick={() => ops.split()} title="⌘B">分割</button>
          <button className="ghost small danger" onClick={() => ops.remove()}>删除</button>
        </PanelHead>
        <div className="group">
          <div className="group-head"><span>切点微调（每次挪动都能 ⌘Z 撤销）</span></div>
          {[
            ['in', '入点（开头）'],
            ['out', '出点（结尾）'],
          ].map(([k, label]) => (
            <div className="nudge" key={k}>
              <span className="muted small">{label}</span>
              {[-5, -1, 1, 5].map((n) => (
                <button
                  key={n}
                  className="ghost small"
                  title={`${n > 0 ? '往后' : '往前'} ${Math.abs(n)} 帧`}
                  onClick={() => set((t) => (t[k] = round2(Math.max(0, t[k] + n / ctx.fps))))}
                >
                  {n > 0 ? `+${n}` : n}
                </button>
              ))}
            </div>
          ))}
          <div className="nudge">
            <button className="ghost small" onClick={() => ops.playAround(layoutClips(project).find((x) => x.id === c.id).start, '试听开头的切点')}>▶ 试听开头切点</button>
            <button
              className="ghost small"
              onClick={() => {
                const x = layoutClips(project).find((y) => y.id === c.id);
                ops.playAround(x.start + x.duration, '试听结尾的切点');
              }}
            >
              ▶ 试听结尾切点
            </button>
          </div>
          <div className="muted small">单位：帧（1 帧 ≈ 0.033 秒）。入点往前 = 开头多留一点；出点往后 = 结尾多留一点。</div>
        </div>
        <ParamGroups schema={clipSchema} values={c} onChange={(k, v) => set((t) => (t[k] = v))} />
      </>
    );
  }
  if (selection?.kind === 'subtitle') {
    const s = project.subtitles.items.find((x) => x.id === selection.id);
    if (!s) return <Empty />;
    const set = (fn) => store.update((p) => fn(p.subtitles.items.find((x) => x.id === s.id)));
    return (
      <>
        <PanelHead title="字幕" sub={`${fmt(s.start)} – ${fmt(s.end)}`}>
          <button className="ghost small" onClick={() => ops.split()} title="⌘B">分割</button>
          <button className="ghost small danger" onClick={() => ops.remove()}>删除</button>
        </PanelHead>
        <div className="group">
          <ParamField f={{label: '文字', type: 'textarea'}} value={s.text} onChange={(v) => set((t) => (t.text = v))} />
          <ParamField f={{label: '开始', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's'}} value={s.start} onChange={(v) => set((t) => (t.start = v))} />
          <ParamField f={{label: '结束', type: 'number', min: 0, max: 3600, step: 0.01, unit: 's'}} value={s.end} onChange={(v) => set((t) => (t.end = v))} />
        </div>
        <div className="muted small hint">以下样式对全部字幕生效</div>
        <ParamGroups schema={subtitleStyleSchema} values={project.subtitles.style} onChange={(k, v) => store.update((p) => (p.subtitles.style[k] = v))} />
      </>
    );
  }
  // 未选中：项目设置
  return (
    <>
      <PanelHead title="项目参数" sub={`${project.meta.width}×${project.meta.height} · ${project.meta.fps}fps · 未选中元素时显示`} />
      <ParamGroups schema={gradeSchema} values={project.grade} onChange={(k, v) => store.update((p) => (p.grade[k] = v))} />
      <div className="group">
        <div className="group-head"><span>快捷键</span></div>
        <div className="keys">
          {SHORTCUTS.map(([keys, label]) => (
            <div key={label} className="key-row">
              <span>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// 与剪映 / Final Cut Pro 保持一致
const SHORTCUTS = [
  [['空格'], '播放 / 暂停'],
  [['J', 'K', 'L'], '倒放 / 停止 / 播放（连按加速）'],
  [['←', '→'], '上一帧 / 下一帧'],
  [['⇧←', '⇧→'], '后退 / 前进 10 帧'],
  [['↑', '↓'], '上一个 / 下一个剪辑点'],
  [['⇧↑', '⇧↓'], '切点巡检：跳到上 / 下一个切点，播放前后各 1.5 秒'],
  [['⌘B'], '分割选中的片段 / 动效 / 字幕'],
  [['⇧⌘B'], '分割播放头下的所有元素'],
  [['Q', 'W'], '删除播放头左侧 / 右侧（剪映）'],
  [['⌥[', '⌥]'], '同上（Final Cut）'],
  [['⌫'], '删除选中'],
  [['V'], '显示 / 隐藏选中的动效、字幕（Final Cut）'],
  [['拖空白处'], '框选多个（⇧ / ⌘ 拖 = 加选）'],
  [['⇧点击', '⌘点击'], '加选 / 取消选中'],
  [['⌘A'], '全选动效和字幕'],
  [['⌘C', '⌘X', '⌘V'], '复制 / 剪切 / 粘贴到播放头'],
  [['⌘D'], '复制一份到后面'],
  [['⌘Z', '⌘⇧Z'], '撤销 / 重做'],
  [['⌘=', '⌘-'], '放大 / 缩小时间线'],
  [['⇧Z'], '时间线适应窗口'],
  [['N'], '吸附开关'],
  [['S'], '预览轴开关（鼠标悬停预览）'],
  [['⌘E'], '导出'],
  [['F'], '在当前位置写反馈'],
  [['Esc'], '取消选中'],
];

const Empty = () => <div className="empty">选中的元素已不存在</div>;
const PanelHead = ({title, sub, children}) => (
  <div className="panel-head">
    <div>
      <div className="panel-title">{title}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
    {children && <div className="panel-actions">{children}</div>}
  </div>
);


// ---------------- 整条轨的音量 ----------------
// 点时间线左边的轨道名选中一条轨：主视频（project.voiceGain）/ 某条人声轨（voiceTracks[].gain）/ 音效（sfxGain）/ 背景音乐（musicGain）
// 增益存成倍数，面板上按 dB 调（0 dB = 不动），预览和导出同一套
const dbOf = (g) => (g > 0 ? 20 * Math.log10(g) : -60);
const gainOf = (db) => Math.pow(10, db / 20);
function LanePanel({ctx, id}) {
  const {project, store} = ctx;
  const voice = id.startsWith('voice:') ? project.voiceTracks?.find((t) => t.id === id.slice(6)) : null;
  const info =
    id === 'main'
      ? {name: '主视频 · 口播', get: (p) => p.voiceGain ?? 1, set: (p, g) => (p.voiceGain = g), what: `${project.clips.length} 个片段`}
      : id === 'sfx'
        ? {name: '音效', get: (p) => p.sfxGain ?? 1, set: (p, g) => (p.sfxGain = g), what: `${(project.sfx ?? []).length} 个音效`}
        : id === 'music'
          ? {name: '♪', get: (p) => p.musicGain ?? 1, set: (p, g) => (p.musicGain = g), what: `${(project.musicCues ?? []).length + (project.music ? 1 : 0)} 段音乐`}
          : voice
            ? {name: `人声轨 · ${voice.label}`, get: (p) => p.voiceTracks.find((t) => t.id === voice.id)?.gain ?? 1, set: (p, g) => (p.voiceTracks.find((t) => t.id === voice.id).gain = g), what: '这条轨上所有片段'}
            : null;
  if (!info) return <Empty />;
  const db = dbOf(info.get(project));
  const setDb = (v) => store.update((p) => info.set(p, Math.abs(v) < 0.01 ? 1 : gainOf(v)));
  return (
    <>
      <PanelHead title={info.name} sub={`整条轨 · ${info.what} · 一起调`}>
        <button className="ghost small" onClick={() => setDb(0)}>归零</button>
      </PanelHead>
      <div className="lane-gain">
        <div className="lane-gain-row">
          <span className="muted small">音量</span>
          <input type="range" min={-24} max={12} step={0.5} value={db} onChange={(e) => setDb(Number(e.target.value))} />
          <input type="number" min={-24} max={12} step={0.5} value={Math.round(db * 10) / 10} onChange={(e) => setDb(Number(e.target.value))} />
          <span className="muted small">dB</span>
        </div>
        <div className="muted small">乘在这条轨每个片段自己的音量上；0 dB = 不动，−6 dB 约减半，+6 dB 约翻倍。⌘Z 可撤销。</div>
      </div>
    </>
  );
}

// ---------------- 动效 ----------------
// 把当前动效存成风格库里有名字的预设，之后直接点名就能用
function SavePreset({ctx, overlay}) {
  const {styles, project, toast, reloadStyles, store} = ctx;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(overlay.preset ?? '');
  const [desc, setDesc] = useState('');
  const [pack, setPack] = useState(project.style ?? styles[0]?.id ?? '__new');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  if (!open)
    return (
      <button className="ghost small block" onClick={() => setOpen(true)}>
        ★ 存为预设（存进风格库，以后点名就能用）
      </button>
    );
  const save = async () => {
    const id = pack === '__new' ? newId.trim() : pack;
    if (!name.trim() || !/^[\w-]+$/.test(id)) return toast('需要预设名，新风格包要填英文 id');
    const preset = {name: name.trim(), type: overlay.type, duration: overlay.duration, desc: desc.trim(), params: overlay.params, at: overlay.start};
    const r = await api.global.post('styles/preset', {pack: id, preset, packName: newName.trim(), project: projectName});
    if (r.error) return toast(r.error);
    store.update((p) => (p.overlays.find((x) => x.id === overlay.id).preset = name.trim()));
    reloadStyles();
    toast(`已存为预设「${name.trim()}」，正在后台生成预览`);
    setOpen(false);
  };
  return (
    <div className="save-preset">
      <div className="field"><label>预设名</label><input type="text" value={name} placeholder="比如：两侧巨字" onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label>说明</label><input type="text" value={desc} placeholder="一句话描述（可选）" onChange={(e) => setDesc(e.target.value)} /></div>
      <div className="field">
        <label>风格包</label>
        <select value={pack} onChange={(e) => setPack(e.target.value)}>
          {styles.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
          <option value="__new">＋ 新风格包…</option>
        </select>
      </div>
      {pack === '__new' && (
        <>
          <div className="field"><label>英文 id</label><input type="text" value={newId} placeholder="比如 cinematic" onChange={(e) => setNewId(e.target.value)} /></div>
          <div className="field"><label>中文名</label><input type="text" value={newName} placeholder="比如 电影感风格" onChange={(e) => setNewName(e.target.value)} /></div>
        </>
      )}
      <div className="row-btns">
        <button className="primary small" onClick={save}>保存</button>
        <button className="ghost small" onClick={() => setOpen(false)}>取消</button>
      </div>
    </div>
  );
}

function EffectsPanel({ctx}) {
  const {project, ops, select, selection, fps, styles, store, toast} = ctx;
  const time = usePlayhead((s) => Math.round(s.frame / fps * 10) / 10); // 标题里的时间，0.1 秒刷新一次就够
  const list = [...project.overlays].sort((a, b) => a.start - b.start);
  return (
    <>
      <PanelHead title="风格库" sub={`点击预设添加到播放头 ${tc(time, fps)}`}>
      </PanelHead>
      {styles.length === 0 && <div className="empty">还没有风格包</div>}
      {styles.map((st) => (
        <div className="group" key={st.id}>
          <div className="group-head">
            <span>{st.name}</span>
            {st.subtitleStyle && (
              <button
                className="ghost small"
                title="把这个风格的字幕样式用到当前项目"
                onClick={(e) => {
                  e.stopPropagation();
                  store.update((p) => {
                    p.subtitles.style = structuredClone(st.subtitleStyle);
                    p.style = st.id;
                  });
                  toast(`已套用「${st.name}」字幕样式`);
                }}
              >
                套用字幕样式
              </button>
            )}
          </div>
          <div className="preset-grid">
            {st.presets.filter((pr) => pr.type !== 'subtitles').map((pr) => (
              <div key={pr.name} className="preset-card" title={`${pr.desc ?? ''}\n什么时候用：${pr.when ?? ''}`}>
                <div className="preset-main" onClick={() => ops.addEffect(pr.type, pr.variants?.[0] ? {...pr, ...pr.variants[0], name: `${pr.name}·${pr.variants[0].name}`} : pr)}>
                  {pr.thumb ? <span className="preset-thumb" style={{backgroundImage: `url(/style-files/${st.id}/${pr.thumb.split('/').map(encodeURIComponent).join('/')})`}} /> : <span className="preset-thumb empty-thumb">{EFFECTS[pr.type]?.label}</span>}
                  <b>{pr.name}</b>
                  <span className="muted small">{pr.ref ? `参考 ${pr.ref} · ` : ''}{EFFECTS[pr.type]?.label}</span>
                </div>
                {pr.variants?.length > 1 && (
                  <div className="variant-chips">
                    {pr.variants.map((v) => (
                      <button key={v.name} className="chip-btn" title={v.desc} onClick={() => ops.addEffect(pr.type, {...pr, ...v, name: `${pr.name}·${v.name}`})}>
                        {v.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="group">
        <div className="group-head"><span>基础动效</span></div>
        <div className="fx-grid">
          {Object.entries(EFFECTS).map(([k, fx]) => (
            <button key={k} className="fx-card" onClick={() => ops.addEffect(k)}>
              <b>{fx.label}</b>
              <span className="muted small">{fx.desc}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="group">
        <div className="group-head"><span>已添加（{list.length}）</span></div>
        {list.length === 0 && <div className="empty">还没有动效</div>}
        {list.map((o) => (
          <div
            key={o.id}
            className={`row ${selection?.id === o.id ? 'sel' : ''}`}
            onClick={() => {
              select({kind: 'overlay', id: o.id});
              ctx.seek(o.start + 0.5);
            }}
          >
            <span className="mono">{fmt(o.start)}</span>
            <span className="row-text">{o.preset || EFFECTS[o.type]?.label} · {o.params.title || o.params.text || o.params.items || (o.params.left ?? '') + (o.params.right ?? '')}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------------- 字幕 ----------------
function SubtitlesPanel({ctx}) {
  const {project, store, transcripts, jobs, getTime, seek, select, selection, toast, fps} = ctx;
  const curId = usePlayhead((s) => project.subtitles.items.find((x) => s.frame / fps >= x.start && s.frame / fps < x.end)?.id ?? null);
  const subs = project.subtitles;
  const used = [...new Set(project.clips.map((c) => c.asset))];
  const missing = used.filter((a) => !transcripts[a]);
  const listRef = useRef(null);
  const generate = () => {
    if (subs.items.length && !confirm('会覆盖现有字幕，继续？')) return;
    const items = subtitlesFromTranscripts(project, transcripts);
    store.update((p) => (p.subtitles.items = items));
    toast(`已生成 ${items.length} 条字幕`);
  };
  return (
    <>
      <PanelHead title="字幕" sub={`${subs.items.length} 条`}>
        <label className="switch" title="显示字幕">
          <input type="checkbox" checked={subs.enabled !== false} onChange={(e) => store.update((p) => (p.subtitles.enabled = e.target.checked))} />
          <span />
        </label>
      </PanelHead>
      <div className="group">
        {missing.map((a) => {
          const job = jobs[`transcribe:${a}`];
          return (
            <button key={a} className="ghost small block" disabled={job?.status === 'running'} onClick={() => api.post('jobs/transcribe', {asset: a})}>
              {job?.status === 'running' ? `转写「${project.assets[a].name}」中 ${Math.round(job.progress * 100)}%` : `转写「${project.assets[a].name}」语音`}
            </button>
          );
        })}
        <button className="primary block" disabled={used.length === missing.length} onClick={generate}>
          按当前剪辑从语音生成字幕
        </button>
      </div>
      <ParamGroups schema={subtitleStyleSchema} values={subs.style} onChange={(k, v) => store.update((p) => (p.subtitles.style[k] = v))} />
      <div className="group" ref={listRef}>
        <div className="group-head"><span>字幕列表</span></div>
        {subs.items.map((s) => {
          const cur = s.id === curId;
          return (
            <div key={s.id} className={`sub-row ${cur ? 'cur' : ''} ${selection?.id === s.id ? 'sel' : ''}`}>
              <span
                className="mono link"
                onClick={() => {
                  seek(s.start);
                  select({kind: 'subtitle', id: s.id});
                }}
              >
                {fmt(s.start)}
              </span>
              <input
                value={s.text}
                onChange={(e) => store.update((p) => (p.subtitles.items.find((x) => x.id === s.id).text = e.target.value))}
              />
            </div>
          );
        })}
        <button
          className="ghost small block"
          onClick={() => {
            const id = uid('s');
            store.update((p) => {
              const time = getTime();
              p.subtitles.items.push({id, start: round2(time), end: round2(time + 2), text: '新字幕'});
              p.subtitles.items.sort((a, b) => a.start - b.start);
            });
            select({kind: 'subtitle', id});
          }}
        >
          + 在播放头添加字幕
        </button>
      </div>
    </>
  );
}

// ---------------- 素材 ----------------
// 素材库：顶上「导入」+ 搜索；卡片 = 缩略图 + 右上时长 + 左上「已添加」+ 下面一行文件名。
// 视频 / 图片 / 音频文件拖进这个面板 = 导入素材库；把卡片拖到时间线：视频 / 图片 → 主视频，音频 → 音频轨
const ASSET_MIME = 'application/x-studio-asset';
function AssetsPanel({ctx}) {
  const {project, ops} = ctx;
  const pick = useRef(null);
  const [over, setOver] = useState(false);
  const [q, setQ] = useState('');
  const used = new Set([
    ...project.clips.map((c) => c.asset),
    ...project.overlays.filter((o) => o.type === 'broll').map((o) => o.params?.asset),
    ...(project.audioClips ?? []).map((a) => Object.keys(project.assets).find((k) => project.assets[k].proxy === a.src || project.assets[k].voice === a.src)),
    ...project.clips.map((c) => c.voice?.asset),
  ]);
  const thumb = (id, a) => {
    if (a.image) return fileUrl(a.image);
    if (a.kind === 'audio') return null;
    const t = Math.min(1, (a.duration ?? 2) * 0.3).toFixed(2);
    return fileUrl(`@poster/${id}/${t}.jpg`);
  };
  const entries = Object.entries(project.assets).filter(([, a]) => a.kind !== 'reference' && (!q || (a.name ?? '').toLowerCase().includes(q.toLowerCase())));
  const music = [...new Map((project.musicCues ?? []).map((m) => [m.src, m])).values()].filter((m) => !q || (m.name ?? '').includes(q));
  const onDrop = (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    ops.importFiles(e.dataTransfer.files);
  };
  return (
    <div
      className={`media-lib ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((it) => it.kind === 'file')) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
      }}
      onDrop={onDrop}
    >
      <div className="media-bar">
        <button className="media-import" onClick={() => pick.current?.click()} title="导入视频 / 图片 / 音频（也可以直接把文件拖进来）">
          <span className="plus">＋</span>导入
        </button>
        <input className="media-search" placeholder="搜索文件名" value={q} onChange={(e) => setQ(e.target.value)} />
        <input ref={pick} type="file" multiple hidden accept="video/*,audio/*,image/*,.aif,.aiff,.mkv" onChange={(e) => { ops.importFiles(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="media-head">全部</div>
      <div className="asset-grid">
        {entries.map(([id, a]) => {
          const src = thumb(id, a);
          return (
            <div
              key={id}
              className="asset-cell"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(ASSET_MIME, id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onDoubleClick={() => ops.dropAsset(id, a.kind === 'audio' ? ctx.getTime() : 1e9)}
              title={`${a.name}\n拖到时间线上使用（双击 = 加到末尾）`}
            >
              <div className={`asset-card ${a.kind}`}>
                {src ? <img src={src} alt="" loading="lazy" draggable={false} /> : <div className="asset-wave" style={{backgroundImage: `url(${fileUrl(`@wave/${a.voice ?? a.proxy}.png`)})`}} />}
                {used.has(id) ? <span className="asset-badge">已添加</span> : a.kind === 'audio' ? <span className="asset-badge">♪</span> : null}
                {!a.image ? <span className="asset-time">{fmt(a.duration, false)}</span> : null}
              </div>
              <div className="asset-name">{a.name}</div>
            </div>
          );
        })}
        {music.map((m) => (
          <div key={m.src} className="asset-cell" title={`♪ ${m.name ?? m.src.split('/').pop()}`} onClick={() => ctx.select({kind: 'musicCue', id: m.id})}>
            <div className="asset-card audio">
              <div className="asset-wave" style={{backgroundImage: `url(${fileUrl(`@wave/${m.src}.png`)})`}} />
              <span className="asset-badge">已添加</span>
              {m.fileDur ? <span className="asset-time">{fmt(m.fileDur, false)}</span> : null}
            </div>
            <div className="asset-name">{m.name ?? m.src.split('/').pop()}</div>
          </div>
        ))}
      </div>
      {over ? <div className="media-drop-hint">松手导入到素材库</div> : null}
    </div>
  );
}

// ---------------- 反馈 ----------------
// 语音输入：用浏览器自带的语音识别（Chrome / Edge / Safari），说完一句就接在输入框末尾，说话中的部分先灰字显示
const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

function FeedbackPanel({ctx}) {
  const {feedback, setFeedback, getTime, seek, selection, project, draft, setDraft, fps} = ctx;
  const target = selectionLabel(project, selection);
  const time = usePlayhead((s) => Math.round(s.frame / fps * 10) / 10); // 只用来显示
  const curSubId = usePlayhead((s) => project.subtitles.items.find((x) => s.frame / fps >= x.start && s.frame / fps < x.end)?.id ?? null);
  const images = draft.images ?? [];
  // ⌘V 粘贴截图 / 把图片拖进输入框：先存到项目的 feedback/ 文件夹，提交时一起记进这条反馈
  const addImages = async (files) => {
    const imgs = [...files].filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return false;
    for (const f of imgs) {
      const r = await api.upload(f);
      if (r.path) setDraft((d) => ({...d, images: [...(d.images ?? []), r.path]}));
      else ctx.toast(r.error ?? '图片上传失败');
    }
    return true;
  };
  const recRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  useEffect(() => () => recRef.current?.abort(), []);
  const toggleVoice = () => {
    if (!SpeechRec) return ctx.toast('这个浏览器不支持语音识别：换 Chrome 打开，或者在输入框里按两下 Fn 用 macOS 听写');
    if (recRef.current) return recRef.current.stop();
    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let done = '';
      let mid = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) done += e.results[i][0].transcript;
        else mid += e.results[i][0].transcript;
      }
      if (done) setDraft((d) => ({...d, text: d.text + done}));
      setInterim(mid);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') ctx.toast('麦克风没有授权：点地址栏左边的图标，允许使用麦克风');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') ctx.toast(`语音识别出错：${e.error}`);
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      setInterim('');
    };
    rec.start();
    recRef.current = rec;
    setListening(true);
  };
  const submit = () => {
    recRef.current?.stop();
    if (!draft.text.trim() && !images.length) return;
    const time = getTime();
    setFeedback((list) => [
      ...list,
      {
        id: uid('f'),
        time: round2(time),
        // 对应文稿的哪一句：当前时间的字幕 id 形如 L14_0，前缀就是文稿句子 id
        line: (project.subtitles.items.find((s) => time >= s.start && time < s.end) ?? [...project.subtitles.items].reverse().find((s) => s.start <= time))?.id?.split('_')[0] ?? null,
        target: selection ? {...selection, label: target} : null,
        refTime: draft.refTime,
        text: draft.text.trim(),
        ...(images.length ? {images} : {}),
        status: 'open',
        createdAt: new Date().toISOString(),
      },
    ]);
    setDraft({text: '', refTime: null, images: []});
  };
  const sorted = [...feedback].sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.time - b.time);
  return (
    <>
      <PanelHead title="反馈给 AI" sub="写在当前播放位置，AI 会读取 feedback.json 逐条处理" />
      <div className="fb-compose">
        <div className="chips">
          <span className="chip">@ {fmt(time)}</span>
          {(() => {
            const sub = project.subtitles.items.find((s) => s.id === curSubId);
            return sub ? <span className="chip">文稿：{sub.text}</span> : null;
          })()}
          {target && <span className="chip">关联：{target}</span>}
          {draft.refTime != null && (
            <span className="chip ref" onClick={() => setDraft({...draft, refTime: null})} title="点击移除">
              参考 {fmt(draft.refTime, false)} ×
            </span>
          )}
        </div>
        <textarea
          rows={3}
          placeholder="比如：这里字幕太大了 / 这个标题换成从下往上 / 像参考视频这一段那样…（⌘V 可以粘贴截图，⌘↵ 提交）"
          value={draft.text}
          onChange={(e) => setDraft({...draft, text: e.target.value})}
          onPaste={(e) => {
            if ([...e.clipboardData.files].some((f) => f.type.startsWith('image/'))) {
              e.preventDefault();
              addImages(e.clipboardData.files);
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if ([...e.dataTransfer.files].some((f) => f.type.startsWith('image/'))) {
              e.preventDefault();
              addImages(e.dataTransfer.files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
        {images.length > 0 && (
          <div className="fb-images">
            {images.map((src) => (
              <span key={src} className="fb-thumb">
                <img src={fileUrl(src)} alt="" />
                <button title="移除" onClick={() => setDraft((d) => ({...d, images: d.images.filter((x) => x !== src)}))}>×</button>
              </span>
            ))}
          </div>
        )}
        {interim && <div className="fb-interim">{interim}</div>}
        <div className="fb-actions">
          <button className={`fb-mic ${listening ? 'on' : ''}`} onClick={toggleVoice} title={listening ? '再点一下停止' : '语音输入：点一下开始说话，再点一下停止'}>
            <Icon name="mic" size={15} />
            {listening ? '正在听…' : '语音'}
          </button>
          <button className="primary block" onClick={submit}>提交反馈</button>
        </div>
      </div>
      {sorted.map((f) => (
        <div key={f.id} className={`fb-item ${f.status}`}>
          <div className="fb-meta">
            <span className="mono link" onClick={() => seek(f.time)}>{fmt(f.time)}</span>
            {f.target?.label && <span className="chip">{f.target.label}</span>}
            {f.refTime != null && <span className="chip ref">参考 {fmt(f.refTime, false)}</span>}
            <span className="spacer" />
            <button
              className="ghost small"
              onClick={() => setFeedback((l) => l.map((x) => (x.id === f.id ? {...x, status: x.status === 'done' ? 'open' : 'done'} : x)))}
            >
              {f.status === 'done' ? '重新打开' : '标为已解决'}
            </button>
            <button className="ghost small danger" onClick={() => setFeedback((l) => l.filter((x) => x.id !== f.id))}>×</button>
          </div>
          <div className="fb-text">{f.text}</div>
          {f.images?.length > 0 && (
            <div className="fb-images">
              {f.images.map((src) => (
                <a key={src} className="fb-thumb" href={fileUrl(src)} target="_blank" rel="noreferrer" title="点击看大图">
                  <img src={fileUrl(src)} alt="" />
                </a>
              ))}
            </div>
          )}
          {f.reply && <div className="fb-reply">AI：{f.reply}</div>}
        </div>
      ))}
    </>
  );
}

function selectionLabel(project, sel) {
  if (!sel) return null;
  if (sel.kind === 'multi') return `${sel.items.length} 个元素`;
  if (sel.kind === 'lane') return `轨道「${sel.id === 'main' ? '主视频' : sel.id === 'sfx' ? '音效' : sel.id === 'music' ? '♪' : project.voiceTracks?.find((t) => t.id === sel.id.slice(6))?.label ?? sel.id}」`;
  if (sel.kind === 'overlay') {
    const o = project.overlays.find((x) => x.id === sel.id);
    return o && `${EFFECTS[o.type]?.label}「${o.params.text || o.params.title || o.params.items || ''}」`;
  }
  if (sel.kind === 'clip') {
    const c = project.clips.find((x) => x.id === sel.id);
    return c && `片段 ${project.assets[c.asset].name}`;
  }
  if (sel.kind === 'sfx') {
    const x = (project.sfx ?? []).find((y) => y.id === sel.id);
    return x && `音效「${x.name}」`;
  }
  if (sel.kind === 'audioClip') {
    const m = project.audioClips?.find((x) => x.id === sel.id);
    return m && `音频「${m.label ?? ''}」`;
  }
  if (sel.kind === 'musicCue') {
    const m = project.musicCues?.find((x) => x.id === sel.id);
    return m && `♪「${m.name ?? m.src.split('/').pop()}」`;
  }
  if (sel.kind === 'music') return project.music && `♪「${(project.music.source ?? project.music.src).split('/').pop()}」`;
  const s = project.subtitles.items.find((x) => x.id === sel.id);
  return s && `字幕「${s.text}」`;
}

// ---------------- 参考 ----------------
function ReferencePanel({ctx}) {
  const {project, draft, setDraft, setRightTab} = ctx;
  const ref = Object.values(project.assets).find((a) => a.kind === 'reference');
  const videoRef = useRef(null);
  if (!ref) return <div className="empty">还没有参考视频</div>;
  return (
    <>
      <PanelHead title={ref.name} sub="看到想要的效果，暂停后点下面按钮引用到反馈" />
      <video ref={videoRef} className="ref-video" src={fileUrl(ref.proxy)} controls preload="metadata" />
      <button
        className="primary block"
        onClick={() => {
          setDraft({...draft, refTime: Math.round(videoRef.current.currentTime * 10) / 10});
          setRightTab('feedback');
        }}
      >
        引用当前画面到反馈
      </button>
    </>
  );
}
