import { latin } from '../../kits/puzzle';
import { uniquify, type LatinRules } from '../../kits/latin';
import { makeLatinGame, SIZE_FOR, type LatinState } from '../../kits/latingame';

export interface Op { cells: number[]; op: string; target: number }

function value(op: string, vs: number[]) {
  if (op === '+') return vs.reduce((a, b) => a + b, 0);
  if (op === '×') return vs.reduce((a, b) => a * b, 1);
  if (op === '−') return Math.abs(vs[0] - vs[1]);
  if (op === '÷') return Math.max(...vs) / Math.min(...vs);
  return vs[0];
}
export function rulesFor(n: number, ops: Op[]): LatinRules {
  const cageOf: number[] = Array(n * n).fill(-1);
  ops.forEach((o, k) => o.cells.forEach((i) => (cageOf[i] = k)));
  return {
    n,
    ok: (g, i) => {
      const o = ops[cageOf[i]], vs = o.cells.map((j) => g[j]), filled = vs.filter(Boolean);
      if (filled.length === vs.length) return value(o.op, vs) === o.target;
      const rest = vs.length - filled.length, v = g[i];
      if (o.op === '+') { const sum = filled.reduce((a, b) => a + b, 0); return sum + rest <= o.target && sum + rest * n >= o.target; }
      if (o.op === '×') { const prod = filled.reduce((a, b) => a * b, 1); return o.target % prod === 0 && prod * n ** rest >= o.target; }
      if (o.op === '−') return v + o.target <= n || v - o.target >= 1;
      if (o.op === '÷') return v * o.target <= n || v % o.target === 0;
      return true;
    },
  };
}

function make(level: string, f: () => number) {
  const n = SIZE_FOR[level] || 5, sol = latin(n, f), maxCage = level === 'easy' ? 2 : level === 'medium' ? 3 : 4;
  const owner = Array(n * n).fill(-1), ops: Op[] = [];
  for (const start of [...Array(n * n).keys()]) {
    if (owner[start] >= 0) continue;
    const size = f() < (level === 'easy' ? 0.2 : 0.08) ? 1 : 2 + Math.floor(f() * (maxCage - 1)), cells = [start];
    owner[start] = ops.length;
    while (cells.length < size) {
      const opts: number[] = [];
      for (const i of cells) for (const j of [i - n, i + n, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1]) if (j >= 0 && j < n * n && owner[j] < 0 && !opts.includes(j)) opts.push(j);
      if (!opts.length) break;
      const j = opts[Math.floor(f() * opts.length)];
      cells.push(j); owner[j] = ops.length;
    }
    const vs = cells.map((i) => sol[i]);
    let op = '';
    if (cells.length === 2) { const hi = Math.max(...vs), lo = Math.min(...vs); op = hi % lo === 0 && f() < 0.5 ? '÷' : f() < 0.5 ? '−' : f() < 0.5 ? '+' : '×'; }
    else if (cells.length > 2) op = f() < 0.55 || vs.reduce((a, b) => a * b, 1) > 2000 ? '+' : '×';
    ops.push({ cells, op, target: value(op, vs) });
  }
  // single-cell cages are givens
  const start: number[] = Array(n * n).fill(0);
  ops.forEach((o) => { if (o.cells.length === 1) start[o.cells[0]] = o.target; });
  const given = uniquify(sol, rulesFor(n, ops), f, start);
  return { n, sol, given, cages: ops.map((o) => ({ cells: o.cells, label: o.cells.length === 1 ? '' : `${o.target}${o.op}` })), data: ops };
}

export default makeLatinGame({
  id: 'calcudoku', title: 'Calcudoku', make,
  check: (s: LatinState, g) => (s.data as Op[]).every((o) => value(o.op, o.cells.map((i) => g[i])) === o.target),
  broken: (s: LatinState, g) => (s.data as Op[]).filter((o) => o.cells.every((i) => g[i]) && value(o.op, o.cells.map((i) => g[i])) !== o.target).flatMap((o) => o.cells),
  rules: `## Goal
Fill the grid so that each row and each column contains every number from 1 to the size of the grid once.

## Cages
The numbers in each outlined **cage** must produce the target in its corner with the operation shown:
- **12+** add up to 12 · **24×** multiply to 24
- **2−** differ by 2 · **3÷** one is three times the other (two-cell cages only)

Numbers may repeat inside a cage as long as they are in different rows and columns.`,
});
