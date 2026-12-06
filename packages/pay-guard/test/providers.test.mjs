import test from 'node:test';
import assert from 'node:assert/strict';
import { createPayGuard, maskPayload } from '@spreadapps/pay-guard';
import { SECRETS, cashfreeDelivery, customDelivery, phonepeDelivery, razorpayDelivery, stripeDelivery } from './helpers.mjs';

const ok = async () => {};
const guard = () => createPayGuard({ secrets: SECRETS });

test('Razorpay: valid signature is processed and normalised', async () => {
  const d = razorpayDelivery();
  const r = await guard().process('razorpay', d.raw, d.headers, ok);
  assert.equal(r.status, 200);
  assert.equal(r.event.outcome, 'processed');
  assert.equal(r.event.id, 'evt_rzp_001');
  assert.equal(r.event.orderId, 'order_XYZ');
  assert.equal(r.event.paymentId, 'pay_ABC');
  assert.equal(r.event.amount, 499);
  assert.equal(r.event.currency, 'INR');
  assert.equal(r.event.status, 'success');
});

test('Razorpay: tampered body is blocked with a plain-English reason', async () => {
  const d = razorpayDelivery();
  const r = await guard().process('razorpay', d.raw.replace('49900', '99'), d.headers, ok);
  assert.equal(r.status, 401);
  assert.equal(r.event.outcome, 'invalid_signature');
  assert.match(r.event.insight, /Razorpay webhook blocked: invalid signature/);
});

test('Cashfree: timestamp + raw body, base64 HMAC', async () => {
  const d = cashfreeDelivery();
  const r = await guard().process('cashfree', d.raw, d.headers, ok);
  assert.equal(r.status, 200, r.event.insight);
  assert.equal(r.event.amount, 250.5);
  assert.equal(r.event.orderId, 'order_cf_1');
  assert.equal(r.event.status, 'success');
});

test('Cashfree: an old timestamp is refused as a possible replay', async () => {
  const d = cashfreeDelivery({ ts: String(Date.now() - 60 * 60_000) });
  const r = await guard().process('cashfree', d.raw, d.headers, ok);
  assert.equal(r.event.outcome, 'invalid_signature');
  assert.match(r.event.insight, /possible replay/);
});

test('PhonePe: X-VERIFY = sha256(base64 + salt) ### index, decoded response is normalised', async () => {
  const d = phonepeDelivery();
  const r = await guard().process('phonepe', d.raw, d.headers, ok);
  assert.equal(r.status, 200, r.event.insight);
  assert.equal(r.event.amount, 1000);
  assert.equal(r.event.orderId, 'MT_77');
  assert.equal(r.event.status, 'success');
});

test('PhonePe: wrong salt index is rejected', async () => {
  const d = phonepeDelivery();
  d.headers['x-verify'] = d.headers['x-verify'].replace(/###1$/, '###2');
  const r = await guard().process('phonepe', d.raw, d.headers, ok);
  assert.match(r.event.insight, /salt index/);
});

test('Stripe: v1 signature with tolerance; old t= is refused', async () => {
  const good = stripeDelivery();
  const r = await guard().process('stripe', good.raw, good.headers, ok);
  assert.equal(r.status, 200, r.event.insight);
  assert.equal(r.event.amount, 19);
  assert.equal(r.event.currency, 'USD');
  assert.equal(r.event.orderId, 'ord_9');
  const old = stripeDelivery({ id: 'evt_old', t: Math.floor(Date.now() / 1000) - 3600 });
  const r2 = await guard().process('stripe', old.raw, old.headers, ok);
  assert.equal(r2.event.outcome, 'invalid_signature');
  assert.match(r2.event.insight, /possible replay/);
});

test('Custom HMAC with prefix and field paths', async () => {
  const d = customDelivery();
  const r = await guard().process('custom', d.raw, d.headers, ok);
  assert.equal(r.status, 200, r.event.insight);
  assert.equal(r.event.status, 'success');
  assert.equal(r.event.amount, 75);
});

test('sensitive fields are masked in the stored payload, ids are not', async () => {
  const d = razorpayDelivery();
  const r = await guard().process('razorpay', d.raw, d.headers, ok);
  const p = JSON.stringify(r.event.payload);
  assert.ok(!p.includes('asha@example.com') && !p.includes('9876543210') && !p.includes('asha@okhdfc'), p);
  assert.ok(p.includes('order_XYZ'));
  assert.equal(maskPayload({ note: 'card 4111 1111 1111 1111 paid' }).note, 'card **** **** **** 1111 paid');
  assert.equal(maskPayload({ order: '1234567890123' }).order, '1234567890123', 'non-Luhn ids stay readable');
});

test('a route for a gateway without secrets fails loudly at setup', () => {
  const g = createPayGuard({ secrets: { razorpay: SECRETS.razorpay } });
  assert.throws(() => g.express('stripe', ok), /No secret configured for "stripe"/);
});
