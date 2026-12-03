import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Cart } from '../core/cart.service';

@Component({
  selector: 'store-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="bg-brake text-white">
      <p class="wrap flex justify-center gap-x-6 overflow-hidden whitespace-nowrap py-1.5 text-xs font-extrabold uppercase tracking-wider sm:text-[13px]">
        <span>Lipa na M-Pesa</span><span class="hidden sm:inline">Same-day delivery in Nairobi</span><span>Roadside help 24/7</span><span class="hidden md:inline">Inspected grade tyres</span>
      </p>
    </div>
    <header class="sticky top-0 z-40 border-b-4 border-road bg-asphalt text-white">
      <div class="wrap flex h-16 items-center gap-3">
        <a routerLink="/" class="flex shrink-0 items-center gap-2">
          <span class="grid h-9 w-9 place-items-center rounded-full border-4 border-road bg-asphalt"><span class="h-2.5 w-2.5 rounded-full bg-road"></span></span>
          <span class="display text-2xl leading-none">Barabara<span class="block font-sans text-[11px] font-bold normal-case tracking-wide text-road">Tyres & Auto</span></span>
        </a>
        <nav class="ml-4 hidden items-center gap-1 text-sm font-medium md:flex">
          @for (l of links; track l.path) {
            <a [routerLink]="l.path" routerLinkActive="!bg-asphalt-2 !text-road" [routerLinkActiveOptions]="{ exact: l.path === '/' }" class="rounded-md px-3 py-2 font-bold uppercase tracking-wide text-slate-200 hover:text-road">{{ l.label }}</a>
          }
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <a routerLink="/track" class="hidden rounded-md px-3 py-2 text-sm text-slate-200 hover:text-white sm:inline">Track order</a>
          <a routerLink="/cart" class="btn-primary btn-sm" aria-label="Cart">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /></svg>
            Cart <span class="rounded bg-asphalt px-1.5 text-xs text-road">{{ cart.count() }}</span>
          </a>
        </div>
      </div>
      <nav class="wrap flex gap-1 overflow-x-auto pb-2 text-sm md:hidden">
        @for (l of links.concat([{ path: '/track', label: 'Track' }]); track l.path) {
          <a [routerLink]="l.path" routerLinkActive="!bg-asphalt-2 !text-road" [routerLinkActiveOptions]="{ exact: l.path === '/' }" class="shrink-0 rounded-md px-3 py-1.5 text-slate-200">{{ l.label }}</a>
        }
      </nav>
    </header>
    <main class="min-h-[70vh]"><router-outlet /></main>
    <footer class="mt-16 bg-asphalt text-slate-300">
      <div class="lane-line"></div>
      <div class="wrap grid gap-8 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p class="display text-3xl text-white">Barabara <span class="text-road">Tyres & Auto</span></p>
          <p class="mt-2">New and grade tyres, local and imported spare parts, and a full tyre workshop.</p>
        </div>
        <div>
          <p class="font-semibold text-white">Branches</p>
          <p class="mt-2">Industrial Area shop, Enterprise Rd<br />Thika Rd branch, Roysambu<br />Warehouse: Mombasa Rd</p>
        </div>
        <div>
          <p class="font-semibold text-white">Workshop hours</p>
          <p class="mt-2">Mon to Sat 7:30 to 18:30<br />Sun 9:00 to 14:00<br />Roadside help 24/7 in Nairobi</p>
        </div>
        <div>
          <p class="font-semibold text-white">Contact</p>
          <p class="mt-2">0700 000 555<br />hello&#64;barabara.example<br /><a routerLink="/admin" class="text-road hover:underline">Staff login</a></p>
        </div>
      </div>
      <p class="wrap pb-6 text-xs text-slate-500">Business name, contacts and catalogue are sample data. Prices in KES include 16% VAT.</p>
    </footer>
  `,
})
export class StoreLayout {
  cart = inject(Cart);
  links = [
    { path: '/', label: 'Tyres' },
    { path: '/parts', label: 'Spare parts' },
    { path: '/services', label: 'Workshop & booking' },
  ];
}
