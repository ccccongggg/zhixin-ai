import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  CIRCLES,
  type CircleBucket,
  type Person,
  type PersonDetail,
  type RelationsPayload,
} from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { addMaterial, db, findPerson, workPersons } from '../../store/db';

const patchSchema = z.object({
  attention: z.enum(['normal', 'quiet']).optional(),
  primaryCircle: z.enum(['family', 'friend', 'classmate', 'hobby', 'life', 'unsorted']).optional(),
});

const materialSchema = z.object({
  title: z.string().trim().min(1).max(60),
  tags: z.array(z.string().trim().min(1)).max(6).optional(),
  personIds: z.array(z.string()).max(6).optional(),
  note: z.string().trim().max(200).optional(),
});

function publicPerson(person: Person): Person {
  return person;
}

export async function relationsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/relations', async () => {
    const personal = db.people.filter((person) => person.scope === 'personal');

    const circles: CircleBucket[] = CIRCLES.map((meta) => ({
      key: meta.key,
      name: meta.name,
      hint: meta.hint,
      tone: meta.tone,
      persons: personal.filter((person) => person.primaryCircle === meta.key).map(publicPerson),
    }));

    const payload: RelationsPayload = {
      circles,
      work: workPersons(),
      counts: {
        personal: personal.length,
        work: workPersons().length,
        unsorted: personal.filter((person) => person.primaryCircle === 'unsorted').length,
      },
    };
    return ok(payload);
  });

  app.get('/materials', async () => ok(db.materials));

  app.post('/materials', async (request, reply) => {
    const parsed = materialSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send(fail('INVALID_BODY', '素材名称不能为空'));
    const material = addMaterial({
      title: parsed.data.title,
      tags: parsed.data.tags ?? [],
      personIds: parsed.data.personIds ?? [],
      note: parsed.data.note,
    });
    return reply.code(201).send(ok(material));
  });

  app.get('/memories/pending', async () => {
    const pending = db.memories
      .filter((memory) => !memory.confirmed)
      .map((memory) => ({
        ...memory,
        personName: findPerson(memory.personId)?.name ?? '未关联',
      }));
    return ok(pending);
  });

  app.get<{ Querystring: { scope?: string; q?: string } }>('/persons', async (request) => {
    const scope = request.query.scope;
    const keyword = (request.query.q ?? '').trim();
    let list = db.people;
    if (scope === 'personal' || scope === 'work') {
      list = list.filter((person) => person.scope === scope);
    }
    if (keyword) {
      list = list.filter((person) =>
        [person.name, ...person.aliases, person.company ?? '', person.title ?? '', ...person.tags]
          .join(' ')
          .includes(keyword),
      );
    }
    return ok(list);
  });

  app.get<{ Params: { id: string } }>('/persons/:id', async (request, reply) => {
    const person = findPerson(request.params.id);
    if (!person) return reply.code(404).send(fail('PERSON_NOT_FOUND', '人物不存在'));

    const detail: PersonDetail = {
      ...person,
      memories: db.memories.filter((memory) => memory.personId === person.id),
      items: db.items
        .filter((item) => item.personId === person.id)
        .sort((a, b) => `${a.date}${a.time ?? '99:99'}`.localeCompare(`${b.date}${b.time ?? '99:99'}`)),
      materials: db.materials.filter((material) => material.personIds.includes(person.id)),
    };
    return ok(detail);
  });

  app.patch<{ Params: { id: string } }>('/persons/:id', async (request, reply) => {
    const parsed = patchSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send(fail('INVALID_BODY', '参数不合法'));

    const person = findPerson(request.params.id);
    if (!person) return reply.code(404).send(fail('PERSON_NOT_FOUND', '人物不存在'));

    if (parsed.data.attention) person.attention = parsed.data.attention;
    if (parsed.data.primaryCircle) {
      person.primaryCircle = parsed.data.primaryCircle;
      if (!person.circles.includes(parsed.data.primaryCircle)) {
        person.circles = [...person.circles, parsed.data.primaryCircle];
      }
    }
    return ok(person);
  });
}
