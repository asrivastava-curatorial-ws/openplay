import { latin } from '../../kits/puzzle';
import { uniquify, type LatinRules } from '../../kits/latin';
import { makeLatinGame, SIZE_FOR, type LatinState } from '../../kits/latingame';

const holds = (g: number[], a: number, b: number, sign: string) => !g[a] || !g[b] || (sign === '<' ? g[a] < g[b] : g[a] > g[b]);

export function futoRules(n: number, ineq: [number, number, string][]): LatinRules {
  // less[i]: squares that must hold a smaller number than i; more[i]: a larger one. Chains give static bounds.
  const less: number[][] = Array.from({ length: n * n }, () => []), more: number[][] = Array.from({ length: n * n }, () => []);
  for (const [a, b, sg] of ineq) { const [lo, hi] = sg === '<' ? [a, b] : [b, a]; less[hi].push(lo); more[lo].push(hi); }
  const depth = (adj: number[][]) => { const memo: number[] = Array(n * n).fill(-1); const d = (i: number): number => (memo[i] >= 0 ? memo[i] : (memo[i] = adj[i].reduce((m, j) => Math.max(m, 1 + d(j)), 0))); return memo.map((_, i) => d(i)); };
  const lo = depth(less).map((x) => x + 1), hi = depth(more).map((x) => n - x);
  return {
    n,
    ok: (g, i) => {
      const v = g[i];
      if (v < lo[i] || v > hi[i]) return false;
      for (const j of less[i]) if (g[j] ? g[j] >= v : lo[j] >= v) return false;
      for (const j of more[i]) if (g[j] ? g[j] <= v : hi[j] <= v) return false;
      return true;
    },
  };
}

function make(level: string, f: () => number) {
  const n = SIZE_FOR[level] || 5, sol = latin(n, f);
  const share = level === 'easy' ? 0.45 : level === 'medium' ? 0.38 : level === 'hard' ? 0.32 : 0.28;
  const ineq: [number, number, string][] = [];
  for (let i = 0; i < n * n; i++) {
    if (i % n < n - 1 && f() < share) ineq.push([i, i + 1, sol[i] < sol[i + 1] ? '<' : '>']);
    if (i + n < n * n && f() < share) ineq.push([i, i + n, sol[i] < sol[i + n] ? '<' : '>']);
  }
  const rules = futoRules(n, ineq);
  const start: number[] = Array(n * n).fill(0);
  const seedGivens = level === 'easy' ? n : level === 'medium' ? 2 : 0;
  for (let k = 0; k < seedGivens; k++) { const i = Math.floor(f() * n * n); start[i] = sol[i]; }
  return { n, sol, given: uniquify(sol, rules, f, start), ineq };
}

export default makeLatinGame({
  id: 'futoshiki', title: 'Futoshiki', make,
  check: (s: LatinState, g) => s.ineq.every(([a, b, sg]) => holds(g, a, b, sg)),
  broken: (s: LatinState, g) => s.ineq.filter(([a, b, sg]) => !holds(g, a, b, sg)).flatMap(([a, b]) => [a, b]),
  rules: `## Goal
Fill the grid so that each row and each column contains every number from 1 to the size of the grid exactly once.

## Clues
The signs between squares must be obeyed: **<** and **>** between neighbours in a row, **∧** and **∨** between neighbours in a column (the point aims at the smaller number). Some numbers are given.`,
});
