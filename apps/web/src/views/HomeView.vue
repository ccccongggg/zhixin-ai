<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { HomeLayout, HomePayload, HomeScale, PlanItem, ScopeFilter } from '@zhixin/shared';
import ItemCard from '../components/ItemCard.vue';
import { api } from '../api/client';

/** PRD H03：首次默认框状事件卡；此后记住「线状/框状」偏好，但每次重新打开都从事件卡（日尺度）开始 */
const LAYOUT_KEY = 'zhixin.home.layout';

function storedLayout(): HomeLayout {
  try {
    const value = localStorage.getItem(LAYOUT_KEY);
    return value === 'line' || value === 'box' ? value : 'box';
  } catch {
    return 'box';
  }
}

const layout = ref<HomeLayout>(storedLayout());
const scale = ref<HomeScale>('day');
const filter = ref<ScopeFilter>('all');
const anchor = ref(localToday());
const payload = ref<HomePayload | null>(null);
const loading = ref(true);
const error = ref('');
const selected = ref<PlanItem | null>(null);
const acting = ref(false);

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parse(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

const anchorDate = computed(() => parse(anchor.value));

const anchorLabel = computed(() => {
  const date = anchorDate.value;
  if (anchor.value === payload.value?.today) return '今天';
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
});

const weekdayLabel = computed(() => {
  const index = (anchorDate.value.getDay() + 6) % 7;
  return `周${WEEKDAYS[index]}`;
});

const scaleOptions = computed<{ value: HomeScale; label: string }[]>(() =>
  layout.value === 'box'
    ? [
        { value: 'day', label: '事件' },
        { value: 'week', label: '周' },
        { value: 'month', label: '月' },
        { value: 'year', label: '年' },
      ]
    : [
        { value: 'day', label: '日' },
        { value: 'week', label: '周' },
        { value: 'month', label: '月' },
        { value: 'year', label: '年' },
      ],
);

/** 框状 · 周：7 天格子 */
const weekCells = computed(() => {
  const base = anchorDate.value;
  const monday = new Date(base);
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
    const group = payload.value?.groups.find((entry) => entry.key === key);
    return {
      key,
      day: date.getDate(),
      weekday: WEEKDAYS[index],
      count: group?.items.length ?? 0,
      hasAi: group?.items.some((item) => item.source === 'ai') ?? false,
      isToday: key === payload.value?.today,
    };
  });
});

/** 框状 · 月：日历网格 */
const monthCells = computed(() => {
  const date = anchorDate.value;
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const blanks = (first.getDay() + 6) % 7;
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const cells: { key: string; day: number | null; count: number; isToday: boolean; hasAi: boolean }[] = [];

  for (let index = 0; index < blanks; index += 1) {
    cells.push({ key: `blank-${index}`, day: null, count: 0, isToday: false, hasAi: false });
  }
  for (let day = 1; day <= days; day += 1) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const group = payload.value?.groups.find((entry) => entry.key === key);
    cells.push({
      key,
      day,
      count: group?.items.length ?? 0,
      isToday: key === payload.value?.today,
      hasAi: group?.items.some((item) => item.source === 'ai') ?? false,
    });
  }
  return cells;
});

/** 框状 · 年：12 个月 */
const yearCells = computed(() => {
  const year = anchorDate.value.getFullYear();
  return MONTHS.map((label, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    const group = payload.value?.groups.find((entry) => entry.key === key);
    return {
      key,
      label,
      count: group?.items.length ?? 0,
      isCurrent: payload.value?.today.startsWith(key) ?? false,
    };
  });
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    payload.value = await api.home({
      layout: layout.value,
      scale: scale.value,
      filter: filter.value,
      anchor: anchor.value,
    });
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
  window.addEventListener('zhixin:data-changed', reload);
});
onUnmounted(() => window.removeEventListener('zhixin:data-changed', reload));
watch([layout, scale, filter, anchor], load);
watch(layout, (value) => {
  try {
    localStorage.setItem(LAYOUT_KEY, value);
  } catch {
    // 隐私模式忽略
  }
});

/** 智能体新增或撤销变更后重取，保证首页与对话结果一致 */
function reload(): void {
  void load();
}

function goToday(): void {
  anchor.value = localToday();
}

function jumpTo(key: string): void {
  anchor.value = key;
  scale.value = 'day';
}

function shift(direction: number): void {
  const date = anchorDate.value;
  if (scale.value === 'day') date.setDate(date.getDate() + direction);
  else if (scale.value === 'week') date.setDate(date.getDate() + direction * 7);
  else if (scale.value === 'month') date.setMonth(date.getMonth() + direction);
  else date.setFullYear(date.getFullYear() + direction);
  anchor.value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

async function act(status: 'done' | 'ignored' | 'pending'): Promise<void> {
  if (!selected.value || acting.value) return;
  acting.value = true;
  try {
    await api.setItemStatus(selected.value.id, status);
    selected.value = null;
    await load();
  } catch {
    error.value = '操作失败，请稍后重试';
  } finally {
    acting.value = false;
  }
}
</script>

<template>
  <div class="page">
    <header class="head">
      <div>
        <p class="eyebrow">首页 · 关系时间</p>
        <h1 class="title">
          {{ anchorLabel }}
          <span class="head-weekday">{{ weekdayLabel }}</span>
        </h1>
      </div>
      <button class="today" @click="goToday">回到今天</button>
    </header>

    <div class="controls">
      <div class="seg">
        <button :class="{ active: layout === 'line' }" @click="layout = 'line'">线状</button>
        <button :class="{ active: layout === 'box' }" @click="layout = 'box'">框状</button>
      </div>
      <div class="seg">
        <button
          v-for="option in scaleOptions"
          :key="option.value"
          :class="{ active: scale === option.value }"
          @click="scale = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div class="controls second">
      <div class="seg">
        <button :class="{ active: filter === 'all' }" @click="filter = 'all'">全部</button>
        <button :class="{ active: filter === 'personal' }" @click="filter = 'personal'">个人</button>
        <button :class="{ active: filter === 'work' }" @click="filter = 'work'">工作</button>
      </div>
      <div class="pager">
        <button aria-label="上一段" @click="shift(-1)">‹</button>
        <button aria-label="下一段" @click="shift(1)">›</button>
      </div>
    </div>

    <div class="page-scroll">
      <p v-if="error" class="error">{{ error }}</p>

      <div v-if="loading" class="skeleton">正在整理这段时间…</div>

      <template v-else-if="payload">
        <!-- 框状：周 -->
        <section v-if="layout === 'box' && scale === 'week'" class="week-grid">
          <button
            v-for="cell in weekCells"
            :key="cell.key"
            class="day-cell card"
            :class="{ today: cell.isToday, active: cell.key === anchor }"
            @click="jumpTo(cell.key)"
          >
            <span class="day-week">周{{ cell.weekday }}</span>
            <span class="day-num">{{ cell.day }}</span>
            <span class="day-dots">
              <i v-for="index in Math.min(cell.count, 3)" :key="index" class="mini-dot" :class="{ ai: cell.hasAi }" />
            </span>
          </button>
        </section>

        <!-- 框状：月 -->
        <section v-else-if="layout === 'box' && scale === 'month'" class="month card">
          <div class="month-head">
            <span v-for="day in WEEKDAYS" :key="day" class="month-weekday">{{ day }}</span>
          </div>
          <div class="month-grid">
            <button
              v-for="cell in monthCells"
              :key="cell.key"
              class="month-cell"
              :class="{ blank: cell.day === null, today: cell.isToday, active: cell.key === anchor, has: cell.count > 0 }"
              :disabled="cell.day === null"
              @click="jumpTo(cell.key)"
            >
              <span v-if="cell.day" class="month-num">{{ cell.day }}</span>
              <span v-if="cell.count" class="month-count" :class="{ ai: cell.hasAi }">{{ cell.count }}</span>
            </button>
          </div>
        </section>

        <!-- 框状：年 -->
        <section v-else-if="layout === 'box' && scale === 'year'" class="year-grid">
          <button v-for="cell in yearCells" :key="cell.key" class="year-cell card" :class="{ current: cell.isCurrent }">
            <span class="year-label">{{ cell.label }} 月</span>
            <span class="year-count">{{ cell.count ? `${cell.count} 件` : '—' }}</span>
          </button>
        </section>

        <!-- 框状：事件卡 / 线状 -->
        <section v-else class="timeline" :class="{ boxed: layout === 'box' }">
          <div v-for="group in payload.groups" :key="group.key" class="group">
            <div class="group-head">
              <span class="group-dot" />
              <span class="group-label">{{ group.label }}</span>
              <span class="group-count">{{ group.items.length }} 件</span>
            </div>
            <div class="group-items">
              <ItemCard v-for="item in group.items" :key="item.id" :item="item" @open="selected = $event" />
            </div>
          </div>

          <div v-if="!payload.groups.some((group) => group.items.length)" class="empty card">
            <p class="empty-title">{{ scale === 'day' ? '这天没有安排' : '这段时间没有安排' }}</p>
            <p class="empty-sub">空着也没关系。想加一件事，点右下角的智能体说一句就行。</p>
          </div>
        </section>

        <p class="footnote">
          待办 {{ payload.counts.pending }} · 已完成 {{ payload.counts.done }} · AI 建议 {{ payload.counts.aiSuggestion }}
        </p>
      </template>
    </div>

    <transition name="fade">
      <div v-if="selected" class="detail-mask" @click.self="selected = null">
        <div class="detail">
          <header class="detail-head">
            <div>
              <p class="eyebrow">{{ selected.source === 'ai' ? 'AI 建议' : '事项' }}</p>
              <h3>{{ selected.title }}</h3>
            </div>
            <button class="detail-close" aria-label="关闭" @click="selected = null">×</button>
          </header>

          <div class="detail-rows">
            <div class="detail-row">
              <span>时间</span>
              <span>{{ selected.date }} {{ selected.allDay ? '全天' : (selected.time ?? '待安排') }}</span>
            </div>
            <div v-if="selected.personName" class="detail-row">
              <span>关联人物</span>
              <span>{{ selected.personName }}</span>
            </div>
            <div class="detail-row">
              <span>范围</span>
              <span>{{ selected.scope === 'work' ? '工作' : '个人' }}</span>
            </div>
            <div v-if="selected.reason" class="detail-reason">{{ selected.reason }}</div>
            <div v-if="selected.note" class="detail-reason">{{ selected.note }}</div>
          </div>

          <div class="detail-actions">
            <button class="btn btn-primary" :disabled="acting" @click="act('done')">标记完成</button>
            <button class="btn btn-ghost" :disabled="acting" @click="act('ignored')">忽略</button>
          </div>
          <p class="detail-tip">采纳与完成是两回事：忽略不等于完成，也不写完成记录。</p>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding: 2px 2px 12px;
}

.head-weekday {
  font-family: var(--font-sans);
  font-size: 12px;
  color: var(--muted);
  margin-left: 4px;
}

.today {
  flex: none;
  font-size: 11.5px;
  color: var(--accent-ink);
  padding: 5px 9px;
  border-radius: 999px;
  background: var(--accent-soft);
}

.controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
}

.controls.second {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.pager {
  display: flex;
  gap: 4px;
}

.pager button {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  font-size: 15px;
  line-height: 1;
}

.page-scroll {
  padding-top: 12px;
}

.skeleton {
  padding: 30px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.error {
  margin: 4px 2px 10px;
  font-size: 11.5px;
  color: #a8483a;
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 2px 7px;
}

.group-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  flex: none;
}

.group-label {
  font-size: 12px;
  color: var(--ink-2);
  letter-spacing: 0.02em;
}

.group-count {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--muted);
}

.group-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 2px;
}

.boxed .group-items {
  gap: 10px;
}

.empty {
  padding: 26px 20px;
  text-align: center;
}

.empty-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 15px;
}

.empty-sub {
  margin: 7px 0 0;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--muted);
}

.footnote {
  margin: 18px 0 0;
  text-align: center;
  font-size: 10.5px;
  color: #a99c8d;
}

/* 周 */
.week-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 5px;
}

.day-cell {
  padding: 9px 2px 7px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  border-radius: 12px;
  min-height: 76px;
}

.day-cell.today {
  border-color: var(--accent);
}

.day-cell.active {
  background: var(--accent-soft);
}

.day-week {
  font-size: 9.5px;
  color: var(--muted);
}

.day-num {
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--ink);
}

.day-dots {
  display: flex;
  gap: 2px;
  height: 6px;
}

.mini-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--c-classmate);
}

.mini-dot.ai {
  background: var(--c-friend);
}

/* 月 */
.month {
  padding: 12px 10px 10px;
}

.month-head {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  padding-bottom: 6px;
}

.month-weekday {
  text-align: center;
  font-size: 10px;
  color: var(--muted);
}

.month-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.month-cell {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-size: 12.5px;
  color: var(--ink-2);
}

.month-cell.has {
  background: var(--surface-2);
}

.month-cell.today {
  border: 1px solid var(--accent);
}

.month-cell.active {
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.month-cell.blank {
  visibility: hidden;
}

.month-count {
  position: absolute;
  right: 4px;
  bottom: 3px;
  font-size: 8px;
  color: var(--muted);
}

.month-count.ai {
  color: #8a6320;
}

/* 年 */
.year-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.year-cell {
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  align-items: flex-start;
}

.year-cell.current {
  border-color: var(--accent);
}

.year-label {
  font-size: 12.5px;
  color: var(--ink-2);
}

.year-count {
  font-size: 11px;
  color: var(--muted);
}

/* 详情 */
.detail-mask {
  position: absolute;
  inset: 0;
  background: rgba(35, 30, 26, 0.34);
  display: flex;
  align-items: flex-end;
  z-index: 22;
}

.detail {
  width: 100%;
  background: var(--bg);
  border-radius: 24px 24px 0 0;
  padding: 18px 18px calc(18px + env(safe-area-inset-bottom, 0px));
}

.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.detail-head h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 18px;
  line-height: 1.4;
}

.detail-close {
  font-size: 22px;
  color: var(--muted);
  line-height: 1;
}

.detail-rows {
  margin-top: 14px;
  border-top: 1px solid var(--line);
}

.detail-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  font-size: 12.5px;
  color: var(--ink-2);
  border-bottom: 1px solid var(--line);
}

.detail-row span:first-child {
  color: var(--muted);
}

.detail-reason {
  margin-top: 10px;
  padding: 9px 11px;
  background: var(--surface-2);
  border-radius: 10px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--ink-2);
}

.detail-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.detail-actions .btn {
  flex: 1;
}

.detail-tip {
  margin: 10px 0 0;
  font-size: 10px;
  color: #ad9f91;
  text-align: center;
}
</style>
