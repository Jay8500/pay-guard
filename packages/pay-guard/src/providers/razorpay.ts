import { contentId, header, hmac, safeEqual } from '../crypto.js';
import type { PaymentStatus } from '../types.js';
import { get, minorToMajor, parseJson, str, type ProviderAdapter } from './adapter.js';

/**
 * Razorpay: X-Razorpay-Signature = hex(HMAC-SHA256(rawBody, webhookSecret)).
 * The secret is the one you typed when creating the webhook — not your API key.
 * Event id: X-Razorpay-Event-Id header (same value on every retry of one event).
 */
export function razorpay(webhookSecret: string): ProviderAdapter {
  return {
    name: 'razorpay',
    label: 'Razorpay',
    verify(rawBody, headers) {
      const sig = header(headers, 'x-razorpay-signature');
      if (!sig) return { ok: false, reason: 'the X-Razorpay-Signature header is missing' };
      const expected = hmac('sha256', webhookSecret, rawBody, 'hex');
      if (!safeEqual(sig, expected)) return { ok: false, reason: 'the signature does not match your webhook secret' };
      const parsed = parseJson(rawBody);
      return parsed.ok ? { ok: true, body: parsed.value } : { ok: false, reason: 'the body is not valid JSON' };
    },
    normalize(body, headers, rawBody) {
      const event = str(get(body, 'event')) ?? 'unknown';
      const payment = get(body, 'payload.payment.entity');
      const order = get(body, 'payload.order.entity');
      const refund = get(body, 'payload.refund.entity');
      const raw = str(get(payment, 'status'));
      const status: PaymentStatus = event.startsWith('refund.')
        ? 'refunded'
        : raw === 'captured' || event === 'order.paid'
          ? 'success'
          : raw === 'failed'
            ? 'failed'
            : raw === 'authorized' || raw === 'created'
              ? 'pending'
              : 'unknown';
      const amountSrc = get(payment, 'amount') ?? get(order, 'amount') ?? get(refund, 'amount');
      return {
        id: header(headers, 'x-razorpay-event-id') ?? contentId('razorpay', rawBody),
        eventType: event,
        orderId: str(get(payment, 'order_id')) ?? str(get(order, 'id')),
        paymentId: str(get(payment, 'id')) ?? str(get(refund, 'payment_id')),
        amount: minorToMajor(amountSrc),
        currency: str(get(payment, 'currency') ?? get(order, 'currency')),
        status,
      };
    },
  };
}
