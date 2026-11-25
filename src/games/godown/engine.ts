/** Godown — the warehouse puzzle: walk the porter round the floor and push every sack onto a marked
 *  bay. A sack can only be pushed, never pulled, and only one at a time. */

export type Dir = 0 | 1 | 2 | 3; // right, down, left, up
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], LETTERS = 'rdlu';
export interface Board { w: number; h: number; wall: Uint8Array; goal: Uint8Array; inside: Uint8Array; goals: number[]; boxes0: number[]; keeper0: number }
export interface State { boxes: number[]; keeper: number; facing: Dir; moves: number; pushes: number }
export interface Step { dir: Dir; push: number; from: number }

/** a level in the usual notation: # wall, . bay, $ sack, * sack on a bay, @ porter, + porter on a bay */
export function parse(map: string[]): Board {
  const h = map.length, w = Math.max(...map.map((r) => r.length)), N = w * h;
  const wall = new Uint8Array(N), goal = new Uint8Array(N), inside = new Uint8Array(N), boxes0: number[] = [];
  let keeper0 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = map[y][x] ?? ' ', i = y * w + x;
    if (ch === '#') wall[i] = 1;
    if (ch === '.' || ch === '*' || ch === '+') goal[i] = 1;
    if (ch === '$' || ch === '*') boxes0.push(i);
    if (ch === '@' || ch === '+') keeper0 = i;
  }
  // the floor is what the porter can reach, walking round the sacks
  const q = [keeper0]; inside[keeper0] = 1;
  for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) {
    const x = (q[k] % w) + DX[d], y = Math.floor(q[k] / w) + DY[d], n = y * w + x;
    if (x >= 0 && y >= 0 && x < w && y < h && !wall[n] && !inside[n]) { inside[n] = 1; q.push(n); }
  }
  const goals = [...goal.keys()].filter((i) => goal[i]);
  return { w, h, wall, goal, inside, goals, boxes0, keeper0 };
}
export const start = (b: Board): State => ({ boxes: b.boxes0.slice(), keeper: b.keeper0, facing: 1, moves: 0, pushes: 0 });
const free = (b: Board, s: State, i: number) => b.inside[i] === 1 && !s.boxes.includes(i);
function next(b: Board, i: number, d: Dir) { const x = (i % b.w) + DX[d], y = Math.floor(i / b.w) + DY[d]; return x < 0 || y < 0 || x >= b.w || y >= b.h ? -1 : y * b.w + x; }

/** one step of the porter; a sack in the way is pushed if the floor beyond it is clear */
export function move(b: Board, s: State, d: Dir): { s: State; step: Step } | null {
  const n = next(b, s.keeper, d);
  if (n < 0 || !b.inside[n]) return null;
  const k = s.boxes.indexOf(n);
  if (k < 0) return { s: { ...s, keeper: n, facing: d, moves: s.moves + 1 }, step: { dir: d, push: -1, from: s.keeper } };
  const m = next(b, n, d);
  if (m < 0 || !free(b, s, m)) return null;
  const boxes = s.boxes.slice(); boxes[k] = m;
  return { s: { boxes, keeper: n, facing: d, moves: s.moves + 1, pushes: s.pushes + 1 }, step: { dir: d, push: k, from: s.keeper } };
}
export const solved = (b: Board, s: State) => s.boxes.every((i) => b.goal[i] === 1);
export const onBay = (b: Board, s: State) => s.boxes.filter((i) => b.goal[i]).length;

/** the shortest walk to a floor square, round the sacks (no pushing) */
export function walkTo(b: Board, s: State, target: number): Dir[] | null {
  if (!free(b, s, target)) return null;
  if (target === s.keeper) return [];
  const prev = new Int32Array(b.w * b.h).fill(-2); prev[s.keeper] = -1;
  const q = [s.keeper];
  for (let k = 0; k < q.length; k++) {
    if (q[k] === target) break;
    for (let d = 0; d < 4; d++) { const n = next(b, q[k], d as Dir); if (n >= 0 && prev[n] === -2 && free(b, s, n)) { prev[n] = q[k]; q.push(n); } }
  }
  if (prev[target] === -2) return null;
  const out: Dir[] = [];
  for (let c = target; prev[c] !== -1; c = prev[c]) { const p = prev[c]; out.unshift((c - p === 1 ? 0 : c - p === b.w ? 1 : c - p === -1 ? 2 : 3) as Dir); }
  return out;
}
/** a sack that can never reach a bay: pushed into a corner, or along a wall with no bay on it */
export function stuck(b: Board, s: State): number[] {
  const wallAt = (i: number, d: Dir) => { const n = next(b, i, d); return n < 0 || !b.inside[n]; };
  return s.boxes.filter((i) => !b.goal[i] && ((wallAt(i, 0) || wallAt(i, 2)) && (wallAt(i, 1) || wallAt(i, 3))));
}
/** play a solution written as r d l u (capitals for pushes) */
export function replay(b: Board, sol: string): State | null {
  let s = start(b);
  for (const ch of sol) { const d = LETTERS.indexOf(ch.toLowerCase()) as Dir, r = move(b, s, d); if (!r || (r.step.push >= 0) !== (ch !== ch.toLowerCase())) return null; s = r.s; }
  return s;
}
