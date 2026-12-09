#!/usr/bin/env bash
# 常驻启动后端（Fastify，端口 8791）
# 必须在 apps/server 下运行：dotenv 读 cwd 的 .env（apps/server/.env），
# 且 @zhixin/shared 的路径别名也要在该 tsconfig 上下文里解析。
cd "$(dirname "$0")/../apps/server"
export PORT=8791
exec npx tsx src/index.ts
