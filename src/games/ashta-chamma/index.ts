import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

/** pawns[p][k] = index along the player's path (0 = their castle, 24 = the centre) */
interface S { np: number; sides: number[]; pawns: number[][]; killed: boolean[]; turn: number; throwV: number; ups: number; phase: 'throw' | 'move' | 'none'; winner: number; killRule: boolean; msg: string; last: [number, number] | null; seed: number; throws: number }

const BASE: [number, number][] = [
  [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1],
  [3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 2], [2, 2],
];
const rot = ([r, c]: [number, number], k: number): [number, number] => { let a: [number, number] = [r, c]; for (let i = 0; i < k; i++) a = [4 - a[1], a[0]]; return a; };
const PATH = [0, 1, 2, 3].map((k) => BASE.map((p) => rot(p, k)));
const key = (rc: [number, number]) => rc[0] * 5 + rc[1];
const CASTLES = new Set([key([4, 2]), key([2, 4]), key([0, 2]), key([2, 0]), key([2, 2])]);
const SIDE_COL = ['#e5534b', '#3fb950', '#e3b341', '#4493f8'];

function target(s: S, p: number, from: number): number | null {
  const d = s.throwV;
  if (from === 24) return null;
  let to = from + d;
  if (s.killRule && !s.killed[p] && from <= 15 && to >= 16) to -= 16;
  return to > 24 ? null : to;
}
const movable = (s: S) => (s.phase !== 'move' ? [] : s.pawns[s.turn].map((f, k) => (target(s, s.turn, f) === null ? -1 : k)).filter((k) => k >= 0));
const sq = (s: S, p: number, i: number) => key(PATH[s.sides[p]][i]);

function doThrow(s0: S): S {
  const s: S = { ...s0, pawns: s0.pawns.map((x) => x.slice()), throws: s0.throws + 1 };
  const r = rng(s);
  let ups = 0;
  for (let k = 0; k < 4; k++) if (r.chance(0.5)) ups++;
  s.ups = ups; s.throwV = ups === 0 ? 8 : ups;
  s.msg = ups === 4 ? 'Chowka! Throw again after moving' : ups === 0 ? 'Ashta! Throw again after moving' : '';
  s.phase = 'move';
  if (!movable(s).length) { s.phase = 'none'; s.msg = `Threw ${s.throwV} — no move`; }
  return s;
}

function move(s0: S, k: number): S {
  const s: S = { ...s0, pawns: s0.pawns.map((x) => x.slice()), killed: s0.killed.slice() };
  const p = s.turn, to = target(s, p, s.pawns[p][k])!;
  s.pawns[p][k] = to;
  s.last = [p, k];
  let again = s.throwV === 4 || s.throwV === 8;
  const at = sq(s, p, to);
  if (!CASTLES.has(at)) for (let q = 0; q < s.np; q++) {
    if (q === p) continue;
    s.pawns[q].forEach((i, j) => { if (sq(s, q, i) === at) { s.pawns[q][j] = 0; s.killed[p] = true; again = true; s.msg = 'Captured!'; } });
  }
  if (s.pawns[p].every((i) => i === 24)) { s.winner = p; return s; }
  s.phase = 'throw';
  if (!again) s.turn = (s.turn + 1) % s.np;
  return s;
}

function value(s: S, k: number) {
  const p = s.turn, from = s.pawns[p][k], to = target(s, p, from)!;
  let v = (to - from + 25) % 25;
  if (to === 24) v += 40;
  const at = sq(s, p, to);
  if (!CASTLES.has(at)) for (let q = 0; q < s.np; q++) if (q !== p) s.pawns[q].forEach((i) => { if (sq(s, q, i) === at) v += 30 + i; });
  if (CASTLES.has(at)) v += 6;
  return v;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Ashta Chamma (Chowka Bara)
A race game from South India played on a 5×5 board with cowrie shells.

## Play
- Throw four cowries. One, two or three shells facing up move that many squares; all four up (**chowka**) is 4 and none up (**ashta**) is 8 — both earn another throw.
- Pawns start on their castle in the middle of their side. They go anticlockwise round the outer ring, then clockwise round the inner ring to the centre.
- Landing on an opponent's pawn sends it back to its castle and earns another throw. Pawns on a castle (marked ✕) or in the centre are safe.
- **Kill rule (option):** your pawns may enter the inner ring only after you have captured at least once; until then they keep going round the outside.
- The first player with all four pawns in the centre wins. You need the exact number to reach the centre.`,
  options: [{ key: 'kill', label: 'Capture before entering the inner ring', type: 'toggle', default: true }],
  seatLabels: (_o, n) => ['Bottom', 'Right', 'Top', 'Left'].filter((_, i) => (n === 2 ? i % 2 === 0 : i < n)),
  engine: {
    setup: (o) => { const np = o.players, sides = np === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, np); return { np, sides, pawns: Array.from({ length: np }, () => [0, 0, 0, 0]), killed: Array(np).fill(false), turn: 0, throwV: 0, ups: -1, phase: 'throw', winner: -1, killRule: o.options.kill !== false, msg: '', last: null, seed: o.seed, throws: 0 }; },
    toAct: (s) => (s.winner >= 0 || s.phase === 'none' ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn || s.winner >= 0 ? [] : s.phase === 'throw' ? [{ k: 'throw', path: ['@throw'], label: 'Throw' }] : movable(s).map((k) => ({ k: 'move', pawn: k, path: [`pw${seat}_${k}`] }))),
    apply: (s, a) => (a.k === 'throw' ? doThrow(s) : move(s, a.pawn)),
    advance: (s0) => ({ ...s0, phase: 'throw', turn: (s0.turn + 1) % s0.np }),
    pause: () => 1100,
    result: (s) => (s.winner >= 0 ? { winners: [s.winner] } : null),
    status: (s, seat) => (s.winner >= 0 ? '' : seat === s.turn ? (s.phase === 'throw' ? 'Throw the cowries' : `Move a pawn ${s.throwV}`) : s.msg),
    bot: (s, _seat, level: Level) => {
      if (s.phase === 'throw') return { k: 'throw', path: ['@throw'], label: 'Throw' };
      const ms = movable(s);
      const k = level === 1 ? R.pick(ms) : ms.reduce((a, b) => (value(s, b) > value(s, a) ? b : a));
      return { k: 'move', pawn: k, path: [`pw${s.turn}_${k}`] } as Action;
    },
  },
  sound: (a) => (a.k === 'throw' ? 'dice' : 'move'),
  scene: (s, ctx) => {
    const cell = 130, B = cell * 5;
    const L = layout(ctx, B + 40, B + 40);
    const ox = L.bx + 20, oy = L.by + 20;
    const items: Item[] = [{ k: 'rect', x: ox - 12, y: oy - 12, w: B + 24, h: B + 24, r: 14, fill: '#b5835a' }];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = ox + c * cell, y = oy + r * cell, castle = CASTLES.has(r * 5 + c);
      items.push({ k: 'rect', x, y, w: cell, h: cell, fill: r >= 1 && r <= 3 && c >= 1 && c <= 3 ? '#e9d3ac' : '#f3e4c6', stroke: '#6e4a2a', sw: 2 });
      if (castle) { items.push({ k: 'line', x: x + 10, y: y + 10, x2: x + cell - 10, y2: y + cell - 10, stroke: '#a4683f', sw: 3 }); items.push({ k: 'line', x: x + cell - 10, y: y + 10, x2: x + 10, y2: y + cell - 10, stroke: '#a4683f', sw: 3 }); }
    }
    const count = new Map<number, number>();
    s.pawns.forEach((ps, p) => ps.forEach((i, k) => {
      const [r, c] = PATH[s.sides[p]][i], kk = r * 5 + c, n = count.get(kk) || 0;
      count.set(kk, n + 1);
      const x = ox + c * cell + 30 + (n % 4) * 23, y = oy + r * cell + 40 + Math.floor(n / 4) * 30 + (n % 2) * 18;
      items.push({ k: 'piece', id: `pw${p}_${k}`, x, y, r: 18, shape: 'pawn', fill: SIDE_COL[s.sides[p]], stroke: s.last && s.last[0] === p && s.last[1] === k ? '#000' : 'rgba(0,0,0,.5)', z: 5 + n });
    }));
    // cowrie shells of the last throw
    if (s.ups >= 0) {
      const bx = L.portrait ? ox + B / 2 - 80 : L.px + 10, by = L.portrait ? oy + B + 30 : L.py + 330;
      for (let k = 0; k < 4; k++) {
        const up = k < s.ups;
        items.push({ k: 'path', x: bx + k * 44, y: by, d: 'M0 -16C14 -16 16 16 0 16C-16 16 -14 -16 0 -16Z', fill: up ? '#f7f1e3' : '#d8c3a0', stroke: '#7a5a3a', sw: 2 });
        if (up) items.push({ k: 'path', x: bx + k * 44, y: by, d: 'M0 -11V11', stroke: '#7a5a3a', sw: 3 });
      }
      items.push({ k: 'text', x: bx + 190, y: by + 8, t: `= ${s.throwV}`, size: 24, fill: C.fg, anchor: 'start' });
    }
    items.push(...players(L, Array.from({ length: s.np }, (_, p) => ({ name: ctx.names[p], active: s.winner < 0 && s.turn === p, extra: `${s.pawns[p].filter((i) => i === 24).length}/4${s.killRule && !s.killed[p] ? ' · no capture yet' : ''}`, col: SIDE_COL[s.sides[p]] }))));
    if (!L.portrait && s.msg) items.push(note(L, 4, s.msg, { fill: C.gold }));
    void PCOL;
    return { w: L.W, h: L.H, items };
  },
};
export default game;
