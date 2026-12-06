/**
 * @spreadapps/pay-guard — webhook guard for Razorpay, Cashfree, PhonePe PG and Stripe. By Spread Apps.
 *
 *   import { createPayGuard } from '@spreadapps/pay-guard';
 *   const guard = createPayGuard({ secrets: { razorpay: { webhookSecret: process.env.RZP_WEBHOOK_SECRET! } } });
 *   app.use(guard.diagnosticsMiddleware());
 *   app.post('/webhooks/razorpay', express.raw({ type: 'application/json' }), guard.express('razorpay', async ({ event }) => {
 *     await markOrderPaid(event.orderId);
 *   }));
 */
export { PayGuard, createPayGuard } from './guard.js';
export type { GuardResult } from './guard.js';
export { checkLicense } from './license.js';
export { maskPayload } from './mask.js';
export { razorpay, cashfree, phonepe, stripe, custom } from './providers/index.js';
export type { ProviderAdapter, VerifyResult, Normalized } from './providers/adapter.js';
export { VERSION } from './version.js';
export type * from './types.js';
