import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe, phoneDisplay } from '../core/format';
import { Toast } from '../core/toast.service';
import { InvoiceDoc } from '../shared/invoice';
import { Modal } from '../shared/modal';

const NEXT_LABEL: Record<string, string> = { packed: 'Mark packed', dispatched: 'Dispatch', ready: 'Ready for collection', delivered: 'Mark delivered', collected: 'Mark collected' };

@Component({
  selector: 'orders-page',
  imports: [FormsModule, DatePipe, KesPipe, Modal, InvoiceDoc],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-3xl font-extrabold">Orders & quotations</h1>
      <div class="flex gap-1 rounded-lg bg-white p-1 text-sm font-semibold">
        <button class="rounded-md px-3 py-1.5" [class]="tab() === 'orders' ? 'bg-asphalt text-white' : ''" (click)="tab.set('orders')">Orders</button>
        <button class="rounded-md px-3 py-1.5" [class]="tab() === 'quotes' ? 'bg-asphalt text-white' : ''" (click)="tab.set('quotes')">Quotations</button>
      </div>
    </div>

    @if (tab() === 'orders') {
      <div class="mt-4 flex flex-wrap gap-2">
        <input class="input !mt-0 !w-60" placeholder="Order no., name or phone" [(ngModel)]="q" (keyup.enter)="load()" />
        <select class="input !mt-0 !w-48" [(ngModel)]="status" (ngModelChange)="load()"><option value="">All statuses</option>@for (s of statuses; track s[0]) {<option [value]="s[0]">{{ s[1] }}</option>}</select>
        <select class="input !mt-0 !w-40" [(ngModel)]="pay" (ngModelChange)="load()"><option value="">Any payment</option><option value="pending">Payment pending</option><option value="paid">Paid</option></select>
      </div>
      <div class="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Fulfilment</th><th>Payment</th><th>Status</th><th class="num">Total</th><th></th></tr></thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr class="hover:bg-panel">
                <td><button class="font-semibold hover:underline" (click)="open(o)">{{ o.number }}</button>@if (o.channel === 'shop') {<span class="ml-1 tag bg-panel">Shop</span>}</td>
                <td class="whitespace-nowrap">{{ o.created_at | date: 'd MMM, HH:mm' }}</td>
                <td>{{ o.customer_name }}<br /><span class="text-xs text-slate-500">{{ ph(o.customer_phone) }}</span></td>
                <td class="max-w-[220px] text-xs">{{ itemsText(o) }}</td>
                <td class="whitespace-nowrap">{{ o.fulfilment === 'delivery' ? 'Delivery' : o.collection_warehouse_name || 'Collection' }}</td>
                <td class="whitespace-nowrap">{{ o.payment_method_label }}<br /><span class="tag" [class]="o.payment_status === 'paid' ? 'bg-ok/10 text-ok' : 'bg-road/20'">{{ o.payment_status }}</span></td>
                <td class="whitespace-nowrap">{{ o.status_label }}<br /><span class="text-xs text-slate-500">Stock {{ o.stock_state }}</span></td>
                <td class="num font-semibold">{{ o.total | kes }}</td>
                <td class="whitespace-nowrap">
                  @if (o.next_status) { <button class="btn-dark btn-sm" (click)="advance(o)">{{ nextLabel(o.next_status) }}</button> }
                </td>
              </tr>
            } @empty { <tr><td colspan="9" class="py-8 text-center text-slate-500">No orders.</td></tr> }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Quote</th><th>Date</th><th>Customer</th><th>Vehicle</th><th>Request</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead>
          <tbody>
            @for (q of quotes(); track q.id) {
              <tr>
                <td class="font-semibold">{{ q.number }}</td>
                <td class="whitespace-nowrap">{{ q.created_at | date: 'd MMM' }}</td>
                <td>{{ q.customer_name }}<br /><span class="text-xs text-slate-500">{{ ph(q.customer_phone) }}</span></td>
                <td>{{ q.vehicle }}</td>
                <td class="max-w-[260px]">{{ q.request }}</td>
                <td>{{ q.status_label }}</td>
                <td class="num">{{ q.amount ? (q.amount | kes) : '-' }}</td>
                <td class="whitespace-nowrap">
                  @if (q.status === 'pending' || q.status === 'quoted') { <button class="btn-dark btn-sm" (click)="quoteEdit.set(q); qAmount = q.amount || ''; qMsg = q.response">Price it</button> }
                  @if (q.status === 'accepted') { <button class="btn-primary btn-sm" (click)="convert(q)">Convert to order</button> }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (sel(); as o) {
      <ui-modal [title]="'Order ' + o.number" [wide]="true" (close)="sel.set(null)">
        <div class="grid gap-6 lg:grid-cols-[1fr_300px]">
          <doc-invoice [doc]="o" />
          <div>
            <h3 class="font-bold">Timeline</h3>
            <ul class="mt-2 text-sm">@for (e of o.events; track $index) {<li class="border-b border-line py-1.5"><span class="text-slate-500">{{ e.created_at | date: 'd MMM HH:mm' }}</span> · {{ e.status }}{{ e.note ? ': ' + e.note : '' }}</li>}</ul>
            @if (o.fulfilment === 'delivery') { <p class="mt-3 text-sm"><b>Deliver to:</b> {{ o.delivery_address }} ({{ o.delivery_zone }})</p> }
            @if (o.fitting_job_number) { <p class="mt-2 text-sm"><b>Fitting job:</b> {{ o.fitting_job_number }}</p> }
            <div class="mt-4 grid gap-2">
              @if (o.next_status) { <button class="btn-dark" (click)="advance(o)">{{ nextLabel(o.next_status) }}</button> }
              @if (o.payment_status !== 'paid' && o.status !== 'cancelled') {
                <input class="input" placeholder="Payment reference (bank/M-Pesa)" [(ngModel)]="payRef" />
                <button class="btn-primary" (click)="confirmPay(o)">Confirm payment received</button>
              }
              @if (!['delivered', 'collected', 'cancelled'].includes(o.status)) { <button class="btn-danger" (click)="cancel(o)">Cancel order and release stock</button> }
            </div>
          </div>
        </div>
      </ui-modal>
    }

    @if (quoteEdit(); as q) {
      <ui-modal [title]="'Price ' + q.number" (close)="quoteEdit.set(null)">
        <p class="rounded-lg bg-panel p-3 text-sm">{{ q.request }}<br /><span class="text-slate-500">{{ q.vehicle }} · {{ q.customer_name }}</span></p>
        <label class="field mt-3">Price (KES, VAT incl.)<input type="number" class="input" [(ngModel)]="qAmount" /></label>
        <label class="field mt-3">Message to customer<textarea class="input" rows="3" [(ngModel)]="qMsg" placeholder="Availability, brand, lead time"></textarea></label>
        <button class="btn-primary mt-4" (click)="respond(q)" [disabled]="!qAmount">Send quotation by SMS</button>
      </ui-modal>
    }
  `,
})
export class OrdersPage {
  private api = inject(Api);
  private toast = inject(Toast);
  tab = signal<'orders' | 'quotes'>('orders');
  orders = signal<any[]>([]);
  quotes = signal<any[]>([]);
  sel = signal<any>(null);
  quoteEdit = signal<any>(null);
  statuses = [['confirmed', 'Confirmed'], ['packed', 'Packed'], ['dispatched', 'Dispatched'], ['ready', 'Ready for collection'], ['delivered', 'Delivered'], ['collected', 'Collected'], ['cancelled', 'Cancelled']];
  q = ''; status = ''; pay = ''; payRef = ''; qAmount: any = ''; qMsg = '';
  ph = phoneDisplay;

  constructor() {
    this.load();
    this.loadQuotes();
  }
  load() {
    this.api.get<any[]>('admin/orders/', { search: this.q, status: this.status, payment_status: this.pay }).subscribe((o) => this.orders.set(o));
  }
  loadQuotes() {
    this.api.get<any[]>('admin/quotations/').subscribe((q) => this.quotes.set(q));
  }
  itemsText(o: any) {
    return o.items.map((i: any) => `${i.quantity} x ${i.description}`).join(', ');
  }
  nextLabel(s: string) {
    return NEXT_LABEL[s] || s;
  }
  open(o: any) {
    this.payRef = '';
    this.sel.set(o);
  }
  private replace(o: any) {
    this.orders.update((os) => os.map((x) => (x.id === o.id ? o : x)));
    if (this.sel()) this.sel.set(o);
  }
  advance(o: any) {
    this.api.post(`admin/orders/${o.id}/advance/`).subscribe({ next: (r) => { this.replace(r); this.toast.show(`${r.number}: ${r.status_label}. Customer notified by SMS.`); }, error: (e) => this.toast.show(apiError(e), 'err') });
  }
  confirmPay(o: any) {
    this.api.post(`admin/orders/${o.id}/confirm-payment/`, { reference: this.payRef }).subscribe({ next: (r) => { this.replace(r); this.toast.show('Payment confirmed, stock deducted'); }, error: (e) => this.toast.show(apiError(e), 'err') });
  }
  cancel(o: any) {
    this.api.post(`admin/orders/${o.id}/cancel/`, { reason: 'Cancelled by staff' }).subscribe({ next: (r) => { this.replace(r); this.toast.show('Order cancelled, stock released'); }, error: (e) => this.toast.show(apiError(e), 'err') });
  }
  respond(q: any) {
    this.api.post(`admin/quotations/${q.id}/respond/`, { amount: this.qAmount, response: this.qMsg }).subscribe(() => { this.quoteEdit.set(null); this.loadQuotes(); this.toast.show('Quotation sent'); });
  }
  convert(q: any) {
    this.api.post(`admin/quotations/${q.id}/convert/`, { payment_method: 'mpesa' }).subscribe({ next: (o) => { this.loadQuotes(); this.load(); this.toast.show(`Created ${o.number}`); }, error: (e) => this.toast.show(apiError(e), 'err') });
  }
}
