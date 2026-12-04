import { Component, ElementRef, OnDestroy, afterNextRender, input, signal, viewChild } from '@angular/core';

/** Poses the photo turntable drifts through, forever: tilt (deg), zoom and pan (share of the frame). */
export const PHOTO_VIEWS = [
  { name: 'Whole tyre', yaw: -16, pitch: 4, zoom: 1, x: 0, y: 0 },
  { name: 'Side view', yaw: 62, pitch: 2, zoom: 1.05, x: 0, y: 0 },
  { name: 'Sidewall', yaw: 14, pitch: 2, zoom: 1.45, x: -0.14, y: 0.05 },
  { name: 'Tread', yaw: -24, pitch: -4, zoom: 1.55, x: 0.15, y: 0 },
  { name: 'From above', yaw: 4, pitch: 18, zoom: 1.3, x: 0, y: 0.14 },
  { name: 'Low angle', yaw: 22, pitch: -14, zoom: 1.2, x: 0, y: -0.1 },
];
/** The same idea for spare parts: no tread or sidewall, so the views are named for any object. */
export const PART_VIEWS = [
  { name: 'Front', yaw: -14, pitch: 4, zoom: 1, x: 0, y: 0 },
  { name: 'Side view', yaw: 62, pitch: 2, zoom: 1.05, x: 0, y: 0 },
  { name: 'Close-up', yaw: 12, pitch: 3, zoom: 1.5, x: -0.12, y: 0.04 },
  { name: 'Other side', yaw: -58, pitch: -2, zoom: 1.05, x: 0, y: 0 },
  { name: 'From above', yaw: 4, pitch: 20, zoom: 1.2, x: 0, y: 0.1 },
  { name: 'Low angle', yaw: 20, pitch: -14, zoom: 1.15, x: 0, y: -0.08 },
];
type View = (typeof PHOTO_VIEWS)[number];
const HOLD = 2.4, MOVE = 1.9, SEG = HOLD + MOVE;

/**
 * The product's own photo shown in 3D: it tilts, zooms and pans through close-up views
 * in an endless loop, with a floor reflection and a light sweep. Drag to turn it yourself.
 */
@Component({
  selector: 'photo-3d',
  template: `
    <div #stage class="relative h-full w-full touch-pan-y cursor-grab select-none overflow-hidden [perspective:1100px]">
      <div #card class="absolute inset-[9%] will-change-transform [transform-style:preserve-3d]">
        <!-- stacked, darkened copies give the photo real depth, so turning it to the side shows a solid edge -->
        @for (d of depth; track d) {
          <img [src]="src()" alt="" aria-hidden="true" draggable="false" class="absolute inset-0 h-full w-full object-contain" [style.transform]="'translateZ(' + -d + 'px)'" [style.filter]="'brightness(' + (0.22 + d / 400) + ')'" />
        }
        <img [src]="src()" [alt]="alt()" draggable="false" class="relative h-full w-full object-contain drop-shadow-[0_22px_22px_rgba(15,30,50,0.28)]" />
        <div #shine class="pointer-events-none absolute inset-0 mix-blend-soft-light"></div>
      </div>
      <img [src]="src()" alt="" aria-hidden="true" draggable="false" class="pointer-events-none absolute inset-x-[9%] bottom-0 h-[16%] w-[82%] scale-y-[-1] object-contain object-top opacity-[0.12] blur-[1px] [mask-image:linear-gradient(to_bottom,transparent,black)]" />
    </div>
  `,
  host: {
    class: 'block',
    '(pointerdown)': 'grab($event)',
    '(pointermove)': 'drag($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'release()',
  },
})
export class Photo3D implements OnDestroy {
  src = input.required<string>();
  alt = input('');
  views = input<View[]>(PHOTO_VIEWS);
  view = signal(0);
  depth = Array.from({ length: 14 }, (_, i) => (i + 1) * 3);

  private card = viewChild<ElementRef<HTMLElement>>('card');
  private shine = viewChild<ElementRef<HTMLElement>>('shine');
  private raf = 0;
  private last = 0;
  private t = 0;
  private cur = { ...PHOTO_VIEWS[0] };
  private started = false;
  private dragging = false;
  private dx = 0;
  private dy = 0;
  private dYaw = 0;
  private dPitch = 0;
  private idle = 9;
  private reduced = false;

  constructor() {
    afterNextRender(() => {
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.last = performance.now();
      this.raf = requestAnimationFrame((n) => this.frame(n));
    });
  }

  show(i: number) {
    this.t = i * SEG;
    this.dYaw = this.dPitch = 0;
    this.view.set(i);
  }

  grab(e: PointerEvent) {
    if (e.button > 0) return;
    this.dragging = true;
    this.dx = e.clientX;
    this.dy = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  drag(e: PointerEvent) {
    if (!this.dragging) return;
    this.dYaw = Math.max(-55, Math.min(55, this.dYaw + (e.clientX - this.dx) * 0.35));
    this.dPitch = Math.max(-35, Math.min(35, this.dPitch - (e.clientY - this.dy) * 0.25));
    this.dx = e.clientX;
    this.dy = e.clientY;
    this.idle = 0;
  }

  release() {
    this.dragging = false;
    this.idle = 0;
  }

  private frame(now: number) {
    this.raf = requestAnimationFrame((n) => this.frame(n));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const card = this.card()?.nativeElement;
    if (!card || document.hidden) return;
    this.idle += dt;
    if (!this.dragging && this.idle > 2.5) {
      this.t += dt;
      const k = Math.min(1, dt * 0.8);
      this.dYaw -= this.dYaw * k;
      this.dPitch -= this.dPitch * k;
    }
    const V = this.views();
    if (!this.started) (this.cur = { ...V[0] }), (this.started = true);
    const n = V.length, seg = Math.floor(this.t / SEG), loc = this.t - seg * SEG;
    const ia = ((seg % n) + n) % n, ib = (ia + 1) % n;
    const a = V[ia], b = V[ib];
    const u = Math.max(0, (loc - HOLD) / MOVE), e = u * u * (3 - 2 * u);
    const sway = this.reduced ? 0 : Math.sin(this.t * 0.8) * 4;
    const mix = (k: 'yaw' | 'pitch' | 'zoom' | 'x' | 'y') => a[k] + (b[k] - a[k]) * e;
    const target = { yaw: mix('yaw') + sway + this.dYaw, pitch: mix('pitch') + this.dPitch, zoom: mix('zoom'), x: mix('x'), y: mix('y') };
    const f = Math.min(1, dt * (this.dragging ? 14 : 4));
    for (const k of Object.keys(target) as (keyof typeof target)[]) this.cur[k] += (target[k] - this.cur[k]) * f;
    const c = this.cur;
    card.style.transform = `translate(${-c.x * 100 * c.zoom}%, ${c.y * 100 * c.zoom}%) scale(${c.zoom}) rotateX(${c.pitch}deg) rotateY(${c.yaw}deg)`;
    const sh = this.shine()?.nativeElement;
    if (sh) sh.style.background = `linear-gradient(${100 + c.yaw * 2}deg, transparent 35%, rgba(255,255,255,0.55) 50%, transparent 65%)`;
    const shown = e > 0.5 ? ib : ia;
    if (shown !== this.view()) this.view.set(shown);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.raf);
  }
}
