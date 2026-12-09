<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useAgentStore } from '../stores/agent';

const store = useAgentStore();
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
  <button v-if="!store.open" class="fab" aria-label="打开智能体" @click="store.openSheet()">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9L12 17l-1.9-4.9L5.2 10.2l4.9-1.9Z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
      <path d="M18.4 16.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" fill="currentColor" opacity="0.85" />
    </svg>
    <span v-if="store.quota" class="fab-badge">{{ store.quota.remaining }}</span>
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
                  v-for="(effect, index) in bubble.effects"
                  :key="index"
                  class="effect"
                  :class="effect.status"
                >
                  <span class="effect-dot" />
                  <span class="effect-label">{{ effect.label }}</span>
                  <span class="effect-detail">{{ effect.detail }}</span>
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
  bottom: calc(var(--tab-h) + 18px);
  width: 54px;
  height: 54px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--accent);
  color: #fff8f4;
  box-shadow: 0 10px 24px -10px rgba(138, 63, 42, 0.65);
  z-index: 12;
  transition: transform 0.16s ease;
}

.fab:active {
  transform: scale(0.94);
}

.fab-badge {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 10px;
  line-height: 19px;
  text-align: center;
  border: 1px solid var(--line-strong);
  font-variant-numeric: tabular-nums;
}

.agent-mask {
  position: absolute;
  inset: 0;
  background: rgba(35, 30, 26, 0.32);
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
  background: var(--bg);
  border-radius: 24px 24px 0 0;
  box-shadow: 0 -18px 44px -22px rgba(35, 30, 26, 0.5);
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
</style>
