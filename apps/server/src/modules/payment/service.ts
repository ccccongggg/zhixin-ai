import { randomUUID } from 'node:crypto';
import type {
  CreateOrderRequest,
  Order,
  PayChannel,
  PaymentCallbackResult,
  PaymentProviderId,
  Plan,
} from '@zhixin/shared';
import { config } from '../../config';
import { nowIso } from '../../lib/http';
import { getProvider } from './registry';
import { PaymentError, type CallbackContext } from './types';

/**
 * 套餐种子数据 —— 占位，等 PRD 确认会员权益与定价后替换。
 * 金额单位统一为「分」。
 */
export const PLAN_SEEDS: Plan[] = [
  {
    id: 'free',
    name: '轻聊',
    priceCents: 0,
    currency: 'CNY',
    period: 'once',
    tagline: '先试试有人听你说话',
    highlights: ['每日 10 轮对话', '心情打卡', '基础陪伴模式'],
  },
  {
    id: 'plus_month',
    name: '知心 Plus · 月',
    priceCents: 1990,
    currency: 'CNY',
    period: 'month',
    tagline: '不限次倾诉，记住你说过的事',
    highlights: ['不限轮次对话', '长期记忆与回顾', '每周情绪小结'],
    recommended: true,
    originalPriceCents: 2900,
  },
  {
    id: 'plus_year',
    name: '知心 Plus · 年',
    priceCents: 16800,
    currency: 'CNY',
    period: 'year',
    tagline: '一年陪着你，折合每月 14 元',
    highlights: ['包含月付全部权益', '年度关系报告', '优先体验新功能'],
    originalPriceCents: 23880,
  },
];

const plans = new Map(PLAN_SEEDS.map((plan) => [plan.id, plan]));
const orders = new Map<string, Order>();

function nextOutTradeNo(): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `ZX${stamp}${rand}`;
}

export function listPlans(): Plan[] {
  return [...plans.values()];
}

export async function createOrder(input: CreateOrderRequest): Promise<Order> {
  const plan = plans.get(input.planId);
  if (!plan) throw new PaymentError('PLAN_NOT_FOUND', '套餐不存在', 404);

  if (plan.priceCents <= 0) {
    throw new PaymentError('PLAN_FREE', '免费套餐无需下单', 400);
  }

  const providerId: PaymentProviderId = input.provider ?? config.payment.provider;
  const provider = getProvider(providerId);
  if (!provider.isConfigured()) {
    throw new PaymentError('PROVIDER_NOT_CONFIGURED', `支付渠道 ${providerId} 尚未配置`, 503);
  }

  const channel: PayChannel = input.channel ?? 'h5';
  const now = nowIso();
  const order: Order = {
    id: randomUUID(),
    outTradeNo: nextOutTradeNo(),
    planId: plan.id,
    planName: plan.name,
    amountCents: plan.priceCents,
    currency: 'CNY',
    status: 'created',
    provider: provider.id,
    createdAt: now,
  };

  const created = await provider.createPayment(order, channel);
  const settled: Order = {
    ...order,
    status: created.status,
    payParams: created.payParams,
    paidAt: created.status === 'paid' ? now : undefined,
  };
  orders.set(settled.outTradeNo, settled);
  return settled;
}

export function getOrder(outTradeNo: string): Order | undefined {
  return orders.get(outTradeNo);
}

export function listOrders(): Order[] {
  return [...orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 幂等：已 paid 的订单重复回调不重复变更状态 */
export function markPaid(outTradeNo: string, paidAt = nowIso()): Order | undefined {
  const order = orders.get(outTradeNo);
  if (!order) return undefined;
  if (order.status === 'paid') return order;
  const updated: Order = { ...order, status: 'paid', paidAt };
  orders.set(outTradeNo, updated);
  return updated;
}

export async function handleCallback(
  providerId: PaymentProviderId,
  ctx: CallbackContext,
): Promise<PaymentCallbackResult> {
  const provider = getProvider(providerId);
  const result = await provider.verifyCallback(ctx);
  if (!result.ok || !result.outTradeNo) return result;

  const order = orders.get(result.outTradeNo);
  if (!order) return { ok: false, message: '订单不存在' };
  if (order.status === 'paid') return { ...result, status: 'paid' };

  if (result.status === 'paid') {
    markPaid(order.outTradeNo);
    return { ...result, status: 'paid' };
  }

  return result;
}
