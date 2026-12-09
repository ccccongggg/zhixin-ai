import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { AgentEffect, AgentQuota, Scope } from '@zhixin/shared';
import { ApiError, api, streamAgent } from '../api/client';

export interface AgentBubble {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  effects?: AgentEffect[];
  quota?: AgentQuota;
  streaming?: boolean;
  /** 本次变更的任务标识，用于撤销 */
  taskId?: string;
  /** 已撤销或正在撤销 */
  undone?: boolean;
}

export interface AgentContext {
  personId?: string;
  personName?: string;
}

const STORAGE_KEY = 'zhixin.agent.v1';

/** 数据被智能体改写（新增或撤销）后通知其他视图重新取数，避免各页数据不同步 */
function notifyDataChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('zhixin:data-changed'));
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `a_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

interface StoredAgent {
  draft: string;
  scope: Scope;
  messages: AgentBubble[];
}

export const useAgentStore = defineStore('agent', () => {
  const open = ref(false);
  const sending = ref(false);
  const draft = ref('');
  const messages = ref<AgentBubble[]>([]);
  const quota = ref<AgentQuota | null>(null);
  const scope = ref<Scope>('personal');
  const context = ref<AgentContext>({});
  const error = ref<string | null>(null);

  const quotaLabel = computed(() => {
    if (!quota.value) return '额度加载中…';
    const source = quota.value.source === 'paid' ? '高级包' : '试用';
    return `${source}剩余 ${quota.value.remaining}/${quota.value.total} 次`;
  });

  function persist(): void {
    try {
      const data: StoredAgent = {
        draft: draft.value,
        scope: scope.value,
        messages: messages.value.filter((message) => !message.streaming).slice(-30),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // 隐私模式忽略
    }
  }

  function restore(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as StoredAgent;
      if (data.draft) draft.value = data.draft;
      if (data.scope === 'work' || data.scope === 'personal') scope.value = data.scope;
      if (Array.isArray(data.messages)) messages.value = data.messages;
    } catch {
      // 损坏缓存忽略
    }
  }

  async function refreshQuota(): Promise<void> {
    try {
      quota.value = await api.agentQuota();
    } catch {
      quota.value = null;
    }
  }

  async function openSheet(next?: AgentContext): Promise<void> {
    if (next) {
      context.value = next;
      if (next.personId) scope.value = 'personal';
    }
    open.value = true;
    document.body.classList.add('sheet-open');
    await refreshQuota();
  }

  function closeSheet(): void {
    open.value = false;
    document.body.classList.remove('sheet-open');
    persist();
  }

  async function send(raw?: string): Promise<void> {
    const content = (raw ?? draft.value).trim();
    if (!content || sending.value) return;

    error.value = null;
    draft.value = '';
    messages.value.push({ id: uid(), role: 'user', text: content });

    const replyId = uid();
    messages.value.push({ id: replyId, role: 'assistant', text: '', streaming: true });
    sending.value = true;

    try {
      await streamAgent(
        {
          content,
          idempotencyKey: uid(),
          personId: context.value.personId,
          scope: scope.value,
        },
        {
          onStart: () => undefined,
          onDelta: (text) => {
            const bubble = messages.value.find((item) => item.id === replyId);
            if (bubble) bubble.text += text;
          },
          onResult: (result) => {
            const bubble = messages.value.find((item) => item.id === replyId);
            if (bubble) {
              bubble.text = result.reply;
              bubble.effects = result.effects;
              bubble.quota = result.quota;
              bubble.taskId = result.taskId;
              bubble.streaming = false;
            }
            quota.value = result.quota;
            sending.value = false;
            persist();
            notifyDataChanged();
          },
          onError: (message) => {
            error.value = message;
            const bubble = messages.value.find((item) => item.id === replyId);
            if (bubble) bubble.streaming = false;
            sending.value = false;
          },
        },
      );
    } catch (caught) {
      const bubble = messages.value.find((item) => item.id === replyId);
      if (bubble && !bubble.text.trim()) {
        bubble.text =
          caught instanceof ApiError && caught.code === 'QUOTA_EXHAUSTED'
            ? '这个月的 AI 任务次数用完了。你的资料都还在，可以在「我的—高级服务」里开通体验包继续。'
            : '这次没整理成功，输入还在，可以再试一次（失败不扣次数）。';
        bubble.streaming = false;
      }
      if (caught instanceof ApiError) error.value = caught.message;
      sending.value = false;
    } finally {
      persist();
    }
  }

  function resetConversation(): void {
    messages.value = [];
    error.value = null;
    persist();
  }

  /** 撤销一次对话带来的变更；次数不退（扣次记在对话完成上） */
  async function undo(bubbleId: string): Promise<void> {
    const bubble = messages.value.find((item) => item.id === bubbleId);
    if (!bubble?.taskId || bubble.undone) return;
    error.value = null;
    try {
      const result = await api.undoAgentTask(bubble.taskId);
      bubble.undone = true;
      bubble.effects = (bubble.effects ?? []).map((effect) => ({
        ...effect,
        label: effect.status === 'saved' ? `${effect.label}（已撤销）` : effect.label,
      }));
      if (result.reverted === 0 && result.alreadyUndone) {
        error.value = '这次变更之前已经撤销过了';
      }
      persist();
      notifyDataChanged();
    } catch (caught) {
      error.value = caught instanceof ApiError ? caught.message : '撤销失败，请稍后重试';
    }
  }

  return {
    open,
    sending,
    draft,
    messages,
    quota,
    quotaLabel,
    scope,
    context,
    error,
    openSheet,
    closeSheet,
    send,
    undo,
    resetConversation,
    restore,
    refreshQuota,
  };
});
