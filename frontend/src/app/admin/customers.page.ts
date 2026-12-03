import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe, phoneDisplay } from '../core/format';
import { Toast } from '../core/toast.service';
import { Modal } from '../shared/modal';

@Component({
  selector: 'customers-page',
  imports: [FormsModule, DatePipe, KesPipe, Modal],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-3xl font-extrabold">Customers</h1>
      <input class="input !mt-0 !w-64" placeholder="Name, phone or registration" [(ngModel)]="q" (keyup.enter)="load()" />
      <select class="input !mt-0 !w-36" [(ngModel)]="kind" (ngModelChange)="load()"><option value="">All</option><option value="retail">Retail</option><option value="fleet">Fleet</option></select>
    </div>
    <div class="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
      <table class="tbl">
        <thead><tr><th>Customer</th><th>Phone</th><th>Type</th><th>Vehicles</th><th class="num">Orders</th><th class="num">Jobs</th><th class="num">Total spend</th><th>Last visit</th></tr></thead>
        <tbody>
          @for (c of customers(); track c.id) {
            <tr class="cursor-pointer hover:bg-panel" (click)="open(c)">
              <td class="font-semibold">{{ c.name }}</td><td class="whitespace-nowrap">{{ ph(c.phone) }}</td><td>{{ c.kind === 'fleet' ? 'Fleet' : 'Retail' }}</td>
              <td class="text-xs">@for (v of c.vehicles; track v.id) {<span class="mr-1 inline-block rounded bg-road/30 px-1.5 font-mono">{{ v.registration }}</span>}</td>
              <td class="num">{{ c.order_count }}</td><td class="num">{{ c.job_count }}</td><td class="num font-semibold">{{ c.total_spend | kes }}</td>
              <td class="whitespace-nowrap">{{ c.last_visit ? (c.last_visit | date: 'd MMM y') : '-' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (sel(); as c) {
      <ui-modal [title]="c.name" [wide]="true" (close)="sel.set(null)">
        <div class="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div class="min-w-0">
            <div class="grid gap-2">
              <label class="field">Name<input class="input" [(ngModel)]="c.name" /></label>
              <label class="field">Email<input class="input" [(ngModel)]="c.email" /></label>
              <label class="field">KRA PIN<input class="input" [(ngModel)]="c.kra_pin" /></label>
              <label class="field">Type<select class="input" [(ngModel)]="c.kind"><option value="retail">Retail</option><option value="fleet">Fleet / corporate</option></select></label>
              <label class="field">Notes<textarea class="input" rows="2" [(ngModel)]="c.notes"></textarea></label>
              <button class="btn-dark btn-sm" (click)="save(c)">Save profile</button>
            </div>
            <h3 class="mt-5 font-bold">Vehicles</h3>
            <ul class="mt-2 grid gap-2 text-sm">
              @for (v of c.vehicles; track v.id) { <li class="rounded border border-line p-2"><b class="font-mono">{{ v.registration }}</b> {{ v.make }} {{ v.model }} {{ v.year || '' }}<br /><span class="text-xs text-slate-500">{{ v.mileage ? v.mileage + ' km' : 'Mileage not recorded' }}</span></li> }
            </ul>
            <div class="mt-2 grid grid-cols-2 gap-2">
              <input class="input !mt-0 uppercase" placeholder="Reg" [(ngModel)]="nv.registration" /><input class="input !mt-0" placeholder="Year" type="number" [(ngModel)]="nv.year" />
              <input class="input !mt-0" placeholder="Make" [(ngModel)]="nv.make" /><input class="input !mt-0" placeholder="Model" [(ngModel)]="nv.model" />
            </div>
            <button class="btn-ghost btn-sm mt-2" (click)="addVehicle(c)">Add vehicle</button>
          </div>
          <div class="min-w-0">
            <h3 class="font-bold">Purchase & service history</h3>
            <div class="mt-2 overflow-x-auto"><table class="tbl">
              <thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Details</th><th>Status</th><th class="num">Amount</th></tr></thead>
              <tbody>@for (h of history(); track h.ref) {
                <tr><td class="whitespace-nowrap">{{ h.date | date: 'd MMM y' }}</td><td>{{ h.type }}</td><td class="font-mono text-xs">{{ h.ref }}</td><td class="text-xs">{{ h.summary }}</td><td class="text-xs">{{ h.status }}</td><td class="num">{{ h.amount ? (h.amount | kes) : '-' }}</td></tr>
              } @empty { <tr><td colspan="6" class="py-6 text-center text-slate-500">No history yet.</td></tr> }</tbody>
            </table></div>
          </div>
        </div>
      </ui-modal>
    }
  `,
})
export class CustomersPage {
  private api = inject(Api);
  private toast = inject(Toast);
  customers = signal<any[]>([]);
  sel = signal<any>(null);
  history = signal<any[]>([]);
  q = ''; kind = '';
  nv: any = {};
  ph = phoneDisplay;

  constructor() {
    this.load();
  }
  load() {
    this.api.get<any[]>('admin/customers/', { search: this.q, kind: this.kind }).subscribe((c) => this.customers.set(c));
  }
  open(c: any) {
    this.nv = { registration: '', make: '', model: '', year: null };
    this.sel.set({ ...c, vehicles: [...c.vehicles] });
    this.history.set([]);
    this.api.get<any[]>(`admin/customers/${c.id}/history/`).subscribe((h) => this.history.set(h));
  }
  save(c: any) {
    this.api.patch(`admin/customers/${c.id}/`, { name: c.name, email: c.email, kra_pin: c.kra_pin, kind: c.kind, notes: c.notes }).subscribe({
      next: () => { this.load(); this.toast.show('Customer saved'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  addVehicle(c: any) {
    if (!this.nv.registration) return;
    this.api.post('admin/vehicles/', { ...this.nv, customer: c.id }).subscribe({
      next: (v) => { c.vehicles.push(v); this.sel.set({ ...c }); this.nv = { registration: '', make: '', model: '', year: null }; this.load(); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
}
