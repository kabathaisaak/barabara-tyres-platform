import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toast } from './core/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    @if (toast.message(); as m) {
      <div role="status" class="fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-md rounded-lg px-4 py-3 text-sm font-medium shadow-lg sm:inset-x-auto sm:right-6"
           [class]="m.kind === 'ok' ? 'bg-asphalt text-white' : 'bg-brake text-white'">{{ m.text }}</div>
    }
  `,
})
export class App {
  toast = inject(Toast);
}
