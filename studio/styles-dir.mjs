import path from 'node:path';
import {fileURLToPath} from 'node:url';

// 风格库路径只写在这一处。默认是工作台旁边的 styles/；要放到别处就设环境变量 EDIT_STYLES
export const STYLES = process.env.EDIT_STYLES || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../styles');
