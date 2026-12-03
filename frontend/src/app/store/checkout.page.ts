import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, apiError } from '../core/api.service';
import { Cart } from '../core/cart.service';
import { KesPipe } from '../core/format';
import { InvoiceDoc } from '../shared/invoice';

@Component({
  selector: 'checkout-page',
  imports: [FormsModule, RouterLink, KesPipe, InvoiceDoc],
  template: `
    <div class="wrap py-8">
      @if (result(); as r) {
        <div class="mx-auto max-w-3xl">
          <div class="rounded-xl bg-asphalt p-6 text-white">
            <p class="text-sm font-semibold text-road">Order confirmed</p>
            <h1 class="mt-1 text-4xl font-extrabold">{{ r.order.number }}</h1>
            <p class="mt-2 text-slate-300">
              @if (r.order.payment_status === 'paid') { Payment received. Your stock is allocated and the invoice is below. }
              @else if (r.order.payment_method === 'bank') { Pay by bank transfer using {{ r.order.number }} as the reference. We hold your items for 48 hours. }
              @else { Pay {{ r.order.total | kes }} in cash or card on {{ r.order.fulfilment === 'delivery' ? 'delivery' : 'collection' }}. Your items are reserved. }
            </p>
            @if (r.order.fitting_job_number) { <p class="mt-2 text-slate-300">Fitting booked on job card <b class="text-white">{{ r.order.fitting_job_number }}</b>, pay for fitting at the workshop.</p> }
            <p class="mt-2 text-sm text-slate-400">We've sent an SMS confirmation to {{ form.phone }}.</p>
            <a [routerLink]="['/track']" [queryParams]="{ ref: r.order.number, phone: form.phone }" class="btn-primary mt-4">Track this order</a>
          </div>
          @if (r.order.payment_method === 'bank' && r.order.payment_status !== 'paid') {
            <div class="mt-4 rounded-lg border border-line p-4 text-sm">
              <p class="font-semibold">Bank details</p>
              <p>{{ cfg()?.bank.bank }} · {{ cfg()?.bank.branch }} · Account {{ cfg()?.bank.account_number }} · {{ cfg()?.bank.account_name }}</p>
            </div>
          }
          <div class="mt-6"><doc-invoice [doc]="r.order" /></div>
        </div>
      } @else if (!cart.lines().length) {
        <div class="py-20 text-center">
          <h1 class="text-3xl font-extrabold">Your cart is empty</h1>
          <p class="mt-2 text-slate-500">Find tyres by size or vehicle, or browse spare parts.</p>
          <div class="mt-5 flex justify-center gap-2"><a routerLink="/" class="btn-dark">Shop tyres</a><a routerLink="/parts" class="btn-ghost">Spare parts</a></div>
        </div>
      } @else {
        <h1 class="text-3xl font-extrabold">Cart and checkout</h1>
        <form class="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]" (submit)="$event.preventDefault(); placeOrder()">
          <div class="grid min-w-0 content-start gap-6">
            <section class="card divide-y divide-line">
              @for (l of cart.lines(); track l.id) {
                <div class="grid grid-cols-[1fr_auto] gap-3 p-4">
                  <div class="min-w-0">
                    <p class="font-bold">{{ l.name }}</p>
                    <p class="text-[13px] text-slate-500">{{ l.detail }} · {{ l.price | kes }} each</p>
                    @if (l.qty > l.available) { <p class="text-[13px] font-semibold text-brake">Only {{ l.available }} available. Reduce the quantity.</p> }
                    @if (l.fitNote) { <p class="text-[13px] text-road-dark">{{ l.fitNote }}</p> }
                  </div>
                  <div class="flex items-start gap-2">
                    <input type="number" min="1" [max]="l.available" class="input !mt-0 !w-20" [ngModel]="l.qty" (ngModelChange)="cart.setQty(l.id, +$event)" [name]="'q' + l.id" aria-label="Quantity" />
                    <button type="button" class="btn-ghost btn-sm" (click)="cart.remove(l.id)" aria-label="Remove">✕</button>
                  </div>
                </div>
              }
            </section>

            <section>
              <h2 class="text-xl font-extrabold">1. Delivery or collection</h2>
              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                @for (o of [{ v: 'collection', l: 'Collect from a branch', d: 'Free. Add fitting if you like.' }, { v: 'delivery', l: 'Deliver to me', d: 'Nairobi same day, courier countrywide.' }]; track o.v) {
                  <label class="cursor-pointer rounded-lg border-2 p-3" [class]="form.fulfilment === o.v ? 'border-asphalt' : 'border-line'">
                    <input type="radio" name="ful" class="sr-only" [value]="o.v" [(ngModel)]="form.fulfilment" /><b>{{ o.l }}</b><br /><span class="text-[13px] text-slate-500">{{ o.d }}</span>
                  </label>
                }
              </div>
              @if (form.fulfilment === 'collection') {
                <label class="field mt-3">Branch<select class="input" name="br" [(ngModel)]="form.branch">@for (b of cfg()?.branches; track b.id) {<option [ngValue]="b.id">{{ b.name }} · {{ b.location }}</option>}</select></label>
                @if (cart.tyreCount()) {
                  <label class="mt-3 flex items-start gap-2 rounded-lg bg-panel p-3 text-sm">
                    <input type="checkbox" class="mt-0.5 h-4 w-4 accent-yellow-500" name="fit" [(ngModel)]="form.fitting" />
                    <span><b>Book fitting and balancing</b> for {{ cart.tyreCount() }} tyres ({{ fitPrice() | kes }}, paid at the workshop). We open a job card for you.</span>
                  </label>
                  @if (form.fitting) { <label class="field mt-2">Preferred time<input type="datetime-local" class="input" name="fitwhen" [(ngModel)]="form.fitWhen" /></label> }
                }
              } @else {
                <div class="mt-3 grid gap-3 sm:grid-cols-2">
                  <label class="field">Zone<select class="input" name="zone" [(ngModel)]="form.zone">@for (z of cfg()?.delivery_zones; track z.code) {<option [value]="z.code">{{ z.name }} ({{ z.fee | kes }})</option>}</select></label>
                  <label class="field">Address / landmark<input class="input" name="addr" [(ngModel)]="form.address" placeholder="Building, street, town" /></label>
                </div>
              }
            </section>

            <section>
              <h2 class="text-xl font-extrabold">2. Your details</h2>
              <div class="mt-3 grid gap-3 sm:grid-cols-3">
                <label class="field">Full name<input class="input" name="name" [(ngModel)]="form.name" required /></label>
                <label class="field">Phone<input class="input" name="phone" [(ngModel)]="form.phone" placeholder="07XX XXX XXX" required /></label>
                <label class="field">Email (optional)<input type="email" class="input" name="email" [(ngModel)]="form.email" /></label>
              </div>
            </section>

            <section>
              <h2 class="text-xl font-extrabold">3. Payment</h2>
              <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                @for (m of methods; track m.v) {
                  <label class="cursor-pointer rounded-lg border-2 p-3 text-center text-sm font-semibold" [class]="form.method === m.v ? 'border-asphalt bg-panel' : 'border-line'">
                    <input type="radio" name="pm" class="sr-only" [value]="m.v" [(ngModel)]="form.method" />{{ m.l }}
                  </label>
                }
              </div>
              <div class="mt-3 text-sm">
                @switch (form.method) {
                  @case ('mpesa') {
                    <label class="field">M-Pesa number for the payment prompt<input class="input" name="mp" [(ngModel)]="form.mpesaPhone" [placeholder]="form.phone || '07XX XXX XXX'" /></label>
                    <p class="mt-1 text-slate-500">You'll get an STK push on your phone. Enter your M-Pesa PIN to pay. @if (cfg()?.mpesa_simulated) { <span class="text-road-dark">(Test mode: payments confirm automatically.)</span> }</p>
                  }
                  @case ('card') {
                    <div class="grid gap-3 sm:grid-cols-[1fr_110px_90px]">
                      <label class="field">Card number<input class="input" name="cn" [(ngModel)]="form.card" inputmode="numeric" placeholder="4242 4242 4242 4242" /></label>
                      <label class="field">Expiry<input class="input" name="ce" [(ngModel)]="form.exp" placeholder="MM/YY" /></label>
                      <label class="field">CVC<input class="input" name="cc" [(ngModel)]="form.cvc" inputmode="numeric" /></label>
                    </div>
                    <p class="mt-1 text-slate-500">Card capture is a placeholder; connect a card gateway before going live.</p>
                  }
                  @case ('bank') { <p class="text-slate-600">We'll show our bank details after you place the order. Items are reserved for 48 hours.</p> }
                  @case ('cash') { <p class="text-slate-600">Pay cash on {{ form.fulfilment === 'delivery' ? 'delivery' : 'collection' }}. Items are reserved for you.</p> }
                }
              </div>
            </section>
          </div>

          <aside class="min-w-0">
            <div class="card sticky top-24 p-5">
              <h2 class="text-lg font-extrabold">Order summary</h2>
              <dl class="mt-3 grid gap-2 text-sm">
                <div class="flex justify-between"><dt>Items ({{ cart.count() }})</dt><dd class="tabular-nums">{{ cart.subtotal() | kes }}</dd></div>
                <div class="flex justify-between"><dt>{{ form.fulfilment === 'delivery' ? 'Delivery' : 'Collection' }}</dt><dd class="tabular-nums">{{ fee() ? (fee() | kes) : 'Free' }}</dd></div>
                @if (form.fulfilment === 'collection' && form.fitting && cart.tyreCount()) {
                  <div class="flex justify-between text-slate-500"><dt>Fitting (pay at workshop)</dt><dd class="tabular-nums">{{ fitPrice() | kes }}</dd></div>
                }
                <div class="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total to pay now</dt><dd class="display tabular-nums">{{ total() | kes }}</dd></div>
                <div class="flex justify-between text-xs text-slate-500"><dt>Includes VAT 16%</dt><dd class="tabular-nums">{{ (total() * 16) / 116 | kes }}</dd></div>
              </dl>
              @if (error()) { <p class="mt-3 text-sm font-medium text-brake">{{ error() }}</p> }
              <button class="btn-primary mt-4 w-full" [disabled]="busy() || stockProblem()">{{ busy() ? statusText() : 'Place order' }}</button>
              <p class="mt-2 text-xs text-slate-500">You'll get an invoice and order number straight away.</p>
            </div>
          </aside>
        </form>
      }
    </div>
  `,
})
export class CheckoutPage {
  cart = inject(Cart);
  private api = inject(Api);
  cfg = signal<any>(null);
  busy = signal(false);
  statusText = signal('Placing order…');
  error = signal('');
  result = signal<any>(null);
  methods = [{ v: 'mpesa', l: 'M-Pesa' }, { v: 'card', l: 'Card' }, { v: 'cash', l: 'Cash' }, { v: 'bank', l: 'Bank transfer' }];
  form: any = { fulfilment: 'collection', branch: null, zone: 'cbd', address: '', name: '', phone: '', email: '', method: 'mpesa', mpesaPhone: '', card: '', exp: '', cvc: '', fitting: false, fitWhen: '' };

  fee = () => (this.form.fulfilment === 'delivery' ? Number(this.cfg()?.delivery_zones.find((z: any) => z.code === this.form.zone)?.fee || 0) : 0);
  total = () => this.cart.subtotal() + this.fee();
  fitPrice = () => this.cart.tyreCount() * (this.cfg()?.fitting_per_tyre || 700);
  stockProblem = computed(() => this.cart.lines().some((l) => l.qty > l.available));

  constructor() {
    this.api.get('store/config/').subscribe((c) => {
      this.cfg.set(c);
      this.form.branch = c.branches[0]?.id;
    });
    // refresh availability so the stock check uses live numbers
    for (const l of this.cart.lines()) {
      this.api.get(`products/${l.id}/`).subscribe({
        next: (p) => this.cart.lines.update((ls) => ls.map((x) => (x.id === p.id ? { ...x, available: p.available, price: Number(p.price) } : x))),
        error: () => this.cart.remove(l.id),
      });
    }
  }

  placeOrder() {
    const f = this.form;
    if (!f.name || !f.phone) return this.error.set('Enter your name and phone number');
    if (f.fulfilment === 'delivery' && !f.address) return this.error.set('Enter a delivery address');
    if (f.method === 'card' && f.card.replace(/\D/g, '').length < 12) return this.error.set('Enter a valid card number');
    this.error.set('');
    this.busy.set(true);
    this.statusText.set(f.method === 'mpesa' ? 'Check your phone for the M-Pesa prompt…' : 'Placing order…');
    const body = {
      customer: { name: f.name, phone: f.phone, email: f.email },
      items: this.cart.lines().map((l) => ({ product: l.id, quantity: l.qty })),
      fulfilment: f.fulfilment,
      delivery_zone: f.zone,
      delivery_address: f.address,
      collection_warehouse: f.branch,
      payment_method: f.method,
      mpesa_phone: f.mpesaPhone || f.phone,
      card_reference: f.method === 'card' ? 'CARD-' + f.card.replace(/\D/g, '').slice(-4) : '',
      book_fitting: f.fulfilment === 'collection' && f.fitting,
      fitting_date: f.fitWhen,
    };
    this.api.post('store/checkout/', body).subscribe({
      next: (r) => {
        if (r.payment.method === 'mpesa' && r.payment.status === 'pending') this.poll(r, 0);
        else this.finish(r);
      },
      error: (e) => { this.busy.set(false); this.error.set(apiError(e)); },
    });
  }

  /** Poll the payment until the Daraja callback confirms it (up to ~60s). */
  private poll(r: any, n: number) {
    this.api.get(`store/payments/${r.payment.id}/`).subscribe((p) => {
      if (p.status === 'paid' || p.status === 'failed' || n > 20) {
        this.api.get('store/track/', { ref: r.order.number, phone: this.form.phone }).subscribe((t) => this.finish({ order: t.data, payment: p }));
      } else setTimeout(() => this.poll(r, n + 1), 3000);
    });
  }
  private finish(r: any) {
    this.busy.set(false);
    this.result.set(r);
    this.cart.clear();
    window.scrollTo({ top: 0 });
  }
}
