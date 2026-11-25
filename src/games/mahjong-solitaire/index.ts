import { makeTileMatch } from '../../kits/tilematch';
import { classic, pyramid, lotus, bridge, fort, butterfly, even } from '../../kits/layouts';
import { mjName } from '../../kits/mjtiles';

const bag: number[] = [];
for (let f = 0; f < 34; f++) for (let k = 0; k < 4; k++) bag.push(f);
for (let f = 34; f < 42; f++) bag.push(f);
const group = (f: number) => (f >= 34 && f < 38 ? 34 : f >= 38 ? 38 : f);

export default makeTileMatch({
  label: 'Mahjong Solitaire',
  back: '#123a2a',
  set: { bag, match: (a, b) => group(a) === group(b), symbol: (f) => 'mj-' + f, name: mjName },
  layouts: { Classic: classic(), Pyramid: even(pyramid()), Lotus: even(lotus()), Bridge: even(bridge()), Fortress: even(fort()), Butterfly: even(butterfly()) },
  rules: `## Goal
Clear every tile from the board by removing matching pairs.

## Play
- Tap two identical free tiles to remove them. Any two flowers match each other, and so do any two seasons.
- A tile is free when no tile lies on top of it and its left or right side is open.
- Darker tiles are not free yet (turn this off by switching off hints in Settings).
- Every deal can be cleared. If you get stuck, use Undo or Shuffle.

## Layouts
Classic, Pyramid, Lotus, Bridge, Fortress and Butterfly.`,
});
