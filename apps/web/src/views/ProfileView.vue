<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { AppSettings } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const settings = ref<AppSettings | null>(null);
const editing = ref(false);
const error = ref('');
const saving = ref(false);
const draft = ref({ tone: '', contactPreference: '', tags: '' });

async function load(): Promise<void> {
  try {
    settings.value = await api.settings();
    draft.value = {
      tone: settings.value.tone,
      contactPreference: settings.value.contactPreference,
      tags: settings.value.tags.join('、'),
    };
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  }
}

async function save(): Promise<void> {
  if (!settings.value || saving.value) return;
  saving.value = true;
  try {
    settings.value = await api.patchSettings({
      tone: draft.value.tone,
      contactPreference: draft.value.contactPreference,
      tags: draft.value.tags
        .split(/[、,，\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 12),
    });
    editing.value = false;
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="关于我">
    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="!settings" :rows="3" variant="form" />

    <template v-else>
      <section class="identity">
        <span class="big-avatar">晨</span>
        <div>
          <p class="identity-name">阿晨</p>
          <p class="identity-sub">个人资料与表达偏好</p>
        </div>
      </section>

      <h2 class="section-title">表达偏好</h2>
      <div class="list-card">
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
            <span class="row-title">沟通语气</span>
            <input v-if="editing" v-model="draft.tone" class="inline-input" />
            <span v-else class="row-sub">{{ settings.tone }}</span>
          </span>
        </div>

        <div class="row-item">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M6 16.5V9a6 6 0 0 1 12 0v7.5" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M4.4 16.5h15.2M10 19.6a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">联系偏好</span>
            <input v-if="editing" v-model="draft.contactPreference" class="inline-input" />
            <span v-else class="row-sub">{{ settings.contactPreference }}</span>
          </span>
        </div>

        <div class="row-item">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">我的标签</span>
            <input v-if="editing" v-model="draft.tags" class="inline-input" />
            <span v-else class="row-sub">{{ settings.tags.join('、') }}</span>
          </span>
        </div>
      </div>

      <p class="hint">这些偏好只用于表达建议的方式，不改变记录本身。</p>

      <div class="actions">
        <button v-if="!editing" class="btn btn-black btn-block" @click="editing = true">编辑偏好</button>
        <template v-else>
          <button class="btn btn-black" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
          <button class="btn btn-light" @click="editing = false">取消</button>
        </template>
      </div>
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

.identity {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px;
  background: var(--accent-soft-2);
  border-radius: 24px;
  margin-bottom: 24px;
}

.big-avatar {
  width: 62px;
  height: 62px;
  border-radius: 50%;
  background: var(--c-work);
  color: var(--c-work-ink);
  display: grid;
  place-items: center;
  font-size: 24px;
  font-weight: 600;
}

.identity-name {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.identity-sub {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.section-title {
  margin: 0 0 10px;
}

.inline-input {
  width: 100%;
  font-size: 12.5px;
  color: var(--ink);
  background: var(--surface-2);
  border-radius: 8px;
  padding: 6px 9px;
  margin-top: 4px;
}

.hint {
  margin: 10px 2px 0;
  font-size: 11px;
  color: var(--muted-2);
  line-height: 1.6;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 30px;
}

.actions .btn {
  flex: 1;
}
</style>
