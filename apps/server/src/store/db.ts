import { randomUUID } from 'node:crypto';
import type {
  AppSettings,
  CircleKey,
  Entitlement,
  ImportRecord,
  Material,
  Memory,
  Order,
  Person,
  PlanItem,
  RefundRequest,
  Scope,
  UsageRecord,
} from '@zhixin/shared';
import { DEFAULT_SETTINGS } from '@zhixin/shared';
import { bindSnapshot, readState } from './persist';

/* ---------------- 日期工具（本地时区） ---------------- */

const pad = (value: number): string => String(value).padStart(2, '0');

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(): string {
  return dayKey(new Date());
}

/** 相对今天偏移 n 天 */
export function shiftDay(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/* ---------------- 种子：人物 ---------------- */

const PEOPLE: Person[] = [
  {
    id: 'p_lin',
    name: '林悦',
    aliases: ['悦悦'],
    initial: '悦',
    tone: 'cool',
    primaryCircle: 'classmate',
    circles: ['classmate', 'hobby', 'friend'],
    tags: ['大学同学', '跑团'],
    scope: 'personal',
    summary: '大学同班，毕业后同城；一起跑周三的滨江夜跑。最近在准备搬家，情绪有点紧。',
    preferences: ['喜欢绿植，尤其是好养的龟背竹', '喝美式，不加糖'],
    taboos: ['花生过敏'],
    birthday: '12-18',
    nextAction: '确认周六搬家是否需要搭把手',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-2),
  },
  {
    id: 'p_mom',
    name: '妈妈',
    aliases: ['妈', '母亲'],
    initial: '妈',
    tone: 'rose',
    primaryCircle: 'family',
    circles: ['family'],
    tags: ['家人'],
    scope: 'personal',
    summary: '住老家，膝盖有旧伤，天冷会疼。不喜欢被反复劝去医院。',
    preferences: ['爱吃桂花糕', '喜欢看家庭剧'],
    taboos: ['不愿提膝盖手术'],
    birthday: '03-02',
    nextAction: '下周三复查，提前一天提醒',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-4),
  },
  {
    id: 'p_chen',
    name: '陈墨',
    aliases: ['陈总'],
    initial: '陈',
    tone: 'sand',
    primaryCircle: 'life',
    circles: ['life'],
    tags: ['客户', '合作伙伴'],
    scope: 'work',
    company: '远望智能',
    title: '采购负责人',
    summary: '远望智能采购负责人，偏好先看方案再看报价；决策链上还有一位技术副总。',
    preferences: ['关注交付周期', '喜欢一页纸结论'],
    taboos: ['不接受口头承诺账期'],
    nextAction: '周五前发方案第二版与排期',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-1),
  },
  {
    id: 'p_zhou',
    name: '周野',
    aliases: ['野哥'],
    initial: '周',
    tone: 'warm',
    primaryCircle: 'friend',
    circles: ['friend'],
    tags: ['朋友', '创业者'],
    scope: 'personal',
    summary: '大学室友，在做一家小硬件公司。最近在跑融资，压力大但不太说。',
    preferences: ['喜欢精酿，偏爱 IPA', '周末会去爬山'],
    taboos: ['不喜欢被问融资进度'],
    nextAction: '找机会约一次爬山，别问融资',
    attention: 'quiet',
    confirmed: true,
    lastContactAt: shiftDay(-9),
  },
  {
    id: 'p_su',
    name: '苏晚',
    aliases: [],
    initial: '苏',
    tone: 'mint',
    primaryCircle: 'hobby',
    circles: ['hobby'],
    tags: ['读书会'],
    scope: 'personal',
    summary: '周四读书会认识的编辑，偏爱非虚构；最近在考虑换工作。',
    preferences: ['非虚构、纪实类', '手冲咖啡'],
    taboos: [],
    nextAction: '把她提过的那本《扫地出门》记进素材',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-6),
  },
  {
    id: 'p_wang',
    name: '王工',
    aliases: ['老王', '小王'],
    initial: '王',
    tone: 'cool',
    primaryCircle: 'life',
    circles: ['life'],
    tags: ['同事'],
    scope: 'work',
    company: '本公司',
    title: '后端负责人',
    summary: '同组后端负责人，正在带新人；对排期敏感，沟通最好给明确时间点。',
    preferences: ['喜欢先看接口文档'],
    taboos: ['讨厌临时改需求'],
    nextAction: '同步新人排期',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-1),
  },
  {
    id: 'p_wangzi',
    name: '王梓',
    aliases: ['小王'],
    initial: '梓',
    tone: 'sand',
    primaryCircle: 'life',
    circles: ['life'],
    tags: ['客户'],
    scope: 'work',
    company: '启明数据',
    title: '项目经理',
    summary: '启明数据项目经理，推进节奏快，习惯在群里直接确认。',
    preferences: ['喜欢结论先行'],
    taboos: [],
    nextAction: '确认验收时间',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-3),
  },
  {
    id: 'p_li',
    name: '李阿姨',
    aliases: ['李姐'],
    initial: '李',
    tone: 'sand',
    primaryCircle: 'life',
    circles: ['life'],
    tags: ['邻居', '花店'],
    scope: 'personal',
    summary: '楼下花店老板，女儿今年高考。常给打折，也会提醒节气。',
    preferences: ['女儿今年高考', '喜欢有人夸她的月季'],
    taboos: [],
    nextAction: '高考出分后问候一句',
    attention: 'normal',
    confirmed: true,
    lastContactAt: shiftDay(-12),
  },
  {
    id: 'p_gu',
    name: '顾言',
    aliases: [],
    initial: '顾',
    tone: 'ink',
    primaryCircle: 'unsorted',
    circles: ['unsorted'],
    tags: ['来源待补'],
    scope: 'personal',
    summary: '上周饭局上提到过一次，只知道在做设计，还没确认关系类型。',
    preferences: [],
    taboos: [],
    attention: 'normal',
    confirmed: false,
    lastContactAt: shiftDay(-5),
  },
];

/* ---------------- 种子：记忆 ---------------- */

const MEMORIES: Memory[] = [
  {
    id: 'm_1',
    personId: 'p_lin',
    kind: 'preference',
    content: '喜欢绿植，尤其是好养的龟背竹',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-20),
  },
  {
    id: 'm_2',
    personId: 'p_lin',
    kind: 'fact',
    content: '花生过敏，点外卖要避开',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-18),
  },
  {
    id: 'm_3',
    personId: 'p_lin',
    kind: 'promise',
    content: '答应周六帮她搬家',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-2),
  },
  {
    id: 'm_4',
    personId: 'p_mom',
    kind: 'fact',
    content: '膝盖有旧伤，阴雨天会疼',
    source: '手动',
    confirmed: true,
    createdAt: shiftDay(-40),
  },
  {
    id: 'm_5',
    personId: 'p_mom',
    kind: 'preference',
    content: '爱吃桂花糕，不要太甜的那种',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-30),
  },
  {
    id: 'm_6',
    personId: 'p_chen',
    kind: 'fact',
    content: '决策前要一页纸结论，报价放最后',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-7),
  },
  {
    id: 'm_7',
    personId: 'p_zhou',
    kind: 'fact',
    content: '正在跑融资，不喜欢被追问进度',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-9),
  },
  {
    id: 'm_8',
    personId: 'p_su',
    kind: 'preference',
    content: '偏爱非虚构，最近在读《扫地出门》',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-6),
  },
  {
    id: 'm_9',
    personId: 'p_li',
    kind: 'fact',
    content: '女儿今年高考，六月出分',
    source: '对话',
    confirmed: true,
    createdAt: shiftDay(-12),
  },
  {
    id: 'm_10',
    personId: 'p_gu',
    kind: 'fact',
    content: '做设计，具体方向未知',
    source: '对话',
    confirmed: false,
    createdAt: shiftDay(-5),
  },
];

/* ---------------- 种子：事项 ---------------- */

function item(input: Omit<PlanItem, 'id' | 'createdAt'> & { id?: string }): PlanItem {
  return { id: input.id ?? randomUUID(), createdAt: nowIso(), ...input };
}

const ITEMS: PlanItem[] = [
  item({
    id: 'e_1',
    title: '把搬家时间发给林悦',
    personId: 'p_lin',
    personName: '林悦',
    scope: 'personal',
    source: 'user',
    status: 'pending',
    date: todayKey(),
    time: '09:30',
    allDay: false,
    note: '她昨天问过一次，别拖到晚上',
  }),
  item({
    id: 'e_2',
    title: '给周野回一条问候，别问融资',
    personId: 'p_zhou',
    personName: '周野',
    scope: 'personal',
    source: 'ai',
    status: 'pending',
    date: todayKey(),
    allDay: true,
    reason: '你们上次联系已 9 天，且他最近压力大；建议只问候近况',
      tone: 'care',
  }),
  item({
    id: 'e_3',
    title: '陈墨方案第二版回访',
    personId: 'p_chen',
    personName: '陈墨',
    scope: 'work',
    source: 'user',
    status: 'pending',
    date: todayKey(),
    time: '15:00',
    allDay: false,
      tone: 'work',
  }),
  item({
    id: 'e_4',
    title: '给妈妈打电话',
    personId: 'p_mom',
    personName: '妈妈',
    scope: 'personal',
    source: 'user',
    status: 'done',
    date: todayKey(),
    time: '20:00',
    allDay: false,
  }),
  item({
    id: 'e_5',
    title: '确认周六搬家要不要搭把手',
    personId: 'p_lin',
    personName: '林悦',
    scope: 'personal',
    source: 'promise',
    status: 'pending',
    date: shiftDay(1),
    allDay: true,
  }),
  item({
    id: 'e_6',
    title: '妈妈膝盖复查',
    personId: 'p_mom',
    personName: '妈妈',
    scope: 'personal',
    source: 'user',
    status: 'pending',
    date: shiftDay(3),
    time: '09:00',
    allDay: false,
    note: '提前一天提醒她带医保卡',
  }),
  item({
    id: 'e_7',
    title: '王工新人排期同步',
    personId: 'p_wang',
    personName: '王工',
    scope: 'work',
    source: 'user',
    status: 'pending',
    date: shiftDay(2),
    time: '11:00',
    allDay: false,
  }),
  item({
    id: 'e_8',
    title: '苏晚读书会（非虚构专场）',
    personId: 'p_su',
    personName: '苏晚',
    scope: 'personal',
    source: 'user',
    status: 'pending',
    date: shiftDay(5),
    time: '19:30',
    allDay: false,
  }),
  item({
    id: 'e_9',
    title: '林悦生日，提前想好礼物',
    personId: 'p_lin',
    personName: '林悦',
    scope: 'personal',
    source: 'ai',
    status: 'pending',
    date: shiftDay(9),
    allDay: true,
    reason: '档案记录生日 12-18；她喜欢绿植，素材库里有养护手册',
      tone: 'birthday',
  }),
  item({
    id: 'e_10',
    title: '寄出桂花糕礼盒',
    personId: 'p_mom',
    personName: '妈妈',
    scope: 'personal',
    source: 'user',
    status: 'done',
    date: shiftDay(-2),
    allDay: true,
  }),
  item({
    id: 'e_11',
    title: '启明数据验收时间确认',
    personId: 'p_wangzi',
    personName: '王梓',
    scope: 'work',
    source: 'user',
    status: 'pending',
    date: shiftDay(6),
    time: '14:00',
    allDay: false,
  }),
  item({
    id: 'e_12',
    title: '整理 Q4 客户回访清单',
    scope: 'work',
    source: 'ai',
    status: 'pending',
    date: shiftDay(12),
    allDay: true,
    reason: '三个工作关系超过两周未联系，建议合并成一次回访',
      tone: 'work',
  }),
  item({
    id: 'e_13',
    title: '给李阿姨的月季拍张照',
    personId: 'p_li',
    personName: '李阿姨',
    scope: 'personal',
    source: 'user',
    status: 'pending',
    date: shiftDay(-1),
    allDay: true,
  }),
  /* D 版 H09「待安排」：尚未定日期，不进入日历 */
  item({
    id: 'e_14',
    title: '和林悦确认搬家时间',
    personId: 'p_lin',
    personName: '林悦',
    scope: 'personal',
    source: 'promise',
    status: 'pending',
    date: todayKey(),
    allDay: true,
    undated: true,
    note: '她说这周会定下来，等她消息',
      tone: 'care',
  }),
  item({
    id: 'e_15',
    title: '和周野约一次爬山',
    personId: 'p_zhou',
    personName: '周野',
    scope: 'personal',
    source: 'ai',
    status: 'pending',
    date: todayKey(),
    allDay: true,
    undated: true,
    reason: '你们已 9 天没联系，他最近压力大；一起爬山比问融资更合适',
      tone: 'care',
  }),
];

/* ---------------- 种子：导入记录 ---------------- */

const IMPORTS: ImportRecord[] = [
  {
    id: 'im_1',
    title: '微信聊天截图',
    channel: '对话导入 · 3 张',
    status: 'done',
    at: shiftDay(0),
    added: 3,
  },
  {
    id: 'im_2',
    title: '工作会谈文本',
    channel: '会议记录 · 1 份',
    status: 'pending',
    at: shiftDay(-1),
    added: 1,
    issue: '有 1 处人物歧义待确认',
  },
  {
    id: 'im_3',
    title: '生日提醒备忘',
    channel: '手动录入',
    status: 'done',
    at: shiftDay(-7),
    added: 2,
  },
];

/* ---------------- 种子：素材 ---------------- */

const MATERIALS: Material[] = [
  {
    id: 'ma_1',
    title: '绿植养护手册（电子版）',
    tags: ['绿植', '礼物候选'],
    personIds: ['p_lin'],
    note: '林悦提过想要好养的品种',
    createdAt: shiftDay(-14),
  },
  {
    id: 'ma_2',
    title: '手工陶瓷杯',
    tags: ['手作', '礼物候选'],
    personIds: ['p_lin', 'p_mom'],
    note: '市集买的，杯型偏厚',
    createdAt: shiftDay(-10),
  },
  {
    id: 'ma_3',
    title: '桂花糕礼盒（低糖）',
    tags: ['食品', '已送出'],
    personIds: ['p_mom'],
    createdAt: shiftDay(-2),
  },
  {
    id: 'ma_4',
    title: '精酿兑换券',
    tags: ['酒', '礼物候选'],
    personIds: ['p_zhou'],
    note: 'IPA 偏好，别送拉格',
    createdAt: shiftDay(-8),
  },
];

/* ---------------- 运行期存储 ---------------- */

export const db = {
  people: [...PEOPLE],
  memories: [...MEMORIES],
  items: [...ITEMS],
  materials: [...MATERIALS],
  imports: [...IMPORTS],
  settings: { ...DEFAULT_SETTINGS } as AppSettings,
  orders: [] as Order[],
  refunds: [] as RefundRequest[],
  usages: [] as UsageRecord[],
  trial: {
    id: 'ent_trial',
    source: 'trial',
    productId: 'trial',
    total: 10,
    used: 3,
    reserved: 0,
    startAt: shiftDay(-14),
    endAt: null,
    status: 'ACTIVE',
  } as Entitlement,
  paid: null as Entitlement | null,
  /** 幂等缓存：同一 key 直接返回上次结果，不重复建档/扣次 */
  idempotency: new Map<string, unknown>(),
  /** 每次对话任务的变更集，用于「撤销本次变更」 */
  journals: new Map<string, { ops: UndoOp[]; undone: boolean; idempotencyKey?: string }>(),
};

/* ---------------- 持久化：启动时水合，退出前落盘 ---------------- */

const saved = readState();
if (saved) {
  db.people = saved.people;
  db.memories = saved.memories;
  db.items = saved.items;
  db.materials = saved.materials;
  db.imports = saved.imports;
  db.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
  db.orders = saved.orders;
  db.refunds = saved.refunds;
  db.usages = saved.usages;
  db.trial = saved.trial ?? db.trial;
  db.paid = saved.paid ?? null;
}

bindSnapshot(() => ({
  version: 1,
  savedAt: nowIso(),
  people: db.people,
  memories: db.memories,
  items: db.items,
  materials: db.materials,
  imports: db.imports,
  settings: db.settings,
  orders: db.orders,
  refunds: db.refunds,
  usages: db.usages,
  trial: db.trial,
  paid: db.paid,
}));

/* ---------------- 查询辅助 ---------------- */

export function findPerson(id: string): Person | undefined {
  return db.people.find((person) => person.id === id);
}

export function findPersonByName(text: string): Person | undefined {
  return db.people.find(
    (person) => text.includes(person.name) || person.aliases.some((alias) => text.includes(alias)),
  );
}

/** 返回所有被提及的人（用于同名歧义判断） */
export function matchPersons(text: string): Person[] {
  return db.people.filter(
    (person) => text.includes(person.name) || person.aliases.some((alias) => text.includes(alias)),
  );
}

/* ---------------- 变更日志（供 PRD A03「撤销本次变更」使用） ---------------- */

export type UndoOp =
  | { kind: 'memory.add'; id: string }
  | { kind: 'item.add'; id: string }
  | { kind: 'material.add'; id: string };

/** 当前正在记账的变更集；由 withJournal 在同步流程内置入，写函数自动登记 */
let activeJournal: UndoOp[] | null = null;

export function withJournal<T>(run: () => T): { value: T; ops: UndoOp[] } {
  const ops: UndoOp[] = [];
  const previous = activeJournal;
  activeJournal = ops;
  try {
    const value = run();
    return { value, ops };
  } finally {
    activeJournal = previous;
  }
}

function record(op: UndoOp): void {
  activeJournal?.push(op);
}

/** 逆序回退一组变更；返回实际回退的条数。不触碰变更集之外的既有数据。 */
export function revertOps(ops: UndoOp[]): number {
  let reverted = 0;
  for (const op of [...ops].reverse()) {
    if (op.kind === 'memory.add') {
      const index = db.memories.findIndex((memory) => memory.id === op.id);
      if (index >= 0) {
        db.memories.splice(index, 1);
        reverted += 1;
      }
    } else if (op.kind === 'item.add') {
      const index = db.items.findIndex((item) => item.id === op.id);
      if (index >= 0) {
        db.items.splice(index, 1);
        reverted += 1;
      }
    } else {
      const index = db.materials.findIndex((material) => material.id === op.id);
      if (index >= 0) {
        db.materials.splice(index, 1);
        reverted += 1;
      }
    }
  }
  return reverted;
}

export function addMemory(input: Omit<Memory, 'id' | 'createdAt'>): Memory {
  const memory: Memory = { id: randomUUID(), createdAt: nowIso(), ...input };
  db.memories.unshift(memory);
  record({ kind: 'memory.add', id: memory.id });
  return memory;
}

export function addItem(input: Omit<PlanItem, 'id' | 'createdAt'>): PlanItem {
  const created: PlanItem = { id: randomUUID(), createdAt: nowIso(), ...input };
  db.items.unshift(created);
  record({ kind: 'item.add', id: created.id });
  return created;
}

export function addPerson(input: Omit<Person, 'id'>): Person {
  const person: Person = { id: randomUUID(), ...input };
  db.people.unshift(person);
  return person;
}

export function addMaterial(input: Omit<Material, 'id' | 'createdAt'>): Material {
  const material: Material = { id: randomUUID(), createdAt: nowIso(), ...input };
  db.materials.unshift(material);
  record({ kind: 'material.add', id: material.id });
  return material;
}

export function personsByCircle(): Record<CircleKey, Person[]> {
  const buckets = {} as Record<CircleKey, Person[]>;
  for (const person of db.people) {
    if (person.scope !== 'personal') continue;
    const key = person.primaryCircle;
    buckets[key] = [...(buckets[key] ?? []), person];
  }
  return buckets;
}

export function personalPersons(): Person[] {
  return db.people.filter((person) => person.scope === 'personal');
}

export function workPersons(): Person[] {
  return db.people.filter((person) => person.scope === 'work');
}

export function scopeFilter(scope: Scope): boolean {
  return scope === 'personal' || scope === 'work';
}
