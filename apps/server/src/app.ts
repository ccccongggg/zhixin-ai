import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { API_PREFIX } from '@zhixin/shared';
import { fail } from './lib/http';
import { chatRoutes } from './modules/chat/routes';
import { healthRoutes } from './modules/health/routes';
import { moodRoutes } from './modules/mood/routes';
import { paymentRoutes } from './modules/payment/routes';
import { userRoutes } from './modules/user/routes';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    bodyLimit: 1024 * 1024,
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error({ err: error }, 'unhandled error');
    const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    reply.code(statusCode).send(
      fail(
        statusCode === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
        statusCode === 500 ? '服务内部错误' : error.message,
      ),
    );
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send(fail('NOT_FOUND', `接口不存在: ${request.method} ${request.url}`));
  });

  await app.register(healthRoutes, { prefix: API_PREFIX });
  await app.register(chatRoutes, { prefix: API_PREFIX });
  await app.register(moodRoutes, { prefix: API_PREFIX });
  await app.register(userRoutes, { prefix: API_PREFIX });
  await app.register(paymentRoutes, { prefix: API_PREFIX });

  return app;
}
