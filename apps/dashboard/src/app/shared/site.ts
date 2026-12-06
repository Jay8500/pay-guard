/**
 * One place for links, prices and the license public key.
 * Pro is not on sale yet (no payment gateway). When it is, set proOnSale: true and fill buy.* with
 * the payment-link URLs. Never put a personal email address here.
 */

export const SITE = {
  pkg: '@spreadapps/pay-guard',
  version: '0.1.0',
  /** true after `npm publish` — hides the "publishing soon" note. */
  onNpm: true,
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
  /** false = Buy buttons show "Coming soon". */
  proOnSale: false,
  buy: {
    monthly: '',
    lifetime: '',
  },
  /** Public half of the license key — same as packages/pay-guard/src/license-key.ts. */
  licensePublicKeyPem: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAFdnmf6rErXwYMZugcpnZudJqMGm7/xQrNxg09jOKBHk=
-----END PUBLIC KEY-----`,
};
