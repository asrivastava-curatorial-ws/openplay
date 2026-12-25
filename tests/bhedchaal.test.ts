import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/games/bhed-chaal/levels';
import { Plan, can, give, newGame, step, surrender, type Level } from '../src/games/bhed-chaal/engine';

const flat = (o: Partial<Level> = {}): Level => ({ name: 't', hint: '', w: 400, h: 200, theme: 0, land: 'R 0 150 400 50', in: [[60, 120]], out: [350, 150], n: 1, need: 1, secs: 60, every: 30, jobs: { dig: 1, bash: 1, stop: 1, puff: 1, climb: 1, float: 1, build: 2, mine: 1 }, plan: '', ...o });
const run = (g: ReturnType<typeof newGame>, n: number) => { for (let i = 0; i < n && !g.done; i++) step(g); };

describe('Bhed Chaal', () => {
  it('every level is solved by its own plan', () => { expect(LEVELS.length).toBe(24); for (const l of LEVELS) { const g = newGame(l), p = new Plan(l.plan); while (!g.done) { p.step(g); step(g); } expect(g.saved, `${l.name}: ${p.rest}`).toBeGreaterThanOrEqual(l.need); } });
  it('without any orders no level is won', () => { for (const l of LEVELS) { const g = newGame(l); while (!g.done) step(g); expect(g.saved, l.name).toBeLessThan(l.need); } });
  it('sheep walk home on level ground and die of long falls', () => { let g = newGame(flat()); run(g, 2000); expect(g.saved).toBe(1); g = newGame(flat({ land: 'R 0 60 150 20; R 0 180 400 20', in: [[60, 40]], out: [350, 180] })); run(g, 2000); expect(g.lost).toBe(1); });
  it('jobs are used up, and the puffer keeps his life', () => { const g = newGame(flat({ out: [390, 10] })); run(g, 100); const s = g.sheep[0]; expect(give(g, s, 'puff')).toBe(true); expect(can(g, s, 'puff')).toBe(false); run(g, 200); expect(s.shorn).toBe(true); expect(g.lost).toBe(0); surrender(g); expect(g.done).toBe(true); });
  it('stone stops a well-digger', () => { const g = newGame(flat({ land: 'R 0 150 400 10; S 0 160 400 10', out: [390, 10] })); run(g, 80); give(g, g.sheep[0], 'dig'); run(g, 300); expect(g.sheep[0].y).toBeLessThanOrEqual(161); expect(g.sheep[0].do).toBe('walk'); });
});
