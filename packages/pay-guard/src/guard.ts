import type { IncomingMessage, ServerResponse } from 'node:http';
import { Alerter } from './alerts.js';
import { safeEqual } from './crypto.js';
import { LABEL, say, stats, summarize } from './insights.js';
import { checkLicense } from './license.js';
import { maskPayload } from './mask.js';
import type { ProviderAdapter } from './providers/adapter.js';
import { cashfree } from './providers/cashfree.js';
import { custom } from './providers/custom.js';
import { phonepe } from './providers/phonepe.js';
import { razorpay } from './providers/razorpay.js';
import { stripe } from './providers/stripe.js';
import { EventStore } from './store.js';
import type {
  Diagnostics,
  Headers,
  LicenseInfo,
  PayEvent,
  PayGuardOptions,
  ProviderName,
  RetryConfig,
  WebhookHandler,
} from './types.js';
import { VERSION } from './version.js';

const FREE_EVENTS = 50;
const DEFAULT_ORIGINS = ['https://pay.spreadapps.in', 'http://localhost:4200'];

/** What to send back to the gateway. */
export interface GuardResult {
  status: number;
  body: Record<string, unknown>;
  event: PayEvent;
}

type NextFn = (err?: unknown) => void;
type ExpressLikeReq = IncomingMessage & { body?: unknown; rawBody?: unknown; params?: Record<string, string> };

/**
 * One PayGuard per app. Create it once and use it on every webhook route:
 *
 *   const guard = createPayGuard({ secrets: { razorpay: { webhookSecret } } });
 *   app.post('/webhooks/razorpay', express.raw({ type: 'application/json' }), guard.express('razorpay', onPayment));
 *   app.use(guard.diagnosticsMiddleware());
 */
export class PayGuard {
  readonly license: LicenseInfo;
  private readonly store: EventStore;
  private readonly adapters = new Map<ProviderName, ProviderAdapter>();
  private readonly handlers = new Map<ProviderName, WebhookHandler>();
  private readonly alerter: Alerter | undefined;
  private readonly retry: Required<Omit<RetryConfig, 'statusCheck'>> & Pick<RetryConfig, 'statusCheck'> | undefined;
  private readonly slowMs: number;
  private readonly timeoutMs: number;
  private readonly basePath: string;
  private readonly origins: Set<string>;
  private warned = new Set<string>();

  constructor(private readonly opts: PayGuardOptions) {
    this.license = checkLicense(opts.licenseKey, opts.licensePublicKey);
    const pro = this.license.plan === 'pro';
    if (opts.licenseKey && !pro) this.warn('license', `[pay-guard] License not accepted: ${this.license.reason} Running on the Free tier.`);

    this.store = new EventStore(pro ? Math.max(100, opts.maxEvents ?? 10_000) : FREE_EVENTS, opts.persistPath);
    this.slowMs = opts.slowMs ?? 3000;
    this.timeoutMs = opts.handlerTimeoutMs ?? 10_000;
    this.basePath = (opts.diagnostics?.basePath ?? '/__spread-pay').replace(/\/$/, '');
    this.origins = new Set([...DEFAULT_ORIGINS, ...(opts.diagnostics?.allowedOrigins ?? [])]);

    const s = opts.secrets;
    if (s.razorpay) this.adapters.set('razorpay', razorpay(s.razorpay.webhookSecret));
    if (s.cashfree) this.adapters.set('cashfree', cashfree(s.cashfree.secretKey, s.cashfree.toleranceSec));
    if (s.phonepe) this.adapters.set('phonepe', phonepe(s.phonepe.saltKey, s.phonepe.saltIndex));
    if (s.stripe) this.adapters.set('stripe', stripe(s.stripe.endpointSecret, s.stripe.toleranceSec));
    if (s.custom) this.adapters.set('custom', custom(s.custom));

    if (opts.autoRetry) {
      if (pro) {
        const r = opts.autoRetry === true ? {} : opts.autoRetry;
        this.retry = { maxAttempts: Math.max(1, r.maxAttempts ?? 5), baseDelayMs: Math.max(100, r.baseDelayMs ?? 2000), statusCheck: r.statusCheck };
      } else this.warn('retry', '[pay-guard] autoRetry is a Pro feature — ignored on the Free tier.');
    }
    if (opts.alerts) {
      if (pro) this.alerter = new Alerter(opts.alerts);
      else this.warn('alerts', '[pay-guard] Slack/Discord alerts are a Pro feature — ignored on the Free tier.');
    }
  }

  get plan(): 'free' | 'pro' {
    return this.license.plan;
  }

  // ── core (framework-free) ───────────────────────────────────────────────

  /**
   * Verify + dedupe + run your handler + record. Use this directly with any framework;
   * the express / fastify / node helpers below are thin wrappers around it.
   */
  async process(provider: ProviderName, rawBody: string | Buffer, headers: Headers, handler: WebhookHandler): Promise<GuardResult> {
    const adapter = this.adapter(provider);
    this.handlers.set(provider, handler);
    const raw = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const now = Date.now();

    const v = adapter.verify(raw, headers, now / 1000);
    if (!v.ok) {
      const e = this.blank(provider, now, 'invalid_signature', say.invalid(provider, v.reason ?? 'unknown reason'));
      e.error = v.reason;
      this.record(e);
      return { status: 401, body: { ok: false, error: 'invalid signature' }, event: e };
    }

    const n = adapter.normalize(v.body, headers, raw);
    const base: PayEvent = { ...n, provider, latencyMs: 0, timestamp: now, outcome: 'processed', attempts: 1, insight: '', payload: maskPayload(v.body) };

    const state = this.store.idState(n.id);
    if (state === 'done') {
      const e = { ...base, outcome: 'duplicate' as const, attempts: 0 };
      e.insight = say.duplicate(e);
      this.record(e);
      return { status: 200, body: { ok: true, duplicate: true }, event: e };
    }
    if (state === 'processing' || state === 'retrying') {
      const e = { ...base, outcome: 'duplicate' as const, attempts: 0 };
      e.insight = say.inFlight(e);
      this.record(e);
      return { status: 409, body: { ok: false, error: 'already in progress' }, event: e };
    }

    this.store.setId(n.id, 'processing');
    this.store.remember(n.id, provider, v.body);
    const e = base;
    const result = await this.run(handler, e, v.body, false);

    if (result.kind === 'ok') {
      this.store.setId(n.id, 'done');
      e.latencyMs = result.ms;
      e.insight = say.processed(e, this.slowMs);
      this.record(e);
      return { status: 200, body: { ok: true }, event: e };
    }

    if (result.kind === 'timeout') {
      e.latencyMs = this.timeoutMs;
      e.outcome = 'timeout';
      e.insight = say.timeout(e, this.timeoutMs);
      this.record(e);
      // The handler keeps running; when it finishes, its result decides the id state.
      void result.late.then(
        (lateMs) => {
          this.store.setId(n.id, 'done');
          e.latencyMs = lateMs;
          e.insight = `${e.insight} It finished later, after ${lateMs.toLocaleString('en-IN')}ms.`;
          this.store.touched();
        },
        () => this.store.setId(n.id, undefined),
      );
      return { status: 504, body: { ok: false, error: 'handler timeout' }, event: e };
    }

    e.latencyMs = result.ms;
    e.outcome = this.retry ? 'retrying' : 'handler_error';
    e.error = result.message;
    e.insight = say.handlerError(e, result.message, !!this.retry);
    this.record(e, e.outcome === 'retrying' ? 'handler_error' : undefined);
    if (this.retry) {
      this.store.setId(n.id, 'retrying');
      this.scheduleRetry(e, handler, v.body, 1);
    } else {
      this.store.setId(n.id, undefined); // let the gateway's own retry run the handler again
    }
    return { status: 500, body: { ok: false, error: 'handler failed' }, event: e };
  }

  /** Run the handler again for a stored event (dashboard "Replay" button). */
  async replay(eventKey: string): Promise<PayEvent | { error: string }> {
    const saved = this.store.recall(eventKey);
    const original = this.store.find(eventKey);
    if (!saved || !original) return { error: 'This event is no longer in memory (replays are kept for 1 hour).' };
    const handler = this.handlers.get(saved.provider);
    if (!handler) return { error: `No ${LABEL[saved.provider]} handler has run since the server started.` };
    const { error: _previousError, ...rest } = original;
    const e: PayEvent = { ...rest, timestamp: Date.now(), attempts: 1, outcome: 'processed' };
    const r = await this.run(handler, e, saved.body, true);
    if (r.kind === 'ok') {
      e.latencyMs = r.ms;
      e.insight = `Replayed: ${say.processed(e, this.slowMs)}`;
      this.store.setId(e.id, 'done');
    } else {
      e.outcome = r.kind === 'timeout' ? 'timeout' : 'handler_error';
      e.latencyMs = r.kind === 'timeout' ? this.timeoutMs : r.ms;
      if (r.kind === 'error') e.error = r.message;
      e.insight = `Replay failed: ${r.kind === 'timeout' ? 'the handler timed out' : r.message}`;
    }
    this.record(e);
    return e;
  }

  diagnostics(limit = 500): Diagnostics {
    const events = this.store.all();
    const providers: Diagnostics['providers'] = {};
    for (const p of new Set(events.map((e) => e.provider))) providers[p] = stats(events.filter((e) => e.provider === p));
    const totals = stats(events);
    const settled = totals.success + totals.failed;
    return {
      version: VERSION,
      plan: this.plan,
      generatedAt: Date.now(),
      bufferSize: this.plan === 'pro' ? Math.max(100, this.opts.maxEvents ?? 10_000) : FREE_EVENTS,
      totals: { ...totals, successRate: settled ? Math.round((totals.success / settled) * 1000) / 10 : 100 },
      providers,
      insights: summarize(providers, this.slowMs),
      events: events.slice(-limit).reverse(),
    };
  }

  /** Pro: all stored events as CSV or JSON (masked). */
  export(format: 'csv' | 'json'): string {
    if (this.plan !== 'pro') throw new Error('Export is a Pro feature.');
    const events = this.store.all();
    if (format === 'json') return JSON.stringify(events, null, 2);
    const cols = ['timestamp', 'provider', 'id', 'eventType', 'outcome', 'status', 'orderId', 'paymentId', 'amount', 'currency', 'latencyMs', 'attempts', 'insight'] as const;
    const cell = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = events.map((e) => cols.map((c) => cell(c === 'timestamp' ? new Date(e.timestamp).toISOString() : e[c])).join(','));
    return [cols.join(','), ...rows].join('\n');
  }

  /** Save to disk now (if persistPath is set). Call on graceful shutdown. */
  flush(): Promise<void> {
    return this.store.flush();
  }

  // ── framework helpers ───────────────────────────────────────────────────

  /**
   * Express / Connect. The route MUST receive the raw body:
   *   app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), guard.express('stripe', handler))
   */
  express(provider: ProviderName, handler: WebhookHandler) {
    this.adapter(provider);
    return async (req: ExpressLikeReq, res: ServerResponse, next?: NextFn): Promise<void> => {
      try {
        const raw = await readRaw(req);
        if (raw === null) {
          const e = this.blank(provider, Date.now(), 'invalid_signature', `${LABEL[provider]} webhook blocked: the body was already parsed as JSON (express.json()), so the signature cannot be checked. Use express.raw({ type: 'application/json' }) on this route.`);
          this.record(e);
          return send(res, 400, { ok: false, error: 'raw body required' });
        }
        const r = await this.process(provider, raw, req.headers as Headers, handler);
        send(res, r.status, r.body);
      } catch (err) {
        if (next) next(err);
        else send(res, 500, { ok: false, error: 'internal error' });
      }
    };
  }

  /**
   * Fastify. Register a raw parser for JSON on the webhook route, e.g.:
   *   app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
   *   app.post('/webhooks/razorpay', guard.fastify('razorpay', handler));
   */
  fastify(provider: ProviderName, handler: WebhookHandler) {
    this.adapter(provider);
    return async (request: { body?: unknown; rawBody?: unknown; headers: Headers }, reply: { code(n: number): { send(b: unknown): unknown } }) => {
      const raw = typeof request.rawBody === 'string' || Buffer.isBuffer(request.rawBody)
        ? request.rawBody
        : typeof request.body === 'string' || Buffer.isBuffer(request.body)
          ? request.body
          : null;
      if (raw === null) {
        const e = this.blank(provider, Date.now(), 'invalid_signature', `${LABEL[provider]} webhook blocked: Fastify parsed the body as JSON, so the signature cannot be checked. Add a raw content-type parser for this route.`);
        this.record(e);
        return reply.code(400).send({ ok: false, error: 'raw body required' });
      }
      const r = await this.process(provider, raw as string | Buffer, request.headers, handler);
      return reply.code(r.status).send(r.body);
    };
  }

  /** Plain node:http: http.createServer((req, res) => guard.node('cashfree', handler)(req, res)) */
  node(provider: ProviderName, handler: WebhookHandler) {
    return this.express(provider, handler);
  }

  /**
   * Diagnostics for the dashboard (GET {basePath}/diagnostics, POST {basePath}/replay/:eventId,
   * GET {basePath}/export?format=csv|json). Put it before your other routes.
   * Without a token it only answers requests from this machine.
   */
  diagnosticsMiddleware() {
    return (req: ExpressLikeReq, res: ServerResponse, next?: NextFn): void => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (!url.pathname.startsWith(`${this.basePath}/`)) {
        if (next) next();
        else send(res, 404, { error: 'not found' });
        return;
      }
      void this.handleDiagnostics(req, res, url).catch(() => send(res, 500, { error: 'internal error' }));
    };
  }

  private async handleDiagnostics(req: ExpressLikeReq, res: ServerResponse, url: URL): Promise<void> {
    const origin = req.headers.origin;
    if (origin && this.origins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      // Chrome asks permission before a public site (pay.spreadapps.in) may call localhost.
      if (req.headers['access-control-request-private-network'] === 'true') res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') return send(res, 204, null);
    if (origin && !this.origins.has(origin)) return send(res, 403, { error: 'origin not allowed' });

    const token = this.opts.diagnostics?.token;
    if (token) {
      const auth = req.headers.authorization ?? '';
      if (!auth.startsWith('Bearer ') || !safeEqual(auth.slice(7).trim(), token)) return send(res, 401, { error: 'unauthorized' });
    } else if (!isLoopback(req.socket?.remoteAddress)) {
      return send(res, 403, { error: 'set diagnostics.token to allow remote access' });
    }

    const path = url.pathname.slice(this.basePath.length);
    if (req.method === 'GET' && path === '/diagnostics') return send(res, 200, this.diagnostics(Number(url.searchParams.get('limit')) || 500));
    const m = /^\/replay\/([^/]+)$/.exec(path);
    if (req.method === 'POST' && m) {
      const r = await this.replay(decodeURIComponent(m[1]!));
      return send(res, 'error' in r ? 404 : 200, r);
    }
    if (req.method === 'GET' && path === '/export') {
      if (this.plan !== 'pro') return send(res, 402, { error: 'Export is a Pro feature.' });
      const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
      res.writeHead(200, {
        'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="pay-guard-events.${format}"`,
        'Cache-Control': 'no-store',
      });
      res.end(this.export(format));
      return;
    }
    send(res, 404, { error: 'not found' });
  }

  // ── internals ───────────────────────────────────────────────────────────

  private adapter(provider: ProviderName): ProviderAdapter {
    const a = this.adapters.get(provider);
    if (!a) throw new Error(`[pay-guard] No secret configured for "${provider}". Add secrets.${provider} to createPayGuard().`);
    return a;
  }

  private blank(provider: ProviderName, now: number, outcome: PayEvent['outcome'], insight: string): PayEvent {
    return {
      id: `rejected-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      provider, eventType: 'unknown', orderId: null, paymentId: null, amount: null, currency: null, status: 'unknown',
      latencyMs: 0, timestamp: now, outcome, attempts: 0, insight, payload: null,
    };
  }

  private record(e: PayEvent, alertAs?: PayEvent['outcome']): void {
    this.store.add(e);
    this.alerter?.notify(alertAs ? { ...e, outcome: alertAs } : e);
  }

  private async run(handler: WebhookHandler, event: PayEvent, body: unknown, replay: boolean): Promise<
    { kind: 'ok'; ms: number } | { kind: 'error'; ms: number; message: string } | { kind: 'timeout'; late: Promise<number> }
  > {
    const start = performance.now();
    const work = Promise.resolve().then(() => handler({ event: { ...event }, body, replay }));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((r) => {
      timer = setTimeout(() => r('timeout'), this.timeoutMs);
      timer.unref?.();
    });
    try {
      const winner = await Promise.race([work.then(() => 'ok' as const), timeout]);
      if (winner === 'timeout') return { kind: 'timeout', late: work.then(() => Math.round(performance.now() - start)) };
      return { kind: 'ok', ms: Math.round(performance.now() - start) };
    } catch (err) {
      return { kind: 'error', ms: Math.round(performance.now() - start), message: (err instanceof Error ? err.message : String(err)).slice(0, 300) };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Pro: exponential backoff — 2 s, 4 s, 8 s, 16 s… (+ up to 20 % jitter). */
  private scheduleRetry(e: PayEvent, handler: WebhookHandler, body: unknown, attempt: number): void {
    const cfg = this.retry!;
    const delay = cfg.baseDelayMs * 2 ** (attempt - 1) * (1 + Math.random() * 0.2);
    const t = setTimeout(() => {
      void (async () => {
        e.attempts = attempt + 1;
        const r = await this.run(handler, e, body, true);
        if (r.kind === 'ok') {
          this.store.setId(e.id, 'done');
          e.outcome = 'recovered';
          e.latencyMs = r.ms;
          e.insight = say.recovered(e, e.attempts, 'automatic retry');
          this.store.touched();
          return;
        }
        if (attempt + 1 < cfg.maxAttempts) return this.scheduleRetry(e, handler, body, attempt + 1);
        if (cfg.statusCheck) {
          try {
            const status = await cfg.statusCheck({ ...e });
            if (status === 'success' || status === 'failed' || status === 'refunded') {
              e.status = status;
              e.outcome = 'recovered';
              e.insight = say.recovered(e, e.attempts, `gateway status check says "${status}"`);
              this.store.setId(e.id, 'done');
              this.store.touched();
              return;
            }
          } catch {
            // fall through to give up
          }
        }
        e.outcome = 'handler_error';
        e.insight = say.gaveUp(e, e.attempts);
        this.store.setId(e.id, undefined);
        this.store.touched();
        this.alerter?.notify(e);
      })();
    }, delay);
    t.unref?.();
  }

  private warn(key: string, msg: string): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(msg);
  }
}

export function createPayGuard(options: PayGuardOptions): PayGuard {
  return new PayGuard(options);
}

// ── small helpers ─────────────────────────────────────────────────────────

function send(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) return;
  if (body === null) {
    res.writeHead(status);
    res.end();
    return;
  }
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(json), 'Cache-Control': 'no-store' });
  res.end(json);
}

function isLoopback(ip: string | undefined): boolean {
  if (!ip) return false;
  const n = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return n === '::1' || n.startsWith('127.');
}

/** Raw body from express.raw (Buffer), a string body, req.rawBody, or by reading the stream. null = already parsed JSON. */
async function readRaw(req: ExpressLikeReq): Promise<string | Buffer | null> {
  if (Buffer.isBuffer(req.body) || typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.rawBody) || typeof req.rawBody === 'string') return req.rawBody;
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object') return null;
  if (req.readableEnded) return '';
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > 2_000_000) throw new Error('webhook body larger than 2 MB');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
