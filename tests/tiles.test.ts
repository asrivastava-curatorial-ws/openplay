import { it, expect } from 'vitest';
import { deal } from '../src/kits/tilematch';
import { classic, pyramid, lotus, bridge, fort, butterfly, even } from '../src/kits/layouts';
import { rng } from '../src/core/rng';

it('every layout produces a solvable deal quickly', () => {
  const bag: number[] = [];
  for (let f = 0; f < 34; f++) for (let k = 0; k < 4; k++) bag.push(f);
  const set = { bag, match: (a: number, b: number) => a === b, symbol: () => '', name: () => '' };
  for (const [name, L] of Object.entries({ classic: classic(), pyramid: even(pyramid()), lotus: even(lotus()), bridge: even(bridge()), fort: even(fort()), butterfly: even(butterfly()) })) {
    let ok = 0, tries = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const r = rng({ seed });
      let f = null;
      for (let t = 0; t < 60 && !f; t++) { f = deal(L, set, r); tries++; }
      if (f) ok++;
    }
    console.log(name, L.length, 'tiles', ok, '/10 deals,', tries, 'attempts');
    expect(new Set(L.map((p) => p.join(','))).size).toBe(L.length);
    expect(ok).toBe(10);
  }
});
