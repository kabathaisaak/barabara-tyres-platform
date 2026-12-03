import { Component, input } from '@angular/core';

/** Line drawings of spare parts, one per part category. */
@Component({
  selector: 'part-icon',
  template: `
    <svg viewBox="0 0 64 64" class="h-full w-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      @switch (cat()) {
        @case ('brakes') {
          <circle cx="30" cy="34" r="22" /><circle cx="30" cy="34" r="8" />
          @for (a of [0, 72, 144, 216, 288]; track a) { <circle cx="30" cy="22" r="1.6" fill="currentColor" [attr.transform]="'rotate(' + a + ' 30 34)'" /> }
          <path d="M44 12 a26 26 0 0 1 12 18 l-7 3 a19 19 0 0 0 -9 -14 z" fill="currentColor" stroke-width="2" />
        }
        @case ('batteries') {
          <rect x="8" y="20" width="48" height="32" rx="3" /><rect x="14" y="13" width="8" height="7" /><rect x="42" y="13" width="8" height="7" />
          <path d="M14 34h8M18 30v8M42 34h8" /><path d="M8 26h48" />
        }
        @case ('filters') {
          <ellipse cx="32" cy="14" rx="16" ry="5" /><path d="M16 14v36a16 5 0 0 0 32 0V14" />
          <path d="M16 24h32M16 30h32M16 36h32M16 42h32" stroke-width="2" /><circle cx="32" cy="14" r="4" />
        }
        @case ('suspension') {
          <path d="M32 4v12M26 4h12M32 48v12M24 60h16" /><rect x="26" y="34" width="12" height="16" rx="2" />
          <path d="M20 16l24 4-24 4 24 4-24 4 24 4" />
        }
        @case ('engine') {
          <path d="M28 4h8v6h-8z" /><path d="M24 10h16l-2 14H26z" /><path d="M22 24h20l-3 7H25z" fill="currentColor" stroke-width="2" />
          <path d="M28 31h8v16h-8z" /><path d="M32 47v7M32 54h8v4" />
        }
        @case ('lighting') {
          <path d="M8 18c14-6 26-6 30 0v28c-4 6-16 6-30 0z" /><circle cx="22" cy="32" r="7" />
          <path d="M44 22l14-4M44 32h14M44 42l14 4" />
        }
        @case ('clutch') {
          <circle cx="32" cy="32" r="26" /><circle cx="32" cy="32" r="9" />
          @for (a of [0, 60, 120, 180, 240, 300]; track a) { <rect x="29" y="12" width="6" height="8" rx="2" [attr.transform]="'rotate(' + a + ' 32 32)'" /> }
        }
        @case ('belts') {
          <circle cx="18" cy="40" r="12" /><circle cx="48" cy="20" r="9" /><circle cx="18" cy="40" r="3" /><circle cx="48" cy="20" r="2.5" />
          <path d="M8 32 L40 13 M28 48 L56 26" />
        }
        @case ('cooling') {
          <rect x="8" y="12" width="48" height="40" rx="3" /><path d="M8 20h48M8 44h48" />
          @for (x of [16, 22, 28, 34, 40, 46]; track x) { <path [attr.d]="'M' + x + ' 20v24'" stroke-width="2" /> }
          <path d="M56 16h4v6" />
        }
        @case ('electrical') {
          <circle cx="32" cy="32" r="24" /><path d="M35 12L22 35h10l-3 17 13-23H32z" fill="currentColor" stroke-width="2" />
        }
        @case ('body') {
          <path d="M6 40v-8l8-2 8-10h20l10 10 6 2v8z" /><circle cx="18" cy="42" r="6" fill="#1b1f23" /><circle cx="46" cy="42" r="6" fill="#1b1f23" />
          <path d="M24 22l-4 8h14v-8M38 22v8h10" stroke-width="2" />
        }
        @case ('transmission') {
          <circle cx="32" cy="32" r="10" />
          <path d="M28 6h8l1 7 6 3 6-4 6 6-4 6 3 6 7 1v8l-7 1-3 6 4 6-6 6-6-4-6 3-1 7h-8l-1-7-6-3-6 4-6-6 4-6-3-6-7-1v-8l7-1 3-6-4-6 6-6 6 4 6-3z" />
        }
        @case ('wheels') {
          <circle cx="32" cy="32" r="26" /><circle cx="32" cy="32" r="21" stroke-width="2" /><circle cx="32" cy="32" r="5" />
          @for (a of [0, 72, 144, 216, 288]; track a) { <path d="M30 26 L28 12 h8 L34 26" [attr.transform]="'rotate(' + a + ' 32 32)'" /> }
        }
        @default { <circle cx="32" cy="32" r="22" /> }
      }
    </svg>
  `,
  host: { class: 'block' },
})
export class PartIcon {
  cat = input('');
}
