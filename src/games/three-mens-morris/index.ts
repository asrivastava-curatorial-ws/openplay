import { makeMorris } from '../../kits/morris';

export default makeMorris({ board: 'small', men: 3, align: true }, {
  rules: `## Goal
Get your three pieces in a straight line — across, down or diagonally through the centre.

## Play
1. Players take turns placing their three pieces on empty points.
2. Once all six are down, take turns moving one of your pieces along a line to a neighbouring empty point.

The first line of three wins. If 30 moves each pass without a line, the game is drawn.`,
});
