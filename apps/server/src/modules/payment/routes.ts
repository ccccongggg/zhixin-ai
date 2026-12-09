import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { PaymentProviderId } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { listProviders } from './registry';
import { createOrder, getOrder, handleCallback, listOrders, listPlans, markPaid } from './service';
import { PaymentError } from './types';

const createOrderSchema = z.object({
  planId: z.string().min(1),
  provider: z.enum(['mock', 'wechat', 'alipay']).optional(),
  channel: z.enum(['h5', 'jsapi', 'native']).optional(),
});

const callbackParamsSchema = z.object({
  provider: z.enum(['mock', 'wechat', 'alipay']),
});

const mockPaySchema = z.object({
  outTradeNo: z.string().min(1),
});

function handleError(reply: FastifyReply, error: unknown) {
  if (error instanceof PaymentError) {
    return reply.code(error.statusCode).send(fail(error.code, error.message));
  }
  request_log(error);
  return reply.code(500).send(fail('PAYMENT_INTERNAL', '支付模块内部错误'));
}

function request_log(error: unknown) {
  // 保持与 fastify logger 输出一致，避免额外依赖
  console.error('[payment]', error);
}

export async function paymentRoutes(app: FastifyInstance): Promise<void> {
  app.get('/payment/plans', async () => ok(listPlans()));

  app.get('/payment/providers', async () => ok(listProviders()));

  app.get('/payment/orders', async () => ok(listOrders()));

  app.post('/payment/orders', async (request, reply) => {
    const parsed = createOrderSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_BODY', '请求格式不正确', parsed.error.flatten()));
    }
    try {
      const order = await createOrder(parsed.data);
      return reply.code(201).send(ok(order));
    } catch (error) {
      return handleError(reply, error);
    }
  });

  app.get<{ Params: { outTradeNo: string } }>('/payment/orders/:outTradeNo', async (request, reply) => {
    const order = getOrder(request.params.outTradeNo);
    if (!order) return reply.code(404).send(fail('ORDER_NOT_FOUND', '订单不存在'));
    return ok(order);
  });

  /** 渠道异步回调入口：真实渠道在此完成验签、金额核对、幂等落库 */
  app.post<{ Params: { provider: PaymentProviderId } }>(
    '/payment/callback/:provider',
    async (request, reply) => {
      const parsed = callbackParamsSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.code(400).send(fail('INVALID_PROVIDER', '未知支付渠道'));
      }
      try {
        const result = await handleCallback(parsed.data.provider, {
          headers: request.headers,
          body: request.body,
          query: request.query as Record<string, unknown>,
        });
        return ok(result);
      } catch (error) {
        return handleError(reply, error);
      }
    },
  );

  /** 仅 mock 渠道：本地把订单置为已支付，模拟渠道回调 */
  app.post('/payment/mock/pay', async (request, reply) => {
    const parsed = mockPaySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_BODY', '缺少 outTradeNo'));
    }
    const order = markPaid(parsed.data.outTradeNo);
    if (!order) return reply.code(404).send(fail('ORDER_NOT_FOUND', '订单不存在'));
    return ok(order);
  });

  /** GET 版本，方便直接在浏览器里点一下完成 mock 支付 */
  app.get<{ Params: { outTradeNo: string } }>(
    '/payment/mock/pay/:outTradeNo',
    async (request, reply) => {
      const order = markPaid(request.params.outTradeNo);
      if (!order) return reply.code(404).send(fail('ORDER_NOT_FOUND', '订单不存在'));
      return reply
        .type('text/html; charset=utf-8')
        .send(
          `<!doctype html><meta charset="utf-8"><title>模拟支付成功</title>
<body style="font-family:system-ui;background:#FBF7F2;color:#2E2A26;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center">
  <h2 style="margin:0 0 8px">模拟支付成功</h2>
  <p style="color:#6B6259;margin:0 0 16px">订单 ${order.outTradeNo}</p>
  <a href="http://localhost:5180/me" style="color:#C4703F">返回知心AI</a>
</div></body>`,
        );
    },
  );
}
