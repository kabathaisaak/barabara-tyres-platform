import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe, phoneDisplay } from '../core/format';
import { Toast } from '../core/toast.service';
import { InvoiceDoc } from '../shared/invoice';
import { Modal } from '../shared/modal';

const STEPS = ['Check-in', 'Inspection', 'Job card', 'Customer approval', 'Assign technician', 'Service execution', 'Quality inspection', 'Payment & release'];

@Component({
  selector: 'workshop-page',
  imports: [FormsModule, DatePipe, KesPipe, Modal, InvoiceDoc],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-3xl font-extrabold">Workshop</h1>
      <input class="input !mt-0 !w-56" placeholder="Job no., reg or customer" [(ngModel)]="q" (keyup.enter)="load()" />
      <button class="btn-primary btn-sm" (click)="startCheckin()">New check-in</button>
    </div>
    <p class="mt-1 text-sm text-slate-500">{{ open().length }} open job cards · technicians: @for (t of techs(); track t.id) { {{ t.name }} ({{ t.open_jobs }}){{ $last ? '' : ',' }} }</p>

    <div class="mt-4 grid snap-x snap-mandatory auto-cols-[260px] grid-flow-col gap-3 overflow-x-auto pb-3">
      @for (s of steps; track s; let i = $index) {
        <section class="snap-start rounded-lg bg-white p-2">
          <h2 class="flex items-center justify-between px-1 py-1 text-sm font-bold"><span>{{ i + 1 }}. {{ s }}</span><span class="rounded bg-panel px-1.5 text-xs">{{ byStep(i).length }}</span></h2>
          <div class="grid gap-2">
            @for (j of byStep(i); track j.id) {
              <button class="rounded-md border border-line p-2.5 text-left text-sm hover:border-asphalt" (click)="openJob(j)">
                <div class="flex justify-between gap-2"><b>{{ j.number }}</b>@if (j.source !== 'walk_in') {<span class="tag" [class]="j.source === 'roadside' ? 'bg-brake text-white' : 'bg-road/30'">{{ j.source === 'roadside' ? 'Roadside' : j.source === 'order' ? 'Order fit' : 'Online' }}</span>}</div>
                <p class="font-semibold">{{ j.vehicle_label || 'No vehicle yet' }}</p>
                <p class="text-xs text-slate-500">{{ j.customer_name }}{{ j.technician_name ? ' · ' + j.technician_name : '' }}</p>
                <p class="mt-1 text-xs">{{ svcText(j) || j.customer_notes }}</p>
                @if (+j.total) { <p class="mt-1 text-xs font-semibold">{{ j.total | kes }}</p> }
              </button>
            }
          </div>
        </section>
      }
    </div>

    <h2 class="mt-6 text-lg font-bold">Recently closed</h2>
    <div class="mt-2 overflow-x-auto rounded-lg border border-line bg-white">
      <table class="tbl">
        <thead><tr><th>Job</th><th>Closed</th><th>Vehicle</th><th>Customer</th><th>Services</th><th>Technician</th><th>Status</th><th class="num">Total</th></tr></thead>
        <tbody>
          @for (j of closed().slice(0, 15); track j.id) {
            <tr class="cursor-pointer hover:bg-panel" (click)="openJob(j)"><td class="font-semibold">{{ j.number }}</td><td class="whitespace-nowrap">{{ j.closed_at | date: 'd MMM HH:mm' }}</td><td>{{ j.vehicle_label }}</td><td>{{ j.customer_name }}</td><td class="text-xs">{{ svcText(j) }}</td><td>{{ j.technician_name }}</td><td>{{ j.status === 'rejected' ? 'Declined' : 'Released' }}</td><td class="num">{{ j.total | kes }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (checkin(); as c) {
      <ui-modal title="Customer check-in" (close)="checkin.set(null)">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="field">Customer name<input class="input" [(ngModel)]="c.name" /></label>
          <label class="field">Phone<input class="input" [(ngModel)]="c.phone" /></label>
          <label class="field">Registration<input class="input uppercase" [(ngModel)]="c.reg" /></label>
          <label class="field">Mileage (km)<input type="number" class="input" [(ngModel)]="c.mileage" /></label>
          <label class="field">Make<input class="input" [(ngModel)]="c.make" /></label>
          <label class="field">Model<input class="input" [(ngModel)]="c.model" /></label>
          <label class="field sm:col-span-2">Customer's concern<textarea class="input" rows="2" [(ngModel)]="c.notes"></textarea></label>
        </div>
        <button class="btn-primary mt-4" (click)="saveCheckin(c)">Check in and open job card</button>
      </ui-modal>
    }

    @if (job(); as j) {
      <ui-modal [title]="j.number + ' · ' + (j.vehicle_label || j.customer_name)" [wide]="true" (close)="job.set(null)">
        <ol class="grid grid-cols-4 gap-2 sm:grid-cols-8">
          @for (s of steps; track s; let i = $index) {
            <li class="text-center text-[11px] leading-tight"><span class="mx-auto mb-1 block h-2 rounded" [class]="i < j.steps_done ? 'bg-asphalt' : i === j.steps_done && j.status === 'open' ? 'bg-road' : 'bg-line'"></span>{{ s }}</li>
          }
        </ol>
        <div class="mt-5 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div class="min-w-0 text-sm">
            <p><b>{{ j.customer_name }}</b> · {{ ph(j.customer_phone) }} · {{ j.source_label }}</p>
            @if (j.roadside_location) { <p class="mt-1 rounded bg-brake/10 p-2 text-brake"><b>Roadside:</b> {{ j.roadside_location }}</p> }
            @if (j.scheduled_for) { <p class="mt-1">Booked for {{ j.scheduled_for | date: 'EEE d MMM, HH:mm' }}</p> }
            @if (j.customer_notes) { <p class="mt-1 text-slate-600">Concern: {{ j.customer_notes }}</p> }
            @if (j.mileage) { <p class="mt-1">Mileage {{ j.mileage }} km</p> }
            @if (j.inspection_notes) { <p class="mt-2"><b>Inspection:</b> {{ j.inspection_notes }}</p> }
            @if (treadKeys(j).length) { <p class="mt-1">Tread: @for (k of treadKeys(j); track k) { <span class="mr-2" [class.text-brake]="j.tread_readings[k] < 3">{{ k }} {{ j.tread_readings[k] }} mm</span> }</p> }
            @if (j.work_notes) { <p class="mt-1"><b>Work:</b> {{ j.work_notes }}</p> }
            @if (j.alignment_results) { <p class="mt-1"><b>Alignment:</b> {{ j.alignment_results }}</p> }
            @if (j.rotation_pattern) { <p class="mt-1"><b>Rotation:</b> {{ j.rotation_pattern }}</p> }
            @if (j.qc_by) { <p class="mt-1"><b>QC:</b> {{ j.qc_by }} {{ j.qc_notes }}</p> }
            <div class="mt-4"><doc-invoice [doc]="j" kind="job" /></div>
          </div>
          <div class="min-w-0">
            @if (j.status !== 'open') {
              <p class="rounded-lg bg-panel p-4 font-semibold">{{ j.status === 'closed' ? 'Closed, vehicle released. Receipt ' + j.receipt_number : 'Customer declined the estimate.' }}</p>
            } @else {
              <div class="rounded-lg border-2 border-road p-4">
                <p class="text-xs font-semibold text-slate-500">Step {{ j.steps_done + 1 }} of 8</p>
                <h3 class="text-xl font-extrabold">{{ steps[j.steps_done] }}</h3>
                @switch (j.steps_done) {
                  @case (0) {
                    <label class="field mt-3">Mileage (km)<input type="number" class="input" [(ngModel)]="f.mileage" /></label>
                    @if (!j.vehicle) { <label class="field mt-2">Registration<input class="input uppercase" [(ngModel)]="f.registration" /></label> }
                    <button class="btn-dark mt-3" (click)="next(j, { mileage: f.mileage, registration: f.registration })">Check in</button>
                  }
                  @case (1) {
                    <div class="mt-3 grid grid-cols-4 gap-2">@for (k of ['FL', 'FR', 'RL', 'RR']; track k) {<label class="field">{{ k }} mm<input type="number" step="0.1" class="input" [(ngModel)]="f.tread[k]" /></label>}</div>
                    <label class="field mt-2">Findings & recommendations<textarea class="input" rows="3" [(ngModel)]="f.inspection_notes"></textarea></label>
                    <button class="btn-dark mt-3" (click)="next(j, { inspection_notes: f.inspection_notes, tread_readings: f.tread })">Save inspection</button>
                  }
                  @case (2) {
                    <p class="mt-2 text-sm text-slate-500">Choose services and parts. The estimate is sent to the customer by SMS.</p>
                    <div class="mt-2 grid gap-1">
                      @for (s of services(); track s.code) {
                        <label class="flex items-center gap-2 text-sm"><input type="number" min="0" class="input !mt-0 !w-16 !py-1" [(ngModel)]="f.svc[s.code]" /> {{ s.name }} <span class="ml-auto text-slate-500">{{ s.price | kes }}/{{ s.unit }}</span></label>
                      }
                    </div>
                    <p class="field mt-3">Parts / tyres from stock</p>
                    @for (p of f.parts; track $index) {
                      <div class="mt-1 flex gap-2">
                        <select class="input !mt-0" [(ngModel)]="p.product"><option [ngValue]="null">-</option>@for (x of stock(); track x.id) {<option [ngValue]="x.id">{{ x.sku }} {{ x.display_name }} ({{ x.on_hand - x.reserved }})</option>}</select>
                        <input type="number" min="1" class="input !mt-0 !w-16" [(ngModel)]="p.quantity" />
                      </div>
                    }
                    <button class="mt-1 text-sm underline" (click)="f.parts.push({ product: null, quantity: 1 })">+ add part</button>
                    <label class="field mt-2">Extra labour (KES)<input type="number" class="input" [(ngModel)]="f.labour_extra" /></label>
                    <p class="mt-2 font-bold">Estimate: {{ estimate() | kes }}</p>
                    <button class="btn-dark mt-3" (click)="saveCard(j)">Create job card & send estimate</button>
                  }
                  @case (3) {
                    <p class="mt-2 text-sm">Estimate {{ j.total | kes }} sent to the customer. They can approve on the tracking page, or record their answer here.</p>
                    <div class="mt-3 flex gap-2"><button class="btn-primary" (click)="next(j, { approved: true })">Customer approved</button><button class="btn-danger" (click)="next(j, { approved: false })">Customer declined</button></div>
                  }
                  @case (4) {
                    <label class="field mt-3">Technician<select class="input" [(ngModel)]="f.technician">@for (t of techs(); track t.id) { @if (!t.is_supervisor) {<option [ngValue]="t.id">{{ t.name }} ({{ t.open_jobs }} open)</option>} }</select></label>
                    <button class="btn-dark mt-3" (click)="next(j, { technician: f.technician })">Assign</button>
                  }
                  @case (5) {
                    <label class="field mt-3">Work done<textarea class="input" rows="3" [(ngModel)]="f.work_notes" placeholder="Repairs, tyre positions, materials used"></textarea></label>
                    @if (has(j, 'ALN')) { <label class="field mt-2">Alignment results (before → after)<input class="input" [(ngModel)]="f.alignment_results" placeholder="Front toe +4.2 mm → +0.8 mm" /></label> }
                    @if (has(j, 'ROT')) { <label class="field mt-2">Rotation (old → new positions)<input class="input" [(ngModel)]="f.rotation_pattern" placeholder="FL→RL, FR→RR, RL→FR, RR→FL" /></label> }
                    <p class="mt-2 text-xs text-slate-500">Saving issues the job's parts from stock.</p>
                    <button class="btn-dark mt-3" (click)="next(j, { work_notes: f.work_notes, alignment_results: f.alignment_results, rotation_pattern: f.rotation_pattern })">Work complete</button>
                  }
                  @case (6) {
                    <label class="field mt-3">Supervisor<select class="input" [(ngModel)]="f.qc_by">@for (t of techs(); track t.id) { @if (t.is_supervisor) {<option [value]="t.name">{{ t.name }}</option>} }</select></label>
                    <div class="mt-2 grid gap-1 text-sm">@for (c of qcChecks; track c) {<label class="flex gap-2"><input type="checkbox" /> {{ c }}</label>}</div>
                    <label class="field mt-2">Notes<input class="input" [(ngModel)]="f.qc_notes" /></label>
                    <div class="mt-3 flex gap-2"><button class="btn-primary" (click)="next(j, { passed: true, qc_by: f.qc_by, qc_notes: f.qc_notes })">Passed</button><button class="btn-danger" (click)="next(j, { passed: false, qc_by: f.qc_by, qc_notes: f.qc_notes })">Send back</button></div>
                  }
                  @case (7) {
                    <p class="display mt-2 text-2xl font-extrabold">{{ j.total | kes }}</p>
                    <label class="field mt-2">Payment method<select class="input" [(ngModel)]="f.payment_method"><option value="mpesa">M-Pesa (STK push)</option><option value="cash">Cash</option><option value="card">Card</option><option value="bank">Bank transfer</option></select></label>
                    @if (f.payment_method !== 'mpesa') { <label class="field mt-2">Reference<input class="input" [(ngModel)]="f.reference" /></label> }
                    <button class="btn-primary mt-3" (click)="next(j, { payment_method: f.payment_method, reference: f.reference })">Take payment & release vehicle</button>
                  }
                }
              </div>
            }
            <h3 class="mt-5 font-bold">History</h3>
            <ul class="mt-1 text-sm">@for (e of j.events; track $index) {<li class="border-b border-line py-1.5"><span class="text-slate-500">{{ e.created_at | date: 'd MMM HH:mm' }}</span> · {{ e.step }}{{ e.note ? ': ' + e.note : '' }}</li>}</ul>
          </div>
        </div>
      </ui-modal>
    }
  `,
})
export class WorkshopPage {
  private api = inject(Api);
  private toast = inject(Toast);
  steps = STEPS;
  qcChecks = ['Wheel nuts torqued', 'Pressures set to placard', 'Valve caps fitted', 'Test drive / no vibration'];
  jobs = signal<any[]>([]);
  techs = signal<any[]>([]);
  services = signal<any[]>([]);
  stock = signal<any[]>([]);
  job = signal<any>(null);
  checkin = signal<any>(null);
  q = '';
  f: any = {};
  ph = phoneDisplay;
  open = computed(() => this.jobs().filter((j) => j.status === 'open'));
  closed = computed(() => this.jobs().filter((j) => j.status !== 'open'));

  constructor() {
    this.load();
    this.api.get<any[]>('admin/technicians/').subscribe((t) => this.techs.set(t));
    this.api.get<any[]>('services/').subscribe((s) => this.services.set(s));
    this.api.get<any[]>('admin/products/').subscribe((p) => this.stock.set(p.filter((x) => x.on_hand - x.reserved > 0)));
  }
  load() {
    this.api.get<any[]>('admin/jobs/', { search: this.q }).subscribe((j) => this.jobs.set(j));
  }
  byStep(i: number) {
    return this.open().filter((j) => j.steps_done === i);
  }
  svcText(j: any) {
    return j.services.map((s: any) => (s.quantity > 1 ? `${s.quantity}x ` : '') + s.name).join(', ');
  }
  treadKeys(j: any) {
    return Object.keys(j.tread_readings || {});
  }
  has(j: any, code: string) {
    return j.services.some((s: any) => s.code === code) || this.f.svc?.[code] > 0;
  }
  estimate() {
    const svc = this.services().reduce((s, x) => s + (Number(this.f.svc?.[x.code]) || 0) * +x.price, 0);
    const parts = (this.f.parts || []).reduce((s: number, p: any) => s + (p.product ? (Number(p.quantity) || 0) * +(this.stock().find((x) => x.id === p.product)?.price || 0) : 0), 0);
    return svc + parts + (Number(this.f.labour_extra) || 0);
  }
  openJob(j: any) {
    const svc: any = {};
    for (const s of j.services) svc[s.code] = s.quantity;
    this.f = {
      mileage: j.mileage || '', registration: '', tread: { ...(j.tread_readings || {}) }, inspection_notes: j.inspection_notes, svc,
      parts: j.parts.length ? j.parts.map((p: any) => ({ product: p.product, quantity: p.quantity })) : [{ product: null, quantity: 1 }],
      labour_extra: +j.labour_extra || 0, technician: this.techs().find((t) => !t.is_supervisor)?.id, work_notes: j.work_notes, alignment_results: j.alignment_results,
      rotation_pattern: j.rotation_pattern, qc_by: this.techs().find((t) => t.is_supervisor)?.name || '', qc_notes: '', payment_method: 'mpesa', reference: '',
    };
    this.job.set(j);
  }
  saveCard(j: any) {
    const services = Object.entries(this.f.svc).filter(([, q]) => Number(q) > 0).map(([code, quantity]) => ({ code, quantity }));
    const parts = this.f.parts.filter((p: any) => p.product && p.quantity > 0);
    this.next(j, { services, parts, labour_extra: this.f.labour_extra });
  }
  next(j: any, data: any) {
    this.api.post(`admin/jobs/${j.id}/advance/`, data).subscribe({
      next: (r) => {
        this.jobs.update((js) => js.map((x) => (x.id === r.id ? r : x)));
        this.openJob(r);
        this.toast.show(r.status === 'closed' ? `Vehicle released, receipt ${r.receipt_number}` : r.status === 'rejected' ? 'Job closed: customer declined' : `${r.number}: now at ${STEPS[r.steps_done]}`);
      },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  startCheckin() {
    this.checkin.set({ name: '', phone: '', reg: '', mileage: '', make: '', model: '', notes: '' });
  }
  saveCheckin(c: any) {
    this.api.post('admin/jobs/', { customer: { name: c.name, phone: c.phone }, vehicle: { registration: c.reg, make: c.make, model: c.model, mileage: c.mileage || null }, notes: c.notes }).subscribe({
      next: (j) => { this.checkin.set(null); this.jobs.update((js) => [j, ...js]); this.openJob(j); this.toast.show(`Job card ${j.number} opened`); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
}
