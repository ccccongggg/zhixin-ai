import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { SearchPayload } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { db, findPerson } from '../../store/db';

const querySchema = z.object({
  q: z.string().max(80).default(''),
  kind: z.enum(['all', 'person', 'item', 'memory', 'material']).default('all'),
});

function hit(values: (string | undefined)[] | string, keyword: string): boolean {
  const text = Array.isArray(values) ? values.filter(Boolean).join(' ') : values;
  return text.toLowerCase().includes(keyword.toLowerCase());
}

export async function searchRoutes(app: FastifyInstance): Promise<void> {
  /** H08 全局搜索：人物、事项、记忆、素材分组返回，空关键词返回最近内容 */
  app.get<{ Querystring: Record<string, string> }>('/search', async (request, reply) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send(fail('INVALID_QUERY', '查询参数不合法'));

    const { q, kind } = parsed.data;
    const keyword = q.trim();

    const persons =
      kind === 'all' || kind === 'person'
        ? db.people.filter((person) =>
            keyword
              ? hit([person.name, ...person.aliases, person.company, person.title, ...person.tags], keyword)
              : true,
          )
        : [];

    const items =
      kind === 'all' || kind === 'item'
        ? db.items.filter((item) =>
            keyword ? hit([item.title, item.note, item.reason, item.personName], keyword) : item.status === 'pending',
          )
        : [];

    const memories =
      kind === 'all' || kind === 'memory'
        ? db.memories
            .filter((memory) => (keyword ? hit(memory.content, keyword) : true))
            .map((memory) => ({ ...memory, personName: findPerson(memory.personId)?.name ?? '未关联' }))
        : [];

    const materials =
      kind === 'all' || kind === 'material'
        ? db.materials.filter((material) => (keyword ? hit([material.title, material.note, ...material.tags], keyword) : true))
        : [];

    const payload: SearchPayload = {
      query: keyword,
      kind,
      persons: persons.slice(0, 8),
      items: items.slice(0, 8),
      memories: memories.slice(0, 8),
      materials: materials.slice(0, 8),
      counts: {
        persons: persons.length,
        items: items.length,
        memories: memories.length,
        materials: materials.length,
      },
    };
    return ok(payload);
  });
}
