import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Toast {
  readonly message = signal<{ text: string; kind: 'ok' | 'err' } | null>(null);
  private t: any;
  show(text: string, kind: 'ok' | 'err' = 'ok') {
    this.message.set({ text, kind });
    clearTimeout(this.t);
    this.t = setTimeout(() => this.message.set(null), 4000);
  }
}
