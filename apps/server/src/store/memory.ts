import { randomUUID } from 'node:crypto';
import type { ChatMessage, ChatSession } from '@zhixin/shared';

const sessions = new Map<string, ChatSession>();

export const sessionStore = {
  create(title = '新的倾诉'): ChatSession {
    const at = new Date().toISOString();
    const session: ChatSession = {
      id: randomUUID(),
      title,
      createdAt: at,
      updatedAt: at,
      messages: [],
    };
    sessions.set(session.id, session);
    return session;
  },

  get(id: string): ChatSession | undefined {
    return sessions.get(id);
  },

  getOrCreate(id?: string): ChatSession {
    if (id) {
      const existing = sessions.get(id);
      if (existing) return existing;
    }
    return this.create();
  },

  list(): ChatSession[] {
    return [...sessions.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  append(sessionId: string, message: ChatMessage): ChatSession {
    const session = sessions.get(sessionId);
    if (!session) throw new Error(`session not found: ${sessionId}`);
    session.messages.push(message);
    session.updatedAt = message.createdAt;
    if (session.title === '新的倾诉' && message.role === 'user') {
      session.title = message.content.slice(0, 16);
    }
    return session;
  },
};
