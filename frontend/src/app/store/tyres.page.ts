import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { ProductCard } from '../shared/product-card';
import { Tyre3D } from '../shared/tyre-3d';
import { PartIcon } from '../shared/part-icon';

type Mode = 'size' | 'vehicle' | 'brand';

@Component({
  selector: 'tyres-page',
  imports: [FormsModule, ProductCard, Tyre3D, PartIcon, RouterLink],
  template: `
    <section class="hero-bg text-ink">
      <div class="hero-slides" aria-hidden="true">
        <div class="hero-track">
          @for (copy of [0, 1]; track copy) {
            @for (b of heroPhotos; track b) { <img [src]="b" alt="" /> }
          }
        </div>
      </div>
      <div class="wrap grid items-center gap-8 py-10 lg:grid-cols-[1.1fr_0.9fr] lg:py-14">
        <div class="min-w-0">
          <h1 class="text-[52px] sm:text-7xl xl:text-[88px]">Tyres. Spare parts. <span class="hl">Workshop.</span><span class="mt-2 block text-[28px] sm:text-4xl"><span class="hl-box">All in one stop.</span></span></h1>
          <p class="mt-5 max-w-xl text-lg font-semibold text-slate-700">New tyres and inspected grade tyres, local and imported parts, fitting, balancing and alignment in Nairobi. Pay by M-Pesa, card, cash or bank transfer.</p>

          <div class="mt-6 rounded-xl bg-white p-4 text-ink shadow-xl sm:p-5">
            <div class="flex gap-1 rounded-lg bg-panel p-1 text-sm font-semibold" role="tablist">
              @for (m of modes; track m.v) {
                <button role="tab" class="flex-1 rounded-md px-3 py-2" [class]="mode() === m.v ? 'bg-white shadow-sm' : 'text-slate-500'" (click)="mode.set(m.v)">{{ m.l }}</button>
              }
            </div>
            @switch (mode()) {
              @case ('size') {
                <div class="mt-4 grid grid-cols-3 gap-2">
                  <label class="field">Width<select class="input" [(ngModel)]="w"><option value="">Any</option>@for (x of f()?.widths; track x) {<option [value]="x">{{ x }}</option>}</select></label>
                  <label class="field">Profile<select class="input" [(ngModel)]="pr"><option value="">Any</option>@for (x of f()?.profiles; track x) {<option [value]="x">{{ x }}</option>}</select></label>
                  <label class="field">Rim<select class="input" [(ngModel)]="r"><option value="">Any</option>@for (x of f()?.rims; track x) {<option [value]="x">R{{ x }}</option>}</select></label>
                </div>
                <label class="field mt-3">Truck, motorcycle and farm sizes
                  <select class="input" [(ngModel)]="other"><option value="">-</option>@for (x of f()?.other_sizes; track x) {<option [value]="x">{{ x }}</option>}</select>
                </label>
                <p class="mt-2 text-xs text-slate-500">The size is on your tyre's sidewall, for example 185/60 R15.</p>
              }
              @case ('vehicle') {
                <div class="mt-4 grid grid-cols-2 gap-2">
                  <label class="field">Make<select class="input" [(ngModel)]="make" (ngModelChange)="model = ''"><option value="">Choose</option>@for (m of makes(); track m) {<option [value]="m">{{ m }}</option>}</select></label>
                  <label class="field">Model<select class="input" [(ngModel)]="model" [disabled]="!make"><option value="">Choose</option>@for (m of modelsFor(make); track m.id) {<option [value]="m.model">{{ m.model }}</option>}</select></label>
                </div>
                <p class="mt-2 text-xs text-slate-500">@if (vehicleSize()) { Standard size: <b>{{ vehicleSize() }}</b> } @else { We'll match your vehicle's standard tyre size. }</p>
              }
              @case ('brand') {
                <label class="field mt-4">Brand<select class="input" [(ngModel)]="brandPick"><option value="">All brands</option>@for (b of f()?.tyre_brands; track b) {<option [value]="b">{{ b }}</option>}</select></label>
              }
            }
            <button class="btn-primary mt-4 min-h-13 w-full text-base" (click)="search()">Find my tyres →</button>
          </div>
        </div>
        <div class="order-first mx-auto w-full max-w-[260px] sm:max-w-[360px] lg:order-none lg:max-w-[460px]" (mouseenter)="paused = true" (mouseleave)="paused = false">
          @if (slide(); as sl) {
            <div class="relative aspect-square">
              <div class="absolute inset-x-[12%] bottom-[2%] h-[10%] rounded-[50%] bg-black/45 blur-xl"></div>
              @if (sl.image) {
                <img [src]="sl.image" [alt]="sl.name + ', ' + sl.size" class="hero-float relative h-full w-full object-contain drop-shadow-[0_24px_30px_rgba(0,0,0,0.55)]" />
              } @else {
                <tyre-3d class="relative h-full w-full" [size]="sl.size" [loadSpeed]="sl.loadSpeed" [category]="sl.category" />
              }
            </div>
            <div class="mt-4 flex items-end justify-between gap-3 rounded-xl bg-white/90 p-3 shadow-lg backdrop-blur-sm">
              <div class="min-w-0">
                <p class="text-xs font-extrabold uppercase tracking-wider text-brake">{{ sl.label }}</p>
                <p class="display text-4xl sm:text-5xl">{{ sl.size }}</p>
                @if (sl.price) { <p class="text-sm font-medium text-slate-700">From <b class="text-ink">KES {{ sl.price.toLocaleString('en-KE') }}</b> · {{ sl.count }} {{ sl.count === 1 ? 'option' : 'options' }}</p> }
              </div>
              @if (sl.price) { <button class="btn-primary btn-sm shrink-0" (click)="shopSize(sl.size)">Shop size</button> }
            </div>
            @if (slides().length > 1 && !size()) {
              <div class="mt-3 flex gap-1.5" role="tablist" aria-label="Featured tyre sizes">
                @for (x of slides(); track x.size; let i = $index) {
                  <button role="tab" class="h-2 flex-1 rounded-full transition" [class]="i === idx() ? 'bg-road' : 'bg-black/25 hover:bg-black/40'" [attr.aria-label]="x.size" (click)="go(i)"></button>
                }
              </div>
            }
          }
        </div>
      </div>
      <div class="lane-line"></div>
    </section>

    <section id="results" class="wrap scroll-mt-24 py-8">
      <div class="flex gap-2 overflow-x-auto pb-2">
        <button class="chip shrink-0" [class.chip-on]="!cat()" (click)="setCat('')">All tyres</button>
        @for (c of f()?.tyre_categories; track c.value) {
          <button class="chip shrink-0" [class.chip-on]="cat() === c.value" (click)="setCat(c.value)">{{ c.label.split(' (')[0] }} <span class="ml-1.5 text-xs opacity-60">{{ c.count }}</span></button>
        }
      </div>
      <div class="mt-4 flex flex-wrap items-end gap-3">
        <h2 class="mr-auto text-3xl sm:text-4xl">{{ products().length }} tyres{{ activeLabel() }}</h2>
        <input class="input !mt-0 !w-56" placeholder="Search brand or pattern" [(ngModel)]="q" (keyup.enter)="load()" aria-label="Search" />
        <select class="input !mt-0 !w-44" [(ngModel)]="sort" aria-label="Sort">
          <option value="price">Price: low to high</option><option value="-price">Price: high to low</option><option value="brand">Brand A to Z</option>
        </select>
        @if (size() || brand() || cat() || q) { <button class="btn-ghost btn-sm" (click)="clear()">Clear filters</button> }
      </div>
      @if (cat() === 'grade') {
        <p class="mt-4 rounded-lg border border-road/50 bg-road/10 p-3 text-sm">Every grade tyre has an inspection record: tread depth in mm, physical and sidewall condition, repair history, origin and photos. Open a tyre to see it.</p>
      }
      @if (loading()) {
        <p class="py-16 text-center text-slate-500">Loading tyres…</p>
      } @else if (!products().length) {
        <div class="py-16 text-center">
          <p class="text-lg font-semibold">No tyres match that search.</p>
          <p class="mt-1 text-slate-500">We can import most sizes. <a routerLink="/services" fragment="quote" class="font-semibold underline">Request a quotation</a>.</p>
        </div>
      } @else {
        <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (p of sorted(); track p.id) { <product-card [product]="p" /> }
        </div>
      }
    </section>

    <section class="border-t-8 border-road bg-asphalt text-white">
      <div class="wrap py-12">
        <div class="grid items-center gap-6 md:grid-cols-[1fr_auto]">
          <div>
            <p class="text-sm font-extrabold uppercase tracking-wider text-road">Local and imported, matched to your car</p>
            <h2 class="text-4xl sm:text-5xl">Spare parts <span class="hl">for every make</span></h2>
            <p class="mt-3 max-w-xl text-slate-300">Shocks, brake discs and pads, filters, bearings, batteries, rims and more. Pick your vehicle and we only show parts that fit.</p>
            <a routerLink="/parts" class="btn-primary mt-5">Shop all parts →</a>
          </div>
          <img src="/img/spare-parts.webp" alt="Shock absorbers, brake disc, oil and air filters, bearing and gear" class="mx-auto w-full max-w-[420px] drop-shadow-[0_20px_30px_rgba(0,0,0,0.5)]" loading="lazy" />
        </div>
        <div class="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          @for (c of f()?.part_categories; track c.value) {
            <a [routerLink]="['/parts']" [queryParams]="{ cat: c.value }" class="group rounded-xl border-2 border-white/10 bg-white/5 p-3 text-center transition hover:-translate-y-0.5 hover:border-road hover:bg-white/10 sm:p-4">
              <part-icon class="mx-auto h-12 w-12 text-road transition group-hover:scale-110 sm:h-14 sm:w-14" [cat]="c.value" />
              <p class="mt-2 text-xs font-extrabold leading-tight sm:text-sm">{{ c.label }}</p>
              <p class="text-[11px] text-slate-400">{{ c.count }} {{ c.count === 1 ? 'item' : 'items' }}</p>
            </a>
          }
        </div>
      </div>
    </section>

    <section class="bg-asphalt text-white">
      <div class="wrap grid gap-8 border-t border-white/10 py-12 md:grid-cols-3">
        @for (b of benefits; track b.t) {
          <div class="border-l-8 border-road pl-4"><h3 class="display text-2xl">{{ b.t }}</h3><p class="mt-2 text-slate-300">{{ b.d }}</p></div>
        }
      </div>
    </section>
  `,
})
export class TyresPage {
  /** Background photos that slide past behind the hero, looping forever. */
  heroPhotos = ['/img/wheel-balancing.webp', '/img/tyre-wall.webp', '/img/bg-rim-red-lip.webp', '/img/spare-parts.webp', '/img/rim-face.webp', '/img/tyre-photo.webp'];
  private api = inject(Api);
  modes: { v: Mode; l: string }[] = [{ v: 'size', l: 'By size' }, { v: 'vehicle', l: 'By vehicle' }, { v: 'brand', l: 'By brand' }];
  benefits = [
    { t: 'Inspected grade tyres', d: 'Ex-Japan and EU tyres graded A to C with measured tread depth and photos, so you know what you are buying.' },
    { t: 'Fit it the same day', d: 'Add fitting and balancing at checkout and collect at Westlands or Thika Rd. Alignment from KES 2,500.' },
    { t: 'Delivery across Kenya', d: 'Same-day delivery in Nairobi from KES 300, courier to other towns from KES 1,500.' },
  ];
  mode = signal<Mode>('size');
  f = signal<any>(null);
  vehicles = signal<any[]>([]);
  products = signal<any[]>([]);
  loading = signal(true);
  cat = signal('');
  size = signal('');
  brand = signal('');
  w = ''; pr = ''; r = ''; other = ''; make = ''; model = ''; brandPick = ''; q = ''; sort = 'price';

  makes = computed(() => [...new Set(this.vehicles().filter((v) => v.tyre_size).map((v) => v.make))]);
  allTyres = signal<any[]>([]);
  idx = signal(0);
  paused = false;
  private timer: any;
  /** One featured size per category for the hero slideshow. */
  slides = computed(() => {
    const order = ['new', '4x4', 'commercial', 'grade', 'motorcycle', 'special'];
    const labels: Record<string, string> = { new: 'Saloon & hatchback', '4x4': '4x4 & SUV', commercial: 'Truck & bus', grade: 'Inspected grade', motorcycle: 'Boda boda & tuk-tuk', special: 'Low-profile performance' };
    const out: any[] = [];
    for (const c of order) {
      const ps = this.allTyres().filter((p) => p.tyre_category === c && p.available > 0);
      if (!ps.length) continue;
      const bySize: Record<string, any[]> = {};
      for (const p of ps) (bySize[p.size] ||= []).push(p);
      // a size with a real product photo leads its category, otherwise the size with most choice
      const [sz, list] = Object.entries(bySize).sort((a, b) => +b[1].some((p) => p.image) - +a[1].some((p) => p.image) || b[1].length - a[1].length)[0];
      const photo = list.find((p) => p.image);
      const cheapest = list.reduce((a, b) => (+a.price <= +b.price ? a : b));
      out.push({ size: sz, category: c, label: labels[c], loadSpeed: cheapest.load_speed, price: +cheapest.price, count: list.length, image: photo?.image || '', name: photo ? photo.brand + ' ' + photo.pattern : '' });
    }
    return out;
  });
  slide = computed(() => {
    if (this.size()) {
      const p = this.allTyres().find((t) => t.size === this.size());
      return { size: this.size(), category: p?.tyre_category || '', label: 'Your size', loadSpeed: p?.load_speed || '', price: 0, count: 0, image: '' };
    }
    return this.slides()[this.idx() % Math.max(1, this.slides().length)];
  });
  activeLabel = computed(() => [this.size() && ` in ${this.size()}`, this.brand() && ` by ${this.brand()}`].filter(Boolean).join(''));
  sorted = computed(() => {
    const s = this.sort, list = [...this.products()];
    return s === 'brand' ? list.sort((a, b) => a.brand.localeCompare(b.brand)) : list.sort((a, b) => (s === '-price' ? -1 : 1) * (a.price - b.price));
  });

  constructor() {
    this.api.get<any[]>('products/', { kind: 'tyre' }).subscribe((t) => this.allTyres.set(t));
    this.timer = setInterval(() => {
      if (!this.paused && !this.size() && this.slides().length > 1) this.go(this.idx() + 1);
    }, 3500);
    this.api.get('store/filters/').subscribe((f) => this.f.set(f));
    this.api.get('vehicle-models/').subscribe((v) => this.vehicles.set(v));
    this.load();
  }
  modelsFor(make: string) {
    return this.vehicles().filter((v) => v.make === make && v.tyre_size);
  }
  vehicleSize() {
    return this.vehicles().find((v) => v.make === this.make && v.model === this.model)?.tyre_size || '';
  }
  ngOnDestroy() {
    clearInterval(this.timer);
  }
  go(i: number) {
    this.idx.set(i % this.slides().length);
  }
  shopSize(sz: string) {
    this.size.set(sz);
    this.brand.set('');
    this.load();
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
  }
  search() {
    let size = '', brand = '';
    if (this.mode() === 'size') size = this.other || (this.w && this.pr && this.r ? `${this.w}/${this.pr}R${this.r}` : '');
    if (this.mode() === 'vehicle') size = this.vehicleSize();
    if (this.mode() === 'brand') brand = this.brandPick;
    if (this.mode() === 'size' && !size && (this.w || this.pr || this.r)) {
      // partial size: filter client side after load
      this.size.set(''); this.brand.set('');
      this.load(true);
    } else {
      this.size.set(size); this.brand.set(brand);
      this.load();
    }
  }
  setCat(c: string) {
    this.cat.set(c);
    this.load();
  }
  clear() {
    this.size.set(''); this.brand.set(''); this.cat.set(''); this.q = ''; this.w = this.pr = this.r = this.other = '';
    this.load();
  }
  load(partial = false) {
    this.loading.set(true);
    this.api.get<any[]>('products/', { kind: 'tyre', tyre_category: this.cat(), size: this.size(), brand: this.brand(), q: this.q }).subscribe((ps) => {
      if (partial) ps = ps.filter((p) => (!this.w || p.width == this.w) && (!this.pr || p.profile == this.pr) && (!this.r || Number(p.rim) == Number(this.r)));
      this.products.set(ps);
      this.loading.set(false);
    });
  }
}
