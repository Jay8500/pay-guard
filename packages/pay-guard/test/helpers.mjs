// Builds webhook deliveries signed exactly like each gateway does.
import { createHash, createHmac } from 'node:crypto';

export const SECRETS = {
  razorpay: { webhookSecret: 'rzp_whsec_test_123' },
  cashfree: { secretKey: 'cf_secret_test_456' },
  phonepe: { saltKey: 'pp-salt-key-789', saltIndex: 1 },
  stripe: { endpointSecret: 'whsec_test_abc' },
  custom: { secret: 'custom-secret', header: 'x-signature', prefix: 'sha256=', paths: { id: 'id', eventType: 'type', status: 'status', amount: 'amount', currency: 'currency', orderId: 'order' } },
};

const hmacHex = (secret, data) => createHmac('sha256', secret).update(data).digest('hex');

export function razorpayDelivery({ eventId = 'evt_rzp_001', status = 'captured', amount = 49900 } = {}) {
  const raw = JSON.stringify({
    entity: 'event',
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_ABC', order_id: 'order_XYZ', amount, currency: 'INR', status, email: 'asha@example.com', contact: '+919876543210', vpa: 'asha@okhdfc', card: { last4: '1111' } } } },
  });
  return { raw, headers: { 'x-razorpay-signature': hmacHex(SECRETS.razorpay.webhookSecret, raw), 'x-razorpay-event-id': eventId, 'content-type': 'application/json' } };
}

export function cashfreeDelivery({ ts = String(Date.now()), paymentId = 5114910001 } = {}) {
  const raw = JSON.stringify({
    type: 'PAYMENT_SUCCESS_WEBHOOK',
    data: { order: { order_id: 'order_cf_1', order_amount: 250.5, order_currency: 'INR' }, payment: { cf_payment_id: paymentId, payment_status: 'SUCCESS', payment_amount: 250.5, payment_currency: 'INR' }, customer_details: { customer_email: 'ravi@example.com', customer_phone: '9999999999' } },
  });
  const sig = createHmac('sha256', SECRETS.cashfree.secretKey).update(ts + raw).digest('base64');
  return { raw, headers: { 'x-webhook-signature': sig, 'x-webhook-timestamp': ts } };
}

export function phonepeDelivery({ code = 'PAYMENT_SUCCESS', txn = 'T2412060001' } = {}) {
  const inner = { success: true, code, data: { merchantId: 'M1', merchantTransactionId: 'MT_77', transactionId: txn, amount: 100000, state: code === 'PAYMENT_SUCCESS' ? 'COMPLETED' : 'FAILED' } };
  const b64 = Buffer.from(JSON.stringify(inner)).toString('base64');
  const raw = JSON.stringify({ response: b64 });
  const xv = createHash('sha256').update(b64 + SECRETS.phonepe.saltKey).digest('hex') + '###' + SECRETS.phonepe.saltIndex;
  return { raw, headers: { 'x-verify': xv } };
}

export function stripeDelivery({ id = 'evt_1Stripe', t = Math.floor(Date.now() / 1000), type = 'payment_intent.succeeded' } = {}) {
  const raw = JSON.stringify({ id, type, data: { object: { id: 'pi_123', object: 'payment_intent', amount: 1900, amount_received: 1900, currency: 'usd', status: 'succeeded', metadata: { order_id: 'ord_9' } } } });
  return { raw, headers: { 'stripe-signature': `t=${t},v1=${hmacHex(SECRETS.stripe.endpointSecret, `${t}.${raw}`)}` } };
}

export function customDelivery() {
  const raw = JSON.stringify({ id: 'c_1', type: 'payment.done', status: 'PAID', amount: 75, currency: 'INR', order: 'o_1' });
  return { raw, headers: { 'x-signature': `sha256=${hmacHex(SECRETS.custom.secret, raw)}` } };
}
