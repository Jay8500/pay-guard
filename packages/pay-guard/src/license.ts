import { createPublicKey, verify } from 'node:crypto';
import { PUBLIC_KEY_PEM } from './license-key.js';
import type { LicenseInfo } from './types.js';

const KEY_RE = /^SPREAD-PRO-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;

/**
 * Checks a Pro key offline: the payload must be signed by the Spread Apps private key and not expired.
 * No network call, no server — works on air-gapped machines.
 */
export function checkLicense(key: string | undefined, publicKeyPem: string = PUBLIC_KEY_PEM, nowSec = Math.floor(Date.now() / 1000)): LicenseInfo {
  if (!key) return { valid: false, plan: 'free' };
  const m = KEY_RE.exec(key.trim());
  if (!m) return { valid: false, plan: 'free', reason: 'This is not a SPREAD-PRO-… key.' };
  const [, body, sig] = m as unknown as [string, string, string];
  let ok = false;
  try {
    ok = verify(null, Buffer.from(body), createPublicKey(publicKeyPem), Buffer.from(sig, 'base64url'));
  } catch {
    ok = false;
  }
  if (!ok) return { valid: false, plan: 'free', reason: 'The key signature is not valid — it was changed or not issued by Spread Apps.' };
  let payload: { plan?: string; email?: string; exp?: number | null };
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as typeof payload;
  } catch {
    return { valid: false, plan: 'free', reason: 'The key payload cannot be read.' };
  }
  if (payload.plan !== 'pro') return { valid: false, plan: 'free', reason: 'The key is not a Pro key.' };
  if (typeof payload.exp === 'number' && payload.exp < nowSec) {
    return { valid: false, plan: 'free', email: payload.email, expiresAt: payload.exp, reason: `The key expired on ${new Date(payload.exp * 1000).toISOString().slice(0, 10)}.` };
  }
  const info: LicenseInfo = { valid: true, plan: 'pro' };
  if (payload.email) info.email = payload.email;
  if (typeof payload.exp === 'number') info.expiresAt = payload.exp;
  return info;
}
