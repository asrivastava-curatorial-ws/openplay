/** Dot Link — join each pair of matching dots with a line along the squares, without crossing another
 *  line, so that every square is used. Puzzles come from a random path through every square (made by
 *  "backbite" moves, which keep a path covering the grid while shuffling it), cut into pieces. */

export interface Puzzle { n: number; dots: { c: number; a: number; b: number }[]; answer: number[][] }

function rng(seed: number) { let s = (Math.imul(seed + 0x2b7e, 2654435761) | 1) >>> 0; return () => { let t = (s = (s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const near = (n: number, a: number, b: number) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1;

export function make(n: number, seed: number, colours = n + Math.floor(n / 3)): Puzzle {
  const r = rng(seed), N = n * n;
  // a path through every square, row by row, then shuffled
  let path: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) path.push(y * n + (y % 2 ? n - 1 - x : x));
  const at = new Int32Array(N);
  const index = () => path.forEach((c, i) => (at[c] = i));
  index();
  for (let k = 0; k < N * 40; k++) {
    if (r() < 0.5) { path.reverse(); index(); }
    const e = path[0], x = e % n, y = Math.floor(e / n), nb: number[] = [];
    if (x > 0) nb.push(e - 1); if (x < n - 1) nb.push(e + 1); if (y > 0) nb.push(e - n); if (y < n - 1) nb.push(e + n);
    const q = nb[Math.floor(r() * nb.length)], j = at[q];
    if (j <= 1) continue;
    path = [...path.slice(0, j).reverse(), ...path.slice(j)];
    index();
  }
  // cut it into pieces of three or more, whose ends don't touch
  for (let tries = 0; tries < 200; tries++) {
    const cuts = new Set<number>();
    while (cuts.size < colours - 1) cuts.add(3 + Math.floor(r() * (N - 5)));
    const sorted = [0, ...[...cuts].sort((a, b) => a - b), N], pieces: number[][] = [];
    let ok = true;
    for (let i = 0; i + 1 < sorted.length; i++) {
      const p = path.slice(sorted[i], sorted[i + 1]);
      if (p.length < 3 || near(n, p[0], p[p.length - 1])) { ok = false; break; }
      pieces.push(p);
    }
    if (!ok) continue;
    return { n, dots: pieces.map((p, c) => ({ c, a: p[0], b: p[p.length - 1] })), answer: pieces };
  }
  return make(n, seed + 1, colours);
}
/** whether every pair is joined by its line and every square is used */
export function check(p: Puzzle, lines: Map<number, number[]>) {
  const used = new Set<number>();
  let joined = 0;
  for (const d of p.dots) {
    const l = lines.get(d.c);
    if (!l || l.length < 2) continue;
    const ok = (l[0] === d.a && l[l.length - 1] === d.b) || (l[0] === d.b && l[l.length - 1] === d.a);
    if (ok) joined++;
    for (const c of l) used.add(c);
  }
  return { joined, full: used.size === p.n * p.n, solved: joined === p.dots.length && used.size === p.n * p.n, filled: used.size };
}
