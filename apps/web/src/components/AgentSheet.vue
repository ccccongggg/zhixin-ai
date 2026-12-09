<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import type { Person } from '@zhixin/shared';
import { api } from '../api/client';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
const route = useRoute();

/** 子页有明确的底部动作（加入待办 / 保存修改）时让位，避免遮挡主按钮 */
const hideFab = computed(() => ['item', 'item-edit', 'person'].includes(String(route.name ?? '')));

/** A02 信息确认：待确认时给出可选人物，点时带着原话重发一次 */
const people = ref<Person[]>([]);

watch(
  () => store.open,
  async (open) => {
    if (!open || people.value.length) return;
    try {
      people.value = await api.persons();
    } catch {
      people.value = [];
    }
  },
);

function confirmEffects(bubbleId: string) {
  const bubble = store.messages.find((item) => item.id === bubbleId);
  return (bubble?.effects ?? []).filter((effect) => effect.type === 'confirm');
}

function candidates(bubbleId: string): Person[] {
  const detail = confirmEffects(bubbleId).map((effect) => effect.detail).join(' ');
  const named = people.value.filter(
    (person) => detail.includes(person.name) || person.aliases.some((alias) => detail.includes(alias)),
  );
  if (named.length) return named.slice(0, 3);
  // 兜底：从「可能指 A、B」里拆出姓名再对一次，宁可不猜也不错列无关的人
  const guess = (detail.match(/可能指\s*([^，。]+)/)?.[1] ?? '').split(/[、/／和与]/).map((item) => item.trim());
  return people.value.filter((person) => guess.includes(person.name)).slice(0, 3);
}

function originalText(bubbleId: string): string {
  const index = store.messages.findIndex((item) => item.id === bubbleId);
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const message = store.messages[cursor];
    if (message.role === 'user') return message.text;
  }
  return '';
}

async function resolvePerson(bubbleId: string, person: Person): Promise<void> {
  const text = originalText(bubbleId);
  if (!text) return;
  await send(`${text}，这里说的是${person.name}`);
}

/** P04：结果卡按 effect 类型与内容套浅色底 */
function effectTone(effect: { type: string; label: string; detail: string }): string {
  if (effect.type === 'confirm') return 'neutral';
  const text = `${effect.label} ${effect.detail}`;
  if (/生日|纪念|礼物|周年/.test(text)) return 'birthday';
  if (/问候|关心|关怀|打电话|近况/.test(text)) return 'care';
  if (effect.type === 'event' || /工作|方案|客户|跟进|排期/.test(text)) return 'work';
  return 'neutral';
}
const scroller = ref<HTMLElement | null>(null);
const composer = ref<HTMLTextAreaElement | null>(null);

const examples = [
  '林悦喜欢绿植，好养的那种',
  '我答应周五帮她搬家',
  '小王周五过生日',
  '林悦喜欢什么？',
];

onMounted(() => {
  store.restore();
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown);
});

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && store.open) store.closeSheet();
}

function close(): void {
  store.closeSheet();
}

async function send(text?: string): Promise<void> {
  const content = (text ?? store.draft).trim();
  if (!content || store.sending) return;
  store.draft = '';
  await store.send(content);
  await scrollToBottom();
}

async function scrollToBottom(): Promise<void> {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}

watch(
  () => store.messages.map((item) => item.text.length).join('|'),
  () => void scrollToBottom(),
);

watch(
  () => store.open,
  async (open) => {
    if (!open) return;
    await nextTick();
    await scrollToBottom();
    composer.value?.focus();
  },
);

watch(
  () => store.draft,
  () => {
    const el = composer.value;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  },
);

function setScope(scope: 'personal' | 'work'): void {
  store.scope = scope;
}
</script>

<template>
  <button v-if="!store.open && !hideFab" class="fab" aria-label="打开智能体" @click="store.openSheet()">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path d="M18.4 16.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" fill="currentColor" opacity="0.9" />
    </svg>
    <span class="fab-text">智能体</span>
  </button>

  <transition name="sheet">
    <div v-if="store.open" class="agent-mask" @click.self="close">
      <section class="agent-sheet" role="dialog" aria-label="智能体">
        <header class="agent-head">
          <div class="agent-head-main">
            <p class="eyebrow">智能体 · 对话即整理</p>
            <h3>{{ store.context.personName ? `关于 ${store.context.personName}` : '记录、查询，或者拿个主意' }}</h3>
          </div>
          <button class="agent-close" aria-label="关闭" @click="close">×</button>
        </header>

        <div class="agent-toolbar">
          <div class="seg">
            <button :class="{ active: store.scope === 'personal' }" @click="setScope('personal')">个人</button>
            <button :class="{ active: store.scope === 'work' }" @click="setScope('work')">工作</button>
          </div>
          <span class="agent-quota">{{ store.quotaLabel }}</span>
        </div>

        <div ref="scroller" class="agent-body">
          <div v-if="!store.messages.length" class="agent-empty">
            <div class="agent-hero">
              <span class="hero-star">
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z" fill="none" stroke="currentColor" stroke-width="1.4" />
                </svg>
              </span>
              <p class="hero-title">你说，我来整理</p>
              <p class="hero-sub">把偏好和承诺记到对应位置</p>
              <span class="hero-blob" />
            </div>
            <p class="agent-empty-title">说一句，我把它整理进关系里</p>
            <p class="agent-empty-sub">
              偏好、承诺、生日、素材都可以。低风险的直接存，拿不准的我会先问。
            </p>
            <div class="agent-examples">
              <button v-for="example in examples" :key="example" class="example" @click="send(example)">
                {{ example }}
              </button>
            </div>
          </div>

          <div v-for="bubble in store.messages" :key="bubble.id" class="bubble-row" :class="bubble.role">
            <div class="bubble">
              <p v-if="bubble.text" class="bubble-text">{{ bubble.text }}</p>
              <span v-else-if="bubble.streaming" class="caret" />

              <div v-if="bubble.effects?.length" class="effects">
                <div
                  v-for="(effect, index) in bubble.effects.filter((entry) => entry.type !== 'confirm')"
                  :key="index"
                  class="effect-card"
                  :class="`tone-${effectTone(effect)}`"
                >
                  <span class="effect-icon">
                    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                      <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z" fill="none" stroke="currentColor" stroke-width="1.4" />
                    </svg>
                  </span>
                  <span class="effect-body">
                    <span class="effect-label">{{ effect.label }}</span>
                    <span class="effect-detail">{{ effect.detail }}</span>
                  </span>
                  <span v-if="effect.status === 'pending'" class="effect-pending">待确认</span>
                </div>

                <div v-if="confirmEffects(bubble.id).length" class="confirm-card">
                  <p class="confirm-title">需要确认人物</p>
                  <p v-for="effect in confirmEffects(bubble.id)" :key="effect.detail" class="confirm-q">
                    {{ effect.detail }}
                  </p>

                  <div class="confirm-options">
                    <button
                      v-for="person in candidates(bubble.id)"
                      :key="person.id"
                      class="confirm-option"
                      :disabled="store.sending"
                      @click="resolvePerson(bubble.id, person)"
                    >
                      <span class="confirm-avatar" :class="`t-${person.tone}`">{{ person.initial }}</span>
                      <span class="confirm-body">
                        <span class="confirm-name">{{ person.name }}</span>
                        <span class="confirm-sub">{{ person.scope === 'work' ? '工作' : '个人' }} · {{ person.tags[0] ?? '关系' }}</span>
                      </span>
                      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                        <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                    </button>
                  </div>

                  <button class="confirm-later" @click="store.closeSheet()">稍后确认</button>
                </div>
              </div>

              <p v-if="bubble.quota?.charged" class="bubble-quota">
                已扣 1 次 · 剩余 {{ bubble.quota.remaining }}/{{ bubble.quota.total }}
              </p>

              <button
                v-if="bubble.taskId && bubble.effects?.some((effect) => effect.status === 'saved')"
                class="bubble-undo"
                :disabled="bubble.undone || store.sending"
                @click="store.undo(bubble.id)"
              >
                {{ bubble.undone ? '本次变更已撤销' : '撤销本次变更' }}
              </button>
            </div>
          </div>

          <p v-if="store.error" class="agent-error">{{ store.error }}</p>
        </div>

        <footer class="agent-composer">
          <textarea
            ref="composer"
            v-model="store.draft"
            rows="1"
            maxlength="500"
            placeholder="例如：林悦喜欢绿植，我答应周五帮她搬家"
            @keydown.enter.exact.prevent="send()"
          />
          <button class="send" :disabled="!store.draft.trim() || store.sending" @click="send()">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path
                d="M4 12 20 5l-6.2 14.5-2.4-5.6L4 12Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </footer>
        <p class="agent-foot">失败或澄清不扣次 · 权益有效期 30 天</p>
      </section>
    </div>
  </transition>
</template>

<style scoped>
.fab {
  position: absolute;
  right: 16px;
  bottom: calc(var(--tab-h) + 14px);
  height: 40px;
  padding: 0 16px 0 13px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--btn);
  color: var(--btn-ink);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.01em;
  box-shadow: var(--shadow-fab);
  z-index: 12;
  transition: transform 0.16s ease;
}

.fab-text {
  line-height: 1;
}

.fab:active {
  transform: scale(0.97);
}

.fab-badge {
  position: absolute;
  top: -5px;
  right: -3px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 10px;
  line-height: 18px;
  text-align: center;
  border: 1px solid var(--line-strong);
  font-variant-numeric: tabular-nums;
}

.agent-mask {
  position: absolute;
  inset: 0;
  background: rgba(16, 16, 20, 0.32);
  display: flex;
  align-items: flex-end;
  z-index: 20;
}

.agent-sheet {
  width: 100%;
  height: 58%;
  min-height: 340px;
  max-height: 78%;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border-radius: 26px 26px 0 0;
  box-shadow: 0 -18px 44px -22px rgba(20, 20, 22, 0.45);
  padding: 14px 16px calc(10px + env(safe-area-inset-bottom, 0px));
}

.agent-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.agent-head-main h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 600;
}

.agent-close {
  font-size: 22px;
  line-height: 1;
  color: var(--muted);
  padding: 0 4px;
}

.agent-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.agent-quota {
  font-size: 10.5px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.agent-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 2px 6px;
  scrollbar-width: thin;
}

.agent-empty {
  padding: 10px 2px;
}

.agent-hero {
  flex: none;
  position: relative;
  border-radius: 20px;
  padding: 15px 16px;
  margin-bottom: 16px;
  background: linear-gradient(135deg, #8e9cf1 0%, #b6c0fa 100%);
  color: #fff;
  overflow: hidden;
}

.hero-star {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.22);
  display: grid;
  place-items: center;
}

.hero-title {
  margin: 10px 0 0;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.hero-sub {
  margin: 4px 0 0;
  font-size: 11.5px;
  opacity: 0.85;
}

.hero-blob {
  position: absolute;
  right: -18px;
  top: 50%;
  transform: translateY(-50%);
  width: 104px;
  height: 104px;
  border-radius: 50%;
  border: 12px solid rgba(255, 255, 255, 0.16);
}

.agent-empty-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 15px;
}

.agent-empty-sub {
  margin: 6px 0 12px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}

.agent-examples {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.example {
  text-align: left;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12.5px;
  color: var(--ink-2);
}

.example:hover {
  border-color: var(--accent);
  color: var(--accent-ink);
}

.bubble-row {
  display: flex;
  margin-bottom: 10px;
}

.bubble-row.user {
  justify-content: flex-end;
}

.bubble {
  max-width: 84%;
  padding: 9px 12px;
  border-radius: 14px 14px 14px 5px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 13.5px;
  line-height: 1.7;
}

.bubble-row.user .bubble {
  border-radius: 14px 14px 5px 14px;
  background: var(--accent);
  border-color: transparent;
  color: #fff8f4;
}

.bubble-text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.caret {
  display: inline-block;
  width: 2px;
  height: 13px;
  background: currentColor;
  opacity: 0.5;
  animation: blink 1s steps(2, start) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

.effects {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.effect {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 9px;
  background: var(--surface-2);
  font-size: 11px;
  line-height: 1.5;
}

.effect-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--c-hobby);
  flex: none;
}

.effect.pending .effect-dot {
  background: var(--c-friend);
}

.effect-label {
  color: var(--ink);
  font-weight: 600;
  flex: none;
}

.effect-detail {
  color: var(--muted);
}

.bubble-quota {
  margin: 7px 0 0;
  font-size: 10px;
  color: var(--muted);
}

.bubble-undo {
  margin-top: 8px;
  padding: 4px 9px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 10.5px;
  transition: color 0.15s ease, border-color 0.15s ease;
}

.bubble-undo:hover:not(:disabled) {
  color: var(--accent-ink);
  border-color: var(--accent);
}

.bubble-undo:disabled {
  opacity: 0.55;
  cursor: default;
}

.agent-error {
  margin: 6px 2px;
  font-size: 11.5px;
  color: #a8483a;
}

.agent-composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 7px 7px 7px 12px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
}

.agent-composer textarea {
  flex: 1;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 13px;
  line-height: 1.6;
  padding: 7px 0;
  max-height: 96px;
}

.agent-composer textarea::placeholder {
  color: #b5aa9c;
}

.send {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff8f4;
  display: grid;
  place-items: center;
}

.send:disabled {
  opacity: 0.35;
}

.agent-foot {
  margin: 6px 0 0;
  text-align: center;
  font-size: 9.5px;
  color: #ad9f91;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.2s ease;
}

.sheet-enter-active .agent-sheet,
.sheet-leave-active .agent-sheet {
  transition: transform 0.26s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .agent-sheet,
.sheet-leave-to .agent-sheet {
  transform: translateY(100%);
}

.effect-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 14px;
  background: var(--accent-soft-2);
  color: var(--ink);
}

.effect-card.tone-birthday { background: var(--c-birthday); color: var(--c-birthday-ink); }
.effect-card.tone-care { background: var(--c-care); color: var(--c-care-ink); }
.effect-card.tone-work { background: var(--c-work); color: var(--c-work-ink); }
.effect-card.tone-neutral { background: var(--accent-soft-2); color: var(--ink); }

.effect-icon {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.55);
  display: grid;
  place-items: center;
}

.effect-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.effect-label {
  font-size: 12.5px;
  font-weight: 600;
}

.effect-detail {
  font-size: 11px;
  opacity: 0.75;
  line-height: 1.45;
}

.effect-pending {
  flex: none;
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.6);
}

.confirm-card {
  margin-top: 4px;
  padding: 14px;
  border-radius: 18px;
  background: var(--surface-2);
}

.confirm-title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.confirm-q {
  margin: 0 0 10px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted);
}

.confirm-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.confirm-option {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--surface);
  text-align: left;
}

.confirm-avatar {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 600;
}

.confirm-avatar.t-rose { background: var(--c-family-soft); color: #8f4a3c; }
.confirm-avatar.t-warm { background: var(--c-friend-soft); color: #8a6320; }
.confirm-avatar.t-cool { background: var(--c-classmate-soft); color: #41586a; }
.confirm-avatar.t-mint { background: var(--c-hobby-soft); color: #3f6353; }
.confirm-avatar.t-sand { background: var(--c-life-soft); color: #6f6144; }
.confirm-avatar.t-ink { background: var(--c-unsorted-soft); color: #5b554e; }

.confirm-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.confirm-name {
  font-size: 13px;
  font-weight: 500;
}

.confirm-sub {
  font-size: 11px;
  color: var(--muted);
}

.confirm-option svg {
  color: #c6c6cc;
  flex: none;
}

.confirm-later {
  margin-top: 8px;
  align-self: flex-start;
  font-size: 11.5px;
  color: var(--muted);
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--surface);
}
</style>
