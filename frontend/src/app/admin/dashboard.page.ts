import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { KesPipe, kes } from '../core/format';

@Component({
  selector: 'dashboard-page',
  imports: [KesPipe, RouterLink, DatePipe],
  template: `
    @if (d(); as d) {
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-sm text-slate-500">{{ today | date: 'EEEE d MMMM y' }}</p>
          <h1 class="text-4xl sm:text-5xl">{{ headline() }}</h1>
        </div>
        <a routerLink="/admin/reports" class="btn-ghost btn-sm">Full reports</a>
      </div>

      <div class="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div class="kpi"><p class="text-xs text-slate-500">Sales today</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold">{{ d.today_sales | kes }}</p></div>
        <div class="kpi"><p class="text-xs text-slate-500">Sales this month</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold">{{ d.month.gross_sales | kes }}</p></div>
        <div class="kpi"><p class="text-xs text-slate-500">Gross profit (month)</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold">{{ d.month.gross_profit | kes }}</p><p class="text-xs text-slate-500">{{ d.month.gross_margin_pct }}% margin</p></div>
        <div class="kpi"><p class="text-xs text-slate-500">Net profit (month)</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold" [class.text-brake]="+d.month.net_profit < 0">{{ d.month.net_profit | kes }}</p><p class="text-xs text-slate-500">after {{ d.month.expenses | kes }} expenses</p></div>
        <a routerLink="/admin/workshop" class="kpi hover:border-asphalt"><p class="text-xs text-slate-500">Open job cards</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold">{{ d.open_jobs }}</p><p class="text-xs text-slate-500">{{ d.awaiting_approval.length }} awaiting approval</p></a>
        <a routerLink="/admin/inventory" class="kpi hover:border-asphalt"><p class="text-xs text-slate-500">Low stock items</p><p class="display mt-1 whitespace-nowrap text-lg font-extrabold" [class.text-flame-dark]="d.low_stock_count">{{ d.low_stock_count }}</p></a>
      </div>

      <section class="mt-5 rounded-lg border border-line bg-white p-4">
        <div class="flex items-baseline justify-between"><h2 class="font-bold">Daily sales, last 30 days</h2><p class="text-xs text-slate-500">Orders + closed job cards, VAT incl.</p></div>
        <div class="mt-4 flex h-48 items-end gap-[3px]" aria-label="Daily sales chart">
          @for (day of d.daily_sales; track day.date; let last = $last) {
            <div class="group relative flex h-full flex-1 flex-col justify-end">
              <div class="rounded-t-sm" [class]="last ? 'bg-road' : 'bg-asphalt'" [style.height.%]="maxDay() ? (+day.gross / maxDay()) * 100 : 0"></div>
              <span class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-asphalt px-2 py-1 text-xs text-white group-hover:block">{{ day.date | date: 'd MMM' }} · {{ day.gross | kes }}</span>
            </div>
          }
        </div>
        <div class="mt-1 flex justify-between text-xs text-slate-500"><span>{{ d.daily_sales[0].date | date: 'd MMM' }}</span><span>{{ d.daily_sales[14].date | date: 'd MMM' }}</span><span>Today</span></div>
      </section>

      <div class="mt-5 grid gap-5 lg:grid-cols-3">
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Workshop pipeline</h2>
          <ul class="mt-3 grid gap-1.5 text-sm">
            @for (s of d.jobs_by_step; track s.step) {
              <li class="flex justify-between"><span>{{ s.step }}</span><b class="tabular-nums" [class.text-flame-dark]="s.count">{{ s.count }}</b></li>
            }
          </ul>
        </section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Needs attention</h2>
          <ul class="mt-3 grid gap-2 text-sm">
            @for (j of d.awaiting_approval; track j.id) { <li><a routerLink="/admin/workshop" class="hover:underline"><b>{{ j.number }}</b> waiting for {{ j.customer__name }} to approve</a></li> }
            @for (o of d.pending_payments; track o.id) { <li><a routerLink="/admin/orders" class="hover:underline"><b>{{ o.number }}</b> payment pending ({{ o.payment_method }}) · {{ o.customer__name }}</a></li> }
            @if (d.pending_quotes) { <li><a routerLink="/admin/orders" class="hover:underline"><b>{{ d.pending_quotes }}</b> quotation request(s) to price</a></li> }
            @for (l of d.low_stock.slice(0, 5); track l.id) { <li class="text-flame-dark">{{ l.sku }} {{ l.name }}: {{ l.available }} left</li> }
          </ul>
        </section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Imports in progress</h2>
          <ul class="mt-3 grid gap-2 text-sm">
            @for (p of d.imports_in_transit; track p.id) {
              <li><a routerLink="/admin/imports" class="hover:underline"><b>{{ p.number }}</b> · {{ p.supplier__name }}</a><br /><span class="text-slate-500">{{ shipLabel(p.shipping_status) }}{{ p.eta ? ', ETA ' + (p.eta | date: 'd MMM') : '' }}</span></li>
            } @empty { <li class="text-slate-500">Nothing in transit.</li> }
          </ul>
        </section>
      </div>
    } @else { <p class="py-20 text-center text-slate-500">Loading dashboard…</p> }
  `,
})
export class DashboardPage {
  private api = inject(Api);
  d = signal<any>(null);
  today = new Date();
  maxDay = computed(() => Math.max(0, ...(this.d()?.daily_sales || []).map((x: any) => +x.gross)));
  headline = computed(() => {
    const d = this.d();
    if (!d) return '';
    const days = d.daily_sales, last7 = days.slice(-7).reduce((s: number, x: any) => s + +x.gross, 0), prev7 = days.slice(-14, -7).reduce((s: number, x: any) => s + +x.gross, 0);
    if (!prev7) return `${kes(last7)} sold in the last 7 days`;
    const ch = Math.round(((last7 - prev7) / prev7) * 100);
    return `${kes(last7)} sold in the last 7 days, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch)}% on the week before`;
  });
  constructor() {
    this.api.get('admin/dashboard/').subscribe((d) => this.d.set(d));
  }
  shipLabel(s: string) {
    return ({ awaiting: 'Awaiting dispatch', at_sea: 'At sea', arrived: 'Arrived at port', customs: 'Customs clearance', released: 'Released', delivered: 'Delivered' } as any)[s] || s;
  }
}
