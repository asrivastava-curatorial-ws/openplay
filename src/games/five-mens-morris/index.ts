import { makeMorris } from '../../kits/morris';

export default makeMorris({ board: 'six', men: 5, align: false, flying: false }, {
  rules: `## Goal
Reduce your opponent to two pieces, or leave them without a move.

## Play
1. **Placing:** take turns putting your five pieces on empty points of the two-square board.
2. **Moving:** then slide a piece along a line to a neighbouring empty point.
3. **Mill:** three of your pieces in a row along one side of a square form a mill — remove one of your opponent's pieces. Pieces inside a mill are safe unless every piece is in a mill.

Repeating the same position three times, or 50 moves each without a capture, is a draw.`,
});
