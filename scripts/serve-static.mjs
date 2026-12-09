/**
 * 零依赖静态服务 + /api 代理 —— 用于把前端生产构建产物对外提供访问。
 *
 * 为什么不用 Vite dev server：
 *  1. dev server 依赖 host 白名单（隧道域名会 403）、且默认只监听 IPv6 `::1`；
 *  2. dev server 是开发态，评审期间不该跑开发服务器；
 *  3. 这个脚本只用 Node 内置模块，nohup 常驻即可，不受任务回收影响。
 *
 * 用法：
 *   node scripts/serve-static.mjs                      # 默认 5182 端口，代理到 8791
 *   PORT=5300 API_TARGET=http://127.0.0.1:8791 node scripts/serve-static.mjs
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', 'apps', 'web', 'dist');
const PORT = Number(process.env.PORT ?? 5182);
const API_TARGET = process.env.API_TARGET ?? 'http://127.0.0.1:8791';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

if (!existsSync(ROOT)) {
  console.error(`[serve-static] 找不到构建产物：${ROOT}\n请先执行：pnpm --filter @zhixin/web build`);
  process.exit(1);
}

/** 把 /api/* 转发到后端 */
function proxy(req, res) {
  const target = new URL(req.url ?? '/', API_TARGET);
  const options = {
    hostname: target.hostname,
    port: target.port || 80,
    path: target.pathname + target.search,
    method: req.method,
    headers: { ...req.headers, host: target.host },
  };
  const upstream = createServer; // 占位，实际用 http.request
  void upstream;
  import('node:http').then(({ request }) => {
    const proxied = request(options, (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    });
    proxied.on('error', (error) => {
      res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: { code: 'PROXY_ERROR', message: String(error) } }));
    });
    req.pipe(proxied);
  });
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname.startsWith('/api/')) return proxy(req, res);

  // 静态文件：先找精确路径，找不到就回落到 index.html（SPA 路由）
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  let file = join(ROOT, rel);
  if (!file.startsWith(ROOT)) file = join(ROOT, 'index.html');
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) file = join(ROOT, 'index.html');

  res.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': file.includes('assets') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[serve-static] ${ROOT}`);
  console.log(`[serve-static] http://127.0.0.1:${PORT}  →  /api 代理到 ${API_TARGET}`);
});
