# -*- coding: utf-8 -*-
# 照片去人（保留背景）：macOS Vision 人像分割找人 → 只取最大的那个人（或 --all 全部）→ LaMa（ONNX，本机 onnxruntime）补背景
# python3 studio/tools/remove_person.py <照片> <输出.jpg> [--all] [--grow 25] [--mask 自己画的遮罩.png]
# 模型：models/lama_fp32.onnx
# 做法：按人的范围裁一个正方形（人周围留 1.6 倍空间给模型参考）→ 缩到 512 → 补 → 放大回去，只把遮罩里的像素贴回原图（羽化边缘），原图其余部分一个像素都不动
import os, sys, subprocess, tempfile, shutil
import numpy as np
from PIL import Image, ImageOps, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.expanduser('models/lama_fp32.onnx')
args = sys.argv[1:]
src, dst = args[0], args[1]
ALL = '--all' in args
GROW = int(args[args.index('--grow') + 1]) if '--grow' in args else 25
MASK = args[args.index('--mask') + 1] if '--mask' in args else None
img = ImageOps.exif_transpose(Image.open(src)).convert('RGB'); W, H = img.size

def person_mask(im):
    tmp = tempfile.mkdtemp(); os.makedirs(f'{tmp}/in'); im.save(f'{tmp}/in/a.png')
    subprocess.run(['osascript', '-l', 'JavaScript', f'{HERE}/person_mask.js', f'{tmp}/in', f'{tmp}/out'], check=True, capture_output=True)
    m = np.array(Image.open(f'{tmp}/out/a.png').convert('L').resize(im.size)); shutil.rmtree(tmp)
    return m > 100
BOX = [int(v) for v in args[args.index('--box') + 1].split(',')] if '--box' in args else None
if MASK: m = np.array(Image.open(MASK).convert('L').resize((W, H))) > 127
elif BOX:   # 人在大图里太小时 Vision 认不出：只在这个框（x0,y0,x1,y1，原图像素）里做人像分割
    bx0, by0, bx1, by1 = BOX; m = np.zeros((H, W), bool)
    m[by0:by1, bx0:bx1] = person_mask(img.crop((bx0, by0, bx1, by1)))
    if not m.any(): raise SystemExit('框里没找到人')
else:
    m = person_mask(img)
    if not ALL:   # 只留最大的连通区域（主讲人），远处路人不动
        from scipy import ndimage
        lab, n = ndimage.label(m)
        if n == 0: raise SystemExit('没找到人')
        sizes = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (1 + int(np.argmax(sizes)))
# 遮罩外扩（盖住头发边、影子边）
mi = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(GROW | 1))
m = np.array(mi) > 127
ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
side = int(max(x1 - x0, y1 - y0) * 2.6); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
side = min(side, W, H); L = int(min(max(cx - side // 2, 0), W - side)); T = int(min(max(cy - side // 2, 0), H - side))
crop = img.crop((L, T, L + side, T + side)); cm = Image.fromarray((m[T:T + side, L:L + side] * 255).astype('uint8'))
import onnxruntime as ort
sess = ort.InferenceSession(MODEL, providers=['CPUExecutionProvider'])
a = np.asarray(crop.resize((512, 512), Image.LANCZOS)).astype(np.float32).transpose(2, 0, 1)[None] / 255.0
b = (np.asarray(cm.resize((512, 512), Image.NEAREST)).astype(np.float32) > 127).astype(np.float32)[None, None]
names = [i.name for i in sess.get_inputs()]
out = sess.run(None, {names[0]: a, names[1]: b})[0][0].transpose(1, 2, 0)
if out.max() <= 1.5: out = out * 255
fill = Image.fromarray(np.clip(out, 0, 255).astype('uint8')).resize((side, side), Image.LANCZOS)
# 只贴遮罩里的部分，边缘羽化
feather = cm.filter(ImageFilter.GaussianBlur(max(3, GROW // 3)))
res = img.copy(); res.paste(Image.composite(fill, crop, feather), (L, T))
res.save(dst, quality=95)
Image.fromarray((m * 255).astype('uint8')).save(os.path.splitext(dst)[0] + '_mask.png')
print(f'{dst}  人的范围 x{x0}-{x1} y{y0}-{y1}，修补框 {side}px')
