import type { TurnGame, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { pitScene } from '../../kits/pits';

/** pits 0..6 belong to seat 0 (sown left→right along the bottom), 7..13 to seat 1 */
interface S { p: number[]; blocked: boolean[]; caught: number[]; turn: number; last: number[]; seeds: number; pasu: boolean; full: boolean; round: number; phase: 'play' | 'over'; seed: number; msg: string; quiet?: number }
/** a round in which nobody captures for this many turns ends, each player keeping the seeds on their side */
const QUIET = 120;
const P = 7;
const own = (i: number, seat: number) => (seat === 0 ? i < P : i >= P);
const sideSum = (s: S, seat: number) => s.p.slice(seat * P, seat * P + P).reduce((a, b) => a + b, 0);
const movesOf = (s: S) => Array.from({ length: P }, (_, k) => s.turn * P + k).filter((i) => s.p[i] > 0 && !s.blocked[i]);
const next = (s: S, i: number) => { let j = i; for (let k = 0; k < 14; k++) { j = (j + 1) % 14; if (!s.blocked[j]) return j; } return i; };

function endRound(s: S) {
  for (const p of [0, 1]) { s.caught[p] += sideSum(s, p); for (let k = 0; k < P; k++) s.p[p * P + k] = 0; }
  if (!s.full || s.round >= 6) { s.phase = 'over'; return; }
  // refill: six (or five) seeds per pit from each player's winnings; pits that cannot be filled are burned
  const per = s.seeds;
  if (s.caught[0] < per || s.caught[1] < per) { s.phase = 'over'; return; }
  for (const p of [0, 1]) {
    for (let k = 0; k < P; k++) {
      const i = p * P + k;
      if (s.caught[p] >= per) { s.p[i] = per; s.caught[p] -= per; s.blocked[i] = false; }
      else s.blocked[i] = true;
    }
  }
  s.round++;
  s.msg = `Round ${s.round}`;
}

function play(s0: S, i: number): S {
  const s: S = { ...s0, p: s0.p.slice(), caught: s0.caught.slice(), blocked: s0.blocked.slice(), last: [i], msg: '' };
  const me = s.turn;
  let hand = s.p[i]; s.p[i] = 0;
  let pos = i;
  for (let guard = 0; guard < 600; guard++) {
    while (hand > 0) {
      pos = next(s, pos);
      s.p[pos]++; hand--;
      s.last.push(pos);
      if (s.pasu && s.p[pos] === 4 && hand > 0) { s.caught[own(pos, 0) ? 0 : 1] += 4; s.p[pos] = 0; }
    }
    const n1 = next(s, pos);
    if (s.p[n1] > 0) { hand = s.p[n1]; s.p[n1] = 0; pos = n1; continue; }
    const n2 = next(s, n1);
    if (s.p[n2] > 0) { s.caught[me] += s.p[n2]; s.msg = `Captured ${s.p[n2]}`; s.p[n2] = 0; }
    break;
  }
  s.turn = 1 - me;
  s.quiet = s.caught[0] + s.caught[1] > s0.caught[0] + s0.caught[1] ? 0 : (s0.quiet ?? 0) + 1;
  if (!movesOf(s).length || s.quiet >= QUIET) { s.quiet = 0; endRound(s); }
  return s;
}

const AI: Searchable<S, number> = {
  moves: movesOf,
  play,
  turn: (s) => s.turn,
  terminal: (s) => { if (s.phase !== 'over') return null; const d = s.caught[s.turn] - s.caught[1 - s.turn]; return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0; },
  evaluate: (s) => (s.caught[s.turn] + sideSum(s, s.turn) * 0.3) - (s.caught[1 - s.turn] + sideSum(s, 1 - s.turn) * 0.3),
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Pallanguzhi
A sowing game from Tamil Nadu and Kerala, played on a board of fourteen pits.

## Play
- Pick up all the seeds in one of your pits and sow them one by one anticlockwise, starting with the next pit.
- When your last seed drops, pick up all the seeds from the **next** pit and keep sowing.
- If the next pit is empty, you **capture** the seeds in the pit after it, and your turn ends. Two empty pits in a row: your turn simply ends.
- **Pasu (option):** a pit that reaches four seeds while you are sowing is taken at once by the owner of that pit.
- When the player to move has no seeds, the round ends and each player keeps the seeds on their side. So does a round in which nobody captures anything for 120 turns.

## Full game (option)
Each round, players refill their pits from their winnings. Pits a player cannot fill are burned (✕) for that round. A player who cannot fill even one pit loses; after six rounds the player with more seeds wins.`,
  options: [
    { key: 'seeds', label: 'Seeds per pit', type: 'select', default: 6, choices: [{ value: 5, label: '5' }, { value: 6, label: '6' }] },
    { key: 'pasu', label: 'Pasu (four-seed captures)', type: 'toggle', default: true },
    { key: 'full', label: 'Play rounds (full game)', type: 'toggle', default: false },
  ],
  workerBot: true,
  engine: {
    setup: (o) => { const n = o.options.seeds || 6; return { p: Array(14).fill(n), blocked: Array(14).fill(false), caught: [0, 0], turn: 0, last: [], seeds: n, pasu: o.options.pasu !== false, full: !!o.options.full, round: 1, phase: 'play', seed: o.seed, msg: '' }; },
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn || s.phase === 'over' ? [] : movesOf(s).map((i) => ({ i, path: ['pit' + i] }))),
    apply: (s, a) => play(s, a.i),
    result: (s) => (s.phase === 'over' ? { winners: s.caught[0] > s.caught[1] ? [0] : s.caught[1] > s.caught[0] ? [1] : [], draw: s.caught[0] === s.caught[1], scores: s.caught, text: `${s.caught[0]} – ${s.caught[1]}` } : null),
    status: (s, seat) => (s.phase === 'over' ? '' : seat === s.turn ? (s.msg ? s.msg + ' — your turn' : 'Pick one of your pits') : s.msg),
    bot: (s, _seat, level: Level) => { const i = level === 1 ? search(AI, s, { depth: 1, ms: 100, noise: 6 }) : level === 2 ? search(AI, s, { depth: 4, ms: 600, noise: 1 }) : search(AI, s, { depth: 10, ms: 2000 }); return { i, path: ['pit' + i] }; },
  },
  sound: () => 'tick',
  scene: (s, ctx) => pitScene({ pits: s.p, per: P, caught: s.caught, turn: s.turn, over: s.phase === 'over', last: s.last, blocked: s.blocked, info: [s.full ? `Round ${s.round}` : 'Single round', s.msg] }, ctx),
};
export default game;
