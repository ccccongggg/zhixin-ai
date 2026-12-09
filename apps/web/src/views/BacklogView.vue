<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { CARD_TONE_META, type PlanItem } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import { itemTone } from '../utils/itemTone';

const router = useRouter();
const items = ref<PlanItem[]>([]);
const loading = ref(true);
const error = ref('');

const sourceLabel: Record<string, string> = {
  ai: 'AI 建议',
  promise: '承诺',
  user: '个人记录',
};

async function load(): Promise<void> {
  loading.value = true;
  try {
    const data = await api.backlog();
    items.value = data.items;
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page backlog-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">待安排</h1>
      <span />
    </header>

    <p class="lead">{{ items.length }} 件尚未定日期的事项</p>

    <div class="page-scroll">
      <p v-if="error" class="error">{{ error }}</p>
      <LoadingBlock v-if="loading" :rows="4" />

      <div v-else class="list-stack">
        <button
          v-for="item in items"
          :key="item.id"
          class="backlog-row"
          @click="router.push(`/item/${item.id}`)"
        >
          <span
            class="row-icon"
            :style="{
              background: CARD_TONE_META[itemTone(item)].fill,
              color: CARD_TONE_META[itemTone(item)].ink,
            }"
          >
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M12 7.6V12l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">{{ item.title }}</span>
            <span class="row-sub">
              {{ item.scope === 'work' ? '工作' : '个人' }} · {{ sourceLabel[item.source] ?? '记录' }}
            </span>
          </span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <div v-if="!items.length" class="empty-state">
          <p class="empty-title">没有待安排的事项</p>
          <p class="empty-sub">所有事情都定了日子，这也是种轻松。</p>
        </div>
      </div>

      <p v-if="items.length" class="footnote">点开事项即可补充日期。</p>
    </div>
  </div>
</template>

<style scoped>
.backlog-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.lead {
  margin: 4px 2px 14px;
  font-size: 12.5px;
  color: var(--muted);
}

.hint {
  padding: 24px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.error {
  font-size: 12px;
  color: var(--danger);
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.backlog-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
  text-align: left;
}

.row-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.row-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-sub {
  font-size: 11.5px;
  color: var(--muted);
}

.chev {
  color: #c6c6cc;
  flex: none;
}

.footnote {
  margin: 20px 0 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted-2);
}
</style>
