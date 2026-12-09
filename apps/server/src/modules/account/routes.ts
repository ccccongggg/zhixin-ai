import type { FastifyInstance } from 'fastify';
import type { Account } from '@zhixin/shared';
import { ok } from '../../lib/http';
import { db } from '../../store/db';

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/account', async () => {
    const account: Account = {
      id: 'acc_demo',
      nickname: '阿聪',
      initial: '聪',
      membership: db.paid ? '高级体验包' : '免费体验',
      stats: {
        people: db.people.length,
        memories: db.memories.length,
        pendingReview: db.memories.filter((memory) => !memory.confirmed).length,
        materials: db.materials.length,
      },
    };
    return ok(account);
  });
}
