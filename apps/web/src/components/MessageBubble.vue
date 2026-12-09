<script setup lang="ts">
import { computed } from 'vue';
import type { ChatMessage } from '@zhixin/shared';

const props = defineProps<{
  message: ChatMessage;
  streaming?: boolean;
}>();

const isUser = computed(() => props.message.role === 'user');
</script>

<template>
  <div class="row" :class="isUser ? 'user' : 'assistant'">
    <div v-if="!isUser" class="avatar" aria-hidden="true">知</div>
    <div class="bubble" :class="{ waiting: streaming && !message.content }">
      <template v-if="message.content">{{ message.content }}</template>
      <span v-if="streaming" class="caret" aria-label="正在输入" />
    </div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-bottom: 14px;
}

.row.user {
  flex-direction: row-reverse;
}

.avatar {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--sage-soft);
  color: var(--sage);
  font-family: var(--font-serif);
  font-size: 13px;
  margin-top: 2px;
}

.bubble {
  max-width: 78%;
  padding: 11px 14px;
  font-size: 15px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
  border-radius: 18px 18px 18px 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink);
  box-shadow: 0 1px 1px rgba(46, 42, 38, 0.03);
}

.row.user .bubble {
  border-radius: 18px 18px 6px 18px;
  background: var(--accent);
  border-color: transparent;
  color: #fff9f4;
}

.bubble.waiting {
  min-width: 54px;
  min-height: 22px;
}

.caret {
  display: inline-block;
  width: 2px;
  height: 15px;
  margin-left: 2px;
  vertical-align: -2px;
  background: currentColor;
  opacity: 0.55;
  animation: blink 1s steps(2, start) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}
</style>
