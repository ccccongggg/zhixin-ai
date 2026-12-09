import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppSettings } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { db } from '../../store/db';

const patchSchema = z.object({
  homeLayout: z.enum(['box', 'line']).optional(),
  remindInApp: z.boolean().optional(),
  careTips: z.boolean().optional(),
  weeklyDigest: z.boolean().optional(),
  cardPolicy: z.enum(['byContent', 'uniform']).optional(),
  tone: z.string().max(80).optional(),
  contactPreference: z.string().max(80).optional(),
  tags: z.array(z.string().max(20)).max(12).optional(),
});

/** M02 提醒与展示 / M07 关于我 / P06 默认配色：同一份设置 */
export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/settings', async () => ok(db.settings));

  app.patch('/settings', async (request, reply) => {
    const parsed = patchSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send(fail('INVALID_BODY', '参数不合法'));

    db.settings = { ...db.settings, ...parsed.data } as AppSettings;
    return ok(db.settings);
  });
}
