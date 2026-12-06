import type { Headers, PaymentStatus, ProviderName } from '../types.js';

export interface VerifyResult {
  ok: boolean;
  /** Plain-English reason when ok is false. */
  reason?: string;
  /** Parsed body (PhonePe: the decoded `response`). */
  body?: unknown;
}

export interface Normalized {
  id: string;
  eventType: string;
  orderId: string | null;
  paymentId: string | null;
  amount: number | null;
  currency: string | null;
  status: PaymentStatus;
}

/** Every gateway is one small adapter: check the signature, then map the body to the shared shape. */
export interface ProviderAdapter {
  name: ProviderName;
  label: string;
  verify(rawBody: string, headers: Headers, nowSec: number): VerifyResult;
  normalize(body: unknown, headers: Headers, rawBody: string): Normalized;
}

/** Safe nested read: get(obj, 'payload.payment.entity.id'). */
export function get(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export const str = (v: unknown): string | null => (v === undefined || v === null || v === '' ? null : String(v));
export const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
export const minorToMajor = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.round(n) / 100;
};

export function parseJson(raw: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}
