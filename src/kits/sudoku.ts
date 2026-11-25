/** Sudoku generation and solving (also used by Killer Sudoku). Cells are 0..80, digits 1..9, 0 = empty. */
export const ROW = (i: number) => Math.floor(i / 9), COL = (i: number) => i % 9, BOX = (i: number) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
export const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const out: number[] = [];
  for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) out.push(j);
  return out;
});
export const UNITS: number[][] = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))),
];
const bits = (m: number) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const ALL = 0x3fe; // bits 1..9

export interface KCage { cells: number[]; sum: number }

/** all sets of `k` distinct digits adding up to `sum`, as bit masks */
const COMBOS = new Map<string, number[]>();
function combosFor(k: number, sum: number): number[] {
  const key = k + ':' + sum;
  if (COMBOS.has(key)) return COMBOS.get(key)!;
  const out: number[] = [];
  const rec = (from: number, left: number, rest: number, m: number) => {
    if (!left) { if (!rest) out.push(m); return; }
    for (let v = from; v <= 9; v++) if (v <= rest) rec(v + 1, left - 1, rest - v, m | (1 << v));
  };
  rec(1, k, sum, 0);
  COMBOS.set(key, out);
  return out;
}

/** finds up to `limit` solutions; with cages the sums must hold. `budget` caps the search (then `capped` is set). */
export function solve(grid: number[], limit = 2, cages: KCage[] = [], f: () => number = Math.random, budget = 2_000_000): number[][] & { capped?: boolean } {
  const g = grid.slice(), out: number[][] & { capped?: boolean } = [];
  const cageOf: number[] = Array(81).fill(-1);
  cages.forEach((cg, k) => cg.cells.forEach((i) => (cageOf[i] = k)));
  const combos = cages.map((cg) => combosFor(cg.cells.length, cg.sum));
  let nodes = 0;
  const cand = (i: number) => {
    let m = ALL;
    for (const j of PEERS[i]) if (g[j]) m &= ~(1 << g[j]);
    const k = cageOf[i];
    if (k >= 0) {
      let used = 0;
      for (const j of cages[k].cells) if (g[j]) used |= 1 << g[j];
      let allowed = 0;
      for (const c of combos[k]) if ((c & used) === used) allowed |= c;
      m &= allowed & ~used;
    }
    return m;
  };
  const rec = (): boolean => {
    if (++nodes > budget) { out.capped = true; return true; }
    let best = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = cand(i), c = bits(m);
      if (!c) return false;
      if (c < bc) { bc = c; best = i; bm = m; if (c === 1) break; }
    }
    if (best < 0) { out.push(g.slice()); return out.length >= limit; }
    const vs: number[] = [];
    for (let v = 1; v <= 9; v++) if (bm & (1 << v)) vs.push(v);
    for (let k = vs.length - 1; k > 0; k--) { const j = Math.floor(f() * (k + 1)); [vs[k], vs[j]] = [vs[j], vs[k]]; }
    for (const v of vs) { g[best] = v; if (rec()) return true; }
    g[best] = 0;
    return false;
  };
  rec();
  return out;
}

export const fullGrid = (f: () => number) => solve(Array(81).fill(0), 1, [], f)[0];

/** difficulty of a classic puzzle by the techniques a person needs: 1 singles, 2 pairs/pointing, 3 harder */
export function grade(grid: number[]): number {
  const g = grid.slice();
  const cands: number[] = g.map((v, i) => (v ? 0 : PEERS[i].reduce((m, j) => (g[j] ? m & ~(1 << g[j]) : m), ALL)));
  let tier = 1;
  const place = (i: number, v: number) => { g[i] = v; cands[i] = 0; for (const j of PEERS[i]) cands[j] &= ~(1 << v); };
  for (let guard = 0; guard < 400; guard++) {
    if (g.every((v) => v)) return tier;
    let moved = false;
    for (let i = 0; i < 81 && !moved; i++) if (!g[i] && bits(cands[i]) === 1) { place(i, Math.log2(cands[i])); moved = true; }
    if (moved) continue;
    for (const u of UNITS) {
      for (let v = 1; v <= 9 && !moved; v++) {
        const where = u.filter((i) => !g[i] && cands[i] & (1 << v));
        if (where.length === 1) { place(where[0], v); moved = true; }
      }
      if (moved) break;
    }
    if (moved) continue;
    // naked pairs and pointing (locked) candidates
    let elim = false;
    for (const u of UNITS) {
      const empties = u.filter((i) => !g[i]);
      for (let a = 0; a < empties.length; a++) for (let b = a + 1; b < empties.length; b++) {
        const m = cands[empties[a]];
        if (bits(m) !== 2 || cands[empties[b]] !== m) continue;
        for (const i of empties) if (i !== empties[a] && i !== empties[b] && cands[i] & m) { cands[i] &= ~m; elim = true; }
      }
    }
    for (let b = 0; b < 9; b++) {
      const box = UNITS[18 + b];
      for (let v = 1; v <= 9; v++) {
        const where = box.filter((i) => !g[i] && cands[i] & (1 << v));
        if (where.length < 2) continue;
        const rows = new Set(where.map(ROW)), cols = new Set(where.map(COL));
        if (rows.size === 1) for (let c = 0; c < 9; c++) { const i = [...rows][0] * 9 + c; if (BOX(i) !== b && cands[i] & (1 << v)) { cands[i] &= ~(1 << v); elim = true; } }
        if (cols.size === 1) for (let r = 0; r < 9; r++) { const i = r * 9 + [...cols][0]; if (BOX(i) !== b && cands[i] & (1 << v)) { cands[i] &= ~(1 << v); elim = true; } }
      }
    }
    if (elim) { tier = Math.max(tier, 2); continue; }
    return 3;
  }
  return 3;
}

const TARGET: Record<string, [number, number]> = { easy: [38, 1], medium: [31, 1], hard: [26, 2], expert: [22, 3] };

/** a puzzle with a unique solution at roughly the requested difficulty */
export function makeSudoku(level: string, f: () => number): { given: number[]; sol: number[] } {
  const [clues, maxTier] = TARGET[level] || TARGET.medium;
  let best: number[] | null = null, sol: number[] = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    sol = fullGrid(f);
    const g = sol.slice();
    const order = [...Array(41).keys()].sort(() => f() - 0.5);
    let count = 81;
    for (const i of order) {
      if (count <= clues) break;
      const j = 80 - i;
      const keep = [g[i], g[j]];
      g[i] = 0; g[j] = 0;
      const ok = solve(g, 2, [], f).length === 1 && grade(g) <= maxTier;
      if (!ok) { g[i] = keep[0]; g[j] = keep[1]; } else count -= i === j ? 1 : 2;
    }
    best = g;
    if (count <= clues + 4) break;
  }
  return { given: best!, sol };
}
