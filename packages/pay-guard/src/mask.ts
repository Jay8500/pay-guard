/**
 * Masks personal and card data before an event is stored, logged or shown on the dashboard.
 * Keys are matched case-insensitively; card-like numbers are masked wherever they appear in strings.
 */
const MASK_KEYS = new Set([
  'card', 'card_number', 'cardnumber', 'number', 'cvv', 'cvc', 'expiry', 'expiry_month', 'expiry_year', 'exp_month', 'exp_year',
  'email', 'contact', 'phone', 'mobile', 'mobile_number', 'vpa', 'upi_id', 'payer_vpa', 'customer_email', 'customer_phone',
  'account_number', 'bank_account', 'ifsc', 'name', 'customer_name', 'card_holder_name', 'billing_details', 'address',
  'token', 'secret', 'password', 'pan',
]);

/** 13–19 digits, optionally split by single spaces or dashes; must start and end on a digit. */
const CARD_RE = /\b\d(?:[ -]?\d){12,18}\b/g;

function maskString(s: string): string {
  if (s.length <= 4) return '****';
  return `${'*'.repeat(Math.min(8, s.length - 4))}${s.slice(-4)}`;
}

/** Luhn checksum — real card numbers pass it, most order ids and phone-like numbers don't. */
function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

function maskCards(s: string): string {
  return s.replace(CARD_RE, (m) => {
    const digits = m.replace(/\D/g, '');
    return luhn(digits) ? `**** **** **** ${digits.slice(-4)}` : m;
  });
}

export function maskPayload(value: unknown, depth = 0): unknown {
  if (depth > 12) return '[deep]';
  if (typeof value === 'string') return maskCards(value);
  if (Array.isArray(value)) return value.map((v) => maskPayload(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (MASK_KEYS.has(k.toLowerCase())) {
        out[k] = v === null || v === undefined ? v : typeof v === 'object' ? '[masked]' : maskString(String(v));
      } else {
        out[k] = maskPayload(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
