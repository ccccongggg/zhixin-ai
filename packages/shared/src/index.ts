/**
 * 前后端共享契约（单一事实来源）
 *
 * 规则：
 * - 只放「类型」与「常量」，不放业务逻辑与运行时依赖。
 * - 支付相关类型由支付会话维护；新增字段只追加，不改名/删旧字段。
 */

export const API_PREFIX = '/api';

/** 心情标签（首页打卡用，PRD 到位后按需替换） */
export type MoodKey = 'calm' | 'low' | 'anxious' | 'happy' | 'angry' | 'tired';

export interface MoodOption {
  key: MoodKey;
  label: string;
  emoji: string;
  /** 用于卡片底色，前端 token 里取 */
  tone: 'warm' | 'cool' | 'sand' | 'mint' | 'rose' | 'ink';
}

export const MOOD_OPTIONS: MoodOption[] = [
  { key: 'calm', label: '平静', emoji: '🌿', tone: 'mint' },
  { key: 'low', label: '低落', emoji: '🌧️', tone: 'cool' },
  { key: 'anxious', label: '焦虑', emoji: '💭', tone: 'sand' },
  { key: 'happy', label: '开心', emoji: '☀️', tone: 'warm' },
  { key: 'angry', label: '生气', emoji: '🔥', tone: 'rose' },
  { key: 'tired', label: '疲惫', emoji: '🌙', tone: 'ink' },
];

/** ---------- 对话 ---------- */

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

/** SSE 事件（每条 data 为一个 JSON，type 区分） */
export type ChatStreamEvent =
  | { type: 'start'; sessionId: string; messageId: string }
  | { type: 'delta'; messageId: string; text: string }
  | { type: 'done'; messageId: string; sessionId: string }
  | { type: 'error'; code: string; message: string };

export interface SendMessageRequest {
  sessionId?: string;
  content: string;
}

/** ---------- 心情打卡 ---------- */

export interface MoodEntry {
  id: string;
  /** yyyy-MM-dd（本地时区） */
  date: string;
  mood: MoodKey;
  note?: string;
  createdAt: string;
}

/** ---------- 支付 / 会员（契约归支付会话，骨架只读） ---------- */

export type PaymentProviderId = 'mock' | 'wechat' | 'alipay';

export type BillingPeriod = 'month' | 'quarter' | 'year' | 'once';

export interface Plan {
  id: string;
  name: string;
  /** 单位：分。前端一律按分转元展示，避免浮点误差 */
  priceCents: number;
  currency: 'CNY';
  period: BillingPeriod;
  tagline: string;
  highlights: string[];
  recommended?: boolean;
  /** 划线价（分），可选 */
  originalPriceCents?: number;
}

export type OrderStatus = 'created' | 'pending' | 'paid' | 'closed' | 'refunded';

export type PayChannel = 'h5' | 'jsapi' | 'native';

export interface CreateOrderRequest {
  planId: string;
  provider?: PaymentProviderId;
  channel?: PayChannel;
}

export interface Order {
  id: string;
  /** 商户订单号，对账主键 */
  outTradeNo: string;
  planId: string;
  planName: string;
  amountCents: number;
  currency: 'CNY';
  status: OrderStatus;
  provider: PaymentProviderId;
  createdAt: string;
  paidAt?: string;
  /** 渠道返回的支付参数（H5 跳转地址 / JSAPI 参数等），仅创建时下发 */
  payParams?: Record<string, unknown>;
}

export interface PaymentCallbackResult {
  ok: boolean;
  outTradeNo?: string;
  status?: OrderStatus;
  message?: string;
  raw?: unknown;
}

/** ---------- 用户 ---------- */

export interface Membership {
  planId: string;
  status: 'active' | 'expired' | 'none';
  expiresAt: string | null;
}

export interface UserProfile {
  id: string;
  nickname: string;
  avatar: string | null;
  membership: Membership;
  stats: {
    chatDays: number;
    messageCount: number;
    checkinStreak: number;
  };
}

/** ---------- 通用响应 ---------- */

export interface ApiOk<T> {
  ok: true;
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErr {
  ok: false;
  error: ApiErrorBody;
}

export type ApiResult<T> = ApiOk<T> | ApiErr;

export interface HealthPayload {
  status: 'ok';
  env: string;
  version: string;
  time: string;
  ai: 'mock' | 'live';
  paymentProvider: PaymentProviderId;
}
