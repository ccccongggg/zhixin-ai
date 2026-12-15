import type { FastifyInstance } from 'fastify';
import type { Person, ReminderItem, RemindersPayload } from '@zhixin/shared';
import { ok } from '../../lib/http';
import { db, todayKey } from '../../store/db';

/** 解析 yyyy-MM-dd 为本地零点 */
function parseDay(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

/** 两个本地日期相差天数（b - a，按日粒度） */
function daysBetween(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((end - start) / 86_400_000);
}

/** 把生日 MM-DD 映射到「今年或明年」最近一次occurrence，返回距今天数 */
function daysUntilBirthday(birthday: string, today: Date): number | null {
  const parts = birthday.split('-');
  if (parts.length !== 2) return null;
  const month = Number(parts[0]);
  const day = Number(parts[1]);
  if (!Number.isFinite(month) || !Number.isFinite(day) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const thisYear = new Date(today.getFullYear(), month - 1, day);
  const diff = daysBetween(today, thisYear);
  // 今年的已过（含今天之前）则看明年；今天当天 diff=0 保留
  if (diff < 0) {
    const nextYear = new Date(today.getFullYear() + 1, month - 1, day);
    return daysBetween(today, nextYear);
  }
  return diff;
}

function relativeDay(diff: number): string {
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  return `${diff} 天后`;
}

/** HH:mm → 今日 Date */
function todayAt(time: string, today: Date): Date {
  const [hour, minute] = time.split(':').map(Number);
  return new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour ?? 0, minute ?? 0);
}

function buildReminders(): RemindersPayload {
  const todayDate = new Date();
  const today = todayKey();
  const settings = db.settings;
  const empty: RemindersPayload = {
    today,
    items: [],
    counts: { total: 0, birthday: 0, todo: 0, care: 0 },
    careEnabled: settings.careTips,
  };

  // 总开关关闭：不返回任何提醒
  if (!settings.remindInApp) return empty;

  const items: ReminderItem[] = [];

  /* ---- 1. 生日：今天 + 未来 3 天 ---- */
  for (const person of db.people) {
    if (!person.birthday) continue;
    const diff = daysUntilBirthday(person.birthday, todayDate);
    if (diff === null || diff > 3) continue;
    const interest = person.preferences?.[0];
    items.push({
      id: `bd-${person.id}`,
      kind: 'birthday',
      title: diff === 0 ? `今天是${person.name}的生日` : `${person.name}的生日就在${relativeDay(diff)}`,
      detail: interest ? `档案记录：${interest}` : '档案里记着这个日子',
      personId: person.id,
      personName: person.name,
      when: relativeDay(diff),
      order: diff * 10,
    });
  }

  /* ---- 2. 待办：今天及逾期未完成；1 小时内到期 / 已过时刻 / 全天事项 ---- */
  const now = Date.now();
  for (const item of db.items) {
    if (item.status !== 'pending' || item.undated) continue;
    if (item.date > today) continue; // 未来事项不提醒

    const overdueDays = Math.round((todayDate.getTime() - parseDay(item.date).getTime()) / 86_400_000);

    let when: string;
    let order: number;
    if (overdueDays >= 1) {
      when = `逾期 ${overdueDays} 天`;
      order = 250 + Math.min(overdueDays, 30);
    } else if (item.allDay || !item.time) {
      when = '今天';
      order = 500;
    } else {
      const minutes = Math.round((todayAt(item.time, todayDate).getTime() - now) / 60_000);
      if (minutes > 60) continue; // 今天超过 1 小时后的事项不在提醒窗口
      if (minutes < 0) {
        const overdue = Math.abs(minutes);
        when = overdue >= 60 ? `已逾期 ${Math.floor(overdue / 60)} 小时` : `已逾期 ${overdue} 分钟`;
        order = 200;
      } else if (minutes === 0) {
        when = '现在';
        order = 100;
      } else {
        when = `${minutes} 分钟后`;
        order = 100 + minutes;
      }
    }

    const person = item.personId ? db.people.find((entry) => entry.id === item.personId) : undefined;
    items.push({
      id: `todo-${item.id}`,
      kind: 'todo',
      title: item.title,
      detail: item.reason ?? (person ? `关于${person.name}` : undefined),
      personId: person?.id,
      personName: person?.name ?? item.personName,
      itemId: item.id,
      when,
      order,
    });
  }

  /* ---- 3. 关怀建议：久未联系，最多 3 条 ---- */
  let careItems: ReminderItem[] = [];
  if (settings.careTips) {
    const stale: { person: Person; days: number }[] = [];
    for (const person of db.people) {
      if (person.scope !== 'personal' || !person.confirmed) continue;
      const last = person.lastContactAt ? daysBetween(parseDay(person.lastContactAt), todayDate) : 99;
      if (last >= 7) stale.push({ person, days: last });
    }
    stale.sort((a, b) => b.days - a.days);
    careItems = stale.slice(0, 3).map(({ person, days }, index) => ({
      id: `care-${person.id}`,
      kind: 'care',
      title: `已经 ${days} 天没联系${person.name}了`,
      detail: person.nextAction ?? '发一句简短问候就好，不必有正事',
      personId: person.id,
      personName: person.name,
      when: `${days} 天未联系`,
      order: 900 + index,
    }));
    items.push(...careItems);
  }

  // 生日 → 待办 → 关怀，同类按 order 升序
  const kindRank: Record<ReminderItem['kind'], number> = { birthday: 0, todo: 1, care: 2 };
  items.sort((a, b) => kindRank[a.kind] - kindRank[b.kind] || a.order - b.order);

  return {
    today,
    items,
    counts: {
      total: items.length,
      birthday: items.filter((entry) => entry.kind === 'birthday').length,
      todo: items.filter((entry) => entry.kind === 'todo').length,
      care: careItems.length,
    },
    careEnabled: settings.careTips,
  };
}

export async function reminderRoutes(app: FastifyInstance): Promise<void> {
  app.get('/reminders', async () => ok(buildReminders()));
}
