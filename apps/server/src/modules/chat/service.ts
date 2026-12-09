import { randomUUID } from 'node:crypto';
import type { ChatStreamEvent } from '@zhixin/shared';
import { isAiEnabled } from '../../config';
import { nowIso } from '../../lib/http';
import { sessionStore } from '../../store/memory';
import { CRISIS_REPLY, buildMockReply, detectCrisis } from './mock-provider';
import { streamLlmReply } from './llm-provider';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function toChunks(text: string, size = 3): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}

export interface ChatStreamParams {
  sessionId?: string;
  content: string;
  emit: (event: ChatStreamEvent) => void;
  signal: AbortSignal;
}

export async function runChatStream(params: ChatStreamParams): Promise<void> {
  const { content, emit, signal } = params;
  const session = sessionStore.getOrCreate(params.sessionId);

  sessionStore.append(session.id, {
    id: randomUUID(),
    role: 'user',
    content,
    createdAt: nowIso(),
  });

  const messageId = randomUUID();
  emit({ type: 'start', sessionId: session.id, messageId });

  let full = '';

  try {
    if (detectCrisis(content)) {
      // 安全优先：危机语境不走模型，固定应答
      for (const chunk of toChunks(CRISIS_REPLY, 4)) {
        if (signal.aborted) return;
        full += chunk;
        emit({ type: 'delta', messageId, text: chunk });
        await sleep(18);
      }
    } else if (isAiEnabled()) {
      await streamLlmReply({
        history: session.messages.slice(0, -1),
        input: content,
        signal,
        onDelta: (text) => {
          full += text;
          emit({ type: 'delta', messageId, text });
        },
      });
    } else {
      const reply = buildMockReply(content);
      for (const chunk of toChunks(reply)) {
        if (signal.aborted) return;
        full += chunk;
        emit({ type: 'delta', messageId, text: chunk });
        await sleep(16);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    emit({ type: 'error', code: 'CHAT_STREAM_FAILED', message });
    return;
  }

  if (signal.aborted) return;

  sessionStore.append(session.id, {
    id: messageId,
    role: 'assistant',
    content: full,
    createdAt: nowIso(),
  });

  emit({ type: 'done', messageId, sessionId: session.id });
}
