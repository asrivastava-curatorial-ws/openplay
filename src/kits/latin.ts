/** Latin-square puzzles (Calcudoku, Futoshiki): a small solver with extra constraints and the
 *  "reveal digits until the answer is unique" trick used to generate puzzles. */

export interface LatinRules {
  n: number;
  /** may the partial grid still be completed? (cells: 0 = empty) */
  ok(g: number[], changed: number): boolean;
}

export function solveLatin(given: number[], rules: LatinRules, limit: number, f: () => number, budget = 200000): number[][] & { capped?: boolean } {
  const n = rules.n, g = given.slice(), out: number[][] & { capped?: boolean } = [];
  let nodes = 0;
  const cand = (i: number) => {
    const r = Math.floor(i / n), c = i % n, used = new Set<number>();
    for (let k = 0; k < n; k++) { used.add(g[r * n + k]); used.add(g[k * n + c]); }
    const vs: number[] = [];
    for (let v = 1; v <= n; v++) if (!used.has(v)) vs.push(v);
    return vs;
  };
  const rec = (): boolean => {
    if (++nodes > budget) { out.capped = true; return true; }
    let best = -1, bv: number[] = [];
    for (let i = 0; i < n * n; i++) {
      if (g[i]) continue;
      const vs = cand(i).filter((v) => { g[i] = v; const ok = rules.ok(g, i); g[i] = 0; return ok; });
      if (!vs.length) return false;
      if (best < 0 || vs.length < bv.length) { best = i; bv = vs; if (vs.length === 1) break; }
    }
    if (best < 0) { out.push(g.slice()); return out.length >= limit; }
    for (let k = bv.length - 1; k > 0; k--) { const j = Math.floor(f() * (k + 1)); [bv[k], bv[j]] = [bv[j], bv[k]]; }
    for (const v of bv) { g[best] = v; if (rec()) return true; }
    g[best] = 0;
    return false;
  };
  rec();
  return out;
}

/** reveal cells of `sol` until the puzzle has exactly one solution */
export function uniquify(sol: number[], rules: LatinRules, f: () => number, start: number[] = []): number[] {
  const given = start.length ? start.slice() : Array(sol.length).fill(0);
  for (let guard = 0; guard < sol.length; guard++) {
    const sols = solveLatin(given, rules, 2, f);
    if (sols.length < 2 && !sols.capped) break;
    const diff = sols.length >= 2 ? sol.map((_, i) => i).filter((i) => sols[0][i] !== sols[1][i]) : sol.map((_, i) => i).filter((i) => !given[i]);
    const i = diff[Math.floor(f() * diff.length)];
    given[i] = sol[i];
  }
  return given;
}

/** is a complete grid a Latin square? */
export function isLatin(g: number[], n: number) {
  for (let r = 0; r < n; r++) { const row = new Set<number>(), col = new Set<number>(); for (let c = 0; c < n; c++) { row.add(g[r * n + c]); col.add(g[c * n + r]); } if (row.size !== n || col.size !== n || row.has(0)) return false; }
  return true;
}
