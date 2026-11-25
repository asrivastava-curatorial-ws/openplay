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
