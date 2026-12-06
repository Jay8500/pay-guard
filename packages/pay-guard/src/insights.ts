import type { Diagnostics, PayEvent, ProviderName, ProviderStats } from './types.js';

export const LABEL: Record<ProviderName, string> = {
  razorpay: 'Razorpay',
  cashfree: 'Cashfree',
  phonepe: 'PhonePe',
  stripe: 'Stripe',
  custom: 'Custom',
};

export const ms = (n: number): string => `${Math.round(n).toLocaleString('en-IN')}ms`;

/** One sentence per event, written for a human, not a log parser. */
export const say = {
  processed: (e: PayEvent, slowMs: number) =>
    e.latencyMs >= slowMs
      ? `${LABEL[e.provider]} ${e.eventType} took ${ms(e.latencyMs)} — handler execution stalled. Gateways expect a reply within about 5 seconds; move slow work (emails, PDFs, other APIs) to a background job.`
      : `${LABEL[e.provider]} ${e.eventType} processed in ${ms(e.latencyMs)}.`,
  duplicate: (e: PayEvent) =>
    `${LABEL[e.provider]} duplicate ${e.eventType} blocked — this event was already processed, so the customer is not credited twice.`,
  inFlight: (e: PayEvent) =>
    `${LABEL[e.provider]} ${e.eventType} arrived again while the first delivery was still running — answered 409 so the gateway retries later.`,
  invalid: (provider: ProviderName, reason: string) => `${LABEL[provider]} webhook blocked: invalid signature — ${reason}.`,
  handlerError: (e: PayEvent, msg: string, willRetry: boolean) =>
    `${LABEL[e.provider]} ${e.eventType} failed in your handler: "${msg}". ${willRetry ? 'Pay Guard will retry it automatically.' : 'Answered 500 so the gateway retries it.'}`,
  timeout: (e: PayEvent, limitMs: number) =>
    `${LABEL[e.provider]} ${e.eventType} took longer than ${ms(limitMs)} — answered 504 so the gateway retries; a duplicate retry will be blocked if your handler finishes first.`,
  recovered: (e: PayEvent, attempts: number, how: string) =>
    `${LABEL[e.provider]} ${e.eventType} recovered after ${attempts} attempt${attempts === 1 ? '' : 's'} (${how}).`,
  gaveUp: (e: PayEvent, attempts: number) =>
    `${LABEL[e.provider]} ${e.eventType} still failing after ${attempts} automatic attempts — the gateway's own retries can still deliver it.`,
};

function p95(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]!;
}

export function stats(events: PayEvent[]): ProviderStats {
  const lat = events.filter((e) => e.latencyMs > 0).map((e) => e.latencyMs);
  return {
    total: events.length,
    success: events.filter((e) => e.outcome === 'processed' || e.outcome === 'recovered').length,
    failed: events.filter((e) => e.outcome === 'handler_error' || e.outcome === 'timeout').length,
    duplicates: events.filter((e) => e.outcome === 'duplicate').length,
    invalidSignatures: events.filter((e) => e.outcome === 'invalid_signature').length,
    recovered: events.filter((e) => e.outcome === 'recovered').length,
    p95LatencyMs: Math.round(p95(lat)),
    avgLatencyMs: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : 0,
  };
}

/** Top-level advice for the dashboard, worst first. */
export function summarize(byProvider: Diagnostics['providers'], slowMs: number): string[] {
  const out: string[] = [];
  for (const [p, s] of Object.entries(byProvider) as Array<[ProviderName, ProviderStats]>) {
    const L = LABEL[p];
    if (s.invalidSignatures) {
      out.push(`${s.invalidSignatures} ${L} webhook${s.invalidSignatures === 1 ? '' : 's'} failed the signature check — make sure the route reads the RAW body and uses the right secret for this mode (test vs live).`);
    }
    if (s.failed) out.push(`${s.failed} ${L} webhook${s.failed === 1 ? '' : 's'} failed inside your handler — open them in the dashboard to see the error and replay.`);
    if (s.p95LatencyMs >= slowMs) out.push(`${L} p95 handler time is ${ms(s.p95LatencyMs)} — reply first, then do slow work in a background job.`);
    if (s.duplicates) out.push(`${s.duplicates} duplicate ${L} deliver${s.duplicates === 1 ? 'y was' : 'ies were'} blocked — no double-crediting.`);
    if (s.recovered) out.push(`${s.recovered} ${L} payment${s.recovered === 1 ? ' was' : 's were'} recovered automatically.`);
  }
  if (!out.length) out.push('All webhooks are healthy: signatures valid, no duplicates, handlers fast.');
  return out;
}
