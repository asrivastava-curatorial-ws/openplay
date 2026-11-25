import { makeTileMatch } from '../../kits/tilematch';
import { lotus, bridge, pyramid, butterfly, even } from '../../kits/layouts';

// double-nine dominoes, four of each
const bag: number[] = [];
for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) for (let k = 0; k < 4; k++) bag.push(a * 10 + b);

export default makeTileMatch({
  label: 'Domino Zen',
  back: '#2b2140',
  set: { bag, match: (a, b) => a === b, symbol: (f) => `dm-${Math.floor(f / 10)}-${f % 10}`, name: (f) => `${Math.floor(f / 10)}|${f % 10}` },
  layouts: { Garden: even(lotus()), Stones: even(pyramid()), Moon: even(butterfly()), Bridge: even(bridge()) },
  rules: `## Goal
A calm tile-matching solitaire played with dominoes. Clear the board by removing identical pairs.

## Play
- Tap two free dominoes with exactly the same spots to remove them.
- A domino is free when nothing covers it and its left or right side is open.
- Every deal can be cleared. Undo freely, or shuffle when stuck.`,
});
