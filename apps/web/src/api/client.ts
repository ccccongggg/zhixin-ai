import type {
  Account,
  AgentQuota,
  AgentStreamEvent,
  AgentTaskResult,
  AgentUndoResult,
  ApiResult,
  BillingSummary,
  HomePayload,
  HomeQuery,
  Order,
  Person,
  PersonDetail,
  RefundRequest,
  RelationsPayload,
  Scope,
  ScopeFilter,
} from '@zhixin/shared';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  /** 无 body 的请求（如 POST /billing/orders）不能带 JSON content-type，
   *  Fastify 会以 FST_ERR_CTP_EMPTY_JSON_BODY 直接 400。 */
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
  if (init?.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', '网络连接失败，请确认后端已启动');
  }

  let payload: ApiResult<T> | null = null;
  try {
    payload = (await response.json()) as ApiResult<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || payload.ok === false) {
    if (payload && payload.ok === false) {
      throw new ApiError(payload.error.code, payload.error.message, response.status);
    }
    throw new ApiError('HTTP_ERROR', `请求失败（${response.status}）`, response.status);
  }

  return payload.data;
}

export const api = {
  health: () => request<{ ai: string; billingProvider: string; version: string }>('/api/health'),

  account: () => request<Account>('/api/account'),

  relations: () => request<RelationsPayload>('/api/relations'),

  persons: (scope?: Scope, q?: string) => {
    const params = new URLSearchParams();
    if (scope) params.set('scope', scope);
    if (q) params.set('q', q);
    const query = params.toString();
    return request<Person[]>(`/api/persons${query ? `?${query}` : ''}`);
  },

  person: (id: string) => request<PersonDetail>(`/api/persons/${id}`),

  pendingMemories: () =>
    request<(import('@zhixin/shared').Memory & { personName: string })[]>('/api/memories/pending'),

  materials: () => request<import('@zhixin/shared').Material[]>('/api/materials'),

  patchPerson: (id: string, body: { attention?: 'normal' | 'quiet'; primaryCircle?: string }) =>
    request<Person>(`/api/persons/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  home: (query: HomeQuery) => {
    const params = new URLSearchParams({
      layout: query.layout,
      scale: query.scale,
      filter: query.filter,
      anchor: query.anchor,
    });
    return request<HomePayload>(`/api/home?${params.toString()}`);
  },

  setItemStatus: (id: string, status: 'pending' | 'done' | 'ignored' | 'cancelled') =>
    request<unknown>(`/api/items/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  agentQuota: () => request<AgentQuota>('/api/agent/quota'),
  undoAgentTask: (taskId: string) =>
    request<AgentUndoResult>(`/api/agent/tasks/${taskId}/undo`, { method: 'POST' }),

  billingSummary: () => request<BillingSummary>('/api/billing/summary'),

  createOrder: () => request<Order>('/api/billing/orders', { method: 'POST' }),

  getOrder: (outTradeNo: string) => request<Order>(`/api/billing/orders/${outTradeNo}`),

  mockPay: (outTradeNo: string) =>
    request<Order>('/api/billing/mock/pay', {
      method: 'POST',
      body: JSON.stringify({ outTradeNo }),
    }),

  requestRefund: (orderId: string, reason: string) =>
    request<RefundRequest>('/api/billing/refund-requests', {
      method: 'POST',
      body: JSON.stringify({ orderId, reason }),
    }),
};

/** 筛选器的类型守卫，供视图层使用 */
export function toFilter(value: string): ScopeFilter {
  return value === 'personal' || value === 'work' ? value : 'all';
}

export interface AgentStreamHandlers {
  onStart: () => void;
  onDelta: (text: string) => void;
  onResult: (result: AgentTaskResult) => void;
  onError: (message: string) => void;
}

export async function streamAgent(
  payload: { content: string; idempotencyKey: string; personId?: string; scope?: Scope },
  handlers: AgentStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('/api/agent/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    let message = `整理失败（${response.status}）`;
    let code = 'AGENT_REJECTED';
    try {
      const body = (await response.json()) as ApiResult<unknown>;
      if (!body.ok) {
        message = body.error.message;
        code = body.error.code;
      }
    } catch {
      // 非 JSON 响应
    }
    throw new ApiError(code, message, response.status);
  }

  if (!response.body) throw new ApiError('STREAM_FAILED', '服务未返回流式响应');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const line = frame.split('\n').find((entry) => entry.startsWith('data:'));
      if (!line) continue;

      let event: AgentStreamEvent;
      try {
        event = JSON.parse(line.slice(5).trim()) as AgentStreamEvent;
      } catch {
        continue;
      }

      if (event.type === 'start') handlers.onStart();
      else if (event.type === 'delta') handlers.onDelta(event.text);
      else if (event.type === 'result') handlers.onResult(event.result);
      else if (event.type === 'error') handlers.onError(event.message);
    }
  }
}
