/** Proves that a level can be finished: every piece of gold can be fetched in some order and the way out
 *  reached, counting refilling holes but not the guards. Used by the tests, the level maker and the editor. */
import { H, W, type Level, type Tile } from './engine';

const LIFE = 42, RUN = 1;   // how long a hole stays open, in tiles run (a little less than in the game)
type Hole = [number, number];   // cell, steps left
export interface Proof { ok: boolean; why?: string; order?: number[]; missing?: number[]; /** the moves from start to finish */ route?: string }

/** The cells of `want` that can be reached from a cell, with the moves for each. It first looks without
 *  digging, then with one hole open at a time, then two, up to four: what is easy is found at once. */
export function reach(tiles: Tile[], gates: [number, number][], from: number, exit: boolean, want: number[], gold: Set<number>, most = 4): Map<number, string> {
  const out = new Map<number, string>();
  for (let k = 0; k <= most && out.size < want.length; k++) for (const [c, w] of search(tiles, gates, from, exit, new Set(want.filter((q) => !out.has(q))), gold, k)) out.set(c, w);
  return out;
}
function search(tiles: Tile[], gates: [number, number][], from: number, exit: boolean, want: Set<number>, gold: Set<number>, most: number, limit = 90000): Map<number, string> {
  const out = new Map<number, string>(), seen = new Map<string, number>(), need = want.size;
  const lad = (c: number) => c >= 0 && c < W * H && (tiles[c] === 'H' || (exit && tiles[c] === '^'));
  const wall = (c: number, x: number, h: Hole[]) => { if (x < 0 || x >= W || c < 0 || c >= W * H) return true; const t = tiles[c]; if (t === '#') { for (const q of h) if (q[0] === c) return false; return true; } return t === '@' || t === 'D' || t === '%'; };
  interface N { c: number; h: Hole[]; p: N | null; m: string }
  let list: N[] = [{ c: from, h: [], p: null, m: '' }], n = 0;
  const path = (q: N) => { const s: string[] = []; for (let k: N | null = q; k; k = k.p) s.push(k.m); return s.reverse().join(''); };
  while (list.length && n < limit && out.size < need) {
    const next: N[] = [];
    for (const q of list) {
      const x = q.c % W, y = Math.floor(q.c / W); let key = String(q.c), low = LIFE; for (const k of q.h) { key += '.' + k[0]; if (k[1] < low) low = k[1]; }
      const was = seen.get(key); if (was !== undefined && was >= low) continue; seen.set(key, low); n++;
      if (want.has(q.c) && !out.has(q.c) && !q.h.some((k) => k[0] === q.c)) out.set(q.c, path(q));
      const below = q.c + W, stand = y === H - 1 || wall(below, x, q.h) || lad(below) || lad(q.c) || tiles[q.c] === '-';
      const add = (c: number, m: string, cost = RUN, extra?: number) => {
        const h: Hole[] = [], cx = c % W, cy = Math.floor(c / W);
        for (const k of q.h) { const left = k[1] - cost; if (left <= 0) { if (k[0] === c) return; continue; } if (Math.abs((k[0] % W) - cx) > 3 || cy - Math.floor(k[0] / W) > 2) continue; h.push([k[0], left]); }
        if (extra !== undefined) { h.push([extra, LIFE]); h.sort((a, b) => a[0] - b[0]); } next.push({ c, h, p: q, m });
      };
      if (!stand) { add(below, 'd'); continue; }
      if (!wall(q.c - 1, x - 1, q.h)) add(q.c - 1, 'l'); if (!wall(q.c + 1, x + 1, q.h)) add(q.c + 1, 'r');
      if (lad(q.c) && y > 0 && !wall(q.c - W, x, q.h)) add(q.c - W, 'u');
      if (y < H - 1 && !wall(below, x, q.h)) add(below, 'd');
      if (tiles[q.c] === 'O') { const i = gates.findIndex(([a, b]) => a === x && b === y), o = gates[i ^ 1]; if (o) add(o[1] * W + o[0], 'o'); }
      if (q.h.length < most && y < H - 1) for (const s of [-1, 1]) { const nx = x + s, side = q.c + s, d = below + s; if (nx < 0 || nx >= W || tiles[d] !== '#' || wall(side, nx, q.h) || lad(side) || gold.has(side) || q.h.some((k) => k[0] === d)) continue; add(q.c, s < 0 ? 'L' : 'R', 2, d); }
    }
    list = next;
  }
  return out;
}
/** can everything in `want` be visited one after another, starting from `from`? */
function chain(tiles: Tile[], gates: [number, number][], from: number, want: number[], gold: Set<number>): Proof {
  const nodes = [from, ...want.filter((c) => c !== from)], tops = Array.from({ length: W }, (_, x) => x).filter((c) => tiles[c] === 'H' || tiles[c] === '^');
  let miss: Proof = { ok: false };
  for (const most of [1, 4]) {
    const maps = nodes.map((c) => reach(tiles, gates, c, false, nodes, gold, most));
    const lost = nodes.filter((_, i) => i > 0 && !maps[0].has(nodes[i])); if (lost.length) { miss = { ok: false, why: 'cannot be reached from the start', missing: lost }; continue; }
    // whoever reaches more of the others comes first
    const order = nodes.map((_, i) => i).slice(1).sort((a, b) => maps[b].size - maps[a].size); order.unshift(0);
    const way = new Map<number, string>(); let gap = false;
    for (let i = 1; i < order.length && !gap; i++) { const w = maps[order[i - 1]].get(nodes[order[i]]); if (w === undefined) { gap = true; miss = { ok: false, why: 'cannot be fetched together', missing: [nodes[order[i - 1]], nodes[order[i]]] }; } else way.set(nodes[order[i]], w); }
    if (gap) continue;
    const last = nodes[order[order.length - 1]], end = reach(tiles, gates, last, true, tops, new Set(), most), top = tops.find((c) => end.has(c));
    if (top === undefined) { miss = { ok: false, why: 'the way out cannot be reached', missing: [last] }; continue; }
    const stops = [...order.slice(1).map((i) => nodes[i]), top]; way.set(top, end.get(top)!); return { ok: true, order: stops, route: stops.map((c) => way.get(c)!).join('') };
  }
  return miss;
}
export function solve(L: Level): Proof {
  if (!L.heroes.length) return { ok: false, why: 'no hero' };
  const c = (p: { x: number; y: number }) => p.y * W + p.x, gold = L.items.filter((i) => i.k === 'gold').map(c), start = L.heroes[0][1] * W + L.heroes[0][0];
  if (!gold.length) return { ok: false, why: 'no gold' };
  const bad = [...L.items, ...L.heroes.map(([x, y]) => ({ x, y })), ...L.guards.map(([x, y]) => ({ x, y }))].filter((i) => '#@D%'.includes(L.tiles[c(i)]));
  if (bad.length) return { ok: false, why: 'something is inside a wall', missing: bad.map(c) };
  if (!L.tiles.slice(0, W).some((t) => t === 'H' || t === '^')) return { ok: false, why: 'no ladder to the top row' };
  const doors = L.tiles.includes('D'), cracks = L.tiles.includes('%');
  const all = new Set(gold);
  if (!doors && !cracks) return chain(L.tiles, L.gates, start, gold, all);
  // keys and bombs first, with everything still shut; then the rest
  const tools = L.items.filter((i) => (doors && i.k === 'key') || (cracks && i.k === 'bomb')).map(c), before = reach(L.tiles, L.gates, start, false, tools, all), have = tools.filter((t) => before.has(t));
  if (!have.length) return { ok: false, why: 'the key or bomb cannot be reached', missing: tools };
  const open = L.tiles.map((t) => (t === 'D' || t === '%' ? ' ' : t)) as Tile[]; let route = before.get(have[0])!, from = have[0];
  for (const t of have.slice(1)) { const w = reach(L.tiles, L.gates, from, false, [t], all).get(t); if (w === undefined) return { ok: false, why: 'keys and bombs cannot be fetched together', missing: have }; route += w; from = t; }
  const rest = chain(open, L.gates, from, gold, all); return rest.ok ? { ...rest, route: route + rest.route } : rest;
}
