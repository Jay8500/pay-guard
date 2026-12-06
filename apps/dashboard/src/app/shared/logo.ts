import { Component, input } from '@angular/core';

/** Pay Guard mark: a shield with a check, plus the Spread Apps heart node (same family as Spread Engine / Spread Pulse). */
@Component({
  selector: 'pg-mark',
  host: { class: 'inline-block shrink-0' },
  template: `
    <svg viewBox="0 0 64 64" [attr.width]="size()" [attr.height]="size()" aria-hidden="true">
      <rect width="64" height="64" rx="16" [attr.fill]="light() ? '#fff' : '#0D9488'" />
      <path d="M30 12 L45 18 V30 C45 40 38.5 47 30 51 C21.5 47 15 40 15 30 V18 Z" [attr.fill]="light() ? '#0D9488' : '#fff'" />
      <path d="M23 31 L28.5 36.5 L38 26" [attr.stroke]="light() ? '#fff' : '#0D9488'" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none" />
      <circle cx="48" cy="46" r="9" fill="#CCFBF1" />
      <path transform="translate(2 28)" d="M46 22.4c-4-2.9-4.4-6.6-2.1-7.3 1-.3 1.7.3 2.1 1 .4-.7 1.1-1.3 2.1-1 2.3.7 1.9 4.4-2.1 7.3z" fill="#F43F5E" />
    </svg>
  `,
})
export class PayMark {
  readonly size = input(32);
  readonly light = input(false);
}

@Component({
  selector: 'pg-logo',
  imports: [PayMark],
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <pg-mark [size]="size()" [light]="light()" />
    <span class="leading-none">
      <span class="block font-[family-name:var(--font-display)] font-extrabold tracking-tight" [style.font-size.px]="size() * 0.6" [class.text-white]="light()">
        pay<span [class]="light() ? 'text-brand-100' : 'text-brand'">guard</span>
      </span>
      <span class="mt-0.5 block text-[10px] font-semibold tracking-wide" [class]="light() ? 'text-brand-100' : 'text-muted'">by Spread Apps™</span>
    </span>
  `,
})
export class PayLogo {
  readonly size = input(32);
  readonly light = input(false);
}
