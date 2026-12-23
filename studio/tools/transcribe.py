"""语音转写：输出带词级时间戳的 JSON，供工作台生成字幕。

用法: python3 tools/transcribe.py <视频文件> <输出.json> [--model large-v3-turbo] [--hint "专有名词…"]
"""
import argparse
import json
import re
import subprocess

from faster_whisper import WhisperModel

PUNCT = re.compile(r"[，。！？、,.!?;；:：\"“”‘’…]+")
MAX_CHARS = 14  # 单行字幕最多字数


def split_words(words):
    """按标点、停顿和长度把词级结果切成字幕短句。"""
    lines, cur = [], []

    def flush():
        text = PUNCT.sub("", "".join(w["text"] for w in cur)).strip()
        if text:
            lines.append({"start": cur[0]["start"], "end": cur[-1]["end"], "text": text})
        cur.clear()

    for w in words:
        if cur and (w["start"] - cur[-1]["end"] > 0.45):
            flush()
        cur.append(w)
        length = len(PUNCT.sub("", "".join(x["text"] for x in cur)))
        if PUNCT.search(w["text"]) or length >= MAX_CHARS:
            flush()
    if cur:
        flush()
    return lines


def clean(text):
    # Whisper 常把缩写写成 "A." "I."，去掉字母后的点，避免被当成句末断行
    return re.sub(r"(?<=[A-Za-z])\.", "", text.strip())


def audio_start(src):
    """音频轨的起点（秒）。外录音频对齐后代理里的声音可能从第 2.5 秒才开始，faster-whisper 从 0 算，要把这段加回去，
    不然所有时间都比画面早。"""
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', src], capture_output=True, text=True)
    try:
        return max(0.0, float(r.stdout.strip() or 0))
    except ValueError:
        return 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--hint", default="")
    args = ap.parse_args()
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        args.src,
        language="zh",
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,
        hallucination_silence_threshold=1.0,
        # 逐字记录：口播里同一句常说好几遍、说一半重来，要把重复和口头禅都转出来，剪辑时才挑得出来
        initial_prompt="以下是普通话口播的逐字记录，使用简体中文。说话人会重复、说一半重来、有嗯、啊、呃，都照实写出来，不要合并重复的字词。" + args.hint,
    )
    off = audio_start(args.src)
    words = []
    for seg in segments:
        for w in seg.words or []:
            words.append({"start": round(w.start + off, 3), "end": round(w.end + off, 3), "text": clean(w.word)})
        print(f"progress {seg.end / info.duration:.3f}", flush=True)
    result = {"source": args.src, "model": args.model, "duration": info.duration, "audioStart": off, "words": words, "lines": split_words(words)}
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print("done", flush=True)


if __name__ == "__main__":
    main()
