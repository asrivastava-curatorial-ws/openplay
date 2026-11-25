/** Updraft — paragliding: the wing's polar, bank and pendulum, thermals that grow clouds, ridge lift
 *  off windward slopes, competition tasks and AI pilots who hunt thermals the way real pilots do.
 *  Speeds and climb rates are real (m/s); the sky runs W times faster than the wall clock so a long
 *  task fits in a sitting, but turning is never sped up, so the wing still handles like a wing. */
import { L, SITES, TREES, WORLD, height, landAt, slopeAt, sm, smooth, smoothGrad, terrain, type SiteDef, type Terrain } from './terrain';

export const G = 9.81, TRIM = 10.4, BAR = 3.9, BRAKE = 4.3, WARP = 4;
/** sink rate (m/s) at airspeed V (m/s): min sink 1.08 at 30 km/h, 1.25 at trim (glide 8.3), mush below 26 km/h */
export function polar(V: number) { let s = 1.08 + 0.042 * (V - 8.4) ** 2; if (V < 7.3) s += (7.3 - V) * 0.8; return s; }

export interface Ctl { turn: number; brake: number; bar: number; ears: boolean }
export const NO_CTL: Ctl = { turn: 0, brake: 0, bar: 0, ears: false };
export type Mode = 'race' | 'xc' | 'spot';

export interface Thermal {
  id: number; x: number; y: number; h0: number; S: number; R: number; bx: number; by: number; drift: number;
  t0: number; grow: number; life: number; rest: number; lx: number; ly: number;
  s: number; cloud: number; birds: number; shape: number; cycle: number;
}
export interface Landing { kind: 'lz' | 'field' | 'trees' | 'water' | 'slope' | 'village' | 'edge'; hard: boolean; vz: number; gs: number; spot: number; x: number; y: number; t: number }
export interface Pilot {
  id: number; name: string; wing: [string, string]; ai: boolean;
  x: number; y: number; z: number; hd: number; V: number; bank: number; turn: number; brake: number; bar: number;
  vz: number; lift: number; state: 'wait' | 'run' | 'fly' | 'landed';
  runT: number; grace: number; stallT: number; stalled: number; ears: boolean; airT: number; launchedAt: number;
  tp: number; goal: number; dist: number; maxZ: number; bestClimb: number; climbT: number; climbZ: number;
  land: Landing | null; launchAt: number;
  mode: 'glide' | 'climb' | 'land'; th: number; dir: number; mc: number; skill: number; ex: number; ey: number;
  inT: number; climb0: number; landT: number; ignore: Record<number, number>; thinkT: number; ctl: Ctl; lx: number; ly: number;
  trail: { x: number; y: number; z: number; v: number }[]; trailT: number;
}
export interface TP { x: number; y: number; r: number; name: string }
export interface Game {
  T: Terrain; site: SiteDef; si: number; mode: Mode; task: number; diff: number; seed: number; rs: number;
  t: number; clock: number; W: number;
  wind: { x: number; y: number; speed: number; from: number };
  base: number; thermals: Thermal[]; pilots: Pilot[];
  tps: TP[]; legs: number[]; taskLen: number;
  start: { x: number; y: number }; target: { x: number; y: number; z: number };
  phase: 'ready' | 'fly' | 'done'; readyT: number;
  events: string[]; msgs: { text: string; t: number }[];
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
const hashf = (a: number, b: number) => { let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

const NAMES = ['Tenzin', 'Meera', 'Kabir', 'Zoya', 'Arjun', 'Pema', 'Ishaan', 'Anika', 'Rohan', 'Dolma'];
export const WINGS: [string, string][] = [['#f0883e', '#f6f8fa'], ['#2f81f7', '#f6f8fa'], ['#db61a2', '#ffd33d'], ['#3fb950', '#0d1117'], ['#e3b341', '#da3633'], ['#a371f7', '#79c0ff'], ['#56d4dd', '#1f6feb'], ['#ff7b72', '#f0f6fc']];
const POT: number[] = [];
POT[L.WATER] = 0; POT[L.FOREST] = 0.5; POT[L.PINE] = 0.6; POT[L.FIELD] = 1; POT[L.PADDY] = 0.55; POT[L.TEA] = 0.8; POT[L.MEADOW] = 0.9; POT[L.SCRUB] = 1; POT[L.ROCK] = 1.25;
POT[L.SNOW] = 0.15; POT[L.VILLAGE] = 1.2; POT[L.GROVE] = 0.6; POT[L.VINES] = 0.85; POT[L.LZ] = 0.9; POT[L.DRY] = 1.15; POT[L.BASALT] = 1.3; POT[L.GRANITE] = 1.35; POT[L.GRAVEL] = 1.1; POT[L.ALPINE] = 0.8; POT[L.LAUNCH] = 1;

function roll(g: Game, th: Thermal, first: boolean) {
  const s = g.site, pot = th.shape;
  th.S = (s.lift[0] + (s.lift[1] - s.lift[0]) * Math.pow(rnd(g), 0.8)) * (0.75 + 0.25 * Math.min(1.3, pot));
  th.R = s.radius[0] + (s.radius[1] - s.radius[0]) * rnd(g);
  th.life = 330 + 480 * rnd(g); th.grow = 50 + 40 * rnd(g); th.rest = 150 + 330 * rnd(g);
  if (first) th.t0 = -rnd(g) * (th.life + th.rest * 0.6);
  th.birds = th.S > s.lift[0] + (s.lift[1] - s.lift[0]) * 0.65 && rnd(g) < 0.6 ? 2 + Math.floor(rnd(g) * 3) : 0;
  const k = 0.18 / th.S;
  th.lx = g.wind.x * k; th.ly = g.wind.y * k; th.cycle++;
  th.x = th.bx; th.y = th.by;
  // a thermal off a slope stays tied to the hill; one over open ground drifts away with the wind
  const ws = Math.max(0.3, Math.hypot(g.wind.x, g.wind.y)), ax = g.wind.x / ws, ay = g.wind.y / ws;
  let rise = 0;
  for (const d of [300, 700, 1200]) rise = Math.max(rise, height(g.T, th.bx + ax * d, th.by + ay * d) - th.h0 - d * 0.08);
  th.drift = rise > 60 ? 0.12 : rise > 20 ? 0.5 : 1;
}
/** where the rising column is at height z: it drifts with the wind over its life and leans a little */
export function core(th: Thermal, z: number) { const dz = Math.max(0, z - th.h0); return { x: th.x + th.lx * dz, y: th.y + th.ly * dz }; }

function placeThermals(g: Game) {
  const T = g.T, s = g.site, cands: { x: number; y: number; p: number }[] = [];
  const sp = 640;
  for (let j = 0; j < WORLD / sp; j++) for (let i = 0; i < WORLD / sp; i++) {
    const x = (i + 0.5 + (rnd(g) - 0.5) * 0.8) * sp, y = (j + 0.5 + (rnd(g) - 0.5) * 0.8) * sp;
    if (x < 300 || y < 300 || x > WORLD - 300 || y > WORLD - 300) continue;
    const h = height(T, x, y), land = landAt(T, x, y, h), p0 = POT[land] ?? 0.8;
    if (p0 <= 0.05 || h > g.base - 250) continue;
    const conv = clamp((h - smooth(T, x, y)) / 70, -0.6, 1.2);
    cands.push({ x, y, p: p0 * (1 + 0.45 * conv) * (0.55 + 0.9 * rnd(g)) });
  }
  cands.sort((a, b) => b.p - a.p);
  // a house thermal off launch: real sites always have one
  const lt = T.launch, hx = lt.x + Math.cos(lt.hd) * 420, hy = lt.y + Math.sin(lt.hd) * 420;
  const pick: { x: number; y: number; p: number }[] = g.mode === 'spot' ? [] : [{ x: hx, y: hy, p: 1.2 }];
  for (const c of cands) {
    if (pick.length >= s.count) break;
    if (g.mode === 'spot' && Math.hypot(c.x - T.lz.x, c.y - T.lz.y) < 1300) continue;
    if (pick.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > 560)) pick.push(c);
  }
  g.thermals = pick.map((c, id) => {
    const th: Thermal = { id, x: c.x, y: c.y, bx: c.x, by: c.y, drift: 1, h0: height(T, c.x, c.y), S: 0, R: 0, t0: 0, grow: 0, life: 0, rest: 0, lx: 0, ly: 0, s: 0, cloud: 0, birds: 0, shape: Math.min(1.4, c.p), cycle: 0 };
    roll(g, th, true);
    if (id === 0 && g.mode !== 'spot') { th.t0 = -th.grow - 30; th.S = Math.max(th.S, s.lift[0] + 0.6); th.life = Math.max(th.life, 520); }
    return th;
  });
}

function pilot(id: number, name: string, ai: boolean, wing: [string, string]): Pilot {
  return {
    id, name, wing, ai, x: 0, y: 0, z: 0, hd: 0, V: TRIM, bank: 0, turn: 0, brake: 0, bar: 0, vz: 0, lift: 0, state: 'wait',
    runT: 0, grace: 0, stallT: 0, stalled: 0, ears: false, airT: 0, launchedAt: 0, tp: 0, goal: 0, dist: 0, maxZ: 0, bestClimb: 0, climbT: 0, climbZ: 0,
    land: null, launchAt: 0, mode: 'glide', th: -1, dir: 1, mc: 1.2, skill: 0.6, ex: 0, ey: 0, inT: 0, climb0: 0, landT: 0, ignore: {}, thinkT: 0, ctl: { ...NO_CTL }, lx: 0, ly: 0,
    trail: [], trailT: 0,
  };
}

export function newGame(si: number, mode: Mode, task: number, diff: number, seed: number): Game {
  const site = SITES[si], T = terrain(site);
  const g: Game = {
    T, site, si, mode, task, diff, seed, rs: (Math.imul(seed + si * 977 + task * 31, 2654435761) | 1) >>> 0, t: 0, clock: 0, W: WARP,
    wind: { x: 0, y: 0, speed: 0, from: 0 }, base: site.base, thermals: [], pilots: [], tps: [], legs: [], taskLen: 0,
    start: { x: T.launch.x, y: T.launch.y }, target: { ...T.lz }, phase: 'ready', readyT: mode === 'race' ? 3 : 0, events: [], msgs: [],
  };
  const from = site.windFrom + (rnd(g) - 0.5) * (mode === 'spot' ? 120 : 34);
  const speed = site.wind * (0.85 + 0.3 * rnd(g)) * (diff >= 2 ? 1.15 : 1) * (mode === 'spot' ? 0.7 : 1);
  const a = (from * Math.PI) / 180;
  g.wind = { x: -Math.sin(a) * speed, y: Math.cos(a) * speed, speed, from: ((from % 360) + 360) % 360 };
  g.base = site.base + (rnd(g) - 0.5) * 220;
  placeThermals(g);
  if (mode === 'race') {
    g.tps = site.tasks[task % site.tasks.length].tps.map(([x, y, r, name]) => ({ x, y, r, name }));
    let px = T.launch.x, py = T.launch.y;
    for (const tp of g.tps) { const l = Math.max(0, Math.hypot(tp.x - px, tp.y - py) - tp.r); g.legs.push(l); g.taskLen += l; px = tp.x; py = tp.y; }
  }
  const me = pilot(0, 'You', false, WINGS[0]);
  g.pilots.push(me);
  const nAI = mode === 'race' ? 5 : mode === 'xc' ? 3 : 0;
  for (let k = 0; k < nAI; k++) {
    const p = pilot(k + 1, NAMES[(seed + k * 3) % NAMES.length], true, WINGS[1 + (k % (WINGS.length - 1))]);
    p.skill = clamp(0.35 + diff * 0.22 + rnd(g) * 0.3 - (mode === 'xc' ? 0.1 : 0), 0.2, 0.98);
    p.mc = 0.7 + p.skill * 1.3;
    p.launchAt = (2 + k * 3.5 + rnd(g) * 3) * WARP;
    g.pilots.push(p);
  }
  // line everyone up across the launch slope
  const lt = T.launch, sx = -Math.sin(lt.hd), sy = Math.cos(lt.hd);
  g.pilots.forEach((p, k) => {
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 14;
    p.x = lt.x + sx * off - Math.cos(lt.hd) * 6; p.y = lt.y + sy * off - Math.sin(lt.hd) * 6; p.z = height(T, p.x, p.y); p.hd = lt.hd; p.V = 0;
  });
  if (mode === 'spot') {
    const t = g.target, wx = g.wind.x / Math.max(0.1, speed), wy = g.wind.y / Math.max(0.1, speed);
    me.x = t.x - wy * 420 + wx * 160; me.y = t.y + wx * 420 + wy * 160;
    me.z = height(T, me.x, me.y) + 170; me.z = Math.max(me.z, t.z + 170);
    me.hd = Math.atan2(t.y - me.y, t.x - me.x); me.V = TRIM; me.state = 'fly'; me.launchedAt = 0;
    g.phase = 'fly'; g.start = { x: me.x, y: me.y };
  }
  return g;
}

// ------------------------------------------------------------------ the air
export function airLift(g: Game, x: number, y: number, z: number) {
  let w = -0.26 + 0.36 * (Math.sin(x / 1300 + g.clock / 900) * Math.cos(y / 1100 - g.clock / 1300)) * 0.5;
  for (const th of g.thermals) {
    if (th.s <= 0) continue;
    const dz = Math.max(0, z - th.h0), cx = th.x + th.lx * dz, cy = th.y + th.ly * dz;
    const dx = x - cx, dy = y - cy, R3 = th.R * 3;
    if (dx > R3 || dx < -R3 || dy > R3 || dy < -R3) continue;
    const q = (dx * dx + dy * dy) / (th.R * th.R);
    const vert = sm(th.h0 + 4, th.h0 + 80, z) * clamp((g.base + 30 - z) / 260, 0, 1);
    const sq = Math.sqrt(q) - 1.75;
    w += vert * th.s * (Math.exp(-q) - 0.2 * Math.exp(-(sq * sq) / 0.14));
  }
  // ridge lift: wind blown up a slope rises, wind falling off the lee side sinks
  const T = g.T, [sx, sy] = smoothGrad(T, x, y), up = g.wind.x * sx + g.wind.y * sy, above = z - smooth(T, x, y);
  if (up > 0) w += 0.62 * up * Math.exp(-Math.max(0, above - 70) / 230);
  else w += 0.75 * up * Math.exp(-Math.max(0, above) / 320);
  return w;
}

function updateThermals(g: Game) {
  for (const th of g.thermals) {
    let age = g.clock - th.t0;
    if (age > th.life + th.rest) { th.t0 += th.life + th.rest; roll(g, th, false); age = g.clock - th.t0; }
    th.s = age < 0 || age > th.life ? 0 : th.S * sm(0, th.grow, age) * sm(th.life, th.life - 90, age);
    const drift = Math.max(0, age) * th.drift;
    th.x = th.bx + g.wind.x * drift; th.y = th.by + g.wind.y * drift;
    th.cloud = age < 0 ? 0 : sm(60, 200, age) * sm(th.life + 170, th.life + 30, age);
  }
}

/** the time warp: full speed in the open sky, slowing down for the last few hundred metres to the ground */
function warp(g: Game) {
  const me = g.pilots[0];
  if (me.state !== 'fly') return WARP;
  const agl = me.z - height(g.T, me.x, me.y);
  return 1 + 0.4 * sm(3, 25, agl) + (WARP - 1.4) * sm(25, 260, agl);
}

// ------------------------------------------------------------------ flying
function fly(g: Game, p: Pilot, c: Ctl, dt: number) {
  const T = g.T, W = g.W;
  const auth = p.ears ? 0.45 : 1;
  p.ears = c.ears;
  p.turn += (clamp(c.turn, -1, 1) * auth - p.turn) * Math.min(1, dt * 3.2);
  p.brake += (clamp(c.brake, 0, 1) - p.brake) * Math.min(1, dt * 4);
  p.bar += (clamp(c.bar, 0, 1) * (1 - p.brake) - p.bar) * Math.min(1, dt * 2.5);
  let bankT = p.turn * 0.8;
  if (p.stalled > 0) bankT = Math.sin(g.t * 2.7 + p.id) * 0.35;
  p.bank += (bankT - p.bank) * Math.min(1, dt * 2.4);
  if (g.diff >= 2 && !p.ai) p.bank += (rnd(g) - 0.5) * dt * 2.2 * Math.min(1, Math.abs(p.lift) / 2.5);
  let VT = TRIM + p.bar * BAR - p.brake * BRAKE - (p.ears ? 0.7 : 0);
  if (p.V < 6.5 && p.brake > 0.82) p.stallT += dt; else p.stallT = Math.max(0, p.stallT - dt * 2);
  if (p.stallT > 1.1 && p.stalled <= 0) { p.stalled = 2.6; if (!p.ai) { g.events.push('stall'); say(g, 'Stall! Let the brakes up'); } }
  if (p.stalled > 0) { p.stalled -= dt * (p.brake < 0.35 ? 2.2 : 0.6); VT = 4.2; }
  const V0 = p.V;
  // a hard pull on the brakes pitches the wing back and bleeds speed fast: that is the flare
  p.V += (VT - p.V) * Math.min(1, dt * (VT < p.V ? 1.25 + 3 * Math.max(0, p.brake - 0.45) : 1.25));
  const dV = p.V - V0;
  const sink = polar(p.V) / Math.pow(Math.cos(p.bank), 1.5) + (p.ears ? 1.7 : 0) + (p.stalled > 0 ? 4.5 : 0);
  p.lift = airLift(g, p.x, p.y, p.z);
  const dz = (p.lift - sink) * W * dt - (p.V * dV / G) * 0.85;
  p.z += dz;
  const vzNow = dz / (W * dt);
  p.vz += (vzNow - p.vz) * Math.min(1, dt * 2.4);
  // turning runs at the square root of the time warp: circles stay tight enough for a thermal core
  // without the wing spinning like a top
  p.hd = wrap(p.hd + (G * Math.tan(p.bank)) / Math.max(4, p.V) * dt * Math.sqrt(W));
  p.x += (p.V * Math.cos(p.hd) + g.wind.x) * W * dt;
  p.y += (p.V * Math.sin(p.hd) + g.wind.y) * W * dt;
  p.airT += W * dt;
  p.maxZ = Math.max(p.maxZ, p.z);
  // the best climb, averaged over a 30-second window of a thermal
  p.climbT += W * dt;
  if (p.climbT >= 30) { p.bestClimb = Math.max(p.bestClimb, (p.z - p.climbZ) / p.climbT); p.climbT = 0; p.climbZ = p.z; }
  if (p.grace > 0) { p.grace -= dt; p.z = Math.max(p.z, height(T, p.x, p.y) + 0.6); }
  if (!p.ai && p.z > g.base - 5 && g.t % 1 < dt) { g.events.push('cloud'); say(g, 'In cloud! Turn away or pull big ears'); }
  // the edge of the map ends the flight
  if (!p.ai && (p.x < 900 || p.y < 900 || p.x > WORLD - 900 || p.y > WORLD - 900) && g.t % 2 < dt) say(g, 'Edge of the map ahead — turn back');
  if (p.x < 60 || p.y < 60 || p.x > WORLD - 60 || p.y > WORLD - 60) { touchdown(g, p, vzNow, true); return; }
  const gh = height(T, p.x, p.y);
  if (p.z <= gh) { p.z = gh; touchdown(g, p, vzNow, false); }
}

function touchdown(g: Game, p: Pilot, vz: number, edge: boolean) {
  const T = g.T, gs = Math.hypot(p.V * Math.cos(p.hd) + g.wind.x, p.V * Math.sin(p.hd) + g.wind.y);
  const land = landAt(T, p.x, p.y), sl = slopeAt(T, p.x, p.y);
  const kind: Landing['kind'] = edge ? 'edge' : land === L.WATER ? 'water' : TREES.has(land) ? 'trees' : sl > 0.55 ? 'slope' : land === L.VILLAGE ? 'village' : land === L.LZ ? 'lz' : 'field';
  const hard = !edge && (vz < -2.7 || gs > 9.6 || p.stalled > 0);
  p.land = { kind, hard, vz, gs, spot: Math.hypot(p.x - g.target.x, p.y - g.target.y), x: p.x, y: p.y, t: g.clock };
  p.state = 'landed'; p.V = 0; p.bank = 0; p.turn = 0;
  if (g.mode === 'xc') p.dist = Math.hypot(p.x - g.start.x, p.y - g.start.y);
  if (!p.ai) {
    g.events.push(kind === 'water' || kind === 'trees' || hard ? 'crash' : 'land');
    say(g, edge ? 'You flew off the edge of the map — flight over' : kind === 'water' ? 'Splash! You landed in the water' : kind === 'trees' ? 'Tree landing!' : hard ? 'Hard landing — flare earlier' : kind === 'lz' ? 'Nice landing on the field' : kind === 'slope' ? 'Slope landing' : kind === 'village' ? 'Landed among the houses' : 'Landed in a field');
  }
}

function say(g: Game, text: string) { if (!g.msgs.some((m) => m.text === text && g.t - m.t < 3)) g.msgs.push({ text, t: g.t }); if (g.msgs.length > 4) g.msgs.shift(); }

function progress(g: Game, p: Pilot) {
  if (g.mode !== 'race') return Math.hypot(p.x - g.start.x, p.y - g.start.y);
  if (p.tp >= g.tps.length) return g.taskLen;
  let done = 0;
  for (let k = 0; k < p.tp; k++) done += g.legs[k];
  const tp = g.tps[p.tp];
  return done + Math.max(0, g.legs[p.tp] - Math.max(0, Math.hypot(p.x - tp.x, p.y - tp.y) - tp.r));
}

function launch(g: Game, p: Pilot, dt: number) {
  p.runT += dt;
  const sp = Math.min(4.5, p.runT * 3.2);
  p.x += Math.cos(p.hd) * sp * g.W * dt * 0.5; p.y += Math.sin(p.hd) * sp * g.W * dt * 0.5;
  p.z = height(g.T, p.x, p.y);
  if (p.runT > 1.6) {
    p.state = 'fly'; p.V = 8.6; p.z += 1.5; p.grace = 1.4; p.launchedAt = g.clock; p.climbZ = p.z; p.maxZ = p.z;
    if (!p.ai) { g.events.push('launch'); say(g, 'Airborne!'); }
  }
}

// ------------------------------------------------------------------ AI pilots
/** the air heading that makes the ground track point along `track` despite the wind */
function crab(g: Game, p: Pilot, track: number) {
  const V = Math.max(6, p.V), cx = -Math.sin(track), cy = Math.cos(track);
  const side = (g.wind.x * cx + g.wind.y * cy) / V;
  return track - Math.asin(clamp(side, -0.9, 0.9));
}
function glideNeed(g: Game, p: Pilot, tx: number, ty: number, tz: number) {
  const d = Math.hypot(tx - p.x, ty - p.y), ux = (tx - p.x) / Math.max(1, d), uy = (ty - p.y) / Math.max(1, d);
  const gs = Math.max(2, TRIM + 1 + g.wind.x * ux + g.wind.y * uy);
  return tz + (d / gs) * (polar(TRIM + 1) + 0.25) + 70;
}
function think(g: Game, p: Pilot, dt: number): Ctl {
  const T = g.T, gnd = height(T, p.x, p.y), agl = p.z - gnd, c: Ctl = { turn: 0, brake: 0.05, bar: 0, ears: false };
  let tx: number, ty: number, tz: number;
  if (g.mode === 'race' && p.tp < g.tps.length) { const tp = g.tps[p.tp]; tx = tp.x; ty = tp.y; tz = height(T, tx, ty); }
  else if (g.mode === 'xc') {
    const ws = Math.max(0.5, g.wind.speed), k = 11000;
    tx = clamp(g.start.x + (g.wind.x / ws) * k + (p.id - 2) * 2500, 1200, WORLD - 1200); ty = clamp(g.start.y + (g.wind.y / ws) * k, 1200, WORLD - 1200); tz = height(T, tx, ty);
    if (Math.hypot(tx - p.x, ty - p.y) < 900) { tx = T.lz.x; ty = T.lz.y; tz = T.lz.z; }
  } else { tx = T.lz.x; ty = T.lz.y; tz = T.lz.z; }
  let want = Math.atan2(ty - p.y, tx - p.x);
  const goalDone = g.mode === 'race' && p.tp >= g.tps.length;
  const fresh = g.clock - p.launchedAt < 100;
  if (p.mode !== 'land' && p.mode !== 'climb' && !fresh && ((agl < 140 && p.vz < -0.45) || goalDone)) {
    p.mode = 'land'; p.landT = 0;
    const reach = p.z > glideNeed(g, p, T.lz.x, T.lz.y, T.lz.z) - 40;
    if (reach) { p.lx = T.lz.x + (rnd(g) - 0.5) * 120; p.ly = T.lz.y + (rnd(g) - 0.5) * 120; }
    else {
      let best = 1e9; p.lx = p.x + Math.cos(p.hd) * 300; p.ly = p.y + Math.sin(p.hd) * 300;
      for (let k = 0; k < 14; k++) {
        const a = p.hd + (k / 13 - 0.5) * 2.4, d = 220 + (k % 3) * 160, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, land = landAt(T, x, y);
        if (land === L.WATER || TREES.has(land) || land === L.VILLAGE || slopeAt(T, x, y) > 0.3) continue;
        const sc = d + Math.abs(a - p.hd) * 80 + height(T, x, y) * 0.2;
        if (sc < best) { best = sc; p.lx = x; p.ly = y; }
      }
    }
  }
  if (p.mode === 'land') {
    p.landT += g.W * dt;
    if (p.airT < 9000 && (agl > 260 && !goalDone && p.lift > 0.3) || (p.landT > 300 && agl > 90 && !goalDone)) p.mode = 'glide';
  }
  if (p.mode === 'land') {
    const d = Math.hypot(p.lx - p.x, p.ly - p.y);
    want = Math.atan2(p.ly - p.y, p.lx - p.x);
    if (d < 120 || agl < 45) want = Math.atan2(-g.wind.y, -g.wind.x);
    c.brake = agl < 7 ? 1 : agl < 25 ? 0.25 : 0.1;
    if (agl > 130 && d < 250) { c.turn = p.dir; c.ears = agl > 200 || p.vz > -0.6; return c; }
  } else if (p.mode === 'climb') {
    const th = g.thermals[p.th];
    p.inT += g.W * dt;
    const top = g.base - 70 - 160 * (1 - p.skill);
    const home = (g.mode !== 'race' || p.tp >= g.tps.length - 1) && p.z > glideNeed(g, p, tx, ty, tz) + 60;
    if (!th || th.s < 0.4 || p.z > top || home || (p.inT > 70 && (p.z - p.climb0) / p.inT < p.mc * 0.5)) {
      p.mode = 'glide'; if (th) p.ignore[th.id] = g.clock + 420;
    } else {
      const k = core(th, p.z), cx = k.x + p.ex, cy = k.y + p.ey, dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
      const r = th.R * 0.42, tang = Math.atan2(dy, dx) + p.dir * Math.PI / 2, corr = clamp((d - r) / r, -1.2, 1.2) * 0.8;
      want = tang + p.dir * corr;
      c.turn = clamp(wrap(want - p.hd) * 1.7 + p.dir * 0.3, -1, 1);
      c.brake = 0.18;
      return avoid(g, p, c, agl);
    }
  } else {
    // glide: catch lift we fly into
    if (p.lift > Math.min(1.3, p.mc * 0.7 + 0.3) && p.z < g.base - 220) {
      let best: Thermal | null = null;
      for (const th of g.thermals) {
        if (th.s < 0.6 || (p.ignore[th.id] ?? 0) > g.clock) continue;
        const k = core(th, p.z);
        if (Math.hypot(p.x - k.x, p.y - k.y) < th.R * 1.4 && (!best || th.s > best.s)) best = th;
      }
      if (best) {
        p.mode = 'climb'; p.th = best.id; p.inT = 0; p.climb0 = p.z;
        const mate = g.pilots.find((q) => q !== p && q.mode === 'climb' && q.th === best!.id);
        p.dir = mate ? mate.dir : rnd(g) < 0.5 ? 1 : -1;
        const e = best.R * (1 - p.skill) * 0.9;
        p.ex = (rnd(g) - 0.5) * e; p.ey = (rnd(g) - 0.5) * e;
        return think(g, p, dt);
      }
    }
    const final = p.z > glideNeed(g, p, tx, ty, tz) && (g.mode !== 'race' || p.tp >= g.tps.length - 1);
    if (!final) {
      let best = -1e9, bx = tx, by = ty, bestD = 0;
      const dT = Math.hypot(tx - p.x, ty - p.y), low = agl < 500 || p.z < glideNeed(g, p, tx, ty, tz) - 400;
      for (const th of g.thermals) {
        const seen = th.s > 0.8 || (th.cloud > 0.4 && p.skill < 0.55);
        if (!seen || (p.ignore[th.id] ?? 0) > g.clock) continue;
        const k = core(th, p.z), d = Math.hypot(k.x - p.x, k.y - p.y);
        if (d > 3000) continue;
        if (p.z - glideNeed(g, p, k.x, k.y, height(T, k.x, k.y)) < -40) continue;
        const detour = d + Math.hypot(tx - k.x, ty - k.y) - dT;
        if (!low && detour > 450 + 0.3 * d) continue;
        const left = th.life - (g.clock - th.t0), arrive = d / 11;
        if (left < arrive + 60) continue;
        const sc = th.s * 600 * (0.5 + 0.5 * p.skill) - detour * (low ? 0.4 : 1.2) - d * 0.25 + (th.cloud > 0.3 ? 100 : 0) + (hashf(p.id, th.id + th.cycle * 64) - 0.5) * 500;
        if (sc > best) { best = sc; bx = k.x; by = k.y; bestD = d; }
      }
      if (best > -1e9) want = Math.atan2(by - p.y, bx - p.x);
      // ridge soaring: with the wind blowing up a slope, run along the ridge in the band of lift
      const [sx, sy] = smoothGrad(T, p.x, p.y), sl = Math.hypot(sx, sy), up = g.wind.x * sx + g.wind.y * sy;
      if (sl > 0.12 && up > 0.5 && p.z < g.base - 250 && (best < 400 || (low && bestD > 800))) {
        const ux = sx / sl, uy = sy / sl, dx = tx - p.x, dy = ty - p.y, dd = Math.hypot(dx, dy) || 1;
        if (Math.abs((dx * ux + dy * uy) / dd) < 0.75) {
          const s2 = dx * -uy + dy * ux >= 0 ? 1 : -1, along = Math.atan2(ux * s2, -uy * s2), out = Math.atan2(-uy, -ux);
          const above = p.z - smooth(T, p.x, p.y);
          const bias = agl < 45 ? 0.6 : p.lift < 0.6 && above > 70 ? -0.4 : above > 260 ? -0.25 : 0;
          want = along + wrap(out - along) * bias;
        }
      }
    }
    const spare = p.z - glideNeed(g, p, tx, ty, tz);
    c.bar = final ? (spare > 150 ? 0.7 : 0.35) : p.lift < -0.9 && agl > 300 ? 0.55 : agl > 500 && spare > 0 ? 0.15 + 0.25 * p.skill : 0.05;
    // straight after take-off, fly out from the hill before anything else
    if (fresh && agl < 110) want = T.launch.hd;
  }
  c.turn = clamp(wrap(crab(g, p, want) - p.hd) * 1.4, -1, 1);
  return avoid(g, p, c, agl);
}
/** keep out of the hill: if the ground ahead is too close, turn towards the lower side */
function avoid(g: Game, p: Pilot, c: Ctl, agl: number) {
  const T = g.T, gx = p.V * Math.cos(p.hd) + g.wind.x, gy = p.V * Math.sin(p.hd) + g.wind.y, gs = Math.max(1, Math.hypot(gx, gy));
  if (p.mode === 'land' && agl < 60) return c;
  let danger = false;
  for (const d of [90, 220, 400]) {
    const x = p.x + (gx / gs) * d, y = p.y + (gy / gs) * d;
    if (height(T, x, y) > p.z - 25 - d * 0.05) { danger = true; break; }
  }
  const m = 500;
  if (p.x < m || p.y < m || p.x > WORLD - m || p.y > WORLD - m) { c.turn = clamp(wrap(Math.atan2(WORLD / 2 - p.y, WORLD / 2 - p.x) - p.hd) * 1.5, -1, 1); c.bar = 0; }
  if (!danger) return c;
  const look = (a: number) => Math.max(height(T, p.x + Math.cos(a) * 260, p.y + Math.sin(a) * 260), height(T, p.x + Math.cos(a) * 130, p.y + Math.sin(a) * 130));
  const l = look(p.hd - 1.2), r = look(p.hd + 1.2);
  c.turn = l < r ? -1 : 1; c.bar = 0; c.brake = 0.1;
  if (p.mode === 'climb') { p.dir = c.turn; }
  return c;
}

// ------------------------------------------------------------------ the step
export function step(g: Game, dt: number, me: Ctl, launchNow = false) {
  g.t += dt;
  if (g.phase === 'ready') {
    g.readyT -= dt;
    if (g.readyT <= 0) { g.phase = 'fly'; if (g.mode === 'race') { g.events.push('go'); say(g, 'The start window is open — launch!'); } }
    return;
  }
  if (g.phase === 'done') return;
  g.W = warp(g);
  g.clock += g.W * dt;
  updateThermals(g);
  for (const p of g.pilots) {
    if (p.state === 'landed') continue;
    if (p.state === 'wait') {
      if ((p.ai && g.clock >= p.launchAt) || (!p.ai && launchNow)) { p.state = 'run'; p.runT = 0; }
      continue;
    }
    if (p.state === 'run') { launch(g, p, dt); continue; }
    let c = me;
    if (p.ai) {
      p.thinkT -= dt;
      if (p.thinkT <= 0) { p.thinkT = 0.15; p.ctl = think(g, p, 0.15); }
      c = p.ctl;
    }
    fly(g, p, c, dt);
    if (p.state !== 'fly') continue;
    if (g.mode === 'race' && p.tp < g.tps.length) {
      const tp = g.tps[p.tp];
      if (Math.hypot(p.x - tp.x, p.y - tp.y) < tp.r) {
        p.tp++;
        if (p.tp === g.tps.length) { p.goal = g.clock; if (!p.ai) { g.events.push('goal'); say(g, `GOAL! ${fmtTime(g.clock)}`); } }
        else if (!p.ai) { g.events.push('tp'); say(g, `Turnpoint ${p.tp} — ${tp.name}`); }
      }
    }
    p.dist = Math.max(p.dist, progress(g, p));
    if (!p.ai) {
      p.trailT -= dt;
      if (p.trailT <= 0) { p.trailT = 0.25; p.trail.push({ x: p.x, y: p.y, z: p.z, v: p.vz }); if (p.trail.length > 260) p.trail.shift(); }
    }
  }
  const mine = g.pilots[0];
  if (mine.state === 'landed' && g.phase === 'fly') { g.phase = 'done'; }
}

/** once you are down, the rest of the field flies on until everyone has landed */
export function finish(g: Game) {
  const left = () => g.pilots.some((p) => p.ai && p.state !== 'landed' && !(g.mode === 'race' && p.goal));
  let n = 0;
  const saved = g.phase;
  g.phase = 'fly';
  while (left() && n++ < 40000 && g.clock < 4 * 3600) {
    g.t += 1 / 20; g.W = WARP; g.clock += WARP / 20;
    updateThermals(g);
    for (const p of g.pilots) {
      if (!p.ai || p.state === 'landed' || (g.mode === 'race' && p.goal)) continue;
      if (p.state === 'wait') { p.state = 'run'; continue; }
      if (p.state === 'run') { launch(g, p, 1 / 20); continue; }
      p.thinkT -= 1 / 20;
      if (p.thinkT <= 0) { p.thinkT = 0.15; p.ctl = think(g, p, 0.15); }
      fly(g, p, p.ctl, 1 / 20);
      if (g.mode === 'race' && p.tp < g.tps.length) {
        const tp = g.tps[p.tp];
        if (Math.hypot(p.x - tp.x, p.y - tp.y) < tp.r) { p.tp++; if (p.tp === g.tps.length) p.goal = g.clock; }
      }
      p.dist = Math.max(p.dist, progress(g, p));
    }
  }
  g.events.length = 0;
  g.phase = saved;
}

export function ranking(g: Game) {
  return [...g.pilots].sort((a, b) => (a.goal && b.goal ? a.goal - b.goal : a.goal ? -1 : b.goal ? 1 : b.dist - a.dist));
}
export function spotScore(l: Landing | null) {
  if (!l || l.kind !== 'lz') return 0;
  const base = Math.max(0, Math.round(100 * (1 - l.spot / 25)));
  return l.hard ? Math.floor(base / 2) : base;
}
export function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = Math.floor(s % 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
export const groundSpeed = (g: Game, p: Pilot) => Math.hypot(p.V * Math.cos(p.hd) + g.wind.x, p.V * Math.sin(p.hd) + g.wind.y);
export const aglOf = (g: Game, p: Pilot) => p.z - height(g.T, p.x, p.y);
