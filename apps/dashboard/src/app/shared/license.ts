import { Injectable, computed, signal } from '@angular/core';
import { SITE } from './site';

export interface LicenseState {
  plan: 'free' | 'pro';
  email?: string;
  expiresAt?: number | null;
  reason?: string;
}

const STORAGE_KEY = 'pay-guard-license';
const KEY_RE = /^SPREAD-PRO-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Checks a Pro key in the browser with WebCrypto (Ed25519) — the same check the npm package does on the server.
 * Nothing is sent anywhere. The key is kept in this browser's localStorage only.
 */
@Injectable({ providedIn: 'root' })
export class LicenseService {
  readonly state = signal<LicenseState>({ plan: 'free' });
  readonly isPro = computed(() => this.state().plan === 'pro');

  constructor() {
    const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
    if (saved) void this.activate(saved, false);
  }

  async activate(key: string, save = true): Promise<LicenseState> {
    const result = await this.verify(key.trim());
    this.state.set(result);
    if (result.plan === 'pro' && save) localStorage.setItem(STORAGE_KEY, key.trim());
    if (result.plan !== 'pro' && !save) localStorage.removeItem(STORAGE_KEY);
    return result;
  }

  deactivate(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.state.set({ plan: 'free' });
  }

  private async verify(key: string): Promise<LicenseState> {
    const m = KEY_RE.exec(key);
    if (!m) return { plan: 'free', reason: 'This is not a SPREAD-PRO-… key.' };
    if (!crypto?.subtle) return { plan: 'free', reason: 'This browser cannot check keys (no WebCrypto). Try a current Chrome, Edge, Firefox or Safari.' };
    const [, body, sig] = m as unknown as [string, string, string];
    try {
      const der = SITE.licensePublicKeyPem.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
      const spki = b64urlToBytes(der.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
      const pub = await crypto.subtle.importKey('spki', spki, { name: 'Ed25519' }, false, ['verify']);
      const ok = await crypto.subtle.verify({ name: 'Ed25519' }, pub, b64urlToBytes(sig), new TextEncoder().encode(body));
      if (!ok) return { plan: 'free', reason: 'The key signature is not valid — it was changed or not issued by Spread Apps.' };
      const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(body))) as { plan?: string; email?: string; exp?: number | null };
      if (payload.plan !== 'pro') return { plan: 'free', reason: 'This is not a Pro key.' };
      if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
        return { plan: 'free', reason: `This key expired on ${new Date(payload.exp * 1000).toLocaleDateString('en-IN')}.` };
      }
      const state: LicenseState = { plan: 'pro', expiresAt: payload.exp ?? null };
      if (payload.email) state.email = payload.email;
      return state;
    } catch {
      return { plan: 'free', reason: 'This browser could not check the key (Ed25519 not supported). Update your browser and try again.' };
    }
  }
}
