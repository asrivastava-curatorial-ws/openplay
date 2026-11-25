import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

/** pc[color][k]: -1 not entered (in the centre), 0..82 along the path, 83 home. Colours: 0 South, 1 East, 2 North, 3 West. */
interface S { np: number; pc: number[][]; turn: number; val: number; faces: number[]; grace: boolean; mode: 'cowrie' | 'chaupar'; phase: 'throw' | 'move' | 'none'; winner: number; msg: string; last: [number, number] | null; seed: number; throws: number }

const COL = ['#d73a2f', '#2f9a4a', '#e3b341', '#2b2b2b'];
const CNAME = ['Red', 'Green', 'Yellow', 'Black'];
// path of the South player on a 19×19 grid
const SOUTH: [number, number][] = [];
{
  const add = (r: number, c: number) => SOUTH.push([r, c]);
  for (let r = 11; r <= 17; r++) add(r, 9);
  add(18, 9);
  for (let r = 18; r >= 11; r--) add(r, 10);
  for (let c = 11; c <= 18; c++) add(10, c);
  add(9, 18);
  for (let c = 18; c >= 11; c--) add(8, c);
  for (let r = 7; r >= 0; r--) add(r, 10);
  add(0, 9);
  for (let r = 0; r <= 7; r++) add(r, 8);
  for (let c = 7; c >= 0; c--) add(8, c);
  add(9, 0);
  for (let c = 0; c <= 7; c++) add(10, c);
  for (let r = 11; r <= 18; r++) add(r, 8);
  add(18, 9);
  for (let r = 17; r >= 11; r--) add(r, 9);
}
const HOME = SOUTH.length; // 83
const rotate = ([r, c]: [number, number], k: number): [number, number] => { let a: [number, number] = [r, c]; for (let i = 0; i < k; i++) a = [18 - a[1], a[0]]; return a; };
const PATHS = [0, 1, 2, 3].map((k) => SOUTH.map((p) => rotate(p, k)));
const key = (p: [number, number]) => p[0] * 19 + p[1];
const CASTLE = new Set<number>();
for (let k = 0; k < 4; k++) for (const p of [[18, 9], [15, 8], [15, 10]] as [number, number][]) CASTLE.add(key(rotate(p, k)));

const team = (color: number) => color % 2;
const colorsOf = (s: S, seat: number) => {
  const own = s.np === 2 ? [seat, seat + 2] : [seat];
  if (s.np === 4 && s.pc[seat].every((x) => x === HOME)) own.push((seat + 2) % 4);
  return own;
};
const sq = (color: number, i: number) => key(PATHS[color][i]);

function moves(s: S): [number, number][] {
  if (s.phase !== 'move') return [];
  const out: [number, number][] = [];
  for (const c of colorsOf(s, s.turn)) s.pc[c].forEach((i, k) => {
    if (i === HOME) return;
    if (i === -1) { if (s.grace) out.push([c, k]); return; }
    out.push([c, k]); // overshooting the last square still takes the piece home
  });
  // only one "enter" option per colour is needed
  const seen = new Set<string>();
  return out.filter(([c, k]) => { if (s.pc[c][k] !== -1) return true; const t = 'e' + c; if (seen.has(t)) return false; seen.add(t); return true; });
}

function doThrow(s0: S): S {
  const s: S = { ...s0, pc: s0.pc.map((x) => x.slice()), throws: s0.throws + 1 };
  const r = rng(s);
  if (s.mode === 'cowrie') {
    let up = 0;
    for (let k = 0; k < 6; k++) if (r.chance(0.5)) up++;
    s.faces = [up];
    s.val = up === 0 ? 25 : up === 1 ? 10 : up;
    s.grace = s.val === 6 || s.val === 10 || s.val === 25;
  } else {
    const F = [1, 2, 5, 6];
    s.faces = [r.pick(F), r.pick(F), r.pick(F)];
    s.val = s.faces[0] + s.faces[1] + s.faces[2];
    s.grace = s.faces.includes(6) || s.faces.includes(1);
  }
  s.phase = 'move';
  s.msg = s.grace ? 'Grace throw — throw again after moving' : '';
  if (s.mode === 'chaupar') s.msg = s.faces[0] === s.faces[1] && s.faces[1] === s.faces[2] ? 'Triple — throw again after moving' : '';
  if (!moves(s).length) { s.phase = 'none'; s.msg = `Threw ${s.val} — no move`; }
  return s;
}

function apply(s0: S, c: number, k: number): S {
  const s: S = { ...s0, pc: s0.pc.map((x) => x.slice()) };
  const from = s.pc[c][k], to = from === -1 ? 0 : Math.min(HOME, from + s.val);
  s.pc[c][k] = to;
  s.last = [c, k];
  let again = s.mode === 'cowrie' ? s.grace : s.faces[0] === s.faces[1] && s.faces[1] === s.faces[2];
  if (to < HOME && to > 7) {
    const at = sq(c, to);
    if (!CASTLE.has(at)) for (let o = 0; o < 4; o++) {
      if (team(o) === team(c)) continue;
      s.pc[o].forEach((i, j) => { if (i >= 0 && i < HOME && sq(o, i) === at) { s.pc[o][j] = -1; again = true; s.msg = `${CNAME[c]} captured ${CNAME[o]}!`; } });
    }
  }
  const t = team(c);
  if ([0, 1, 2, 3].filter((o) => team(o) === t).every((o) => s.pc[o].every((x) => x === HOME))) { s.winner = t; return s; }
  s.phase = 'throw';
  if (!again) s.turn = (s.turn + 1) % s.np;
  return s;
}

function value(s: S, c: number, k: number) {
  const from = s.pc[c][k], to = from === -1 ? 0 : Math.min(HOME, from + s.val);
  let v = to - Math.max(0, from);
  if (from === -1) v += 30;
  if (to === HOME) v += 50;
  if (to < HOME && to > 7) {
    const at = sq(c, to);
    if (CASTLE.has(at)) v += 10;
    else for (let o = 0; o < 4; o++) if (team(o) !== team(c)) s.pc[o].forEach((i) => { if (i >= 0 && i < HOME && sq(o, i) === at) v += 40 + i; });
  }
  return v;
}

const act = (c: number, k: number): Action => ({ k: 'move', c, p: k, path: [`pp${c}_${k}`] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Pachisi
The royal race game of India, played on a cross-shaped board by two teams: **Red & Yellow** against **Green & Black**. With two players, each controls a whole team.

## Play
- Pieces start in the centre. Each one travels down the middle of its own arm, anticlockwise all the way round the board, and back up the middle to home.
- **Cowries (Pachisi):** throw six shells. 2–6 shells facing up move that many squares; one up moves **10**, none up moves **25**. A 6, 10 or 25 is a *grace* throw: it lets a piece enter the board and earns another throw.
- **Long dice (Chaupar):** throw three long dice marked 1, 2, 5 and 6 and move one piece the total. A 1 or a 6 on any die lets a piece enter; three matching dice earn another throw.
- Landing on an enemy piece sends it back to the centre and earns another throw. Pieces on the **castle** squares (marked ✕) are safe. Partners never capture each other.
- A throw that carries a piece past the end of its middle column takes it home. The first team with all eight pieces home wins.`,
  options: [{ key: 'mode', label: 'Throw with', type: 'select', default: 'cowrie', choices: [{ value: 'cowrie', label: 'Six cowrie shells (Pachisi)' }, { value: 'chaupar', label: 'Three long dice (Chaupar)' }] }],
  seatLabels: (_o, n) => (n === 2 ? ['Red & Yellow', 'Green & Black'] : CNAME),
  engine: {
    setup: (o) => ({ np: o.players === 4 ? 4 : 2, pc: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), turn: 0, val: 0, faces: [], grace: false, mode: o.options.mode === 'chaupar' ? 'chaupar' : 'cowrie', phase: 'throw', winner: -1, msg: '', last: null, seed: o.seed, throws: 0 }),
    toAct: (s) => (s.winner >= 0 || s.phase === 'none' ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn || s.winner >= 0 ? [] : s.phase === 'throw' ? [{ k: 'throw', path: ['@throw'], label: 'Throw' }] : moves(s).map(([c, k]) => act(c, k))),
    apply: (s, a) => (a.k === 'throw' ? doThrow(s) : apply(s, a.c, a.p)),
    advance: (s0) => ({ ...s0, phase: 'throw', turn: (s0.turn + 1) % s0.np }),
    pause: () => 1100,
    result: (s) => (s.winner >= 0 ? { winners: s.np === 2 ? [s.winner] : [s.winner, s.winner + 2] } : null),
    status: (s, seat) => (s.winner >= 0 ? '' : seat === s.turn ? (s.phase === 'throw' ? 'Throw' : `Move a piece ${s.val}`) : s.msg),
    bot: (s, _seat, level: Level) => {
      if (s.phase === 'throw') return { k: 'throw', path: ['@throw'], label: 'Throw' };
      const ms = moves(s);
      const [c, k] = level === 1 ? R.pick(ms) : ms.reduce((a, b) => (value(s, b[0], b[1]) > value(s, a[0], a[1]) ? b : a));
      return act(c, k);
    },
  },
  sound: (a) => (a.k === 'throw' ? 'dice' : 'move'),
  scene: (s, ctx) => {
    const cell = 40, B = cell * 19;
    const L = layout(ctx, B + 20, B + 20);
    const ox = L.bx + 10, oy = L.by + 10;
    const items: Item[] = [];
    const onBoard = (r: number, c: number) => (r >= 8 && r <= 10) || (c >= 8 && c <= 10);
    for (let r = 0; r < 19; r++) for (let c = 0; c < 19; c++) {
      if (!onBoard(r, c) || (r >= 8 && r <= 10 && c >= 8 && c <= 10)) continue;
      const castle = CASTLE.has(r * 19 + c);
      const arm = r > 10 ? 0 : c > 10 ? 1 : r < 8 ? 2 : 3;
      const middle = arm % 2 === 0 ? c === 9 : r === 9;
      items.push({ k: 'rect', x: ox + c * cell, y: oy + r * cell, w: cell, h: cell, fill: middle ? COL[arm] + '44' : '#f1dfb8', stroke: '#8a5a33', sw: 1.2 });
      if (castle) { const x = ox + c * cell, y = oy + r * cell; items.push({ k: 'line', x: x + 6, y: y + 6, x2: x + cell - 6, y2: y + cell - 6, stroke: '#8a5a33', sw: 2.5 }, { k: 'line', x: x + cell - 6, y: y + 6, x2: x + 6, y2: y + cell - 6, stroke: '#8a5a33', sw: 2.5 }); }
    }
    items.push({ k: 'rect', x: ox + 8 * cell, y: oy + 8 * cell, w: 3 * cell, h: 3 * cell, fill: '#c98f4f', stroke: '#8a5a33', sw: 2 });
    items.push({ k: 'text', x: ox + 9.5 * cell, y: oy + 9.5 * cell + 8, t: 'Home', size: 18, fill: '#3b2412' });
    const stack = new Map<number, number>();
    s.pc.forEach((ps, c) => ps.forEach((i, k) => {
      let x: number, y: number;
      if (i === -1 || i === HOME) {
        const [dr, dc] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c];
        x = ox + 9.5 * cell + dc * cell * 0.95 + ((k & 1) - 0.5) * 16; y = oy + 9.5 * cell + dr * cell * 0.95 + ((k >> 1) - 0.5) * 16;
        if (i === HOME) { x += dc ? 0 : 26; y += dr ? 0 : 26; }
      } else {
        const [r, cc] = PATHS[c][i], kk = r * 19 + cc, n = stack.get(kk) || 0;
        stack.set(kk, n + 1);
        x = ox + cc * cell + cell / 2 + (n % 2) * 8 - 4; y = oy + r * cell + cell / 2 - Math.floor(n / 2) * 8 + 4;
      }
      items.push({ k: 'piece', id: `pp${c}_${k}`, x, y, r: i === -1 || i === HOME ? 9 : 14, shape: 'pawn', fill: COL[c], stroke: s.last && s.last[0] === c && s.last[1] === k ? '#fff' : '#000', z: 5, op: i === HOME ? 0.55 : 1 });
    }));
    if (s.faces.length) {
      const bx = L.portrait ? ox + 20 : L.px + 10, by = L.portrait ? oy + B + 30 : L.py + 330;
      if (s.mode === 'cowrie') for (let k = 0; k < 6; k++) {
        const up = k < s.faces[0];
        items.push({ k: 'path', x: bx + 16 + k * 36, y: by, d: 'M0 -14C12 -14 14 14 0 14C-14 14 -12 -14 0 -14Z', fill: up ? '#f7f1e3' : '#d8c3a0', stroke: '#7a5a3a', sw: 2 });
        if (up) items.push({ k: 'path', x: bx + 16 + k * 36, y: by, d: 'M0 -9V9', stroke: '#7a5a3a', sw: 2.5 });
      } else s.faces.forEach((f, k) => { items.push({ k: 'rect', x: bx + k * 46, y: by - 16, w: 40, h: 32, r: 6, fill: '#f7f1e3', stroke: '#7a5a3a', sw: 2 }); items.push({ k: 'text', x: bx + k * 46 + 20, y: by + 8, t: String(f), size: 20, fill: '#3b2412' }); });
      items.push({ k: 'text', x: bx + 230, y: by + 8, t: `= ${s.val}`, size: 24, fill: C.fg, anchor: 'start' });
    }
    const teamName = (seat: number) => (s.np === 2 ? (seat ? 'Green & Black' : 'Red & Yellow') : CNAME[seat]);
    items.push(...players(L, Array.from({ length: s.np }, (_, p) => ({ name: ctx.names[p], active: s.winner < 0 && s.turn === p, extra: teamName(p), col: COL[p] }))));
    if (!L.portrait && s.msg) items.push(note(L, 4, s.msg, { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
