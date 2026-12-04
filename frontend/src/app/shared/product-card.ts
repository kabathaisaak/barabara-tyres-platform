import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cart } from '../core/cart.service';
import { KesPipe } from '../core/format';
import { Toast } from '../core/toast.service';

@Component({
  selector: 'product-card',
  imports: [RouterLink, KesPipe, FormsModule],
  template: `
    @let p = product();
    <article class="card flex h-full flex-col overflow-hidden border-2 transition hover:-translate-y-1 hover:border-asphalt hover:shadow-[0_8px_0_0_#1a66e0]">
      <a [routerLink]="['/product', p.id]" class="relative block h-44 border-b-4 border-road bg-white">
        @if (p.image) {
          <img [src]="p.image" [alt]="p.brand + ' ' + p.pattern" loading="lazy" class="h-full w-full object-contain p-2" />
        } @else {
          <span class="flex h-full flex-col items-center justify-center gap-2 bg-[repeating-linear-gradient(135deg,#f6f8fb_0_10px,#eef2f7_10px_20px)] text-slate-400">
            <svg viewBox="0 0 24 24" class="h-9 w-9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            <span class="text-xs font-bold uppercase tracking-wide">Photo coming soon</span>
          </span>
        }
        @if (p.kind === 'tyre' || p.image) { <span class="absolute bottom-2 right-2 rounded bg-flame px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">View in 3D</span> }
      </a>
      <a [routerLink]="['/product', p.id]" class="relative block bg-panel px-4 pb-3 pt-4 text-ink">
        <div class="flex items-start justify-between gap-2">
          <span class="tag border border-line bg-white text-slate-700">{{ p.tyre_category_label.split(' (')[0].split(' &')[0] }}</span>
          @if (p.inspection) {
            <span class="tag bg-road text-white">Grade {{ p.inspection.grade }}</span>
          } @else if (p.special_type) {
            <span class="tag bg-road text-white">{{ p.special_type }}</span>
          }
        </div>
        <div class="mt-3 flex items-end justify-between gap-2">
          <div class="min-w-0">
            <p class="display text-4xl text-ink">{{ p.size }}</p>
            <p class="text-xs font-semibold text-slate-500">Load/speed {{ p.load_speed }}</p>
          </div>
        </div>
      </a>
      <div class="flex flex-1 flex-col p-4">
        <h3 class="text-base font-bold leading-snug"><a [routerLink]="['/product', p.id]" class="hover:underline">{{ p.brand }} {{ p.pattern }}</a></h3>
        @if (p.inspection; as i) {
          <p class="mt-1 text-[13px] text-slate-600">Tread {{ i.tread_depth_mm }} mm · ex-{{ i.country_of_origin }} · {{ i.status === 'passed' ? 'Inspection passed' : 'Inspection ' + i.status }}</p>
          <div class="mt-2 h-1.5 rounded bg-slate-200" title="Tread depth vs 8 mm new">
            <div class="h-1.5 rounded" [class]="+i.tread_depth_mm >= 6 ? 'bg-ok' : +i.tread_depth_mm >= 4.5 ? 'bg-road-dark' : 'bg-brake'" [style.width.%]="(+i.tread_depth_mm / 8) * 100"></div>
          </div>
        } @else {
          <p class="mt-1 text-[13px] text-slate-600">Made {{ p.manufactured || '-' }} · {{ p.warranty.startsWith('Manufacturer') ? '5-year warranty' : p.warranty }}</p>
        }
        @if (p.compatible === true) {
          <p class="mt-2 text-[13px] font-semibold text-ok">Fits your vehicle</p>
        }
        <div class="mt-auto pt-4">
          <p class="display text-3xl">{{ p.price | kes }} <span class="font-sans text-xs font-normal text-slate-500">each</span></p>
          <p class="text-[13px]" [class]="p.available <= 0 ? 'text-brake' : p.available <= 4 ? 'text-flame-dark' : 'text-ok'">
            {{ p.available <= 0 ? 'Out of stock' : p.available <= 4 ? 'Only ' + p.available + ' left' : p.available + ' in stock' }}
          </p>
          <div class="mt-3 flex gap-2">
            <select class="input !mt-0 !w-20" [(ngModel)]="qty" [disabled]="p.available <= 0" aria-label="Quantity">
              @for (n of qtys(); track n) { <option [ngValue]="n">{{ n }}</option> }
            </select>
            <button class="btn-accent flex-1" (click)="add()" [disabled]="p.available <= 0">Add to cart</button>
          </div>
        </div>
      </div>
    </article>
  `,
  host: { class: 'block' },
})
export class ProductCard {
  product = input.required<any>();
  private cart = inject(Cart);
  private toast = inject(Toast);
  qty = 2;
  qtys = () => Array.from({ length: Math.max(1, Math.min(8, this.product().available)) }, (_, i) => i + 1);

  ngOnInit() {
    const p = this.product();
    this.qty = p.tyre_category === 'motorcycle' ? 1 : Math.min(p.tyre_category === 'commercial' ? 2 : 2, Math.max(1, p.available));
  }
  add() {
    this.cart.add(this.product(), this.qty);
    this.toast.show(`Added ${this.qty} x ${this.product().brand} ${this.product().size} to cart`);
  }
}
