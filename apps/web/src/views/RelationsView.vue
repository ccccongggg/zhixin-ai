<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { CircleBucket, Person, RelationsPayload } from '@zhixin/shared';
import { api } from '../api/client';

const router = useRouter();
const mode = ref<'personal' | 'work'>('personal');
const payload = ref<RelationsPayload | null>(null);
const loading = ref(true);
const error = ref('');
const keyword = ref('');
const zoom = ref(1);
const offset = ref({ x: 0, y: 0 });

let dragging = false;
let startPoint = { x: 0, y: 0 };
let startOffset = { x: 0, y: 0 };

const circles = computed<CircleBucket[]>(() => payload.value?.circles ?? []);

const workFilter = ref<'all' | 'client' | 'peer' | 'partner'>('all');

const workFilters: { value: 'all' | 'client' | 'peer' | 'partner'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'client', label: '客户' },
  { value: 'peer', label: '同事' },
  { value: 'partner', label: '合作伙伴' },
];

const filteredWork = computed<Person[]>(() => {
  if (workFilter.value === 'all') return workList.value;
  const map = { client: '客户', peer: '同事', partner: '合作伙伴' } as const;
  const tag = map[workFilter.value];
  return workList.value.filter((person) => person.tags.includes(tag));
});

const workList = computed<Person[]>(() => {
  const list = payload.value?.work ?? [];
  const key = keyword.value.trim();
  if (!key) return list;
  return list.filter((person) =>
    [person.name, ...person.aliases, person.company ?? '', person.title ?? '', ...person.tags]
      .join(' ')
      .includes(key),
  );
});

onMounted(async () => {
  await refresh();
  window.addEventListener('zhixin:data-changed', refresh);
});
onUnmounted(() => window.removeEventListener('zhixin:data-changed', refresh));

async function refresh(): Promise<void> {
  try {
    payload.value = await api.relations();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '关系数据加载失败';
  } finally {
    loading.value = false;
  }
}

function openPerson(id: string): void {
  void router.push(`/person/${id}`);
}

function zoomBy(delta: number): void {
  zoom.value = Math.min(1.7, Math.max(0.85, Number((zoom.value + delta).toFixed(2))));
}

function resetView(): void {
  zoom.value = 1;
  offset.value = { x: 0, y: 0 };
}

function onWheel(event: WheelEvent): void {
  event.preventDefault();
  zoomBy(event.deltaY > 0 ? -0.08 : 0.08);
}

function onPointerDown(event: PointerEvent): void {
  if (zoom.value <= 1) return;
  dragging = true;
  startPoint = { x: event.clientX, y: event.clientY };
  startOffset = { ...offset.value };
  (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return;
  offset.value = {
    x: startOffset.x + (event.clientX - startPoint.x),
    y: startOffset.y + (event.clientY - startPoint.y),
  };
}

function onPointerUp(): void {
  dragging = false;
}

function visible(persons: Person[]): Person[] {
  return persons.slice(0, 4);
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="big-title">关系</h1>
        <p class="date-line">
          {{ mode === 'personal' ? `个人联系人 · ${payload?.counts.personal ?? 0} 人` : `工作通讯录 · ${payload?.counts.work ?? 0} 人` }}
        </p>
      </div>
      <button class="icon-btn" aria-label="搜索" @click="router.push('/search')">
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
          <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="m16 16 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
    </header>

    <div class="pill-row mode-row">
      <button class="pill-tab" :class="{ active: mode === 'personal' }" @click="mode = 'personal'">个人地图</button>
      <button class="pill-tab" :class="{ active: mode === 'work' }" @click="mode = 'work'">工作卡片</button>
      <div v-if="mode === 'personal'" class="viewport-tools">
        <button aria-label="缩小" @click="zoomBy(-0.1)">−</button>
        <button aria-label="放大" @click="zoomBy(0.1)">＋</button>
        <button class="reset" @click="resetView">全览</button>
      </div>
    </div>

    <div class="page-scroll">
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="loading" class="loading">正在展开生活圈…</p>

      <template v-else-if="payload">
        <div
          v-if="mode === 'personal'"
          class="map-viewport"
          @wheel="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointerleave="onPointerUp"
        >
          <div
            class="map-canvas"
            :style="{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }"
          >
            <svg class="roads" viewBox="0 0 360 520" preserveAspectRatio="none" aria-hidden="true">
              <path d="M10 175 H350" />
              <path d="M10 350 H350" />
              <path d="M180 8 V512" />
            </svg>

            <div class="zones">
              <section
                v-for="circle in circles"
                :key="circle.key"
                class="zone"
                :class="[`tone-${circle.tone}`, { empty: !circle.persons.length }]"
              >
                <header class="zone-head">
                  <span class="zone-name">{{ circle.name }}</span>
                  <span class="zone-count">{{ circle.persons.length }}</span>
                </header>

                <div class="zone-people">
                  <button
                    v-for="person in visible(circle.persons)"
                    :key="person.id"
                    class="person-chip"
                    @click="openPerson(person.id)"
                  >
                    <span class="avatar" :class="`avatar-${person.tone}`">{{ person.initial }}</span>
                    <span class="person-text">
                      <span class="person-name">{{ person.name }}</span>
                      <span class="person-tag">{{ person.tags[0] ?? circle.name }}</span>
                    </span>
                    <i v-if="person.attention === 'quiet'" class="quiet" title="不主动提醒">·</i>
                  </button>

                  <button
                    v-if="circle.persons.length > 4"
                    class="more"
                    @click="void 0"
                  >
                    +{{ circle.persons.length - 4 }}
                  </button>

                  <p v-if="!circle.persons.length" class="zone-empty">暂无</p>
                </div>
              </section>
            </div>
          </div>
        </div>

        <p v-if="mode === 'personal'" class="map-note">
          单指拖动、双指缩放；桌面可用 ＋ / −。点人物进入档案，档案里能改主归属。
        </p>

        <template v-else>
          <div class="search-box">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="m16 16 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            <input v-model="keyword" type="search" placeholder="搜索姓名、昵称或公司" />
          </div>

          <div class="work-filter">
            <div class="pill-row">
              <button
                v-for="entry in workFilters"
                :key="entry.value"
                class="pill-tab"
                :class="{ active: workFilter === entry.value }"
                @click="workFilter = entry.value"
              >
                {{ entry.label }}
              </button>
            </div>
            <span class="work-count">{{ filteredWork.length }} 人</span>
          </div>

          <div class="work-grid">
            <button v-for="person in filteredWork" :key="person.id" class="dir-card" @click="openPerson(person.id)">
              <span class="dir-avatar" :class="`avatar-${person.tone}`">{{ person.initial }}</span>
              <span class="dir-name">{{ person.name }}</span>
            </button>

            <p v-if="!filteredWork.length" class="empty">没有匹配的工作关系</p>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 2px 2px 12px;
}

.switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.viewport-tools {
  display: flex;
  gap: 4px;
}

.viewport-tools button {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-2);
  font-size: 14px;
  line-height: 1;
}

.viewport-tools .reset {
  width: auto;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11px;
  color: var(--muted);
}

.page-scroll {
  padding-top: 12px;
}

.error {
  margin: 4px 2px 10px;
  font-size: 11.5px;
  color: #a8483a;
}

.loading {
  margin: 30px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

/* ---------- 抽象地图 ---------- */
.map-viewport {
  height: 470px;
  overflow: hidden;
  border-radius: 24px;
  background:
    radial-gradient(120% 90% at 20% 0%, #fdf8f0 0%, transparent 60%),
    linear-gradient(160deg, #f8f3ea, #eff2ec);
  border: 1px solid var(--line);
  position: relative;
  touch-action: none;
  cursor: grab;
}

.map-canvas {
  position: absolute;
  inset: 0;
  transform-origin: center;
  transition: transform 0.12s ease-out;
}

.roads {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.roads path {
  stroke: rgba(168, 148, 114, 0.28);
  stroke-width: 6;
  stroke-dasharray: 2 10;
  stroke-linecap: round;
  fill: none;
}

.zones {
  position: relative;
  height: 100%;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: repeat(3, 1fr);
  gap: 10px;
  padding: 12px;
}

.zone {
  border-radius: 16px;
  padding: 10px 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  border: 1px solid transparent;
  min-height: 0;
  overflow: hidden;
}

.zone.tone-rose {
  background: var(--c-family-soft);
  border-color: #ebc9c1;
}
.zone.tone-warm {
  background: var(--c-friend-soft);
  border-color: #ecd7b9;
}
.zone.tone-cool {
  background: var(--c-classmate-soft);
  border-color: #cfdde8;
}
.zone.tone-mint {
  background: var(--c-hobby-soft);
  border-color: #cfe2d8;
}
.zone.tone-sand {
  background: var(--c-life-soft);
  border-color: #e4d9c2;
}
.zone.tone-ink {
  background: var(--c-unsorted-soft);
  border-color: #dcd7cf;
}

.zone.empty {
  opacity: 0.62;
}

.zone-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
}

.zone-name {
  font-size: 11.5px;
  color: var(--ink-2);
  letter-spacing: 0.02em;
}

.zone-count {
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.zone-people {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
}

.person-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px 5px 5px;
  border-radius: 11px;
  background: rgba(255, 253, 250, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.7);
  text-align: left;
  transition: background 0.15s ease;
}

.person-chip:hover {
  background: var(--surface);
}

.person-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.person-tag {
  font-size: 9px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-family: var(--font-serif);
  font-size: 10.5px;
  flex: none;
  color: #fffdf8;
}

.avatar-rose { background: var(--c-family); }
.avatar-warm { background: var(--c-friend); }
.avatar-cool { background: var(--c-classmate); }
.avatar-mint { background: var(--c-hobby); }
.avatar-sand { background: var(--c-life); }
.avatar-ink { background: var(--c-unsorted); }

.person-name {
  font-size: 11px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quiet {
  margin-left: auto;
  color: var(--muted);
  font-style: normal;
  font-size: 14px;
  line-height: 1;
}

.more {
  align-self: flex-start;
  font-size: 10px;
  color: var(--muted);
  padding: 2px 6px;
}

.zone-empty {
  margin: 0;
  font-size: 10px;
  color: #b3a795;
}

.map-note {
  margin: 10px 4px 0;
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--muted);
}

/* ---------- 工作 ---------- */
.search {
  margin-bottom: 10px;
}

.search input {
  width: 100%;
  height: 38px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  padding: 0 12px;
  font-size: 12.5px;
  outline: none;
}

.search input:focus {
  border-color: var(--accent);
}

.work-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
}

.work-card {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}

.work-head {
  display: flex;
  align-items: center;
  gap: 7px;
}

.work-name {
  font-size: 13px;
  font-weight: 600;
}

.work-role {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--muted);
}

.work-next {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--accent-ink);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.work-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: auto;
}

.empty {
  grid-column: 1 / -1;
  padding: 24px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
}

/* ---------- D 版补充：白底、浅蓝地图、三列通讯录 ---------- */
.mode-row {
  padding-bottom: 12px;
  align-items: center;
}

.mode-row .viewport-tools {
  margin-left: auto;
}

.map-viewport {
  height: 460px;
  border: none;
  border-radius: 26px;
  background: linear-gradient(165deg, #eef1f9 0%, #f7f8fc 55%, #eef2f8 100%);
  box-shadow: var(--shadow-1);
}

.roads path {
  stroke: rgba(96, 116, 168, 0.22);
  stroke-width: 5;
}

.zone {
  border: none;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(6px);
}

.zone.tone-rose { background: rgba(246, 225, 220, 0.72); }
.zone.tone-warm { background: rgba(247, 234, 216, 0.72); }
.zone.tone-cool { background: rgba(228, 236, 242, 0.78); }
.zone.tone-mint { background: rgba(227, 239, 232, 0.74); }
.zone.tone-sand { background: rgba(240, 233, 218, 0.72); }
.zone.tone-ink { background: rgba(236, 232, 226, 0.72); }

.search-box {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 44px;
  padding: 0 14px;
  background: var(--surface-2);
  border-radius: 14px;
  color: var(--muted);
}

.search-box input {
  flex: 1;
  font-size: 13.5px;
  color: var(--ink);
  background: transparent;
  border: none;
}

.work-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 0 12px;
}

.work-count {
  flex: none;
  font-size: 11.5px;
  color: var(--muted);
}

.work-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.dir-card {
  background: var(--surface);
  border-radius: 18px;
  padding: 14px 6px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  box-shadow: var(--shadow-1);
  transition: transform 0.14s ease;
}

.dir-card:active {
  transform: scale(0.98);
}

.dir-avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 15px;
  font-weight: 600;
}

.dir-avatar.avatar-rose { background: var(--c-family-soft); color: #8f4a3c; }
.dir-avatar.avatar-warm { background: var(--c-friend-soft); color: #8a6320; }
.dir-avatar.avatar-cool { background: var(--c-classmate-soft); color: #41586a; }
.dir-avatar.avatar-mint { background: var(--c-hobby-soft); color: #3f6353; }
.dir-avatar.avatar-sand { background: var(--c-life-soft); color: #6f6144; }
.dir-avatar.avatar-ink { background: var(--c-unsorted-soft); color: #5b554e; }

.dir-name {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ink);
}

.work-grid .empty {
  grid-column: span 3;
}
</style>
