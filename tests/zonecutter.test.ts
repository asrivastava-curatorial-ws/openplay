/** Zone Cutter 3D: every Classic level and Challenge can be cleared (a planning bot flies straight cuts
 *  with the monsters frozen), the rules hold, and random play never breaks the game. */
import { describe, expect, it } from 'vitest';
import { BORDER, GH, GW, LAND, SEA, inner, newGame, pct, steer, step, type Game, type Mode } from '../src/games/zone-cutter-3d/engine';
import { CHALLENGES, CLASSIC_LEVELS, MON_INFO, classicDef } from '../src/games/zone-cutter-3d/levels';

const STEP = 1 / 12 + 1e-4;
function gain(g: Game, ray: number[]) {
  const grid = g.grid.slice();
  for (const i of ray) grid[i] = LAND;
  const reach = new Uint8Array(GW * GH), st: number[] = [];
  for (const m of g.mons) if (!m.land) { const i = Math.round(m.y) * GW + Math.round(m.x); if (grid[i] === SEA) { reach[i] = 1; st.push(i); } }
  while (st.length) { const i = st.pop()!, x = i % GW; for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && grid[j] === SEA && !reach[j]) { reach[j] = 1; st.push(j); } }
  let n = ray.length;
  for (let i = 0; i < GW * GH; i++) if (grid[i] === SEA && !reach[i]) n++;
  return n;
}
/** how many separate stretches of sea would hold monsters after this cut */
function parts(g: Game, ray: number[]) {
  const grid = g.grid.slice();
  for (const i of ray) grid[i] = LAND;
  const lab = new Int32Array(GW * GH).fill(-1), seen = new Set<number>();
  let next = 0;
  for (const m of g.mons) if (!m.land) {
    const s0 = Math.round(m.y) * GW + Math.round(m.x);
    if (grid[s0] !== SEA) continue;
    if (lab[s0] < 0) { const id = next++, st = [s0]; lab[s0] = id; while (st.length) { const i = st.pop()!, x = i % GW; for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && grid[j] === SEA && lab[j] < 0) { lab[j] = id; st.push(j); } } }
    seen.add(lab[s0]);
  }
  return seen.size;
}
function path(g: Game, to: number): number[] | null {
  const from = g.py * GW + g.px, prev = new Int32Array(GW * GH).fill(-1), q = [from];
  prev[from] = from;
  const bad = (i: number) => g.mons.some((m) => m.land && Math.hypot(m.x - (i % GW), m.y - Math.floor(i / GW)) < 1.05);
  while (q.length) {
    const i = q.shift()!;
    if (i === to) break;
    const x = i % GW;
    for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && prev[j] < 0 && g.grid[j] === LAND && !bad(j)) { prev[j] = i; q.push(j); }
  }
  if (prev[to] < 0) return null;
  const out: number[] = [];
  for (let i = to; i !== from; i = prev[i]) out.push(i);
  return out.reverse();
}
function go(g: Game, i: number) { steer(g, [(i % GW) - g.px, Math.floor(i / GW) - g.py], false); g.acc = 0; step(g, STEP); for (const e of g.events) if (e.k === "die" && process.env.VERBOSE) console.log("died:", e.why, e.x, e.y); g.events.length = 0; }
function bot(g: Game) {
  let moves = 0;
  for (let iter = 0; iter < 300 && g.state === 'play'; iter++) {
    g.fx.freeze = 1e9; g.time = Infinity;
    const cands: { from: number; ray: number[]; d: number[] }[] = [];
    // only land we can get to without flying
    const reach = new Uint8Array(GW * GH), q = [g.py * GW + g.px];
    reach[q[0]] = 1;
    const nearMine = (i: number) => g.mons.some((m) => m.land && Math.hypot(m.x - (i % GW), m.y - Math.floor(i / GW)) < 1.05);
    while (q.length) { const i = q.pop()!, x = i % GW; for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && !reach[j] && g.grid[j] === LAND && !nearMine(j)) { reach[j] = 1; q.push(j); } }
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (g.grid[y * GW + x] !== LAND || !reach[y * GW + x]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let cx = x + dx, cy = y + dy;
        const ray: number[] = [];
        while (cx >= 0 && cy >= 0 && cx < GW && cy < GH && g.grid[cy * GW + cx] === SEA) { ray.push(cy * GW + cx); cx += dx; cy += dy; }
        if (!ray.length || cx < 0 || cy < 0 || cx >= GW || cy >= GH || g.grid[cy * GW + cx] !== LAND || nearMine(cy * GW + cx)) continue;
        if (ray.some((i) => g.mons.some((m) => !m.land && Math.hypot(m.x - (i % GW), m.y - Math.floor(i / GW)) < m.r + 1.1))) continue;
        cands.push({ from: y * GW + x, ray, d: [dx, dy] });
      }
    }
    if (!cands.length) return { ok: false, moves, why: 'no cuts' };
    // sample candidates and take the best gain for the distance flown (all of them if sampling finds nothing)
    let best: (typeof cands)[0] | null = null, bs = -Infinity;
    const pick = (c: (typeof cands)[0]) => {
      const n = gain(g, c.ray);
      if (n <= c.ray.length) return;
      const sc = n - c.ray.length * 0.5 - Math.abs((c.from % GW) - g.px) * 0.05 - Math.abs(Math.floor(c.from / GW) - g.py) * 0.05;
      if (sc > bs) { bs = sc; best = c; }
    };
    for (let k = 0; k < 60; k++) pick(cands[Math.floor(Math.random() * cands.length)]);
    if (!best) for (const c of cands) pick(c);
    if (!best) {
      // nothing to gain yet: split a stretch of sea so its monsters end up apart
      const now = parts(g, []);
      let bl = Infinity;
      for (const c of cands) if (c.ray.length < bl && parts(g, c.ray) > now) { bl = c.ray.length; best = c; }
    }
    if (!best) {
      // try some L-shaped cuts: out, then turn and fly to land
      const safe = (i: number) => g.grid[i] === SEA && !g.mons.some((m) => !m.land && Math.hypot(m.x - (i % GW), m.y - Math.floor(i / GW)) < m.r + 1.1);
      for (let k = 0; k < 700; k++) {
        const c = cands[Math.floor(Math.random() * cands.length)], len = 1 + Math.floor(Math.random() * c.ray.length);
        const turn = Math.random() < 0.5 ? [c.d[1], c.d[0]] : [-c.d[1], -c.d[0]], ray = c.ray.slice(0, len);
        let cx = (ray[len - 1] % GW) + turn[0], cy = Math.floor(ray[len - 1] / GW) + turn[1], ok = true;
        while (cx >= 0 && cy >= 0 && cx < GW && cy < GH && g.grid[cy * GW + cx] === SEA) { if (!safe(cy * GW + cx)) { ok = false; break; } ray.push(cy * GW + cx); cx += turn[0]; cy += turn[1]; }
        if (!ok || cx < 0 || cy < 0 || cx >= GW || cy >= GH || g.grid[cy * GW + cx] !== LAND || ray.length === len || nearMine(cy * GW + cx)) continue;
        const n = gain(g, ray);
        if (n > ray.length && n - ray.length * 0.5 > bs) { bs = n - ray.length * 0.5; best = { from: c.from, ray, d: turn }; }
      }
    }
    if (!best) return { ok: false, moves, why: 'no useful cuts' };
    for (let k = 0; k < 0; k++) {
      const c = cands[Math.floor(Math.random() * cands.length)], n = gain(g, c.ray);
      if (n <= c.ray.length) continue;
      const sc = n - c.ray.length * 0.5 - Math.abs((c.from % GW) - g.px) * 0.05 - Math.abs(Math.floor(c.from / GW) - g.py) * 0.05;
      if (sc > bs) { bs = sc; best = c; }
    }
    const p = path(g, best!.from);
    if (!p) continue;
    for (const i of p) { go(g, i); moves++; }
    const b: (typeof cands)[0] = best!;
    for (const i of b.ray) { go(g, i); moves++; if (g.state !== 'play') break; }
    if (g.state === 'play') { go(g, b.ray[b.ray.length - 1] + b.d[1] * GW + b.d[0]); moves++; }
  }
  return { ok: g.state === 'clear', moves, why: g.state };
}
function level(mode: Mode, n: number) {
  const g = newGame(mode, { seed: 99 + n, level: n });
  g.state = 'play'; g.events.length = 0;
  return g;
}

describe('zone cutter 3d', () => {
  it('every challenge can be cleared', () => {
    for (let n = 1; n <= CHALLENGES.length; n++) {
      const g = level('challenge', n), want = Object.values(CHALLENGES[n - 1].mons).reduce((a, b) => a + (b || 0), 0);
      expect(g.mons.length + g.pend.length, `${n} spawns`).toBe(want);
      const r = bot(g);
      if (process.env.VERBOSE) console.log('challenge', n, CHALLENGES[n - 1].name, r.ok, r.moves, Math.round(pct(g) * 100));
      expect(r.ok, `challenge ${n} ${CHALLENGES[n - 1].name}: ${r.why}`).toBe(true);
    }
  });
  it('every classic level can be cleared', () => {
    for (let n = 1; n <= CLASSIC_LEVELS; n++) {
      const g = level('classic', n), d = classicDef(n), want = Object.values(d.mons).reduce((a, b) => a + (b || 0), 0);
      expect(g.mons.length + g.pend.length, `${n} spawns`).toBe(want);
      const r = bot(g);
      if (process.env.VERBOSE) console.log('classic', n, r.ok, r.moves, Math.round(pct(g) * 100));
      expect(r.ok, `classic ${n}: ${r.why}`).toBe(true);
    }
  });
  it('a ball on your trail costs a life and wipes the trail', () => {
    const g = newGame('classic', { seed: 1 });
    g.state = 'play';
    g.mons = [{ k: 'ball', x: GW / 2, y: 6, vx: 0, vy: -1, r: MON_INFO.ball.r, land: false, air: false, cool: 0, id: 1, cx: 0, cy: 0, nx: 0, ny: 0, roll: 1, drop: 0, alt: 0, phase: 'cruise', pt: 9, tx: 0, ty: 0 }];
    steer(g, [0, 1], false);
    for (let k = 0; k < 120 && g.state === 'play'; k++) step(g, 1 / 60);
    expect(g.lives).toBe(2);
    expect(g.trail.length).toBe(0);
  });
  it('random flying never breaks anything', () => {
    for (const mode of ['classic', 'trial', 'survival'] as Mode[]) {
      const g = newGame(mode, { seed: 7, level: mode === 'classic' ? 12 : 1 });
      for (let k = 0; k < 6000 && g.state !== 'over'; k++) {
        if (k % 20 === 0) steer(g, ([[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]] as [number, number][])[k % 5], false);
        step(g, 1 / 60);
        for (const m of g.mons) expect(Number.isFinite(m.x) && Number.isFinite(m.y)).toBe(true);
        g.events.length = 0;
      }
      expect(g.t).toBeGreaterThan(0);
      expect(g.claimed).toBeGreaterThanOrEqual(0);
    }
  });
  it('the rim is always safe: flying round the edge never costs a life', () => {
    const boards: [Mode, number][] = [...Array.from({ length: 24 }, (_, i) => ['classic', i + 1] as [Mode, number]), ['challenge', 21], ['challenge', 30], ['survival', 6]];
    for (const [mode, n] of boards) {
      const g = newGame(mode, { seed: 5 + n, level: n });
      // claim a strip first so the cubes have land to roll on, then circle the rim for two minutes
      g.state = 'play'; g.events.length = 0;
      let dir: [number, number] = [1, 0];
      for (let k = 0; k < 60 * 120 && (g.state as string) !== "over"; k++) {
        if (g.state === 'play') expect(g.grid[g.py * GW + g.px], 'on land').toBe(LAND);
        if (g.py === 0) dir = g.px === GW - 1 ? [0, 1] : [1, 0]; else if (g.px === GW - 1) dir = g.py === GH - 1 ? [-1, 0] : [0, 1];
        else if (g.py === GH - 1) dir = g.px === 0 ? [0, -1] : [-1, 0]; else if (g.px === 0) dir = [0, -1]; else dir = [0, -1];
        steer(g, dir, false); step(g, 1 / 60);
        for (const e of g.events) if (e.k === 'die') throw new Error(`${mode} ${n}: ${e.why} at ${e.x},${e.y}`);
        g.events.length = 0;
        if (g.time < 5) g.time = 100;
      }
    }
  });
  it('land cubes drop in on claimed land and never leave it', () => {
    const g = newGame('classic', { seed: 3, level: 4 });
    g.state = 'play'; g.events.length = 0;
    expect(g.pend).toEqual(['mine']);
    // claim the top third of the sea in one sweep with the balls kept out of the way
    for (const m of g.mons) if (!m.land) { m.y = GH - 6; m.x = GW / 2 + (m.vx > 0 ? 6 : -6); }
    const y = 14;
    g.px = 1; g.py = y; g.prev = [1, y]; g.fx.freeze = 99;
    for (let x = 2; x <= GW - 2 && g.state === 'play'; x++) { steer(g, [1, 0], false); g.acc = 0; step(g, 1 / 12 + 1e-4); g.events.length = 0; }
    g.fx.freeze = 0;
    expect(pct(g)).toBeGreaterThan(0.25);
    let dropped = false;
    for (let k = 0; k < 60 * 30 && (g.state as string) !== "over"; k++) {
      steer(g, [0, 0], false); step(g, 1 / 60);
      for (const e of g.events) if (e.k === 'drop') dropped = true;
      g.events.length = 0;
      if (g.time < 5) g.time = 100;
      for (const m of g.mons) if (m.land && m.drop <= 0) {
        expect(inner(m.cx, m.cy) && g.grid[m.cy * GW + m.cx] === LAND, `cube at ${m.cx},${m.cy}`).toBe(true);
        expect(inner(m.nx, m.ny) && g.grid[m.ny * GW + m.nx] === LAND, `cube heading to ${m.nx},${m.ny}`).toBe(true);
      }
    }
    expect(dropped).toBe(true);
    expect(g.pend.length).toBe(0);
    expect(g.mons.some((m) => m.land && m.cy >= BORDER && m.cy < y)).toBe(true);
  });
  it('a diving drone gets a cutter parked on the land, but not one on the rim', () => {
    for (const rim of [false, true]) {
      const g = newGame('free', { seed: 4, free: { mons: { ball: 1, flyer: 1 }, speed: 1, goal: 0.75, timer: false, theme: 0 } });
      g.state = 'play'; g.events.length = 0;
      // some claimed land to park on
      for (let y = BORDER; y < 12; y++) for (let x = BORDER; x < GW - BORDER; x++) g.grid[y * GW + x] = LAND;
      for (const m of g.mons) if (!m.air) { m.x = GW / 2; m.y = GH - 6; }
      g.px = 20; g.py = rim ? 1 : 6; g.prev = [g.px, g.py];
      const d = g.mons.find((m) => m.air)!;
      d.pt = 0.1;
      let locked = false;
      for (let k = 0; k < 60 * 6 && g.lives === 3; k++) { step(g, 1 / 60); for (const e of g.events) if (e.k === 'lock') locked = true; g.events.length = 0; if (rim) { g.px = 20; g.py = 1; } }
      expect(g.lives, rim ? 'safe on the rim' : 'hit on the land').toBe(rim ? 3 : 2);
      expect(locked).toBe(!rim);
    }
  });
});
