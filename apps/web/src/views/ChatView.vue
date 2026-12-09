<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import type { HealthPayload } from '@zhixin/shared';
import MessageBubble from '../components/MessageBubble.vue';
import { api } from '../api/client';
import { useChatStore } from '../stores/chat';

const store = useChatStore();

const draft = ref('');
const scroller = ref<HTMLElement | null>(null);
const composer = ref<HTMLTextAreaElement | null>(null);
const health = ref<HealthPayload | null>(null);

const prompts = ['今天有点撑不住', '我又和他吵架了', '睡不着，脑子停不下来', '说不上来哪里难受'];

const greeting = (() => {
  const hour = new Date().getHours();
  if (hour < 5) return '夜也深了，我还在。';
  if (hour < 11) return '早上好，我是知心。';
  if (hour < 14) return '中午好，我是知心。';
  if (hour < 18) return '下午好，我是知心。';
  return '晚上好，我是知心。';
})();

onMounted(async () => {
  store.restore();
  try {
    health.value = await api.health();
  } catch {
    health.value = null;
  }
  await scrollToBottom();
});

async function scrollToBottom(): Promise<void> {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}

watch(
  () => store.messages.map((item) => `${item.id}:${item.content.length}`).join('|'),
  () => void scrollToBottom(),
);
watch(() => store.streaming, () => void scrollToBottom());

watch(draft, () => {
  const el = composer.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
});

async function send(text?: string): Promise<void> {
  const content = (text ?? draft.value).trim();
  if (!content || store.streaming) return;
  draft.value = '';
  await nextTick();
  if (composer.value) composer.value.style.height = 'auto';
  await store.send(content);
}

function startOver(): void {
  if (!store.hasConversation) return;
  if (window.confirm('开一段新的对话？当前记录会清空。')) store.reset();
}
</script>

<template>
  <div class="page chat-page">
    <header class="head">
      <div>
        <p class="eyebrow">知心 · 在听</p>
        <h1 class="title">今天，想说什么？</h1>
      </div>
      <div class="head-side">
        <span class="pill">
          <i class="dot" :class="{ live: health?.ai === 'live' }" />
          {{ health?.ai === 'live' ? '已连接模型' : '陪伴模式' }}
        </span>
        <button v-if="store.hasConversation" class="reset" @click="startOver">新对话</button>
      </div>
    </header>

    <div ref="scroller" class="page-scroll chat-scroll">
      <section v-if="!store.hasConversation" class="empty">
        <div class="greet card">
          <p class="greet-line">{{ greeting }}</p>
          <p class="greet-sub">
            不用把话说得漂亮，想到哪说到哪就好。<br />
            你说的每一句，都会被认真接住。
          </p>
        </div>

        <p class="prompts-label">如果不知道从哪开始</p>
        <div class="prompts">
          <button v-for="prompt in prompts" :key="prompt" class="prompt" @click="send(prompt)">
            {{ prompt }}
          </button>
        </div>
      </section>

      <div v-else class="thread">
        <MessageBubble
          v-for="message in store.messages"
          :key="message.id"
          :message="message"
          :streaming="store.streamingId === message.id"
        />
        <p v-if="store.error" class="err">{{ store.error }}</p>
      </div>
    </div>

    <footer class="composer-wrap">
      <div class="composer">
        <textarea
          ref="composer"
          v-model="draft"
          rows="1"
          maxlength="500"
          placeholder="说说此刻的心情…"
          @keydown.enter.exact.prevent="send()"
        />
        <button class="send" :disabled="!draft.trim() || store.streaming" @click="send()">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M4 12 20 5l-6.2 14.5-2.4-5.6L4 12Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </div>
      <p class="safety">知心不是医生。如果情况紧急，请拨心理援助热线 12356 或 120。</p>
    </footer>
  </div>
</template>

<style scoped>
.chat-page {
  padding: 20px 18px calc(var(--tab-h) + 8px);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 2px 14px;
}

.head-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex: none;
}

.dot.live {
  background: var(--accent);
}

.reset {
  font-size: 11px;
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.chat-scroll {
  padding: 0 2px 8px;
}

.empty {
  padding-top: 6px;
}

.greet {
  padding: 22px 20px;
  background: linear-gradient(160deg, #fffdfa 0%, #fdf6ee 100%);
}

.greet-line {
  font-family: var(--font-serif);
  font-size: 19px;
  margin: 0 0 10px;
  color: var(--ink);
}

.greet-sub {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--ink-2);
}

.prompts-label {
  margin: 22px 2px 10px;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: var(--muted);
}

.prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.prompt {
  padding: 9px 14px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--ink-2);
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.prompt:hover {
  border-color: var(--accent);
  color: var(--accent-ink);
  transform: translateY(-1px);
}

.thread {
  padding-top: 4px;
}

.err {
  margin: 10px 2px 0;
  font-size: 12px;
  color: #a35a4a;
}

.composer-wrap {
  padding-top: 8px;
}

.composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 8px 8px 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: var(--shadow-1);
}

.composer textarea {
  flex: 1;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 15px;
  line-height: 1.6;
  padding: 8px 0;
  max-height: 120px;
}

.composer textarea::placeholder {
  color: #b3a89c;
}

.send {
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff9f4;
  display: grid;
  place-items: center;
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.send:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.send:not(:disabled):active {
  transform: scale(0.94);
}

.safety {
  margin: 8px 2px 0;
  font-size: 10.5px;
  line-height: 1.6;
  color: #a99e92;
  text-align: center;
}
</style>
