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
  alipay: {
    /** 生产 APP_ID（沙箱变量存在时走沙箱） */
    appId: process.env.ALIPAY_APP_ID?.trim() ?? '',
    /** 沙箱 APP_ID：一旦设置则整个渠道走沙箱网关 */
    sandboxAppId: process.env.ALIPAY_SANDBOX_APP_ID?.trim() ?? '',
    /** 应用私钥：官方密钥工具产出（PKCS8）或沙箱下发的裸 base64 */
    privateKey: process.env.ALIPAY_PRIVATE_KEY ?? '',
    sandboxPrivateKey: process.env.ALIPAY_SANDBOX_PRIVATE_KEY ?? '',
    /** 支付宝公钥：上传应用公钥后由开放平台下发 */
    alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY ?? '',
    sandboxAlipayPublicKey: process.env.ALIPAY_SANDBOX_PUBLIC_KEY ?? '',
    /** 回调与回跳地址：必须是支付宝服务器可公网访问的固定地址 */
    notifyUrl: process.env.ALIPAY_NOTIFY_URL?.trim() ?? '',
    returnUrl: process.env.ALIPAY_RETURN_URL?.trim() ?? '',
    /** 卖家身份：回调需校验 seller_id 或 seller_email，逗号分隔可给多个 */
    sellerId: process.env.ALIPAY_SELLER_ID?.trim() ?? '',
    sellerEmail: process.env.ALIPAY_SELLER_EMAIL?.trim() ?? '',
  },
} as const;

export function isAiEnabled(): boolean {
  return Boolean(config.ai.baseUrl && config.ai.apiKey);
}
