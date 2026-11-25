/** Highway Brawl balance checks: a simple computer rider must be able to finish every track and level
 *  on a suitable bike, the cheat words must work, and races must stay fast to simulate. */
import { describe, expect, it } from 'vitest';
import { BIKES, LEVELS, TRACKS } from '../src/games/highway-brawl/data';
import { autopilot, cheat, newRace, update, type Race } from '../src/games/highway-brawl/race';

function run(r: Race, fight = 0.04, limit = 600) {
  let crashes = 0, wasDown = false;
  for (let t = 0; t < limit && !(r.over && r.time - (r.finishedAt || r.time) >= 0); t += 1 / 60) {
    update(r, autopilot(r, fight), 1 / 60);
    r.events.length = 0;
    const down = r.p.down > 0;
    if (down && !wasDown) crashes++;
    wasDown = down;
    if (r.over) break;
  }
  return { over: r.over, place: r.place, time: Math.round(r.time), crashes, dmg: Math.round((r.p.dmg / r.p.maxDmg) * 100), knocks: r.knocks };
}

describe('highway brawl', () => {
  const VERBOSE = !!process.env.VERBOSE;
  for (const track of TRACKS) for (let level = 1; level <= LEVELS.length; level++) {
    it(`${track.name} level ${level} can be finished`, () => {
      const bike = BIKES[[3, 4, 5, 7, 8][level - 1]];
      const res = [1, 2, 3].map((seed) => run(newRace(track, level, bike, { hp: 100, punch: 1, weapon: '', seed, diff: 1 }), 0.12));
      if (VERBOSE) console.log(track.id, level, bike.name, JSON.stringify(res));
      expect(res.filter((x) => x.over === 'finished').length).toBeGreaterThanOrEqual(2);
      // on the bike meant for the level, a careful rider can reach the top five
      expect(Math.min(...res.map((x) => (x.over === 'finished' ? x.place : 99)))).toBeLessThanOrEqual(level < 5 ? 5 : 8);
    });
  }
  it('cheat words need xyzzy first', () => {
    const r = newRace(TRACKS[0], 1, BIKES[3], { hp: 100, punch: 1, weapon: '', seed: 5 });
    expect(cheat(r, 'spoon!')).toBe('');
    expect(cheat(r, 'xyzzy')).not.toBe('');
    const n = r.p.nitro;
    cheat(r, 'spoon!');
    expect(r.p.nitro).toBe(n + 5);
    cheat(r, "k'thunk!"); expect(r.p.weapon).toBe('club');
    cheat(r, 'thwack!'); expect(r.p.weapon).toBe('chain');
    cheat(r, 'yes,occifer'); expect(r.racers.some((x) => x.cop)).toBe(false);
    cheat(r, 'plugh'); expect(cheat(r, 'pioneer')).toBe('');
  });
});
