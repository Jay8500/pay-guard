// CommonJS apps (Express 4 projects) can require() the package.
const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('@spreadapps/pay-guard');

test('CJS build exposes the API', () => {
  for (const name of ['createPayGuard', 'PayGuard', 'checkLicense', 'maskPayload', 'razorpay', 'cashfree', 'phonepe', 'stripe', 'custom']) {
    assert.equal(typeof pg[name], 'function', name);
  }
});

test('package has zero runtime dependencies', () => {
  const pkg = require('../package.json');
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0);
});
