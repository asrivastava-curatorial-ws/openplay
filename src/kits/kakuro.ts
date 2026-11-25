/** Kakuro: grid patterns, digit fills, a solver that counts solutions, and the generator. */

export interface Run { cells: number[]; sum: number; across: boolean; clue: number }
export interface KakuroPuzzle { n: number; white: boolean[]; runs: Run[]; sol: number[]; given: number[] }

const POP = Array.from({ length: 512 }, (_, m) => { let c = 0; for (let x = m; x; x &= x - 1) c++; return c; });
const SUM = Array.from({ length: 512 }, (_, m) => { let s = 0; for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) s += d; return s; });
/** COMBOS[len][sum] = digit sets (bit d-1 = digit d) of that size and total */
export const COMBOS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
for (let m = 1; m < 512; m++) COMBOS[POP[m]][SUM[m]].push(m);

/** maximal white segments of length ≥ 1 in each row and column */
function segments(n: number, white: boolean[]) {
  const out: { cells: number[]; across: boolean }[] = [];
  for (const across of [true, false]) for (let a = 0; a < n; a++) {
    let cur: number[] = [];
    for (let b = 0; b <= n; b++) {
      const i = across ? a * n + b : b * n + a;
      if (b < n && white[i]) cur.push(i);
      else { if (cur.length) out.push({ cells: cur, across }); cur = []; }
    }
  }
  return out;
}

export function makePattern(n: number, maxRun: number, f: () => number): boolean[] {
  for (;;) {
    const white = Array.from({ length: n * n }, (_, i) => i >= n && i % n > 0);
    const black = (i: number) => { const r = Math.floor(i / n), c = i % n; white[i] = false; white[(n - r) * n + (n - c)] = false; };
    for (let i = 0; i < n * n; i++) if (white[i] && f() < 0.1) black(i);
    for (let guard = 0; guard < 60; guard++) {
      let changed = false;
      for (const s of segments(n, white)) {
        if (s.cells.length > maxRun) { black(s.cells[1 + Math.floor(f() * (s.cells.length - 2))]); changed = true; }
        else if (s.cells.length === 1) { black(s.cells[0]); changed = true; }
      }
      if (!changed) break;
    }
    const cells = white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
    if (cells.length < (n - 1) * (n - 1) * 0.5) continue;
    if (segments(n, white).some((s) => s.cells.length < 2 || s.cells.length > maxRun)) continue;
    // all white squares connected
    const seen = new Set([cells[0]]), q = [cells[0]];
    while (q.length) { const i = q.pop()!; for (const j of [i - n, i + n, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1]) if (j >= 0 && j < n * n && white[j] && !seen.has(j)) { seen.add(j); q.push(j); } }
    if (seen.size === cells.length) return white;
  }
}

export function runsOf(n: number, white: boolean[], sol: number[]): Run[] {
  return segments(n, white).map((s) => ({ cells: s.cells, across: s.across, sum: s.cells.reduce((a, i) => a + sol[i], 0), clue: s.across ? s.cells[0] - 1 : s.cells[0] - n }));
}

/** fill the white squares (or only `only`, keeping the rest of `base`) with digits distinct in every run */
function randomFill(n: number, white: boolean[], f: () => number, base?: number[], only?: number[]): number[] | null {
  const runOf: number[][] = Array.from({ length: n * n }, () => []);
  const segs = segments(n, white);
  segs.forEach((s, k) => s.cells.forEach((i) => runOf[i].push(k)));
  const g = base ? base.slice() : Array(n * n).fill(0), cells = only || white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
  for (const i of cells) g[i] = 0;
  const used: number[] = segs.map((s) => s.cells.reduce((m, i) => (g[i] ? m | (1 << (g[i] - 1)) : m), 0));
  // runs lean towards small or large digits: totals near the extremes have few combinations,
  // which makes a unique answer far more likely
  const lean = used.map(() => (f() < 0.5 ? -1 : 1));
  let nodes = 0;
  const rec = (k: number): boolean => {
    if (k === cells.length) return true;
    if (++nodes > 20000) return false;
    const i = cells[k], [a, b] = runOf[i], ds = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(used[a] & (1 << (d - 1))) && !(used[b] & (1 << (d - 1))));
    const bias = lean[a] + lean[b], key = new Map(ds.map((d) => [d, (bias ? (bias > 0 ? -d : d) : 0) + f() * (bias ? 4 : 9)]));
    ds.sort((x, y) => key.get(x)! - key.get(y)!);
    for (const d of ds) {
      g[i] = d; used[a] |= 1 << (d - 1); used[b] |= 1 << (d - 1);
      if (rec(k + 1)) return true;
      used[a] &= ~(1 << (d - 1)); used[b] &= ~(1 << (d - 1));
    }
    g[i] = 0;
    return false;
  };
  return rec(0) ? g : null;
}

/** up to `limit` solutions; `capped` when the node budget ran out */
export function solveKakuro(n: number, runs: Run[], given: number[], limit = 2, budget = 200000): number[][] & { capped?: boolean } {
  const runOf: number[][] = Array.from({ length: n * n }, () => []);
  runs.forEach((r, k) => r.cells.forEach((i) => runOf[i].push(k)));
  const cells = runs.flatMap((r) => (r.across ? r.cells : []));
  const g = given.slice(), out: number[][] & { capped?: boolean } = [];
  const runCand = (k: number) => {
    const r = runs[k];
    let mask = 0, cnt = 0;
    for (const i of r.cells) if (g[i]) { if (mask & (1 << (g[i] - 1))) return 0; mask |= 1 << (g[i] - 1); cnt++; }
    if (cnt === r.cells.length) return SUM[mask] === r.sum ? -1 : 0; // complete
    let c = 0;
    for (const m of COMBOS[r.cells.length][r.sum] || []) if ((m & mask) === mask) c |= m & ~mask;
    return c;
  };
  let nodes = 0;
  const rec = (): boolean => {
    if (++nodes > budget) { out.capped = true; return true; }
    let best = -1, bm = 0, bc = 10;
    for (const i of cells) {
      if (g[i]) continue;
      const a = runCand(runOf[i][0]), b = runCand(runOf[i][1]), m = a & b;
      if (!m) return false;
      const c = POP[m & 511];
      if (c < bc) { bc = c; best = i; bm = m; if (c === 1) break; }
    }
    if (best < 0) {
      for (const k of runs.keys()) if (runCand(k) !== -1) return false;
      out.push(g.slice());
      return out.length >= limit;
    }
    for (let d = 1; d <= 9; d++) if (bm & (1 << (d - 1))) { g[best] = d; if (rec()) return true; }
    g[best] = 0;
    return false;
  };
  rec();
  return out;
}

export function makeKakuro(n: number, maxRun: number, f: () => number): KakuroPuzzle {
  let last: { white: boolean[]; sol: number[]; runs: Run[] } | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const white = makePattern(n, maxRun, f);
    let sol = randomFill(n, white, f);
    if (!sol) continue;
    // local repair: where two answers differ, choose new digits for those squares and try again
    for (let step = 0; step < 40; step++) {
      const runs = runsOf(n, white, sol);
      last = { white, sol, runs };
      const sols = solveKakuro(n, runs, Array(n * n).fill(0), 2, 60000);
      if (sols.length === 1 && !sols.capped) return { n, white, runs, sol, given: Array(n * n).fill(0) };
      let diff = sols.length >= 2 ? sols[0].map((v, i) => (white[i] && v !== sols[1][i] ? i : -1)).filter((i) => i >= 0) : [];
      if (!diff.length) diff = white.map((w, i) => (w && f() < 0.25 ? i : -1)).filter((i) => i >= 0);
      const next = randomFill(n, white, f, sol, diff);
      if (next) sol = next;
    }
  }
  // reveal digits until the answer is unique
  const { white, sol, runs } = last!, given = Array(n * n).fill(0);
  for (let guard = 0; guard < n * n; guard++) {
    const sols = solveKakuro(n, runs, given, 2, 60000);
    if (sols.length === 1 && !sols.capped) break;
    const open = sols.length >= 2 ? sol.map((_, i) => i).filter((i) => white[i] && sols[0][i] !== sols[1][i]) : sol.map((_, i) => i).filter((i) => white[i] && !given[i]);
    const i = open[Math.floor(f() * open.length)];
    given[i] = sol[i];
  }
  return { n, white, runs, sol, given };
}
