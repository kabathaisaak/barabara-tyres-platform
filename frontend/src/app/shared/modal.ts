import { Component, input, output } from '@angular/core';

@Component({
  selector: 'ui-modal',
  template: `
    <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-8" (click)="close.emit()">
      <div class="w-full rounded-xl bg-white shadow-2xl" [class]="wide() ? 'max-w-5xl' : 'max-w-xl'" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
        <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 class="text-xl font-extrabold">{{ title() }}</h2>
          <button class="btn-ghost btn-sm" (click)="close.emit()" aria-label="Close">✕</button>
        </div>
        <div class="p-5"><ng-content /></div>
      </div>
    </div>
  `,
})
export class Modal {
  title = input('');
  wide = input(false);
  close = output<void>();
}
