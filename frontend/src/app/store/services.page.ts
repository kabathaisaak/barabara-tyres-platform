import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, apiError } from '../core/api.service';
import { KesPipe } from '../core/format';

@Component({
  selector: 'services-page',
  imports: [FormsModule, KesPipe, RouterLink],
  template: `
    <section class="bg-asphalt text-white">
      <div class="wrap py-10">
        <div class="grid items-center gap-6 md:grid-cols-[1fr_320px] lg:grid-cols-[1fr_380px]">
          <div>
            <h1 class="max-w-3xl text-5xl sm:text-6xl">Tyre workshop, booking and roadside help</h1>
            <p class="mt-3 max-w-2xl text-slate-300">Every job gets a job card: we inspect, send you an estimate to approve, assign a technician, check the work and release the car with a receipt.</p>
          </div>
          <img src="/img/wheel-balancing.webp" alt="Wheel on a computerised balancing machine" class="aspect-[4/3] w-full rounded-xl border-4 border-road object-cover shadow-xl md:aspect-square" />
        </div>
        <ol class="mt-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-8">
          @for (s of steps; track s; let i = $index) {
            <li class="rounded-lg bg-asphalt-2 p-3"><span class="display block text-xl font-extrabold text-road">{{ i + 1 }}</span>{{ s }}</li>
          }
        </ol>
      </div>
      <div class="lane-line"></div>
    </section>

    <section class="wrap grid gap-8 py-10 lg:grid-cols-[1fr_1fr]">
      <div class="min-w-0">
        <h2 class="text-3xl sm:text-4xl">Services and prices</h2>
        <div class="mt-4 overflow-x-auto rounded-lg border border-line">
          <table class="tbl">
            <thead><tr><th>Service</th><th>Unit</th><th class="num">Price</th></tr></thead>
            <tbody>
              @for (s of services(); track s.id) {
                <tr><td><b>{{ s.name }}</b><br /><span class="text-xs text-slate-500">We record: {{ s.records }}</span></td><td class="whitespace-nowrap">{{ s.unit }}</td><td class="num font-semibold">{{ s.price | kes }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="min-w-0">
        <div class="flex gap-1 rounded-lg bg-panel p-1 text-sm font-semibold">
          @for (t of tabs; track t.v) {
            <button class="flex-1 rounded-md px-3 py-2" [class]="tab() === t.v ? 'bg-white shadow-sm' : 'text-slate-500'" (click)="tab.set(t.v); done.set(null); error.set('')">{{ t.l }}</button>
          }
        </div>
        <div id="quote"></div>
        @if (done(); as d) {
          <div class="mt-4 rounded-xl border-2 border-ok p-5">
            <p class="text-sm font-semibold text-ok">{{ d.title }}</p>
            <p class="display mt-1 text-3xl font-extrabold">{{ d.number }}</p>
            <p class="mt-2 text-slate-600">{{ d.text }}</p>
            <a [routerLink]="['/track']" [queryParams]="{ ref: d.number, phone: form.phone }" class="btn-dark mt-4">Track it</a>
          </div>
        } @else {
          <form class="mt-4 grid gap-3" (submit)="$event.preventDefault(); submit()">
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="field">Your name<input class="input" name="name" [(ngModel)]="form.name" required /></label>
              <label class="field">Phone (M-Pesa)<input class="input" name="phone" [(ngModel)]="form.phone" placeholder="07XX XXX XXX" required /></label>
            </div>
            @if (tab() !== 'quote') {
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="field">Registration<input class="input uppercase" name="reg" [(ngModel)]="form.reg" placeholder="KDA 123A" required /></label>
                <label class="field">Make<input class="input" name="make" [(ngModel)]="form.make" placeholder="Toyota" /></label>
                <label class="field">Model<input class="input" name="model" [(ngModel)]="form.model" placeholder="Fielder" /></label>
              </div>
            }
            @switch (tab()) {
              @case ('book') {
                <fieldset>
                  <legend class="field">Services needed</legend>
                  <div class="mt-2 grid gap-2 sm:grid-cols-2">
                    @for (s of bookable(); track s.code) {
                      <label class="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm"><input type="checkbox" class="h-4 w-4 accent-yellow-500" [checked]="picked.has(s.code)" (change)="toggle(s.code)" /> {{ s.name }}</label>
                    }
                  </div>
                </fieldset>
                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="field">Date and time<input type="datetime-local" class="input" name="when" [(ngModel)]="form.when" required /></label>
                  <label class="field">Mileage (km)<input type="number" class="input" name="mileage" [(ngModel)]="form.mileage" /></label>
                </div>
                <label class="field">Anything we should know?<textarea class="input" rows="2" name="notes" [(ngModel)]="form.notes"></textarea></label>
              }
              @case ('roadside') {
                <label class="field">Where are you?<input class="input" name="loc" [(ngModel)]="form.location" placeholder="e.g. Thika Rd, outbound, near Garden City" required /></label>
                <label class="field">What happened?<textarea class="input" rows="2" name="notes" [(ngModel)]="form.notes" placeholder="Flat tyre, no spare…"></textarea></label>
                <p class="text-sm text-slate-600">Call-out in Nairobi {{ rsaPrice() | kes }} plus repair. We dispatch the nearest technician and SMS you their name.</p>
              }
              @case ('quote') {
                <label class="field">Vehicle (make, model, year)<input class="input" name="veh" [(ngModel)]="form.vehicle" placeholder="Toyota Fielder 2016" /></label>
                <label class="field">What do you need?<textarea class="input" rows="4" name="req" [(ngModel)]="form.request" placeholder="Part name, part number, tyre size or the work needed" required></textarea></label>
              }
            }
            @if (error()) { <p class="text-sm font-medium text-brake">{{ error() }}</p> }
            <button class="btn-primary" [disabled]="busy()">{{ tab() === 'book' ? 'Book service' : tab() === 'roadside' ? 'Send for help' : 'Request quotation' }}</button>
          </form>
        }
      </div>
    </section>
  `,
})
export class ServicesPage {
  private api = inject(Api);
  steps = ['Check-in', 'Inspection', 'Job card & estimate', 'Your approval', 'Technician assigned', 'Work done', 'Quality check', 'Pay & drive off'];
  tabs = [{ v: 'book', l: 'Book a service' }, { v: 'roadside', l: 'Roadside help' }, { v: 'quote', l: 'Get a quote' }] as const;
  tab = signal<'book' | 'roadside' | 'quote'>(location.hash === '#quote' ? 'quote' : 'book');
  services = signal<any[]>([]);
  busy = signal(false);
  error = signal('');
  done = signal<{ title: string; number: string; text: string } | null>(null);
  picked = new Set<string>(['BAL']);
  form: any = { name: '', phone: '', reg: '', make: '', model: '', when: '', mileage: '', notes: '', location: '', vehicle: '', request: '' };

  constructor() {
    this.api.get<any[]>('services/').subscribe((s) => this.services.set(s));
  }
  bookable = () => this.services().filter((s) => s.code !== 'RSA');
  rsaPrice = () => this.services().find((s) => s.code === 'RSA')?.price || 3500;
  toggle(c: string) {
    this.picked.has(c) ? this.picked.delete(c) : this.picked.add(c);
  }
  submit() {
    const f = this.form;
    if (!f.name || !f.phone) return this.error.set('Enter your name and phone number');
    const customer = { name: f.name, phone: f.phone };
    const vehicle = { registration: f.reg, make: f.make, model: f.model, mileage: f.mileage || null };
    let req;
    if (this.tab() === 'quote') {
      if (!f.request) return this.error.set('Tell us what you need');
      req = this.api.post('store/quotes/', { customer, vehicle: f.vehicle, request: f.request });
    } else if (this.tab() === 'roadside') {
      if (!f.location) return this.error.set('Tell us where you are');
      req = this.api.post('store/bookings/', { customer, vehicle, roadside_location: f.location, notes: f.notes, services: ['RSA'] });
    } else {
      if (!f.reg || !f.when) return this.error.set('Enter the registration and a date');
      req = this.api.post('store/bookings/', { customer, vehicle, scheduled_for: f.when, notes: f.notes, services: [...this.picked] });
    }
    this.busy.set(true);
    this.error.set('');
    req.subscribe({
      next: (r: any) => {
        this.busy.set(false);
        const t = this.tab();
        this.done.set({
          title: t === 'quote' ? 'Quotation requested' : t === 'roadside' ? 'Help is on the way' : 'Service booked',
          number: r.number,
          text: t === 'quote' ? 'We will SMS you a price. Accept it on the tracking page.' : 'We will SMS updates. When the estimate is ready you can approve it online.',
        });
      },
      error: (e) => { this.busy.set(false); this.error.set(apiError(e)); },
    });
  }
}
