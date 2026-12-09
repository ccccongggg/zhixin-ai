<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ImportRecord } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const records = ref<ImportRecord[]>([]);
const tab = ref<'all' | 'done' | 'pending'>('all');
const error = ref('');
const loading = ref(true);

const list = computed(() =>
  tab.value === 'all' ? records.value : records.value.filter((record) => record.status === tab.value),
);

async function load(): Promise<void> {
  loading.value = true;
  try {
    records.value = await api.imports();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="导入记录" lead="截图、会谈文本、备忘都可以导进来，先解析，再让你确认。">
    <div class="pill-row tabs">
      <button class="pill-tab" :class="{ active: tab === 'all' }" @click="tab = 'all'">全部</button>
      <button class="pill-tab" :class="{ active: tab === 'done' }" @click="tab = 'done'">已完成</button>
      <button class="pill-tab" :class="{ active: tab === 'pending' }" @click="tab = 'pending'">待处理</button>
    </div>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="3" />

    <div v-else class="list-stack">
      <article v-for="record in list" :key="record.id" class="import-card">
        <span class="row-icon">
          <svg v-if="record.title.includes('聊天')" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <path d="M4 5.5h16v11H9.5L5 20V5.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
          <svg v-else-if="record.title.includes('会谈')" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <path d="M5 4.5h14v15H5z" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M12 7.6V12l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>

        <div class="import-body">
          <p class="import-title">{{ record.title }}</p>
          <p class="import-sub">
            {{ record.at }} · {{ record.channel }}
            <template v-if="record.status === 'done'"> · 新增 {{ record.added }} 条记忆</template>
            <template v-else> · 待确认{{ record.issue ? `，${record.issue}` : '' }}</template>
          </p>
        </div>

        <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </article>

      <div v-if="!list.length" class="empty-state">
        <p class="empty-title">没有这类记录</p>
        <p class="empty-sub">导入后这里会留下来源和处理结果。</p>
      </div>
    </div>
  </SubPage>
</template>

<style scoped>
.tabs {
  padding-bottom: 12px;
}

.error {
  font-size: 12px;
  color: var(--danger);
}

.skeleton {
  padding: 30px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.import-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
}

.import-body {
  flex: 1;
  min-width: 0;
}

.import-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.import-sub {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.5;
}

.chev {
  color: #c6c6cc;
  flex: none;
}
</style>
