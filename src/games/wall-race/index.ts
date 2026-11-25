import type { TurnGame, Level, Action } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { PCOL, type Item } from '../../core/scene';
import { R } from '../../core/rng';

const N = 9, M = 8;
/** walls are keyed by their centre (r, c) in 0..7: hw blocks vertical movement, vw horizontal movement */
interface S { np: number; pos: number[]; walls: number[]; hw: boolean[]; vw: boolean[]; turn: number; winner: number; last: string; seed: number; moves: number }
type Mv = { k: 'step'; to: number } | { k: 'wall'; o: 'h' | 'v'; at: number };

function blocked(s: { hw: boolean[]; vw: boolean[] }, a: number, b: number) {
  const ra = Math.floor(a / N), ca = a % N, rb = Math.floor(b / N), cb = b % N;
  if (ra === rb) { // horizontal step: vertical walls
    const c = Math.min(ca, cb);
    return (ra < M && s.vw[ra * M + c]) || (ra > 0 && s.vw[(ra - 1) * M + c]);
  }
  const r = Math.min(ra, rb);
  return (ca < M && s.hw[r * M + ca]) || (ca > 0 && s.hw[r * M + ca - 1]);
}
const nb = (i: number) => { const r = Math.floor(i / N), c = i % N, o: number[] = []; if (r > 0) o.push(i - N); if (r < N - 1) o.push(i + N); if (c > 0) o.push(i - 1); if (c < N - 1) o.push(i + 1); return o; };
const goal = (p: number, i: number) => (p === 0 ? i < N : p === 1 ? i >= N * (N - 1) : p === 2 ? i % N === N - 1 : i % N === 0);

function dist(s: { hw: boolean[]; vw: boolean[] }, p: number, from: number): number {
  const seen = new Int16Array(N * N).fill(-1), q = [from];
  seen[from] = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (goal(p, i)) return seen[i];
    for (const j of nb(i)) if (seen[j] < 0 && !blocked(s, i, j)) { seen[j] = seen[i] + 1; q.push(j); }
  }
  return 999;
}
function pathCells(s: S, p: number): number[] {
  const prev = new Int16Array(N * N).fill(-2), q = [s.pos[p]];
  prev[s.pos[p]] = -1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (goal(p, i)) { const out: number[] = []; for (let x = i; x >= 0; x = prev[x]) out.push(x); return out; }
    for (const j of nb(i)) if (prev[j] === -2 && !blocked(s, i, j)) { prev[j] = i; q.push(j); }
  }
  return [];
}

function steps(s: S, p = s.turn): number[] {
  const out = new Set<number>(), me = s.pos[p], occ = new Set(s.pos.filter((_, q) => q !== p));
  for (const j of nb(me)) {
    if (blocked(s, me, j)) continue;
    if (!occ.has(j)) { out.add(j); continue; }
    // jump straight over, or sideways when the straight jump is blocked
    const d = j - me, k = j + d;
    const straightOk = nb(j).includes(k) && Math.abs((k % N) - (j % N)) <= 1 && !blocked(s, j, k) && !occ.has(k);
    if (straightOk) { out.add(k); continue; }
    for (const x of nb(j)) if (x !== me && !blocked(s, j, x) && !occ.has(x) && Math.abs(x - j) !== Math.abs(d)) out.add(x);
  }
  return [...out];
}

function canWall(s: S, o: 'h' | 'v', at: number) {
  const r = Math.floor(at / M), c = at % M;
  if (s.hw[at] || s.vw[at]) return false;
  if (o === 'h' && ((c > 0 && s.hw[at - 1]) || (c < M - 1 && s.hw[at + 1]))) return false;
  if (o === 'v' && ((r > 0 && s.vw[at - M]) || (r < M - 1 && s.vw[at + M]))) return false;
  const t = { hw: s.hw.slice(), vw: s.vw.slice() };
  (o === 'h' ? t.hw : t.vw)[at] = true;
  return s.pos.every((pp, q) => dist(t, q, pp) < 999);
}

function play(s: S, m: Mv): S {
  const t: S = { ...s, pos: s.pos.slice(), walls: s.walls.slice(), hw: s.hw, vw: s.vw, moves: s.moves + 1 };
  if (m.k === 'step') { t.pos[s.turn] = m.to; t.last = 'c' + m.to; if (goal(s.turn, m.to)) { t.winner = s.turn; return t; } }
  else { t.walls[s.turn]--; if (m.o === 'h') { t.hw = s.hw.slice(); t.hw[m.at] = true; } else { t.vw = s.vw.slice(); t.vw[m.at] = true; } t.last = 'w' + m.o + m.at; }
  t.turn = (s.turn + 1) % s.np;
  return t;
}

/** walls worth considering: those touching the opponent's shortest path (keeps the search small) */
function wallCandidates(s: S, targets: number[]): Mv[] {
  const cells = new Set<number>();
  for (const q of targets) pathCells(s, q).forEach((i) => cells.add(i));
  const out: Mv[] = [];
  for (let at = 0; at < M * M; at++) {
    const r = Math.floor(at / M), c = at % M;
    const touch = [r * N + c, r * N + c + 1, (r + 1) * N + c, (r + 1) * N + c + 1].some((i) => cells.has(i));
    if (!touch) continue;
    for (const o of ['h', 'v'] as const) if (canWall(s, o, at)) out.push({ k: 'wall', o, at });
  }
  return out;
}

const AI: Searchable<S, Mv> = {
  moves: (s) => [...steps(s).map((to) => ({ k: 'step', to }) as Mv), ...(s.walls[s.turn] > 0 ? wallCandidates(s, [1 - s.turn]) : [])],
  play,
  turn: (s) => s.turn,
  terminal: (s) => (s.winner >= 0 ? (s.winner === s.turn ? WIN : -WIN) : null),
  evaluate: (s) => {
    const me = s.turn, op = 1 - me;
    const dm = dist(s, me, s.pos[me]), dop = dist(s, op, s.pos[op]);
    return (dop - dm) * 12 + (s.walls[me] - s.walls[op]) * 3 + 6; // +6: it is our move
  },
  order: (s, ms) => {
    const sc = (m: Mv) => { const t = play(s, m); return dist(t, 1 - s.turn, t.pos[1 - s.turn]) - dist(t, s.turn, t.pos[s.turn]); };
    return ms.map((m) => ({ m, v: sc(m) })).sort((a, b) => b.v - a.v).map((x) => x.m);
  },
};

const actOf = (m: Mv): Action => (m.k === 'step' ? { k: 'step', to: m.to, path: ['c' + m.to] } : { k: 'wall', o: m.o, at: m.at, path: [`w${m.o}${m.at}`] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to bring your pawn to the opposite side of the board.

## A turn
Either **move** your pawn one square (not through walls), or **place a wall**.
- Walls are two squares long and sit between squares. They may not overlap or cross, and you may never cut a player off from their goal completely.
- If another pawn stands in front of you, you may jump over it. If a wall or the edge stops the jump, you may step diagonally around it instead.

Each player has 10 walls (5 each in a four-player game). Tap a square to move, or tap a gap between squares to place a wall there.`,
  workerBot: true,
  engine: {
    setup: (o) => {
      const np = o.players === 4 ? 4 : 2;
      const pos = [8 * N + 4, 4, 4 * N, 4 * N + 8].slice(0, np);
      return { np, pos, walls: Array(np).fill(np === 4 ? 5 : 10), hw: Array(M * M).fill(false), vw: Array(M * M).fill(false), turn: 0, winner: -1, last: '', seed: o.seed, moves: 0 };
    },
    toAct: (s) => (s.winner >= 0 || s.moves >= 400 ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || s.winner >= 0) return [];
      const out: Action[] = steps(s).map((to) => actOf({ k: 'step', to }));
      if (s.walls[seat] > 0) for (let at = 0; at < M * M; at++) for (const o of ['h', 'v'] as const) if (canWall(s, o, at)) out.push(actOf({ k: 'wall', o, at }));
      return out;
    },
    apply: (s, a) => play(s, a.k === 'step' ? { k: 'step', to: a.to } : { k: 'wall', o: a.o, at: a.at }),
    result: (s) => (s.winner >= 0 ? { winners: [s.winner] } : s.moves >= 400 ? { winners: [], draw: true, text: 'Move limit' } : null),
    status: (s, seat) => (s.winner >= 0 ? '' : seat === s.turn ? `Move or place a wall (${s.walls[seat]} left)` : ''),
    bot: (s, seat, level: Level) => {
      if (s.np === 2) return actOf(level === 1 ? search(AI, s, { depth: 1, ms: 200, noise: 12 }) : level === 2 ? search(AI, s, { depth: 2, ms: 900, noise: 2 }) : search(AI, s, { depth: 3, ms: 2500 }));
      // four players: race when ahead, otherwise slow down the leader
      const d = s.pos.map((p, q) => dist(s, q, p)), mine = d[seat];
      const leader = d.map((x, q) => (q === seat ? 999 : x)).reduce((bi, x, q, arr) => (x < arr[bi] ? q : bi), 0);
      if (s.walls[seat] > 0 && d[leader] < mine && level > 1) {
        let best: Mv | null = null, bv = 0;
        for (const m of wallCandidates(s, [leader])) {
          const t = play(s, m); const gain = dist(t, leader, t.pos[leader]) - d[leader] - (dist(t, seat, t.pos[seat]) - mine);
          if (gain > bv) { bv = gain; best = m; }
        }
        if (best && bv >= 2) return actOf(best);
      }
      const ms = steps(s);
      const best = ms.reduce((a, b) => (dist(s, seat, b) < dist(s, seat, a) ? b : a), ms[0]);
      return actOf({ k: 'step', to: level === 1 && R.chance(0.3) ? R.pick(ms) : best });
    },
  },
  sound: (a) => (a.k === 'wall' ? 'thud' : 'move'),
  scene: (s, ctx) => {
    const cell = 70, gap = 14, P = cell + gap, B = N * P + gap;
    const L = layout(ctx, B, B);
    const ox = L.bx, oy = L.by;
    const items: Item[] = [{ k: 'rect', x: ox, y: oy, w: B, h: B, r: 14, fill: '#4a2f1a' }];
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), c = i % N;
      let tint = '#c69a6d';
      if (r === 0) tint = PCOL[0] + 'aa'; else if (r === N - 1) tint = PCOL[1] + 'aa';
      if (s.np === 4 && c === N - 1 && r > 0 && r < N - 1) tint = PCOL[2] + 'aa';
      if (s.np === 4 && c === 0 && r > 0 && r < N - 1) tint = PCOL[3] + 'aa';
      items.push({ k: 'rect', id: 'c' + i, x: ox + gap + c * P, y: oy + gap + r * P, w: cell, h: cell, r: 8, fill: tint, hl: 'dot', occ: s.pos.includes(i) });
    }
    // wall slots (hit areas) and walls
    for (let at = 0; at < M * M; at++) {
      const r = Math.floor(at / M), c = at % M;
      const cx = ox + gap + c * P + cell + gap / 2, cy = oy + gap + r * P + cell + gap / 2;
      items.push({ k: 'rect', id: 'wh' + at, x: cx - P / 2, y: cy - gap / 2 - 4, w: P, h: gap + 8, fill: 'transparent', hl: 'none', z: 6 });
      items.push({ k: 'rect', id: 'wv' + at, x: cx - gap / 2 - 4, y: cy - P / 2, w: gap + 8, h: P, fill: 'transparent', hl: 'none', z: 6 });
      if (s.hw[at]) items.push({ k: 'rect', x: cx - P + gap / 2, y: cy - gap / 2, w: 2 * P - gap, h: gap, r: 4, fill: s.last === 'wh' + at ? '#ffd33d' : '#f0e2c6', z: 7 });
      if (s.vw[at]) items.push({ k: 'rect', x: cx - gap / 2, y: cy - P + gap / 2, w: gap, h: 2 * P - gap, r: 4, fill: s.last === 'wv' + at ? '#ffd33d' : '#f0e2c6', z: 7 });
    }
    s.pos.forEach((i, p) => {
      const r = Math.floor(i / N), c = i % N;
      items.push({ k: 'piece', id: 'pawn' + p, x: ox + gap + c * P + cell / 2, y: oy + gap + r * P + cell / 2, r: cell * 0.34, shape: 'pawn', fill: PCOL[p], stroke: '#000', tgt: 'c' + i, hl: 'none', z: 8 });
    });
    items.push(...players(L, s.pos.map((_, p) => ({ name: ctx.names[p], active: s.winner < 0 && s.turn === p, extra: `${s.walls[p]} walls`, col: PCOL[p] }))));
    if (!L.portrait) items.push(note(L, 2, 'Tap a gap between squares to place a wall'));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
