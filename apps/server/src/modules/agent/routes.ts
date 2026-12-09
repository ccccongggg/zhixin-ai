import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AgentStreamEvent } from '@zhixin/shared';
import { fail, ok } from '../../lib/http';
import { BillingError } from '../billing/service';
import { prepareTask, quotaSnapshot, streamTask, undoTask } from './service';

const messageSchema = z.object({
  content: z.string().trim().min(1, '说点什么吧').max(2000, '一次最多 2000 字'),
  idempotencyKey: z.string().min(8, '缺少幂等键'),
  personId: z.string().optional(),
  scope: z.enum(['personal', 'work']).optional(),
});

export async function agentRoutes(app: FastifyInstance): Promise<void> {
  app.get('/agent/quota', async () => ok(quotaSnapshot()));

  /** 撤销一次对话带来的变更（PRD A03），重复调用幂等 */
  app.post('/agent/tasks/:taskId/undo', async (request, reply) => {
    const params = z.object({ taskId: z.string().min(4) }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send(fail('INVALID_BODY', '缺少任务标识', params.error.flatten()));
    }
    const result = undoTask(params.data.taskId);
    if (!result) return reply.code(404).send(fail('TASK_NOT_FOUND', '这次变更已不存在，可能已撤销'));
    return ok(result);
  });

  app.post('/agent/messages', async (request, reply) => {
    const parsed = messageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(fail('INVALID_BODY', '请求格式不正确', parsed.error.flatten()));
    }

    let prepared;
    try {
      prepared = prepareTask(parsed.data);
    } catch (error) {
      if (error instanceof BillingError) {
        return reply.code(error.statusCode).send(fail(error.code, error.message));
      }
      throw error;
    }

    const controller = new AbortController();
    reply.raw.on('close', () => controller.abort());

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.hijack();

    const emit = (event: AgentStreamEvent) => {
      if (reply.raw.writableEnded) return;
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await streamTask(prepared, parsed.data, emit, controller.signal);
    } finally {
      if (!reply.raw.writableEnded) reply.raw.end();
    }
  });
}
