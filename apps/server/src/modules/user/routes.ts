import type { FastifyInstance } from 'fastify';
import { ok } from '../../lib/http';

/**
 * 用户模块占位：骨架阶段返回固定访客身份。
 * TODO: 接入真实账号体系（微信登录 / 手机号）后，从请求上下文解析用户。
 */
export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me', async () =>
    ok({
      id: 'guest',
      nickname: '访客',
      avatar: null,
      membership: {
        planId: 'free',
        status: 'active' as const,
        expiresAt: null,
      },
      stats: {
        chatDays: 0,
        messageCount: 0,
        checkinStreak: 0,
      },
    }),
  );
}
