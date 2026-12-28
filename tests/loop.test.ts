/** time and picture size for all real-time games: a game keeps its speed on every screen and on every computer */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Clock, Even, LAG, Watch, onFit, sharp } from '../src/kits/arcade';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** steps of 1/60 s that a game makes in each frame */
const steps = (times: number[]) => { const e = new Even(); let acc = 1 / 120; return times.map((ms) => { let n = 0; acc += Math.min(LAG, e.next(ms / 1000)); while (acc >= 1 / 60) { acc -= 1 / 60; n++; } return n; }); };

describe('time', () => {
  it('a 60 Hz screen gets one step in every frame, although its times are 16 and 17 ms', () => {
    const n = steps(Array.from({ length: 600 }, (_, i) => (i % 3 ? 17 : 16))); expect(new Set(n)).toEqual(new Set([1]));
  });
  it('a game is equally fast at 5, 15, 30, 60, 75 and 144 frames a second', () => {
    for (const hz of [5, 15, 30, 60, 62, 75, 144]) { const n = sum(steps(Array.from({ length: hz * 10 }, () => 1000 / hz))); expect(Math.abs(n - 600), `${hz} Hz`).toBeLessThan(5); }
  });
  it('no time gets lost and none is added', () => {
    const e = new Even(), t = Array.from({ length: 2000 }, (_, i) => 12 + ((i * 7) % 11)); expect(sum(t.map((ms) => e.next(ms / 1000)))).toBeCloseTo(sum(t) / 1000, 1);
  });
  it('a long pause does not make a game jump', () => { const g = globalThis as any, was = g.document; g.document = { hidden: false }; try { const c = new Clock(LAG); expect(c.next(performance.now() + 60000)).toBe(LAG); } finally { g.document = was; } });
});

describe('sharpness', () => {
  const g = globalThis as any, was = { w: g.window, l: g.location, r: g.ResizeObserver };
  beforeEach(() => { g.window = { devicePixelRatio: 1 }; g.ResizeObserver = class { observe() {} disconnect() {} }; });
  afterEach(() => { g.window = was.w; g.location = was.l; g.ResizeObserver = was.r; });
  /** a computer that needs `ms(pixels)` for a frame */
  const run = (id: string, ms: (px: number) => number, frames = 600) => {
    g.location = { hash: '#/play/' + id }; let px = 0; const off = onFit({} as any, () => { const k = sharp(3840, 2160); px = 3840 * 2160 * k * k; }), w = new Watch(); const first = px; for (let i = 0; i < frames; i++) w.frame(ms(px)); off(); return [first, px];
  };
  it('a fast computer always gets the sharpest picture', () => { expect(run('a', () => 16.7)).toEqual([3840 * 2160, 3840 * 2160]); });
  it('a slow one gets a softer picture, soon fast enough, and it is remembered', () => {
    const cost = (px: number) => 4 + px / 150000, [, px] = run('b', cost); expect(cost(px)).toBeLessThan(22); expect(px).toBeGreaterThan(900000); expect(run('b', cost, 1)[0]).toBeCloseTo(px, -3); expect(run('c', () => 16)[0]).toBe(3840 * 2160);
  });
  it('if a softer picture does not help, it stays sharp', () => { expect(run('d', () => 33.3)[1]).toBe(3840 * 2160); });
  it('a single hiccup changes nothing', () => { let i = 0; expect(run('e', () => (++i % 50 ? 16.7 : 380))[1]).toBe(3840 * 2160); });
});
