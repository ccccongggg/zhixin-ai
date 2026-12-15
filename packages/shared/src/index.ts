/**
 * 知心AI V1.2 —— 前后端共享契约（单一事实来源）
 *
 * 依据《知心AI_PRD_V1.2_功能冻结版》与《支付接入与产品补充技术参考 R1.0》。
 * 规则：只放类型与常量，不放业务逻辑；新增字段只追加。
 */

export const API_PREFIX = '/api';

/* ---------------- 范围与生活圈 ---------------- */

export type Scope = 'personal' | 'work';
export type ScopeFilter = 'personal' | 'work' | 'all';

export type CircleKey = 'family' | 'friend' | 'classmate' | 'hobby' | 'life' | 'unsorted';

export interface CircleMeta {
  key: CircleKey;
  name: string;
  hint: string;
  tone: 'rose' | 'warm' | 'cool' | 'mint' | 'sand' | 'ink';
}

/** PRD：六个默认区，首版不新增自定义区 */
export const CIRCLES: CircleMeta[] = [
  { key: 'family', name: '家人与亲人', hint: '伴侣、父母、子女与其他亲属', tone: 'rose' },
  { key: 'friend', name: '朋友', hint: '明确称得上朋友的人', tone: 'warm' },
  { key: 'classmate', name: '同学', hint: '学校、班级、培训的同窗', tone: 'cool' },
  { key: 'hobby', name: '兴趣伙伴', hint: '跑团、读书会、游戏搭子', tone: 'mint' },
  { key: 'life', name: '生活往来', hint: '邻居、店主、长期服务往来', tone: 'sand' },
  { key: 'unsorted', name: '待归类', hint: '已确认但缺主归属', tone: 'ink' },
];

export const CIRCLE_LABEL: Record<CircleKey, string> = CIRCLES.reduce(
  (acc, circle) => ({ ...acc, [circle.key]: circle.name }),
  {} as Record<CircleKey, string>,
);

/* ---------------- 人物 ---------------- */

export type Attention = 'normal' | 'quiet';

export interface Person {
  id: string;
  name: string;
  aliases: string[];
  initial: string;
  tone: CircleMeta['tone'];
  /** 主归属唯一（导航位置），不等于真实关系 */
  primaryCircle: CircleKey;
  /** 多标签，可含多个圈子 */
  circles: CircleKey[];
  tags: string[];
  scope: Scope;
  company?: string;
  title?: string;
  summary: string;
  preferences: string[];
  taboos: string[];
  /** MM-DD 或 yyyy-MM-DD */
  birthday?: string;
  nextAction?: string;
  attention: Attention;
  confirmed: boolean;
  lastContactAt?: string;
}

export interface PersonDetail extends Person {
  memories: Memory[];
  items: PlanItem[];
  materials: Material[];
}

export interface CircleBucket {
  key: CircleKey;
  name: string;
  hint: string;
  tone: CircleMeta['tone'];
  persons: Person[];
}

export interface RelationsPayload {
  circles: CircleBucket[];
  work: Person[];
  counts: { personal: number; work: number; unsorted: number };
}

/* ---------------- 记忆 ---------------- */

export type MemoryKind = 'preference' | 'fact' | 'promise' | 'event';

export interface Memory {
  id: string;
  personId: string;
  kind: MemoryKind;
  content: string;
  /** 来源：对话、手动、示例 */
  source: string;
  confirmed: boolean;
  createdAt: string;
}

/* ---------------- 事项 ---------------- */

export type ItemStatus = 'pending' | 'done' | 'ignored' | 'cancelled';
export type ItemSource = 'user' | 'ai' | 'promise';

/**
 * 事项卡配色（D 版 P01–P06）：按事项内容识别，识别不了回退为「知信蓝」。
 * birthday = 暖杏 / care = 鼠尾草绿 / work = 知信蓝 / default = 知信蓝（未识别）
 */
export type CardTone = 'birthday' | 'care' | 'work' | 'default';

export const CARD_TONE_META: Record<CardTone, { name: string; fill: string; ink: string; swatch: string }> = {
  birthday: { name: '生日与纪念日', fill: '#F7D9BE', ink: '#7A4A1F', swatch: '#F7D9BE' },
  care: { name: '关怀与问候', fill: '#D4E5D5', ink: '#35543A', swatch: '#D4E5D5' },
  work: { name: '工作跟进', fill: '#B9C7F6', ink: '#2B3A7A', swatch: '#B9C7F6' },
  default: { name: '其他事项', fill: '#E4E8FB', ink: '#3A48C4', swatch: '#E4E8FB' },
};

export interface PlanItem {
  id: string;
  title: string;
  personId?: string;
  personName?: string;
  scope: Scope;
  source: ItemSource;
  status: ItemStatus;
  /** yyyy-MM-dd（本地时区） */
  date: string;
  /** HH:mm；无具体时刻不生成虚假时刻 */
  time?: string;
  allDay: boolean;
  /** AI 建议必须能说明理由，且不可伪装成用户待办 */
  reason?: string;
  note?: string;
  /** 单卡手动配色（P05）；未设置时按内容识别 */
  tone?: CardTone;
  /** 尚未定日期，进入「待安排」而不是日历；date 仅作为创建参考 */
  undated?: boolean;
  createdAt: string;
}

/** 事项详情：附带关联人物、生效配色、来源记忆 */
export interface ItemDetailPayload {
  item: PlanItem;
  person: Person | null;
  tone: CardTone;
  sourceMemory: Memory | null;
}

export interface ItemPatchBody {
  title?: string;
  date?: string;
  time?: string | null;
  allDay?: boolean;
  personId?: string | null;
  scope?: Scope;
  note?: string;
  tone?: CardTone;
  undated?: boolean;
  status?: ItemStatus;
}

export type HomeScale = 'day' | 'week' | 'month' | 'year';
export type HomeLayout = 'line' | 'box';

export interface HomeQuery {
  layout: HomeLayout;
  scale: HomeScale;
  filter: ScopeFilter;
  /** 所选日期 yyyy-MM-dd */
  anchor: string;
}

export interface HomeGroup {
  key: string;
  label: string;
  items: PlanItem[];
}

export interface HomePayload {
  layout: HomeLayout;
  scale: HomeScale;
  filter: ScopeFilter;
  anchor: string;
  today: string;
  groups: HomeGroup[];
  counts: {
    pending: number;
    done: number;
    aiSuggestion: number;
  };
}

/* ---------------- 素材 ---------------- */

export interface Material {
  id: string;
  title: string;
  tags: string[];
  personIds: string[];
  note?: string;
  createdAt: string;
}

/* ---------------- 智能体 ---------------- */

export type AgentIntent = 'record' | 'query' | 'advise' | 'gift' | 'business' | 'manage';

export type EffectType = 'person' | 'memory' | 'event' | 'material' | 'confirm';

export interface AgentEffect {
  type: EffectType;
  /** 结果卡上的短标签，如「记忆已保存」 */
  label: string;
  detail: string;
  personId?: string;
  personName?: string;
  status: 'saved' | 'pending';
}

export interface AgentQuota {
  source: 'trial' | 'paid';
  remaining: number;
  total: number;
  /** 本次是否扣次 */
  charged: boolean;
}

export interface AgentTaskResult {
  taskId: string;
  reply: string;
  effects: AgentEffect[];
  quota: AgentQuota;
}

export interface AgentMessageRequest {
  content: string;
  /** 幂等键：同一输入重试不重复建档、不重复扣次 */
  idempotencyKey: string;
  /** 从人物档案进入时携带上下文 */
  personId?: string;
  scope?: Scope;
}

export type AgentStreamEvent =
  | { type: 'start'; taskId: string }
  | { type: 'delta'; text: string }
  | { type: 'result'; result: AgentTaskResult }
  | { type: 'error'; code: string; message: string };

/** PRD A03：撤销以「本次变更」为单位，回退自动新增或更新，不删除此前有效记忆 */
export interface AgentUndoResult {
  taskId: string;
  /** 实际回退的记录条数 */
  reverted: number;
  /** 已撤销过再点一次返回 true，接口保持幂等 */
  alreadyUndone: boolean;
}

/* ---------------- 计费与权益 ---------------- */

/** PRD 冻结：9.90 元 / 30 天 / 100 次；首注册赠 10 次；无自动续费 */
export interface BillingProduct {
  id: string;
  name: string;
  priceCents: number;
  durationDays: number;
  quota: number;
  trialQuota: number;
  autoRenew: false;
  note: string;
}

export type OrderStatus = 'CREATED' | 'WAITING' | 'PAID' | 'CLOSED' | 'UNKNOWN';

export interface Order {
  id: string;
  outTradeNo: string;
  productId: string;
  productName: string;
  amountCents: number;
  currency: 'CNY';
  status: OrderStatus;
  provider: 'mock' | 'alipay';
  createdAt: string;
  paidAt?: string;
  /** 权益发放状态：已付款 ≠ 权益已交付 */
  entitlementStatus: 'PENDING' | 'ACTIVE' | 'NONE';
  payParams?: Record<string, unknown>;
}

export type EntitlementSource = 'trial' | 'paid';
export type EntitlementStatus = 'ACTIVE' | 'EXPIRED' | 'PENDING' | 'REVOKED';

export interface Entitlement {
  id: string;
  source: EntitlementSource;
  productId: string;
  total: number;
  used: number;
  reserved: number;
  startAt: string;
  /** 区间 [startAt, endAt)；试用为 null */
  endAt: string | null;
  status: EntitlementStatus;
}

export interface UsageRecord {
  id: string;
  taskId: string;
  source: EntitlementSource;
  amount: number;
  action: 'RESERVED' | 'COMMITTED' | 'RELEASED';
  createdAt: string;
  note?: string;
}

export type RefundStatus = 'REQUESTED' | 'REVIEWING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';

export interface RefundRequest {
  id: string;
  orderId: string;
  reason: string;
  status: RefundStatus;
  createdAt: string;
}

export interface BillingSummary {
  product: BillingProduct;
  trial: Entitlement;
  paid: Entitlement | null;
  remaining: number;
  activeSource: EntitlementSource;
  orders: Order[];
  refunds: RefundRequest[];
}

/* ---------------- 账户 ---------------- */

export interface Account {
  id: string;
  nickname: string;
  initial: string;
  membership: string;
  stats: { people: number; memories: number; pendingReview: number; materials: number };
}

/* ---------------- 通用响应 ---------------- */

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
  billingProvider: 'mock' | 'alipay';
}

/* ---------------- 搜索（H08） ---------------- */

export type SearchKind = 'all' | 'person' | 'item' | 'memory' | 'material';

export interface SearchPayload {
  query: string;
  kind: SearchKind;
  persons: Person[];
  items: PlanItem[];
  memories: (Memory & { personName: string })[];
  materials: Material[];
  counts: { persons: number; items: number; memories: number; materials: number };
}

/* ---------------- 记忆审核（M03） ---------------- */

export interface ReviewPayload {
  pending: (Memory & { personName: string })[];
  handled: (Memory & { personName: string })[];
  counts: { pending: number; handled: number };
}

/* ---------------- 素材与心愿（M04） / 导入记录（M05） ---------------- */

export interface ImportRecord {
  id: string;
  title: string;
  channel: string;
  status: 'done' | 'pending';
  at: string;
  /** 新增或待确认条数 */
  added: number;
  issue?: string;
}

/* ---------------- 提醒与展示（M02） ---------------- */

export interface AppSettings {
  /** 首页默认展示：框状日历 / 线状时间轴 */
  homeLayout: HomeLayout;
  /** 站内提醒总开关 */
  remindInApp: boolean;
  /** 关系关怀建议 */
  careTips: boolean;
  /** 每周简报 */
  weeklyDigest: boolean;
  /** 卡片配色策略：跟随内容 / 统一知信蓝（P06） */
  cardPolicy: 'byContent' | 'uniform';
  /** 表达偏好 */
  tone: string;
  contactPreference: string;
  tags: string[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  homeLayout: 'box',
  remindInApp: true,
  careTips: true,
  weeklyDigest: false,
  cardPolicy: 'byContent',
  tone: '自然、简短，少用感叹号',
  contactPreference: '工作日晚上不提醒',
  tags: ['咖啡', '徒步', '读书'],
};

/* ---------------- 站内提醒（PRD V1.2） ---------------- */

/** 提醒种类：生日（提前3天/当天）、待办（提前1小时/到期）、关怀建议（每日≤3条） */
export type ReminderKind = 'birthday' | 'todo' | 'care';

export interface ReminderItem {
  id: string;
  kind: ReminderKind;
  /** 一句话提醒文案，直接展示 */
  title: string;
  /** 补充说明：来源、原因或建议动作 */
  detail?: string;
  /** 关联人物（有则展示头像/姓名） */
  personId?: string;
  personName?: string;
  /** 关联事项（有则点击进详情） */
  itemId?: string;
  /** 相对时刻标签：今天 / 明天 / 3 天后 / 1 小时后 / 已到期 */
  when: string;
  /** 排序权重，越小越靠前 */
  order: number;
}

export interface RemindersPayload {
  today: string;
  /** 总开关关闭时为 0，且不返回任何提醒 */
  items: ReminderItem[];
  counts: {
    total: number;
    birthday: number;
    todo: number;
    care: number;
  };
  /** 关怀建议是否被 careTips 开关关闭 */
  careEnabled: boolean;
}
