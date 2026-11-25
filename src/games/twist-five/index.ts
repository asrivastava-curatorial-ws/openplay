import type { TurnGame, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, PCOL, type Item } from '../../core/scene';

interface S { b: number[]; turn: number; moves: number; last: number; lastRot: string; winners: number[] | null; seed: number }
interface M { i: number; q: number; d: 1 | -1 }

const N = 6;
const W5: number[][] = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const w: number[] = [];
  for (let k = 0; k < 5; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || cc < 0 || rr >= N || cc >= N) break; w.push(rr * N + cc); }
  if (w.length === 5) W5.push(w);
}

function rotate(b: number[], q: number, d: 1 | -1) {
  const out = b.slice();
  const r0 = q < 2 ? 0 : 3, c0 = q % 2 ? 3 : 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    // clockwise: (r,c) -> (c, 2-r)
    const [nr, nc] = d === 1 ? [c, 2 - r] : [2 - c, r];
    out[(r0 + nr) * N + c0 + nc] = b[(r0 + r) * N + c0 + c];
  }
  return out;
}
const fives = (b: number[], v: number) => W5.some((w) => w.every((i) => b[i] === v));

function play(s: S, m: M): S {
  let b = s.b.slice();
  b[m.i] = s.turn + 1;
  b = rotate(b, m.q, m.d);
  const a = fives(b, 1), c = fives(b, 2);
  const winners = a && c ? [] : a ? [0] : c ? [1] : b.every((x) => x) ? [] : null;
  return { ...s, b, turn: 1 - s.turn, moves: s.moves + 1, last: m.i, lastRot: `${m.q}${m.d}`, winners };
}

function allMoves(s: S): M[] {
  const out: M[] = [], seen = new Set<string>();
  for (let i = 0; i < 36; i++) {
    if (s.b[i]) continue;
    for (let q = 0; q < 4; q++) for (const d of [1, -1] as const) {
      const t = s.b.slice(); t[i] = s.turn + 1;
      const k = rotate(t, q, d).join('');
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ i, q, d });
    }
  }
  return out;
}

const WT = [0, 1, 6, 40, 400, 0];
const AI: Searchable<S, M> = {
  moves: allMoves,
  play,
  turn: (s) => s.turn,
  terminal: (s) => (s.winners === null ? null : s.winners.length === 0 ? 0 : s.winners[0] === s.turn ? WIN : -WIN),
  evaluate: (s) => {
    const me = s.turn + 1, op = 3 - me;
    let v = 0;
    for (const w of W5) {
      let a = 0, b = 0;
      for (const i of w) { if (s.b[i] === me) a++; else if (s.b[i] === op) b++; }
      if (a && !b) v += WT[a];
      else if (b && !a) v -= WT[b] * 1.2;
    }
    // centres of quadrants are strong
    for (const i of [7, 10, 25, 28]) v += s.b[i] === me ? 3 : s.b[i] === op ? -3 : 0;
    return v;
  },
  key: (s) => s.b.join('') + s.turn,
};

const QUAD = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const act = (m: M) => ({ i: m.i, q: m.q, d: m.d, path: ['c' + m.i, `r${m.q}${m.d === 1 ? 'cw' : 'ccw'}`] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Get five marbles of your colour in a row — across, down or diagonally.

## Each turn
1. Place a marble on any empty hole.
2. Then **twist** one of the four 3×3 blocks a quarter turn, clockwise or anticlockwise (tap one of the arrows).

A five that appears after the twist counts. If the twist makes fives for both players at once, or the board fills up, the game is a draw.`,
  workerBot: true,
  engine: {
    setup: (o) => ({ b: Array(36).fill(0), turn: 0, moves: 0, last: -1, lastRot: '', winners: null, seed: o.seed }),
    toAct: (s) => (s.winners ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || s.winners) return [];
      const out = [];
      for (let i = 0; i < 36; i++) if (!s.b[i]) for (let q = 0; q < 4; q++) for (const d of [1, -1] as const) out.push(act({ i, q, d }));
      return out;
    },
    apply: (s, a) => play(s, { i: a.i, q: a.q, d: a.d }),
    result: (s) => (s.winners ? { winners: s.winners, draw: !s.winners.length } : null),
    status: (s, seat) => (s.winners ? '' : seat === s.turn ? 'Place a marble, then twist a block' : ''),
    bot: (s, _seat, level: Level) => act(level === 1 ? search(AI, s, { depth: 1, ms: 150, noise: 20 }) : level === 2 ? search(AI, s, { depth: 2, ms: 700, noise: 2 }) : search(AI, s, { depth: 3, ms: 2500 })),
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const cell = 92, gapQ = 14, pad = 60;
    const bw = cell * 6 + gapQ + pad * 2;
    const L = layout(ctx, bw, bw);
    const ox = L.bx + pad, oy = L.by + pad;
    const items: Item[] = [];
    const pos = (i: number) => { const r = Math.floor(i / 6), c = i % 6; return { x: ox + c * cell + (c >= 3 ? gapQ : 0) + cell / 2, y: oy + r * cell + (r >= 3 ? gapQ : 0) + cell / 2 }; };
    for (let q = 0; q < 4; q++) {
      const x = ox + (q % 2 ? 3 * cell + gapQ : 0), y = oy + (q < 2 ? 0 : 3 * cell + gapQ);
      items.push({ k: 'rect', x, y, w: cell * 3, h: cell * 3, r: 18, fill: s.lastRot && +s.lastRot[0] === q ? '#a3302a' : '#8e2a25', stroke: '#5c1714', sw: 3 });
    }
    for (let i = 0; i < 36; i++) {
      const p = pos(i);
      items.push({ k: 'circle', id: 'c' + i, x: p.x, y: p.y, r: cell * 0.34, fill: '#5c1714', hl: s.b[i] ? 'none' : 'soft' });
      if (s.b[i]) items.push({ k: 'piece', id: 'm' + i, x: p.x, y: p.y, r: cell * 0.33, shape: 'disc', fill: s.b[i] === 1 ? '#1d1d1f' : '#f4f4f0', stroke: '#000', tgt: 'c' + i, hl: 'none', z: 3 });
    }
    // rotation arrows at the outer corners of each block
    const arrow = (cw: boolean) => (cw ? '↻' : '↺');
    for (let q = 0; q < 4; q++) {
      const left = q % 2 === 0, top = q < 2;
      const bx = left ? ox - pad / 2 : ox + 6 * cell + gapQ + pad / 2;
      const by = top ? oy - pad / 2 : oy + 6 * cell + gapQ + pad / 2;
      const along = [{ x: bx, y: top ? oy + cell : oy + 5 * cell + gapQ }, { x: left ? ox + cell : ox + 5 * cell + gapQ, y: by }];
      // which of the two arrows is clockwise depends on the corner
      const cwFirst = (left && !top) || (!left && top);
      along.forEach((p, k) => {
        const cw = k === 0 ? cwFirst : !cwFirst;
        const id = `r${q}${cw ? 'cw' : 'ccw'}`;
        items.push({ k: 'circle', id, x: p.x, y: p.y, r: 22, fill: C.panel, stroke: C.line, sw: 2, hl: 'soft' });
        items.push({ k: 'text', x: p.x, y: p.y + 9, t: arrow(cw), size: 28, fill: C.fg, tgt: id, font: 'sym' });
      });
    }
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !s.winners && s.turn === p, col: PCOL[p ? 3 : 0], swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: p ? '#f4f4f0' : '#1d1d1f', stroke: '#888', sw: 2, z: 52 } as Item }))));
    if (!L.portrait && s.lastRot) items.push(note(L, 0, `Last twist: ${QUAD[+s.lastRot[0]]} ${s.lastRot.slice(1) === '1' ? '↻' : '↺'}`));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
