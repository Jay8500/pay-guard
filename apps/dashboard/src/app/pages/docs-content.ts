/** Docs copy for pay.spreadapps.in — short sentences, simple words. */

export const HOW = [
  { icon: 'shield', title: 'Checks every signature', text: 'Razorpay, Cashfree, PhonePe and Stripe each sign webhooks differently. Pay Guard checks all of them for you.' },
  { icon: 'ban', title: 'Blocks duplicates', text: 'Gateways resend webhooks. Pay Guard remembers event ids so a customer is never credited twice.' },
  { icon: 'gauge', title: 'Times your handler', text: 'See how long your code takes. Slow handlers get a plain-English warning before the gateway gives up.' },
  { icon: 'sparkles', title: 'Explains failures', text: '"Cashfree webhook blocked: invalid signature" — every event has one sentence that says what happened.' },
];

const EXPRESS_IMPORT = `const express = require('express');
const { createPayGuard } = require('@spreadapps/pay-guard');

const app = express();
const guard = createPayGuard({
  secrets: {
`;

export const CODE = [
  {
    id: 'razorpay',
    label: 'Razorpay',
    file: 'server.js',
    code: `${EXPRESS_IMPORT}    razorpay: { webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET },
  },
});

app.use(guard.diagnosticsMiddleware()); // lets the dashboard read your events

// express.raw() keeps the exact bytes — signature checks need them
app.post('/webhooks/razorpay', express.raw({ type: 'application/json' }),
  guard.express('razorpay', async ({ event }) => {
    if (event.status === 'success') await markOrderPaid(event.orderId, event.amount);
  }));

app.listen(3000);`,
  },
  {
    id: 'cashfree',
    label: 'Cashfree',
    file: 'server.js',
    code: `${EXPRESS_IMPORT}    cashfree: { secretKey: process.env.CASHFREE_SECRET_KEY },
  },
});

app.use(guard.diagnosticsMiddleware()); // lets the dashboard read your events

app.post('/webhooks/cashfree', express.raw({ type: 'application/json' }),
  guard.express('cashfree', async ({ event }) => {
    if (event.status === 'success') await markOrderPaid(event.orderId, event.amount);
  }));

app.listen(3000);`,
  },
  {
    id: 'phonepe',
    label: 'PhonePe PG',
    file: 'server.js',
    code: `${EXPRESS_IMPORT}    phonepe: { saltKey: process.env.PHONEPE_SALT_KEY, saltIndex: process.env.PHONEPE_SALT_INDEX || 1 },
  },
});

app.use(guard.diagnosticsMiddleware()); // lets the dashboard read your events

// PhonePe sends {"response":"<base64>"} with an X-VERIFY header.
// Pay Guard checks X-VERIFY and decodes the data for you.
app.post('/webhooks/phonepe', express.raw({ type: 'application/json' }),
  guard.express('phonepe', async ({ event }) => {
    if (event.status === 'success') await markOrderPaid(event.orderId, event.amount);
  }));

app.listen(3000);`,
  },
  {
    id: 'stripe',
    label: 'Stripe',
    file: 'server.js',
    code: `${EXPRESS_IMPORT}    stripe: { endpointSecret: process.env.STRIPE_WEBHOOK_SECRET }, // whsec_…
  },
});

app.use(guard.diagnosticsMiddleware()); // lets the dashboard read your events

app.post('/webhooks/stripe', express.raw({ type: 'application/json' }),
  guard.express('stripe', async ({ event }) => {
    if (event.status === 'success') await markOrderPaid(event.orderId, event.amount);
  }));

app.listen(3000);`,
  },
  {
    id: 'fastify',
    label: 'Fastify',
    file: 'server.js',
    code: `const Fastify = require('fastify');
const { createPayGuard } = require('@spreadapps/pay-guard');

const app = Fastify();
const guard = createPayGuard({ secrets: { razorpay: { webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET } } });

// keep JSON bodies as raw strings so signatures can be checked
app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));

app.post('/webhooks/razorpay', guard.fastify('razorpay', async ({ event }) => {
  if (event.status === 'success') await markOrderPaid(event.orderId, event.amount);
}));

app.listen({ port: 3000 });`,
  },
  {
    id: 'pro',
    label: 'Pro license',
    file: 'server.js',
    code: `const guard = createPayGuard({
  secrets: { razorpay: { webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET } },
  licenseKey: process.env.PAY_GUARD_LICENSE,   // SPREAD-PRO-…  (checked offline)
  autoRetry: { maxAttempts: 5 },               // retry failed handlers: 2 s, 4 s, 8 s…
  alerts: { slackWebhookUrl: process.env.SLACK_WEBHOOK_URL },
  persistPath: './data/pay-guard.json',        // keep history across restarts
  diagnostics: { token: process.env.PAY_GUARD_DASHBOARD_TOKEN },
});`,
  },
];

/** Shown under the code tabs: where to get the secret and what URL to give the gateway. */
export const WHERE: Record<string, { secret: string; url: string; env: string }> = {
  razorpay: {
    secret: 'Razorpay Dashboard → Account & Settings → Webhooks → Add new webhook. You type the secret yourself — use a long random text and keep a copy.',
    url: 'In the same screen, set the Webhook URL to https://your-site.com/webhooks/razorpay and tick payment.captured, payment.failed and order.paid.',
    env: 'RAZORPAY_WEBHOOK_SECRET',
  },
  cashfree: {
    secret: 'Cashfree Dashboard → Developers → API Keys. Pay Guard uses your Secret Key to check webhooks.',
    url: 'Cashfree Dashboard → Developers → Webhooks → Add webhook URL: https://your-site.com/webhooks/cashfree',
    env: 'CASHFREE_SECRET_KEY',
  },
  phonepe: {
    secret: 'PhonePe Business Dashboard (or your onboarding email) gives you a Salt Key and a Salt Index (usually 1).',
    url: 'Send callbackUrl: https://your-site.com/webhooks/phonepe in each payment request you make to PhonePe.',
    env: 'PHONEPE_SALT_KEY',
  },
  stripe: {
    secret: 'Stripe Dashboard → Developers → Webhooks → Add endpoint. After saving, click "Reveal" under Signing secret (starts with whsec_).',
    url: 'Endpoint URL: https://your-site.com/webhooks/stripe and pick payment_intent.succeeded and payment_intent.payment_failed.',
    env: 'STRIPE_WEBHOOK_SECRET',
  },
  fastify: {
    secret: 'Same secrets as Express — pick your gateway tab to see where each one lives.',
    url: 'Same webhook URLs as Express.',
    env: 'RAZORPAY_WEBHOOK_SECRET',
  },
  pro: {
    secret: 'Your SPREAD-PRO-… key arrives by email after you buy. Put it in an environment variable, never in code.',
    url: 'Also paste it in the dashboard → Activate Pro, so the Pro screens unlock.',
    env: 'PAY_GUARD_LICENSE',
  },
};

/** What each coloured badge in the dashboard means, and what to do. */
export const OUTCOMES = [
  { key: 'processed', meaning: 'All good. Signature was correct and your code ran.', todo: 'Nothing.' },
  { key: 'duplicate', meaning: 'The gateway sent the same payment again. Your code was NOT run a second time.', todo: 'Nothing — this is Pay Guard protecting you.' },
  { key: 'invalid_signature', meaning: 'The request was not signed with your secret. Your code was not run.', todo: 'Check you used the right secret (test vs live) and express.raw() on the route.' },
  { key: 'handler_error', meaning: 'Your own code threw an error (for example the database was down).', todo: 'Open the event, read the error, fix it, then press Replay.' },
  { key: 'timeout', meaning: 'Your code took longer than 10 seconds.', todo: 'Reply fast and move slow work (emails, PDFs) to a background job.' },
  { key: 'retrying', meaning: 'Pro: Pay Guard is trying your code again automatically.', todo: 'Wait — it becomes Recovered or Handler error.' },
  { key: 'recovered', meaning: 'Pro: it failed first, then a retry worked.', todo: 'Nothing. Check why the first try failed if it happens often.' },
] as const;

/** What your handler receives as `event`. */
export const FIELDS = [
  { name: 'event.orderId', text: 'Your order id from the gateway' },
  { name: 'event.amount', text: 'Amount in rupees/dollars, e.g. 1299 (not paise)' },
  { name: 'event.status', text: "'success', 'failed', 'pending', 'refunded' or 'unknown' — the same words for every gateway" },
  { name: 'event.eventType', text: 'The gateway\'s own name, e.g. payment.captured' },
  { name: 'event.provider', text: "'razorpay', 'cashfree', 'phonepe' or 'stripe'" },
  { name: 'body', text: 'The full original JSON from the gateway, if you need more' },
  { name: 'replay', text: 'true when you pressed Replay in the dashboard' },
];

export const FREE = [
  'Last 50 events in memory',
  'Signature checks for all 4 gateways + custom HMAC',
  'Duplicate blocking',
  'Handler timing and plain-English insights',
  'Live dashboard + replay',
];

export const PRO = [
  'Everything in Free',
  'Unlimited history (10,000+ events, configurable)',
  'Automatic retry with backoff + gateway status fallback',
  'Slack / Discord alerts on failures',
  'CSV / JSON audit export',
  'Offline license — no phone-home, works air-gapped',
];

export const FAQ = [
  { q: 'Does my payment data go to Spread Apps?', a: 'No. Pay Guard runs inside your server. The dashboard reads your server directly from your browser. Card numbers, emails, phones and UPI ids are masked before anything is stored.' },
  { q: 'Why do I need express.raw() on the webhook route?', a: 'Gateways sign the exact bytes they send. express.json() changes the text, so the signature can no longer match. Pay Guard tells you clearly if this happens.' },
  { q: 'What happens with a duplicate webhook?', a: 'Pay Guard answers 200 (so the gateway stops retrying) and does not call your handler again. If the first delivery is still running, it answers 409 so the gateway tries later.' },
  { q: 'Chrome asks to "access other apps and services on this device"', a: 'That is Chrome protecting your local network: pay.spreadapps.in wants to read your localhost server. Click Allow. Pay Guard already sends the header Chrome needs.' },
  { q: 'My signatures fail only in production', a: 'Test and live modes have different secrets in every gateway. Use the live webhook secret with live keys — the dashboard insight will point to this.' },
  { q: 'Do I need a database?', a: 'No. Events live in memory (and optionally a JSON file). Duplicate protection works across restarts when persistPath is set.' },
];
