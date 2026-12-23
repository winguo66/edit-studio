// 分镜预览：node scripts/storyboard.mjs <项目> [组号…]
// 读 script.json 的 groups（按语义分组的句子 + 计划的动效 / B roll），每组渲染一张粗略的预览图 → storyboard/<组号>.jpg
// 不剪辑：直接用原始素材的时间轴（成片时间 = 素材时间），所以预览图里的画面、字幕就是那几句话当时的样子
import {renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
import {STUDIO, bundleFor, readProject, resolveProject} from './lib.mjs';
import {STYLES} from '../styles-dir.mjs';

const dir = resolveProject(process.argv[2]);
const only = process.argv.slice(3);
const project = readProject(dir);
const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));
const pack = project.style ?? 'gold';
const STYLE_DIR = path.join(STYLES, pack);
const kept = script.sentences.filter((s) => s.status === 'keep');
const byId = new Map(script.sentences.map((s) => [s.id, s]));
const line = (id) => byId.get(id);

// 风格库预设（可带变体）→ {type, params, duration}
function resolvePreset(name, variant) {
  // 先在本项目的风格包里找，找不到再到别的风格包借（比如心理类视频借 Tech 的人名条 / 名词解释条）
  let file = path.join(STYLE_DIR, name, 'preset.json');
  if (!fs.existsSync(file)) file = fs.readdirSync(STYLES).map((d) => path.join(STYLES, d, name, 'preset.json')).find((x) => fs.existsSync(x)) ?? file;
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  const v = variant ? p.variants?.find((x) => x.name === variant) : null;
  if (variant && !v) throw new Error(`风格库里没有「${name} · ${variant}」`);
  return {type: p.type, params: structuredClone(v?.params ?? p.params ?? {}), duration: v?.duration ?? p.duration ?? 3};
}

// 每种效果出现后多久「完整可见」，预览图就截在那一刻
const settle = (o) => {
  const p = o.params;
  if (o.type === 'titleCard') return 1.0;
  if (o.type === 'medallions') return Math.max(...String(p.delays ?? '0').split(',').map(Number)) + 0.7;
  if (o.type === 'flankTitle') return Math.max(p.leftCapDelay ?? 0, p.midCapDelay ?? 0, p.rightCapDelay ?? 0) + 0.3;
  if (o.type === 'filmBurn') return null; // 转场会盖满画面，预览图里不截它
  return 0.8;
};


// 纯音频文稿：按行的 pic 映射拼出和音频时间轴等长的画面轨（行与行之间的空隙用前一段画面接着走）
function clipsFromPics() {
  const clips = [];
  let t = 0;
  const vo = (a, b) => ({voice: {asset: script.asset, in: a, out: b}});
  for (const s of kept) {
    if (s.insert) {
      if (s.start > t + 0.001) clips.push({id: `g${clips.length}`, asset: 'v1', in: 0, out: s.start - t, volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0, ...vo(t, s.start)});
      clips.push({id: `i${s.id}`, asset: s.insert.asset, in: s.insert.in, out: s.insert.out, volume: s.insert.volume ?? 1, scale: 1, zoomTo: 1, x: 0, y: 0, ...(s.insert.fit ? {fit: s.insert.fit} : {}), ...(s.insert.cam ? {cam: s.insert.cam} : {})});
      t = s.start + (s.insert.out - s.insert.in);
      continue;
    }
    const pic = s.pic ?? {asset: 'v1', in: 0};
    if (s.start > t + 0.001) {
      const gap = s.start - t;
      clips.push({id: `g${clips.length}`, asset: pic.asset, in: Math.max(0, pic.in - gap), out: Math.max(0, pic.in - gap) + gap, volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0, ...vo(t, s.start)});
    }
    clips.push({id: `c${s.id}`, asset: pic.asset, in: pic.in, out: pic.in + (s.end - s.start), volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0, ...vo(s.start, s.end)});
    t = s.end;
  }
  return clips;
}

const groups = (script.groups ?? []).filter((g) => !only.length || only.includes(g.id));
const outDir = path.join(dir, 'storyboard');
fs.mkdirSync(outDir, {recursive: true});
const serveUrl = await bundleFor(dir);
const asset = project.assets[script.asset];
const fps = project.meta.fps;

for (const g of groups) {
  const gStart = line(g.lines[0]).start;
  const gEnd = line(g.lines[1] ?? g.lines[0]).end;
  const overlays = (g.layers ?? []).map((l, i) => {
    const base = l.preset ? resolvePreset(l.preset, l.variant) : {type: l.type, params: {}, duration: 3};
    // 和 build-edit 一样：startOffset = 从这一句开头往后几秒再出现；没写死时长的都撑到这组结束（文字动效在成片里也是到镜头结束才收）
    const start = (l.line ? line(l.line).start : gStart) + (l.startOffset ?? 0);
    const whole = ['broll', 'placeholder', 'avatar', 'screenFocus', 'backdrop'].includes(base.type); // 盖住整组
    return {
      id: `L${i}`,
      type: base.type,
      start,
      duration: l.duration ?? Math.max(whole ? 0 : base.duration, (l.toLine ? line(l.toLine).end : gEnd) - start + 0.3),
      track: whole ? (base.type === 'avatar' ? 5 : 0) : 3 + i,
      params: {...base.params, ...(l.params ?? {})},
    };
  });
  // 截图时刻：所有文字动效都完整出现之后；没有动效就取组的中间
  const times = overlays.map((o) => (settle(o) === null ? null : o.start + settle(o))).filter((t) => t !== null);
  let at = g.at ?? (times.length ? Math.max(...times) : (gStart + gEnd) / 2);
  at = Math.min(Math.max(at, gStart), gEnd + 0.2);

  const p = structuredClone(project);
  // 文稿素材是纯音频（人声重录 / 单独录的口播，画面另配，见行.pic）：画面按每一行的 pic 取，声音从音频素材取（clip.voice），成片时间仍 = 音频时间
  p.clips = asset.kind === 'audio' ? clipsFromPics() : [{id: 'c', asset: script.asset, in: 0, out: asset.duration, volume: 1, scale: 1, zoomTo: 1, x: 0, y: 0, ...(script.cam ? {cam: script.cam} : {})}];
  p.overlays = overlays;
  p.subtitles.items = kept.map((s) => ({id: s.id, start: s.start, end: s.end + 0.2, text: s.text.replace(/[，。：、]/g, ' ').trim()}));
  const inputProps = {project: p};
  const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
  await renderStill({composition, serveUrl, inputProps, frame: Math.round(at * fps), output: path.join(outDir, `${g.id}.jpg`), imageFormat: 'jpeg', jpegQuality: 82, scale: 0.4});
  console.log(`${g.id} ${g.title} @ ${at.toFixed(1)}s`);
}
console.log('done');
