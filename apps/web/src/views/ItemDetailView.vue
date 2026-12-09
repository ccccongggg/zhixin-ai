<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CARD_TONE_META, type ItemDetailPayload } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import { itemTone } from '../utils/itemTone';

const route = useRoute();
const router = useRouter();

const data = ref<ItemDetailPayload | null>(null);
const loading = ref(true);
const error = ref('');
const acting = ref(false);
const toast = ref('');

const id = computed(() => String(route.params.id ?? ''));

const tone = computed(() => (data.value ? itemTone(data.value.item, 'byContent') : 'default'));
const meta = computed(() => CARD_TONE_META[tone.value]);
const item = computed(() => data.value?.item ?? null);

const dateLabel = computed(() => {
  if (!item.value) return '';
  if (item.value.undated) return '还没定日期';
  const [, month, day] = item.value.date.split('-').map(Number);
  return `${month}月${day}日${item.value.allDay ? ' · 全天' : item.value.time ? ` · ${item.value.time}` : ''}`;
});

const memoryLabel = computed(() => {
  const memory = data.value?.sourceMemory;
  if (!memory) return '';
  const [, month, day] = memory.createdAt.split('-');
  return `${Number(month)}月${Number(day)}日 · ${memory.source}`;
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.item(id.value);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

async function act(kind: 'accept' | 'later' | 'done'): Promise<void> {
  if (!item.value || acting.value) return;
  acting.value = true;
  try {
    if (kind === 'accept') {
      const today = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      const key = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
      await api.patchItem(item.value.id, {
        status: 'pending',
        undated: false,
        date: item.value.undated ? key : item.value.date,
      });
      window.dispatchEvent(new Event('zhixin:data-changed'));
      toast.value = '已加入待办';
      setTimeout(() => router.push('/'), 500);
    } else if (kind === 'later') {
      await api.patchItem(item.value.id, { status: 'ignored' });
      window.dispatchEvent(new Event('zhixin:data-changed'));
      router.back();
    } else {
      await api.patchItem(item.value.id, { status: item.value.status === 'done' ? 'pending' : 'done' });
      window.dispatchEvent(new Event('zhixin:data-changed'));
      await load();
    }
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '操作失败';
  } finally {
    acting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page detail-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">事项详情</h1>
      <button v-if="item" class="appbar-action" @click="router.push(`/item/${id}/edit`)">编辑</button>
      <span v-else />
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="3" />

    <template v-else-if="item">
      <div class="page-scroll">
        <section class="hero" :style="{ background: meta.fill, color: meta.ink }">
          <span class="hero-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <template v-if="tone === 'birthday'">
                <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="1.5" />
                <path d="M3 8h18v3H3zM12 8V5.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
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
              <template v-else>
                <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" />
                <path d="m8 10 1.6 1.6L8 13.2M12.6 13.6H16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </template>
            </svg>
          </span>

          <p class="hero-caption">
            {{ dateLabel }}<template v-if="item.personName"> · {{ item.personName }}</template>
          </p>
          <h2 class="hero-title">{{ item.title }}</h2>

          <div class="hero-foot">
            <span class="hero-tag">{{ meta.name }}</span>
            <button class="hero-style" @click="router.push(`/item/${id}/edit?style=1`)">调整样式</button>
          </div>

          <div class="hero-art" aria-hidden="true">
            <span class="ring" />
            <span class="ring inner" />
          </div>
        </section>

        <section v-if="item.reason" class="block">
          <h3 class="block-title">为什么推荐</h3>
          <p class="block-text">{{ item.reason }}</p>
        </section>

        <section v-if="item.note" class="block">
          <h3 class="block-title">备注</h3>
          <p class="block-text">{{ item.note }}</p>
        </section>

        <section v-if="memoryLabel" class="block">
          <h3 class="block-title">记忆来源</h3>
          <div class="source-row">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M5 4.5h14v15H5z" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">{{ memoryLabel }}</span>
              <span class="row-sub">{{ data?.sourceMemory?.content }}</span>
            </span>
          </div>
        </section>

        <section class="block">
          <h3 class="block-title">范围与状态</h3>
          <div class="kv">
            <span>范围</span>
            <span>{{ item.scope === 'work' ? '工作' : '个人' }}</span>
          </div>
          <div class="kv">
            <span>状态</span>
            <span>
              {{ item.status === 'done' ? '已完成' : item.status === 'ignored' ? '已忽略' : item.undated ? '待安排' : '待办' }}
            </span>
          </div>
          <div class="kv">
            <span>来源</span>
            <span>{{ item.source === 'ai' ? 'AI 建议' : item.source === 'promise' ? '承诺' : '手动记录' }}</span>
          </div>
        </section>
      </div>

      <div class="detail-actions">
        <button v-if="item.status === 'done'" class="btn btn-light" :disabled="acting" @click="act('done')">
          标记为未完成
        </button>
        <template v-else>
          <button class="btn btn-black" :disabled="acting" @click="act('accept')">
            {{ item.undated ? '加入今天待办' : '加入待办' }}
          </button>
          <button class="btn btn-light" :disabled="acting" @click="act('later')">稍后处理</button>
        </template>
      </div>

      <p v-if="toast" class="toast">{{ toast }}</p>
    </template>
  </div>
</template>

<style scoped>
.detail-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.skeleton {
  padding: 40px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.error {
  font-size: 12px;
  color: var(--danger);
}

/* 大色卡 */
.hero {
  position: relative;
  border-radius: 26px;
  padding: 20px;
  min-height: 196px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  margin-top: 6px;
}

.hero-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.55);
  display: grid;
  place-items: center;
  margin-bottom: 14px;
}

.hero-caption {
  margin: 0 0 8px;
  font-size: 11.5px;
  opacity: 0.72;
  font-weight: 500;
}

.hero-title {
  margin: 0;
  max-width: 76%;
  font-size: 25px;
  line-height: 1.28;
  font-weight: 700;
  letter-spacing: -0.035em;
}

.hero-foot {
  margin-top: auto;
  padding-top: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.hero-tag {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.5);
  font-size: 11px;
  font-weight: 500;
}

.hero-style {
  font-size: 11.5px;
  opacity: 0.78;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.hero-art {
  position: absolute;
  right: -10px;
  top: 46%;
  transform: translateY(-50%);
  width: 44%;
  aspect-ratio: 1;
}

.ring {
  position: absolute;
  inset: 8%;
  border-radius: 50%;
  border: 1px solid currentColor;
  opacity: 0.2;
}

.ring.inner {
  inset: 26%;
  opacity: 0.14;
}

/* 内容块 */
.block {
  padding: 20px 2px 0;
}

.block-title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.block-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--ink-2);
}

.source-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
}

.source-row .row-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.kv {
  display: flex;
  justify-content: space-between;
  padding: 11px 0;
  font-size: 12.5px;
  border-bottom: 1px solid var(--line);
}

.kv span:first-child {
  color: var(--muted);
}

.kv:last-child {
  border-bottom: none;
}

.detail-actions {
  display: flex;
  gap: 8px;
  padding-top: 14px;
}

.detail-actions .btn {
  flex: 1;
}

.toast {
  margin: 8px 0 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--accent-ink);
}
</style>
