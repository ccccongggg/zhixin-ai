import type { Order, OrderStatus, PayChannel, PaymentCallbackResult, PaymentProviderId } from '@zhixin/shared';
import type { CallbackContext, CreatedPayment, PaymentProvider } from '../types';

/**
 * Mock 渠道：不接任何第三方，用于本地联调与前端流程验证。
 * 生产环境必须由真实渠道替换（PAYMENT_PROVIDER=wechat/alipay）。
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly id: PaymentProviderId = 'mock';
  readonly label = '模拟支付（仅开发环境）';

  isConfigured(): boolean {
    return true;
  }

  async createPayment(order: Order, channel: PayChannel): Promise<CreatedPayment> {
    return {
      status: 'pending',
      payParams: {
        mock: true,
        channel,
        payUrl: `/api/payment/mock/pay/${order.outTradeNo}`,
        tip: '调用该地址即视为支付成功（仅 mock 渠道）',
      },
    };
  }

  async verifyCallback(ctx: CallbackContext): Promise<PaymentCallbackResult> {
    const body = (ctx.body ?? {}) as { outTradeNo?: string; status?: OrderStatus };
    if (!body.outTradeNo) {
      return { ok: false, message: '缺少 outTradeNo' };
    }
    return {
      ok: true,
      outTradeNo: body.outTradeNo,
      status: body.status ?? 'paid',
      raw: ctx.body,
    };
  }

  async queryOrder(): Promise<{ status: OrderStatus; paidAt?: string } | null> {
    // 订单状态以本地 store 为准，mock 渠道不再对外查询
    return null;
  }
}
