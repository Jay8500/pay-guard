import type { Outcome, PayEvent, ProviderName, ProviderStats } from '@pay/types';

export const PROVIDER_LABEL: Record<ProviderName, string> = {
  razorpay: 'Razorpay',
  cashfree: 'Cashfree',
  phonepe: 'PhonePe',
  stripe: 'Stripe',
  custom: 'Custom',
};

/** Outcome badge: always an icon + a word, never colour alone. */
export const OUTCOME: Record<Outcome, { label: string; icon: string; cls: string }> = {
  processed: { label: 'Processed', icon: 'circle-check', cls: 'border-emerald-200 bg-emerald-50 text-good' },
  recovered: { label: 'Recovered', icon: 'refresh', cls: 'border-emerald-200 bg-emerald-50 text-good' },
  duplicate: { label: 'Duplicate blocked', icon: 'ban', cls: 'border-sky-200 bg-sky-50 text-sky-800' },
  invalid_signature: { label: 'Bad signature', icon: 'shield', cls: 'border-red-200 bg-red-50 text-bad' },
  handler_error: { label: 'Handler error', icon: 'circle-x', cls: 'border-red-200 bg-red-50 text-bad' },
  timeout: { label: 'Timeout', icon: 'clock', cls: 'border-amber-200 bg-amber-50 text-warn' },
  retrying: { label: 'Retrying', icon: 'refresh', cls: 'border-amber-200 bg-amber-50 text-warn' },
};

export function ms(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)} s` : `${Math.round(n)} ms`;
}

export function money(amount: number | null, currency: string | null): string {
  if (amount === null) return '–';
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency ?? 'INR', maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount} ${currency ?? ''}`;
  }
}

export function ago(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export function stats(events: PayEvent[]): ProviderStats & { successRate: number } {
  const lat = events.filter((e) => e.latencyMs > 0).map((e) => e.latencyMs).sort((a, b) => a - b);
  const success = events.filter((e) => e.outcome === 'processed' || e.outcome === 'recovered').length;
  const failed = events.filter((e) => e.outcome === 'handler_error' || e.outcome === 'timeout').length;
  return {
    total: events.length,
    success,
    failed,
    duplicates: events.filter((e) => e.outcome === 'duplicate').length,
    invalidSignatures: events.filter((e) => e.outcome === 'invalid_signature').length,
    recovered: events.filter((e) => e.outcome === 'recovered').length,
    p95LatencyMs: lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))]! : 0,
    avgLatencyMs: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : 0,
    successRate: success + failed ? Math.round((success / (success + failed)) * 1000) / 10 : 100,
  };
}

export function toCsv(events: PayEvent[]): string {
  const cols = ['timestamp', 'provider', 'id', 'eventType', 'outcome', 'status', 'orderId', 'paymentId', 'amount', 'currency', 'latencyMs', 'attempts', 'insight'] as const;
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...events.map((e) => cols.map((c) => cell(c === 'timestamp' ? new Date(e.timestamp).toISOString() : e[c])).join(','))].join('\n');
}
