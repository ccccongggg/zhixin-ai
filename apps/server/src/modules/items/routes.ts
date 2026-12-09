import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CardTone, ItemDetailPayload, PlanItem } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { db, findPerson, todayKey } from '../../store/db';

/**
 * D 版 P01–P06：事项卡配色的唯一判定处。
 * 优先级：单卡手动配色 → 用户默认策略（统一知信蓝） → 事项内容识别 → 回退知信蓝。
 */
export function resolveTone(item: PlanItem): CardTone {
  if (db.settings.cardPolicy === 'uniform') return 'default';
  if (item.tone) return item.tone;
  if (item.scope === 'work') return 'work';
  const text = `${item.title} ${item.reason ?? ''} ${item.note ?? ''}`;
  if (/生日|纪念|礼物|周年|结婚/.test(text)) return 'birthday';
  if (/问候|关心|聊|打电话|近况|关怀|看望|探望/.test(text)) return 'care';
  return 'default';
}

const listSchema = z.object({
  filter: z.enum(['personal', 'work', 'all']).default('all'),
  status: z.enum(['pending', 'done', 'ignored', 'cancelled', 'all']).default('all'),
  undated: z.enum(['0', '1']).optional(),
});

const patchSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  allDay: z.boolean().optional(),
  personId: z.string().nullable().optional(),
  scope: z.enum(['personal', 'work']).optional(),
  note: z.string().max(500).optional(),
  tone: z.enum(['birthday', 'care', 'work', 'default']).optional(),
  undated: z.boolean().optional(),
  status: z.enum(['pending', 'done', 'ignored', 'cancelled']).optional(),
});

function detailOf(item: PlanItem): ItemDetailPayload {
  const person = item.personId ? (findPerson(item.personId) ?? null) : null;
  const samePerson = db.memories.filter((memory) => memory.personId === item.personId);
  const sourceMemory =
    samePerson.find(
      (memory) =>
        item.title.includes(memory.content.slice(0, 3)) || memory.content.includes(item.title.slice(0, 3)),
    ) ??
    samePerson.find((memory) => memory.kind === 'preference') ??
    samePerson[0] ??
    null;
  return { item, person, tone: resolveTone(item), sourceMemory };
}

export async function itemsRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: Record<string, string> }>('/items', async (request, reply) => {
    const parsed = listSchema.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send(fail('INVALID_QUERY', '查询参数不合法'));

    const { filter, status, undated } = parsed.data;
    let list = [...db.items];
    if (filter !== 'all') list = list.filter((item) => item.scope === filter);
    if (status !== 'all') list = list.filter((item) => item.status === status);
    if (undated === '1') list = list.filter((item) => item.undated);
    if (undated === '0') list = list.filter((item) => !item.undated);

    list.sort((a, b) => {
      const left = a.undated ? '9999' : a.date;
      const right = b.undated ? '9999' : b.date;
      return `${left}${a.time ?? '99:99'}`.localeCompare(`${right}${b.time ?? '99:99'}`);
    });
    return ok(list);
  });

  app.get<{ Params: { id: string } }>('/items/:id', async (request, reply) => {
    const item = db.items.find((entry) => entry.id === request.params.id);
    if (!item) return reply.code(404).send(fail('ITEM_NOT_FOUND', '事项不存在'));
    return ok(detailOf(item));
  });

  app.patch<{ Params: { id: string } }>('/items/:id', async (request, reply) => {
    const parsed = patchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_BODY', '参数不合法', parsed.error.flatten()));
    }

    const item = db.items.find((entry) => entry.id === request.params.id);
    if (!item) return reply.code(404).send(fail('ITEM_NOT_FOUND', '事项不存在'));

    const body = parsed.data;
    if (body.title !== undefined) item.title = body.title;
    if (body.date !== undefined) item.date = body.date;
    if (body.time !== undefined) {
      item.time = body.time ?? undefined;
      item.allDay = body.allDay ?? body.time === null;
    }
    if (body.allDay !== undefined) item.allDay = body.allDay;
    if (body.personId !== undefined) {
      item.personId = body.personId ?? undefined;
      item.personName = body.personId ? findPerson(body.personId)?.name : undefined;
    }
    if (body.scope !== undefined) item.scope = body.scope;
    if (body.note !== undefined) item.note = body.note;
    if (body.tone !== undefined) item.tone = body.tone;
    if (body.undated !== undefined) item.undated = body.undated;
    if (body.status !== undefined) item.status = body.status;

    return ok(detailOf(item));
  });

  /** H09：待安排 —— 尚未定日期的事项，补日期即进入日历 */
  app.get('/backlog', async () => {
    const list = db.items
      .filter((item) => item.undated && item.status === 'pending')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok({ items: list, today: todayKey() });
  });
}
