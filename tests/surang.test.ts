import { describe, expect, it } from 'vitest';
import { BOOKS } from '../src/games/surang/levels';
import { FILL, OPEN, W, fromText, holeAt, left, newGame, parse, step, toText, type Input } from '../src/games/surang/engine';
import { Guide, asleep } from '../src/games/surang/guide';
import { solve } from '../src/games/surang/solve';
import { play } from './tools/surang-bot';

const run = (g: ReturnType<typeof newGame>, n: number, i: Input = {}) => { for (let k = 0; k < n && !g.done; k++) step(g, [i]); };

describe('Surang', () => {
  it('every level can be finished, in the solver and in the game itself', () => {
    for (const b of BOOKS) for (const l of b.levels) {
      expect(solve(l), `${b.name}: ${l.name}`).toMatchObject({ ok: true });
      if (l.tiles.includes('%')) continue;
      const g = newGame(asleep(l), 1), u = new Guide(l); for (let n = 0; n < 60 * 150 && !g.done; n++) step(g, [u.input(g)]);
      expect(g.done, l.name).toBe('won');
    }
  });
  it('levels survive being written as text', () => { for (const b of BOOKS) for (const l of b.levels) { const t = toText(l), q = fromText(l.name, t); expect(toText(q)).toBe(t); if (!l.gates.length) expect(solve(q).ok).toBe(true); } });
  it('digs, traps a watchman, walks over him and buries him', () => {
    const g = newGame(parse('t', 'f15:0-27 f12:0-27 l27:0-14 $11:20 p11:5 e11:14'), 3);
    step(g, [{ digR: true }]); expect(holeAt(g, 6, 12)).toBeTruthy();
    run(g, 200); expect(g.guards[0].st).toBe('stuck'); const s = g.score;
    run(g, 60, { right: true }); expect(g.heroes[0].x / 20).toBeGreaterThan(7); expect(g.heroes[0].y).toBe(11 * 20);
    expect(s).toBe(75);
  });
  it('a closing hole is deadly', () => {
    const g = newGame(parse('t', 's15:0-27 f14:0-27 f13:0-27 ^3:0-12 $12:20 p12:5'), 1);
    step(g, [{ digR: true }]); run(g, 20); run(g, 20, { right: true }); expect(g.heroes[0].y).toBe(13 * 20); run(g, OPEN + FILL); expect(g.lives).toBe(4);
  });
  it('bombs open cracked stone, keys open doors, gateways carry you, glue holds', () => {
    let g = newGame(parse('t', 's15:0-27 q14:9 q13:9 b14:5 $14:12 p14:4 ^2:0-14'), 1); run(g, 12, { right: true }); expect(g.heroes[0].bombs).toBe(1);
    run(g, 26, { right: true }); step(g, [{ use: true }]); run(g, 40, { left: true }); run(g, 60); expect(g.tiles[14 * W + 9]).toBe(' '); expect(g.lives).toBe(5);
    g = newGame(parse('t', 's15:0-27 d14:9 k14:5 $14:12 p14:4 ^2:0-14'), 1); run(g, 90, { right: true }); expect(left(g)).toBe(0);
    g = newGame(parse('t', 's15:0-27 f9:0-27 o14:6 o8:20 $14:12 p14:6 ^2:0-14'), 1); step(g, [{ up: true }]); expect(g.heroes[0].x / 20).toBe(20);
    g = newGame(parse('t', 's15:0-27 g14:5 $14:25 p14:4 e14:14 ^2:0-14'), 1); run(g, 12, { right: true }); step(g, [{ glue: true }]); run(g, 40, { left: true }); run(g, 170); expect(g.guards[0].glued).toBeGreaterThan(0);
  });
  it('two players share the lives and come back', () => { const g = newGame(BOOKS[0].levels[1], 4, { coop: true }); for (let n = 0; n < 1500 && !g.done; n++) step(g, [{}, {}]); expect(g.heroes.length).toBe(2); expect(g.lives).toBeLessThan(5); });
  it('the first levels can be won while the watchmen are awake', () => { for (const i of [0, 1, 3, 5]) expect(play(BOOKS[0].levels[i], 101, { wide: 14, deep: 18 }), BOOKS[0].levels[i].name).toMatchObject({ end: 'won' }); }, 120000);
  it('watchmen queue up instead of melting into one', () => {
    const g = newGame(parse('t', 's15:0-27 s11:0-27 $10:1 p10:14 e14:2 e14:5 e14:9 e14:27'), 5); run(g, 60 * 20);
    const x = g.guards.map((e) => e.x / 20).sort((a, b) => a - b); for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeGreaterThan(0.7);
  });
  it('a watchman who stands still does not juggle with gold', () => {
    const g = newGame(parse('t', 's15:0-27 s11:0-27 $10:1 $14:14 p10:14 e14:9'), 5); let last = g.items.length, changes = 0;
    for (let n = 0; n < 60 * 30; n++) { step(g, [{}]); if (g.items.length !== last) { changes++; last = g.items.length; } } expect(changes).toBeLessThan(2);
  });
});
