import type { TurnGame, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { pitScene } from '../../kits/pits';

/** pits 0..5 belong to seat 0 (sown left→right), 6..11 to seat 1. Kalah also has two stores. */
interface S { v: 'kalah' | 'oware'; p: number[]; store: number[]; turn: number; last: number[]; over: boolean; quiet: number; seed: number; moves: number }

const own = (i: number, seat: number) => (seat === 0 ? i < 6 : i >= 6);
const side = (s: S, seat: number) => s.p.slice(seat * 6, seat * 6 + 6).reduce((a, b) => a + b, 0);

function kalahMoves(s: S) { return [0, 1, 2, 3, 4, 5].map((k) => s.turn * 6 + k).filter((i) => s.p[i] > 0); }

function owareMoves(s: S) {
  const mine = [0, 1, 2, 3, 4, 5].map((k) => s.turn * 6 + k).filter((i) => s.p[i] > 0);
  if (side(s, 1 - s.turn) > 0) return mine;
  // the opponent is empty: you must give them seeds if you can
  const feeding = mine.filter((i) => s.p[i] > (s.turn === 0 ? 5 - i : 11 - i));
  return feeding;
}
const movesOf = (s: S) => (s.v === 'kalah' ? kalahMoves(s) : owareMoves(s));

function sowKalah(s0: S, i: number): S {
  const s: S = { ...s0, p: s0.p.slice(), store: s0.store.slice(), last: [i], moves: s0.moves + 1 };
  const me = s.turn;
  let n = s.p[i]; s.p[i] = 0;
  // positions 0..12 in my sowing ring: my 6 pits, my store, the opponent's 6 pits (their store skipped)
  let pos = i, inStore = false;
  while (n > 0) {
    if (!inStore && pos === me * 6 + 5) { inStore = true; s.store[me]++; n--; continue; }
    pos = inStore ? (me === 0 ? 6 : 0) : (pos + 1) % 12;
    inStore = false;
    s.p[pos]++; n--;
    s.last.push(pos);
  }
  if (inStore) { s.last.push(-1); /* extra turn */ }
  else {
    if (own(pos, me) && s.p[pos] === 1) {
      const opp = 11 - pos;
      if (s.p[opp] > 0) { s.store[me] += s.p[opp] + 1; s.p[opp] = 0; s.p[pos] = 0; }
    }
    s.turn = 1 - me;
  }
  if (side(s, 0) === 0 || side(s, 1) === 0) {
    for (const p of [0, 1]) { s.store[p] += side(s, p); for (let k = 0; k < 6; k++) s.p[p * 6 + k] = 0; }
    s.over = true;
  }
  return s;
}

function sowOware(s0: S, i: number): S {
  const s: S = { ...s0, p: s0.p.slice(), store: s0.store.slice(), last: [i], moves: s0.moves + 1, quiet: s0.quiet + 1 };
  const me = s.turn;
  let n = s.p[i]; s.p[i] = 0;
  let pos = i;
  while (n > 0) { pos = (pos + 1) % 12; if (pos === i) continue; s.p[pos]++; n--; s.last.push(pos); }
  // capture 2s and 3s backwards through the opponent's row
  if (!own(pos, me) && (s.p[pos] === 2 || s.p[pos] === 3)) {
    const t = s.p.slice();
    let got = 0, q = pos;
    while (!own(q, me) && (t[q] === 2 || t[q] === 3)) { got += t[q]; t[q] = 0; q = (q + 11) % 12; }
    // grand slam: capturing everything the opponent has is not allowed — the move stands without capture
    const oppLeft = t.slice((1 - me) * 6, (1 - me) * 6 + 6).reduce((a, b) => a + b, 0);
    if (oppLeft > 0) { s.p = t; s.store[me] += got; s.quiet = 0; }
  }
  s.turn = 1 - me;
  if (!owareMoves(s).length) {
    // the player to move cannot (or cannot feed): the player who just moved... each keeps the seeds on their side
    for (const p of [0, 1]) { s.store[p] += side(s, p); for (let k = 0; k < 6; k++) s.p[p * 6 + k] = 0; }
    s.over = true;
  } else if (s.store[0] > 24 || s.store[1] > 24 || s.quiet >= 100) {
    if (s.quiet >= 100) for (const p of [0, 1]) { s.store[p] += side(s, p); for (let k = 0; k < 6; k++) s.p[p * 6 + k] = 0; }
    s.over = true;
  }
  return s;
}
const play = (s: S, i: number) => (s.v === 'kalah' ? sowKalah(s, i) : sowOware(s, i));

const AI: Searchable<S, number> = {
  moves: movesOf,
  play,
  turn: (s) => s.turn,
  terminal: (s) => { if (!s.over) return null; const d = s.store[s.turn] - s.store[1 - s.turn]; return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0; },
  evaluate: (s) => (s.store[s.turn] - s.store[1 - s.turn]) * 10 + (s.v === 'kalah' ? side(s, s.turn) - side(s, 1 - s.turn) : 0),
  key: (s) => s.p.join(',') + '|' + s.store.join(',') + s.turn,
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Kalah
- Each player has six pits and a store on their right. Pick up all the seeds from one of your pits and sow them one by one anticlockwise, into your own store but not your opponent's.
- **Last seed in your store:** take another turn.
- **Last seed in an empty pit of yours:** capture it together with the seeds in the opposite pit.
- When one side is empty the game ends; each player adds the seeds left on their side. Most seeds wins.

## Oware (Abapa)
- No stores. Sow anticlockwise; a pit with 12 or more seeds skips the pit it came from.
- If your last seed makes **2 or 3** in an opponent's pit, capture them, and keep capturing backwards while those pits hold 2 or 3.
- You must leave your opponent something to play: if their side is empty you must sow into it. A move that would capture all their seeds captures nothing.
- First to **25** seeds wins. If no capture happens for 50 moves each, each player keeps the seeds on their side.`,
  options: [
    { key: 'variant', label: 'Rules', type: 'select', default: 'kalah', choices: [{ value: 'kalah', label: 'Kalah' }, { value: 'oware', label: 'Oware (Abapa)' }] },
    { key: 'seeds', label: 'Seeds per pit', type: 'select', default: 4, choices: [{ value: 3, label: '3' }, { value: 4, label: '4' }, { value: 5, label: '5' }, { value: 6, label: '6' }], when: (o) => o.variant !== 'oware' },
  ],
  workerBot: true,
  engine: {
    setup: (o) => { const v = o.options.variant === 'oware' ? 'oware' : 'kalah'; const n = v === 'oware' ? 4 : o.options.seeds || 4; return { v, p: Array(12).fill(n), store: [0, 0], turn: 0, last: [], over: false, quiet: 0, seed: o.seed, moves: 0 }; },
    toAct: (s) => (s.over ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn || s.over ? [] : movesOf(s).map((i) => ({ i, path: ['pit' + i] }))),
    apply: (s, a) => play(s, a.i),
    result: (s) => (s.over ? { winners: s.store[0] > s.store[1] ? [0] : s.store[1] > s.store[0] ? [1] : [], draw: s.store[0] === s.store[1], scores: s.store, text: `${s.store[0]} – ${s.store[1]}` } : null),
    status: (s, seat) => (s.over ? '' : seat === s.turn ? (s.last[s.last.length - 1] === -1 ? 'Last seed in your store — go again!' : 'Pick one of your pits') : ''),
    bot: (s, _seat, level: Level) => { const i = level === 1 ? search(AI, s, { depth: 2, ms: 150, noise: 25 }) : level === 2 ? search(AI, s, { depth: 6, ms: 600, noise: 3 }) : search(AI, s, { depth: 16, ms: 2000 }); return { i, path: ['pit' + i] }; },
  },
  sound: () => 'tick',
  scene: (s, ctx) => pitScene({
    pits: s.p, per: 6, stores: s.v === 'kalah' ? s.store : undefined, caught: s.store, turn: s.turn, over: s.over, last: s.last.filter((x) => x >= 0),
    info: [s.v === 'kalah' ? 'Kalah' : 'Oware — first to 25'],
  }, ctx),
};
export default game;
