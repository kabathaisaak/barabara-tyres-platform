import { Component, computed, input } from '@angular/core';
import { kes } from '../core/format';

/** Horizontal bar rows: label, bar scaled to the largest value, value in its own column. */
@Component({
  selector: 'bar-list',
  template: `
    <div class="grid gap-2">
      @for (r of rows(); track r.label) {
        <div class="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,13rem)_1fr_auto]">
          <span class="truncate" [title]="r.label">{{ r.label }}</span>
          <span class="h-3 rounded-sm bg-panel"><span class="block h-3 rounded-sm" [class]="r.accent ? 'bg-road' : 'bg-asphalt'" [style.width.%]="max() ? (r.value / max()) * 100 : 0"></span></span>
          <span class="whitespace-nowrap text-right tabular-nums">{{ money() ? fmt(r.value) : r.value }}@if (r.sub) {<span class="ml-2 text-xs text-slate-500">{{ r.sub }}</span>}</span>
        </div>
      } @empty { <p class="text-sm text-slate-500">No data for this period.</p> }
    </div>
  `,
})
export class BarList {
  rows = input<{ label: string; value: number; sub?: string; accent?: boolean }[]>([]);
  money = input(true);
  max = computed(() => Math.max(0, ...this.rows().map((r) => r.value)));
  fmt = kes;
}
