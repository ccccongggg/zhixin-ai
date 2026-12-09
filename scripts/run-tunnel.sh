#!/usr/bin/env bash
# 常驻启动 SSH 隧道，并把当前公网域名写入 .public-url.txt
# 服务端每次建单都读该文件拼 notify_url —— 域名轮换后回调地址自动跟随。
cd "$(dirname "$0")/.."
WEB_PORT=5181
[ -f apps/web/dist/index.html ] && WEB_PORT=5182
LOG=.public-tunnel.log
while true; do
  ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -o ServerAliveCountMax=100 \
      -o ExitOnForwardFailure=yes -R "80:127.0.0.1:${WEB_PORT}" nokey@localhost.run \
      >> "$LOG" 2>&1
  # 隧道断了就重连，并把新域名写进运行时文件
  URL=$(grep -oE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG" 2>/dev/null | tail -1)
  [ -n "$URL" ] && printf '%s' "$URL" > .public-url.txt
  sleep 5
done
