import type { TurnGame, Action, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players } from '../../kits/board';
import { PCOL, type Item } from '../../core/scene';

interface S { b: number[]; h: number[]; cols: number; rows: number; turn: number; last: number; n: number; seed: number; win: number[] | null }

const WINS = new Map<string, number[][]>();
function windows(cols: number, rows: number) {
  const k = cols + 'x' + rows;
  if (WINS.has(k)) return WINS.get(k)!;
  const out: number[][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const w: number[] = [];
    for (let i = 0; i < 4; i++) { const rr = r + dr * i, cc = c + dc * i; if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) break; w.push(rr * cols + cc); }
    if (w.length === 4) out.push(w);
  }
  WINS.set(k, out);
  return out;
}
/** row 0 is the bottom */
function line(s: S): number[] | null {
  if (s.last < 0) return null;
  const v = s.b[s.last];
  for (const w of windows(s.cols, s.rows)) if (w.includes(s.last) && w.every((i) => s.b[i] === v)) return w;
  return null;
}
function drop(s: S, c: number): S {
  const b = s.b.slice(), h = s.h.slice();
  const i = h[c] * s.cols + c;
  b[i] = s.turn + 1; h[c]++;
  const t: S = { ...s, b, h, last: i, n: s.n + 1, turn: 1 - s.turn, win: null };
  t.win = line(t);
  return t;
}
const full = (s: S) => s.n >= s.cols * s.rows;
const order = (cols: number) => Array.from({ length: cols }, (_, i) => i).sort((a, b) => Math.abs(a - (cols - 1) / 2) - Math.abs(b - (cols - 1) / 2));

const AI: Searchable<S, number> = {
  moves: (s) => order(s.cols).filter((c) => s.h[c] < s.rows),
  play: drop,
  turn: (s) => s.turn,
  terminal: (s) => (s.win ? -WIN : full(s) ? 0 : null),
  evaluate: (s) => {
    const me = s.turn + 1, op = 3 - me;
    let v = 0;
    for (const w of windows(s.cols, s.rows)) {
      let a = 0, b = 0;
      for (const i of w) { if (s.b[i] === me) a++; else if (s.b[i] === op) b++; }
      if (a && b) continue;
      if (a) v += a === 3 ? 40 : a === 2 ? 6 : 1;
      if (b) v -= b === 3 ? 45 : b === 2 ? 6 : 1;
    }
    const mid = Math.floor(s.cols / 2);
    for (let r = 0; r < s.rows; r++) { const x = s.b[r * s.cols + mid]; if (x === me) v += 4; else if (x === op) v -= 4; }
    return v;
  },
  key: (s) => s.b.join('') + s.turn,
};

const SIZES: Record<string, [number, number]> = { '7x6': [7, 6], '8x7': [8, 7], '9x7': [9, 7], '6x5': [6, 5] };

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to line up four of your discs — across, down or diagonally.

## Play
Players take turns dropping a disc into a column. It falls to the lowest free space. If the grid fills up without a line of four, the game is a draw.`,
  options: [{ key: 'size', label: 'Grid', type: 'select', default: '7x6', choices: [{ value: '6x5', label: '6 × 5' }, { value: '7x6', label: '7 × 6 (classic)' }, { value: '8x7', label: '8 × 7' }, { value: '9x7', label: '9 × 7' }] }],
  workerBot: true,
  engine: {
    setup: (o) => { const [cols, rows] = SIZES[o.options.size] || SIZES['7x6']; return { b: Array(cols * rows).fill(0), h: Array(cols).fill(0), cols, rows, turn: 0, last: -1, n: 0, seed: o.seed, win: null }; },
    toAct: (s) => (s.win || full(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : AI.moves(s).sort((a, b) => a - b).map((c) => ({ c, path: ['col' + c] }))),
    apply: (s, a) => drop(s, a.c),
    result: (s) => (s.win ? { winners: [s.b[s.last] - 1] } : full(s) ? { winners: [], draw: true } : null),
    status: (s, seat) => (s.win || full(s) ? '' : seat === s.turn ? 'Your move — pick a column' : ''),
    bot: (s, _seat, level: Level) => {
      const c = level === 1 ? search(AI, s, { depth: 2, ms: 200, noise: 25 }) : level === 2 ? search(AI, s, { depth: 5, ms: 700, noise: 3 }) : search(AI, s, { depth: 12, ms: 2000 });
      return { c, path: ['col' + c] } as Action;
    },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const cell = s.cols >= 9 ? 74 : 88, pad = 16;
    const bw = s.cols * cell + pad * 2, bh = s.rows * cell + pad * 2 + 60;
    const L = layout(ctx, bw, bh);
    const ox = L.bx, oy = L.by + 60;
    const items: Item[] = [];
    const xy = (i: number) => ({ x: ox + pad + (i % s.cols) * cell + cell / 2, y: oy + pad + (s.rows - 1 - Math.floor(i / s.cols)) * cell + cell / 2 });
    // column hit areas (with the drop slot above)
    for (let c = 0; c < s.cols; c++) {
      items.push({ k: 'rect', id: 'col' + c, x: ox + pad + c * cell, y: L.by, w: cell, h: bh, fill: 'transparent', hl: 'none', z: 20 });
      if (ctx.legal.some((a) => a.c === c)) items.push({ k: 'text', x: ox + pad + c * cell + cell / 2, y: L.by + 44, t: '▼', size: 30, fill: PCOL[s.turn === 0 ? 0 : 3], font: 'sym', z: 21 });
    }
    s.b.forEach((v, i) => {
      if (!v) return;
      const p = xy(i);
      items.push({ k: 'piece', id: 'd' + i, x: p.x, y: p.y, r: cell * 0.4, shape: 'disc', fill: PCOL[v === 1 ? 0 : 3], stroke: 'rgba(0,0,0,.4)', from: { x: p.x, y: L.by + 30 }, z: 1, hl: 'none' });
    });
    // the frame with holes is drawn over the discs
    let d = `M${ox} ${oy}h${bw}v${s.rows * cell + pad * 2}h${-bw}Z`;
    for (let i = 0; i < s.cols * s.rows; i++) { const p = xy(i), r = cell * 0.42; d += `M${p.x - r} ${p.y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`; }
    items.push({ k: 'path', x: 0, y: 0, d, fill: '#1f6feb', stroke: '#0b3d91', sw: 3, z: 5 });
    if (s.win) for (const i of s.win) { const p = xy(i); items.push({ k: 'circle', x: p.x, y: p.y, r: cell * 0.18, fill: '#fff', z: 6 }); }
    items.push({ k: 'rect', x: ox, y: oy + s.rows * cell + pad * 2, w: bw, h: 12, r: 4, fill: '#0b3d91', z: 5 });
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !s.win && !full(s) && s.turn === p, col: PCOL[p === 0 ? 0 : 3] }))));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
