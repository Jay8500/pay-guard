import { Injectable, signal } from '@angular/core';
import type { Diagnostics, PayEvent } from '@pay/types';
import { demoDiagnostics } from './demo-data';

export type ConnStatus = 'demo' | 'connecting' | 'live' | 'error';

const ENDPOINT_KEY = 'pay-guard-endpoint';
const TOKEN_KEY = 'pay-guard-token';
export const DEFAULT_ENDPOINT = 'http://localhost:3000/__spread-pay/diagnostics';
const POLL_MS = 5000;

/**
 * The dashboard's data. Demo mode uses built-in sample data. Live mode reads YOUR server's
 * diagnostics endpoint straight from this browser — nothing passes through Spread Apps.
 */
@Injectable({ providedIn: 'root' })
export class PayStore {
  readonly demo = signal(true);
  readonly endpoint = signal(read(localStorage, ENDPOINT_KEY) ?? DEFAULT_ENDPOINT);
  /** Kept only for this browser tab (sessionStorage). */
  readonly token = signal(read(sessionStorage, TOKEN_KEY) ?? '');
  readonly data = signal<Diagnostics | null>(null);
  readonly status = signal<ConnStatus>('demo');
  readonly error = signal('');
  readonly updatedAt = signal(0);

  private timer: ReturnType<typeof setInterval> | undefined;

  start(): void {
    if (this.demo()) this.useDemo();
    else void this.connect();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  setDemo(on: boolean): void {
    this.demo.set(on);
    this.stop();
    if (on) this.useDemo();
    else void this.connect();
  }

  async connect(): Promise<void> {
    this.stop();
    this.demo.set(false);
    write(localStorage, ENDPOINT_KEY, this.endpoint().trim());
    write(sessionStorage, TOKEN_KEY, this.token().trim());
    this.status.set('connecting');
    this.error.set('');
    await this.refresh();
    this.timer = setInterval(() => void this.refresh(), POLL_MS);
  }

  async refresh(): Promise<void> {
    if (this.demo()) return;
    try {
      const res = await fetch(this.endpoint().trim(), { headers: this.authHeaders(), cache: 'no-store' });
      if (!res.ok) return this.fail(this.explainStatus(res.status));
      this.data.set((await res.json()) as Diagnostics);
      this.status.set('live');
      this.error.set('');
      this.updatedAt.set(Date.now());
    } catch {
      this.fail(
        `Could not reach ${this.endpoint().trim()}. Check that your server is running and that app.use(guard.diagnosticsMiddleware()) is added. ` +
          'If Chrome asked to "access other apps and services on this device", click Allow.',
      );
    }
  }

  /** Re-run your handler for one event. Demo mode simulates it. */
  async replay(e: PayEvent): Promise<{ ok: boolean; message: string; event?: PayEvent }> {
    if (this.demo()) {
      const replayed: PayEvent = { ...e, timestamp: Date.now(), outcome: 'processed', attempts: 1, latencyMs: 96 + Math.round(Math.random() * 80) };
      delete replayed.error;
      replayed.insight = `Replayed: ${e.provider === 'stripe' ? 'Stripe' : e.provider[0]!.toUpperCase() + e.provider.slice(1)} ${e.eventType} processed in ${replayed.latencyMs}ms.`;
      const d = this.data();
      if (d) this.data.set({ ...d, events: [replayed, ...d.events] });
      return { ok: true, message: 'Replayed in demo mode — your handler would run again with replay: true.', event: replayed };
    }
    const url = this.endpoint().trim().replace(/\/diagnostics\/?$/, `/replay/${encodeURIComponent(e.id)}`);
    try {
      const res = await fetch(url, { method: 'POST', headers: this.authHeaders(), cache: 'no-store' });
      const body = (await res.json()) as PayEvent | { error: string };
      await this.refresh();
      if (!res.ok || !('insight' in body)) {
        return { ok: false, message: ('error' in body && body.error) || this.explainStatus(res.status) };
      }
      return { ok: true, message: body.insight, event: body };
    } catch {
      return { ok: false, message: `Could not reach ${url}.` };
    }
  }

  private useDemo(): void {
    this.data.set(demoDiagnostics());
    this.status.set('demo');
    this.error.set('');
    this.updatedAt.set(Date.now());
  }

  private fail(message: string): void {
    this.status.set('error');
    this.error.set(message);
  }

  private authHeaders(): Record<string, string> {
    const t = this.token().trim();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }

  private explainStatus(status: number): string {
    if (status === 401) return 'Your server asked for a token. Paste the same value you set in diagnostics.token.';
    if (status === 403) return 'Your server refused this request: add a diagnostics.token (for remote servers) or add this site to diagnostics.allowedOrigins.';
    if (status === 404) return 'Nothing found at that address. Check the URL ends with /__spread-pay/diagnostics.';
    return `Your server answered with HTTP ${status}.`;
  }
}

function read(store: Storage, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function write(store: Storage, key: string, value: string): void {
  try {
    if (value) store.setItem(key, value);
    else store.removeItem(key);
  } catch {
    // storage blocked — keep it in memory only
  }
}
