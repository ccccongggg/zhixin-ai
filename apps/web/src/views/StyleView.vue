<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { CARD_TONE_META, type AppSettings } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const settings = ref<AppSettings | null>(null);
const error = ref('');

const previews = [
  { tone: 'birthday' as const, title: '生日与纪念日' },
  { tone: 'care' as const, title: '关怀与问候' },
  { tone: 'work' as const, title: '工作跟进' },
];

const options: { value: AppSettings['cardPolicy']; title: string; sub: string }[] = [
  { value: 'byContent', title: '随事项内容', sub: '按纪念日、关怀、工作跟进等场景变化' },
  { value: 'uniform', title: '统一蓝色', sub: '跟随默认的卡片使用知信蓝' },
];

async function load(): Promise<void> {
  try {
    settings.value = await api.settings();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  }
}

async function patch(value: AppSettings['cardPolicy']): Promise<void> {
  if (!settings.value) return;
  const previous = settings.value.cardPolicy;
  settings.value = { ...settings.value, cardPolicy: value };
  try {
    settings.value = await api.patchSettings({ cardPolicy: value });
    window.dispatchEvent(new Event('zhixin:data-changed'));
  } catch (caught) {
    settings.value = { ...settings.value, cardPolicy: previous };
    error.value = caught instanceof Error ? caught.message : '保存失败';
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="卡片配色" lead="颜色只控制呈现，不改变事项的人物、时间与状态。">
    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="!settings" :rows="2" variant="form" />

    <template v-else>
      <h2 class="section-title">配色方式</h2>
      <div class="list-card">
        <button
          v-for="option in options"
          :key="option.value"
          class="row-item"
          @click="patch(option.value)"
        >
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z" fill="none" stroke="currentColor" stroke-width="1.4" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">{{ option.title }}</span>
            <span class="row-sub">{{ option.sub }}</span>
          </span>
          <span class="radio" :class="{ on: settings.cardPolicy === option.value }" />
        </button>
      </div>

      <h2 class="section-title preview-title">配色预览</h2>
      <div class="preview-row">
        <div
          v-for="preview in previews"
          :key="preview.tone"
          class="preview-card"
          :style="{ background: CARD_TONE_META[preview.tone].fill, color: CARD_TONE_META[preview.tone].ink }"
        >
          <span class="preview-icon">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <template v-if="preview.tone === 'birthday'">
                <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="1.5" />
                <path d="M3 8h18v3H3zM12 8V5.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </template>
              <template v-else-if="preview.tone === 'care'">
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
          <span class="preview-title">{{ preview.title }}</span>
        </div>
      </div>

      <p class="hint">识别不明确时使用知信蓝。单张卡片可以单独选择颜色。</p>
    </template>
  </SubPage>
</template>

<style scoped>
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

.section-title {
  margin: 0 0 10px;
}

.preview-title {
  margin-top: 24px;
}

.radio {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid var(--line-strong);
  flex: none;
  display: grid;
  place-items: center;
}

.radio.on {
  border-color: var(--accent);
  background: var(--accent);
}

.radio.on::after {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fff;
}

.preview-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.preview-card {
  border-radius: 16px;
  padding: 12px 10px;
  min-height: 96px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preview-icon {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.55);
  display: grid;
  place-items: center;
}

.preview-title {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.35;
}

.hint {
  margin: 14px 2px 0;
  font-size: 11px;
  color: var(--muted-2);
  line-height: 1.7;
}
</style>
