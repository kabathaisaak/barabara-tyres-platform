import { Component, ElementRef, OnDestroy, afterNextRender, effect, input, signal, viewChild } from '@angular/core';
import type * as THREE from 'three';
import { TyreGraphic, tyreGeometry } from './tyre-graphic';

type Tread = 'car' | '4x4' | 'commercial' | 'motorcycle';
interface Col { z: number; w: number; f: number; o: number; sk: number }

/** Tread layouts: z and w in half-widths, f = block length as share of pitch, o = stagger, sk = sipe angle. */
const TREADS: Record<Tread, { n: number; depth: number; crown: number; cols: Col[] }> = {
  car: {
    n: 62, depth: 0.03, crown: 0.015,
    cols: [
      { z: -0.7, w: 0.32, f: 0.78, o: 0, sk: 0.35 },
      { z: -0.24, w: 0.36, f: 0.86, o: 0.5, sk: 0.1 },
      { z: 0.24, w: 0.36, f: 0.86, o: 0, sk: -0.1 },
      { z: 0.7, w: 0.32, f: 0.78, o: 0.5, sk: -0.35 },
    ],
  },
  '4x4': {
    n: 34, depth: 0.055, crown: 0.02,
    cols: [
      { z: -0.68, w: 0.56, f: 0.6, o: 0, sk: 0.25 },
      { z: -0.04, w: 0.5, f: 0.55, o: 0.5, sk: 0 },
      { z: 0.64, w: 0.58, f: 0.6, o: 0.22, sk: -0.25 },
    ],
  },
  commercial: {
    n: 84, depth: 0.04, crown: 0.01,
    cols: [
      { z: -0.68, w: 0.26, f: 0.93, o: 0, sk: 0 },
      { z: -0.23, w: 0.3, f: 0.93, o: 0.5, sk: 0 },
      { z: 0.23, w: 0.3, f: 0.93, o: 0, sk: 0 },
      { z: 0.68, w: 0.26, f: 0.93, o: 0.5, sk: 0 },
    ],
  },
  motorcycle: {
    n: 44, depth: 0.032, crown: 0.09,
    cols: [
      { z: -0.42, w: 0.42, f: 0.5, o: 0, sk: 0.6 },
      { z: 0.42, w: 0.42, f: 0.5, o: 0.5, sk: -0.6 },
    ],
  },
};

/** Camera poses the showcase viewer drifts through, forever. */
export const VIEWS = [
  { name: 'Angled', yaw: -0.6, pitch: 0.16 },
  { name: 'Sidewall', yaw: -0.04, pitch: 0.03 },
  { name: 'Side view', yaw: -1.57, pitch: 0 },
  { name: 'Tread', yaw: -1.47, pitch: 0.1 },
  { name: 'Tread from above', yaw: -1.15, pitch: 0.78 },
  { name: 'Low angle', yaw: 0.55, pitch: -0.22 },
];
const HOLD = 2.4, MOVE = 1.9, SEG = HOLD + MOVE;

const SIDE_OUT = 0.93; // radius where the sidewall meets the shoulder (overall radius = 1)
const NS = 18; // points along each sidewall

/**
 * Realistic 3D tyre on an alloy (or steel) wheel, built with three.js and drawn to the
 * proportions of its size: rim-to-sidewall ratio, section width and tread pattern change per size.
 * three.js is loaded on demand; without WebGL it falls back to the 2D drawing.
 */
@Component({
  selector: 'tyre-3d',
  imports: [TyreGraphic],
  template: `
    @if (failed()) {
      <tyre-graphic class="h-full w-full" [size]="size()" [category]="category()" [loadSpeed]="loadSpeed()" />
    } @else {
      <canvas #cv class="block h-full w-full" [class.cursor-grab]="views()" [style.touch-action]="views() ? 'pan-y' : null" role="img" [attr.aria-label]="'3D tyre, size ' + size()"></canvas>
    }
  `,
  host: { class: 'block', '(pointermove)': 'point($event)', '(pointerleave)': 'unpoint()', '(pointerdown)': 'grab($event)', '(pointerup)': 'release()', '(pointercancel)': 'release()' },
})
export class Tyre3D implements OnDestroy {
  size = input('185/60R15');
  category = input('');
  loadSpeed = input('');
  brand = input('WESTLANDS');
  /** Tread pattern name, e.g. 'Ultra A/T' or 'Dueler H/T 684': picks the tread blocks. */
  pattern = input('');
  /** Showcase mode: endlessly moves between the camera VIEWS and can be dragged round. */
  views = input(false);
  failed = signal(false);
  view = signal(0);

  private cv = viewChild<ElementRef<HTMLCanvasElement>>('cv');
  private T?: typeof THREE;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private pivot?: THREE.Group;
  private wheel?: THREE.Group;
  private still?: THREE.Group;
  private rimTex?: THREE.Texture;
  private raf = 0;
  private last = 0;
  private t = 0;
  private pop = 1;
  private speed = 0.9;
  private visible = true;
  private reduced = false;
  private observers: { disconnect(): void }[] = [];
  px = 0;
  py = 0;
  private yaw = -0.5;
  private pitch = 0.12;
  private dragging = false;
  private dragX = 0;
  private dragY = 0;
  private dYaw = 0;
  private dPitch = 0;
  private idle = 9;

  constructor() {
    afterNextRender(() => this.init());
    effect(() => {
      const s = this.size(), c = this.category(), l = this.loadSpeed(), b = this.brand(), pt = this.pattern();
      if (this.T) this.rebuild(s, c, l, b, pt);
    });
  }

  /** Jump the showcase to one of the VIEWS; it carries on moving from there. */
  show(i: number) {
    this.t = i * SEG;
    this.dYaw = this.dPitch = 0;
    this.view.set(i);
  }

  grab(e: PointerEvent) {
    if (!this.views() || e.button > 0) return;
    this.dragging = true;
    this.dragX = e.clientX;
    this.dragY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  release() {
    this.dragging = false;
    this.idle = 0;
  }

  point(e: PointerEvent) {
    if (this.dragging) {
      this.dYaw += (e.clientX - this.dragX) * 0.01;
      this.dPitch = Math.max(-1.1, Math.min(1.1, this.dPitch + (e.clientY - this.dragY) * 0.008));
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.idle = 0;
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.px = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.py = ((e.clientY - r.top) / r.height) * 2 - 1;
  }

  unpoint() {
    this.px = this.py = 0;
  }

  private async init() {
    const canvas = this.cv()?.nativeElement;
    if (!canvas) return;
    try {
      await Promise.all([document.fonts.load('40px Anton'), document.fonts.load('800 40px "Plus Jakarta Sans"')]).catch(() => {});
      const T = await import('three');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = T.SRGBColorSpace;
      const scene = new T.Scene();
      const pm = new T.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.85;
      pm.dispose();
      const camera = new T.PerspectiveCamera(26, 1, 0.1, 50);
      camera.position.set(0, 0.1, 5.4);
      const key = new T.DirectionalLight(0xffffff, 2.4);
      key.position.set(3, 4, 5);
      const warm = new T.DirectionalLight(0xffcc66, 1.6);
      warm.position.set(-4, 1.5, -2);
      scene.add(key, warm, new T.AmbientLight(0xffffff, 0.2));
      const pivot = new T.Group();
      scene.add(pivot);

      Object.assign(this, { T, renderer, scene, camera, pivot });
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

      const ro = new ResizeObserver(() => this.resize());
      ro.observe(canvas);
      const io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
      io.observe(canvas);
      this.observers.push(ro, io);
      this.resize();
      // photo of a real multi-spoke alloy, used as the wheel face on car and 4x4 tyres
      this.rimTex = await new T.TextureLoader().loadAsync('/img/rim-face.webp').catch(() => undefined);
      if (this.rimTex) {
        this.rimTex.colorSpace = T.SRGBColorSpace;
        this.rimTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        this.rimTex.userData['keep'] = true;
      }
      this.rebuild(this.size(), this.category(), this.loadSpeed(), this.brand(), this.pattern());
      this.last = performance.now();
      this.raf = requestAnimationFrame((n) => this.frame(n));
    } catch {
      this.failed.set(true);
    }
  }

  private resize() {
    const c = this.cv()?.nativeElement;
    if (!c || !this.renderer || !this.camera) return;
    const w = c.clientWidth || 1, h = c.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(now: number) {
    this.raf = requestAnimationFrame((n) => this.frame(n));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.visible || document.hidden || !this.pivot || !this.wheel) return;
    this.t += dt;
    const move = this.reduced ? 0 : 1;
    // roll: a burst of speed after each size change, easing back to a steady roll
    this.speed += ((0.9 * move) - this.speed) * Math.min(1, dt * 1.6);
    this.wheel.rotation.z -= this.speed * dt;
    this.pop = Math.min(1, this.pop + dt * 1.8);
    const ease = 1 - Math.pow(1 - this.pop, 3);
    let ty = -0.5 + move * 0.14 * Math.sin(this.t * 0.45) + this.px * 0.35;
    let tp = 0.12 + this.py * 0.18;
    if (this.views()) {
      // hold each view, glide to the next, loop for ever; a drag pauses the tour for a moment
      this.idle += dt;
      if (this.dragging || this.idle < 2.5) this.t -= dt;
      else {
        const k = Math.min(1, dt * 0.8);
        this.dYaw -= this.dYaw * k;
        this.dPitch -= this.dPitch * k;
      }
      const n = VIEWS.length, seg = Math.floor(this.t / SEG), loc = this.t - seg * SEG;
      const a = VIEWS[((seg % n) + n) % n], b = VIEWS[(((seg + 1) % n) + n) % n];
      const u = Math.max(0, (loc - HOLD) / MOVE), e = u * u * (3 - 2 * u);
      ty = a.yaw + (b.yaw - a.yaw) * e + move * 0.07 * Math.sin(this.t * 0.7) + this.dYaw;
      tp = a.pitch + (b.pitch - a.pitch) * e + this.dPitch;
      const shown = e > 0.5 ? (((seg + 1) % n) + n) % n : ((seg % n) + n) % n;
      if (shown !== this.view()) this.view.set(shown);
    }
    this.yaw += (ty - this.yaw) * Math.min(1, dt * (this.dragging ? 12 : 3));
    this.pitch += (tp - this.pitch) * Math.min(1, dt * (this.dragging ? 12 : 3));
    this.pivot.rotation.set(this.pitch, this.yaw + (1 - ease) * 0.9, 0);
    const s = (this.pivot.userData['scale'] as number) * (0.82 + 0.18 * ease);
    this.pivot.scale.setScalar(s);
    this.renderer!.render(this.scene!, this.camera!);
  }

  private rebuild(size: string, category: string, loadSpeed: string, brand: string, pattern = '') {
    const T = this.T!, pivot = this.pivot!;
    for (const g of [this.wheel, this.still]) if (g) { pivot.remove(g); dispose(g); }
    const tread: Tread = category === '4x4' || category === 'commercial' || category === 'motorcycle' ? category : 'car';
    const { sidewall, rim, width } = tyreGeometry(size);
    const R = rim / 2 + sidewall;
    const rimR = Math.min(0.78, rim / 2 / R);
    const hw = Math.min(0.42, Math.max(0.16, width / 2 / R));
    const spec = TREADS[treadFor(pattern, tread)];

    const wheel = new T.Group();
    const still = new T.Group();
    // ---- tyre carcass (lathe) with sidewall lettering ----
    const { pts, frontStart } = profile(T, rimR, hw, spec.depth, spec.crown);
    const tex = sidewallTextures(T, this.renderer!, pts.length, frontStart, rimR, brand, `${size.replace('R', ' R')} ${loadSpeed}`.trim(), tread === 'commercial' ? 'TUBELESS · STEEL BELTED' : 'TUBELESS · RADIAL');
    const lathe = new T.LatheGeometry(pts, 160);
    lathe.rotateX(Math.PI / 2);
    const rubber = new T.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 2.5, roughness: 0.86, metalness: 0 });
    wheel.add(new T.Mesh(lathe, rubber));

    // ---- tread blocks ----
    const blockMat = new T.MeshStandardMaterial({ color: 0x1e1f21, roughness: 0.9 });
    const count = spec.n * spec.cols.length;
    const blocks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), blockMat, count);
    const m = new T.Matrix4(), q = new T.Quaternion(), qs = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3();
    const Z = new T.Vector3(0, 0, 1), X = new T.Vector3(1, 0, 0);
    let k = 0;
    for (const c of spec.cols) {
      for (let i = 0; i < spec.n; i++) {
        const a = ((i + c.o) / spec.n) * Math.PI * 2;
        const zz = c.z * hw;
        const base = 1 - spec.depth - spec.crown * (c.z * c.z);
        const rc = base + spec.depth / 2 - 0.002;
        p.set(Math.cos(a) * rc, Math.sin(a) * rc, zz);
        q.setFromAxisAngle(Z, a).multiply(qs.setFromAxisAngle(X, c.sk));
        sc.set(spec.depth + 0.004, ((Math.PI * 2 * rc) / spec.n) * c.f, c.w * hw);
        blocks.setMatrixAt(k++, m.compose(p, q, sc));
      }
    }
    wheel.add(blocks);

    // ---- wheel ----
    const metal = new T.MeshStandardMaterial({ color: 0xe3e7eb, metalness: 0.7, roughness: 0.22, envMapIntensity: 1.6 });
    const dark = new T.MeshStandardMaterial({ color: 0x24282d, metalness: 0.7, roughness: 0.45, side: T.DoubleSide });
    const barrel = new T.CylinderGeometry(rimR * 0.99, rimR * 0.99, hw * 1.7, 72, 1, true);
    barrel.rotateX(Math.PI / 2);
    wheel.add(new T.Mesh(barrel, dark));
    const back = new T.Mesh(new T.CircleGeometry(rimR, 48), new T.MeshBasicMaterial({ color: 0x050505 }));
    back.position.z = -hw * 0.5;
    wheel.add(back);
    const lip = new T.Mesh(new T.TorusGeometry(rimR, 0.018, 12, 120), metal);
    lip.position.z = hw * 0.8;
    wheel.add(lip);
    const face = hw * 0.55;

    if (tread === 'commercial') {
      // painted steel wheel with hand holes and ten studs
      const paint = new T.MeshStandardMaterial({ color: 0xe9eaec, metalness: 0.35, roughness: 0.4 });
      const disc = new T.Mesh(cyl(T, rimR * 0.97, 0.03), paint);
      disc.position.z = face - 0.05;
      wheel.add(disc);
      const hole = new T.MeshBasicMaterial({ color: 0x0b0b0b });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, h = new T.Mesh(new T.CircleGeometry(rimR * 0.11, 28), hole);
        h.position.set(Math.cos(a) * rimR * 0.64, Math.sin(a) * rimR * 0.64, face - 0.03);
        wheel.add(h);
      }
      const hub = new T.Mesh(cyl(T, rimR * 0.3, 0.12), dark);
      hub.position.z = face;
      wheel.add(hub);
      studs(T, wheel, 10, rimR * 0.4, face + 0.02, metal);
    } else if (this.rimTex && tread !== 'motorcycle') {
      const photo = new T.Mesh(
        new T.CircleGeometry(rimR * 1.005, 96),
        new T.MeshStandardMaterial({ map: this.rimTex, emissive: 0xffffff, emissiveMap: this.rimTex, emissiveIntensity: 0.3, alphaTest: 0.5, metalness: 0.45, roughness: 0.3 }),
      );
      photo.position.z = face;
      wheel.add(photo);
    } else {
      // brake disc and calliper sit behind the spokes and do not turn
      const brake = new T.Mesh(cyl(T, rimR * 0.74, 0.035), new T.MeshStandardMaterial({ color: 0x8d9298, metalness: 0.9, roughness: 0.45 }));
      brake.position.z = -hw * 0.05;
      still.add(brake);
      const cal = new T.Mesh(new T.TorusGeometry(rimR * 0.66, rimR * 0.1, 12, 24, 0.95), new T.MeshStandardMaterial({ color: 0xe25d0e, metalness: 0.2, roughness: 0.32 }));
      cal.rotation.z = Math.PI * 0.6;
      cal.position.z = hw * 0.08;
      still.add(cal);

      const n = tread === 'motorcycle' ? 6 : tread === '4x4' ? 6 : 5;
      const wide = tread === '4x4' ? 1.35 : tread === 'motorcycle' ? 0.6 : 1;
      const shape = new T.Shape();
      const r0 = rimR * 0.27, r1 = rimR * 0.97, w0 = rimR * 0.13 * wide, w1 = rimR * 0.08 * wide;
      shape.moveTo(-w0, r0);
      shape.lineTo(-w1, r1);
      shape.quadraticCurveTo(0, r1 + rimR * 0.03, w1, r1);
      shape.lineTo(w0, r0);
      shape.closePath();
      const spokeGeo = new T.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3, curveSegments: 6 });
      for (let i = 0; i < n; i++) {
        const s = new T.Mesh(spokeGeo, metal);
        s.rotation.z = (i / n) * Math.PI * 2;
        s.position.z = face - 0.06;
        wheel.add(s);
        if (tread === 'car' && category === 'special') {
          const s2 = new T.Mesh(spokeGeo, metal);
          s2.rotation.z = s.rotation.z + Math.PI / n;
          s2.scale.set(0.6, 1, 1);
          s2.position.z = face - 0.06;
          wheel.add(s2);
        }
      }
      const hub = new T.Mesh(new T.CylinderGeometry(rimR * 0.3, rimR * 0.34, 0.09, 48), metal);
      hub.rotation.x = Math.PI / 2;
      hub.position.z = face;
      wheel.add(hub);
      studs(T, wheel, n === 6 ? 6 : 5, rimR * 0.2, face + 0.05, dark);
    }
    if (!this.rimTex || tread === 'commercial' || tread === 'motorcycle') {
      const cap = new T.Mesh(cyl(T, rimR * 0.11, 0.03), new T.MeshStandardMaterial({ color: 0x1a66e0, metalness: 0.3, roughness: 0.35 }));
      cap.position.z = face + 0.07;
      wheel.add(cap);
    }

    pivot.add(still, wheel);
    // bigger tyres (truck) appear bigger than boda boda tyres
    pivot.userData['scale'] = Math.max(0.8, Math.min(1, 0.8 + (0.2 * (R * 2 - 560)) / 520));
    this.wheel = wheel;
    this.still = still;
    this.pop = this.reduced ? 1 : 0;
    this.speed = this.reduced ? 0 : 7;
    if (this.reduced) this.renderer!.render(this.scene!, this.camera!);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.raf);
    this.observers.forEach((o) => o.disconnect());
    if (this.pivot) dispose(this.pivot);
    this.scene?.environment?.dispose();
    this.rimTex?.dispose();
    this.renderer?.dispose();
  }
}

/** Tread blocks follow the pattern name: A/T and M/T get chunky blocks, H/T and highway tyres get ribs. */
function treadFor(pattern: string, kind: Tread): Tread {
  const p = pattern.toUpperCase();
  if (kind === 'motorcycle' || kind === 'commercial') return kind;
  if (/\b(A\/T|M\/T|AT|MT|R\/T)\b|ALL[- ]TERRAIN|MUD|KO2|OPEN COUNTRY|BRAVO/.test(p)) return '4x4';
  if (/\b(H\/T|H\/L|HT)\b|HIGHWAY|COMMERCIO|LIGHT TRUCK/.test(p)) return 'car';
  return kind === '4x4' ? 'car' : kind;
}

function cyl(T: typeof THREE, r: number, h: number) {
  const g = new T.CylinderGeometry(r, r, h, 48);
  g.rotateX(Math.PI / 2);
  return g;
}

function studs(T: typeof THREE, g: THREE.Group, n: number, r: number, z: number, mat: THREE.Material) {
  const geo = new T.CylinderGeometry(0.022, 0.024, 0.05, 6);
  geo.rotateX(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / 2, s = new T.Mesh(geo, mat);
    s.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
    g.add(s);
  }
}

/** Cross-section of the tyre, from the back bead round the tread to the front bead. */
function profile(T: typeof THREE, rimR: number, hw: number, depth: number, crown: number) {
  const pts: THREE.Vector2[] = [];
  const r0 = rimR + 0.02, top = 1 - depth;
  const side = (t: number) => hw * (0.8 + 0.2 * Math.sin((t * Math.PI) / 2));
  for (let i = 0; i <= NS; i++) { const t = i / NS; pts.push(new T.Vector2(r0 + t * (SIDE_OUT - r0), -side(t))); }
  // shoulder: quadratic curve from sidewall top to tread edge
  const sh = (sgn: number, rev: boolean) => {
    const out: THREE.Vector2[] = [];
    const a = new T.Vector2(SIDE_OUT, sgn * hw), c = new T.Vector2(top - crown * 0.8, sgn * hw), b = new T.Vector2(top - crown * 0.7, sgn * hw * 0.82);
    for (let i = 1; i < 8; i++) {
      const t = i / 8, u = 1 - t;
      out.push(new T.Vector2(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y));
    }
    return rev ? out.reverse() : out;
  };
  pts.push(...sh(-1, false));
  for (let i = 0; i <= 12; i++) { const y = -0.82 + (1.64 * i) / 12; pts.push(new T.Vector2(top - crown * y * y, y * hw)); }
  pts.push(...sh(1, true));
  const frontStart = pts.length;
  for (let i = NS; i >= 0; i--) { const t = i / NS; pts.push(new T.Vector2(r0 + t * (SIDE_OUT - r0), side(t))); }
  return { pts, frontStart };
}

/** Colour and bump maps for the lathe: lettering on the front sidewall, mapped by the lathe's UVs. */
function sidewallTextures(T: typeof THREE, renderer: THREE.WebGLRenderer, n: number, frontStart: number, rimR: number, brand: string, sizeText: string, small: string) {
  const W = 2048, H = 1024;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cMap = mk(), cBump = mk();
  const map = cMap.getContext('2d')!, bump = cBump.getContext('2d')!;
  map.fillStyle = '#1d1e20'; map.fillRect(0, 0, W, H);
  bump.fillStyle = '#000'; bump.fillRect(0, 0, W, H);

  const r0 = rimR + 0.02;
  const band = SIDE_OUT - r0;
  const bandPx = (1 - frontStart / (n - 1)) * H; // rows 0..bandPx: rim → shoulder
  const rm = (r0 + SIDE_OUT) / 2;
  const hPx = W / (2 * Math.PI * rm), vPx = bandPx / band;
  const row = (r: number) => ((r - r0) / band) * bandPx;

  // rim protector ring and a fine line near the shoulder
  for (const [r, wdt, col, b] of [[r0 + band * 0.06, band * 0.05, '#2b2c2f', '#777'], [r0 + band * 0.9, band * 0.015, '#2b2c2f', '#555']] as const) {
    map.fillStyle = col; map.fillRect(0, row(r) - (wdt * vPx) / 2, W, wdt * vPx);
    bump.fillStyle = b; bump.fillRect(0, row(r) - (wdt * vPx) / 2, W, wdt * vPx);
  }
  const put = (txt: string, x: number, r: number, hU: number, font: string, col: string, b: string, spacing = 0) => {
    for (const [ctx, color] of [[map, col], [bump, b]] as const) {
      ctx.save();
      ctx.translate(x, row(r));
      ctx.scale(-1, -vPx / hPx); // letters face outwards and read clockwise
      ctx.font = `${font} ${hU * hPx}px ${font.includes('800') ? '"Plus Jakarta Sans", sans-serif' : 'Anton, Impact, sans-serif'}`;
      (ctx as any).letterSpacing = `${spacing * hU * hPx}px`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    }
  };
  const big = Math.min(0.13, band * 0.36);
  for (const f of [0.12, 0.62]) put(brand, f * W, r0 + band * 0.58, big, '400', '#eceef0', '#fff', 0.08);
  for (const f of [0.37, 0.87]) put(sizeText, f * W, r0 + band * 0.58, big * 0.72, '400', '#c9ccd0', '#ddd', 0.05);
  for (const f of [0.25, 0.75]) put(small, f * W, r0 + band * 0.26, big * 0.32, '800', '#8f949a', '#aaa', 0.2);

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tMap = new T.CanvasTexture(cMap), tBump = new T.CanvasTexture(cBump);
  tMap.colorSpace = T.SRGBColorSpace;
  for (const t of [tMap, tBump]) { t.anisotropy = aniso; t.wrapS = T.RepeatWrapping; }
  return { map: tMap, bump: tBump };
}

function dispose(root: THREE.Object3D) {
  root.traverse((o: any) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      for (const v of Object.values(m as object)) if (v && (v as any).isTexture && !(v as any).userData?.keep) (v as THREE.Texture).dispose();
      (m as THREE.Material).dispose();
    }
  });
}
