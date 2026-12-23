// 按文稿生成剪辑：node scripts/build-edit.mjs <项目> [--note "这次改了什么"]
//
// 文稿（script.json，界面是 文稿.html）是唯一的源头，project.json 是从它生成的。
// 每次生成分三步：
//   1. 回收：把用户在工作台里手动做的修改（切点微调、动效挪动 / 改参数 / 删除 / 新增、字幕改字、片段缩放）
//      和上一次生成的结果（.build.json）比对，记回文稿：
//        行.pad {in, out}        这一行开头 / 结尾多留（正数）或少留（负数）的秒数
//        行.clipStyle            这一行起头的片段的缩放 / 位置 / 音量
//        fxOverrides[动效id]     {dStart, dDur, params, hidden, track, deleted}
//        extraFx[]               工作台里新加的动效，锚定在某一行上，跟着内容走
//        subOverrides[字幕id]    改过的字幕文字（null = 删掉这条）
//   2. 生成：按文稿切片段（逐字时间 + 余量 + 停顿压缩 + 跳剪交替推镜），出字幕、动效、B roll、转场，再套上上面的覆盖
//   3. 保存：写 project.json、.build.json（下次比对用）、文稿.html，在文稿的修改记录里加一条
import {execFileSync, spawnSync as spawnSyncCP} from 'node:child_process';
const require_child = () => ({spawnSync: spawnSyncCP});
import fs from 'node:fs';
import path from 'node:path';
import {STUDIO, readProject, resolveProject} from './lib.mjs';
import {STYLES} from '../styles-dir.mjs';

const args = process.argv.slice(2);
const ni = args.indexOf('--note');
const note = ni >= 0 ? args.splice(ni, 2)[1] : '';
const dir = resolveProject(args[0]);
const PROJECT = path.join(dir, 'project.json');
const SCRIPT = path.join(dir, 'script.json');
const SNAP = path.join(dir, '.build.json');
const project = readProject(dir);
const script = JSON.parse(fs.readFileSync(SCRIPT, 'utf8'));
const tr = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts', `${script.asset}.json`), 'utf8'));
const STYLE_DIR = path.join(STYLES, project.style ?? 'gold');
const r2 = (x) => Math.round(x * 1000) / 1000;
// 切点一律对齐到帧（1/fps 秒）：片段的声音入出点、时长都是整帧，混音（audio-mix）和预览（Main.jsx 的 trimBefore）按帧取整时才和剪辑表完全一致，
// 不然接缝处会差 1 帧——33 ms 的跳音或空洞，听着像电音 / 重音
const FPS = project.meta?.fps ?? 30;
const snap = (t) => Math.round(Math.round(t * FPS) / FPS * 1e4) / 1e4;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const PAD_IN = 0.06;
const PAD_OUT = 0.14;
const MAX_PAUSE_DEFAULT = 0.5; // 句内 / 句间超过这么长的停顿剪掉（压到前后余量约 0.2 秒）；文稿里可以用 maxPause 改
const ZOOM = 1.08;
const CAM_ZOOM = 1; // 录屏画面基本是静止的，跳剪看不出来；交替推镜反而会一跳一跳，所以不推（镜头移动交给 cam）
const W = tr.words;
// 片段 [a, b] 用得到的镜头关键帧：a 之前最后一个（决定起始位置，还在移动中的也带上）+ 区间内的
const camFor = (cam, a, b) => {
  const sorted = [...cam].sort((x, y) => x.t - y.t);
  const before = sorted.filter((k) => k.t <= a);
  const firstUsed = Math.max(0, before.length - 2);
  return sorted.filter((k, i) => (i >= firstUsed && k.t <= a) || (k.t > a && k.t < b));
};
const idxOf = new Map(W.map((w, i) => [`${w.start}|${w.end}`, i]));
// 口播素材的静音段（ffmpeg silencedetect，缓存在 media/<id>.silence.json）：句子里超过 SIL_MAX 秒的空白压到前后各留 SIL_KEEP 秒
const SIL_MAX = 1.0; // 句内超过这么长的停顿才压
const SIL_KEEP = 0.15; // 压成前后各 0.15 = 0.3 秒
// 口播素材每 20ms 一格的「有没有声音」（> -45dB），缓存在 media/<id>.voiced.json；切点按它吸附到真正出声 / 收声的地方
// 量人声 / 停顿前先把整条抬到 -18 LUFS：用固定增益（先量 integrated loudness 再 volume），不能用单遍 loudnorm——那是动态压缩，会把句间的房间底噪抬起来当成人声
const normGain = new Map();
function normAf(file) {
  if (!normGain.has(file)) {
    const r = spawnSyncCP('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${file}" -vn -af ebur128 -f null - 2>&1 | grep -E "^\\s+I:" | tail -1`], {encoding: 'utf8'});
    const I = Number((r.stdout.match(/-?[\d.]+/) || [-18])[0]);
    normGain.set(file, `volume=${(-18 - I).toFixed(1)}dB`);
  }
  return normGain.get(file);
}
function voicedFor(assetId) {
  const a = project.assets[assetId];
  const cache = path.join(dir, `media/${assetId}.voiced.json`);
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  // 先归一到 -18 LUFS 再量
  const r = spawnSyncCP('ffmpeg', ['-v', 'error', '-i', path.join(dir, a.proxy), '-vn', '-af', normAf(path.join(dir, a.proxy)), '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], {maxBuffer: 1 << 30});
  const buf = r.stdout;
  // 声音轨可能不是从 0 秒开始（外录音频对齐后往后挪了），raw 输出是从第一个采样开始的，前面补上这段
  const st = Number(spawnSyncCP('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', path.join(dir, a.proxy)], {encoding: 'utf8'}).stdout.trim()) || 0;
  const lead = Math.round(st / 0.02);
  const hop = 320; // 20ms
  const n = Math.floor(buf.length / 2 / hop);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < hop; j++) {
      const v = buf.readInt16LE((i * hop + j) * 2) / 32768;
      sum += v * v;
    }
    out[i] = 10 * Math.log10(sum / hop + 1e-12) > -40 ? 1 : 0; // 说话约 -18 LUFS，低 22 dB 以下算静音（呼吸、房间底噪不算人声）
  }
  const all = [...new Array(lead).fill(0), ...out];
  fs.writeFileSync(cache, JSON.stringify(all));
  return all;
}
function detectSilences(assetId) {
  const a = project.assets[assetId];
  const cache = path.join(dir, `media/${assetId}.silence2.json`); // d=0.2：0.2 秒以上的停顿都记下来（行.maxPause 要能压 0.3 秒的卡壳），换了参数就换缓存名
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  const {spawnSync} = require_child();
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', path.join(dir, a.proxy), '-vn', '-af', `${normAf(path.join(dir, a.proxy))},silencedetect=noise=-38dB:d=0.2`, '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 26});
  const out = [];
  let st = null;
  for (const m of r.stderr.matchAll(/silence_(start|end): ([0-9.]+)/g)) {
    if (m[1] === 'start') st = Number(m[2]);
    else if (st !== null) (out.push([st, Number(m[2])]), (st = null));
  }
  fs.writeFileSync(cache, JSON.stringify(out));
  return out;
}

// ---------- 字幕断行工具 ----------
const MAXC = 15; // 一行最多约 15 个汉字宽
const tokens = (s) => s.match(/[A-Za-z0-9][A-Za-z0-9.+\-]*|\s+|./g) ?? [];
const width = (s) => tokens(s).reduce((w, t) => w + (/^[A-Za-z0-9]/.test(t) ? t.length * 0.55 : /^\s+$/.test(t) ? 0.3 : 1), 0);
const splitEven = (p) => {
  const n = Math.ceil(width(p) / MAXC);
  if (n <= 1) return [p];
  const target = width(p) / n;
  const out = [];
  let cur = '';
  for (const t of tokens(p)) {
    if (cur && width(cur) + width(t) / 2 > target && out.length < n - 1) {
      out.push(cur.trim());
      cur = '';
    }
    cur += t;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
// s.sub 里用 / 手动标的断点优先（按语义断），其次标点，再不行才按宽度均分；相邻的很短分句合并
const chunk = (text) => {
  const parts = text.replace(/[。！？]/g, '，').split(/[，、：；/]/).map((x) => x.trim()).filter(Boolean);
  const merged = [];
  for (const p of parts) {
    const last = merged[merged.length - 1];
    if (last && width(last) + width(p) + 1 <= MAXC && width(last) < 6) merged[merged.length - 1] = `${last} ${p}`;
    else merged.push(p);
  }
  return merged.flatMap(splitEven);
};

function resolvePreset(name, variant) {
  // 先在本项目的风格包里找，找不到再到别的风格包借（比如心理类视频借 Tech 的人名条 / 名词解释条）
  let file = path.join(STYLE_DIR, name, 'preset.json');
  if (!fs.existsSync(file)) file = fs.readdirSync(STYLES).map((d) => path.join(STYLES, d, name, 'preset.json')).find((x) => fs.existsSync(x)) ?? file;
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  const v = variant ? p.variants?.find((x) => x.name === variant) : null;
  if (variant && !v) throw new Error(`风格库里没有「${name} · ${variant}」`);
  return {type: p.type, params: structuredClone(v?.params ?? p.params ?? {}), duration: v?.duration ?? p.duration ?? 3, name: variant ? `${name}·${variant}` : name};
}

// ================= 生成：文稿 → 片段 / 字幕 / 动效 =================
function build(sc) {
  const kept = sc.sentences.filter((s) => s.status === 'keep').sort((a, b) => a.start - b.start);
  const MAX_PAUSE = sc.maxPause ?? MAX_PAUSE_DEFAULT;
  const byId = new Map(kept.map((s) => [s.id, s]));
  const drop = sc.dropWords ?? {};

  // 1. 保留的词 → 连续的片段
  const keepIdx = [];
  for (const s of kept) {
    // 插入句（s.insert = {asset, in, out, volume, fit, segs}）：播另一段素材，画面和声音都换成它
    if (s.insert) {
      keepIdx.push({insert: s});
      continue;
    }
    const dropList = [...(drop[s.id] ?? [])];
    for (const w of s.words) {
      const i = idxOf.get(`${w.s}|${w.e}`);
      if (i === undefined) throw new Error(`逐字时间对不上：${s.id} ${w.t}`);
      const k = dropList.indexOf(w.t.trim());
      if (k >= 0) {
        dropList.splice(k, 1);
        continue;
      }
      keepIdx.push({i, line: s.id});
    }
  }
  const runs = [];
  for (const k of keepIdx) {
    if (k.insert) {
      runs.push({insert: k.insert});
      continue;
    }
    const last = runs[runs.length - 1]?.insert ? null : runs[runs.length - 1];
    const prev = last && last.idx[last.idx.length - 1];
    const lineBreak = last && last.lines[last.lines.length - 1] !== k.line;
    // 行和行之间如果有人工调过余量，就在这里断开，各自单独切
    const prevLine = last && byId.get(last.lines[last.lines.length - 1]);
    // 这一行自己定了镜头（clipStyle，比如「拉近」时单独推近）也断开，好让它单独成一段
    // 句与句之间一律断开（每个句尾都要保证 MIN_GAP 气口；声音连着的两句画面照样连着，见下面 picIn 的连续规则）
    // 行.join：这一行和下一行是同一句话里逗号隔开的分句：不切，录音里的自然气口照留（最多 JOIN_PAUSE 秒）；
    // 句号断开的句子才切开、留 0.1 秒
    const joined = lineBreak && prevLine.join;
    // 一遍过录音（script.verbatim）：句与句之间不切开，整段声音是一个片段；
    // 只有人工 pad / 留白 / 单独定镜头的地方才分段
    const padded = lineBreak && !joined && (prevLine.pad?.out || prevLine.gapAfter || byId.get(k.line).pad?.in || byId.get(k.line).clipStyle || (sc.minGap !== false && !sc.verbatim));
    // 行.maxPause：这一句里超过这么长的停顿就剪掉
    // script.verbatim：用户自己剪好的「一遍过」录音，一刀不动（句内停顿也不压）
    const pauseLimit = sc.verbatim ? Infinity : Math.min(byId.get(k.line).maxPause ?? Infinity, joined ? (sc.joinPause ?? 1.2) : MAX_PAUSE);
    // 逗号连着的两个分句之间转写漏了一两个字（「哎今天」听成「矮件」没对上）：声音连着（空隙 ≤0.5 秒）就照样并成一段，
    // 不然会在这里切开再补 0.1 秒气口，听着像两条不同的录音拼的
    const skipOk = joined && W[k.i].start - W[prev].end <= 0.5;
    if (last && !padded && (k.i === prev + 1 || skipOk) && W[k.i].start - W[prev].end <= pauseLimit) {
      last.idx.push(k.i);
      if (lineBreak) last.lines.push(k.line);
    } else runs.push({idx: [k.i], lines: [k.line]});
  }
  const clips = [];
  let zoomOn = false;
  let carryLineIn = null; // 开头被人工剪掉、整段落在剪掉范围里的片段跳过时，「这一行从这里开始」交给下一段
  let prevOutT = 0; // 上一段口播的切出点（素材时间），下一段不能切在它前面
  const VOICED = sc.noSnap || sc.verbatim ? null : voicedFor(sc.asset);
  runs.forEach((r, n) => {
    if (r.insert) {
      const ins = r.insert.insert;
      clips.push({id: `c${String(n + 1).padStart(3, '0')}`, asset: ins.asset, in: snap(ins.in), out: snap(ins.out), volume: ins.volume ?? 1, scale: ins.scale ?? 1, zoomTo: ins.zoomTo ?? ins.scale ?? 1, x: ins.x ?? 0, y: ins.y ?? (ins.fit === 'blurFill' ? -5 : 0), ...(ins.fit ? {fit: ins.fit} : {}), ...(ins.cam ? {cam: ins.cam} : {}), _insert: r.insert.id, _lineIn: null, _lineOut: null, _lines: [r.insert.id]});
      return;
    }
    const a = r.idx[0];
    const b = r.idx[r.idx.length - 1];
    const lineIn = byId.get(r.lines[0]);
    const lineOut = byId.get(r.lines[r.lines.length - 1]);
    const isLineStart = W[a].start <= lineIn.words[0].s + 0.001;
    const isLineEnd = W[b].end >= lineOut.words[lineOut.words.length - 1].e - 0.001;
    const padIn = isLineStart ? (lineIn.pad?.in ?? 0) : 0;
    const padOut = isLineEnd ? (lineOut.pad?.out ?? 0) : 0;
    const before = a > 0 ? W[a - 1].end : 0;
    const after = b < W.length - 1 ? W[b + 1].start : W[b].end + 1;
    // 默认不越过相邻的词（不带进重录的声音）；人工调过的余量按人工的来
    let tailSil = PAD_OUT; // 这一段结尾实际留的静音（句尾气口不够时用静音片段补，见下面）
    let inT = Math.max(W[a].start - PAD_IN, Math.min(before + 0.02, W[a].start));
    let outT = Math.min(W[b].end + PAD_OUT, Math.max(after - 0.02, W[b].end));
    // 按声音吸附：开头跳过空白到真正出声前 0.04 秒；结尾延到收声后 0.08 秒（都不越过相邻的字）
    if (VOICED) {
      const v = (t) => VOICED[Math.floor(t / 0.02)] === 1;
      const lo = Math.max(inT, before + 0.02, prevOutT - 0.001);
      let t = lo;
      const lim = Math.min(Math.max(W[a].start + 0.35, W[a].end + 0.3), a + 1 < W.length ? W[a + 1].end : Infinity); // 转写的字时间常常偏早，一直找到第一个字结束
      // 找真正开口的地方：跳过开头那一两格「人声」（常常是上一个字的尾音漏进来，后面跟着一段静音），
      // 要连续有声 ≥ 0.1 秒才算这个字开始
      for (;;) {
        while (t < lim && !v(t)) t += 0.02;
        let run = 0;
        while (t + run < lim && v(t + run)) run += 0.02;
        let gap = 0;
        while (t + run + gap < lim && !v(t + run + gap)) gap += 0.02;
        if (run >= 0.1 || gap < 0.1 || t + run + gap >= lim) break;
        t += run + gap;
      }
      if (t < lim) inT = Math.max(lo, t - 0.04);
      // 上一段收尾多带了 0.28 秒的「但是」，这一段又从「但是」开头重放）
      else inT = Math.max(inT, lo);
      const hi = Math.max(W[b].end, after - 0.03);
      let u = W[b].start + 0.04; // 从最后一个字的开头往后找收声（字的结束时间常常把后面的空白也算进去）
      const cap = W[b].end + 0.5;
      while (u < cap && (v(u) || v(u + 0.02))) u += 0.02; // 这串人声在哪里收住（连续两格静音才算收声，字尾的气声不吃掉）
      // 收声后面的那段静音有多长：短于 0.08 秒说明没真的停（紧接着下一个音），按转写切
      let silAfter = 0;
      while (u + silAfter < cap + 0.5 && !v(u + silAfter)) silAfter += 0.02;
      if (u < cap && silAfter < 0.08) u = cap;
      // 一直没停（紧接着就说下一遍 / 下一句没要的话）：切在最后一个字结束后一点点，不往后延到下一个音
      // 收住了：收声后留 0.1 秒（转写的字结束时间常常偏晚，不按它拖，免得带进下一遍的开头）
      // 句尾（这一段结束的是一整句）：收声后留 0.25 秒（下一句开头再留 0.1，一共约 0.35 秒气口）；句子中间断开的只留 0.1
      // 收住了：切在收声后 0.1 秒（不超过后面那段静音的一半，别碰到下一个字）；没收住：切在最后一个字结束后一点点
      // 收住了的也不越过下一个字的开头（hi）：下一句紧接着说、中间只有一点点气口时，别把下一句的头带进来
      outT = u >= cap ? Math.min(hi, W[b].end + 0.04) : Math.min(Math.max(hi, u + 0.02), Math.max(W[b].start + 0.15, Math.min(u + 0.1, u + silAfter / 2)));
      tailSil = u >= cap ? 0 : outT - u;
    }
    // 一遍过录音（script.verbatim）：每段从上一段的切出点接着、到下一段第一个字开始为止，声音连续不剪、不补气口，成片时间 = 录音时间；只在句与句之间换画面
    if (sc.verbatim) {
      const pr = runs.slice(0, n).reverse().find((x) => x.idx);
      const gapBefore = pr && pr.idx[pr.idx.length - 1] < a - 1; // 上一段结尾有词被拿掉：这一段从自己第一个字前接，不从上一段的切出点接
      inT = n === 0 || gapBefore ? Math.max(0, Math.floor((W[a].start - PAD_IN) * FPS) / FPS) : prevOutT;
      const nx = runs.slice(n + 1).find((x) => x.idx);
      // 切在下一句第一个字开口之前的那一帧（向下取整帧）：四舍五入会落进字里 10 多毫秒，吃掉字头
      // 这一句结尾的词被从文稿里拿掉了（比如自己念的英文改接本人原话）：切在第一个拿掉的词开口前，不再一直放到下一句
      const dropped = nx && nx.idx[0] > b + 1;
      outT = dropped ? Math.floor(W[b + 1].start * FPS) / FPS : nx ? Math.floor(W[nx.idx[0]].start * FPS) / FPS : W[b].end + PAD_OUT;
      tailSil = 0;
    }
    if (padIn) inT = Math.max(0, inT - padIn);
    if (padOut) outT = outT + padOut;
    // 开头被人工往后剪过（从某一遍开始）：从新的切入点往后找真正出声的地方
    if (VOICED && padIn < 0) {
      let t = inT;
      while (t < inT + 0.6 && VOICED[Math.floor(t / 0.02)] !== 1) t += 0.02;
      if (t < inT + 0.6) inT = t - 0.04;
    }
    // 行.inAt：切入点直接按源素材秒数定
    if (isLineStart && lineIn.inAt != null) inT = Math.max(lineIn.inAt, prevOutT);
    const pic0 = lineIn.pic;
    const skipped = n > 0 && runs[n - 1].idx && a !== runs[n - 1].idx[runs[n - 1].idx.length - 1] + 1; // 跳过了一段（重录 / 废弃）
    if (skipped && !pic0) zoomOn = !zoomOn; // 换一次推镜（画面来自另一条素材时在下面按画面是否连续决定）

    // 开头往后剪过头：这一段整个落在剪掉的范围里（比如「既然」后面停了很久，自己单成一段），直接不要
    if (padIn < 0 && inT >= W[b].end - 0.02) {
      carryLineIn = lineIn.id;
      return;
    }
    const lineInId = isLineStart ? lineIn.id : carryLineIn;
    carryLineIn = null;
    const style = (isLineStart && lineIn.clipStyle) || {};
    // 行.pic = {asset, in}：画面从另一条素材取（人声重录了、画面还用原来的那条：画面从这一行原来的入点开始走同样长的时间），
    // 声音记在 clip.voice 里（Main.jsx ClipView 按它取声）
    const pic = pic0;
    const vIn = snap(inT);
    const vOut = snap(Math.max(outT, inT + 0.1));
    prevOutT = vOut;
    const prevRun = n > 0 ? runs[n - 1] : null;
    const prevClip = clips.length ? clips[clips.length - 1] : null;
    const base = {
      volume: style.volume ?? 1,
      x: style.x ?? 0,
      ...(sc.cam ? {cam: camFor(sc.cam, inT, outT)} : {}),
    };
    const zoomStyle = () => ({scale: style.scale ?? (zoomOn ? (sc.cam ? CAM_ZOOM : ZOOM) : 1), zoomTo: style.zoomTo ?? (zoomOn ? (sc.cam ? CAM_ZOOM : ZOOM) : 1), y: style.y ?? (zoomOn && !sc.cam ? 2.5 : 0)});
    if (!pic) {
      if (skipped) zoomOn = !zoomOn;
      clips.push({id: `c${String(n + 1).padStart(3, '0')}`, asset: sc.asset, in: vIn, out: vOut, ...base, ...zoomStyle(), _lineIn: lineInId, _lineOut: isLineEnd ? lineOut.id : null, _lines: r.lines});
    } else {
      // 画面来自旧素材（人声重录了）：这一段里的每一句各自对到「这句话原来在旧录音里说的那段画面」（行.pic.in），
      // 并按 原时长 / 新时长 配速（0.8~1.25），手势跟着话走；几句连着说的也是一句一段画面，和原来那版成片的切法一致
      // 
      const lines = r.lines.map((id) => byId.get(id));
      const pieces = sc.verbatim ? [{L: lines[0], vIn, vOut}] : lines.map((L, i) => {
        const first = i === 0 ? vIn : snap(Math.max(vIn, L.words[0].s - 0.04));
        const last = i === lines.length - 1 ? vOut : snap(Math.max(first + 0.1, lines[i + 1].words[0].s - 0.04));
        return {L, vIn: first, vOut: last};
      });
      pieces.forEach((pc, i) => {
        const L = pc.L;
        const mapped = Math.max(0, (L.pic?.in ?? pic.in) + (pc.vIn - L.words[0].s));
        const prev = clips.length ? clips[clips.length - 1] : null;
        // 和上一段画面几乎接得上（同一条拍摄、同样语速）就接着走，不然按这句自己的位置跳过去 + 换推镜
        // 同一句话被句内停顿剪成两段时（行.maxPause），画面接着上一段走，不跳也不换推镜
        // 同一句话（逗号连着的几行 = 同一个 run）里画面一路接着走，不按每行的手势位置跳；
        // 句内停顿剪成两段的也接着走
        const near = (i > 0 && prev?.asset === pic.asset) || (prev?.asset === pic.asset && (Math.abs(mapped - prev.out) < 0.3 || (prev._lines ?? []).includes(L.id)));
        // 同一句话里逗号隔开的分句（同一个 run 里的后几段）画面不换推镜：前半句 100%、后半句 108% 看着很怪；
        // 只在一句话开头（i === 0，也就是句号处）才换
        if (prev && prev.asset === pic.asset && !near && i === 0) zoomOn = !zoomOn;
        const picIn = near ? prev.out : r2(mapped);
        const dur = pc.vOut - pc.vIn;
        // 画面一律原速。
        // 想按原时长配速（手势跟着话走）时在文稿里写 picSpeed: true
        const speed = sc.picSpeed && L.pic?.dur ? Math.min(1.25, Math.max(0.8, L.pic.dur / dur)) : 1;
        clips.push({
          id: `c${String(n + 1).padStart(3, '0')}${pieces.length > 1 ? 'abcdefghijklmnopqrstuvwxyz'[i] ?? i : ''}`,
          asset: pic.asset,
          in: picIn,
          out: r2(picIn + dur * speed),
          voice: {asset: sc.asset, in: pc.vIn, out: pc.vOut},
          ...(speed !== 1 ? {speed: r2(speed)} : {}),
          ...base,
          ...zoomStyle(),
          _lineIn: i === 0 ? lineInId : L.id,
          _lineOut: i === pieces.length - 1 ? (isLineEnd ? lineOut.id : null) : L.id,
          _lines: sc.verbatim ? r.lines : [L.id],
        });
      });
    }
    // 句后留白（行.gapAfter 秒）：插一段静音（音量 0），画面由盖在上面的动效 / B roll 撑住；
    // 不能靠 pad.out 拉长——句子之间没停顿时会把下一句的开头带进来，同一句话播两遍
    const MIN_GAP = sc.minGap ?? 0.12; // 句尾最少的气口
    const isLast = kept.indexOf(lineOut) === kept.length - 1;
    const need = sc.verbatim ? lineOut.gapAfter ?? 0 : isLineEnd && !isLast ? Math.max(lineOut.gapAfter ?? 0, MIN_GAP - tailSil) : lineOut.gapAfter ?? 0;
    if (isLineEnd && need > 0.03) {
      const prev = clips[clips.length - 1];
      clips.push({id: `c${String(n + 1).padStart(3, '0')}g`, asset: prev.asset, in: snap(prev.out), out: snap(prev.out + Math.max(need, 1 / FPS)), volume: 0, scale: prev.zoomTo ?? prev.scale ?? 1, zoomTo: prev.zoomTo ?? prev.scale ?? 1, x: prev.x ?? 0, y: prev.y ?? 0, _gap: true, _lineIn: null, _lineOut: null, _lines: []});
    }
  });

  // 切回口播：前一句是 B roll 或插入原声 → 这一句起头的片段从 100% 缓推到 108%
  const PUSH = sc.pushIn ?? 1.08;
  for (const c of clips) {
    if (!c._lineIn || c._insert) continue;
    const i = kept.findIndex((x) => x.id === c._lineIn);
    const prevLine = kept[i - 1];
    // 前一行和这一行是同一句话（prevLine.join）就不推：一句话中间画面不变
    if (prevLine && !prevLine.join && (prevLine.roll === 'B' || prevLine.insert) && !byId.get(c._lineIn).clipStyle && byId.get(c._lineIn).roll !== 'B') {
      c.scale = 1;
      c.zoomTo = PUSH;
      c.y = 0;
    }
  }

  // 句子里的长停顿按声音压短：一段切成几段，推镜比例沿着原来的片段连续往下走（不会每段从头推）
  const sils = sc.noSilenceTrim || sc.verbatim ? [] : detectSilences(sc.asset);
  for (let n = clips.length - 1; n >= 0; n--) {
    const c = clips[n];
    const vr = c.voice ?? c; // 声音所在素材的时间范围（画面来自别的素材时，停顿按声音找）
    if (c._insert || c._gap || vr.asset !== sc.asset) continue;
    // 行.maxPause：这一句里超过这么长的停顿也压（转写常把停顿算进前一个字里，按声音找才找得到；压到最多 maxPause，两边各留一半）
    const lim = Math.min(SIL_MAX, ...(c._lines ?? []).map((id) => byId.get(id)?.maxPause ?? Infinity));
    const keep = Math.min(SIL_KEEP, lim / 2);
    const cut = sils.filter(([a, b]) => b - a > lim && a > vr.in + 0.05 && b < vr.out - 0.05).map(([a, b]) => [a + keep, b - keep]);
    if (!cut.length) continue;
    const pieces = [];
    let t = vr.in;
    for (const [a, b] of cut) {
      if (a > t + 0.05) pieces.push([t, a]);
      t = b;
    }
    pieces.push([t, vr.out]);
    const total = pieces.reduce((x, [a, b]) => x + b - a, 0);
    const s0 = c.scale ?? 1;
    const z = c.zoomTo ?? s0;
    let done = 0;
    const parts = pieces.map(([a, b], k) => {
      const f0 = done / total;
      done += b - a;
      return {
        ...c,
        id: `${c.id}${'abcdefghijklmnopqrstuvwxyz'[k] ?? k}`,
        in: r2(c.in + (a - vr.in) * (c.speed ?? 1)),
        out: r2(c.in + (b - vr.in) * (c.speed ?? 1)),
        ...(c.voice ? {voice: {asset: c.voice.asset, in: r2(a), out: r2(b)}} : {}),
        scale: r2(s0 + (z - s0) * f0),
        zoomTo: r2(s0 + (z - s0) * (done / total)),
        // 整个推镜只缓出一次，这段取其中一截（Main.jsx 的 zoomPart）；s / zt 是这里写下的值，用户手改过就不再用
        ...(z !== s0 ? {zoomPart: {s0, z, f0: r2(f0), f1: r2(done / total), s: r2(s0 + (z - s0) * f0), zt: r2(s0 + (z - s0) * (done / total))}} : {}),
        _lineIn: k === 0 ? c._lineIn : null,
        _lineOut: k === pieces.length - 1 ? c._lineOut : null,
      };
    });
    clips.splice(n, 1, ...parts);
  }

  // 2. 素材时间 → 成片时间
  // 片段在成片里占的时间：有声音范围的按声音算（画面可能变速了），否则 画面长度 / 倍速
  const clipDur = (c) => (c.voice ? c.voice.out - c.voice.in : (c.out - c.in) / (c.speed ?? 1));
  let acc = 0;
  const layout = clips.map((c) => {
    const o = {...c, tl: acc};
    acc += clipDur(c);
    return o;
  });
  const TOTAL = acc;
  const tl = (t, edge = 'start') => {
    for (const c of layout) {
      if (c._gap || c._insert) continue; // 留白片段 / 插入的别的素材不对应口播素材的时间
      const v = c.voice ?? c; // 画面来自别的素材时按声音的时间算
      if (t < v.in) return c.tl;
      if (edge === 'end' ? t <= v.out : t < v.out) return c.tl + (t - v.in);
    }
    return TOTAL;
  };
  const insClip = (id) => layout.find((c) => c._insert === id);
  const lineStart = (id) => (byId.get(id).insert ? insClip(id).tl : tl(byId.get(id).start));
  // 一句的结束：这一句最后那个片段真正结束的时间（转写里最后一个字的结束时间常常比切点晚，会算到下一个片段里去）
  const outAt = new Map();
  for (const c of layout) if (c._lineOut) outAt.set(c._lineOut, c.tl + clipDur(c));
  // 句后留白（gapAfter）的句子：结束 = 留白那段静音片段真正结束的时刻（不是转写字尾 + gapAfter——切点常常比字尾晚，
  const gapEndAt = new Map();
  layout.forEach((c, i) => {
    if (c._gap && i > 0 && layout[i - 1]._lineOut) gapEndAt.set(layout[i - 1]._lineOut, c.tl + clipDur(c));
  });
  const lineEnd = (id) =>
    byId.get(id).insert
      ? insClip(id).tl + insClip(id).out - insClip(id).in
      : byId.get(id).gapAfter && gapEndAt.has(id)
        ? gapEndAt.get(id)
        : Math.min(tl(byId.get(id).end, 'end'), outAt.get(id) ?? Infinity) + (byId.get(id).gapAfter ?? 0);
  // 每一句的「镜头边界」：
  //   开头 = 这一句起头那个片段的切点（画面换的那一刻）；结束 = 下一句的开头（句后留白的句子到留白结束）
  // 字幕、B roll、文字动效、转场都用这一套时间，不再各自加减余量
  const cutAt = new Map();
  for (const c of layout) if (c._lineIn && !cutAt.has(c._lineIn)) cutAt.set(c._lineIn, c.tl);
  const lineCut = (id) => (byId.get(id).insert ? insClip(id).tl : cutAt.get(id) ?? tl(byId.get(id).start));
  const kIdx = new Map(kept.map((x, i) => [x.id, i]));
  const spanEnd = (id) => {
    if (byId.get(id).gapAfter) return lineEnd(id);
    const n = kept[kIdx.get(id) + 1];
    return n ? lineCut(n.id) : lineEnd(id);
  };
  // 分组 / 动效用句子 id 定位（不用行号：删句、换遍数后行号会变）
  const all = [...sc.sentences].sort((a, b) => a.start - b.start);
  const srcOf = new Map(all.map((s) => [s.id, s]));
  const keptBetween = (a, b) => kept.filter((s) => s.start >= srcOf.get(a).start - 0.001 && s.start <= srcOf.get(b).start + 0.001);

  // 3. 字幕：按逐字时间对齐每一行
  let subs = [];
  for (const s of kept) {
    if (s.noSub && !sc.allSubs) continue; // 画面上已经有这句话的强调字（黄底条 / 横牌 / 引言 / 章节卡）；A roll 项目（script.allSubs）还没有动效，照样出字幕
    if (s.insert) {
      const c = insClip(s.id);
      (s.insert.segs ?? []).forEach(([a, b, zh, en], i) => {
        // 第一句从原声画面切进来那一刻就出（和画面对齐），最后一句到原声结束
        const t0 = i === 0 ? c.tl : c.tl + Math.max(0, a - c.in);
        const t1 = i === s.insert.segs.length - 1 ? c.tl + c.out - c.in : c.tl + Math.min(c.out, b) - c.in;
        subs.push({id: `${s.id}_${i}`, start: r2(t0), end: r2(t1), text: zh, ...(en ? {en} : {})});
      });
      continue;
    }
    const ws = s.words.map((w) => ({len: Math.max(1, w.t.replace(/[，。！？、,.!?\s]/g, '').length), s: tl(w.s), e: tl(w.e, 'end')}));
    const asrLen = ws.reduce((x, w) => x + w.len, 0);
    const timeAt = (frac, edge) => {
      let pos = frac * asrLen;
      for (const w of ws) {
        if (pos <= w.len) return edge === 'start' ? w.s : w.e;
        pos -= w.len;
      }
      return ws[ws.length - 1].e;
    };
    const pieces = chunk(s.sub ?? s.text);
    // 开头被人工往后剪过（从某一遍开始）的句子：前面的字时间都挤在切点上，字幕按字数在这句的时长里均分
    const linear = (s.pad?.in ?? 0) < 0;
    const L0 = lineCut(s.id);
    const L1 = s.gapAfter ? tl(s.end, 'end') : spanEnd(s.id);
    const total = pieces.reduce((x, p) => x + width(p), 0);
    let done = 0;
    pieces.forEach((p, i) => {
      const f0 = done / total;
      done += width(p);
      const st = i === 0 ? L0 : linear ? L0 + (L1 - L0) * f0 : timeAt(f0 + 1e-6, 'start');
      const en = i === pieces.length - 1 ? L1 : linear ? L0 + (L1 - L0) * (done / total) : timeAt(done / total, 'end');
      subs.push({id: `${s.id}_${i}`, start: r2(st), end: r2(Math.max(en, st + 0.3)), text: p});
    });
  }
  const so = sc.subOverrides ?? {};
  subs = subs.filter((s) => so[s.id] !== null).map((s) => (so[s.id] !== undefined ? {...s, text: so[s.id]} : s));
  subs.forEach((s, i) => {
    const next = subs[i + 1];
    if (next && next.start - s.end < 0.4) s.end = next.start;
  });

  // 4. 动效 / B roll / 转场
  let overlays = [];
  const isB = (s) => s && (s.roll === 'B' || s.insert);
  const bStartIds = new Set(kept.filter((s, i) => isB(s) && !isB(kept[i - 1])).map((s) => s.id));
  for (const g of sc.groups ?? []) {
    const gKept = keptBetween(g.lines[0], g.lines[1]);
    if (!gKept.length) continue; // 整组的句子都删了
    (g.layers ?? []).forEach((l, k) => {
      const base = l.preset ? resolvePreset(l.preset, l.variant) : {type: l.type, params: {}, duration: 3, name: null};
      const params = {...base.params, ...(l.params ?? {})};
      const whole = ['broll', 'placeholder', 'avatar', 'screenFocus', 'backdrop'].includes(base.type);
      const span = keptBetween(l.line ?? g.lines[0], l.toLine ?? g.lines[1]);
      if (!span.length || (l.line && !byId.has(l.line) && !whole)) return; // 锚定的句子删了，这个动效也不出现
      const first = span[0];
      // startOffset：从这一句开头往后几秒再出现（比如前一个画面先放一半）
      const start = (l.afterLine ? tl(first.end, 'end') : lineCut(first.id)) + (l.startOffset ?? 0);
      let end;
      // abut：首尾相接的一串（比如开场几组对比），结束在下一句开始的地方，不和后一个叠着（叠着会同时解码好几路视频，预览卡）
      const nextKept = kept[kept.indexOf(span[span.length - 1]) + 1];
      if (l.abut) end = nextKept && gKept.includes(nextKept) ? lineStart(nextKept.id) : lineEnd(gKept[gKept.length - 1].id) + 0.3;
      else if (whole || l.whole) end = spanEnd(span[span.length - 1].id); // l.whole：和这几句话一起结束（不受 1.8 秒最短时长影响，比如章节金字后面不留不说话的画面）
      else {
        const stop = gKept.find((s) => s.start > first.start && bStartIds.has(s.id));
        const lastL = gKept[gKept.length - 1];
        // 句后有留白（给章节卡之类）：文字在话说完时就收，不伸进留白
        end = stop ? lineCut(stop.id) : lastL.gapAfter ? tl(lastL.end, 'end') : spanEnd(lastL.id);
        // 这个镜头在哪里结束：B roll / 原声是一句一个镜头；口播一直到下一段 B roll 前
        const i0 = kept.indexOf(first);
        let j = i0;
        if (!isB(first)) while (j + 1 < kept.length && !isB(kept[j + 1])) j++;
        const shotEnd = kept[j].gapAfter ? tl(kept[j].end, 'end') : spanEnd(kept[j].id);
        end = Math.max(end, start + 1.8);
        if (!l.keepAcross) end = Math.min(end, shotEnd);
      }
      if (l.duration) end = start + l.duration; // 分组里写死时长（比如强调条只闪 1.2 秒）
      // 原声插入句上的动效：时间参数就是「从插入开头算起的秒数」，不走 tl（插入句在一遍过录音里没有自己的时间段，tl 会映射到后一句去）
      const conv = first.insert ? (d) => r2(Number(d)) : (d) => r2(tl(first.start + Number(d)) - start);
      // srcTimes：分组里的时间参数按「源素材里从这一行开头算起的秒数」写（对准某个字），这里换算成成片里从动效开头算起的秒数
      const timeKeys = ['leftCapDelay', 'midCapDelay', 'rightCapDelay', ...(l.srcTimes ? ['delay', 'popAt', 'flipAt', 'headerAt', 'cardsAt', 'focusAt', 'growAt'] : [])];
      for (const key of timeKeys) if (params[key]) params[key] = conv(params[key]);
      if (l.srcTimes && params.nodeTimes) params.nodeTimes = String(params.nodeTimes).split(',').map(conv).join(',');
      if (base.type === 'medallions' && params.delays) params.delays = String(params.delays).split(',').map(conv).join(',');
      if (base.type === 'broll') params.speed = Math.min(params.speed ?? 1, r2((l.maxSource ?? 1.74) / (end - start))); // 不超出安全范围
      overlays.push({
        id: `${g.id}_${k}`,
        type: base.type,
        start: r2(start),
        duration: r2(end - start),
        track: l.track ?? (base.type === 'broll' || base.type === 'placeholder' ? 0 : base.type === 'avatar' ? 1 : 2), // 分组里可以指定轨道（比如抠像前景层放在文字上面）
        params,
        ...(base.name ? {preset: base.name} : {}),
      });
    });
  }
  kept.forEach((s) => {
    for (const f of s.fx ?? []) {
      if (f.kind !== 'transition') continue;
      overlays.push({id: `burn_${s.id}`, type: 'filmBurn', start: r2(Math.max(0, lineCut(s.id) - 0.135)), duration: 0.27, track: 4, params: {}, preset: '胶片烧灼'});
    }
  });
  for (const x of sc.extraFx ?? []) {
    if (!byId.has(x.anchorLine)) continue; // 锚定的那一行被删了，这个动效也不出现
    const {anchorLine, offset, ...o} = x;
    overlays.push({...o, start: r2(Math.max(0, lineStart(anchorLine) + offset))});
  }
  // 相邻的两段整屏画面（B roll / 目录竖卡 / 章节金字 / 资料页…）之间露出的口播不到 1.5 秒就是一闪，
  // 把前一段延到后一段开始，严丝合缝；也不许中间漏 1 帧
  {
    const FULL = new Set(['broll', 'goldTags', 'chapterGold', 'profilePage', 'screenFocus', 'backdrop', 'compareSplit', 'cutoutScene', 'stickerCollage']);
    const MIN_A = sc.minARoll ?? 1.5;
    const full = overlays.filter((o) => FULL.has(o.type) && !o.hidden && !(o.type === 'goldTags' && !o.params?.backdrop && !o.params?.asset)).sort((a, b) => a.start - b.start);
    for (let i = 0; i < full.length - 1; i++) {
      const a = full[i];
      const b = full[i + 1];
      const gap = b.start - (a.start + a.duration);
      if (gap > 0 && gap < MIN_A) a.duration = r2(b.start - a.start);
      // 接上了：前一段不淡出、后一段背景一上来就实，不然两边都半透明时还是会露出口播
      if (Math.abs(b.start - (a.start + a.duration)) < 0.02) {
        a.params = {...a.params, noFadeOut: true};
        b.params = {...b.params, noFadeIn: true};
      }
    }
  }
  // 同一轨道上的整段画面（B roll / 推进 / 背景）不叠：前一个结束在后一个开始的地方，画面始终只有一层在讲
  if (sc.noStack) {
    const full = overlays.filter((o) => ['broll', 'screenFocus', 'backdrop', 'compareSplit'].includes(o.type)).sort((a, b) => a.start - b.start);
    for (let i = 0; i < full.length - 1; i++) {
      const a = full[i];
      const b = full.slice(i + 1).find((x) => (x.track ?? 0) === (a.track ?? 0));
      if (b && a.start + a.duration > b.start && b.start > a.start) a.duration = r2(b.start - a.start);
    }
  }
  // 套上工作台里的手动修改（对新加的动效同样有效）
  const fo = sc.fxOverrides ?? {};
  overlays = overlays
    .filter((o) => !fo[o.id]?.deleted)
    .map((o) => {
      const v = fo[o.id];
      if (!v) return o;
      return {
        ...o,
        start: r2(Math.max(0, o.start + (v.dStart ?? 0))),
        duration: r2(Math.max(0.1, o.duration + (v.dDur ?? 0))),
        track: v.track ?? o.track,
        params: {...o.params, ...(v.params ?? {})},
        ...(v.hidden !== undefined ? {hidden: v.hidden} : {}),
      };
    });
  // 音效：{sound(文件), line 或 fx(动效 id), offset, volume, dur}
  const sfx = (sc.sfx ?? [])
    .map((x, i) => {
      const o = x.fx ? overlays.find((y) => y.id === x.fx) : null;
      if (x.deleted || (x.fx && !o)) return null;
      if (x.line && !byId.has(x.line)) return null;
      const at = (o ? o.start : lineStart(x.line)) + (x.offset ?? 0);
      return {id: `sfx${String(i + 1).padStart(2, '0')}`, name: x.name ?? x.sound, src: x.sound, at: r2(Math.max(0, at)), volume: x.volume ?? 1, dur: x.dur ?? 2, ...(x.hidden ? {hidden: true} : {})};
    })
    .filter(Boolean);
  // 分段背景音乐：文稿 music = [{src, fromLine, toLine(到这一句开始前为止，不写 = 到片尾), from, volume, fadeIn, fadeOut}]，按句子 id 定位
  const musicCues = (sc.music ?? [])
    .filter((m) => byId.has(m.fromLine))
    .map((m, i) => {
      const at = Math.max(0, lineStart(m.fromLine) - (m.lead ?? 0));
      const end = m.toLine && byId.has(m.toLine) ? lineStart(m.toLine) - (m.toLead ?? 0) : TOTAL;
      return {id: `bgm${i + 1}`, src: m.src, at: r2(at), dur: r2(end - at), from: m.from ?? 0, volume: m.volume ?? 0.15, fadeIn: m.fadeIn ?? 1, fadeOut: m.fadeOut ?? 1.5};
    });
  // 每一句在成片里的起止时间（对照文稿、复查用）
  const lineTimes = Object.fromEntries(kept.map((s) => [s.id, [r2(lineStart(s.id)), r2(lineEnd(s.id))]]));
  // 两段盖住口播的画面（B roll / 章节金字 / 目录竖卡 / 资料页… / 插入的原声）之间露出的口播不到 1 秒就别露：前一段盖到下一段开头
  // 
  const COVER = new Set(['broll', 'chapterGold', 'goldTags', 'profilePage', 'cutoutScene', 'stickerCollage', 'screenFocus', 'backdrop', 'compareSplit']);
  const covers = overlays.filter((o) => COVER.has(o.type) && !o.hidden).map((o) => ({o, s: o.start, e: o.start + o.duration}));
  for (const c of layout) if (c._insert) covers.push({s: c.tl, e: c.tl + clipDur(c)});
  covers.sort((a, b) => a.s - b.s);
  for (let i = 0; i + 1 < covers.length; i++) {
    const a = covers[i];
    const b = covers[i + 1];
    const gap = b.s - a.e;
    if (a.o && gap > 0.02 && gap < (sc.minAroll ?? 1.0)) {
      a.o.duration = r2(b.s - a.o.start);
      a.e = b.s;
    }
  }
  // 片尾：最后一句话说完后片段还留 0.14 秒气口，盖口播的 B roll / 动效要盖到片尾，不然最后几帧露口播
  for (const o of overlays) if (o.type !== 'filmBurn' && o.start + o.duration >= TOTAL - 0.3 && o.start + o.duration < TOTAL) o.duration = r2(TOTAL - o.start);
  return {clips, subs, overlays, sfx, musicCues, lineTimes, TOTAL, lineStart};
}

const strip = (clips) => clips.map(({_lineIn, _lineOut, _lines, _gap, _insert, ...c}) => c);

// ================= 回收：工作台里的手动修改 → 文稿 =================
const prev = fs.existsSync(SNAP)
  ? JSON.parse(fs.readFileSync(SNAP, 'utf8'))
  // 全新项目（工作台里还没有剪辑，或者只有 prepare 放的整段默认片段 c_<素材>）：没有可回收的修改，不能把「空」当成「全删了」
  // 
  : !project.clips.length || (!project.overlays?.length && !project.subtitles?.items?.length && project.clips.every((c) => c.id === `c_${c.asset}` && !c.in))
    ? {clips: [], subtitles: [], overlays: []}
    : (() => {
        const b = build(script); // 老项目第一次：用当前文稿重算一遍，就是上次生成的结果
        return {clips: b.clips, subtitles: b.subs, overlays: b.overlays};
      })();
const changes = [];
const lineById = new Map(script.sentences.map((s) => [s.id, s]));
const kept0 = script.sentences.filter((s) => s.status === 'keep').sort((a, b) => a.start - b.start);
const rowNo = (id) => kept0.findIndex((s) => s.id === id) + 1;

// 片段：入点 / 出点 / 缩放 / 音量 / 删除
const curClips = new Map(project.clips.map((c) => [c.id, c]));
for (const pc of prev.clips) {
  const c = curClips.get(pc.id);
  if (!c) {
    const overlapping = project.clips.some((x) => x.asset === pc.asset && x.in < pc.out && x.out > pc.in);
    if (!overlapping) {
      for (const id of pc._lines ?? []) {
        const s = lineById.get(id);
        if (s && s.status === 'keep') {
          s.status = 'cut';
          s.reason = '工作台里删掉';
          changes.push(`第 ${rowNo(id)} 行：在工作台里删掉了`);
        }
      }
    }
    continue;
  }
  const dIn = r2(pc.in - c.in);
  const dOut = r2(c.out - pc.out);
  if (pc._lineIn && Math.abs(dIn) > 0.001) {
    const s = lineById.get(pc._lineIn);
    s.pad = {...s.pad, in: r2((s.pad?.in ?? 0) + dIn)};
    changes.push(`第 ${rowNo(s.id)} 行：开头${dIn > 0 ? '多留' : '少留'} ${Math.abs(dIn)} 秒`);
  }
  if (pc._lineOut && Math.abs(dOut) > 0.001) {
    const s = lineById.get(pc._lineOut);
    s.pad = {...s.pad, out: r2((s.pad?.out ?? 0) + dOut)};
    changes.push(`第 ${rowNo(s.id)} 行：结尾${dOut > 0 ? '多留' : '少留'} ${Math.abs(dOut)} 秒`);
  }
  const keys = ['scale', 'zoomTo', 'x', 'y', 'volume'];
  if (pc._lineIn && keys.some((k) => c[k] !== pc[k])) {
    const s = lineById.get(pc._lineIn);
    s.clipStyle = Object.fromEntries(keys.map((k) => [k, c[k]]));
    changes.push(`第 ${rowNo(s.id)} 行起的片段：画面缩放 / 位置 / 音量改了`);
  }
}

// 字幕改字 / 删除
const curSubs = new Map(project.subtitles.items.map((s) => [s.id, s]));
for (const ps of prev.subtitles) {
  const c = curSubs.get(ps.id);
  const so = (script.subOverrides ??= {});
  if (!c) {
    so[ps.id] = null;
    changes.push(`字幕「${ps.text}」删掉了`);
  } else if (c.text !== ps.text) {
    so[ps.id] = c.text;
    changes.push(`字幕「${ps.text}」改成「${c.text}」`);
  }
}

// 动效：挪动 / 改时长 / 改参数 / 隐藏 / 删除 / 新增
const curFx = new Map(project.overlays.map((o) => [o.id, o]));
const prevFx = new Map(prev.overlays.map((o) => [o.id, o]));
const fo = (script.fxOverrides ??= {});
for (const po of prev.overlays) {
  const c = curFx.get(po.id);
  const label = po.preset ?? po.type;
  if (!c) {
    fo[po.id] = {...fo[po.id], deleted: true};
    changes.push(`删掉了动效 ${label}`);
    continue;
  }
  const v = {...fo[po.id]};
  let changed = false;
  if (Math.abs(c.start - po.start) > 0.001) (v.dStart = r2((v.dStart ?? 0) + c.start - po.start)), (changed = true);
  if (Math.abs(c.duration - po.duration) > 0.001) (v.dDur = r2((v.dDur ?? 0) + c.duration - po.duration)), (changed = true);
  if ((c.track ?? 0) !== (po.track ?? 0)) (v.track = c.track), (changed = true);
  if (!!c.hidden !== !!po.hidden) (v.hidden = !!c.hidden), (changed = true);
  const pd = Object.fromEntries(Object.entries(c.params ?? {}).filter(([k, val]) => !same(val, po.params?.[k])));
  if (Object.keys(pd).length) (v.params = {...v.params, ...pd}), (changed = true);
  if (changed) {
    fo[po.id] = v;
    changes.push(`调整了动效 ${label}`);
  }
}
const prevSubs = prev.subtitles;
const lineAt = (t) => {
  const s = prevSubs.find((x) => t >= x.start && t < x.end) ?? [...prevSubs].reverse().find((x) => x.start <= t) ?? prevSubs[0];
  return s.id.split('_')[0];
};
const prevLineStart = (id) => Math.min(...prevSubs.filter((x) => x.id.startsWith(`${id}_`)).map((x) => x.start));
for (const c of project.overlays) {
  if (prevFx.has(c.id)) continue;
  const known = (script.extraFx ?? []).findIndex((x) => x.id === c.id);
  const anchorLine = lineAt(c.start);
  const entry = {...c, anchorLine, offset: r2(c.start - prevLineStart(anchorLine))};
  delete entry.start;
  script.extraFx ??= [];
  if (known >= 0) script.extraFx[known] = entry;
  else {
    script.extraFx.push(entry);
    changes.push(`新加了动效 ${c.preset ?? c.type}（第 ${rowNo(anchorLine)} 行）`);
  }
}

// 音效：工作台里按 V 隐藏的、⌫ 删掉的，回收进文稿（id = sfx01… 对应 script.sfx 的下标）
if (script.sfx && project.sfx) {
  const now = new Map(project.sfx.map((x) => [x.id, x]));
  const prevIds = (prev?.sfx ?? project.sfx).map((x) => x.id);
  script.sfx.forEach((x, i) => {
    const id = `sfx${String(i + 1).padStart(2, '0')}`;
    const cur = now.get(id);
    if (!cur && prevIds.includes(id) && !x.deleted) (x.deleted = true), changes.push(`删掉了音效 ${x.name ?? x.sound}`);
    if (cur && !!cur.hidden !== !!x.hidden) {
      if (cur.hidden) x.hidden = true;
      else delete x.hidden;
      changes.push(`${cur.hidden ? '隐藏' : '显示'}了音效 ${x.name ?? x.sound}`);
    }
  });
}

// ================= 生成 + 保存 =================
const out = build(script);
project.clips = strip(out.clips);
project.subtitles.items = out.subs;
project.overlays = out.overlays;
if (script.sfx) project.sfx = out.sfx;
// 人声波形：片段的声音来自另一条素材（clip.voice）时，时间线画的是那条素材的波形，缺的话这里补上
for (const id of new Set(out.clips.filter((c) => c.voice).map((c) => c.voice.asset))) {
  const a = project.assets[id];
  if (!a || !a.proxy) continue;
  const wave = a.wave ?? `media/${id}.wave.png`;
  if (!fs.existsSync(path.join(dir, wave))) {
    const n = Math.ceil(a.duration ?? 1);
    spawnSyncCP('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, a.proxy), '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=${n * 40}x80:colors=#7fd1b9:scale=sqrt`, '-frames:v', '1', path.join(dir, wave)]);
  }
  a.wave = wave;
}
if (script.music) project.musicCues = out.musicCues;
project.lineTimes = out.lineTimes;
fs.writeFileSync(PROJECT, JSON.stringify(project, null, 2) + '\n');
fs.writeFileSync(SNAP, JSON.stringify({clips: out.clips, subtitles: out.subs, overlays: out.overlays, sfx: out.sfx}) + '\n');

const stamp = new Date().toLocaleString('zh-CN', {hour12: false});
if (changes.length || note) {
  (script.log ??= []).push({time: stamp, note: note || null, absorbed: changes});
}
fs.writeFileSync(SCRIPT, JSON.stringify(script, null, 1) + '\n');
execFileSync('node', [path.join(STUDIO, 'scripts/script-doc.mjs'), dir], {stdio: 'ignore'});
// 顶栏「AI 动态」：这次重新生成剪辑做了什么
{
  const {say} = await import('./say.mjs');
  const ai = process.argv.indexOf('--at');
  say(dir, note ? `剪辑已更新：${note}` : '剪辑已按文稿重新生成', {at: ai >= 0 ? Number(process.argv[ai + 1]) : null, state: 'done'});
}

const T = out.TOTAL;
const zoomed = out.clips.filter((c) => c.scale > 1).length;
console.log(`成片 ${Math.floor(Math.round(T) / 60)}:${String(Math.round(T) % 60).padStart(2, '0')}（${T.toFixed(2)}s）· ${out.clips.length} 个片段（${zoomed} 个推镜）· ${out.subs.length} 条字幕 · ${out.overlays.length} 个动效/B roll/转场`);
if (changes.length) console.log(`从工作台回收了 ${changes.length} 处修改：\n  - ${changes.join('\n  - ')}`);
