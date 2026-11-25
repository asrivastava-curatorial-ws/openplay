import { makeMorris } from '../../kits/morris';

export default makeMorris({ board: 'nine', men: 9, align: false }, {
  rules: `## Goal
Reduce your opponent to two pieces, or leave them without a move. Known in Karnataka as *Navakankari*.

## Play
1. **Placing:** take turns putting your nine pieces on empty points.
2. **Moving:** then slide a piece along a line to a neighbouring empty point.
3. **Mill:** three of your pieces in a straight line along a line of the board. Remove one opposing piece — pieces in a mill are safe unless every piece is in one.
4. **Flying (option):** when you are down to three pieces you may move a piece to any empty point.

Three-fold repetition, or 50 moves each without a capture, is a draw.`,
});
