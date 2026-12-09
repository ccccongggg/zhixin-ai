import type { AgentEffect, Memory, Person, PlanItem } from '@zhixin/shared';
import {
  addItem,
  addMaterial,
  addMemory,
  db,
  findPerson,
  matchPersons,
  shiftDay,
} from '../../store/db';

export interface ExtractOutcome {
  reply: string;
  effects: AgentEffect[];
}

const WEEK_INDEX: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 7,
  天: 7,
};

/** 把「明天 / 周五 / 下周 / 12月18日」解析为具体日期；解析不确定时返回 null，不虚构 */
export function parseRelativeDate(text: string): string | null {
  if (text.includes('大后天')) return shiftDay(3);
  if (text.includes('后天')) return shiftDay(2);
  if (text.includes('明天')) return shiftDay(1);
  if (text.includes('今天') || text.includes('今晚')) return shiftDay(0);

  const nextWeek = text.match(/下周([一二三四五六日天])/);
  if (nextWeek) {
    const target = WEEK_INDEX[nextWeek[1] as string];
    const today = new Date();
    const current = ((today.getDay() + 6) % 7) + 1;
    return shiftDay(7 - current + target);
  }

  const weekday = text.match(/(?:周|星期|礼拜)([一二三四五六日天])/);
  if (weekday) {
    const target = WEEK_INDEX[weekday[1] as string];
    const today = new Date();
    const current = ((today.getDay() + 6) % 7) + 1;
    const delta = target >= current ? target - current : 7 - current + target;
    return shiftDay(delta);
  }

  const monthDay = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
  if (monthDay) {
    const month = String(Number(monthDay[1])).padStart(2, '0');
    const day = String(Number(monthDay[2])).padStart(2, '0');
    return `${new Date().getFullYear()}-${month}-${day}`;
  }

  return null;
}

function memoryExists(personId: string, needle: string): boolean {
  return db.memories.some(
    (memory) => memory.personId === personId && (memory.content.includes(needle) || needle.includes(memory.content)),
  );
}

function savedEffect(type: AgentEffect['type'], label: string, detail: string, person?: Person): AgentEffect {
  return {
    type,
    label,
    detail: person ? `${person.name} · ${detail}` : detail,
    personId: person?.id,
    personName: person?.name,
    status: 'saved',
  };
}

function pendingEffect(type: AgentEffect['type'], label: string, detail: string, person?: Person): AgentEffect {
  return {
    type,
    label,
    detail: person ? `${person.name} · ${detail}` : detail,
    personId: person?.id,
    personName: person?.name,
    status: 'pending',
  };
}

function describeItems(items: PlanItem[]): string {
  return items
    .map((item) => `「${item.title}」${item.date}${item.time ? ` ${item.time}` : '（全天）'}`)
    .join('、');
}

/**
 * 规则版「对话即整理」：低风险自动保存，歧义/冲突先确认。
 * 接真实模型时替换本文件的抽取逻辑，保持 effects 与 reply 的形状不变。
 */
export function extractAndApply(content: string, contextPersonId?: string): ExtractOutcome {
  const effects: AgentEffect[] = [];
  let matched = matchPersons(content);

  /* 1. 直接回了完整姓名，视为已确认：只在别名上有重叠时按姓名收敛 */
  if (matched.length > 1) {
    const exact = matched.filter((person) => content.includes(person.name));
    if (exact.length === 1) matched = exact;
  }

  /* 2. 同名歧义：不自动合并 */
  if (matched.length > 1) {
    const names = matched.map((person) => `${person.name}（${person.company ?? person.tags[0] ?? '关系待补'}）`).join('、');
    effects.push(
      pendingEffect('confirm', '待确认', `这句话可能指 ${names}，先不写入档案`),
    );
    return {
      reply: `这句话里的称呼对应了不止一个人：${names}。\n\n你指的是哪一位？确认后我再写入记忆。`,
      effects,
    };
  }

  const person: Person | undefined = contextPersonId ? findPerson(contextPersonId) : matched[0];

  /* 2. 查询类：只回答，不改数据 */
  const isQuestion = /(喜欢什么|喜欢啥|有什么偏好|生日是哪天|什么时候生日|最近.*(聊|联系|怎么样)|有什么安排)/.test(content);
  if (isQuestion) {
    if (!person) {
      return {
        reply: '你想查谁？告诉我名字，或者说「林悦喜欢什么」这种也行。',
        effects: [],
      };
    }
    const preferences = person.preferences.length ? person.preferences.join('；') : '还没有记录偏好';
    const next = person.nextAction ? `\n下一步：${person.nextAction}` : '';
    const birthday = person.birthday ? `\n生日：${person.birthday}` : '';
    return {
      reply: `${person.name}：${preferences}${birthday}${next}`,
      effects: [savedEffect('memory', '已读取档案', '本次仅查看，未扣新建档', person)],
    };
  }

  /* 3. 生日 / 重要日期，冲突先确认 */
  if (/生日/.test(content)) {
    if (!person) {
      return {
        reply: '是谁的生日？告诉我名字，我记到对应档案里。',
        effects: [],
      };
    }
    const parsed = parseRelativeDate(content);
    const dateText = parsed ?? '未识别出具体日期';
    if (parsed && person.birthday && !person.birthday.endsWith(parsed.slice(5))) {
      effects.push(
        pendingEffect('confirm', '待核实', `档案生日为 ${person.birthday}，本次为 ${parsed.slice(5)}，保留旧值`, person),
      );
      return {
        reply: `档案里 ${person.name} 的生日是 ${person.birthday}，你这次说的是 ${parsed.slice(5)}。\n\n我先不覆盖，等你确认以哪个为准。`,
        effects,
      };
    }
    if (parsed) person.birthday = parsed.slice(5);
    const memory = addMemory({
      personId: person.id,
      kind: 'event',
      content: `生日 ${person.birthday ?? dateText}`,
      source: '对话',
      confirmed: true,
    });
    const item = addItem({
      title: `${person.name}生日，提前准备`,
      personId: person.id,
      personName: person.name,
      scope: person.scope,
      source: 'ai',
      status: 'pending',
      date: parsed ?? shiftDay(7),
      allDay: true,
      reason: '档案记录的重要日期，提前 3 天与当天提醒',
    });
    effects.push(savedEffect('memory', '记忆已保存', memory.content, person));
    effects.push(savedEffect('event', '事项已建', describeItems([item]), person));
    return {
      reply: `记下了：${person.name}的生日是 ${person.birthday ?? dateText}。\n\n同时在首页放了一条提前准备的提醒，到时候会按日期提醒你。`,
      effects,
    };
  }

  /* 4. 承诺：明确的承诺建事项；含糊的提议只记建议 */
  if (/(答应|承诺|约好|说好)/.test(content)) {
    if (!person) {
      return {
        reply: '这是答应谁的？补一个名字，我再写成事项。',
        effects: [],
      };
    }
    const date = parseRelativeDate(content);
    if (!date) {
      effects.push(pendingEffect('confirm', '待确认时间', '没听出具体日期，暂不生成确定提醒', person));
      return {
        reply: `我听到你对${person.name}的承诺，但没听出具体是哪天。\n\n补一句时间（比如「周五」），我再建事项。`,
        effects,
      };
    }
    const title = content
      .replace(/^(我)?(答应|承诺|约好|说好)/, '')
      .replace(/^[，,、\s]+/, '')
      .slice(0, 28);
    const memory: Memory = addMemory({
      personId: person.id,
      kind: 'promise',
      content,
      source: '对话',
      confirmed: true,
    });
    const item = addItem({
      title: title || `对${person.name}的承诺`,
      personId: person.id,
      personName: person.name,
      scope: person.scope,
      source: 'promise',
      status: 'pending',
      date,
      allDay: true,
    });
    effects.push(savedEffect('memory', '承诺已记录', memory.content, person));
    effects.push(savedEffect('event', '事项已建', describeItems([item]), person));
    return {
      reply: `已记成承诺：${date} ${person.name}这件事。\n\n首页和 TA 的档案里都会看到这条，完成后点一下就行。`,
      effects,
    };
  }

  /* 5. 偏好 / 事实 */
  if (/(喜欢|爱喝|爱吃|偏爱|忌口|过敏|讨厌|不爱)/.test(content)) {
    if (!person) {
      return {
        reply: '这是谁的偏好？告诉我名字，我记到 TA 的档案里。',
        effects: [],
      };
    }
    const contentKey = content.replace(/^[^，,]*?(喜欢|爱喝|爱吃|偏爱|忌口|过敏|讨厌|不爱)/, '').slice(0, 12);
    if (contentKey && memoryExists(person.id, contentKey)) {
      effects.push(savedEffect('memory', '已存在', `「${contentKey}」之前记过，没有重复保存`, person));
      return {
        reply: `${person.name}这条我记过了，没有重复写入。\n\n要补细节的话，直接说新的那部分。`,
        effects,
      };
    }
    addMemory({
      personId: person.id,
      kind: /过敏|忌口|讨厌/.test(content) ? 'fact' : 'preference',
      content,
      source: '对话',
      confirmed: true,
    });
    const target = /过敏|忌口|讨厌/.test(content) ? person.taboos : person.preferences;
    target.push(content);
    const detail = content.replace(person.name, '').replace(/^[，,、\s]+/, '');
    effects.push(savedEffect('memory', '记忆已保存', detail || content, person));
    return {
      reply: `记下了：${content}\n\n这条已写进${person.name}的档案，之后做建议会参考。写错了就点下面的「撤销本次变更」。`,
      effects,
    };
  }

  /* 6. 素材 */
  if (/(素材|礼物|礼盒|券)/.test(content)) {
    const material = addMaterial({
      title: content.slice(0, 30),
      tags: ['对话新增'],
      personIds: person ? [person.id] : [],
    });
    effects.push(savedEffect('material', '素材已保存', material.title, person));
    return {
      reply: `已存进素材库：${material.title}。\n\n之后给${person?.name ?? '相关的人'}做送礼建议时会用到。`,
      effects,
    };
  }

  /* 7. 兜底：不伪造结果 */
  if (person) {
    effects.push(pendingEffect('confirm', '待补充', '这句话还不足以形成确定记忆', person));
    return {
      reply: `我记下你在说${person.name}，但这句话还不够具体。\n\n可以补成「${person.name}喜欢…」「我答应${person.name}…」这种，我就能直接存。`,
      effects,
    };
  }

  return {
    reply: '我还没认出这句话里的人。\n\n可以说「林悦喜欢绿植」「我答应周五帮她搬家」这类，我会自动整理成人物的记忆和事项。',
    effects: [],
  };
}
