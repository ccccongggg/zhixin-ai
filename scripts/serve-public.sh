#!/usr/bin/env bash
# 一键把知信AI（zhixin-ai）暴露到公网，并打印当前可用地址。
#
# 为什么需要它：免费隧道（localhost.run / trycloudflare）都会轮换域名或限流，
# 提交表单里填的地址随时可能失效。这个脚本随时能给你一个「此刻可用」的地址。
#
# 用法：
#   bash scripts/serve-public.sh            # 起隧道并打印地址
#   bash scripts/serve-public.sh --url-only # 只打印当前地址
#
# 组成：Vue 前端(5181，代理 /api) + Fastify 后端(8791) + 一条 SSH 隧道
set -u
cd "$(dirname "$0")/.."

WEB_PORT="${WEB_PORT:-5181}"
API_PORT="${API_PORT:-8791}"
LOG=".public-tunnel.log"

if [ "${1:-}" = "--url-only" ]; then
  grep -oE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG" 2>/dev/null | tail -1
  exit 0
fi

# 1) 后端
if ! curl -s -o /dev/null -m 3 "http://127.0.0.1:${API_PORT}/api/health"; then
  echo "[serve-public] 启动后端 :${API_PORT}"
  ( cd apps/server && PORT="${API_PORT}" npx tsx src/index.ts ) > .public-server.log 2>&1 &
  sleep 8
fi

# 2) 前端（host 白名单必须放开，否则隧道域名会 403）
if ! curl -s -o /dev/null -m 3 "http://localhost:${WEB_PORT}/"; then
  echo "[serve-public] 启动前端 :${WEB_PORT}"
  ( cd apps/web && VITE_ALLOWED_HOSTS=true VITE_API_TARGET="http://127.0.0.1:${API_PORT}" \
      npx vite --port "${WEB_PORT}" --strictPort --host ) > .public-web.log 2>&1 &
  sleep 8
fi

# 3) 隧道（旧的先收掉，避免多开）
pkill -f "nokey@localhost.run" 2>/dev/null
sleep 2
nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -o ServerAliveCountMax=100 \
      -R "80:127.0.0.1:${WEB_PORT}" nokey@localhost.run > "$LOG" 2>&1 &

# 4) 等地址
for i in $(seq 1 20); do
  URL=$(grep -oE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG" 2>/dev/null | tail -1)
  if [ -n "$URL" ]; then
    # 写入运行时地址文件：服务端每次建单都读它拼 notify_url，
    # 域名轮换后回调地址自动跟随，无需改 .env、也无需重建订单。
    printf '%s' "$URL" > "$(dirname "$0")/../.public-url.txt"
    printf '\n  作品访问地址（此刻可用）: %s\n' "$URL"
    printf '  自检                    : %s\n' "$(curl -s -o /dev/null -w '%{http_code}' -m 25 "${URL}/api/health" 2>/dev/null)"
    printf '\n  ! 免费隧道会轮换域名，失效时重新运行本脚本拿新地址。\n'
    printf '  固定域名正解：Cloudflare 命名隧道 -> 永久 *.cfargotunnel.com\n\n'
    exit 0
  fi
  sleep 3
done
echo "[serve-public] 隧道建立失败，请看 $LOG"
exit 1
