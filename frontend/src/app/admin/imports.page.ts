import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe } from '../core/format';
import { Toast } from '../core/toast.service';
import { Modal } from '../shared/modal';

const STAGES = ['Supplier', 'Purchase order', 'Documents', 'Shipping & customs', 'Goods received', 'In warehouse'];
const ACTION = ['', 'Send PO, start documents', 'Documents complete, ship', 'Receive goods', 'Post to warehouse & update prices'];

@Component({
  selector: 'imports-page',
  imports: [FormsModule, DatePipe, DecimalPipe, KesPipe, Modal],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-3xl font-extrabold">Import management</h1>
      <div class="flex gap-1 rounded-lg bg-white p-1 text-sm font-semibold">
        <button class="rounded-md px-3 py-1.5" [class]="tab() === 'po' ? 'bg-asphalt text-white' : ''" (click)="tab.set('po')">Purchase orders</button>
        <button class="rounded-md px-3 py-1.5" [class]="tab() === 'sup' ? 'bg-asphalt text-white' : ''" (click)="tab.set('sup')">Suppliers</button>
      </div>
      <button class="btn-primary btn-sm" (click)="tab() === 'po' ? newPo() : newSupplier()">{{ tab() === 'po' ? 'New purchase order' : 'Register supplier' }}</button>
    </div>

    @if (tab() === 'po') {
      <div class="mt-4 grid gap-3">
        @for (p of pos(); track p.id) {
          <button class="rounded-lg border border-line bg-white p-4 text-left hover:border-asphalt" (click)="openPo(p)">
            <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <b class="display text-lg">{{ p.number }}</b><span>{{ p.supplier_name }} · {{ p.supplier_country }}</span>
              <span class="ml-auto text-sm text-slate-500">{{ p.currency }} {{ p.fob_fx | number: '1.0-2' }} FOB · {{ p.lines.length }} lines</span>
            </div>
            <ol class="mt-3 grid grid-cols-6 gap-1">
              @for (s of stages; track s; let i = $index) {
                <li class="text-[11px] leading-tight"><span class="mb-1 block h-1.5 rounded" [class]="i < p.stage ? 'bg-asphalt' : i === p.stage ? 'bg-road' : 'bg-line'"></span><span class="hidden sm:inline">{{ s }}</span></li>
              }
            </ol>
            <p class="mt-2 text-sm text-slate-600">{{ p.stage_label }} · {{ p.shipping_status_label }}{{ p.eta ? ' · ETA ' + (p.eta | date: 'd MMM y') : '' }}{{ p.vessel ? ' · ' + p.vessel : '' }}</p>
          </button>
        }
      </div>
    } @else {
      <div class="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Supplier</th><th>Country</th><th>Currency</th><th>Supplies</th><th>Contact</th><th class="num">Lead time</th><th class="num">Open POs</th></tr></thead>
          <tbody>@for (s of suppliers(); track s.id) {
            <tr><td><b>{{ s.name }}</b>@if (s.is_manufacturer) {<span class="tag ml-1 bg-panel">Manufacturer</span>}</td><td>{{ s.country }}</td><td>{{ s.currency }}</td><td>{{ s.supplies }}</td><td>{{ s.contact_person }}<br /><span class="text-xs text-slate-500">{{ s.email || s.phone }}</span></td><td class="num">{{ s.lead_time_days }} days</td><td class="num">{{ s.open_orders }}</td></tr>
          }</tbody>
        </table>
      </div>
    }

    @if (po(); as p) {
      <ui-modal [title]="p.number + ' · ' + p.supplier_name" [wide]="true" (close)="po.set(null)">
        <ol class="grid grid-cols-3 gap-2 sm:grid-cols-6">
          @for (s of stages; track s; let i = $index) {
            <li class="text-xs"><span class="mb-1 block h-2 rounded" [class]="i < p.stage ? 'bg-asphalt' : i === p.stage ? 'bg-road' : 'bg-line'"></span>{{ s }}</li>
          }
        </ol>

        <div class="mt-5 grid gap-6 lg:grid-cols-2">
          <section class="min-w-0">
            <h3 class="font-bold">Order lines ({{ p.currency }} at {{ p.exchange_rate }} KES)</h3>
            <div class="mt-2 overflow-x-auto"><table class="tbl">
              <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Unit {{ p.currency }}</th>@if (p.stage >= 3) {<th class="num">Received</th><th class="num">Damaged</th>}</tr></thead>
              <tbody>@for (l of p.lines; track l.id) {
                <tr><td>{{ l.sku }} {{ l.name }}</td>
                  <td class="num">@if (p.stage === 1) {<input type="number" class="input !mt-0 !w-20 !py-1" [(ngModel)]="l.quantity" />} @else { {{ l.quantity }} }</td>
                  <td class="num">@if (p.stage === 1) {<input type="number" class="input !mt-0 !w-24 !py-1" [(ngModel)]="l.unit_price_fx" />} @else { {{ l.unit_price_fx }} }</td>
                  @if (p.stage >= 3) {
                    <td class="num">@if (p.stage === 4) {<input type="number" class="input !mt-0 !w-20 !py-1" [(ngModel)]="l.received_qty" />} @else { {{ l.received_qty ?? '-' }} }</td>
                    <td class="num">@if (p.stage === 4) {<input type="number" class="input !mt-0 !w-16 !py-1" [(ngModel)]="l.damaged_qty" />} @else { {{ l.damaged_qty }} }</td>
                  }
                </tr>
              }</tbody>
            </table></div>
            @if (p.stage === 4) { <p class="mt-1 text-xs text-slate-500">Count and inspect every carton. Damaged units are excluded from stock and carry no landed cost.</p> }

            @if (p.stage >= 2) {
              <h3 class="mt-5 font-bold">Import documents</h3>
              <ul class="mt-2 grid gap-1 text-sm">
                @for (d of p.documents; track d.id) {
                  <li class="flex items-center gap-2"><input type="checkbox" class="h-4 w-4" [checked]="d.received" (change)="toggleDoc(p, d)" [disabled]="p.stage >= 5" /> {{ d.kind_label }} <span class="text-xs text-slate-500">{{ d.reference }}</span>@if (d.file) {<a [href]="d.file" class="text-xs underline">file</a>}</li>
                }
              </ul>
            }

            <h3 class="mt-5 font-bold">Shipping & customs</h3>
            <div class="mt-2 grid grid-cols-2 gap-2">
              <label class="field">Mode<select class="input" [(ngModel)]="p.shipping_mode"><option value="sea">Sea</option><option value="air">Air</option><option value="road">Road</option></select></label>
              <label class="field">Status<select class="input" [(ngModel)]="p.shipping_status">@for (s of shipStatuses; track s[0]) {<option [value]="s[0]">{{ s[1] }}</option>}</select></label>
              <label class="field">Vessel / flight<input class="input" [(ngModel)]="p.vessel" /></label>
              <label class="field">Container / AWB<input class="input" [(ngModel)]="p.container_number" /></label>
              <label class="field">ETA<input type="date" class="input" [(ngModel)]="p.eta" /></label>
              <label class="field">Customs entry no.<input class="input" [(ngModel)]="p.customs_entry" /></label>
            </div>
          </section>

          <section class="min-w-0">
            <h3 class="font-bold">Costs (KES) and rates</h3>
            <div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label class="field">Exchange rate<input type="number" step="0.01" class="input" [(ngModel)]="p.exchange_rate" /></label>
              <label class="field">Freight<input type="number" class="input" [(ngModel)]="p.freight_kes" /></label>
              <label class="field">Insurance<input type="number" class="input" [(ngModel)]="p.insurance_kes" /></label>
              <label class="field">Port charges<input type="number" class="input" [(ngModel)]="p.port_charges_kes" /></label>
              <label class="field">Clearing agent<input type="number" class="input" [(ngModel)]="p.clearing_kes" /></label>
              <label class="field">Transport<input type="number" class="input" [(ngModel)]="p.transport_kes" /></label>
              <label class="field">Import duty %<input type="number" class="input" [(ngModel)]="p.duty_rate" /></label>
              <label class="field">IDF %<input type="number" step="0.1" class="input" [(ngModel)]="p.idf_rate" /></label>
              <label class="field">RDL %<input type="number" step="0.1" class="input" [(ngModel)]="p.rdl_rate" /></label>
              <label class="field">Markup %<input type="number" class="input" [(ngModel)]="p.markup_pct" /></label>
              <label class="field col-span-2">Receiving warehouse<select class="input" [(ngModel)]="p.warehouse">@for (w of warehouses(); track w.id) {<option [ngValue]="w.id">{{ w.name }}</option>}</select></label>
            </div>
            <button class="btn-ghost btn-sm mt-3" (click)="save(p)">Save & recalculate</button>

            @if (lc(); as c) {
              <h3 class="mt-5 font-bold">Landed cost</h3>
              <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt>FOB value</dt><dd class="num">{{ c.fob | kes }}</dd>
                <dt>+ Freight & insurance = CIF</dt><dd class="num">{{ c.cif | kes }}</dd>
                <dt>Import duty ({{ p.duty_rate }}%)</dt><dd class="num">{{ c.duty | kes }}</dd>
                <dt>IDF {{ p.idf_rate }}% + RDL {{ p.rdl_rate }}%</dt><dd class="num">{{ +c.idf + +c.rdl | kes }}</dd>
                <dt>Port, clearing, transport</dt><dd class="num">{{ c.local_charges | kes }}</dd>
                <dt class="font-bold">Total landed cost</dt><dd class="num display font-extrabold">{{ c.landed | kes }}</dd>
                <dt class="text-slate-500">Import VAT (recoverable)</dt><dd class="num text-slate-500">{{ c.vat_recoverable | kes }}</dd>
              </dl>
              <div class="mt-3 overflow-x-auto"><table class="tbl">
                <thead><tr><th>Product</th><th class="num">Units</th><th class="num">Landed/unit</th><th class="num">Now</th><th class="num">Suggested</th></tr></thead>
                <tbody>@for (l of c.lines; track l.line) {
                  <tr><td>{{ l.sku }}</td><td class="num">{{ l.sellable_units }}</td><td class="num">{{ l.unit_landed | kes }}</td><td class="num">{{ l.current_price | kes }}</td><td class="num font-semibold" [class]="+l.suggested_price > +l.current_price ? 'text-brake' : 'text-ok'">{{ l.suggested_price | kes }}</td></tr>
                }</tbody>
              </table></div>
              <p class="mt-1 text-xs text-slate-500">Suggested price = landed cost × (1 + markup) + 16% VAT, rounded to KES 50. Costs are allocated by FOB value.</p>
            }

            @if (p.stage < 5) {
              @if (p.stage === 4) { <label class="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" [(ngModel)]="updatePrices" /> Update selling prices to suggested</label> }
              <button class="btn-primary mt-3 w-full" (click)="advance(p)">{{ action[p.stage] }}</button>
            } @else { <p class="mt-4 rounded-lg bg-ok/10 p-3 text-sm text-ok">Posted to inventory {{ p.posted_at | date: 'd MMM y' }}. Costs updated by weighted average.</p> }
          </section>
        </div>
      </ui-modal>
    }

    @if (draft(); as d) {
      <ui-modal title="New purchase order" [wide]="true" (close)="draft.set(null)">
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="field">Supplier<select class="input" [(ngModel)]="d.supplier" (ngModelChange)="pickSupplier(d)">@for (s of suppliers(); track s.id) {<option [ngValue]="s.id">{{ s.name }}</option>}</select></label>
          <label class="field">Currency<select class="input" [(ngModel)]="d.currency"><option>USD</option><option>JPY</option><option>AED</option><option>EUR</option><option>CNY</option></select></label>
          <label class="field">KES per 1 {{ d.currency }}<input type="number" step="0.01" class="input" [(ngModel)]="d.exchange_rate" /></label>
        </div>
        <p class="field mt-4">Products</p>
        @for (l of d.lines; track $index) {
          <div class="mt-1 grid grid-cols-[1fr_90px_110px] gap-2">
            <select class="input !mt-0" [(ngModel)]="l.product"><option [ngValue]="null">Choose product</option>@for (x of products(); track x.id) {<option [ngValue]="x.id">{{ x.sku }} {{ x.display_name }}</option>}</select>
            <input type="number" class="input !mt-0" placeholder="Qty" [(ngModel)]="l.quantity" />
            <input type="number" class="input !mt-0" [placeholder]="'Unit ' + d.currency" [(ngModel)]="l.unit_price_fx" />
          </div>
        }
        <button class="mt-2 text-sm underline" (click)="d.lines.push({ product: null, quantity: null, unit_price_fx: null })">+ add line</button>
        <div><button class="btn-primary mt-4" (click)="createPo(d)">Create purchase order</button></div>
      </ui-modal>
    }

    @if (supDraft(); as s) {
      <ui-modal title="Register supplier" (close)="supDraft.set(null)">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="field sm:col-span-2">Name<input class="input" [(ngModel)]="s.name" /></label>
          <label class="field">Country<input class="input" [(ngModel)]="s.country" /></label>
          <label class="field">Currency<input class="input uppercase" maxlength="3" [(ngModel)]="s.currency" /></label>
          <label class="field">Contact person<input class="input" [(ngModel)]="s.contact_person" /></label>
          <label class="field">Email<input class="input" [(ngModel)]="s.email" /></label>
          <label class="field">Phone<input class="input" [(ngModel)]="s.phone" /></label>
          <label class="field">Lead time (days)<input type="number" class="input" [(ngModel)]="s.lead_time_days" /></label>
          <label class="field sm:col-span-2">Supplies<input class="input" [(ngModel)]="s.supplies" /></label>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" [(ngModel)]="s.is_manufacturer" /> Manufacturer</label>
        </div>
        <button class="btn-primary mt-4" (click)="saveSupplier(s)">Save supplier</button>
      </ui-modal>
    }
  `,
})
export class ImportsPage {
  private api = inject(Api);
  private toast = inject(Toast);
  stages = STAGES;
  action = ACTION;
  shipStatuses = [['awaiting', 'Awaiting dispatch'], ['at_sea', 'At sea / in transit'], ['arrived', 'Arrived at port'], ['customs', 'Customs clearance'], ['released', 'Released by customs'], ['delivered', 'Delivered to warehouse']];
  tab = signal<'po' | 'sup'>('po');
  pos = signal<any[]>([]);
  suppliers = signal<any[]>([]);
  warehouses = signal<any[]>([]);
  products = signal<any[]>([]);
  po = signal<any>(null);
  lc = signal<any>(null);
  draft = signal<any>(null);
  supDraft = signal<any>(null);
  updatePrices = true;
  fx: Record<string, number> = { USD: 129.3, JPY: 0.86, AED: 35.2, EUR: 140.5, CNY: 17.9 };

  constructor() {
    this.load();
    this.api.get<any[]>('admin/suppliers/').subscribe((s) => this.suppliers.set(s));
    this.api.get<any[]>('warehouses/').subscribe((w) => this.warehouses.set(w));
    this.api.get<any[]>('admin/products/').subscribe((p) => this.products.set(p));
  }
  load() {
    this.api.get<any[]>('admin/purchase-orders/').subscribe((p) => this.pos.set(p));
  }
  openPo(p: any) {
    this.po.set(structuredClone(p));
    this.lc.set(null);
    this.api.get(`admin/purchase-orders/${p.id}/landed-cost/`).subscribe((c) => this.lc.set(c));
  }
  private body(p: any) {
    const keys = ['exchange_rate', 'shipping_mode', 'shipping_status', 'vessel', 'container_number', 'eta', 'customs_entry', 'freight_kes', 'insurance_kes', 'port_charges_kes', 'clearing_kes', 'transport_kes', 'duty_rate', 'idf_rate', 'rdl_rate', 'markup_pct', 'warehouse'];
    const b: any = {};
    for (const k of keys) b[k] = p[k] === '' ? null : p[k];
    b.lines = p.lines.map((l: any) => ({ id: l.id, product: l.product, quantity: l.quantity, unit_price_fx: l.unit_price_fx, received_qty: l.received_qty, damaged_qty: l.damaged_qty || 0 }));
    return b;
  }
  save(p: any, then?: () => void) {
    this.api.patch(`admin/purchase-orders/${p.id}/`, this.body(p)).subscribe({
      next: (r) => {
        this.pos.update((ps) => ps.map((x) => (x.id === r.id ? r : x)));
        if (then) return then();
        this.openPo(r);
        this.toast.show('Saved');
      },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  advance(p: any) {
    this.save(p, () =>
      this.api.post(`admin/purchase-orders/${p.id}/advance/`, { update_prices: this.updatePrices }).subscribe({
        next: (r) => { this.pos.update((ps) => ps.map((x) => (x.id === r.id ? r : x))); this.openPo(r); this.toast.show(`${r.number}: ${r.stage_label}`); },
        error: (e) => { this.openPo(p); this.toast.show(apiError(e), 'err'); },
      }),
    );
  }
  toggleDoc(p: any, d: any) {
    this.api.post(`admin/purchase-orders/${p.id}/documents/`, { kind: d.kind, received: !d.received }).subscribe((r) => (d.received = r.received));
  }
  newPo() {
    const s = this.suppliers()[0];
    this.draft.set({ supplier: s?.id, currency: s?.currency || 'USD', exchange_rate: this.fx[s?.currency || 'USD'], lines: [{ product: null, quantity: null, unit_price_fx: null }] });
  }
  pickSupplier(d: any) {
    const s = this.suppliers().find((x) => x.id === d.supplier);
    if (s) { d.currency = s.currency; d.exchange_rate = this.fx[s.currency] || d.exchange_rate; }
  }
  createPo(d: any) {
    const lines = d.lines.filter((l: any) => l.product && l.quantity && l.unit_price_fx);
    if (!lines.length) return this.toast.show('Add at least one complete line', 'err');
    this.api.post('admin/purchase-orders/', { supplier: d.supplier, currency: d.currency, exchange_rate: d.exchange_rate, warehouse: this.warehouses()[1]?.id, lines }).subscribe({
      next: (r) => { this.draft.set(null); this.pos.update((ps) => [r, ...ps]); this.openPo(r); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  newSupplier() {
    this.supDraft.set({ name: '', country: '', currency: 'USD', contact_person: '', email: '', phone: '', lead_time_days: 30, supplies: '', is_manufacturer: false });
  }
  saveSupplier(s: any) {
    this.api.post('admin/suppliers/', s).subscribe({
      next: (r) => { this.supDraft.set(null); this.suppliers.update((x) => [...x, r]); this.toast.show('Supplier registered'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
}
