import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

const N = 10;
const FLEET = [5, 4, 3, 3, 2];
const SHIP_NAMES = ['Carrier', 'Battleship', 'Cruiser', 'Submarine', 'Destroyer'];
interface Ship { cells: number[]; hits: number }
/** shots[p][i]: 0 unknown, 1 miss, 2 hit — what player p has fired at the other player's sea */
interface S { fleets: Ship[][]; shots: number[][]; ready: boolean[]; turn: number; phase: 'place' | 'fire' | 'over'; again: boolean; winner: number; last: number; msg: string; seed: number; rev: number }

function placeFleet(r: ReturnType<typeof rng>): Ship[] {
  for (;;) {
    const taken = new Set<number>(), ships: Ship[] = [];
    let ok = true;
    for (const len of FLEET) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const horiz = r.chance(0.5), rr = r.int(horiz ? N : N - len + 1), cc = r.int(horiz ? N - len + 1 : N);
        const cells = Array.from({ length: len }, (_, k) => (horiz ? rr * N + cc + k : (rr + k) * N + cc));
        // keep ships from touching each other
        const near = (i: number) => { const a = Math.floor(i / N), b = i % N; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const x = a + dr, y = b + dc; if (x >= 0 && y >= 0 && x < N && y < N && taken.has(x * N + y)) return true; } return false; };
        if (cells.some(near)) continue;
        cells.forEach((i) => taken.add(i));
        ships.push({ cells, hits: 0 });
        placed = true;
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
}
const shipAt = (fleet: Ship[], i: number) => fleet.findIndex((sh) => sh.cells.includes(i));
const sunk = (sh: Ship) => sh.hits >= sh.cells.length;

function fire(s0: S, p: number, i: number): S {
  const s: S = { ...s0, shots: s0.shots.map((x) => x.slice()), fleets: s0.fleets.map((f) => f.map((sh) => ({ ...sh }))) };
  const foe = 1 - p, k = shipAt(s.fleets[foe], i);
  s.last = i;
  if (k < 0) { s.shots[p][i] = 1; s.msg = 'Miss'; s.turn = foe; return s; }
  s.shots[p][i] = 2; s.fleets[foe][k].hits++;
  s.msg = sunk(s.fleets[foe][k]) ? `${SHIP_NAMES[k]} sunk!` : 'Hit!';
  if (s.fleets[foe].every(sunk)) { s.phase = 'over'; s.winner = p; return s; }
  if (!s.again) s.turn = foe;
  return s;
}

/** probability-density targeting: count how many ship placements cover each unknown cell */
function aim(s: S, p: number, level: Level): number {
  const shots = s.shots[p], foe = s.fleets[1 - p];
  const unknown = shots.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (level === 1) return R.pick(unknown);
  const hitsOpen = shots.map((v, i) => (v === 2 && !sunk(foe[shipAt(foe, i)]) ? i : -1)).filter((i) => i >= 0);
  const remaining = foe.filter((sh) => !sunk(sh)).map((sh) => sh.cells.length);
  const score = Array(N * N).fill(0);
  for (const len of remaining) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const horiz of [true, false]) {
    if (horiz ? c + len > N : r + len > N) continue;
    const cells = Array.from({ length: len }, (_, k) => (horiz ? r * N + c + k : (r + k) * N + c));
    if (cells.some((i) => shots[i] === 1 || (shots[i] === 2 && !hitsOpen.includes(i)))) continue;
    const covers = cells.filter((i) => hitsOpen.includes(i)).length;
    const w = hitsOpen.length ? (covers ? 1 + covers * 20 : level === 3 ? 0 : 0.2) : 1;
    for (const i of cells) if (!shots[i]) score[i] += w;
  }
  if (level === 2 && !hitsOpen.length) unknown.forEach((i) => { if ((Math.floor(i / N) + (i % N)) % 2) score[i] *= 0.5; });
  let best = unknown[0], bv = -1;
  for (const i of unknown) if (score[i] > bv || (score[i] === bv && R.chance(0.3))) { bv = score[i]; best = i; }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Sink all five of your opponent's ships before they sink yours.

## Setup
Your fleet — carrier (5), battleship (4), cruiser (3), submarine (3) and destroyer (2) — is placed at random, with no ships touching. Tap **Shuffle** until you like it, then **Ready**.

## Battle
- Take turns firing at a square of the enemy grid. You learn whether it is a hit or a miss, and when a ship is sunk.
- **Fire again after a hit (option):** keep shooting while you keep hitting.`,
  options: [{ key: 'again', label: 'Fire again after a hit', type: 'toggle', default: false }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { fleets: [], shots: [Array(100).fill(0), Array(100).fill(0)], ready: [false, false], turn: 0, phase: 'place', again: !!o.options.again, winner: -1, last: -1, msg: '', seed: o.seed, rev: 0 }; const r = rng(s); s.fleets = [placeFleet(r), placeFleet(r)]; return s; },
    toAct: (s) => (s.phase === 'place' ? [0, 1].filter((p) => !s.ready[p]) : s.phase === 'fire' ? [s.turn] : []),
    legal: (s, seat) => {
      if (s.phase === 'place') return s.ready[seat] ? [] : [{ k: 'shuffle', path: ['@shuffle'], label: 'Shuffle' }, { k: 'ready', path: ['@ready'], label: 'Ready' }];
      if (s.phase !== 'fire' || seat !== s.turn) return [];
      return s.shots[seat].map((v, i) => (v ? null : { k: 'fire', i, path: ['f' + i] })).filter(Boolean) as Action[];
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, ready: s0.ready.slice(), fleets: s0.fleets.slice() };
      if (a.k === 'shuffle') { s.rev++; const r = rng(s); s.fleets[seat] = placeFleet(r); return s; }
      if (a.k === 'ready') { s.ready[seat] = true; if (s.ready.every(Boolean)) s.phase = 'fire'; return s; }
      return fire(s, seat, a.i);
    },
    view: (s, seat) => (s.phase === 'over' ? s : { ...s, fleets: s.fleets.map((f, p) => (p === seat ? f : f.map((sh) => (sunk(sh) ? sh : { cells: [], hits: sh.hits })))) }),
    result: (s) => (s.phase === 'over' ? { winners: [s.winner] } : null),
    status: (s, seat) => (s.phase === 'place' ? (s.ready[seat] ? 'Waiting for your opponent' : 'Shuffle your fleet, then press Ready') : s.phase === 'fire' ? (seat === s.turn ? `${s.msg ? s.msg + ' — ' : ''}Fire!` : s.msg) : ''),
    bot: (s, seat, level: Level) => { if (s.phase === 'place') return { k: 'ready', path: ['@ready'], label: 'Ready' }; const i = aim(s, seat, level); return { k: 'fire', i, path: ['f' + i] }; },
  },
  sound: (a) => (a.k === 'fire' ? 'boom' : 'click'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), cell = ctx.portrait ? 50 : 46, G = cell * N;
    const W = ctx.portrait ? G + 80 : G * 2 + 160, H = ctx.portrait ? G * 2 + 200 : G + 140;
    const items: Item[] = [];
    const grid = (ox: number, oy: number, title: string, target: boolean) => {
      items.push({ k: 'text', x: ox + G / 2, y: oy - 18, t: title, size: 20, fill: C.fg, weight: 800 });
      items.push({ k: 'rect', x: ox - 4, y: oy - 4, w: G + 8, h: G + 8, r: 8, fill: '#0b3d5c' });
      for (let i = 0; i < 100; i++) {
        const x = ox + (i % N) * cell, y = oy + Math.floor(i / N) * cell;
        items.push({ k: 'rect', id: target ? 'f' + i : undefined, x: x + 1, y: y + 1, w: cell - 2, h: cell - 2, r: 4, fill: '#1b5e86', hl: 'soft' });
      }
    };
    const fx = 40, fy = 60, tx = ctx.portrait ? 40 : G + 120, ty = ctx.portrait ? G + 150 : 60;
    grid(fx, fy, 'Your fleet', false);
    grid(tx, ty, 'Enemy waters', true);
    // own ships
    v.fleets[me].forEach((sh) => {
      if (!sh.cells.length) return;
      const xs = sh.cells.map((i) => i % N), ys = sh.cells.map((i) => Math.floor(i / N));
      items.push({ k: 'rect', x: fx + Math.min(...xs) * cell + 5, y: fy + Math.min(...ys) * cell + 5, w: (Math.max(...xs) - Math.min(...xs) + 1) * cell - 10, h: (Math.max(...ys) - Math.min(...ys) + 1) * cell - 10, r: cell / 2.4, fill: sunk(sh) ? '#5a5f66' : '#a8b3bd', stroke: '#2b3138', sw: 2 });
    });
    const mark = (ox: number, oy: number, i: number, hit: boolean, recent: boolean) => {
      const x = ox + (i % N) * cell + cell / 2, y = oy + Math.floor(i / N) * cell + cell / 2;
      items.push(hit ? { k: 'circle', x, y, r: cell * 0.28, fill: '#e5534b', stroke: recent ? '#fff' : '#7a1a14', sw: 3, z: 3 } : { k: 'circle', x, y, r: cell * 0.12, fill: recent ? '#fff' : '#8fb9d6', z: 3 });
    };
    v.shots[1 - me].forEach((x, i) => { if (x) mark(fx, fy, i, x === 2, v.turn === me && v.last === i); });
    v.shots[me].forEach((x, i) => { if (x) mark(tx, ty, i, x === 2, v.turn !== me && v.last === i); });
    // sunk enemy ships outlined
    v.fleets[1 - me].forEach((sh) => {
      if (!sh.cells.length || !sunk(sh)) return;
      const xs = sh.cells.map((i) => i % N), ys = sh.cells.map((i) => Math.floor(i / N));
      items.push({ k: 'rect', x: tx + Math.min(...xs) * cell + 3, y: ty + Math.min(...ys) * cell + 3, w: (Math.max(...xs) - Math.min(...xs) + 1) * cell - 6, h: (Math.max(...ys) - Math.min(...ys) + 1) * cell - 6, r: cell / 2.4, stroke: '#f0883e', sw: 3, z: 4 });
    });
    const left = (p: number) => v.fleets[p].filter((sh) => !sunk(sh)).length;
    items.push({ k: 'text', x: fx, y: fy + G + 36, t: `${ctx.names[me]} · ${left(me)} ships afloat`, size: 17, fill: PCOL[0], anchor: 'start' });
    items.push({ k: 'text', x: tx, y: ty + G + 36, t: `${ctx.names[1 - me]} · ${left(1 - me)} ships afloat`, size: 17, fill: PCOL[1], anchor: 'start' });
    return { w: W, h: H, items };
  },
};
export default game;
