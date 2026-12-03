import { Injectable, computed, effect, signal } from '@angular/core';

export interface CartLine {
  id: number;
  sku: string;
  name: string;
  detail: string;
  kind: 'tyre' | 'part';
  price: number;
  qty: number;
  available: number;
  fitNote?: string;
}

const KEY = 'westlands.cart';

@Injectable({ providedIn: 'root' })
export class Cart {
  readonly lines = signal<CartLine[]>(this.load());
  readonly count = computed(() => this.lines().reduce((s, l) => s + l.qty, 0));
  readonly subtotal = computed(() => this.lines().reduce((s, l) => s + l.qty * l.price, 0));
  readonly tyreCount = computed(() => this.lines().filter((l) => l.kind === 'tyre').reduce((s, l) => s + l.qty, 0));

  constructor() {
    effect(() => {
      try { localStorage.setItem(KEY, JSON.stringify(this.lines())); } catch {}
    });
  }

  private load(): CartLine[] {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  }

  add(p: any, qty: number, fitNote?: string) {
    const line: CartLine = {
      id: p.id, sku: p.sku, kind: p.kind, price: Number(p.price), available: p.available, qty,
      name: p.kind === 'tyre' ? `${p.brand} ${p.pattern}` : p.name,
      detail: p.kind === 'tyre' ? `${p.size} ${p.load_speed} · ${p.tyre_category_label}` : `${p.brand} · ${p.part_number}`,
      fitNote,
    };
    this.lines.update((ls) => {
      const found = ls.find((l) => l.id === p.id);
      if (found) return ls.map((l) => (l.id === p.id ? { ...l, qty: Math.min(l.qty + qty, p.available), available: p.available } : l));
      return [...ls, line];
    });
  }
  setQty(id: number, qty: number) {
    this.lines.update((ls) => ls.map((l) => (l.id === id ? { ...l, qty: Math.max(1, qty) } : l)));
  }
  remove(id: number) {
    this.lines.update((ls) => ls.filter((l) => l.id !== id));
  }
  clear() {
    this.lines.set([]);
  }
}
