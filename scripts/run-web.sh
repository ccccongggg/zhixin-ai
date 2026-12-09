#!/usr/bin/env bash
# 常驻启动前端：优先用生产构建的静态服务（5182），没有构建产物则退回 Vite dev（5181）
cd "$(dirname "$0")/.."
if [ -f apps/web/dist/index.html ]; then
  export PORT=5182
  export API_TARGET=http://127.0.0.1:8791
  exec node scripts/serve-static.mjs
fi
export VITE_ALLOWED_HOSTS=true
export VITE_API_TARGET=http://127.0.0.1:8791
exec npx vite --port 5181 --strictPort --host
