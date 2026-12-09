import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ChatStreamEvent } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { sessionStore } from '../../store/memory';
import { runChatStream } from './service';

const sendSchema = z.object({
  sessionId: z.string().uuid().optional(),
  content: z.string().trim().min(1, '说点什么吧').max(2000, '一次最多 2000 字'),
});

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.get('/chat/sessions', async () => ok(sessionStore.list()));

  app.post('/chat/sessions', async (_request, reply) => {
    const session = sessionStore.create();
    return reply.code(201).send(ok(session));
  });

  app.get<{ Params: { id: string } }>('/chat/sessions/:id', async (request, reply) => {
    const session = sessionStore.get(request.params.id);
    if (!session) return reply.code(404).send(fail('SESSION_NOT_FOUND', '会话不存在'));
    return ok(session);
  });

  app.post('/chat/stream', async (request, reply) => {
    const parsed = sendSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_BODY', '请求格式不正确', parsed.error.flatten()));
    }

    const controller = new AbortController();
    // 注意：request.raw 的 'close' 在请求体读完后就会触发，不能用来判断客户端断开；
    // 必须监听响应流（reply.raw）的 close。
    reply.raw.on('close', () => controller.abort());

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.hijack();

    const emit = (event: ChatStreamEvent) => {
      if (reply.raw.writableEnded) return;
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await runChatStream({
        sessionId: parsed.data.sessionId,
        content: parsed.data.content,
        emit,
        signal: controller.signal,
      });
    } finally {
      if (!reply.raw.writableEnded) reply.raw.end();
    }
  });
}
