import type { FastifyInstance } from 'fastify';
import type { ReviewPayload } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { db, findPerson } from '../../store/db';

/** M03 记忆审核：待确认 / 已处理；补充信息即确认，暂不录入则从待确认移除 */
export async function reviewRoutes(app: FastifyInstance): Promise<void> {
  app.get('/review/memories', async () => {
    const pending = db.memories
      .filter((memory) => !memory.confirmed)
      .map((memory) => ({ ...memory, personName: findPerson(memory.personId)?.name ?? '未关联' }));
    const handled = db.memories
      .filter((memory) => memory.confirmed)
      .slice(0, 20)
      .map((memory) => ({ ...memory, personName: findPerson(memory.personId)?.name ?? '未关联' }));

    const payload: ReviewPayload = {
      pending,
      handled,
      counts: { pending: pending.length, handled: handled.length },
    };
    return ok(payload);
  });

  app.post<{ Params: { id: string } }>('/review/memories/:id/confirm', async (request, reply) => {
    const memory = db.memories.find((entry) => entry.id === request.params.id);
    if (!memory) return reply.code(404).send(fail('MEMORY_NOT_FOUND', '记忆不存在'));
    memory.confirmed = true;
    return ok(memory);
  });

  app.post<{ Params: { id: string } }>('/review/memories/:id/dismiss', async (request, reply) => {
    const index = db.memories.findIndex((entry) => entry.id === request.params.id);
    if (index < 0) return reply.code(404).send(fail('MEMORY_NOT_FOUND', '记忆不存在'));
    db.memories.splice(index, 1);
    return ok({ removed: true });
  });

  /** M05 导入记录 */
  app.get('/imports', async () => ok(db.imports));
}
