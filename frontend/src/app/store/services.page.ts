import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, apiError } from '../core/api.service';
import { KesPipe } from '../core/format';

@Component({
  selector: 'services-page',
  imports: [FormsModule, KesPipe, RouterLink],
  template: `
    <section class="border-b-2 border-line bg-white">
      <div class="wrap py-10">
        <div class="grid items-center gap-6 md:grid-cols-[1fr_320px] lg:grid-cols-[1fr_380px]">
          <div>
            <p class="text-sm font-extrabold uppercase tracking-wider text-flame-dark">Westlands workshop</p>
            <h1 class="max-w-3xl text-5xl sm:text-6xl">Tyre workshop, booking and <span class="text-flame">roadside help</span></h1>
            <p class="mt-3 max-w-2xl font-medium text-slate-600">Every job gets a job card: we inspect, send you an estimate to approve, assign a technician, check the work and release the car with a receipt.</p>
            <div class="mt-4 flex flex-wrap gap-3">
              <a href="/services#services" class="btn-primary">Our services ↓</a>
              <a href="/services#book" class="btn-ghost border-2 border-asphalt bg-white">Book the workshop</a>
            </div>
          </div>
          <img src="/img/wheel-balancing.webp" alt="Wheel on a computerised balancing machine" class="aspect-[4/3] w-full rounded-xl border-4 border-road object-cover shadow-xl md:aspect-square" />
        </div>
        <ol class="mt-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-8">
          @for (s of steps; track s; let i = $index) {
            <li class="rounded-lg border-2 border-line bg-panel p-3 font-semibold"><span class="display block text-xl text-flame">{{ i + 1 }}</span>{{ s }}</li>
          }
        </ol>
      </div>
      <div class="lane-line"></div>
    </section>

    <section id="services" class="wrap scroll-mt-24 py-10">
      <p class="text-sm font-extrabold uppercase tracking-wider text-flame-dark">Fixed prices, VAT included</p>
      <h2 class="text-4xl sm:text-5xl">Workshop services available</h2>
      <div class="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        @for (s of services(); track s.id) {
          <div class="flex flex-col rounded-xl border-2 border-line bg-white p-4 transition hover:border-asphalt">
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-extrabold leading-snug">{{ s.name }}</h3>
              <p class="display shrink-0 text-2xl">{{ s.price | kes }}</p>
            </div>
            <p class="mt-1 text-xs font-bold uppercase tracking-wide text-slate-500">{{ s.unit }}</p>
            <p class="mt-2 flex-1 text-sm text-slate-600">We record: {{ s.records }}</p>
            @if (s.code !== 'RSA') {
              <button class="btn-ghost btn-sm mt-3 self-start border-2 border-asphalt" (click)="bookOne(s.code)">Book this</button>
            } @else {
              <button class="btn-ghost btn-sm mt-3 self-start border-2 border-asphalt" (click)="tab.set('roadside'); goForm()">Get help now</button>
            }
          </div>
        }
      </div>
    </section>

    <section id="book" class="scroll-mt-24 border-y-2 border-line bg-panel">
      <div class="wrap grid gap-8 py-12 lg:grid-cols-[0.7fr_1.3fr]">
        <div>
          <p class="text-sm font-extrabold uppercase tracking-wider text-flame-dark">Book, call us out or ask for a price</p>
          <h2 class="text-4xl sm:text-5xl">Book the <span class="hl-box">workshop</span></h2>
          <p class="mt-3 max-w-md font-medium text-slate-600">Choose a time and the services you need. We confirm by SMS, open a job card when you arrive and send you the estimate to approve before any work starts.</p>
        </div>
      <div class="min-w-0">
        <div class="finder overflow-hidden rounded-2xl border-2 border-line bg-white text-ink shadow-xl">
          <div class="flex items-center gap-3 border-b-2 border-road-dark bg-road px-4 py-3 sm:px-5">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-ink">
              <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.5-.6-.6-2.5z" /></svg>
            </span>
            <div class="min-w-0">
              <p class="display text-2xl leading-none text-white sm:text-3xl">{{ tab() === 'book' ? 'Book the' : tab() === 'roadside' ? 'Roadside' : 'Get a' }} <span class="text-orange-200">{{ tab() === 'book' ? 'workshop' : tab() === 'roadside' ? 'help 24/7' : 'quotation' }}</span></p>
              <p class="mt-0.5 text-xs font-semibold text-white/80">{{ tab() === 'book' ? 'Pick a time, we open a job card when you arrive' : tab() === 'roadside' ? 'We send the nearest technician to you' : 'Parts, tyres or work: we reply with a price' }}</p>
            </div>
          </div>
          <div class="p-4 sm:p-5">
        <div class="grid grid-cols-3 gap-1 rounded-xl bg-panel p-1" role="tablist">
          @for (t of tabs; track t.v) {
            <button role="tab" [attr.aria-selected]="tab() === t.v" class="rounded-lg px-2 py-2.5 text-[11px] font-extrabold uppercase tracking-wider transition sm:text-sm"
              [class]="tab() === t.v ? 'bg-road text-white shadow-[0_3px_0_0_#0e3f8f]' : 'text-slate-500 hover:bg-white hover:text-ink'" (click)="tab.set(t.v); done.set(null); error.set('')">{{ t.l }}</button>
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
          <form class="mt-5 grid gap-4" (submit)="$event.preventDefault(); submit()">
            <p class="finder-section"><b>1</b>Your details</p>
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="finder-field"><span class="finder-label">Your name</span><input class="finder-input" name="name" [(ngModel)]="form.name" placeholder="Jane Wanjiku" required /></label>
              <label class="finder-field"><span class="finder-label">Phone (M-Pesa)</span><input class="finder-input" name="phone" [(ngModel)]="form.phone" placeholder="07XX XXX XXX" required /></label>
            </div>
            @if (tab() !== 'quote') {
              <p class="finder-section"><b>2</b>Your vehicle</p>
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="finder-field"><span class="finder-label">Registration</span><input class="finder-input uppercase" name="reg" [(ngModel)]="form.reg" placeholder="KDA 123A" required /></label>
                <label class="finder-field"><span class="finder-label">Make</span><input class="finder-input" name="make" [(ngModel)]="form.make" placeholder="Toyota" /></label>
                <label class="finder-field"><span class="finder-label">Model</span><input class="finder-input" name="model" [(ngModel)]="form.model" placeholder="Fielder" /></label>
              </div>
            }
            @switch (tab()) {
              @case ('book') {
                <fieldset>
                  <legend class="finder-section"><b>3</b>Services needed</legend>
                  <div class="mt-3 grid gap-2 sm:grid-cols-2">
                    @for (s of bookable(); track s.code) {
                      <label class="flex cursor-pointer items-center gap-3 rounded-lg border-2 px-3 py-2.5 text-sm font-bold transition"
                        [class]="picked.has(s.code) ? 'border-asphalt bg-road/20' : 'border-slate-200 hover:border-slate-400'">
                        <input type="checkbox" class="h-5 w-5 accent-blue-700" [checked]="picked.has(s.code)" (change)="toggle(s.code)" />
                        <span class="min-w-0 flex-1 leading-tight">{{ s.name }}</span>
                        <span class="shrink-0 text-xs font-semibold text-slate-500">{{ s.price | kes }}</span>
                      </label>
                    }
                  </div>
                </fieldset>
                <p class="finder-section"><b>4</b>When</p>
                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="finder-field"><span class="finder-label">Date and time</span><input type="datetime-local" class="finder-input" name="when" [(ngModel)]="form.when" required /></label>
                  <label class="finder-field"><span class="finder-label">Mileage (km)</span><input type="number" class="finder-input" name="mileage" [(ngModel)]="form.mileage" placeholder="e.g. 84500" /></label>
                </div>
                <label class="finder-field"><span class="finder-label">Anything we should know?</span><textarea class="finder-input" rows="2" name="notes" [(ngModel)]="form.notes" placeholder="Noise from the front left, pulls to one side…"></textarea></label>
              }
              @case ('roadside') {
                <p class="finder-section"><b>3</b>Where and what</p>
                <label class="finder-field"><span class="finder-label">Where are you?</span><input class="finder-input" name="loc" [(ngModel)]="form.location" placeholder="e.g. Thika Rd, outbound, near Garden City" required /></label>
                <label class="finder-field"><span class="finder-label">What happened?</span><textarea class="finder-input" rows="2" name="notes" [(ngModel)]="form.notes" placeholder="Flat tyre, no spare…"></textarea></label>
                <p class="rounded-lg bg-road/15 px-3 py-2 text-xs font-semibold">Call-out in Nairobi {{ rsaPrice() | kes }} plus repair. We dispatch the nearest technician and SMS you their name.</p>
              }
              @case ('quote') {
                <p class="finder-section"><b>2</b>What you need</p>
                <label class="finder-field"><span class="finder-label">Vehicle (make, model, year)</span><input class="finder-input" name="veh" [(ngModel)]="form.vehicle" placeholder="Toyota Fielder 2016" /></label>
                <label class="finder-field"><span class="finder-label">What do you need?</span><textarea class="finder-input" rows="4" name="req" [(ngModel)]="form.request" placeholder="Part name, part number, tyre size or the work needed" required></textarea></label>
              }
            }
            @if (error()) { <p class="rounded-lg bg-brake/10 px-3 py-2 text-sm font-bold text-brake">{{ error() }}</p> }
            <button class="btn-primary min-h-13 w-full text-base" [disabled]="busy()">{{ tab() === 'book' ? 'Book service →' : tab() === 'roadside' ? 'Send for help →' : 'Request quotation →' }}</button>
          </form>
        }
          </div>
        </div>
      </div>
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
    this.api.get<any[]>('services/').subscribe((s) => {
      this.services.set(s);
      // links like /services?book=BAL#book (the shop assistant sends these) preselect that service
      const code = new URLSearchParams(location.search).get('book')?.toUpperCase();
      if (code && s.some((x) => x.code === code)) code === 'RSA' ? (this.tab.set('roadside'), this.goForm()) : (this.picked.clear(), this.bookOne(code));
    });
  }
  bookable = () => this.services().filter((s) => s.code !== 'RSA');
  rsaPrice = () => this.services().find((s) => s.code === 'RSA')?.price || 3500;
  bookOne(code: string) {
    this.tab.set('book');
    this.picked.add(code);
    this.goForm();
  }
  goForm() {
    this.done.set(null);
    setTimeout(() => document.getElementById('book')?.scrollIntoView({ behavior: 'smooth' }));
  }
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
