import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { Api } from '../core/api.service';
import { Cart } from '../core/cart.service';
import { AssistantChat } from '../shared/assistant-chat';

@Component({
  selector: 'store-layout',
  imports: [RouterOutlet, RouterLink, NgTemplateOutlet, AssistantChat],
  template: `
    <div class="bg-flame-dark text-white">
      <p class="wrap flex justify-center gap-x-6 overflow-hidden whitespace-nowrap py-1.5 text-xs font-extrabold uppercase tracking-wider sm:text-[13px]">
        <span>Lipa na M-Pesa</span><span class="hidden sm:inline">Same-day delivery in Nairobi</span><span>Roadside help 24/7</span><span class="hidden md:inline">Inspected grade tyres</span>
      </p>
    </div>
    <header class="sticky top-0 z-40 border-b-4 border-road bg-white text-ink shadow-sm">
      <div class="flex h-16 items-center gap-3 px-4 lg:px-6">
        <button class="grid h-10 w-10 place-items-center rounded-md border-2 border-line lg:hidden" (click)="open.set(true)" aria-label="Open menu" [attr.aria-expanded]="open()">
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <a routerLink="/" class="flex shrink-0 items-center gap-2">
          <span class="grid h-9 w-9 place-items-center rounded-full border-4 border-asphalt bg-road"><span class="h-2.5 w-2.5 rounded-full bg-white"></span></span>
          <span class="display text-2xl leading-none">Express Services<span class="block font-sans text-xs font-extrabold uppercase tracking-wider text-flame-dark">Auto Care Westlands</span></span>
        </a>
        <div class="ml-auto flex items-center gap-2">
          <a routerLink="/track" class="hidden rounded-md px-3 py-2 text-sm font-semibold text-slate-600 hover:text-ink sm:inline lg:hidden">Track order</a>
          <a routerLink="/cart" class="btn-primary btn-sm" aria-label="Cart">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /></svg>
            Cart <span class="rounded bg-white px-1.5 text-xs text-ink">{{ cart.count() }}</span>
          </a>
        </div>
      </div>
    </header>
    <div class="flex">
      <aside class="sticky top-[68px] hidden h-[calc(100vh-68px)] w-64 shrink-0 overflow-y-auto border-r-2 border-line bg-panel lg:block">
        <ng-container *ngTemplateOutlet="side" />
      </aside>
      <main class="min-h-[70vh] min-w-0 flex-1"><router-outlet /></main>
    </div>

    @if (open()) {
      <div class="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
        <div class="absolute inset-0 bg-black/50" (click)="open.set(false)"></div>
        <aside class="drawer-in absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col overflow-y-auto border-r-4 border-road bg-white">
          <div class="flex items-center justify-between px-4 py-3">
            <span class="display text-xl text-ink">Menu</span>
            <button class="grid h-9 w-9 place-items-center rounded-md text-ink hover:bg-panel" (click)="open.set(false)" aria-label="Close menu">✕</button>
          </div>
          <ng-container *ngTemplateOutlet="side" />
        </aside>
      </div>
    }

    <ng-template #side>
      <nav class="flex flex-col gap-3 p-4 text-ink" aria-label="Shop sections">
        @for (sec of sections; track sec.path) {
          @let on = isActive(sec.path);
          <div class="rounded-xl" [class.bg-white]="on" [class.shadow-sm]="on">
            <a [routerLink]="sec.path" (click)="open.set(false)"
               class="flex items-center gap-3 rounded-xl border-2 px-3 py-3 font-extrabold uppercase tracking-wide transition"
               [class]="on ? 'border-road bg-road text-white shadow-[0_4px_0_#0e3f8f]' : 'border-line bg-white text-ink hover:border-asphalt'">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg" [class]="on ? 'bg-white text-road' : 'bg-road text-white'">
                @switch (sec.icon) {
                  @case ('tyre') { <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></svg> }
                  @case ('part') { <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M10.5 2.5h3l.5 2.6 2 .9 2.2-1.5 2.1 2.1-1.5 2.2.9 2 2.6.5v3l-2.6.5-.9 2 1.5 2.2-2.1 2.1-2.2-1.5-2 .9-.5 2.6h-3l-.5-2.6-2-.9-2.2 1.5-2.1-2.1 1.5-2.2-.9-2-2.6-.5v-3l2.6-.5.9-2-1.5-2.2 2.1-2.1 2.2 1.5 2-.9z" /><circle cx="12" cy="12" r="3" /></svg> }
                  @default { <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.5-.6-.6-2.5z" /></svg> }
                }
              </span>
              <span class="flex-1 leading-tight">{{ sec.label }}</span>
              <span aria-hidden="true">→</span>
            </a>
            @if (on && sec.subs().length) {
              <ul class="px-2 pb-3 pt-2 text-sm">
                @for (c of sec.subs(); track c.v) {
                  <li>
                    <a [routerLink]="sec.path" [queryParams]="c.v ? { cat: c.v } : {}" [fragment]="c.f" (click)="open.set(false)"
                       class="flex items-center justify-between rounded-md px-3 py-1.5 font-semibold transition hover:bg-road/20"
                       [class.bg-road]="c.v === currentCat()" [class.text-white]="c.v === currentCat()">
                      <span>{{ c.l }}</span>@if (c.n !== undefined) { <span class="text-xs text-slate-500">{{ c.n }}</span> }
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        }
        <a routerLink="/track" (click)="open.set(false)" class="mt-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:text-ink">Track my order</a>
      </nav>
    </ng-template>
    <footer class="mt-16 border-t-2 border-line bg-panel text-slate-600">
      <div class="lane-line"></div>
      <div class="wrap grid gap-8 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p class="display text-3xl text-ink">Express Services <span class="text-flame">Auto Care</span> Westlands</p>
          <p class="mt-2">New and grade tyres, local and imported spare parts, and a full tyre workshop.</p>
        </div>
        <div>
          <p class="font-semibold text-ink">Branches</p>
          <p class="mt-2">Westlands shop, Waiyaki Way<br />Thika Rd branch, Roysambu<br />Warehouse: Mombasa Rd</p>
        </div>
        <div>
          <p class="font-semibold text-ink">Workshop hours</p>
          <p class="mt-2">Mon to Sat 7:30 to 18:30<br />Sun 9:00 to 14:00<br />Roadside help 24/7 in Nairobi</p>
        </div>
        <div>
          <p class="font-semibold text-ink">Contact</p>
          <p class="mt-2">0700 000 555<br />hello&#64;expressautocare.example<br /><a routerLink="/admin" class="font-semibold text-ink underline">Staff login</a></p>
        </div>
      </div>
      <p class="wrap pb-6 text-xs text-slate-500">Business name, contacts and catalogue are sample data. Prices in KES include 16% VAT.</p>
    </footer>
    <assistant-chat />
  `,
})
export class StoreLayout {
  cart = inject(Cart);
  private router = inject(Router);
  open = signal(false);
  private f = signal<any>(null);
  private url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  currentCat = computed(() => new URL(this.url(), 'http://x').searchParams.get('cat') || '');
  sections = [
    { path: '/', label: 'Tyres', icon: 'tyre',
      subs: computed(() => [{ v: '', l: 'All tyres', f: undefined as string | undefined, n: undefined as number | undefined }, ...(this.f()?.tyre_categories || []).map((c: any) => ({ v: c.value, l: c.label.split(' (')[0], f: undefined, n: c.count }))]) },
    { path: '/parts', label: 'Spare parts', icon: 'part',
      subs: computed(() => [{ v: '', l: 'All parts', f: undefined as string | undefined, n: undefined as number | undefined }, ...(this.f()?.part_categories || []).map((c: any) => ({ v: c.value, l: c.label, f: undefined, n: c.count }))]) },
    { path: '/services', label: 'Workshop & booking', icon: 'tool', subs: computed(() => [] as any[]) },
  ];

  constructor() {
    inject(Api).get('store/filters/').subscribe((f) => this.f.set(f));
  }
  isActive(path: string) {
    const p = this.url().split(/[?#]/)[0];
    return path === '/' ? p === '/' || p.startsWith('/product') : p.startsWith(path);
  }
}
