export type { CardTone } from '@zhixin/shared';
import type { CardTone, PlanItem } from '@zhixin/shared';

/** 与后端 resolveTone 同规则的前端兜底，用于列表与卡片渲染 */
export function itemTone(item: PlanItem, policy: 'byContent' | 'uniform' = 'byContent'): CardTone {
  if (policy === 'uniform') return 'default';
  if (item.tone) return item.tone;
  if (item.scope === 'work') return 'work';
  const text = `${item.title} ${item.reason ?? ''} ${item.note ?? ''}`;
  if (/生日|纪念|礼物|周年|结婚/.test(text)) return 'birthday';
  if (/问候|关心|聊|打电话|近况|关怀|看望|探望/.test(text)) return 'care';
  return 'default';
}
