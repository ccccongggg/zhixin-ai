/**
 * 支付模块对外契约（由支付会话实现，框架会话只定义边界）
 *
 * 新增渠道 = 新建 providers/<channel>.ts 实现 PaymentProvider，
 * 再在 registry.ts 注册，不改动 service 与 routes。
 */
import type {
  Order,
  OrderStatus,
  PayChannel,
  PaymentCallbackResult,
  PaymentProviderId,
} from '@zhixin/shared';

export interface CallbackContext {
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
  query: Record<string, unknown>;
}

export interface CreatedPayment {
  /** 下单后订单应处的状态：正常为 pending，免密/0 元单可直接 paid */
  status: Extract<OrderStatus, 'pending' | 'paid'>;
  /** 渠道支付参数：H5 为跳转 url，JSAPI 为 prepay 参数包，Native 为二维码串 */
  payParams: Record<string, unknown>;
  /** 渠道侧订单号，可选 */
  providerTradeNo?: string;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  label: string;
  /** 渠道凭据是否齐备；未配置时下单直接返回 503，而不是运行时报错 */
  isConfigured(): boolean;
  createPayment(order: Order, channel: PayChannel): Promise<CreatedPayment>;
  /** 验签 + 解析回调；必须自行完成签名校验与金额核对 */
  verifyCallback(ctx: CallbackContext): Promise<PaymentCallbackResult>;
  queryOrder(outTradeNo: string): Promise<{ status: OrderStatus; paidAt?: string } | null>;
}

export class PaymentError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly statusCode = 400,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}
