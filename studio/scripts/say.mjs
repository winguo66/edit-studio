// AI 动态：在工作台顶栏实时显示 AI 正在做什么 / 做完了什么，点一下跳到改动的位置
// node scripts/say.mjs <项目> "要说的话" [--at 秒] [--busy | --done]
//   --busy：正在做（顶栏显示转圈）；--done：做完了（显示 ✓）；都不写 = 普通一条
// 记录在 projects/<项目>/activity.json（只留最近 60 条），工作台通过 /events 实时收到
import fs from 'node:fs';
import path from 'node:path';
import {resolveProject} from './lib.mjs';

export function say(dir, text, {at = null, state = 'info'} = {}) {
  const file = path.join(dir, 'activity.json');
  let list = [];
  try {
    list = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  list.push({id: Date.now().toString(36), time: new Date().toISOString(), text, at, state});
  fs.writeFileSync(file, JSON.stringify(list.slice(-60), null, 1) + '\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const ai = args.indexOf('--at');
  const at = ai >= 0 ? Number(args.splice(ai, 2)[1]) : null;
  const state = args.includes('--busy') ? 'busy' : args.includes('--done') ? 'done' : 'info';
  const [name, text] = args.filter((a) => !a.startsWith('--'));
  say(resolveProject(name), text, {at, state});
}
