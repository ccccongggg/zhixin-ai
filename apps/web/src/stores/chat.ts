import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { ChatMessage } from '@zhixin/shared';
import { ApiError, streamChat } from '../api/client';

const STORAGE_KEY = 'zhixin.chat.v1';

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

interface StoredChat {
  sessionId: string | null;
  messages: ChatMessage[];
}

export const useChatStore = defineStore('chat', () => {
  const messages = ref<ChatMessage[]>([]);
  const sessionId = ref<string | null>(null);
  const streaming = ref(false);
  const streamingId = ref<string | null>(null);
  const error = ref<string | null>(null);

  const hasConversation = computed(() => messages.value.length > 0);

  function persist(): void {
    try {
      const data: StoredChat = { sessionId: sessionId.value, messages: messages.value };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // 隐私模式或配额满，忽略
    }
  }

  function restore(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as StoredChat;
      if (Array.isArray(data.messages)) messages.value = data.messages;
      if (typeof data.sessionId === 'string') sessionId.value = data.sessionId;
    } catch {
      // 损坏的缓存直接忽略
    }
  }

  async function send(raw: string): Promise<void> {
    const content = raw.trim();
    if (!content || streaming.value) return;

    error.value = null;
    messages.value.push({
      id: uid(),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    });
    persist();

    streaming.value = true;

    try {
      await streamChat(
        { sessionId: sessionId.value ?? undefined, content },
        {
          onStart: (sid, messageId) => {
            sessionId.value = sid;
            streamingId.value = messageId;
            messages.value.push({
              id: messageId,
              role: 'assistant',
              content: '',
              createdAt: new Date().toISOString(),
            });
          },
          onDelta: (text) => {
            const target = messages.value.find((item) => item.id === streamingId.value);
            if (target) target.content += text;
          },
          onDone: () => {
            streaming.value = false;
            streamingId.value = null;
            persist();
          },
          onError: (message) => {
            error.value = message;
            streaming.value = false;
            const index = messages.value.findIndex(
              (item) => item.id === streamingId.value && item.content.trim() === '',
            );
            if (index >= 0) messages.value.splice(index, 1);
            streamingId.value = null;
          },
        },
      );
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') return;
      error.value = caught instanceof ApiError ? caught.message : '连接中断了，再说一次试试？';
      streaming.value = false;
      streamingId.value = null;
    } finally {
      persist();
    }
  }

  function reset(): void {
    messages.value = [];
    sessionId.value = null;
    streamingId.value = null;
    streaming.value = false;
    error.value = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 忽略
    }
  }

  return {
    messages,
    sessionId,
    streaming,
    streamingId,
    error,
    hasConversation,
    restore,
    send,
    reset,
  };
});
