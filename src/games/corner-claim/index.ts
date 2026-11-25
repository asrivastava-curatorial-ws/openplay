import type { TurnGame, Level, Action } from '../../core/types';
import { R } from '../../core/rng';
import { C, type Item } from '../../core/scene';
import { players, type Layout } from '../../kits/board';

const SHAPES: [number, number][][] = [
  [[0, 0]], [[0, 0], [0, 1]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [0, 1], [0, 2], [1, 1]], [[0, 0], [0, 1], [1, 0], [1, 1]], [[0, 1], [0, 2], [1, 0], [1, 1]],
  [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]],
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]], [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]], [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]], [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]],
];
const COLORS = ['#4493f8', '#e3b341', '#e5534b', '#3fb950'];
const CNAME = ['Blue', 'Yellow', 'Red', 'Green'];

/** orientation o = flip*4 + quarter-turns; returns cells normalised so the first cell (reference) is listed first */
const ORI = new Map<string, [number, number][]>();
function oriented(p: number, o: number): [number, number][] {
  const key = p + ':' + o;
  if (ORI.has(key)) return ORI.get(key)!;
  let cells = SHAPES[p].map(([y, x]) => [y, o >= 4 ? -x : x] as [number, number]);
  for (let k = 0; k < o % 4; k++) cells = cells.map(([y, x]) => [x, -y] as [number, number]);
  const my = Math.min(...cells.map((c) => c[0])), mx = Math.min(...cells.map((c) => c[1]));
  cells = cells.map(([y, x]) => [y - my, x - mx] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  ORI.set(key, cells);
  return cells;
}
/** distinct orientations of a piece */
const UNIQUE = SHAPES.map((_, p) => { const seen = new Set<string>(), out: number[] = []; for (let o = 0; o < 8; o++) { const k = JSON.stringify(oriented(p, o)); if (!seen.has(k)) { seen.add(k); out.push(o); } } return out; });

interface S { n: number; np: number; colors: number; b: number[]; left: boolean[][]; color: number; done: boolean[]; ori: number[]; lastMono: boolean[]; last: number[]; seed: number; moves: number }
interface Place { p: number; o: number; at: number }

const ownerOf = (s: S, color: number) => (s.np === 2 ? color % 2 : color);
const corner = (s: S, c: number) => [0, s.n - 1, s.n * s.n - 1, s.n * (s.n - 1)][c];

function cellsAt(s: S, m: Place): number[] | null {
  const ref = oriented(m.p, m.o)[0], r0 = Math.floor(m.at / s.n) - ref[0], c0 = (m.at % s.n) - ref[1];
  const out: number[] = [];
  for (const [y, x] of oriented(m.p, m.o)) { const r = r0 + y, c = c0 + x; if (r < 0 || c < 0 || r >= s.n || c >= s.n) return null; out.push(r * s.n + c); }
  return out;
}
function fits(s: S, cells: number[], color: number) {
  const v = color + 1, n = s.n;
  let diag = false;
  const first = !s.b.includes(v);
  for (const i of cells) {
    if (s.b[i]) return false;
    const r = Math.floor(i / n), c = i % n;
    if ((r > 0 && s.b[i - n] === v) || (r < n - 1 && s.b[i + n] === v) || (c > 0 && s.b[i - 1] === v) || (c < n - 1 && s.b[i + 1] === v)) return false;
    if (!diag) for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n && s.b[rr * n + cc] === v) diag = true; }
  }
  return first ? cells.includes(corner(s, color)) : diag;
}
/** empty squares where `color` could touch its own pieces corner-to-corner */
function anchors(s: S, color: number): number[] {
  const v = color + 1, n = s.n;
  if (!s.b.includes(v)) return [corner(s, color)];
  const out: number[] = [];
  for (let i = 0; i < n * n; i++) {
    if (s.b[i]) continue;
    const r = Math.floor(i / n), c = i % n;
    if ((r > 0 && s.b[i - n] === v) || (r < n - 1 && s.b[i + n] === v) || (c > 0 && s.b[i - 1] === v) || (c < n - 1 && s.b[i + 1] === v)) continue;
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n && s.b[rr * n + cc] === v) { out.push(i); break; } }
  }
  return out;
}
function placements(s: S, color: number, onlyOri?: number): Place[] {
  const out: Place[] = [], seen = new Set<string>(), anc = anchors(s, color);
  for (let p = 0; p < SHAPES.length; p++) {
    if (!s.left[color][p]) continue;
    for (const o of onlyOri === undefined ? UNIQUE[p] : [onlyOri]) {
      const cells = oriented(p, o);
      for (const a of anc) for (const [y, x] of cells) {
        // put piece cell (y,x) on the anchor: the reference cell lands at...
        const r = Math.floor(a / s.n) - y + cells[0][0], c = (a % s.n) - x + cells[0][1];
        if (r < 0 || c < 0 || r >= s.n || c >= s.n) continue;
        const at = r * s.n + c, k = p + ':' + o + ':' + at;
        if (seen.has(k)) continue;
        seen.add(k);
        const cs = cellsAt(s, { p, o, at });
        if (cs && fits(s, cs, color)) out.push({ p, o, at });
      }
    }
  }
  return out;
}

function skipBlocked(s: S) {
  for (let k = 0; k < 4 && !s.done.every(Boolean); k++) {
    if (!s.done[s.color] && placements(s, s.color).length) return;
    s.done[s.color] = true;
    s.color = nextColor(s, s.color);
  }
}
const nextColor = (s: S, c: number) => { for (let k = 1; k <= s.colors; k++) { const x = (c + k) % s.colors; if (!s.done[x]) return x; } return c; };
const over = (s: S) => s.done.slice(0, s.colors).every(Boolean);

function score(s: S, color: number) {
  const rest = s.left[color].reduce((a, l, p) => a + (l ? SHAPES[p].length : 0), 0);
  return rest ? -rest : 15 + (s.lastMono[color] ? 5 : 0);
}
const seatScore = (s: S, seat: number) => [0, 1, 2, 3].slice(0, s.colors).filter((c) => ownerOf(s, c) === seat).reduce((a, c) => a + score(s, c), 0);

function value(s: S, m: Place, color: number) {
  const cells = cellsAt(s, m)!, t: S = { ...s, b: s.b.slice() };
  cells.forEach((i) => (t.b[i] = color + 1));
  let v = SHAPES[m.p].length * 10 + anchors(t, color).length * 2.2;
  for (let c = 0; c < s.colors; c++) if (ownerOf(s, c) !== ownerOf(s, color)) v -= (anchors(s, c).length - anchors(t, c).length) * 1.8;
  if (s.moves < s.colors * 4) { const mid = (s.n - 1) / 2; v -= cells.reduce((a, i) => a + Math.abs(Math.floor(i / s.n) - mid) + Math.abs((i % s.n) - mid), 0) / cells.length * 0.8; }
  return v;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Place as many of your 21 pieces on the board as you can.

## Placing
- Your first piece must cover your colour's corner of the board.
- Every later piece must touch at least one of your own pieces **corner to corner**, and may never touch your own pieces along an edge. Touching other colours is fine.
- Tap **Rotate** or **Flip** to turn your pieces, tap a piece, then tap the square where its marked cell should go.
- A colour that cannot place a piece is out for the rest of the game.

## Scoring
Each square left in your hand costs one point. Placing every piece scores +15, or +20 if the last one was the single square. With two players, each controls two colours.`,
  options: [{ key: 'board', label: 'Board', type: 'select', default: 20, choices: [{ value: 20, label: '20 × 20' }, { value: 14, label: '14 × 14 (quick)' }] }],
  workerBot: true,
  seatLabels: (_o, n) => (n === 2 ? ['Blue & Red', 'Yellow & Green'] : CNAME.slice(0, n)),
  engine: {
    setup: (o) => { const n = o.options.board || 20, np = o.players, colors = np === 3 ? 3 : 4; return { n, np, colors, b: Array(n * n).fill(0), left: [0, 1, 2, 3].map(() => SHAPES.map(() => true)), color: 0, done: [false, false, false, colors === 3], ori: [0, 0, 0, 0], lastMono: [false, false, false, false], last: [], seed: o.seed, moves: 0 }; },
    toAct: (s) => (over(s) ? [] : [ownerOf(s, s.color)]),
    legal: (s, seat) => {
      if (over(s) || seat !== ownerOf(s, s.color)) return [];
      const c = s.color, o = s.ori[c];
      const out: Action[] = placements(s, c, undefined).filter((m) => m.o === o || !UNIQUE[m.p].includes(o) && JSON.stringify(oriented(m.p, m.o)) === JSON.stringify(oriented(m.p, o))).map((m) => ({ k: 'place', p: m.p, o: m.o, at: m.at, path: ['pc' + m.p, 'b' + m.at] }));
      out.push({ k: 'orient', o: (Math.floor(o / 4) * 4) + ((o + 1) % 4), path: ['@rotate'], label: 'Rotate ↻' });
      out.push({ k: 'orient', o: (o + 4) % 8, path: ['@flip'], label: 'Flip ⇆' });
      for (let x = 0; x < 8; x++) out.push({ k: 'orient', o: x, path: ['orient' + x] });
      return out;
    },
    apply: (s0, a) => {
      const s: S = { ...s0, b: s0.b.slice(), left: s0.left.map((l) => l.slice()), done: s0.done.slice(), ori: s0.ori.slice(), lastMono: s0.lastMono.slice() };
      if (a.k === 'orient') { s.ori[s.color] = a.o; return s; }
      const cells = cellsAt(s, { p: a.p, o: a.o, at: a.at })!;
      cells.forEach((i) => (s.b[i] = s.color + 1));
      s.left[s.color][a.p] = false;
      s.lastMono[s.color] = a.p === 0;
      s.last = cells;
      s.moves++;
      if (s.left[s.color].every((x) => !x)) s.done[s.color] = true;
      s.color = nextColor(s, s.color);
      skipBlocked(s);
      return s;
    },
    result: (s) => {
      if (!over(s)) return null;
      const sc = [...Array(s.np).keys()].map((p) => seatScore(s, p)), best = Math.max(...sc);
      return { winners: sc.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: sc };
    },
    status: (s, seat) => (over(s) || seat !== ownerOf(s, s.color) ? '' : `${CNAME[s.color]}: pick a piece, then a square`),
    bot: (s, _seat, level: Level) => {
      const c = s.color, all = placements(s, c);
      const scored = all.map((m) => ({ m, v: value(s, m, c) })).sort((x, y) => y.v - x.v);
      const pick = level === 1 ? R.pick(scored.slice(0, 12)).m : level === 2 ? R.pick(scored.slice(0, 3)).m : scored[0].m;
      if (pick.o !== s.ori[c]) return { k: 'orient', o: pick.o, path: ['orient' + pick.o] };
      return { k: 'place', p: pick.p, o: pick.o, at: pick.at, path: ['pc' + pick.p, 'b' + pick.at] };
    },
  },
  sound: (a) => (a.k === 'place' ? 'place' : 'click'),
  scene: (s, ctx) => {
    const cell = s.n === 20 ? 30 : 42, B = s.n * cell + 16;
    const trayW = 380, W = ctx.portrait ? Math.max(B, trayW + 40) : B + trayW + 280, H = ctx.portrait ? B + 560 : Math.max(B, 640);
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: B, h: B, r: 10, fill: '#30363d' }];
    for (let i = 0; i < s.n * s.n; i++) {
      const x = 8 + (i % s.n) * cell, y = 8 + Math.floor(i / s.n) * cell, v = s.b[i];
      items.push({ k: 'rect', id: 'b' + i, x: x + 1, y: y + 1, w: cell - 2, h: cell - 2, r: 3, fill: v ? COLORS[v - 1] : '#161b22', stroke: s.last.includes(i) ? '#fff' : undefined, sw: s.last.includes(i) ? 2 : undefined, hl: 'dot' });
    }
    for (let c = 0; c < s.colors; c++) { const i = corner(s, c); if (!s.b[i]) items.push({ k: 'circle', x: 8 + (i % s.n) * cell + cell / 2, y: 8 + Math.floor(i / s.n) * cell + cell / 2, r: cell * 0.22, fill: COLORS[c] }); }
    // tray for the colour to move
    const tx = ctx.portrait ? 0 : B + 24, ty = ctx.portrait ? B + 20 : 0, box = 74, mini = 13;
    items.push({ k: 'text', x: tx, y: ty + 22, t: `${CNAME[s.color]}'s pieces`, size: 18, fill: COLORS[s.color], anchor: 'start', weight: 800 });
    let k = 0;
    SHAPES.forEach((_, p) => {
      if (!s.left[s.color][p]) return;
      const bx = tx + (k % 5) * box, by = ty + 40 + Math.floor(k / 5) * box;
      k++;
      items.push({ k: 'rect', id: 'pc' + p, x: bx + 2, y: by + 2, w: box - 4, h: box - 4, r: 8, fill: '#0d1117', stroke: C.line, hl: 'soft' });
      const cells = oriented(p, s.ori[s.color]);
      const h = Math.max(...cells.map((c) => c[0])) + 1, w = Math.max(...cells.map((c) => c[1])) + 1;
      cells.forEach(([y, x], j) => items.push({ k: 'rect', x: bx + (box - w * mini) / 2 + x * mini, y: by + (box - h * mini) / 2 + y * mini, w: mini - 1, h: mini - 1, r: 2, fill: COLORS[s.color], stroke: j === 0 ? '#fff' : undefined, sw: j === 0 ? 2 : undefined, tgt: 'pc' + p }));
    });
    const L: Layout = { W, H, bx: 0, by: 0, px: ctx.portrait ? 0 : B + trayW + 30, py: ctx.portrait ? ty + 440 : 0, pw: 240, ph: 300, portrait: ctx.portrait };
    items.push(...players(L, [...Array(s.np).keys()].map((p) => ({ name: ctx.names[p], active: !over(s) && ownerOf(s, s.color) === p, extra: `${seatScore(s, p)}`, col: COLORS[p] }))));
    return { w: W, h: H, items };
  },
};
export default game;
