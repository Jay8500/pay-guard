import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPayGuard, VERSION } from '@spreadapps/pay-guard';
import { SECRETS, razorpayDelivery, stripeDelivery } from './helpers.mjs';
import { proKey, TEST_PUBLIC_KEY } from './keys.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('VERSION matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
});

test('duplicate delivery is blocked and the handler runs only once', async () => {
  const g = createPayGuard({ secrets: SECRETS });
  let calls = 0;
  const handler = async () => { calls++; };
  const d = razorpayDelivery({ eventId: 'evt_dup' });
  const first = await g.process('razorpay', d.raw, d.headers, handler);
  const second = await g.process('razorpay', d.raw, d.headers, handler);
  assert.equal(first.event.outcome, 'processed');
  assert.equal(second.event.outcome, 'duplicate');
  assert.equal(second.status, 200, 'duplicates answer 200 so the gateway stops retrying');
  assert.equal(calls, 1);
  assert.match(second.event.insight, /duplicate payment.captured blocked/);
});

test('a second delivery while the first is still running gets 409', async () => {
  const g = createPayGuard({ secrets: SECRETS });
  const d = razorpayDelivery({ eventId: 'evt_parallel' });
  const slow = g.process('razorpay', d.raw, d.headers, () => sleep(80));
  await sleep(10);
  const again = await g.process('razorpay', d.raw, d.headers, async () => {});
  assert.equal(again.status, 409);
  assert.equal((await slow).status, 200);
});

test('handler error → 500 and the gateway retry is allowed to run again', async () => {
  const g = createPayGuard({ secrets: SECRETS });
  const d = razorpayDelivery({ eventId: 'evt_err' });
  const r1 = await g.process('razorpay', d.raw, d.headers, () => { throw new Error('DB down'); });
  assert.equal(r1.status, 500);
  assert.equal(r1.event.outcome, 'handler_error');
  assert.match(r1.event.insight, /"DB down"/);
  const r2 = await g.process('razorpay', d.raw, d.headers, async () => {});
  assert.equal(r2.event.outcome, 'processed', 'retry after an error is NOT a duplicate');
});

test('slow handler gets a "stalled" insight; very slow gets 504', async () => {
  const g = createPayGuard({ secrets: SECRETS, slowMs: 30, handlerTimeoutMs: 120 });
  const a = stripeDelivery({ id: 'evt_slow' });
  const r = await g.process('stripe', a.raw, a.headers, () => sleep(50));
  assert.match(r.event.insight, /handler execution stalled/);
  const b = stripeDelivery({ id: 'evt_timeout' });
  const t = await g.process('stripe', b.raw, b.headers, () => sleep(300));
  assert.equal(t.status, 504);
  assert.equal(t.event.outcome, 'timeout');
});

test('Free tier keeps the last 50 events; Pro keeps more', async () => {
  const free = createPayGuard({ secrets: SECRETS });
  const pro = createPayGuard({ secrets: SECRETS, licenseKey: proKey(), licensePublicKey: TEST_PUBLIC_KEY, maxEvents: 500 });
  assert.equal(pro.plan, 'pro');
  for (let i = 0; i < 60; i++) {
    const d = razorpayDelivery({ eventId: `evt_${i}` });
    await free.process('razorpay', d.raw, d.headers, async () => {});
    await pro.process('razorpay', d.raw, d.headers, async () => {});
  }
  assert.equal(free.diagnostics().events.length, 50);
  assert.equal(pro.diagnostics().events.length, 60);
});

test('Pro auto-retry recovers a failed handler with backoff', async () => {
  const g = createPayGuard({ secrets: SECRETS, licenseKey: proKey(), licensePublicKey: TEST_PUBLIC_KEY, autoRetry: { baseDelayMs: 100, maxAttempts: 3 } });
  let calls = 0;
  const d = razorpayDelivery({ eventId: 'evt_retry' });
  const r = await g.process('razorpay', d.raw, d.headers, async () => {
    calls++;
    if (calls < 2) throw new Error('temporary');
  });
  assert.equal(r.status, 500);
  assert.equal(r.event.outcome, 'retrying');
  await sleep(400);
  const e = g.diagnostics().events.find((x) => x.id === 'evt_retry');
  assert.equal(e.outcome, 'recovered');
  assert.equal(calls, 2);
  const dup = await g.process('razorpay', d.raw, d.headers, async () => { calls++; });
  assert.equal(dup.event.outcome, 'duplicate', 'gateway retry after recovery is blocked');
  assert.equal(calls, 2);
});

test('Free tier ignores Pro features and export refuses', () => {
  const g = createPayGuard({ secrets: SECRETS, autoRetry: true });
  assert.equal(g.plan, 'free');
  assert.throws(() => g.export('csv'), /Pro feature/);
});

test('Pro export: CSV has a header row and one line per event', async () => {
  const g = createPayGuard({ secrets: SECRETS, licenseKey: proKey(), licensePublicKey: TEST_PUBLIC_KEY });
  const d = razorpayDelivery({ eventId: 'evt_csv' });
  await g.process('razorpay', d.raw, d.headers, async () => {});
  const csv = g.export('csv').split('\n');
  assert.match(csv[0], /^timestamp,provider,id,eventType/);
  assert.equal(csv.length, 2);
  assert.match(csv[1], /razorpay,evt_csv,payment.captured,processed/);
});

test('persistPath saves events and restores duplicate protection after restart', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'pg-')), 'events.json');
  const g1 = createPayGuard({ secrets: SECRETS, persistPath: file });
  const d = razorpayDelivery({ eventId: 'evt_persist' });
  await g1.process('razorpay', d.raw, d.headers, async () => {});
  await g1.flush();
  const g2 = createPayGuard({ secrets: SECRETS, persistPath: file });
  assert.equal(g2.diagnostics().events.length, 1);
  const again = await g2.process('razorpay', d.raw, d.headers, async () => {});
  assert.equal(again.event.outcome, 'duplicate');
});

test('express(): raw body over HTTP, diagnostics with CORS + token, and replay', async () => {
  const g = createPayGuard({ secrets: SECRETS, diagnostics: { token: 'dash-token-123' } });
  let seen = 0;
  const hook = g.express('razorpay', async ({ replay }) => { seen++; if (replay) seen += 100; });
  const diag = g.diagnosticsMiddleware();
  const server = http.createServer((req, res) => diag(req, res, () => hook(req, res)));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const d = razorpayDelivery({ eventId: 'evt_http' });
    const res = await fetch(`${base}/webhooks/razorpay`, { method: 'POST', body: d.raw, headers: d.headers });
    assert.equal(res.status, 200);

    const pre = await fetch(`${base}/__spread-pay/diagnostics`, {
      method: 'OPTIONS',
      headers: { origin: 'https://pay.spreadapps.in', 'access-control-request-method': 'GET', 'access-control-request-private-network': 'true' },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'https://pay.spreadapps.in');
    assert.equal(pre.headers.get('access-control-allow-private-network'), 'true');

    assert.equal((await fetch(`${base}/__spread-pay/diagnostics`)).status, 401, 'token required');
    const evil = await fetch(`${base}/__spread-pay/diagnostics`, { headers: { origin: 'https://evil.example', authorization: 'Bearer dash-token-123' } });
    assert.equal(evil.status, 403);

    const ok = await fetch(`${base}/__spread-pay/diagnostics`, { headers: { origin: 'https://pay.spreadapps.in', authorization: 'Bearer dash-token-123' } });
    const body = await ok.json();
    assert.equal(body.totals.total, 1);
    assert.equal(body.events[0].id, 'evt_http');

    const rep = await fetch(`${base}/__spread-pay/replay/evt_http`, { method: 'POST', headers: { authorization: 'Bearer dash-token-123' } });
    assert.equal(rep.status, 200);
    assert.equal(seen, 102, 'handler ran once normally (+1) and once as a replay (+1, +100 for replay: true)');
  } finally {
    server.close();
  }
});

test('express(): a body already parsed by express.json() is explained, not silently accepted', async () => {
  const g = createPayGuard({ secrets: SECRETS });
  const hook = g.express('razorpay', async () => {});
  let status = 0;
  const res = { headersSent: false, writeHead(s) { status = s; }, end() {} };
  await hook({ headers: {}, body: { event: 'payment.captured' } }, res);
  assert.equal(status, 400);
  assert.match(g.diagnostics().events[0].insight, /express.raw/);
});

test('diagnostics without a token only answers this machine', async () => {
  const g = createPayGuard({ secrets: SECRETS });
  let status = 0;
  const res = { headersSent: false, setHeader() {}, writeHead(s) { status = s; }, end() {} };
  g.diagnosticsMiddleware()({ url: '/__spread-pay/diagnostics', method: 'GET', headers: {}, socket: { remoteAddress: '203.0.113.9' } }, res);
  await sleep(5);
  assert.equal(status, 403);
});
