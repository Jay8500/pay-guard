/**
 * One place for links, prices and the license public key.
 * Buy links open an email to request a key today; swap them for your Razorpay Payment Link /
 * Lemon Squeezy checkout URLs once those exist.
 */
const CONTACT = 'jay.lakkoju@gmail.com';

export const SITE = {
  pkg: '@spreadapps/pay-guard',
  version: '0.1.0',
  /** true after `npm publish` — hides the "publishing soon" note. */
  onNpm: false,
  github: 'https://github.com/Jay8500/pay-guard',
  npm: 'https://www.npmjs.com/package/@spreadapps/pay-guard',
  spreadApps: 'https://spreadapps.in',
  pulse: 'https://pulse.spreadapps.in',
  price: {
    monthlyInr: 799,
    monthlyUsd: 19,
    lifetimeInr: 7999,
    lifetimeUsd: 199,
  },
  buy: {
    monthly: `mailto:${CONTACT}?subject=${encodeURIComponent('Pay Guard Pro — monthly license')}&body=${encodeURIComponent('Hi, I would like a Pay Guard Pro monthly license.\nEmail for the license: ')}`,
    lifetime: `mailto:${CONTACT}?subject=${encodeURIComponent('Pay Guard Pro — lifetime license')}&body=${encodeURIComponent('Hi, I would like a Pay Guard Pro lifetime license.\nEmail for the license: ')}`,
  },
  /** Public half of the license key — same as packages/pay-guard/src/license-key.ts. */
  licensePublicKeyPem: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAFdnmf6rErXwYMZugcpnZudJqMGm7/xQrNxg09jOKBHk=
-----END PUBLIC KEY-----`,
};
