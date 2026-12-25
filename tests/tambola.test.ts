import { describe, expect, it } from 'vitest';
import game from '../src/games/tambola';

const E = game.engine as any;

describe('Tambola', () => {
  it('a claim made too early can be made again once the number is marked', () => {
    let s = E.setup({ players: 2, seed: 7, options: { auto: false, speed: 4000 } });
    const mine = s.tickets[0].flatMap((n: number, i: number) => (n ? [i] : [])).slice(0, 5), claim = (L: any[]) => L.find((a) => a.k === 'claim' && a.prize === 0);
    s = { ...s, called: mine.map((i: number) => s.tickets[0][i]), marks: s.marks.map((m: boolean[], p: number) => m.map((_, i) => !p && mine.slice(0, 4).includes(i))) };
    s = E.apply(s, claim(E.legal(s, 0)), 0);
    expect(s.prizes[0]).toBeNull();
    expect(claim(E.legal(s, 0))).toBeUndefined();
    s = E.apply(s, { k: 'mark', i: mine[4] }, 0);
    expect(claim(E.legal(s, 0))).toBeTruthy();
    expect(E.legal(s, 0)).toContainEqual(E.bot(s, 0, 2));
    s = E.apply(s, claim(E.legal(s, 0)), 0);
    expect(s.prizes[0]).toEqual([0]);
  });
});
