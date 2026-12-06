# Pay Guard roadmap

## Done (0.1.0)
- Gateways: Razorpay, Cashfree, PhonePe PG (v1 X-VERIFY), Stripe, plus custom HMAC; normalized events.
- Delivery handling: duplicate blocking (200 when already processed, 409 while still in flight), latency, handler timeout, PII masking, plain-English insights.
- Diagnostics endpoint (bearer token, CORS, Chrome Private Network Access header), Replay, persistence to a file.
- Pro: offline Ed25519 license, auto-retry with backoff and `statusCheck`, Slack/Discord alerts, CSV/JSON export.
- pay.spreadapps.in: docs, plus a dashboard with demo and live modes.

## Next
- [ ] **Payments for Pro.** Today Pro shows "Coming soon" (`proOnSale: false` in site.ts). Next step is a Razorpay Payment Link or Stripe Checkout, then issue the key by hand. Later: a webhook that issues and emails keys automatically (from @mail.spreadapps.in through Resend).
- [ ] **PhonePe PG v2** (OAuth plus the `Authorization` SHA256 username:password callback check) next to v1.
- [ ] More gateways: PayU, Paytm, Juspay, Easebuzz.
- [ ] Gateway **status-check helpers**, so `autoRetry.statusCheck` works out of the box (Razorpay fetch payment, Cashfree get order, Stripe retrieve PaymentIntent).
- [ ] Redis/DB-backed idempotency store, for apps running more than one server instance. Today the store is per process.
- [ ] Dashboard: charts over time, filtering by date, and a shareable incident summary.
- [ ] Server-side enforcement of the Pro features shown in the dashboard. Today it is client-side only (export and alert-rule UI); the package's own limits are enforced on the server.
- [ ] Add a portfolio card on spreadapps.in once it is live.
