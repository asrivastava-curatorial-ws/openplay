// Generated puzzles must have exactly one solution and be generated quickly at every level.
import { describe, expect, test } from 'vitest';
import { rng } from '../src/core/rng';
import { solve, makeSudoku } from '../src/kits/sudoku';
import { solveLatin } from '../src/kits/latin';
import killer from '../src/games/killer-sudoku/index';
import calcudoku, { rulesFor } from '../src/games/calcudoku/index';
import futoshiki, { futoRules } from '../src/games/futoshiki/index';

const LEVELS = ['easy', 'medium', 'hard', 'expert'];
const SEEDS = (process.env.SEEDS || '1,2,3').split(',').map(Number);
const setup = (g: any, level: string, seed: number) => g.engine.setup({ players: 1, seed, options: { level } });
const timed = <T>(fn: () => T) => { const t0 = performance.now(); const v = fn(); return [v, performance.now() - t0] as const; };
const agrees = (given: number[], sol: number[]) => given.every((v, i) => !v || v === sol[i]);

describe('puzzle generators', () => {
  for (const level of LEVELS) for (const seed of SEEDS) {
    test(`sudoku ${level} #${seed}`, () => {
      const [p, ms] = timed(() => makeSudoku(level, rng({ seed }).f));
      expect(agrees(p.given, p.sol)).toBe(true);
      const sols = solve(p.given, 2);
      expect(sols.length).toBe(1);
      expect(sols[0]).toEqual(p.sol);
      expect(ms).toBeLessThan(3000);
    });
    test(`killer ${level} #${seed}`, () => {
      const [s, ms] = timed(() => setup(killer, level, seed));
      expect(agrees(s.given, s.sol)).toBe(true);
      const sols = solve(s.given, 2, s.cages, rng({ seed }).f, 2e6);
      expect(sols.capped).toBeFalsy();
      expect(sols.length).toBe(1);
      expect(ms).toBeLessThan(4000);
    });
    test(`calcudoku ${level} #${seed}`, () => {
      const [s, ms] = timed(() => setup(calcudoku, level, seed));
      expect(agrees(s.given, s.sol)).toBe(true);
      const sols = solveLatin(s.given, rulesFor(s.n, s.data), 2, rng({ seed }).f, 5e6);
      expect(sols.capped).toBeFalsy();
      expect(sols.length).toBe(1);
      expect(sols[0]).toEqual(s.sol);
      expect(ms).toBeLessThan(2000);
    });
    test(`futoshiki ${level} #${seed}`, () => {
      const [s, ms] = timed(() => setup(futoshiki, level, seed));
      expect(agrees(s.given, s.sol)).toBe(true);
      const sols = solveLatin(s.given, futoRules(s.n, s.ineq), 2, rng({ seed }).f, 5e6);
      expect(sols.capped).toBeFalsy();
      expect(sols.length).toBe(1);
      expect(sols[0]).toEqual(s.sol);
      expect(ms).toBeLessThan(2000);
    });
  }
});

import { magic, isMagic } from '../src/games/magic-square/index';
import { solveLights } from '../src/games/switch-off/index';
describe('magic squares and lights', () => {
  test('construction gives magic squares of every order', () => {
    for (let n = 3; n <= 10; n++) { const g = magic(n); expect(new Set(g).size).toBe(n * n); expect(isMagic(g, n)).toBe(true); }
  });
  test('lights solver finds a pressing pattern that clears the board', () => {
    for (const n of [4, 5, 6, 7]) for (let seed = 1; seed <= 4; seed++) {
      const f = rng({ seed }).f, on = Array.from({ length: n * n }, () => (f() < 0.5 ? 1 : 0)), x = solveLights(on, n);
      if (!x) continue; // some 4×4 and 5×5 patterns have no solution
      const t = on.slice();
      x.forEach((p, i) => { if (!p) return; const r = Math.floor(i / n), c = i % n; for (const j of [i, r > 0 ? i - n : -1, r < n - 1 ? i + n : -1, c > 0 ? i - 1 : -1, c < n - 1 ? i + 1 : -1]) if (j >= 0) t[j] ^= 1; });
      expect(t.every((v) => !v)).toBe(true);
    }
  });
});

import { PICTURES } from '../src/games/nonogram/pictures';
import { cluesFor, lineSolve, givensFor, randomPicture } from '../src/kits/nonogram';
describe('nonograms', () => {
  test('built-in pictures are rectangular and solvable by line logic (few givens at most)', () => {
    for (const p of PICTURES) {
      const h = p.rows.length, w = p.rows[0].length;
      expect(p.rows.every((r) => r.length === w)).toBe(true);
      const sol = p.rows.join('').split('').map((ch) => (ch === '.' ? 0 : 1));
      expect(p.rows.join('').split('').every((ch) => ch === '.' || p.colors[ch])).toBe(true);
      const given = givensFor(sol, w, h, rng({ seed: 1 }).f), n = given.filter((g) => g >= 0).length;
      const { rows, cols } = cluesFor(sol, w, h), res = lineSolve(w, h, rows, cols, given)!;
      expect(res).toEqual(sol);
      expect(n).toBeLessThanOrEqual(4);
    }
  });
  test('generated pictures need no givens', () => {
    for (const n of [5, 10, 15, 20]) for (let seed = 1; seed <= 4; seed++) {
      const sol = randomPicture(n, n, rng({ seed }).f, 0.5), { rows, cols } = cluesFor(sol, n, n);
      expect(lineSolve(n, n, rows, cols)).toEqual(sol);
    }
  });
});

import { makeKakuro, solveKakuro } from '../src/kits/kakuro';
describe('kakuro', () => {
  for (const [n, maxRun] of [[6, 4], [8, 5], [10, 6], [12, 7]]) for (const seed of SEEDS) {
    test(`kakuro ${n}×${n} #${seed} has one answer`, () => {
      const [p, ms] = timed(() => makeKakuro(n, maxRun, rng({ seed }).f));
      for (const r of p.runs) {
        expect(r.cells.length).toBeGreaterThanOrEqual(2);
        expect(r.cells.length).toBeLessThanOrEqual(maxRun);
        expect(new Set(r.cells.map((i) => p.sol[i])).size).toBe(r.cells.length);
        expect(r.cells.reduce((a, i) => a + p.sol[i], 0)).toBe(r.sum);
      }
      const sols = solveKakuro(n, p.runs, p.given, 2, 5e6);
      expect(sols.capped).toBeFalsy();
      expect(sols.length).toBe(1);
      expect(sols[0].filter((_, i) => p.white[i])).toEqual(p.sol.filter((_, i) => p.white[i]));
      expect(ms).toBeLessThan(4000);
    });
  }
});

import { LEVELS as RUINS } from '../src/games/gem-ruins/levels';
import { load as loadRuin, plan as planRuin, step as stepRuin } from '../src/games/gem-ruins/engine';
describe('gem ruins', () => {
  for (const l of RUINS) test(`${l.world}: "${l.name}" can be cleared`, () => {
    const s = loadRuin(l);
    const doors = s.obj.map((c, i) => (c === 'D' ? i : -1)).filter((i) => i >= 0);
    let p = planRuin(s);
    for (const d of doors) { if (p) break; p = planRuin(s, 60000, [d]); }
    expect(p).not.toBeNull();
    // replaying the plan really does reach the exit
    let t = s;
    for (const d of p!) t = stepRuin(t, d);
    expect(t.won).toBe(true);
    expect(s.obj.filter((c) => c === '*').length).toBeGreaterThanOrEqual(l.need);
  }, 60000);
});
