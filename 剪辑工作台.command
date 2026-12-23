#!/bin/zsh
# 双击启动剪辑工作台（已经在运行时只会打开浏览器）
cd "$(dirname "$0")/studio"
[ -d node_modules ] || npm install
if curl -s -o /dev/null http://localhost:5173; then
  open http://localhost:5173
else
  (sleep 2 && open http://localhost:5173) &
  npm run dev
fi
