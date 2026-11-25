/** Sliding-tile puzzle solver. 3×3 is solved optimally; larger boards are solved the way people do it:
 *  top rows one tile at a time, then the last two rows column by column, then the final 2×2 corner.
 *  Each stage is a small A* search over the positions of the tiles that matter (others are "don't care"). */

/** board: g[i] = tile number (1..n²−1), 0 = blank; solved when g[i] = i + 1 and the blank is last */
export const solvedBoard = (n: number) => Array.from({ length: n * n }, (_, i) => (i === n * n - 1 ? 0 : i + 1));
export const isSolved = (g: number[]) => g.every((v, i) => v === (i === g.length - 1 ? 0 : i + 1));

class Heap {
  a: number[] = []; f: number[] = [];
  push(id: number, f: number) {
    const a = this.a, F = this.f; a.push(id); F.push(f);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; a[i] = a[p]; F[i] = F[p]; i = p; }
    a[i] = id; F[i] = f;
  }
  pop(): number {
    const a = this.a, F = this.f, top = a[0], id = a.pop()!, f = F.pop()!;
    if (a.length) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && F[c + 1] < F[c]) c++; if (F[c] >= f) break; a[i] = a[c]; F[i] = F[c]; i = c; }
      a[i] = id; F[i] = f;
    }
    return top;
  }
  get size() { return this.a.length; }
}

/** shortest blank path (cells the blank visits) that brings every tracked tile home, moving only inside `region` */
function stage(g: number[], n: number, region: boolean[], tracked: number[], budget: number): number[] | null {
  const N = n * n, T = tracked.length, B = N + 1;
  const home = tracked.map((v) => v - 1);
  const pos0 = tracked.map((v) => g.indexOf(v)), blank0 = g.indexOf(0);
  const md = (a: number, b: number) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n));
  const h = (p: number[], blank: number) => {
    let s = 0;
    for (let k = 0; k < T; k++) s += md(p[k], home[k]);
    const last = T - 1;
    if (p[last] !== home[last]) s += Math.max(0, md(blank, p[last]) - 1);
    return s;
  };
  const keyOf = (p: number[], blank: number) => { let k = blank; for (let j = 0; j < T; j++) k = k * B + p[j]; return k; };
  // node storage
  const P: number[][] = [], BL: number[] = [], G: number[] = [], PAR: number[] = [];
  const seen = new Map<number, number>();
  const heap = new Heap();
  const add = (p: number[], blank: number, gg: number, par: number) => {
    const k = keyOf(p, blank), old = seen.get(k);
    if (old !== undefined && G[old] <= gg) return;
    const id = P.length; P.push(p); BL.push(blank); G.push(gg); PAR.push(par); seen.set(k, id);
    heap.push(id, (gg + h(p, blank)) * 64 - Math.min(63, gg));
  };
  add(pos0, blank0, 0, -1);
  let expanded = 0;
  while (heap.size) {
    const id = heap.pop(), p = P[id], blank = BL[id];
    if (seen.get(keyOf(p, blank)) !== id) continue;
    if (p.every((x, k) => x === home[k])) {
      const path: number[] = [];
      for (let c = id; PAR[c] >= 0; c = PAR[c]) path.push(BL[c]);
      return path.reverse();
    }
    if (++expanded > budget) return null;
    const r = Math.floor(blank / n), c = blank % n;
    for (const nb of [r > 0 ? blank - n : -1, r < n - 1 ? blank + n : -1, c > 0 ? blank - 1 : -1, c < n - 1 ? blank + 1 : -1]) {
      if (nb < 0 || !region[nb]) continue;
      const k = p.indexOf(nb), q = k >= 0 ? p.slice() : p;
      if (k >= 0) q[k] = blank;
      add(q, nb, G[id] + 1, id);
    }
  }
  return null;
}

/** tiles to slide, in order (each is next to the blank when it moves); null if a stage ran out of budget */
export function solveSlide(start: number[], n: number, budget = 300000): number[] | null {
  const g = start.slice(), out: number[] = [];
  const run = (region: boolean[], tracked: number[]) => {
    const path = stage(g, n, region, tracked, budget);
    if (!path) return false;
    for (const cell of path) { const b = g.indexOf(0); out.push(g[cell]); g[b] = g[cell]; g[cell] = 0; }
    return true;
  };
  const N = n * n;
  if (n <= 3) {
    // whole board at once (at most 181 440 positions)
    if (!run(Array(N).fill(true), Array.from({ length: N - 1 }, (_, i) => i + 1))) return null;
    return out;
  }
  for (let r = 0; r < n - 2; r++) {
    const region = Array.from({ length: N }, (_, i) => Math.floor(i / n) >= r);
    for (let c = 0; c < n; c++) if (!run(region, Array.from({ length: c + 1 }, (_, k) => r * n + k + 1))) return null;
  }
  for (let c = 0; c < n - 2; c++) {
    const region = Array.from({ length: N }, (_, i) => Math.floor(i / n) >= n - 2 && i % n >= c);
    const a = (n - 2) * n + c + 1, b = (n - 1) * n + c + 1;
    if (!run(region, [a])) return null;
    if (!run(region, [a, b])) return null;
  }
  const region = Array.from({ length: N }, (_, i) => Math.floor(i / n) >= n - 2 && i % n >= n - 2);
  if (!run(region, [(n - 2) * n + n - 1, (n - 2) * n + n, (n - 1) * n + n - 1])) return null;
  return out;
}

/** random solvable board: a random walk of the blank from the solved position */
export function scramble(n: number, steps: number, f: () => number) {
  const g = solvedBoard(n);
  let blank = n * n - 1, prev = -1;
  for (let k = 0; k < steps; k++) {
    const r = Math.floor(blank / n), c = blank % n;
    const opts = [r > 0 ? blank - n : -1, r < n - 1 ? blank + n : -1, c > 0 ? blank - 1 : -1, c < n - 1 ? blank + 1 : -1].filter((x) => x >= 0 && x !== prev);
    const nb = opts[Math.floor(f() * opts.length)];
    g[blank] = g[nb]; g[nb] = 0; prev = blank; blank = nb;
  }
  return g;
}
