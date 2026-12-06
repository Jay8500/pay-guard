# @spreadapps/pay-guard

**See why your payment webhooks fail or slow down, in plain English.**

Pay Guard sits in front of your Razorpay, Cashfree, PhonePe PG and Stripe webhook routes. For every delivery it:

- **checks the signature**, so forged or wrong-secret calls never reach your code
- **blocks duplicate deliveries**, so a customer is never credited twice
- **measures your handler**, flagging slow ones and timing out stuck ones
- **explains failures in one sentence**, for example "Razorpay webhook failed the signature check: make sure the route reads the RAW body…"
- **masks personal data** (card numbers, email, phone, VPA, name) before anything is stored

It has zero dependencies and runs on your own server. No payment data is ever sent to Spread Apps.
To see the events, open the free dashboard at **[pay.spreadapps.in/dashboard](https://pay.spreadapps.in/dashboard)**. It reads your server straight from your browser.

```bash
npm install @spreadapps/pay-guard
```

Requires Node 18 or newer. Ships both ESM and CommonJS.

## Set it up in 5 steps

1. **Install:** `npm install @spreadapps/pay-guard`
2. **Add the code** below to your server. Copy your gateway's webhook secret into `.env` and replace `markOrderPaid` with your own "mark the order as paid" code.
3. **Tell your gateway** to send webhooks to `https://your-site.com/webhooks/<gateway>`. To test on your laptop, use a tunnel such as ngrok, or `stripe listen` for Stripe.
4. **Open [the dashboard](https://pay.spreadapps.in/dashboard)**, untick *Demo mode* and click *Connect*. For a server on the internet, set `diagnostics.token` and paste the same token in the dashboard.
5. **Read the badges.** Each one has a plain sentence explaining it. After fixing a bug, press *Replay webhook* to run your code again for that payment.

Where to find each secret:

| Gateway | Where |
| --- | --- |
| Razorpay | Dashboard → Account & Settings → Webhooks → Add new webhook (you choose the secret) |
| Cashfree | Dashboard → Developers → API Keys → Secret Key |
| PhonePe PG | Salt Key + Salt Index from your PhonePe Business dashboard or onboarding email |
| Stripe | Dashboard → Developers → Webhooks → your endpoint → Signing secret (`whsec_…`) |

Step-by-step guide with copy-paste code for each gateway: **[pay.spreadapps.in/docs](https://pay.spreadapps.in/docs#quickstart)**

## Express

```ts
import express from 'express';
import { createPayGuard } from '@spreadapps/pay-guard';

const app = express();
const guard = createPayGuard({
  secrets: {
    razorpay: { webhookSecret: process.env.RZP_WEBHOOK_SECRET! },
    stripe: { endpointSecret: process.env.STRIPE_WEBHOOK_SECRET! },
  },
  diagnostics: { token: process.env.PAY_GUARD_TOKEN }, // required when the server is not on localhost
});

app.use(guard.diagnosticsMiddleware()); // before your other routes

// IMPORTANT: webhook routes need the RAW body for signature checks
app.post('/webhooks/razorpay', express.raw({ type: 'application/json' }), guard.express('razorpay', async ({ event }) => {
  await markOrderPaid(event.orderId, event.amount); // runs once per real payment
}));
app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), guard.express('stripe', async ({ event }) => {
  await markOrderPaid(event.orderId, event.amount);
}));
```

Your handler gets `{ event, body, replay }`:

| Field | What it is |
| --- | --- |
| `event` | Normalized: `provider`, `eventType`, `orderId`, `paymentId`, `amount` (major units, e.g. 1299.00), `currency`, `status` (`success`, `failed`, `pending`, `refunded` or `unknown`) |
| `body` | The gateway's parsed JSON, unmasked |
| `replay` | `true` when you pressed **Replay** in the dashboard |

The responses Pay Guard sends to the gateway:

| Status | Meaning |
| --- | --- |
| `200` | Processed, or a duplicate that was already processed |
| `401` | Bad signature |
| `409` | The same event is still being processed |
| `500` | Your handler threw |
| `504` | Your handler went over `handlerTimeoutMs` |

On `500` and `504` the event is unmarked, so the gateway's own retry can succeed.

## Fastify and plain node:http

```ts
fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
fastify.post('/webhooks/cashfree', guard.fastify('cashfree', handler));

http.createServer((req, res) => guard.diagnosticsMiddleware()(req, res, () => guard.node('phonepe', handler)(req, res)));
```

## Gateways

| Gateway | Secret option | Notes |
| --- | --- | --- |
| Razorpay | `razorpay.webhookSecret` | `X-Razorpay-Signature` header (hex HMAC-SHA256); duplicates detected via `X-Razorpay-Event-Id` |
| Cashfree | `cashfree.secretKey` | `x-webhook-signature` + `x-webhook-timestamp`; old timestamps rejected (`toleranceSec`, default 300) |
| PhonePe PG | `phonepe.saltKey`, `phonepe.saltIndex` | `X-VERIFY` callback check (SHA256 + `###` + salt index) |
| Stripe | `stripe.endpointSecret` | `Stripe-Signature` `t=…,v1=…`, 300 s tolerance |
| Any HMAC | `custom: { secret, header, algorithm?, encoding?, prefix?, paths? }` | Map fields with dot paths, e.g. `paths: { orderId: 'data.order.id' }` |

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `slowMs` | `3000` | Handlers slower than this are flagged as slow |
| `handlerTimeoutMs` | `10000` | Gives up and answers `504` |
| `maxEvents` | 50 (Free) / 10,000 (Pro) | Events kept for the dashboard |
| `persistPath` | (none) | Save events (masked) to a JSON file so they survive restarts |
| `diagnostics.token` | (none) | Bearer token for the dashboard. Without it, only `localhost` may read diagnostics |
| `diagnostics.allowedOrigins` | `pay.spreadapps.in`, `localhost:4200` (always) | Extra browser origins allowed to read diagnostics |
| `diagnostics.basePath` | `/__spread-pay` | Where the diagnostics routes are mounted |
| `licenseKey` | (none) | `SPREAD-PRO-…` key that unlocks Pro |

## Free and Pro

| | Free | Pro |
| --- | --- | --- |
| Signature checks, duplicate blocking, latency, insights, PII masking | ✓ | ✓ |
| Dashboard and replay | last 50 events | 10,000 events (`maxEvents`) |
| Automatic retry (`autoRetry: { maxAttempts, baseDelayMs, statusCheck }`) | | ✓ |
| Slack and Discord alerts (`alerts: { slackWebhookUrl, discordWebhookUrl, on }`) | | ✓ |
| CSV and JSON export (`guard.export('csv')`, `GET /__spread-pay/export`) | | ✓ |

Pro keys are checked **offline** using an Ed25519 signature. Pay Guard never phones home.
To buy a key, see [pay.spreadapps.in/docs#pricing](https://pay.spreadapps.in/docs#pricing).

## Diagnostics endpoint

| Route | What it does |
| --- | --- |
| `GET /__spread-pay/diagnostics` | Totals, per-gateway stats, insights and recent events (masked) |
| `POST /__spread-pay/replay/:eventId` | Runs your handler again with `replay: true`. Bodies are kept in memory only, for 1 hour |
| `GET /__spread-pay/export?format=csv\|json` | Pro only |

## Security notes

- Signatures are compared in constant time.
- Stored events and diagnostics are **masked**. The unmasked body used for Replay stays in memory only and expires after 1 hour.
- In production, set `diagnostics.token` and serve your app over HTTPS.

MIT © Spread Apps
