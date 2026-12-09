<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { Material, Person } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import SubPage from '../components/SubPage.vue';

const materials = ref<Material[]>([]);
const people = ref<Person[]>([]);
const tab = ref<'saved' | 'wish' | 'gifted'>('saved');
const query = ref('');
const error = ref('');
const loading = ref(true);

const sheetOpen = ref(false);
const draftTitle = ref('');
const draftTags = ref('');
const draftNote = ref('');
const draftPeople = ref<string[]>([]);
const saving = ref(false);
const feedback = ref('');

function openSheet(): void {
  draftTitle.value = '';
  draftTags.value = '';
  draftNote.value = '';
  draftPeople.value = [];
  error.value = '';
  sheetOpen.value = true;
}

function toggleDraftPerson(id: string): void {
  draftPeople.value = draftPeople.value.includes(id)
    ? draftPeople.value.filter((item) => item !== id)
    : [...draftPeople.value, id];
}

async function save(): Promise<void> {
  const title = draftTitle.value.trim();
  if (!title) {
    error.value = '先给素材起个名字';
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    const tags = draftTags.value
      .split(/[，,、\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6);
    await api.createMaterial({
      title,
      tags,
      personIds: draftPeople.value,
      note: draftNote.value.trim() || undefined,
    });
    sheetOpen.value = false;
    tab.value = 'saved';
    await load();
    feedback.value = '已收进素材';
    window.setTimeout(() => (feedback.value = ''), 1800);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

const nameOf = computed(() => {
  const map = new Map(people.value.map((person) => [person.id, person.name]));
  return (ids: string[]) => ids.map((id) => map.get(id) ?? '未关联').join('、');
});

interface CardItem {
  id: string;
  title: string;
  sub: string;
}

const wishItems = computed<CardItem[]>(() =>
  people.value.flatMap((person) =>
    person.preferences.map((text) => ({
      id: `${person.id}-${text}`,
      title: text,
      sub: `${person.name} · 心愿`,
    })),
  ),
);

const list = computed<CardItem[]>(() => {
  const keyword = query.value.trim();
  const match = (text: string) => !keyword || text.includes(keyword);

  if (tab.value === 'saved') {
    return materials.value
      .filter((material) => !material.tags.includes('已送出'))
      .map((material) => ({
        id: material.id,
        title: material.title,
        sub:
          material.note ||
          [material.tags.join(' · '), material.personIds.length ? `给${nameOf.value(material.personIds)}` : '']
            .filter(Boolean)
            .join(' · ') ||
          '还没写备注',
      }))
      .filter((item) => match(`${item.title} ${item.sub}`));
  }
  if (tab.value === 'gifted') {
    return materials.value
      .filter((material) => material.tags.includes('已送出'))
      .map((material) => ({
        id: material.id,
        title: material.title,
        sub: `已送出 · ${nameOf.value(material.personIds)}`,
      }))
      .filter((item) => match(item.title));
  }
  return wishItems.value.filter((item) => match(`${item.title} ${item.sub}`));
});

const icon = computed(() => (tab.value === 'wish' ? 'heart' : tab.value === 'gifted' ? 'gift' : 'box'));

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [materialList, peopleList] = await Promise.all([api.materials(), api.persons()]);
    materials.value = materialList;
    people.value = peopleList;
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <SubPage title="素材与心愿">
    <template #action>
      <button class="add-btn" @click="openSheet">添加</button>
    </template>

    <div class="pill-row tabs">
      <button class="pill-tab" :class="{ active: tab === 'saved' }" @click="tab = 'saved'">收藏素材</button>
      <button class="pill-tab" :class="{ active: tab === 'wish' }" @click="tab = 'wish'">人物心愿</button>
      <button class="pill-tab" :class="{ active: tab === 'gifted' }" @click="tab = 'gifted'">送礼记录</button>
    </div>

    <label class="search-box">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" />
        <path d="m16 16 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <input v-model="query" placeholder="搜索素材或人物" />
    </label>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="4" />

    <div v-else class="grid">
      <article
        v-for="(entry, index) in list"
        :key="entry.id"
        class="material-card"
        :class="{ highlight: tab !== 'saved' && index === 0 }"
      >
        <span class="material-icon">
          <svg v-if="icon === 'heart'" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
            />
          </svg>
          <svg v-else-if="icon === 'gift'" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M3 8h18v3H3zM12 8V5.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
        </span>
        <p class="material-title">{{ entry.title }}</p>
        <p class="material-sub">{{ entry.sub }}</p>
      </article>

      <div v-if="!list.length" class="empty-state">
        <p class="empty-title">这里还是空的</p>
        <p class="empty-sub">素材可以是一张图、一句话，或者一个想送的东西。</p>
      </div>
    </div>

    <transition name="fade">
      <div v-if="sheetOpen" class="mask" @click.self="sheetOpen = false">
        <div class="sheet">
          <header class="sheet-head">
            <div>
              <h3>收一条素材</h3>
              <p class="sheet-sub">先记下来，送不送以后再想。</p>
            </div>
            <button class="sheet-close" aria-label="关闭" @click="sheetOpen = false">×</button>
          </header>

          <label class="sheet-field">
            <span>素材</span>
            <input v-model="draftTitle" placeholder="比如：手工陶瓷杯" />
          </label>

          <label class="sheet-field">
            <span>标签</span>
            <input v-model="draftTags" placeholder="用逗号分隔，比如：手作、生日候选" />
          </label>

          <label class="sheet-field">
            <span>备注</span>
            <textarea v-model="draftNote" rows="2" placeholder="在哪看到的、为什么想送（可不填）" />
          </label>

          <div class="sheet-field">
            <span>关联人物</span>
            <div class="who-row">
              <button
                v-for="person in people.slice(0, 8)"
                :key="person.id"
                class="who-chip"
                :class="{ active: draftPeople.includes(person.id) }"
                @click="toggleDraftPerson(person.id)"
              >
                {{ person.name }}
              </button>
            </div>
          </div>

          <p v-if="error" class="error">{{ error }}</p>

          <div class="sheet-actions">
            <button class="btn btn-light" @click="sheetOpen = false">取消</button>
            <button class="btn btn-black" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存素材' }}</button>
          </div>
        </div>
      </div>
    </transition>

    <transition name="fade">
      <div v-if="feedback" class="toast">{{ feedback }}</div>
    </transition>
  </SubPage>
</template>

<style scoped>
.add-btn {
  font-size: 13px;
  font-weight: 500;
  color: var(--accent-ink);
  padding: 4px 6px;
}

.tabs {
  padding-bottom: 10px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 42px;
  padding: 0 14px;
  background: var(--surface);
  border-radius: 14px;
  color: var(--muted);
  box-shadow: var(--shadow-1);
  margin-bottom: 14px;
}

.search-box input {
  flex: 1;
  font-size: 13px;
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

.grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 9px;
}

.material-card {
  background: var(--surface);
  border-radius: 18px;
  padding: 14px;
  box-shadow: var(--shadow-1);
  min-height: 118px;
  display: flex;
  flex-direction: column;
}

.material-card.highlight {
  background: var(--accent-soft-2);
}

.material-icon {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  margin-bottom: 12px;
}

.material-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.4;
}

.material-sub {
  margin: 5px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.45;
}

.empty-state {
  grid-column: span 2;
}

/* 添加弹层 */
.mask {
  position: absolute;
  inset: 0;
  background: rgba(16, 16, 20, 0.34);
  display: flex;
  align-items: flex-end;
  z-index: 24;
}

.sheet {
  width: 100%;
  background: var(--surface);
  border-radius: 26px 26px 0 0;
  padding: 18px 18px calc(16px + env(safe-area-inset-bottom, 0px));
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.sheet-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.sheet-sub {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.sheet-close {
  font-size: 22px;
  color: var(--muted);
  line-height: 1;
}

.sheet-field {
  display: block;
  margin-top: 14px;
}

.sheet-field > span {
  display: block;
  font-size: 11.5px;
  color: var(--muted);
  margin-bottom: 6px;
}

.sheet-field input,
.sheet-field textarea {
  width: 100%;
  padding: 11px 12px;
  border-radius: 12px;
  background: var(--surface-2);
  font-size: 13px;
  color: var(--ink);
  resize: none;
}

.who-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.who-chip {
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--surface-2);
  font-size: 12px;
  color: var(--ink-2);
}

.who-chip.active {
  background: var(--ink);
  color: #fff;
}

.sheet-actions {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}

.sheet-actions .btn {
  flex: 1;
}

.toast {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 22px);
  transform: translateX(-50%);
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(20, 20, 22, 0.9);
  color: #fff;
  font-size: 12px;
  z-index: 30;
}
</style>
