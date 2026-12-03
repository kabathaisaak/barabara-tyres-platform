import { Pipe, PipeTransform } from '@angular/core';

export function kes(v: any): string {
  const n = Number(v ?? 0);
  return 'KES ' + Math.round(n).toLocaleString('en-KE');
}

@Pipe({ name: 'kes' })
export class KesPipe implements PipeTransform {
  transform(v: any): string {
    return kes(v);
  }
}

export const PAY_LABELS: Record<string, string> = { mpesa: 'M-Pesa', card: 'Card', cash: 'Cash', bank: 'Bank transfer' };

export function phoneDisplay(p: string): string {
  return p?.startsWith('254') ? '0' + p.slice(3) : p;
}
