import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { layout, note } from '../../kits/board';
import { dailyOption, fmtMs, levelOption, pickSeed, shuffleIn, todayKey } from '../../kits/puzzle';

interface S { n: number; g: number[]; sol: number[]; moves: number; start: number; end: number; daily: string; seed: number }
const SIZE: Record<string, number> = { easy: 3, medium: 4, hard: 5, expert: 6 };
const target = (n: number) => (n * (n * n + 1)) / 2;

/** a magic square of order n (Siamese method, doubly-even pattern, Strachey's method) */
export function magic(n: number): number[] {
  const g: number[] = Array(n * n).fill(0);
  if (n % 2 === 1) {
    let r = 0, c = (n - 1) / 2;
    for (let v = 1; v <= n * n; v++) {
      g[r * n + c] = v;
      const r2 = (r - 1 + n) % n, c2 = (c + 1) % n;
      if (g[r2 * n + c2]) r = (r + 1) % n; else { r = r2; c = c2; }
    }
  } else if (n % 4 === 0) {
    for (let i = 0; i < n * n; i++) { const r = Math.floor(i / n) % 4, c = (i % n) % 4; g[i] = r === c || r + c === 3 ? n * n - i : i + 1; }
  } else {
    const m = n / 2, A = magic(m), k = (n - 2) / 4, mm = m * m;
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
      const a = A[r * m + c];
      g[r * n + c] = a; g[(r + m) * n + c + m] = a + mm; g[r * n + c + m] = a + 2 * mm; g[(r + m) * n + c] = a + 3 * mm;
    }
    const swap = (r: number, c: number) => { const i = r * n + c, j = (r + m) * n + c; [g[i], g[j]] = [g[j], g[i]]; };
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < k; c++) swap(r, r === (m - 1) / 2 ? c + 1 : c);
      for (let c = n - k + 1; c < n; c++) swap(r, c);
    }
  }
  return g;
}

export function isMagic(g: number[], n: number) {
  const M = target(n);
  let d1 = 0, d2 = 0;
  for (let r = 0; r < n; r++) {
    let rs = 0, cs = 0;
    for (let c = 0; c < n; c++) { rs += g[r * n + c]; cs += g[c * n + r]; }
    if (rs !== M || cs !== M) return false;
    d1 += g[r * n + r]; d2 += g[r * n + n - 1 - r];
  }
  return d1 === M && d2 === M;
}

/** a random magic square: symmetries, a permutation of rows and columns that keeps the diagonals, complement */
function randomMagic(n: number, f: () => number) {
  let g = magic(n);
  const pairs = shuffleIn([...Array(Math.floor(n / 2)).keys()], f), p: number[] = Array(n);
  pairs.forEach((q, k) => { const flip = f() < 0.5; p[k] = flip ? n - 1 - q : q; p[n - 1 - k] = flip ? q : n - 1 - q; });
  if (n % 2) p[(n - 1) / 2] = (n - 1) / 2;
  g = g.map((_, i) => g[p[Math.floor(i / n)] * n + p[i % n]]);
  for (let t = Math.floor(f() * 4); t > 0; t--) g = g.map((_, i) => g[(n - 1 - (i % n)) * n + Math.floor(i / n)]);
  if (f() < 0.5) g = g.map((_, i) => g[Math.floor(i / n) * n + n - 1 - (i % n)]);
  if (f() < 0.5) g = g.map((v) => n * n + 1 - v);
  return g;
}

const done = (s: S) => isMagic(s.g, s.n);

function legal(s: S): Action[] {
  if (done(s)) return [];
  const out: Action[] = [], N = s.n * s.n;
  for (let a = 1; a <= N; a++) for (let b = a + 1; b <= N; b++) out.push({ k: 'swap', a, b, path: ['v' + a, 'v' + b], set: true, label: 'Swap' });
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Arrange the numbers so that every **row**, every **column** and both **diagonals** add up to the same total — the magic number shown above the grid.

## How to play
Tap two numbers to swap them. Totals that are already right turn green.

For a square of size *n* the magic number is *n*(*n*² + 1) ÷ 2: 15 for 3×3, 34 for 4×4, 65 for 5×5 and 111 for 6×6. Any magic arrangement counts, not only the one the puzzle was made from.`,
  options: [levelOption('easy', { easy: 'Easy (3×3)', medium: 'Medium (4×4)', hard: 'Hard (5×5)', expert: 'Expert (6×6)' }), dailyOption],
  engine: {
    setup: (o) => {
      const seed = pickSeed(o, 'magic-square'), n = SIZE[o.options.level] || 3, f = rng({ seed }).f;
      const sol = randomMagic(n, f);
      let g = sol.slice();
      const swaps = n === 3 ? 0 : { 4: 5, 5: 7, 6: 9 }[n]!;
      do {
        g = sol.slice();
        if (n === 3) shuffleIn(g, f);
        else for (let k = 0; k < swaps; k++) { const i = Math.floor(f() * n * n), j = Math.floor(f() * n * n); [g[i], g[j]] = [g[j], g[i]]; }
      } while (isMagic(g, n));
      return { n, g, sol, moves: 0, start: Date.now(), end: 0, daily: o.options.daily ? todayKey() : '', seed };
    },
    toAct: (s) => (done(s) ? [] : [0]),
    legal: (s) => legal(s),
    apply: (s0, a) => {
      const s: S = { ...s0, g: s0.g.slice(), moves: s0.moves + 1 };
      const i = s.g.indexOf(a.a), j = s.g.indexOf(a.b);
      [s.g[i], s.g[j]] = [s.g[j], s.g[i]];
      if (done(s)) s.end = Date.now();
      return s;
    },
    result: (s) => (done(s) ? { winners: [0], scores: [s.moves], low: true, time: s.end - s.start, text: `Magic! ${s.moves} swaps · ${fmtMs(s.end - s.start)}` } : null),
    status: (s) => `${s.moves} swaps`,
    bot: (s) => {
      const i = s.g.findIndex((v, k) => v !== s.sol[k]), a = Math.min(s.g[i], s.sol[i]), b = Math.max(s.g[i], s.sol[i]);
      return { k: 'swap', a, b, path: ['v' + a, 'v' + b], set: true, label: 'Swap' };
    },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const n = s.n, M = target(n), T = Math.min(110, Math.floor(500 / n)), B = n * T;
    const L = layout(ctx, B + 150, B + 150), ox = L.bx + 70, oy = L.by + 70;
    const items: Item[] = [];
    const sumText = (x: number, y: number, v: number, pre = '') => items.push({ k: 'text', x, y, t: pre + v, size: Math.max(16, T * 0.26), fill: v === M ? C.green : C.muted, weight: v === M ? 800 : 600, still: true });
    items.push({ k: 'rect', x: ox - 8, y: oy - 8, w: B + 16, h: B + 16, r: 14, fill: '#0b0f14', stroke: C.line, sw: 2 });
    items.push({ k: 'text', x: ox + B / 2, y: oy - 30, t: `Magic number ${M}`, size: 22, fill: C.gold, weight: 800 });
    s.g.forEach((v, i) => {
      const x = ox + (i % n) * T, y = oy + Math.floor(i / n) * T;
      items.push({ k: 'rect', id: 'v' + v, x: x + 3, y: y + 3, w: T - 6, h: T - 6, r: 10, fill: '#21262d', stroke: '#444c56', sw: 2, hl: 'none' });
      items.push({ k: 'text', id: 'vt' + v, x: x + T / 2, y: y + T * 0.64, t: String(v), size: T * 0.4, fill: C.fg, weight: 800, tgt: 'v' + v });
    });
    let d1 = 0, d2 = 0;
    for (let r = 0; r < n; r++) {
      let rs = 0, cs = 0;
      for (let c = 0; c < n; c++) { rs += s.g[r * n + c]; cs += s.g[c * n + r]; }
      sumText(ox + B + 40, oy + r * T + T * 0.6, rs);
      sumText(ox + r * T + T / 2, oy + B + 44, cs);
      d1 += s.g[r * n + r]; d2 += s.g[r * n + n - 1 - r];
    }
    sumText(ox + B + 40, oy + B + 44, d1, '↘ ');
    sumText(ox - 40, oy + B + 44, d2, '↙ ');
    items.push(note(L, 0, `Swaps: ${s.moves}`, { fill: C.fg, size: 20 }), note(L, 1, s.daily ? `Daily · ${s.daily}` : `${n}×${n} · numbers 1 to ${n * n}`), note(L, 2, 'Tap two numbers to swap'));
    return { w: L.W, h: L.H, items, banner: done(s) ? 'Magic!' : undefined };
  },
};
export default game;
