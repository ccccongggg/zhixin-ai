<script setup lang="ts">
import { computed } from 'vue';
import { CARD_TONE_META, type PlanItem } from '@zhixin/shared';

const props = defineProps<{
  item: PlanItem;
  compact?: boolean;
}>();

defineEmits<{ open: [item: PlanItem] }>();

/** 与后端 resolveTone 保持一致的前端兜底：tone → 工作 → 关键词 → 默认 */
const tone = computed(() => {
  if (props.item.tone) return props.item.tone;
  if (props.item.scope === 'work') return 'work';
  const text = `${props.item.title} ${props.item.reason ?? ''} ${props.item.note ?? ''}`;
  if (/生日|纪念|礼物|周年|结婚/.test(text)) return 'birthday';
  if (/问候|关心|聊|打电话|近况|关怀|看望|探望/.test(text)) return 'care';
  return 'default';
});

const meta = computed(() => CARD_TONE_META[tone.value]);
const isDone = computed(() => props.item.status === 'done');
const isAi = computed(() => props.item.source === 'ai');

const timeLabel = computed(() => {
  if (props.item.undated) return '待安排';
  return props.item.allDay ? '全天' : (props.item.time ?? '待安排');
});

const subLabel = computed(() => {
  const parts: string[] = [];
  if (props.item.personName) parts.push(props.item.personName);
  parts.push(timeLabel.value);
  if (isAi.value) parts.push('AI 建议');
  return parts.join(' · ');
});
</script>

<template>
  <button class="item-row" :class="{ done: isDone }" @click="$emit('open', item)">
    <span class="item-icon" :style="{ background: meta.fill, color: meta.ink }">
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        <template v-if="tone === 'birthday'">
          <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M3 8h18v3H3zM12 8V5.2M12 5.2a1.3 1.3 0 1 0-1.3-1.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </template>
        <template v-else-if="tone === 'care'">
          <path
            d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
        </template>
        <template v-else-if="tone === 'work'">
          <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="m8 10 1.6 1.6L8 13.2M12.6 13.6H16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </template>
        <template v-else>
          <path d="M6 4.5h12v15H6z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M9 9h6M9 12.5h6M9 16h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </template>
      </svg>
    </span>

    <span class="item-body">
      <span class="item-title">{{ item.title }}</span>
      <span class="item-sub">{{ subLabel }}</span>
    </span>

    <svg class="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
</template>

<style scoped>
.item-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 13px 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
  text-align: left;
  transition: transform 0.14s ease;
}

.item-row:active {
  transform: scale(0.99);
}

.item-row.done {
  opacity: 0.55;
}

.item-row.done .item-title {
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.item-icon {
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.item-title {
  font-size: 14px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-sub {
  font-size: 11.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chev {
  color: #c6c6cc;
  flex: none;
}
</style>
