import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { HomeGroup, HomePayload, PlanItem } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { db, dayKey, todayKey } from '../../store/db';

const querySchema = z.object({
  layout: z.enum(['line', 'box']).default('box'),
  scale: z.enum(['day', 'week', 'month', 'year']).default('day'),
  filter: z.enum(['personal', 'work', 'all']).default('all'),
  anchor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

function parseDay(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

function addDays(date: Date, offset: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + offset);
  return next;
}

function startOfWeek(date: Date): Date {
  const weekday = (date.getDay() + 6) % 7; // 周一为 0
  return addDays(date, -weekday);
}

const WEEKDAY = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

/** 同刻：已确认待办优先于 AI 建议；无具体时刻的排在该日末尾 */
function sortItems(items: PlanItem[]): PlanItem[] {
  return [...items].sort((a, b) => {
    const aTime = a.time ?? '99:99';
    const bTime = b.time ?? '99:99';
    if (aTime !== bTime) return aTime.localeCompare(bTime);

    const aStatus = a.status === 'pending' ? 0 : 1;
    const bStatus = b.status === 'pending' ? 0 : 1;
    if (aStatus !== bStatus) return aStatus - bStatus;

    const aSource = a.source === 'ai' ? 1 : 0;
    const bSource = b.source === 'ai' ? 1 : 0;
    return aSource - bSource;
  });
}

function inScope(item: PlanItem, filter: string): boolean {
  return filter === 'all' || item.scope === filter;
}

function buildGroups(anchorKey: string, scale: HomePayload['scale'], items: PlanItem[]): HomeGroup[] {
  const today = todayKey();
  const anchor = parseDay(anchorKey);

  if (scale === 'day') {
    const label = anchorKey === today ? '今天' : `${anchor.getMonth() + 1} 月 ${anchor.getDate()} 日`;
    return [{ key: anchorKey, label, items: sortItems(items.filter((item) => item.date === anchorKey)) }];
  }

  if (scale === 'week') {
    const start = startOfWeek(anchor);
    const groups: HomeGroup[] = [];
    for (let index = 0; index < 7; index += 1) {
      const date = addDays(start, index);
      const key = dayKey(date);
      groups.push({
        key,
        label: `${WEEKDAY[index]} ${date.getMonth() + 1}/${date.getDate()}`,
        items: sortItems(items.filter((item) => item.date === key)),
      });
    }
    return groups;
  }

  if (scale === 'month') {
    const groups: HomeGroup[] = [];
    const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= lastDay; day += 1) {
      const date = new Date(anchor.getFullYear(), anchor.getMonth(), day);
      const key = dayKey(date);
      const dayItems = sortItems(items.filter((item) => item.date === key));
      if (dayItems.length === 0) continue;
      groups.push({ key, label: `${date.getMonth() + 1} 月 ${day} 日`, items: dayItems });
    }
    return groups;
  }

  const groups: HomeGroup[] = [];
  for (let month = 0; month < 12; month += 1) {
    const monthItems = sortItems(
      items.filter((item) => {
        const date = parseDay(item.date);
        return date.getFullYear() === anchor.getFullYear() && date.getMonth() === month;
      }),
    );
    if (monthItems.length === 0) continue;
    groups.push({ key: `${anchor.getFullYear()}-${String(month + 1).padStart(2, '0')}`, label: `${month + 1} 月`, items: monthItems });
  }
  return groups;
}

export async function homeRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: Record<string, string> }>('/home', async (request, reply) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_QUERY', '查询参数不合法', parsed.error.flatten()));
    }

    const { layout, scale, filter } = parsed.data;
    const anchor = parsed.data.anchor ?? todayKey();
    const today = todayKey();

    const rangeItems = db.items.filter((item) => {
      if (item.undated) return false;
      if (!inScope(item, filter)) return false;
      const date = parseDay(item.date);
      const anchorDate = parseDay(anchor);

      if (scale === 'day') return item.date === anchor;
      if (scale === 'week') {
        const start = startOfWeek(anchorDate);
        const end = addDays(start, 6);
        return date >= start && date <= end;
      }
      if (scale === 'month') {
        return date.getFullYear() === anchorDate.getFullYear() && date.getMonth() === anchorDate.getMonth();
      }
      return date.getFullYear() === anchorDate.getFullYear();
    });

    const payload: HomePayload = {
      layout,
      scale,
      filter,
      anchor,
      today,
      groups: buildGroups(anchor, scale, rangeItems),
      counts: {
        pending: rangeItems.filter((item) => item.status === 'pending').length,
        done: rangeItems.filter((item) => item.status === 'done').length,
        aiSuggestion: rangeItems.filter((item) => item.source === 'ai' && item.status === 'pending').length,
      },
    };

    return ok(payload);
  });

  app.post<{ Params: { id: string }; Body: { status?: string } }>('/items/:id/status', async (request, reply) => {
    const item = db.items.find((entry) => entry.id === request.params.id);
    if (!item) return reply.code(404).send(fail('ITEM_NOT_FOUND', '事项不存在'));

    const status = request.body?.status;
    const allowed = ['pending', 'done', 'ignored', 'cancelled'] as const;
    if (!status || !allowed.includes(status as (typeof allowed)[number])) {
      return reply.code(400).send(fail('INVALID_STATUS', '状态不合法'));
    }
    item.status = status as PlanItem['status'];
    return ok(item);
  });
}
