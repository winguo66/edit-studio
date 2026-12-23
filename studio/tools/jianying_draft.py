"""
project.json → 剪映草稿

用法：studio/.venv-py/bin/python studio/tools/jianying_draft.py <项目> [--to 秒] [--name 草稿名] [--install]
  --to       只装前 N 秒（验证用）
  --name     草稿名，默认 <项目名>_剪映
  --install  装进剪映草稿目录（~/Movies/JianyingPro/User Data/Projects/com.lveditor.draft）；只会替换本脚本自己装过的同名草稿
  动效轨需要先逐个导出透明片段，没有时只导出画面、声音和字幕

对应关系：
  clips           → 主轨，引用原片（assets.source），in/out + 推镜（scale→zoomTo 用缩放关键帧）
  broll 动效      → 「B roll」轨，引用 media/broll/<id>.mp4；时间上重叠的自动分到 B roll 2、3…
                    blurFill（横屏素材上下模糊铺底）：剪映的「背景填充·模糊」只对主轨有效，画中画没有，所以用 ffmpeg 把同一段素材
                    做成放大 1.15 + 模糊 + 压暗的底片 media/jianying/bg/<id>.mp4，放在「B roll 底」轨
  其他动效        → 「动效 N」轨（按 track 分，重叠再分层），每个一段透明 mov
  subtitles       → 文字轨，可编辑；【】高亮去掉
  musicCues / sfx → 音频轨
剪映 Mac 读 draft_info.json，Windows 读 draft_content.json，两份都写。
"""
import hashlib, json, os, shutil, subprocess, sys, time, uuid
from collections import defaultdict
from pathlib import Path

import pyJianYingDraft as d
from pyJianYingDraft import ClipSettings, KeyframeProperty, TextSegment, TextStyle, TrackSpec, TrackType, Timerange

ROOT = Path(__file__).resolve().parents[2]
JY_ROOT = Path.home() / 'Movies/JianyingPro/User Data/Projects/com.lveditor.draft'
MARK = '.from-workbench'


def arg(k, default=None):
    a = sys.argv
    return a[a.index(k) + 1] if k in a else default


def resolve_project(p):
    q = Path(p)
    return q if q.is_dir() else ROOT / 'projects' / p


def lanes(items):
    """[(f0, f1, payload)]（帧）→ 按时间分层：重叠的放下一层。返回 [[payload…] 每层一组]，输入顺序决定谁在下层"""
    ends, out = [], []
    for f0, f1, payload in items:
        for i, e in enumerate(ends):
            if f0 >= e:
                ends[i] = f1
                out[i].append(payload)
                break
        else:
            ends.append(f1)
            out.append([payload])
    return out


def fit(items, fps, to):
    """[(start, dur, make)]（秒）→ 按帧对齐，只和前一段差 1 帧以内的重叠把起点推到前一段结尾（工作台浮点误差），
    超出 to 的截掉；返回 [(f0, f1, make(start, dur))]"""
    out, prev_end = [], -1
    for start, dur, make in sorted(items, key=lambda x: x[0]):
        f0, f1 = round(start * fps), round(min(start + dur, to) * fps)
        if prev_end - 1 <= f0 < prev_end:
            f0 = prev_end
        if f1 <= f0:
            continue
        out.append((f0, f1, make(f0 / fps, (f1 - f0) / fps)))
        prev_end = max(prev_end, f1)
    return out


def blur_bg(pdir, oid, src, frm, dur, speed, W, H, blur):
    """blurFill 的底片：同一段素材放大 1.15 铺满 + 高斯模糊 + 压暗到 55%（和 Main.jsx 的 blurFill 背景一致），没变就不重做"""
    out_dir = pdir / 'media/jianying/bg'
    out_dir.mkdir(parents=True, exist_ok=True)
    sig = hashlib.md5(json.dumps([src, frm, round(dur, 3), speed, W, H, blur]).encode()).hexdigest()[:8]
    out = out_dir / f'{oid}_{sig}.mp4'
    if not out.exists():
        for old in out_dir.glob(f'{oid}_*.mp4'):
            old.unlink()
        vf = f'setpts=PTS/{speed},scale={round(W * 1.15)}:{round(H * 1.15)}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=sigma={blur},colorchannelmixer=rr=0.55:gg=0.55:bb=0.55,fps=30'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(frm), '-t', str(dur * speed + 0.1), '-i', src, '-an', '-vf', vf, '-t', str(dur), '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', str(out)], check=True)
    return str(out)


def main():
    pdir = resolve_project(sys.argv[1])
    P = json.load(open(pdir / 'project.json'))
    fps = P['meta']['fps']
    W, H = P['meta']['width'], P['meta']['height']
    TO = float(arg('--to', 1e9))
    name = arg('--name', f"{P['meta']['name']}_剪映")
    us = lambda sec: round(round(sec * fps) * 1_000_000 / fps)  # 对齐到帧，主轨才能严丝合缝
    tr = lambda start, dur: Timerange(us(start), max(us(start + dur) - us(start), us(1 / fps)))
    abspath = lambda rel: str(rel if Path(rel).is_absolute() else pdir / rel)

    out_root = pdir / 'exports' / 'jianying'
    out_root.mkdir(parents=True, exist_ok=True)
    folder = d.DraftFolder(str(out_root))
    script = folder.create_draft(name, W, H, fps=fps, maintrack_adsorb=False, allow_replace=True)

    materials = {}

    def vmat(path):
        if path not in materials:
            materials[path] = d.VideoMaterial(path)
        return materials[path]

    def place(seg, scale, zoom_to, x, y, dur, base_scale=1.0):
        """工作台的 scale / zoomTo / x% / y%（CSS translate，向下为正）→ 剪映缩放 + 位移（半个画布为单位，向上为正）"""
        seg.clip_settings.transform_x = (x or 0) / 50
        seg.clip_settings.transform_y = -(y or 0) / 50
        s0, s1 = (scale or 1) * base_scale, (zoom_to or scale or 1) * base_scale
        seg.clip_settings.scale_x = seg.clip_settings.scale_y = s0
        if abs(s1 - s0) > 1e-6:
            seg.add_keyframe(KeyframeProperty.uniform_scale, 0, s0)
            seg.add_keyframe(KeyframeProperty.uniform_scale, us(dur) - 1, s1)
        return seg

    # 先把所有片段做出来，按组收集 (start, end, segment)，再按重叠分层建轨道（剪映一条轨上不能重叠）
    raw = defaultdict(list)  # 组名 → [(start, dur, make(start, dur) → seg)]；主轨已经首尾相接，直接按帧存

    t = 0.0
    for c in P['clips']:
        dur = c['out'] - c['in']
        if t >= TO:
            break
        dur = min(dur, TO - t)
        a = P['assets'][c['asset']]
        src = a['source'] if os.path.exists(a['source']) else abspath(a.get('proxy') or a['source'])
        seg = d.VideoSegment(vmat(src), tr(t, dur), source_timerange=tr(c['in'], dur), volume=c.get('volume', 1))
        place(seg, c.get('scale'), c.get('zoomTo'), c.get('x'), c.get('y'), dur)
        raw['主轨'].append((t, dur, lambda s0, d0, seg=seg: seg))
        t += dur

    # ---------- B roll ----------
    for o in P['overlays']:
        if o.get('hidden') or o['type'] != 'broll' or o['start'] >= TO:
            continue
        p = o.get('params', {})
        a = P['assets'].get(p.get('asset'))
        if not a:
            print('跳过 B roll（没有素材）', o['id'])
            continue
        speed = p.get('speed', 1) or 1
        m = vmat(abspath(a['source']))

        def make_broll(start, dur, p=p, m=m, speed=speed):
            src_from = p.get('from', 0)
            if src_from + dur * speed > m.duration / 1e6:  # 素材不够长就按素材截短
                dur = (m.duration / 1e6 - src_from) / speed
            seg = d.VideoSegment(m, tr(start, dur), source_timerange=Timerange(us(src_from), min(us(src_from + dur * speed) - us(src_from), m.duration - us(src_from))), speed=speed, volume=p.get('volume', 0))
            # 横屏素材进竖屏：剪映默认按宽适配（= 工作台 blurFill 的前景），cover 要放大到铺满
            fit_h = W * m.height / m.width if m.width else H
            base = 1.0
            y = p.get('y')
            if p.get('fit', 'cover') == 'blurFill':
                if y is None:
                    y = -5  # 工作台 blurFill 默认横画面上挪 5%
            elif fit_h < H - 1:
                base = H / fit_h
            return place(seg, p.get('scale'), p.get('zoomTo'), p.get('x'), y, dur, base)

        raw['B roll'].append((o['start'], o['duration'], make_broll))
        if p.get('fit', 'cover') == 'blurFill':
            bg = blur_bg(pdir, o['id'], abspath(a['source']), p.get('from', 0), min(o['duration'], TO - o['start']), speed, W, H, p.get('blur', 40))
            raw['B roll 底'].append((o['start'], o['duration'], lambda start, dur, bg=bg: d.VideoSegment(vmat(bg), tr(start, dur), source_timerange=tr(0, dur), volume=0)))

    # ---------- 文字动效：透明 mov ----------
    fx_index_file = pdir / 'media/jianying/fx/index.json'
    fx_index = json.load(open(fx_index_file)) if fx_index_file.exists() else {}
    for e in sorted(fx_index.values(), key=lambda e: (e['track'], e['start'])):
        f = pdir / e['file']
        if e['start'] >= TO:
            continue
        if not f.exists():
            print('缺动效文件', e['file'])
            continue
        raw[f"动效 {e['track']}"].append((e['start'], e['duration'], lambda start, dur, f=f: d.VideoSegment(vmat(str(f)), tr(start, dur), source_timerange=tr(0, dur), volume=0)))

    # ---------- 字幕 ----------
    st = P['subtitles'].get('style', {})
    size = round(st.get('fontSize', 60) / 60 * 7, 1)  # 工作台 60px ≈ 剪映字号 7（1080×1920 画布，目测对齐）
    y_pct = st.get('y', 23) + 2.5  # 工作台 y 是文字底边离下边的 %，剪映是文字中心
    text_y = -(1 - 2 * y_pct / 100)
    for s in P['subtitles'].get('items', []):
        if s['start'] >= TO:
            continue
        text = s['text'].replace('【', '').replace('】', '')
        raw['字幕'].append((s['start'], s['end'] - s['start'], lambda start, dur, text=text: TextSegment(text, tr(start, dur),
                          style=TextStyle(size=size, align=1, auto_wrapping=True, max_line_width=st.get('maxWidth', 92) / 100, letter_spacing=int(round(st.get('letterSpacing', 0) * 100))),
                          clip_settings=ClipSettings(transform_y=text_y),
                          shadow=d.TextShadow(alpha=0.75, color=(0, 0, 0), diffuse=15, distance=8, angle=-45))))

    # ---------- 音乐 / 音效 ----------
    for cue in P.get('musicCues') or []:
        if cue.get('muted') or cue['at'] >= TO:
            continue
        def make_music(start, dur, cue=cue):
            seg = d.AudioSegment(d.AudioMaterial(abspath(cue['src'])), tr(start, dur), source_timerange=tr(cue.get('from', 0), dur), volume=cue.get('volume', 1))
            seg.add_fade(us(cue.get('fadeIn', 0)), us(min(cue.get('fadeOut', 0), dur / 2)))
            return seg

        raw['音乐'].append((cue['at'], cue['dur'], make_music))
    for x in P.get('sfx') or []:
        if x.get('hidden') or x['at'] >= TO or not os.path.exists(abspath(x['src'])):
            continue
        m = d.AudioMaterial(abspath(x['src']))
        def make_sfx(start, dur, x=x, m=m):
            rng = tr(start, dur)
            rng = Timerange(rng.start, min(rng.duration, m.duration))  # 音效文件比一帧对齐后的时长短就按文件长度
            return d.AudioSegment(m, rng, source_timerange=Timerange(0, rng.duration), volume=x.get('volume', 1))

        raw['音效'].append((x['at'], x.get('dur') or m.duration / 1e6, make_sfx))

    # ---------- 建轨道（先加的在下面）并放片段 ----------
    kind = {'字幕': TrackType.text, '音乐': TrackType.audio, '音效': TrackType.audio}
    order = ['主轨', 'B roll 底', 'B roll'] + sorted(g for g in raw if g.startswith('动效')) + ['字幕', '音乐', '音效']
    plan = []  # (轨道名, type, [seg…])
    for g in order:
        if g not in raw:
            continue
        for i, segs in enumerate(lanes(fit(raw[g], fps, TO))):
            plan.append((g if i == 0 else f'{g} {i + 1}', kind.get(g, TrackType.video), segs))
    script.append_tracks([TrackSpec(tp, nm) for nm, tp, _ in plan])
    for nm, _, segs in plan:
        for seg in segs:
            script.add_segment(seg, nm)

    script.save()
    draft_dir = out_root / name
    content = json.loads((draft_dir / 'draft_content.json').read_text())
    # Mac 剪映读 draft_info.json；meta 指回自己的文件夹
    ident = str(uuid.uuid4()).upper()
    content.update(id=ident, name=name)
    for fn in ('draft_content.json', 'draft_info.json'):
        (draft_dir / fn).write_text(json.dumps(content, ensure_ascii=False))
    meta = json.loads((draft_dir / 'draft_meta_info.json').read_text())
    now = time.time_ns() // 1000
    meta.update(draft_id=ident, draft_name=name, draft_fold_path=str(draft_dir), draft_root_path=str(out_root), draft_json_file=str(draft_dir / 'draft_info.json'), draft_cover='', tm_duration=content['duration'], tm_draft_create=now, tm_draft_modified=now)
    (draft_dir / 'draft_meta_info.json').write_text(json.dumps(meta, ensure_ascii=False))
    (draft_dir / MARK).write_text('made by studio/tools/jianying_draft.py\n')
    print(f"草稿 {draft_dir}  时长 {content['duration'] / 1e6:.2f}s")
    for nm, _, segs in plan:
        print(f"  {nm:10} {len(segs)} 段")

    if '--install' in sys.argv:
        target = JY_ROOT / name
        if target.exists():
            if not (target / MARK).exists():
                sys.exit(f'剪映里已有同名草稿且不是本脚本装的，不覆盖：{target}')
            shutil.rmtree(target)
        shutil.copytree(draft_dir, target)
        meta.update(draft_fold_path=str(target), draft_root_path=str(JY_ROOT), draft_json_file=str(target / 'draft_info.json'))
        (target / 'draft_meta_info.json').write_text(json.dumps(meta, ensure_ascii=False))
        print('已装进剪映：', target, '（回剪映首页会出现；已打开的话先回首页）')


if __name__ == '__main__':
    main()
