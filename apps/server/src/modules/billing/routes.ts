import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { fail, ok } from '../../lib/http';
import {
  BillingError,
  applyPaidNotification,
  billingSummary,
  createOrReuseOrder,
  getOrder,
  markPaid,
  reconcileOrder,
  requestRefund,
} from './service';
import { verifyNotify, yuanToCents } from './providers/alipay';

const paySchema = z.object({ outTradeNo: z.string().min(1) });
const refundSchema = z.object({
  orderId: z.string().min(1),
  reason: z.string().trim().min(2).max(200),
});

function handleError(reply: FastifyReply, error: unknown) {
  if (error instanceof BillingError) {
    return reply.code(error.statusCode).send(fail(error.code, error.message));
  }
  console.error('[billing]', error);
  return reply.code(500).send(fail('BILLING_INTERNAL', '计费模块内部错误'));
}

export async function billingRoutes(app: FastifyInstance): Promise<void> {
  // 支付宝异步通知是 application/x-www-form-urlencoded 表单，
  // Fastify 默认只解析 JSON —— 必须显式注册表单解析器，不能按 JSON 读通知体。
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_request, body: string, done) => {
      const parsed: Record<string, string> = {};
      for (const [key, value] of new URLSearchParams(body).entries()) parsed[key] = value;
      done(null, parsed);
    },
  );

  app.get('/billing/summary', async () => ok(billingSummary()));

  app.post('/billing/orders', async (_request, reply) => {
    try {
      const order = createOrReuseOrder();
      return reply.code(201).send(ok(order));
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.get<{ Params: { outTradeNo: string } }>('/billing/orders/:outTradeNo', async (request, reply) => {
    const order = getOrder(request.params.outTradeNo);
    if (!order) return reply.code(404).send(fail('ORDER_NOT_FOUND', '订单不存在'));
    return ok(order);
  });

  app.post('/billing/mock/pay', async (request, reply) => {
    const parsed = paySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(fail('INVALID_BODY', '缺少订单号'));
    try {
      return ok(markPaid(parsed.data.outTradeNo));
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.get<{ Params: { outTradeNo: string } }>('/billing/mock/pay/:outTradeNo', async (request, reply) => {
    try {
      const order = markPaid(request.params.outTradeNo);
      return reply
        .type('text/html; charset=utf-8')
        .send(
          `<!doctype html><meta charset="utf-8"><title>支付完成</title>
<body style="font-family:system-ui;background:#F7F4EF;color:#23201C;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center">
  <h2 style="margin:0 0 8px">付款已确认</h2>
  <p style="color:#7A7168;margin:0 0 4px">订单 ${order.outTradeNo}</p>
  <p style="color:#7A7168;margin:0 0 18px">权益开通中，请回到应用查看</p>
  <a href="http://localhost:5180/me" style="color:#B0563A">返回知心AI</a>
</div></body>`,
        );
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.post('/billing/refund-requests', async (request, reply) => {
    const parsed = refundSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(fail('INVALID_BODY', '请填写售后原因'));
    try {
      return reply.code(201).send(ok(requestRefund(parsed.data.orderId, parsed.data.reason)));
    } catch (error) {
      return handleError(reply, error);
    }
  });

  /**
   * 支付宝异步通知（Vibe Pay 基础收款能力）。
   *
   * 官方契约：
   *  1. 通知是 x-www-form-urlencoded 表单，**不能按 JSON 解析**；
   *  2. 先验签（SDK checkNotifySignV2），失败返回纯文本 `fail`；
   *  3. 验签后二次校验 app_id / out_trade_no / total_amount / seller_id|seller_email；
   *  4. 只有 TRADE_SUCCESS / TRADE_FINISHED 且不含退款类字段才算付款成功；
   *  5. 幂等：同一条通知重复推送不得重复发货；
   *  6. 成功必须返回 **HTTP 200 + 正文正好 `success`（7 字符）**。
   *     只返回 200 而正文不是 success，支付宝仍判失败并按 4m→10m→10m→1h→2h→6h→15h 重推 7 次。
   */
  app.post('/billing/notify', async (request, reply) => {
    const params = (request.body ?? {}) as Record<string, string>;
    const verified = verifyNotify(params);

    // 验签或业务校验失败：不动订单状态，返回 fail 让支付宝重推
    if (!verified.ok) {
      request.log.warn({ reason: verified.reason, notifyId: params.notify_id }, '[billing] 通知校验未通过');
      return reply.type('text/plain; charset=utf-8').send('fail');
    }

    const outTradeNo = verified.outTradeNo ?? '';

    // 退款 / 关单 / 未付款：验签通过就返回 success 停止重推，但不得置为已支付
    if (!verified.paid) {
      request.log.info(
        { outTradeNo, tradeStatus: verified.tradeStatus, reason: verified.reason },
        '[billing] 非付款成功通知，已忽略',
      );
      return reply.type('text/plain; charset=utf-8').send('success');
    }

    try {
      const order = applyPaidNotification(outTradeNo, yuanToCents(verified.totalAmount) ?? -1);
      request.log.info({ outTradeNo, status: order.status }, '[billing] 支付成功，权益已发放');
      return reply.type('text/plain; charset=utf-8').send('success');
    } catch (error) {
      request.log.error({ outTradeNo, err: error }, '[billing] 通知处理失败');
      return reply.type('text/plain; charset=utf-8').send('fail');
    }
  });

  /**
   * 查单兜底：通知没送达时，前端轮询本接口，服务端主动向支付宝查。
   * 官方要求「通知处理 + 交易查询」必须同时实现。
   */
  app.get<{ Params: { outTradeNo: string } }>('/billing/orders/:outTradeNo/reconcile', async (request, reply) => {
    try {
      const order = await reconcileOrder(request.params.outTradeNo);
      if (!order) return reply.code(404).send(fail('ORDER_NOT_FOUND', '订单不存在'));
      return ok(order);
    } catch (error) {
      return handleError(reply, error);
    }
  });
}
