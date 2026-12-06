import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { GithubIcon, Icon } from '../shared/icon';
import { PayLogo, PayMark } from '../shared/logo';
import { SITE } from '../shared/site';
import { CODE, FAQ, FREE, HOW, PRO } from './docs-content';

/** pay.spreadapps.in — landing + developer docs. */
@Component({
  selector: 'pg-docs',
  imports: [RouterLink, Icon, GithubIcon, PayLogo, PayMark, CodeBlock],
  template: `
    <header class="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <a routerLink="/" aria-label="Pay Guard home"><pg-logo [size]="30" /></a>
        <div class="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          <a routerLink="/docs" fragment="quickstart" class="hover:text-brand">Quickstart</a>
          <a routerLink="/docs" fragment="gateways" class="hover:text-brand">Gateways</a>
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
              <a routerLink="/docs" fragment="quickstart" class="btn btn-ghost">Quickstart <svg lucideIcon="chevron-right" [size]="18" /></a>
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

      <!-- Quickstart -->
      <section id="quickstart" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">Quickstart</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Three steps</h2>
        <ol class="mt-6 grid gap-4 md:grid-cols-3">
          <li class="card p-5"><b>1. Install</b><p class="mt-1 text-sm text-muted">Zero dependencies. Node.js 18+.</p><pg-code class="mt-3" file="terminal" [code]="'npm install ' + site.pkg" /></li>
          <li class="card p-5"><b>2. Wrap your webhook route</b><p class="mt-1 text-sm text-muted">Use express.raw() on that route and pick your gateway below.</p><pg-code class="mt-3" file="server.js" code="guard.express('razorpay', handler)" /></li>
          <li class="card p-5"><b>3. Open the dashboard</b><p class="mt-1 text-sm text-muted">Turn off demo mode and connect to your server.</p><pg-code class="mt-3" file="dashboard" code="http://localhost:3000/__spread-pay/diagnostics" /></li>
        </ol>
      </section>

      <!-- Gateways -->
      <section id="gateways" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">Gateways</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Copy the code for your gateway</h2>
        <div class="mt-6 grid gap-4 lg:grid-cols-[12rem_1fr]">
          <div class="flex gap-2 overflow-x-auto lg:flex-col" role="tablist" aria-label="Code examples">
            @for (c of code; track c.id) {
              <button type="button" role="tab" class="shrink-0 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition"
                      [class]="tab() === c.id ? 'border-ink bg-ink text-white' : 'border-line text-muted hover:text-ink'"
                      [attr.aria-selected]="tab() === c.id" (click)="tab.set(c.id)">{{ c.label }}</button>
            }
          </div>
          <pg-code [file]="active().file" [code]="active().code" />
        </div>
        <p class="mt-4 text-sm text-muted">Another gateway? Use <code class="rounded bg-slate-100 px-1">custom</code> with its header name and HMAC algorithm — the same checks, duplicates and insights apply.</p>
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
            <h3 class="flex items-center gap-2 font-bold">Pro · monthly <span class="rounded-full bg-ink px-2 py-0.5 text-[10px] text-white">POPULAR</span></h3>
            <p class="mt-2 text-3xl font-extrabold">₹{{ site.price.monthlyInr }}<span class="text-base font-semibold text-muted">/mo</span></p>
            <p class="text-sm text-muted">or \${{ site.price.monthlyUsd }}/mo outside India</p>
            <ul class="mt-4 flex-1 space-y-2 text-sm">@for (f of pro; track f) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ f }}</li> }</ul>
            <a [href]="site.buy.monthly" class="btn btn-dark mt-6">Get Pro</a>
          </article>
          <article class="card flex flex-col p-6">
            <h3 class="font-bold">Pro · lifetime</h3>
            <p class="mt-2 text-3xl font-extrabold">₹{{ site.price.lifetimeInr.toLocaleString('en-IN') }}</p>
            <p class="text-sm text-muted">or \${{ site.price.lifetimeUsd }} once · all 0.x and 1.x updates</p>
            <ul class="mt-4 flex-1 space-y-2 text-sm">@for (f of pro; track f) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ f }}</li> }</ul>
            <a [href]="site.buy.lifetime" class="btn btn-primary mt-6">Buy lifetime</a>
          </article>
        </div>
        <p class="mt-4 text-sm text-muted">Your key arrives by email: <code class="rounded bg-slate-100 px-1">SPREAD-PRO-…</code>. Paste it in createPayGuard({{ '{' }} licenseKey {{ '}' }}) and in the dashboard's "Activate Pro". It is checked offline — no phone-home.</p>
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

      <section class="mx-auto max-w-6xl px-4 py-16">
        <div class="rounded-[2rem] bg-ink p-8 text-center text-white sm:p-12">
          <pg-mark class="mx-auto" [size]="56" />
          <h2 class="mt-4 text-3xl font-extrabold">Stop losing payments to silent webhook failures.</h2>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <a routerLink="/dashboard" class="btn bg-white text-ink hover:bg-brand-50"><svg lucideIcon="play" [size]="16" /> Open the live demo</a>
            <a [href]="site.github" target="_blank" rel="noopener" class="btn border border-white/40 text-white hover:bg-white/10"><pg-github [size]="16" /> GitHub</a>
          </div>
        </div>
      </section>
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
  protected readonly heroRows = [
    { tag: 'Recovered', icon: 'refresh', cls: 'border-emerald-200 bg-emerald-50 text-good', text: 'Razorpay payment.captured (UPI) recovered after 3 attempts.' },
    { tag: 'Duplicate', icon: 'ban', cls: 'border-sky-200 bg-sky-50 text-sky-800', text: 'Stripe duplicate payment_intent.succeeded blocked — no double credit.' },
    { tag: 'Signature', icon: 'shield', cls: 'border-red-200 bg-red-50 text-bad', text: 'Cashfree webhook blocked: invalid signature.' },
    { tag: 'Slow', icon: 'clock', cls: 'border-amber-200 bg-amber-50 text-warn', text: 'Stripe handler took 4,320ms — handler execution stalled.' },
    { tag: 'OK', icon: 'circle-check', cls: 'border-emerald-200 bg-emerald-50 text-good', text: 'PhonePe PAYMENT_SUCCESS processed in 118ms.' },
  ];
}
