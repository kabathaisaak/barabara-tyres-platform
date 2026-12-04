import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { Cart } from '../core/cart.service';
import { KesPipe } from '../core/format';
import { Toast } from '../core/toast.service';
import { PartIcon } from '../shared/part-icon';

const VKEY = 'westlands.vehicle';

@Component({
  selector: 'parts-page',
  imports: [FormsModule, RouterLink, KesPipe, PartIcon],
  template: `
    <section class="border-b-2 border-line bg-white">
      <div class="wrap grid items-center gap-6 py-8 md:grid-cols-[1fr_auto]">
        <div>
          <p class="text-sm font-extrabold uppercase tracking-wider text-flame-dark">Local and imported</p>
          <h1 class="text-5xl sm:text-6xl">Spare parts that <span class="text-flame">fit your vehicle</span></h1>
          <p class="mt-2 max-w-lg font-medium text-slate-600">Browse the parts in stock below, then use the search form to check what fits your make, model and year. Local stock ships today; imported parts on request.</p>
          <div class="mt-4 flex flex-wrap gap-3">
            <a href="/parts#available" class="btn-primary">Parts for sale ↓</a>
            <a href="/parts#find" class="btn-ghost border-2 border-asphalt bg-white">Search for a part</a>
          </div>
        </div>
        <img src="/img/spare-parts.webp" alt="Shock absorbers, brake disc, filters and bearing" class="mx-auto hidden w-full max-w-[340px] drop-shadow-[0_16px_20px_rgba(0,0,0,0.18)] md:block" />
      </div>
    </section>

    <section id="available" class="wrap scroll-mt-24 py-8">
      <h2 class="mb-4 text-4xl sm:text-5xl">Parts available for sale</h2>
      @if (vehicle(); as v) {
        <div class="mb-5 flex flex-wrap items-center gap-3 rounded-lg border-2 border-road bg-road/15 px-4 py-3 text-ink">
          <span class="text-sm">Showing fit for <b>{{ v.make }} {{ v.model }} {{ v.year || '' }}</b></span>
          <label class="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" class="h-4 w-4 accent-blue-700" [(ngModel)]="onlyFits" (ngModelChange)="load()" /> Only parts that fit</label>
          <button class="text-sm font-semibold underline" (click)="clearVehicle()">Change</button>
        </div>
      }
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <button class="rounded-lg border px-3 py-3 text-left text-sm" [class]="!cat() ? 'border-road-dark bg-road text-white' : 'border-line hover:border-asphalt'" (click)="setCat('')"><b>All parts</b></button>
        @for (c of cats(); track c.value) {
          <button class="rounded-lg border px-3 py-3 text-left text-sm" [class]="cat() === c.value ? 'border-road-dark bg-road text-white' : 'border-line hover:border-asphalt'" (click)="setCat(c.value)">
            <b class="block leading-tight">{{ c.label }}</b><span class="text-xs opacity-60">{{ c.count }} items</span>
          </button>
        }
      </div>
      <div class="mt-6 flex flex-wrap items-end gap-3">
        <h3 class="mr-auto text-2xl sm:text-3xl">{{ parts().length }} parts{{ q ? ' matching “' + q + '”' : '' }}</h3>
        @if (q || origin || cat()) { <button class="btn-ghost btn-sm" (click)="q = ''; origin = ''; setCat('')">Clear filters</button> }
      </div>
      <div class="mt-4 divide-y divide-line rounded-lg border border-line">
        @for (p of parts(); track p.id) {
          <div class="grid grid-cols-[96px_1fr] items-center gap-3 p-4 sm:grid-cols-[112px_1fr_auto]">
            @if (p.image) {
              <a [routerLink]="['/product', p.id]" class="relative block" [attr.aria-label]="p.name + ' in 3D'">
                <img [src]="p.image" [alt]="p.name" loading="lazy" class="aspect-square w-full rounded-lg border border-line bg-white object-contain transition hover:border-road" />
                <span class="absolute bottom-1 right-1 rounded bg-flame px-1 py-px text-[9px] font-bold uppercase tracking-wide text-white">3D</span>
              </a>
            } @else {
              <div class="grid h-16 w-16 place-items-center rounded-lg bg-road/20 p-3 text-ink"><part-icon class="h-full w-full" [cat]="p.part_category" /></div>
            }
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <a [routerLink]="['/product', p.id]" class="font-bold hover:underline">{{ p.name }}</a>
                <span class="tag" [class]="p.origin === 'local' ? 'bg-emerald-50 text-emerald-800' : 'bg-road-soft text-road-dark'">{{ p.origin === 'local' ? 'Local' : 'Imported' }}</span>
                @switch (p.compatible) {
                  @case (true) { <span class="tag bg-ok/10 text-ok">Fits your {{ vehicle()?.model }}</span> }
                  @case ('universal') { <span class="tag bg-panel text-slate-600">Universal</span> }
                  @case (false) { <span class="tag bg-brake/10 text-brake">Not listed for your vehicle</span> }
                }
              </div>
              <p class="mt-1 text-[13px] text-slate-500">{{ p.brand }} · {{ p.part_number }} · {{ p.part_category_label }}</p>
              @if (!p.universal_fit && p.fitments.length) {
                <p class="mt-1 text-[13px] text-slate-500">Fits {{ fitText(p) }}</p>
              }
            </div>
            <div class="col-span-2 flex items-center gap-3 sm:col-span-1 sm:justify-end">
              <div class="text-right">
                <p class="display text-lg font-extrabold">{{ p.price | kes }}</p>
                <p class="text-xs" [class]="p.available > 0 ? 'text-ok' : 'text-brake'">{{ p.available > 0 ? p.available + ' in stock' : 'Out of stock' }}</p>
              </div>
              @if (p.available > 0) {
                <button class="btn-accent btn-sm" (click)="add(p)">Add</button>
              } @else {
                <a routerLink="/services" fragment="quote" class="btn-ghost btn-sm">Quote</a>
              }
            </div>
          </div>
        } @empty {
          <p class="p-8 text-center text-slate-500">@if (loading()) { Loading parts… } @else { No parts match. <a routerLink="/services" fragment="quote" class="font-semibold underline">Ask us for a quotation</a> and we'll source it. }</p>
        }
      </div>
      <div class="mt-8 grid gap-4 rounded-xl bg-panel p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div><h3 class="text-xl font-extrabold">Can't find the part?</h3><p class="text-slate-600">We import from Japan, the UAE, India and China. Typical lead time 7–10 days by air, 30–45 days by sea.</p></div>
        <a routerLink="/services" fragment="quote" class="btn-primary">Request a quotation</a>
      </div>
    </section>

    <section id="find" class="scroll-mt-24 border-y-2 border-line bg-panel">
      <div class="wrap grid items-center gap-8 py-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p class="text-sm font-extrabold uppercase tracking-wider text-flame-dark">Looking for something specific?</p>
          <h2 class="text-4xl sm:text-5xl">Search for the part <span class="hl-box">you need</span></h2>
          <p class="mt-3 max-w-md font-medium text-slate-600">Tell us your vehicle and we only show parts that fit it, or search by part name or number.</p>
        </div>
        <div class="finder overflow-hidden rounded-2xl border-2 border-line bg-white text-ink shadow-xl">
          <div class="flex items-center gap-3 border-b-2 border-road-dark bg-road px-4 py-3 sm:px-5">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white p-1.5 text-ink"><part-icon class="h-full w-full" cat="transmission" /></span>
            <div class="min-w-0">
              <p class="display text-2xl leading-none text-white sm:text-3xl">Find your <span class="text-orange-200">spare part</span></p>
              <p class="mt-0.5 text-xs font-semibold text-white/80">Match by vehicle, or search by name or part number</p>
            </div>
          </div>
          <div class="grid gap-4 p-4 sm:p-5">
            <p class="finder-section"><b>1</b>Your vehicle</p>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label class="finder-field"><span class="finder-label">Make</span><select class="finder-input" [(ngModel)]="make" (ngModelChange)="model = ''"><option value="">Any vehicle</option>@for (m of makes(); track m) {<option [value]="m">{{ m }}</option>}</select></label>
              <label class="finder-field"><span class="finder-label">Model</span><select class="finder-input" [(ngModel)]="model" [disabled]="!make"><option value="">Choose</option>@for (m of models(); track m) {<option [value]="m">{{ m }}</option>}</select></label>
              <label class="finder-field col-span-2 sm:col-span-1"><span class="finder-label">Year</span><select class="finder-input" [(ngModel)]="year"><option value="">Any</option>@for (y of years; track y) {<option [value]="y">{{ y }}</option>}</select></label>
            </div>
            <p class="finder-section"><b>2</b>The part</p>
            <div class="grid gap-3 sm:grid-cols-[1fr_180px]">
              <label class="finder-field"><span class="finder-label">Part name or number</span><input class="finder-input" placeholder="e.g. brake pads, 0986AB2392" [(ngModel)]="q" (keyup.enter)="findParts()" /></label>
              <label class="finder-field"><span class="finder-label">Origin</span><select class="finder-input" [(ngModel)]="origin"><option value="">Local & imported</option><option value="local">Local</option><option value="imported">Imported</option></select></label>
            </div>
            <button class="btn-primary min-h-13 w-full text-base" (click)="findParts()">Find parts →</button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class PartsPage {
  private api = inject(Api);
  private cart = inject(Cart);
  private toast = inject(Toast);
  vehicles = signal<any[]>([]);
  cats = signal<any[]>([]);
  parts = signal<any[]>([]);
  loading = signal(true);
  cat = signal('');
  private route = inject(ActivatedRoute);
  vehicle = signal<{ make: string; model: string; year: string } | null>(this.saved());
  make = this.vehicle()?.make || '';
  model = this.vehicle()?.model || '';
  year = this.vehicle()?.year || '';
  q = ''; origin = ''; onlyFits = true;
  years = Array.from({ length: 22 }, (_, i) => 2026 - i);
  makes = computed(() => [...new Set(this.vehicles().map((v) => v.make))].sort());
  models = () => this.vehicles().filter((v) => v.make === this.make).map((v) => v.model);

  constructor() {
    this.api.get('vehicle-models/').subscribe((v) => this.vehicles.set(v));
    this.api.get('store/filters/').subscribe((f) => this.cats.set(f.part_categories));
    this.route.queryParamMap.subscribe((q) => {
      this.cat.set(q.get('cat') || '');
      this.load();
    });
  }
  private saved() {
    try { return JSON.parse(localStorage.getItem(VKEY) || 'null'); } catch { return null; }
  }
  setVehicle() {
    const v = this.make && this.model ? { make: this.make, model: this.model, year: this.year } : null;
    this.vehicle.set(v);
    try { localStorage.setItem(VKEY, JSON.stringify(v)); } catch {}
    this.load();
  }
  clearVehicle() {
    this.make = this.model = this.year = '';
    this.setVehicle();
  }
  findParts() {
    this.setVehicle();
    setTimeout(() => document.getElementById('available')?.scrollIntoView({ behavior: 'smooth' }));
  }
  setCat(c: string) {
    this.cat.set(c);
    this.load();
  }
  load() {
    const v = this.vehicle();
    this.loading.set(true);
    this.api
      .get<any[]>('products/', { kind: 'part', part_category: this.cat(), q: this.q, origin: this.origin, make: v?.make, model: v?.model, year: v?.year, compatible_only: v && this.onlyFits ? 1 : '' })
      .subscribe((ps) => { this.parts.set(ps); this.loading.set(false); });
  }
  fitText(p: any) {
    const t = p.fitments.slice(0, 3).map((f: any) => `${f.make} ${f.model} ${f.year_from}–${f.year_to}`).join(', ');
    return p.fitments.length > 3 ? `${t} +${p.fitments.length - 3} more` : t;
  }
  add(p: any) {
    const v = this.vehicle();
    const note = v && p.compatible === false ? `Not listed for ${v.make} ${v.model}. We'll confirm fit before dispatch.` : undefined;
    this.cart.add(p, 1, note);
    this.toast.show(note ? 'Added. Note: not listed for your vehicle' : `Added ${p.name} to cart`, note ? 'err' : 'ok');
  }
}
