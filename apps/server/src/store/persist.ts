import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppSettings, Entitlement, ImportRecord, Material, Memory, Order, Person, PlanItem, RefundRequest, UsageRecord } from '@zhixin/shared';

/**
 * 本地持久化（骨架阶段的最小实现）
 *
 * 设计取舍：
 * - 单文件 JSON，整体快照，不做增量日志；数据量在千级以内，够用且零依赖。
 * - 写盘走「临时文件 + rename」，避免进程被杀时留下半个文件。
 * - 由 Fastify 的 onResponse 标记脏数据（只认非 GET），250ms 防抖合并写盘。
 * - 文件路径默认 apps/server/data/state.json，可用 ZHIXIN_DATA_FILE 覆盖。
 */

export interface PersistedState {
  version: number;
  savedAt: string;
  people: Person[];
  memories: Memory[];
  items: PlanItem[];
  materials: Material[];
  imports: ImportRecord[];
  settings: AppSettings;
  orders: Order[];
  refunds: RefundRequest[];
  usages: UsageRecord[];
  trial: Entitlement;
  paid: Entitlement | null;
}

/** 快照里允许出现的集合，用于判断文件是否可用 */
const ARRAY_KEYS = ['people', 'memories', 'items', 'materials', 'imports', 'orders', 'refunds', 'usages'] as const;

const here = dirname(fileURLToPath(import.meta.url));
export const STATE_FILE = resolve(process.env.ZHIXIN_DATA_FILE ?? resolve(here, '../../data/state.json'));

export function statePath(): string {
  return STATE_FILE;
}

function coerce(raw: unknown): PersistedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(data[key])) return null;
  }
  if (!data.settings || typeof data.settings !== 'object') return null;
  return data as unknown as PersistedState;
}

export function readState(): PersistedState | null {
  if (!existsSync(STATE_FILE)) return null;
  try {
    return coerce(JSON.parse(readFileSync(STATE_FILE, 'utf8')));
  } catch {
    return null;
  }
}

export function writeState(state: PersistedState): boolean {
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    renameSync(tmp, STATE_FILE);
    return true;
  } catch {
    return false;
  }
}

let timer: NodeJS.Timeout | null = null;
let dirty = false;
let provider: (() => PersistedState) | null = null;

/** 由 db 模块注册快照函数，避免 persist ↔ db 循环依赖 */
export function bindSnapshot(fn: () => PersistedState): void {
  provider = fn;
}

/** 标记有写入发生；由请求钩子与写函数调用 */
export function markDirty(): void {
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    flushNow();
  }, 250);
  // 不要因为一个待写盘就拖住进程退出
  timer.unref?.();
}

/** 立刻落盘（进程退出前调用） */
export function flushNow(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!provider) return;
  dirty = false;
  writeState(provider());
}

export function pending(): boolean {
  return dirty || timer !== null;
}
