/** Turbo Tracks — rules and physics for a top-down circuit racer: six cars, arcade handling with
 *  drifting, grip that depends on the ground, nitro boosts, bumping, laps, positions and computer
 *  drivers that read the road ahead. Deterministic for a seed. */
import { TRACKS, type Theme, type TrackDef } from './tracks';

export interface Sample { x: number; y: number; tx: number; ty: number; nx: number; ny: number; k: number; s: number }
export interface Deco { x: number; y: number; k: string; r: number; rot: number; v: number }
export interface Track { def: TrackDef; pts: Sample[]; len: number; w: number; ice: { x: number; y: number; r: number }[]; lamps: { x: number; y: number }[]; deco: Deco[]; box: [number, number, number, number]; grid: Map<number, number[]> }
export interface Car {
  id: number; name: string; color: string; x: number; y: number; a: number; vx: number; vy: number; steer: number; idx: number; prog: number; lap: number; finished: number;
  nitro: number; boost: number; ai: boolean; skill: number; lane: number; laneT: number; ground: 'road' | 'off' | 'ice'; slip: number; best: number; lapStart: number; laps: number[];
  braking: boolean; wrong: number; place: number; lost: number; hit: number; thr: number;
}
export interface Controls { up: boolean; down: boolean; left: boolean; right: boolean; nitro: boolean }
export interface Skid { x1: number; y1: number; x2: number; y2: number; t: number }
export interface Race { track: Track; cars: Car[]; t: number; phase: 'count' | 'race' | 'done'; laps: number; events: string[]; skids: Skid[]; fx: { k: 'dust' | 'smoke' | 'spark' | 'nitro'; x: number; y: number; a: number; c?: string }[]; seed: number; diff: number; order: number[]; doneAt: number }

const SAMPLE = 8, VMAX = 560, ACC = 430, BRAKE = 950, REV = 150;
export const CAR_L = 28, CAR_W = 15;
const GROUND: Record<Theme, { off: number; offGrip: number; grip: number }> = {
  park: { off: 250, offGrip: 5, grip: 9 }, city: { off: 230, offGrip: 5.5, grip: 9.5 }, desert: { off: 180, offGrip: 4, grip: 8.5 },
  snow: { off: 210, offGrip: 3, grip: 6.5 }, night: { off: 230, offGrip: 5, grip: 9 }, gp: { off: 260, offGrip: 5, grip: 10 },
};
export const DRIVERS: [string, string][] = [['You', '#e5534b'], ['Rocket Ravi', '#58a6ff'], ['Lia Swift', '#e3b341'], ['Dev Drift', '#3fb950'], ['Nina Nitro', '#db61a2'], ['Max Throttle', '#f0883e']];

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const wrapA = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/** sample the closed Catmull-Rom curve through the control points every few pixels */
function sampleCurve(cp: [number, number][]): Sample[] {
  const n = cp.length, dense: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p0 = cp[(i - 1 + n) % n], p1 = cp[i], p2 = cp[(i + 1) % n], p3 = cp[(i + 2) % n];
    for (let k = 0; k < 60; k++) {
      const t = k / 60, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  // resample at even spacing
  const out: Sample[] = [];
  let acc = 0, s = 0;
  out.push({ x: dense[0][0], y: dense[0][1], tx: 0, ty: 0, nx: 0, ny: 0, k: 0, s: 0 });
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let left = d, u = 0;
    while (acc + left >= SAMPLE) { const need = SAMPLE - acc; u += need / d; left -= need; acc = 0; s += SAMPLE; out.push({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, tx: 0, ty: 0, nx: 0, ny: 0, k: 0, s }); }
    acc += left;
  }
  if (Math.hypot(out[out.length - 1].x - out[0].x, out[out.length - 1].y - out[0].y) < SAMPLE * 0.6) out.pop();
  const N = out.length;
  for (let i = 0; i < N; i++) {
    const a = out[(i - 1 + N) % N], b = out[(i + 1) % N], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    out[i].tx = dx / l; out[i].ty = dy / l; out[i].nx = -dy / l; out[i].ny = dx / l;
  }
  for (let i = 0; i < N; i++) { const a = out[(i - 2 + N) % N], b = out[(i + 2) % N]; out[i].k = wrapA(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)) / (SAMPLE * 4); }
  return out;
}

const cellOf = (x: number, y: number) => Math.floor(x / 120) * 10007 + Math.floor(y / 120);
export function nearest(tr: Track, x: number, y: number, hint = -1): [number, number] {
  const N = tr.pts.length;
  let best = -1, bd = Infinity;
  if (hint >= 0) for (let j = -24; j <= 48; j++) { const i = (hint + j + N) % N, p = tr.pts[i], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best < 0 || bd > (tr.w * 1.5) ** 2) {
    for (let gx = -2; gx <= 2; gx++) for (let gy = -2; gy <= 2; gy++) for (const i of tr.grid.get(cellOf(x + gx * 120, y + gy * 120)) ?? []) { const p = tr.pts[i], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best < 0) tr.pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } });
  }
  return [best, Math.sqrt(bd)];
}

export function buildTrack(def: TrackDef, seed = 1): Track {
  const pts = sampleCurve(def.pts), N = pts.length, w = def.width;
  const grid = new Map<number, number[]>();
  pts.forEach((p, i) => { const c = cellOf(p.x, p.y); if (!grid.has(c)) grid.set(c, []); grid.get(c)!.push(i); });
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box: [number, number, number, number] = [Math.min(...xs) - 420, Math.min(...ys) - 420, Math.max(...xs) + 420, Math.max(...ys) + 420];
  const tr: Track = { def, pts, len: N * SAMPLE, w, ice: [], lamps: [], deco: [], box, grid };
  const r = rng(seed * 7919 + def.name.length * 131);
  const clear = (x: number, y: number, m: number) => nearest(tr, x, y)[1] > w / 2 + m;
  if (def.theme === 'snow') for (let i = 0; i < 7; i++) { const p = pts[Math.floor(((i + 0.5) / 7) * N)]; tr.ice.push({ x: p.x + p.nx * (r() - 0.5) * w * 0.4, y: p.y + p.ny * (r() - 0.5) * w * 0.4, r: 42 + r() * 26 }); }
  if (def.theme === 'night' || def.theme === 'city') for (let i = 0; i < N; i += 34) { const p = pts[i], sd = (i / 34) % 2 ? 1 : -1; tr.lamps.push({ x: p.x + p.nx * sd * (w / 2 + 24), y: p.y + p.ny * sd * (w / 2 + 24) }); }
  // scenery off the road
  const kinds: Record<Theme, [string, number, number, number][]> = {
    park: [['tree', 22, 40, 260], ['bush', 10, 18, 120], ['pond', 60, 110, 3], ['flowers', 12, 20, 60]],
    city: [['block', 50, 95, 150], ['tree', 16, 24, 50]],
    desert: [['cactus', 8, 13, 120], ['rock', 14, 34, 110], ['dune', 50, 90, 25]],
    snow: [['pine', 16, 30, 260], ['rock', 12, 26, 50], ['snowman', 9, 11, 10]],
    night: [['crate', 22, 34, 120], ['tank', 30, 46, 16], ['bollard', 4, 6, 60]],
    gp: [['tree', 20, 34, 130], ['stand', 60, 90, 6], ['tyres', 9, 12, 90]],
  };
  for (const [k, r0, r1, n] of kinds[def.theme]) {
    let made = 0, tries = 0;
    while (made < n && tries < n * 30) {
      tries++;
      const rad = r0 + r() * (r1 - r0);
      let x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]);
      if (k === 'tyres' || k === 'stand' || k === 'bollard') { // close to the road
        const p = pts[Math.floor(r() * N)], sd = r() < 0.5 ? -1 : 1, off = w / 2 + (k === 'stand' ? 110 : k === 'tyres' ? 36 : 18) + rad;
        x = p.x + p.nx * sd * off; y = p.y + p.ny * sd * off;
        if (!clear(x, y, rad + 4)) continue;
        tr.deco.push({ x, y, k, r: rad, rot: Math.atan2(p.ty, p.tx) + (sd > 0 ? Math.PI : 0), v: r() }); made++;
        continue;
      }
      if (!clear(x, y, rad + (k === 'block' ? 26 : k === 'tyres' || k === 'bollard' ? 4 : 14))) continue;
      if (tr.deco.some((d) => (d.x - x) ** 2 + (d.y - y) ** 2 < (d.r + rad + 4) ** 2)) continue;
      tr.deco.push({ x, y, k, r: rad, rot: r() * Math.PI * 2, v: r() }); made++;
    }
  }
  return tr;
}

export function newRace(trackIndex: number, laps: number, diff = 1, seed = 1, aiOnly = false): Race {
  const track = buildTrack(TRACKS[trackIndex], 1);
  const r = rng(seed);
  const p0 = track.pts[0], N = track.pts.length;
  const order = [1, 2, 3, 4, 0, 5]; // you start fifth
  const cars: Car[] = order.map((who, slot) => {
    const back = 6 + Math.floor(slot / 2) * 7, p = track.pts[(N - back) % N], side = slot % 2 ? 1 : -1;
    const x = p.x + p.nx * side * track.w * 0.22, y = p.y + p.ny * side * track.w * 0.22;
    const [nm, color] = DRIVERS[who];
    return {
      id: who, name: nm, color, x, y, a: Math.atan2(p0.ty, p0.tx), vx: 0, vy: 0, steer: 0, idx: (N - back) % N, prog: -back * SAMPLE, lap: 0, finished: 0,
      nitro: 3, boost: 0, ai: who !== 0 || aiOnly, skill: who === 0 ? 1 : (0.86 + 0.035 * who + r() * 0.02) * (0.9 + 0.1 * diff), lane: (r() - 0.5) * 0.5, laneT: r() * 3, ground: 'road', slip: 0,
      best: 0, lapStart: 0, laps: [], braking: false, wrong: 0, place: slot + 1, lost: 0, hit: 0, thr: 0,
    };
  });
  return { track, cars, t: 0, phase: 'count', laps, events: [], skids: [], fx: [], seed, diff, order: [], doneAt: 0 };
}

// ------------------------------------------------------------------ computer drivers
function drive(rc: Race, c: Car): Controls {
  const tr = rc.track, N = tr.pts.length, sp = Math.hypot(c.vx, c.vy);
  if (rc.t > c.laneT) { c.laneT = rc.t + 2 + ((c.id * 1.7 + rc.t) % 3); c.lane = Math.sin(rc.t * 1.3 + c.id * 2.1) * 0.32; }
  // move over for a car just ahead
  let lane = c.lane;
  for (const o of rc.cars) if (o !== c) { const d = o.prog - c.prog; if (d > 0 && d < 70) { const p = tr.pts[c.idx], side = (o.x - p.x) * p.nx + (o.y - p.y) * p.ny; lane = side > 0 ? -0.33 : 0.33; } }
  const look = Math.round(9 + sp * 0.045), t = tr.pts[(c.idx + look) % N];
  const tx = t.x + t.nx * lane * tr.w, ty = t.y + t.ny * lane * tr.w;
  const err = wrapA(Math.atan2(ty - c.y, tx - c.x) - c.a);
  // plan the speed for the sharpest bend coming up
  let kmax = 0;
  const reach = Math.round(14 + sp * 0.11);
  for (let j = 4; j < reach; j++) kmax = Math.max(kmax, Math.abs(tr.pts[(c.idx + j) % N].k));
  const R = 1 / Math.max(kmax, 1e-4);
  const lead = rc.cars.find((o) => !o.ai);
  const band = lead && !rc.cars.every((o) => o.ai) ? Math.max(-0.05, Math.min(0.07, (lead.prog - c.prog) / 5000)) : 0;
  const vmax = VMAX * c.skill * (1 + band);
  const safe = Math.min(vmax, (3.1 * R) / (1 + 0.0019 * R)) * (tr.def.theme === 'snow' ? 0.86 : 0.97) * (0.92 + c.skill * 0.08);
  const slow = sp > safe * 1.06;
  const straight = kmax < 0.0016 && sp > 300;
  return { up: !slow && sp < safe, down: slow && sp > safe * 1.12, left: err < -0.04, right: err > 0.04, nitro: straight && rc.t > 5 + c.id * 1.3 && c.nitro > 0 && c.boost <= 0 && (rc.t * 7 + c.id * 3.1) % 13 < 0.25 };
}

// ------------------------------------------------------------------ physics
function physics(rc: Race, c: Car, ctl: Controls, dt: number) {
  const tr = rc.track, g = GROUND[tr.def.theme];
  const fx = Math.cos(c.a), fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy, lat = -c.vx * fy + c.vy * fx;
  const [i, dist] = nearest(tr, c.x, c.y, c.idx);
  const on = dist < tr.w / 2 + 2, ice = tr.ice.some((p) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < p.r * p.r);
  c.ground = ice && on ? 'ice' : on ? 'road' : 'off';
  if (ctl.nitro && c.nitro > 0 && c.boost <= 0 && rc.phase === 'race') { c.nitro--; c.boost = 1.7; rc.events.push(c.ai ? 'nitroAi' : 'nitro'); }
  c.boost = Math.max(0, c.boost - dt);
  const top = (c.ground === 'off' ? g.off : VMAX) * (c.boost > 0 ? 1.32 : 1);
  const acc = ACC * (c.boost > 0 ? 1.9 : 1);
  c.braking = false;
  c.thr = ctl.up ? 1 : 0;
  if (ctl.up) fwd += acc * Math.max(0, 1 - fwd / top) * dt + (fwd < 0 ? BRAKE * dt : 0);
  else if (ctl.down) { if (fwd > 10) { fwd -= BRAKE * dt; c.braking = true; } else fwd = Math.max(-REV, fwd - ACC * 0.5 * dt); }
  else fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 90 * dt);
  if (fwd > top) fwd -= Math.min(fwd - top, (c.ground === 'off' ? 700 : 260) * dt);
  // steering: quick at low speed, gentler at speed, reversed when backing up
  const want = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0);
  c.steer += (want - c.steer) * Math.min(1, dt * 10);
  const sp = Math.abs(fwd), turn = c.steer * 3.1 * Math.min(1, sp / 110) * (1 - 0.35 * Math.min(1, sp / VMAX));
  c.a += turn * dt * Math.sign(fwd || 1);
  // sideways grip: the car drifts when the ground is slippery or it turns hard
  const grip = c.ground === 'ice' ? 1.2 : c.ground === 'off' ? g.offGrip : g.grip;
  const slipBefore = Math.abs(lat);
  lat *= Math.exp(-grip * dt);
  c.slip = slipBefore;
  const nfx = Math.cos(c.a), nfy = Math.sin(c.a);
  c.vx = nfx * fwd - nfy * lat; c.vy = nfy * fwd + nfx * lat;
  c.x += c.vx * dt; c.y += c.vy * dt;
  // the edge of the world is a tyre wall
  const [x0, y0, x1, y1] = tr.box;
  if (c.x < x0 || c.x > x1) { c.x = Math.max(x0, Math.min(x1, c.x)); c.vx *= -0.4; c.hit = 0.3; }
  if (c.y < y0 || c.y > y1) { c.y = Math.max(y0, Math.min(y1, c.y)); c.vy *= -0.4; c.hit = 0.3; }
  // solid scenery: blocks, tanks, trees and the like
  for (const d of tr.deco) {
    if (d.k === 'flowers' || d.k === 'dune' || d.k === 'pond') continue;
    const dx = c.x - d.x, dy = c.y - d.y, rr = d.r * (d.k === 'block' ? 1.1 : 0.7) + 9;
    if (Math.abs(dx) > rr || Math.abs(dy) > rr) continue;
    const dd = Math.hypot(dx, dy);
    if (dd < rr && dd > 0) { const nx = dx / dd, ny = dy / dd, vn = c.vx * nx + c.vy * ny; c.x = d.x + nx * rr; c.y = d.y + ny * rr; if (vn < 0) { c.vx -= 1.5 * vn * nx; c.vy -= 1.5 * vn * ny; c.vx *= 0.6; c.vy *= 0.6; } if (c.hit <= 0) rc.events.push(c.ai ? 'bumpAi' : 'crash'); c.hit = 0.3; }
  }
  c.hit = Math.max(0, c.hit - dt);
  // progress round the lap
  const N = tr.pts.length;
  const [ni] = nearest(tr, c.x, c.y, i);
  let ds = (ni - c.idx) * SAMPLE;
  if (ds < -tr.len / 2) ds += tr.len; if (ds > tr.len / 2) ds -= tr.len;
  c.idx = ni; c.prog += ds;
  const p = tr.pts[ni];
  c.wrong = fwd > 60 && Math.cos(c.a) * p.tx + Math.sin(c.a) * p.ty < -0.3 ? c.wrong + dt : 0;
  c.lost = dist > tr.w / 2 + 260 || (Math.abs(fwd) < 15 && rc.phase === 'race' && ctl.up) ? c.lost + dt : 0;
  // marks and dust for the view
  if ((c.slip > 90 || (c.braking && sp > 200) || c.ground === 'ice' && c.slip > 40) && c.ground !== 'off') {
    const bx = c.x - nfx * 10, by = c.y - nfy * 10;
    for (const sd of [-1, 1]) rc.skids.push({ x1: bx - nfy * sd * 6 - c.vx * dt, y1: by + nfx * sd * 6 - c.vy * dt, x2: bx - nfy * sd * 6, y2: by + nfx * sd * 6, t: rc.t });
    if (rc.skids.length > 1800) rc.skids.splice(0, rc.skids.length - 1800);
    if (c.slip > 150) rc.fx.push({ k: 'smoke', x: bx, y: by, a: c.a });
  }
  if (c.ground === 'off' && sp > 80 && ((rc.t * 60) | 0) % 2 === 0) rc.fx.push({ k: 'dust', x: c.x - nfx * 12, y: c.y - nfy * 12, a: c.a });
  if (c.boost > 0) rc.fx.push({ k: 'nitro', x: c.x - nfx * 15, y: c.y - nfy * 15, a: c.a });
  return N;
}

function collide(rc: Race) {
  const cs = rc.cars;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j];
    if (Math.abs(a.x - b.x) > 40 || Math.abs(a.y - b.y) > 40) continue;
    // two circles per car, front and back
    for (const sa of [-7, 7]) for (const sb of [-7, 7]) {
      const ax = a.x + Math.cos(a.a) * sa, ay = a.y + Math.sin(a.a) * sa, bx = b.x + Math.cos(b.a) * sb, by = b.y + Math.sin(b.a) * sb;
      const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), min = CAR_W + 0.5;
      if (d >= min || d === 0) continue;
      const nx = dx / d, ny = dy / d, push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) { const imp = -rv * 0.75; a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp; if (-rv > 60) { rc.events.push(a.ai && b.ai ? 'bumpAi' : 'bump'); rc.fx.push({ k: 'spark', x: (ax + bx) / 2, y: (ay + by) / 2, a: 0 }); } }
    }
  }
}

/** put a lost or stranded car back on the road where it left it */
export function rescue(rc: Race, c: Car) {
  const p = rc.track.pts[c.idx];
  Object.assign(c, { x: p.x, y: p.y, a: Math.atan2(p.ty, p.tx), vx: 0, vy: 0, lost: 0, wrong: 0 });
  rc.events.push('rescue');
}

/** advance the race by dt seconds (1/60 or less) */
export function step(rc: Race, dt: number, you: Controls) {
  rc.t += dt;
  if (rc.phase === 'count') {
    const before = Math.ceil(3 - (rc.t - dt)), after = Math.ceil(3 - rc.t);
    if (after !== before && after > 0) rc.events.push('beep');
    if (rc.t >= 3) { rc.phase = 'race'; rc.t = 0; rc.events.push('go'); for (const c of rc.cars) c.lapStart = 0; }
    for (const c of rc.cars) c.thr = (c.ai ? Math.sin(rc.t * 9 + c.id) > 0 : you.up) ? 1 : 0;
    return;
  }
  const N = rc.track.pts.length;
  for (const c of rc.cars) {
    const done = c.finished > 0;
    const ctl = done ? { up: false, down: true, left: false, right: false, nitro: false } : c.ai ? drive(rc, c) : you;
    physics(rc, c, ctl, dt);
    if (c.ai && (c.lost > 2.5 || c.wrong > 2)) rescue(rc, c);
    if (!done) {
      const lap = Math.floor(c.prog / rc.track.len);
      if (lap > c.lap) {
        const lt = rc.t - c.lapStart; c.laps.push(lt); c.lapStart = rc.t; c.lap = lap;
        if (!c.best || lt < c.best) c.best = lt;
        if (!c.ai) rc.events.push(lap >= rc.laps ? 'finish' : lap === rc.laps - 1 ? 'lastLap' : 'lap');
        if (lap >= rc.laps) { c.finished = rc.t; rc.order.push(c.id); }
      }
    }
  }
  collide(rc);
  // positions: finishers first, then by distance covered
  const rank = [...rc.cars].sort((a, b) => (a.finished && b.finished ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
  rank.forEach((c, i) => (c.place = i + 1));
  const you0 = rc.cars.find((c) => !c.ai);
  if (rc.phase === 'race') {
    const all = rc.cars.every((c) => c.finished);
    if (all || (you0?.finished && rc.t - you0.finished > 10) || (!you0 && all)) { rc.phase = 'done'; rc.doneAt = rc.t; }
  }
  void N;
}

/** championship points for each finishing place */
export const POINTS = [10, 6, 4, 3, 2, 1];
export const lapTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
