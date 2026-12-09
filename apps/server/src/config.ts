import 'dotenv/config';

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  version: '0.2.0-prd-v1.2',
  host: process.env.HOST ?? '127.0.0.1',
  port: num(process.env.PORT, 8790),
  ai: {
    baseUrl: process.env.AI_BASE_URL?.trim() ?? '',
    apiKey: process.env.AI_API_KEY?.trim() ?? '',
    model: process.env.AI_MODEL?.trim() || 'deepseek-chat',
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 30_000),
  },
  billing: {
    /** mock 为骨架默认；alipay 由支付会话接入 Vibe Pay 后启用 */
    provider: (process.env.BILLING_PROVIDER?.trim() || 'mock') as 'mock' | 'alipay',
  },
} as const;

export function isAiEnabled(): boolean {
  return Boolean(config.ai.baseUrl && config.ai.apiKey);
}
