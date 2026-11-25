import type { TurnGame, Level } from '../../core/types';
import { mcts, type Playable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { PCOL, type Item } from '../../core/scene';
import { R } from '../../core/rng';

interface S { n: number; b: number[]; turn: number; moves: number; last: number; winner: number | null; path: number[] | null; swap: boolean; swapped: boolean; seed: number }

const NB = new Map<number, number[][]>();
function nbrs(n: number) {
  if (NB.has(n)) return NB.get(n)!;
  const out: number[][] = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, l: number[] = [];
    for (const [dr, dc] of [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n) l.push(rr * n + cc); }
    out.push(l);
  }
  NB.set(n, out);
  return out;
}

/** seat 0 (red) joins top and bottom; seat 1 (blue) joins left and right. Returns the connecting cells. */
function connection(b: number[], n: number, p: number): number[] | null {
  const v = p + 1, nb = nbrs(n);
  const start: number[] = [];
  for (let k = 0; k < n; k++) { const i = p === 0 ? k : k * n; if (b[i] === v) start.push(i); }
  const prev = new Map<number, number>();
  const q = start.slice();
  start.forEach((i) => prev.set(i, -1));
  while (q.length) {
    const i = q.shift()!;
    const r = Math.floor(i / n), c = i % n;
    if ((p === 0 && r === n - 1) || (p === 1 && c === n - 1)) {
      const path: number[] = [];
      for (let x = i; x !== -1; x = prev.get(x)!) path.push(x);
      return path;
    }
    for (const j of nb[i]) if (b[j] === v && !prev.has(j)) { prev.set(j, i); q.push(j); }
  }
  return null;
}

function place(s: S, i: number): S {
  const b = s.b.slice();
  b[i] = s.turn + 1;
  const path = connection(b, s.n, s.turn);
  return { ...s, b, moves: s.moves + 1, last: i, winner: path ? s.turn : null, path, turn: path ? s.turn : 1 - s.turn };
}
function swapMove(s: S): S {
  // the first red stone becomes a blue stone mirrored across the long diagonal
  const b = Array(s.n * s.n).fill(0);
  const i = s.b.findIndex((x) => x === 1), r = Math.floor(i / s.n), c = i % s.n;
  b[c * s.n + r] = 2;
  return { ...s, b, turn: 0, moves: s.moves + 1, last: c * s.n + r, swapped: true };
}

const empties = (s: S) => s.b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);

const AI: Playable<S, number> = {
  moves: (s) => empties(s),
  play: (s, i) => place(s, i),
  turn: (s) => s.turn,
  winner: (s) => s.winner,
  rollout: (s) => {
    // fill the board at random; exactly one player connects on a full Hex board
    const b = s.b.slice(), e = empties(s);
    for (let k = e.length - 1; k > 0; k--) { const j = (Math.random() * (k + 1)) | 0; const t = e[k]; e[k] = e[j]; e[j] = t; }
    let t = s.turn;
    for (const i of e) { b[i] = t + 1; t = 1 - t; }
    return connection(b, s.n, 0) ? 0 : 1;
  },
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
**Red** connects the top and bottom edges; **Blue** connects the left and right edges, with an unbroken chain of their own hexagons.

## Play
- Players take turns placing a stone on any empty hexagon. Stones never move and are never captured.
- A game of Hex can never end in a draw.
- **Swap rule (option):** after Red's first stone, Blue may take it over instead of placing a stone — this keeps the first move fair.`,
  options: [
    { key: 'size', label: 'Board', type: 'select', default: 11, choices: [{ value: 7, label: '7 × 7' }, { value: 9, label: '9 × 9' }, { value: 11, label: '11 × 11' }, { value: 13, label: '13 × 13' }] },
    { key: 'swap', label: 'Swap rule', type: 'toggle', default: true },
  ],
  workerBot: true,
  engine: {
    setup: (o) => { const n = o.options.size || 11; return { n, b: Array(n * n).fill(0), turn: 0, moves: 0, last: -1, winner: null, path: null, swap: o.options.swap !== false, swapped: false, seed: o.seed }; },
    toAct: (s) => (s.winner !== null ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || s.winner !== null) return [];
      const out: any[] = empties(s).map((i) => ({ i, path: ['h' + i] }));
      if (s.swap && s.moves === 1 && !s.swapped) out.push({ swap: true, path: ['@swap'], label: 'Swap' });
      return out;
    },
    apply: (s, a) => (a.swap ? swapMove(s) : place(s, a.i)),
    result: (s) => (s.winner !== null ? { winners: [s.winner] } : null),
    status: (s, seat) => (s.winner !== null ? '' : seat === s.turn ? (seat === 0 ? 'Your move — join top and bottom' : 'Your move — join left and right') : ''),
    bot: (s, _seat, level: Level) => {
      if (s.moves === 1 && s.swap && !s.swapped) {
        // swap a strong central opening
        const i = s.b.findIndex((x) => x === 1), r = Math.floor(i / s.n), c = i % s.n, m = (s.n - 1) / 2;
        if (Math.abs(r - m) + Math.abs(c - m) <= Math.max(2, s.n / 4) && level > 1) return { swap: true, path: ['@swap'], label: 'Swap' };
      }
      if (s.moves === 0) {
        // avoid an opening so strong it invites a swap
        const m = Math.floor(s.n / 2), opts = [s.n + 2, 2 * s.n + 1, (s.n - 2) * s.n + s.n - 3, m * s.n + 1].filter((i) => i < s.n * s.n);
        const i = R.pick(opts);
        return { i, path: ['h' + i] };
      }
      const ms = level === 1 ? 250 : level === 2 ? 900 : 2600;
      const i = mcts(AI, s, { ms, c: 0.9 });
      return { i, path: ['h' + i] };
    },
  },
  sound: () => 'place',
  seatLabels: () => ['Red', 'Blue'],
  scene: (s, ctx) => {
    const n = s.n, Rr = n >= 13 ? 24 : n >= 11 ? 28 : 34, hw = Math.sqrt(3) * Rr;
    const bw = hw * n + hw * (n - 1) / 2 + Rr * 3, bh = 1.5 * Rr * (n - 1) + Rr * 2 + Rr * 3;
    const L = layout(ctx, bw, bh);
    const ox = L.bx + Rr * 1.6 + hw / 2, oy = L.by + Rr * 2.4;
    const ctr = (i: number) => { const r = Math.floor(i / n), c = i % n; return { x: ox + c * hw + r * hw / 2, y: oy + r * Rr * 1.5 }; };
    const hexPts = (x: number, y: number, rad: number) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [x + rad * Math.cos(a), y + rad * Math.sin(a)]; }).flat();
    const items: Item[] = [];
    // edge bars
    const tl = ctr(0), tr = ctr(n - 1), bl = ctr((n - 1) * n), br = ctr(n * n - 1);
    const red = PCOL[0], blue = PCOL[1];
    items.push({ k: 'line', x: tl.x - hw / 2, y: tl.y - Rr * 1.2, x2: tr.x + hw / 2, y2: tr.y - Rr * 1.2, stroke: red, sw: 8 });
    items.push({ k: 'line', x: bl.x - hw / 2, y: bl.y + Rr * 1.2, x2: br.x + hw / 2, y2: br.y + Rr * 1.2, stroke: red, sw: 8 });
    items.push({ k: 'line', x: tl.x - hw * 0.95, y: tl.y, x2: bl.x - hw * 0.95, y2: bl.y, stroke: blue, sw: 8 });
    items.push({ k: 'line', x: tr.x + hw * 0.95, y: tr.y, x2: br.x + hw * 0.95, y2: br.y, stroke: blue, sw: 8 });
    const onPath = new Set(s.path || []);
    for (let i = 0; i < n * n; i++) {
      const p = ctr(i);
      items.push({ k: 'poly', id: 'h' + i, x: 0, y: 0, pts: hexPts(p.x, p.y, Rr * 0.97), fill: '#e9dcc0', stroke: '#8a7a5a', sw: 1.5, hl: 'none' });
      if (s.b[i]) items.push({ k: 'piece', id: 'st' + i, x: p.x, y: p.y, r: Rr * 0.72, shape: 'disc', fill: s.b[i] === 1 ? red : blue, stroke: onPath.has(i) ? '#fff' : 'rgba(0,0,0,.4)', tgt: 'h' + i, hl: 'none', z: 3 });
    }
    if (s.last >= 0 && s.b[s.last] && s.winner === null) { const p = ctr(s.last); items.push({ k: 'circle', x: p.x, y: p.y, r: Rr * 0.18, fill: '#fff', z: 4 }); }
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: s.winner === null && s.turn === p, extra: p ? 'left ↔ right' : 'top ↕ bottom', col: p ? blue : red }))));
    if (s.swapped && !L.portrait) items.push(note(L, 0, 'Blue used the swap rule'));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
