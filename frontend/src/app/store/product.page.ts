import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { Cart } from '../core/cart.service';
import { KesPipe } from '../core/format';
import { Toast } from '../core/toast.service';
import { ProductCard } from '../shared/product-card';
import { TyreGraphic } from '../shared/tyre-graphic';
import { Tyre3D, VIEWS } from '../shared/tyre-3d';
import { Photo3D, PART_VIEWS, PHOTO_VIEWS } from '../shared/photo-3d';

@Component({
  selector: 'product-page',
  imports: [RouterLink, KesPipe, FormsModule, TyreGraphic, ProductCard, Tyre3D, Photo3D],
  template: `
    @if (p(); as p) {
      <div class="wrap py-8">
        <a [routerLink]="p.kind === 'tyre' ? '/' : '/parts'" class="text-sm text-slate-500 hover:underline">← Back to {{ p.kind === 'tyre' ? 'tyres' : 'spare parts' }}</a>
        <div class="mt-4 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div class="min-w-0">
            @if (p.kind === 'tyre') {
              @let usePhoto = p.image && !modelMode();
              <div class="relative overflow-hidden bg-white">
                <span class="absolute left-3 top-3 z-10 rounded bg-road px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-white">{{ usePhoto ? 'This tyre in 3D' : '3D model' }}</span>
                <span class="absolute right-3 top-3 z-10 text-xs font-semibold text-slate-500">Drag to turn</span>
                @if (usePhoto) {
                  <photo-3d #ph class="aspect-square w-full" [src]="p.image" [alt]="p.display_name" />
                  <div class="flex flex-wrap justify-center gap-1.5 p-3">
                    @for (v of photoViews; track v.name) {
                      <button class="rounded-full border px-3 py-1 text-xs font-bold transition" [class]="ph.view() === $index ? 'border-road bg-road text-white' : 'border-line bg-white/90 text-ink hover:border-road'" (click)="ph.show($index)">{{ v.name }}</button>
                    }
                  </div>
                } @else {
                  <tyre-3d #t3d class="aspect-square w-full" [views]="true" [size]="p.size" [category]="p.tyre_category" [pattern]="p.pattern" [loadSpeed]="p.load_speed" [brand]="p.brand.toUpperCase()" />
                  <div class="flex flex-wrap justify-center gap-1.5 p-3">
                    @for (v of views; track v.name) {
                      <button class="rounded-full border px-3 py-1 text-xs font-bold transition" [class]="t3d.view() === $index ? 'border-road bg-road text-white' : 'border-line bg-white/90 text-ink hover:border-road'" (click)="t3d.show($index)">{{ v.name }}</button>
                    }
                  </div>
                }
              </div>
              @if (p.image) {
                <div class="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-panel p-1 text-sm font-bold">
                  <button class="rounded-lg px-3 py-2" [class]="!modelMode() ? 'bg-road text-white' : 'text-slate-600 hover:bg-white'" (click)="modelMode.set(false)">Photo in 3D</button>
                  <button class="rounded-lg px-3 py-2" [class]="modelMode() ? 'bg-road text-white' : 'text-slate-600 hover:bg-white'" (click)="modelMode.set(true)">3D model ({{ p.size }})</button>
                </div>
              }
            } @else if (p.image) {
              <div class="relative overflow-hidden bg-white">
                <span class="absolute left-3 top-3 z-10 rounded bg-road px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-white">This part in 3D</span>
                <span class="absolute right-3 top-3 z-10 text-xs font-semibold text-slate-500">Drag to turn</span>
                <photo-3d #pp class="aspect-square w-full" [src]="p.image" [alt]="p.display_name" [views]="partViews" />
                <div class="flex flex-wrap justify-center gap-1.5 p-3">
                  @for (v of partViews; track v.name) {
                    <button class="rounded-full border px-3 py-1 text-xs font-bold transition" [class]="pp.view() === $index ? 'border-road bg-road text-white' : 'border-line bg-white/90 text-ink hover:border-road'" (click)="pp.show($index)">{{ v.name }}</button>
                  }
                </div>
              </div>
            } @else if (p.kind === 'tyre') {
              <div class="rounded-xl border-2 border-line bg-panel p-6"><div class="mx-auto aspect-square max-w-[360px]"><tyre-graphic [size]="p.size" [loadSpeed]="p.load_speed" [category]="p.tyre_category" /></div></div>
            } @else {
              <div class="grid aspect-[4/3] place-items-center rounded-xl bg-panel p-6 text-center">
                <div><p class="display text-3xl font-extrabold">{{ p.part_number }}</p><p class="mt-2 text-slate-500">{{ p.part_category_label }}</p></div>
              </div>
            }
          </div>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-slate-500">{{ p.kind === 'tyre' ? p.tyre_category_label : p.part_category_label }} · SKU {{ p.sku }}</p>
            <h1 class="mt-1 text-4xl sm:text-6xl">{{ p.kind === 'tyre' ? p.brand + ' ' + p.pattern : p.name }}</h1>
            @if (p.kind === 'tyre') { <p class="display mt-2 text-2xl font-bold">{{ p.size }} <span class="text-slate-500">{{ p.load_speed }}</span></p> }
            <p class="display mt-5 text-3xl font-extrabold">{{ p.price | kes }} <span class="font-sans text-sm font-normal text-slate-500">each, VAT incl.</span></p>
            <p class="mt-1 font-medium" [class]="p.available > 0 ? 'text-ok' : 'text-brake'">{{ p.available > 0 ? p.available + ' available across our branches' : 'Out of stock, request a quotation' }}</p>
            <div class="mt-4 flex max-w-sm gap-2">
              <input type="number" min="1" [max]="p.available" class="input !mt-0 !w-24" [(ngModel)]="qty" aria-label="Quantity" />
              <button class="btn-accent flex-1" [disabled]="p.available <= 0" (click)="add(p)">Add to cart</button>
            </div>
            <dl class="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-5 text-sm">
              @if (p.kind === 'tyre') {
                <div><dt class="text-slate-500">Brand / pattern</dt><dd class="font-semibold">{{ p.brand }} {{ p.pattern }}</dd></div>
                <div><dt class="text-slate-500">Manufactured (DOT)</dt><dd class="font-semibold">{{ p.manufactured || '-' }} <span class="text-slate-400">({{ p.dot_code }})</span></dd></div>
                <div class="col-span-2"><dt class="text-slate-500">Warranty</dt><dd class="font-semibold">{{ p.warranty }}</dd></div>
              } @else {
                <div><dt class="text-slate-500">Brand</dt><dd class="font-semibold">{{ p.brand }}</dd></div>
                <div><dt class="text-slate-500">Origin</dt><dd class="font-semibold">{{ p.origin === 'local' ? 'Local' : 'Imported' }}</dd></div>
                <div class="col-span-2"><dt class="text-slate-500">Fits</dt>
                  <dd class="font-semibold">@if (p.universal_fit) { Universal, check the spec for your vehicle } @else { @for (f of p.fitments; track f.id) { <span class="mr-1 inline-block">{{ f.make }} {{ f.model }} {{ f.year_from }}–{{ f.year_to }}{{ $last ? '' : ',' }}</span> } }</dd></div>
              }
            </dl>
          </div>
        </div>

        @if (p.inspection; as i) {
          <section class="mt-10 rounded-xl border border-line p-5 sm:p-6">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h2 class="text-3xl sm:text-4xl">Inspection record</h2>
              <span class="tag" [class]="i.status === 'passed' ? 'bg-ok/10 text-ok' : 'bg-road/20'">{{ i.status === 'passed' ? 'Passed' : i.status }} · {{ i.inspected_by }}{{ i.inspected_at ? ', ' + date(i.inspected_at) : '' }}</span>
            </div>
            <div class="mt-5 grid gap-6 md:grid-cols-[280px_1fr]">
              <div class="rounded-lg border-2 border-road bg-road/15 p-5 text-ink">
                <p class="text-sm text-slate-600">Grade</p>
                <p class="display text-6xl font-extrabold text-ink">{{ i.grade }}</p>
                <p class="mt-1 text-xs text-slate-500">{{ i.grade_label }}</p>
                <p class="mt-4 text-sm text-slate-600">Tread depth</p>
                <p class="display text-3xl font-extrabold">{{ i.tread_depth_mm }} mm</p>
                <div class="mt-3 flex h-20 items-end gap-2" aria-label="Tread readings across the tyre">
                  @for (t of readings(i); track $index) {
                    <div class="flex flex-1 flex-col items-center gap-1">
                      <div class="w-full rounded-t bg-road" [style.height.%]="(t / 8) * 100"></div>
                      <span class="text-[11px] text-slate-400">{{ t }}</span>
                    </div>
                  }
                </div>
                <p class="mt-2 text-[11px] text-slate-400">Readings inner to outer. New tyre about 8 mm, legal minimum 1.6 mm.</p>
              </div>
              <dl class="grid content-start gap-4 text-sm sm:grid-cols-2">
                <div><dt class="text-slate-500">Physical condition</dt><dd class="font-semibold">{{ i.physical_condition }}</dd></div>
                <div><dt class="text-slate-500">Sidewall condition</dt><dd class="font-semibold">{{ i.sidewall_condition }}</dd></div>
                <div><dt class="text-slate-500">Repair history</dt><dd class="font-semibold">{{ i.repair_history || 'None known' }}</dd></div>
                <div><dt class="text-slate-500">Country of origin</dt><dd class="font-semibold">{{ i.country_of_origin }}</dd></div>
                <div class="sm:col-span-2"><dt class="text-slate-500">Inspection photographs</dt>
                  <dd class="mt-2 grid grid-cols-3 gap-2">
                    @for (ph of i.photos; track ph.id) { <img [src]="ph.image" [alt]="ph.caption || 'Inspection photo'" class="aspect-square w-full rounded object-cover" /> }
                    @if (!i.photos.length) {
                      @for (c of ['Tread', 'Sidewall', 'Inner liner']; track c) {
                        <div class="grid aspect-square place-items-center rounded bg-panel text-center text-xs text-slate-500">{{ c }}<br />photo pending</div>
                      }
                    }
                  </dd>
                </div>
              </dl>
            </div>
          </section>
        }

        @if (related().length) {
          <section class="mt-12">
            <h2 class="text-3xl sm:text-4xl">Other tyres in {{ p.size }}</h2>
            <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              @for (r of related(); track r.id) { <product-card [product]="r" /> }
            </div>
          </section>
        }
      </div>
    } @else {
      <p class="wrap py-20 text-center text-slate-500">Loading…</p>
    }
  `,
})
export class ProductPage {
  id = input.required<string>();
  private api = inject(Api);
  private cart = inject(Cart);
  private toast = inject(Toast);
  p = signal<any>(null);
  sameSize = signal<any[]>([]);
  related = computed(() => this.sameSize().filter((r) => r.id !== this.p()?.id).slice(0, 4));
  qty = 2;
  views = VIEWS;
  photoViews = PHOTO_VIEWS;
  partViews = PART_VIEWS;
  modelMode = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      this.p.set(null);
      this.api.get(`products/${id}/`).subscribe((p) => {
        this.p.set(p);
        this.qty = p.kind === 'part' || p.tyre_category === 'motorcycle' ? 1 : 2;
        if (p.kind === 'tyre') this.api.get<any[]>('products/', { kind: 'tyre', size: p.size }).subscribe((r) => this.sameSize.set(r));
        else this.sameSize.set([]);
      });
    });
  }
  readings(i: any): number[] {
    return i.tread_readings?.length ? i.tread_readings : [Number(i.tread_depth_mm)];
  }
  date(s: string) {
    return new Date(s).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  add(p: any) {
    const q = Math.max(1, Math.min(Number(this.qty) || 1, p.available));
    this.cart.add(p, q);
    this.toast.show(`Added ${q} to cart`);
  }
}
