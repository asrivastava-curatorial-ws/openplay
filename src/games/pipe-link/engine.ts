/** Pipe Link — every square holds a piece of pipe. Turn the pieces until the water from the tank in the
 *  middle reaches every house, with no pipe left open. Pieces join up and down, left and right; the
 *  puzzle is a random spanning tree of the grid, with each piece then turned at random. */

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const; // up, right, down, left as bits 1, 2, 4, 8
export const bit = (d: number) => 1 << d;
export const rot = (m: number, k = 1) => { let r = m; for (let i = 0; i < ((k % 4) + 4) % 4; i++) r = ((r << 1) | (r >> 3)) & 15; return r; };
export interface Puzzle { n: number; src: number; solution: number[]; tiles: number[] }

function rng(seed: number) { let s = (Math.imul(seed + 0x51ed, 2654435761) | 1) >>> 0; return () => { let t = (s = (s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a spanning tree grown out from the middle, preferring long runs and few crossroads */
export function make(n: number, seed: number): Puzzle {
  const r = rng(seed), N = n * n, src = Math.floor(n / 2) * n + Math.floor(n / 2), sol = new Array<number>(N).fill(0);
  const inTree = new Uint8Array(N); inTree[src] = 1;
  const edges: [number, number][] = [];
  const addEdges = (c: number) => { for (let d = 0; d < 4; d++) { const x = (c % n) + DIRS[d][0], y = Math.floor(c / n) + DIRS[d][1]; if (x >= 0 && y >= 0 && x < n && y < n && !inTree[y * n + x]) edges.push([c, d]); } };
  addEdges(src);
  let count = 1;
  while (count < N) {
    // pick a frontier edge at random, but avoid making a piece with four arms
    let k = Math.floor(r() * edges.length), tries = 0;
    while (tries++ < 12) { const [c] = edges[k]; const arms = [0, 1, 2, 3].filter((d) => sol[c] & bit(d)).length; if (arms < 3 || r() < 0.08) break; k = Math.floor(r() * edges.length); }
    const [c, d] = edges[k]; edges.splice(k, 1);
    const x = (c % n) + DIRS[d][0], y = Math.floor(c / n) + DIRS[d][1], t = y * n + x;
    if (inTree[t]) continue;
    inTree[t] = 1; count++;
    sol[c] |= bit(d); sol[t] |= bit((d + 2) % 4);
    addEdges(t);
  }
  const tiles = sol.map((m) => rot(m, Math.floor(r() * 4)));
  // never hand out a puzzle that is already done
  if (solvedOf(n, src, tiles)) { const k = tiles.findIndex((m) => rot(m, 1) !== m); tiles[k] = rot(tiles[k], 1); }
  return { n, src, solution: sol, tiles };
}
/** the squares the water reaches from the tank */
export function wet(n: number, src: number, tiles: number[]) {
  const seen = new Int16Array(n * n).fill(-1), q = [src];
  seen[src] = 0;
  for (let k = 0; k < q.length; k++) {
    const c = q[k], x = c % n, y = Math.floor(c / n);
    for (let d = 0; d < 4; d++) {
      if (!(tiles[c] & bit(d))) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const t = ny * n + nx;
      if (seen[t] >= 0 || !(tiles[t] & bit((d + 2) % 4))) continue;
      seen[t] = seen[c] + 1; q.push(t);
    }
  }
  return seen;
}
/** pipes that point at nothing, or at a square that doesn't point back */
export function leaks(n: number, tiles: number[]) {
  const out: number[] = [];
  for (let c = 0; c < n * n; c++) {
    const x = c % n, y = Math.floor(c / n);
    for (let d = 0; d < 4; d++) {
      if (!(tiles[c] & bit(d))) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || !(tiles[ny * n + nx] & bit((d + 2) % 4))) { out.push(c); break; }
    }
  }
  return out;
}
export function solvedOf(n: number, src: number, tiles: number[]) { const w = wet(n, src, tiles); return leaks(n, tiles).length === 0 && w.every((v) => v >= 0); }
/** the fewest turns to bring each piece round to the answer (a straight pipe looks the same half a turn round) */
export function turnsNeeded(p: Puzzle) {
  let t = 0;
  p.tiles.forEach((m, i) => { for (let k = 0; k < 4; k++) if (rot(m, k) === p.solution[i]) { t += k; break; } });
  return t;
}
