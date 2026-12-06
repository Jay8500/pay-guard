import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { Feedback } from '../shared/feedback';
import { MoreFromApps } from '../shared/more-from-apps';
import { GithubIcon, Icon } from '../shared/icon';
import { PayLogo, PayMark } from '../shared/logo';
import { SITE } from '../shared/site';
import { OUTCOME } from '../dashboard/format';
import { CODE, FAQ, FIELDS, FREE, HOW, OUTCOMES, PRO, WHERE } from './docs-content';

/** pay.spreadapps.in — landing + developer docs. */
@Component({
  selector: 'pg-docs',
  imports: [RouterLink, Icon, GithubIcon, PayLogo, PayMark, CodeBlock, Feedback, MoreFromApps],
  template: `
    <header class="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <a routerLink="/" aria-label="Pay Guard home"><pg-logo [size]="30" /></a>
        <div class="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          <a routerLink="/docs" fragment="quickstart" class="hover:text-brand">How to use</a>
          <a routerLink="/docs" fragment="gateways" class="hover:text-brand">Code</a>
          <a routerLink="/docs" fragment="pricing" class="hover:text-brand">Pricing</a>
          <a routerLink="/docs" fragment="faq" class="hover:text-brand">FAQ</a>
          <a [href]="site.github" target="_blank" rel="noopener" class="hover:text-brand" aria-label="GitHub"><pg-github [size]="18" /></a>
        </div>
        <a routerLink="/dashboard" class="btn btn-primary min-h-10 px-4 text-sm">Open dashboard</a>
      </nav>
    </header>

    <main>
      <!-- Hero -->
      <section class="border-b border-line bg-[radial-gradient(60%_60%_at_85%_0%,#ccfbf1_0%,transparent_70%)]">
        <div class="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.1fr_1fr] md:py-20">
          <div>
            <p class="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-bold text-brand">
              <span class="size-2 rounded-full bg-brand"></span><span>v{{ site.version }} · Razorpay · Cashfree · PhonePe · Stripe</span>
            </p>
            <h1 class="mt-5 text-4xl leading-[1.08] font-extrabold sm:text-5xl">
              See why your Razorpay, Cashfree, PhonePe &amp; Stripe webhooks fail or slow down — <span class="text-brand">in plain English.</span>
            </h1>
            <p class="mt-5 max-w-xl text-lg text-muted">One npm package checks every signature, blocks duplicate payments, times your handler and tells you exactly what went wrong. It runs on your server — no payment data comes to us.</p>
            <div class="mt-7 flex flex-wrap gap-3">
              <a routerLink="/dashboard" class="btn btn-primary"><svg lucideIcon="play" [size]="16" /> Try the live demo</a>
              <a routerLink="/docs" fragment="quickstart" class="btn btn-ghost">How to use <svg lucideIcon="chevron-right" [size]="18" /></a>
            </div>
            <pg-code class="mt-5 max-w-md" file="terminal" [code]="'npm install ' + site.pkg" />
            @if (!site.onNpm) {
              <p class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-warn"><svg lucideIcon="warn" [size]="14" /> Publishing to npm soon — the demo works now.</p>
            }
          </div>
          <div class="card overflow-hidden shadow-2xl">
            <div class="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs font-semibold text-muted">
              <span class="flex items-center gap-2"><pg-mark [size]="18" /> localhost:3000 · Pay Guard</span>
              <span class="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-good">Live</span>
            </div>
            <ul class="divide-y divide-line text-sm">
              @for (r of heroRows; track r.text) {
                <li class="flex items-start gap-3 px-4 py-3">
                  <span class="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold" [class]="r.cls"><svg [lucideIcon]="r.icon" [size]="12" />{{ r.tag }}</span>
                  <span>{{ r.text }}</span>
                </li>
              }
            </ul>
          </div>
        </div>
      </section>

      <!-- Demo video -->
      <section id="demo" class="mx-auto max-w-4xl px-4 pt-14">
        <p class="eyebrow text-center">Watch the demo</p>
        <h2 class="mt-2 text-center text-3xl font-extrabold">See Pay Guard in under a minute</h2>
        <div class="card mt-6 overflow-hidden shadow-xl">
          <video class="block aspect-video w-full bg-slate-100" src="demo/pay-demo.webm" poster="demo/pay-demo.jpg"
                 controls playsinline muted preload="none" aria-label="Pay Guard demo video"></video>
        </div>
        <p class="mt-2 text-center text-xs text-muted">No sound · captions are in the video</p>
      </section>

      <!-- How -->
      <section class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">What it does</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Four jobs every payment webhook needs</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (h of how; track h.title) {
            <article class="card p-5">
              <span class="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand"><svg [lucideIcon]="h.icon" [size]="22" /></span>
              <h3 class="mt-4 font-bold">{{ h.title }}</h3>
              <p class="mt-1 text-sm text-muted">{{ h.text }}</p>
            </article>
          }
        </div>
      </section>

      <!-- How to use: one numbered guide -->
      <section id="quickstart" class="mx-auto max-w-4xl px-4 pt-16">
        <p class="eyebrow">How to use it</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Set it up in 5 steps</h2>
        <p class="mt-2 text-muted">About 10 minutes. You need a Node.js server (Express or Fastify) that receives payment webhooks.</p>

        <ol class="mt-8 space-y-5">
          <li class="card p-5 sm:p-6">
            <h3 class="step"><span>1</span> Install the package</h3>
            <p class="mt-2 text-sm text-muted">Run this in your server project folder. It adds nothing else — zero dependencies. Needs Node.js 18 or newer.</p>
            <pg-code class="mt-3" file="terminal" [code]="'npm install ' + site.pkg" />
          </li>

          <li id="gateways" class="card p-5 sm:p-6">
            <h3 class="step"><span>2</span> Add a few lines to your server</h3>
            <p class="mt-2 text-sm text-muted">Pick your payment gateway. Copy the code. Replace <code class="rounded bg-slate-100 px-1">markOrderPaid</code> with your own "mark the order as paid" code.</p>
            <div class="mt-4 flex gap-2 overflow-x-auto" role="tablist" aria-label="Code examples">
              @for (c of code; track c.id) {
                <button type="button" role="tab" class="shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold transition"
                        [class]="tab() === c.id ? 'border-ink bg-ink text-white' : 'border-line text-muted hover:text-ink'"
                        [attr.aria-selected]="tab() === c.id" (click)="tab.set(c.id)">{{ c.label }}</button>
              }
            </div>
            <pg-code class="mt-3" [file]="active().file" [code]="active().code" />
            <div class="mt-4 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm">
              <p class="flex items-start gap-2"><svg lucideIcon="key" [size]="16" class="mt-0.5 shrink-0 text-brand" /><span><b>Where is my secret?</b> {{ where().secret }}</span></p>
              <p class="mt-2 text-muted">Put it in your <code class="rounded bg-white px-1">.env</code> file as <code class="rounded bg-white px-1">{{ where().env }}=…</code> — never paste secrets into your code.</p>
            </div>
            <p class="mt-3 flex items-start gap-2 text-sm text-muted"><svg lucideIcon="warn" [size]="16" class="mt-0.5 shrink-0 text-warn" /><span><b class="text-ink">Important:</b> keep <code class="rounded bg-slate-100 px-1">express.raw()</code> on the webhook route. If <code class="rounded bg-slate-100 px-1">express.json()</code> runs first, every signature fails — the dashboard will tell you so.</span></p>
            <p class="mt-2 text-sm text-muted">Another gateway? Use <code class="rounded bg-slate-100 px-1">custom</code> with its header name and HMAC algorithm — the same checks apply.</p>
          </li>

          <li class="card p-5 sm:p-6">
            <h3 class="step"><span>3</span> Tell your gateway where to send webhooks</h3>
            <p class="mt-2 text-sm text-muted">{{ where().url }}</p>
            <p class="mt-3 text-sm text-muted"><b class="text-ink">Testing on your laptop?</b> Gateways cannot reach <code class="rounded bg-slate-100 px-1">localhost</code>. Use a tunnel such as ngrok or Cloudflare Tunnel to get a public https link, or for Stripe run <code class="rounded bg-slate-100 px-1">stripe listen --forward-to localhost:3000/webhooks/stripe</code>. Then make a test payment.</p>
          </li>

          <li class="card p-5 sm:p-6">
            <h3 class="step"><span>4</span> Open the dashboard and connect</h3>
            <div class="mt-3 grid gap-4 md:grid-cols-2">
              <div class="rounded-xl border border-line p-4 text-sm">
                <p class="flex items-center gap-2 font-bold"><svg lucideIcon="terminal" [size]="16" class="text-brand" /> Server on your laptop</p>
                <ol class="mt-2 list-decimal space-y-1 pl-5 text-muted">
                  <li>Start your server.</li>
                  <li>Open <a routerLink="/dashboard" class="font-semibold text-brand">the dashboard</a>.</li>
                  <li>Untick <b>Demo mode</b>, keep the address as it is, click <b>Connect</b>.</li>
                  <li>If Chrome asks to "access other apps and services on this device", click <b>Allow</b>.</li>
                </ol>
              </div>
              <div class="rounded-xl border border-line p-4 text-sm">
                <p class="flex items-center gap-2 font-bold"><svg lucideIcon="server" [size]="16" class="text-brand" /> Server on the internet</p>
                <ol class="mt-2 list-decimal space-y-1 pl-5 text-muted">
                  <li>Add a password: <code class="rounded bg-slate-100 px-1">diagnostics: {{ '{' }} token: process.env.PAY_GUARD_TOKEN {{ '}' }}</code></li>
                  <li>In the dashboard, untick Demo mode and enter <code class="rounded bg-slate-100 px-1 break-all">https://your-site.com/__spread-pay/diagnostics</code></li>
                  <li>Paste the same token, click <b>Connect</b>.</li>
                </ol>
              </div>
            </div>
            <p class="mt-3 flex items-start gap-2 text-sm text-muted"><svg lucideIcon="lock" [size]="16" class="mt-0.5 shrink-0 text-brand" /> Your browser talks to your server directly. Nothing passes through Spread Apps.</p>
          </li>

          <li class="card p-5 sm:p-6">
            <h3 class="step"><span>5</span> Read the colours — and fix with one click</h3>
            <p class="mt-2 text-sm text-muted">Every webhook gets a badge and one plain sentence. Click any row to see the details. Fixed a bug? Press <b>Replay webhook</b> to run your code again for that payment — no need to ask the gateway.</p>
            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[36rem] text-left text-sm">
                <thead class="text-xs text-muted"><tr><th class="py-2 pr-3 font-semibold">Badge</th><th class="py-2 pr-3 font-semibold">What it means</th><th class="py-2 font-semibold">What to do</th></tr></thead>
                <tbody class="divide-y divide-line">
                  @for (o of outcomes; track o.key) {
                    <tr class="align-top">
                      <td class="py-2.5 pr-3"><span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold" [class]="badge[o.key].cls"><svg [lucideIcon]="badge[o.key].icon" [size]="12" />{{ badge[o.key].label }}</span></td>
                      <td class="py-2.5 pr-3">{{ o.meaning }}</td>
                      <td class="py-2.5 text-muted">{{ o.todo }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </li>
        </ol>

        <div class="card mt-5 p-5 sm:p-6">
          <h3 class="font-bold">What your code receives</h3>
          <p class="mt-1 text-sm text-muted">The same shape for every gateway, so you write your "mark as paid" logic once.</p>
          <dl class="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
            @for (f of fields; track f.name) {
              <dt><code class="rounded bg-slate-100 px-1">{{ f.name }}</code></dt><dd class="text-muted">{{ f.text }}</dd>
            }
          </dl>
        </div>
      </section>

      <!-- Pricing -->
      <section id="pricing" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">Pricing</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Free to start. Pro when money is on the line.</h2>
        <div class="mt-8 grid gap-4 md:grid-cols-3">
          <article class="card flex flex-col p-6">
            <h3 class="font-bold">Free</h3>
            <p class="mt-2 text-3xl font-extrabold">₹0</p>
            <ul class="mt-4 flex-1 space-y-2 text-sm">@for (f of free; track f) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ f }}</li> }</ul>
            <a routerLink="/docs" fragment="quickstart" class="btn btn-ghost mt-6">Start free</a>
          </article>
          <article class="card flex flex-col border-2 border-ink! p-6">
            <h3 class="flex items-center gap-2 font-bold">Pro · monthly <span class="rounded-full bg-ink px-2 py-0.5 text-[10px] text-white">{{ site.proOnSale ? 'POPULAR' : 'SOON' }}</span></h3>
            <p class="mt-2 text-3xl font-extrabold">₹{{ site.price.monthlyInr }}<span class="text-base font-semibold text-muted">/mo</span></p>
            <p class="text-sm text-muted">or \${{ site.price.monthlyUsd }}/mo outside India</p>
            <ul class="mt-4 flex-1 space-y-2 text-sm">@for (f of pro; track f) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ f }}</li> }</ul>
            @if (site.proOnSale) { <a [href]="site.buy.monthly" class="btn btn-dark mt-6">Get Pro</a> } @else { <span class="btn mt-6 cursor-default border border-line text-muted" aria-disabled="true">Coming soon</span> }
          </article>
          <article class="card flex flex-col p-6">
            <h3 class="font-bold">Pro · lifetime</h3>
            <p class="mt-2 text-3xl font-extrabold">₹{{ site.price.lifetimeInr.toLocaleString('en-IN') }}</p>
            <p class="text-sm text-muted">or \${{ site.price.lifetimeUsd }} once · all 0.x and 1.x updates</p>
            <ul class="mt-4 flex-1 space-y-2 text-sm">@for (f of pro; track f) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ f }}</li> }</ul>
            @if (site.proOnSale) { <a [href]="site.buy.lifetime" class="btn btn-primary mt-6">Buy lifetime</a> } @else { <span class="btn mt-6 cursor-default border border-line text-muted" aria-disabled="true">Coming soon</span> }
          </article>
        </div>
        @if (site.proOnSale) {
          <p class="mt-4 text-sm text-muted">Your key arrives by email: <code class="rounded bg-slate-100 px-1">SPREAD-PRO-…</code>. Paste it in createPayGuard({{ '{' }} licenseKey {{ '}' }}) and in the dashboard's "Activate Pro". It is checked offline — no phone-home.</p>
        } @else {
          <p class="mt-4 text-sm text-muted"><b class="text-ink">Pro is coming soon.</b> Everything in Free works today — install it and use it on your live server.</p>
        }
      </section>

      <!-- FAQ -->
      <section id="faq" class="mx-auto max-w-3xl px-4 pt-16">
        <h2 class="text-center text-3xl font-extrabold">Questions</h2>
        <div class="mt-6 space-y-3">
          @for (f of faq; track f.q) {
            <details class="card group p-5">
              <summary class="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">{{ f.q }}<svg lucideIcon="chevron-right" [size]="18" class="text-muted transition group-open:rotate-90" /></summary>
              <p class="mt-3 text-sm leading-relaxed text-muted">{{ f.a }}</p>
            </details>
          }
        </div>
      </section>

      <pg-feedback product="Pay Guard" page="docs" />

      <section class="mx-auto max-w-6xl px-4 pt-16">
        <div class="rounded-[2rem] bg-ink p-8 text-center text-white sm:p-12">
          <pg-mark class="mx-auto" [size]="56" />
          <h2 class="mt-4 text-3xl font-extrabold">Stop losing payments to silent webhook failures.</h2>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <a routerLink="/dashboard" class="btn bg-white text-ink hover:bg-brand-50"><svg lucideIcon="play" [size]="16" /> Open the live demo</a>
            <a [href]="site.github" target="_blank" rel="noopener" class="btn border border-white/40 text-white hover:bg-white/10"><pg-github [size]="16" /> GitHub</a>
          </div>
        </div>
      </section>
      <pg-more-apps current="pay" />
    </main>

    <footer class="border-t border-line">
      <div class="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted sm:flex-row sm:justify-between sm:text-left">
        <pg-logo [size]="26" />
        <p>A <a [href]="site.spreadApps" class="font-semibold text-ink hover:text-brand">Spread Apps™</a> product · Made with <span class="text-rose-500">❤️</span> for India · © {{ year }}</p>
        <div class="flex gap-4"><a [href]="site.pulse" class="font-semibold hover:text-brand">Spread Pulse</a><a [href]="site.github" target="_blank" rel="noopener" class="font-semibold hover:text-brand">GitHub</a></div>
      </div>
    </footer>
  `,
})
export class Docs {
  protected readonly site = SITE;
  protected readonly year = new Date().getFullYear();
  protected readonly how = HOW;
  protected readonly code = CODE;
  protected readonly free = FREE;
  protected readonly pro = PRO;
  protected readonly faq = FAQ;
  protected readonly tab = signal(CODE[0]!.id);
  protected readonly active = computed(() => CODE.find((c) => c.id === this.tab()) ?? CODE[0]!);
  protected readonly where = computed(() => WHERE[this.tab()] ?? WHERE['razorpay']!);
  protected readonly outcomes = OUTCOMES;
  protected readonly badge = OUTCOME;
  protected readonly fields = FIELDS;
  protected readonly heroRows = [
    { tag: 'Recovered', icon: 'refresh', cls: 'border-emerald-200 bg-emerald-50 text-good', text: 'Razorpay payment.captured (UPI) recovered after 3 attempts.' },
    { tag: 'Duplicate', icon: 'ban', cls: 'border-sky-200 bg-sky-50 text-sky-800', text: 'Stripe duplicate payment_intent.succeeded blocked — no double credit.' },
    { tag: 'Signature', icon: 'shield', cls: 'border-red-200 bg-red-50 text-bad', text: 'Cashfree webhook blocked: invalid signature.' },
    { tag: 'Slow', icon: 'clock', cls: 'border-amber-200 bg-amber-50 text-warn', text: 'Stripe handler took 4,320ms — handler execution stalled.' },
    { tag: 'OK', icon: 'circle-check', cls: 'border-emerald-200 bg-emerald-50 text-good', text: 'PhonePe PAYMENT_SUCCESS processed in 118ms.' },
  ];
}
