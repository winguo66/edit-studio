import react from '@vitejs/plugin-react';
import {execFile, spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {defineConfig} from 'vite';
import {DEFAULT_RES, EXPORT, RESOLUTIONS, resOf} from './scripts/export-settings.mjs';
import {listSegments} from './src/remotion/segments.js';
import {STYLES} from './styles-dir.mjs';
import phoneShare from './phone-share.mjs';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const PROJECTS = path.resolve(ROOT, '../projects');
const VIDEO_EXT = /\.(mov|mp4|m4v|mkv|webm|avi)$/i;
const AUDIO_EXT = /\.(wav|m4a|mp3|aac|flac|aif|aiff)$/i;
const MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// 项目名只允许单层目录名，防止路径穿越
function projectDir(name) {
  if (!name || name.includes('/') || name.includes('\\') || name.startsWith('.')) throw new Error('bad project name');
  return path.join(PROJECTS, name);
}

// 工作台后端：多项目 · project.json / feedback.json 双向同步 · 后台任务 · 媒体文件
function studioApi() {
  const clients = new Map(); // res -> 项目名
  // 风格库有变化（AI 新建 / 修改了预设）：通知所有打开的工作台重新读风格库
  if (fs.existsSync(STYLES)) {
    let st;
    fs.watch(STYLES, {recursive: true}, (_ev, f) => {
      if (!f || !/(preset|pack)\.json$|preview\.(jpg|mp4)$/.test(f)) return;
      clearTimeout(st);
      st = setTimeout(() => broadcast(null, 'styles', {}), 1500);
    });
  }
  const lastWritten = new Map(); // 文件路径 -> 最近一次由浏览器写入的内容
  const watched = new Set();
  const jobs = {};

  const broadcast = (project, event, data) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const [res, p] of clients) if (!project || p === project) res.write(msg);
  };

  // 文件被外部（比如 AI）修改时推送给打开该项目的浏览器
  // 把时间线用到的小片段提前切好（项目一变就做，播放时直接有）；makeSeg 自己排队，最多同时 3 个 ffmpeg
  const warmSegments = (name) => {
    try {
      const dir = projectDir(name);
      const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
      for (const {id, a, b} of listSegments(project)) makeSeg(dir, id, a, b).catch(() => {});
    } catch {}
  };
  const watchProject = (name) => {
    if (watched.has(name)) return;
    watched.add(name);
    warmSegments(name);
    // media/ 里的文件被重新生成（抠像帧、图标、预览版…）：停 1.5 秒没有新变化后通知浏览器换媒体版本号
    const media = path.join(projectDir(name), 'media');
    if (fs.existsSync(media)) {
      let mt;
      fs.watch(media, {recursive: true}, (_ev, f) => {
        if (!f || f.startsWith('src/') || f.startsWith('seg/') || f.startsWith('frames/') || f.startsWith('waves/') || f.endsWith('.master.mp4') || f.includes('.tmp') || f.includes('.DS_Store')) return; // .tmp = 正在写的文件，改名后才通知
        clearTimeout(mt);
        mt = setTimeout(() => broadcast(name, 'media', {t: Date.now()}), 1500);
      });
    }
    // 命令行启动的导出（render.mjs）把进度写在 exports/.progress.json，这里读了当成 render 任务广播，顶栏就有进度条
    const exDir = path.join(projectDir(name), 'exports');
    fs.mkdirSync(exDir, {recursive: true});
    let pt;
    fs.watch(exDir, (_ev, f) => {
      if (f !== '.progress.json') return;
      clearTimeout(pt);
      pt = setTimeout(() => {
        try {
          const st = JSON.parse(fs.readFileSync(path.join(exDir, '.progress.json'), 'utf8'));
          const key = `${name}:render`;
          if (jobs[key]?.child && jobs[key].status === 'running') return; // 工作台自己起的任务，runJob 已经在广播
          jobs[key] = {...st, id: 'render', project: name, log: st.log ?? ''};
          broadcast(name, 'job', jobs[key]);
        } catch {}
      }, 200);
    });
    for (const key of ['project', 'feedback', 'activity']) {
      const file = path.join(projectDir(name), `${key}.json`);
      let timer;
      fs.watchFile(file, {interval: 300}, () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          let text;
          try {
            text = fs.readFileSync(file, 'utf8');
            JSON.parse(text);
          } catch {
            return; // 写到一半或格式错误，等下一次
          }
          if (text === lastWritten.get(file)) return;
          lastWritten.set(file, text);
          broadcast(name, key, JSON.parse(text));
          if (key === 'project') warmSegments(name);
        }, 120);
      });
    }
  };

  const listProjects = () => {
    fs.mkdirSync(PROJECTS, {recursive: true});
    return fs
      .readdirSync(PROJECTS, {withFileTypes: true})
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => {
        const dir = path.join(PROJECTS, d.name);
        const ready = fs.existsSync(path.join(dir, 'project.json'));
        const files = fs.readdirSync(dir);
        const refDir = path.join(dir, '参考');
        const srcFile = path.join(dir, 'sources.json');
        const sj = fs.existsSync(srcFile) ? JSON.parse(fs.readFileSync(srcFile, 'utf8')) : {};
        const linked = (sj.videos?.length ?? 0) + (sj.references?.length ?? 0);
        const audios = files.filter((f) => AUDIO_EXT.test(f)).length + (sj.audios?.length ?? 0);
        const videos =
          linked + files.filter((f) => VIDEO_EXT.test(f)).length + (fs.existsSync(refDir) ? fs.readdirSync(refDir).filter((f) => VIDEO_EXT.test(f)).length : 0);
        return {name: d.name, ready, videos, audios, mtime: fs.statSync(dir).mtimeMs};
      })
      .sort((a, b) => b.mtime - a.mtime);
  };

  const readBody = (req) =>
    new Promise((resolve) => {
      let s = '';
      req.on('data', (c) => (s += c));
      req.on('end', () => resolve(s ? JSON.parse(s) : {}));
    });

  const send = (res, data, code = 200) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  };

  // 进度文件里的导出进程还在不在（被 kill 掉的导出不要一直显示「导出中」）
  const isAlive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const runJob = (project, id, cmd, args, onDone) => {
    const key = `${project}:${id}`;
    if (jobs[key]?.status === 'running') return;
    const job = {id, project, status: 'running', progress: 0, log: '', step: '', warnings: [], startedAt: Date.now()};
    jobs[key] = job;
    broadcast(project, 'job', job);
    const child = spawn(cmd, args, {cwd: ROOT});
    Object.defineProperty(job, 'child', {value: child, enumerable: false}); // 不随 JSON 发出去
    const onData = (buf) => {
      const text = buf.toString();
      job.log = (job.log + text).slice(-4000);
      const m = [...text.matchAll(/progress ([\d.]+)/g)].pop();
      if (m) job.progress = Number(m[1]);
      const step = [...text.matchAll(/step (.+)/g)].pop();
      if (step) job.step = step[1].trim();
      // 「warn …」行：需要用户知道的提醒（比如原视频找不到、退回用代理导出）
      for (const w of text.matchAll(/^warn (.+)$/gm)) job.warnings.push(w[1].trim());
      const out = text.match(/output (.+)/);
      if (out) job.output = out[1].trim();
      broadcast(project, 'job', job);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (code) => {
      job.status = code === 0 ? 'done' : 'error';
      if (code === 0) job.progress = 1;
      if (code === 0 && onDone) onDone(job);
      broadcast(project, 'job', job);
    });
  };

  // 风格库：styles/<风格包>/pack.json + 每个效果一个子文件夹 <名字>/preset.json
  const listStyles = () => {
    if (!fs.existsSync(STYLES)) return [];
    return fs
      .readdirSync(STYLES, {withFileTypes: true})
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(STYLES, d.name, 'pack.json')))
      .map((d) => {
        const dir = path.join(STYLES, d.name);
        const pack = JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8'));
        const order = pack.order ?? [];
        const presets = fs
          .readdirSync(dir, {withFileTypes: true})
          .filter((x) => x.isDirectory() && fs.existsSync(path.join(dir, x.name, 'preset.json')))
          .map((x) => {
            const pr = JSON.parse(fs.readFileSync(path.join(dir, x.name, 'preset.json'), 'utf8'));
            const has = (f) => fs.existsSync(path.join(dir, x.name, f));
            return {...pr, folder: x.name, thumb: has('preview.jpg') ? `${x.name}/preview.jpg` : has('ref.jpg') ? `${x.name}/ref.jpg` : null};
          })
          .sort((a, b) => (order.indexOf(a.folder) + 1 || 999) - (order.indexOf(b.folder) + 1 || 999));
        return {...pack, id: d.name, presets};
      });
  };
  const expandHome = (p) => p.trim().replace(/^~(?=\/|$)/, process.env.HOME).replace(/^['"]|['"]$/g, '');

  // 媒体文件（支持 Range，视频才能拖动进度）
  // 播放用的小片段：/files/<项目>/@seg/<素材id>/<起>_<止>.mp4 → 从预览版切出这一小段（整秒对齐，小改动能复用），
  // 存在 media/seg/。工作台把时间线用到的片段全部预先下载到内存，播放时不再在几百 MB 的大文件里跳着下载
  // （浏览器对同一地址最多 6 个连接，大文件跳着拿会卡住播放、切换时闪黑），画面和导出一致。
  const segJobs = new Map();
  const segOk = new Set(); // 验过没问题的片段文件
  const probeOk = (file) =>
    new Promise((resolve) => {
      if (!fs.existsSync(file) || fs.statSync(file).size < 2000) return resolve(false);
      execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', file], {encoding: 'utf8'}, (e, out) => resolve(!e && String(out).includes('h264')));
    });
  let segRunning = 0;
  const segQueue = []; // 同时最多切 3 段，一次预下载上百段时不会同时起上百个 ffmpeg
  const segSlot = () => new Promise((go) => (segRunning < 3 ? (segRunning++, go()) : segQueue.push(go)));
  const segDone = () => (segQueue.length ? segQueue.shift()() : segRunning--);
  const makeSeg = (dir, id, a, b) => {
    const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
    const asset = project.assets?.[id];
    const rel = asset && (asset.preview ?? asset.proxy);
    if (!rel) throw new Error(`no asset ${id}`);
    const src = path.resolve(dir, rel);
    const ver = Math.round(fs.statSync(src).mtimeMs / 1000).toString(36); // 预览版重做后旧片段自动作废
    const out = path.join(dir, 'media', 'seg', `${id}_${a}_${b}_${ver}.mp4`);
    // 缓存的片段先验一次
    // 缓存的片段直接用：切的时候已经验过（见下面）；别在这里验——页面一打开会同时要几百段，几百个 ffprobe 一起跑会把服务器拖死
    if (fs.existsSync(out)) return Promise.resolve(out);
    if (segJobs.has(out)) return segJobs.get(out);
    fs.mkdirSync(path.dirname(out), {recursive: true});
    const tmp = out.replace(/\.mp4$/, '.tmp.mp4');
    const fps = String(Math.round((project.meta?.fps ?? 30) / 2));
    const job = segSlot().then(() => new Promise((resolve, reject) =>
      execFile('ffmpeg', ['-v', 'error', '-y', '-ss', String(a), '-i', src, '-t', String(b - a), '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'fastdecode', '-crf', '24', '-bf', '0', '-g', fps, '-keyint_min', fps, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', tmp], (err) => {
        segJobs.delete(out);
        segDone();
        if (err) return reject(err);
        // 切完验一下再改名：没有视频流的直接扔掉
        probeOk(tmp).then((ok) => {
          if (!ok) {
            fs.rmSync(tmp, {force: true});
            return reject(new Error(`片段切坏了：${path.basename(out)}`));
          }
          // 改名也要兜住：切的过程中素材被 AI 重新生成 / 同一段被并发请求时 tmp 可能已经没了，
          // 不兜住会是未捕获异常、整个工作台服务挂掉
          try {
            fs.renameSync(tmp, out);
          } catch (e) {
            if (!fs.existsSync(out)) return reject(e);
          }
          segOk.add(out);
          resolve(out);
        }).catch(reject);
      }),
    ));
    segJobs.set(out, job);
    return job;
  };

  // 导出参数面板（点「导出」时弹出）：要导出的参数 + 画面来源 + 上一次成片实测参数
  const probe = (file) =>
    new Promise((resolve) =>
      execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,color_transfer,bit_rate,sample_rate,channels:stream_side_data=rotation', '-of', 'json', file], (err, out) => {
        try {
          resolve(err ? null : JSON.parse(out));
        } catch {
          resolve(null);
        }
      }),
    );
  const fpsOf = (r) => {
    const [a, b] = String(r ?? '0/1').split('/').map(Number);
    return b ? Math.round((a / b) * 100) / 100 : a;
  };
  const exportInfo = async (dir, resKey) => {
    const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
    const {width, height, fps, name} = project.meta;
    const key = RESOLUTIONS[resKey] ? resKey : project.exportRes ?? DEFAULT_RES;
    const R = resOf(key);
    const [OW, OH] = [Math.round(width * R.scale), Math.round(height * R.scale)];
    const dur = project.clips.reduce((t, c) => t + Math.max(0, c.out - c.in), 0);
    const used = [...new Set(project.clips.map((c) => c.asset))];
    const sources = [];
    for (const id of used) {
      const a = project.assets[id];
      if (!a) continue;
      const src = a.source && path.resolve(dir, a.source);
      const info = src && fs.existsSync(src) ? await probe(src) : null;
      const v = info?.streams?.find((x) => x.codec_type === 'video');
      const rot = v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
      const hdr = ['arib-std-b67', 'smpte2084'].includes(v?.color_transfer);
      const [w, h] = Math.abs(rot) === 90 ? [v?.height, v?.width] : [v?.width, v?.height];
      sources.push({
        name: a.name ?? id,
        spec: v ? `${w}×${h} · ${fpsOf(v.r_frame_rate)} fps · ${v.codec_name}${hdr ? ' · HDR' : ''} · ${Math.round(Number(info.format.bit_rate) / 1e6)} Mbps` : '找不到原视频',
        use: !v ? '用 1080p 代理导出（画质会差一些）' : hdr ? '先做一份 SDR 母版（HDR 调色，只做一次）' : rot ? '直接用原片（渲染时自动转正）' : '直接用原片',
      });
    }
    // B roll：每段素材原本多大、在这个分辨率里要放大几倍（素材本身不够清楚的，导出再高也不会更清楚，只是放大）
    const brolls = {};
    for (const o of project.overlays ?? []) {
      if (o.hidden || o.type !== 'broll' || !o.params?.asset) continue;
      const p = o.params;
      (brolls[p.asset] ??= {count: 0, dur: 0, fits: []}).count++;
      brolls[p.asset].dur += o.duration;
      brolls[p.asset].fits.push({fit: p.fit ?? 'cover', scale: Math.max(p.scale ?? 1, p.zoomTo ?? 1)});
    }
    const broll = [];
    for (const [id, b] of Object.entries(brolls)) {
      const a = project.assets[id];
      const src = a && path.resolve(dir, a.source ?? a.proxy ?? '');
      const info = src && fs.existsSync(src) ? await probe(src) : null;
      const v = info?.streams?.find((x) => x.codec_type === 'video');
      if (!v) continue;
      const rot = v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
      const [w, h] = Math.abs(rot) === 90 ? [v.height, v.width] : [v.width, v.height];
      // 铺满裁切：按较大的那个比例放大；横屏进竖屏（blurFill）：横画面铺满宽度
      const up = Math.max(...b.fits.map((f) => (f.fit === 'blurFill' ? OW / w : Math.max(OW / w, OH / h)) * f.scale));
      broll.push({
        name: a.name ?? id,
        spec: `${w}×${h}`,
        up: Math.round(up * 10) / 10,
        use: `${b.count} 段 · 共 ${Math.round(b.dur)} 秒`,
      });
    }
    broll.sort((x, y) => y.up - x.up);

    // 上一次导出的成片（用户文件夹里的「<名称>_成片.mp4」，没有就找 exports/ 里最新的）
    let last = null;
    const prodOf = (d) => (fs.existsSync(path.join(d, '05_prod')) || fs.existsSync(path.join(d, '03_raw')) ? path.join(d, '05_prod') : path.join(d, 'prod')); // 分阶段文件夹：成品在 05_prod/，老项目 prod/
    const cands = [project.deliverDir && path.join(prodOf(project.deliverDir), `${name}_成片_${R.label}.mp4`), project.deliverDir && path.join(prodOf(project.deliverDir), `${name}_成片.mp4`)];
    const ex = path.join(dir, 'exports');
    if (fs.existsSync(ex)) cands.push(...fs.readdirSync(ex).filter((f) => f.endsWith('.mp4') && !f.includes('_片段_')).map((f) => path.join(ex, f)));
    const file = cands.find((f) => f && fs.existsSync(f));
    if (file) {
      const info = await probe(file);
      const v = info?.streams?.find((x) => x.codec_type === 'video');
      const au = info?.streams?.find((x) => x.codec_type === 'audio');
      if (info)
        last = {
          file,
          when: fs.statSync(file).mtimeMs,
          size: Number(info.format.size),
          duration: Number(info.format.duration),
          video: v && `${v.width}×${v.height} · ${fpsOf(v.r_frame_rate)} fps · ${v.codec_name.toUpperCase()} · ${v.pix_fmt} · ${(Number(v.bit_rate) / 1e6).toFixed(1)} Mbps`,
          audio: au && `${au.codec_name.toUpperCase()} · ${Math.round(Number(au.bit_rate) / 1000)} kbps · ${Number(au.sample_rate) / 1000} kHz · ${au.channels === 2 ? '立体声' : `${au.channels} 声道`}`,
        };
    }
    const lufs = project.loudness ?? EXPORT.lufs;
    return {
      duration: dur,
      res: key,
      resolutions: Object.entries(RESOLUTIONS).map(([k, r]) => ({key: k, label: r.label, note: r.note, size: `${Math.round(width * r.scale)}×${Math.round(height * r.scale)}`})),
      video: [
        ['分辨率', `${OW}×${OH}${OH > OW ? '（竖屏）' : ''} · ${R.label}${R.scale > 1 ? '（文字、动效按这个尺寸画，不是放大）' : ''}`],
        ['帧率', `${fps} fps`],
        ['编码', EXPORT.hw ? `H.264 · 硬件编码（VideoToolbox）· ${R.bitrate.replace('M', ' Mbps')}` : `H.264 · CRF ${EXPORT.crf} · ${EXPORT.x264Preset}`],
        ['色彩', `${EXPORT.color} · ${EXPORT.pixFmt} 8bit`],
        ['B roll', '用原素材（不是工作台里的预览版）'],
      ],
      audio: [
        ['编码', `${EXPORT.audioCodec.toUpperCase()} · ${EXPORT.audioBitrate.replace('k', ' kbps')} · ${EXPORT.sampleRate / 1000} kHz`],
        ['响度', project.loudness === false ? `不归一 · 人声 ${(20 * Math.log10(project.voiceGain ?? 1)).toFixed(1)} dB · 音乐音效 ${(20 * Math.log10(project.bedGain ?? 1)).toFixed(1)} dB · 限幅 ${EXPORT.truePeak} dBTP` : `${lufs} LUFS · 峰值 ≤ ${EXPORT.truePeak} dBTP`],
        ['人声', project.assets[used[0]]?.voice ? `单独处理过的人声轨（压缩 ${project.assets[used[0]].voiceParams?.ratio ?? ''}:1 → ${project.assets[used[0]].voiceParams?.target ?? ''} LUFS，voice-proc.mjs）` : project.assets[used[0]]?.audio ? '外录音频（已和画面对齐）' : '视频自带声音'],
        ['混音', [(project.musicCues?.length || project.music) && '背景音乐', project.sfx?.length && `${project.sfx.length} 个音效`].filter(Boolean).join(' + ') || '无'],
      ],
      sources,
      broll,
      output: project.deliverDir ? path.join(prodOf(project.deliverDir), `${name}_成片_${R.label}.mp4`) : path.join(dir, 'exports'),
      last,
    };
  };

  const serveFile = (req, res, file) => {
    if (!fs.existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    const {size} = fs.statSync(file);
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-cache');
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.setHeader('Content-Length', end - start + 1);
      fs.createReadStream(file, {start, end}).pipe(res);
    } else {
      res.setHeader('Content-Length', size);
      fs.createReadStream(file).pipe(res);
    }
  };

  return {
    name: 'studio-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://x');
        const parts = url.pathname.split('/').slice(1).map(decodeURIComponent);
        try {
          // /files/<项目>/<相对路径>
          // 剪辑流程文档
          if (parts[0] === 'guide') return serveFile(req, res, path.resolve(ROOT, '../guide.html'));
          if (parts[0] === 'style-files') {
            const file = path.resolve(STYLES, parts.slice(1).join('/'));
            if (!file.startsWith(STYLES + path.sep)) throw new Error('bad path');
            return serveFile(req, res, file);
          }
          if (parts[0] === 'files') {
            const dir = projectDir(parts[1]);
            const rest = parts.slice(2);
            if (/^@v\d+$/.test(rest[0])) rest.shift(); // 媒体版本号，只是为了让浏览器换缓存
            // 波形图 /files/<项目>/@wave/<项目内音频路径>.png（时间线音乐轨显示用，缓存在 media/waves/）
            if (rest[0] === '@wave') {
              const rel = rest.slice(1).join('/').replace(/\.png$/, '');
              const src = path.resolve(dir, rel);
              if (!src.startsWith(dir + path.sep) || !fs.existsSync(src)) throw new Error('bad wave');
              const out = path.join(dir, 'media', 'waves', `${rel.replace(/[\/\\]/g, '__')}.png`);
              if (!fs.existsSync(out)) {
                fs.mkdirSync(path.dirname(out), {recursive: true});
                const dur = Number((await new Promise((r) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], (e, o) => r(o || '0')))).toString().trim().replace(/,+$/, '')) || 1;
                await new Promise((resolve) => execFile('ffmpeg', ['-v', 'error', '-y', '-i', src, '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=${Math.ceil(dur) * 40}x80:colors=#9ad1ff:scale=sqrt`, '-frames:v', '1', out], () => resolve()));
              }
              return serveFile(req, res, out);
            }
            // 单帧缩略图 /files/<项目>/@frame/<素材id>/<秒>.jpg（时间线 B roll 轨显示用，切好缓存在 media/frames/）
            if (rest[0] === '@frame') {
              const m = rest[2]?.match(/^(\d+(?:\.\d+)?)\.jpg$/);
              if (!m || !/^[\w-]+$/.test(rest[1])) throw new Error('bad frame');
              const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
              const asset = project.assets?.[rest[1]];
              const rel = asset && (asset.preview ?? asset.proxy);
              if (!rel) throw new Error('no asset');
              const out = path.join(dir, 'media', 'frames', `${rest[1]}_${m[1]}.jpg`);
              if (!fs.existsSync(out)) {
                fs.mkdirSync(path.dirname(out), {recursive: true});
                await new Promise((resolve) => execFile('ffmpeg', ['-v', 'error', '-y', '-ss', m[1], '-i', path.resolve(dir, rel), '-frames:v', '1', '-vf', 'scale=-2:96', '-q:v', '5', out], () => resolve()));
              }
              return serveFile(req, res, out);
            }
            // 预览用的垫底静帧 /files/<项目>/@poster/<素材id>/<秒>.jpg（540 宽）：B roll 的 <video> 还没画出第一帧时先显示它，不露口播
            if (rest[0] === '@poster') {
              const m = rest[2]?.match(/^(\d+(?:\.\d+)?)\.jpg$/);
              if (!m || !/^[\w-]+$/.test(rest[1])) throw new Error('bad poster');
              const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
              const asset = project.assets?.[rest[1]];
              const rel = asset && (asset.preview ?? asset.proxy ?? asset.source);
              if (!rel) throw new Error('no asset');
              const out = path.join(dir, 'media', 'frames', `poster_${rest[1]}_${m[1]}.jpg`);
              if (!fs.existsSync(out)) {
                fs.mkdirSync(path.dirname(out), {recursive: true});
                await new Promise((resolve) => execFile('ffmpeg', ['-v', 'error', '-y', '-ss', m[1], '-i', path.resolve(dir, rel), '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out], () => resolve()));
              }
              return serveFile(req, res, out);
            }
            if (rest[0] === '@seg') {
              const m = rest[2]?.match(/^(\d+)_(\d+)\.mp4$/);
              if (!m || !/^[\w-]+$/.test(rest[1])) throw new Error('bad seg');
              return serveFile(req, res, await makeSeg(dir, rest[1], Number(m[1]), Number(m[2])));
            }
            const file = path.resolve(dir, rest.join('/'));
            if (!file.startsWith(dir + path.sep)) throw new Error('bad path');
            return serveFile(req, res, file);
          }
          if (parts[0] !== 'api') return next();

          // ---- 全局 ----
          if (parts[1] === 'projects' && parts.length === 2) return send(res, listProjects());
          if (parts[1] === 'projects' && parts[2] === 'create' && req.method === 'POST') {
            const {name, videos = [], references = [], audios = [], style = null} = await readBody(req);
            const dir = projectDir(name.trim());
            const v = videos.map(expandHome).filter(Boolean);
            const r = references.map(expandHome).filter(Boolean);
            const au = audios.map(expandHome).filter(Boolean);
            const missing = [...v, ...r, ...au].filter((f) => !fs.existsSync(f));
            if (missing.length) return send(res, {error: `找不到文件：${missing.join('，')}`}, 400);
            fs.mkdirSync(path.join(dir, '参考'), {recursive: true});
            fs.writeFileSync(path.join(dir, 'sources.json'), JSON.stringify({videos: v, audios: au, references: r, style}, null, 2));
            if (!v.length) spawn('open', [dir]);
            return send(res, {ok: true, name: name.trim()});
          }
          if (parts[1] === 'styles' && parts.length === 2) return send(res, listStyles());
          // 存为预设：写进 styles/<风格包>/presets.json（同名覆盖）
          if (parts[1] === 'styles' && parts[2] === 'preset' && req.method === 'POST') {
            // 写进 styles/<风格包>/<名字>/preset.json，然后在后台生成预览图/视频和 index.html
            const {pack, preset, packName, project} = await readBody(req);
            if (!/^[\w-]+$/.test(pack)) throw new Error('风格包 id 只能用英文、数字、- 和 _');
            const name = preset.name.trim();
            if (!name || /[\\/]|^\./.test(name)) throw new Error('预设名不能包含 / 或以 . 开头');
            const packFile = path.join(STYLES, pack, 'pack.json');
            fs.mkdirSync(path.join(STYLES, pack, name), {recursive: true});
            if (!fs.existsSync(packFile)) fs.writeFileSync(packFile, JSON.stringify({id: pack, name: packName || pack, order: []}, null, 2) + '\n');
            const motion = ['titleCard', 'medallions', 'filmBurn'].includes(preset.type);
            const {at, ...rest} = preset;
            fs.writeFileSync(
              path.join(STYLES, pack, name, 'preset.json'),
              JSON.stringify({...rest, name, motion, demo: project ? {project, at: at ?? 0} : undefined}, null, 2) + '\n',
            );
            runJob(project ?? '_styles', 'style-preview', 'node', ['scripts/style-preview.mjs', pack, name]);
            return send(res, {ok: true});
          }
          if (parts[1] === 'reveal' && req.method === 'POST') {
            const {file} = await readBody(req);
            spawn('open', fs.statSync(file).isDirectory() ? [file] : ['-R', file]);
            return send(res, {ok: true});
          }

          // ---- 单个项目：/api/p/<项目>/... ----
          if (parts[1] !== 'p') return send(res, {error: 'not found'}, 404);
          const name = parts[2];
          const dir = projectDir(name);
          const p = parts.slice(3).join('/');
          if (p === 'events') {
            res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive'});
            res.write(': hi\n\n');
            clients.set(res, name);
            if (fs.existsSync(path.join(dir, 'project.json'))) watchProject(name);
            req.on('close', () => clients.delete(res));
            return;
          }
          if (p === 'activity') {
            const file = path.join(dir, 'activity.json');
            return send(res, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
          }
          if (p === 'project' || p === 'feedback') {
            const file = path.join(dir, `${p}.json`);
            if (req.method === 'PUT') {
              const text = JSON.stringify(await readBody(req), null, 2) + '\n';
              lastWritten.set(file, text);
              fs.writeFileSync(file, text);
              return send(res, {ok: true});
            }
            if (!fs.existsSync(file)) return send(res, {error: 'not initialized'}, 404);
            const text = fs.readFileSync(file, 'utf8');
            lastWritten.set(file, text);
            return send(res, JSON.parse(text));
          }
          // 反馈里粘贴 / 拖进来的图片：原样存到 <项目>/feedback/，返回相对项目目录的路径
          if (p === 'upload' && req.method === 'POST') {
            const ext = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'}[req.headers['content-type']];
            if (!ext) return send(res, {error: '只支持 png / jpg / gif / webp 图片'}, 400);
            const chunks = [];
            let size = 0;
            for await (const c of req) {
              size += c.length;
              if (size > 30e6) return send(res, {error: '图片太大（超过 30MB）'}, 400);
              chunks.push(c);
            }
            const d = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            const rel = `feedback/${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
            fs.mkdirSync(path.join(dir, 'feedback'), {recursive: true});
            fs.writeFileSync(path.join(dir, rel), Buffer.concat(chunks));
            return send(res, {path: rel});
          }
          // 素材库导入：视频 / 图片 / 音频文件拖进素材面板或点「导入」，存到 <项目>/media/import/，
          // 返回登记好的素材（前端写进 project.assets）。视频 kind 'broll'、图片带 image、音频 kind 'audio'；
          // 浏览器放不了的音频（aif / aiff / caf / wma）转 m4a，放不了的视频（mkv / avi）转 mp4
          if (p === 'import' && req.method === 'POST') {
            const orig = decodeURIComponent(String(req.headers['x-filename'] ?? 'file'));
            const ext = path.extname(orig).toLowerCase();
            const IMG = /^\.(jpe?g|png|webp|gif)$/, VID = /^\.(mp4|mov|m4v|webm|mkv|avi)$/, AUD = /^\.(mp3|m4a|wav|aac|flac|ogg|aif|aiff|aifc|caf|wma|opus)$/;
            const kind = IMG.test(ext) ? 'image' : VID.test(ext) ? 'video' : AUD.test(ext) ? 'audio' : null;
            if (!kind) return send(res, {error: `不支持的文件格式：${ext || '无扩展名'}`}, 400);
            const idir = path.join(dir, 'media/import');
            fs.mkdirSync(idir, {recursive: true});
            const base = path.basename(orig, path.extname(orig)).replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'file';
            const tmp = path.join(idir, `.upload_${Date.now()}${ext}`);
            const ws = fs.createWriteStream(tmp);
            for await (const c of req) ws.write(c);
            await new Promise((r) => ws.end(r));
            const native = kind === 'image' || (kind === 'video' ? /^\.(mp4|mov|m4v|webm)$/.test(ext) : /^\.(mp3|m4a|wav|aac|flac|ogg)$/.test(ext));
            const outExt = native ? ext : kind === 'video' ? '.mp4' : '.m4a';
            let name = base, k = 1;
            while (fs.existsSync(path.join(idir, name + outExt))) name = `${base}_${++k}`;
            const out = path.join(idir, name + outExt);
            if (native) fs.renameSync(tmp, out);
            else {
              const args = kind === 'video' ? ['-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k'] : ['-vn', '-c:a', 'aac', '-b:a', '256k'];
              const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, ...args, out]);
              fs.rmSync(tmp, {force: true});
              if (r.status !== 0) return send(res, {error: '转码失败：' + String(r.stderr).slice(0, 200)}, 500);
            }
            const rel = path.relative(dir, out).split(path.sep).join('/');
            const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', out]);
            const info = JSON.parse(String(pr.stdout) || '{}');
            const v = (info.streams ?? []).find((x) => x.codec_type === 'video');
            const dur = Math.round(parseFloat(info.format?.duration ?? '0') * 1000) / 1000;
            const asset =
              kind === 'image'
                ? {name: base + ext, kind: 'broll', source: rel, proxy: rel, image: rel, width: v?.width ?? 1080, height: v?.height ?? 1920, duration: 5, imported: true}
                : kind === 'video'
                  ? {name: base + ext, kind: 'broll', source: rel, proxy: rel, width: v?.width ?? 1920, height: v?.height ?? 1080, duration: dur, imported: true}
                  : {name: base + ext, kind: 'audio', source: rel, proxy: rel, duration: dur, imported: true};
            return send(res, {asset});
          }
          // 拖进来的背景音乐：存到 <项目>/media/music/，浏览器放不了的格式（aif / aiff / wma / caf…）转成 m4a；
          // 返回 {path, duration, name}。文件名放在 X-Filename 头里（encodeURIComponent）
          if (p === 'music' && req.method === 'POST') {
            const orig = decodeURIComponent(String(req.headers['x-filename'] ?? 'music'));
            const ext = path.extname(orig).toLowerCase();
            if (!/^\.(mp3|m4a|wav|aac|flac|ogg|aif|aiff|aifc|caf|wma|opus|mp4|mov)$/.test(ext)) return send(res, {error: `不支持的音乐格式：${ext || '无扩展名'}（支持 mp3 / m4a / wav / aac / flac / ogg / aif / aiff）`}, 400);
            const chunks = [];
            let size = 0;
            for await (const c of req) {
              size += c.length;
              if (size > 500e6) return send(res, {error: '音乐文件太大（超过 500MB）'}, 400);
              chunks.push(c);
            }
            const base = path.basename(orig, path.extname(orig)).replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'music';
            const mdir = path.join(dir, 'media/music');
            fs.mkdirSync(mdir, {recursive: true});
            let name = base, k = 1;
            const native = /^\.(mp3|m4a|wav|aac|flac|ogg)$/.test(ext);
            const outExt = native ? ext : '.m4a';
            while (fs.existsSync(path.join(mdir, name + outExt))) name = `${base}_${++k}`;
            const out = path.join(mdir, name + outExt);
            if (native) fs.writeFileSync(out, Buffer.concat(chunks));
            else {
              const tmp = path.join(mdir, `.upload_${Date.now()}${ext}`);
              fs.writeFileSync(tmp, Buffer.concat(chunks));
              const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-vn', '-c:a', 'aac', '-b:a', '256k', out]);
              fs.rmSync(tmp, {force: true});
              if (r.status !== 0) return send(res, {error: '音乐转码失败：' + String(r.stderr).slice(0, 200)}, 500);
            }
            const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]);
            const duration = Math.round(parseFloat(String(pr.stdout)) * 1000) / 1000 || 0;
            return send(res, {path: path.relative(dir, out).split(path.sep).join('/'), duration, name: base});
          }
          if (p === 'export-info') return send(res, await exportInfo(dir, url.searchParams.get('res')));
          if (p === 'info') return send(res, {dir, hasScript: fs.existsSync(path.join(dir, '文稿.html')), ...listProjects().find((x) => x.name === name)});
          if (p === 'transcripts') {
            const tdir = path.join(dir, 'transcripts');
            const out = {};
            if (fs.existsSync(tdir))
              for (const f of fs.readdirSync(tdir).filter((f) => f.endsWith('.json')))
                out[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(tdir, f), 'utf8'));
            return send(res, out);
          }
          if (p === 'jobs') {
            // 命令行启动的导出：页面刚打开时 fs.watch 还没收到过事件，直接读一次进度文件
            const pf = path.join(dir, 'exports', '.progress.json');
            const key = `${name}:render`;
            if (fs.existsSync(pf) && !(jobs[key]?.child && jobs[key].status === 'running')) {
              try {
                const st = JSON.parse(fs.readFileSync(pf, 'utf8'));
                if (st.status !== 'running' || !st.pid || isAlive(st.pid)) jobs[key] = {...st, id: 'render', project: name, log: st.log ?? ''};
              } catch {}
            }
            return send(res, Object.fromEntries(Object.values(jobs).filter((j) => j.project === name).map((j) => [j.id, j])));
          }
          if (p === 'jobs/init' && req.method === 'POST') {
            runJob(name, 'init', 'node', ['scripts/prepare.mjs', dir, '--transcribe'], () => watchProject(name));
            return send(res, {ok: true});
          }
          if (p === 'jobs/transcribe' && req.method === 'POST') {
            const {asset} = await readBody(req);
            const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
            const args = ['tools/transcribe.py', path.join(dir, project.assets[asset].proxy), path.join(dir, 'transcripts', `${asset}.json`)];
            if (project.transcribeHint) args.push('--hint', project.transcribeHint);
            fs.mkdirSync(path.join(dir, 'transcripts'), {recursive: true});
            runJob(name, `transcribe:${asset}`, 'python3', args, () => broadcast(name, 'transcripts', {asset}));
            return send(res, {ok: true});
          }
          if (p === 'jobs/render' && req.method === 'POST') {
            const {res: r} = await readBody(req).catch(() => ({}));
            runJob(name, 'render', 'node', ['scripts/render.mjs', dir, ...(RESOLUTIONS[r] ? ['--res', r] : [])]);
            return send(res, {ok: true});
          }
          send(res, {error: 'not found'}, 404);
        } catch (e) {
          send(res, {error: String(e)}, 500);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), phoneShare(), studioApi()],
  publicDir: false,
  // STUDIO_STABLE=1：给正在看片的人用的稳定实例 —— 不热更新（别人改工作台代码不会自动刷新这个页面），
  // 但源码照常监听：自己刷新页面时一定拿到最新代码（不监听的话会一直用旧缓存，新动效显示不出来、点了还会白屏）
  // 固定监听 127.0.0.1：只监听 localhost 时 Node 可能只绑 IPv6 的 ::1，http://127.0.0.1:5173 就打不开（localhost 浏览器会自动回落到 127.0.0.1，两个地址都能用）
  server: process.env.STUDIO_STABLE
    ? {host: '127.0.0.1', hmr: false, watch: {ignored: ['**/projects/**']}, fs: {allow: [ROOT]}}
    : // hmr.overlay=false：AI 改代码改到一半有语法错时，不用错误页盖住整个工作台，继续跑上一版能用的代码（错误在控制台）
      {host: '127.0.0.1', hmr: {overlay: false, host: '127.0.0.1', clientPort: 5173}, watch: {ignored: ['**/projects/**']}, fs: {allow: [ROOT]}},
});
