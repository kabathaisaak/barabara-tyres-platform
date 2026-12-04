import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api.service';
import { KesPipe } from '../core/format';
import { BarList } from '../shared/bar-list';

@Component({
  selector: 'reports-page',
  imports: [FormsModule, KesPipe, BarList, DatePipe],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-4xl sm:text-5xl">Reports & analytics</h1>
      <select class="input !mt-0 !w-44" [(ngModel)]="days" (ngModelChange)="load()"><option [ngValue]="7">Last 7 days</option><option [ngValue]="30">Last 30 days</option><option [ngValue]="90">Last 90 days</option><option [ngValue]="365">Last 12 months</option></select>
    </div>
    @if (r(); as r) {
      @let s = r.summary;
      <p class="mt-2 text-lg">Net profit <b class="display" [class.text-brake]="+s.net_profit < 0">{{ s.net_profit | kes }}</b> on {{ s.net_sales | kes }} net sales, a {{ s.gross_margin_pct }}% gross margin before {{ s.expenses | kes }} of expenses.</p>
      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        @for (k of kpis(); track k.l) { <div class="kpi"><p class="text-xs text-slate-500">{{ k.l }}</p><p class="display mt-1 whitespace-nowrap text-base font-extrabold">{{ k.v | kes }}</p></div> }
      </div>

      <div class="mt-5 grid gap-5 xl:grid-cols-2">
        <section class="rounded-lg border border-line bg-white p-4"><h2 class="mb-3 font-bold">Sales by department</h2><bar-list [rows]="dept()" /></section>
        <section class="rounded-lg border border-line bg-white p-4"><h2 class="mb-3 font-bold">Top products by revenue</h2><bar-list [rows]="top()" /></section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Workshop performance</h2>
          <p class="mt-1 text-sm text-slate-600">{{ r.workshop.jobs_closed }} jobs closed · average ticket {{ r.workshop.avg_ticket | kes }} · average turnaround {{ r.workshop.avg_turnaround_hours }} h · {{ r.workshop.rejected }} estimates declined</p>
          <div class="mt-3"><bar-list [rows]="techRows()" /></div>
          <h3 class="mb-2 mt-4 text-sm font-bold">Services performed</h3>
          <bar-list [rows]="svcRows()" [money]="false" />
        </section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="mb-3 font-bold">Payments received by method</h2><bar-list [rows]="payRows()" />
          <h2 class="mb-3 mt-5 font-bold">Expenses by category</h2><bar-list [rows]="expRows()" />
        </section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Stock value by warehouse</h2>
          <div class="mt-2 overflow-x-auto"><table class="tbl">
            <thead><tr><th>Warehouse</th><th class="num">Units</th><th class="num">At cost</th><th class="num">At retail</th></tr></thead>
            <tbody>@for (w of r.stock; track w.warehouse) {<tr><td>{{ w.warehouse }}</td><td class="num">{{ w.units }}</td><td class="num">{{ w.value_cost | kes }}</td><td class="num">{{ w.value_retail | kes }}</td></tr>}</tbody>
          </table></div>
          <h3 class="mt-4 text-sm font-bold">Reorder now ({{ r.low_stock.length }})</h3>
          <ul class="mt-1 text-sm">@for (l of r.low_stock.slice(0, 8); track l.id) {<li class="flex justify-between border-b border-line py-1"><span>{{ l.sku }} {{ l.name }}</span><b class="text-flame-dark">{{ l.available }}</b></li>}</ul>
        </section>
        <section class="rounded-lg border border-line bg-white p-4">
          <h2 class="font-bold">Customer feedback</h2>
          <p class="display mt-2 text-3xl font-extrabold">{{ r.feedback.average || '-' }} <span class="text-base text-slate-500">/ 5 from {{ r.feedback.count }} ratings</span></p>
          <ul class="mt-3 grid gap-2 text-sm">@for (f of r.feedback.latest; track $index) {<li class="border-b border-line pb-2"><span class="text-road-dark">{{ '★'.repeat(f.rating) }}</span> <span class="text-xs text-slate-500">{{ f.ref }} · {{ f.date | date: 'd MMM' }}</span><br />{{ f.comment || 'No comment' }}</li>}</ul>
        </section>
      </div>
    } @else { <p class="py-20 text-center text-slate-500">Loading reports…</p> }
  `,
})
export class ReportsPage {
  private api = inject(Api);
  days = 30;
  r = signal<any>(null);
  kpis = computed(() => {
    const s = this.r()?.summary;
    if (!s) return [];
    return [{ l: 'Gross sales (VAT incl.)', v: s.gross_sales }, { l: 'VAT output', v: s.vat_output }, { l: 'Net sales', v: s.net_sales }, { l: 'Cost of goods sold', v: s.cogs }, { l: 'Gross profit', v: s.gross_profit }, { l: 'Expenses', v: s.expenses }, { l: 'Net profit', v: s.net_profit }];
  });
  dept = computed(() => (this.r()?.by_department || []).map((d: any, i: number) => ({ label: d.dept, value: +d.gross, accent: i === 0 })));
  top = computed(() => (this.r()?.top_products || []).map((d: any, i: number) => ({ label: d.name, value: +d.gross, accent: i === 0 })));
  techRows = computed(() => (this.r()?.workshop.by_technician || []).map((t: any) => ({ label: t.technician, value: +t.revenue, sub: `${t.jobs} jobs` })));
  svcRows = computed(() => (this.r()?.workshop.services || []).map((s: any) => ({ label: s.service, value: s.count })));
  payRows = computed(() => (this.r()?.payments || []).map((p: any) => ({ label: p.method, value: +p.amount, sub: `${p.count}` })));
  expRows = computed(() => (this.r()?.expenses || []).map((e: any) => ({ label: e.category, value: +e.amount })));
  constructor() {
    this.load();
  }
  load() {
    this.r.set(null);
    this.api.get('admin/reports/', { days: this.days }).subscribe((r) => this.r.set(r));
  }
}
