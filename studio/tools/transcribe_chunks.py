"""按停顿切段的逐段转写：每一遍重录 / 说一半重来都单独成段，重复的话藏不住。

整段转写（transcribe.py）时识别模型会把紧挨着的几遍重复合并成一遍，剪出来就带着重复的声音
。
这里先用 silencedetect 按 0.25 秒以上的停顿把录音切成一小段一小段，再逐段识别，时间加回段起点。

用法: python3 tools/transcribe_chunks.py <视频> <输出.json> [--from 秒 --to 秒] [--hint "专有名词"]
输出格式和 transcribe.py 一样（words / lines），多一个 chunks：[{start, end, text}]
"""
import argparse
import json
import re
import subprocess

import numpy as np
from faster_whisper import WhisperModel

# 很短或几乎静音的片段，识别模型会「幻听」出这类话
HALLU = re.compile(r"点赞|订阅|转发|打赏|字幕|明镜|栏目|谢谢观看|感谢收看|请不吝")
PUNCT = re.compile(r"[，。！？、,.!?;；:：\"“”‘’…]+")


def audio_start(src):
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', src], capture_output=True, text=True)
    try:
        return max(0.0, float(r.stdout.strip() or 0))
    except ValueError:
        return 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('out')
    ap.add_argument('--from', dest='t0', type=float, default=0)
    ap.add_argument('--to', dest='t1', type=float, default=None)
    ap.add_argument('--hint', default='')
    ap.add_argument('--model', default='large-v3-turbo')
    args = ap.parse_args()
    SR = 16000
    # 按视频时间读声音（ffmpeg 会按音轨起点补齐，时间和画面一致）
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(args.t0), '-i', args.src]
    if args.t1:
        cmd += ['-t', str(args.t1 - args.t0)]
    raw = subprocess.run(cmd + ['-vn', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    # 20ms 一格的音量 → 找说话段（> -38dB），中间停顿 >= 0.25 秒就切开
    hop = int(0.02 * SR)
    db = np.array([20 * np.log10(np.sqrt(np.mean(x[i:i + hop] ** 2)) + 1e-9) for i in range(0, len(x) - hop, hop)])
    voiced = db > -38
    segs, start, quiet = [], None, 0
    for i, v in enumerate(voiced):
        if v:
            if start is None:
                start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet * 0.02 >= 0.25:
                segs.append([start, i - quiet + 1])
                start, quiet = None, 0
    if start is not None:
        segs.append([start, len(voiced)])
    segs = [[a * 0.02, b * 0.02] for a, b in segs if (b - a) * 0.02 >= 0.25]
    model = WhisperModel(args.model, device='cpu', compute_type='int8')
    words, chunks = [], []
    for k, (a, b) in enumerate(segs):
        a0, b0 = max(0, a - 0.08), min(len(x) / SR, b + 0.12)
        clip = x[int(a0 * SR):int(b0 * SR)]
        res, _ = model.transcribe(clip, language='zh', word_timestamps=True, vad_filter=False, condition_on_previous_text=False, temperature=0,
                                  initial_prompt='以下是普通话口播的逐字记录，使用简体中文。' + args.hint)
        res = list(res)
        text = ''.join(s.text for s in res).strip()
        if not text or HALLU.search(text) or all(s.no_speech_prob > 0.6 for s in res):
            continue
        base = args.t0 + a0
        chunks.append({'start': round(base + (a - a0), 3), 'end': round(base + (b - a0), 3), 'text': text})
        for s in res:
            for w in s.words or []:
                words.append({'start': round(base + w.start, 3), 'end': round(base + w.end, 3), 'text': w.word.strip()})
        print(f'progress {k / max(1, len(segs)):.3f}', flush=True)
    lines = [{'start': c['start'], 'end': c['end'], 'text': PUNCT.sub('', c['text'])} for c in chunks]
    json.dump({'source': args.src, 'model': args.model + ' · 按停顿切段', 'duration': len(x) / SR + args.t0, 'words': words, 'lines': lines, 'chunks': chunks},
              open(args.out, 'w'), ensure_ascii=False, indent=1)
    print('done', flush=True)


if __name__ == '__main__':
    main()
