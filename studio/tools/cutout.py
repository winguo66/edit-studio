"""抠像：把一段视频里的人抠出来，输出带透明通道的 PNG 序列（给 cutoutScene 等动效用）

python3 studio/tools/cutout.py <视频> <开始秒> <时长秒> <输出目录> [--fps 30]
或  python3 studio/tools/cutout.py --from-frames <帧目录> --out <输出目录>（按剪辑后时间线抠像用这个，见 scripts/cutout-overlay.mjs）
输出 <输出目录>/0001.webp …（带透明通道，帧号从 1 开始，对应开始秒起的每一帧；webp 比 png 小十几倍，工作台预览才播得动）
遮罩用 macOS Vision 人像分割（person_mask.js，系统自带 JXA 调用），再做前后帧平均减少闪烁、边缘轻微羽化
"""
import argparse
import os
import shutil
import subprocess
import tempfile

from PIL import Image, ImageChops, ImageFilter


def save_atomic(img, out, quality):
    """先写临时文件再改名：工作台可能正在显示这一帧，原地覆盖会读到半截图片。"""
    ext = os.path.splitext(out)[1].lstrip('.').lower()
    tmp = out + '.tmp'
    img.save(tmp, format='WEBP' if ext == 'webp' else ext.upper().replace('JPG', 'JPEG'), **({'quality': quality, 'method': 4} if ext == 'webp' else {}))
    os.replace(tmp, out)


HERE = os.path.dirname(os.path.abspath(__file__))

ap = argparse.ArgumentParser()
ap.add_argument('video', nargs='?')
ap.add_argument('start', type=float, nargs='?')
ap.add_argument('dur', type=float, nargs='?')
ap.add_argument('out', nargs='?')
ap.add_argument('--from-frames', help='直接用已经抽好的帧目录（0001.png…），不再从视频抽帧；此时只需要 --out')
ap.add_argument('--out', dest='out_opt')
ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--format', default='webp', choices=['webp', 'png'])
a = ap.parse_args()
a.out = a.out_opt or a.out

tmp = tempfile.mkdtemp()
frames, masks = os.path.join(tmp, 'f'), os.path.join(tmp, 'm')
if a.from_frames:
    frames = a.from_frames
else:
    os.makedirs(frames)
    n = round(a.dur * a.fps)
    print('step 抽帧', flush=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(a.start), '-i', a.video, '-frames:v', str(n), '-vf', f'fps={a.fps}',
                    os.path.join(frames, '%04d.png')], check=True)
print('step 人像分割', flush=True)
subprocess.run(['osascript', '-l', 'JavaScript', os.path.join(HERE, 'person_mask.js'), frames, masks], check=True)

print('step 合成透明 PNG', flush=True)
if os.path.exists(a.out):
    shutil.rmtree(a.out)
os.makedirs(a.out)
names = sorted(os.listdir(frames))
ms = [Image.open(os.path.join(masks, f)).convert('L') for f in names]
for i, f in enumerate(names):
    # 前后各一帧加权平均，减少逐帧分割的边缘抖动
    near = [ms[j] for j in (i - 1, i, i + 1) if 0 <= j < len(ms)]
    m = near[0]
    for k, x in enumerate(near[1:], 2):
        m = Image.blend(m, x, 1 / k)
    m = m.filter(ImageFilter.GaussianBlur(1.2))
    rgb = Image.open(os.path.join(frames, f)).convert('RGB')
    rgb.putalpha(m)
    out = os.path.join(a.out, os.path.splitext(f)[0] + '.' + a.format)
    save_atomic(rgb, out, quality=88)
    # 工作台预览用的半尺寸帧（<输出目录>/p/），播放流畅；导出成片用上面的全尺寸帧
    os.makedirs(os.path.join(a.out, 'p'), exist_ok=True)
    save_atomic(rgb.resize((rgb.width // 2, rgb.height // 2), Image.LANCZOS), os.path.join(a.out, 'p', os.path.splitext(f)[0] + '.' + a.format), quality=80)
shutil.rmtree(tmp)
print(f'output {a.out} ({len(names)} 帧)')
