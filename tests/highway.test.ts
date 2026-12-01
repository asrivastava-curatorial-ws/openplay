/** Highway Brawl balance checks: a simple computer rider must be able to finish every track and level
 *  on a suitable bike, the cheat words must work, and races must stay fast to simulate. */
import { describe, expect, it } from 'vitest';
import { BIKES, LEVELS, TRACKS } from '../src/games/highway-brawl/data';
import { SEG, autopilot, cheat, newRace, roadY, topSpeed, update, type Input, type Race } from '../src/games/highway-brawl/race';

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
  const NONE: Input = { left: false, right: false, gas: true, brake: false, hit: 0, kick: false, nitro: false };
  const rolling = (track = 0) => { const r = newRace(TRACKS[track], 2, BIKES[4], { hp: 100, punch: 1, weapon: '', seed: 9 }); r.count = 0; r.racers = []; r.walkers = []; r.cars = []; r.p.z += SEG * 40; r.p.yb = roadY(r, r.p.z); r.p.v = topSpeed(r) * 0.8; return r; };
  it('scraping the edge of a car or bumping it gently does not throw you off', () => {
    const r = rolling();
    r.cars.push({ z: r.p.z + 10, x: r.p.x + 0.12 + 0.06 - 0.02, v: r.p.v * 0.5, kind: 'car', col: '#fff' });
    for (let k = 0; k < 30; k++) update(r, NONE, 1 / 60);
    expect(r.p.down, 'graze').toBe(0);
    const q = rolling();
    q.cars.push({ z: q.p.z + SEG * 0.3, x: q.p.x, v: q.p.v * 0.75, kind: 'car', col: '#fff' });
    for (let k = 0; k < 10; k++) update(q, NONE, 1 / 60);
    expect(q.p.down, 'gentle bump').toBe(0);
  });
  it('a hard crash throws you off, but one spill only dents a sport bike', () => {
    const r = rolling();
    r.cars.push({ z: r.p.z + SEG * 0.4, x: r.p.x, v: -r.p.v * 0.4, kind: 'car', col: '#fff' });
    for (let k = 0; k < 20; k++) update(r, NONE, 1 / 60);
    expect(r.p.down).toBeGreaterThan(0);
    expect(r.p.dmg / r.p.maxDmg).toBeLessThan(0.25);
    // a fast spill takes longer to run back from than a slow one
    const slow = rolling(); slow.p.v = topSpeed(slow) * 0.35;
    slow.cars.push({ z: slow.p.z + SEG * 0.4, x: slow.p.x, v: -slow.p.v * 0.3, kind: 'car', col: '#fff' });
    for (let k = 0; k < 40 && !slow.p.down; k++) update(slow, NONE, 1 / 60);
    expect(slow.p.downFor).toBeLessThan(r.p.downFor);
  });
  it('a slow nudge into a tree just stops you', () => {
    const r = rolling(1);
    for (let k = 0; k < 2000 && r.p.down <= 0; k++) {
      const seg = r.segs[Math.floor(r.p.z / SEG)], tree = seg.sprites.find((x) => (x.k === 'tree' || x.k === 'pine') && Math.abs(x.off) < 2.6);
      r.p.yb = roadY(r, r.p.z);
      if (tree) { r.p.x = tree.off; r.p.v = topSpeed(r) * 0.2; update(r, { ...NONE, gas: false }, 1 / 60); expect(r.p.down).toBe(0); expect(r.p.v).toBeLessThan(topSpeed(r) * 0.1); return; }
      r.p.z += SEG;
    }
    throw new Error('no tree found');
  });
  it('crests at speed throw you into the air on the Ghat Highway', () => {
    const r = newRace(TRACKS[1], 3, BIKES[7], { hp: 100, punch: 1, weapon: '', seed: 2 });
    let best = 0;
    for (let t = 0; t < 140 && !r.over; t += 1 / 60) { update(r, autopilot(r, 0), 1 / 60); r.events.length = 0; best = Math.max(best, r.p.air); }
    expect(best).toBeGreaterThan(60);
  });
});
