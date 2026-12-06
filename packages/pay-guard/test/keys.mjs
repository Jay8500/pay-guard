// A throwaway keypair for tests, so tests never need the real private key.
import { generateKeyPairSync, sign } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
export const TEST_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' }).toString();

export function proKey({ email = 'buyer@example.com', exp = Math.floor(Date.now() / 1000) + 86400, plan = 'pro' } = {}) {
  const body = Buffer.from(JSON.stringify({ v: 1, plan, email, id: 'PG-TEST', iat: Math.floor(Date.now() / 1000), exp })).toString('base64url');
  return `SPREAD-PRO-${body}.${sign(null, Buffer.from(body), privateKey).toString('base64url')}`;
}
