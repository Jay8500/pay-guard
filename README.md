# Pay Guard by Spread Apps

**See why your payment webhooks fail or slow down, in plain English.**
Works with Razorpay, Cashfree, PhonePe PG and Stripe.

- **Package:** [`@spreadapps/pay-guard`](packages/pay-guard/README.md). Zero dependencies, runs on your server.
- **Docs and dashboard:** [pay.spreadapps.in](https://pay.spreadapps.in). The dashboard reads your server straight from your browser.

```
packages/pay-guard   npm package (TypeScript → ESM + CJS)
apps/dashboard       Angular docs + dashboard → pay.spreadapps.in
docs/ROADMAP.md      what's next
DEPLOYMENT.md        GitHub, Netlify, npm and license keys
```

## Develop

```bash
npm install
npm test                 # builds the package, runs node:test
npm run dev:dashboard    # http://localhost:4200
npm run build            # package + dashboard
npm run pack:check       # what would go to npm
```

MIT © Spread Apps
