/** Sanity check for computer opponents: a level-2 bot should beat random moves almost always.
 *  Run with: STRENGTH=reversi,checkers npx vitest run tests/strength.test.ts */
import { describe, it, expect } from 'vitest';
import { GAMES } from '../src/games/registry';
import type { TurnGame } from '../src/core/types';

const ids = (process.env.STRENGTH || '').split(',').filter(Boolean);
const GAMESN = +(process.env.N || 4);

if (!ids.length) it.skip('set STRENGTH=game,game to compare bots with random play', () => {});

describe.each(ids.map((id) => [id]))('%s', (id) => {
  it('bot beats random play', async () => {
    const meta = GAMES.find((g) => g.id === id)!;
    const g = (await meta.load()).default as TurnGame;
    const E = g.engine;
    const opts: Record<string, any> = {};
    g.options?.forEach((o) => (opts[o.key] = o.default));
    let wins = 0, losses = 0, draws = 0;
    for (let k = 0; k < GAMESN; k++) {
      const botSeat = k % 2;
      let s = E.setup({ players: 2, seed: 99 + k, options: opts });
      for (let step = 0; step < 3000 && !E.result(s); step++) {
        const acting = E.toAct(s);
        if (!acting.length) { s = E.advance!(s); continue; }
        const seat = acting[0];
        const L = E.legal(s, seat);
        const a = seat === botSeat ? await E.bot!(s, seat, 2) : L[Math.floor(Math.random() * L.length)];
        s = E.apply(s, a, seat);
      }
      const r = E.result(s);
      if (!r || !r.winners.length) draws++;
      else if (r.winners.includes(botSeat)) wins++;
      else losses++;
    }
    console.log(`${id}: bot ${wins} wins, ${losses} losses, ${draws} draws`);
    expect(losses).toBeLessThanOrEqual(Math.floor(GAMESN / 4));
  });
});
