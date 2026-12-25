/** Surang — run, climb, dig and grab the treasure. An original game in the tradition of the early-80s
 *  dig-and-run platformers: its own levels, characters and extras. Plain data, 60 steps a second. */
import { rng, type Seeded } from '../../core/rng';

export const W = 28, H = 16, T = 20;
/** tiles: space, # brick, @ stone, H ladder, - rope, ? false brick, ^ way out (appears with the last
 *  gold), D door, % cracked stone (bombs only), O gateway */
export type Tile = ' ' | '#' | '@' | 'H' | '-' | '?' | '^' | 'D' | '%' | 'O';
export type Item = 'gold' | 'bomb' | 'glue' | 'cloak' | 'key';
export interface Level { name: string; tiles: Tile[]; items: { k: Item; x: number; y: number }[]; heroes: [number, number][]; guards: [number, number][]; gates: [number, number][]; theme?: number; par?: number }

const OPS: Record<string, Tile> = { f: '#', s: '@', l: 'H', r: '-', t: '?', '^': '^', d: 'D', q: '%', x: ' ' };
const ITEMS: Record<string, Item> = { $: 'gold', b: 'bomb', g: 'glue', c: 'cloak', k: 'key' };
/** Levels are written as short orders: "f12:0-9,14" bricks in row 12, "l5:9-11" a ladder in column 5,
 *  "$8:3,20" gold, "e" guards, "p" the hero, "o" gateways (in pairs), "M" mirrors the left half so far */
export function parse(name: string, src: string, theme = 0): Level {
  const L: Level = { name, tiles: Array(W * H).fill(' '), items: [], heroes: [], guards: [], gates: [], theme };
  const put = (x: number, y: number, t: Tile) => { if (x >= 0 && x < W && y >= 0 && y < H) L.tiles[y * W + x] = t; };
  for (const op of src.trim().split(/\s+/)) {
    if (op === 'M') {
      for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) L.tiles[y * W + W - 1 - x] = L.tiles[y * W + x];
      for (const i of [...L.items]) L.items.push({ ...i, x: W - 1 - i.x });
      for (const g of [...L.guards]) L.guards.push([W - 1 - g[0], g[1]]);
      continue;
    }
    const m = /^(.)(\d+):(.+)$/.exec(op); if (!m) throw new Error(`${name}: cannot read "${op}"`);
    const [, k, at, rest] = m, n = +at;
    for (const part of rest.split(',')) {
      const [a, b = a] = part.split('-').map(Number);
      for (let q = a; q <= b; q++) {
        if (k === 'l' || k === '^') put(n, q, OPS[k]);
        else if (OPS[k]) put(q, n, OPS[k]);
        else if (ITEMS[k]) L.items.push({ k: ITEMS[k], x: q, y: n });
        else if (k === 'e') L.guards.push([q, n]);
        else if (k === 'p') L.heroes.push([q, n]);
        else if (k === 'o') { put(q, n, 'O'); L.gates.push([q, n]); }
        else throw new Error(`${name}: unknown order "${op}"`);
      }
    }
  }
  return L;
}
/** the plain picture of a level, for the editor and for sharing */
const SIGN: Record<Item, string> = { gold: '$', bomb: 'b', glue: 'g', cloak: 'c', key: 'k' };
/** two things in one place: gold or a watchman on a rope or a ladder */
export const BOTH: Record<string, string> = { '-$': '&', 'H$': '+', '-E': 'e', HE: 'w' };
export const toText = (L: Level) => { const t = L.tiles.map((c) => (c === ' ' ? '.' : c)) as string[]; for (const i of L.items) t[i.y * W + i.x] = BOTH[t[i.y * W + i.x] + SIGN[i.k]] ?? SIGN[i.k]; for (const [x, y] of L.guards) t[y * W + x] = BOTH[t[y * W + x] + 'E'] ?? 'E'; for (const [x, y] of L.heroes) t[y * W + x] = 'P'; return Array.from({ length: H }, (_, y) => t.slice(y * W, y * W + W).join('')).join('\n'); };
export function fromText(name: string, s: string): Level {
  const L: Level = { name, tiles: Array(W * H).fill(' '), items: [], heroes: [], guards: [], gates: [], theme: 0 };
  s.split('\n').slice(0, H).forEach((row, y) => [...row].slice(0, W).forEach((c, x) => {
    const two = Object.keys(BOTH).find((k) => BOTH[k] === c); if (two) { L.tiles[y * W + x] = two[0] as Tile; c = two[1]; }
    const it = (Object.keys(SIGN) as Item[]).find((k) => SIGN[k] === c);
    if (it) L.items.push({ k: it, x, y }); else if (c === 'E') L.guards.push([x, y]); else if (c === 'P') L.heroes.push([x, y]);
    else if ('#@H-?^D%O'.includes(c)) { L.tiles[y * W + x] = c as Tile; if (c === 'O') L.gates.push([x, y]); }
  }));
  return L;
}

export type Pose = 'stand' | 'run' | 'climb' | 'rope' | 'fall' | 'dig' | 'stuck' | 'birth' | 'dead';
export interface Actor { x: number; y: number; face: 1 | -1; st: Pose; t: number; go: number; gold: number; dir: Dir; hole: number; wait: number; glued: number; lead: number; /** the last tile where he looked for gold */ last: number }
export interface Hero extends Actor { bombs: number; glue: number; keys: number; cloak: number; back: number; dug: number }
export type Dir = 0 | 1 | 2 | 3 | 4;   // none, left, right, up, down
export interface Input { left?: boolean; right?: boolean; up?: boolean; down?: boolean; digL?: boolean; digR?: boolean; use?: boolean; glue?: boolean }
export interface Game extends Seeded {
  lv: Level; tiles: Tile[]; items: Level['items']; holes: { x: number; y: number; t: number }[]; heroes: Hero[]; guards: Actor[]; bombs: { x: number; y: number; t: number }[]; puddles: { x: number; y: number; t: number }[]; blasts: { x: number; y: number; t: number }[];
  t: number; open: boolean; done: '' | 'won' | 'dead'; score: number; lives: number; coop: boolean; pace: number; ev: { k: string; x: number; y: number; n?: number }[]; r: ReturnType<typeof rng>;
}
export const DIG = 14, OPEN = 470, FILL = 60, STUCK = 165, BIRTH = 45, FUSE = 75, CLOAK = 480, GLUED = 260;
const at = (x: number, y: number) => y * W + x, cell = (v: number) => Math.round(v / T);
const hero = (x: number, y: number): Hero => ({ x: x * T, y: y * T, face: 1, st: 'stand', t: 0, go: 0, gold: 0, dir: 0, hole: -1, wait: 0, glued: 0, lead: 0, last: -1, bombs: 0, glue: 0, keys: 0, cloak: 0, back: 0, dug: 0 });

export function newGame(lv: Level, seed: number, o: { lives?: number; score?: number; coop?: boolean; pace?: number } = {}): Game {
  const s = { seed } as Seeded, start = lv.heroes[0] ?? [0, H - 1], g = { ...s, lv, tiles: lv.tiles.slice(), items: lv.items.map((i) => ({ ...i })), holes: [], heroes: [hero(start[0], start[1])], guards: [], bombs: [], puddles: [], blasts: [], t: 0, open: false, done: '', score: o.score ?? 0, lives: o.lives ?? 5, coop: !!o.coop, pace: o.pace ?? 1, ev: [] } as unknown as Game;
  g.r = rng(g);
  if (o.coop) { const b = lv.heroes[1] ?? start; g.heroes.push(hero(b[0], b[1])); }
  g.guards = lv.guards.map(([x, y]) => ({ x: x * T, y: y * T, face: 1, st: 'stand', t: 0, go: 0, gold: 0, dir: 0, hole: -1, wait: 0, glued: 0, lead: 0, last: -1 }));
  if (!left(g)) openExit(g);
  return g;
}

export const left = (g: Game) => g.items.filter((i) => i.k === 'gold').length + g.guards.filter((e) => e.gold).length;
export const holeAt = (g: Game, x: number, y: number) => g.holes.find((h) => h.x === x && h.y === y);
export const tile = (g: Game, x: number, y: number): Tile => (x < 0 || x >= W || y >= H ? '@' : y < 0 ? ' ' : g.tiles[at(x, y)]);
const block = (g: Game, x: number, y: number) => { if (x < 0 || x >= W || y >= H || y < 0) return true; const c = g.tiles[at(x, y)]; return c === '@' || c === 'D' || c === '%' || (c === '#' && !holeAt(g, x, y)); };
const ladder = (g: Game, x: number, y: number) => { const c = tile(g, x, y); return y >= 0 && (c === 'H' || (c === '^' && g.open)); };
const rope = (g: Game, x: number, y: number) => tile(g, x, y) === '-' && y >= 0;
const plugged = (g: Game, x: number, y: number) => g.guards.some((e) => e.st === 'stuck' && cell(e.x) === x && cell(e.y) === y);
const floor = (g: Game, x: number, y: number) => y + 1 >= H || block(g, x, y + 1) || ladder(g, x, y + 1);

function openExit(g: Game) { g.open = true; g.ev.push({ k: 'exit', x: 0, y: 0 }); }
const to0 = (v: number, by: number) => (v > 0 ? Math.max(0, v - by) : Math.min(0, v + by));

/** moves an actor one step in a direction; true if it moved */
function go(g: Game, a: Actor, d: Dir, v: number): boolean {
  const cx = cell(a.x), cy = cell(a.y), ox = a.x - cx * T, oy = a.y - cy * T;
  if (d === 1 || d === 2) {
    const s = d === 1 ? -1 : 1; a.face = s;
    if (ox * s >= 0 && block(g, cx + s, cy)) { if (ox) a.x = cx * T; return false; }
    a.x += s * v; a.y = cy * T + to0(oy, v); a.go += v;
    a.st = rope(g, cell(a.x), cy) && !floor(g, cell(a.x), cy) ? 'rope' : 'run';
    return true;
  }
  if (d === 3) {
    if (oy > 0) { a.y -= Math.min(v, oy); a.x = cx * T + to0(ox, v); a.go += v; a.st = 'climb'; return true; }
    if (!ladder(g, cx, cy) || (cy === 0 ? oy <= 0 : block(g, cx, cy - 1) && oy <= 0)) return false;
    a.y -= v; a.x = cx * T + to0(ox, v); a.go += v; a.st = 'climb'; return true;
  }
  if (d === 4) {
    if (oy < 0) { a.y += Math.min(v, -oy); a.x = cx * T + to0(ox, v); a.go += v; a.st = 'climb'; return true; }
    if (block(g, cx, cy + 1)) return false;
    a.y += v; a.x = cx * T + to0(ox, v); a.go += v; a.st = ladder(g, cx, cy + 1) || ladder(g, cx, cy) ? 'climb' : 'fall'; return true;
  }
  return false;
}
const held = (g: Game, a: Actor, heads: boolean) => { const cx = cell(a.x), cy = cell(a.y), oy = a.y - cy * T; return ladder(g, cx, cy) || (oy > 0 && ladder(g, cx, cy + 1)) || (oy === 0 && (rope(g, cx, cy) || floor(g, cx, cy) || (heads && plugged(g, cx, cy + 1)))); };
const drop = (a: Actor, v: number) => { const cx = cell(a.x); a.x = cx * T + to0(a.x - cx * T, v); const next = a.y + v, line = Math.ceil(a.y / T) * T; a.y = a.y < line && next > line ? line : next; a.st = 'fall'; };

// ------------------------------------------------------------------ the hero
export function canDig(g: Game, h: Actor, s: 1 | -1) {
  const cx = cell(h.x), cy = cell(h.y), x = cx + s, y = cy + 1;
  if (Math.abs(h.y - cy * T) > 2 || y >= H || x < 0 || x >= W) return false;
  if (g.tiles[at(x, y)] !== '#' || holeAt(g, x, y) || block(g, x, cy) || ladder(g, x, cy)) return false;
  return !g.items.some((i) => i.x === x && i.y === cy) && (floor(g, cx, cy) || ladder(g, cx, cy) || rope(g, cx, cy) || plugged(g, cx, y));
}
function heroStep(g: Game, h: Hero, i: Input) {
  h.t++; if (h.cloak > 0) h.cloak--;
  if (h.st === 'dead') return;
  if (h.st === 'dig') { if (--h.dug <= 0) h.st = 'stand'; return; }
  const cx = cell(h.x), cy = cell(h.y);
  if (!held(g, h, true)) { if (h.st !== 'fall') g.ev.push({ k: 'fall', x: h.x, y: h.y }); drop(h, 2); if (held(g, h, true)) { h.st = rope(g, cell(h.x), cell(h.y)) ? 'rope' : 'stand'; g.ev.push({ k: 'land', x: h.x, y: h.y }); } return; }
  if (i.digL || i.digR) {
    const s = i.digL ? -1 : 1;
    if (canDig(g, h, s)) { h.x = cx * T; h.y = cy * T; h.face = s; h.st = 'dig'; h.dug = DIG; g.holes.push({ x: cx + s, y: cy + 1, t: 0 }); g.ev.push({ k: 'dig', x: (cx + s) * T, y: (cy + 1) * T }); return; }
  }
  if (i.use && h.bombs > 0) { h.bombs--; g.bombs.push({ x: cx, y: cy, t: FUSE }); g.ev.push({ k: 'fuse', x: h.x, y: h.y }); }
  if (i.glue && h.glue > 0 && floor(g, cx, cy) && !g.puddles.some((p) => p.x === cx && p.y === cy)) { h.glue--; g.puddles.push({ x: cx, y: cy, t: 0 }); g.ev.push({ k: 'splat', x: h.x, y: h.y }); }
  if (i.up && tile(g, cx, cy) === 'O' && !h.wait && Math.abs(h.x - cx * T) < 8) { const n = g.lv.gates.findIndex(([x, y]) => x === cx && y === cy), o = g.lv.gates[n ^ 1]; if (o) { h.x = o[0] * T; h.y = o[1] * T; h.wait = 25; g.ev.push({ k: 'gate', x: h.x, y: h.y }); return; } }
  if (!i.up && h.wait > 0) h.wait--;
  // a door opens with a key
  for (const s of [-1, 1]) if ((s < 0 ? i.left : i.right) && h.keys > 0 && tile(g, cx + s, cy) === 'D') { h.keys--; for (let y = cy; y >= 0 && g.tiles[at(cx + s, y)] === 'D'; y--) g.tiles[at(cx + s, y)] = ' '; for (let y = cy + 1; y < H && g.tiles[at(cx + s, y)] === 'D'; y++) g.tiles[at(cx + s, y)] = ' '; g.ev.push({ k: 'door', x: (cx + s) * T, y: cy * T }); }
  let moved = false;
  if (i.up) moved = go(g, h, 3, 2); if (!moved && i.down) moved = go(g, h, 4, 2);
  if (!moved && i.left) moved = go(g, h, 1, 2); else if (!moved && i.right) moved = go(g, h, 2, 2);
  if (!moved && h.st !== 'climb' && h.st !== 'rope') h.st = 'stand';
  if (!moved && h.st === 'climb' && !ladder(g, cell(h.x), cell(h.y))) h.st = 'stand';
  if (h.go % 40 < 2 && moved) g.ev.push({ k: 'step', x: h.x, y: h.y });
}
function pickUp(g: Game, h: Hero) {
  const cx = cell(h.x), cy = cell(h.y); if (Math.abs(h.x - cx * T) > 7 || Math.abs(h.y - cy * T) > 7) return;
  const n = g.items.findIndex((i) => i.x === cx && i.y === cy); if (n < 0) return;
  const [it] = g.items.splice(n, 1);
  if (it.k === 'gold') { g.score += 250; g.ev.push({ k: 'gold', x: h.x, y: h.y, n: left(g) }); if (!left(g) && !g.open) openExit(g); return; }
  if (it.k === 'bomb') h.bombs++; else if (it.k === 'glue') h.glue += 2; else if (it.k === 'key') h.keys++; else h.cloak = CLOAK;
  g.score += 50; g.ev.push({ k: 'item', x: h.x, y: h.y });
}

// ------------------------------------------------------------------ the guards
/** Guards are quick but simple: along their own floor they look for the ladder or the drop that gets
 *  them closest to the hero's row, and run there. Knowing that is how you fool them. */
export function think(g: Game, e: Actor, h: Hero): Dir {
  const x = cell(e.x), y = cell(e.y), hx = cell(h.x), hy = cell(h.y);
  const walk = (cx: number, cy: number) => floor(g, cx, cy) || rope(g, cx, cy) || ladder(g, cx, cy) || !!holeAt(g, cx, cy + 1);
  if (y === hy) { let c = x; const s = Math.sign(hx - x); while (c !== hx && !block(g, c + s, y) && walk(c, y)) c += s; if (c === hx) return s < 0 ? 1 : s > 0 ? 2 : 0; }
  let best = Infinity, dir: Dir = 0;
  const cost = (row: number, col: number, far: number) => Math.abs(row - hy) * 14 + (row > hy ? 9 : 0) + Math.abs(col - hx) * 0.8 + far;
  const look = (cx: number, first: Dir, far: number) => {
    if (ladder(g, cx, y) && !block(g, cx, y - 1) && y > 0) { let r = y; while (r > 0 && ladder(g, cx, r) && !block(g, cx, r - 1)) { r--; const side = [-1, 1].some((s) => !block(g, cx + s, r) && walk(cx + s, r)); if (side || r === hy) { const c = cost(r, cx, far); if (c < best) { best = c; dir = first || 3; } } if (r === hy) break; } }
    if (y + 1 < H && !block(g, cx, y + 1) && !holeAt(g, cx, y + 1)) { let r = y + 1; for (;;) { const rest = floor(g, cx, r) || rope(g, cx, r), side = [-1, 1].some((s) => !block(g, cx + s, r) && walk(cx + s, r)); if (rest || (ladder(g, cx, r) && side)) { const c = cost(r, cx, far); if (c < best) { best = c; dir = first || 4; } if (r === hy) break; } if (r + 1 >= H || block(g, cx, r + 1)) break; r++; } }
  };
  look(x, 0, 0);
  for (const s of [-1, 1] as const) for (let cx = x, n = 1; ; n++) { if (block(g, cx + s, y) || !walk(cx, y)) break; cx += s; look(cx, s < 0 ? 1 : 2, n * 0.9); if (!walk(cx, y)) break; }
  const stay = cost(y, x, 3); if (best >= stay + 14) return hx < x ? 1 : hx > x ? 2 : 0;
  return dir;
}
function guardStep(g: Game, e: Actor, n: number) {
  e.t++;
  if (e.st === 'birth') { if (e.t > BIRTH) { e.st = 'fall'; e.t = 0; } return; }
  const cx = cell(e.x), cy = cell(e.y), here = holeAt(g, cx, cy);
  if (e.st === 'stuck') {
    if (e.t < STUCK) return;
    // up and out, unless somebody stands on the lid
    if (g.guards.some((o) => o !== e && o.st !== 'stuck' && cell(o.x) === cx && cell(o.y) === cy - 1)) return;
    e.y -= 1; e.go++; if (e.y <= (e.lead - 1) * T) { e.y = (e.lead - 1) * T; e.st = 'run'; e.hole = at(cx, e.lead); e.dir = 0; e.t = 0; const h = target(g, e); e.dir = h && h.x < e.x ? 1 : 2; }
    return;
  }
  if (e.glued > 0) { e.glued--; return; }
  const puddle = g.puddles.findIndex((p) => p.x === cx && p.y === cy && Math.abs(e.x - cx * T) < 5 && Math.abs(e.y - cy * T) < 5);
  if (puddle >= 0) { g.puddles.splice(puddle, 1); e.glued = GLUED; g.ev.push({ k: 'glued', x: e.x, y: e.y }); return; }
  const over = e.hole >= 0 && at(cx, cy + 1) === e.hole && e.y === cy * T; if (e.hole >= 0 && !over && Math.abs(e.x - (e.hole % W) * T) >= T / 2) e.hole = -1;
  if (!held(g, e, true) && !over) {
    drop(e, 2);
    const nx = cell(e.x), ny = cell(e.y), pit = holeAt(g, nx, ny);
    if (pit && e.y >= ny * T && at(nx, ny) !== e.hole) { e.x = nx * T; e.y = ny * T; e.st = 'stuck'; e.t = 0; e.lead = ny; g.score += 75; g.ev.push({ k: 'trap', x: e.x, y: e.y }); if (e.gold) { e.gold = 0; lay(g, nx, ny - 1); } }
    else if (held(g, e, true)) { e.st = 'stand'; e.dir = 0; }
    return;
  }
  void here;
  const mid = e.x === cx * T && e.y === cy * T;
  if (mid) {
    // once on every tile: he may take gold, and after a while he drops it again
    if (e.last !== at(cx, cy)) {
      e.last = at(cx, cy); const i = g.items.findIndex((q) => q.k === 'gold' && q.x === cx && q.y === cy);
      if (i >= 0 && !e.gold && g.r.f() < 0.6) { g.items.splice(i, 1); e.gold = 1; e.wait = 0; }
      else if (e.gold && i < 0 && ++e.wait > 9 && g.r.f() < 0.1 && floor(g, cx, cy) && !g.items.some((q) => q.x === cx && q.y === cy) && tile(g, cx, cy) === ' ' && !over) { e.gold = 0; g.items.push({ k: 'gold', x: cx, y: cy }); }
    }
    if (!over) { const h = target(g, e); e.dir = h ? think(g, e, h) : g.r.f() < 0.5 ? 1 : 2; }
  }
  // guards queue up behind each other; two that meet head-on pass after a moment
  const dx = e.dir === 1 ? -1 : e.dir === 2 ? 1 : 0, dy = e.dir === 3 ? -1 : e.dir === 4 ? 1 : 0, near = (o: Actor, x: number, y: number) => Math.abs(o.x - x) < T * 0.55 && Math.abs(o.y - y) < T * 0.55;
  if (g.guards.some((o, k) => {
    if (k === n || o.st === 'birth') return false;
    if (k < n && o.st !== 'stuck' && o.dir && e.lead < 60 && near(o, e.x, e.y)) return true;   // both in one place: the first one goes first
    if ((o.st === 'stuck' && !dy) || !near(o, e.x + dx * T * 0.8, e.y + dy * T * 0.8)) return false;
    if (!o.dir || o.dir === e.dir) return true;
    return e.lead < ((o.dir + 1) >> 1 === (e.dir + 1) >> 1 ? 40 : 400);   // head-on, or crossing his way
  })) { e.lead++; return; }
  e.lead = Math.max(0, e.lead - 0.25);
  const slow = g.pace; e.wait += 0; e.go += 0;
  if (slow < 1 && g.t % Math.round(1 / (1 - slow)) === 0) return;
  go(g, e, e.dir, 1); if (slow > 1 && g.t % Math.round(1 / (slow - 1)) === 0) go(g, e, e.dir, 1);
}
const target = (g: Game, e: Actor) => { let b: Hero | null = null, d = Infinity; for (const h of g.heroes) if (h.st !== 'dead' && h.cloak <= 0) { const q = Math.abs(h.x - e.x) + Math.abs(h.y - e.y) * 2; if (q < d) { d = q; b = h; } } return b; };
/** puts gold down here, or on the nearest free floor */
function lay(g: Game, x: number, y: number) {
  const free = (a: number, b: number) => a >= 0 && a < W && b >= 0 && b < H && !block(g, a, b) && !holeAt(g, a, b) && tile(g, a, b) !== 'O' && !g.items.some((i) => i.x === a && i.y === b);
  if (free(x, y)) { g.items.push({ k: 'gold', x, y }); return; }
  let best: [number, number] = [x, Math.max(0, y)], d = Infinity;
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) if (free(a, b) && floor(g, a, b)) { const q = Math.abs(a - x) + Math.abs(b - y) * 3; if (q < d) { d = q; best = [a, b]; } }
  g.items.push({ k: 'gold', x: best[0], y: best[1] });
}
function reborn(g: Game, e: Actor) {
  g.score += 100; g.ev.push({ k: 'crush', x: e.x, y: e.y });
  if (e.gold) { e.gold = 0; lay(g, cell(e.x), cell(e.y) - 1); }
  const free: number[] = []; for (let y = 1; y < 4 && !free.length; y++) for (let x = 0; x < W; x++) if (tile(g, x, y) === ' ' && !g.heroes.some((h) => Math.abs(h.x - x * T) < T * 5 && Math.abs(h.y - y * T) < T * 3)) free.push(at(x, y));
  const p = free.length ? free[g.r.int(free.length)] : at(0, 1); e.x = (p % W) * T; e.y = Math.floor(p / W) * T; e.st = 'birth'; e.t = 0; e.hole = -1; e.glued = 0; e.lead = 0; e.dir = 0;
}
function die(g: Game, h: Hero) { if (h.st === 'dead') return; h.st = 'dead'; h.t = 0; h.back = 130; g.lives--; g.ev.push({ k: 'die', x: h.x, y: h.y }); }

/** one step of 1/60 second */
export function step(g: Game, ins: Input[]) {
  if (g.done) return;
  g.t++;
  g.heroes.forEach((h, n) => { heroStep(g, h, ins[n] ?? {}); if (h.st !== 'dead') pickUp(g, h); });
  g.guards.forEach((e, n) => guardStep(g, e, n));
  for (const b of g.bombs) if (--b.t === 0) {
    g.ev.push({ k: 'boom', x: b.x * T, y: b.y * T }); g.blasts.push({ x: b.x, y: b.y, t: 24 });
    for (let y = b.y - 1; y <= b.y + 1; y++) for (let x = b.x - 2; x <= b.x + 2; x++) { if (Math.abs(x - b.x) === 2 && y !== b.y) continue; const c = tile(g, x, y); if (c === '%') g.tiles[at(x, y)] = ' '; else if (c === '#' && y < H && !holeAt(g, x, y)) g.holes.push({ x, y, t: DIG }); }
    for (const e of g.guards) if (e.st !== 'birth' && Math.abs(e.x - b.x * T) < T * 2.4 && Math.abs(e.y - b.y * T) < T * 1.5) reborn(g, e);
    for (const h of g.heroes) if (h.st !== 'dead' && Math.abs(h.x - b.x * T) < T * 1.5 && Math.abs(h.y - b.y * T) < T * 1.2) die(g, h);
  }
  g.bombs = g.bombs.filter((b) => b.t > 0); for (const b of g.blasts) b.t--; g.blasts = g.blasts.filter((b) => b.t > 0);
  for (const q of g.holes) if (++q.t === OPEN) g.ev.push({ k: 'fill', x: q.x * T, y: q.y * T });
  const shut = g.holes.filter((q) => q.t >= OPEN + FILL);
  if (shut.length) {
    g.holes = g.holes.filter((q) => q.t < OPEN + FILL);
    for (const q of shut) {
      const inside = (a: Actor) => cell(a.x) === q.x && Math.abs(a.y - q.y * T) < T * 0.6;
      for (const e of g.guards) if (e.st !== 'birth' && inside(e)) reborn(g, e);
      for (const h of g.heroes) if (inside(h)) die(g, h);
    }
  }
  for (const h of g.heroes) if (h.st !== 'dead' && h.cloak <= 0) for (const e of g.guards) if (e.st !== 'birth' && (e.st !== 'stuck' || Math.abs(e.y - h.y) < T * 0.4) && Math.abs(e.x - h.x) < T * 0.55 && Math.abs(e.y - h.y) < T * 0.6) { die(g, h); break; }
  if (g.open && g.heroes.some((h) => h.st !== 'dead' && h.y <= 0)) { g.done = 'won'; g.score += 1500; g.ev.push({ k: 'won', x: 0, y: 0 }); return; }
  for (const h of g.heroes) if (h.st === 'dead' && --h.back <= 0) {
    if (!g.coop || g.lives <= 0) { if (!g.heroes.some((o) => o.st !== 'dead')) g.done = 'dead'; h.back = 0; }
    else { const b = g.lv.heroes[g.heroes.indexOf(h)] ?? g.lv.heroes[0]; h.x = b[0] * T; h.y = b[1] * T; h.st = 'stand'; h.cloak = 120; h.t = 0; }
  }
}
