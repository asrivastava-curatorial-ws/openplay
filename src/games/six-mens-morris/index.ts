import { makeMorris } from '../../kits/morris';

export default makeMorris({ board: 'six', men: 6, align: false, flying: false }, {
  rules: `## Goal
Reduce your opponent to two pieces, or leave them without a move.

## Play
1. **Placing:** take turns putting your six pieces on the 16 points.
2. **Moving:** then slide a piece along a line to a neighbouring empty point.
3. **Mill:** three in a row along a side of a square — remove one opposing piece that is not in a mill (unless all of them are).

Three-fold repetition, or 50 moves each without a capture, is a draw.`,
});
