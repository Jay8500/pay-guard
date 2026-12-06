import { contentId, header, hmac, safeEqual } from '../crypto.js';
import type { CustomHmacConfig, PaymentStatus } from '../types.js';
import { get, minorToMajor, num, parseJson, str, type ProviderAdapter } from './adapter.js';

/** Any gateway that signs the raw body with an HMAC in one header (e.g. "x-signature: sha256=<hex>"). */
export function custom(cfg: CustomHmacConfig): ProviderAdapter {
  const algorithm = cfg.algorithm ?? 'sha256';
  const encoding = cfg.encoding ?? 'hex';
  const prefix = cfg.prefix ?? '';
  const p = cfg.paths ?? {};
  return {
    name: 'custom',
    label: 'Custom HMAC',
    verify(rawBody, headers) {
      const sig = header(headers, cfg.header);
      if (!sig) return { ok: false, reason: `the ${cfg.header} header is missing` };
      const value = prefix && sig.startsWith(prefix) ? sig.slice(prefix.length) : sig;
      if (!safeEqual(value, hmac(algorithm, cfg.secret, rawBody, encoding))) {
        return { ok: false, reason: `the ${cfg.header} signature does not match your secret` };
      }
      const parsed = parseJson(rawBody);
      return parsed.ok ? { ok: true, body: parsed.value } : { ok: false, reason: 'the body is not valid JSON' };
    },
    normalize(body, _headers, rawBody) {
      const raw = str(p.status ? get(body, p.status) : undefined)?.toLowerCase() ?? '';
      const status: PaymentStatus = /success|succeeded|captured|paid|completed/.test(raw)
        ? 'success'
        : /fail|declin|cancel|error/.test(raw)
          ? 'failed'
          : /pend|process|created|authori/.test(raw)
            ? 'pending'
            : /refund/.test(raw)
              ? 'refunded'
              : 'unknown';
      const amt = p.amount ? get(body, p.amount) : undefined;
      return {
        id: str(p.id ? get(body, p.id) : undefined) ?? contentId('custom', rawBody),
        eventType: str(p.eventType ? get(body, p.eventType) : undefined) ?? 'webhook',
        orderId: str(p.orderId ? get(body, p.orderId) : undefined),
        paymentId: str(p.paymentId ? get(body, p.paymentId) : undefined),
        amount: cfg.amountInMinorUnits ? minorToMajor(amt) : num(amt),
        currency: str(p.currency ? get(body, p.currency) : undefined),
        status,
      };
    },
  };
}
