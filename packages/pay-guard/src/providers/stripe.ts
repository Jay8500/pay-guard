import { header, hmac, safeEqual } from '../crypto.js';
import type { PaymentStatus } from '../types.js';
import { get, minorToMajor, parseJson, str, type ProviderAdapter } from './adapter.js';

/**
 * Stripe: Stripe-Signature: t=<unix>,v1=<hex HMAC-SHA256("<t>.<rawBody>", endpointSecret)>[,v1=…]
 * Any v1 may match (Stripe sends more than one while you roll your secret).
 * Deliveries older than `toleranceSec` (default 300 s, Stripe's own default) are refused.
 */
export function stripe(endpointSecret: string, toleranceSec = 300): ProviderAdapter {
  return {
    name: 'stripe',
    label: 'Stripe',
    verify(rawBody, headers, nowSec) {
      const sh = header(headers, 'stripe-signature');
      if (!sh) return { ok: false, reason: 'the Stripe-Signature header is missing' };
      let t = '';
      const v1: string[] = [];
      for (const part of sh.split(',')) {
        const [k, v] = part.split('=');
        if (k?.trim() === 't' && v) t = v.trim();
        if (k?.trim() === 'v1' && v) v1.push(v.trim());
      }
      if (!t || !v1.length) return { ok: false, reason: 'the Stripe-Signature header has no t= or v1= part' };
      const expected = hmac('sha256', endpointSecret, `${t}.${rawBody}`, 'hex');
      if (!v1.some((s) => safeEqual(s, expected))) return { ok: false, reason: 'no v1 signature matches your endpoint secret (whsec_…)' };
      const age = nowSec - Number(t);
      if (!Number.isFinite(age) || Math.abs(age) > toleranceSec) {
        return { ok: false, reason: `the timestamp is ${Math.round(Math.abs(age))}s old (limit ${toleranceSec}s) — a possible replay` };
      }
      const parsed = parseJson(rawBody);
      return parsed.ok ? { ok: true, body: parsed.value } : { ok: false, reason: 'the body is not valid JSON' };
    },
    normalize(body) {
      const type = str(get(body, 'type')) ?? 'unknown';
      const obj = get(body, 'data.object');
      const raw = str(get(obj, 'status'));
      const status: PaymentStatus = type.startsWith('charge.refund') || raw === 'refunded'
        ? 'refunded'
        : raw === 'succeeded' || raw === 'paid' || type.endsWith('.succeeded') || type === 'checkout.session.completed'
          ? 'success'
          : raw === 'failed' || raw === 'canceled' || type.endsWith('.payment_failed') || type.endsWith('.failed')
            ? 'failed'
            : raw === 'processing' || raw === 'requires_action' || raw === 'requires_payment_method'
              ? 'pending'
              : 'unknown';
      const objectType = str(get(obj, 'object'));
      return {
        id: str(get(body, 'id')) ?? 'evt_unknown',
        eventType: type,
        orderId: str(get(obj, 'metadata.order_id')) ?? str(get(obj, 'client_reference_id')),
        paymentId: objectType === 'payment_intent' ? str(get(obj, 'id')) : str(get(obj, 'payment_intent')) ?? str(get(obj, 'id')),
        amount: minorToMajor(get(obj, 'amount_received') ?? get(obj, 'amount') ?? get(obj, 'amount_total')),
        currency: str(get(obj, 'currency'))?.toUpperCase() ?? null,
        status,
      };
    },
  };
}
