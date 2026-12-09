<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { MOOD_OPTIONS, type MoodEntry, type MoodKey } from '@zhixin/shared';
import { api } from '../api/client';

const selected = ref<MoodKey | null>(null);
const note = ref('');
const today = ref<MoodEntry | null>(null);
const recent = ref<MoodEntry[]>([]);
const saving = ref(false);
const toast = ref('');
const loading = ref(true);

const selectedOption = computed(() => MOOD_OPTIONS.find((item) => item.key === selected.value) ?? null);
const noteLength = computed(() => note.value.length);

const days = computed(() => {
  const list: { key: string; day: string; entry?: MoodEntry }[] = [];
  const base = new Date();
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
    list.push({
      key,
      day: String(date.getDate()),
      entry: recent.value.find((item) => item.date === key),
    });
  }
  return list;
});

function emojiOf(key: MoodKey | undefined): string {
  return MOOD_OPTIONS.find((item) => item.key === key)?.emoji ?? '';
}

onMounted(async () => {
  try {
    const [todayEntry, recentList] = await Promise.all([api.todayMood(), api.recentMoods()]);
    today.value = todayEntry;
    recent.value = recentList;
    if (todayEntry) {
      selected.value = todayEntry.mood;
      note.value = todayEntry.note ?? '';
    }
  } catch {
    toast.value = '心情数据没加载出来';
  } finally {
    loading.value = false;
  }
});

async function choose(key: MoodKey): Promise<void> {
  selected.value = key;
  await save();
}

async function save(): Promise<void> {
  if (!selected.value || saving.value) return;
  saving.value = true;
  try {
    const entry = await api.saveMood(selected.value, note.value.trim() || undefined);
    today.value = entry;
    recent.value = [...recent.value.filter((item) => item.date !== entry.date), entry].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    flash('记下了，今天也算被看见了');
  } catch {
    flash('没保存成功，稍后再试一次');
  } finally {
    saving.value = false;
  }
}

let toastTimer: number | undefined;
function flash(message: string): void {
  toast.value = message;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.value = '';
  }, 2000);
}
</script>

<template>
  <div class="page">
    <header class="head">
      <p class="eyebrow">心情 · 今日</p>
      <h1 class="title">今天，心里是什么天气？</h1>
      <p class="subtitle">不用选得准确，凭第一感觉就好。它只用来帮你回头看，不会被评分。</p>
    </header>

    <div class="page-scroll">
      <section class="moods" :class="{ dim: loading }">
        <button
          v-for="option in MOOD_OPTIONS"
          :key="option.key"
          class="mood"
          :class="[`tone-${option.tone}`, { active: selected === option.key }]"
          @click="choose(option.key)"
        >
          <span class="emoji">{{ option.emoji }}</span>
          <span class="label">{{ option.label }}</span>
        </button>
      </section>

      <section class="note card">
        <label class="note-label" for="mood-note">
          想留一句话吗
          <span class="counter">{{ noteLength }}/200</span>
        </label>
        <textarea
          id="mood-note"
          v-model="note"
          rows="3"
          maxlength="200"
          placeholder="比如：今天其实没那么糟，只是有点空。"
          @blur="save"
        />
        <div class="note-foot">
          <span class="hint">{{ today ? '今天已记录，改选会自动更新' : '选一个心情即可保存' }}</span>
          <button class="btn btn-ghost small" :disabled="!selected || saving" @click="save">
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </section>

      <section class="recent">
        <div class="recent-head">
          <h2>最近两周</h2>
          <span class="recent-count">{{ recent.length ? `已记录 ${recent.length} 天` : '还没有记录' }}</span>
        </div>

        <div class="strip card">
          <div v-for="item in days" :key="item.key" class="strip-day" :title="item.key">
            <span class="strip-emoji">{{ emojiOf(item.entry?.mood) }}</span>
            <span class="strip-dot" :class="{ filled: Boolean(item.entry) }" />
            <span class="strip-label">{{ item.day }}</span>
          </div>
        </div>

        <p v-if="selectedOption" class="summary">
          此刻的你，是「{{ selectedOption.label }}」{{ selectedOption.emoji }}。
          <template v-if="selectedOption.key === 'low' || selectedOption.key === 'anxious'">
            这种时候不用急着振作，先让自己慢一点。
          </template>
        </p>
      </section>
    </div>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.head {
  padding: 4px 2px 18px;
}

.moods {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 9px;
  transition: opacity 0.2s ease;
}

.moods.dim {
  opacity: 0.55;
}

.mood {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 8px 11px;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  background: var(--surface);
  transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}

.mood:hover {
  transform: translateY(-1px);
  border-color: var(--line-strong);
}

.mood.active {
  border-color: var(--accent);
  box-shadow: 0 6px 18px -12px rgba(140, 74, 34, 0.6);
}

.emoji {
  font-size: 21px;
  line-height: 1;
}

.label {
  font-size: 12px;
  color: var(--ink-2);
}

.mood.active .label {
  color: var(--accent-ink);
  font-weight: 600;
}

.tone-warm.active {
  background: var(--accent-soft);
}
.tone-cool.active {
  background: var(--cool-soft);
}
.tone-sand.active {
  background: var(--sand-soft);
}
.tone-mint.active {
  background: var(--sage-soft);
}
.tone-rose.active {
  background: var(--rose-soft);
}
.tone-ink.active {
  background: var(--ink-soft);
}

.note {
  margin-top: 16px;
  padding: 14px 16px;
}

.note-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 8px;
}

.counter {
  font-size: 10.5px;
  color: #b5a99c;
}

.note textarea {
  width: 100%;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--ink-2);
  padding: 0;
}

.note textarea::placeholder {
  color: #bdb2a6;
}

.note-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--line);
}

.hint {
  font-size: 11px;
  color: #a99e92;
}

.btn.small {
  height: 32px;
  padding: 0 14px;
  font-size: 12px;
}

.recent {
  margin-top: 22px;
}

.recent-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 0 2px 10px;
}

.recent-head h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 600;
}

.recent-count {
  font-size: 11px;
  color: var(--muted);
}

.strip {
  display: grid;
  grid-template-columns: repeat(14, 1fr);
  gap: 2px;
  padding: 12px 8px 9px;
}

.strip-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.strip-emoji {
  font-size: 12px;
  height: 15px;
  line-height: 15px;
}

.strip-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--line);
}

.strip-dot.filled {
  background: var(--sage);
}

.strip-label {
  font-size: 9px;
  color: #b4a99d;
  font-variant-numeric: tabular-nums;
}

.summary {
  margin: 12px 4px 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--muted);
}

.toast {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 16px);
  transform: translateX(-50%);
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(46, 42, 38, 0.88);
  color: #fdf8f2;
  font-size: 12px;
  white-space: nowrap;
  z-index: 12;
}
</style>
