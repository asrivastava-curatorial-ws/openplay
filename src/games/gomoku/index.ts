import type { TurnGame, Level } from '../../core/types';
import { botFive, fiveScene, legalPoints, newFive, playFive, type FiveState } from '../../kits/fiveline';

const game: TurnGame<FiveState> = {
  kind: 'turn',
  rules: `## Goal
Be the first to get five stones in an unbroken row — across, down or diagonally.

## Play
- Black plays first; players take turns placing one stone on any empty point.
- **Freestyle:** a row of five or more wins. **Standard:** exactly five — a row of six or more does not count.
- If the board fills up, the game is a draw.`,
  options: [
    { key: 'size', label: 'Board', type: 'select', default: 15, choices: [{ value: 15, label: '15 × 15' }, { value: 19, label: '19 × 19' }] },
    { key: 'rule', label: 'Rule', type: 'select', default: 'free', choices: [{ value: 'free', label: 'Freestyle (five or more)' }, { value: 'exact', label: 'Standard (exactly five)' }] },
  ],
  workerBot: true,
  engine: {
    setup: (o) => newFive({ n: o.options.size || 15, seed: o.seed, rule: o.options.rule }),
    toAct: (s) => (s.winner !== null || s.draw ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : legalPoints(s).map((i) => ({ i, path: ['p' + i] }))),
    apply: (s, a) => playFive(s, a.i),
    result: (s) => (s.winner !== null ? { winners: [s.winner], text: 'Five in a row' } : s.draw ? { winners: [], draw: true } : null),
    status: (s, seat) => (s.winner !== null || s.draw ? '' : seat === s.turn ? 'Your move' : ''),
    bot: (s, _seat, level: Level) => { const i = botFive(s, level); return { i, path: ['p' + i] }; },
  },
  sound: () => 'place',
  seatLabels: () => ['Black', 'White'],
  scene: fiveScene,
};
export default game;
