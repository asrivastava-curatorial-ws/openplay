/** Plays Surang while the watchmen are awake, to see that a level is fair and not only possible.
 *  It knows some ways through the level (from the solver), tries what the next four seconds or so could
 *  bring with the game's own engine, and does the first step of the best plan.
 *
 *      npx vite-node tests/tools/surang-bot.ts              all levels, three runs each (about 20 minutes)
 *      npx vite-node tests/tools/surang-bot.ts old4,new10 5
 */
import { rng } from '../../src/core/rng';
import { H, OPEN, T, W, canDig, holeAt, left, newGame, step, type Game, type Input, type Level, type Tile } from '../../src/games/surang/engine';
import { BOOKS } from '../../src/games/surang/levels';
import { reach, solve } from '../../src/games/surang/solve';

const N = W * H, FAR = 60000;
export interface Skill { /** how many plans are kept */ wide: number; /** how many tiles ahead */ deep: number; /** how much he keeps away from watchmen */ fear: number }
const SKILL: Skill = { wide: 30, deep: 24, fear: 0.6 };
const shutTile = (t: Tile) => t === 'D' || t === '%', wallTile = (t: Tile) => t === '#' || t === '@' || shutTile(t);
const cellOf = (a: { x: number; y: number }) => Math.max(0, Math.round(a.y / T)) * W + Math.round(a.x / T);

function copy(g: Game): Game {
  const q = { ...g, tiles: g.tiles.slice(), items: g.items.slice(), holes: g.holes.map((h) => ({ ...h })), heroes: g.heroes.map((h) => ({ ...h })), guards: g.guards.map((h) => ({ ...h })), bombs: g.bombs.map((h) => ({ ...h })), puddles: g.puddles.map((h) => ({ ...h })), blasts: [], ev: [] } as Game;
  q.r = rng(q); return q;
}

// ------------------------------------------------------------------ distances, as if nobody could dig
class Maps {
  private known = new Map<string, Uint16Array>(); /** doors and cracked stone */ private shuts: number[]; private shut: Uint16Array | null = null; private open: Uint16Array | null = null;
  /** walls of cracked stone, each one a list of cells */
  private walls: number[][] = [];
  constructor(private lv: Level) {
    this.shuts = lv.tiles.flatMap((t, c) => (shutTile(t) ? [c] : [])); const seen = new Set<number>();
    lv.tiles.forEach((t, c) => { if (t !== '%' || seen.has(c)) return; const wall = [c]; seen.add(c); for (const q of wall) for (const n of [q - 1, q + 1, q - W, q + W]) if (lv.tiles[n] === '%' && !seen.has(n)) { seen.add(n); wall.push(n); } this.walls.push(wall); });
  }
  /** how many bombs are missing for the walls that are still closed */
  short(g: Game) { return this.walls.length ? Math.max(0, this.walls.filter((w) => w.every((c) => g.tiles[c] === '%')).length - g.heroes[0].bombs - g.bombs.length - g.items.filter((i) => i.k === 'bomb').length) : 0; }
  get(tiles: Tile[], exit: boolean): Uint16Array {
    if (!this.shuts.length) return exit ? (this.open ??= this.make(tiles, true)) : (this.shut ??= this.make(tiles, false));
    let key = exit ? '!' : ''; for (const c of this.shuts) key += tiles[c];
    let D = this.known.get(key); if (!D) this.known.set(key, (D = this.make(tiles, exit))); return D;
  }
  private make(tiles: Tile[], exit: boolean) {
    const D = new Uint16Array(N * N).fill(FAR), ladder = (c: number) => c < N && (tiles[c] === 'H' || (exit && tiles[c] === '^')), wall = (c: number) => c >= N || wallTile(tiles[c]), next: number[][] = [];
    for (let c = 0; c < N; c++) {
      const to: number[] = [], x = c % W, y = Math.floor(c / W); next.push(to); if (wall(c)) continue;
      if (!(wall(c + W) || ladder(c + W) || ladder(c) || tiles[c] === '-')) { to.push(c + W); continue; }
      if (x > 0 && !wall(c - 1)) to.push(c - 1); if (x < W - 1 && !wall(c + 1)) to.push(c + 1);
      if (ladder(c) && y > 0 && !wall(c - W)) to.push(c - W); if (!wall(c + W)) to.push(c + W);
      if (tiles[c] === 'O') { const o = this.lv.gates[this.lv.gates.findIndex(([a, b]) => a === x && b === y) ^ 1]; if (o) to.push(o[1] * W + o[0]); }
    }
    const q = new Int32Array(N);
    for (let s = 0; s < N; s++) { let a = 0, b = 1; q[0] = s; D[s * N + s] = 0; while (a < b) { const c = q[a++], d = D[s * N + c] + 1; for (const n of next[c]) if (D[s * N + n] > d) { D[s * N + n] = d; q[b++] = n; } } }
    return D;
  }
}

// ------------------------------------------------------------------ ways through the level
interface Way { cells: number[]; /** where on the way a cell comes first */ first: Map<number, number>; /** holes: dug at, used until, cell */ digs: [number, number, number][]; /** doors and cracked stone on the way */ shut: [number, number][] }
function makeWay(g: Game, from: number, moves: string): Way {
  const cells = [from], dug: [number, number][] = []; let c = from;
  for (const m of moves) {
    if (m === 'L' || m === 'R') dug.push([cells.length - 1, c + W + (m === 'L' ? -1 : 1)]);
    else if (m === 'o') { const [x, y] = g.lv.gates[g.lv.gates.findIndex(([a, b]) => b * W + a === c) ^ 1]; c = y * W + x; }
    else c += m === 'l' ? -1 : m === 'r' ? 1 : m === 'u' ? -W : W;
    cells.push(c);
  }
  const first = new Map<number, number>(), shut: [number, number][] = [], digs: Way['digs'] = [];
  cells.forEach((q, i) => { if (!first.has(q)) first.set(q, i); if (shutTile(g.tiles[q])) shut.push([i, q]); });
  for (const [k, hole] of dug) { let until = 0; for (let i = k + 1; i < cells.length && i < k + 45; i++) if (cells[i] === hole) until = i; if (until) digs.push([k, until, hole]); }
  return { cells, first, digs, shut };
}
const goldOf = (g: Game) => g.items.filter((i) => i.k === 'gold').map((i) => i.y * W + i.x);
class Planner {
  private seen = new Map<string, Map<number, string>>();
  /** up to seven ways to fetch everything, each beginning with another piece of gold */
  ways(g: Game): Way[] {
    const h = g.heroes[0], at = cellOf(h), gates = g.lv.gates; if (h.st === 'fall' || wallTile(g.tiles[at])) return [];
    const tops = g.tiles.slice(0, W).flatMap((t, i) => (t === 'H' || t === '^' ? [i] : [])), gold = goldOf(g);
    if (g.open) { const m = reach(g.tiles, gates, at, true, tops, new Set()); return tops.flatMap((t) => (m.has(t) ? [makeWay(g, at, m.get(t)!)] : [])); }
    if (!gold.length) return [makeWay(g, at, '')];
    const shut = g.tiles.some(shutTile);
    if (shut && !h.keys && !h.bombs) { const p = solve({ ...g.lv, tiles: g.tiles, items: g.items, heroes: [[at % W, Math.floor(at / W)]], guards: [] }); if (p.ok) return [makeWay(g, at, p.route!)]; }
    const tiles = shut ? (g.tiles.map((t) => ((t === 'D' && h.keys) || (t === '%' && h.bombs) ? ' ' : t)) as Tile[]) : g.tiles, all = new Set(gold), sign = tiles.join('') + gold.join();
    const from = (c: number, exit: boolean) => { const key = `${c}${exit}${sign}`; let m = this.seen.get(key); if (!m) this.seen.set(key, (m = exit ? reach(tiles, gates, c, true, tops, new Set()) : reach(tiles, gates, c, false, gold.filter((o) => o !== c), all))); return m; };
    const start = reach(tiles, gates, at, false, gold, all), out: string[] = [];
    for (const one of gold) {
      let moves = start.get(one), c = one, rest = gold.filter((q) => q !== one); if (moves === undefined) continue;
      while (rest.length && moves !== undefined) {
        const m = from(c, false), can = rest.filter((q) => m.has(q)); if (!can.length) { moves = undefined; break; }
        // the nearest from which all the others can still be reached
        const good = can.filter((q) => rest.every((o) => o === q || from(q, false).has(o))), n = good.length ? good.reduce((a, b) => (m.get(b)!.length < m.get(a)!.length ? b : a)) : can.reduce((a, b) => (from(b, false).size > from(a, false).size ? b : a));
        moves += m.get(n)!; c = n; rest = rest.filter((q) => q !== n);
      }
      const end = moves === undefined ? [] : [...from(c, true).values()].sort((a, b) => a.length - b.length); if (end.length) out.push(moves + end[0]);
    }
    return out.sort((a, b) => a.length - b.length).slice(0, 7).map((m) => makeWay(g, at, m));
  }
}

// ------------------------------------------------------------------ how good is this? (smaller is better)
/** tiles still to go on one of the ways */
function toGo(g: Game, w: Way, D: Uint16Array): number {
  const h = g.heroes[0], c = cellOf(h), last = w.cells.length - 1; let top = last, v = 0;
  for (const i of g.items) if (i.k === 'gold') { const f = w.first.get(i.y * W + i.x); if (f === undefined) v += 12; else if (f < top) top = f; }
  const shut = w.shut.filter(([, q]) => shutTile(g.tiles[q])); v += shut.length * 15; for (const [i] of shut) if (i - 1 < top) top = i - 1;
  if (shut.length) for (const i of g.items) if ((i.k === 'key' && !h.keys && shut.some(([, q]) => g.tiles[q] === 'D')) || (i.k === 'bomb' && !h.bombs && !g.bombs.length && shut.some(([, q]) => g.tiles[q] === '%'))) top = Math.min(top, w.first.get(i.y * W + i.x) ?? top);
  if (!last) return v;
  let best = FAR;
  for (let j = top; j >= 0 && last - j < best; j--) {
    const d = D[c * N + w.cells[j]] + last - j; if (d >= best) continue;
    // a place behind a hole counts only while that hole is open for long enough
    if (w.digs.every(([k, until, q]) => { if (j <= k || j > until) return true; const o = holeAt(g, q % W, Math.floor(q / W)); return !!o && OPEN - o.t >= (until - j) * 10 + 5; })) best = d;
  }
  return v + (best >= FAR ? 400 : best);
}
function worth(g: Game, ways: Way[], maps: Maps, fear: number): number {
  const h = g.heroes[0]; if (h.st === 'dead') return 1e6 - g.t; if (g.done === 'won') return g.t - 1e6;
  const D = maps.get(g.tiles, g.open), c = cellOf(h), x = c % W, y = Math.floor(c / W), solid = (a: number, b: number) => b >= H || a < 0 || a >= W || (wallTile(g.tiles[b * W + a]) && !holeAt(g, a, b));
  let v = Math.min(...ways.map((w) => toGo(g, w, D))); const nothing = !g.open && !g.items.some((i) => i.k === 'gold');
  for (const q of g.holes) if (q.y + 1 >= H || (wallTile(g.tiles[(q.y + 1) * W + q.x]) && g.tiles[(q.y + 1) * W + q.x] !== '#')) v += 4;
  for (const e of g.guards) {
    const dx = Math.abs(e.x - h.x) / T, dy = Math.abs(e.y - h.y) / T; if (e.gold) v += 40 + (nothing ? Math.max(0, dx + dy - 5) * 0.6 : 0);
    if (e.st !== 'birth' && e.st !== 'stuck' && h.cloak <= 60) v += Math.max(0, 3.5 - dx - dy * 2) * 3 * fear;
  }
  if (h.cloak < 60) {
    // how much of the level he reaches before any watchman does: a small number means he is being cornered
    const them = g.guards.filter((e) => e.st !== 'birth').map((e) => [cellOf(e) * N, e.st === 'stuck' ? 90 : e.glued]); let free = 0;
    if (them.length) { for (let q = 0; q < N && free < 45; q++) { const d = D[c * N + q]; if (d < FAR && them.every(([e, late]) => (D[e + q] * 20) / g.pace + late > d * 10 + 14)) free++; } v += (45 - free) * (g.tiles[c + W] === '#' ? 0.35 : 0.7) * fear; }
  }
  v += maps.short(g) * 60;
  v += h.wait * 0.01;   // a gateway works again after "up" has been let go for a moment
  const pit = holeAt(g, x, y);
  if (pit) {
    // a way out: down, sideways, or on down by digging beside him in a pit that is two wide
    const down = (q: number) => !solid(q, y + 1) || (y + 1 < H && g.tiles[(y + 1) * W + q] === '#'); let out = !solid(x, y + 1);
    for (const s of [-1, 1]) for (let q = x + s; !out && !solid(q, y); q += s) out = !holeAt(g, q, y) || down(q);
    v += !out ? 300 : pit.t > OPEN - 90 ? 60 : 4;
  }
  return v;
}

// ------------------------------------------------------------------ choosing a step
const DO: Input[] = [{ left: true }, { right: true }, { up: true }, { down: true }, { digL: true }, { digR: true }, {}, { use: true }, { glue: true }];
/** holds a key until the next tile, carries out one dig, or waits for a sixth of a second */
function act(g: Game, i: Input) {
  const h = g.heroes[0]; if (i.digL || i.digR || i.use || i.glue) { step(g, [i]); for (let n = 0; h.st === 'dig' && !g.done && n < 20; n++) step(g, [{}]); return; }
  const move = i.left || i.right || i.up || i.down;
  for (let n = 0; n < 10 && !g.done && h.st !== 'dead'; n++) { step(g, [i]); if (move && n > 2 && h.x % T === 0 && h.y % T === 0) break; }
}
function choose(g: Game, ways: Way[], maps: Maps, s: Skill): Input {
  interface Node { g: Game; v: number; a: number }
  const root = copy(g); root.seed = (g.t * 7919 + 13) | 0;   // he cannot foresee chance
  let list: Node[] = [{ g: root, v: 0, a: -1 }], fall: Node | null = null;
  for (let d = 0; d < s.deep; d++) {
    const seen = new Map<string, Node>();
    for (const n of list) for (let a = 0; a < DO.length; a++) {
      const h = n.g.heroes[0]; if ((a === 7 && !h.bombs) || (a === 8 && !h.glue) || ((a === 4 || a === 5) && (h.st === 'fall' || !canDig(n.g, h, a === 4 ? -1 : 1)))) continue;
      const q = copy(n.g); act(q, DO[a]); const o = q.heroes[0], m: Node = { g: q, v: worth(q, ways, maps, s.fear) + d * 0.001, a: n.a < 0 ? a : n.a };
      if (q.done === 'won') return DO[m.a]; if (o.st === 'dead') { if (!fall || m.v < fall.v) fall = m; continue; }
      const key = [Math.round(o.x / 10), Math.round(o.y / 10), q.holes.map((k) => k.x + k.y * W).join('.'), q.items.length, q.guards.filter((e) => e.st === 'stuck').length, q.bombs.length, q.puddles.length, o.wait].join(), old = seen.get(key); if (!old || m.v < old.v) seen.set(key, m);
    }
    if (!seen.size) return fall ? DO[fall.a] : {};
    const per = new Map<number, number>(); list = [];   // not more than two plans for the same place
    for (const n of [...seen.values()].sort((a, b) => a.v - b.v)) { const c = cellOf(n.g.heroes[0]), k = per.get(c) ?? 0; if (k > 1) continue; per.set(c, k + 1); list.push(n); if (list.length >= s.wide) break; }
  }
  return DO[list[0].a];
}

export function play(lv: Level, seed: number, o: Partial<Skill> & { secs?: number; pace?: number; /** sees every step, for finding out what went wrong */ watch?: (g: Game, ways: Way[]) => void } = {}) {
  const s = { ...SKILL, ...o }, g = newGame(lv, seed, { pace: o.pace }), maps = new Maps(lv), planner = new Planner(); let ways: Way[] = [], sign = '', at = 0, some = left(g), since = 0, lost = 0;
  while (!g.done && g.t < (o.secs ?? 240) * 60) {
    if (g.heroes[0].st === 'dead') { step(g, [{}]); continue; }
    const now = g.open + goldOf(g).sort().join() + g.tiles.join(''); if (!ways.length || now !== sign || g.t - at > 120) {
      const w = planner.ways(g); if (w.length) { ways = w; sign = now; at = g.t; lost = 0; }
      // no way left, for example because the bombs are used up: a player would start again
      else if (g.heroes[0].st !== 'fall' && !wallTile(g.tiles[cellOf(g.heroes[0])]) && !g.bombs.length) { if (++lost > 8) return { end: 'stuck', secs: g.t / 60, left: left(g) }; for (let n = 0; n < 30 && !g.done; n++) step(g, [{}]); }
    }
    if (left(g) !== some) { some = left(g); since = g.t; }
    o.watch?.(g, ways); const fear = s.fear * Math.max(0.1, 1 - (g.t - since) / 1800);   // bolder when nothing has happened for a while
    act(g, ways.length ? choose(g, ways, maps, { ...s, fear }) : {});
  }
  return { end: g.done || 'time', secs: g.t / 60, left: left(g) };
}

if (!process.env.VITEST) {
  const only = process.argv.find((a) => /^(old|new)\d/.test(a))?.split(','), runs = +(process.argv.find((a) => /^\d+$/.test(a)) ?? 3);
  for (const b of BOOKS) b.levels.forEach((l, i) => {
    const id = b.id + (i + 1); if (only && !only.includes(id)) return;
    const r = Array.from({ length: runs }, (_, n) => play(l, (n + 1) * 101)), won = r.filter((q) => q.end === 'won').length;
    console.log(`${id.padEnd(6)}${l.name.padEnd(22)}won ${won} of ${runs}   ${r.map((q) => (q.end === 'won' ? `${q.secs.toFixed(0)}s` : `${q.end} after ${q.secs.toFixed(0)}s, ${q.left} left`)).join(' · ')}`);
  });
}
