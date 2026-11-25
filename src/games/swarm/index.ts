import type { TurnGame, Level, Action } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, type Item } from '../../core/scene';

/** stacks keyed "q_r" (axial hex coordinates); a stack lists pieces bottom → top, each "<player><bug>" e.g. "0Q" */
interface S { st: Record<string, string[]>; hand: Record<string, number>[]; turn: number; placed: number[]; winner: number; draw: boolean; last: string[]; seed: number; moves: number; passes: number }
type Mv = { k: 'place'; bug: string; to: string } | { k: 'move'; from: string; to: string } | { k: 'pass' };

const BUGS: [string, number][] = [['Q', 1], ['A', 3], ['G', 3], ['S', 2], ['B', 2]];
const BUG_NAME: Record<string, string> = { Q: 'Queen bee', A: 'Soldier ant', G: 'Grasshopper', S: 'Spider', B: 'Beetle' };
const BUG_COL: Record<string, string> = { Q: '#e3b341', A: '#4493f8', G: '#3fb950', S: '#a0522d', B: '#a371f7' };
const DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const K = (q: number, r: number) => `${q}_${r}`;
const P = (k: string) => k.split('_').map(Number) as [number, number];
const around = (k: string) => { const [q, r] = P(k); return DIRS.map(([a, b]) => K(q + a, r + b)); };
const top = (s: S, k: string) => { const x = s.st[k]; return x && x.length ? x[x.length - 1] : null; };
const occ = (st: Record<string, string[]>, k: string) => !!st[k] && st[k].length > 0;

function connectedWithout(s: S, k: string): boolean {
  // would the hive stay in one piece if the top piece at k were lifted?
  if (s.st[k].length > 1) return true;
  const keys = Object.keys(s.st).filter((x) => x !== k && occ(s.st, x));
  if (keys.length <= 1) return true;
  const seen = new Set([keys[0]]), q = [keys[0]];
  while (q.length) { const x = q.pop()!; for (const y of around(x)) if (y !== k && occ(s.st, y) && !seen.has(y)) { seen.add(y); q.push(y); } }
  return seen.size === keys.length;
}

/** sliding one step from a to b on the ground, with the piece at `skip` lifted */
function canSlide(st: Record<string, string[]>, a: string, b: string, skip: string) {
  const o = (x: string) => x !== skip && occ(st, x);
  if (o(b)) return false;
  const na = around(a), nbb = new Set(around(b));
  const common = na.filter((x) => nbb.has(x));
  const n = common.filter(o).length;
  return n === 1; // not squeezed through a gate, and still touching the hive
}

function slides(s: S, from: string, maxSteps: number, exact: boolean): string[] {
  const out = new Set<string>();
  if (exact) {
    const rec = (cur: string, path: string[]) => {
      if (path.length === maxSteps + 1) { out.add(cur); return; }
      for (const nx of around(cur)) if (!path.includes(nx) && canSlide(s.st, cur, nx, from)) rec(nx, [...path, nx]);
    };
    rec(from, [from]);
  } else {
    const seen = new Set([from]), q = [from];
    while (q.length) { const x = q.pop()!; for (const y of around(x)) if (!seen.has(y) && canSlide(s.st, x, y, from)) { seen.add(y); out.add(y); if (out.size < 400) q.push(y); } }
  }
  out.delete(from);
  return [...out];
}

function placements(s: S): string[] {
  const keys = Object.keys(s.st).filter((k) => occ(s.st, k));
  if (!keys.length) return [K(0, 0)];
  if (keys.length === 1) return around(keys[0]);
  const me = String(s.turn), cand = new Set<string>();
  for (const k of keys) if (top(s, k)![0] === me) for (const y of around(k)) if (!occ(s.st, y)) cand.add(y);
  return [...cand].filter((y) => around(y).every((z) => !occ(s.st, z) || top(s, z)![0] === me));
}

function genMoves(s: S): Mv[] {
  if (s.winner >= 0 || s.draw) return [];
  const me = s.turn, out: Mv[] = [];
  const mustQueen = s.placed[me] === 3 && s.hand[me].Q > 0;
  const spots = placements(s);
  for (const [bug] of BUGS) {
    if (!s.hand[me][bug] || (mustQueen && bug !== 'Q')) continue;
    for (const to of spots) out.push({ k: 'place', bug, to });
  }
  if (s.hand[me].Q > 0) return out;
  for (const k of Object.keys(s.st)) {
    const t = top(s, k);
    if (!t || t[0] !== String(me) || !connectedWithout(s, k)) continue;
    const bug = t[1];
    let dests: string[] = [];
    if (bug === 'Q') dests = slides(s, k, 1, true);
    else if (bug === 'S') dests = slides(s, k, 3, true);
    else if (bug === 'A') dests = slides(s, k, 99, false);
    else if (bug === 'G') {
      const [q, r] = P(k);
      for (const [a, b] of DIRS) { let n = 1; while (occ(s.st, K(q + a * n, r + b * n))) n++; if (n > 1) dests.push(K(q + a * n, r + b * n)); }
    } else if (bug === 'B') {
      const onTop = s.st[k].length > 1;
      // climb onto a piece, step down from a stack, or slide like the queen on the ground
      for (const y of around(k)) if (occ(s.st, y) || onTop || canSlide(s.st, k, y, k)) dests.push(y);
    }
    for (const to of dests) out.push({ k: 'move', from: k, to });
  }
  return out;
}

function queenTrapped(s: S, p: number) {
  for (const k of Object.keys(s.st)) if (s.st[k].includes(p + 'Q')) return around(k).every((y) => occ(s.st, y));
  return false;
}

function play(s0: S, m: Mv): S {
  const st: Record<string, string[]> = { ...s0.st }, hand = s0.hand.map((h) => ({ ...h })), placed = s0.placed.slice();
  const s: S = { ...s0, st, hand, placed, moves: s0.moves + 1, passes: 0 };
  if (m.k === 'pass') { s.turn = 1 - s.turn; s.passes = s0.passes + 1; if (s.passes >= 2) s.draw = true; return s; }
  if (m.k === 'place') { st[m.to] = [...(st[m.to] || []), s.turn + m.bug]; hand[s.turn][m.bug]--; placed[s.turn]++; s.last = [m.to]; }
  else { const pc = st[m.from][st[m.from].length - 1]; st[m.from] = st[m.from].slice(0, -1); if (!st[m.from].length) delete st[m.from]; st[m.to] = [...(st[m.to] || []), pc]; s.last = [m.from, m.to]; }
  const a = queenTrapped(s, 0), b = queenTrapped(s, 1);
  if (a && b) s.draw = true; else if (a) s.winner = 1; else if (b) s.winner = 0;
  s.turn = 1 - s.turn;
  if (s.moves >= 300 && s.winner < 0) s.draw = true;
  return s;
}

function queenPressure(s: S, p: number) {
  for (const k of Object.keys(s.st)) if (s.st[k].includes(p + 'Q')) return around(k).filter((y) => occ(s.st, y)).length;
  return 0;
}

const AI: Searchable<S, Mv> = {
  moves: (s) => { const m = genMoves(s); return m.length ? m : [{ k: 'pass' }]; },
  play,
  turn: (s) => s.turn,
  terminal: (s) => (s.draw ? 0 : s.winner >= 0 ? (s.winner === s.turn ? WIN : -WIN) : null),
  evaluate: (s) => {
    const me = s.turn, op = 1 - me;
    let v = (queenPressure(s, op) - queenPressure(s, me)) * 60;
    // pieces that can still move are worth more
    for (const k of Object.keys(s.st)) { const t = top(s, k); if (t && !connectedWithout(s, k)) v += t[0] === String(me) ? -6 : 6; }
    if (s.hand[me].Q === 0) v += 15;
    if (s.hand[op].Q === 0) v -= 15;
    return v;
  },
};

const act = (m: Mv): Action => (m.k === 'pass' ? { k: 'pass', path: ['@pass'], label: 'Pass' } : m.k === 'place' ? { k: 'place', bug: m.bug, to: m.to, path: ['h' + m.bug, 'x' + m.to] } : { k: 'move', from: m.from, to: m.to, path: ['x' + m.from, 'x' + m.to] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Surround your opponent's **queen bee** on all six sides (with pieces of either colour).

## A turn
**Place** a new piece from your hand, or **move** one already on the table.
- A new piece must touch your own pieces and no enemy piece (the very first pieces are exempt).
- Your queen must be placed by your fourth turn, and you may not move any piece until she is down.
- The pieces must always form a single connected swarm, and a piece that slides may not squeeze through a gap it does not fit through.

## Pieces
- **Queen bee (Q):** one step. **Beetle (B):** one step, and may climb on top of other pieces.
- **Grasshopper (G):** jumps in a straight line over one or more pieces to the next empty space.
- **Spider (S):** exactly three steps around the swarm. **Soldier ant (A):** any number of steps around the swarm.

If both queens are surrounded at once, the game is a draw.`,
  workerBot: true,
  engine: {
    setup: (o) => ({ st: {}, hand: [0, 1].map(() => Object.fromEntries(BUGS)), turn: 0, placed: [0, 0], winner: -1, draw: false, last: [], seed: o.seed, moves: 0, passes: 0 }),
    toAct: (s) => (s.winner >= 0 || s.draw ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : AI.moves(s).map(act)),
    apply: (s, a) => play(s, a.k === 'pass' ? { k: 'pass' } : a.k === 'place' ? { k: 'place', bug: a.bug, to: a.to } : { k: 'move', from: a.from, to: a.to }),
    result: (s) => (s.draw ? { winners: [], draw: true } : s.winner >= 0 ? { winners: [s.winner], text: 'Queen surrounded' } : null),
    status: (s, seat) => (s.winner >= 0 || s.draw || seat !== s.turn ? '' : s.placed[seat] === 3 && s.hand[seat].Q ? 'You must place your queen now' : s.passes ? 'Your opponent had to pass' : AI.moves(s)[0].k === 'pass' ? 'No legal move — you must pass' : 'Place or move a piece'),
    bot: (s, _seat, level: Level) => act(level === 1 ? search(AI, s, { depth: 1, ms: 200, noise: 40 }) : level === 2 ? search(AI, s, { depth: 2, ms: 1000, noise: 6 }) : search(AI, s, { depth: 3, ms: 3000 })),
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const R = 38, hw = Math.sqrt(3) * R;
    const keys = Object.keys(s.st).filter((k) => occ(s.st, k));
    const targets = new Set<string>();
    ctx.legal.forEach((a) => a.to && targets.add(a.to));
    const all = [...keys, ...targets, K(0, 0)];
    const px = (k: string) => { const [q, r] = P(k); return { x: hw * (q + r / 2), y: R * 1.5 * r }; };
    const xs = all.map((k) => px(k).x), ys = all.map((k) => px(k).y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const bw = Math.max(640, maxX - minX + hw * 3), bh = Math.max(560, maxY - minY + R * 5) + 200;
    const L = layout(ctx, bw, bh);
    const cx = L.bx + bw / 2 - (minX + maxX) / 2, cy = L.by + 100 + (bh - 200) / 2 - (minY + maxY) / 2;
    const hex = (x: number, y: number, rad: number) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [x + rad * Math.cos(a), y + rad * Math.sin(a)]; }).flat();
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by + 90, w: bw, h: bh - 180, r: 16, fill: '#2b3a2e' }];
    for (const k of targets) if (!occ(s.st, k)) { const p = px(k); items.push({ k: 'poly', id: 'x' + k, x: 0, y: 0, pts: hex(cx + p.x, cy + p.y, R * 0.95), fill: 'rgba(255,255,255,0.06)', stroke: 'rgba(255,255,255,0.18)', sw: 1.5, hl: 'soft' }); }
    for (const k of keys) {
      const p = px(k), stack = s.st[k];
      stack.forEach((pc, h) => {
        const x = cx + p.x - h * 5, y = cy + p.y - h * 5, owner = +pc[0], bug = pc[1];
        items.push({ k: 'poly', id: h === stack.length - 1 ? 'x' + k : undefined, x: 0, y: 0, pts: hex(x, y, R * 0.95), fill: owner ? '#2d2a26' : '#f2ead8', stroke: s.last.includes(k) && h === stack.length - 1 ? C.gold : '#000', sw: 2.5, hl: 'soft' });
        items.push({ k: 'circle', x, y, r: R * 0.5, fill: BUG_COL[bug], z: 2 });
        items.push({ k: 'text', x, y: y + 9, t: bug, size: 26, fill: '#0d1117', weight: 900, z: 3 });
      });
      if (stack.length > 1) items.push({ k: 'text', x: cx + p.x + R * 0.6, y: cy + p.y - R * 0.55, t: '×' + stack.length, size: 15, fill: C.gold, z: 4 });
    }
    // hands
    for (const pl of [0, 1]) {
      const y = pl === Math.max(0, ctx.seat) ? L.by + bh - 45 : L.by + 45;
      let x = L.bx + 50;
      for (const [bug] of BUGS) {
        const n = s.hand[pl][bug];
        if (!n) continue;
        items.push({ k: 'poly', id: pl === s.turn ? 'h' + bug : undefined, x: 0, y: 0, pts: hex(x, y, 34), fill: pl ? '#2d2a26' : '#f2ead8', stroke: '#000', sw: 2, hl: 'soft' });
        items.push({ k: 'circle', x, y, r: 17, fill: BUG_COL[bug], z: 2 });
        items.push({ k: 'text', x, y: y + 8, t: bug, size: 22, fill: '#0d1117', weight: 900, z: 3 });
        if (n > 1) items.push({ k: 'text', x: x + 30, y: y + 30, t: '×' + n, size: 15, fill: C.fg, z: 3 });
        x += 86;
      }
    }
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: s.winner < 0 && !s.draw && s.turn === p, extra: p ? 'black' : 'white', col: p ? '#6e7681' : '#f2ead8' }))));
    if (!L.portrait) BUGS.forEach(([b], i) => items.push(note(L, i, `${b} — ${BUG_NAME[b]}`, { size: 15 })));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
