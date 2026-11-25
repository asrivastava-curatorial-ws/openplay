/** Nonogram helpers: clues from a picture and a line-by-line solver (the way people solve them),
 *  used to make sure every puzzle can be solved without guessing. */

export const clueOf = (line: number[]) => {
  const out: number[] = [];
  let run = 0;
  for (const v of line) { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
};

/** cells: -1 unknown, 0 empty, 1 filled. Returns the line with everything that can be deduced, or null if impossible. */
export function solveLine(clue: number[], cells: number[]): number[] | null {
  const n = cells.length, k = clue.length;
  const fillable = (i: number, L: number) => { if (i + L > n) return false; for (let x = i; x < i + L; x++) if (cells[x] === 0) return false; return true; };
  // F[j][i]: blocks 0..j-1 fit exactly into cells 0..i-1;  B[j][i]: blocks j..k-1 fit into cells i..n-1
  const F = Array.from({ length: k + 1 }, () => new Uint8Array(n + 2));
  const B = Array.from({ length: k + 1 }, () => new Uint8Array(n + 2));
  F[0][0] = 1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) {
    if (!F[j][i]) continue;
    if (i < n && cells[i] !== 1) F[j][i + 1] = 1;
    if (j < k && fillable(i, clue[j])) {
      const e = i + clue[j];
      if (e === n) F[j + 1][n] = 1;
      else if (cells[e] !== 1) F[j + 1][e + 1] = 1;
    }
  }
  if (!F[k][n]) return null;
  B[k][n] = 1;
  for (let i = n; i >= 0; i--) for (let j = k; j >= 0; j--) {
    if (i < n && cells[i] !== 1 && B[j][i + 1]) B[j][i] = 1;
    if (j < k && fillable(i, clue[j])) {
      const e = i + clue[j];
      if ((e === n && B[j + 1][n]) || (e < n && cells[e] !== 1 && B[j + 1][e + 1])) B[j][i] = 1;
    }
  }
  const canEmpty = new Uint8Array(n), canFill = new Uint8Array(n);
  for (let x = 0; x < n; x++) if (cells[x] !== 1) for (let j = 0; j <= k; j++) if (F[j][x] && B[j][x + 1]) { canEmpty[x] = 1; break; }
  for (let j = 0; j < k; j++) {
    const L = clue[j];
    for (let i = 0; i + L <= n; i++) {
      if (!F[j][i] || !fillable(i, L)) continue;
      const e = i + L;
      if (!((e === n && B[j + 1][n]) || (e < n && cells[e] !== 1 && B[j + 1][e + 1]))) continue;
      for (let x = i; x < e; x++) canFill[x] = 1;
      if (e < n) canEmpty[e] = canEmpty[e] || (cells[e] !== 1 ? 1 : 0);
    }
  }
  const out = cells.slice();
  for (let x = 0; x < n; x++) {
    if (!canEmpty[x] && !canFill[x]) return null;
    if (out[x] === -1) out[x] = canFill[x] && !canEmpty[x] ? 1 : !canFill[x] && canEmpty[x] ? 0 : -1;
  }
  return out;
}

/** solve as far as line logic goes. Returns the grid (-1 where undecided) or null on a contradiction. */
export function lineSolve(w: number, h: number, rows: number[][], cols: number[][], start?: number[]): number[] | null {
  const g = start ? start.slice() : Array(w * h).fill(-1);
  const dirtyR = new Set<number>([...Array(h).keys()]), dirtyC = new Set<number>([...Array(w).keys()]);
  while (dirtyR.size || dirtyC.size) {
    for (const r of [...dirtyR]) {
      dirtyR.delete(r);
      const line = g.slice(r * w, r * w + w), res = solveLine(rows[r], line);
      if (!res) return null;
      for (let c = 0; c < w; c++) if (res[c] !== line[c]) { g[r * w + c] = res[c]; dirtyC.add(c); }
    }
    for (const c of [...dirtyC]) {
      dirtyC.delete(c);
      const line = Array.from({ length: h }, (_, r) => g[r * w + c]), res = solveLine(cols[c], line);
      if (!res) return null;
      for (let r = 0; r < h; r++) if (res[r] !== line[r]) { g[r * w + c] = res[r]; dirtyR.add(r); }
    }
  }
  return g;
}

export function cluesFor(sol: number[], w: number, h: number) {
  const rows = Array.from({ length: h }, (_, r) => clueOf(sol.slice(r * w, r * w + w)));
  const cols = Array.from({ length: w }, (_, c) => clueOf(Array.from({ length: h }, (_, r) => sol[r * w + c])));
  return { rows, cols };
}

/** squares to show at the start (filled or crossed) so that line logic alone reaches the picture */
export function givensFor(sol: number[], w: number, h: number, f: () => number): number[] {
  const { rows, cols } = cluesFor(sol, w, h);
  const known = Array(w * h).fill(-1);
  for (let guard = 0; guard < w * h; guard++) {
    const g = lineSolve(w, h, rows, cols, known)!;
    const open = g.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0);
    if (!open.length) break;
    const i = open[Math.floor(f() * open.length)];
    known[i] = sol[i];
  }
  return known;
}

/** a random picture of blobs that line logic can solve, tweaking undecided squares as needed */
export function randomPicture(w: number, h: number, f: () => number, density = 0.56): number[] {
  for (let attempt = 0; ; attempt++) {
    let g = Array.from({ length: w * h }, () => (f() < density ? 1 : 0));
    // one smoothing pass turns noise into shapes
    g = g.map((v, i) => {
      const r = Math.floor(i / w), c = i % w;
      let s = 0, t = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue; t++; s += g[rr * w + cc]; }
      return s * 2 > t ? 1 : s * 2 === t ? v : 0;
    });
    for (let k = 0; k < w * h; k++) {
      const { rows, cols } = cluesFor(g, w, h), res = lineSolve(w, h, rows, cols)!;
      const open = res.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0);
      if (!open.length) {
        const fill = g.reduce((a, b) => a + b, 0) / g.length;
        if (fill > 0.3 && fill < 0.8) return g;
        break;
      }
      // fill an undecided square: more ink, fewer ambiguous gaps
      const i = open[Math.floor(f() * open.length)];
      g[i] = 1;
    }
    if (attempt > 40) return g; // practically unreachable; the caller adds givens
  }
}
