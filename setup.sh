#!/bin/zsh
# 一键安装：检查环境 → 装 npm / Python 依赖 → 补字体 → 有 AI 助手 就装上 skill
# 用法：在包的根目录运行  zsh setup.sh
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
ok() { print -P "%F{green}✓%f $1"; }
warn() { print -P "%F{yellow}⚠%f $1"; }

[[ "$(uname)" == Darwin ]] || warn "抠像 / 手势跟踪用的是 macOS 自带的 Vision，别的系统上这两项不能用，其余功能正常"
command -v node >/dev/null || { warn "缺 Node.js（要 20 以上）：brew install node"; exit 1; }
command -v ffmpeg >/dev/null || { warn "缺 ffmpeg（要 7 以上）：brew install ffmpeg"; exit 1; }
command -v python3 >/dev/null || { warn "缺 python3"; exit 1; }
ok "node $(node -v)、$(ffmpeg -version | head -1 | cut -d' ' -f1-3)、$(python3 --version)"

npm --prefix studio install
ok "studio 依赖装好了"
python3 -m pip install --user -r requirements.txt
ok "Python 依赖装好了"

# 字体：思源黑体随包带了；另外三款请自己下（免费可商用，但不随包转发）。没有时先用思源黑体顶上，工作台能跑
F=studio/src/remotion/fonts
for f in AlimamaShuHeiTi-Bold.ttf XinYiGuanHei.ttf HouXianDai.otf; do
  if [[ ! -f "$F/$f" ]]; then
    if [[ -f "$HOME/Library/Fonts/$f" ]]; then cp "$HOME/Library/Fonts/$f" "$F/$f"; ok "从系统字体复制了 $f"
    else cp "$F/SourceHanSansSC-Bold.otf" "$F/$f"; warn "没找到 $f，先用思源黑体代替（下载后放进 $F/ 覆盖同名文件即可）"; fi
  fi
done

# 给 AI 助手的说明书是 AGENTS.md（AI 助手 通过 CLAUDE.md 读同一份）。
# 装了 AI 助手 的话，顺便把 skill 装上，在别的目录里也能找到这个工作台；没装或已有同名 skill 就跳过
if [[ -d "$HOME/.claude" && ! -e "$HOME/.claude/skills/video-edit" ]]; then
  mkdir -p "$HOME/.claude/skills/video-edit"
  ROOT="$ROOT" perl -pe 's/\{\{WORKBENCH\}\}/$ENV{ROOT}/g' skill/video-edit/SKILL.md > "$HOME/.claude/skills/video-edit/SKILL.md"
  ok "skill 装到了 ~/.claude/skills/video-edit"
fi

chmod +x 剪辑工作台.command
ok "装好了。启动：双击「剪辑工作台.command」，或 npm --prefix studio run dev → http://localhost:5173"
