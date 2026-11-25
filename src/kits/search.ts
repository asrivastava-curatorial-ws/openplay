/** Game-tree search for computer opponents in two-player (and some multi-player) board games:
 *  negamax with alpha-beta, iterative deepening, a time budget and an optional transposition table;
 *  plus a plain UCT Monte-Carlo tree search for games without a good evaluation (Go, Hex). */
import { R } from '../core/rng';

export const WIN = 1_000_000;

/** thinking-time budget; tests run with a tiny budget so whole games finish quickly */
export const think = (ms: number) => ((import.meta as any).env?.MODE === 'test' ? Math.min(ms, 30) : ms);

export interface Searchable<S, M> {
  moves(s: S): M[];
  play(s: S, m: M): S;
  /** player to move */
  turn(s: S): number;
  /** static score for the player to move */
  evaluate(s: S): number;
  /** score for the player to move when the game is over (e.g. -WIN when they have lost), else null */
  terminal(s: S): number | null;
  key?(s: S): string | number;
  /** cheap move ordering (best first) */
  order?(s: S, ms: M[]): M[];
}

interface Ctx { deadline: number; nodes: number; stop: boolean; tt: Map<string | number, { d: number; v: number; flag: 0 | 1 | 2; m?: number }> }

function negamax<S, M>(g: Searchable<S, M>, s: S, depth: number, alpha: number, beta: number, ply: number, c: Ctx): number {
  const t = g.terminal(s);
  if (t !== null) return t > 0 ? t - ply : t < 0 ? t + ply : 0;
  if (depth <= 0) return g.evaluate(s);
  if ((++c.nodes & 1023) === 0 && performance.now() > c.deadline) c.stop = true;
  if (c.stop) return 0;
  const key = g.key ? g.key(s) : undefined;
  const a0 = alpha;
  let ms = g.moves(s);
  if (!ms.length) return g.evaluate(s);
  if (g.order) ms = g.order(s, ms);
  if (key !== undefined) {
    const e = c.tt.get(key);
    if (e && e.d >= depth) {
      if (e.flag === 0) return e.v;
      if (e.flag === 1) alpha = Math.max(alpha, e.v);
      else beta = Math.min(beta, e.v);
      if (alpha >= beta) return e.v;
    }
    if (e && e.m !== undefined && e.m < ms.length) { const m = ms[e.m]; ms = [m, ...ms.filter((x) => x !== m)]; }
  }
  const me = g.turn(s);
  let best = -Infinity, bestI = 0;
  for (let i = 0; i < ms.length; i++) {
    const ch = g.play(s, ms[i]);
    const same = g.turn(ch) === me;
    const v = same ? negamax(g, ch, depth - 1, alpha, beta, ply + 1, c) : -negamax(g, ch, depth - 1, -beta, -alpha, ply + 1, c);
    if (c.stop) return best === -Infinity ? 0 : best;
    if (v > best) { best = v; bestI = i; }
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  if (key !== undefined) c.tt.set(key, { d: depth, v: best, flag: best <= a0 ? 2 : best >= beta ? 1 : 0, m: bestI });
  return best;
}

export interface SearchOpts {
  /** maximum depth (plies) */
  depth: number;
  /** time budget in ms (default 1500) */
  ms?: number;
  /** random tie-breaking / mistakes: scores within this margin of the best are equally likely */
  noise?: number;
}

/** iterative-deepening negamax; returns the best root move */
export function search<S, M>(g: Searchable<S, M>, s: S, o: SearchOpts): M {
  let ms = g.moves(s);
  if (ms.length <= 1) return ms[0];
  if (g.order) ms = g.order(s, ms);
  const c: Ctx = { deadline: performance.now() + think(o.ms ?? 1500), nodes: 0, stop: false, tt: new Map() };
  const me = g.turn(s);
  let scores: number[] = ms.map(() => 0);
  let done = false;
  for (let d = 1; d <= o.depth && !c.stop; d++) {
    const cur: number[] = [];
    let alpha = -Infinity;
    for (let i = 0; i < ms.length; i++) {
      const ch = g.play(s, ms[i]);
      const same = g.turn(ch) === me;
      // keep a window wide enough for noise-based choices
      const lo = o.noise ? alpha - o.noise : alpha;
      const v = same ? negamax(g, ch, d - 1, lo, Infinity, 1, c) : -negamax(g, ch, d - 1, -Infinity, -lo, 1, c);
      if (c.stop) break;
      cur.push(v);
      if (v > alpha) alpha = v;
    }
    if (c.stop && cur.length < ms.length) {
      // partial iteration: still useful if it found something better than the previous best
      if (done && cur.length) {
        const prevBest = Math.max(...scores);
        cur.forEach((v, i) => { if (v > prevBest) scores = scores.map((x, j) => (j === i ? v : x)); });
      }
      if (!done && cur.length) scores = ms.map((_, i) => cur[i] ?? -Infinity);
      break;
    }
    scores = cur;
    done = true;
    // reorder: best first for the next iteration
    const idx = ms.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
    ms = idx.map((i) => ms[i]);
    scores = idx.map((i) => scores[i]);
    if (scores[0] >= WIN - 1000) break;
  }
  const best = Math.max(...scores);
  const pool = ms.filter((_, i) => scores[i] >= best - (o.noise || 0) && scores[i] > -Infinity);
  return pool.length ? R.pick(pool) : ms[0];
}

/** negamax value of a position for the player to move (fixed depth, time-limited) */
export function value<S, M>(g: Searchable<S, M>, s: S, depth: number, ms = 300): number {
  const c: Ctx = { deadline: performance.now() + think(ms), nodes: 0, stop: false, tt: new Map() };
  return negamax(g, s, depth, -Infinity, Infinity, 0, c);
}

// ---------------------------------------------------------------- Monte-Carlo tree search

export interface Playable<S, M> {
  moves(s: S): M[];
  play(s: S, m: M): S;
  turn(s: S): number;
  /** winner index, -1 for a draw, null while running */
  winner(s: S): number | null;
  /** fast random play-out from s; returns the winner (-1 draw). Defaults to random moves. */
  rollout?(s: S): number;
  players?: number;
}

interface Node<M> { m: M | null; kids: Node<M>[]; untried: M[] | null; n: number; w: number; who: number; parent: Node<M> | null }

export function mcts<S, M>(g: Playable<S, M>, s: S, o: { ms: number; iters?: number; c?: number }): M {
  const root: Node<M> = { m: null, kids: [], untried: null, n: 0, w: 0, who: -1, parent: null };
  const end = performance.now() + think(o.ms);
  const C = o.c ?? 1.2;
  const roll = g.rollout || ((x: S) => {
    let cur = x;
    for (let i = 0; i < 2000; i++) {
      const w = g.winner(cur);
      if (w !== null) return w;
      const ms = g.moves(cur);
      if (!ms.length) return -1;
      cur = g.play(cur, ms[(Math.random() * ms.length) | 0]);
    }
    return -1;
  });
  let it = 0;
  while ((o.iters ? it < o.iters : true) && ((it & 15) !== 0 || performance.now() < end)) {
    it++;
    let node = root, st = s;
    // select
    while (node.untried && node.untried.length === 0 && node.kids.length) {
      const ln = Math.log(node.n);
      let best: Node<M> | null = null, bv = -Infinity;
      for (const k of node.kids) {
        const v = k.w / k.n + C * Math.sqrt(ln / k.n);
        if (v > bv) { bv = v; best = k; }
      }
      node = best!;
      st = g.play(st, node.m as M);
    }
    // expand
    if (g.winner(st) === null) {
      if (!node.untried) node.untried = g.moves(st).slice();
      if (node.untried.length) {
        const i = (Math.random() * node.untried.length) | 0;
        const m = node.untried.splice(i, 1)[0];
        const who = g.turn(st);
        st = g.play(st, m);
        const kid: Node<M> = { m, kids: [], untried: null, n: 0, w: 0, who, parent: node };
        node.kids.push(kid);
        node = kid;
      }
    }
    // simulate
    const w = g.winner(st) ?? roll(st);
    // back-propagate: each node scores from the view of the player who made its move
    for (let n: Node<M> | null = node; n; n = n.parent) {
      n.n++;
      if (n.who >= 0) n.w += w === n.who ? 1 : w === -1 ? 0.5 : 0;
    }
  }
  if (!root.kids.length) { const ms = g.moves(s); return ms[(Math.random() * ms.length) | 0]; }
  return root.kids.reduce((a, b) => (b.n > a.n ? b : a)).m as M;
}
