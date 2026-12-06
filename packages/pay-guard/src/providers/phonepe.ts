import { contentId, header, safeEqual, sha256Hex } from '../crypto.js';
import type { PaymentStatus } from '../types.js';
import { get, minorToMajor, parseJson, str, type ProviderAdapter } from './adapter.js';

/**
 * PhonePe PG (Standard Checkout v1 server-to-server callback):
 *   body     = {"response": "<base64 JSON>"}
 *   X-VERIFY = SHA256(<base64 response> + saltKey) + "###" + saltIndex
 * The decoded JSON is what gets normalised.
 */
export function phonepe(saltKey: string, saltIndex: string | number): ProviderAdapter {
  return {
    name: 'phonepe',
    label: 'PhonePe PG',
    verify(rawBody, headers) {
      const xv = header(headers, 'x-verify');
      if (!xv) return { ok: false, reason: 'the X-VERIFY header is missing' };
      const outer = parseJson(rawBody);
      const b64 = outer.ok ? get(outer.value, 'response') : undefined;
      if (typeof b64 !== 'string') return { ok: false, reason: 'the body has no base64 "response" field' };
      const [hash = '', index = ''] = xv.split('###');
      if (String(index) !== String(saltIndex)) return { ok: false, reason: `the salt index is ${index || 'missing'}, expected ${saltIndex}` };
      if (!safeEqual(hash, sha256Hex(b64 + saltKey))) return { ok: false, reason: 'the X-VERIFY hash does not match your salt key' };
      const decoded = parseJson(Buffer.from(b64, 'base64').toString('utf8'));
      return decoded.ok ? { ok: true, body: decoded.value } : { ok: false, reason: 'the base64 response is not valid JSON' };
    },
    normalize(body, _headers, rawBody) {
      const code = str(get(body, 'code')) ?? 'UNKNOWN';
      const state = str(get(body, 'data.state'))?.toUpperCase();
      const status: PaymentStatus =
        code === 'PAYMENT_SUCCESS' || state === 'COMPLETED'
          ? 'success'
          : code === 'PAYMENT_PENDING' || state === 'PENDING'
            ? 'pending'
            : code.startsWith('PAYMENT_') || state === 'FAILED'
              ? 'failed'
              : 'unknown';
      const txn = str(get(body, 'data.transactionId'));
      return {
        id: txn ? `${txn}:${code}` : contentId('phonepe', rawBody),
        eventType: code,
        orderId: str(get(body, 'data.merchantTransactionId')),
        paymentId: txn,
        amount: minorToMajor(get(body, 'data.amount')),
        currency: 'INR',
        status,
      };
    },
  };
}
