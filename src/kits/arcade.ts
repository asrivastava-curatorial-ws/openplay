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

/** requestAnimationFrame loop with dt in seconds (capped), paused while the tab is hidden. */
export function useLoop(fn: (dt: number, t: number) => void, deps: any[] = []) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    let raf = 0, last = performance.now(), alive = true;
    const tick = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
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
      if (!keys.current.has(e.key)) cb.current?.(e.key, e);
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
