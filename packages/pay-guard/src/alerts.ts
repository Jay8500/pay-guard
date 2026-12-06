import type { AlertConfig, Outcome, PayEvent } from './types.js';

const DEFAULT_ON: Outcome[] = ['invalid_signature', 'handler_error', 'timeout'];
const COOLDOWN_MS = 60_000;

/**
 * Pro: posts one short message to Slack and/or Discord when a webhook fails.
 * Only the masked event summary is sent, and only to the URLs YOU configure — never to Spread Apps.
 * At most one alert per provider + outcome per minute, so a burst doesn't flood your channel.
 */
export class Alerter {
  private readonly last = new Map<string, number>();
  private readonly on: Set<Outcome>;

  constructor(private readonly cfg: AlertConfig) {
    this.on = new Set(cfg.on ?? DEFAULT_ON);
  }

  notify(e: PayEvent): void {
    if (!this.on.has(e.outcome)) return;
    const key = `${e.provider}|${e.outcome}`;
    const now = Date.now();
    if ((this.last.get(key) ?? 0) > now - COOLDOWN_MS) return;
    this.last.set(key, now);
    const text = `⚠️ Pay Guard — ${e.insight}\nEvent ${e.id} · order ${e.orderId ?? '–'} · ${e.amount ?? '–'} ${e.currency ?? ''}`;
    const posts: Array<[string, unknown]> = [];
    if (this.cfg.slackWebhookUrl) posts.push([this.cfg.slackWebhookUrl, { text }]);
    if (this.cfg.discordWebhookUrl) posts.push([this.cfg.discordWebhookUrl, { content: text.slice(0, 1900) }]);
    for (const [url, body] of posts) {
      void fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) }).catch(() => undefined);
    }
  }
}
