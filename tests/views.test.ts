/** Draw every frame of a few seconds of play into a canvas that checks its arguments: a negative
 *  radius or a NaN anywhere would stop a real canvas (and the game loop) dead. */
import { describe, expect, it } from 'vitest';

function fakeCtx() {
  const grad = { addColorStop() {} };
  const bad: string[] = [];
  const ctx: any = new Proxy({}, {
    get(_t, k: string) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'createPattern') return () => ({});
      if (k === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'canvas') return { width: 800, height: 600 };
      return (...a: any[]) => {
        if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) bad.push(`${k} negative ${JSON.stringify(a)}`);
        for (const v of a) if (typeof v === 'number' && !isFinite(v)) bad.push(`${k} not finite ${JSON.stringify(a)}`);
      };
    },
    set() { return true; },
  });
  return { ctx, bad };
}
const { ctx: shared, bad } = fakeCtx();
(HTMLCanvasElement.prototype as any).getContext = function () { return shared; };
if (!(globalThis as any).Path2D) (globalThis as any).Path2D = class { moveTo() {} lineTo() {} closePath() {} arc() {} arcTo() {} quadraticCurveTo() {} bezierCurveTo() {} rect() {} };

describe('views draw cleanly', () => {
  it('mutant city', async () => {
    const { newGame, step } = await import('../src/games/mutant-city/engine');
    const { Renderer } = await import('../src/games/mutant-city/view');
    for (const lv of [0, 2, 4, 6, -1]) {
      const g = newGame(lv), r = new Renderer(g.def.theme);
      for (let f = 0; f < 300; f++) { step(g, 1 / 60, { left: false, right: f > 30, jump: f % 50 === 0, fire: f % 7 === 0, bomb: f % 90 === 0 }); r.draw(shared, 1280, 720, g, f / 60, 1 / 60); g.events.length = 0; }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('swarm strike', async () => {
    const { newGame, step, autopilot } = await import('../src/games/swarm-strike/engine');
    const { Renderer } = await import('../src/games/swarm-strike/view');
    const { STAGES } = await import('../src/games/swarm-strike/stages');
    for (let st = 0; st < 5; st++) {
      const g = newGame(st, 1, 3), r = new Renderer(STAGES[st].theme);
      g.clock = STAGES[st].length - 3; g.next = STAGES[st].waves.length; g.ship.sub = (['S', 'L', 'M', 'L', 'S'] as const)[st]; g.ship.subLv = 3; g.ship.power = 5;
      for (let f = 0; f < 600; f++) { step(g, 1 / 60, autopilot(g)); r.draw(shared, 1280, 720, g, f / 60, 1 / 60); g.events.length = 0; }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('turbo tracks', async () => {
    const { newRace, step } = await import('../src/games/turbo-tracks/engine');
    const { View } = await import('../src/games/turbo-tracks/view');
    for (let i = 0; i < 6; i++) {
      const rc = newRace(i, 1, 1, 1, true), v = new View(rc.track, shared);
      for (let f = 0; f < 500; f++) { step(rc, 1 / 60, { up: false, down: false, left: false, right: false, nitro: false }); v.draw(shared, 1280, 720, rc, rc.cars[0], f / 60, 1 / 60); rc.events.length = 0; }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('five-a-side, shuttle smash, beach volley, ace tennis, hoop rush, rapid run', async () => {
    const fs = await import('../src/games/five-a-side/engine'), fsv = await import('../src/games/five-a-side/view');
    const m = fs.newMatch(30, [false, false], 1, 2), v1 = new fsv.View();
    for (let f = 0; f < 900; f++) { fs.step(m, 1 / 60, [{ mx: 0, my: 0, pass: false, shoot: false }, { mx: 0, my: 0, pass: false, shoot: false }]); v1.draw(shared, f % 2 ? 1280 : 420, f % 2 ? 720 : 860, m, [fsv.KITS[0], fsv.KITS[1]], f / 60, 1 / 60); if (m.events.includes('goal')) v1.goal(m.lastGoal, [fsv.KITS[0], fsv.KITS[1]]); m.events.length = 0; }
    const bd = await import('../src/games/shuttle-smash/engine'), bdv = await import('../src/games/shuttle-smash/view');
    const b = bd.newGame([false, false], 11, 1, 1, 2), v2 = new bdv.View(), np = { left: false, right: false, jump: false, power: false, touch: false };
    for (let f = 0; f < 900; f++) { bd.step(b, 1 / 60, [np, np]); v2.draw(shared, 1280, 720, b, f / 60, 1 / 60); if (b.events.includes('point')) v2.call(b.call, b.s.x); b.events.length = 0; }
    const bv = await import('../src/games/beach-volley/engine'), bvv = await import('../src/games/beach-volley/view');
    const c = bv.newGame([false, false], 11, 1, 1, 2), v3 = new bvv.View(), vp = { left: false, right: false, jump: false, hit: false };
    for (let f = 0; f < 900; f++) { bv.step(c, 1 / 60, [vp, vp]); v3.draw(shared, 1280, 720, c, f / 60, 1 / 60); if (c.events.includes('sand')) v3.splash(c.ball.x); c.events.length = 0; }
    const at = await import('../src/games/ace-tennis/engine'), atv = await import('../src/games/ace-tennis/view');
    const d = at.newGame([false, false], 'grass', 4, 1, 1, 2), v4 = new atv.View(), tp = { mx: 0, my: 0, top: false, slice: false };
    for (let f = 0; f < 900; f++) { at.step(d, 1 / 60, [tp, tp]); v4.draw(shared, f % 2 ? 1280 : 420, f % 2 ? 720 : 860, d, f / 60, 1 / 60); d.events.length = 0; }
    const hr = await import('../src/games/hoop-rush/engine'), hrv = await import('../src/games/hoop-rush/view');
    const e = hr.newGame([false, false], 60, 0, 1, 2), v5 = new hrv.View(), hp = { left: false, right: false, jump: false, shoot: false, pass: false };
    for (let f = 0; f < 900; f++) { hr.step(e, 1 / 60, [hp, hp]); v5.draw(shared, f % 2 ? 1280 : 420, f % 2 ? 720 : 860, e, f / 60, 1 / 60); e.events.length = 0; }
    const rr = await import('../src/games/rapid-run/engine'), rrv = await import('../src/games/rapid-run/view');
    for (const mode of ['slalom', 'race'] as const) for (let i = 0; i < 3; i++) {
      const k = rr.newRace(i, mode, 1, 2), v6 = new rrv.View(); k.boats[0].ai = true;
      for (let f = 0; f < 600; f++) { rr.step(k, 1 / 60, { left: false, right: false, fwd: false, back: false }); v6.draw(shared, f % 2 ? 1280 : 420, f % 2 ? 720 : 860, k, f / 60, 1 / 60); k.events.length = 0; }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('bhoot chase', async () => {
    const { newGame, step } = await import('../src/games/bhoot-chase/engine');
    const { View } = await import('../src/games/bhoot-chase/view');
    for (const lv of [1, 3, 6, 10]) {
      const g = newGame(1, 4, lv), v = new View();
      g.phase = 'play'; g.first = false;
      for (let f = 0; f < 400; f++) {
        step(g, 1 / 60, ([0, 1, 2, 3] as const)[(f >> 5) % 4]);
        if (f === 120) { g.frightT = 4; g.frightLen = 5; for (const gh of g.gs) gh.fright = gh.mode === 'out'; }
        if (f === 250) { g.fruit = { kind: lv % 8, t: 5 }; g.pops.push({ x: 100, y: 100, text: '400', t: 0, col: '#fff' }); }
        v.draw(shared, 900, 1000, g, 7, f / 60); g.events.length = 0;
      }
      g.phase = 'dying'; g.phaseT = 0; for (let f = 0; f < 60; f++) { g.phaseT += 1 / 30; v.draw(shared, 900, 1000, g, 7, f / 60); }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('qila defence', async () => {
    const { newGame, step, build, startWave, upgrade, TOWER_KINDS } = await import('../src/games/qila-defence/engine');
    const { View } = await import('../src/games/qila-defence/view');
    for (let m = 0; m < 3; m++) for (const [w, h] of [[1280, 720], [430, 860]]) {
      const g = newGame(m, 1, 2), v = new View();
      g.gold = 5000;
      let k = 0;
      for (let y = 0; y < 12 && k < 10; y += 2) for (let x = 1; x < 18 && k < 10; x += 3) { const t = build(g, TOWER_KINDS[k % 5], x, y); if (t) { upgrade(g, t); k++; } }
      g.wave = 9; startWave(g);
      for (let f = 0; f < 900; f++) { step(g, 1 / 60); if (f % 3 === 0) v.draw(shared, w, h, g, f / 60, { sel: g.towers[0] ?? null, hover: [3, 3], place: 'cannon', bar: 80 }); g.events.length = 0; }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('gulel', async () => {
    const { LEVELS, newGame, step, release, ability } = await import('../src/games/gulel/engine');
    const { View } = await import('../src/games/gulel/view');
    for (let i = 0; i < LEVELS.length; i += 2) for (const [w, h] of [[1280, 720], [430, 860]]) {
      const g = newGame(i, 1, 1), v = new View();
      for (let f = 0; f < 700; f++) {
        if (g.phase === 'aim' && !g.pull) g.pull = { x: -1.1 - (f % 3) * 0.1, y: -0.5 };
        if (g.phase === 'aim' && f % 40 === 0) release(g);
        if (g.phase === 'fly' && g.phaseT > 0.6) ability(g);
        step(g, 1 / 60); v.draw(shared, w, h, g, f / 60, 1 / 60, null); g.events.length = 0;
      }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('sun temple', async () => {
    const { LEVELS, newGame, step, fire, swap, aimAt, at } = await import('../src/games/sun-temple/engine');
    const { View } = await import('../src/games/sun-temple/view');
    for (let i = 0; i < LEVELS.length; i++) for (const [w, h] of [[1280, 720], [430, 860]]) {
      const g = newGame(i % 3, 3, i), v = new View();
      for (let f = 0; f < 900; f++) {
        if (g.phase === 'play' && f % 9 === 0 && g.balls.length) { const b = g.balls[(f * 7) % g.balls.length], [x, y] = at(g.track, b.s); aimAt(g, x, y); fire(g); }
        if (f % 61 === 0) swap(g);
        if (f === 300 && g.balls[2]) g.balls[2].power = (['slow', 'reverse', 'bomb'] as const)[i % 3];
        step(g, 1 / 60); v.draw(shared, w, h, g, f / 60); g.events.length = 0;
      }
      g.phase = 'lose'; g.phaseT = 0; for (let f = 0; f < 60; f++) { step(g, 1 / 60); v.draw(shared, w, h, g, f / 60); }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
});
