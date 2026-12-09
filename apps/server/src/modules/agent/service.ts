import { randomUUID } from 'node:crypto';
import type {
  AgentMessageRequest,
  AgentQuota,
  AgentStreamEvent,
  AgentTaskResult,
  AgentUndoResult,
} from '@zhixin/shared';
import { activeEntitlement, commitQuota, releaseQuota, remainingOf, reserveQuota } from '../billing/service';
import { db, revertOps, withJournal } from '../../store/db';
import { extractAndApply } from './extract';

export interface PreparedTask {
  taskId: string;
  cached?: AgentTaskResult;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function quotaSnapshot(): AgentQuota {
  const entitlement = activeEntitlement() ?? db.trial;
  return {
    source: entitlement.source,
    remaining: remainingOf(entitlement),
    total: entitlement.total,
    charged: false,
  };
}

/**
 * 幂等 + 额度预约。
 * 同一 idempotencyKey 直接返回上次结果，不重复建档、不重复扣次。
 */
export function prepareTask(input: AgentMessageRequest): PreparedTask {
  const cached = db.idempotency.get(input.idempotencyKey) as AgentTaskResult | undefined;
  if (cached) return { taskId: cached.taskId, cached };

  const taskId = randomUUID();
  reserveQuota(taskId);
  return { taskId };
}

export async function streamTask(
  prepared: PreparedTask,
  input: AgentMessageRequest,
  emit: (event: AgentStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  emit({ type: 'start', taskId: prepared.taskId });

  if (prepared.cached) {
    for (const chunk of chunkText(prepared.cached.reply)) {
      if (signal.aborted) return;
      emit({ type: 'delta', text: chunk });
      await sleep(10);
    }
    emit({ type: 'result', result: { ...prepared.cached, quota: { ...quotaSnapshot(), charged: false } } });
    return;
  }

  try {
    /** 在变更日志上下文里执行抽取：addMemory/addItem/addMaterial 会自动登记，供撤销回退 */
    const { value: outcome, ops } = withJournal(() => extractAndApply(input.content, input.personId));

    for (const chunk of chunkText(outcome.reply)) {
      if (signal.aborted) return;
      emit({ type: 'delta', text: chunk });
      await sleep(14);
    }

    commitQuota(prepared.taskId);

    const entitlement = activeEntitlement() ?? db.trial;
    const result: AgentTaskResult = {
      taskId: prepared.taskId,
      reply: outcome.reply,
      effects: outcome.effects,
      quota: {
        source: entitlement.source,
        remaining: remainingOf(entitlement),
        total: entitlement.total,
        charged: true,
      },
    };

    db.journals.set(prepared.taskId, { ops, undone: false, idempotencyKey: input.idempotencyKey });
    db.idempotency.set(input.idempotencyKey, result);
    emit({ type: 'result', result });
  } catch (error) {
    releaseQuota(prepared.taskId);
    emit({
      type: 'error',
      code: 'AGENT_FAILED',
      message: error instanceof Error ? error.message : '整理失败，未扣次数',
    });
  }
}

/**
 * PRD A03：撤销以本次变更为单位。
 * 回退该任务自动新增的记录，并让同一幂等键的缓存失效；此前已生效的其他记忆不动。
 * 不退还已扣次数（次数记在「对话完成」上，撤销只回退数据）。
 */
export function undoTask(taskId: string): AgentUndoResult | null {
  const entry = db.journals.get(taskId);
  if (!entry) return null;
  if (entry.undone) return { taskId, reverted: 0, alreadyUndone: true };

  const reverted = revertOps(entry.ops);
  entry.undone = true;
  entry.ops = [];
  if (entry.idempotencyKey) db.idempotency.delete(entry.idempotencyKey);
  return { taskId, reverted, alreadyUndone: false };
}

function chunkText(text: string, size = 3): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
  return chunks;
}
