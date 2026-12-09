<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { AppSettings, HomeLayout } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const router = useRouter();
const settings = ref<AppSettings | null>(null);
const error = ref('');
const saving = ref(false);

const layoutOptions: { value: HomeLayout; title: string; sub: string }[] = [
  { value: 'box', title: '框状日历', sub: '默认聚焦一件关系事项卡片' },
  { value: 'line', title: '线状时间轴', sub: '按日、周、月排列事项' },
];

async function load(): Promise<void> {
  try {
    settings.value = await api.settings();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  }
}

async function patch(body: Partial<AppSettings>): Promise<void> {
  if (!settings.value || saving.value) return;
  saving.value = true;
  const previous = { ...settings.value };
  settings.value = { ...settings.value, ...body };
  try {
    settings.value = await api.patchSettings(body);
  } catch (caught) {
    settings.value = previous;
    error.value = caught instanceof Error ? caught.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="提醒与展示" lead="首版只有站内提醒，不承诺应用关闭后的外部触达。">
    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="!settings" :rows="3" variant="form" />

    <template v-else>
      <section class="block">
        <h2 class="section-title">首页展示</h2>
        <div class="list-stack">
          <button
            v-for="option in layoutOptions"
            :key="option.value"
            class="option-row"
            :class="{ on: settings.homeLayout === option.value }"
            @click="patch({ homeLayout: option.value })"
          >
            <span class="row-icon">
              <svg v-if="option.value === 'box'" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M4 9.5h16" stroke="currentColor" stroke-width="1.6" />
              </svg>
              <svg v-else viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M6 5.5h13M6 12h13M6 18.5h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                <circle cx="3.6" cy="5.5" r="1.2" fill="currentColor" />
                <circle cx="3.6" cy="12" r="1.2" fill="currentColor" />
                <circle cx="3.6" cy="18.5" r="1.2" fill="currentColor" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">{{ option.title }}</span>
              <span class="row-sub">{{ option.sub }}</span>
            </span>
            <span class="radio" :class="{ on: settings.homeLayout === option.value }" />
          </button>
        </div>
      </section>

      <section class="block">
        <h2 class="section-title">关系提醒</h2>
        <div class="list-card">
          <div class="row-item">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M6 16.5V9a6 6 0 0 1 12 0v7.5" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M4.4 16.5h15.2M10 19.6a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">站内提醒</span>
              <span class="row-sub">生日提前 3 天与当天，待办提前 1 小时</span>
            </span>
            <button class="switch" :class="{ on: settings.remindInApp }" @click="patch({ remindInApp: !settings.remindInApp })"><i /></button>
          </div>

          <div class="row-item">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path
                  d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">关系关怀建议</span>
              <span class="row-sub">每天最多 3 条，可随时关闭</span>
            </span>
            <button class="switch" :class="{ on: settings.careTips }" @click="patch({ careTips: !settings.careTips })"><i /></button>
          </div>

          <div class="row-item">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M5 4.5h14v15H5z" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">每周简报</span>
              <span class="row-sub">一周关系概览与下周提醒</span>
            </span>
            <button class="switch" :class="{ on: settings.weeklyDigest }" @click="patch({ weeklyDigest: !settings.weeklyDigest })"><i /></button>
          </div>

          <button class="row-item" @click="router.push('/me/style')">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z" fill="none" stroke="currentColor" stroke-width="1.4" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">卡片配色</span>
              <span class="row-sub">随事项内容，可改为统一蓝色</span>
            </span>
            <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </section>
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

.block {
  margin-bottom: 22px;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.option-row {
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

.option-row.on {
  box-shadow: inset 0 0 0 1px var(--accent-soft), var(--shadow-1);
}

.row-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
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

.switch {
  flex: none;
  width: 44px;
  height: 26px;
  border-radius: 999px;
  background: #e3e3e8;
  padding: 3px;
  display: flex;
  align-items: center;
  transition: background 0.18s ease;
}

.switch i {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(20, 20, 22, 0.2);
  transition: transform 0.18s ease;
}

.switch.on {
  background: var(--accent);
}

.switch.on i {
  transform: translateX(18px);
}

.chev {
  color: #c6c6cc;
  flex: none;
}
</style>
