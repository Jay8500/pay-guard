import { contentId, header, hmac, safeEqual } from '../crypto.js';
import type { PaymentStatus } from '../types.js';
import { get, num, parseJson, str, type ProviderAdapter } from './adapter.js';

/**
 * Cashfree PG: x-webhook-signature = base64(HMAC-SHA256(x-webhook-timestamp + rawBody, secretKey)).
 * The timestamp is in milliseconds; deliveries older than `toleranceSec` are refused (replay protection).
 */
export function cashfree(secretKey: string, toleranceSec = 600): ProviderAdapter {
  return {
    name: 'cashfree',
    label: 'Cashfree',
    verify(rawBody, headers, nowSec) {
      const sig = header(headers, 'x-webhook-signature');
      const ts = header(headers, 'x-webhook-timestamp');
      if (!sig || !ts) return { ok: false, reason: 'the x-webhook-signature or x-webhook-timestamp header is missing' };
      const expected = hmac('sha256', secretKey, ts + rawBody, 'base64');
      if (!safeEqual(sig, expected)) return { ok: false, reason: 'the signature does not match your Cashfree secret key' };
      const tsNum = Number(ts);
      const tsSec = tsNum > 1e12 ? tsNum / 1000 : tsNum;
      if (Number.isFinite(tsSec) && Math.abs(nowSec - tsSec) > toleranceSec) {
        return { ok: false, reason: `the timestamp is ${Math.round(Math.abs(nowSec - tsSec))}s old — a possible replay` };
      }
      const parsed = parseJson(rawBody);
      return parsed.ok ? { ok: true, body: parsed.value } : { ok: false, reason: 'the body is not valid JSON' };
    },
    normalize(body, headers, rawBody) {
      const type = str(get(body, 'type')) ?? 'unknown';
      const payment = get(body, 'data.payment');
      const order = get(body, 'data.order');
      const raw = str(get(payment, 'payment_status'))?.toUpperCase();
      const status: PaymentStatus = type.includes('REFUND')
        ? 'refunded'
        : raw === 'SUCCESS'
          ? 'success'
          : raw === 'FAILED' || raw === 'USER_DROPPED' || raw === 'CANCELLED'
            ? 'failed'
            : raw === 'PENDING' || raw === 'NOT_ATTEMPTED'
              ? 'pending'
              : 'unknown';
      const paymentId = str(get(payment, 'cf_payment_id'));
      return {
        id: header(headers, 'x-idempotency-key') ?? (paymentId ? `${type}:${paymentId}` : contentId('cashfree', rawBody)),
        eventType: type,
        orderId: str(get(order, 'order_id')),
        paymentId,
        amount: num(get(payment, 'payment_amount') ?? get(order, 'order_amount')),
        currency: str(get(payment, 'payment_currency') ?? get(order, 'order_currency')),
        status,
      };
    },
  };
}
