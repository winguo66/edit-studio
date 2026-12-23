import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {randomBytes, createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import qrcode from './vendor/qrcode.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJECTS = path.resolve(ROOT, '../projects');
export const lanAddresses = () => Object.entries(os.networkInterfaces())
  .sort(([a], [b]) => (a === 'en0' ? -1 : b === 'en0' ? 1 : a.localeCompare(b)))
  .flatMap(([name, addresses]) => /^(utun|lo|docker|veth|bridge)/.test(name) ? [] : addresses)
  .filter((a) => !a.internal && (a.family === 'IPv4' || a.family === 4))
  .map((a) => a.address)
  .filter((ip, i, all) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) && all.indexOf(ip) === i);

export const allowedPhonePath = (pathname, project) => {
  let parts;
  try { parts = pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { return false; }
  if (parts.some((p) => p === '.' || p === '..' || /[/\\\0]/.test(p))) return false;
  if (parts[0] === 'api') return parts.length === 4 && parts[1] === 'p' && parts[2] === project && ['project', 'events'].includes(parts[3]);
  if (parts[0] !== 'files' || parts[1] !== project) return false;
  const rest = parts.slice(2);
  if (/^@v\d+$/.test(rest[0])) rest.shift();
  return ['media', '@seg', '@poster'].includes(rest[0]) && rest.length > 1;
};

const json = (res, value, status = 200) => {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(value));
};
const HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><title>手机观看 · 剪辑工作台</title><link rel="stylesheet" href="/phone.css"></head><body><div id="root"></div><script type="module" src="/phone.js"></script></body></html>`;


// ---- 手机流畅版：电脑在后台把当前剪辑渲成一个 540×960 的 MP4，手机只播这一个文件----
// 手机上实时合成整条时间线（上百个片段 + B roll + 几条人声轨）解码扛不住，会卡；单个 MP4 交给手机系统播放器最流畅。
// 只在有手机在看的时候渲（手机页每几秒查一次状态）；项目改了就重渲，渲好之前继续放上一版。工作台在导出时先等它导完。
const cuts = new Map();
const cutPaths = (project) => {
  const dir = path.join(PROJECTS, project, 'media', 'phone');
  return {dir, file: path.join(dir, 'cut.mp4'), next: path.join(dir, 'cut.next.mp4'), meta: path.join(dir, 'cut.json')};
};
const projectHash = (project) => createHash('sha1').update(fs.readFileSync(path.join(PROJECTS, project, 'project.json'))).digest('hex').slice(0, 16);
const exportRunning = (project) => {
  try {
    const st = JSON.parse(fs.readFileSync(path.join(PROJECTS, project, 'exports', '.progress.json'), 'utf8'));
    if (st.status !== 'running') return false;
    try { process.kill(st.pid, 0); return true; } catch { return false; }
  } catch { return false; }
};
const cutState = (project) => {
  if (!cuts.has(project)) {
    const p = cutPaths(project);
    let readyHash = null;
    try { if (fs.existsSync(p.file)) readyHash = JSON.parse(fs.readFileSync(p.meta, 'utf8')).hash; } catch {}
    cuts.set(project, {status: readyHash ? 'ready' : 'idle', readyHash, renderHash: null, progress: 0, error: '', timer: null, child: null});
  }
  return cuts.get(project);
};
const startCut = (project) => {
  const st = cutState(project);
  st.timer = null;
  if (st.child) return;
  if (exportRunning(project)) { st.status = 'waiting'; st.timer = setTimeout(() => startCut(project), 20000); return; }
  const p = cutPaths(project);
  fs.mkdirSync(p.dir, {recursive: true});
  const hash = projectHash(project);
  Object.assign(st, {status: 'rendering', renderHash: hash, progress: 0, error: '', startedAt: Date.now()});
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts/render.mjs'), project, '--phone-out', p.next], {cwd: path.resolve(ROOT, '..'), stdio: ['ignore', 'pipe', 'pipe'], detached: false});
  st.child = child;
  let tail = '';
  const onData = (d) => {
    const s = String(d);
    tail = (tail + s).slice(-2000);
    const m = s.match(/progress ([\d.]+)\s*$/m);
    if (m) st.progress = Number(m[1]);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('exit', (code) => {
    st.child = null;
    if (code === 0 && fs.existsSync(p.next)) {
      fs.renameSync(p.next, p.file);
      fs.writeFileSync(p.meta, JSON.stringify({hash, at: Date.now()}));
      Object.assign(st, {status: 'ready', readyHash: hash, progress: 1});
      if (projectHash(project) !== hash) ensureCut(project); // 渲的过程中又改了：接着渲新版
    } else {
      Object.assign(st, {status: 'error', error: tail.split('\n').filter((l) => /error|Error/.test(l)).slice(-2).join(' ') || `渲染失败（${code}）`});
    }
  });
};
const ensureCut = (project) => {
  const st = cutState(project);
  const hash = projectHash(project);
  if (st.readyHash === hash || st.child || st.timer) return st;
  // 第一次立刻渲；之后改动攒 15 秒再渲（连续改动只渲最后一版）
  st.status = st.readyHash ? 'pending' : 'rendering';
  st.timer = setTimeout(() => startCut(project), st.readyHash ? 15000 : 0);
  return st;
};
const cutInfo = (project) => {
  const st = ensureCut(project);
  const hash = projectHash(project);
  return {status: st.status, progress: st.progress, error: st.error, current: st.readyHash === hash, ready: !!st.readyHash, url: st.readyHash ? `/files/${encodeURIComponent(project)}/media/phone/cut.mp4?h=${st.readyHash}` : null, startedAt: st.startedAt ?? null};
};
const killCuts = () => { for (const st of cuts.values()) { try { st.child?.kill('SIGTERM'); } catch {} if (st.timer) clearTimeout(st.timer); } };

// 手机入口单独监听局域网；编辑服务器仍保持本机访问。
// 二维码授权一个项目，手机只能读取该项目的预览数据与媒体。
export default function phoneShare() {
  let gateway, starting, vite, port, bundlePromise, bundleSignature, files = new Map();
  const sessions = new Map();
  const silentVideos = new Map();
  let mediaDir;
  const exec = promisify(execFile);
  const servePicture = async (req, res, project, assetId) => {
    const dir = path.join(PROJECTS, project);
    const data = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
    const asset = data.assets?.[assetId];
    const source = asset && path.resolve(dir, asset.preview ?? asset.proxy ?? '');
    if (!source || !source.startsWith(dir + path.sep) || !fs.existsSync(source)) return json(res, {error: '预览素材暂时不可用。'}, 404);
    const stat = fs.statSync(source);
    const key = `${project}/${assetId}/${stat.size}/${stat.mtimeMs}`;
    if (!silentVideos.has(key)) {
      mediaDir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'studio-phone-pictures-'));
      const out = path.join(mediaDir, randomBytes(12).toString('hex') + '.mp4');
      silentVideos.set(key, exec('ffmpeg', ['-v', 'error', '-y', '-i', source, '-map', '0:v:0', '-an', '-c:v', 'copy', '-movflags', '+faststart', out]).then(() => out).catch((e) => {silentVideos.delete(key); throw e;}));
    }
    const file = await silentVideos.get(key);
    const size = fs.statSync(file).size;
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    let start = 0, end = size - 1;
    if (req.headers.range && !range) {res.writeHead(416, {'Content-Range': `bytes */${size}`}); return res.end();}
    if (range) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start < 0 || start >= size || (!range[1] && !range[2])) {res.writeHead(416, {'Content-Range': `bytes */${size}`}); return res.end();}
    }
    res.writeHead(range ? 206 : 200, {'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-cache', ...(range ? {'Content-Range': `bytes ${start}-${end}/${size}`} : {})});
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file, {start, end});
    stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
  };
  const sockets = new Set();
  const stamp = () => {
    const out = [];
    const visit = (dir) => {
      for (const item of fs.readdirSync(dir, {withFileTypes: true})) {
        const f = path.join(dir, item.name);
        if (item.isDirectory()) visit(f);
        else if (/\.(jsx?|css)$/.test(f)) out.push(`${f}:${fs.statSync(f).mtimeMs}`);
      }
    };
    visit(path.join(ROOT, 'src/remotion'));
    for (const f of ['src/phone.jsx', 'src/phone.css']) out.push(fs.statSync(path.join(ROOT, f)).mtimeMs);
    return out.join('|');
  };
  const bundlePhone = async () => {
    const signature = stamp();
    if (bundlePromise && signature === bundleSignature) return bundlePromise;
    bundleSignature = signature;
    bundlePromise = build({entryPoints: [path.join(ROOT, 'src/phone.jsx')], outfile: path.join(ROOT, '.phone-build/phone.js'), bundle: true, jsx: 'automatic', write: false, format: 'esm', minify: true, target: ['safari15', 'chrome100'], define: {'process.env.NODE_ENV': '"production"'}, loader: {'.ttf': 'file', '.otf': 'file', '.woff': 'file', '.woff2': 'file'}, assetNames: 'assets/[name]-[hash]', publicPath: '/'})
      .then((result) => { files = new Map(result.outputFiles.map((f) => [`/${path.relative(path.join(ROOT, '.phone-build'), f.path).split(path.sep).join('/')}`, f.contents])); })
      .catch((error) => { bundlePromise = null; throw error; });
    return bundlePromise;
  };
  const forward = (req, res) => {
    const upstream = http.request({hostname: '127.0.0.1', port: vite.httpServer.address().port, path: req.url, method: req.method, headers: {...(req.headers.range ? {range: req.headers.range} : {}), host: '127.0.0.1', 'accept-encoding': 'identity'}}, (response) => {
      res.writeHead(response.statusCode, {...response.headers, 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer'});
      response.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) json(res, {error: '电脑工作台暂时不可用，请稍后重试。'}, 502); else res.destroy(); });
    res.on('close', () => upstream.destroy());
    upstream.end();
  };
  const handle = async (req, res) => {
    try {
      const url = new URL(req.url, 'http://phone');
      if (!['GET', 'HEAD'].includes(req.method)) return json(res, {error: '手机入口仅供观看。'}, 405);
      const match = url.pathname.match(/^\/watch\/([a-f0-9]{32})\/?$/);
      if (match) {
        const session = sessions.get(match[1]);
        if (!session) return json(res, {error: '链接已失效，请重新扫描工作台的二维码。'}, 401);
        res.writeHead(302, {'Set-Cookie': `studio_phone=${match[1]}; HttpOnly; SameSite=Strict; Path=/`, Location: `/?p=${encodeURIComponent(session.project)}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'});
        return res.end();
      }
      const cookie = req.headers.cookie?.match(/(?:^|;\s*)studio_phone=([a-f0-9]{32})(?:;|$)/)?.[1];
      const session = cookie && sessions.get(cookie);
      if (!session) return json(res, {error: '请先扫描电脑工作台里的“手机观看”二维码。'}, 401);
      if (url.pathname === '/') {
        if (url.searchParams.get('p') !== session.project) return json(res, {error: '此链接只对应扫码时的项目。'}, 403);
        await bundlePhone();
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'});
        return res.end(req.method === 'HEAD' ? undefined : HTML);
      }
      if (url.pathname === '/phone.js') await bundlePhone();
      if (files.has(url.pathname)) {
        const content = files.get(url.pathname);
        const type = url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : 'application/octet-stream';
        res.writeHead(200, {'Content-Type': type, 'Content-Length': content.length, 'Cache-Control': 'no-cache'});
        return res.end(req.method === 'HEAD' ? undefined : content);
      }
      if (url.pathname === `/api/p/${encodeURIComponent(session.project)}/phone-cut` || decodeURIComponent(url.pathname) === `/api/p/${session.project}/phone-cut`) return json(res, cutInfo(session.project));
      const picture = url.pathname.match(/^\/files\/([^/]+)\/(?:@v\d+\/)?@phone-video\/([A-Za-z0-9_-]+)\.mp4$/);
      if (picture && decodeURIComponent(picture[1]) === session.project) return servePicture(req, res, session.project, picture[2]);
      if (!allowedPhonePath(url.pathname, session.project)) return json(res, {error: '此入口仅提供当前项目的观看内容。'}, 403);
      return forward(req, res);
    } catch (e) { if (!res.headersSent) json(res, {error: String(e.message)}, 500); else res.destroy(); }
  };
  const start = () => starting ??= (async () => {
    await bundlePhone();
    for (let n = 5174; n <= 5184; n++) {
      const candidate = http.createServer(handle);
      try {
        await new Promise((resolve, reject) => { candidate.once('error', reject); candidate.listen(n, '0.0.0.0', resolve); });
        gateway = candidate; port = n;
        gateway.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
        gateway.on('error', (e) => vite.config.logger.error(`手机观看：${e.message}`));
        return;
      } catch (e) { candidate.close(); if (e.code !== 'EADDRINUSE') throw e; }
    }
    throw new Error('手机观看端口已被占用，请稍后重试。');
  })().catch((e) => { starting = null; throw e; });
  return {
    name: 'studio-phone-share',
    configureServer(server) {
      vite = server;
      server.httpServer.once('close', () => { killCuts(); for (const socket of sockets) socket.destroy(); gateway?.close(); sessions.clear(); if (mediaDir) fs.rmSync(mediaDir, {recursive: true, force: true}); });
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://studio');
        const match = url.pathname.match(/^\/api\/p\/([^/]+)\/phone-share$/);
        if (!match) return next();
        if (req.method !== 'POST') return json(res, {error: '请在工作台打开手机观看。'}, 405);
        try {
          const project = decodeURIComponent(match[1]);
          if (!project || /[/\\\0]/.test(project) || project.startsWith('.') || !fs.existsSync(path.join(PROJECTS, project, 'project.json'))) return json(res, {error: '项目不存在。'}, 404);
          const addresses = lanAddresses();
          if (!addresses.length) return json(res, {error: '请先把电脑连接到 Wi-Fi，再打开手机观看。'}, 503);
          await start();
          let token = [...sessions].find(([, value]) => value.project === project)?.[0];
          if (!token) { token = randomBytes(16).toString('hex'); sessions.set(token, {project}); }
          ensureCut(project); // 扫码时就开始渲流畅版
          json(res, {project, links: addresses.map((address) => {
            const link = `http://${address}:${port}/watch/${token}`;
            const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
            return {address, url: link, qr: qr.createDataURL(5, 20)};
          })});
        } catch (e) { json(res, {error: `手机观看暂时无法开启：${e.message}`}, 500); }
      });
    },
  };
}
