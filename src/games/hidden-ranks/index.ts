import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

/** board cell: null or { p: owner, r: rank 1..10, 11 bomb, 12 flag, id, known, moved } */
interface Pc { p: number; r: number; id: number; known: boolean; moved: boolean }
interface S { b: (Pc | null)[]; turn: number; phase: 'setup' | 'play' | 'over'; ready: boolean[]; winner: number; last: number[]; battle: string; hist: string[][]; seed: number; rev: number; moves: number }

const N = 10;
const LAKES = new Set([42, 43, 46, 47, 52, 53, 56, 57]);
const ARMY: [number, number][] = [[10, 1], [9, 1], [8, 2], [7, 3], [6, 4], [5, 4], [4, 4], [3, 5], [2, 8], [1, 1], [11, 6], [12, 1]];
const NAME: Record<number, string> = { 1: 'Spy', 2: 'Scout', 3: 'Miner', 4: 'Sergeant', 5: 'Lieutenant', 6: 'Captain', 7: 'Major', 8: 'Colonel', 9: 'General', 10: 'Marshal', 11: 'Bomb', 12: 'Flag' };
const LABEL = (r: number) => (r === 11 ? 'B' : r === 12 ? 'F' : r === 1 ? 'S' : String(r));
const COLORS = ['#c0392b', '#2c6fbb'];

function arrange(r: ReturnType<typeof rng>): number[] {
  // a sensible random set-up: flag on the back row with bombs around it, the rest shuffled
  const ranks: number[] = [];
  ARMY.forEach(([k, n]) => { for (let i = 0; i < n; i++) ranks.push(k); });
  const cells = Array(40).fill(0); // index: row 0 = back row
  const fc = r.int(10);
  cells[fc] = 12;
  const bombs = [fc > 0 ? fc - 1 : -1, fc < 9 ? fc + 1 : -1, 10 + fc].filter((i) => i >= 0);
  let left = ranks.filter((x) => x !== 12);
  for (const i of bombs) { cells[i] = 11; left.splice(left.indexOf(11), 1); }
  left = r.shuffle(left);
  for (let i = 0; i < 40; i++) if (!cells[i]) cells[i] = left.pop()!;
  return cells;
}
function place(s: S, p: number, ranks: number[], startId: number) {
  for (let k = 0; k < 40; k++) {
    const row = Math.floor(k / 10), col = k % 10;
    const br = p === 0 ? 9 - row : row, bc = p === 0 ? col : 9 - col;
    s.b[br * N + bc] = { p, r: ranks[k], id: startId + k, known: false, moved: false };
  }
}

function movesOf(s: S, p = s.turn): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 100; i++) {
    const pc = s.b[i];
    if (!pc || pc.p !== p || pc.r >= 11) continue;
    const r0 = Math.floor(i / N), c0 = i % N;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let k = 1; k <= (pc.r === 2 ? 9 : 1); k++) {
        const r = r0 + dr * k, c = c0 + dc * k, j = r * N + c;
        if (r < 0 || c < 0 || r >= N || c >= N || LAKES.has(j)) break;
        const q = s.b[j];
        if (q && q.p === p) break;
        // two-square rule: no more than three moves back and forth between the same squares
        const h = s.hist[p];
        if (h.length >= 3 && h.slice(-3).every((x, n) => x === (n % 2 === 0 ? `${j}>${i}` : `${i}>${j}`)) && h[h.length - 1] === `${j}>${i}`) { if (q) break; continue; }
        out.push([i, j]);
        if (q) break;
      }
    }
  }
  return out;
}

function fight(a: number, d: number): 'a' | 'd' | 'both' {
  if (d === 12) return 'a';
  if (d === 11) return a === 3 ? 'a' : 'd';
  if (a === 1 && d === 10) return 'a';
  return a > d ? 'a' : a < d ? 'd' : 'both';
}

function move(s0: S, from: number, to: number): S {
  const s: S = { ...s0, b: s0.b.map((x) => (x ? { ...x } : null)), hist: s0.hist.map((h) => h.slice()), moves: s0.moves + 1 };
  const a = s.b[from]!, d = s.b[to];
  s.last = [from, to];
  a.moved = true;
  if (Math.abs(from - to) > 1 && Math.abs(from - to) !== N) a.known = true; // a long move reveals a scout
  s.battle = '';
  s.hist[s.turn] = [...s.hist[s.turn].slice(-5), `${from}>${to}`];
  if (!d) { s.b[to] = a; s.b[from] = null; }
  else {
    const res = fight(a.r, d.r);
    s.battle = `${NAME[a.r]} attacks ${NAME[d.r]}: ${res === 'a' ? 'attacker wins' : res === 'd' ? 'defender wins' : 'both fall'}`;
    if (d.r === 12) { s.b[to] = a; s.b[from] = null; s.phase = 'over'; s.winner = s.turn; return s; }
    if (res === 'a') { a.known = true; s.b[to] = a; s.b[from] = null; }
    else if (res === 'd') { d.known = true; s.b[from] = null; }
    else { s.b[from] = null; s.b[to] = null; }
  }
  s.turn = 1 - s.turn;
  if (!movesOf(s).length) { s.phase = 'over'; s.winner = 1 - s.turn; }
  else if (s.moves >= 1000) { s.phase = 'over'; s.winner = -1; }
  return s;
}

/** expected gain of a move for the computer, from what it can know */
function judge(s: S, from: number, to: number, level: Level): number {
  const me = s.turn, a = s.b[from]!, d = s.b[to];
  const fwd = me === 0 ? Math.floor(from / N) - Math.floor(to / N) : Math.floor(to / N) - Math.floor(from / N);
  let v = fwd * (a.r <= 3 ? 1.2 : 0.4) + Math.random() * (level === 1 ? 6 : 0.8);
  if (!d) {
    // do not step next to a known stronger enemy
    for (const j of [to - 1, to + 1, to - N, to + N]) { const q = s.b[j]; if (j >= 0 && j < 100 && q && q.p !== me && q.known && q.r < 11 && fight(q.r, a.r) === 'a') v -= a.r * 2; }
    return v;
  }
  if (d.known) { const res = fight(a.r, d.r); return v + (res === 'a' ? (d.r === 12 ? 1000 : d.r * 3 + 5) : res === 'both' ? d.r - a.r : -a.r * 3); }
  // unknown: average over the enemy pieces still hidden
  const pool: number[] = [];
  s.b.forEach((q) => { if (q && q.p !== me && !q.known && (!d.moved || q.r < 11)) pool.push(q.r); });
  if (!pool.length) return v;
  let ev = 0;
  for (const r of pool) { const res = fight(a.r, r); ev += res === 'a' ? (r === 12 ? 400 : r * 2 + 3) : res === 'both' ? r - a.r : -a.r * 2.5; }
  return v + ev / pool.length + (a.r === 2 ? 2 : 0) - (a.r >= 9 ? 4 : 0);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Capture the enemy **flag** (F), or leave your opponent with no piece that can move.

## Set-up
Your army is placed at random behind your lines. Tap two of your pieces to swap them, or **Shuffle**. Press **Ready** when done. You cannot see your opponent's ranks.

## Moving
- Pieces move one square forwards, backwards or sideways — not into the two lakes. **Scouts** (2) move any distance in a straight line.
- **Bombs** and the **flag** never move.
- A piece may not go back and forth between the same two squares more than three times in a row.

## Attacking
Move onto an enemy piece to attack; both ranks are revealed. The higher rank wins and the loser leaves the board; equal ranks both go.
- The **Spy** (S) defeats the Marshal (10) — but only when the spy attacks.
- Any piece that attacks a **bomb** (B) is destroyed, except a **Miner** (3), which defuses it.`,
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { b: Array(100).fill(null), turn: 0, phase: 'setup', ready: [false, false], winner: -1, last: [], battle: '', hist: [[], []], seed: o.seed, rev: 0, moves: 0 }; const r = rng(s); place(s, 0, arrange(r), 1); place(s, 1, arrange(r), 41); return s; },
    toAct: (s) => (s.phase === 'setup' ? [0, 1].filter((p) => !s.ready[p]) : s.phase === 'play' ? [s.turn] : []),
    legal: (s, seat) => {
      if (s.phase === 'setup') {
        if (s.ready[seat]) return [];
        const mine = s.b.map((q, i) => (q && q.p === seat ? i : -1)).filter((i) => i >= 0);
        const out: Action[] = [{ k: 'shuffle', path: ['@shuffle'], label: 'Shuffle' }, { k: 'ready', path: ['@ready'], label: 'Ready' }];
        for (let a = 0; a < mine.length; a++) for (let b = a + 1; b < mine.length; b++) out.push({ k: 'swap', a: mine[a], b: mine[b], path: ['s' + mine[a], 's' + mine[b]], set: true });
        return out;
      }
      if (s.phase !== 'play' || seat !== s.turn) return [];
      return movesOf(s).map(([f, t]) => ({ k: 'move', f, t, path: ['s' + f, 's' + t] }));
    },
    apply: (s0, a, seat) => {
      if (a.k === 'move') return move(s0, a.f, a.t);
      const s: S = { ...s0, b: s0.b.slice(), ready: s0.ready.slice() };
      if (a.k === 'ready') { s.ready[seat] = true; if (s.ready.every(Boolean)) s.phase = 'play'; return s; }
      if (a.k === 'swap') { const x = s.b[a.a], y = s.b[a.b]; s.b[a.a] = y ? { ...y } : null; s.b[a.b] = x ? { ...x } : null; return s; }
      s.rev++;
      const r = rng(s);
      for (let i = 0; i < 100; i++) if (s.b[i]?.p === seat) s.b[i] = null;
      place(s, seat, arrange(r), seat === 0 ? 1 : 41);
      return s;
    },
    view: (s, seat) => (s.phase === 'over' ? s : { ...s, b: s.b.map((q) => (q && q.p !== seat && !q.known ? { ...q, r: 0 } : q)) }),
    result: (s) => (s.phase === 'over' ? (s.winner >= 0 ? { winners: [s.winner] } : { winners: [], draw: true }) : null),
    status: (s, seat) => (s.phase === 'setup' ? (s.ready[seat] ? 'Waiting for your opponent' : 'Arrange your army, then press Ready') : s.phase === 'play' ? (s.battle ? s.battle : seat === s.turn ? 'Your move' : '') : s.battle),
    bot: (s, seat, level: Level) => {
      if (s.phase === 'setup') return { k: 'ready', path: ['@ready'], label: 'Ready' };
      // the computer only uses information a player could know: it never looks at hidden ranks
      const ms = movesOf(s);
      let best = ms[0], bv = -Infinity;
      for (const [f, t] of ms) { const v = judge(s, f, t, level); if (v > bv) { bv = v; best = [f, t]; } }
      if (level === 1 && R.chance(0.3)) best = R.pick(ms);
      return { k: 'move', f: best[0], t: best[1], path: ['s' + best[0], 's' + best[1]] };
    },
  },
  sound: (a) => (a.k === 'move' ? 'move' : 'click'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), flip = me === 1, cell = 64, B = cell * N + 20;
    const L = layout(ctx, B, B);
    const ox = L.bx + 10, oy = L.by + 10;
    const at = (i: number) => { let r = Math.floor(i / N), c = i % N; if (flip) { r = 9 - r; c = 9 - c; } return { x: ox + c * cell, y: oy + r * cell }; };
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: B, h: B, r: 12, fill: '#3e6b35' }];
    for (let i = 0; i < 100; i++) {
      const p = at(i);
      items.push({ k: 'rect', id: LAKES.has(i) ? undefined : 's' + i, x: p.x + 1, y: p.y + 1, w: cell - 2, h: cell - 2, r: 4, fill: LAKES.has(i) ? '#2d6fa3' : v.last.includes(i) ? '#8fb36b' : '#6f9a54', hl: 'dot', occ: !!v.b[i] });
    }
    v.b.forEach((q, i) => {
      if (!q) return;
      const p = at(i), mine = q.p === me;
      const show = mine || q.r > 0;
      items.push({ k: 'piece', id: 'u' + q.id, x: p.x + cell / 2, y: p.y + cell / 2, r: cell * 0.42, shape: 'square', fill: COLORS[q.p], stroke: q.known ? '#ffd33d' : '#111', glyph: show ? LABEL(q.r) : '', gfill: '#fff', gsize: 28, font: 'mono', tgt: 's' + i, top: true, z: 3 });
    });
    const left = (p: number) => v.b.filter((q) => q && q.p === p).length;
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: v.phase === 'play' && v.turn === p, extra: `${left(p)} pieces`, col: COLORS[p] }))));
    if (!L.portrait && v.battle) items.push(note(L, 1, v.battle, { fill: C.gold, size: 15 }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
