import type { TurnGame, Level, Action } from '../../core/types';
import { search, value, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, PCOL, type Item } from '../../core/scene';

/** h: tower heights (4 = dome). w[p] = two worker squares (-1 while unplaced). */
interface S { h: number[]; w: number[][]; turn: number; phase: 'setup' | 'move' | 'build' | 'over'; moved: number; winner: number; last: number[]; seed: number }
interface T { from: number; to: number; build: number }

const NB: number[][] = Array.from({ length: 25 }, (_, i) => { const r = Math.floor(i / 5), c = i % 5, o: number[] = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < 5 && cc < 5) o.push(rr * 5 + cc); } return o; });
const occupied = (s: S, i: number) => s.w[0].includes(i) || s.w[1].includes(i);
const stepsFrom = (s: S, i: number) => NB[i].filter((j) => !occupied(s, j) && s.h[j] < 4 && s.h[j] - s.h[i] <= 1);
const buildsFrom = (s: S, i: number, vacated = -1) => NB[i].filter((j) => (!occupied(s, j) || j === vacated) && s.h[j] < 4);

function turns(s: S): T[] {
  const out: T[] = [], p = s.turn;
  for (const from of s.w[p]) for (const to of stepsFrom(s, from)) {
    if (s.h[to] === 3) { out.push({ from, to, build: -1 }); continue; }
    const t: S = { ...s, w: s.w.map((x) => x.map((y) => (y === from ? to : y))) };
    for (const b of buildsFrom(t, to)) out.push({ from, to, build: b });
  }
  return out;
}
function playTurn(s: S, m: T): S {
  const w = s.w.map((x) => x.map((y) => (y === m.from ? m.to : y))), h = s.h.slice();
  if (m.build >= 0) h[m.build]++;
  const won = s.h[m.to] === 3;
  return { ...s, w, h, turn: won ? s.turn : 1 - s.turn, winner: won ? s.turn : -1, phase: won ? 'over' : 'move', last: [m.from, m.to, m.build] };
}

const AI: Searchable<S, T> = {
  moves: turns,
  play: playTurn,
  turn: (s) => s.turn,
  terminal: (s) => (s.winner >= 0 ? (s.winner === s.turn ? WIN : -WIN) : turns(s).length ? null : -WIN),
  evaluate: (s) => {
    const val = (p: number) => {
      let v = 0;
      for (const i of s.w[p]) {
        v += s.h[i] * 40;
        for (const j of NB[i]) if (!occupied(s, j) && s.h[j] < 4 && s.h[j] - s.h[i] <= 1) v += s.h[j] * 6 + (s.h[j] === 3 && s.h[i] === 2 ? 60 : 0);
        const r = Math.floor(i / 5), c = i % 5; v += 6 - (Math.abs(r - 2) + Math.abs(c - 2)) * 2;
      }
      return v;
    };
    return val(s.turn) - val(1 - s.turn) * 1.1;
  },
  key: (s) => s.h.join('') + s.w.flat().join(',') + s.turn,
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move one of your workers **up onto the third level** of a tower.

## Setup
Each player places their two workers on empty squares.

## A turn
1. **Move** one of your workers to a neighbouring square (any of the eight directions). It may climb at most one level, step down any number, and may not enter domes or occupied squares.
2. **Build** one level on a square next to the worker you moved. A level-3 tower gets a **dome**, which no one can enter.

If you cannot move and build, you lose.`,
  workerBot: true,
  engine: {
    setup: (o) => ({ h: Array(25).fill(0), w: [[-1, -1], [-1, -1]], turn: 0, phase: 'setup', moved: -1, winner: -1, last: [], seed: o.seed }),
    toAct: (s) => (s.phase === 'over' || (s.phase === 'move' && !turns(s).length) ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn) return [];
      if (s.phase === 'setup') return [...Array(25).keys()].filter((i) => !occupied(s, i)).map((i) => ({ k: 'put', i, path: ['c' + i] }));
      if (s.phase === 'move') {
        const out: Action[] = [];
        for (const from of s.w[seat]) for (const to of stepsFrom(s, from)) {
          const t: S = { ...s, w: s.w.map((x) => x.map((y) => (y === from ? to : y))) };
          if (s.h[to] === 3 || buildsFrom(t, to).length) out.push({ k: 'move', from, to, path: ['c' + from, 'c' + to] });
        }
        return out;
      }
      if (s.phase === 'build') return buildsFrom(s, s.moved).map((i) => ({ k: 'build', i, path: ['c' + i] }));
      return [];
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, w: s0.w.map((x) => x.slice()), h: s0.h.slice() };
      if (a.k === 'put') {
        const k = s.w[seat].indexOf(-1); s.w[seat][k] = a.i; s.last = [a.i];
        if (s.w[seat].every((x) => x >= 0)) { s.turn = 1 - seat; if (s.w[s.turn].every((x) => x >= 0)) { s.phase = 'move'; s.turn = 0; } }
        return s;
      }
      if (a.k === 'move') {
        s.w[seat] = s.w[seat].map((y) => (y === a.from ? a.to : y)); s.last = [a.from, a.to];
        if (s.h[a.to] === 3) { s.phase = 'over'; s.winner = seat; return s; }
        s.phase = 'build'; s.moved = a.to;
        return s;
      }
      s.h[a.i]++; s.last = [...s.last, a.i]; s.phase = 'move'; s.turn = 1 - seat;
      return s;
    },
    result: (s) => (s.winner >= 0 ? { winners: [s.winner] } : s.phase === 'move' && !turns(s).length ? { winners: [1 - s.turn], text: 'No legal move' } : null),
    status: (s, seat) => (seat !== s.turn ? '' : s.phase === 'setup' ? 'Place a worker' : s.phase === 'move' ? 'Move a worker' : s.phase === 'build' ? 'Build next to the worker you moved' : ''),
    bot: (s, seat, level: Level) => {
      if (s.phase === 'setup') { const c = [12, 6, 8, 16, 18, 7, 11, 13, 17].filter((i) => !occupied(s, i)); return { k: 'put', i: c[0], path: ['c' + c[0]] }; }
      const opt = level === 1 ? { depth: 1, ms: 150, noise: 30 } : level === 2 ? { depth: 2, ms: 700, noise: 5 } : { depth: 4, ms: 2500 };
      if (s.phase === 'move') { const t = search(AI, s, opt); return { k: 'move', from: t.from, to: t.to, path: ['c' + t.from, 'c' + t.to] }; }
      // build: pick the best build for the worker that just moved
      const opts = buildsFrom(s, s.moved);
      let best = opts[0], bv = -Infinity;
      for (const b of opts) {
        const h = s.h.slice(); h[b]++;
        const t: S = { ...s, h, turn: 1 - seat, phase: 'move' };
        let v = level === 3 ? -value(AI, t, 2, 300) : -AI.evaluate(t);
        if (turns(t).some((m) => t.h[m.to] === 3)) v -= 50000; // never hand over a winning climb
        if (level === 1) v += Math.random() * 80; else if (level === 2) v += Math.random() * 4;
        if (v > bv) { bv = v; best = b; }
      }
      return { k: 'build', i: best, path: ['c' + best] };
    },
  },
  sound: (a) => (a.k === 'build' ? 'thud' : 'move'),
  scene: (s, ctx) => {
    const cell = 130, B = cell * 5 + 40;
    const L = layout(ctx, B, B);
    const ox = L.bx + 20, oy = L.by + 20;
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: B, h: B, r: 18, fill: '#5d8a46' }];
    for (let i = 0; i < 25; i++) {
      const x = ox + (i % 5) * cell, y = oy + Math.floor(i / 5) * cell;
      items.push({ k: 'rect', id: 'c' + i, x: x + 4, y: y + 4, w: cell - 8, h: cell - 8, r: 8, fill: s.last.includes(i) ? '#8bb26e' : '#79a35c', hl: 'dot', occ: occupied(s, i) || s.h[i] > 0 });
      const hgt = s.h[i];
      for (let k = 0; k < Math.min(hgt, 3); k++) { const pad = 12 + k * 14; items.push({ k: 'rect', x: x + pad, y: y + pad, w: cell - pad * 2, h: cell - pad * 2, r: 6, fill: ['#e9e4d8', '#d3ccbb', '#bdb5a2'][k], stroke: '#8f8672', sw: 2, z: 1 }); }
      if (hgt === 4) items.push({ k: 'circle', x: x + cell / 2, y: y + cell / 2, r: cell * 0.26, fill: '#1f6feb', stroke: '#0b3d91', sw: 3, z: 2 });
      if (hgt > 0 && hgt < 4) items.push({ k: 'text', x: x + 16, y: y + cell - 12, t: String(hgt), size: 16, fill: '#5a5345', z: 2 });
    }
    s.w.forEach((ws, p) => ws.forEach((i, k) => {
      if (i < 0) return;
      const x = ox + (i % 5) * cell + cell / 2, y = oy + Math.floor(i / 5) * cell + cell / 2;
      items.push({ k: 'piece', id: `wk${p}_${k}`, x, y, r: 26, shape: 'pawn', fill: PCOL[p], stroke: '#000', tgt: 'c' + i, top: true, z: 5 });
    }));
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: s.phase !== 'over' && s.turn === p, col: PCOL[p] }))));
    if (!L.portrait) items.push(note(L, 0, s.phase === 'build' ? 'Build' : s.phase === 'setup' ? 'Place workers' : 'Move', { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
