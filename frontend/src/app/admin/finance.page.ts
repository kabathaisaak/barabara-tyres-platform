import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe, PAY_LABELS } from '../core/format';
import { Toast } from '../core/toast.service';

@Component({
  selector: 'finance-page',
  imports: [FormsModule, DatePipe, KesPipe],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-3xl font-extrabold">Finance & payments</h1>
      <div class="flex gap-1 rounded-lg bg-white p-1 text-sm font-semibold">
        @for (t of tabs; track t.v) { <button class="rounded-md px-3 py-1.5" [class]="tab() === t.v ? 'bg-asphalt text-white' : ''" (click)="tab.set(t.v)">{{ t.l }}</button> }
      </div>
    </div>

    <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
      @for (m of byMethod(); track m.method) {
        <div class="kpi"><p class="text-xs text-slate-500">{{ m.label }} received (30 days)</p><p class="display text-lg font-extrabold">{{ m.amount | kes }}</p><p class="text-xs text-slate-500">{{ m.count }} payments</p></div>
      }
      <div class="kpi"><p class="text-xs text-slate-500">Awaiting confirmation</p><p class="display text-lg font-extrabold text-road-dark">{{ pendingTotal() | kes }}</p></div>
    </div>

    @if (tab() === 'payments') {
      <div class="mt-4 flex flex-wrap gap-2">
        <select class="input !mt-0 !w-40" [(ngModel)]="method" (ngModelChange)="loadPayments()"><option value="">All methods</option>@for (m of methods; track m) {<option [value]="m">{{ labels[m] }}</option>}</select>
        <select class="input !mt-0 !w-40" [(ngModel)]="status" (ngModelChange)="loadPayments()"><option value="">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option></select>
      </div>
      <div class="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Date</th><th>For</th><th>Customer</th><th>Method</th><th>Reference</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead>
          <tbody>@for (p of payments(); track p.id) {
            <tr><td class="whitespace-nowrap">{{ (p.paid_at || p.created_at) | date: 'd MMM HH:mm' }}</td><td class="font-mono text-xs">{{ p.source_ref }}</td><td>{{ p.customer_name }}</td><td>{{ p.method_label }}</td><td class="font-mono text-xs">{{ p.reference }}</td>
              <td><span class="tag" [class]="p.status === 'paid' ? 'bg-ok/10 text-ok' : p.status === 'failed' ? 'bg-brake/10 text-brake' : 'bg-road/20'">{{ p.status }}</span></td>
              <td class="num font-semibold">{{ p.amount | kes }}</td>
              <td>@if (p.status === 'pending') {<button class="btn-dark btn-sm" (click)="confirm(p)">Confirm</button>}</td></tr>
          }</tbody>
        </table>
      </div>
    } @else {
      <form class="mt-4 grid gap-2 rounded-lg border border-line bg-white p-4 sm:grid-cols-[130px_170px_1fr_120px_120px_auto] sm:items-end" (submit)="$event.preventDefault(); addExpense()">
        <label class="field">Date<input type="date" class="input" name="d" [(ngModel)]="exp.date" /></label>
        <label class="field">Category<select class="input" name="c" [(ngModel)]="exp.category">@for (c of categories; track c[0]) {<option [value]="c[0]">{{ c[1] }}</option>}</select></label>
        <label class="field">Description<input class="input" name="ds" [(ngModel)]="exp.description" /></label>
        <label class="field">Amount<input type="number" class="input" name="a" [(ngModel)]="exp.amount" /></label>
        <label class="field">Paid by<select class="input" name="m" [(ngModel)]="exp.method">@for (m of methods; track m) {<option [value]="m">{{ labels[m] }}</option>}</select></label>
        <button class="btn-primary">Add expense</button>
      </form>
      <div class="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid by</th><th class="num">Amount</th><th></th></tr></thead>
          <tbody>@for (e of expenses(); track e.id) {
            <tr><td class="whitespace-nowrap">{{ e.date | date: 'd MMM y' }}</td><td>{{ e.category_label }}</td><td>{{ e.description }}</td><td>{{ labels[e.method] }}</td><td class="num">{{ e.amount | kes }}</td><td><button class="text-xs text-brake underline" (click)="removeExpense(e)">Delete</button></td></tr>
          }</tbody>
          <tfoot><tr><td colspan="4" class="num font-bold">Total</td><td class="num font-bold">{{ expTotal() | kes }}</td><td></td></tr></tfoot>
        </table>
      </div>
    }
  `,
})
export class FinancePage {
  private api = inject(Api);
  private toast = inject(Toast);
  tabs = [{ v: 'payments', l: 'Payments' }, { v: 'expenses', l: 'Expenses' }] as const;
  tab = signal<'payments' | 'expenses'>('payments');
  payments = signal<any[]>([]);
  all = signal<any[]>([]);
  expenses = signal<any[]>([]);
  methods = ['mpesa', 'cash', 'card', 'bank'];
  labels = PAY_LABELS;
  categories = [['rent', 'Rent'], ['salaries', 'Salaries & wages'], ['utilities', 'Electricity & water'], ['internet', 'Internet & phone'], ['fuel', 'Fuel & delivery'], ['consumables', 'Workshop consumables'], ['marketing', 'Marketing'], ['bank_charges', 'Bank & M-Pesa charges'], ['licences', 'Licences & permits'], ['disposal', 'Tyre disposal'], ['other', 'Other']];
  method = ''; status = '';
  exp: any = { date: new Date().toISOString().slice(0, 10), category: 'fuel', description: '', amount: null, method: 'mpesa' };
  byMethod = computed(() => {
    const since = Date.now() - 30 * 864e5;
    const paid = this.all().filter((p) => p.status === 'paid' && new Date(p.paid_at || p.created_at).getTime() >= since);
    return this.methods.map((m) => ({ method: m, label: PAY_LABELS[m], amount: paid.filter((p) => p.method === m).reduce((s, p) => s + +p.amount, 0), count: paid.filter((p) => p.method === m).length }));
  });
  pendingTotal = computed(() => this.all().filter((p) => p.status === 'pending').reduce((s, p) => s + +p.amount, 0));
  expTotal = computed(() => this.expenses().reduce((s, e) => s + +e.amount, 0));

  constructor() {
    this.loadPayments();
    this.api.get<any[]>('admin/payments/').subscribe((p) => this.all.set(p));
    this.loadExpenses();
  }
  loadPayments() {
    this.api.get<any[]>('admin/payments/', { method: this.method, status: this.status }).subscribe((p) => this.payments.set(p));
  }
  loadExpenses() {
    this.api.get<any[]>('admin/expenses/').subscribe((e) => this.expenses.set(e));
  }
  confirm(p: any) {
    this.api.post(`admin/payments/${p.id}/confirm/`, {}).subscribe({
      next: () => { this.loadPayments(); this.api.get<any[]>('admin/payments/').subscribe((x) => this.all.set(x)); this.toast.show('Payment confirmed'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  addExpense() {
    if (!this.exp.description || !this.exp.amount) return this.toast.show('Enter a description and amount', 'err');
    this.api.post('admin/expenses/', this.exp).subscribe({
      next: () => { this.exp = { ...this.exp, description: '', amount: null }; this.loadExpenses(); this.toast.show('Expense recorded'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  removeExpense(e: any) {
    this.api.delete(`admin/expenses/${e.id}/`).subscribe(() => this.loadExpenses());
  }
}
