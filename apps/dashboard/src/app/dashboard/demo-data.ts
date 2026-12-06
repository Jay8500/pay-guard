import type { Diagnostics, Outcome, PayEvent, PaymentStatus, ProviderName, ProviderStats } from '@pay/types';

/**
 * Realistic demo data, so anyone on pay.spreadapps.in can try the dashboard without installing anything.
 * The four headline stories are always present; the rest is a normal day of traffic.
 */
const LABEL: Record<ProviderName, string> = { razorpay: 'Razorpay', cashfree: 'Cashfree', phonepe: 'PhonePe', stripe: 'Stripe', custom: 'Custom' };
const TYPES: Record<Exclude<ProviderName, 'custom'>, string> = {
  razorpay: 'payment.captured',
  cashfree: 'PAYMENT_SUCCESS_WEBHOOK',
  phonepe: 'PAYMENT_SUCCESS',
  stripe: 'payment_intent.succeeded',
};
const rnd = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const hex = (n: number) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

function event(provider: Exclude<ProviderName, 'custom'>, ts: number, o: Partial<PayEvent> = {}): PayEvent {
  const amountMinor = pick([49900, 19900, 99900, 129900, 25000, 4900, 150000]);
  const currency = provider === 'stripe' ? pick(['USD', 'INR']) : 'INR';
  const orderId = provider === 'phonepe' ? `MT${rnd(100000, 999999)}` : `order_${hex(10)}`;
  const paymentId = provider === 'razorpay' ? `pay_${hex(14)}` : provider === 'stripe' ? `pi_${hex(18)}` : provider === 'cashfree' ? String(rnd(5114900000, 5114999999)) : `T${rnd(1e9, 9e9)}`;
  const latencyMs = o.latencyMs ?? rnd(40, 420);
  const base: PayEvent = {
    id: provider === 'stripe' ? `evt_${hex(20)}` : provider === 'razorpay' ? `evt_${hex(14)}` : `${paymentId}:${TYPES[provider]}`,
    provider,
    eventType: TYPES[provider],
    orderId,
    paymentId,
    amount: amountMinor / 100,
    currency,
    status: 'success',
    latencyMs,
    timestamp: ts,
    outcome: 'processed',
    attempts: 1,
    insight: `${LABEL[provider]} ${TYPES[provider]} processed in ${latencyMs}ms.`,
    payload: samplePayload(provider, orderId, paymentId, amountMinor, currency),
  };
  return { ...base, ...o };
}

function samplePayload(provider: ProviderName, orderId: string, paymentId: string, amountMinor: number, currency: string): unknown {
  switch (provider) {
    case 'razorpay':
      return { entity: 'event', event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: orderId, amount: amountMinor, currency, status: 'captured', method: 'upi', vpa: '****@okhdfc', email: '********.com', contact: '********3210' } } } };
    case 'cashfree':
      return { type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: orderId, order_amount: amountMinor / 100, order_currency: currency }, payment: { cf_payment_id: paymentId, payment_status: 'SUCCESS', payment_amount: amountMinor / 100, payment_group: 'upi' }, customer_details: { customer_email: '********.com', customer_phone: '******9999' } } };
    case 'phonepe':
      return { success: true, code: 'PAYMENT_SUCCESS', data: { merchantId: 'SPREADDEMO', merchantTransactionId: orderId, transactionId: paymentId, amount: amountMinor, state: 'COMPLETED', paymentInstrument: { type: 'UPI', utr: '********4471' } } };
    default:
      return { id: `evt_${hex(20)}`, type: 'payment_intent.succeeded', data: { object: { id: paymentId, object: 'payment_intent', amount: amountMinor, currency: currency.toLowerCase(), status: 'succeeded', metadata: { order_id: orderId } } } };
  }
}

function stats(events: PayEvent[]): ProviderStats {
  const lat = events.filter((e) => e.latencyMs > 0).map((e) => e.latencyMs).sort((a, b) => a - b);
  return {
    total: events.length,
    success: events.filter((e) => e.outcome === 'processed' || e.outcome === 'recovered').length,
    failed: events.filter((e) => e.outcome === 'handler_error' || e.outcome === 'timeout').length,
    duplicates: events.filter((e) => e.outcome === 'duplicate').length,
    invalidSignatures: events.filter((e) => e.outcome === 'invalid_signature').length,
    recovered: events.filter((e) => e.outcome === 'recovered').length,
    p95LatencyMs: lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))]! : 0,
    avgLatencyMs: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : 0,
  };
}

export function demoDiagnostics(): Diagnostics {
  const now = Date.now();
  const events: PayEvent[] = [];
  const providers = ['razorpay', 'razorpay', 'razorpay', 'cashfree', 'cashfree', 'phonepe', 'phonepe', 'stripe'] as const;
  for (let i = 0; i < 70; i++) events.push(event(pick(providers), now - rnd(2, 180) * 60_000));

  // 1) Razorpay UPI payment: handler timed out on the bank callback, recovered by automatic retry.
  events.push(event('razorpay', now - 9 * 60_000, {
    outcome: 'recovered', attempts: 3, latencyMs: 640,
    insight: 'Razorpay payment.captured (UPI) recovered after 3 attempts (automatic retry). The first try timed out after 10,000ms while your handler waited for the bank callback.',
  }));
  // 2) Stripe sent the same event twice — the second one was blocked.
  const original = event('stripe', now - 21 * 60_000, { latencyMs: 210 });
  events.push(original, {
    ...original, timestamp: now - 20 * 60_000, outcome: 'duplicate', attempts: 0, latencyMs: 0,
    insight: 'Stripe duplicate payment_intent.succeeded blocked — this event was already processed, so the customer is not credited twice.',
  });
  // 3) Cashfree delivery with a wrong signature — rejected before your code ran.
  events.push({
    ...event('cashfree', now - 14 * 60_000), id: `rejected-${hex(8)}`, eventType: 'unknown', orderId: null, paymentId: null, amount: null, currency: null,
    status: 'unknown' as PaymentStatus, outcome: 'invalid_signature' as Outcome, attempts: 0, latencyMs: 0, payload: null,
    error: 'the signature does not match your Cashfree secret key',
    insight: 'Cashfree webhook blocked: invalid signature — the signature does not match your Cashfree secret key. Check you are using the TEST key with the sandbox.',
  });
  // 4) PhonePe success, plus one slow Stripe handler and one failing handler for the insights.
  events.push(event('phonepe', now - 3 * 60_000, { latencyMs: 118 }));
  events.push(event('stripe', now - 35 * 60_000, {
    latencyMs: 4320,
    insight: 'Stripe payment_intent.succeeded took 4,320ms — handler execution stalled. Gateways expect a reply within about 5 seconds; move slow work (emails, PDFs, other APIs) to a background job.',
  }));
  events.push(event('razorpay', now - 47 * 60_000, {
    outcome: 'handler_error', latencyMs: 85, error: 'connect ECONNREFUSED 10.0.0.12:5432',
    insight: 'Razorpay payment.captured failed in your handler: "connect ECONNREFUSED 10.0.0.12:5432". Answered 500 so the gateway retries it.',
  }));

  events.sort((a, b) => b.timestamp - a.timestamp);
  const byProvider: Diagnostics['providers'] = {};
  for (const p of ['razorpay', 'cashfree', 'phonepe', 'stripe'] as const) byProvider[p] = stats(events.filter((e) => e.provider === p));
  const totals = stats(events);
  const settled = totals.success + totals.failed;
  return {
    version: '0.1.0',
    plan: 'pro',
    generatedAt: now,
    bufferSize: 10_000,
    totals: { ...totals, successRate: settled ? Math.round((totals.success / settled) * 1000) / 10 : 100 },
    providers: byProvider,
    insights: [
      '1 Cashfree webhook failed the signature check — make sure the route reads the RAW body and uses the right secret for this mode (test vs live).',
      '1 Razorpay webhook failed inside your handler — open it below to see the error and replay.',
      'Stripe p95 handler time is high (4,320ms) — reply first, then do slow work in a background job.',
      '1 duplicate Stripe delivery was blocked — no double-crediting.',
      '1 Razorpay payment was recovered automatically.',
    ],
    events,
  };
}
