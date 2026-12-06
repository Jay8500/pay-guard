#!/usr/bin/env node
/**
 * Spread Apps Pay Guard — offline Pro license tool. Runs only on YOUR machine; nothing is sent anywhere.
 *
 *   node scripts/generate-license.js keygen
 *       → creates keys/pay-guard.private.pem (keep secret, back it up) and prints the PUBLIC key
 *         to paste into src/license-key.ts before you publish the package.
 *
 *   node scripts/generate-license.js issue --email buyer@example.com [--days 30 | --lifetime] [--id INV-001]
 *       → prints a license key: SPREAD-PRO-<payload>.<signature>
 *
 *   node scripts/generate-license.js verify SPREAD-PRO-…
 *       → checks a key against your private key's public half.
 *
 * Keys are Ed25519 signatures over a small JSON payload. Anyone can READ the payload (it is base64),
 * nobody can CHANGE it or make a new one without your private key.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KEY_DIR = path.join(HERE, '..', '..', '..', 'keys');
const PRIVATE_PATH = path.join(KEY_DIR, 'pay-guard.private.pem');

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

function loadPrivateKey() {
  if (!fs.existsSync(PRIVATE_PATH)) {
    console.error(`No private key at ${PRIVATE_PATH}. Run: node scripts/generate-license.js keygen`);
    process.exit(1);
  }
  return crypto.createPrivateKey(fs.readFileSync(PRIVATE_PATH, 'utf8'));
}

function publicPem(privateKey) {
  return crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString();
}

function keygen() {
  if (fs.existsSync(PRIVATE_PATH) && !process.argv.includes('--force')) {
    console.error(`A private key already exists at ${PRIVATE_PATH}.`);
    console.error('Making a new one would make every key you already sold invalid. Use --force only if you really mean it.');
    process.exit(1);
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.mkdirSync(KEY_DIR, { recursive: true });
  fs.writeFileSync(PRIVATE_PATH, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  console.log(`Private key saved: ${PRIVATE_PATH}`);
  console.log('  → NEVER commit it (keys/ is in .gitignore). Back it up (e.g. a password manager).\n');
  console.log('Public key — paste into packages/pay-guard/src/license-key.ts (PUBLIC_KEY_PEM) and the dashboard:\n');
  console.log(publicKey.export({ type: 'spki', format: 'pem' }).toString());
}

function issue() {
  const email = arg('email');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Usage: issue --email buyer@example.com [--days 30 | --lifetime] [--id INV-001]');
    process.exit(1);
  }
  const now = Math.floor(Date.now() / 1000);
  const lifetime = process.argv.includes('--lifetime');
  const days = Number(arg('days') ?? 30);
  if (!lifetime && (!Number.isInteger(days) || days < 1)) {
    console.error('--days must be a whole number of days (or use --lifetime)');
    process.exit(1);
  }
  const payload = {
    v: 1,
    plan: 'pro',
    email,
    id: arg('id') ?? `PG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    iat: now,
    exp: lifetime ? null : now + days * 86400,
  };
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.sign(null, Buffer.from(body), loadPrivateKey());
  const key = `SPREAD-PRO-${body}.${b64url(sig)}`;
  console.log(key);
  console.error(`\nIssued ${payload.id} for ${email} — ${lifetime ? 'lifetime' : `valid ${days} days (until ${new Date(payload.exp * 1000).toISOString().slice(0, 10)})`}`);
}

function verify() {
  const key = process.argv[3] ?? '';
  const m = /^SPREAD-PRO-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(key.trim());
  if (!m) {
    console.error('Not a SPREAD-PRO-… key');
    process.exit(1);
  }
  const ok = crypto.verify(null, Buffer.from(m[1]), crypto.createPublicKey(publicPem(loadPrivateKey())), Buffer.from(m[2], 'base64url'));
  const payload = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
  console.log(ok ? 'VALID' : 'INVALID SIGNATURE', payload);
  process.exit(ok ? 0 : 1);
}

const cmd = process.argv[2];
if (cmd === 'keygen') keygen();
else if (cmd === 'issue') issue();
else if (cmd === 'verify') verify();
else {
  console.log('Commands: keygen | issue --email <email> [--days N | --lifetime] [--id ID] | verify <key>');
  process.exit(cmd ? 1 : 0);
}
