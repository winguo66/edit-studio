// 人声处理预设（voice-proc.mjs 做项目人声轨、voice-file.mjs 处理单个录音文件，共用这里的链路）
//   原始录音和对标比：小 17 dB、低频少 5 dB（偏薄）、1~4 kHz 多 5~8 dB（偏冲）、没压缩
//   高通 70 → 130 Hz +5（厚度）→ 600 Hz −2（闷）→ 2.8 kHz −5（冲 / 鼻音）→ 8 kHz 以上 −3 → 3:1 轻压缩 → 抬到 −17 LUFS（对标 −17.3）
//   处理后各频段和对标差在 3.3 dB 以内；2~4 kHz 故意留着比对标多 3 dB，再压会闷
export const DJI_CHAIN = [
  'highpass=f=70',
  'equalizer=f=130:t=q:w=0.9:g=5',
  'equalizer=f=600:t=q:w=1.2:g=-2',
  'equalizer=f=2800:t=q:w=0.8:g=-5',
  'highshelf=f=8000:g=-3',
  'acompressor=threshold=-30dB:ratio=3:attack=8:release=120',
];
export const DJI_TARGET = -17;
