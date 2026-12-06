import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkLicense } from '@spreadapps/pay-guard';
import { proKey, TEST_PUBLIC_KEY } from './keys.mjs';

test('valid Pro key is accepted offline', () => {
  const info = checkLicense(proKey(), TEST_PUBLIC_KEY);
  assert.equal(info.valid, true);
  assert.equal(info.plan, 'pro');
  assert.equal(info.email, 'buyer@example.com');
});

test('lifetime key (exp null) is accepted', () => {
  assert.equal(checkLicense(proKey({ exp: null }), TEST_PUBLIC_KEY).plan, 'pro');
});

test('expired, tampered and foreign keys are rejected with a reason', () => {
  const expired = checkLicense(proKey({ exp: 1000 }), TEST_PUBLIC_KEY);
  assert.equal(expired.plan, 'free');
  assert.match(expired.reason, /expired/);

  const key = proKey();
  const [head, sig] = key.split('.');
  const forged = Buffer.from(JSON.stringify({ v: 1, plan: 'pro', email: 'x@y.z', exp: null })).toString('base64url');
  assert.match(checkLicense(`SPREAD-PRO-${forged}.${sig}`, TEST_PUBLIC_KEY).reason, /signature is not valid/);
  assert.equal(checkLicense(`${head}.${sig}x`, TEST_PUBLIC_KEY).plan, 'free');
  assert.match(checkLicense('hello', TEST_PUBLIC_KEY).reason, /not a SPREAD-PRO/);
  assert.match(checkLicense(key).reason ?? '', /signature is not valid/, 'a test key is not valid against the real Spread Apps key');
});

test('the shipped public key matches the private key on this machine (if present)', () => {
  const script = fileURLToPath(new URL('../scripts/generate-license.js', import.meta.url));
  let key;
  try {
    key = execFileSync(process.execPath, [script, 'issue', '--email', 'selftest@example.com', '--days', '1'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return; // CI / other machines don't have the private key — skip
  }
  const info = checkLicense(key);
  assert.equal(info.plan, 'pro', 'src/license-key.ts must contain the public half of keys/pay-guard.private.pem');
  const src = readFileSync(new URL('../src/license-key.ts', import.meta.url), 'utf8');
  assert.match(src, /BEGIN PUBLIC KEY/);
});
