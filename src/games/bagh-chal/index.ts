import type { TurnGame, Level, Action } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, type Item } from '../../core/scene';

/** seat 0 = goats (place first), seat 1 = tigers. b: 0 empty, 1 goat, 2 tiger */
interface S { v: 'nepal' | 'aadu'; b: number[]; turn: number; hand: number; caught: number; need: number; quiet: number; last: number[]; seed: number; hist: string[] }

interface Board { pts: [number, number][]; lines: number[][]; adj: number[][]; jumps: [number, number, number][]; tigers: number[]; goats: number; need: number; w: number; h: number }

function finish(pts: [number, number][], lines: number[][], tigers: number[], goats: number, need: number): Board {
  const adj: number[][] = pts.map(() => []), jumps: [number, number, number][] = [];
  for (const l of lines) for (let k = 0; k < l.length; k++) {
    if (k + 1 < l.length) { adj[l[k]].push(l[k + 1]); adj[l[k + 1]].push(l[k]); }
    if (k + 2 < l.length) { jumps.push([l[k], l[k + 1], l[k + 2]]); jumps.push([l[k + 2], l[k + 1], l[k]]); }
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { pts, lines, adj: adj.map((a) => [...new Set(a)]), jumps, tigers, goats, need, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function nepal(): Board {
  const pts: [number, number][] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) pts.push([c, r]);
  const lines: number[][] = [];
  for (let r = 0; r < 5; r++) lines.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) lines.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  for (const [dr, dc] of [[1, 1], [1, -1]]) for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    if ((r + c) % 2) continue;
    const pr = r - dr, pc = c - dc;
    if (pr >= 0 && pc >= 0 && pr < 5 && pc < 5) continue; // not the start of a diagonal
    const l: number[] = [];
    for (let k = 0; ; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || cc < 0 || rr > 4 || cc > 4) break; l.push(rr * 5 + cc); }
    if (l.length >= 2) lines.push(l);
  }
  return finish(pts, lines, [0, 4, 20, 24], 20, 5);
}

/** Aadu Puli Attam: apex, a short row of four, then three long rows of six (23 points) */
function aadu(): Board {
  const pts: [number, number][] = [[0, 0]];
  const rayX = (k: number, i: number) => (i - 1.5) * 0.62 * k;
  const row: number[][] = [];
  for (let k = 1; k <= 4; k++) {
    const r: number[] = [];
    if (k >= 2) { r.push(pts.length); pts.push([-3.4, k]); }
    for (let i = 0; i < 4; i++) { r.push(pts.length); pts.push([rayX(k, i), k]); }
    if (k >= 2) { r.push(pts.length); pts.push([3.4, k]); }
    row.push(r);
  }
  const lines: number[][] = [...row];
  for (let i = 0; i < 4; i++) lines.push([0, ...[0, 1, 2, 3].map((k) => row[k][k === 0 ? i : i + 1])]);
  lines.push([row[1][0], row[2][0], row[3][0]], [row[1][5], row[2][5], row[3][5]]);
  return finish(pts, lines, [0, row[0][1], row[0][2]], 15, 6);
}

const BOARDS = { nepal: nepal(), aadu: aadu() };

function moves(s: S): Action[] {
  const B = BOARDS[s.v], out: Action[] = [];
  if (s.turn === 0) {
    if (s.hand > 0) { s.b.forEach((v, i) => { if (!v) out.push({ k: 'place', to: i, path: ['p' + i] }); }); return out; }
    s.b.forEach((v, i) => { if (v === 1) for (const j of B.adj[i]) if (!s.b[j]) out.push({ k: 'move', from: i, to: j, path: ['p' + i, 'p' + j] }); });
    return out;
  }
  for (const [a, m, c] of B.jumps) if (s.b[a] === 2 && s.b[m] === 1 && !s.b[c]) out.push({ k: 'jump', from: a, over: m, to: c, path: ['p' + a, 'p' + c] });
  s.b.forEach((v, i) => { if (v === 2) for (const j of B.adj[i]) if (!s.b[j]) out.push({ k: 'move', from: i, to: j, path: ['p' + i, 'p' + j] }); });
  return out;
}

function apply(s: S, a: Action): S {
  const t: S = { ...s, b: s.b.slice(), last: [] };
  if (a.k === 'place') { t.b[a.to] = 1; t.hand--; t.last = [a.to]; }
  else { t.b[a.to] = t.b[a.from]; t.b[a.from] = 0; t.last = [a.from, a.to]; }
  if (a.k === 'jump') { t.b[a.over] = 0; t.caught++; t.quiet = 0; } else t.quiet = s.quiet + 1;
  t.turn = 1 - s.turn;
  if (t.hand === 0) t.hist = [...s.hist.slice(-30), t.b.join('') + t.turn];
  return t;
}

function outcome(s: S): { w: number; text: string } | null {
  if (s.caught >= s.need) return { w: 1, text: `The tigers caught ${s.caught} goats` };
  if (s.turn === 1 && !moves(s).length) return { w: 0, text: 'The tigers are trapped' };
  if (s.turn === 0 && !moves(s).length) return { w: 1, text: 'The goats cannot move' };
  if (s.quiet >= 100) return { w: -1, text: 'Draw — 50 moves each without a capture' };
  const k = s.b.join('') + s.turn;
  if (s.hist.filter((h) => h === k).length >= 3) return { w: -1, text: 'Draw by repetition' };
  return null;
}

const AI: Searchable<S, Action> = {
  moves,
  play: apply,
  turn: (s) => s.turn,
  terminal: (s) => { const o = outcome(s); return !o ? null : o.w < 0 ? 0 : o.w === s.turn ? WIN : -WIN; },
  evaluate: (s) => {
    const B = BOARDS[s.v];
    const threats = B.jumps.filter(([a, m, c]) => s.b[a] === 2 && s.b[m] === 1 && !s.b[c]).length;
    let tigerMob = 0;
    s.b.forEach((v, i) => { if (v === 2) tigerMob += B.adj[i].filter((j) => !s.b[j]).length; });
    const tigerScore = s.caught * 120 + threats * 30 + tigerMob * 6;
    return s.turn === 1 ? tigerScore : -tigerScore;
  },
  key: (s) => s.b.join('') + s.turn + s.hand,
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Tigers and goats
One player commands the **goats**, the other the **tigers**.

## Bagh-Chal (Nepal)
- Four tigers start on the corners of the 5×5 board. The goat player has 20 goats and moves first.
- **Goats:** each turn place a goat on an empty point. Only when all 20 are placed may goats move, one step along a line.
- **Tigers:** move one step along a line, or **capture** a goat by jumping over it to the empty point just beyond, in a straight line. One capture per turn.
- The tigers win by capturing **five** goats. The goats win by trapping every tiger so none can move.

## Aadu Puli Attam (South India)
The same idea on a triangular board: three tigers (*puli*) start at the top, the goat player (*aadu*) has fifteen goats. The tigers need to capture **six** goats.

Repeating a position three times, or 50 moves each without a capture, is a draw.`,
  options: [{ key: 'board', label: 'Board', type: 'select', default: 'nepal', choices: [{ value: 'nepal', label: 'Bagh-Chal (5 × 5, Nepal)' }, { value: 'aadu', label: 'Aadu Puli Attam (triangle)' }] }],
  workerBot: true,
  seatLabels: () => ['Goats (first)', 'Tigers'],
  engine: {
    setup: (o) => {
      const v = o.options.board === 'aadu' ? 'aadu' : 'nepal', B = BOARDS[v];
      const b = Array(B.pts.length).fill(0);
      B.tigers.forEach((i) => (b[i] = 2));
      return { v, b, turn: 0, hand: B.goats, caught: 0, need: B.need, quiet: 0, last: [], seed: o.seed, hist: [] };
    },
    toAct: (s) => (outcome(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : moves(s)),
    apply,
    result: (s) => { const o = outcome(s); return o ? { winners: o.w < 0 ? [] : [o.w], draw: o.w < 0, text: o.text } : null; },
    status: (s, seat) => (outcome(s) || seat !== s.turn ? '' : seat === 0 ? (s.hand ? `Place a goat (${s.hand} left)` : 'Move a goat') : 'Move a tiger or jump a goat'),
    bot: (s, _seat, level: Level) => (level === 1 ? search(AI, s, { depth: 1, ms: 150, noise: 40 }) : level === 2 ? search(AI, s, { depth: 3, ms: 700, noise: 5 }) : search(AI, s, { depth: 7, ms: 2200 })),
  },
  sound: (a) => (a.k === 'jump' ? 'capture' : 'place'),
  scene: (s, ctx) => {
    const B = BOARDS[s.v];
    const unit = s.v === 'nepal' ? 140 : 96, pad = 56;
    const minX = Math.min(...B.pts.map((p) => p[0]));
    const bw = B.w * unit + pad * 2, bh = B.h * (s.v === 'nepal' ? unit : unit * 1.45) + pad * 2;
    const L = layout(ctx, bw, bh);
    const P = (i: number) => ({ x: L.bx + pad + (B.pts[i][0] - minX) * unit, y: L.by + pad + B.pts[i][1] * (s.v === 'nepal' ? unit : unit * 1.45) });
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: bw, h: bh, r: 18, fill: '#c9a46a' }];
    for (const l of B.lines) for (let k = 0; k + 1 < l.length; k++) { const a = P(l[k]), b = P(l[k + 1]); items.push({ k: 'line', x: a.x, y: a.y, x2: b.x, y2: b.y, stroke: '#4a3418', sw: 4 }); }
    for (let i = 0; i < B.pts.length; i++) { const p = P(i); items.push({ k: 'circle', id: 'p' + i, x: p.x, y: p.y, r: 13, fill: '#4a3418', hl: 'dot', occ: !!s.b[i] }); }
    s.b.forEach((v, i) => {
      if (!v) return;
      const p = P(i);
      items.push(v === 2
        ? { k: 'piece', id: 'pc' + i, x: p.x, y: p.y, r: 32, shape: 'disc', fill: '#e8892c', stroke: s.last.includes(i) ? C.gold : '#5a2d06', glyph: '虎', font: 'cjk', gfill: '#2b1503', gsize: 34, tgt: 'p' + i, top: true, z: 3 }
        : { k: 'piece', id: 'pc' + i, x: p.x, y: p.y, r: 24, shape: 'disc', fill: '#f4f0e6', stroke: s.last.includes(i) ? C.gold : '#7d7566', glyph: '羊', font: 'cjk', gfill: '#5d564a', gsize: 26, tgt: 'p' + i, top: true, z: 3 });
    });
    const o = outcome(s);
    items.push(...players(L, [
      { name: ctx.names[0], active: !o && s.turn === 0, extra: s.hand ? `${s.hand} goats to place` : 'goats', col: '#f4f0e6' },
      { name: ctx.names[1], active: !o && s.turn === 1, extra: `${s.caught}/${s.need} caught`, col: '#e8892c' },
    ]));
    if (!L.portrait) items.push(note(L, 0, s.v === 'nepal' ? 'Bagh-Chal' : 'Aadu Puli Attam'));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
