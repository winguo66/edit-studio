// 脚本共用：解析项目目录、打包 Remotion
import {bundle} from '@remotion/bundler';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const STUDIO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// 参数可以是项目目录，也可以是 projects/ 下的项目名
export function resolveProject(arg) {
  if (!arg) throw new Error('需要项目目录或项目名，例如：node scripts/render.mjs 我的视频');
  const dir = fs.existsSync(arg) ? path.resolve(arg) : path.resolve(STUDIO, '../projects', arg);
  if (!fs.existsSync(dir)) throw new Error(`找不到项目：${arg}`);
  return dir;
}

export const readProject = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));

// 交付目录：用户自己的文件夹（原视频所在的地方）。成片、文稿.html 这类给用户看的东西放这里；
// 代理、转写、JSON 这些生产文件留在工作台的项目文件夹。可在 project.json 里用 deliverDir 指定。
const STAGES = ['01_research', '02_script', '03_raw', '04_design', '05_prod', '06_review'];
export function deliverDir(dir) {
  const project = readProject(dir);
  if (project.deliverDir) return project.deliverDir;
  const src = path.join(dir, 'sources.json');
  const first = fs.existsSync(src) ? JSON.parse(fs.readFileSync(src, 'utf8')).videos?.[0] : null;
  if (!first) return null;
  // 素材在 03_raw/camera/ 这种分阶段子文件夹里：用户文件夹 = 带数字前缀的那一层的上一级
  const parts = first.split(path.sep);
  const i = parts.findIndex((p) => STAGES.includes(p)); // 只认阶段文件夹名，别把 02_video_create 这种上级目录当成阶段
  return i > 0 ? parts.slice(0, i).join(path.sep) : path.dirname(first);
}

// 用户文件夹的分阶段结构：01_research / 02_script / 03_raw / 04_design / 05_prod / 06_review（项目自己的复盘；跨期复盘在系列一级 <系列>/复盘/复盘.html）
// 文稿（文稿.html、文稿预览/、音效标记.srt）交付到 02_script/，成品（成片、封面、分轨、剪映素材）到 05_prod/。
// 老项目没有这套文件夹时：02_script 退回用户文件夹根，05_prod 退回 prod/（两个都是「有就用、没有就建」）
export function docDir(dir) {
  const d = deliverDir(dir);
  if (!d || !fs.existsSync(d)) return null;
  const s = path.join(d, '02_script');
  if (fs.existsSync(s) || fs.existsSync(path.join(d, '03_raw'))) {
    fs.mkdirSync(s, {recursive: true});
    return s;
  }
  return d;
}
export function prodDir(dir) {
  const d = deliverDir(dir);
  if (!d || !fs.existsSync(d)) return null;
  const p = fs.existsSync(path.join(d, '05_prod')) || fs.existsSync(path.join(d, '03_raw')) ? path.join(d, '05_prod') : path.join(d, 'prod');
  fs.mkdirSync(p, {recursive: true});
  return p;
}

// 打包时把项目目录当作 public 目录，素材用 staticFile('media/…') 访问。
// symlinkPublicDir：用链接代替复制（以前每次导出都要把整个项目文件夹连同几百 MB 的代理复制一遍）
// 打包产物在系统临时目录，脚本退出时删掉（以前不删，每次留下一整份项目拷贝，攒到过 41 GB）
export async function bundleFor(dir) {
  const serveUrl = await bundle({entryPoint: path.join(STUDIO, 'src/remotion/index.jsx'), publicDir: dir, symlinkPublicDir: true});
  process.on('exit', () => {
    if (path.basename(serveUrl).startsWith('remotion-webpack-bundle-')) fs.rmSync(serveUrl, {recursive: true, force: true});
  });
  return serveUrl;
}

// 导出用的画面来源（写进内存里的 project.assets[id].master，不存盘）：
// 声音一律用代理里的（外录音频已对齐、统一响度，和工作台里听到的一样）
// 在文件夹里（最多往下 4 层）按文件名找文件，只认唯一匹配
// 文件夹本身也被挪走时，从还在的最近一层上级开始找
function findByName(root, name, depth = 4) {
  while (root && !fs.existsSync(root) && path.dirname(root) !== root) root = path.dirname(root);
  if (!root || root === path.parse(root).root || root === process.env.HOME) return null; // 别扫整个硬盘 / 主目录
  const hits = [];
  const walk = (d, n) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      if (e.name.startsWith('.')) continue;
      const f = path.join(d, e.name);
      if (e.isFile() && e.name === name) hits.push(f);
      else if (e.isDirectory() && n > 0) walk(f, n - 1);
    }
  };
  walk(root, depth);
  return hits.length === 1 ? hits[0] : null;
}

export function attachExportSources(dir, project, log = console.log) {
  const {width: W, height: H} = project.meta;
  const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-select_streams', 'v:0', f], {encoding: 'utf8'})).streams[0] ?? {};
  // 只处理剪辑里真正用到的素材（主轨片段 + 动效参数里引用的素材）
  const used = new Set([...project.clips.map((c) => c.asset), ...project.overlays.map((o) => o.params?.asset).filter(Boolean)]);
  for (const [id, a] of Object.entries(project.assets)) {
    if (a.kind !== 'video' || !a.proxy || !a.source || !used.has(id)) continue;
    let src = path.resolve(dir, a.source);
    if (!fs.existsSync(src)) {
      // 用户整理过文件夹：按文件名在交付目录（用户的视频文件夹）里找，找到就把新路径写回 project.json
      const found = findByName(deliverDir(dir), path.basename(src));
      if (found) {
        log(`step 原视频换了位置，找到：${found}`);
        src = a.source = found;
        const saved = readProject(dir);
        if (saved.assets[id]) {
          saved.assets[id].source = found;
          fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(saved, null, 2) + '\n');
        }
      }
    }
    if (!fs.existsSync(src)) {
      log(`warn 原视频找不到（${src}），「${a.name}」用 1080p 代理导出`);
      continue;
    }
    const vs = probe(src);
    const hdr = ['arib-std-b67', 'smpte2084'].includes(vs.color_transfer);
    const rotated = (vs.side_data_list ?? []).some((d) => d.rotation && d.rotation % 360 !== 0);
    // 不用再花十几分钟先做一份转正的母版；只有 HDR（要调色成 SDR）才做母版
    if (!hdr) {
      const link = `media/src/${id}${path.extname(src).toLowerCase()}`;
      const to = path.join(dir, link);
      fs.mkdirSync(path.dirname(to), {recursive: true});
      const cur = fs.lstatSync(to, {throwIfNoEntry: false});
      const same = cur && !cur.isSymbolicLink() && cur.ino === fs.statSync(src).ino;
      if (!same) {
        fs.rmSync(to, {force: true});
        try {
          fs.linkSync(src, to);
        } catch (e) {
          log(`warn 原视频不能硬链接（${e.code}），「${a.name}」用 1080p 代理导出`);
          continue;
        }
      }
      a.master = link;
      log(`step 「${a.name}」用原视频导出（${rotated ? `${vs.height}×${vs.width}，转正` : `${vs.width}×${vs.height}`}）`);
      continue;
    }
    // 母版做成导出尺寸（工程尺寸 × 导出倍数，4K 导出就是 2160×3840），文件名带宽度，换尺寸会重做；
    // 先写 .tmp 再改名，中途被打断不会留下半截母版被下次当成好的用
    const [MW, MH] = rotated ? [vs.height, vs.width] : [vs.width, vs.height];
    const master = `media/${id}.master.mp4`;
    const out = path.join(dir, master);
    const tmp = out.replace(/\.mp4$/, '.tmp.mp4');
    if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
      log(`step 「${a.name}」是 HDR 原片，生成 SDR 母版（${MW}×${MH}，只做一次）`);
      const tone = hdrTone(hdr ? vs.color_transfer : null);
      execFileSync('ffmpeg', ['-v', 'error', '-y', ...tone.inArgs, '-i', src, '-an', '-vf', `${tone.vf}scale=${MW}:${MH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${MW}:${MH}`,
        '-c:v', 'h264_videotoolbox', '-q:v', '75', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp], {stdio: 'inherit'});
      fs.renameSync(tmp, out);
    }
    a.master = master;
    log(`step 「${a.name}」用原片母版导出`);
  }
  return project;
}

// iPhone HDR（HLG / PQ）→ SDR。有 zscale 用 zscale；brew 的 ffmpeg 9 没带 zimg，退回 VideoToolbox 硬件色调映射（scale_vt）
let hasZscale;
export function hdrTone(transfer) {
  if (!['arib-std-b67', 'smpte2084'].includes(transfer)) return {inArgs: [], vf: ''};
  hasZscale ??= / zscale /.test(execFileSync('ffmpeg', ['-hide_banner', '-filters'], {encoding: 'utf8'}));
  if (hasZscale) return {inArgs: [], vf: `zscale=tin=${transfer}:min=bt2020nc:pin=bt2020:rin=tv:t=bt709:m=bt709:p=bt709:r=tv:npl=260,format=yuv420p,`};
  return {
    inArgs: ['-hwaccel', 'videotoolbox', '-hwaccel_output_format', 'videotoolbox_vld'],
    vf: 'scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le,format=yuv420p,',
  };
}

export function localStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
