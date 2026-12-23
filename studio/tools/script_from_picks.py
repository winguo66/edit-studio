"""按 AI 挑好的「每句用哪一遍」生成 script.json。

picks: [(段落, 显示文字, 转写里的原文片段, 从第几秒之后找, 备注)]
- 在逐字时间轴里找到「原文片段」在指定时间之后第一次出现的位置，得到这句的起止时间和逐字时间
- 没被任何一句覆盖的录音，自动归成「删掉的片段」，并按内容判断原因（重录 / 说一半重来 / 开拍前 / 口头禅）
用法：在别的脚本里 import 后调用 build(project_dir, asset_id, picks, questions, retakes_needed)
"""
import json
import re

PUNCT = re.compile(r"[，。！？、,.!?;；:：“”\"‘’…\s]")


# 查找时把常见同音字当成同一个字（转写两次可能一次「它」一次「他」、一次「的」一次「地」）
SAME = str.maketrans({"她": "他", "它": "他", "地": "的", "得": "的", "那": "哪"})


def norm(s):
    return PUNCT.sub("", s).upper().translate(SAME)


def build(project_dir, asset_id, picks, questions=(), retakes_needed=(), filler=("这个", "嗯", "啊", "呃")):
    tr = json.load(open(f"{project_dir}/transcripts/{asset_id}.json"))
    words = tr["words"]
    # 字符级时间轴
    chars, owner = [], []
    for i, w in enumerate(words):
        for ch in norm(w["text"]):
            chars.append(ch)
            owner.append(i)
    stream = "".join(chars)

    used = set()
    lines = []
    for k, (section, text, asr, after, note) in enumerate(picks):
        q = norm(asr)
        pos = -1
        start_at = 0
        while True:
            pos = stream.find(q, start_at)
            if pos < 0:
                raise ValueError(f"找不到：{asr}（{after}s 之后）")
            if words[owner[pos]]["start"] >= after - 0.05:
                break
            start_at = pos + 1
        wi = sorted(set(owner[pos : pos + len(q)]))
        ws = [words[i] for i in wi]
        used.update(wi)
        lines.append({
            "id": f"L{k + 1:02d}", "status": "keep", "section": section or None, "text": text, "raw": "".join(w["text"] for w in ws),
            "start": ws[0]["start"], "end": ws[-1]["end"], "note": note or None,
            "words": [{"t": w["text"], "s": w["start"], "e": w["end"]} for w in ws],
        })
    lines.sort(key=lambda l: l["start"])

    # 没用到的词 → 连续的归成一段删掉的片段
    cuts, cur = [], []
    for i, w in enumerate(words):
        if i in used:
            if cur:
                cuts.append(cur)
                cur = []
        else:
            if cur and w["start"] - cur[-1]["end"] > 1.2:
                cuts.append(cur)
                cur = []
            cur.append(w)
    if cur:
        cuts.append(cur)

    def reason(seg):
        t = norm("".join(w["text"] for w in seg))
        if seg[-1]["end"] < lines[0]["start"] and seg[0]["start"] < 5:
            return "开拍前", None
        if t in [norm(f) for f in filler]:
            return "口头禅 / 废话", None
        # 内容和附近保留的话大部分重合 → 重录（指向它后面紧接着保留的那句）
        near = [l for l in lines if seg[0]["start"] - 30 <= l["start"] <= seg[-1]["end"] + 60]
        pool = "".join(norm(l["text"] + l["raw"]) for l in near)
        common = sum(1 for i in range(len(t) - 1) if t[i:i + 2] in pool)
        if len(t) > 1 and common / (len(t) - 1) >= 0.5:
            nxt = next((l for l in lines if l["start"] >= seg[-1]["end"]), near[-1] if near else None)
            return "重录", nxt["id"] if nxt else None
        return "说一半重来 / 废弃", None

    cut_items = []
    for j, seg in enumerate(cuts):
        r, ref = reason(seg)
        cut_items.append({
            "id": f"C{j + 1:02d}", "status": "cut", "reason": r, "ref": ref, "text": "".join(w["text"] for w in seg), "raw": "".join(w["text"] for w in seg),
            "start": seg[0]["start"], "end": seg[-1]["end"], "words": [{"t": w["text"], "s": w["start"], "e": w["end"]} for w in seg],
        })
    out = {
        "asset": asset_id, "source": tr["source"], "model": tr["model"], "duration": tr["duration"],
        "questions": list(questions), "retakesNeeded": list(retakes_needed),
        "sentences": sorted(lines + cut_items, key=lambda s: s["start"]),
    }
    json.dump(out, open(f"{project_dir}/script.json", "w"), ensure_ascii=False, indent=1)
    return out
