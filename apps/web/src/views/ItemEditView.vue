<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CARD_TONE_META, type CardTone, type Person, type PlanItem, type Scope } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';

const route = useRoute();
const router = useRouter();

const id = computed(() => String(route.params.id ?? ''));
const item = ref<PlanItem | null>(null);
const people = ref<Person[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');

const form = ref({
  title: '',
  date: '',
  time: '',
  allDay: true,
  personId: '',
  scope: 'personal' as Scope,
  note: '',
  tone: undefined as CardTone | undefined,
});

const toneOptions: { value: CardTone | 'auto'; label: string; fill: string }[] = [
  { value: 'auto', label: '跟随内容', fill: '#ffffff' },
  { value: 'default', label: '知信蓝', fill: CARD_TONE_META.default.swatch },
  { value: 'birthday', label: '暖杏', fill: CARD_TONE_META.birthday.swatch },
  { value: 'care', label: '鼠尾草绿', fill: CARD_TONE_META.care.swatch },
  { value: 'work', label: '工作蓝', fill: CARD_TONE_META.work.swatch },
];

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [detail, list] = await Promise.all([api.item(id.value), api.persons()]);
    item.value = detail.item;
    people.value = list;
    form.value = {
      title: detail.item.title,
      date: detail.item.date,
      time: detail.item.time ?? '',
      allDay: detail.item.allDay,
      personId: detail.item.personId ?? '',
      scope: detail.item.scope,
      note: detail.item.note ?? '',
      tone: detail.item.tone,
    };
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

async function save(): Promise<void> {
  if (!form.value.title.trim()) {
    error.value = '事项名称不能为空';
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    await api.patchItem(id.value, {
      title: form.value.title.trim(),
      date: form.value.date,
      time: form.value.allDay ? null : form.value.time || null,
      allDay: form.value.allDay,
      personId: form.value.personId || null,
      scope: form.value.scope,
      note: form.value.note,
      tone: form.value.tone,
      undated: false,
    });
    window.dispatchEvent(new Event('zhixin:data-changed'));
    router.back();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

function pickTone(value: CardTone | 'auto'): void {
  form.value.tone = value === 'auto' ? undefined : value;
}

onMounted(load);
</script>

<template>
  <div class="page edit-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">编辑事项</h1>
      <span />
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="4" variant="form" />

    <template v-else-if="item">
      <div class="page-scroll">
        <div class="field name-field">
          <p class="field-label">事项名称</p>
          <input v-model="form.title" class="name-input" placeholder="要做什么" />
        </div>

        <div class="rows">
          <label class="edit-row">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M4 9.5h16M8 3.5v3M16 3.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="edit-label">日期</span>
            <input v-model="form.date" type="date" class="edit-input" />
          </label>

          <label class="edit-row">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="edit-label">时间</span>
            <button class="toggle-inline" :class="{ on: form.allDay }" @click.prevent="form.allDay = !form.allDay">
              {{ form.allDay ? '全天' : '指定时刻' }}
            </button>
            <input v-if="!form.allDay" v-model="form.time" type="time" class="edit-input narrow" />
          </label>

          <label class="edit-row">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <circle cx="12" cy="8.6" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M5.6 19.4a6.8 6.8 0 0 1 12.8 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
            </span>
            <span class="edit-label">关联人物</span>
            <select v-model="form.personId" class="edit-select">
              <option value="">不关联</option>
              <option v-for="person in people" :key="person.id" :value="person.id">
                {{ person.name }}{{ person.company ? ` · ${person.company}` : '' }}
              </option>
            </select>
          </label>

          <div class="edit-row">
            <span class="row-icon">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M4 7.5h16v10H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M4 7.5 12 13l8-5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
              </svg>
            </span>
            <span class="edit-label">事项范围</span>
            <div class="scope-toggle">
              <button :class="{ on: form.scope === 'personal' }" @click="form.scope = 'personal'">个人</button>
              <button :class="{ on: form.scope === 'work' }" @click="form.scope = 'work'">工作</button>
            </div>
          </div>
        </div>

        <div class="field note-field">
          <p class="field-label">备注</p>
          <textarea v-model="form.note" rows="3" placeholder="补充一句，未来的自己会感谢你" />
        </div>

        <section class="tone-block">
          <h3 class="block-title">卡片样式</h3>
          <p class="block-hint">默认按事项内容识别；也可以只改这一张。</p>
          <div class="tone-row">
            <button
              v-for="option in toneOptions"
              :key="option.value"
              class="tone-dot"
              :class="{ on: (form.tone ?? 'auto') === option.value }"
              :style="{ background: option.fill }"
              :aria-label="option.label"
              @click="pickTone(option.value)"
            >
              <svg v-if="option.value === 'auto'" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z" fill="none" stroke="currentColor" stroke-width="1.4" />
              </svg>
            </button>
          </div>
          <p class="tone-label">
            {{ toneOptions.find((option) => option.value === (form.tone ?? 'auto'))?.label }}
          </p>
          <div class="field apply-field">
            <p class="field-label">应用范围</p>
            <p class="field-value">仅这张卡片</p>
          </div>
        </section>
      </div>

      <button class="btn btn-black btn-block save" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存修改' }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.edit-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.error {
  font-size: 12px;
  color: var(--danger);
  margin: 4px 0;
}

.skeleton {
  padding: 40px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.name-field {
  margin-top: 6px;
}

.name-input {
  width: 100%;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink);
  padding: 2px 0;
}

.rows {
  margin-top: 10px;
  background: var(--surface);
  border-radius: var(--radius-lg);
  padding: 2px 14px;
  box-shadow: var(--shadow-1);
}

.edit-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 0;
  border-bottom: 1px solid var(--line);
}

.edit-row:last-child {
  border-bottom: none;
}

.edit-label {
  font-size: 13.5px;
  color: var(--ink);
  min-width: 62px;
}

.edit-input,
.edit-select {
  margin-left: auto;
  font-size: 13px;
  color: var(--ink-2);
  text-align: right;
  background: transparent;
  max-width: 56%;
}

.edit-input.narrow {
  max-width: 34%;
}

.edit-select {
  appearance: none;
  padding-right: 4px;
}

.toggle-inline {
  margin-left: auto;
  font-size: 12.5px;
  color: var(--muted);
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--surface-2);
}

.toggle-inline.on {
  color: var(--accent-ink);
  background: var(--accent-soft);
}

.scope-toggle {
  margin-left: auto;
  display: flex;
  gap: 4px;
}

.scope-toggle button {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  color: var(--muted);
  background: var(--surface-2);
}

.scope-toggle button.on {
  background: var(--btn);
  color: #fff;
}

.note-field {
  margin-top: 10px;
}

.note-field textarea {
  width: 100%;
  font-size: 13px;
  line-height: 1.65;
  color: var(--ink-2);
}

.tone-block {
  padding-top: 20px;
}

.block-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.block-hint {
  margin: 0 0 12px;
  font-size: 11.5px;
  color: var(--muted);
}

.tone-row {
  display: flex;
  gap: 10px;
}

.tone-dot {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--ink-2);
  box-shadow: inset 0 0 0 1px rgba(20, 20, 22, 0.06);
}

.tone-dot.on {
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent);
  color: var(--accent-ink);
}

.tone-label {
  margin: 10px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.apply-field {
  margin-top: 12px;
}

.save {
  margin-top: 14px;
}
</style>
