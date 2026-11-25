import type { TurnGame, Level } from '../../core/types';
import { botFive, fiveScene, legalPoints, newFive, playFive, type FiveState } from '../../kits/fiveline';

const game: TurnGame<FiveState> = {
  kind: 'turn',
  rules: `## Goal
Win by making **five in a row** or by **capturing five pairs** of your opponent's stones.

## Play
- The first stone is always placed on the centre point.
- **Capture:** when you place a stone so that exactly two enemy stones sit between it and another of your stones in a line (X O O X), those two stones are removed.
- Placing a stone between two enemy stones yourself is safe — it is not captured.
- **Tournament rule (option):** the first player's second stone must be at least three points away from the centre.`,
  options: [
    { key: 'size', label: 'Board', type: 'select', default: 19, choices: [{ value: 13, label: '13 × 13' }, { value: 19, label: '19 × 19' }] },
    { key: 'tournament', label: 'Tournament opening rule', type: 'toggle', default: false },
  ],
  workerBot: true,
  engine: {
    setup: (o) => newFive({ n: o.options.size || 19, seed: o.seed, capture: true, capWin: 10, tournament: !!o.options.tournament }),
    toAct: (s) => (s.winner !== null || s.draw ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : legalPoints(s).map((i) => ({ i, path: ['p' + i] }))),
    apply: (s, a) => playFive(s, a.i),
    result: (s) => (s.winner !== null ? { winners: [s.winner], text: s.line ? 'Five in a row' : 'Five pairs captured' } : s.draw ? { winners: [], draw: true } : null),
    status: (s, seat) => (s.winner !== null || s.draw ? '' : seat === s.turn ? (s.lastCap.length ? 'Pair captured — your move' : 'Your move') : ''),
    bot: (s, _seat, level: Level) => { const i = botFive(s, level); return { i, path: ['p' + i] }; },
  },
  sound: (a) => 'place',
  seatLabels: () => ['Black', 'White'],
  scene: fiveScene,
};
export default game;
