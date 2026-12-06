import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Outcome, PayEvent, ProviderName } from '@pay/types';
import { CodeBlock } from '../shared/code-block';
import { Icon } from '../shared/icon';
import { LicenseService } from '../shared/license';
import { PayLogo } from '../shared/logo';
import { MoreFromApps } from '../shared/more-from-apps';
import { SITE } from '../shared/site';
import { OUTCOME, PROVIDER_LABEL, ago, money, ms, stats, toCsv } from './format';
import { DEFAULT_ENDPOINT, PayStore } from './pay-store';

type Pill = 'all' | ProviderName;
const PILLS: Pill[] = ['all', 'razorpay', 'cashfree', 'phonepe', 'stripe'];
const ALERT_OUTCOMES: Outcome[] = ['invalid_signature', 'handler_error', 'timeout', 'duplicate'];

@Component({
  selector: 'pg-dashboard',
  imports: [RouterLink, Icon, PayLogo, CodeBlock, MoreFromApps],
  template: `
    <header class="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <div class="flex items-center gap-3">
          <a routerLink="/" aria-label="Pay Guard home"><pg-logo [size]="28" /></a>
          <a routerLink="/" class="btn btn-ghost btn-sm" aria-label="Back to the Pay Guard home page"><svg lucideIcon="chevron-right" [size]="15" class="rotate-180" /> Home</a>
        </div>
        <div class="flex items-center gap-2">
          <span class="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold sm:inline-flex" [class]="statusView().cls">
            <svg [lucideIcon]="statusView().icon" [size]="13" /> {{ statusView().text }}
          </span>
          @if (license.isPro()) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="licenseOpen.set(true)"><svg lucideIcon="key" [size]="15" class="text-brand" /> Pro</button>
          } @else {
            <button type="button" class="btn btn-dark btn-sm" (click)="licenseOpen.set(true)"><svg lucideIcon="key" [size]="15" /> Activate Pro</button>
          }
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-7xl px-4 pt-5 pb-16">
      <!-- Connection bar -->
      <section class="card p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-xl font-extrabold">Payment webhook health</h1>
            <p class="text-sm text-muted">Reads your server's diagnostics endpoint from this browser. Nothing goes through Spread Apps.</p>
          </div>
          <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" class="size-4 accent-brand" [checked]="store.demo()" (change)="store.setDemo($any($event.target).checked)" />
            Demo mode
          </label>
        </div>
        @if (!store.demo()) {
          <form class="mt-3 grid gap-2 md:grid-cols-[1fr_16rem_auto]" (submit)="$event.preventDefault(); store.connect()">
            <label class="block text-xs font-semibold text-muted">Diagnostics URL
              <input class="input mt-1 font-mono text-sm" [value]="store.endpoint()" (input)="store.endpoint.set($any($event.target).value)" [placeholder]="defaultEndpoint" spellcheck="false" />
            </label>
            <label class="block text-xs font-semibold text-muted">Token (optional)
              <input class="input mt-1 font-mono text-sm" type="password" autocomplete="off" [value]="store.token()" (input)="store.token.set($any($event.target).value)" placeholder="diagnostics.token" />
            </label>
            <button type="submit" class="btn btn-primary self-end"><svg lucideIcon="plug" [size]="16" /> Connect</button>
          </form>
        } @else {
          <p class="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm"><svg lucideIcon="flask" [size]="15" class="mr-1 inline text-brand" />
            You are looking at <b>sample data</b>: a Razorpay UPI timeout that recovered, a Stripe duplicate that was blocked, a Cashfree signature mismatch and PhonePe successes. Turn off demo mode to connect your own server.</p>
        }
        @if (store.error()) {
          <p class="mt-3 flex gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-bad"><svg lucideIcon="warn" [size]="16" class="mt-0.5 shrink-0" />{{ store.error() }}</p>
        }
      </section>

      @if (store.data(); as d) {
        <!-- Provider pills -->
        <nav class="mt-5 flex flex-wrap gap-2" aria-label="Filter by gateway">
          @for (p of pills; track p) {
            <button type="button" class="rounded-full border px-3.5 py-1.5 text-sm font-semibold transition"
                    [class]="provider() === p ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink'"
                    [attr.aria-pressed]="provider() === p" (click)="provider.set(p)">
              {{ p === 'all' ? 'All gateways' : label(p) }} <span class="ml-1 opacity-70 tnum">{{ countFor(p) }}</span>
            </button>
          }
        </nav>

        <!-- KPI cards -->
        <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="card p-4">
            <p class="text-xs font-semibold text-muted">Success rate</p>
            <p class="mt-1 text-3xl font-extrabold tnum" [class.text-bad]="kpi().successRate < 95" [class.text-good]="kpi().successRate >= 99">{{ kpi().successRate }}%</p>
            <p class="text-xs text-muted">{{ kpi().success }} of {{ kpi().success + kpi().failed }} handled webhooks</p>
          </div>
          <div class="card p-4">
            <p class="text-xs font-semibold text-muted">P95 webhook latency</p>
            <p class="mt-1 text-3xl font-extrabold tnum" [class.text-warn]="kpi().p95LatencyMs >= 3000">{{ ms(kpi().p95LatencyMs) }}</p>
            <p class="text-xs text-muted">95% of handlers are faster · avg {{ ms(kpi().avgLatencyMs) }}</p>
          </div>
          <div class="card p-4">
            <p class="text-xs font-semibold text-muted">Duplicates blocked</p>
            <p class="mt-1 text-3xl font-extrabold tnum">{{ kpi().duplicates }}</p>
            <p class="text-xs text-muted">Customers not credited twice</p>
          </div>
          <div class="card p-4">
            <p class="text-xs font-semibold text-muted">Auto-recovered</p>
            <p class="mt-1 text-3xl font-extrabold tnum text-good">{{ kpi().recovered }}</p>
            <p class="text-xs text-muted">{{ kpi().invalidSignatures }} bad signature{{ kpi().invalidSignatures === 1 ? '' : 's' }} rejected</p>
          </div>
        </div>

        <!-- Insights -->
        <section class="card mt-4 p-4 sm:p-5">
          <h2 class="flex items-center gap-2 font-bold"><svg lucideIcon="sparkles" [size]="18" class="text-brand" /> What needs your attention</h2>
          <ul class="mt-3 space-y-2 text-sm">
            @for (i of insights(); track i) {
              <li class="flex gap-2"><svg lucideIcon="chevron-right" [size]="16" class="mt-0.5 shrink-0 text-brand" />{{ i }}</li>
            }
          </ul>
        </section>

        <!-- Events -->
        <section class="card mt-4 overflow-hidden">
          <div class="flex flex-wrap items-center gap-2 border-b border-line p-4">
            <h2 class="mr-auto font-bold">Events <span class="font-normal text-muted tnum">({{ filtered().length }})</span></h2>
            <label class="relative">
              <span class="sr-only">Search events</span>
              <svg lucideIcon="search" [size]="15" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input class="input w-56 pl-8" placeholder="Order, payment or event id" [value]="query()" (input)="query.set($any($event.target).value)" />
            </label>
            <select class="input w-44" [value]="outcomeFilter()" (change)="outcomeFilter.set($any($event.target).value)" aria-label="Filter by outcome">
              <option value="">All outcomes</option>
              @for (o of outcomes; track o) { <option [value]="o">{{ outcomeView(o).label }}</option> }
            </select>
            <button type="button" class="btn btn-ghost btn-sm" (click)="exportAs('csv')"><svg [lucideIcon]="license.isPro() ? 'download' : 'lock'" [size]="15" /> CSV</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="exportAs('json')"><svg [lucideIcon]="license.isPro() ? 'download' : 'lock'" [size]="15" /> JSON</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[820px] text-sm whitespace-nowrap">
              <thead class="bg-slate-50 text-left text-xs text-muted">
                <tr>
                  <th class="px-4 py-2 font-semibold">When</th><th class="px-4 py-2 font-semibold">Gateway</th><th class="px-4 py-2 font-semibold">Event</th>
                  <th class="px-4 py-2 font-semibold">Outcome</th><th class="px-4 py-2 font-semibold">Order</th><th class="px-4 py-2 text-right font-semibold">Amount</th>
                  <th class="px-4 py-2 text-right font-semibold">Handler</th><th class="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                @for (e of shown(); track e.id + e.timestamp) {
                  <tr class="cursor-pointer border-t border-line hover:bg-brand-50/50" (click)="open(e)">
                    <td class="px-4 py-2 text-xs text-muted tnum">{{ ago(e.timestamp, now()) }}</td>
                    <td class="px-4 py-2 font-semibold">{{ label(e.provider) }}</td>
                    <td class="max-w-56 truncate px-4 py-2 font-mono text-xs" [title]="e.eventType">{{ e.eventType }}</td>
                    <td class="px-4 py-2">
                      <span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold" [class]="outcomeView(e.outcome).cls">
                        <svg [lucideIcon]="outcomeView(e.outcome).icon" [size]="12" />{{ outcomeView(e.outcome).label }}
                      </span>
                    </td>
                    <td class="max-w-40 truncate px-4 py-2 font-mono text-xs" [title]="e.orderId ?? ''">{{ e.orderId ?? '–' }}</td>
                    <td class="px-4 py-2 text-right tnum">{{ money(e.amount, e.currency) }}</td>
                    <td class="px-4 py-2 text-right tnum" [class.text-warn]="e.latencyMs >= 3000">{{ e.latencyMs ? ms(e.latencyMs) : '–' }}</td>
                    <td class="px-4 py-2 text-right"><svg lucideIcon="eye" [size]="16" class="text-muted" /></td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="px-4 py-10 text-center text-muted">No events match. Send a test webhook from your gateway's dashboard.</td></tr>
                }
              </tbody>
            </table>
          </div>
          @if (filtered().length > shown().length) {
            <div class="border-t border-line p-3 text-center"><button type="button" class="btn btn-ghost btn-sm" (click)="limit.set(limit() + 50)">Show more</button></div>
          }
        </section>

        <!-- Pro: alert rules -->
        <section class="card mt-4 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="flex items-center gap-2 font-bold"><svg lucideIcon="siren" [size]="18" class="text-brand" /> Alert rules <span class="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold text-white">PRO</span></h2>
            @if (!license.isPro()) { <button type="button" class="btn btn-dark btn-sm" (click)="licenseOpen.set(true)"><svg lucideIcon="lock" [size]="14" /> Unlock</button> }
          </div>
          <p class="mt-1 text-sm text-muted">Pick what should ping your team on Slack or Discord. Copy the result into createPayGuard() on your server — alerts are sent by your server, never by Spread Apps.</p>
          <fieldset class="mt-3 flex flex-wrap gap-3" [disabled]="!license.isPro()">
            @for (o of alertOutcomes; track o) {
              <label class="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm" [class.opacity-50]="!license.isPro()">
                <input type="checkbox" class="size-4 accent-brand" [checked]="alertOn().includes(o)" (change)="toggleAlert(o)" /> {{ outcomeView(o).label }}
              </label>
            }
          </fieldset>
          @if (license.isPro()) { <pg-code class="mt-3" file="server.js — createPayGuard({ … })" [code]="alertSnippet()" /> }
        </section>
      }
    </main>
    <pg-more-apps current="pay" />
    <div class="h-12"></div>

    <!-- Event inspector drawer -->
    @if (selected(); as e) {
      <div class="fixed inset-0 z-40 bg-ink/40" (click)="selected.set(null)" aria-hidden="true"></div>
      <aside class="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-white shadow-2xl" role="dialog" aria-label="Event details">
        <div class="flex items-center justify-between border-b border-line p-4">
          <div>
            <p class="text-xs font-semibold text-muted">{{ label(e.provider) }} · {{ ago(e.timestamp, now()) }}</p>
            <h2 class="font-mono text-sm font-bold break-all">{{ e.eventType }}</h2>
          </div>
          <button type="button" class="rounded-full p-2 hover:bg-slate-100" (click)="selected.set(null)" aria-label="Close"><svg lucideIcon="x" [size]="18" /></button>
        </div>
        <div class="flex-1 space-y-4 overflow-y-auto p-4">
          <span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold" [class]="outcomeView(e.outcome).cls">
            <svg [lucideIcon]="outcomeView(e.outcome).icon" [size]="13" />{{ outcomeView(e.outcome).label }}
          </span>
          <p class="rounded-xl bg-slate-50 p-3 text-sm leading-relaxed">{{ e.insight }}</p>
          <dl class="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt class="text-muted">Event id</dt><dd class="font-mono text-xs break-all">{{ e.id }}</dd>
            <dt class="text-muted">Order</dt><dd class="font-mono text-xs break-all">{{ e.orderId ?? '–' }}</dd>
            <dt class="text-muted">Payment</dt><dd class="font-mono text-xs break-all">{{ e.paymentId ?? '–' }}</dd>
            <dt class="text-muted">Amount</dt><dd>{{ money(e.amount, e.currency) }}</dd>
            <dt class="text-muted">Status</dt><dd>{{ e.status }}</dd>
            <dt class="text-muted">Handler time</dt><dd>{{ e.latencyMs ? ms(e.latencyMs) : '–' }}</dd>
            <dt class="text-muted">Attempts</dt><dd>{{ e.attempts }}</dd>
            @if (e.error) { <dt class="text-muted">Error</dt><dd class="text-bad">{{ e.error }}</dd> }
          </dl>
          <div>
            <p class="eyebrow">Payload (sensitive fields masked)</p>
            <pre class="mt-2 max-h-80 overflow-auto rounded-xl bg-[#0b1220] p-3 font-mono text-[12px] leading-relaxed text-slate-200">{{ pretty(e.payload) }}</pre>
          </div>
          @if (replayMessage()) {
            <p class="rounded-xl border px-3 py-2 text-sm" [class]="replayOk() ? 'border-emerald-200 bg-emerald-50 text-good' : 'border-red-200 bg-red-50 text-bad'">{{ replayMessage() }}</p>
          }
        </div>
        <div class="flex gap-2 border-t border-line p-4">
          <button type="button" class="btn btn-primary flex-1" [disabled]="replaying() || e.outcome === 'invalid_signature'" (click)="replay(e)">
            <svg lucideIcon="replay" [size]="16" /> {{ replaying() ? 'Replaying…' : 'Replay webhook' }}
          </button>
          <button type="button" class="btn btn-ghost" (click)="selected.set(null)">Close</button>
        </div>
        @if (e.outcome === 'invalid_signature') { <p class="px-4 pb-4 text-xs text-muted">Rejected deliveries can't be replayed — your handler never trusted them.</p> }
      </aside>
    }

    <!-- License modal -->
    @if (licenseOpen()) {
      <div class="fixed inset-0 z-40 bg-ink/40" (click)="licenseOpen.set(false)" aria-hidden="true"></div>
      <div class="fixed top-1/2 left-1/2 z-50 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-label="Pro license">
        <h2 class="flex items-center gap-2 text-lg font-extrabold"><svg lucideIcon="key" [size]="20" class="text-brand" /> Pro license</h2>
        @if (license.isPro()) {
          <p class="mt-2 text-sm">✅ Pro is active{{ license.state().email ? ' for ' + license.state().email : '' }} —
            {{ license.state().expiresAt ? 'valid until ' + expiry(license.state().expiresAt!) : 'lifetime' }}.</p>
          <p class="mt-2 text-sm text-muted">Use the same key in createPayGuard({{ '{' }} licenseKey {{ '}' }}) on your server to unlock unlimited history, auto-retry and alerts there too.</p>
          <div class="mt-4 flex gap-2"><button type="button" class="btn btn-ghost" (click)="license.deactivate()">Remove key</button><button type="button" class="btn btn-primary" (click)="licenseOpen.set(false)">Done</button></div>
        } @else {
          <p class="mt-2 text-sm text-muted">Paste your key. It is checked right here in your browser (Ed25519 signature) and saved only in this browser.</p>
          <textarea class="input mt-3 h-28 py-2 font-mono text-xs" placeholder="SPREAD-PRO-…" [value]="keyInput()" (input)="keyInput.set($any($event.target).value)" spellcheck="false"></textarea>
          @if (license.state().reason) { <p class="mt-2 text-sm text-bad">{{ license.state().reason }}</p> }
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" class="btn btn-primary" (click)="activate()"><svg lucideIcon="check" [size]="16" /> Activate</button>
            <a routerLink="/" fragment="pricing" class="btn btn-ghost" (click)="licenseOpen.set(false)">See Pro plans</a>
          </div>
        }
      </div>
    }
  `,
})
export class Dashboard implements OnInit, OnDestroy {
  protected readonly store = inject(PayStore);
  protected readonly license = inject(LicenseService);
  protected readonly pills = PILLS;
  protected readonly outcomes = Object.keys(OUTCOME) as Outcome[];
  protected readonly alertOutcomes = ALERT_OUTCOMES;
  protected readonly defaultEndpoint = DEFAULT_ENDPOINT;
  protected readonly ms = ms;
  protected readonly money = money;
  protected readonly ago = ago;

  protected readonly provider = signal<Pill>('all');
  protected readonly query = signal('');
  protected readonly outcomeFilter = signal<'' | Outcome>('');
  protected readonly limit = signal(50);
  protected readonly selected = signal<PayEvent | null>(null);
  protected readonly replaying = signal(false);
  protected readonly replayMessage = signal('');
  protected readonly replayOk = signal(true);
  protected readonly licenseOpen = signal(false);
  protected readonly keyInput = signal('');
  protected readonly alertOn = signal<Outcome[]>(['invalid_signature', 'handler_error', 'timeout']);
  protected readonly now = signal(Date.now());
  private clock: ReturnType<typeof setInterval> | undefined;

  private readonly events = computed(() => this.store.data()?.events ?? []);
  private readonly byProvider = computed(() => {
    const p = this.provider();
    return p === 'all' ? this.events() : this.events().filter((e) => e.provider === p);
  });
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const o = this.outcomeFilter();
    return this.byProvider().filter((e) =>
      (!o || e.outcome === o) &&
      (!q || [e.id, e.orderId, e.paymentId, e.eventType, e.insight].some((v) => v?.toLowerCase().includes(q))));
  });
  protected readonly shown = computed(() => this.filtered().slice(0, this.limit()));
  protected readonly kpi = computed(() => stats(this.byProvider()));
  protected readonly insights = computed(() => {
    const all = this.store.data()?.insights ?? [];
    const p = this.provider();
    if (p === 'all') return all;
    const mine = all.filter((i) => i.includes(PROVIDER_LABEL[p]));
    return mine.length ? mine : [`No problems found for ${PROVIDER_LABEL[p]}.`];
  });
  protected readonly statusView = computed(() => {
    switch (this.store.status()) {
      case 'live': return { text: 'Live', icon: 'wifi', cls: 'border-emerald-200 bg-emerald-50 text-good' };
      case 'connecting': return { text: 'Connecting…', icon: 'refresh', cls: 'border-line bg-slate-50 text-muted' };
      case 'error': return { text: 'Not connected', icon: 'wifi-off', cls: 'border-red-200 bg-red-50 text-bad' };
      default: return { text: 'Demo data', icon: 'flask', cls: 'border-brand-100 bg-brand-50 text-brand' };
    }
  });
  protected readonly alertSnippet = computed(() =>
    `alerts: {\n  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL,\n  discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL,\n  on: [${this.alertOn().map((o) => `'${o}'`).join(', ')}],\n},`);

  ngOnInit(): void {
    this.store.start();
    this.clock = setInterval(() => this.now.set(Date.now()), 15_000);
  }

  ngOnDestroy(): void {
    this.store.stop();
    clearInterval(this.clock);
  }

  protected label(p: Pill): string {
    return p === 'all' ? 'All' : PROVIDER_LABEL[p];
  }

  protected countFor(p: Pill): number {
    return p === 'all' ? this.events().length : this.events().filter((e) => e.provider === p).length;
  }

  protected outcomeView(o: Outcome) {
    return OUTCOME[o];
  }

  protected open(e: PayEvent): void {
    this.replayMessage.set('');
    this.selected.set(e);
  }

  protected pretty(v: unknown): string {
    return v === null || v === undefined ? '(not stored — the delivery was rejected before it was trusted)' : JSON.stringify(v, null, 2);
  }

  protected async replay(e: PayEvent): Promise<void> {
    this.replaying.set(true);
    const r = await this.store.replay(e);
    this.replaying.set(false);
    this.replayOk.set(r.ok);
    this.replayMessage.set(r.message);
    if (r.event) this.selected.set(r.event);
  }

  protected exportAs(format: 'csv' | 'json'): void {
    if (!this.license.isPro()) {
      this.licenseOpen.set(true);
      return;
    }
    const data = format === 'csv' ? toCsv(this.filtered()) : JSON.stringify(this.filtered(), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: format === 'csv' ? 'text/csv' : 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `pay-guard-events.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected toggleAlert(o: Outcome): void {
    this.alertOn.update((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]));
  }

  protected async activate(): Promise<void> {
    const r = await this.license.activate(this.keyInput());
    if (r.plan === 'pro') this.keyInput.set('');
  }

  protected expiry(sec: number): string {
    return new Date(sec * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected readonly site = SITE;
}
