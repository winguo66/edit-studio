// 从某个项目里渲染一段「不带字幕、不带声音」的画面，给别的项目当 B roll 用
// node scripts/clip-nosub.mjs <项目> <开始秒> <结束秒> <输出.mp4> [--subs 保留字幕] [--fx 动效类型.参数=值 …（比如 trendChart.avatar=false）]
import {renderMedia, selectComposition} from '@remotion/renderer';
import path from 'node:path';
import {bundleFor, readProject, resolveProject} from './lib.mjs';

const argv = process.argv.slice(2);
const keepSubs = argv.includes('--subs');
const sets = argv.flatMap((a, i) => (a === '--fx' ? [argv[i + 1]] : []));
const [name, from, to, out] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--fx');
const dir = resolveProject(name);
const project = readProject(dir);
if (!keepSubs) project.subtitles.enabled = false;
for (const kv of sets) {
  const [lhs, val] = kv.split('=');
  const [type, key] = lhs.split('.');
  for (const o of project.overlays) if (o.type === type) o.params = {...o.params, [key]: JSON.parse(val)};
}
project.muted = true;
const fps = project.meta.fps;
const serveUrl = await bundleFor(dir);
const inputProps = {project};
const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
await renderMedia({composition, serveUrl, inputProps, codec: 'h264', crf: 18, muted: true,
  frameRange: [Math.round(Number(from) * fps), Math.round(Number(to) * fps) - 1], outputLocation: path.resolve(out)});
console.log('done', out);
