#!/usr/bin/env bash
# Cloudflare 命名隧道 —— 永久固定域名 + 开机自启 + 断线重连
#
# 为什么必须用它（免费隧道实测结论）：
#   trycloudflare 快速隧道：429 限流、API 超时、进程被回收、域名每次都变
#   localhost.run SSH 隧道 ：请求被拖慢 25–60 秒、域名周期轮换、隧道频繁断
#   Cloudflare 命名隧道    ：永久 <名字>.cfargotunnel.com、不限流、不轮换、可开机自启
#
# 前置（一次性，需人工完成）：
#   1. 注册 Cloudflare 账号（免费）：https://dash.cloudflare.com/sign-up
#   2. 登录授权并创建隧道：
#        cloudflared tunnel login
#        cloudflared tunnel create zhixin-ai
#      记下输出的 Tunnel ID 与 credentials 文件路径
#   3. 把 Tunnel ID 填到本项目根的 .cloudflare-tunnel.env：
#        TUNNEL_ID=<你的 Tunnel ID>
#        TUNNEL_NAME=zhixin-ai
#
# 之后本脚本由计划任务 ZhixinAI-Tunnel 在登录时自动拉起，
# 并把当前公网域名写入 .public-url.txt（服务端每次建单都读它拼 notify_url）。
set -u
cd "$(dirname "$0")/.."

ENV_FILE=".cloudflare-tunnel.env"
CLOUDFLARED="${CLOUDFLARED:-/c/Program Files (x86)/cloudflared/cloudflared.exe}"

if [ ! -f "$ENV_FILE" ]; then
  echo "[run-tunnel-cf] 未找到 $ENV_FILE —— 请先完成 cloudflared tunnel login / create 并填写 TUNNEL_ID"
  exit 1
fi
# shellcheck disable=SC1090
source "$ENV_FILE"

WEB_PORT=5181
[ -f apps/web/dist/index.html ] && WEB_PORT=5182

if [ ! -x "$CLOUDFLARED" ]; then
  CLOUDFLARED="/c/Program Files (x86)/cloudflared/cloudflared.exe"
fi

CRED_DIR="$HOME/.cloudflared"
CRED_FILE="$CRED_DIR/${TUNNEL_ID}.json"

echo "[run-tunnel-cf] 隧道 ${TUNNEL_NAME} (${TUNNEL_ID}) → localhost:${WEB_PORT}"
echo "[run-tunnel-cf] 凭据: $CRED_FILE"

while true; do
  "$CLOUDFLARED" tunnel --no-autoupdate --url "http://127.0.0.1:${WEB_PORT}" \
      --credentials-file "$CRED_FILE" "${TUNNEL_ID}" >> .public-tunnel.log 2>&1
  echo "[run-tunnel-cf] 隧道断开，5 秒后重连"
  sleep 5
done
