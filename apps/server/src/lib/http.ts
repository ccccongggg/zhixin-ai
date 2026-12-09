import type { ApiErr, ApiOk } from '@zhixin/shared';

export function ok<T>(data: T): ApiOk<T> {
  return { ok: true, data };
}

export function fail(code: string, message: string, details?: unknown): ApiErr {
  return { ok: false, error: details === undefined ? { code, message } : { code, message, details } };
}

export function nowIso(): string {
  return new Date().toISOString();
}
