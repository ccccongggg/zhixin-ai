import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { API_PREFIX } from '@zhixin/shared';
import { fail } from './lib/http';
import { accountRoutes } from './modules/account/routes';
import { agentRoutes } from './modules/agent/routes';
import { billingRoutes } from './modules/billing/routes';
import { healthRoutes } from './modules/health/routes';
import { homeRoutes } from './modules/home/routes';
import { itemsRoutes } from './modules/items/routes';
import { relationsRoutes } from './modules/relations/routes';
import { reminderRoutes } from './modules/reminders/routes';
import { reviewRoutes } from './modules/review/routes';
import { searchRoutes } from './modules/search/routes';
import { settingsRoutes } from './modules/settings/routes';
import { flushNow, markDirty, statePath } from './store/persist';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    bodyLimit: 1024 * 1024,
  });

  /**
   * 持久化：任何非 GET 请求完成后标记脏数据，由 persist 侧 250ms 防抖合并写盘。
   * 不逐个路由插桩，避免漏掉新增的写接口。
   */
  app.addHook('onResponse', (request, _reply, done) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') markDirty();
    done();
  });

  app.addHook('onClose', (_instance, done) => {
    flushNow();
    done();
  });

  app.log.info({ stateFile: statePath() }, '本地数据文件');

  await app.register(cors, { origin: true, credentials: true });

  /** 骨架期的下单/支付等 POST 无需请求体；默认解析器遇到「声明 JSON 但 body 为空」会直接 400，
   *  这里放宽为 `{}`，让无体 POST 与命令行调试都能正常工作。 */
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => {
    const text = typeof body === 'string' ? body.trim() : '';
    if (text.length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(text) as unknown);
    } catch (error) {
      done(error as Error);
    }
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
  await app.register(accountRoutes, { prefix: API_PREFIX });
  await app.register(relationsRoutes, { prefix: API_PREFIX });
  await app.register(reminderRoutes, { prefix: API_PREFIX });
  await app.register(homeRoutes, { prefix: API_PREFIX });
  await app.register(itemsRoutes, { prefix: API_PREFIX });
  await app.register(searchRoutes, { prefix: API_PREFIX });
  await app.register(reviewRoutes, { prefix: API_PREFIX });
  await app.register(settingsRoutes, { prefix: API_PREFIX });
  await app.register(agentRoutes, { prefix: API_PREFIX });
  await app.register(billingRoutes, { prefix: API_PREFIX });

  return app;
}
