/** Pinball: Nebula Patrol physics and rules tests. */
import { describe, expect, it } from 'vitest';
import { MAELSTROM, R, RANKS, TH, TIERS, blackOpen, code, newGame, selected, status, step, type Game } from '../src/games/pinball/engine';

const DT = 1 / 60, IDLE = { left: false, right: false, plunge: false };
function launch(g: Game, power = 1) {
  for (let t = 0; t < power / (DT * 1.4) + 1; t++) step(g, DT, { ...IDLE, plunge: true });
  step(g, DT, IDLE);
}
/** put the ball somewhere with a velocity and run until an event shows up */
function shoot(g: Game, x: number, y: number, vx: number, vy: number, until: string, frames = 240) {
  const b = g.balls[0];
  Object.assign(b, { x, y, vx, vy, held: 0, hole: '', ramp: -1, inside: {} });
  for (let k = 0; k < frames; k++) {
    step(g, DT, IDLE);
    const hit = g.events.includes(until);
    g.events.length = 0;
    if (hit) return true;
  }
  return false;
}
const target = (g: Game, i: number) => shoot(g, 326, [360, 398, 436][i], 700, -40, 'target');
const ramp = (g: Game) => shoot(g, 300, 300, 0, -1000, 'rampDone');
/** a ball resting on a raised flipper, flipped: where does it go? */
function flipFrom(side: -1 | 1, t: number) {
  const g = newGame(), f = g.flip[side < 0 ? 0 : 1], b = g.balls[0];
  const dx = Math.cos(f.a), dy = Math.sin(f.a), r = f.r1 + (f.r2 - f.r1) * t;
  const nx = side < 0 ? dy : -dy, ny = -Math.abs(side < 0 ? -dx : dx);
  Object.assign(b, { x: f.p[0] + dx * f.len * t + nx * (R + r + 0.5), y: f.p[1] + dy * f.len * t + ny * (R + r + 0.5), vx: 0, vy: 0 });
  const seen = new Set<string>();
  for (let k = 0; k < 90 && g.balls.length; k++) { step(g, DT, { left: side < 0, right: side > 0, plunge: false }); g.events.forEach((e) => seen.add(e)); g.events.length = 0; }
  return seen;
}
/** a simple player: a short flip when a ball comes down onto a flipper */
function bot() {
  const hold = { l: 0, r: 0, cl: 0, cr: 0 };
  return (g: Game) => {
    const near = (side: number) => g.balls.some((b) => b.vy > -50 && b.y > 650 && b.y < 712 && (side < 0 ? b.x > 104 && b.x < 182 : b.x > 188 && b.x < 266));
    for (const [k, c, side] of [['l', 'cl', -1], ['r', 'cr', 1]] as const) {
      if (hold[k] > 0) hold[k]--; else if (hold[c] > 0) hold[c]--; else if (near(side)) { hold[k] = 9; hold[c] = 12; }
    }
    return { left: hold.l > 0, right: hold.r > 0, plunge: false };
  };
}

describe('pinball table', () => {
  it('a full plunge sends the ball round the arch and into the table', () => {
    const g = newGame();
    launch(g);
    let left = false, minY = 999;
    for (let k = 0; k < 240; k++) { step(g, DT, IDLE); const b = g.balls[0]; minY = Math.min(minY, b.y); if (b.x < 340) left = true; }
    expect(minY).toBeLessThan(80);
    expect(left).toBe(true);
  });
  it('without flipping the ball drains, and the next ball comes up', () => {
    const g = newGame();
    launch(g);
    let t = 0;
    while (g.ball === 1 && t < 60 * 60) { step(g, DT, IDLE); t++; if (g.save > 0) g.save = 0; }
    expect(g.ball).toBe(2);
    expect(g.balls.length).toBe(1);
  });
  it('the left flipper tip feeds the launch ramp and the right flipper tip the hyperspace chute', () => {
    const lefts = [0.7, 0.75, 0.8, 0.85].map((t) => flipFrom(-1, t));
    const rights = [0.75, 0.8, 0.85, 0.9].map((t) => flipFrom(1, t));
    expect(lefts.filter((s) => s.has('rampDone')).length).toBeGreaterThanOrEqual(3);
    expect(rights.filter((s) => s.has('orbit')).length).toBeGreaterThanOrEqual(3);
    // shots off the base of a flipper go up the middle at the drop targets
    expect(flipFrom(-1, 0.2).has('drop')).toBe(true);
  });
  it('a simple player keeps the ball alive and scores', () => {
    let total = 0, longest = 0;
    for (let run = 0; run < 3; run++) {
      const g = newGame(), play = bot();
      const hits: Record<string, number> = {};
      let t = 0;
      while (!g.over && t < 60 * 240) {
        if (g.balls.some((b) => b.x > 362 && b.y > 600 && Math.abs(b.vy) < 5)) launch(g, 0.7 + run * 0.1);
        step(g, DT, play(g)); t++;
        for (const e of g.events) hits[e] = (hits[e] || 0) + 1;
        for (const b of g.balls) { expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true); expect(b.y).toBeLessThan(TH + 60); }
        g.events.length = 0;
      }
      total += g.score; longest = Math.max(longest, t);
      if (process.env.VERBOSE) console.log('run', run, 'score', g.score, 'rank', RANKS[g.rank], 'missions', g.missionsDone, 'seconds', Math.round(t / 60), 'over', g.over, JSON.stringify(hits));
    }
    expect(total).toBeGreaterThan(30000);
    expect(longest).toBeGreaterThan(60 * 30);
  });
});

describe('pinball rules', () => {
  it('a mission target picks a mission and the launch ramp accepts it', () => {
    const g = newGame();
    expect(status(g)).toMatch(/mission targets/);
    expect(target(g, 0)).toBe(true);
    expect(selected(g)?.name).toBe('Launch Training');
    expect(g.mission).toBeNull();
    expect(ramp(g)).toBe(true);
    expect(g.mission?.name).toBe('Launch Training');
    for (let k = 0; k < 3; k++) expect(ramp(g)).toBe(true);
    expect(g.missionsDone).toBe(1);
    expect(RANKS[g.rank]).toBe('Ensign');
    expect(g.mission).toBeNull();
    // the targets now offer the next group of missions; all three lit picks the special one
    target(g, 1); expect(selected(g)).toBe(TIERS[1][1]);
    target(g, 0); target(g, 2); expect(selected(g)).toBe(TIERS[1][3]);
  });
  it('running out of fuel aborts the mission, and the ramp refuels', () => {
    const g = newGame();
    target(g, 2); ramp(g);
    expect(g.mission?.what).toBe('bumper');
    Object.assign(g.balls[0], { x: 200, y: 500, held: 1e9 });
    let aborted = false;
    for (let k = 0; k < 60 * 85; k++) { step(g, DT, IDLE); if (g.events.includes('abort')) aborted = true; g.events.length = 0; }
    expect(aborted).toBe(true);
    expect(g.fuel.some(Boolean)).toBe(false);
    expect(g.mission).toBeNull();
    ramp(g);
    expect(g.fuel.every(Boolean)).toBe(true);
  });
  it('four hyperspace shots raise the centre post and light the outlane extra ball', () => {
    const g = newGame();
    for (let k = 0; k < 4; k++) expect(shoot(g, 28, 340, 0, -1100, 'orbit', 60)).toBe(true);
    expect(g.post).toBeGreaterThan(0);
    expect(g.outExtra).toBe(true);
    // a ball falling down the middle now bounces off the post instead of draining
    let drained = false;
    Object.assign(g.balls[0], { x: 185, y: 690, vx: 0, vy: 200, held: 0, inside: {} });
    for (let k = 0; k < 40; k++) { step(g, DT, IDLE); if (g.balls[0].y > 760) drained = true; }
    expect(drained).toBe(false);
  });
  it('the drop-target bank guards the black hole', () => {
    const g = newGame();
    expect(blackOpen(g)).toBe(false);
    for (const x of [158, 185, 212]) shoot(g, x, 430, 0, -800, 'drop', 60);
    expect(g.drops.some(Boolean)).toBe(false);
    expect(blackOpen(g)).toBe(true);
    expect(shoot(g, 185, 312, 0, 120, 'hole', 60)).toBe(true);
    expect(g.drops.every(Boolean)).toBe(true);
  });
  it('admirals get the Maelstrom multiball', () => {
    const g = newGame();
    for (let k = 0; k < 7; k++) code(g, 'rmax');
    expect(RANKS[g.rank]).toBe('Admiral');
    target(g, 0); target(g, 1); target(g, 2);
    expect(selected(g)).toBe(MAELSTROM);
    ramp(g);
    expect(g.mission).toBe(MAELSTROM);
    expect(g.balls.length).toBe(3);
  });
  it('the old codes still work', () => {
    const g = newGame();
    expect(code(g, 'rmax')).toContain(RANKS[1]);
    code(g, '1max'); expect(g.extra).toBe(1);
    code(g, 'bmax'); expect(g.unlimited).toBe(true);
    code(g, 'gmax'); expect(g.well).toBeGreaterThan(0);
    code(g, 'hidden test'); expect(g.debug).toBe(true);
    code(g, 'omax'); expect(g.red).toBe(true);
    code(g, 'hmax'); expect(g.score).toBe(1_000_000_000);
  });
});
