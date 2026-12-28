/** Helpers for real-time canvas games: crisp scaled canvas, frame loop, keyboard and touch input. */
import { useEffect, useRef } from 'preact/hooks';

export interface Cv {
  el: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
}

/** Sets up a canvas with logical size w×h (scaled for the device pixel ratio). */
export function useCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cv = useRef<Cv | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const g = el.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    cv.current = { el, g, w, h };
  }, [w, h]);
  return { ref, cv };
}

// ------------------------------------------------------------------ a sharp picture, if the computer can keep up
/** The most pixels a game may draw for one frame. There is no limit at first. If a computer cannot keep up,
 *  the limit comes down and the picture gets a little softer, because a game must never get slower instead. */
let limit = Infinity;
const LEAST = 900_000, pictures = new Map<() => void, number>(), again = new Map<() => void, () => void>();   // the pixels of each picture, and how to size it again
let sizing: (() => void) | null = null;
const managed = new Map<string, number>(), game = () => location.hash.split('?')[0];   // what this computer managed in each game

/** pixels to draw for each CSS pixel of a picture that is w × h large */
export function sharp(w: number, h: number, max = 2) {
  const area = Math.max(1, w * h), k = Math.min(max, window.devicePixelRatio || 1, Math.sqrt(limit / area));
  if (sizing) pictures.set(sizing, area * k * k);
  return k;
}

/** Calls `fit` now, whenever `el` changes its size and whenever sharp() has a new answer. Returns the way to stop it. */
export function onFit(el: HTMLElement, fit: () => void): () => void {
  const run = () => { sizing = fit; try { fit(); } finally { sizing = null; } };
  if (!pictures.size) limit = managed.get(game()) ?? Infinity;
  pictures.set(fit, 0); again.set(fit, run);
  const ro = new ResizeObserver(run); ro.observe(el); run();
  return () => { ro.disconnect(); pictures.delete(fit); again.delete(fit); };
}

/** Watches the time between frames and lowers the limit if they come too slowly. */
export class Watch {
  private times: number[] = []; private sum = 0; private rest = 10; private before = 0; private old = Infinity; private off = false;
  frame(ms: number) {
    if (this.off || !pictures.size) return;
    if (this.rest > 0) { this.rest--; return; }          // the first frames after a change say nothing
    if (ms < 400) { this.times.push(ms); this.sum += ms; }   // longer ones are a hiccup or a hidden window
    if (this.times.length < 8 || this.sum < 700) return;
    const mid = this.times.sort((a, b) => a - b)[this.times.length >> 1]; this.times = []; this.sum = 0;
    const helped = this.before && mid <= this.before * 0.93; if (helped) managed.set(game(), limit);
    if (mid < 22) { this.before = 0; return; }            // 45 frames a second and more are fine
    if (this.before && !helped) { limit = this.old; this.off = true; this.refit(); return; }   // it did not help: something else is slow
    const now = Math.max(...pictures.values()); if (now <= LEAST) { this.off = true; return; }
    this.before = mid; this.old = limit; limit = Math.max(LEAST, now * Math.max(0.2, Math.min(0.75, 17 / mid))); this.refit();
  }
  private refit() { this.rest = 6; for (const run of [...again.values()]) run(); }
}

const BEAT = 1 / 60;
/** Makes time even. On a screen with 60 frames a second the measured times are 16 or 17 ms, never 16.67, and a
 *  game would show that as a tremble. What is left over is paid back bit by bit, so that no time gets lost. */
export class Even {
  private owed = 0;
  next(dt: number) {
    if (dt < 0.0145 || dt > 0.0188) { const all = dt + this.owed; this.owed = 0; return Math.max(0, all); }
    this.owed += dt - BEAT; const part = this.owed * 0.1; this.owed -= part; return BEAT + part;
  }
}

/** The longest frame that games with fixed steps make up for. */
export const LAG = 0.25;

/** Turns the times of frames into the seconds that a game should move on; for games with a loop of their own. */
export class Clock {
  private last = performance.now(); private even = new Even(); private watch = new Watch();
  constructor(private most = 0.05) {}
  next(now: number) {
    const ms = Math.max(0, now - this.last); this.last = now; if (!document.hidden) this.watch.frame(ms);
    return Math.min(this.most, this.even.next(ms / 1000));
  }
}

/** requestAnimationFrame loop with dt in seconds, paused while the tab is hidden. dt is at most `most`: games
 *  whose rules run in fixed steps can take LAG, so that they keep their speed on a slow computer as well. */
export function useLoop(fn: (dt: number, t: number) => void, deps: any[] = [], most = 0.05) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    let raf = 0, alive = true;
    const clock = new Clock(most);
    const tick = (now: number) => {
      if (!alive) return;
      const dt = clock.next(now);
      if (!document.hidden) {
        try { f.current(dt, now / 1000); } catch (e) { console.error(e); alive = false; return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, deps);
}

const BLOCK = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Space']);

/** live set of pressed keys + one-shot key-down callback */
export function useKeys(onDown?: (key: string, e: KeyboardEvent) => void) {
  const keys = useRef(new Set<string>());
  const cb = useRef(onDown);
  cb.current = onDown;
  useEffect(() => {
    const d = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (BLOCK.has(e.key)) e.preventDefault();
      if (!e.repeat) cb.current?.(e.key, e);
      keys.current.add(e.key);
    };
    const u = (e: KeyboardEvent) => keys.current.delete(e.key);
    const blur = () => keys.current.clear();
    addEventListener('keydown', d);
    addEventListener('keyup', u);
    addEventListener('blur', blur);
    return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', blur); };
  }, []);
  return keys;
}

/** pointer position in canvas logical coordinates */
export function local(e: { clientX: number; clientY: number }, el: HTMLCanvasElement, w: number, h: number) {
  const r = el.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
}

/** swipe / tap detector for touch controls */
export function swipe(el: HTMLElement, on: (dir: 'left' | 'right' | 'up' | 'down' | 'tap', e: PointerEvent) => void, min = 28) {
  let sx = 0, sy = 0, st = 0, active = false;
  const down = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; st = performance.now(); active = true; };
  const up = (e: PointerEvent) => {
    if (!active) return;
    active = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.hypot(dx, dy) < min) { if (performance.now() - st < 400) on('tap', e); return; }
    if (Math.abs(dx) > Math.abs(dy)) on(dx > 0 ? 'right' : 'left', e);
    else on(dy > 0 ? 'down' : 'up', e);
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); };
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size = 16, color = '#e6edf3', align: CanvasTextAlign = 'left', weight = 700) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px 'JetBrains Mono', monospace`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

export const PALETTE = ['#58a6ff', '#d29922', '#db61a2', '#3fb950', '#f85149', '#a371f7', '#39c5cf', '#f0883e'];
