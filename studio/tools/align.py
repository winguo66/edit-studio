"""外录音频 ↔ 视频自带声音 对齐。

用法: python3 tools/align.py <视频> <音频>
输出 JSON: {"offset": 秒, "drift": 秒, "confidence": 0~1}
  offset：视频时间 = 音频时间 + offset（offset 为负表示外录音频比视频早开始录）
  drift：结尾处测得的 offset 减去开头处的 offset（时钟漂移，|drift| < 0.02 可以忽略）

方法：两路声音都解码成 8kHz 单声道，取 1ms 一帧的对数能量包络（不同麦克风波形不同，但响度起伏一致），
做 FFT 互相关找峰值；再在开头 / 结尾各取一段分别测一次，算漂移。
"""
import json
import subprocess
import sys

import numpy as np
from scipy.signal import correlate

SR = 8000
HOP = 8  # 1ms


def decode(path, start=None, dur=None):
    cmd = ["ffmpeg", "-v", "error"]
    if start is not None:
        cmd += ["-ss", str(start)]
    if dur is not None:
        cmd += ["-t", str(dur)]
    cmd += ["-i", path, "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32)


def envelope(x):
    n = len(x) // HOP
    e = np.log1p(1000 * np.sqrt((x[: n * HOP].reshape(n, HOP) ** 2).mean(axis=1)))
    e = e - np.convolve(e, np.ones(200) / 200, mode="same")  # 去掉慢变化，只留起伏
    return (e - e.mean()) / (e.std() + 1e-9)


def best_lag(v, a, max_lag_s):
    """返回 (lag 秒, 置信度)：v[t] ≈ a[t - lag]"""
    c = correlate(v, a, mode="full", method="fft")
    lags = np.arange(-len(a) + 1, len(v))
    keep = np.abs(lags) <= max_lag_s * 1000
    c, lags = c[keep], lags[keep]
    i = int(np.argmax(c))
    peak = c[i]
    others = np.delete(c, slice(max(0, i - 50), i + 50))
    conf = float(1 - (others.max() / peak)) if peak > 0 and len(others) else 0.0
    return lags[i] / 1000.0, conf


def main():
    video, audio = sys.argv[1], sys.argv[2]
    max_lag = 60
    v_all, a_all = decode(video), decode(audio)
    dv, da = len(v_all) / SR, len(a_all) / SR
    # 整段粗对齐
    off, conf = best_lag(envelope(v_all), envelope(a_all), max_lag)
    # 开头 / 结尾各 40 秒精测，算漂移
    win = min(40.0, dv / 3)
    v0 = envelope(decode(video, 0, win))
    a0 = envelope(decode(audio, max(0, -off), win + 10))
    o0, _ = best_lag(v0, a0, 12)
    o0 = o0 - max(0, -off)
    ts = max(0.0, dv - win)
    v1 = envelope(decode(video, ts, win))
    a_start = max(0, ts - off - 5)
    a1 = envelope(decode(audio, a_start, win + 10))
    o1, _ = best_lag(v1, a1, 12)
    o1 = ts + o1 - a_start
    print(json.dumps({"offset": round(o0, 4), "drift": round(o1 - o0, 4), "span": round(ts, 3), "confidence": round(conf, 3),
                      "videoDuration": round(dv, 3), "audioDuration": round(da, 3)}))


if __name__ == "__main__":
    main()
