import { describe, expect, it } from 'vitest';
import { newGame, pilot, rock, smash, step } from '../src/games/ulka/engine';

describe('Ulka', () => {
  it('rocks break into smaller ones, metal takes more hits', () => { const g = newGame(1, { modern: true }); const a = rock(g, 100, 100, 2, 'stone'); smash(g, a, 0); expect(g.rocks.map((q) => q.s)).toEqual([1, 1]); expect(g.ships[0].score).toBe(20); g.rocks = []; const m = rock(g, 100, 100, 1, 'metal'); smash(g, m, 0); expect(g.rocks).toEqual([m]); smash(g, m, 0); expect(g.rocks.length).toBe(2); });
  it('the computer pilot plays whole games in both styles without anything going wrong', () => {
    const waves: number[] = []; for (const modern of [false, true]) for (let k = 0; k < 6; k++) { const g = newGame(k * 71 + 3, { modern, co: k % 3 === 2 }); for (let n = 0; n < 60 * 60 * 6 && !g.done; n++) { step(g, [pilot(g, 0), pilot(g, 1)]); if (n % 200 === 0) for (const b of [...g.rocks, ...g.ships, ...g.shots, ...g.bad]) expect(Number.isFinite(b.x + b.y + b.vx + b.vy)).toBe(true); g.ev.length = 0; } waves.push(g.wave); expect(g.wave).toBeGreaterThan(1); } console.log('ulka waves', waves.join(' '));
  });
  it('meets Rahu on the fifth wave and can beat him', () => { let won = 0; for (let k = 0; k < 4; k++) { const g = newGame(k + 11, { modern: true }); g.wave = 4; g.rest = 0; g.ships[0].lives = 30; let met = false; for (let n = 0; n < 60 * 240 && !(met && !g.boss); n++) { step(g, [pilot(g, 0)]); if (g.boss) met = true; } expect(met).toBe(true); if (!g.boss) won++; } expect(won).toBeGreaterThan(1); });
});
