"""成片复检：把导出的成片重新转写一遍，和文稿逐字比对，找出残留的重录 / 被切掉的字。

用法: python3 tools/qa_check.py <项目目录> <成片.mp4>
注意：转写本身有误差（同音字、数字写法、偶尔重复幻觉），差异处要再单独截那一段转写确认，不要直接当成剪辑问题。
"""
import difflib
import json
import re
import subprocess
import sys
import tempfile

proj, video = sys.argv[1], sys.argv[2]
script = json.load(open(f"{proj}/script.json"))
project = json.load(open(f"{proj}/project.json"))
kept = [s for s in script["sentences"] if s["status"] == "keep"]
norm = lambda s: re.sub(r"[，。！？、,.!?；;：:“”\"\s]", "", s).upper()

out = tempfile.mktemp(suffix=".json")
args = ["python3", __file__.replace("qa_check.py", "transcribe.py"), video, out]
if project.get("transcribeHint"):
    args += ["--hint", project["transcribeHint"]]
subprocess.run(args, check=True, stdout=subprocess.DEVNULL)
got = norm("".join(w["text"] for w in json.load(open(out))["words"]))
drop = script.get("dropWords", {})
exp = ""
for s in kept:
    raw = norm(s["raw"])
    for w in drop.get(s["id"], []):
        raw = raw.replace(norm(w), "", 1)
    exp += raw
sm = difflib.SequenceMatcher(None, exp, got, autojunk=False)
print(f"相似度 {sm.ratio():.3f}（期望 {len(exp)} 字，成片 {len(got)} 字）")
for op, a1, a2, b1, b2 in sm.get_opcodes():
    if op == "equal":
        continue
    big = (a2 - a1) >= 4 or (b2 - b1) >= 4
    print(f"{'⚠ ' if big else '  '}{op:7} …{exp[max(0, a1 - 8):a1]}【文稿:{exp[a1:a2]}｜成片:{got[b1:b2]}】{exp[a2:a2 + 6]}…")
print("\n⚠ 标记的是 4 个字以上的差异（可能是残留重录或切掉了字），需要截那一段单独转写确认")
