/** Tile-matching solitaire on stacked layouts (Mahjong Solitaire, Domino Zen).
 *  Deals are built backwards from an empty layout, so every deal can be cleared. */
import type { TurnGame, Action, OptionDef } from '../core/types';
import { C, type Item } from '../core/scene';
import { rng, type Rng } from '../core/rng';
import { ensureTileDefs, TH, TW, tileSvg } from './mjtiles';

export type P = [number, number, number]; // x, y in half-tile units, layer

/** layer = rows of strings; '#' marks a tile starting at that half-unit column */
export function layer(rows: string[], z: number, ox = 0, oy = 0): P[] {
  const out: P[] = [];
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') out.push([x + ox, y * 2 + oy, z]); });
  return out;
}
/** filled rectangle of tiles w×h (in tiles) */
export function rect(w: number, h: number, z: number, ox: number, oy: number): P[] {
  const out: P[] = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out.push([ox + c * 2, oy + r * 2, z]);
  return out;
}

interface S { seed: number; pos: P[]; face: (number | null)[]; layout: string; removed: number; shuffles: number; moves: number }

export interface TileSet {
  /** list of faces making up the full bag (pairs are drawn from it) */
  bag: number[];
  match(a: number, b: number): boolean;
  symbol(f: number): string;
  name(f: number): string;
}

const overlaps = (a: P, b: P) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;

interface Graph { above: number[][]; below: number[][]; left: number[][]; right: number[][] }
const graphs = new WeakMap<P[], Graph>();
function graph(pos: P[]): Graph {
  let g = graphs.get(pos);
  if (g) return g;
  const n = pos.length;
  g = { above: [], below: [], left: [], right: [] };
  for (let i = 0; i < n; i++) { g.above.push([]); g.below.push([]); g.left.push([]); g.right.push([]); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    const p = pos[i], q = pos[j];
    if (q[2] === p[2] + 1 && overlaps(p, q)) g.above[i].push(j);
    if (q[2] === p[2] - 1 && overlaps(p, q)) g.below[i].push(j);
    if (q[2] === p[2] && Math.abs(q[1] - p[1]) < 2) {
      if (q[0] === p[0] - 2) g.left[i].push(j);
      if (q[0] === p[0] + 2) g.right[i].push(j);
    }
  }
  graphs.set(pos, g);
  return g;
}

function isFree(pos: P[], has: (i: number) => boolean, i: number) {
  const g = graph(pos);
  if (g.above[i].some(has)) return false;
  return !(g.left[i].some(has) && g.right[i].some(has));
}

/** play a random valid clearing order on the empty layout, then give each removed pair matching faces —
 *  the recorded order is a guaranteed solution */
export function deal(pos: P[], set: TileSet, r: Rng): number[] | null {
  const n = pos.length;
  const alive = new Array(n).fill(true);
  const order: number[] = [];
  const has = (j: number) => alive[j];
  for (let step = 0; step < n / 2; step++) {
    const free: { i: number; k: number }[] = [];
    for (let i = 0; i < n; i++) if (alive[i] && isFree(pos, has, i)) free.push({ i, k: pos[i][2] + r.f() * 1.6 });
    if (free.length < 2) return null;
    // clear tall stacks early so the last tiles are not left piled on each other
    free.sort((a, b) => b.k - a.k);
    const a = free[0].i;
    const b = free[1 + r.int(Math.min(free.length - 1, 4))].i;
    alive[a] = alive[b] = false;
    order.push(a, b);
  }
  // assign faces: pairs from the bag
  const bag = r.shuffle(set.bag.slice());
  const pairs: [number, number][] = [];
  const used = new Array(bag.length).fill(false);
  for (let k = 0; k < bag.length && pairs.length < n / 2; k++) {
    if (used[k]) continue;
    for (let m = k + 1; m < bag.length; m++) if (!used[m] && set.match(bag[k], bag[m])) { used[k] = used[m] = true; pairs.push([bag[k], bag[m]]); break; }
  }
  while (pairs.length < n / 2) pairs.push(pairs[pairs.length % Math.max(1, pairs.length)] || [bag[0], bag[0]]);
  r.shuffle(pairs);
  const face = new Array(n).fill(0);
  for (let k = 0; k < order.length; k += 2) { const [a, b] = pairs[k / 2]; face[order[k]] = a; face[order[k + 1]] = b; }
  return face;
}

export function makeTileMatch(cfg: { set: TileSet; layouts: Record<string, P[]>; rules: string; label: string; back: string }): TurnGame<S> {
  const names = Object.keys(cfg.layouts);
  const options: OptionDef[] = [{ key: 'layout', label: 'Layout', type: 'select', default: names[0], choices: names.map((n) => ({ value: n, label: n })) }];
  const freeIdx = (s: S) => s.face.map((f, i) => (f != null && isFree(s.pos, (j) => s.face[j] != null, i) ? i : -1)).filter((i) => i >= 0);
  const pairs = (s: S): Action[] => {
    const fr = freeIdx(s);
    const out: Action[] = [];
    for (let a = 0; a < fr.length; a++) for (let b = a + 1; b < fr.length; b++) {
      const i = fr[a], j = fr[b];
      if (cfg.set.match(s.face[i]!, s.face[j]!)) out.push({ k: 'pair', i, j, path: ['t' + i, 't' + j], set: true });
    }
    return out;
  };
  const left = (s: S) => s.face.filter((f) => f != null).length;
  return {
    kind: 'turn',
    rules: cfg.rules,
    options,
    sound: () => 'pop',
    engine: {
      setup: (o) => {
        const layout = cfg.layouts[o.options.layout] ? o.options.layout : names[0];
        const pos = cfg.layouts[layout];
        const s: S = { seed: o.seed, pos, face: [], layout, removed: 0, shuffles: 0, moves: 0 };
        const r = rng(s);
        let face: number[] | null = null;
        for (let t = 0; t < 60 && !face; t++) face = deal(pos, cfg.set, r);
        s.face = face || r.shuffle(cfg.set.bag.slice(0, pos.length));
        return s;
      },
      toAct: (s) => (left(s) ? [0] : []),
      legal: (s) => {
        const L = pairs(s);
        if (!L.length && left(s)) L.push({ k: 'shuffle', path: ['@shuffle'], label: 'Shuffle tiles' });
        return L;
      },
      apply: (s0, a) => {
        const s: S = structuredClone(s0);
        s.moves++;
        if (a.k === 'shuffle') {
          const idx = s.face.map((f, i) => (f != null ? i : -1)).filter((i) => i >= 0);
          const fs = rng(s).shuffle(idx.map((i) => s.face[i]!));
          idx.forEach((i, k) => (s.face[i] = fs[k]));
          s.shuffles++;
        } else { s.face[a.i] = null; s.face[a.j] = null; s.removed += 2; }
        return s;
      },
      result: (s) => (left(s) ? null : { winners: [0], scores: [s.shuffles], low: true, text: `Cleared ${s.layout} in ${s.moves} moves${s.shuffles ? ` with ${s.shuffles} shuffle${s.shuffles > 1 ? 's' : ''}` : ''}` }),
      status: (s) => `${left(s)} tiles left · ${pairs(s).length} matches available`,
      bot: (s) => {
        const L = pairs(s);
        if (!L.length) return { k: 'shuffle', path: ['@shuffle'], label: 'Shuffle tiles' };
        // prefer pairs that uncover the most tiles (higher layers first)
        return L.slice().sort((a, b) => (s.pos[b.i][2] + s.pos[b.j][2]) - (s.pos[a.i][2] + s.pos[a.j][2]))[0];
      },
    },
    scene: (s, ctx) => {
      ensureTileDefs();
      const xs = s.pos.map((p) => p[0]), ys = s.pos.map((p) => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs) + 2, minY = Math.min(...ys), maxY = Math.max(...ys) + 2;
      const hu = TW / 2, hv = TH / 2;
      const W = (maxX - minX) * hu + 80, H = (maxY - minY) * hv + 90;
      const has = (j: number) => s.face[j] != null;
      const items: Item[] = [];
      s.pos.forEach((p, i) => {
        const f = s.face[i];
        if (f == null) return;
        const free = isFree(s.pos, has, i);
        items.push({ k: 'svg', id: 't' + i, x: 40 + (p[0] - minX) * hu - p[2] * 5, y: 30 + (p[1] - minY) * hv - p[2] * 5, w: TW, h: TH, z: p[2] * 1000 + p[1] * 10 - p[0], hl: 'none', html: tileSvg(cfg.set.symbol(f), { dim: !free && ctx.settings.hints }) });
      });
      items.push({ k: 'text', x: W - 20, y: H - 16, t: `${left(s)} tiles`, size: 18, anchor: 'end', fill: C.fg, op: 0.8 });
      return { w: W, h: H, bg: cfg.back, items };
    },
  };
}
