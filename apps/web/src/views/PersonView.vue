<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CIRCLES, CIRCLE_LABEL, type PersonDetail } from '@zhixin/shared';
import { api } from '../api/client';
import { useAgentStore } from '../stores/agent';

const route = useRoute();
const router = useRouter();
const agent = useAgentStore();

const person = ref<PersonDetail | null>(null);
const loading = ref(true);
const error = ref('');
const saving = ref(false);

const memories = computed(() =>
  [...(person.value?.memories ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);

const upcoming = computed(() =>
  (person.value?.items ?? []).filter((item) => item.status === 'pending').slice(0, 4),
);

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    person.value = await api.person(String(route.params.id));
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '档案加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
  window.addEventListener('zhixin:data-changed', onDataChanged);
});
onUnmounted(() => window.removeEventListener('zhixin:data-changed', onDataChanged));
watch(() => route.params.id, load);

/** 智能体为这个人新增或撤销记录后，档案即时刷新 */
function onDataChanged(): void {
  void load();
}

async function toggleAttention(): Promise<void> {
  if (!person.value || saving.value) return;
  saving.value = true;
  try {
    const next = person.value.attention === 'quiet' ? 'normal' : 'quiet';
    const updated = await api.patchPerson(person.value.id, { attention: next });
    person.value = { ...person.value, attention: updated.attention };
  } catch {
    error.value = '修改关注程度失败';
  } finally {
    saving.value = false;
  }
}

async function moveCircle(key: (typeof CIRCLES)[number]['key']): Promise<void> {
  if (!person.value || saving.value || person.value.primaryCircle === key) return;
  saving.value = true;
  try {
    const updated = await api.patchPerson(person.value.id, { primaryCircle: key });
    person.value = { ...person.value, primaryCircle: updated.primaryCircle, circles: updated.circles };
  } catch {
    error.value = '调整主归属失败';
  } finally {
    saving.value = false;
  }
}

function chatWith(): void {
  if (!person.value) return;
  void agent.openSheet({ personId: person.value.id, personName: person.value.name });
}
</script>

<template>
  <div class="page person-page">
    <header class="nav">
      <button class="back" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="m14 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
      </button>
      <span class="nav-title">人物档案</span>
      <span class="nav-pad" />
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="loading" class="loading">正在打开档案…</p>

    <div v-else-if="person" class="page-scroll">
      <section class="hero card">
        <div class="hero-top">
          <span class="avatar" :class="`avatar-${person.tone}`">{{ person.initial }}</span>
          <div class="hero-main">
            <h1 class="hero-name">{{ person.name }}</h1>
            <p class="hero-meta">
              {{ CIRCLE_LABEL[person.primaryCircle] }}
              <span class="meta-dot">·</span>
              {{ person.scope === 'work' ? '工作' : '个人' }}
              <span v-if="person.company" class="meta-dot">·</span>
              {{ person.company }}{{ person.title ? ` ${person.title}` : '' }}
            </p>
          </div>
          <button class="attention" :class="{ quiet: person.attention === 'quiet' }" :disabled="saving" @click="toggleAttention">
            {{ person.attention === 'quiet' ? '不主动提醒' : '正常提醒' }}
          </button>
        </div>

        <div class="tags">
          <span v-for="tag in person.tags" :key="tag" class="chip">{{ tag }}</span>
          <span v-for="circle in person.circles" :key="circle" class="chip quiet-chip">
            {{ CIRCLE_LABEL[circle] }}
          </span>
        </div>

        <p class="summary">{{ person.summary }}</p>

        <div v-if="person.nextAction" class="next-action">
          <span class="next-label">下一步</span>
          <span>{{ person.nextAction }}</span>
        </div>

        <button class="btn btn-primary hero-cta" @click="chatWith">与智能体聊 {{ person.name }}</button>
      </section>

      <section class="block">
        <h2 class="block-title">主归属</h2>
        <p class="block-hint">只改变导航位置，不改变真实关系；改归属不会丢记忆。</p>
        <div class="circle-picker">
          <button
            v-for="circle in CIRCLES"
            :key="circle.key"
            class="circle-option"
            :class="{ active: person.primaryCircle === circle.key }"
            :disabled="saving"
            @click="moveCircle(circle.key)"
          >
            {{ circle.name }}
          </button>
        </div>
      </section>

      <section v-if="person.preferences.length || person.taboos.length" class="block">
        <h2 class="block-title">偏好与禁忌</h2>
        <div class="pref-grid">
          <div v-if="person.preferences.length" class="pref card">
            <p class="pref-label">偏好</p>
            <ul>
              <li v-for="item in person.preferences" :key="item">{{ item }}</li>
            </ul>
          </div>
          <div v-if="person.taboos.length" class="pref card taboo">
            <p class="pref-label">禁忌</p>
            <ul>
              <li v-for="item in person.taboos" :key="item">{{ item }}</li>
            </ul>
          </div>
        </div>
      </section>

      <section v-if="upcoming.length" class="block">
        <h2 class="block-title">接下来</h2>
        <div class="item-list">
          <div v-for="item in upcoming" :key="item.id" class="mini-item">
            <span class="mini-date">{{ item.date.slice(5) }}</span>
            <span class="mini-title">{{ item.title }}</span>
            <span class="mini-source" :class="{ ai: item.source === 'ai' }">
              {{ item.source === 'ai' ? '建议' : item.source === 'promise' ? '承诺' : '待办' }}
            </span>
          </div>
        </div>
      </section>

      <section class="block">
        <h2 class="block-title">记忆时间线</h2>
        <div v-if="memories.length" class="timeline">
          <div v-for="memory in memories" :key="memory.id" class="memory">
            <span class="memory-dot" :class="{ pending: !memory.confirmed }" />
            <div class="memory-body">
              <p class="memory-text">{{ memory.content }}</p>
              <p class="memory-meta">
                {{ memory.source }} · {{ memory.createdAt.slice(0, 10) }}
                <span v-if="!memory.confirmed" class="memory-pending">待确认</span>
              </p>
            </div>
          </div>
        </div>
        <p v-else class="empty-text">还没有记忆。点上面的按钮聊一句，或直接说「{{ person.name }}喜欢…」。</p>
      </section>

      <section v-if="person.materials.length" class="block">
        <h2 class="block-title">相关素材</h2>
        <div class="materials">
          <span v-for="material in person.materials" :key="material.id" class="material">
            {{ material.title }}
          </span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.person-page {
  padding-top: 12px;
}

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 2px 12px;
}

.back {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--ink-2);
  background: var(--surface);
  border: 1px solid var(--line);
}

.nav-title {
  font-size: 12px;
  color: var(--muted);
  letter-spacing: 0.06em;
}

.nav-pad {
  width: 30px;
}

.error {
  margin: 6px 2px;
  font-size: 11.5px;
  color: #a8483a;
}

.loading {
  margin: 40px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.hero {
  padding: 16px;
}

.hero-top {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}

.avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-family: var(--font-serif);
  font-size: 19px;
  color: #fffdf8;
  flex: none;
}

.avatar-rose { background: var(--c-family); }
.avatar-warm { background: var(--c-friend); }
.avatar-cool { background: var(--c-classmate); }
.avatar-mint { background: var(--c-hobby); }
.avatar-sand { background: var(--c-life); }
.avatar-ink { background: var(--c-unsorted); }

.hero-main {
  flex: 1;
  min-width: 0;
}

.hero-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 22px;
  line-height: 1.3;
}

.hero-meta {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.5;
}

.meta-dot {
  margin: 0 3px;
}

.attention {
  flex: none;
  font-size: 10px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.attention.quiet {
  background: var(--surface-2);
  color: var(--muted);
  border: 1px solid var(--line);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 12px;
}

.quiet-chip {
  background: transparent;
  color: var(--muted);
  border-style: dashed;
}

.summary {
  margin: 12px 0 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--ink-2);
}

.next-action {
  margin-top: 12px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--surface-2);
  display: flex;
  gap: 8px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--ink-2);
}

.next-label {
  flex: none;
  color: var(--accent-ink);
}

.hero-cta {
  width: 100%;
  margin-top: 14px;
  height: 40px;
}

.block {
  margin-top: 20px;
}

.block-title {
  margin: 0 2px 4px;
  font-family: var(--font-serif);
  font-size: 14.5px;
  font-weight: 600;
}

.block-hint {
  margin: 0 2px 10px;
  font-size: 10.5px;
  color: var(--muted);
  line-height: 1.6;
}

.circle-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.circle-option {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 11px;
  color: var(--ink-2);
}

.circle-option.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent-ink);
}

.pref-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

.pref {
  padding: 12px 14px;
}

.pref-label {
  margin: 0 0 6px;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--muted);
}

.pref ul {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pref li {
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-2);
}

.pref.taboo {
  background: #fdf3ef;
  border-color: #efd5c9;
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mini-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
}

.mini-date {
  flex: none;
  font-size: 10.5px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.mini-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mini-source {
  flex: none;
  font-size: 9.5px;
  color: var(--muted);
}

.mini-source.ai {
  color: #8a6320;
}

.timeline {
  border-left: 1px solid var(--line-strong);
  margin-left: 5px;
  padding-left: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.memory {
  position: relative;
}

.memory-dot {
  position: absolute;
  left: -18.5px;
  top: 5px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--c-hobby);
  border: 2px solid var(--bg);
}

.memory-dot.pending {
  background: var(--c-friend);
}

.memory-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--ink);
}

.memory-meta {
  margin: 3px 0 0;
  font-size: 10px;
  color: var(--muted);
}

.memory-pending {
  margin-left: 6px;
  color: #8a6320;
}

.materials {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.material {
  padding: 6px 10px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 11px;
  color: var(--ink-2);
}

.empty-text {
  margin: 4px 2px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--muted);
}
</style>
