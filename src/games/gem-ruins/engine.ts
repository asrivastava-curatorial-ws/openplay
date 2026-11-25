/** Gem Ruins rules: a grid of tiles with falling rocks and gems, keys, doors, spikes and scorpions.
 *  One call to step() is one tick: the player moves (or waits), then rocks fall, then scorpions crawl. */

export interface Level { name: string; need: number; rows: string[] }
export interface Bug { x: number; y: number; dx: number }
export interface St { w: number; h: number; g: string[]; fall: boolean[]; px: number; py: number; gems: number; keys: number; need: number; bugs: Bug[]; dead: boolean; won: boolean; moves: number }
export type Dir = 'L' | 'R' | 'U' | 'D' | '.';

/** # wall · . dirt · space empty · O rock · * gem · K key · D door · ^ spikes · E exit · P start · B scorpion */
export function load(l: Level): St {
  const h = l.rows.length, w = Math.max(...l.rows.map((r) => r.length));
  const g: string[] = [], bugs: Bug[] = [];
  let px = 1, py = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let ch = l.rows[y][x] ?? '#';
    if (ch === 'P') { px = x; py = y; ch = ' '; }
    if (ch === 'B') { bugs.push({ x, y, dx: 1 }); ch = ' '; }
    g.push(ch);
  }
  return { w, h, g, fall: g.map(() => false), px, py, gems: 0, keys: 0, need: l.need, bugs, dead: false, won: false, moves: 0 };
}

const ROUND = (ch: string) => ch === 'O' || ch === '*';

export function step(s0: St, d: Dir): St {
  if (s0.dead || s0.won) return s0;
  const s: St = { ...s0, g: s0.g.slice(), fall: s0.fall.slice(), bugs: s0.bugs.map((b) => ({ ...b })), moves: s0.moves + 1 };
  const W = s.w, at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= s.h ? '#' : s.g[y * W + x]), set = (x: number, y: number, ch: string) => (s.g[y * W + x] = ch);
  // 1. the player
  if (d !== '.') {
    const dx = d === 'L' ? -1 : d === 'R' ? 1 : 0, dy = d === 'U' ? -1 : d === 'D' ? 1 : 0, nx = s.px + dx, ny = s.py + dy, t = at(nx, ny);
    let go = false;
    if (t === ' ' || t === '.') go = true;
    else if (t === '*') { s.gems++; go = true; }
    else if (t === 'K') { s.keys++; go = true; }
    else if (t === 'D' && s.keys > 0) { s.keys--; go = true; }
    else if (t === '^') { go = true; s.dead = true; }
    else if (t === 'E' && s.gems >= s.need) { go = true; s.won = true; }
    else if (t === 'O' && dy === 0 && at(nx + dx, ny) === ' ' && !s.fall[ny * W + nx]) { set(nx + dx, ny, 'O'); go = true; }
    if (go) { if (t !== 'E') set(nx, ny, ' '); s.px = nx; s.py = ny; }
    if (s.won || s.dead) return s;
  }
  // 2. rocks and gems fall, and roll off other rocks and gems
  const moved = new Set<number>();
  for (let y = s.h - 2; y >= 0; y--) for (let x = 0; x < W; x++) {
    const i = y * W + x, ch = s.g[i];
    if (!ROUND(ch) || moved.has(i)) continue;
    const below = at(x, y + 1), onPlayer = s.px === x && s.py === y + 1;
    const bug = s.bugs.findIndex((b) => b.x === x && b.y === y + 1);
    if (onPlayer) { if (s.fall[i]) s.dead = true; s.fall[i] = false; continue; }
    if (bug >= 0 && s.fall[i]) { s.bugs.splice(bug, 1); set(x, y + 1, '*'); s.fall[(y + 1) * W + x] = false; continue; }
    if (below === ' ' && bug < 0) { set(x, y, ' '); set(x, y + 1, ch); s.fall[i] = false; s.fall[i + W] = true; moved.add(i + W); continue; }
    if (ROUND(below) && !s.fall[(y + 1) * W + x]) {
      for (const sx of [-1, 1]) {
        const free = (xx: number, yy: number) => at(xx, yy) === ' ' && !(s.px === xx && s.py === yy) && !s.bugs.some((b) => b.x === xx && b.y === yy);
        if (free(x + sx, y) && free(x + sx, y + 1)) { set(x, y, ' '); set(x + sx, y, ch); s.fall[i] = false; s.fall[i + sx] = true; moved.add(i + sx); break; }
      }
      if (moved.has(i - 1) || moved.has(i + 1)) continue;
    }
    s.fall[i] = false;
  }
  // 3. scorpions walk left and right through open space
  for (const b of s.bugs) {
    const free = (x: number) => at(x, b.y) === ' ';
    if (free(b.x + b.dx)) b.x += b.dx; else { b.dx = -b.dx; if (free(b.x + b.dx)) b.x += b.dx; }
    if (b.x === s.px && b.y === s.py) s.dead = true;
  }
  if (s.bugs.some((b) => b.x === s.px && b.y === s.py)) s.dead = true;
  return s;
}

export const key = (s: St) => `${s.px},${s.py},${s.gems},${s.keys}|${s.g.join('')}|${s.fall.map((x) => (x ? 1 : 0)).join('')}|${s.bugs.map((b) => `${b.x},${b.y},${b.dx}`).join(';')}`;

/** best-first search for a way through (used by the tests and the hint): heads for the nearest gem
 *  while more are needed, then for the exit */
export function solve(start: St, limit = 300000): Dir[] | null {
  const h = (s: St) => {
    let best = Infinity;
    if (s.gems < s.need) { for (let i = 0; i < s.g.length; i++) if (s.g[i] === '*') best = Math.min(best, Math.abs((i % s.w) - s.px) + Math.abs(Math.floor(i / s.w) - s.py)); }
    else { const e = s.g.indexOf('E'); best = Math.abs((e % s.w) - s.px) + Math.abs(Math.floor(e / s.w) - s.py); }
    return (s.need - Math.min(s.need, s.gems)) * 40 + (best === Infinity ? 99 : best);
  };
  const seen = new Map<string, [string, Dir] | null>([[key(start), null]]);
  const heap: [number, St][] = [[h(start), start]];
  const push = (e: [number, St]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  while (heap.length && seen.size < limit) {
    const [, s] = pop(), ks = key(s);
    for (const d of ['L', 'R', 'U', 'D', '.'] as Dir[]) {
      const n = step(s, d);
      if (n.dead) continue;
      const kn = key(n);
      if (seen.has(kn)) continue;
      seen.set(kn, [ks, d]);
      if (n.won) {
        const path: Dir[] = [];
        for (let c: string = kn; seen.get(c); c = seen.get(c)![0]) path.unshift(seen.get(c)![1]);
        return path;
      }
      push([n.moves * 0.25 + h(n), n]);
    }
  }
  return null;
}
