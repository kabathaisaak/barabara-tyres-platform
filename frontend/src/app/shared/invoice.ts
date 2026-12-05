import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { KesPipe, phoneDisplay } from '../core/format';

/** Invoice (orders) or receipt (job cards), printable. */
@Component({
  selector: 'doc-invoice',
  imports: [KesPipe, DatePipe],
  template: `
    @let d = doc();
    <div class="rounded-lg border border-line bg-white p-5 text-sm print:border-0">
      <div class="flex flex-wrap justify-between gap-4 border-b border-line pb-4">
        <div>
          <p class="display text-xl font-extrabold">Express Services Auto Care Westlands Ltd</p>
          <p class="text-slate-500">Waiyaki Way, Westlands, Nairobi · KRA PIN P000000000X (sample)</p>
        </div>
        <div class="text-right">
          <p class="display text-lg font-extrabold">{{ kind() === 'order' ? 'Tax invoice' : d.status === 'closed' ? 'Receipt' : 'Job card estimate' }} {{ kind() === 'order' ? d.invoice_number : d.status === 'closed' ? d.receipt_number : d.number }}</p>
          <p class="text-slate-500">{{ d.created_at | date: 'd MMM y, HH:mm' }}</p>
        </div>
      </div>
      <div class="grid gap-2 py-3 sm:grid-cols-2">
        <p><span class="text-slate-500">Billed to</span><br /><b>{{ d.customer_name }}</b> · {{ phone(d.customer_phone) }}</p>
        <p class="sm:text-right"><span class="text-slate-500">{{ kind() === 'order' ? 'Order' : 'Job card' }}</span><br /><b>{{ d.number }}</b>
          @if (kind() === 'job' && d.vehicle_label) { · {{ d.vehicle_label }} }</p>
      </div>
      <div class="overflow-x-auto">
        <table class="tbl">
          <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Amount</th></tr></thead>
          <tbody>
            @if (kind() === 'order') {
              @for (i of d.items; track i.id) {
                <tr><td>{{ i.description }}@if (i.warranty) {<br /><span class="text-xs text-slate-500">{{ i.warranty }}</span>}</td><td class="num">{{ i.quantity }}</td><td class="num">{{ i.unit_price | kes }}</td><td class="num">{{ i.line_total | kes }}</td></tr>
              }
              @if (+d.delivery_fee) { <tr><td>Delivery</td><td class="num">1</td><td class="num">{{ d.delivery_fee | kes }}</td><td class="num">{{ d.delivery_fee | kes }}</td></tr> }
            } @else {
              @for (s of d.services; track s.id) { <tr><td>{{ s.name }}</td><td class="num">{{ s.quantity }}</td><td class="num">{{ s.unit_price | kes }}</td><td class="num">{{ s.line_total | kes }}</td></tr> }
              @for (p of d.parts; track p.id) { <tr><td>{{ p.name }}</td><td class="num">{{ p.quantity }}</td><td class="num">{{ p.unit_price | kes }}</td><td class="num">{{ p.line_total | kes }}</td></tr> }
              @if (+d.labour_extra) { <tr><td>Additional labour</td><td class="num">1</td><td class="num">{{ d.labour_extra | kes }}</td><td class="num">{{ d.labour_extra | kes }}</td></tr> }
            }
          </tbody>
          <tfoot>
            <tr><td colspan="3" class="num text-slate-500">VAT 16% included</td><td class="num text-slate-500">{{ vat(d.total) | kes }}</td></tr>
            <tr><td colspan="3" class="num font-bold">Total</td><td class="num display text-base font-extrabold">{{ d.total | kes }}</td></tr>
          </tfoot>
        </table>
      </div>
      <p class="mt-3 text-slate-600">
        Payment: <b>{{ d.payment_status === 'paid' ? 'Paid' : 'Pending' }}</b>
        @for (p of d.payments; track p.id) { @if (p.status === 'paid') { · {{ p.method_label }} {{ p.reference }} } }
      </p>
      <p class="mt-2 text-xs text-slate-500">New tyres carry the manufacturer's warranty against defects for 5 years from the DOT date. Grade tyres carry a 14-day fitment warranty. Keep this document for warranty claims.</p>
    </div>
  `,
})
export class InvoiceDoc {
  doc = input.required<any>();
  kind = input<'order' | 'job'>('order');
  phone = phoneDisplay;
  vat(t: any) {
    return (Number(t) * 16) / 116;
  }
}
