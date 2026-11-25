import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { layout, note } from '../../kits/board';
import { dailyOption, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';

interface S { n: number; on: number[]; moves: number; par: number; start: number; end: number; daily: string; seed: number }
const SIZE: Record<string, number> = { easy: 4, medium: 5, hard: 6, expert: 7 };
const done = (s: S) => s.on.every((v) => !v);
const press = (on: number[], n: number, i: number) => {
  const r = Math.floor(i / n), c = i % n;
  for (const j of [i, r > 0 ? i - n : -1, r < n - 1 ? i + n : -1, c > 0 ? i - 1 : -1, c < n - 1 ? i + 1 : -1]) if (j >= 0) on[j] ^= 1;
};

/** fewest presses that turn everything off: Gaussian elimination over GF(2), then the lightest of
 *  the solutions that differ by the null space */
export function solveLights(on: number[], n: number): number[] | null {
  const N = n * n, rows: number[][] = [];
  for (let i = 0; i < N; i++) { const row = Array(N + 1).fill(0), t = Array(N).fill(0); press(t, n, i); for (let j = 0; j < N; j++) row[j] = t[j]; row[N] = on[i]; rows.push(row); }
  // the press matrix is symmetric, so row i = effect of pressing i on every light
  const piv: number[] = [];
  let r = 0;
  for (let c = 0; c < N && r < N; c++) {
    let p = -1;
    for (let k = r; k < N; k++) if (rows[k][c]) { p = k; break; }
    if (p < 0) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    for (let k = 0; k < N; k++) if (k !== r && rows[k][c]) for (let j = 0; j <= N; j++) rows[k][j] ^= rows[r][j];
    piv.push(c); r++;
  }
  for (let k = r; k < N; k++) if (rows[k][N]) return null;
  const free = [...Array(N).keys()].filter((c) => !piv.includes(c));
  let bestX: number[] | null = null;
  for (let m = 0; m < 1 << free.length; m++) {
    const x = Array(N).fill(0);
    free.forEach((c, k) => (x[c] = (m >> k) & 1));
    piv.forEach((c, k) => { let v = rows[k][N]; for (const fc of free) if (rows[k][fc]) v ^= x[fc]; x[c] = v; });
    if (!bestX || x.reduce((a, b) => a + b, 0) < bestX.reduce((a, b) => a + b, 0)) bestX = x;
  }
  return bestX;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Switch every light off.

## Rules
Tapping a square switches it and its four neighbours (up, down, left, right): lights that were on go off and lights that were off come on.

Every puzzle can be solved. The panel shows the fewest presses needed — try to match it. Pressing a square twice undoes it, so the order of presses never matters.`,
  options: [levelOption('medium', { easy: 'Easy (4×4)', medium: 'Medium (5×5)', hard: 'Hard (6×6)', expert: 'Expert (7×7)' }), dailyOption],
  engine: {
    setup: (o) => {
      const seed = pickSeed(o, 'switch-off'), n = SIZE[o.options.level] || 5, f = rng({ seed }).f;
      let on: number[] = [], x: number[] | null = null;
      for (let tries = 0; tries < 50; tries++) {
        on = Array(n * n).fill(0);
        for (let i = 0; i < n * n; i++) if (f() < 0.4) press(on, n, i);
        x = solveLights(on, n);
        if (x && x.reduce((a, b) => a + b, 0) >= Math.max(3, n)) break;
      }
      return { n, on, moves: 0, par: x!.reduce((a, b) => a + b, 0), start: Date.now(), end: 0, daily: o.options.daily ? todayKey() : '', seed };
    },
    toAct: (s) => (done(s) ? [] : [0]),
    legal: (s): Action[] => (done(s) ? [] : s.on.map((_, i) => ({ k: 'press', i, path: ['c' + i] }))),
    apply: (s0, a) => {
      const s: S = { ...s0, on: s0.on.slice(), moves: s0.moves + 1 };
      press(s.on, s.n, a.i);
      if (done(s)) s.end = Date.now();
      return s;
    },
    result: (s) => (done(s) ? { winners: [0], scores: [s.moves], low: true, time: s.end - s.start, text: s.moves <= s.par ? `Lights out in ${s.moves} presses — the fewest possible!` : `Lights out in ${s.moves} presses (fewest possible ${s.par}) · ${fmtMs(s.end - s.start)}` } : null),
    status: (s) => `${s.on.filter(Boolean).length} lights on · ${s.moves} presses`,
    bot: (s) => { const x = solveLights(s.on, s.n)!; const i = x.indexOf(1); return { k: 'press', i, path: ['c' + i] }; },
  },
  sound: () => 'tick',
  scene: (s, ctx) => {
    const n = s.n, cell = Math.min(110, Math.floor(600 / n)), B = n * cell, L = layout(ctx, B + 40, B + 40);
    const items: Item[] = [{ k: 'rect', x: L.bx + 6, y: L.by + 6, w: B + 28, h: B + 28, r: 18, fill: '#0b0f14', stroke: C.line, sw: 2 }];
    for (let i = 0; i < n * n; i++) {
      const x = L.bx + 20 + (i % n) * cell, y = L.by + 20 + Math.floor(i / n) * cell, lit = !!s.on[i];
      items.push({ k: 'rect', id: 'c' + i, x: x + 4, y: y + 4, w: cell - 8, h: cell - 8, r: 14, fill: lit ? '#e3b341' : '#161b22', stroke: lit ? '#fff1b8' : '#30363d', sw: lit ? 3 : 2, hl: 'none', still: true });
      if (lit) items.push({ k: 'rect', x: x + cell * 0.22, y: y + cell * 0.18, w: cell * 0.56, h: cell * 0.16, r: 6, fill: '#fff8dc', op: 0.45, tgt: 'c' + i });
    }
    items.push(note(L, 0, `Lights on: ${s.on.filter(Boolean).length}`, { fill: C.fg, size: 20 }), note(L, 1, `Presses: ${s.moves} · fewest ${s.par}`), note(L, 2, s.daily ? `Daily · ${s.daily}` : 'Tap flips it + neighbours'));
    return { w: L.W, h: L.H, items, banner: done(s) ? 'Lights out!' : undefined };
  },
};
export default game;
