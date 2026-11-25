/** Traffic Jam — slide the cars and trucks up, down, left and right in their lanes until the auto-rickshaw
 *  can drive out of the gate on the right. A slide of any length is one move. */

export const N = 6, ROW = 2;
export interface Car { id: string; x: number; y: number; len: number; h: boolean }

/** 36 letters row by row: A the rickshaw, other letters cars and trucks, o empty */
export function parse(board: string): Car[] {
  const seen = new Map<string, number[]>();
  for (let i = 0; i < N * N; i++) { const c = board[i]; if (c === 'o' || c === '.') continue; (seen.get(c) ?? seen.set(c, []).get(c)!).push(i); }
  const cars: Car[] = [];
  for (const [id, cells] of seen) {
    const x = cells[0] % N, y = Math.floor(cells[0] / N), h = cells.length > 1 && cells[1] === cells[0] + 1;
    cars.push({ id, x, y, len: cells.length, h });
  }
  cars.sort((a, b) => (a.id === 'A' ? -1 : b.id === 'A' ? 1 : a.id < b.id ? -1 : 1));
  return cars;
}
export function occupancy(cars: Car[]) {
  const g = new Int8Array(N * N).fill(-1);
  cars.forEach((c, i) => { for (let k = 0; k < c.len; k++) g[c.h ? c.y * N + c.x + k : (c.y + k) * N + c.x] = i; });
  return g;
}
/** how far a car can slide: the lowest and highest place along its lane */
export function range(cars: Car[], i: number): [number, number] {
  const g = occupancy(cars), c = cars[i], at = (q: number) => (c.h ? c.y * N + q : q * N + c.x), p = c.h ? c.x : c.y;
  let lo = p, hi = p;
  while (lo - 1 >= 0 && g[at(lo - 1)] < 0) lo--;
  while (hi + c.len < N && g[at(hi + c.len)] < 0) hi++;
  // the rickshaw may drive on out of the gate
  return [lo, hi];
}
export const solved = (cars: Car[]) => cars[0].x === N - 2;
export function moveCar(cars: Car[], i: number, p: number): Car[] { return cars.map((c, k) => (k === i ? (c.h ? { ...c, x: p } : { ...c, y: p }) : c)); }

/** the fewest moves to get out from here, and the first of them (breadth-first over every reachable car park) */
export function solve(cars: Car[]): { moves: number; first: [number, number] | null } | null {
  const n = cars.length, P5: number[] = [1];
  for (let i = 1; i <= n; i++) P5.push(P5[i - 1] * 5);
  const pos = new Int8Array(n), g = new Int8Array(N * N);
  const decode = (s: number) => { for (let i = 0; i < n; i++) { pos[i] = s % 5; s = (s - pos[i]) / 5; } };
  const start = cars.reduce((s, c, i) => s + (c.h ? c.x : c.y) * P5[i], 0);
  if (start % 5 === N - 2) return { moves: 0, first: null };
  const prev = new Map<number, number>([[start, -1]]), q = [start];
  for (let k = 0; k < q.length; k++) {
    const s = q[k];
    decode(s); g.fill(-1);
    for (let i = 0; i < n; i++) { const c = cars[i]; for (let j = 0; j < c.len; j++) g[c.h ? c.y * N + pos[i] + j : (pos[i] + j) * N + c.x] = i; }
    for (let i = 0; i < n; i++) {
      const c = cars[i], base = s - pos[i] * P5[i], at = (p: number) => (c.h ? c.y * N + p : p * N + c.x);
      const tryP = (p: number) => {
        const t = base + p * P5[i];
        if (prev.has(t)) return false;
        prev.set(t, s); q.push(t);
        if (t % 5 === N - 2) {
          // walk back to the first move
          let cur = t, moves = 0, before = prev.get(cur)!;
          while (before !== start) { cur = before; before = prev.get(cur)!; moves++; }
          decode(cur);
          const pc = Array.from(pos);
          decode(start);
          const car = pc.findIndex((v, j) => v !== pos[j]);
          return { moves: moves + 1, first: [car, pc[car]] as [number, number] };
        }
        return false;
      };
      for (let p = pos[i] - 1; p >= 0 && g[at(p)] < 0; p--) { const r = tryP(p); if (r) return r; }
      for (let p = pos[i] + c.len; p < N && g[at(p)] < 0; p++) { const r = tryP(p - c.len + 1); if (r) return r; }
    }
  }
  return null;
}
