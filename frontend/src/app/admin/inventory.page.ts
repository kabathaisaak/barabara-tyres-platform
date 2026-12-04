import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, apiError } from '../core/api.service';
import { KesPipe, kes } from '../core/format';
import { Toast } from '../core/toast.service';
import { Modal } from '../shared/modal';
import { TyreGraphic } from '../shared/tyre-graphic';
import { PartIcon } from '../shared/part-icon';

@Component({
  selector: 'inventory-page',
  imports: [FormsModule, DatePipe, KesPipe, Modal, TyreGraphic, PartIcon],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <h1 class="mr-auto text-4xl sm:text-5xl">Inventory</h1>
      <div class="flex gap-1 rounded-lg bg-white p-1 text-sm font-semibold">
        @for (t of tabs; track t.v) { <button class="rounded-md px-3 py-1.5" [class]="tab() === t.v ? 'bg-asphalt text-white' : ''" (click)="tab.set(t.v); t.v === 'moves' && loadMoves()">{{ t.l }}</button> }
      </div>
      <button class="btn-primary btn-sm" (click)="newProduct()">Add product</button>
    </div>

    @if (tab() === 'products') {
      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        @for (w of valuation(); track w.name) {
          <div class="kpi"><p class="text-xs text-slate-500">{{ w.name }}</p><p class="display text-lg font-extrabold">{{ w.units }} units</p><p class="text-xs text-slate-500">{{ w.value }} at cost</p></div>
        }
        <div class="kpi"><p class="text-xs text-slate-500">Below reorder level</p><p class="display text-lg font-extrabold text-flame-dark">{{ lowCount() }}</p></div>
      </div>
      <div class="mt-4 flex flex-wrap gap-2">
        <select class="input !mt-0 !w-36" [(ngModel)]="kind" (ngModelChange)="load()"><option value="">All products</option><option value="tyre">Tyres</option><option value="part">Spare parts</option></select>
        <input class="input !mt-0 !w-60" placeholder="Search SKU, name, size" [(ngModel)]="q" (keyup.enter)="load()" />
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" [(ngModel)]="lowOnly" class="h-4 w-4" /> Low stock only</label>
      </div>
      <div class="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>Image</th><th>SKU</th><th>Product</th><th>Category</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th>
            @for (w of warehouses(); track w.id) { <th class="num">{{ w.code }}</th> }
            <th class="num">Reserved</th><th class="num">Available</th><th></th></tr></thead>
          <tbody>
            @for (p of shown(); track p.id) {
              <tr [class.bg-red-50]="avail(p) <= p.reorder_level">
                <td class="w-14">
                  <button class="block h-12 w-12 overflow-hidden rounded-md bg-asphalt" (click)="edit(p)" [attr.aria-label]="'Image for ' + p.sku">
                    @if (p.image) { <img [src]="p.image" alt="" class="h-full w-full object-cover" /> }
                    @else if (p.kind === 'tyre') { <tyre-graphic class="h-full w-full" [size]="p.size" [category]="p.tyre_category" [showText]="false" /> }
                    @else { <part-icon class="block h-full w-full p-2.5 text-orange-400" [cat]="p.part_category" /> }
                  </button>
                </td>
                <td class="whitespace-nowrap font-mono text-xs">{{ p.sku }}</td>
                <td><b>{{ p.display_name }}</b>@if (p.inspection) {<span class="tag ml-1 bg-road/30">Grade {{ p.inspection.grade }} · {{ p.inspection.tread_depth_mm }} mm</span>}</td>
                <td class="whitespace-nowrap text-xs">{{ p.kind === 'tyre' ? p.tyre_category_label : p.part_category_label }}<br /><span class="text-slate-500">{{ p.origin }}</span></td>
                <td class="num">{{ p.cost | kes }}</td>
                <td class="num">{{ p.price | kes }}</td>
                <td class="num">{{ margin(p) }}%</td>
                @for (w of warehouses(); track w.id) { <td class="num">{{ p.stock[w.id]?.quantity ?? 0 }}</td> }
                <td class="num">{{ p.reserved }}</td>
                <td class="num font-bold">{{ avail(p) }}</td>
                <td class="whitespace-nowrap">
                  <button class="btn-ghost btn-sm" (click)="openAdjust(p, 'adjust')">Adjust</button>
                  <button class="btn-ghost btn-sm" (click)="openAdjust(p, 'transfer')">Transfer</button>
                  <button class="btn-ghost btn-sm" (click)="edit(p)">Edit</button>
                  @if (p.tyre_category === 'grade') { <button class="btn-ghost btn-sm" (click)="openInspection(p)">Inspection</button> }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else if (tab() === 'moves') {
      <div class="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
        <table class="tbl">
          <thead><tr><th>When</th><th>SKU</th><th>Product</th><th>Warehouse</th><th>Type</th><th class="num">Qty</th><th>Reference</th><th>Note</th></tr></thead>
          <tbody>
            @for (m of moves(); track m.id) {
              <tr><td class="whitespace-nowrap">{{ m.created_at | date: 'd MMM HH:mm' }}</td><td class="font-mono text-xs">{{ m.sku }}</td><td>{{ m.product_name }}</td><td>{{ m.warehouse_name }}</td><td>{{ m.kind_label }}</td>
                <td class="num font-semibold" [class]="m.quantity < 0 ? 'text-brake' : 'text-ok'">{{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}</td><td class="font-mono text-xs">{{ m.reference }}</td><td class="text-xs">{{ m.note }}</td></tr>
            } @empty { <tr><td colspan="8" class="py-8 text-center text-slate-500">No movements yet. Sales, receipts, transfers and workshop usage appear here.</td></tr> }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="mt-4 grid gap-3 md:grid-cols-3">
        @for (w of warehouses(); track w.id) {
          <div class="kpi"><p class="font-bold">{{ w.name }} <span class="text-xs text-slate-500">{{ w.code }}</span></p><p class="text-sm text-slate-600">{{ w.location }}</p><p class="mt-2 text-sm">{{ w.is_collection_point ? 'Customer collection point' : 'Storage only' }}</p></div>
        }
      </div>
    }

    @if (adj(); as a) {
      <ui-modal [title]="(a.mode === 'adjust' ? 'Adjust stock: ' : 'Transfer: ') + a.p.display_name" (close)="adj.set(null)">
        @if (a.mode === 'adjust') {
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="field">Warehouse<select class="input" [(ngModel)]="form.warehouse">@for (w of warehouses(); track w.id) {<option [ngValue]="w.id">{{ w.name }}</option>}</select></label>
            <label class="field">Change (+ or -)<input type="number" class="input" [(ngModel)]="form.quantity" /></label>
          </div>
          <label class="field mt-3">Reason<input class="input" [(ngModel)]="form.note" placeholder="Stock count, damage, found…" /></label>
        } @else {
          <div class="grid gap-3 sm:grid-cols-3">
            <label class="field">From<select class="input" [(ngModel)]="form.source">@for (w of warehouses(); track w.id) {<option [ngValue]="w.id">{{ w.code }} ({{ a.p.stock[w.id]?.quantity ?? 0 }})</option>}</select></label>
            <label class="field">To<select class="input" [(ngModel)]="form.target">@for (w of warehouses(); track w.id) {<option [ngValue]="w.id">{{ w.code }}</option>}</select></label>
            <label class="field">Quantity<input type="number" min="1" class="input" [(ngModel)]="form.quantity" /></label>
          </div>
        }
        <button class="btn-primary mt-4" (click)="saveAdjust(a)">Save</button>
      </ui-modal>
    }

    @if (editing(); as e) {
      <ui-modal [title]="e.id ? 'Edit ' + e.sku : 'New product'" [wide]="true" (close)="editing.set(null)">
        <div class="grid gap-3 sm:grid-cols-4">
          <label class="field">Type<select class="input" [(ngModel)]="e.kind" [disabled]="!!e.id"><option value="tyre">Tyre</option><option value="part">Spare part</option></select></label>
          <label class="field">SKU<input class="input" [(ngModel)]="e.sku" /></label>
          <label class="field">Brand<input class="input" [(ngModel)]="e.brand" /></label>
          <label class="field">Origin<select class="input" [(ngModel)]="e.origin"><option value="local">Local</option><option value="imported">Imported</option></select></label>
          @if (e.kind === 'tyre') {
            <label class="field">Category<select class="input" [(ngModel)]="e.tyre_category">@for (c of tyreCats; track c[0]) {<option [value]="c[0]">{{ c[1] }}</option>}</select></label>
            <label class="field">Pattern / model<input class="input" [(ngModel)]="e.pattern" /></label>
            <label class="field">Size<input class="input" [(ngModel)]="e.size" placeholder="185/60R15" /></label>
            <label class="field">Load/speed<input class="input" [(ngModel)]="e.load_speed" placeholder="88H" /></label>
            <label class="field">DOT (wwyy)<input class="input" [(ngModel)]="e.dot_code" maxlength="4" /></label>
            <label class="field sm:col-span-3">Warranty<input class="input" [(ngModel)]="e.warranty" /></label>
          } @else {
            <label class="field sm:col-span-2">Name<input class="input" [(ngModel)]="e.name" /></label>
            <label class="field">Category<select class="input" [(ngModel)]="e.part_category">@for (c of partCats; track c[0]) {<option [value]="c[0]">{{ c[1] }}</option>}</select></label>
            <label class="field">Part number<input class="input" [(ngModel)]="e.part_number" /></label>
            <label class="flex items-center gap-2 text-sm sm:col-span-4"><input type="checkbox" [(ngModel)]="e.universal_fit" /> Universal fit (no vehicle restriction)</label>
          }
          <label class="field">Price (KES, VAT incl.)<input type="number" class="input" [(ngModel)]="e.price" /></label>
          <label class="field">Cost (KES)<input type="number" class="input" [(ngModel)]="e.cost" /></label>
          <label class="field">Reorder level<input type="number" class="input" [(ngModel)]="e.reorder_level" /></label>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" [(ngModel)]="e.is_active" /> Active in shop</label>
        </div>
        @if (e.id) {
          <div class="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4">
            <div class="h-24 w-24 overflow-hidden rounded-lg bg-asphalt">
              @if (e.image) { <img [src]="e.image" alt="" class="h-full w-full object-cover" /> }
              @else if (e.kind === 'tyre') { <tyre-graphic class="h-full w-full" [size]="e.size" [category]="e.tyre_category" [showText]="false" /> }
            </div>
            <div class="text-sm">
              <p class="field">Product photo</p>
              <p class="text-xs text-slate-500">JPG or PNG, square works best. Without a photo, tyres show a drawing to scale.</p>
              <div class="mt-2 flex items-center gap-2">
                <label class="btn-dark btn-sm cursor-pointer">Upload photo<input type="file" accept="image/*" class="sr-only" (change)="uploadImage(e, $event)" /></label>
                @if (e.image) { <button class="btn-danger btn-sm" (click)="removeImage(e)">Remove</button> }
              </div>
            </div>
          </div>
        }
        @if (e.kind === 'part' && e.id) { <p class="mt-3 text-xs text-slate-500">Vehicle fitments are managed in Django admin (Products → Fitments).</p> }
        <button class="btn-primary mt-4" (click)="saveProduct(e)">Save product</button>
      </ui-modal>
    }

    @if (insp(); as i) {
      <ui-modal [title]="'Inspection record: ' + i.p.display_name" (close)="insp.set(null)">
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="field">Grade<select class="input" [(ngModel)]="i.f.grade"><option>A</option><option>B</option><option>C</option></select></label>
          <label class="field">Tread (mm)<input type="number" step="0.1" class="input" [(ngModel)]="i.f.tread_depth_mm" /></label>
          <label class="field">Status<select class="input" [(ngModel)]="i.f.status"><option value="pending">Pending</option><option value="passed">Passed</option><option value="failed">Failed</option></select></label>
          <label class="field sm:col-span-3">Physical condition<input class="input" [(ngModel)]="i.f.physical_condition" /></label>
          <label class="field sm:col-span-3">Sidewall condition<input class="input" [(ngModel)]="i.f.sidewall_condition" /></label>
          <label class="field sm:col-span-2">Repair history<input class="input" [(ngModel)]="i.f.repair_history" /></label>
          <label class="field">Origin<input class="input" [(ngModel)]="i.f.country_of_origin" /></label>
          <label class="field sm:col-span-2">Inspected by<input class="input" [(ngModel)]="i.f.inspected_by" /></label>
        </div>
        <button class="btn-primary mt-4" (click)="saveInspection(i)">Save inspection</button>
        @if (i.p.inspection) {
          <div class="mt-5 border-t border-line pt-4">
            <p class="field">Inspection photographs</p>
            <div class="mt-2 grid grid-cols-4 gap-2">@for (ph of i.p.inspection.photos; track ph.id) {<img [src]="ph.image" class="aspect-square rounded object-cover" [alt]="ph.caption" />}</div>
            <input type="file" accept="image/*" class="mt-2 text-sm" (change)="upload(i.p, $event)" />
          </div>
        }
      </ui-modal>
    }
  `,
})
export class InventoryPage {
  private api = inject(Api);
  private toast = inject(Toast);
  tabs = [{ v: 'products', l: 'Stock' }, { v: 'moves', l: 'Movements' }, { v: 'warehouses', l: 'Warehouses' }] as const;
  tab = signal<'products' | 'moves' | 'warehouses'>('products');
  products = signal<any[]>([]);
  warehouses = signal<any[]>([]);
  moves = signal<any[]>([]);
  adj = signal<any>(null);
  editing = signal<any>(null);
  insp = signal<any>(null);
  kind = ''; q = ''; lowOnly = false;
  form: any = {};
  tyreCats = [['new', 'Brand-new'], ['grade', 'Grade'], ['commercial', 'Commercial'], ['motorcycle', 'Motorcycle'], ['4x4', '4x4'], ['special', 'Special']];
  partCats = [['engine', 'Engine'], ['brakes', 'Brakes'], ['suspension', 'Suspension & steering'], ['electrical', 'Electrical'], ['filters', 'Filters & lubricants'], ['transmission', 'Transmission'], ['cooling', 'Cooling'], ['body', 'Body & accessories'], ['batteries', 'Batteries'], ['clutch', 'Clutch'], ['belts', 'Belts, hoses & bearings'], ['lighting', 'Lighting']];

  avail = (p: any) => p.on_hand - p.reserved;
  shown = () => (this.lowOnly ? this.products().filter((p) => this.avail(p) <= p.reorder_level) : this.products());
  lowCount = computed(() => this.products().filter((p) => this.avail(p) <= p.reorder_level).length);
  valuation = computed(() =>
    this.warehouses().map((w) => {
      const ps = this.products();
      return { name: w.name, units: ps.reduce((s, p) => s + (p.stock[w.id]?.quantity || 0), 0), value: kes(ps.reduce((s, p) => s + (p.stock[w.id]?.quantity || 0) * +p.cost, 0)) };
    }),
  );

  constructor() {
    this.api.get<any[]>('warehouses/').subscribe((w) => this.warehouses.set(w));
    this.load();
  }
  load() {
    this.api.get<any[]>('admin/products/', { kind: this.kind, q: this.q }).subscribe((p) => this.products.set(p));
  }
  loadMoves() {
    this.api.get<any[]>('admin/movements/').subscribe((m) => this.moves.set(m));
  }
  margin(p: any) {
    const net = +p.price / 1.16;
    return net ? Math.round(((net - +p.cost) / net) * 100) : 0;
  }
  openAdjust(p: any, mode: 'adjust' | 'transfer') {
    const ws = this.warehouses();
    this.form = { warehouse: ws[0]?.id, source: ws[1]?.id, target: ws[0]?.id, quantity: mode === 'adjust' ? 0 : 1, note: '' };
    this.adj.set({ p, mode });
  }
  saveAdjust(a: any) {
    const body = a.mode === 'adjust' ? { product: a.p.id, warehouse: this.form.warehouse, quantity: this.form.quantity, note: this.form.note } : { product: a.p.id, source: this.form.source, target: this.form.target, quantity: this.form.quantity };
    this.api.post(`admin/stock/${a.mode}/`, body).subscribe({
      next: () => { this.adj.set(null); this.load(); this.toast.show('Stock updated'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
  newProduct() {
    this.editing.set({ kind: 'tyre', sku: '', brand: '', origin: 'imported', tyre_category: 'new', pattern: '', size: '', load_speed: '', dot_code: '', warranty: 'Manufacturer warranty against defects, 5 years from DOT date', name: '', part_category: 'engine', part_number: '', universal_fit: false, price: 0, cost: 0, reorder_level: 4, is_active: true });
  }
  edit(p: any) {
    this.editing.set({ ...p });
  }
  saveProduct(e: any) {
    const body = { ...e };
    if (body.kind === 'tyre') body.name = `${body.brand} ${body.pattern}`;
    for (const k of ['image', 'stock', 'on_hand', 'reserved', 'inspection', 'fitments', 'available', 'compatible', 'display_name', 'manufactured', 'tyre_category_label', 'part_category_label']) delete body[k];
    const req = e.id ? this.api.patch(`admin/products/${e.id}/`, body) : this.api.post('admin/products/', body);
    req.subscribe({ next: () => { this.editing.set(null); this.load(); this.toast.show('Product saved'); }, error: (err) => this.toast.show(apiError(err), 'err') });
  }
  uploadImage(e: any, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    this.api.post(`admin/products/${e.id}/image/`, fd).subscribe({
      next: (r) => { this.editing.set({ ...e, image: r.image }); this.load(); this.toast.show('Photo uploaded'); },
      error: (err) => this.toast.show(apiError(err), 'err'),
    });
  }
  removeImage(e: any) {
    this.api.delete(`admin/products/${e.id}/image/`).subscribe(() => { this.editing.set({ ...e, image: null }); this.load(); this.toast.show('Photo removed'); });
  }
  openInspection(p: any) {
    const i = p.inspection || {};
    this.insp.set({ p, f: { grade: i.grade || 'A', tread_depth_mm: i.tread_depth_mm || '', status: i.status || 'pending', physical_condition: i.physical_condition || '', sidewall_condition: i.sidewall_condition || '', repair_history: i.repair_history || 'None known', country_of_origin: i.country_of_origin || 'Japan', inspected_by: i.inspected_by || '' } });
  }
  saveInspection(i: any) {
    this.api.put(`admin/products/${i.p.id}/inspection/`, i.f).subscribe({ next: () => { this.insp.set(null); this.load(); this.toast.show('Inspection saved'); }, error: (e) => this.toast.show(apiError(e), 'err') });
  }
  upload(p: any, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    this.api.post(`admin/products/${p.id}/photos/`, fd).subscribe({
      next: (ph) => { p.inspection.photos.push(ph); this.insp.set({ ...this.insp() }); this.toast.show('Photo uploaded'); },
      error: (e) => this.toast.show(apiError(e), 'err'),
    });
  }
}
