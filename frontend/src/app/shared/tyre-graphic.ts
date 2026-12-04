import { Component, computed, input } from '@angular/core';

let uid = 0;

/** Parse a tyre size into sidewall height and rim diameter (mm) so the drawing is to scale. */
export function tyreGeometry(size: string): { sidewall: number; rim: number; width: number } {
  const s = (size || '').toUpperCase().replace(/\s/g, '');
  const metric = s.match(/^(\d{3})\/(\d{2})Z?R(\d{2}(?:\.\d)?)C?$/);
  if (metric) {
    const w = +metric[1], p = +metric[2], r = +metric[3];
    return { width: w, sidewall: (w * p) / 100, rim: r * 25.4 };
  }
  // Inch sizes: 7.50R16, 2.75-18, 4.00-8, 14.9-28 (section width ≈ sidewall height)
  const inch = s.match(/^(\d+(?:\.\d+)?)[-R](\d+(?:\.\d+)?)/);
  if (inch) {
    const w = +inch[1] * 25.4;
    return { width: w, sidewall: w * 0.95, rim: +inch[2] * 25.4 };
  }
  return { width: 185, sidewall: 111, rim: 381 };
}

/** Tyre drawn to the proportions of its size, with the size moulded into the sidewall.
 *  Tread style follows the category: car, 4x4 (chunky blocks), commercial (ribs), motorcycle (fine). */
@Component({
  selector: 'tyre-graphic',
  template: `
    <svg viewBox="0 0 400 400" class="h-full w-full" role="img" [attr.aria-label]="'Tyre ' + size()">
      <defs>
        <radialGradient [attr.id]="id + 'rim'" cx="42%" cy="38%" r="70%">
          <stop offset="0" stop-color="#f1f3f5" /><stop offset="1" stop-color="#7d868f" />
        </radialGradient>
        <radialGradient [attr.id]="id + 'side'" cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stop-color="#1c2024" /><stop offset="1" stop-color="#0e1012" />
        </radialGradient>
        <path [attr.id]="id + 'top'" [attr.d]="arc(g().textTop, true)" />
        <path [attr.id]="id + 'bot'" [attr.d]="arc(g().textBot, false)" />
      </defs>
      <g class="origin-center transition-transform duration-1000 ease-out" [style.transform]="'rotate(' + spin() + 'deg)'" style="transform-box: fill-box">
        <circle cx="200" cy="200" r="198" fill="#0b0d0f" />
        @switch (tread()) {
          @case ('4x4') {
            @for (a of blocks(30); track a) {
              <path d="M184,3 L216,3 L212,34 L188,34 Z" fill="#2c3238" [attr.transform]="'rotate(' + a + ' 200 200)'" />
              <rect x="195" y="34" width="10" height="8" rx="2" fill="#23282d" [attr.transform]="'rotate(' + (a + 6) + ' 200 200)'" />
            }
          }
          @case ('commercial') {
            @for (a of blocks(72); track a) {
              <rect x="196" y="4" width="8" height="26" rx="2" fill="#2a2f35" [attr.transform]="'rotate(' + a + ' 200 200)'" />
            }
            <circle cx="200" cy="200" r="183" fill="none" stroke="#0b0d0f" stroke-width="4" />
          }
          @case ('motorcycle') {
            @for (a of blocks(60); track a) {
              <rect x="195" y="5" width="10" height="16" rx="5" fill="#2a2f35" [attr.transform]="'rotate(' + a + ' 200 200)'" />
            }
          }
          @default {
            @for (a of blocks(48); track a) {
              <rect x="191" y="4" width="18" height="24" rx="3" fill="#2a2f35" [attr.transform]="'rotate(' + a + ' 200 200)'" />
              <rect x="196" y="28" width="8" height="8" rx="2" fill="#20252a" [attr.transform]="'rotate(' + (a + 3.75) + ' 200 200)'" />
            }
          }
        }
        <circle cx="200" cy="200" [attr.r]="g().treadIn" [attr.fill]="'url(#' + id + 'side)'" />
        <circle cx="200" cy="200" [attr.r]="g().treadIn" fill="none" stroke="#30363c" stroke-width="2" />
        <circle cx="200" cy="200" [attr.r]="g().rimR + 6" fill="none" stroke="#2c3237" stroke-width="3" />
        @if (showText()) {
          <text font-family="Anton, Impact, sans-serif" [attr.font-size]="g().font" letter-spacing="1.5" fill="#e6e9ec" text-anchor="middle">
            <textPath [attr.href]="'#' + id + 'top'" startOffset="50%">{{ top() }}</textPath>
          </text>
          @if (g().font > 13) {
            <text font-family="Plus Jakarta Sans, sans-serif" font-weight="700" [attr.font-size]="g().font * 0.5" letter-spacing="2" fill="#9aa3ab" text-anchor="middle">
              <textPath [attr.href]="'#' + id + 'bot'" startOffset="50%">{{ bottom() }}</textPath>
            </text>
          }
        }
        <circle cx="200" cy="200" [attr.r]="g().rimR" [attr.fill]="'url(#' + id + 'rim)'" />
        <circle cx="200" cy="200" [attr.r]="g().rimR * 0.88" fill="#3a4047" />
        @for (s of spokes; track s) {
          <path [attr.d]="spoke()" [attr.fill]="'url(#' + id + 'rim)'" [attr.transform]="'rotate(' + s + ' 200 200)'" />
        }
        <circle cx="200" cy="200" [attr.r]="g().rimR * 0.32" [attr.fill]="'url(#' + id + 'rim)'" stroke="#6b737b" stroke-width="2" />
        @for (s of spokes; track s) {
          <circle cx="200" [attr.cy]="200 - g().rimR * 0.19" [attr.r]="Math.max(2, g().rimR * 0.04)" fill="#59616a" [attr.transform]="'rotate(' + (s + 36) + ' 200 200)'" />
        }
        <circle cx="200" cy="200" [attr.r]="Math.max(4, g().rimR * 0.1)" fill="#1a66e0" />
      </g>
    </svg>
  `,
  host: { class: 'block' },
})
export class TyreGraphic {
  size = input('185/60R15');
  loadSpeed = input('');
  category = input('');
  spin = input(0);
  showText = input(true);
  brand = input('WESTLANDS');
  id = `tg${++uid}`;
  spokes = [0, 72, 144, 216, 288];
  Math = Math;

  tread = computed(() => {
    const c = this.category();
    if (c === '4x4' || c === 'commercial' || c === 'motorcycle') return c;
    return 'car';
  });
  /** Scale: outer tread edge at r=198; rim radius from real rim vs overall diameter. */
  g = computed(() => {
    const { sidewall, rim } = tyreGeometry(this.size());
    const overall = rim + 2 * sidewall;
    const treadIn = this.tread() === '4x4' ? 160 : this.tread() === 'motorcycle' ? 176 : 170;
    const rimR = Math.max(60, Math.min(treadIn - 26, (198 * rim) / overall));
    const band = treadIn - rimR;
    const font = Math.max(9, Math.min(24, band * 0.36));
    // top text sits outward of its path, bottom text inward of its path
    const textTop = rimR + 0.5 * (band - font) + 3;
    const textBot = treadIn - 0.5 * (band - font * 0.5) - 3;
    return { rimR, treadIn, font, textTop, textBot };
  });
  top = computed(() => `${this.brand()} · ${this.size()} ${this.loadSpeed()}`.trim());
  bottom = computed(() => 'TUBELESS · RADIAL · INSPECTED IN NAIROBI');
  spoke = computed(() => {
    const r = this.g().rimR * 0.86, w = this.g().rimR * 0.15;
    return `M${200 - w * 0.5},200 L${200 - w},${200 - r} Q200,${200 - r - w * 0.4} ${200 + w},${200 - r} L${200 + w * 0.5},200 Z`;
  });

  blocks(n: number) {
    return Array.from({ length: n }, (_, i) => (i * 360) / n);
  }
  /** Circular path for sidewall text; top arc reads left→right over the top. */
  arc(r: number, top: boolean) {
    return top ? `M ${200 - r},200 A ${r},${r} 0 0 1 ${200 + r},200` : `M ${200 - r},200 A ${r},${r} 0 0 0 ${200 + r},200`;
  }
}
