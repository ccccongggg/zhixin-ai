import { randomUUID } from 'node:crypto';
import type {
  BillingProduct,
  BillingSummary,
  Entitlement,
  Order,
  RefundRequest,
  UsageRecord,
} from '@zhixin/shared';
import { db, nowIso } from '../../store/db';
import { config } from '../../config';
import { createPayment, queryOrder, yuanToCents } from './providers/alipay';

/** 订单有效期（分钟）：超时由关单任务收敛 */
const ORDER_TTL_MINUTES = 120;

/** PRD 冻结：9.90 元 / 30×24 小时 / 100 次；首注册赠 10 次；无自动续费、有效包不叠加 */
export const PRODUCT: BillingProduct = {
  id: 'pkg_zhixin_30d',
  name: '知心AI高级体验包',
  priceCents: 990,
  durationDays: 30,
  quota: 100,
  trialQuota: 10,
  autoRenew: false,
  note: '一次主动付款，30 天内 100 次 AI 任务，不自动续费；有效期内不叠加购买',
};

export class BillingError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly statusCode = 400,
  ) {
    super(message);
    this.name = 'BillingError';
  }
}

export function remainingOf(entitlement: Entitlement): number {
  return Math.max(0, entitlement.total - entitlement.used - entitlement.reserved);
}

function isPaidActive(): boolean {
  const paid = db.paid;
  if (!paid || paid.status !== 'ACTIVE') return false;
  if (!paid.endAt) return remainingOf(paid) > 0;
  return new Date(paid.endAt).getTime() > Date.now() && remainingOf(paid) > 0;
}

/** 付费优先，付费到期或耗尽后回落试用 */
export function activeEntitlement(): Entitlement | null {
  if (isPaidActive() && db.paid) return db.paid;
  if (remainingOf(db.trial) > 0) return db.trial;
  return null;
}

export function totalRemaining(): number {
  const paid = isPaidActive() && db.paid ? remainingOf(db.paid) : 0;
  return paid + remainingOf(db.trial);
}

export function billingSummary(): BillingSummary {
  const active = activeEntitlement();
  return {
    product: PRODUCT,
    trial: db.trial,
    paid: db.paid,
    remaining: totalRemaining(),
    activeSource: active?.source ?? 'trial',
    orders: [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    refunds: [...db.refunds].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

/* ---------------- 额度预约 / 提交 / 释放（任务级一一对应） ---------------- */

export interface Reservation {
  taskId: string;
  source: Entitlement['source'];
  entitlementId: string;
}

const reservations = new Map<string, Reservation>();

export function reserveQuota(taskId: string): Reservation & { remaining: number } {
  const entitlement = activeEntitlement();
  if (!entitlement) {
    throw new BillingError('QUOTA_EXHAUSTED', 'AI 任务次数已用完，可购买高级体验包', 402);
  }
  entitlement.reserved += 1;
  const record: UsageRecord = {
    id: randomUUID(),
    taskId,
    source: entitlement.source,
    amount: 1,
    action: 'RESERVED',
    createdAt: nowIso(),
  };
  db.usages.unshift(record);

  const reservation: Reservation = {
    taskId,
    source: entitlement.source,
    entitlementId: entitlement.id,
  };
  reservations.set(taskId, reservation);

  return { ...reservation, remaining: remainingOf(entitlement) };
}

export function commitQuota(taskId: string): void {
  const reservation = reservations.get(taskId);
  if (!reservation) return;
  const entitlement =
    reservation.source === 'paid' && db.paid ? db.paid : db.trial;

  entitlement.reserved = Math.max(0, entitlement.reserved - 1);
  entitlement.used += 1;
  reservations.delete(taskId);

  db.usages.unshift({
    id: randomUUID(),
    taskId,
    source: reservation.source,
    amount: 1,
    action: 'COMMITTED',
    createdAt: nowIso(),
  });
}

/** 失败/取消时释放，不扣次 */
export function releaseQuota(taskId: string): void {
  const reservation = reservations.get(taskId);
  if (!reservation) return;
  const entitlement =
    reservation.source === 'paid' && db.paid ? db.paid : db.trial;
  entitlement.reserved = Math.max(0, entitlement.reserved - 1);
  reservations.delete(taskId);

  db.usages.unshift({
    id: randomUUID(),
    taskId,
    source: reservation.source,
    amount: 1,
    action: 'RELEASED',
    createdAt: nowIso(),
  });
}

/* ---------------- 订单 ---------------- */

function nextOutTradeNo(): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return `ZX${stamp}${Math.floor(Math.random() * 9000 + 1000)}`;
}

/**
 * 生成/刷新真实渠道的支付参数。
 * 每次调用都会用**当前**的运行时公网地址重新签发表单，
 * 因此隧道域名轮换后，复用中的订单也能拿到正确的 notify_url。
 */
function refreshPayParams(order: Order): void {
  const expireAt = Date.now() + ORDER_TTL_MINUTES * 60 * 1000;
  const pay = createPayment({
    outTradeNo: order.outTradeNo,
    amountCents: order.amountCents,
    subject: order.productName,
    expireAt,
  });
  order.payParams = {
    formHtml: pay.formHtml,
    outTradeNo: pay.outTradeNo,
    amountYuan: pay.amountYuan,
    tip: '提交后跳转支付宝完成付款；到账后本页会显示权益已开通',
  };
}

/** 同一商品只保留一个待付订单，重复点击不重复下单 */
export function createOrReuseOrder(): Order {
  const pending = db.orders.find(
    (order) => order.productId === PRODUCT.id && (order.status === 'CREATED' || order.status === 'WAITING'),
  );
  // 复用待付订单时**重新生成支付表单**：
  // 表单里的 notify_url 是建单那一刻固化的，若隧道域名变了（免费隧道会轮换），
  // 复用旧表单会把回调打到失效地址，订单永远收不到权益。
  // 重新生成即可让回调地址跟随当前运行时域名，无需人工重建订单。
  if (pending) {
    refreshPayParams(pending);
    return pending;
  }

  const order: Order = {
    id: randomUUID(),
    outTradeNo: nextOutTradeNo(),
    productId: PRODUCT.id,
    productName: PRODUCT.name,
    amountCents: PRODUCT.priceCents,
    currency: 'CNY',
    status: 'WAITING',
    provider: config.billing.provider === 'alipay' ? 'alipay' : 'mock',
    createdAt: nowIso(),
    entitlementStatus: 'NONE',
  };

  if (order.provider === 'alipay') {
    // 真实渠道：生成页面跳转表单，浏览器渲染并提交后进入支付宝收银台
    refreshPayParams(order);
  } else {
    order.payParams = {
      mock: true,
      payUrl: `/api/billing/mock/pay/${order.outTradeNo}`,
      tip: '骨架阶段为模拟渠道，不会产生真实扣款',
    };
  }

  db.orders.unshift(order);
  return order;
}

export function getOrder(outTradeNo: string): Order | undefined {
  return db.orders.find((order) => order.outTradeNo === outTradeNo);
}

/**
 * 支付成功 → 幂等发放权益。
 * 注意：已付款 ≠ 权益已交付，两者是不同状态。
 */
export function markPaid(outTradeNo: string): Order {
  const order = getOrder(outTradeNo);
  if (!order) throw new BillingError('ORDER_NOT_FOUND', '订单不存在', 404);
  if (order.status === 'PAID') return order;

  order.status = 'PAID';
  order.paidAt = nowIso();

  if (isPaidActive() && db.paid) {
    // 有效包不叠加：保留原权益，订单标记为重复支付待处理
    order.entitlementStatus = 'ACTIVE';
    return order;
  }

  const start = new Date();
  const end = new Date(start.getTime() + PRODUCT.durationDays * 24 * 60 * 60 * 1000);
  const entitlement: Entitlement = {
    id: randomUUID(),
    source: 'paid',
    productId: PRODUCT.id,
    total: PRODUCT.quota,
    used: 0,
    reserved: 0,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    status: 'ACTIVE',
  };
  db.paid = entitlement;
  order.entitlementStatus = 'ACTIVE';
  return order;
}

export function requestRefund(orderId: string, reason: string): RefundRequest {
  const order = db.orders.find((item) => item.id === orderId);
  if (!order) throw new BillingError('ORDER_NOT_FOUND', '订单不存在', 404);
  if (order.status !== 'PAID') throw new BillingError('ORDER_NOT_PAID', '仅已支付订单可申请售后', 400);

  const existing = db.refunds.find((refund) => refund.orderId === orderId);
  if (existing) return existing;

  const refund: RefundRequest = {
    id: randomUUID(),
    orderId,
    reason,
    /** 首版人工审核，不自动判定 */
    status: 'REVIEWING',
    createdAt: nowIso(),
  };
  db.refunds.unshift(refund);
  return refund;
}

/* ---------------- 异步通知：验签后的状态推进 ---------------- */

/**
 * 处理一条**已通过验签与业务校验**的支付通知。
 *
 * 调用前置（必须全部在路由层完成，本函数不负责验签）：
 *  - SDK 验签通过；
 *  - app_id / out_trade_no / total_amount / seller_id|seller_email 二次校验通过；
 *  - trade_status ∈ {TRADE_SUCCESS, TRADE_FINISHED} 且不含 out_biz_no/gmt_refund/refund_fee。
 *
 * 幂等：`markPaid` 内部先判 `status === 'PAID'` 直接返回，
 * 且「有效包不叠加」规则保证重复通知不会重复发放权益。
 */
export function applyPaidNotification(outTradeNo: string, amountCents: number): Order {
  const order = getOrder(outTradeNo);
  if (!order) throw new BillingError('ORDER_NOT_FOUND', '订单不存在', 404);
  if (order.amountCents !== amountCents) {
    throw new BillingError('AMOUNT_MISMATCH', '订单金额与通知金额不一致', 400);
  }
  return markPaid(outTradeNo);
}

/**
 * 主动查单兜底：通知没到时由服务端自己查。
 * 官方要求「通知处理 + 交易查询」必须同时实现。
 */
export async function reconcileOrder(outTradeNo: string): Promise<Order | null> {
  const order = getOrder(outTradeNo);
  if (!order || order.status === 'PAID') return order ?? null;

  const result = await queryOrder(outTradeNo);
  if (!result?.paid) return order;

  const cents = yuanToCents(result.totalAmount);
  if (cents === null || cents !== order.amountCents) return order;
  return markPaid(outTradeNo);
}
