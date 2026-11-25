import { test, expect } from 'vitest';
import { solveSlide, scramble, isSolved } from '../src/kits/slide';
import { rng } from '../src/core/rng';
test('slide solver', () => {
  for (const n of [3, 4, 5, 6]) {
    let worst = 0, tot = 0, len = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = scramble(n, 2000, rng({ seed }).f);
      const t0 = performance.now(); const sol = solveSlide(g, n); const ms = performance.now() - t0;
      expect(sol).not.toBeNull();
      const b = g.slice(); for (const v of sol!) { const i = b.indexOf(v), z = b.indexOf(0); expect(Math.abs(i - z) === n || (Math.abs(i - z) === 1 && Math.floor(i / n) === Math.floor(z / n))).toBe(true); b[z] = v; b[i] = 0; }
      expect(isSolved(b)).toBe(true);
      worst = Math.max(worst, ms); tot += ms; len += sol!.length;
    }
    console.log(n, 'avg', (tot / 6).toFixed(0), 'ms worst', worst.toFixed(0), 'ms, moves', (len / 6).toFixed(0));
  }
});
