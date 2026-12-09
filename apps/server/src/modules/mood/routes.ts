import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { MoodKey } from '@zhixin/shared';
import { nowIso, ok } from '../../lib/http';

interface MoodEntry {
  id: string;
  date: string;
  mood: MoodKey;
  note?: string;
  createdAt: string;
}

/** 骨架阶段用内存存储；接库时替换为 repository，接口形状保持不变 */
const entries = new Map<string, MoodEntry>();

function todayKey(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const checkinSchema = z.object({
  mood: z.enum(['calm', 'low', 'anxious', 'happy', 'angry', 'tired']),
  note: z.string().trim().max(200).optional(),
});

export async function moodRoutes(app: FastifyInstance): Promise<void> {
  app.get('/mood/today', async () => ok(entries.get(todayKey()) ?? null));

  app.get('/mood/recent', async () => {
    const list = [...entries.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);
    return ok(list);
  });

  app.post('/mood', async (request, reply) => {
    const parsed = checkinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: { code: 'INVALID_BODY', message: '心情数据不合法' } });
    }
    const date = todayKey();
    const entry: MoodEntry = {
      id: entries.get(date)?.id ?? date,
      date,
      mood: parsed.data.mood,
      note: parsed.data.note,
      createdAt: nowIso(),
    };
    entries.set(date, entry);
    return reply.code(201).send(ok(entry));
  });
}
