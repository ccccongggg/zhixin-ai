<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CIRCLES, CIRCLE_LABEL, type PersonDetail, type PlanItem } from '@zhixin/shared';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import { useAgentStore } from '../stores/agent';
import { itemTone } from '../utils/itemTone';

const route = useRoute();
const router = useRouter();
const agent = useAgentStore();

const person = ref<PersonDetail | null>(null);
const loading = ref(true);
const error = ref('');
const saving = ref(false);
const tab = ref<'overview' | 'timeline' | 'wish'>('overview');
const editing = ref(false);

const memories = computed(() =>
  [...(person.value?.memories ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);

const recentMemories = computed(() => memories.value.slice(0, 3));

const timeline = computed<PlanItem[]>(() =>
  [...(person.value?.items ?? [])].sort((a, b) =>
    `${a.date}${a.time ?? '99:99'}`.localeCompare(`${b.date}${b.time ?? '99:99'}`),
  ),
);

const subtitle = computed(() => {
  if (!person.value) return '';
  const head = CIRCLE_LABEL[person.value.primaryCircle];
  const tail = person.value.scope === 'work' ? person.value.company : person.value.tags[0];
  return tail ? `${head} · ${tail}` : head;
});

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
    editing.value = false;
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

function fmtDate(key: string): string {
  const [, month, day] = key.split('-').map(Number);
  return `${month}月${day}日`;
}

function memoryDate(iso: string): string {
  const [, month, day] = iso.split('-').map(Number);
  return `${month}月${day}日`;
}
</script>

<template>
  <div class="page person-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">人物档案</h1>
      <button v-if="person" class="appbar-action" @click="editing = !editing">
        {{ editing ? '完成' : '编辑' }}
      </button>
      <span v-else />
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <LoadingBlock v-if="loading" :rows="3" />

    <template v-else-if="person">
      <div class="page-scroll">
        <section class="hero">
          <span class="hero-avatar" :class="`t-${person.tone}`">{{ person.initial }}</span>
          <div class="hero-main">
            <h2 class="hero-name">{{ person.name }}</h2>
            <p class="hero-meta">{{ subtitle }}</p>
          </div>
          <button class="hero-star" :class="{ quiet: person.attention === 'quiet' }" :disabled="saving" @click="toggleAttention">
            {{ person.attention === 'quiet' ? '不主动提醒' : '特别关注' }}
          </button>
        </section>

        <div class="pill-row tabs">
          <button class="pill-tab" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">概览</button>
          <button class="pill-tab" :class="{ active: tab === 'timeline' }" @click="tab = 'timeline'">时间线</button>
          <button class="pill-tab" :class="{ active: tab === 'wish' }" @click="tab = 'wish'">心愿</button>
        </div>

        <section v-if="editing" class="block">
          <h3 class="block-title">主归属</h3>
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

        <!-- 概览 -->
        <template v-if="tab === 'overview'">
          <section v-if="person.preferences.length" class="block">
            <h3 class="block-title">她喜欢的东西</h3>
            <div class="tag-row">
              <span v-for="item in person.preferences" :key="item" class="soft-tag">{{ item }}</span>
            </div>
          </section>

          <section v-if="person.taboos.length" class="block">
            <h3 class="block-title">注意避开</h3>
            <div class="tag-row">
              <span v-for="item in person.taboos" :key="item" class="soft-tag taboo">{{ item }}</span>
            </div>
          </section>

          <section class="block">
            <div class="section-head">
              <h3 class="block-title">最近记忆</h3>
              <button class="more-link" @click="tab = 'timeline'">全部 {{ memories.length }} 条</button>
            </div>

            <div class="list-stack">
              <article v-for="memory in recentMemories" :key="memory.id" class="memory-row">
                <span class="row-icon">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M5 4.5h14v15H5z" fill="none" stroke="currentColor" stroke-width="1.6" />
                    <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                  </svg>
                </span>
                <span class="memory-body">
                  <span class="memory-text">{{ memory.content }}</span>
                  <span class="memory-sub">{{ memoryDate(memory.createdAt) }} · {{ memory.source }}对话</span>
                </span>
                <span v-if="!memory.confirmed" class="pending-dot" title="待确认" />
              </article>

              <p v-if="!recentMemories.length" class="empty-hint">
                还没有记忆。点下面的按钮聊一句，或直接说「{{ person.name }}喜欢…」。
              </p>
            </div>
          </section>

          <p v-if="person.summary" class="summary">{{ person.summary }}</p>
        </template>

        <!-- 时间线 -->
        <template v-else-if="tab === 'timeline'">
          <div v-if="timeline.length" class="timeline">
            <button
              v-for="entry in timeline"
              :key="entry.id"
              class="tl-row"
              @click="router.push(`/item/${entry.id}`)"
            >
              <span class="tl-date">{{ fmtDate(entry.date) }}</span>
              <span class="tl-body">
                <span class="tl-title">{{ entry.title }}</span>
                <span class="tl-sub">
                  {{ entry.allDay ? '全天' : (entry.time ?? '待安排') }}
                  · {{ entry.status === 'done' ? '已完成' : entry.source === 'ai' ? 'AI 建议' : '待办' }}
                </span>
              </span>
              <span class="tl-mark" :class="`tone-${itemTone(entry)}`" />
            </button>
          </div>
          <p v-else class="empty-hint">还没有和 {{ person.name }} 相关的事项。</p>
        </template>

        <!-- 心愿 -->
        <template v-else>
          <section v-if="person.materials.length" class="block">
            <h3 class="block-title">相关素材</h3>
            <div class="list-stack">
              <article v-for="material in person.materials" :key="material.id" class="memory-row">
                <span class="row-icon">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
                    <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                  </svg>
                </span>
                <span class="memory-body">
                  <span class="memory-text">{{ material.title }}</span>
                  <span class="memory-sub">{{ material.tags.join(' · ') || material.note || '素材' }}</span>
                </span>
              </article>
            </div>
          </section>

          <section v-if="person.preferences.length" class="block">
            <h3 class="block-title">可以送的方向</h3>
            <div class="tag-row">
              <span v-for="item in person.preferences" :key="item" class="soft-tag">{{ item }}</span>
            </div>
            <p class="block-hint">送礼前先确认她现在还需不需要，别把偏好当成任务。</p>
          </section>

          <p v-if="!person.materials.length && !person.preferences.length" class="empty-hint">
            还没有素材或心愿。聊到「她想要…」时，我会记在这里。
          </p>
        </template>
      </div>

      <div class="talk-bar">
        <button class="btn btn-black btn-block talk-btn" @click="chatWith">和智能体聊聊{{ person.name }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.person-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.person-page .page-scroll {
  padding-bottom: 26px;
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

/* 大卡 */
.hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  border-radius: 24px;
  background: var(--accent-soft-2);
  margin-top: 4px;
}

.hero-avatar {
  flex: none;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 600;
}

.t-rose { background: var(--c-family-soft); color: #8f4a3c; }
.t-warm { background: var(--c-friend-soft); color: #8a6320; }
.t-cool { background: var(--c-classmate-soft); color: #41586a; }
.t-mint { background: var(--c-hobby-soft); color: #3f6353; }
.t-sand { background: var(--c-life-soft); color: #6f6144; }
.t-ink { background: var(--c-unsorted-soft); color: #5b554e; }

.hero-main {
  flex: 1;
  min-width: 0;
}

.hero-name {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.hero-meta {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-star {
  flex: none;
  align-self: flex-start;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--accent-ink);
  padding: 4px 2px;
}

.hero-star.quiet {
  color: var(--muted);
}

/* tabs */
.tabs {
  padding: 14px 0 4px;
}

/* 区块 */
.block {
  padding-top: 18px;
}

.block-title {
  margin: 0 0 9px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.block-hint {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--muted-2);
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.section-head .block-title {
  margin-bottom: 9px;
}

.more-link {
  font-size: 11.5px;
  color: var(--accent-ink);
}

.soft-tag {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 12px;
}

.soft-tag.taboo {
  background: #fdeceb;
  color: #a4483c;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.circle-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.circle-option {
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow-1);
  font-size: 12px;
  color: var(--ink-2);
}

.circle-option.active {
  background: var(--btn);
  color: #fff;
  font-weight: 500;
}

/* 列表行 */
.list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.memory-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
}

.memory-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.memory-text {
  font-size: 13.5px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.memory-sub {
  font-size: 11px;
  color: var(--muted);
}

.pending-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d9a05b;
}

.summary {
  margin: 18px 2px 0;
  font-size: 12px;
  line-height: 1.75;
  color: var(--muted);
}

.empty-hint {
  margin: 4px 2px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--muted);
}

/* 时间线 */
.timeline {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
}

.tl-row {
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

.tl-date {
  flex: none;
  width: 52px;
  font-size: 11.5px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.tl-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tl-title {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tl-sub {
  font-size: 11px;
  color: var(--muted);
}

.tl-mark {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--c-neutral);
}

.tl-mark.tone-birthday { background: var(--c-birthday); }
.tl-mark.tone-care { background: var(--c-care); }
.tl-mark.tone-work { background: var(--c-work); }

.talk-bar {
  position: relative;
  z-index: 2;
  flex: none;
  margin-top: -30px;
  padding: 30px 18px 0;
  background: linear-gradient(to bottom, rgba(246, 246, 247, 0) 0%, var(--bg) 38%);
}

.talk-btn {
  margin-top: 8px;
}
</style>
