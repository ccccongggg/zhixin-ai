<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { CARD_TONE_META, type SearchKind, type SearchPayload } from '@zhixin/shared';
import { api } from '../api/client';

const router = useRouter();

const query = ref('');
const kind = ref<SearchKind>('all');
const data = ref<SearchPayload | null>(null);
const loading = ref(false);
const error = ref('');

const kinds: { value: SearchKind; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'person', label: '人物' },
  { value: 'item', label: '事项' },
  { value: 'memory', label: '记忆' },
  { value: 'material', label: '素材' },
];

let timer: ReturnType<typeof setTimeout> | undefined;

async function run(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.search(query.value.trim(), kind.value);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '搜索失败';
  } finally {
    loading.value = false;
  }
}

watch(query, () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void run(), 240);
});

watch(kind, () => void run());

const hasResults = computed(() => {
  if (!data.value) return false;
  const { persons, items, memories, materials } = data.value;
  return persons.length + items.length + memories.length + materials.length > 0;
});

function clear(): void {
  query.value = '';
}

onMounted(() => void run());
</script>

<template>
  <div class="page search-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">全局搜索</h1>
      <span />
    </header>

    <label class="search-box">
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" />
        <path d="m16 16 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <input v-model="query" placeholder="搜索人物、事项、记忆、素材" autofocus />
      <button v-if="query" class="clear" aria-label="清空" @click.prevent="clear">×</button>
    </label>

    <div class="pill-row kind-row">
      <button
        v-for="entry in kinds"
        :key="entry.value"
        class="kind-tab"
        :class="{ on: kind === entry.value }"
        @click="kind = entry.value"
      >
        {{ entry.label }}
      </button>
    </div>

    <div class="page-scroll">
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="loading" class="hint">搜索中…</p>

      <template v-else-if="data">
        <section v-if="data.persons.length" class="group">
          <h2 class="group-title">人物</h2>
          <div class="list-stack">
            <button
              v-for="person in data.persons"
              :key="person.id"
              class="result-row"
              @click="router.push(`/person/${person.id}`)"
            >
              <span class="avatar" :class="`t-${person.tone}`">{{ person.initial }}</span>
              <span class="result-body">
                <span class="result-title">{{ person.name }}</span>
                <span class="result-sub">
                  {{ person.scope === 'work' ? (person.company ?? '工作关系') : person.tags.slice(0, 2).join(' · ') }}
                </span>
              </span>
              <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </section>

        <section v-if="data.items.length" class="group">
          <h2 class="group-title">事项</h2>
          <div class="list-stack">
            <button
              v-for="item in data.items"
              :key="item.id"
              class="result-row"
              @click="router.push(`/item/${item.id}`)"
            >
              <span
                class="result-icon"
                :style="{
                  background: CARD_TONE_META[item.tone ?? (item.scope === 'work' ? 'work' : 'default')].fill,
                  color: CARD_TONE_META[item.tone ?? (item.scope === 'work' ? 'work' : 'default')].ink,
                }"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <path d="M4 9.5h16" stroke="currentColor" stroke-width="1.6" />
                </svg>
              </span>
              <span class="result-body">
                <span class="result-title">{{ item.title }}</span>
                <span class="result-sub">
                  {{ item.undated ? '待安排' : `${item.date}${item.allDay ? ' · 全天' : item.time ? ` · ${item.time}` : ''}` }}
                  <template v-if="item.personName"> · {{ item.personName }}</template>
                </span>
              </span>
              <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </section>

        <section v-if="data.memories.length" class="group">
          <h2 class="group-title">记忆</h2>
          <div class="list-stack">
            <div v-for="memory in data.memories" :key="memory.id" class="result-row static">
              <span class="result-icon soft">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                  />
                </svg>
              </span>
              <span class="result-body">
                <span class="result-title">{{ memory.content }}</span>
                <span class="result-sub">{{ memory.personName }} · 来自{{ memory.source }}</span>
              </span>
            </div>
          </div>
        </section>

        <section v-if="data.materials.length" class="group">
          <h2 class="group-title">素材</h2>
          <div class="list-stack">
            <div v-for="material in data.materials" :key="material.id" class="result-row static">
              <span class="result-icon soft">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                </svg>
              </span>
              <span class="result-body">
                <span class="result-title">{{ material.title }}</span>
                <span class="result-sub">{{ material.tags.join(' · ') || material.note || '素材' }}</span>
              </span>
            </div>
          </div>
        </section>

        <div v-if="!hasResults" class="empty-state">
          <p class="empty-title">没有找到「{{ data.query }}」</p>
          <p class="empty-sub">试试人物姓名、公司，或者事情里的关键词。</p>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.search-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.search-box {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 44px;
  padding: 0 14px;
  background: var(--surface);
  border-radius: 14px;
  color: var(--muted);
  box-shadow: var(--shadow-1);
  margin-top: 2px;
}

.search-box input {
  flex: 1;
  font-size: 13.5px;
  color: var(--ink);
}

.clear {
  color: var(--muted);
  font-size: 18px;
  line-height: 1;
  padding: 2px 4px;
}

.kind-row {
  padding: 14px 0 6px;
  gap: 7px;
}

.kind-tab {
  height: 30px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--muted);
  background: var(--surface-2);
}

.kind-tab.on {
  background: var(--btn);
  color: #fff;
  font-weight: 500;
}

.error {
  font-size: 12px;
  color: var(--danger);
}

.hint {
  padding: 20px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.group {
  padding-top: 14px;
}

.group-title {
  margin: 0 0 9px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.result-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
  text-align: left;
}

.result-row.static {
  cursor: default;
}

.avatar {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 15px;
  font-weight: 600;
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.t-rose {
  background: var(--c-family-soft);
  color: #8f4a3c;
}
.t-warm {
  background: var(--c-friend-soft);
  color: #8a6320;
}
.t-cool {
  background: var(--c-classmate-soft);
  color: #41586a;
}
.t-mint {
  background: var(--c-hobby-soft);
  color: #3f6353;
}
.t-sand {
  background: var(--c-life-soft);
  color: #6f6144;
}
.t-ink {
  background: var(--c-unsorted-soft);
  color: #5b554e;
}

.result-icon {
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.result-icon.soft {
  background: var(--accent-soft-2);
  color: var(--accent);
}

.result-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.result-title {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result-sub {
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
