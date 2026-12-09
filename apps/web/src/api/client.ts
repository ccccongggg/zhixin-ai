import type {
  ApiResult,
  ChatStreamEvent,
  CreateOrderRequest,
  HealthPayload,
  MoodEntry,
  MoodKey,
  Order,
  Plan,
  UserProfile,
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
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', '网络连接失败，请确认后端服务已启动');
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
  health: () => request<HealthPayload>('/api/health'),

  me: () => request<UserProfile>('/api/me'),

  plans: () => request<Plan[]>('/api/payment/plans'),

  createOrder: (input: CreateOrderRequest) =>
    request<Order>('/api/payment/orders', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getOrder: (outTradeNo: string) =>
    request<Order>(`/api/payment/orders/${encodeURIComponent(outTradeNo)}`),

  mockPay: (outTradeNo: string) =>
    request<Order>('/api/payment/mock/pay', {
      method: 'POST',
      body: JSON.stringify({ outTradeNo }),
    }),

  todayMood: () => request<MoodEntry | null>('/api/mood/today'),

  recentMoods: () => request<MoodEntry[]>('/api/mood/recent'),

  saveMood: (mood: MoodKey, note?: string) =>
    request<MoodEntry>('/api/mood', {
      method: 'POST',
      body: JSON.stringify({ mood, note }),
    }),
};

export interface StreamHandlers {
  onStart: (sessionId: string, messageId: string) => void;
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

/** POST + SSE：EventSource 不支持 POST，这里手工解析事件流 */
export async function streamChat(
  payload: { sessionId?: string; content: string },
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new ApiError('STREAM_FAILED', `对话服务异常（${response.status}）`, response.status);
  }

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
      const line = frame.split('\n').find((item) => item.startsWith('data:'));
      if (!line) continue;

      let event: ChatStreamEvent;
      try {
        event = JSON.parse(line.slice(5).trim()) as ChatStreamEvent;
      } catch {
        continue;
      }

      if (event.type === 'start') handlers.onStart(event.sessionId, event.messageId);
      else if (event.type === 'delta') handlers.onDelta(event.text);
      else if (event.type === 'done') handlers.onDone();
      else if (event.type === 'error') handlers.onError(event.message);
    }
  }
}
