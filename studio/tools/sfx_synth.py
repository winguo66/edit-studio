"""程序合成的音效（无版权顾虑）：python3 tools/sfx_synth.py <输出目录>
boom   重低音冲击（开场 / 重点落下）
whoosh 嗖（转场、箭头、镜头推进）
swish  短刷 + 咔嗒（画面换组）
sparkle 闪光叮（高亮关键词、强调结论）
riser  上扬（铺垫）
输出 48kHz 立体声 wav"""
import sys, os
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 48000
rng = np.random.default_rng(7)
out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def t(d):
    return np.arange(int(SR * d)) / SR


def norm(x, peak=0.9):
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def save(name, l, r=None):
    r = l if r is None else r
    st = np.stack([l, r], 1).astype(np.float32)
    wavfile.write(f'{out}/{name}.wav', SR, st)


def bandsweep(noise, f0, f1, q=1.5, steps=40):
    """把噪声切成小段，每段用不同中心频率的带通，做出扫频的感觉"""
    n = len(noise)
    y = np.zeros(n)
    edges = np.linspace(0, n, steps + 1).astype(int)
    win = np.hanning(2 * (edges[1] - edges[0]) + 1)
    for i in range(steps):
        fc = f0 * (f1 / f0) ** (i / (steps - 1))
        lo, hi = fc / (1 + 1 / q), min(fc * (1 + 1 / q), SR / 2 - 100)
        sos = butter(2, [lo, hi], btype='band', fs=SR, output='sos')
        seg = sosfilt(sos, noise)
        a, b = max(0, edges[i] - (edges[1] - edges[0])), min(n, edges[i + 1] + (edges[1] - edges[0]))
        w = np.hanning(b - a)
        y[a:b] += seg[a:b] * w
    return y


# boom：60Hz → 38Hz 往下掉，指数衰减，加一点点噪声瞬态
x = t(1.2)
f = 38 + 22 * np.exp(-x * 6)
ph = 2 * np.pi * np.cumsum(f) / SR
boom = np.sin(ph) * np.exp(-x * 3.2) + 0.35 * np.sin(2 * ph) * np.exp(-x * 6)
hit = sosfilt(butter(2, 1800, 'low', fs=SR, output='sos'), rng.standard_normal(len(x))) * np.exp(-x * 40) * 0.6
boom = np.tanh(1.6 * (boom + hit))
save('boom', norm(boom, 0.95))

# whoosh：0.45s，噪声 300 → 5000Hz 扫频，先渐强后渐弱，左 → 右移动
d = 0.45
x = t(d)
w = bandsweep(rng.standard_normal(len(x)), 300, 5000, q=2.0)
env = np.sin(np.pi * np.clip(x / d, 0, 1)) ** 1.5
w = norm(w * env, 0.8)
pan = x / d
save('whoosh', w * np.sqrt(1 - pan * 0.7), w * np.sqrt(0.3 + pan * 0.7))

# swish：0.22s 快速刷 + 末尾一下咔嗒
d = 0.22
x = t(d)
s = bandsweep(rng.standard_normal(len(x)), 1200, 7000, q=2.5, steps=24)
s = s * np.sin(np.pi * x / d) ** 2
click = np.zeros_like(x)
k = int(SR * 0.17)
cl = np.sin(2 * np.pi * 2600 * t(0.03)) * np.exp(-t(0.03) * 180)
click[k:k + len(cl)] = cl[: len(x) - k]
sw = norm(norm(s, 0.7) + 0.5 * click, 0.75)
save('swish', sw)

# sparkle：几个高频泛音错开响起，各自衰减（像亮晶晶的叮）
d = 0.9
x = t(d)
sp = np.zeros_like(x)
for i, (fr, dt) in enumerate([(2093, 0.0), (2637, 0.04), (3136, 0.08), (4186, 0.12), (5274, 0.16)]):
    k = int(SR * dt)
    tt = t(d - dt)
    sp[k:] += np.sin(2 * np.pi * fr * tt) * np.exp(-tt * (5 + i)) * (1 - i * 0.12)
sp = norm(sp, 0.6)
save('sparkle', sp * 0.9, np.concatenate([np.zeros(int(SR * 0.006)), sp[: -int(SR * 0.006)]]))

# riser：0.8s 噪声 + 正弦上扬
d = 0.8
x = t(d)
ri = bandsweep(rng.standard_normal(len(x)), 200, 6000, q=3, steps=30) * (x / d) ** 2
ri += 0.3 * np.sin(2 * np.pi * np.cumsum(200 + 1200 * (x / d) ** 2) / SR) * (x / d) ** 2
save('riser', norm(ri, 0.7))
print('ok', sorted(os.listdir(out)))
