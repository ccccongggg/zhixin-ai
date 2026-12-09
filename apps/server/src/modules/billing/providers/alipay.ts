/**
 * 支付宝 AI 付 · Vibe Pay 基础收款能力 —— 真实渠道适配器。
 *
 * 对应 PRD V1.2 冻结的「知心AI高级体验包」：9.90 元 / 30 天 / 100 次 / 无自动续费。
 *
 * 官方依据：
 * - 接入指南 https://aipay.alipay.com/docs/vibe-pay/ai-web-app-payment-qianyi/ai-web-app-payment-integration-guide.md
 * - 异步通知 https://aipay.alipay.com/docs/vibe-pay/ai-web-app-payment-qianyi/api-list/async-notify-verify.md
 *
 * 关键约定（都来自官方文档，勿凭直觉改）：
 *  1. 下单用 `alipay.trade.page.pay`，响应是 HTML form，必须在浏览器渲染并提交；
 *  2. 异步通知是 `application/x-www-form-urlencoded` 表单，不能按 JSON 解析；
 *  3. 验签用 SDK 的 `checkNotifySignV2`，禁止手写 RSA；
 *  4. 验签后必须二次校验 app_id / out_trade_no / total_amount / seller_id|seller_email，
 *     预期值取运行时配置，不从通知参数本身取；
 *  5. 只有 TRADE_SUCCESS / TRADE_FINISHED 且不含 out_biz_no/gmt_refund/refund_fee 才算付款成功；
 *  6. 成功必须返回 HTTP 200 + 正文正好 `success`（7 字符），失败返回 `fail`（4 字符）；
 *  7. 官方要求「通知处理 + 交易查询」同时实现 —— 本文件同时提供查单兜底。
 *
 * 金额约定：内部一律整数「分」，出站转「元」字符串两位小数，入站转回分再比。禁止浮点比较。
 */
import { createPrivateKey } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AlipaySdk } from 'alipay-sdk';

/* ---------------- 配置读取 ---------------- */

export interface AlipayChannelConfig {
  appId: string;
  privateKey: string;
  alipayPublicKey: string;
  keyType: 'PKCS1' | 'PKCS8';
  signType: 'RSA2';
  gateway: string;
  sellerId?: string;
  sellerEmail?: string;
  notifyUrl?: string;
  returnUrl?: string;
  productCode: string;
  sandbox: boolean;
}

function trim(raw: string | undefined): string {
  if (!raw) return '';
  return (raw.includes('\\n') ? raw.replace(/\\n/g, '\n') : raw).trim();
}

/**
 * 规范化应用私钥并判定格式。
 *
 * 两种输入都要支持：
 *  1. 带 PEM 头尾的文本（官方密钥工具「生成密钥」输出）；
 *  2. **裸 base64**（官方沙箱下发的就是这种，没有任何 PEM 头尾）。
 *
 * 格式判定不靠猜：裸 base64 用 Node `createPrivateKey` 逐个试 pkcs8 / pkcs1，
 * 以 crypto 模块的解析结果为准；解析不了就抛错，绝不静默降级。
 */
export function normalizePrivateKey(raw: string): { key: string; keyType: 'PKCS1' | 'PKCS8' } {
  const text = trim(raw);
  if (!text) throw new Error('应用私钥为空');

  if (text.includes('BEGIN RSA PRIVATE KEY')) return { key: text, keyType: 'PKCS1' };
  if (text.includes('BEGIN PRIVATE KEY')) return { key: text, keyType: 'PKCS8' };

  const der = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  for (const [type, header] of [
    ['pkcs8', 'PRIVATE KEY'],
    ['pkcs1', 'RSA PRIVATE KEY'],
  ] as const) {
    try {
      createPrivateKey({ key: der, format: 'der', type });
      return {
        key: `-----BEGIN ${header}-----\n${text.replace(/\s+/g, '')}\n-----END ${header}-----`,
        keyType: type === 'pkcs8' ? 'PKCS8' : 'PKCS1',
      };
    } catch {
      // 试下一种格式
    }
  }
  throw new Error(
    '应用私钥格式无法识别：既不是 PEM 文本，也无法解析为 PKCS#8 / PKCS#1 DER。' +
      '请用支付宝开放平台密钥工具重新导出。',
  );
}

/** 规范化支付宝公钥；沙箱下发同样是裸 base64，需补 PEM 头尾 SDK 才能用 */
export function normalizePublicKey(raw: string): string {
  const text = trim(raw);
  if (!text) return '';
  if (text.includes('BEGIN PUBLIC KEY') || text.includes('BEGIN CERTIFICATE')) return text;
  return `-----BEGIN PUBLIC KEY-----\n${text.replace(/\s+/g, '')}\n-----END PUBLIC KEY-----`;
}

function readEnv(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value && value.length > 0 ? value : undefined;
}

/**
 * 运行时公网地址。
 *
 * 为什么要它：免费隧道（trycloudflare / localhost.run）的域名每次重建都会变，
 * 而 `notify_url` 是在**建单时固化进支付表单**的 —— 域名一变，付款通知就打到失效地址，
 * 订单永远收不到权益。
 *
 * 解法：隧道启动脚本把当前公网域名写进 `RUNTIME_PUBLIC_URL_FILE`（默认 `.public-url.txt`），
 * 服务端在**每次建单时**读它来拼 notify_url / return_url。
 * 这样域名轮换、重启、换隧道都无需人工干预，回调地址自动跟随。
 *
 * 优先级：运行时文件 > 环境变量。文件不存在时退回 .env 的静态配置。
 */
function readRuntimePublicUrl(): string | undefined {
  const file = process.env.RUNTIME_PUBLIC_URL_FILE?.trim() || '.public-url.txt';
  const candidates = [
    file,
    join(process.cwd(), file),
    join(process.cwd(), '..', file),
    join(process.cwd(), '..', '..', file),
  ];
  for (const candidate of candidates) {
    try {
      if (!existsSync(candidate)) continue;
      const url = readFileSync(candidate, 'utf8').trim().replace(/\/+$/, '');
      if (/^https?:\/\/[a-z0-9.-]+$/i.test(url)) return url;
    } catch {
      // 读不到就试下一个候选路径
    }
  }
  return undefined;
}

/**
 * 读取运行时支付配置；返回 null 表示该渠道未开通。
 *
 * 测试密钥优先：`ALIPAY_TEST_PRIVATE_KEY` / `ALIPAY_TEST_PUBLIC_KEY` 存在时覆盖沙箱密钥。
 * 这对「自签自验」——应用私钥与支付宝公钥本就不是一对，
 * 本地自测若用应用私钥签通知、再用支付宝公钥验，必然失败，
 * 那验证的是密钥不匹配而不是验签逻辑。详见 scripts/notify-selftest.ts。
 */
export function getAlipayConfig(): AlipayChannelConfig | null {
  const sandbox = readEnv('ALIPAY_SANDBOX_APP_ID') !== undefined;
  const appId = readEnv(sandbox ? 'ALIPAY_SANDBOX_APP_ID' : 'ALIPAY_APP_ID');
  const privateKeyRaw =
    readEnv('ALIPAY_TEST_PRIVATE_KEY') ?? trim(readEnv(sandbox ? 'ALIPAY_SANDBOX_PRIVATE_KEY' : 'ALIPAY_PRIVATE_KEY'));
  const alipayPublicKeyRaw =
    readEnv('ALIPAY_TEST_PUBLIC_KEY') ?? trim(readEnv(sandbox ? 'ALIPAY_SANDBOX_PUBLIC_KEY' : 'ALIPAY_PUBLIC_KEY'));
  if (!appId || !privateKeyRaw || !alipayPublicKeyRaw) return null;

  const normalized = normalizePrivateKey(privateKeyRaw);
  const gateway =
    readEnv(sandbox ? 'ALIPAY_SANDBOX_GATEWAY' : 'ALIPAY_GATEWAY') ??
    (sandbox ? 'https://openapi-sandbox.dl.alipaydev.com/gateway.do' : 'https://openapi.alipay.com/gateway.do');

  return {
    appId,
    privateKey: normalized.key,
    alipayPublicKey: normalizePublicKey(alipayPublicKeyRaw),
    keyType: normalized.keyType,
    signType: 'RSA2',
    gateway,
    sellerId: readEnv(sandbox ? 'ALIPAY_SANDBOX_SELLER_ID' : 'ALIPAY_SELLER_ID'),
    sellerEmail: readEnv(sandbox ? 'ALIPAY_SANDBOX_SELLER_EMAIL' : 'ALIPAY_SELLER_EMAIL'),
    // 运行时公网地址优先：域名轮换后回调自动跟随，无需改 .env
    notifyUrl: (() => {
      const base = readRuntimePublicUrl();
      return base ? `${base}/api/billing/notify` : readEnv('ALIPAY_NOTIFY_URL');
    })(),
    returnUrl: (() => {
      const base = readRuntimePublicUrl();
      return base ? `${base}/me` : readEnv('ALIPAY_RETURN_URL');
    })(),
    productCode: readEnv('ALIPAY_PRODUCT_CODE') ?? 'FAST_INSTANT_TRADE_PAY',
    sandbox,
  };
}

/** 渠道是否可用（凭据齐不齐） */
export function alipayConfigured(): boolean {
  try {
    return getAlipayConfig() !== null;
  } catch {
    return false;
  }
}

/* ---------------- 金额换算 ---------------- */

/** 分 → 元字符串（两位小数）。整数分，避免浮点误差 */
export function centsToYuan(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error(`金额（分）必须是非负整数，收到：${cents}`);
  }
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

/** 元字符串 → 分。字符串解析，不用浮点；无法解析返回 null */
export function yuanToCents(text: string | null | undefined): number | null {
  if (text == null) return null;
  const match = String(text).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return Number(BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0')));
}

/** 规范化金额文本（补齐两位小数），用于字符串等值比较 */
export function normalizeAmountText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const match = String(value).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return `${BigInt(match[1]).toString()}.${(match[2] ?? '').padEnd(2, '0')}`;
}

/** 清洗 subject：支付宝禁止 / = & 等特殊字符 */
export function sanitizeSubject(raw: string, maxLength = 256): string {
  const cleaned = raw.replace(/[/=&?#%]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, maxLength) || '订单';
}

/* ---------------- SDK 客户端 ---------------- */

let sdkCache: { key: string; sdk: AlipaySdk } | null = null;

function getSdk(channel: AlipayChannelConfig): AlipaySdk {
  const key = JSON.stringify([channel.appId, channel.gateway, channel.keyType, channel.sandbox]);
  if (sdkCache && sdkCache.key === key) return sdkCache.sdk;
  const sdk = new AlipaySdk({
    appId: channel.appId,
    privateKey: channel.privateKey,
    alipayPublicKey: channel.alipayPublicKey,
    signType: channel.signType,
    keyType: channel.keyType,
    gateway: channel.gateway,
  });
  sdkCache = { key, sdk };
  return sdk;
}

/* ---------------- 下单 ---------------- */

export interface CreatePaymentInput {
  outTradeNo: string;
  amountCents: number;
  subject: string;
  /** 绝对超时时间（毫秒时间戳） */
  expireAt: number;
}

export interface PayParams {
  /** 浏览器要渲染并提交的 HTML form */
  formHtml: string;
  /** 便于前端展示与排障 */
  outTradeNo: string;
  amountYuan: string;
}

/**
 * 生成页面跳转支付表单。
 * 官方：必须用 pageExec，响应是 HTML form，须在浏览器渲染并提交；
 * curl 拿到 HTML form 只证明接口有响应，不等于付款成功。
 */
export function createPayment(input: CreatePaymentInput): PayParams {
  const channel = getAlipayConfig();
  if (!channel) throw new Error('支付宝支付渠道未开通（缺少 APP_ID / 私钥 / 支付宝公钥）');
  if (input.amountCents <= 0) throw new Error(`支付金额必须大于 0 分，收到 ${input.amountCents}`);

  const bizContent: Record<string, unknown> = {
    out_trade_no: input.outTradeNo,
    total_amount: centsToYuan(input.amountCents),
    subject: sanitizeSubject(input.subject),
    product_code: channel.productCode,
    time_expire: new Date(input.expireAt).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }),
  };

  const request: Record<string, unknown> = { bizContent };
  // notify_url / return_url 是可选参数：留空就不下发，不要传 undefined / 空串 / 占位 URL
  if (channel.notifyUrl) request.notifyUrl = channel.notifyUrl;
  if (channel.returnUrl) request.returnUrl = channel.returnUrl;

  const formHtml = getSdk(channel).pageExec('alipay.trade.page.pay', 'POST', request as never);
  return { formHtml, outTradeNo: input.outTradeNo, amountYuan: centsToYuan(input.amountCents) };
}

/* ---------------- 异步通知校验 ---------------- */

export type NotifyRejectReason =
  | 'not_configured'
  | 'sign_invalid'
  | 'amount_mismatch'
  | 'order_not_found'
  | 'not_paid'
  | 'refund_event'
  | 'closed_event';

export interface NotifyVerified {
  ok: boolean;
  reason?: NotifyRejectReason;
  appId?: string;
  outTradeNo?: string;
  tradeNo?: string;
  tradeStatus?: string;
  totalAmount?: string;
  sellerId?: string;
  sellerEmail?: string;
  notifyId?: string;
  /** 是否为「付款成功」类通知 */
  paid: boolean;
}

/**
 * 校验异步通知。顺序：验签 → 业务字段二次校验 → 付款成功判定。
 * 任一步失败都不允许发放权益。
 */
export function verifyNotify(params: Record<string, string>): NotifyVerified {
  const channel = getAlipayConfig();
  if (!channel) return { ok: false, reason: 'not_configured', paid: false };

  // 1) 验签：用 SDK 能力，禁止手写 RSA
  let signOk = false;
  try {
    signOk = getSdk(channel).checkNotifySignV2(params);
  } catch {
    signOk = false;
  }
  if (!signOk) return { ok: false, reason: 'sign_invalid', paid: false };

  const appId = params.app_id ?? '';
  const outTradeNo = params.out_trade_no ?? '';
  const tradeNo = params.trade_no ?? '';
  const tradeStatus = params.trade_status ?? '';
  const totalAmount = params.total_amount ?? '';
  const sellerId = params.seller_id ?? '';
  const sellerEmail = params.seller_email ?? '';
  const notifyId = params.notify_id ?? '';

  // 2) 业务字段二次校验：预期值取运行时配置，不从通知参数本身取
  if (appId !== channel.appId) return { ok: false, reason: 'sign_invalid', paid: false };
  if (!outTradeNo) return { ok: false, reason: 'sign_invalid', paid: false };

  // seller 可能是 merchantId / PID / 邮箱之一；配置允许多值（逗号分隔），命中任一即通过
  const allowedSellerIds = (channel.sellerId ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowedSellerEmails = (channel.sellerEmail ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const sellerMatched =
    (allowedSellerIds.length > 0 && sellerId !== '' && allowedSellerIds.includes(sellerId)) ||
    (allowedSellerEmails.length > 0 && sellerEmail !== '' && allowedSellerEmails.includes(sellerEmail));
  if (!sellerMatched) return { ok: false, reason: 'sign_invalid', paid: false };

  const base = { appId, outTradeNo, tradeNo, tradeStatus, totalAmount, sellerId, sellerEmail, notifyId };

  // 3) 付款成功判定：退款 / 关单事件不算付款成功
  if (params.out_biz_no || params.gmt_refund || params.refund_fee) {
    return { ok: true, ...base, paid: false, reason: 'refund_event' };
  }
  if (tradeStatus === 'TRADE_CLOSED') return { ok: true, ...base, paid: false, reason: 'closed_event' };
  const paid = tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED';
  if (!paid) return { ok: true, ...base, paid: false, reason: 'not_paid' };
  return { ok: true, ...base, paid: true };
}

/* ---------------- 主动查单（官方要求与通知同时实现） ---------------- */

export interface QueryResult {
  outTradeNo: string;
  tradeNo?: string;
  tradeStatus?: string;
  totalAmount?: string;
  paid: boolean;
}

export async function queryOrder(outTradeNo: string): Promise<QueryResult | null> {
  const channel = getAlipayConfig();
  if (!channel) return null;
  const result = (await getSdk(channel).exec('alipay.trade.query', {
    bizContent: { out_trade_no: outTradeNo },
  })) as unknown as {
    code?: string;
    trade_no?: string;
    trade_status?: string;
    total_amount?: string;
    out_trade_no?: string;
  };
  if (!result || result.code !== '10000') return null;
  return {
    outTradeNo: result.out_trade_no ?? outTradeNo,
    tradeNo: result.trade_no,
    tradeStatus: result.trade_status,
    totalAmount: result.total_amount,
    paid: result.trade_status === 'TRADE_SUCCESS' || result.trade_status === 'TRADE_FINISHED',
  };
}

/* ---------------- 退款 ---------------- */

/**
 * 退款。
 * 硬约束：12 个月内可退；原路返回、手续费不退；重提必须用原来的 out_request_no；
 * 累计退款不得超过实付金额。
 */
export async function refundOrder(
  outTradeNo: string,
  amountCents: number,
  reason: string,
  outRequestNo: string,
): Promise<{ ok: boolean; message?: string }> {
  const channel = getAlipayConfig();
  if (!channel) return { ok: false, message: '支付渠道未开通' };
  const result = (await getSdk(channel).exec('alipay.trade.refund', {
    bizContent: {
      out_trade_no: outTradeNo,
      refund_amount: centsToYuan(amountCents),
      refund_reason: reason.slice(0, 256),
      // 重提必须复用同一个请求号，不能换新号
      out_request_no: outRequestNo,
    },
  })) as unknown as { code?: string; msg?: string };
  if (result?.code === '10000') return { ok: true };
  return { ok: false, message: result?.msg ?? '退款失败' };
}
