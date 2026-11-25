import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

/** t[p][k]: -1 in the yard, 0..50 on the track (relative to the player's start), 51..55 home column, 56 home */
interface S { np: number; colors: number[]; t: number[][]; turn: number; die: number; phase: 'roll' | 'move' | 'none'; sixes: number; winner: number; last: [number, number] | null; msg: string; seed: number; three: boolean; rolls: number }

const COLORS = ['#e5534b', '#3fb950', '#e3b341', '#4493f8'];
const NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
// the 52 track squares on a 15×15 grid, clockwise from Red's start
const TRACK: [number, number][] = [];
{
  const seg = (pts: [number, number][]) => TRACK.push(...pts);
  const run = (r0: number, c0: number, dr: number, dc: number, n: number) => seg(Array.from({ length: n }, (_, k) => [r0 + dr * k, c0 + dc * k] as [number, number]));
  run(6, 1, 0, 1, 5); run(5, 6, -1, 0, 6); run(0, 7, 0, 1, 2); run(1, 8, 1, 0, 5); run(6, 9, 0, 1, 6); run(7, 14, 1, 0, 2);
  run(8, 13, 0, -1, 5); run(9, 8, 1, 0, 6); run(14, 7, 0, -1, 2); run(13, 6, -1, 0, 5); run(8, 5, 0, -1, 6); run(7, 0, -1, 0, 2);
}
const START = [0, 13, 26, 39];
const SAFE = new Set([0, 13, 26, 39, 8, 21, 34, 47]);
const HOME_COL: [number, number][][] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
];
const YARD: [number, number][] = [[1.5, 1.5], [1.5, 10.5], [10.5, 10.5], [10.5, 1.5]];
const abs = (c: number, t: number) => (START[c] + t) % 52;

function moves(s: S): number[] {
  if (s.phase !== 'move') return [];
  const out: number[] = [], c = s.colors[s.turn];
  s.t[s.turn].forEach((t, k) => {
    if (t === 56) return;
    if (t === -1) { if (s.die === 6) out.push(k); return; }
    if (t + s.die <= 56) out.push(k);
  });
  void c;
  return out;
}

function roll(s: S): S {
  const t: S = { ...s, t: s.t.map((x) => x.slice()), rolls: s.rolls + 1 };
  t.die = rng(t).range(1, 6);
  t.sixes = t.die === 6 ? s.sixes + 1 : 0;
  if (t.three && t.sixes === 3) { t.msg = 'Three sixes — turn lost'; t.phase = 'none'; t.sixes = 0; return t; }
  t.phase = 'move';
  t.msg = '';
  if (!moves(t).length) { t.phase = 'none'; t.msg = `Rolled ${t.die} — no move`; }
  return t;
}

function nextTurn(s: S, again: boolean) {
  s.phase = 'roll';
  if (!again) { s.turn = (s.turn + 1) % s.np; s.sixes = 0; }
}

function move(s0: S, k: number): S {
  const s: S = { ...s0, t: s0.t.map((x) => x.slice()) };
  const p = s.turn, c = s.colors[p];
  const from = s.t[p][k];
  const to = from === -1 ? 0 : from + s.die;
  s.t[p][k] = to;
  s.last = [p, k];
  let bonus = s.die === 6;
  s.msg = '';
  if (to <= 50) {
    const sq = abs(c, to);
    if (!SAFE.has(sq)) {
      for (let q = 0; q < s.np; q++) {
        if (q === p) continue;
        s.t[q].forEach((tq, j) => { if (tq >= 0 && tq <= 50 && abs(s.colors[q], tq) === sq) { s.t[q][j] = -1; bonus = true; s.msg = `${NAMES[c]} captured ${NAMES[s.colors[q]]}!`; } });
      }
    }
  }
  if (to === 56) { bonus = true; if (s.t[p].every((x) => x === 56)) { s.winner = p; return s; } }
  nextTurn(s, bonus);
  return s;
}

function score(s: S, k: number) {
  // heuristic value of moving token k
  const p = s.turn, c = s.colors[p], from = s.t[p][k], to = from === -1 ? 0 : from + s.die;
  let v = to - Math.max(0, from);
  if (to === 56) v += 60;
  if (from === -1) v += 35;
  if (to >= 51 && from <= 50) v += 25;
  const danger = (t: number) => {
    if (t > 50 || SAFE.has(abs(c, t))) return 0;
    let d = 0;
    for (let q = 0; q < s.np; q++) if (q !== p) s.t[q].forEach((tq) => {
      if (tq < 0 || tq > 50) return;
      const gap = (abs(c, t) - abs(s.colors[q], tq) + 52) % 52;
      if (gap >= 1 && gap <= 6) d += 1;
    });
    return d;
  };
  if (to <= 50) {
    const sq = abs(c, to);
    for (let q = 0; q < s.np; q++) if (q !== p) s.t[q].forEach((tq) => { if (tq >= 0 && tq <= 50 && abs(s.colors[q], tq) === sq && !SAFE.has(sq)) v += 50 + tq; });
    if (SAFE.has(sq)) v += 12;
  }
  v += (danger(from) - danger(to)) * 14;
  return v;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to bring all four of your tokens home to the centre.

## Play
- Roll the die and move one token that many squares clockwise around the board.
- A token leaves its yard only on a **6**. A 6 also gives you another roll — but three 6s in a row lose the turn (option).
- Land on an opponent's token to send it back to its yard, and roll again. Tokens on a **starred** or **start** square are safe.
- After a full lap your tokens turn into your coloured home column. You need the exact number to reach home; getting a token home earns another roll.`,
  options: [{ key: 'three', label: 'Three sixes lose the turn', type: 'toggle', default: true }],
  seatLabels: (_o, n) => (n === 2 ? ['Red', 'Yellow'] : NAMES.slice(0, n)),
  engine: {
    setup: (o) => { const np = o.players; const colors = np === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, np); return { np, colors, t: Array.from({ length: np }, () => [-1, -1, -1, -1]), turn: 0, die: 0, phase: 'roll', sixes: 0, winner: -1, last: null, msg: '', seed: o.seed, three: o.options.three !== false, rolls: 0 }; },
    toAct: (s) => (s.winner >= 0 || s.phase === 'none' ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || s.winner >= 0) return [];
      if (s.phase === 'roll') return [{ k: 'roll', path: ['@roll'], label: 'Roll' }];
      return moves(s).map((k) => ({ k: 'move', tok: k, path: [`tk${seat}_${k}`] }));
    },
    apply: (s, a) => (a.k === 'roll' ? roll(s) : move(s, a.tok)),
    advance: (s0) => { const s: S = { ...s0, t: s0.t.map((x) => x.slice()) }; nextTurn(s, false); return s; },
    pause: () => 1100,
    result: (s) => (s.winner >= 0 ? { winners: [s.winner] } : null),
    status: (s, seat) => (s.winner >= 0 ? '' : seat === s.turn ? (s.phase === 'roll' ? (s.msg ? s.msg + ' — roll' : 'Roll the die') : `You rolled ${s.die} — pick a token`) : s.msg),
    bot: (s, _seat, level: Level) => {
      if (s.phase === 'roll') return { k: 'roll', path: ['@roll'], label: 'Roll' };
      const ms = moves(s);
      const k = level === 1 ? R.pick(ms) : ms.reduce((a, b) => (score(s, b) + (level === 2 ? R.f() * 6 : 0) > score(s, a) ? b : a));
      return { k: 'move', tok: k, path: [`tk${s.turn}_${k}`] } as Action;
    },
  },
  sound: (a) => (a.k === 'roll' ? 'dice' : 'move'),
  scene: (s, ctx) => {
    const cell = 50, B = cell * 15;
    const L = layout(ctx, B + 20, B + 20);
    const ox = L.bx + 10, oy = L.by + 10;
    const xy = (r: number, c: number) => ({ x: ox + c * cell, y: oy + r * cell });
    const items: Item[] = [{ k: 'rect', x: ox - 6, y: oy - 6, w: B + 12, h: B + 12, r: 14, fill: '#f3efe3' }];
    // yards
    [[0, 0], [0, 9], [9, 9], [9, 0]].forEach(([r, c], col) => {
      const p = xy(r, c);
      items.push({ k: 'rect', x: p.x, y: p.y, w: cell * 6, h: cell * 6, r: 10, fill: COLORS[col] });
      items.push({ k: 'rect', x: p.x + cell, y: p.y + cell, w: cell * 4, h: cell * 4, r: 10, fill: '#fbfaf5' });
    });
    TRACK.forEach(([r, c], i) => {
      const p = xy(r, c);
      const startCol = START.indexOf(i);
      items.push({ k: 'rect', x: p.x + 1, y: p.y + 1, w: cell - 2, h: cell - 2, r: 4, fill: startCol >= 0 ? COLORS[startCol] : '#ffffff', stroke: '#c9c2b0', sw: 1 });
      if (SAFE.has(i) && startCol < 0) items.push({ k: 'text', x: p.x + cell / 2, y: p.y + cell / 2 + 9, t: '★', size: 26, fill: '#b8ae94', font: 'sym' });
    });
    HOME_COL.forEach((col, ci) => col.forEach(([r, c]) => { const p = xy(r, c); items.push({ k: 'rect', x: p.x + 1, y: p.y + 1, w: cell - 2, h: cell - 2, r: 4, fill: COLORS[ci], stroke: '#c9c2b0', sw: 1 }); }));
    const m = xy(6, 6), mid = { x: m.x + cell * 1.5, y: m.y + cell * 1.5 };
    const tri = (a: [number, number], b: [number, number], col: string) => items.push({ k: 'poly', x: 0, y: 0, pts: [a[0], a[1], b[0], b[1], mid.x, mid.y], fill: col });
    tri([m.x, m.y], [m.x, m.y + cell * 3], COLORS[0]); tri([m.x, m.y], [m.x + cell * 3, m.y], COLORS[1]);
    tri([m.x + cell * 3, m.y], [m.x + cell * 3, m.y + cell * 3], COLORS[2]); tri([m.x, m.y + cell * 3], [m.x + cell * 3, m.y + cell * 3], COLORS[3]);
    // tokens
    const where = new Map<string, number>();
    s.t.forEach((ts, p) => ts.forEach((t, k) => {
      const c = s.colors[p];
      let pos: { x: number; y: number };
      if (t === -1) { const [yr, yc] = YARD[c]; pos = xy(yr + (k >> 1) * 2, yc + (k & 1) * 2); pos = { x: pos.x + cell / 2, y: pos.y + cell / 2 }; }
      else if (t === 56) { const [dx, dy] = [[-0.85, 0], [0, -0.85], [0.85, 0], [0, 0.85]][c]; pos = { x: mid.x + dx * cell + ((k & 1) - 0.5) * 16, y: mid.y + dy * cell + ((k >> 1) - 0.5) * 16 }; }
      else { const [r, cc] = t <= 50 ? TRACK[abs(c, t)] : HOME_COL[c][t - 51]; const q = xy(r, cc); pos = { x: q.x + cell / 2, y: q.y + cell / 2 }; }
      const key = Math.round(pos.x) + ',' + Math.round(pos.y);
      const n = where.get(key) || 0;
      where.set(key, n + 1);
      items.push({ k: 'piece', id: `tk${p}_${k}`, x: pos.x + n * 7, y: pos.y - n * 7, r: cell * 0.36, shape: 'pawn', fill: COLORS[c], stroke: s.last && s.last[0] === p && s.last[1] === k ? '#000' : 'rgba(0,0,0,.55)', z: 5 + n });
    }));
    if (s.die && s.winner < 0) items.push({ k: 'die', x: mid.x - 30, y: mid.y - 30, v: s.die, size: 60, fill: '#fff', pip: COLORS[s.colors[s.turn]], z: 20, op: s.phase === 'roll' ? 0.45 : 1 });
    items.push(...players(L, Array.from({ length: s.np }, (_, p) => ({ name: ctx.names[p], active: s.winner < 0 && s.turn === p, extra: `${s.t[p].filter((x) => x === 56).length}/4 home`, col: COLORS[s.colors[p]] }))));
    if (!L.portrait && s.msg) items.push(note(L, 2, s.msg, { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
