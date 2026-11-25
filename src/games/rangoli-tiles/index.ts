import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

interface Board { lines: { c: number; n: number }[]; wall: boolean[][]; floor: number[]; score: number }
/** floor entries: colour 0..4, or 5 for the first-player token */
interface S { np: number; bag: number[]; lid: number[]; fac: number[][]; center: number[]; token: boolean; boards: Board[]; turn: number; first: number; phase: 'pick' | 'over'; round: number; seed: number; msg: string }

const COLS = ['#1f6feb', '#e3b341', '#e5534b', '#24292f', '#3fb950'];
const MOTIF = ['✿', '◆', '✦', '❖', '❀'];
const PEN = [1, 1, 2, 2, 2, 3, 3];
const wallCol = (row: number, c: number) => (c + row) % 5; // column where colour c sits in a row

function refill(s: S) {
  const r = rng(s);
  s.fac = Array.from({ length: s.np * 2 + 1 }, () => {
    const f: number[] = [];
    for (let k = 0; k < 4; k++) { if (!s.bag.length) { s.bag = r.shuffle(s.lid); s.lid = []; } if (s.bag.length) f.push(s.bag.pop()!); }
    return f;
  });
  s.center = []; s.token = true;
}

function canLine(b: Board, row: number, c: number) {
  const l = b.lines[row];
  return (l.n === 0 || l.c === c) && l.n < row + 1 && !b.wall[row][wallCol(row, c)];
}

function placeScore(wall: boolean[][], row: number, col: number) {
  let h = 1, v = 1;
  for (let x = col - 1; x >= 0 && wall[row][x]; x--) h++;
  for (let x = col + 1; x < 5 && wall[row][x]; x++) h++;
  for (let y = row - 1; y >= 0 && wall[y][col]; y--) v++;
  for (let y = row + 1; y < 5 && wall[y][col]; y++) v++;
  return h > 1 && v > 1 ? h + v : h > 1 ? h : v > 1 ? v : 1;
}
const penalty = (n: number) => PEN.slice(0, Math.min(7, n)).reduce((a, b) => a + b, 0);

function endRound(s: S) {
  for (const b of s.boards) {
    b.lines.forEach((l, row) => {
      if (l.n === row + 1) {
        const col = wallCol(row, l.c);
        b.wall[row][col] = true;
        b.score += placeScore(b.wall, row, col);
        for (let k = 0; k < row; k++) s.lid.push(l.c);
        b.lines[row] = { c: -1, n: 0 };
      }
    });
    b.score = Math.max(0, b.score - penalty(b.floor.length));
    b.floor.forEach((x) => { if (x < 5) s.lid.push(x); });
    b.floor = [];
  }
  if (s.boards.some((b) => b.wall.some((row) => row.every(Boolean)))) {
    for (const b of s.boards) {
      b.score += b.wall.filter((row) => row.every(Boolean)).length * 2;
      for (let c = 0; c < 5; c++) if (b.wall.every((row) => row[c])) b.score += 7;
      for (let c = 0; c < 5; c++) if (b.wall.every((row, r) => row[wallCol(r, c)])) b.score += 10;
    }
    s.phase = 'over';
    return;
  }
  s.round++;
  refill(s);
  s.turn = s.first;
}

function moves(s: S): Action[] {
  const out: Action[] = [], b = s.boards[s.turn];
  const sources: [string, number[]][] = [...s.fac.map((f, k) => ['f' + k, f] as [string, number[]]), ['c', s.center]];
  for (const [id, tiles] of sources) {
    for (const c of [...new Set(tiles)]) {
      for (let row = 0; row < 5; row++) if (canLine(b, row, c)) out.push({ k: 'take', src: id, c, row, path: [`s${id}_${c}`, 'line' + row] });
      out.push({ k: 'take', src: id, c, row: 5, path: [`s${id}_${c}`, 'floor'] });
    }
  }
  return out;
}

function take(s0: S, a: Action): S {
  const s: S = { ...s0, fac: s0.fac.map((f) => f.slice()), center: s0.center.slice(), boards: s0.boards.map((b) => ({ ...b, lines: b.lines.map((l) => ({ ...l })), wall: b.wall.map((r) => r.slice()), floor: b.floor.slice() })), bag: s0.bag.slice(), lid: s0.lid.slice() };
  const b = s.boards[s.turn];
  let got: number[];
  if (a.src === 'c') {
    got = s.center.filter((x) => x === a.c); s.center = s.center.filter((x) => x !== a.c);
    if (s.token) { s.token = false; b.floor.push(5); s.first = s.turn; }
  } else {
    const f = s.fac[+a.src.slice(1)];
    got = f.filter((x) => x === a.c); s.center.push(...f.filter((x) => x !== a.c)); s.fac[+a.src.slice(1)] = [];
  }
  let n = got.length;
  if (a.row < 5) { const l = b.lines[a.row], room = a.row + 1 - l.n, put = Math.min(room, n); l.c = a.c; l.n += put; n -= put; }
  for (let k = 0; k < n; k++) { if (b.floor.length < 7) b.floor.push(a.c); else s.lid.push(a.c); }
  s.msg = '';
  if (s.fac.every((f) => !f.length) && !s.center.length) endRound(s);
  else s.turn = (s.turn + 1) % s.np;
  return s;
}

function judge(s: S, a: Action): number {
  const b = s.boards[s.turn];
  const tiles = a.src === 'c' ? s.center.filter((x) => x === a.c) : s.fac[+a.src.slice(1)].filter((x) => x === a.c);
  let n = tiles.length, v = 0;
  if (a.src === 'c' && s.token) v -= 1.5;
  if (a.row < 5) {
    const l = b.lines[a.row], room = a.row + 1 - l.n, put = Math.min(room, n);
    n -= put;
    if (put === room) v += placeScore(b.wall, a.row, wallCol(a.row, a.c)) + 1.5;
    else v += put * 0.6 - (room - put) * 0.15;
    v += (4 - a.row) * 0.1;
  }
  v -= penalty(b.floor.length + n) - penalty(b.floor.length);
  return v;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Decorate your wall with rangoli tiles and score the most points.

## Taking tiles
On your turn take **all tiles of one colour** from one plate (the rest slide to the centre) or from the centre. The first player to take from the centre also takes the **first-player token**, which counts as a floor tile.

Put the tiles in one of your five pattern lines (row 1 holds one tile, row 5 holds five). A line holds one colour, and not a colour already on that row of your wall. Tiles that do not fit fall to the **floor** and cost points.

## End of a round
When every plate and the centre are empty, each full pattern line moves one tile to its place on the wall and scores: 1 point, or one per tile in the row and column it joins. Floor tiles cost 1, 1, 2, 2, 2, 3, 3.

## End of the game
The game ends after a round in which someone completes a horizontal row of the wall. Bonuses: +2 per full row, +7 per full column, +10 for all five tiles of a colour.

Tap a tile on a plate or in the centre, then tap a pattern line (or the floor).`,
  engine: {
    setup: (o) => {
      const s: S = { np: o.players, bag: [], lid: [], fac: [], center: [], token: true, boards: [], turn: 0, first: 0, phase: 'pick', round: 1, seed: o.seed, msg: '' };
      const r = rng(s);
      s.bag = r.shuffle(Array.from({ length: 100 }, (_, i) => i % 5));
      s.boards = Array.from({ length: o.players }, () => ({ lines: Array.from({ length: 5 }, () => ({ c: -1, n: 0 })), wall: Array.from({ length: 5 }, () => Array(5).fill(false)), floor: [], score: 0 }));
      refill(s);
      return s;
    },
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal: (s, seat) => (s.phase === 'over' || seat !== s.turn ? [] : moves(s)),
    apply: take,
    result: (s) => { if (s.phase !== 'over') return null; const sc = s.boards.map((b) => b.score), best = Math.max(...sc); return { winners: sc.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: sc }; },
    status: (s, seat) => (s.phase === 'over' || seat !== s.turn ? '' : 'Take tiles from a plate or the centre, then choose a line'),
    bot: (s, _seat, level: Level) => {
      const L = moves(s);
      if (level === 1) return R.pick(L.filter((a) => a.row < 5).length ? L.filter((a) => a.row < 5) : L);
      return L.map((a) => ({ a, v: judge(s, a) + (level === 2 ? R.f() * 0.8 : 0) })).sort((x, y) => y.v - x.v)[0].a;
    },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const me = Math.max(0, ctx.seat), W = 1240, H = ctx.portrait ? 1500 : 900;
    const items: Item[] = [];
    const tile = (x: number, y: number, c: number, sz: number, id?: string, op = 1) => {
      items.push({ k: 'rect', x, y, w: sz, h: sz, r: sz * 0.18, fill: c === 5 ? '#f6f1e3' : COLS[c], stroke: '#0006', sw: 1.5, tgt: id, top: !!id, op, hl: id ? undefined : 'none' });
      items.push({ k: 'text', x: x + sz / 2, y: y + sz * 0.68, t: c === 5 ? '1' : MOTIF[c], size: sz * 0.5, fill: c === 5 ? '#24292f' : c === 3 ? '#e6edf3' : '#fff', font: c === 5 ? 'mono' : 'sym', op, tgt: id });
    };
    // plates in an arc and the centre
    const nf = s.fac.length, R0 = ctx.portrait ? 250 : 220, fcx = ctx.portrait ? W / 2 : 330, fcy = ctx.portrait ? 300 : 300;
    s.fac.forEach((f, k) => {
      const a = -Math.PI / 2 + (k / nf) * Math.PI * 2, x = fcx + Math.cos(a) * R0, y = fcy + Math.sin(a) * R0 * 0.9;
      items.push({ k: 'circle', x, y, r: 62, fill: '#e9dcc3', stroke: '#b59d73', sw: 3 });
      f.forEach((c, j) => tile(x - 46 + (j % 2) * 48, y - 46 + Math.floor(j / 2) * 48, c, 44, `sf${k}_${c}`));
    });
    items.push({ k: 'circle', x: fcx, y: fcy, r: 110, fill: '#2a2f37', stroke: C.line, sw: 2 });
    const cen = [...(s.token ? [5] : []), ...s.center.slice().sort()];
    cen.forEach((c, j) => tile(fcx - 100 + (j % 5) * 40, fcy - 60 + Math.floor(j / 5) * 40, c, 36, c === 5 ? undefined : `sc_${c}`));
    // boards
    const boardAt = (p: number) => {
      if (p === me) return { x: ctx.portrait ? 120 : 680, y: ctx.portrait ? 620 : 40, sz: 52 };
      const others = [...Array(s.np).keys()].filter((q) => q !== me), k = others.indexOf(p);
      return ctx.portrait ? { x: 30 + k * 400, y: 1110, sz: 30 } : { x: 680 + k * 190, y: 520, sz: 26 };
    };
    s.boards.forEach((b, p) => {
      const { x, y, sz } = boardAt(p), big = p === me;
      items.push({ k: 'rect', x: x - 12, y: y - 12, w: sz * 11 + 24, h: sz * 7 + 40, r: 12, fill: '#161b22', stroke: p === s.turn && s.phase !== 'over' ? PCOL[p] : C.line, sw: p === s.turn ? 3 : 1 });
      items.push({ k: 'text', x: x, y: y + sz * 7 + 18, t: `${ctx.names[p]} · ${b.score}`, size: big ? 18 : 13, fill: PCOL[p], anchor: 'start', weight: 800 });
      b.lines.forEach((l, row) => {
        if (big) items.push({ k: 'rect', id: 'line' + row, x: x + (4 - row) * (sz + 2) - 4, y: y + row * (sz + 2) - 3, w: (row + 1) * (sz + 2) + 6, h: sz + 6, r: 6, fill: 'transparent', hl: 'soft' });
        for (let k = 0; k <= row; k++) {
          const tx = x + (4 - k) * (sz + 2), ty = y + row * (sz + 2);
          if (k < l.n) tile(tx, ty, l.c, sz);
          else items.push({ k: 'rect', x: tx, y: ty, w: sz, h: sz, r: sz * 0.18, fill: '#0d1117', stroke: '#30363d', sw: 1 });
        }
        for (let col = 0; col < 5; col++) {
          const c = (col - row + 5) % 5, wx = x + sz * 5.6 + col * (sz + 2), wy = y + row * (sz + 2);
          if (b.wall[row][col]) tile(wx, wy, c, sz);
          else { items.push({ k: 'rect', x: wx, y: wy, w: sz, h: sz, r: sz * 0.18, fill: COLS[c], op: 0.18 }); items.push({ k: 'text', x: wx + sz / 2, y: wy + sz * 0.68, t: MOTIF[c], size: sz * 0.45, fill: '#fff', font: 'sym', op: 0.35 }); }
        }
      });
      if (big) items.push({ k: 'rect', id: 'floor', x: x - 4, y: y + sz * 5.6 - 4, w: 7 * (sz + 2) + 8, h: sz + 8, r: 6, fill: 'transparent', hl: 'soft' });
      for (let k = 0; k < 7; k++) {
        const fx = x + k * (sz + 2), fy = y + sz * 5.6;
        if (k < b.floor.length) tile(fx, fy, b.floor[k], sz);
        else items.push({ k: 'rect', x: fx, y: fy, w: sz, h: sz, r: sz * 0.18, fill: '#0d1117', stroke: '#5a1e1e', sw: 1 });
        if (big) items.push({ k: 'text', x: fx + sz / 2, y: fy + sz + 16, t: '−' + PEN[k], size: 13, fill: C.red });
      }
    });
    items.push({ k: 'text', x: fcx, y: ctx.portrait ? 590 : 590, t: `Round ${s.round}`, size: 18, fill: C.muted });
    return { w: W, h: H, items };
  },
};
export default game;
