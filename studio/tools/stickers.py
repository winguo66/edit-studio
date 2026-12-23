"""复古版画拼贴贴纸（给 stickerCollage 动效用）

python3 studio/tools/stickers.py <输出目录>
输出 paper.svg（米黄纸底）+ s1.svg … s7.svg（每张都是 1080x1920 全画布、透明底，贴纸画在它该在的位置）
风格照参考（AI 剪辑教程 0:04）：深蓝 / 米黄 / 金色撕纸块 + 金色线描版画（头像、天球仪、复古电脑、笔刷、工业风景）
最后打印 stickerCollage 的 stickers 参数（文件|中心x|中心y|出现秒）
全部是程序画的矢量图，没有版权问题
"""
import math
import os
import random
import sys

W, H = 1080, 1920
NAVY, NAVY2 = '#1c2a4b', '#273a63'
CREAM, CREAM2 = '#f1e2b8', '#e6cf98'
GOLD, GOLD2 = '#d8b064', '#b8873a'
SEPIA = '#5a3a18'
EDGE = '#f7efd9'  # 撕纸露出的白色纸芯

DEFS = (
    '<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3"/>'
    '<feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0.22 0"/>'
    '<feComposite in2="SourceGraphic" operator="in"/></filter>'
    f'<pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="9" stroke="{GOLD}" stroke-width="1.6" opacity="0.35"/></pattern>'
    f'<pattern id="hatchDark" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="8" stroke="{SEPIA}" stroke-width="2" opacity="0.45"/></pattern>'
    f'<pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1.6" fill="{NAVY}" opacity="0.25"/></pattern>'
    '<filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="4" dy="8" stdDeviation="8" flood-color="#2a1a05" flood-opacity="0.35"/></filter>'
)


def torn(pts, seed, amp=9, step=14):
    """把多边形的每条边细分并随机抖动 → 撕纸毛边"""
    r = random.Random(seed)
    out = []
    n = len(pts)
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        L = math.hypot(x1 - x0, y1 - y0)
        k = max(2, int(L / step))
        nx, ny = -(y1 - y0) / L, (x1 - x0) / L
        for j in range(k):
            t = j / k
            d = r.uniform(-amp, amp) * (0.4 if j == 0 else 1)
            out.append((x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d))
    return 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in out) + ' Z'


def grow(pts, d):
    """多边形往外扩一圈（纸芯白边）"""
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    return [(x + (x - cx) / max(1, math.hypot(x - cx, y - cy)) * d, y + (y - cy) / max(1, math.hypot(x - cx, y - cy)) * d) for x, y in pts]


def piece(pts, seed, fill, inner='', texture='hatch', edge=True):
    cid = f'clip{seed}'
    body = torn(pts, seed)
    g = f'<clipPath id="{cid}"><path d="{body}"/></clipPath>'
    g += '<g filter="url(#shadow)">'
    if edge:
        g += f'<path d="{torn(grow(pts, 10), seed + 100, amp=12)}" fill="{EDGE}"/>'
    g += f'<path d="{body}" fill="{fill}"/>'
    g += f'<g clip-path="url(#{cid})">'
    if texture:
        g += f'<rect width="{W}" height="{H}" fill="url(#{texture})"/>'
    g += inner
    g += f'<rect width="{W}" height="{H}" fill="#fff" filter="url(#grain)"/>'
    g += '</g></g>'
    return g


def svg(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>{DEFS}</defs>{body}</svg>'


def line(d, color=GOLD, w=4, extra=''):
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


# ---------- 各张贴纸 ----------
def head():
    # 深蓝撕纸 + 金色线描侧脸（颅相学分区线）
    pts = [(-30, -30), (500, -30), (470, 380), (360, 600), (-30, 640)]
    s = 1.0
    face = (
        'M140,560 C150,500 130,470 150,430 C120,410 130,380 160,370 C150,340 170,320 175,300 C150,290 160,260 180,250 '
        'C170,170 230,90 320,85 C400,80 450,140 455,220 C460,300 430,360 400,400 C390,450 395,500 410,560'
    )
    inner = f'<path d="{face}" fill="{NAVY2}" opacity="0.9"/>'
    inner += line(face, GOLD, 5)
    for d in ['M190,240 C260,200 360,190 440,215', 'M200,300 C280,270 380,265 452,285', 'M300,90 C290,160 290,240 310,320',
              'M380,110 C360,180 360,260 380,340', 'M230,160 C270,200 300,250 300,300']:
        inner += line(d, GOLD, 2.5, 'opacity="0.85"')
    inner += f'<circle cx="215" cy="270" r="7" fill="{GOLD}"/>'
    inner += line('M120,560 L430,560', GOLD, 3)
    return svg(piece(pts, 11, NAVY, f'<g transform="scale({s})">{inner}</g>')), (220, 300)


def sphere():
    # 深蓝撕纸 + 金色天球仪
    pts = [(620, -30), (1110, -30), (1110, 600), (900, 640), (700, 520), (660, 260)]
    cx, cy, R = 885, 250, 150
    inner = f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{GOLD}" stroke-width="6"/>'
    for a, rx in [(20, 150), (-35, 150), (75, 150), (0, 60)]:
        inner += f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{R * 0.32:.0f}" transform="rotate({a} {cx} {cy})" fill="none" stroke="{GOLD}" stroke-width="4"/>'
    inner += line(f'M{cx - 190},{cy + 120} L{cx + 190},{cy - 120}', GOLD, 4)
    inner += f'<circle cx="{cx}" cy="{cy}" r="22" fill="{GOLD}"/>'
    inner += line(f'M{cx},{cy + R} L{cx},{cy + R + 90} M{cx - 70},{cy + R + 110} Q{cx},{cy + R + 70} {cx + 70},{cy + R + 110} Z', GOLD, 5)
    return svg(piece(pts, 22, NAVY, inner)), (885, 280)


def cream_tear():
    # 中左的米黄撕纸（垫底层次）
    pts = [(-30, 420), (380, 470), (430, 760), (-30, 820)]
    return svg(piece(pts, 33, CREAM2, '', texture='dots')), (180, 620)


def computer():
    # 米黄撕纸 + 深蓝线描复古电脑（窗口、地球、柱状图）
    pts = [(-30, 640), (420, 610), (440, 1060), (-30, 1090)]
    x, y = 30, 680
    inner = f'<rect x="{x}" y="{y}" width="360" height="300" rx="10" fill="{CREAM}" stroke="{NAVY}" stroke-width="6"/>'
    inner += f'<rect x="{x + 20}" y="{y + 20}" width="320" height="220" fill="{NAVY}" opacity="0.92"/>'
    inner += f'<rect x="{x + 34}" y="{y + 34}" width="130" height="90" fill="none" stroke="{GOLD}" stroke-width="3"/>'
    for k in range(4):
        inner += line(f'M{x + 44},{y + 52 + k * 18} L{x + 150},{y + 52 + k * 18}', GOLD, 2)
    inner += f'<circle cx="{x + 255}" cy="{y + 95}" r="58" fill="none" stroke="{GOLD}" stroke-width="3"/>'
    inner += f'<ellipse cx="{x + 255}" cy="{y + 95}" rx="25" ry="58" fill="none" stroke="{GOLD}" stroke-width="2"/>'
    inner += line(f'M{x + 197},{y + 95} L{x + 313},{y + 95}', GOLD, 2)
    for k, h in enumerate([30, 55, 40, 75, 60, 90]):
        inner += f'<rect x="{x + 44 + k * 20}" y="{y + 225 - h}" width="12" height="{h}" fill="{GOLD}"/>'
    inner += f'<rect x="{x + 200}" y="{y + 160}" width="120" height="60" fill="none" stroke="{GOLD}" stroke-width="2"/>'
    inner += line(f'M{x + 205},{y + 210} L{x + 235},{y + 185} L{x + 260},{y + 198} L{x + 315},{y + 168}', GOLD, 3)
    inner += f'<rect x="{x + 120}" y="{y + 300}" width="120" height="30" fill="{NAVY}"/>'
    return svg(piece(pts, 44, CREAM, inner, texture='dots')), (210, 850)


def brush():
    # 金米色撕纸 + 深蓝粗笔刷
    pts = [(690, 520), (1110, 480), (1110, 1120), (760, 1080), (700, 820)]
    d = 'M1120,560 C980,540 820,620 830,760 C840,880 1000,900 1060,980 C1100,1030 1080,1080 1040,1100'
    inner = line(d, NAVY, 95, 'opacity="0.95"') + line(d, NAVY2, 40, 'opacity="0.6" stroke-dasharray="6 14"')
    inner += line('M760,600 C800,700 760,800 800,900', SEPIA, 3, 'opacity="0.5"')
    return svg(piece(pts, 55, CREAM2, inner, texture='hatchDark')), (900, 800)


def industry():
    # 金色撕纸 + 褐色剪影工业风景（烟囱、厂房、拱桥、烟）
    pts = [(-30, 1060), (480, 1010), (520, 1640), (-30, 1680)]
    inner = f'<rect x="-30" y="1000" width="600" height="700" fill="url(#hatchDark)"/>'
    base = 1500
    inner += f'<path d="M-30,{base} L60,{base} L60,{base - 120} L110,{base - 160} L110,{base - 60} L170,{base - 60} L170,{base - 260} L195,{base - 260} L195,{base - 60} L250,{base - 60} L250,{base - 140} L320,{base - 190} L320,{base - 70} L380,{base - 70} L380,{base - 300} L405,{base - 300} L405,{base - 70} L520,{base - 70} L520,{base + 200} L-30,{base + 200} Z" fill="{SEPIA}" opacity="0.88"/>'
    for cx, cy in [(182, base - 300), (392, base - 340)]:
        for k in range(4):
            inner += f'<circle cx="{cx + k * 28}" cy="{cy - k * 40}" r="{26 + k * 10}" fill="{SEPIA}" opacity="{0.35 - k * 0.06:.2f}"/>'
    inner += line(f'M-30,{base + 60} Q60,{base} 150,{base + 60} Q240,{base} 330,{base + 60} Q420,{base} 520,{base + 60}', SEPIA, 10)
    return svg(piece(pts, 66, '#d9a64a', inner, texture=None)), (240, 1340)


def trees():
    # 金色撕纸 + 褐色树林剪影
    pts = [(640, 1040), (1110, 1000), (1110, 1650), (600, 1620)]
    inner = f'<rect x="600" y="1000" width="520" height="700" fill="url(#hatchDark)"/>'
    r = random.Random(9)
    for k in range(9):
        x = 640 + k * 55 + r.uniform(-15, 15)
        h = r.uniform(180, 330)
        inner += f'<ellipse cx="{x:.0f}" cy="{1560 - h:.0f}" rx="{h * 0.28:.0f}" ry="{h * 0.42:.0f}" fill="{SEPIA}" opacity="0.85"/>'
        inner += f'<rect x="{x - 6:.0f}" y="{1560 - h * 0.6:.0f}" width="12" height="{h * 0.6:.0f}" fill="{SEPIA}"/>'
    inner += f'<rect x="600" y="1550" width="520" height="120" fill="{SEPIA}" opacity="0.9"/>'
    return svg(piece(pts, 77, '#e0ae55', inner, texture=None)), (860, 1330)


def paper():
    body = f'<rect width="{W}" height="{H}" fill="{CREAM}"/><rect width="{W}" height="{H}" fill="url(#dots)" opacity="0.35"/>'
    body += f'<rect width="{W}" height="{H}" fill="#fff" filter="url(#grain)"/>'
    return svg(body)


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, 'paper.svg'), 'w') as f:
        f.write(paper())
    # 竖屏口播人物很满，只有头部两侧和肩膀上方露得出来 → 每张贴纸缩放 / 平移到上半部分，层层叠
    # (画法, 出现秒, 缩放, 平移x, 平移y)；出现顺序 / 节奏照参考，约 0.15~0.2 秒一张
    order = [
        (head, 0.1, 0.75, 0, 0),
        (sphere, 0.28, 0.75, 270, 0),
        (industry, 0.46, 0.85, 325, -918),
        (cream_tear, 0.62, 0.7, 0, 36),
        (computer, 0.78, 0.68, 0, -35),
        (brush, 0.96, 0.6, 432, 42),
        (trees, 1.14, 0.6, 414, -170),
    ]
    lines = []
    for i, (fn, at, k, dx, dy) in enumerate(order, 1):
        s, (cx, cy) = fn()
        s = s.replace('</defs>', f'</defs><g transform="translate({dx},{dy}) scale({k})">', 1).replace('</svg>', '</g></svg>')
        with open(os.path.join(out, f's{i}.svg'), 'w') as f:
            f.write(s)
        lines.append(f's{i}.svg|{cx * k + dx:.0f}|{cy * k + dy:.0f}|{at}')
    print('stickers 参数：')
    print('\n'.join(lines))
