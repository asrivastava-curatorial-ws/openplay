import type { TurnGame, Action, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note, squares } from '../../kits/board';
import type { Item } from '../../core/scene';

interface S { b: number[]; n: number; turn: number; last: number; seed: number; flips: number[] }
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

function flipsFor(b: number[], n: number, i: number, me: number): number[] {
  if (b[i]) return [];
  const r0 = Math.floor(i / n), c0 = i % n, out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const run: number[] = [];
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && c >= 0 && r < n && c < n && b[r * n + c] === 3 - me) { run.push(r * n + c); r += dr; c += dc; }
    if (run.length && r >= 0 && c >= 0 && r < n && c < n && b[r * n + c] === me) out.push(...run);
  }
  return out;
}
const movesOf = (b: number[], n: number, me: number) => b.map((_, i) => i).filter((i) => !b[i] && flipsFor(b, n, i, me).length);

function place(s: S, i: number): S {
  const me = s.turn + 1;
  const f = flipsFor(s.b, s.n, i, me);
  const b = s.b.slice();
  b[i] = me;
  f.forEach((j) => (b[j] = me));
  let turn = 1 - s.turn;
  if (!movesOf(b, s.n, turn + 1).length && movesOf(b, s.n, me).length) turn = s.turn; // opponent must pass
  return { ...s, b, turn, last: i, flips: f };
}
const over = (s: S) => !movesOf(s.b, s.n, 1).length && !movesOf(s.b, s.n, 2).length;
const count = (b: number[], v: number) => b.filter((x) => x === v).length;

function weights(n: number) {
  const w: number[] = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n;
    const er = Math.min(r, n - 1 - r), ec = Math.min(c, n - 1 - c);
    let v = 1;
    if (er === 0 && ec === 0) v = 120;
    else if (er + ec === 1 && Math.min(er, ec) === 0) v = -20;
    else if (er === 1 && ec === 1) v = -40;
    else if (er === 0 || ec === 0) v = 10;
    else if (er === 1 || ec === 1) v = -3;
    w.push(v);
  }
  return w;
}
const W8 = new Map<number, number[]>();
const wt = (n: number) => { if (!W8.has(n)) W8.set(n, weights(n)); return W8.get(n)!; };

const AI: Searchable<S, number> = {
  moves: (s) => movesOf(s.b, s.n, s.turn + 1),
  play: place,
  turn: (s) => s.turn,
  terminal: (s) => {
    if (!over(s)) return null;
    const d = count(s.b, s.turn + 1) - count(s.b, 2 - s.turn);
    return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0;
  },
  evaluate: (s) => {
    const me = s.turn + 1, op = 3 - me, w = wt(s.n);
    let pos = 0, discs = 0;
    for (let i = 0; i < s.b.length; i++) if (s.b[i] === me) { pos += w[i]; discs++; } else if (s.b[i] === op) { pos -= w[i]; discs--; }
    const mob = movesOf(s.b, s.n, me).length - movesOf(s.b, s.n, op).length;
    const empties = count(s.b, 0);
    return pos + mob * 8 + (empties < 12 ? discs * 6 : -discs);
  },
  order: (s, ms) => { const w = wt(s.n); return ms.slice().sort((a, b) => w[b] - w[a]); },
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Have more discs of your colour on the board when neither player can move.

## Play
- Black moves first. Place a disc so that it **outflanks** one or more of your opponent's discs: they lie in a straight line (across, down or diagonally) between your new disc and another of your discs.
- All outflanked discs flip to your colour.
- If you cannot outflank anything you must pass; the game ends when neither player can move.

## Tips
Corners can never be flipped. Squares next to an empty corner are risky.`,
  options: [{ key: 'size', label: 'Board', type: 'select', default: 8, choices: [{ value: 6, label: '6×6' }, { value: 8, label: '8×8' }, { value: 10, label: '10×10' }] }],
  workerBot: true,
  engine: {
    setup: (o) => {
      const n = o.options.size || 8, b = Array(n * n).fill(0), m = n / 2;
      b[(m - 1) * n + m - 1] = 2; b[m * n + m] = 2; b[(m - 1) * n + m] = 1; b[m * n + m - 1] = 1;
      return { b, n, turn: 0, last: -1, seed: o.seed, flips: [] };
    },
    toAct: (s) => (over(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : movesOf(s.b, s.n, s.turn + 1).map((i) => ({ i, path: ['s' + i] }))),
    apply: (s, a) => place(s, a.i),
    result: (s) => {
      if (!over(s)) return null;
      const x = count(s.b, 1), o = count(s.b, 2);
      return { winners: x > o ? [0] : o > x ? [1] : [], draw: x === o, scores: [x, o], text: `${x} – ${o}` };
    },
    status: (s, seat) => (over(s) ? '' : seat === s.turn ? 'Your move' : `${s.turn ? 'White' : 'Black'} to move`),
    bot: (s, _seat, level: Level) => {
      const i = level === 1 ? search(AI, s, { depth: 1, ms: 200, noise: 60 }) : level === 2 ? search(AI, s, { depth: 3, ms: 600, noise: 4 }) : search(AI, s, { depth: s.b.filter((x) => !x).length <= 12 ? 14 : 7, ms: 1800 });
      return { i, path: ['s' + i] } as Action;
    },
  },
  sound: () => 'place',
  seatLabels: () => ['Black', 'White'],
  scene: (s, ctx) => {
    const cell = s.n === 10 ? 60 : s.n === 6 ? 92 : 74;
    const g = squares({ rows: s.n, cols: s.n, cell, x: 0, y: 0, light: '#2f7d4a', dark: '#2f7d4a', frame: '#173d26', occ: (i) => !!s.b[i], tint: (i) => (i === s.last ? '#3d9a5d' : undefined) });
    const L = layout(ctx, g.w, g.h);
    const items: Item[] = g.items.map((it) => ({ ...it, x: it.x + L.bx, y: it.y + L.by }));
    s.b.forEach((v, i) => {
      if (!v) return;
      const m = g.mid(i);
      items.push({ k: 'piece', id: 'd' + i, x: m.x + L.bx, y: m.y + L.by, r: cell * 0.4, shape: 'disc', fill: v === 1 ? '#1d1d1f' : '#f4f4f0', stroke: v === 1 ? '#000' : '#9aa', tgt: 's' + i, hl: 'none', z: 3, s: s.flips.includes(i) ? 1 : undefined });
    });
    const x = count(s.b, 1), o = count(s.b, 2);
    items.push(...players(L, [
      { name: ctx.names[0], active: !over(s) && s.turn === 0, extra: String(x), col: '#8b949e', swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: '#1d1d1f', stroke: '#8b949e', sw: 2, z: 52 } },
      { name: ctx.names[1], active: !over(s) && s.turn === 1, extra: String(o), col: '#e6edf3', swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: '#f4f4f0', stroke: '#555', sw: 2, z: 52 } },
    ]));
    if (!L.portrait) items.push(note(L, 0, `${s.b.filter((v) => !v).length} squares left`));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
