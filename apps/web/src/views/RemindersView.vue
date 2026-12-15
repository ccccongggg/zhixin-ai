<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { ReminderItem, ReminderKind, RemindersPayload } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import SubPage from '../components/SubPage.vue';
import { api } from '../api/client';

const router = useRouter();
const data = ref<RemindersPayload | null>(null);
const loading = ref(true);
const error = ref('');

const kindMeta: Record<ReminderKind, { name: string; fill: string; ink: string }> = {
  birthday: { name: '生日与纪念', fill: '#F7D9BE', ink: '#7A4A1F' },
  todo: { name: '待办与到期', fill: '#E4E8FB', ink: '#3A48C4' },
  care: { name: '关系关怀', fill: '#D4E5D5', ink: '#35543A' },
};

const groups = computed(() => {
  if (!data.value) return [];
  const order: ReminderKind[] = ['birthday', 'todo', 'care'];
  return order
    .map((kind) => ({
      kind,
      name: kindMeta[kind].name,
      items: data.value!.items.filter((entry) => entry.kind === kind),
    }))
    .filter((group) => group.items.length > 0);
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.reminders();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function open(item: ReminderItem): void {
  if (item.itemId) void router.push(`/item/${item.itemId}`);
  else if (item.personId) void router.push(`/person/${item.personId}`);
}
</script>

<template>
  <SubPage title="我的提醒" lead="生日提前 3 天、待办到期前 1 小时，以及每天不超过 3 条的关系关怀。">
    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="4" />

    <template v-else-if="data">
      <div v-if="!data.items.length" class="empty-state">
        <p class="empty-title">此刻没有需要提醒的事</p>
        <p class="empty-sub">
          {{ data.counts.total === 0 && !data.careEnabled ? '关怀建议已关闭，可在「提醒与展示」里重新打开。' : '有事临近时，会出现在这里。' }}
        </p>
        <button class="btn btn-light" @click="router.push('/me/display')">管理提醒设置</button>
      </div>

      <template v-else>
        <div class="summary">
          <span class="summary-num">{{ data.counts.total }}</span>
          <span class="summary-label">条提醒 · {{ data.today }}</span>
        </div>

        <section v-for="group in groups" :key="group.kind" class="block">
          <h2 class="section-title">{{ group.name }} <span class="section-count">{{ group.items.length }}</span></h2>
          <div class="list-stack">
            <button
              v-for="entry in group.items"
              :key="entry.id"
              class="reminder-row"
              @click="open(entry)"
            >
              <span
                class="row-icon"
                :style="{ background: kindMeta[entry.kind].fill, color: kindMeta[entry.kind].ink }"
              >
                <svg v-if="entry.kind === 'birthday'" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  <rect x="4" y="10" width="16" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" />
                  <path d="M4 14h16M12 10V6M12 6c-2 0-2.6-1.4-1.4-2.2C12 3.2 12 6 12 6Zm0 0c2 0 2.6-1.4 1.4-2.2C12 3.2 12 6 12 6Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                </svg>
                <svg v-else-if="entry.kind === 'todo'" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <path d="M12 7.6V12l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                </svg>
                <svg v-else viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  <path d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z" fill="none" stroke="currentColor" stroke-width="1.6" />
                </svg>
              </span>
              <span class="row-body">
                <span class="row-title">{{ entry.title }}</span>
                <span v-if="entry.detail" class="row-sub">{{ entry.detail }}</span>
              </span>
              <span class="when">{{ entry.when }}</span>
              <svg v-if="entry.itemId || entry.personId" class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </section>

        <p class="footnote">首版只在站内展示，不承诺应用关闭后的外部触达。</p>
      </template>
    </template>
  </SubPage>
</template>

<style scoped>
.error {
  font-size: 12px;
  color: var(--danger);
}

.summary {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 2px 2px 18px;
}

.summary-num {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: var(--ink);
}

.summary-label {
  font-size: 12px;
  color: var(--muted);
}

.block {
  margin-bottom: 20px;
}

.section-count {
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
  margin-left: 4px;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.reminder-row {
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.when {
  flex: none;
  font-size: 11px;
  color: var(--muted-2);
  background: var(--bg);
  padding: 4px 8px;
  border-radius: 999px;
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
