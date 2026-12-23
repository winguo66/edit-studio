"""插画风景背景生成（扁平插画风，SVG，竖屏 1080x1920），给 cutoutScene 等动效当背景用

python3 studio/tools/scenery.py <输出目录>
输出 sunset.svg / seaside.svg / forest.svg / snownight.svg：分层山峦 + 渐变天空 + 太阳/月亮 + 云 + 纸张颗粒
全部是程序画的矢量图，没有版权问题；想换真实图片时动效参数里直接填图片路径即可
"""
import math
import os
import random
import sys

W, H = 1080, 1920


def ridge(seed, base, amp, rough=1.0, peaks=3, sharp=False):
    """一条山脊线（从左到右的点），base = 平均高度，amp = 起伏"""
    r = random.Random(seed)
    ph = [r.random() * 6.28 for _ in range(4)]
    pts = []
    for i in range(0, W + 1, 12):
        x = i / W
        y = math.sin(x * math.pi * peaks + ph[0]) * 0.55 + math.sin(x * math.pi * peaks * 2.3 + ph[1]) * 0.25 * rough
        y += math.sin(x * math.pi * peaks * 5.1 + ph[2]) * 0.1 * rough
        if sharp:
            y = 1 - abs(y) * 1.6
        pts.append((i, base - y * amp))
    return pts


def layer(pts, fill, extra=''):
    B = H + 800  # 往下多画一截：整组上移（SHIFT）后底部不留空
    d = 'M0,%d ' % B + ' '.join('L%.1f,%.1f' % p for p in pts) + ' L%d,%d Z' % (W, B)
    return f'<path d="{d}" fill="{fill}" {extra}/>'


def grad(id_, stops, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def cloud(x, y, s, color, op=0.9):
    # 扁平插画云：几个圆鼓包 + 平底，整组一个透明度（重叠处不会变深）
    bumps = [(-70, 0, 38), (-25, -28, 52), (35, -18, 44), (80, 2, 32)]
    c = ''.join(f'<circle cx="{x + dx * s:.0f}" cy="{y + dy * s:.0f}" r="{r * s:.0f}"/>' for dx, dy, r in bumps)
    base = f'<rect x="{x - 105 * s:.0f}" y="{y - 10 * s:.0f}" width="{215 * s:.0f}" height="{42 * s:.0f}" rx="{21 * s:.0f}"/>'
    return f'<g fill="{color}" opacity="{op}">{c}{base}</g>'


def pine(x, y, h, color):
    w = h * 0.36
    tiers = ''.join(
        f'<path d="M{x},{y - h + k * h * 0.22} L{x - w * (0.55 + k * 0.18)},{y - h * 0.32 + k * h * 0.12} L{x + w * (0.55 + k * 0.18)},{y - h * 0.32 + k * h * 0.12} Z" fill="{color}"/>'
        for k in range(3)
    )
    return tiers + f'<rect x="{x - h * 0.03}" y="{y - h * 0.25}" width="{h * 0.06}" height="{h * 0.25}" fill="{color}"/>'


def birds(x, y, n, color, seed=1):
    r = random.Random(seed)
    out = ''
    for i in range(n):
        bx, by, s = x + r.uniform(-120, 120), y + r.uniform(-60, 60), r.uniform(12, 22)
        out += f'<path d="M{bx - s},{by} q{s / 2},{-s / 2} {s},0 q{s / 2},{-s / 2} {s},0" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
    return out


GRAIN = (
    '<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>'
    '<feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0.09 0"/></filter>'
)


SHIFT = 330  # 竖屏口播里人物挡住下半部分，风景整体上移，让山海露在人物两侧和头顶


def svg(defs, body):
    # body 的第一个元素是天空，不跟着上移
    sky, rest = body.split('/>', 1)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>{defs}{GRAIN}</defs>'
        f'{sky}/><g transform="translate(0,-{SHIFT})">{rest}</g><rect width="{W}" height="{H}" filter="url(#grain)"/></svg>'
    )


def sunset():
    defs = grad('sky', [(0, '#3b2a6b'), (0.35, '#a24c86'), (0.62, '#f08a6c'), (0.8, '#ffc98b')])
    defs += '<radialGradient id="sun"><stop offset="0" stop-color="#fff4d6"/><stop offset="0.6" stop-color="#ffd9a0"/><stop offset="1" stop-color="#ffb37a" stop-opacity="0"/></radialGradient>'
    b = f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    b += f'<circle cx="640" cy="1000" r="360" fill="url(#sun)" opacity="0.55"/><circle cx="640" cy="1000" r="150" fill="#fff0cf"/>'
    b += cloud(150, 520, 1.3, '#f7b2a6', 0.55) + cloud(760, 380, 1.0, '#e996b0', 0.45)
    b += birds(330, 760, 4, '#5a2f5f', 3)
    for i, (base, amp, col) in enumerate([(1050, 140, '#d9708a'), (1180, 160, '#a9507e'), (1330, 150, '#7a3a73'), (1500, 120, '#4f2a5e'), (1700, 90, '#2f1b45')]):
        b += layer(ridge(10 + i, base, amp, 1.0, 2 + i * 0.4, sharp=i < 2), col)
    return svg(defs, b)


def seaside():
    defs = grad('sky', [(0, '#7cc6e8'), (0.5, '#bfe6f0'), (0.66, '#fde9c8')])
    defs += grad('sea', [(0, '#3fa2b8'), (1, '#0f4f6b')])
    b = f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    b += '<circle cx="300" cy="1040" r="110" fill="#fff6dc"/>'
    b += cloud(620, 420, 1.4, '#ffffff', 0.9) + cloud(120, 640, 0.9, '#ffffff', 0.8) + cloud(820, 760, 0.7, '#ffffff', 0.7)
    b += birds(760, 600, 3, '#2f5f73', 5)
    b += f'<rect x="0" y="1120" width="{W}" height="{H + 800 - 1120}" fill="url(#sea)"/>'
    for k in range(9):
        y = 1150 + k * 70
        b += f'<path d="M{(k * 97) % 300 - 100},{y} q60,-14 120,0 t120,0 t120,0" fill="none" stroke="#ffffff" stroke-opacity="{0.5 - k * 0.04:.2f}" stroke-width="4" stroke-linecap="round"/>'
    b += '<path d="M0,1000 C120,990 200,1040 260,1120 L0,1120 Z" fill="#4c7a5a"/>'
    b += '<path d="M1080,940 C960,950 880,1020 840,1120 L1080,1120 Z" fill="#3e6a4d"/><path d="M1080,1020 C1000,1030 960,1080 940,1120 L1080,1120 Z" fill="#2f5540"/>'
    b += '<g transform="translate(560,1105)"><path d="M0,0 L80,0 L66,22 L12,22 Z" fill="#f4efe6"/><path d="M38,-2 L38,-90 L78,-6 Z" fill="#ffffff"/><path d="M34,-2 L34,-70 L6,-6 Z" fill="#ffe1b0"/></g>'
    b += layer([(x, 1640 + 40 * math.sin(x / 140)) for x in range(0, W + 1, 12)], '#f3dcae')
    b += layer([(x, 1760 + 30 * math.sin(x / 110 + 1)) for x in range(0, W + 1, 12)], '#e9c98f')
    return svg(defs, b)


def forest():
    defs = grad('sky', [(0, '#cfe6d2'), (0.55, '#eef3dc'), (1, '#f6efd6')])
    defs += grad('mist', [(0, '#ffffff', ), (1, '#ffffff')])
    b = f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    b += '<circle cx="760" cy="620" r="120" fill="#fff9e6" opacity="0.9"/>'
    b += birds(300, 560, 3, '#5f7d63', 9)
    cols = ['#a9cbb0', '#7fae8e', '#58906d', '#3a7052', '#22513a']
    r = random.Random(4)
    for i, col in enumerate(cols):
        base = 980 + i * 190
        b += layer(ridge(30 + i, base, 70, 0.6, 1.5), col)
        n = 9 + i * 2
        for k in range(n):
            x = r.uniform(-40, W + 40)
            h = 130 + i * 70 + r.uniform(-30, 30)
            b += pine(x, base + r.uniform(-30, 40), h, col)
        b += f'<rect x="0" y="{base - 40}" width="{W}" height="160" fill="#ffffff" opacity="{0.28 - i * 0.04:.2f}"/>'
    return svg(defs, b)


def snownight():
    defs = grad('sky', [(0, '#0d1240'), (0.5, '#2a2f78'), (0.8, '#5a5aa8')])
    defs += '<radialGradient id="moon"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.5" stop-color="#fff6d0" stop-opacity="0.5"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>'
    b = f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    r = random.Random(7)
    for _ in range(140):
        x, y, s = r.uniform(0, W), r.uniform(0, 1100), r.uniform(1, 3.2)
        b += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{s:.1f}" fill="#ffffff" opacity="{r.uniform(0.4, 1):.2f}"/>'
    b += '<circle cx="800" cy="420" r="260" fill="url(#moon)"/><circle cx="800" cy="420" r="95" fill="#fffbe8"/><circle cx="836" cy="396" r="88" fill="#2a2f78" opacity="0.18"/>'
    for i, (base, amp, col, snow) in enumerate([(1080, 300, '#6c74c4', True), (1260, 230, '#4a4f9e', True), (1460, 160, '#30357a', False), (1680, 100, '#1c1f52', False)]):
        pts = ridge(50 + i, base, amp, 0.8, 2.2 + i * 0.5, sharp=True)
        b += layer(pts, col)
        if snow:
            # 山顶积雪：比山脊略低的一层白色，只露出峰顶
            cap = [(x, y) for x, y in pts]
            b += layer(cap, '#eef0ff', f'clip-path="url(#cap{i})" opacity="0.9"')
            defs += f'<clipPath id="cap{i}"><rect x="0" y="0" width="{W}" height="{base - amp * 0.55:.0f}"/></clipPath>'
    b += cloud(100, 1250, 1.2, '#8f95d8', 0.35) + cloud(700, 1400, 1.0, '#8f95d8', 0.3)
    return svg(defs, b)


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name, fn in [('sunset', sunset), ('seaside', seaside), ('forest', forest), ('snownight', snownight)]:
        with open(os.path.join(out, f'{name}.svg'), 'w') as f:
            f.write(fn())
        print(f'output {name}.svg')
