#!/usr/bin/env bash
# 常驻启动后端（Fastify，端口 8791）
cd "$(dirname "$0")/.."
export PORT=8791
exec npx tsx apps/server/src/index.ts
