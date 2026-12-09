#!/usr/bin/env bash
# 常驻启动 SSH 隧道，并把当前公网域名写入 .public-url.txt
# 服务端每次建单都读该文件拼 notify_url —— 域名轮换后回调地址自动跟随，无需人工干预。
cd "$(dirname "$0")/.."
WEB_PORT=5181
[ -f apps/web/dist/index.html ] && WEB_PORT=5182
LOG=.public-tunnel.log

while true; do
  ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -o ServerAliveCountMax=100 \
      -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=no \
      -R "80:127.0.0.1:${WEB_PORT}" nokey@localhost.run >> "$LOG" 2>&1 &
  SSH_PID=$!

  # URL 一出现就写进运行时文件（不要等 ssh 退出，否则域名已变但文件还是旧的）
  for _ in $(seq 1 40); do
    URL=$(grep -aoE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG" 2>/dev/null | tail -1)
    if [ -n "$URL" ]; then
      printf '%s' "$URL" > .public-url.txt
      echo "[run-tunnel] 当前公网地址: $URL"
      break
    fi
    sleep 2
  done

  wait "$SSH_PID" 2>/dev/null
  echo "[run-tunnel] 隧道断开，5 秒后重连"
  sleep 5
done
