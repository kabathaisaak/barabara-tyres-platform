import { Component, computed, input } from '@angular/core';

/** Large tyre drawing whose moulded sidewall lettering shows the size being searched. */
@Component({
  selector: 'tyre-graphic',
  template: `
    <svg viewBox="0 0 400 400" class="h-full w-full" role="img" [attr.aria-label]="'Tyre ' + size()">
      <defs>
        <radialGradient id="rimg" cx="42%" cy="38%" r="70%">
          <stop offset="0" stop-color="#f1f3f5" /><stop offset="1" stop-color="#7d868f" />
        </radialGradient>
        <radialGradient id="sideg" cx="50%" cy="50%" r="50%">
          <stop offset="0.6" stop-color="#1a1d20" /><stop offset="1" stop-color="#0e1012" />
        </radialGradient>
        <path id="swTop" d="M 48,200 A 152,152 0 0 1 352,200" />
        <path id="swBot" d="M 62,200 A 138,138 0 0 0 338,200" />
      </defs>
      <g class="origin-center transition-transform duration-700 ease-out" [style.transform]="'rotate(' + spin() + 'deg)'" style="transform-box: fill-box">
        <circle cx="200" cy="200" r="196" fill="#0b0d0f" />
        @for (a of blocks; track a) {
          <rect x="191" y="4" width="18" height="24" rx="3" fill="#2a2f35" [attr.transform]="'rotate(' + a + ' 200 200)'" />
          <rect x="196" y="28" width="8" height="10" rx="2" fill="#20252a" [attr.transform]="'rotate(' + (a + 4) + ' 200 200)'" />
        }
        <circle cx="200" cy="200" r="172" fill="url(#sideg)" />
        <circle cx="200" cy="200" r="172" fill="none" stroke="#30363c" stroke-width="2" />
        <circle cx="200" cy="200" r="132" fill="none" stroke="#2c3237" stroke-width="3" />
        <text font-family="Archivo, sans-serif" font-weight="800" font-size="22" letter-spacing="2" fill="#e6e9ec" text-anchor="middle">
          <textPath href="#swTop" startOffset="50%">{{ top() }}</textPath>
        </text>
        <text font-family="Archivo, sans-serif" font-weight="700" font-size="12" letter-spacing="3" fill="#9aa3ab" text-anchor="middle">
          <textPath href="#swBot" startOffset="50%">{{ bottom() }}</textPath>
        </text>
        <circle cx="200" cy="200" r="118" fill="url(#rimg)" />
        <circle cx="200" cy="200" r="104" fill="#3a4047" />
        @for (s of spokes; track s) {
          <path d="M188,200 L182,104 Q200,96 218,104 L212,200 Z" fill="url(#rimg)" [attr.transform]="'rotate(' + s + ' 200 200)'" />
        }
        <circle cx="200" cy="200" r="38" fill="url(#rimg)" stroke="#6b737b" stroke-width="2" />
        @for (s of spokes; track s) {
          <circle cx="200" cy="178" r="5" fill="#59616a" [attr.transform]="'rotate(' + (s + 36) + ' 200 200)'" />
        }
        <circle cx="200" cy="200" r="12" fill="#ffc400" />
      </g>
    </svg>
  `,
  host: { class: 'block' },
})
export class TyreGraphic {
  size = input('185/60R15');
  loadSpeed = input('');
  spin = input(0);
  blocks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  spokes = [0, 72, 144, 216, 288];
  top = computed(() => `WESTLANDS · ${this.size()} ${this.loadSpeed()}`.trim());
  bottom = computed(() => 'TUBELESS · RADIAL · INSPECTED IN NAIROBI');
}
