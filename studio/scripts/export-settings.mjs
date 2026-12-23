// 导出参数只写在这里一处：render.mjs 按它导出，工作台点「导出」时弹出的参数面板也按它显示（vite.config.js /export-info）
export const EXPORT = {
  codec: 'h264', // Remotion 的 codec 名；面板里显示 H.264
  // 硬件编码不认 crf；要回到软件编码就把 hw 改成 false（crf 16 + x264 slow，慢 3~5 倍）
  hw: true,
  chunks: 1,
  concurrency: 6,
  // Chrome 用显卡（ANGLE）：@remotion/media 的 Video 是画到 canvas 上的，有 GPU 才快（有 28.8 fps，没有 11 fps；旧的 OffthreadVideo 路线下没差别）
  gl: 'angle',
  proxyFor1080: true,
  crf: 16,
  x264Preset: 'slow',
  pixFmt: 'yuv420p',
  color: 'SDR · BT.709',
  audioCodec: 'aac',
  audioBitrate: '256k',
  sampleRate: 48000,
  lufs: -16, // 响度目标（project.loudness 可以覆盖）
  truePeak: -1.5,
  lra: 11,
};

// 4K 最清楚，但渲染慢 3~4 倍、文件约 1 GB；1080p 最快
export const RESOLUTIONS = {
  '4k': {label: '4K', scale: 2, bitrate: '50M', note: '最清楚 · 最慢'},
  '2k': {label: '2K', scale: 4 / 3, bitrate: '28M', note: '清楚 · 适中'},
  '1080p': {label: '1080p', scale: 1, bitrate: '16M', note: '最快 · 平台标准'},
};
export const DEFAULT_RES = '1080p';
export const resOf = (key) => RESOLUTIONS[key] ?? RESOLUTIONS[DEFAULT_RES];
