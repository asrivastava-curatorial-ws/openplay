import { makeMorris } from '../../kits/morris';

export default makeMorris({ board: 'twelve', men: 12, align: false, flying: false }, {
  rules: `## Goal
Reduce your opponent to two pieces, or leave them without a move.

## Play
1. **Placing:** take turns putting your twelve pieces on the 24 points. The board also has diagonal lines.
2. **Moving:** then slide a piece along any line to a neighbouring empty point.
3. **Mill:** three in a row along any line, diagonals included — remove an opposing piece that is not in a mill (unless all of them are).

If all 24 points fill up while placing, the game is a draw. Three-fold repetition, or 50 moves each without a capture, is also a draw.`,
});
