<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  CARD_TONE_META,
  type CardTone,
  type HomeLayout,
  type HomePayload,
  type HomeScale,
  type PlanItem,
  type ScopeFilter,
} from '@zhixin/shared';
import ItemCard from '../components/ItemCard.vue';
import LoadingBlock from '../components/LoadingBlock.vue';
import { api } from '../api/client';
import { itemTone } from '../utils/itemTone';

/** PRD H03：首次默认框状事件卡；此后记住「线状/框状」偏好，但每次重新打开都从事件卡（日尺度）开始 */
const LAYOUT_KEY = 'zhixin.home.layout';

const router = useRouter();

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
const pending = ref<PlanItem[]>([]);
const backlogCount = ref(0);
const loading = ref(true);
const error = ref('');
const cardIndex = ref(0);

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAY_FULL = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parse(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

function keyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function fmtMD(key: string): string {
  const date = parse(key);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

/* ---------------- 头部 ---------------- */

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了，阿晨';
  if (hour < 11) return '早上好，阿晨';
  if (hour < 14) return '中午好，阿晨';
  if (hour < 18) return '下午好，阿晨';
  return '晚上好，阿晨';
});

const dateLabel = computed(() => {
  const date = parse(anchor.value);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_FULL[(date.getDay() + 6) % 7]}`;
});

const anchorDate = computed(() => parse(anchor.value));

const weekdayLabel = computed(() => WEEKDAY_FULL[(anchorDate.value.getDay() + 6) % 7]);

const filterLabel = computed(() =>
  filter.value === 'all' ? '全部' : filter.value === 'personal' ? '个人' : '工作',
);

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

/* ---------------- 重点卡（P01–P03） ---------------- */

const toneMeta = CARD_TONE_META;

const highlightCards = computed(() => {
  const list = pending.value.filter((item) => item.personId && !item.undated);
  const today = payload.value?.today ?? localToday();
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.filter((item) => item.date >= today);
  const pool = upcoming.length ? upcoming : sorted;

  const picked: PlanItem[] = [];
  for (const tone of ['birthday', 'care', 'work'] as CardTone[]) {
    const found = pool.find((item) => itemTone(item) === tone && !picked.includes(item));
    if (found) picked.push(found);
  }
  for (const item of pool) {
    if (picked.length >= 3) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, 3);
});

function cardMeta(card: PlanItem) {
  return toneMeta[itemTone(card)];
}

function cardCaption(card: PlanItem): string {
  const parts = [fmtMD(card.date)];
  if (card.personName) parts.push(card.personName);
  if (card.allDay && card.date === payload.value?.today) parts.push('全天');
  return parts.join(' · ');
}

function cardSub(card: PlanItem): string {
  return card.reason ?? card.note ?? '点开看看这次要做什么';
}

function onTrackScroll(event: Event): void {
  const el = event.target as HTMLElement;
  const width = el.clientWidth || 1;
  cardIndex.value = Math.min(highlightCards.value.length - 1, Math.round(el.scrollLeft / width));
}

/* ---------------- 周 / 月 / 年 ---------------- */

const weekCells = computed(() => {
  const base = anchorDate.value;
  const monday = new Date(base);
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = keyOf(date);
    const group = payload.value?.groups.find((entry) => entry.key === key);
    return {
      key,
      day: date.getDate(),
      weekday: WEEKDAYS[index],
      count: group?.items.length ?? 0,
      isToday: key === payload.value?.today,
    };
  });
});

const weekTitle = computed(() => {
  const first = weekCells.value[0];
  const last = weekCells.value[6];
  if (!first || !last) return '';
  const start = parse(first.key);
  const end = parse(last.key);
  return `${start.getMonth() + 1}月${start.getDate()}日—${end.getMonth() + 1}月${end.getDate()}日`;
});

const monthCells = computed(() => {
  const date = anchorDate.value;
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const blanks = (first.getDay() + 6) % 7;
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const cells: { key: string; day: number | null; count: number; isToday: boolean }[] = [];

  for (let index = 0; index < blanks; index += 1) {
    cells.push({ key: `blank-${index}`, day: null, count: 0, isToday: false });
  }
  for (let day = 1; day <= days; day += 1) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const group = payload.value?.groups.find((entry) => entry.key === key);
    cells.push({
      key,
      day,
      count: group?.items.filter((item) => item.status === 'pending').length ?? 0,
      isToday: key === payload.value?.today,
    });
  }
  return cells;
});

const monthTitle = computed(() => {
  const date = anchorDate.value;
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
});

const yearTitle = computed(() => `${anchorDate.value.getFullYear()}年`);

const yearMonths = computed(() => {
  const year = anchorDate.value.getFullYear();
  return Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    const group = payload.value?.groups.find((entry) => entry.key === key);
    return {
      key,
      label: index + 1,
      count: group?.items.filter((item) => item.status === 'pending').length ?? 0,
      isCurrent: payload.value?.today.startsWith(key) ?? false,
    };
  });
});

/* ---------------- 线状 ---------------- */

const lineGroups = computed(() => (payload.value?.groups ?? []).filter((group) => group.items.length));
const lineCount = computed(() => lineGroups.value.reduce((sum, group) => sum + group.items.length, 0));

const rangeLabel = computed(() => {
  if (scale.value === 'day') return dateLabel.value;
  if (scale.value === 'week') return weekTitle.value.replace('—', ' — ');
  if (scale.value === 'month') return monthTitle.value;
  return yearTitle.value;
});

/* ---------------- 当前选中日的事项 ---------------- */

const dayItems = computed(() => {
  const group = payload.value?.groups.find((entry) => entry.key === anchor.value);
  return group?.items ?? [];
});

/* ---------------- 数据 ---------------- */

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const [home, allPending, backlog] = await Promise.all([
      api.home({ layout: layout.value, scale: scale.value, filter: filter.value, anchor: anchor.value }),
      api.items({ filter: filter.value, status: 'pending' }),
      api.backlog(),
    ]);
    payload.value = home;
    pending.value = allPending;
    backlogCount.value = backlog.items.length;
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

watch([layout, scale, filter, anchor], () => {
  cardIndex.value = 0;
  void load();
});

watch(layout, (value) => {
  try {
    localStorage.setItem(LAYOUT_KEY, value);
  } catch {
    // 隐私模式忽略
  }
});

function reload(): void {
  void load();
}

function go(path: string): void {
  void router.push(path);
}

function cycleFilter(): void {
  filter.value = filter.value === 'all' ? 'personal' : filter.value === 'personal' ? 'work' : 'all';
}

function goToday(): void {
  anchor.value = localToday();
  scale.value = 'day';
}

function selectDay(key: string): void {
  anchor.value = key;
}

function jumpMonth(key: string): void {
  anchor.value = `${key}-01`;
  scale.value = 'month';
}

function shift(direction: number): void {
  const date = anchorDate.value;
  if (scale.value === 'day') date.setDate(date.getDate() + direction);
  else if (scale.value === 'week') date.setDate(date.getDate() + direction * 7);
  else if (scale.value === 'month') date.setMonth(date.getMonth() + direction);
  else date.setFullYear(date.getFullYear() + direction);
  anchor.value = keyOf(date);
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="big-title">{{ greeting }}</h1>
        <p class="date-line">
          {{ dateLabel }}
          <button class="today-link" @click="goToday">回到今天</button>
        </p>
      </div>
      <button class="icon-btn" aria-label="搜索" @click="go('/search')">
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
          <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="m16 16 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
    </header>

    <div class="pill-row">
      <button class="pill-tab" :class="{ active: layout === 'box' }" @click="layout = 'box'">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M8 3.5v3M16 3.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        框状日历
      </button>
      <button class="pill-tab" :class="{ active: layout === 'line' }" @click="layout = 'line'">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M6 5h13M6 12h13M6 19h13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          <circle cx="3.6" cy="5" r="1.3" fill="currentColor" />
          <circle cx="3.6" cy="12" r="1.3" fill="currentColor" />
          <circle cx="3.6" cy="19" r="1.3" fill="currentColor" />
        </svg>
        线状时间轴
      </button>
      <button class="pill-tab scope" @click="cycleFilter">{{ filterLabel }}</button>
    </div>

    <div class="toolbar">
      <div class="scale-tabs">
        <button
          v-for="option in scaleOptions"
          :key="option.value"
          class="scale-tab"
          :class="{ active: scale === option.value }"
          @click="scale = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <div v-if="scale !== 'day'" class="pager">
        <button class="pager-btn" aria-label="上一段" @click="shift(-1)">‹</button>
        <button class="pager-btn" aria-label="下一段" @click="shift(1)">›</button>
      </div>
    </div>

    <div class="page-scroll">
      <p v-if="error" class="error">{{ error }}</p>
      <LoadingBlock v-if="loading" :rows="3" />

      <template v-else-if="payload">
        <!-- ========== 框状 · 事件（H01） ========== -->
        <template v-if="layout === 'box' && scale === 'day'">
          <section v-if="highlightCards.length" class="highlight">
            <div class="h-track" @scroll.passive="onTrackScroll">
              <article
                v-for="card in highlightCards"
                :key="card.id"
                class="h-card"
                :style="{ background: cardMeta(card).fill, color: cardMeta(card).ink }"
                @click="go(`/item/${card.id}`)"
              >
                <span class="h-icon">
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <template v-if="itemTone(card) === 'birthday'">
                      <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="1.5" />
                      <path d="M3 8h18v3H3zM12 8V5.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                    </template>
                    <template v-else-if="itemTone(card) === 'care'">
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

                <p class="h-caption">{{ cardCaption(card) }}</p>
                <h2 class="h-title">{{ card.title }}</h2>
                <p class="h-sub">{{ cardSub(card) }}</p>
                <span class="h-btn">查看事项</span>

                <div class="h-art" aria-hidden="true">
                  <span class="h-ring" />
                  <span class="h-ring inner" />
                  <svg viewBox="0 0 24 24" width="58" height="58">
                    <template v-if="itemTone(card) === 'birthday'">
                      <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" fill="rgba(255,255,255,.55)" stroke="currentColor" stroke-width="1.1" />
                      <path d="M3 8h18v3H3z" fill="rgba(255,255,255,.55)" stroke="currentColor" stroke-width="1.1" />
                      <path d="M12 8V5.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
                    </template>
                    <template v-else-if="itemTone(card) === 'care'">
                      <path
                        d="M12 19.3s-6.4-3.9-6.4-8a3.6 3.6 0 0 1 6.4-2.3 3.6 3.6 0 0 1 6.4 2.3c0 4.1-6.4 8-6.4 8Z"
                        fill="rgba(255,255,255,.5)"
                        stroke="currentColor"
                        stroke-width="1.1"
                        stroke-linejoin="round"
                      />
                    </template>
                    <template v-else>
                      <rect x="4" y="5" width="16" height="15" rx="3" fill="rgba(255,255,255,.5)" stroke="currentColor" stroke-width="1.1" />
                      <path d="m8 10 1.6 1.6L8 13.2M12.6 13.6H16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
                    </template>
                  </svg>
                </div>
              </article>
            </div>
            <div class="dots">
              <i v-for="(card, index) in highlightCards" :key="card.id" :class="{ on: index === cardIndex }" />
            </div>
          </section>

          <button class="backlog-bar" @click="go('/backlog')">
            <span class="backlog-dot" />
            待安排 · {{ backlogCount }} 件
            <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <div class="section-head">
            <h2 class="section-title">{{ anchor === payload.today ? '今天' : fmtMD(anchor) }}的事项</h2>
            <span class="section-count">{{ dayItems.length }} 件</span>
          </div>
          <div class="list-stack">
            <ItemCard v-for="item in dayItems" :key="item.id" :item="item" @open="go(`/item/${item.id}`)" />
            <div v-if="!dayItems.length" class="empty-state white-card">
              <p class="empty-title">这天没有安排</p>
              <p class="empty-sub">空着也没关系。点右下角智能体说一句，就记进来了。</p>
            </div>
          </div>
        </template>

        <!-- ========== 框状 · 周（H02） ========== -->
        <template v-else-if="layout === 'box' && scale === 'week'">
          <div class="period-title">
            <span>{{ weekTitle }}</span>
          </div>
          <div class="week-strip">
            <button
              v-for="cell in weekCells"
              :key="cell.key"
              class="week-cell"
              :class="{ sel: cell.key === anchor, today: cell.isToday }"
              @click="selectDay(cell.key)"
            >
              <span class="wc-label">{{ cell.weekday }}</span>
              <span class="wc-day">{{ cell.day }}</span>
              <span class="wc-dots">
                <i v-for="index in Math.min(cell.count, 3)" :key="index" />
              </span>
            </button>
          </div>

          <div class="section-head">
            <h2 class="section-title">{{ fmtMD(anchor) }} {{ weekdayLabel }}</h2>
            <span class="section-count">{{ dayItems.length }} 件</span>
          </div>
          <div class="list-stack">
            <ItemCard v-for="item in dayItems" :key="item.id" :item="item" @open="go(`/item/${item.id}`)" />
            <div v-if="!dayItems.length" class="empty-state white-card">
              <p class="empty-title">这天没有安排</p>
              <p class="empty-sub">换一天看看，或者让智能体帮你记一件。</p>
            </div>
          </div>
        </template>

        <!-- ========== 框状 · 月（H03） ========== -->
        <template v-else-if="layout === 'box' && scale === 'month'">
          <div class="period-title">
            <span>{{ monthTitle }}</span>
            <button class="today-link" @click="goToday">本月</button>
          </div>

          <section class="month-card">
            <div class="month-week">
              <span v-for="day in WEEKDAYS" :key="day">{{ day }}</span>
            </div>
            <div class="month-grid">
              <button
                v-for="cell in monthCells"
                :key="cell.key"
                class="month-cell"
                :class="{ blank: cell.day === null, sel: cell.key === anchor, today: cell.isToday }"
                :disabled="cell.day === null"
                @click="selectDay(cell.key)"
              >
                <span v-if="cell.day" class="mc-day">{{ cell.day }}</span>
                <span v-if="cell.count" class="mc-mark" />
              </button>
            </div>
          </section>

          <button class="day-summary" @click="selectDay(anchor)">
            <span class="row-icon small">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M4 9h16" stroke="currentColor" stroke-width="1.6" />
              </svg>
            </span>
            <span class="row-body">
              <span class="row-title">{{ fmtMD(anchor) }} {{ weekdayLabel }}</span>
              <span class="row-sub">
                {{ dayItems.length }} 件事项{{ dayItems.length ? ` · ${dayItems.slice(0, 3).map((item) => item.personName ?? item.title).join('、')}` : '' }}
              </span>
            </span>
            <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <div class="list-stack">
            <ItemCard v-for="item in dayItems" :key="item.id" :item="item" @open="go(`/item/${item.id}`)" />
          </div>
        </template>

        <!-- ========== 框状 · 年（H04） ========== -->
        <template v-else-if="layout === 'box' && scale === 'year'">
          <div class="period-title">
            <span>{{ yearTitle }}</span>
            <span class="section-count">全年关系日历</span>
          </div>

          <div class="year-grid">
            <button
              v-for="month in yearMonths"
              :key="month.key"
              class="year-card"
              :class="{ current: month.isCurrent }"
              @click="jumpMonth(month.key)"
            >
              <span class="yc-label">{{ month.label }}月</span>
              <span class="yc-dots">
                <i v-for="index in Math.min(month.count, 12)" :key="index" />
              </span>
            </button>
          </div>
        </template>

        <!-- ========== 线状时间轴（H05） ========== -->
        <template v-else>
          <div class="line-head">
            <h2 class="section-title">关系时间轴</h2>
            <p class="line-range">{{ rangeLabel }} · {{ lineCount }} 件关系事项</p>
          </div>

          <div class="timeline">
            <section v-for="group in lineGroups" :key="group.key" class="tl-group">
              <header class="tl-date">
                <span class="tl-node" />
                <span class="tl-label">{{ group.label }}</span>
              </header>
              <div class="tl-items">
                <ItemCard v-for="item in group.items" :key="item.id" :item="item" @open="go(`/item/${item.id}`)" />
              </div>
            </section>

            <div v-if="!lineGroups.length" class="empty-state white-card">
              <p class="empty-title">这段时间没有安排</p>
              <p class="empty-sub">空着也没关系。想加一件事，点右下角的智能体说一句就行。</p>
            </div>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.today-link {
  margin-left: 8px;
  font-size: 11.5px;
  color: var(--accent-ink);
  font-weight: 500;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 0 4px;
}

.pill-row {
  padding-top: 10px;
}

.pill-tab.scope {
  margin-left: auto;
  border: 1px solid var(--line-strong);
  background: transparent;
}

.pager {
  display: flex;
  gap: 2px;
}

.pager-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  color: var(--ink-2);
  font-size: 17px;
  line-height: 1;
  display: grid;
  place-items: center;
}

.pager-btn:active {
  background: var(--surface-2);
}

.skeleton {
  padding: 34px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.error {
  margin: 8px 0;
  font-size: 12px;
  color: var(--danger);
}

/* ---------- 重点卡 ---------- */
.highlight {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 10px;
}

.h-track {
  display: flex;
  gap: 0;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  margin: 0;
  padding: 0;
}

.h-track::-webkit-scrollbar {
  display: none;
}

.h-card {
  position: relative;
  flex: 0 0 100%;
  scroll-snap-align: start;
  min-height: 214px;
  border-radius: 26px;
  padding: 18px 20px 20px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  cursor: pointer;
}

.h-icon {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.55);
  display: grid;
  place-items: center;
  margin-bottom: 12px;
}

.h-caption {
  margin: 0 0 8px;
  font-size: 11.5px;
  font-weight: 500;
  opacity: 0.72;
  letter-spacing: 0.01em;
}

.h-title {
  margin: 0;
  max-width: 62%;
  font-size: 25px;
  line-height: 1.28;
  font-weight: 700;
  letter-spacing: -0.035em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.h-sub {
  margin: 9px 0 0;
  max-width: 62%;
  font-size: 11.5px;
  line-height: 1.55;
  opacity: 0.7;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.h-btn {
  margin-top: auto;
  padding-top: 14px;
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--btn);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
}

.h-art {
  position: absolute;
  right: -6px;
  top: 50%;
  transform: translateY(-46%);
  width: 46%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
}

.h-ring {
  position: absolute;
  inset: 6%;
  border-radius: 50%;
  border: 1px solid currentColor;
  opacity: 0.22;
}

.h-ring.inner {
  inset: 22%;
  opacity: 0.16;
}

.h-art svg {
  opacity: 0.92;
}

/* ---------- 待安排入口 ---------- */
.backlog-bar {
  margin-top: 16px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 13px 14px;
  background: var(--surface);
  border-radius: 16px;
  box-shadow: var(--shadow-1);
  font-size: 12.5px;
  color: var(--ink-2);
}

.backlog-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}

.backlog-bar .chev {
  margin-left: auto;
  color: #c6c6cc;
}

/* ---------- 列表 ---------- */
.list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* ---------- 周 ---------- */
.period-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 14px 2px 12px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.025em;
}

.week-strip {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  padding-bottom: 6px;
}

.week-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 9px 0 8px;
  border-radius: 16px;
  color: var(--ink-2);
}

.wc-label {
  font-size: 10.5px;
  color: var(--muted);
}

.wc-day {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.wc-dots {
  display: flex;
  gap: 2px;
  height: 4px;
}

.wc-dots i {
  width: 3.5px;
  height: 3.5px;
  border-radius: 50%;
  background: #c9c9d0;
}

.week-cell.today .wc-day {
  color: var(--accent-ink);
}

.week-cell.sel {
  background: var(--btn);
  color: var(--btn-ink);
}

.week-cell.sel .wc-label,
.week-cell.sel .wc-day {
  color: var(--btn-ink);
}

.week-cell.sel .wc-dots i {
  background: rgba(255, 255, 255, 0.7);
}

/* ---------- 月 ---------- */
.month-card {
  background: var(--surface);
  border-radius: 22px;
  padding: 14px 10px 10px;
  box-shadow: var(--shadow-1);
}

.month-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  padding-bottom: 8px;
  font-size: 10.5px;
  color: var(--muted);
  text-align: center;
}

.month-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.month-cell {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12.5px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.month-cell.blank {
  visibility: hidden;
}

.month-cell.today {
  color: var(--accent-ink);
  font-weight: 700;
}

.month-cell.sel {
  background: var(--btn);
  color: #fff;
  font-weight: 600;
}

.mc-mark {
  position: absolute;
  bottom: 20%;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--accent);
}

.month-cell.sel .mc-mark {
  background: rgba(255, 255, 255, 0.85);
}

.day-summary {
  margin-top: 12px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 14px;
  background: var(--surface);
  border-radius: 18px;
  box-shadow: var(--shadow-1);
  text-align: left;
}

.day-summary .row-icon.small {
  width: 34px;
  height: 34px;
}

.day-summary .row-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* ---------- 年 ---------- */
.year-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding-top: 4px;
}

.year-card {
  background: var(--surface);
  border-radius: 18px;
  padding: 12px 10px 10px;
  min-height: 92px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  box-shadow: var(--shadow-1);
  text-align: left;
}

.year-card.current {
  background: var(--accent-soft-2);
}

.yc-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
}

.yc-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  align-content: flex-start;
}

.yc-dots i {
  width: 3.5px;
  height: 3.5px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.55;
}

/* ---------- 线状 ---------- */
.line-head {
  padding: 14px 0 12px;
}

.line-head .section-title {
  margin: 0;
}

.line-range {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tl-group {
  position: relative;
  padding-left: 20px;
  padding-bottom: 10px;
}

.tl-group::before {
  content: '';
  position: absolute;
  left: 4.5px;
  top: 14px;
  bottom: -4px;
  width: 1px;
  background: var(--line-strong);
}

.tl-group:last-child::before {
  display: none;
}

.tl-date {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0 8px;
  font-size: 12px;
  color: var(--ink-2);
}

.tl-node {
  position: absolute;
  left: -20px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--accent);
}

.tl-label {
  font-weight: 600;
  letter-spacing: -0.01em;
}

.tl-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
