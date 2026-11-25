import { makeMorris } from '../../kits/morris';

/** Four Men's Morris, played with the rules of Achi (Ghana): 3×3 board with diagonals, four pieces each. */
export default makeMorris({ board: 'small', men: 4, align: true }, {
  rules: `## Goal
Get three of your pieces in a straight line — across, down or diagonally.

## Play (Achi rules)
1. Each player has **four** pieces. Take turns placing them on the nine points.
2. When all eight are down only one point is empty. Take turns sliding a piece along a line into the empty point.

The first line of three wins. A player who cannot move loses. After 30 moves each without a line, the game is drawn.`,
});
