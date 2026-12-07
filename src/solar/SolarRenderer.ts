import type { EarthEngine } from '../engine/EarthEngine';
import { DISC_RADIUS, EARTH_RADIUS } from '../geo/AzimuthalEquidistant';
import { darkness, solarPosition } from './astronomy';
export interface SolarAppearance { time: number; opacity: number; twilight: boolean }
type View = NonNullable<ReturnType<EarthEngine['weatherViewport']>>;
function same(a: View | null, b: View) {
  if (!a || a.mode !== b.mode || a.width !== b.width || a.height !== b.height) return false;
  if (a.mode === 'ae') return Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.right - b.right) + Math.abs(a.bottom - b.bottom) < Math.max(1, Math.abs(b.right - b.left)) * 1e-7;
  const x = a.key.split(',').map(Number), y = b.key.split(',').map(Number);
  return x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < (i >= 12 ? .02 : 1e-8));
}
/** Screen raster only; all geographic rays come from the existing Cesium/AE engine.
 * No native lighting/clock mutation, so other time-dependent layers stay independent. */
export class SolarRenderer {
  private canvas = document.createElement('canvas');
  private source = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private view: View | null = null;
  private target: View | null = null;
  private vectors: Float32Array | null = null;
  private image: ImageData | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private work = 0;
  private generation = 0;
  private destroyed = false;
  private removeRender: () => void;
  private observer: ResizeObserver;
  private paintedTime = 0;
  private builds = 0;
  private lastBuildMs = 0;
  private lastShadeMs = 0;
  private lut: Uint8ClampedArray | null = null;
  private lutKey = '';
  constructor(private host: HTMLDivElement, private engine: EarthEngine, private appearance: SolarAppearance) {
    this.canvas.className = 'solar-field'; this.ctx = this.canvas.getContext('2d')!; host.append(this.canvas);
    this.removeRender = engine.viewer.scene.postRender.addEventListener(() => this.check());
    this.observer = new ResizeObserver(() => this.check()); this.observer.observe(host);
    if (import.meta.env.DEV) (host as HTMLDivElement & { __solarDiagnostics?: () => unknown }).__solarDiagnostics = () => ({ view: this.view, target: this.target, building: !!this.work || !!this.timer, paintedTime: this.paintedTime, builds: this.builds, buildMs: this.lastBuildMs, shadeMs: this.lastShadeMs, sun: solarPosition(this.appearance.time), pixels: this.vectors ? this.vectors.length / 3 : 0 });
    this.check();
  }
  set(appearance: SolarAppearance) {
    // In live mode the clock ticks every second, but the terminator moves only
    // ~0.004° in that time. Re-shading less often keeps the map responsive.
    if (appearance.opacity === this.appearance.opacity && appearance.twilight === this.appearance.twilight && Math.abs(appearance.time - this.appearance.time) < 1500) { this.appearance = appearance; return; }
    this.appearance = appearance; this.shade();
  }
  private shadeLut() {
    const key = `${this.appearance.opacity}/${this.appearance.twilight}`;
    if (this.lut && this.lutKey === key) return this.lut;
    const table = new Uint8ClampedArray(1025);
    for (let i = 0; i <= 1024; i++) {
      const altitude = Math.asin(-1 + i / 512) * 180 / Math.PI;
      table[i] = Math.round(255 * this.appearance.opacity * darkness(altitude, this.appearance.twilight));
    }
    this.lut = table; this.lutKey = key;
    return table;
  }
  private check() {
    if (this.destroyed) return;
    const next = this.engine.weatherViewport(); if (!next) return;
    if (same(this.target, next)) return;
    this.target = next; this.generation++; cancelAnimationFrame(this.work); this.work = 0; clearTimeout(this.timer);
    if (this.view?.mode === 'ae' && next.mode === 'ae') this.draw(next);
    else this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Erster Aufbau sofort; nur laufende Kameraänderungen werden kurz entprellt.
    // Ohne vorhandenes Bild zeigt eine grobe Vorschau sofort einen Schatten;
    // die feine Version folgt wenige Frames später.
    const preview = !this.vectors || this.view?.mode !== next.mode;
    this.timer = setTimeout(() => { this.timer = undefined; this.build(next, preview); }, this.view ? 100 : 0);
  }
  /** AE in plan view is an affine screen→plane mapping. Computing every ray via
   * Cesium (getPickRay) for ~90k pixels took seconds; this does it directly. */
  private rowAE(view: View, width: number, height: number, row: number, vectors: Float32Array) {
    const dx = (view.right - view.left) / width, dy = (view.bottom - view.top) / height;
    for (let x = 0; x < width; x++) {
      const px = view.left + (x + .5) * dx, py = view.top + (row + .5) * dy;
      const rho = Math.hypot(px, py);
      if (rho > DISC_RADIUS) continue;
      const i = (row * width + x) * 3;
      if (rho < 1e-6) { vectors[i] = 0; vectors[i + 1] = 0; vectors[i + 2] = 1; continue; }
      const c = rho / EARTH_RADIUS, s = Math.sin(c) / rho;
      // Forward projection is x=r·sin(lon), y=-r·cos(lon); the matching
      // Earth-centred unit vector is therefore (-y·s, x·s, cos c), not
      // (x·s, -y·s). Swapping those rotates the terminator by 90°.
      vectors[i] = -py * s; vectors[i + 1] = px * s; vectors[i + 2] = Math.cos(c);
    }
  }
  private build(view: View, preview = false) {
    const startedAt = performance.now();
    const generation = this.generation;
    // The terminator is a smooth boundary, so a modest raster upscaled by the
    // browser looks identical to a full-resolution one but costs far less.
    const maxPixels = preview ? 9000 : (view.mode === 'ae' ? 32000 : 90000);
    const scale = Math.min(1, (view.mode === 'ae' ? 480 : 260) / view.width, Math.sqrt(maxPixels / (view.width * view.height)));
    const width = Math.max(2, Math.ceil(view.width * scale)), height = Math.max(2, Math.ceil(view.height * scale));
    const vectors = new Float32Array(width * height * 3); vectors.fill(NaN);
    let row = 0;
    const chunk = () => {
      this.work = 0; if (this.destroyed || generation !== this.generation) return;
      const started = performance.now();
      do {
        if (view.mode === 'ae') this.rowAE(view, width, height, row, vectors);
        else for (let x = 0; x < width; x++) {
          const p = this.engine.weatherGeographic((x + .5) / width * view.width, (row + .5) / height * view.height);
          if (!p) continue;
          const lon = p.lon * Math.PI / 180, lat = p.lat * Math.PI / 180, c = Math.cos(lat), i = (row * width + x) * 3;
          vectors[i] = c * Math.cos(lon); vectors[i + 1] = c * Math.sin(lon); vectors[i + 2] = Math.sin(lat);
        }
        row++;
      } while (row < height && performance.now() - started < (preview ? 1000 : view.mode === 'ae' ? 12 : 4));
      if (row < height) this.work = requestAnimationFrame(chunk);
      else {
        this.vectors = vectors; this.source.width = width; this.source.height = height;
        this.image = this.source.getContext('2d')!.createImageData(width, height);
        // Colour is constant; only alpha changes with the sun. Fill RGB once.
        for (let j = 0; j < this.image.data.length; j += 4) { this.image.data[j] = 4; this.image.data[j + 1] = 10; this.image.data[j + 2] = 24; }
        this.view = view; this.builds++; this.lastBuildMs = performance.now() - startedAt; this.shade();
        if (preview) this.timer = setTimeout(() => { this.timer = undefined; if (!this.destroyed && this.generation === generation) this.build(view); }, 70);
      }
    };
    this.work = requestAnimationFrame(chunk);
  }
  private shade() {
    if (!this.vectors || !this.image || !this.view || this.destroyed) return;
    const shadeStarted = performance.now();
    const s = solarPosition(this.appearance.time).vector, d = this.image.data, lut = this.shadeLut();
    const v = this.vectors, sx = s[0], sy = s[1], sz = s[2];
    for (let i = 0, j = 3; i < v.length; i += 3, j += 4) {
      if (v[i] !== v[i]) { d[j] = 0; continue; }
      const k = (v[i] * sx + v[i + 1] * sy + v[i + 2] * sz + 1) * 512 | 0;
      d[j] = lut[k < 0 ? 0 : k > 1024 ? 1024 : k];
    }
    this.source.getContext('2d')!.putImageData(this.image, 0, 0); this.paintedTime = this.appearance.time; this.lastShadeMs = performance.now() - shadeStarted;
    this.draw(this.engine.weatherViewport() ?? this.view);
  }
  private draw(next: View) {
    if (!this.view || !this.image) return;
    if (this.canvas.width !== next.width || this.canvas.height !== next.height) { this.canvas.width = next.width; this.canvas.height = next.height; }
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.imageSmoothingEnabled = true;
    const a = this.view;
    if (a.mode === 'ae' && next.mode === 'ae') {
      this.ctx.drawImage(this.source, (a.left - next.left) / (next.right - next.left) * next.width, (next.top - a.top) / (next.top - next.bottom) * next.height,
        (a.right - a.left) / (next.right - next.left) * next.width, (a.top - a.bottom) / (next.top - next.bottom) * next.height);
    } else if (same(a, next)) this.ctx.drawImage(this.source, 0, 0, next.width, next.height);
  }
  destroy() {
    this.destroyed = true; this.generation++; clearTimeout(this.timer); cancelAnimationFrame(this.work);
    this.observer.disconnect(); this.removeRender(); this.canvas.remove(); this.vectors = null; this.image = null;
    if (import.meta.env.DEV) delete (this.host as HTMLDivElement & { __solarDiagnostics?: unknown }).__solarDiagnostics;
  }
}
