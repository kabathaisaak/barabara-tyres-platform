import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe } from '../core/format';
import { InvoiceDoc } from '../shared/invoice';

const STATUS_LABEL: Record<string, string> = { confirmed: 'Confirmed', paid: 'Paid', packed: 'Packed', dispatched: 'Dispatched', ready: 'Ready for collection', delivered: 'Delivered', collected: 'Collected', cancelled: 'Cancelled' };

@Component({
  selector: 'track-page',
  imports: [FormsModule, DatePipe, KesPipe, InvoiceDoc],
  template: `
    <div class="wrap py-8">
      <h1 class="text-3xl font-extrabold">Track an order, job card or quotation</h1>
      <form class="mt-4 grid max-w-2xl gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" (submit)="$event.preventDefault(); lookup()">
        <label class="field">Number<input class="input uppercase" name="ref" [(ngModel)]="refIn" placeholder="ORD-01001, JC-00501 or QT-01001" /></label>
        <label class="field">Phone used<input class="input" name="phone" [(ngModel)]="phoneIn" placeholder="07XX XXX XXX" /></label>
        <button class="btn-dark">Track</button>
      </form>
      @if (error()) { <p class="mt-3 font-medium text-brake">{{ error() }}</p> }

      @if (res(); as r) {
        @let d = r.data;
        <div class="mt-8 grid gap-8 lg:grid-cols-[1fr_1fr]">
          <div class="min-w-0">
            @switch (r.type) {
              @case ('order') {
                <p class="text-sm font-semibold text-slate-500">Order · {{ d.fulfilment === 'delivery' ? 'Delivery' : 'Collect from ' + d.collection_warehouse_name }}</p>
                <h2 class="display text-3xl font-extrabold">{{ d.number }} <span class="text-lg text-slate-500">{{ d.status_label }}</span></h2>
                <ol class="mt-6 grid gap-0">
                  @for (s of d.flow; track s; let i = $index) {
                    @let ev = eventFor(d, s);
                    <li class="relative flex gap-4 pb-6">
                      <span class="z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold" [class]="ev ? 'border-asphalt bg-road' : 'border-line bg-white text-slate-400'">{{ i + 1 }}</span>
                      @if (!$last) { <span class="absolute left-[15px] top-8 h-full w-0.5" [class]="ev ? 'bg-asphalt' : 'bg-line'"></span> }
                      <div><p class="font-semibold">{{ label(s) }}</p><p class="text-sm text-slate-500">{{ ev ? (ev.created_at | date: 'EEE d MMM, HH:mm') : 'Pending' }}</p></div>
                    </li>
                  }
                </ol>
                @if (d.payment_status !== 'paid') { <p class="rounded-lg bg-road/15 p-3 text-sm">Payment pending: {{ d.payment_method_label }}, {{ d.total | kes }}.</p> }
              }
              @case ('job') {
                <p class="text-sm font-semibold text-slate-500">Job card · {{ d.source_label }}{{ d.vehicle_label ? ' · ' + d.vehicle_label : '' }}</p>
                <h2 class="display text-3xl font-extrabold">{{ d.number }}</h2>
                <p class="mt-1 font-semibold" [class]="d.status === 'rejected' ? 'text-brake' : ''">{{ d.status === 'closed' ? 'Completed and released' : d.status === 'rejected' ? 'Estimate declined' : 'Now: ' + d.current_step }}</p>
                <ol class="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                  @for (s of d.steps; track s; let i = $index) {
                    <li class="text-center text-[11px] leading-tight">
                      <span class="mx-auto mb-1 block h-2 rounded" [class]="i < d.steps_done ? 'bg-asphalt' : i === d.steps_done && d.status === 'open' ? 'bg-road' : 'bg-line'"></span>{{ s }}
                    </li>
                  }
                </ol>
                @if (d.steps_done === 3 && d.status === 'open') {
                  <div class="mt-6 rounded-xl border-2 border-road p-5">
                    <p class="font-semibold">Your estimate is ready</p>
                    <p class="display mt-1 text-3xl font-extrabold">{{ d.total | kes }}</p>
                    @if (d.inspection_notes) { <p class="mt-2 text-sm text-slate-600">Technician's findings: {{ d.inspection_notes }}</p> }
                    <ul class="mt-3 text-sm">
                      @for (s of d.services; track s.id) { <li>{{ s.quantity }} x {{ s.name }} · {{ s.line_total | kes }}</li> }
                      @for (p of d.parts; track p.id) { <li>{{ p.quantity }} x {{ p.name }} · {{ p.line_total | kes }}</li> }
                    </ul>
                    <div class="mt-4 flex gap-2"><button class="btn-primary" (click)="decideJob(true)">Approve work</button><button class="btn-danger" (click)="decideJob(false)">Decline</button></div>
                  </div>
                }
                @if (d.events?.length) {
                  <h3 class="mt-6 font-bold">History</h3>
                  <ul class="mt-2 text-sm">
                    @for (e of d.events; track $index) { <li class="border-b border-line py-1.5"><span class="text-slate-500">{{ e.created_at | date: 'd MMM HH:mm' }}</span> · {{ e.step }}{{ e.note ? ': ' + e.note : '' }}</li> }
                  </ul>
                }
              }
              @case ('quote') {
                <p class="text-sm font-semibold text-slate-500">Quotation · {{ d.vehicle }}</p>
                <h2 class="display text-3xl font-extrabold">{{ d.number }} <span class="text-lg text-slate-500">{{ d.status_label }}</span></h2>
                <p class="mt-3 rounded-lg bg-panel p-3 text-sm">{{ d.request }}</p>
                @if (d.amount) {
                  <p class="display mt-4 text-3xl font-extrabold">{{ d.amount | kes }}</p>
                  @if (d.response) { <p class="text-sm text-slate-600">{{ d.response }}</p> }
                  @if (d.valid_until) { <p class="text-xs text-slate-500">Valid until {{ d.valid_until | date: 'd MMM y' }}</p> }
                  @if (d.status === 'quoted') {
                    <div class="mt-4 flex gap-2"><button class="btn-primary" (click)="decideQuote(true)">Accept quotation</button><button class="btn-danger" (click)="decideQuote(false)">Decline</button></div>
                  }
                } @else { <p class="mt-3 text-slate-600">We're pricing this now and will SMS you.</p> }
              }
            }
          </div>

          <div class="min-w-0">
            @if (r.type !== 'quote') {
              <doc-invoice [doc]="d" [kind]="r.type" />
              @if (canRate(r)) {
                <form class="mt-4 rounded-lg border border-line p-4" (submit)="$event.preventDefault(); rate()">
                  <p class="font-semibold">How did we do?</p>
                  <div class="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
                    @for (n of [1, 2, 3, 4, 5]; track n) {
                      <button type="button" class="h-10 w-10 rounded-md border text-lg" [class]="stars >= n ? 'border-road bg-road' : 'border-line'" (click)="stars = n" [attr.aria-label]="n + ' stars'">★</button>
                    }
                  </div>
                  <textarea class="input mt-2" rows="2" name="c" [(ngModel)]="comment" placeholder="Optional comment"></textarea>
                  <button class="btn-dark mt-2" [disabled]="!stars">Send feedback</button>
                </form>
              } @else if (rated()) { <p class="mt-4 text-sm text-ok">Thanks for your feedback.</p> }
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class TrackPage {
  ref = input<string>('');
  phone = input<string>('');
  private api = inject(Api);
  res = signal<any>(null);
  error = signal('');
  rated = signal(false);
  refIn = '';
  phoneIn = '';
  stars = 0;
  comment = '';

  ngOnInit() {
    this.refIn = this.ref() || '';
    this.phoneIn = this.phone() || '';
    if (this.refIn && this.phoneIn) this.lookup();
  }
  lookup() {
    this.error.set('');
    this.api.get('store/track/', { ref: this.refIn.trim(), phone: this.phoneIn }).subscribe({
      next: (r) => { this.res.set(r); this.rated.set(!!r.feedback_given); },
      error: (e) => { this.res.set(null); this.error.set(apiError(e)); },
    });
  }
  label(s: string) {
    return STATUS_LABEL[s] || s;
  }
  eventFor(d: any, s: string) {
    return d.events.find((e: any) => e.status === s);
  }
  canRate(r: any) {
    if (this.rated()) return false;
    return r.type === 'order' ? ['delivered', 'collected'].includes(r.data.status) : r.data.status === 'closed';
  }
  decideJob(approved: boolean) {
    this.api.post(`store/jobs/${this.res().data.number}/decision/`, { phone: this.phoneIn, approved }).subscribe({
      next: () => this.lookup(),
      error: (e) => this.error.set(apiError(e)),
    });
  }
  decideQuote(approved: boolean) {
    this.api.post(`store/quotes/${this.res().data.number}/decision/`, { phone: this.phoneIn, approved }).subscribe({
      next: () => this.lookup(),
      error: (e) => this.error.set(apiError(e)),
    });
  }
  rate() {
    this.api.post('store/feedback/', { ref: this.res().data.number, phone: this.phoneIn, rating: this.stars, comment: this.comment }).subscribe(() => this.rated.set(true));
  }
}
