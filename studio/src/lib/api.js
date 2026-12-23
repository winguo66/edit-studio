// 当前项目由地址栏 ?p=<项目名> 决定，所以不同标签页可以同时打开不同项目
export const projectName = new URLSearchParams(location.search).get('p');

const json = (r) => r.json();
const enc = encodeURIComponent;
const call = (url, method, body) =>
  fetch(url, {method, body: body === undefined ? undefined : JSON.stringify(body)}).then(json);

export const api = {
  get: (p) => call(`/api/p/${enc(projectName)}/${p}`),
  put: (p, body) => call(`/api/p/${enc(projectName)}/${p}`, 'PUT', body),
  post: (p, body = {}) => call(`/api/p/${enc(projectName)}/${p}`, 'POST', body),
  // 上传图片（反馈里粘贴的截图），返回 {path: 'feedback/xxx.png'}
  upload: (file) => fetch(`/api/p/${enc(projectName)}/upload`, {method: 'POST', headers: {'Content-Type': file.type}, body: file}).then((r) => r.json()),
  // 拖进来的背景音乐：存到项目 media/music/，返回 {path, duration, name}
  uploadMusic: (file) =>
    fetch(`/api/p/${enc(projectName)}/music`, {method: 'POST', headers: {'Content-Type': 'application/octet-stream', 'X-Filename': enc(file.name)}, body: file}).then((r) => r.json()),
  // 素材库导入：视频 / 图片 / 音频，返回 {asset}
  importFile: (file) =>
    fetch(`/api/p/${enc(projectName)}/import`, {method: 'POST', headers: {'Content-Type': 'application/octet-stream', 'X-Filename': enc(file.name)}, body: file}).then((r) => r.json()),
  global: {
    get: (p) => call(`/api/${p}`),
    post: (p, body = {}) => call(`/api/${p}`, 'POST', body),
  },
};

export const eventsUrl = () => `/api/p/${enc(projectName)}/events`;
// 媒体版本号：AI 重新生成了 media/ 里的文件（抠像帧、图标、预览版…）时加一，
// URL 里多一段 @v<n>（后端会忽略这一段），浏览器就不会继续用内存里的旧图 / 旧视频
let mediaRev = 0;
export const setMediaRev = (n) => (mediaRev = n);
export const mediaBase = () => (mediaRev ? `/files/${enc(projectName)}/@v${mediaRev}` : `/files/${enc(projectName)}`);
// 项目内相对路径 → 浏览器可访问的地址
export const fileUrl = (rel) => `${mediaBase()}/${rel.split('/').map(enc).join('/')}`;
export const openProject = (name) => (location.href = `/?p=${enc(name)}`);
