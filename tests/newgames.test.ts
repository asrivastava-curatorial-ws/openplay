/** Tests for the games added in the 1.1 batch. */
import { describe, expect, it } from 'vitest';
import teen, { category, strength, value, type S as TP } from '../src/games/teen-patti';
import business, { BOARD, cityRent, fullSet, rentOf, type S as BB } from '../src/games/business-bharat';

/** card id from rank (2-14) and suit (0-3) */
const card = (r: number, s: number) => s * 13 + (r === 14 ? 0 : r - 1);
describe('teen patti', () => {
  it('ranks trail, pure sequence, sequence, colour, pair, high card', () => {
    const hands = [
      [card(5, 0), card(5, 1), card(5, 2)], [card(9, 1), card(10, 1), card(11, 1)], [card(9, 0), card(10, 1), card(11, 2)],
      [card(2, 3), card(7, 3), card(12, 3)], [card(13, 0), card(13, 1), card(4, 2)], [card(14, 0), card(12, 1), card(9, 2)],
    ];
    const cats = hands.map((h) => category(strength(h)));
    expect(cats).toEqual([5, 4, 3, 2, 1, 0]);
    for (let k = 1; k < hands.length; k++) expect(strength(hands[k - 1])).toBeGreaterThan(strength(hands[k]));
  });
  it('A-K-Q is the best run, then A-2-3, then K-Q-J', () => {
    const akq = strength([card(14, 0), card(13, 1), card(12, 2)]), a23 = strength([card(14, 0), card(2, 1), card(3, 2)]), kqj = strength([card(13, 0), card(12, 1), card(11, 2)]);
    expect(akq).toBeGreaterThan(a23); expect(a23).toBeGreaterThan(kqj);
  });
  it('muflis turns the order upside down and a joker is wild', () => {
    const lowCard = [card(2, 0), card(3, 1), card(5, 2)], trail = [card(8, 0), card(8, 1), card(8, 2)];
    expect(value({ v: 'muflis', joker: 0 }, lowCard)).toBeGreaterThan(value({ v: 'muflis', joker: 0 }, trail));
    // with 7s wild, 7-K-K is a trail of kings
    expect(category(value({ v: 'joker', joker: 7 }, [card(7, 0), card(13, 1), card(13, 2)]))).toBe(5);
  });
  it('computer players finish a game and no chips appear or vanish', async () => {
    for (const variant of ['classic', 'muflis', 'joker']) {
      const E = teen.engine;
      let s = E.setup({ players: 4, seed: 31, options: { variant, stack: 1000, hands: 15 } }) as TP;
      let sideShows = 0;
      for (let k = 0; k < 6000 && !E.result(s); k++) {
        const acting = E.toAct(s);
        if (!acting.length) { const total = s.pl.reduce((n, p) => n + p.stack, 0); expect(total).toBe(4000); s = E.advance!(s) as TP; continue; }
        const a = await E.bot!(s, acting[0], 2);
        if (a.k === 'side') sideShows++;
        s = E.apply(s, a, acting[0]) as TP;
      }
      expect(E.result(s)).not.toBeNull();
      expect(s.pl.reduce((n, p) => n + p.stack, 0)).toBe(4000);
      if (variant === 'classic') expect(sideShows).toBeGreaterThan(0);
    }
  });
});

describe('business bharat', () => {
  const E = business.engine;
  it('rent doubles for a whole group and climbs with houses; mortgages stop rent', () => {
    const s = E.setup({ players: 2, seed: 3, options: { rounds: 30, cash: 15000 } }) as BB;
    s.own[1] = 0; expect(fullSet(s, 1)).toBe(false);
    const single = rentOf(s, 1, 7);
    s.own[3] = 0; expect(fullSet(s, 1)).toBe(true);
    expect(rentOf(s, 1, 7)).toBe(single * 2);
    s.houses[1] = 1; expect(rentOf(s, 1, 7)).toBe(cityRent(1, 1, true));
    s.houses[1] = 5; expect(rentOf(s, 1, 7)).toBeGreaterThan(cityRent(1, 4, true));
    s.mort[3] = true; s.houses[1] = 0; expect(rentOf(s, 3, 7)).toBe(0);
    expect(BOARD.filter((q) => q.k === 'prop').length).toBe(22);
  });
  it('houses go up evenly across a group', () => {
    const s = E.setup({ players: 2, seed: 3, options: { rounds: 30, cash: 15000 } }) as BB;
    s.own[6] = s.own[8] = s.own[9] = 0;
    let L = E.legal(s, 0).filter((a) => a.k === 'build');
    expect(L.map((a) => a.pos).sort()).toEqual([6, 8, 9]);
    const t = E.apply(s, L.find((a) => a.pos === 6)!, 0) as BB;
    L = E.legal(t, 0).filter((a) => a.k === 'build');
    expect(L.map((a) => a.pos).sort()).toEqual([8, 9]);
  });
  it('computer players play whole games without breaking the rules', async () => {
    for (const players of [2, 4, 6]) {
      let s = E.setup({ players, seed: 100 + players, options: { rounds: 30, cash: 15000 } }) as BB;
      let k = 0;
      for (; k < 20000 && !E.result(s); k++) {
        const who = E.toAct(s)[0];
        s = E.apply(s, await E.bot!(s, who, 2), who) as BB;
        for (const p of s.pl) expect(p.cash).toBeGreaterThanOrEqual(0);
        s.houses.forEach((h, j) => { if (h) expect(fullSet(s, j)).toBe(true); });
      }
      expect(E.result(s), `${players} players`).not.toBeNull();
      expect(s.own.some((o) => o >= 0)).toBe(true);
    }
  });
});
