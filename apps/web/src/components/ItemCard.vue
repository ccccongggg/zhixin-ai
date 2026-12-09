<script setup lang="ts">
import { computed } from 'vue';
import type { PlanItem } from '@zhixin/shared';

const props = defineProps<{
  item: PlanItem;
  compact?: boolean;
}>();

defineEmits<{ open: [item: PlanItem] }>();

const isAi = computed(() => props.item.source === 'ai');
const isDone = computed(() => props.item.status === 'done');
const timeLabel = computed(() => (props.item.allDay ? '全天' : (props.item.time ?? '待安排')));
const statusLabel = computed(() => {
  if (props.item.status === 'done') return '已完成';
  if (props.item.status === 'ignored') return '已忽略';
  if (props.item.status === 'cancelled') return '已取消';
  return props.item.source === 'ai' ? 'AI 建议' : '已确认待办';
});
</script>

<template>
  <article
    class="item card"
    :class="{ done: isDone, ai: isAi, compact }"
    role="button"
    tabindex="0"
    @click="$emit('open', item)"
    @keydown.enter="$emit('open', item)"
  >
    <div class="item-rail" />
    <div class="item-main">
      <header class="item-head">
        <p class="item-title">{{ item.title }}</p>
        <span class="item-time">{{ timeLabel }}</span>
      </header>

      <p v-if="item.personName" class="item-person">{{ item.personName }}</p>

      <p v-if="isAi && item.reason && !compact" class="item-reason">{{ item.reason }}</p>

      <div v-if="!compact" class="item-foot">
        <span class="tag" :class="{ suggestion: isAi }">{{ statusLabel }}</span>
        <span class="tag scope">{{ item.scope === 'work' ? '工作' : '个人' }}</span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.item {
  display: flex;
  align-items: stretch;
  gap: 10px;
  padding: 12px 14px 12px 10px;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.item:hover {
  transform: translateY(-1px);
  border-color: var(--line-strong);
}

.item-rail {
  width: 3px;
  border-radius: 99px;
  background: var(--c-classmate);
  flex: none;
}

.item.ai .item-rail {
  background: var(--c-friend);
}

.item.done {
  opacity: 0.55;
}

.item.done .item-title {
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.item-main {
  flex: 1;
  min-width: 0;
}

.item-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: baseline;
}

.item-title {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  font-weight: 500;
}

.item-time {
  flex: none;
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.item-person {
  margin: 5px 0 0;
  font-size: 11.5px;
  color: var(--accent-ink);
}

.item-reason {
  margin: 7px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--muted);
  padding: 7px 9px;
  background: var(--surface-2);
  border-radius: 9px;
}

.item-foot {
  display: flex;
  gap: 6px;
  margin-top: 9px;
}

.tag {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  background: var(--c-classmate-soft);
  color: #4c6270;
}

.tag.suggestion {
  background: var(--c-friend-soft);
  color: #8a6320;
}

.tag.scope {
  background: var(--surface-2);
  color: var(--muted);
}

.compact {
  padding: 8px 10px 8px 8px;
}

.compact .item-title {
  font-size: 12px;
}
</style>
