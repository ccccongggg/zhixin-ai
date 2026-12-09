<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ReviewPayload } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const data = ref<ReviewPayload | null>(null);
const tab = ref<'pending' | 'handled'>('pending');
const error = ref('');
const acting = ref('');

const list = computed(() => (tab.value === 'pending' ? (data.value?.pending ?? []) : (data.value?.handled ?? [])));

async function load(): Promise<void> {
  try {
    data.value = await api.review();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  }
}

async function confirm(id: string): Promise<void> {
  if (acting.value) return;
  acting.value = id;
  try {
    await api.confirmMemory(id);
    window.dispatchEvent(new Event('zhixin:data-changed'));
    await load();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '操作失败';
  } finally {
    acting.value = '';
  }
}

async function dismiss(id: string): Promise<void> {
  if (acting.value) return;
  acting.value = id;
  try {
    await api.dismissMemory(id);
    window.dispatchEvent(new Event('zhixin:data-changed'));
    await load();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '操作失败';
  } finally {
    acting.value = '';
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="记忆审核">
    <div class="pill-row tabs">
      <button class="pill-tab" :class="{ active: tab === 'pending' }" @click="tab = 'pending'">
        待确认<template v-if="data?.counts.pending"> · {{ data.counts.pending }}</template>
      </button>
      <button class="pill-tab" :class="{ active: tab === 'handled' }" @click="tab = 'handled'">已处理</button>
    </div>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="!data" :rows="3" />

    <template v-else>
      <p class="lead-line">
        {{ tab === 'pending' ? `${data.pending.length} 条记忆需要你补充信息` : '最近确认过的记忆' }}
      </p>

      <div class="list-stack">
        <article v-for="memory in list" :key="memory.id" class="memory-card">
          <div class="memory-head">
            <span class="memory-person">
              <span class="avatar">{{ memory.personName.slice(0, 1) }}</span>
              {{ memory.personName }}
            </span>
            <span class="memory-source">{{ memory.source }}记录</span>
          </div>

          <p class="memory-text">{{ memory.content }}</p>

          <div v-if="tab === 'pending'" class="memory-actions">
            <button class="btn btn-black btn-sm" :disabled="acting === memory.id" @click="confirm(memory.id)">
              补充信息
            </button>
            <button class="btn btn-light btn-sm" :disabled="acting === memory.id" @click="dismiss(memory.id)">
              暂不录入
            </button>
          </div>
          <p v-else class="memory-handled">已写入人物档案</p>
        </article>

        <div v-if="!list.length" class="empty-state">
          <p class="empty-title">{{ tab === 'pending' ? '没有待确认的记忆' : '还没有处理记录' }}</p>
          <p class="empty-sub">{{ tab === 'pending' ? '拿不准的信息会先放在这里，不参与建议。' : '确认过的记忆会出现在这里。' }}</p>
        </div>
      </div>
    </template>
  </SubPage>
</template>

<style scoped>
.tabs {
  padding-bottom: 8px;
}

.lead-line {
  margin: 10px 2px 12px;
  font-size: 12.5px;
  color: var(--muted);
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
  gap: 10px;
}

.memory-card {
  background: var(--surface);
  border-radius: 20px;
  padding: 16px;
  box-shadow: var(--shadow-1);
}

.memory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.memory-person {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--ink-2);
}

.avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 600;
}

.memory-source {
  font-size: 10.5px;
  color: var(--muted-2);
}

.memory-text {
  margin: 10px 0 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.5;
}

.memory-actions {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}

.memory-actions .btn {
  flex: 1;
}

.memory-handled {
  margin: 12px 0 0;
  font-size: 11px;
  color: var(--muted);
}
</style>
