import { it, expect } from 'vitest';
import { allMelds, bestMelds, validDeclaration, indianPoints } from '../src/kits/melds';
import { make, rank } from '../src/kits/cards';

const C = (s: string) => { // e.g. "5H"
  const r = 'A23456789TJQK'.indexOf(s[0]) + 1, su = 'CDHS'.indexOf(s[1]);
  return make(su, r, s[2] === '2' ? 1 : 0);
};
const val = (c: number) => Math.min(10, rank(c));

it('finds runs and sets', () => {
  const h = ['5H', '6H', '7H', '9C', '9D', '9S', 'KC'].map(C);
  const best = bestMelds(h, val);
  expect(best.deadwood).toBe(10);
  expect(best.melds.length).toBe(2);
});

it('uses each wild in different melds', () => {
  const J1 = 52, J2 = 53 + 54; // two printed jokers
  const h = ['5H', '6H', '9C', '9D', 'KC', 'QS'].map(C).concat([J1, J2]);
  const best = bestMelds(h, (c) => (c % 54 >= 52 ? 0 : val(c)));
  expect(best.deadwood).toBe(20);
});

it('validates an Indian rummy declaration', () => {
  const wild = (c: number) => rank(c) === 7;
  const good = ['AH', '2H', '3H', '5S', '6S', '7D', '9C', '9D', '9S', 'KC', 'KD', 'KH', 'QC'].map(C);
  // pure A-2-3♥, 5-6♠ + wild 7♦ (impure run), 9 set, K set + Q♣? no — Q♣ alone breaks it
  expect(validDeclaration(good, { wild, distinctSuits: true })).toBeNull();
  const ok = ['AH', '2H', '3H', '5S', '6S', '7D', '9C', '9D', '9S', 'KC', 'KD', 'KH', 'KS'].map(C);
  expect(validDeclaration(ok, { wild, distinctSuits: true })).not.toBeNull();
  expect(indianPoints(good, { wild, distinctSuits: true })).toBe(10);
  void allMelds;
});

it('checks long table melds directly', async () => {
  const { meldKind } = await import('../src/kits/melds');
  const run = ['2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', 'TH'].map(C);
  expect(meldKind(run)).toBe('run');
  expect(meldKind(['QS', 'KS', 'AS'].map(C), { aceHigh: true })).toBe('run');
  expect(meldKind(['QS', 'KS', 'AS'].map(C))).toBeNull();
  expect(meldKind(['9C', '9D', '9S', '9H'].map(C))).toBe('set');
});

it('every accepted Indian declaration is genuinely valid', async () => {
  const { meldKind } = await import('../src/kits/melds');
  const { deck } = await import('../src/kits/cards');
  const { rng } = await import('../src/core/rng');
  let accepted = 0;
  for (let seed = 1; seed <= 3000 && accepted < 40; seed++) {
    const r = rng({ seed });
    const d = r.shuffle(deck(2, 1));
    const wildRank = 1 + (seed % 13);
    const rules = { wild: (c: number) => c % 54 < 52 && rank(c) === wildRank, distinctSuits: true, aceHigh: true };
    const hand = d.slice(0, 13);
    const groups = validDeclaration(hand, rules);
    if (!groups) continue;
    accepted++;
    expect(groups.flat().sort((a, b) => a - b)).toEqual(hand.slice().sort((a, b) => a - b));
    let runs = 0, pure = 0;
    for (const g of groups) {
      const k = meldKind(g, rules);
      expect(k, JSON.stringify(g)).not.toBeNull();
      if (k === 'run') { runs++; if (meldKind(g, { distinctSuits: true, aceHigh: true }) === 'run' && g.every((c) => c % 54 < 52)) pure++; }
    }
    expect(runs).toBeGreaterThanOrEqual(2);
    expect(pure).toBeGreaterThanOrEqual(1);
  }
  console.log('random 13-card hands that can declare:', accepted);
});
