import type { TurnGame, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note, squares } from '../../kits/board';
import type { Item } from '../../core/scene';

/** cell values: 0 empty, 1 man (seat 0), 2 king (seat 0), 3 man (seat 1), 4 king (seat 1) */
interface S { n: number; intl: boolean; b: number[]; ids: number[]; turn: number; quiet: number; last: number[]; seed: number; caps: number[]; moves: number }
interface M { path: number[]; caps: number[] }

const owner = (v: number) => (v === 0 ? -1 : v <= 2 ? 0 : 1);
const isKing = (v: number) => v === 2 || v === 4;
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

function genMoves(s: S): M[] {
  const me = s.turn, n = s.n, fwd = me === 0 ? -1 : 1;
  const caps: M[] = [], steps: M[] = [];
  const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < n && c < n ? r * n + c : -1);
  for (let i = 0; i < n * n; i++) {
    const v = s.b[i];
    if (owner(v) !== me) continue;
    const king = isKing(v), r0 = Math.floor(i / n), c0 = i % n;
    // simple moves
    for (const [dr, dc] of DIAG) {
      if (!king && dr !== fwd) continue;
      let r = r0 + dr, c = c0 + dc;
      while (at(r, c) >= 0 && s.b[at(r, c)] === 0) {
        steps.push({ path: [i, at(r, c)], caps: [] });
        if (!(king && s.intl)) break;
        r += dr; c += dc;
      }
    }
    // captures (depth-first over multi-jumps)
    const b = s.b.slice();
    b[i] = 0;
    const dfs = (pos: number, path: number[], taken: number[], crowned: boolean) => {
      const pr = Math.floor(pos / n), pc = pos % n;
      let extended = false;
      if (!crowned) for (const [dr, dc] of DIAG) {
        if (!king && !s.intl && dr !== fwd) continue;
        if (king && s.intl) {
          // flying king: slide to an enemy piece, jump it, land on any empty square beyond
          let r = pr + dr, c = pc + dc;
          while (at(r, c) >= 0 && b[at(r, c)] === 0) { r += dr; c += dc; }
          const e = at(r, c);
          if (e < 0 || owner(b[e]) !== 1 - me || taken.includes(e)) continue;
          r += dr; c += dc;
          while (at(r, c) >= 0 && b[at(r, c)] === 0) {
            extended = true;
            dfs(at(r, c), [...path, at(r, c)], [...taken, e], false);
            r += dr; c += dc;
          }
        } else {
          const e = at(pr + dr, pc + dc), l = at(pr + 2 * dr, pc + 2 * dc);
          if (e < 0 || l < 0 || owner(b[e]) !== 1 - me || taken.includes(e) || b[l] !== 0) continue;
          extended = true;
          const lr = Math.floor(l / n);
          const crown = !king && (me === 0 ? lr === 0 : lr === n - 1);
          // English: reaching the king row ends the move. International: a man only crowns if it stops there.
          dfs(l, [...path, l], [...taken, e], crown && !s.intl);
        }
      }
      if (!extended && taken.length) caps.push({ path, caps: taken });
    };
    dfs(i, [i], [], false);
  }
  if (caps.length) {
    if (!s.intl) return caps;
    const most = Math.max(...caps.map((m) => m.caps.length));
    return caps.filter((m) => m.caps.length === most);
  }
  return steps;
}

function play(s: S, m: M): S {
  const b = s.b.slice(), ids = s.ids.slice();
  const from = m.path[0], to = m.path[m.path.length - 1];
  let v = b[from];
  const man = !isKing(v);
  b[from] = 0; ids[to] = ids[from]; if (to !== from) ids[from] = 0;
  for (const c of m.caps) { b[c] = 0; ids[c] = 0; }
  const row = Math.floor(to / s.n);
  if (man && ((s.turn === 0 && row === 0) || (s.turn === 1 && row === s.n - 1))) v = s.turn === 0 ? 2 : 4;
  b[to] = v;
  const caps = s.caps.slice(); caps[s.turn] += m.caps.length;
  return { ...s, b, ids, turn: 1 - s.turn, quiet: m.caps.length || man ? 0 : s.quiet + 1, last: m.path, caps, moves: s.moves + 1 };
}

const QUIET_LIMIT = 80;
function status(s: S): 'win0' | 'win1' | 'draw' | null {
  if (s.quiet >= QUIET_LIMIT) return 'draw';
  if (!genMoves(s).length) return s.turn === 0 ? 'win1' : 'win0';
  return null;
}

function evaluate(s: S): number {
  let v = 0;
  const n = s.n, kingV = s.intl ? 320 : 260;
  for (let i = 0; i < n * n; i++) {
    const x = s.b[i];
    if (!x) continue;
    const p = owner(x), sign = p === s.turn ? 1 : -1, r = Math.floor(i / n), c = i % n;
    let val = isKing(x) ? kingV : 100;
    if (!isKing(x)) {
      const adv = p === 0 ? n - 1 - r : r;
      val += adv * 3;
      if ((p === 0 && r === n - 1) || (p === 1 && r === 0)) val += 8; // back-rank guard
    }
    if (c > 1 && c < n - 2 && r > 1 && r < n - 2) val += 6;
    v += sign * val;
  }
  return v;
}

const AI: Searchable<S, M> = {
  moves: genMoves,
  play,
  turn: (s) => s.turn,
  evaluate,
  terminal: (s) => { const st = status(s); return st === null ? null : st === 'draw' ? 0 : -WIN; },
  key: (s) => s.b.join('') + s.turn,
  order: (_s, ms) => ms.slice().sort((a, b) => b.caps.length - a.caps.length),
};

const act = (m: M) => ({ path: m.path.map((i) => 's' + i), sq: m.path, caps: m.caps });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Capture all of your opponent's pieces or leave them with no legal move.

## English draughts (8×8)
- Pieces move one square diagonally forward onto a dark square.
- **Captures are compulsory:** jump diagonally over an adjacent enemy piece onto the empty square beyond. Keep jumping while you can; you may choose which capture to make.
- A piece reaching the far row becomes a **king** and may move and capture backwards too. Reaching the king row ends that move.

## International draughts (10×10)
- Men also capture backwards. Kings **fly**: they move any distance along a diagonal and capture from a distance.
- You must take the sequence that captures the **most** pieces. A man only becomes a king if it ends its move on the far row.

## Draws
After 40 moves each with no capture and no man moved, the game is drawn.

## Controls
Tap a piece, then each landing square in turn.`,
  options: [{ key: 'variant', label: 'Rules', type: 'select', default: 'english', choices: [{ value: 'english', label: 'English draughts (8×8)' }, { value: 'intl', label: 'International (10×10)' }] }],
  workerBot: true,
  engine: {
    setup: (o) => {
      const intl = o.options.variant === 'intl', n = intl ? 10 : 8, rows = intl ? 4 : 3;
      const b = Array(n * n).fill(0), ids = Array(n * n).fill(0);
      let id = 1;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if ((r + c) % 2 === 0) continue;
        const i = r * n + c;
        if (r < rows) { b[i] = 3; ids[i] = id++; } else if (r >= n - rows) { b[i] = 1; ids[i] = id++; }
      }
      return { n, intl, b, ids, turn: 0, quiet: 0, last: [], seed: o.seed, caps: [0, 0], moves: 0 };
    },
    toAct: (s) => (status(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : genMoves(s).map(act)),
    apply: (s, a) => play(s, { path: a.sq, caps: a.caps }),
    result: (s) => { const st = status(s); return !st ? null : st === 'draw' ? { winners: [], draw: true, text: '40 moves without progress' } : { winners: [st === 'win0' ? 0 : 1] }; },
    status: (s, seat) => { if (status(s)) return ''; const ms = genMoves(s); return seat === s.turn ? (ms[0]?.caps.length ? 'You must capture' : 'Your move') : ''; },
    bot: (s, _seat, level: Level) => act(level === 1 ? search(AI, s, { depth: 2, ms: 200, noise: 40 }) : level === 2 ? search(AI, s, { depth: 5, ms: 700, noise: 5 }) : search(AI, s, { depth: 14, ms: 2000 })),
  },
  sound: (a) => (a.caps && a.caps.length ? 'capture' : 'move'),
  seatLabels: () => ['Red (moves first)', 'White'],
  scene: (s, ctx) => {
    const flip = ctx.seat === 1 && ctx.local[1] && !ctx.local[0];
    const cell = s.n === 10 ? 64 : 80;
    const g = squares({ rows: s.n, cols: s.n, cell, x: 0, y: 0, light: '#ecd9b6', dark: '#7a5236', flip, occ: (i) => !!s.b[i], tint: (i) => (s.last.includes(i) ? '#9c7a3c' : undefined) });
    const L = layout(ctx, g.w, g.h);
    const items: Item[] = g.items.map((it) => ({ ...it, x: it.x + L.bx, y: it.y + L.by }));
    s.b.forEach((v, i) => {
      if (!v) return;
      const m = g.mid(i), p = owner(v);
      items.push({ k: 'piece', id: 'k' + s.ids[i], x: m.x + L.bx, y: m.y + L.by, r: cell * 0.38, shape: 'disc', fill: p === 0 ? '#c0392b' : '#f1e9d8', stroke: p === 0 ? '#5e1a12' : '#8a7a5a', king: isKing(v), gfill: p === 0 ? '#ffd33d' : '#b8860b', tgt: 's' + i, hl: 'none', z: 3 });
    });
    const left = (p: number) => s.b.filter((v) => owner(v) === p).length;
    const over = !!status(s);
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !over && s.turn === p, extra: `${left(p)} pieces`, col: p ? '#f1e9d8' : '#c0392b' }))));
    if (!L.portrait) items.push(note(L, 0, s.intl ? 'International rules' : 'English rules'));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
