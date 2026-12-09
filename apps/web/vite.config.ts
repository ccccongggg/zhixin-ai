import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // 直接消费 TS 源码，免去 shared 包的构建步骤
      '@zhixin/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5180,
    strictPort: true,
    // 作品需要通过公网隧道对外提供访问，Vite 默认只放行 localhost，
    // 会返回 403 "This host is not allowed"。隧道域名每次重建都会变，
    // 无法逐个枚举，故用环境变量放行：VITE_ALLOWED_HOSTS=true 放开全部，
    // 或给逗号分隔的域名列表；未设置时维持默认（仅本机）。
    allowedHosts: (() => {
      const raw = process.env.VITE_ALLOWED_HOSTS?.trim();
      if (!raw) return undefined;
      if (raw === 'true' || raw === '*') return true;
      return raw.split(',').map((h) => h.trim()).filter(Boolean);
    })(),
    proxy: {
      '/api': {
        // 目标可由环境变量指定，避免多会话并行时端口被抢占导致代理指向错误的实例
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8790',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
