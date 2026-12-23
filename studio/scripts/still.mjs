// 渲染单帧截图：node scripts/still.mjs <项目> <秒数...> [--out 目录] [--scale 1] [--png]
// 用于 AI 检查画面效果（与导出走同一条渲染管线）
import {renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
import {bundleFor, readProject, resolveProject} from './lib.mjs';

const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const outArg = oi >= 0 ? args.splice(oi, 2)[1] : null;
const si = args.indexOf('--scale');
const scale = si >= 0 ? Number(args.splice(si, 2)[1]) : 0.5;
const pi = args.indexOf('--png');
const png = pi >= 0 && !!args.splice(pi, 1);
const dir = resolveProject(args.shift());
const outDir = outArg ?? path.join(dir, 'stills');
fs.mkdirSync(outDir, {recursive: true});
const project = readProject(dir);
const serveUrl = await bundleFor(dir);
const inputProps = {project};
const composition = await selectComposition({serveUrl, id: 'Main', inputProps});
for (const sec of args.map(Number)) {
  const output = path.join(outDir, `still-${sec.toFixed(2)}.${png ? 'png' : 'jpg'}`);
  await renderStill({composition, serveUrl, inputProps, frame: Math.round(sec * project.meta.fps), output, imageFormat: png ? 'png' : 'jpeg', scale});
  console.log(output);
}
