/** Rapid Run — whitewater kayaking. Paddle down a river whose current speeds up in the narrows,
 *  swirls back in the eddies behind rocks and the banks, and piles up into waves. Slalom: take the
 *  gates in order — green ones going downstream, red ones by paddling back up through them from the
 *  eddy below — with 2 seconds for touching a pole and 50 for missing a gate. Or race three other
 *  kayakers to the bottom. Metres; y runs downstream. */
export interface RiverDef { name: string; place: string; seed: number; len: number; width: number; wig: number; flow: number }
export const RIVERS: RiverDef[] = [
  { name: 'Barapole', place: 'Coorg, Karnataka — a lively river through the coffee hills.', seed: 11, len: 420, width: 20, wig: 1, flow: 2.4 },
  { name: 'Ganga at Shivpuri', place: 'Rishikesh — big wide rapids and long eddies.', seed: 23, len: 520, width: 26, wig: 0.8, flow: 2.9 },
  { name: 'Teesta Gorge', place: 'Sikkim — a narrow, twisting gorge with fast water.', seed: 37, len: 480, width: 16, wig: 1.35, flow: 3.3 },
];
export interface Rock { x: number; y: number; r: number }
export interface Gate { y: number; x1: number; x2: number; up: boolean; n: number }
export interface River { def: RiverDef; rocks: Rock[]; gates: Gate[]; trees: { x: number; y: number; r: number; v: number }[] }
export interface Boat { id: number; name: string; color: string; x: number; y: number; a: number; u: number; v: number; w: number; stroke: number; side: -1 | 1; queue: -1 | 0 | 1; ai: boolean; done: number; gate: number; pen: number; touched: Set<number>; missed: number; skill: number; hit: number; lastY: number; stuck: number; best: number; bestT: number }
export interface Pad { left: boolean; right: boolean; fwd: boolean; back: boolean }
export interface Race { river: River; mode: 'slalom' | 'race'; boats: Boat[]; t: number; phase: 'count' | 'go' | 'done'; events: string[]; fx: { k: 'splash' | 'bump'; x: number; y: number }[]; prev: Pad; seed: number; diff: number }

const wrapA = (a: number) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
/** the river's centre line and half-width at a distance y downstream */
export function centre(d: RiverDef, y: number) { const k = d.wig, s = d.seed; return Math.sin(y / 37 + s) * 9 * k + Math.sin(y / 17 + s * 2.1) * 3.5 * k + Math.sin(y / 91 + s * 0.7) * 14 * k; }
export function half(d: RiverDef, y: number) { return d.width / 2 * (0.82 + 0.28 * Math.sin(y / 29 + d.seed * 1.7) + 0.12 * Math.sin(y / 11 + d.seed)); }

export function buildRiver(d: RiverDef): River {
  const r = rng(d.seed * 977), rocks: Rock[] = [], gates: Gate[] = [], trees: River['trees'] = [];
  for (let y = 30; y < d.len - 20; y += 9 + r() * 12) {
    const c = centre(d, y), h = half(d, y), x = c + (r() - 0.5) * h * 1.5, rad = 0.6 + r() * 1.3;
    if (Math.abs(x - c) < h - rad - 1.5) rocks.push({ x, y, r: rad });
  }
  // gates: mostly downstream; upstream ones hang in the eddy just below a rock or the inside of a bend
  let n = 1;
  for (let y = 40; y < d.len - 30; y += 26 + r() * 10) {
    const c = centre(d, y), h = half(d, y), up = n % 4 === 3;
    if (up) {
      const rock = rocks.find((k) => k.y < y && k.y > y - 14 && k.r > 0.9);
      if (rock) { const gx = rock.x, gy = rock.y + rock.r + 3.2; gates.push({ y: gy, x1: gx - 1.9, x2: gx + 1.9, up: true, n: n++ }); continue; }
    }
    const off = (r() - 0.5) * h * 0.9, gx = c + off;
    // keep gates clear of rocks
    if (rocks.some((k) => Math.abs(k.y - y) < 3 && Math.abs(k.x - gx) < k.r + 2.6)) { rocks.splice(rocks.findIndex((k) => Math.abs(k.y - y) < 3 && Math.abs(k.x - gx) < k.r + 2.6), 1); }
    gates.push({ y, x1: gx - 2.0, x2: gx + 2.0, up: false, n: n++ });
  }
  for (let i = 0; i < d.len / 2.2; i++) { const y = -30 + r() * (d.len + 60), side = r() < 0.5 ? -1 : 1, x = centre(d, y) + side * (half(d, y) + 3 + r() * 22); trees.push({ x, y, r: 1.6 + r() * 2.6, v: r() }); }
  return { def: d, rocks, gates, trees };
}

/** the water's velocity at a point: fastest mid-river and in the narrows, slack by the banks, and
 *  turning back upstream in the shelter below rocks */
export function flow(rv: River, x: number, y: number): [number, number] {
  const d = rv.def, c = centre(d, y), h = half(d, y), u = (x - c) / h;
  const narrow = (d.width / 2) / h;
  let vy = d.flow * narrow * Math.max(0, 1 - u * u * 0.85), vx = (centre(d, y + 2) - centre(d, y - 2)) / 4 * vy;
  if (Math.abs(u) > 0.84) vy -= d.flow * 0.32 * (Math.abs(u) - 0.84) / 0.16; // eddies along the banks
  for (const k of rv.rocks) {
    const dy = y - k.y; if (dy < -k.r * 2 || dy > k.r * 6) continue;
    const dx = x - k.x, dd = Math.hypot(dx, dy);
    if (dd < k.r * 2.2 && dy < 0) { vx += (dx / dd) * d.flow * 0.6; } // water splits round the front of the rock
    if (dy > 0 && Math.abs(dx) < k.r * (1 + dy * 0.12)) { const e = Math.max(0, 1 - dy / (k.r * 6)); vy -= (vy + d.flow * 0.22) * e * 0.9; vx -= dx * 0.15 * e; }
  }
  return [vx, vy];
}

export function newRace(riverIndex: number, mode: 'slalom' | 'race', diff = 1, seed = 1): Race {
  const river = buildRiver(RIVERS[riverIndex]), d = river.def;
  const names: [string, string][] = mode === 'race' ? [['You', '#e5534b'], ['Asha', '#e3b341'], ['Tenzing', '#3fb950'], ['Meera', '#58a6ff']] : [['You', '#e5534b']];
  const r = rng(seed);
  const boats: Boat[] = names.map(([name, color], i) => ({ id: i, name, color, x: centre(d, 6) + (i - (names.length - 1) / 2) * 3.2, y: 6 - (i % 2) * 1.5, a: 0, u: 0, v: 0, w: 0, stroke: 0, side: 1, queue: -1, ai: i > 0, done: 0, gate: 0, pen: 0, touched: new Set(), missed: 0, skill: (0.86 + r() * 0.06) * (0.92 + 0.06 * diff), hit: 0, lastY: 6, stuck: 0, best: 6, bestT: 0 }));
  return { river, mode, boats, t: 0, phase: 'count', events: [], fx: [], prev: { left: false, right: false, fwd: false, back: false }, seed, diff };
}

// ------------------------------------------------------------------ paddling
const STROKE = 0.42, THRUST = 3.6, TURN = 1.9;
function paddle(rc: Race, b: Boat, pad: Pad, prev: Pad, dt: number) {
  // a stroke on one side drives the boat on and turns it away from that side; alternate to go straight
  if (b.stroke <= 0) {
    // the keys turn the bow towards that side of the screen: facing downstream that means a stroke on
    // the boat's other side
    const forLeft: -1 | 1 = Math.cos(b.a) >= 0 ? -1 : 1;
    let side: -1 | 0 | 1 = 0;
    if (b.queue !== -1) { side = b.queue === 0 ? forLeft : (-forLeft as -1 | 1); b.queue = -1; }
    else if (pad.left) side = forLeft; else if (pad.right) side = -forLeft as -1 | 1; else if (pad.fwd) side = (-b.side) as -1 | 1;
    if (side && !pad.back) { b.side = side as -1 | 1; b.stroke = STROKE; rc.fx.push({ k: 'splash', x: b.x - Math.cos(b.a) * side * 1.1, y: b.y + Math.sin(b.a) * side * 1.1 }); if (!b.ai) rc.events.push('stroke'); }
  } else {
    if (pad.left && !prev.left) b.queue = 0; else if (pad.right && !prev.right) b.queue = 1;
  }
  if (b.stroke > 0) {
    const k = Math.sin((1 - b.stroke / STROKE) * Math.PI) * dt * (b.ai ? b.skill : 1);
    const forLeft = Math.cos(b.a) >= 0 ? -1 : 1, same = (pad.left && b.side === forLeft) || (pad.right && b.side === -forLeft);
    b.u += THRUST * k * (same && !pad.fwd ? 0.75 : 1.15);
    b.w += b.side * TURN * k * (same && !pad.fwd ? 1.6 : 0.55);
    b.stroke -= dt;
  }
  if (pad.back) { const forLeft = Math.cos(b.a) >= 0 ? -1 : 1; b.u -= 2.6 * dt; if (pad.left) b.w -= forLeft * 1.4 * dt; if (pad.right) b.w += forLeft * 1.4 * dt; }
}
function steer(rc: Race, b: Boat): Pad {
  const rv = rc.river, d = rv.def, pad: Pad = { left: false, right: false, fwd: false, back: false };
  // pinned on a rock or the bank: back off and point the bow at the middle of the river
  if (b.stuck > 0) {
    b.stuck -= 1 / 60;
    const c = centre(d, b.y), toCentre = Math.atan2(c - b.x, 4), err = wrapA(toCentre - b.a);
    pad.back = b.stuck > 0.7; const key = Math.cos(b.a) >= 0 ? (err > 0 ? 'right' : 'left') : (err > 0 ? 'left' : 'right'); if (Math.abs(err) > 0.3) pad[key] = true; else pad.fwd = true;
    return pad;
  }
  // aim at the next gate in slalom, otherwise at the fastest water a little way down
  let tx: number, ty: number;
  const g = rc.mode === 'slalom' ? rv.gates[b.gate] : undefined;
  if (g) {
    tx = (g.x1 + g.x2) / 2; ty = !g.up ? g.y + 2 : b.y < g.y + 2.6 ? g.y + 5 : g.y - 3;
    // allow for the drift of the current on the way there
    const [fx, fy] = flow(rv, b.x, b.y), tt = Math.max(0.2, Math.abs(ty - b.y) / Math.max(1.5, Math.abs(fy) + 2.5));
    if (!g.up || b.y < g.y + 2.6) tx -= fx * tt * 0.8;
    if (!g.up && b.y < g.y && g.y - b.y < 10 && Math.abs(b.x - tx) > 1.2 + (g.y - b.y) * 0.35) { const err0 = wrapA(Math.atan2(tx - b.x, 1) - b.a); pad.back = true; const key = Math.cos(b.a) >= 0 ? (err0 > 0 ? 'right' : 'left') : (err0 > 0 ? 'left' : 'right'); pad[key] = true; return pad; }
  }
  else { ty = b.y + 9; tx = centre(d, ty); const rock = rv.rocks.find((k) => k.y > b.y && k.y < b.y + 12 && Math.abs(k.x - tx) < k.r + 2.5); if (rock) tx = rock.x + (tx > rock.x ? 1 : -1) * (rock.r + 2.8); }
  const want = Math.atan2(tx - b.x, ty - b.y), err = wrapA(want - b.a);
  // turning the bow towards +x: facing downstream that is the right key, facing upstream the left
  const toPlus = err > 0 ? 1 : -1, key = Math.cos(b.a) >= 0 ? (toPlus > 0 ? 'right' : 'left') : (toPlus > 0 ? 'left' : 'right');
  if (Math.abs(err) > 0.25) pad[key] = true; else pad.fwd = true;
  return pad;
}

// ------------------------------------------------------------------ the step
export function step(rc: Race, dt: number, you: Pad) {
  rc.t += dt;
  if (rc.phase === 'count') { if (rc.t >= 3) { rc.phase = 'go'; rc.t = 0; rc.events.push('go'); } return; }
  if (rc.phase === 'done') return;
  const rv = rc.river, d = rv.def;
  for (const b of rc.boats) {
    if (b.done) { b.u *= 0.95; }
    const pad = b.done ? { left: false, right: false, fwd: false, back: false } : b.ai ? steer(rc, b) : you;
    paddle(rc, b, pad, b.ai ? { left: false, right: false, fwd: false, back: false } : rc.prev, dt);
    // hull: forward motion glides, sideways slips are damped hard, spin is damped
    b.u *= Math.exp(-0.42 * dt); b.v *= Math.exp(-3.2 * dt); b.w *= Math.exp(-2.6 * dt);
    b.u = Math.max(-1.5, Math.min(4.2, b.u));
    b.a = wrapA(b.a + b.w * dt);
    const [fx, fy] = flow(rv, b.x, b.y), sa = Math.sin(b.a), ca = Math.cos(b.a);
    // the current also turns a boat that sits across it
    b.w += (fx * ca - fy * sa) * 0.04 * dt;
    b.lastY = b.y;
    b.x += fx * dt + (sa * b.u + ca * b.v) * dt; b.y += fy * dt + (ca * b.u - sa * b.v) * dt;
    // the banks and the rocks
    const c = centre(d, b.y), h = half(d, b.y);
    if (Math.abs(b.x - c) > h - 0.7) { b.x = c + Math.sign(b.x - c) * (h - 0.7); b.v = -b.v * 0.3; b.u *= 0.8; if (b.hit <= 0) { rc.events.push(b.ai ? 'bumpAi' : 'bank'); rc.fx.push({ k: 'bump', x: b.x, y: b.y }); if (b.ai) b.stuck = 0.6; } b.hit = 0.4; }
    for (const k of rv.rocks) { const dx = b.x - k.x, dy = b.y - k.y, dd = Math.hypot(dx, dy), min = k.r + 0.55; if (dd < min && dd > 0) { b.x = k.x + (dx / dd) * min; b.y = k.y + (dy / dd) * min; b.u *= 0.6; if (b.hit <= 0) { b.w += (dx > 0 ? 1 : -1) * 0.8; rc.events.push(b.ai ? 'bumpAi' : 'rock'); rc.fx.push({ k: 'bump', x: b.x, y: b.y }); if (b.ai) b.stuck = 0.6; } b.hit = 0.4; } }
    b.hit -= dt;
    if (b.ai && !b.done) { if (b.y > b.best + 0.5) { b.best = b.y; b.bestT = rc.t; } else if (rc.t - b.bestT > 2.5 && !(rc.mode === 'slalom' && rv.gates[b.gate]?.up && b.y > rv.gates[b.gate].y - 6)) { b.stuck = 1.4; b.bestT = rc.t; } }
    // gates, in order
    if (rc.mode === 'slalom' && !b.done) {
      const g = rv.gates[b.gate];
      if (g) {
        for (const px of [g.x1, g.x2]) if (Math.hypot(b.x - px, b.y - g.y) < 0.75 && !b.touched.has(g.n)) { b.touched.add(g.n); b.pen += 2; rc.events.push('touch'); }
        const crossedDown = b.lastY < g.y && b.y >= g.y, crossedUp = b.lastY > g.y && b.y <= g.y, between = b.x > g.x1 && b.x < g.x2;
        if (between && ((crossedDown && !g.up) || (crossedUp && g.up))) { b.gate++; rc.events.push('gate'); }
        else if ((b.y > g.y + (g.up ? 14 : 5) && (!g.up || b.y > (rv.gates[b.gate + 1]?.y ?? Infinity) - 2)) || (b.ai && rc.t - b.bestT > 20 && g.up)) { b.gate++; b.pen += 50; b.missed++; b.bestT = rc.t; rc.events.push('miss'); }
      }
    }
    if (!b.done && b.y >= d.len) { b.done = rc.t; if (!b.ai) rc.events.push('finish'); if (rc.mode === 'slalom') { b.pen += 50 * (rv.gates.length - b.gate); b.missed += rv.gates.length - b.gate; b.gate = rv.gates.length; } }
  }
  // boats bump each other
  for (const a of rc.boats) for (const c of rc.boats) if (a.id < c.id) { const dx = c.x - a.x, dy = c.y - a.y, dd = Math.hypot(dx, dy); if (dd < 1.4 && dd > 0) { const p = (1.4 - dd) / 2; a.x -= (dx / dd) * p; a.y -= (dy / dd) * p; c.x += (dx / dd) * p; c.y += (dy / dd) * p; } }
  rc.prev = { ...you };
  const me = rc.boats[0];
  if (me.done && (rc.mode === 'slalom' || rc.boats.every((b) => b.done) || rc.t - me.done > 12)) rc.phase = 'done';
}
export const total = (b: Boat) => (b.done ? b.done + b.pen : Infinity);
export const fmt = (s: number) => (isFinite(s) ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}` : '—');
