/** Snake Arena 3D: freeform snake rules, keys and gates, hazards, and a steering bot. */
import { describe, expect, it } from 'vitest';
import { LEVELS, SNAKES, blocked, gate, newGame as make, nextLevel, segAt, step, type Game } from '../src/games/snake-arena-3d/engine';

/** a game that starts moving at once, without the get-ready pause */
const newGame = (...a: Parameters<typeof make>) => { const g = make(...a); g.hold = 0; return g; };

const DT = 1 / 60;
const run = (g: Game, s: number, steer = 0) => { const ev: string[] = []; for (let k = 0; k < s * 60; k++) { step(g, DT, steer); ev.push(...g.events); g.events.length = 0; } return ev; };
const aim = (g: Game, x: number, y: number, back = 1.2) => { g.a = Math.atan2(y - g.y, x - g.x); g.x = x - Math.cos(g.a) * back; g.y = y - Math.sin(g.a) * back; };
/** head for the key, the open gate or the nearest fruit, steering round anything in the way */
function bot(g: Game) {
  const gt = gate(g.lv);
  const tgt = g.open ? gt : g.key ?? g.foods.slice().sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y))[0];
  const want = Math.atan2(tgt.y - g.y, tgt.x - g.x), da = Math.atan2(Math.sin(want - g.a), Math.cos(want - g.a));
  const far = Math.hypot(tgt.x - g.x, tgt.y - g.y);
  let steer = Math.abs(da) > 0.12 ? Math.sign(da) : 0;
  if (far < 2.2 && Math.abs(da) > 1.3) steer = 0;
  const bad = (a: number, d: number) => { const x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d; return (blocked(g, x, y, 0.6) && !(g.open && Math.hypot(x - gt.x, y - gt.y) < 2.5)) || g.stones.some((s) => Math.hypot(s.x - x, s.y - y) < 0.8) || g.lv.dark.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + 0.5); };
  if (bad(g.a, 1.6) || bad(g.a, 0.8)) steer = bad(g.a - 0.6, 1.6) ? 1 : bad(g.a + 0.6, 1.6) ? -1 : steer || 1;
  step(g, DT, steer);
}
describe('snake arena levels', () => {
  it('every level starts somewhere free with the gate on the fence', () => {
    LEVELS.forEach((lv, i) => {
      const g = newGame('grass', 'adventure', i);
      expect(blocked(g, g.x, g.y, 0.5), lv.name).toBe(false);
      const gt = gate(lv);
      expect(gt.x === 0 || gt.y === 0 || gt.x === lv.w || gt.y === lv.h).toBe(true);
      for (const f of g.foods) expect(blocked(g, f.x, f.y, 0.5)).toBe(false);
      expect(g.foods.length).toBe(lv.foods);
    });
  });
  it('a steering player finishes the first garden', () => {
    const g = newGame('grass', 'adventure', 0, 5);
    const ev: string[] = [];
    for (let k = 0; k < 60 * 150 && g.state !== 'clear' && g.state !== 'over'; k++) { bot(g); ev.push(...g.events); g.events.length = 0; }
    expect(ev).toContain('key');
    expect(g.state).toBe('clear');
    expect(nextLevel(g)).toBe(true);
    expect(g.level).toBe(1);
  });
});
describe('snake arena rules', () => {
  it('fruit grows the snake and a mushroom grows it by two', () => {
    const g = newGame('grass', 'adventure', 0);
    const n = g.len;
    g.foods = [{ x: g.x + Math.cos(g.a) * 1.5, y: g.y + Math.sin(g.a) * 1.5, k: 'apple' }];
    run(g, 0.5); expect(g.len).toBe(n + 1);
    g.foods = [{ x: g.x + Math.cos(g.a) * 1.5, y: g.y + Math.sin(g.a) * 1.5, k: 'mushroom' }];
    run(g, 0.5); expect(g.len).toBe(n + 3);
  });
  it('stones shrink the snake, the python only a little', () => {
    for (const [kind, lose] of [['grass', 3], ['python', 1]] as const) {
      const g = newGame(kind, 'adventure', 0); g.len = 12;
      g.stones = [{ x: g.x + Math.cos(g.a) * 1.5, y: g.y + Math.sin(g.a) * 1.5 }];
      expect(run(g, 0.6)).toContain('stone');
      expect(g.len).toBe(12 - lose);
    }
  });
  it('circling tightly bites the tail off', () => {
    const g = newGame('grass', 'endless', 0); g.len = 40;
    g.x = 18; g.y = 13; g.trail = []; for (let d = 0; d < 20; d += 0.1) g.trail.push(18 - d, 13);
    g.obs = []; g.stones = []; g.foods = []; g.bugs = [];
    const ev = run(g, 4, 1);
    expect(ev).toContain('bite');
    expect(g.len).toBeLessThan(40);
    expect(g.len).toBeGreaterThan(10);
  });
  it('the fence ends a life, and the snake comes back', () => {
    const g = newGame('cobra', 'adventure', 0);
    g.a = Math.PI; g.x = 2; g.y = 11;
    expect(run(g, 1)).toContain('crash');
    run(g, 1.5);
    expect(g.lives).toBe(2);
    expect(g.state).toBe('play');
  });
  it('the dark woods bite if you linger, and the clock runs out', () => {
    const g = newGame('grass', 'adventure', 3);
    const [cx, cy] = LEVELS[3].dark[0];
    g.safe = 0; g.x = cx + 1.2; g.y = cy; g.a = Math.PI / 2; g.obs = [];
    expect(run(g, 2, 1)).toContain('monster');
    const h = newGame('grass', 'adventure', 0); h.time = 0.05;
    run(h, 0.2); expect(h.why).toBe('Out of time!');
  });
  it('long enough brings the key; the key opens the gate; the gate ends the level', () => {
    const g = newGame('grass', 'adventure', 0); g.bugs = [];
    g.len = LEVELS[0].need;
    const ev = run(g, 0.1); expect(ev).toContain('bird');
    for (let k = 0; k < 600 && !g.key; k++) { g.a += 0; step(g, DT, 0); g.x = 15; g.y = 14; g.events.length = 0; }
    expect(g.key).not.toBeNull();
    aim(g, g.key!.x, g.key!.y); g.obs = []; g.stones = [];
    expect(run(g, 0.5)).toContain('key');
    expect(g.open).toBe(true);
    const gt = gate(g.lv); aim(g, gt.x, gt.y, 2);
    expect(run(g, 1)).toContain('clear');
  });
  it('bees steal food and stings slow the snake down', () => {
    const g = newGame('grass', 'adventure', 5);
    const bee = g.bugs.find((b) => b.k === 'bee')!;
    bee.target = g.foods[0]; bee.x = g.foods[0].x; bee.y = g.foods[0].y;
    const n = g.foods.length;
    step(g, DT, 0); expect(g.foods.length).toBe(n - 1); expect(bee.carry).not.toBeNull();
    g.safe = 0; bee.x = g.x + Math.cos(g.a) * 0.3; bee.y = g.y + Math.sin(g.a) * 0.3;
    step(g, DT, 0); expect(g.slow).toBeGreaterThan(0);
    expect(g.foods.length).toBe(n);
    expect(SNAKES.python.tough).toBe(true);
    expect(segAt(g, 1)[0]).toBeTypeOf('number');
  });
  it('brushing along the fence at a shallow angle slides instead of crashing', () => {
    const g = newGame('grass', 'adventure', 0);
    g.obs = []; g.stones = []; g.foods = []; g.bugs = [];
    g.x = 10; g.y = 1.2; g.a = Math.PI + 0.35; // heading west, drifting into the north fence
    const ev = run(g, 1.5);
    expect(ev).not.toContain('crash');
    expect(ev).toContain('brush');
    expect(g.x).toBeLessThan(6);
    expect(g.y).toBeGreaterThan(0.3);
  });
});
