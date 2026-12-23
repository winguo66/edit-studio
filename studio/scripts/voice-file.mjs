// 单个录音文件套人声预设（不用建项目）：node scripts/voice-file.mjs <录音.wav> [输出.wav] [--target -17]
//   默认用 dji 预设（voice-presets.mjs），输出 24-bit WAV，默认放在原文件旁边：<原名>_处理后.wav
//   两遍：第一遍量处理后的响度 → 第二遍固定增益抬到目标 + 限幅 −1.5 dBTP（和 voice-proc.mjs 一样，不用单遍 loudnorm，响度更准）
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {DJI_CHAIN, DJI_TARGET} from './voice-presets.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const files = args.filter((x, i) => !x.startsWith('--') && !args[i - 1]?.startsWith('--'));
const src = path.resolve(files[0] ?? '');
if (!files[0] || !fs.existsSync(src)) throw new Error('用法：node scripts/voice-file.mjs <录音.wav> [输出.wav] [--target -17]');
const out = path.resolve(files[1] ?? src.replace(/\.[^.]+$/, '_处理后.wav'));
const TARGET = Number(opt('--target', DJI_TARGET));

const measure = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${src}" -af "${[...DJI_CHAIN, 'loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json'].join(',')}" -f null - 2>&1`], {encoding: 'utf8'});
const m = JSON.parse(measure.slice(measure.lastIndexOf('{'), measure.lastIndexOf('}') + 1));
const gain = TARGET - Number(m.input_i);
console.log(`step ${path.basename(src)}：处理后 ${m.input_i} LUFS · 峰值 ${m.input_tp} dBTP → 抬 ${gain.toFixed(1)} dB 到 ${TARGET} LUFS`);
const tmp = out.replace(/\.wav$/i, '.tmp.wav');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-af', [...DJI_CHAIN, `volume=${gain.toFixed(2)}dB`, 'alimiter=limit=0.8414:attack=5:release=120:level=false', 'aresample=48000'].join(','), '-c:a', 'pcm_s24le', tmp]);
fs.renameSync(tmp, out);
const check = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${out}" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\\s+I:|Peak:" | tail -2`], {encoding: 'utf8'});
console.log(`step 结果 ${check.replace(/\s+/g, ' ').trim()}`);
console.log(`output ${out}`);
