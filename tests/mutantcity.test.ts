/** Mutant City: crouching — low shots hit the small mutants that standing shots fly over, and a
 *  crouching agent ducks under shots fired at standing height. */
import { describe, expect, it } from 'vitest';
import { CROUCH_H, HERO_H, newGame, step, type Ent, type Game } from '../src/games/mutant-city/engine';

const IDLE = { left: false, right: false, jump: false, fire: false, bomb: false, down: false };
const run = (g: Game, sec: number, inp: Partial<typeof IDLE> = {}) => { for (let k = 0; k < sec * 120; k++) step(g, 1 / 120, { ...IDLE, ...inp }); g.events.length = 0; };
function flat() {
  const g = newGame(0); g.ents = []; g.items = []; g.msgT = 0;
  run(g, 0.5);
  expect(g.hero.ground).toBe(true);
  return g;
}
const floor = (g: Game) => g.hero.y + (g.hero.crouch ? CROUCH_H : HERO_H);
function roach(g: Game, dx: number): Ent {
  const e: Ent = { k: 'roach', x: g.hero.x + dx, y: floor(g) - 8, w: 14, h: 8, vx: 0.001, vy: 0, hp: 1, face: -1, t: 0, cool: 1, ground: true, dead: false, flash: 0 };
  g.ents.push(e); return e;
}

describe('mutant city crouching', () => {
  it('standing shots fly over a roach; crouching shots hit it', () => {
    const g = flat(), e = roach(g, 34);
    e.vx = 0.001; // creep, so it stays in front of us
    for (let k = 0; k < 60; k++) { run(g, 0.01, { fire: true }); e.x = g.hero.x + 34; }
    expect(e.dead, 'standing').toBe(false);
    run(g, 0.05, { down: true });
    expect(g.hero.crouch).toBe(true);
    for (let k = 0; k < 60 && !e.dead; k++) { run(g, 0.01, { down: true, fire: true }); e.x = g.hero.x + 34; }
    expect(e.dead, 'crouching').toBe(true);
  });
  it('crouching keeps your feet on the floor, stops you running and stands you up again', () => {
    const g = flat(), feet = floor(g), x = g.hero.x;
    run(g, 0.4, { down: true, right: true });
    expect(g.hero.crouch).toBe(true);
    expect(Math.abs(floor(g) - feet)).toBeLessThan(0.5);
    expect(Math.abs(g.hero.x - x)).toBeLessThan(2);
    expect(g.hero.face).toBe(1);
    run(g, 0.4, { left: true });
    expect(g.hero.crouch).toBe(false);
    expect(Math.abs(floor(g) - feet)).toBeLessThan(0.5);
    expect(g.hero.x).toBeLessThan(x - 10);
  });
  it('a shot at standing height hits a standing agent but flies over a crouching one', () => {
    for (const down of [false, true]) {
      const g = flat();
      run(g, 0.05, { down });
      const y = floor(g) - 15; // where a mech guard's gun fires from
      g.shots.push({ k: 'enemy', x: g.hero.x + 40, y, vx: -170, vy: 0, t: 1.5, dmg: 1, hit: new Set() });
      run(g, 1, { down });
      expect(g.hero.hp, down ? 'crouching' : 'standing').toBe(down ? 8 : 7);
    }
  });
});
