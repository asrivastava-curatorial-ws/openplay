/** Highway Brawl race: a pseudo-3D road (segments projected from a camera behind the rider), eleven
 *  rivals, police, two-way traffic (we keep left, oncoming traffic on the right), cows and pedestrians,
 *  fist fights, stolen weapons, nitro and the classic typed cheat words. Units: x is across the road
 *  (−1 … 1 is the tarmac), z is along it in world units (SEG per segment, PER_KM segments per km). */
import { rng } from '../../core/rng';
import { BIKES, LEVELS, RIVALS, WEAPON, type Bike, type LevelCfg, type Track, type Weapon } from './data';

export const W = 800, H = 480, SEG = 200, PER_KM = 900, KMH = 50;
const ROAD = 1200, DRAW = 200, CAM_H = 1000, CAM_D = 1 / Math.tan((50 * Math.PI) / 180), PZ = CAM_H * CAM_D;
/** sprite scale k = projection scale × KS; one road unit is UPX·k pixels wide */
const KS = W * 1.55, UPX = ROAD / 2 / 1.55;
const PUNCH = 0.2, KICK = 0.24, LANES = [-0.8, -0.5, -0.2];

type SprK = 'bld' | 'shop' | 'lamp' | 'bill' | 'tree' | 'pine' | 'bush' | 'rock' | 'mile' | 'fall' | 'post' | 'banner';
interface Spr { k: SprK; off: number; w?: number; h?: number; col?: string; n?: number; t?: string }
interface Seg { curve: number; y: number; sprites: Spr[]; zebra?: boolean }
export interface Racer {
  name: string; col: string; bike: Bike; z: number; x: number; home: number; v: number; hp: number; maxHp: number; down: number;
  weapon: Weapon; aggr: number; swing: number; side: number; cool: number; cop: boolean; done: boolean; skill: number; chase: number;
}
type CarKind = 'car' | 'auto' | 'bus' | 'truck';
interface Car { z: number; x: number; v: number; kind: CarKind; col: string }
interface Walker { z: number; x: number; vx: number; kind: 'ped' | 'cow'; col: string }
export interface Player {
  z: number; x: number; v: number; hp: number; maxHp: number; dmg: number; maxDmg: number; down: number; weapon: Weapon;
  swing: number; side: number; kick: boolean; nitro: number; nitroT: number; punch: number; bike: Bike; steer: number;
  /** after a crash: how long the whole spill lasts and how fast you were going (the rider is thrown, then runs back) */
  downFor: number; thrown: number;
  /** height of the bike above the road and its climb rate: crests at speed throw you into the air */
  air: number; vy: number; yb: number; scrape: number;
}
export type Over = '' | 'finished' | 'wrecked' | 'busted';
export interface Race {
  track: Track; level: number; lv: LevelCfg; segs: Seg[]; len: number; startZ: number; finishZ: number; p: Player; racers: Racer[]; cars: Car[]; walkers: Walker[];
  oil: number[]; sparks: { x: number; y: number; vx: number; vy: number; t: number }[]; time: number; count: number; over: Over; place: number; order: string[];
  msg: string; msgT: number; cheats: { on: boolean; pioneer: boolean; bribed: boolean; overkill: boolean; oilT: number }; f: () => number; events: string[]; target: Racer | null;
  finishedAt: number; knocks: number; sirenT: number;
}
export interface Input { left: boolean; right: boolean; gas: boolean; brake: boolean; hit: number; kick: boolean; nitro: boolean }

const speedOf = (b: Bike) => b.top * KMH;
export const topSpeed = (r: Race) => speedOf(r.p.bike) * (r.cheats.pioneer ? 1.25 : 1);
const HALF: Record<CarKind, number> = { car: 0.12, auto: 0.08, bus: 0.15, truck: 0.15 };
const COLL: Partial<Record<SprK, number>> = { tree: 0.05, pine: 0.05, rock: 0.15, lamp: 0.03, bill: 0.03, post: 0.02, mile: 0.05 };
const hash = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] || 'th'));

/** the same road every time for a track and level, like the fixed tracks of the originals */
function build(track: Track, level: number): Seg[] {
  const f = rng({ seed: hash(track.id) + level * 7919 }).f, lv = LEVELS[level - 1], segs: Seg[] = [], city = track.id === 'city';
  let y = 0;
  const add = (n: number, curve: number, dy: number) => {
    for (let k = 0; k < n; k++) { const e = (1 - Math.cos((k / n) * Math.PI)) / 2; segs.push({ curve: curve * Math.sin((k / n) * Math.PI), y: y + dy * e, sprites: [] }); }
    y += dy;
  };
  add(90, 0, 0);
  const total = lv.km * PER_KM;
  while (segs.length < total) {
    const r = f(), side = f() < 0.5 ? -1 : 1;
    if (city && r < 0.16) add(40, side * 5.5, 0); // a turn at a junction
    else if (r < (city ? 0.46 : 0.2)) add(60 + Math.floor(f() * 120), 0, (f() - 0.5) * 2600 * track.hills);
    else add(50 + Math.floor(f() * (city ? 100 : 70)), side * (1.5 + f() * 4) * track.curve * (!city && f() < 0.3 ? 1.35 : 1), (f() - 0.5) * 2400 * track.hills);
  }
  add(170, 0, -y);
  const bcol = ['#8c6d5a', '#a3a3a3', '#c2b280', '#7b8c9e', '#b56a4d', '#9a8c7a', '#d9c7a6', '#6f7f6f', '#c98b6b', '#8f9fb3'];
  const shops = ['CHAI', 'PAAN', 'DHABA', 'TYRES', 'SWEETS', 'MOBILE', 'CHEMIST', 'TAILOR'];
  segs.forEach((s, i) => {
    if (i > 0 && i % PER_KM === 0 && i < segs.length - 200) s.sprites.push({ k: 'mile', off: -1.16, n: i / PER_KM });
    if (city) {
      if (i % 3 === 0) for (const side of [-1, 1]) {
        if (f() > 0.88) continue;
        const shop = f() < 0.2, w = shop ? 0.5 + f() * 0.2 : 0.55 + f() * 0.6;
        s.sprites.push({ k: shop ? 'shop' : 'bld', off: side * (1.3 + w / 2 + f() * 0.3), w, h: shop ? 90 : 150 + f() * 260, col: bcol[Math.floor(f() * bcol.length)], t: shop ? shops[Math.floor(f() * shops.length)] : '' });
      }
      if (i % 12 === 0) for (const side of [-1, 1]) s.sprites.push({ k: 'lamp', off: side * 1.1 });
      if (i % 90 === 45) s.sprites.push({ k: 'bill', off: (f() < 0.5 ? -1 : 1) * 1.2, n: Math.floor(f() * 3) });
      if (i % 17 === 5 && f() < 0.5) s.sprites.push({ k: 'tree', off: (f() < 0.5 ? -1 : 1) * 1.2 });
      if (i > 150 && i % 260 === 0 && i < segs.length - 260) s.zebra = true;
    } else {
      if (i % 2 === 0 && f() < 0.75) { const side = f() < 0.5 ? -1 : 1, q = f(); s.sprites.push({ k: q < 0.45 ? 'tree' : q < 0.8 ? 'pine' : 'bush', off: side * (1.3 + f() * 3) }); }
      if (i % 9 === 0 && f() < 0.4) s.sprites.push({ k: 'rock', off: (f() < 0.5 ? -1 : 1) * (1.35 + f() * 1.5) });
      if (i % 400 === 200) s.sprites.push({ k: 'fall', off: (f() < 0.5 ? -1 : 1) * 3 });
      if (i % 30 === 0) s.sprites.push({ k: 'post', off: 1.08 }, { k: 'post', off: -1.08 });
    }
  });
  return segs;
}

export function newRace(track: Track, level: number, bike: Bike, o: { hp: number; punch: number; weapon: Weapon; seed: number; damage?: number; diff?: number }): Race {
  const segs = build(track, level), len = segs.length * SEG, lv = LEVELS[level - 1], f = rng({ seed: o.seed }).f, diff = o.diff ?? 1;
  const startZ = SEG * 14, rowZ = (row: number) => startZ - row * SEG * 2.2;
  const pool = BIKES.slice(level - 1, level + 4);
  const cols = ['#e5534b', '#4493f8', '#3fb950', '#e3b341', '#a371f7', '#39c5cf', '#f0883e', '#db61a2', '#8b949e', '#bf3989', '#56d364'];
  const names = RIVALS.slice().sort(() => f() - 0.5).slice(0, 11);
  const slots: [number, number][] = [];
  for (let row = 0; row < 4; row++) for (const x of LANES) if (!(row === 3 && x === -0.5)) slots.push([rowZ(row), x]);
  slots.sort(() => f() - 0.5);
  const racers: Racer[] = names.map((name, i) => {
    const hp = 50 + level * 10, [z, x] = slots[i];
    return {
      name, col: cols[i], bike: pool[Math.floor(f() * pool.length)], z, x, home: x, v: 0, hp, maxHp: hp, down: 0,
      weapon: f() < 0.1 + level * 0.06 ? (f() < 0.5 ? 'club' : 'chain') : '', aggr: (0.5 + f()) * lv.aggr * diff, swing: 0, side: 1, cool: 2 + f() * 3,
      cop: false, done: false, skill: lv.skill * (0.93 + f() * 0.12) * diff, chase: 0,
    };
  });
  const cops = Math.max(1, Math.round(lv.cops * track.cops));
  for (let k = 0; k < cops; k++) {
    const hp = 60 + level * 10;
    racers.push({ name: 'Police', col: '#1f3b70', bike: BIKES[5], z: len * (0.12 + (0.78 * (k + f() * 0.5)) / cops), x: -0.5, home: -0.5, v: 0, hp, maxHp: hp, down: 0, weapon: 'lathi', aggr: 1, swing: 0, side: 1, cool: 1, cop: true, done: false, skill: 0.5, chase: 12 + level * 2 });
  }
  const REF = 190 * KMH, kinds: CarKind[] = ['car', 'car', 'car', 'auto', 'bus', 'truck'], ccol = ['#d0d7de', '#8b949e', '#0969da', '#bf3989', '#1a7f37', '#9a6700', '#cf222e', '#f6f8fa'];
  const cars: Car[] = [], nCars = Math.round((segs.length / 95) * track.traffic * lv.traffic);
  for (let k = 0; k < nCars; k++) {
    const oncoming = f() < 0.36, kind = kinds[Math.floor(f() * kinds.length)];
    const sp = REF * (kind === 'auto' ? 0.24 : kind === 'bus' || kind === 'truck' ? 0.3 : 0.42) * (0.8 + f() * 0.4);
    cars.push({
      z: SEG * (150 + f() * (segs.length - 300)), x: oncoming ? (f() < 0.5 ? 0.25 : 0.75) : f() < 0.5 ? -0.25 : -0.75, v: oncoming ? -sp : sp, kind,
      col: kind === 'auto' ? '#e3b341' : kind === 'bus' ? '#b62324' : kind === 'truck' ? '#d97706' : ccol[Math.floor(f() * ccol.length)],
    });
  }
  const walkers: Walker[] = [];
  segs.forEach((s, i) => { if (s.zebra) for (let k = 0; k < 3; k++) walkers.push({ z: i * SEG + SEG * 0.5, x: -1.3 - k * 0.45, vx: 0.45 + f() * 0.3, kind: 'ped', col: ['#e5534b', '#e3b341', '#a371f7', '#3fb950'][k] }); });
  const nCows = Math.round((segs.length / PER_KM) * track.cows * 2);
  for (let k = 0; k < nCows; k++) walkers.push({ z: SEG * (300 + f() * (segs.length - 600)), x: (f() - 0.5) * 1.4, vx: (f() < 0.5 ? -1 : 1) * (0.04 + f() * 0.06), kind: 'cow', col: '#f0ece2' });
  segs[Math.floor(startZ / SEG) + 4].sprites.push({ k: 'banner', off: 0, t: 'START' });
  const finishZ = len - SEG * 80;
  segs[Math.floor(finishZ / SEG)].sprites.push({ k: 'banner', off: 0, t: 'FINISH' });
  const p: Player = { z: rowZ(3), x: -0.5, v: 0, hp: o.hp, maxHp: o.hp, dmg: o.damage || 0, maxDmg: bike.tough, down: 0, weapon: o.weapon, swing: 0, side: 1, kick: false, nitro: bike.nitro, nitroT: 0, punch: o.punch, bike, steer: 0, downFor: 0, thrown: 0, air: 0, vy: 0, yb: segs[Math.floor(rowZ(3) / SEG)].y, scrape: 0 };
  return {
    track, level, lv, segs, len, startZ, finishZ, p, racers, cars, walkers, oil: [], sparks: [], time: 0, count: 3, over: '', place: 12, order: [],
    msg: '3', msgT: 1, cheats: { on: false, pioneer: false, bribed: false, overkill: false, oilT: 0 }, f, events: ['tick'], target: null, finishedAt: 0, knocks: 0, sirenT: -9,
  };
}

/** the classic cheat words: xyzzy switches cheat mode on, plugh switches it off; the rest only work in
 *  cheat mode. Returns a message, or '' when the word does nothing. */
export const CHEATS: { word: string; what: string }[] = [
  { word: 'xyzzy', what: 'cheat mode on (type this first)' }, { word: 'spoon!', what: 'five more nitro boosts' }, { word: "k'thunk!", what: 'a club' },
  { word: 'thwack!', what: 'a chain' }, { word: 'bribe', what: 'the police look the other way' }, { word: 'yes,occifer', what: 'no more police in this race' },
  { word: 'pioneer', what: 'a higher top speed' }, { word: 'drip!drip!', what: 'drip oil behind you for 12 seconds' }, { word: 'overkill', what: 'one hit knocks a rider off' },
  { word: 'plugh', what: 'cheat mode off' },
];
export const CHEAT_WORDS = CHEATS.map((c) => c.word);
export function cheat(r: Race, code: string): string {
  const c = code.trim().toLowerCase();
  if (c === 'xyzzy') { r.cheats.on = true; return 'Cheat mode on'; }
  if (!r.cheats.on) return '';
  switch (c) {
    case 'plugh': r.cheats.on = false; return 'Cheat mode off';
    case 'spoon!': r.p.nitro += 5; return 'Nitro ×5';
    case "k'thunk!": r.p.weapon = 'club'; return 'You have a club';
    case 'thwack!': r.p.weapon = 'chain'; return 'You have a chain';
    case 'bribe': r.cheats.bribed = true; return 'The police look the other way';
    case 'yes,occifer': r.racers = r.racers.filter((x) => !x.cop); if (r.target?.cop) r.target = null; return 'No more police';
    case 'pioneer': r.cheats.pioneer = true; return 'Top speed up';
    case 'drip!drip!': r.cheats.oilT = 12; return 'Dripping oil';
    case 'overkill': r.cheats.overkill = true; return 'One hit knocks them off';
  }
  return '';
}

const segAt = (r: Race, z: number) => r.segs[Math.max(0, Math.min(r.segs.length - 1, Math.floor(z / SEG)))];
/** the road's height under z */
export const roadY = (r: Race, z: number) => { const i = Math.max(0, Math.min(r.segs.length - 2, Math.floor(z / SEG))), f = Math.max(0, Math.min(1, z / SEG - i)); return r.segs[i].y + (r.segs[i + 1].y - r.segs[i].y) * f; };
/** gravity in road units (1 m is 180 units) */
const GRAV = 1764 * 1.6;
export const curveAt = (r: Race, z: number) => segAt(r, z).curve;

/** a simple computer rider: keeps to a clear lane, eases off for bends, swings at riders alongside.
 *  Drives the attract-mode demo and the balance tests. */
export function autopilot(r: Race, fight = 0.04): Input {
  const p = r.p, sp = p.v / topSpeed(r), v = Math.max(p.v, 1);
  // seconds until something is in each lane where we will be
  const obs: { x: number; w: number; t: number; vx: number }[] = [];
  for (const c of r.cars) {
    const dz = c.z - p.z, close = p.v - c.v;
    if (dz > -SEG * 0.6 && (dz < SEG * 0.6 || (close > 0 && dz / close < 2.2))) obs.push({ x: c.x, w: HALF[c.kind] + 0.1, t: dz < SEG * 0.6 ? 0 : dz / close, vx: 0 });
  }
  for (const w of r.walkers) { const dz = w.z - p.z; if (dz > -SEG * 0.3 && dz / v < 2.2) obs.push({ x: w.x, w: w.kind === 'cow' ? 0.26 : 0.12, t: Math.max(0, dz / v), vx: w.vx }); }
  const clear = (lx: number) => { let t = 9; for (const o of obs) if (Math.abs(o.x + o.vx * o.t - lx) < o.w && o.t < t) t = o.t; return t; };
  const lanes = [-0.95, -0.8, -0.65, -0.5, -0.35, -0.2, 0.1, 0.25, 0.5, 0.75];
  const here = clear(p.x);
  let tx = p.x, best = -Infinity;
  for (const l of lanes) {
    const c = clear(l);
    // every lane we cross on the way must stay clear while we cross it
    let ok = true;
    for (const m of lanes) if ((m - p.x) * (m - l) <= 0 && clear(m) < Math.abs(m - p.x) / 1.8 + 0.15) { ok = false; break; }
    if (!ok) continue;
    const score = Math.min(c, 2.2) - 0.35 * Math.abs(l - p.x) - (l > 0 ? 0.45 : 0) - (l === -0.5 ? 0 : 0.03);
    if (score > best) { best = score; tx = l; }
  }
  const bend = Math.max(Math.abs(curveAt(r, p.z + SEG * 6)), Math.abs(curveAt(r, p.z + SEG * 14)));
  const room = Math.min(here, clear(tx));
  const safe = Math.min(room < 0.7 ? 0.3 : 1, (3.9 * p.bike.grip) / Math.max(0.1, bend));
  const aim = tx + curveAt(r, p.z) * sp * 0.02;
  const foe = r.racers.find((x) => x.down <= 0 && !x.done && Math.abs(x.z - p.z) < SEG && Math.abs(x.x - p.x) < 0.19);
  return { left: p.x > aim + 0.025, right: p.x < aim - 0.025, gas: sp < safe, brake: sp > safe + 0.1, hit: foe && r.f() < fight ? Math.sign(foe.x - p.x) || 1 : 0, kick: false, nitro: p.nitro > 0 && sp > 0.8 && bend < 1 && room > 2 };
}
const hitSpark = (r: Race, x: number, y: number, n = 8) => { for (let k = 0; k < n; k++) r.sparks.push({ x, y, vx: (r.f() - 0.5) * 7, vy: -r.f() * 5, t: 0.45 }); };

/** thrown off the bike: the faster you were going, the further you fly and the longer the run back */
function knockOff(r: Race, why: string, bikeDamage: number) {
  const p = r.p;
  if (p.down > 0 || r.over) return;
  const sp = Math.min(1.3, p.v / topSpeed(r));
  p.thrown = sp; p.downFor = p.down = 1.1 + 0.4 + sp * 1.5; p.v *= 0.15; p.dmg += bikeDamage * 0.55; p.hp = Math.max(0, p.hp - 8); p.swing = 0; p.air = 0; p.vy = 0;
  r.msg = p.weapon ? `${why} You dropped the ${p.weapon}.` : why; p.weapon = '';
  r.msgT = 1.6; r.events.push('boom');
  hitSpark(r, W / 2, H - 70, 16);
  if (p.dmg >= p.maxDmg) { p.dmg = p.maxDmg; r.over = 'wrecked'; r.msg = 'WRECKED!'; r.msgT = 99; r.events.push('lose'); return; }
  const cop = !r.cheats.bribed && r.racers.some((x) => x.cop && x.down <= 0 && Math.abs(x.z - p.z) < SEG * 9);
  if (cop) { r.over = 'busted'; r.msg = 'BUSTED!'; r.msgT = 99; r.events.push('siren'); }
}

export function update(r: Race, inp: Input, dt: number) {
  const p = r.p, top = topSpeed(r), seg = segAt(r, p.z), sp = p.v / top;
  r.time += dt;
  if (r.msgT > 0 && r.msgT < 90) r.msgT -= dt;
  for (const s of r.sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.35; s.t -= dt; }
  if (r.sparks.length) r.sparks = r.sparks.filter((s) => s.t > 0);
  if (r.count > 0) {
    const was = Math.ceil(r.count);
    r.count -= dt;
    const now = Math.ceil(r.count);
    if (now !== was) r.events.push(now > 0 ? 'tick' : 'go');
    r.msg = now > 0 ? String(now) : 'GO!'; r.msgT = now > 0 ? 1 : 0.9;
    return;
  }
  if (r.over === 'wrecked' || r.over === 'busted') { p.v = Math.max(0, p.v - top * dt); p.z += p.v * dt; return; }
  const racing = !r.over;
  // ---- the rider
  if (p.down > 0) {
    p.down -= dt; p.v = Math.max(0, p.v - top * 0.9 * dt);
    if (p.downFor - p.down > 1.1 && p.down + dt >= p.downFor - 1.1 && p.down < p.downFor - 1.1) { r.msg = 'Run back to the bike!'; r.msgT = 1; }
    if (p.down <= 0) { p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.75)); p.x = Math.max(-0.9, Math.min(0.9, p.x)); r.msg = 'Back on the bike!'; r.msgT = 0.8; }
  } else {
    const dx = dt * 2 * Math.max(0.15, sp), flying = p.air > 30;
    // a heavy bike: steering builds up and dies away rather than snapping, and does nothing in the air
    p.steer += ((flying ? 0 : (inp.right ? 1 : 0) - (inp.left ? 1 : 0)) - p.steer) * Math.min(1, dt * (flying ? 2 : 7));
    p.x += p.steer * dx * 1.25 * p.bike.grip;
    if (!flying) p.x -= dx * sp * seg.curve * 0.3; // the bend pushes you outwards
    const acc = (top / 5) * p.bike.accel, gas = racing && inp.gas, brake = inp.brake || !racing;
    if (racing && inp.nitro && p.nitro > 0 && p.nitroT <= 0) { p.nitro--; p.nitroT = 2.5; r.events.push('nitro'); }
    if (p.nitroT > 0) p.nitroT -= dt;
    p.v += (brake ? (racing ? -top : -top * 0.35) : gas ? acc : -top / 6) * dt;
    if (p.nitroT > 0) p.v += acc * 1.6 * dt;
    const off = Math.abs(p.x) > 1.05;
    if (off && p.v > top / 4) p.v -= (top / 1.5) * dt;
    p.v = Math.max(0, Math.min(p.nitroT > 0 ? top * 1.3 : top, p.v));
    p.x = Math.max(-2.8, Math.min(2.8, p.x));
    if (off && p.air < 60) for (const s of seg.sprites) {
      const w = s.k === 'bld' || s.k === 'shop' ? (s.w || 1) / 2 : COLL[s.k];
      if (!w || Math.abs(s.off - p.x) >= w + 0.05) continue;
      // a slow nudge just stops you; only a proper hit throws you off
      if (p.v > top * 0.3) knockOff(r, s.k === 'bld' || s.k === 'shop' ? 'Into the wall!' : 'Crashed!', 14 + sp * 26);
      else { p.v *= 0.25; p.x += (p.x > s.off ? 1 : -1) * 0.06; p.dmg += 1; if (p.scrape <= 0) { p.scrape = 0.5; r.events.push('scrape'); } }
      break;
    }
  }
  const pz0 = p.z;
  p.z += p.v * dt;
  if (p.scrape > 0) p.scrape -= dt;
  // over a crest the road drops away faster than gravity can pull you down: you fly
  {
    const ry = roadY(r, p.z);
    if (p.down > 0) { p.air = 0; p.vy = 0; p.yb = ry; }
    else if (p.air > 0 || ry < p.yb + p.vy * dt - GRAV * dt * dt) {
      p.vy -= GRAV * dt; p.yb += p.vy * dt;
      if (p.yb <= ry) { if (p.air > 40) { r.events.push('land'); hitSpark(r, W / 2, H - 20, 6); } p.yb = ry; p.air = 0; p.vy = Math.max(p.vy, 0); }
      else p.air = p.yb - ry;
    } else { p.vy = dt > 0 ? (ry - p.yb) / dt : 0; p.yb = ry; }
  }
  if (p.swing > 0) p.swing -= dt;
  // ---- your fists, feet and weapons
  if (inp.hit && p.down <= 0 && p.swing <= 0 && racing) {
    const wpn = p.weapon ? WEAPON[p.weapon] : null, kick = inp.kick && !wpn;
    p.swing = wpn ? wpn.speed : kick ? 0.42 : 0.26; p.side = inp.hit; p.kick = kick;
    const reach = wpn ? wpn.reach : kick ? KICK : PUNCH;
    let best: Racer | null = null, bd = Infinity;
    for (const x of r.racers) {
      if (x.down > 0 || x.done) continue;
      const dz = Math.abs(x.z - p.z), dx = (x.x - p.x) * inp.hit;
      if (dz < SEG * 1.4 && dx > -0.02 && dx < reach && dz / SEG + Math.abs(dx) < bd) { bd = dz / SEG + Math.abs(dx); best = x; }
    }
    r.events.push('swing');
    if (best) {
      const dmg = r.cheats.overkill ? 9999 : (wpn ? wpn.dmg : kick ? 18 : 12) * p.punch * (best.cop ? 0.8 : 1);
      best.hp -= dmg; best.x += inp.hit * 0.05; best.v *= 0.95; r.events.push('hit'); r.target = best;
      if (!best.cop) best.aggr = Math.min(2.6, best.aggr + 0.12); // they remember who hit them
      hitSpark(r, W / 2 + inp.hit * 70, H - 120);
      if (best.swing > 0 && best.weapon && !p.weapon) { p.weapon = best.weapon; best.weapon = ''; best.swing = 0; r.msg = `You grabbed the ${p.weapon}!`; r.msgT = 1.4; r.events.push('coin'); }
      if (best.hp <= 0) {
        best.down = 3.5; best.hp = best.maxHp * 0.7; best.v *= 0.2; r.knocks++;
        if (best.weapon && !p.weapon) { p.weapon = best.weapon; best.weapon = ''; r.msg = `You took the ${p.weapon}!`; r.events.push('coin'); }
        else r.msg = best.cop ? 'You knocked a cop off!' : `${best.name} is down!`;
        r.msgT = 1.4; r.events.push('boom');
      }
    }
  }
  // ---- traffic, pedestrians and cows
  for (const c of r.cars) {
    const gap0 = c.z - pz0;
    c.z += c.v * dt;
    if (p.down > 0 || !racing || p.air > 120) continue; // a good jump clears a car
    // swept along the road too, so a fast head-on can never pass straight through you between frames
    const reach = HALF[c.kind] + 0.06, side = Math.abs(c.x - p.x), gap = c.z - p.z;
    if ((Math.abs(gap) < SEG * 0.6 || (gap0 > 0) !== (gap > 0)) && Math.abs(gap0) < SEG * 4 && side < reach) {
      const rel = p.v - c.v, away = Math.sign(p.x - c.x) || (p.x < 0 ? -1 : 1);
      if (side > reach - 0.05) {
        // only the edge of the car: you scrape along it and keep going
        p.x = c.x + away * (reach + 0.005); p.v *= c.v < 0 ? 0.8 : 0.9; p.dmg += c.v < 0 ? 3 : 1.5;
        if (p.scrape <= 0) { p.scrape = 0.4; r.events.push('scrape'); hitSpark(r, W / 2 - away * 30, H - 60, 6); }
      } else if (c.v < 0) knockOff(r, 'Head-on!', 40);
      else if (rel > top * 0.35) knockOff(r, 'Rear-ended!', 15 + (rel / top) * 30);
      else { p.v = Math.max(0, c.v * 0.9); p.dmg += 1; p.x += away * 0.02; if (p.scrape <= 0) { p.scrape = 0.4; r.events.push('scrape'); } }
    }
  }
  for (const w of r.walkers) {
    w.x += w.vx * dt;
    if (w.kind === 'ped') { if (w.x > 1.5) w.x = -1.5; }
    else if (Math.abs(w.x) > 0.8) w.vx = -w.vx;
    if (p.down <= 0 && racing && p.air < 120 && Math.abs(w.z - p.z) < SEG * 0.6 && Math.abs(w.x - p.x) < (w.kind === 'cow' ? 0.15 : 0.06)) knockOff(r, w.kind === 'cow' ? 'Holy cow!' : 'Watch the crossing!', 20);
  }
  if (r.cheats.oilT > 0) { r.cheats.oilT -= dt; if (Math.floor(r.time * 4) !== Math.floor((r.time - dt) * 4)) r.oil.push(p.z - SEG * 2, p.x); }
  // ---- rivals and police
  for (const x of r.racers) {
    const xt = speedOf(x.bike);
    if (x.down > 0) { x.down -= dt; x.v = Math.max(0, x.v - xt * dt); x.z += x.v * dt; continue; }
    if (x.done) { x.v = Math.max(xt * 0.3, x.v - xt * 0.3 * dt); x.z += x.v * dt; continue; }
    const gap = x.z - p.z;
    // rivals obey the same grip limit in bends as you do
    const bend = Math.max(Math.abs(curveAt(r, x.z + SEG * 6)), Math.abs(curveAt(r, x.z + SEG * 14)));
    let want = xt * x.skill * Math.min(1, (3.9 * x.bike.grip) / Math.max(0.1, bend));
    if (x.cop) {
      const chasing = racing && !r.cheats.bribed && x.chase > 0 && Math.abs(gap) < SEG * 30;
      if (chasing) {
        x.chase -= dt; want = Math.min(xt * 1.05, Math.max(xt * 0.5, p.v * (gap > SEG ? 0.94 : gap < -SEG ? 1.1 : 1)));
        if (Math.abs(gap) < SEG * 20 && r.time - r.sirenT > 4.5) { r.sirenT = r.time; r.events.push('siren'); }
      }
      else want = xt * 0.5;
    } else if (gap > SEG * 40) want *= 0.93;
    else if (gap < -SEG * 40) want *= 1.07;
    x.v += Math.sign(want - x.v) * Math.min(Math.abs(want - x.v), (xt / 4.5) * dt);
    // pick a clear lane
    const ahead = r.cars.filter((c) => c.z > x.z - SEG * 0.5 && c.z - x.z < Math.max(SEG * 4, (x.v - c.v) * 0.9));
    const blocked = (lx: number) => ahead.some((c) => Math.abs(c.x - lx) < HALF[c.kind] + 0.1);
    let tx = blocked(x.home) ? x.x : x.home;
    if (blocked(x.x)) { const free = [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].filter((l) => !blocked(l)).sort((a, b) => Math.abs(a - x.x) - Math.abs(b - x.x)); if (free.length) tx = free[0]; }
    const near = racing && p.down <= 0 && Math.abs(gap) < SEG * 1.4 && !(x.cop && r.cheats.bribed);
    if (near && Math.abs(p.x - x.x) < 0.45 && (x.cop || x.aggr > 0.45)) tx = p.x - (Math.sign(p.x - x.x) || 1) * 0.16;
    x.x += Math.sign(tx - x.x) * Math.min(Math.abs(tx - x.x), dt * 0.9);
    x.x = Math.max(-0.95, Math.min(0.95, x.x));
    x.z += x.v * dt;
    for (const c of ahead) if (Math.abs(c.z - x.z) < SEG * 0.5 && Math.abs(c.x - x.x) < HALF[c.kind] + 0.04 && r.f() < dt * 6) { x.down = 2.8; x.v *= 0.2; }
    for (let k = 0; k < r.oil.length; k += 2) if (Math.abs(r.oil[k] - x.z) < SEG * 0.5 && Math.abs(r.oil[k + 1] - x.x) < 0.15) { x.down = 3; x.v *= 0.2; }
    // bumping
    if (p.down <= 0 && Math.abs(gap) < SEG * 0.5 && Math.abs(x.x - p.x) < 0.12) { const s = Math.sign(x.x - p.x) || 1; x.x += s * dt * 1.2; p.x -= s * dt * 0.6; }
    // fights
    if (x.swing > 0) {
      x.swing -= dt;
      if (x.swing <= 0 && near && Math.abs(p.x - x.x) < (x.weapon ? WEAPON[x.weapon].reach : PUNCH) + 0.02) {
        p.hp -= (x.weapon ? WEAPON[x.weapon].dmg * 0.7 : 9) * (1 + r.level * 0.08); p.x += x.side * 0.04; r.events.push('hurt');
        hitSpark(r, W / 2 - x.side * 40, H - 130, 6);
        if (p.hp <= 0) { p.hp = 0; knockOff(r, x.cop ? 'Lathi charge!' : `${x.name} knocked you off!`, 6); }
      }
    } else if (x.cool > 0) x.cool -= dt;
    else if (near && Math.abs(p.x - x.x) < 0.3 && r.f() < dt * 1.8 * x.aggr) { x.swing = (x.weapon ? WEAPON[x.weapon].speed : 0.3) + 0.12; x.side = Math.sign(p.x - x.x) || 1; x.cool = 1 + r.f() * 1.4; }
    if (!x.cop && x.z >= r.finishZ) { x.done = true; r.order.push(x.name); }
  }
  // the nearest rider gets the second health bar
  let best: Racer | null = null, bd = SEG * 2.5;
  for (const x of r.racers) if (x.down <= 0 && !x.done && Math.abs(x.z - p.z) < bd) { bd = Math.abs(x.z - p.z); best = x; }
  r.target = best;
  if (racing) r.place = 1 + r.racers.filter((x) => !x.cop && (x.done || x.z > p.z)).length;
  if (racing && p.z >= r.finishZ) {
    r.over = 'finished'; r.order.push(''); r.finishedAt = r.time;
    r.msg = `Finished ${ordinal(r.place)}${r.place <= 3 ? '!' : ''}`; r.msgT = 99; r.events.push(r.place <= 3 ? 'win' : 'lose');
  }
}

// ---------------------------------------------------------------- drawing
type G = CanvasRenderingContext2D;
interface Pt { x: number; y: number; w: number; s: number }
function project(x: number, y: number, z: number, cy: number, cz: number): Pt {
  const dz = z - cz;
  if (dz < 1) return { x: 0, y: H * 4, w: 0, s: 0 };
  const s = CAM_D / dz;
  return { x: W / 2 - s * x * (W / 2), y: H / 2 - s * (y - cy) * (H / 2), w: s * ROAD * (W / 2), s };
}
function quad(g: G, col: string, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number) { g.fillStyle = col; g.beginPath(); g.moveTo(x1 - w1, y1); g.lineTo(x2 - w2, y2); g.lineTo(x2 + w2, y2); g.lineTo(x1 + w1, y1); g.closePath(); g.fill(); }
function rr(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const font = (px: number, wt = 800) => `${wt} ${Math.max(6, px)}px 'JetBrains Mono',monospace`;

/** a rider seen from behind; k = scale */
export function drawBike(g: G, x: number, y: number, k: number, body: string, jacket: string, o: { lean?: number; swing?: number; side?: number; weapon?: Weapon; cop?: boolean; down?: boolean; t?: number; kick?: boolean } = {}) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 2, 30, 6, 0, 0, 7); g.fill();
  if (o.down) { g.rotate(1.45); g.translate(14, 8); }
  g.rotate((o.lean || 0) * 0.16);
  g.fillStyle = '#111'; rr(g, -9, -30, 18, 32, 7); g.fill();
  g.fillStyle = body; rr(g, -18, -52, 36, 24, 8); g.fill();
  g.fillStyle = '#d0d7de'; g.fillRect(-21, -34, 6, 9); g.fillRect(15, -34, 6, 9);
  g.fillStyle = '#ff5a4a'; g.fillRect(-7, -48, 14, 5);
  g.fillStyle = '#e6edf3'; g.fillRect(-9, -40, 18, 6);
  if (o.cop) { const on = Math.floor((o.t || 0) * 8) % 2; g.fillStyle = on ? '#2f81f7' : '#ff3b30'; g.fillRect(-16, -60, 9, 7); g.fillStyle = on ? '#ff3b30' : '#2f81f7'; g.fillRect(7, -60, 9, 7); }
  if (!o.down) {
    g.fillStyle = jacket; rr(g, -15, -86, 30, 36, 9); g.fill();
    g.fillStyle = '#1f2328'; rr(g, -14, -56, 12, 14, 4); g.fill(); rr(g, 2, -56, 12, 14, 4); g.fill();
    g.fillStyle = o.cop ? '#f5f5f5' : '#30363d'; g.beginPath(); g.arc(0, -96, 13, 0, 7); g.fill();
    g.fillStyle = o.cop ? '#d4a017' : body; g.beginPath(); g.arc(0, -98, 12.5, Math.PI, 0); g.fill();
    const sw = o.swing && o.swing > 0 ? 1 : 0, sd = o.side || 1;
    g.strokeStyle = jacket; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-12, -78); g.lineTo(sw && sd < 0 ? -46 : -26, sw && sd < 0 ? -84 : -60); g.stroke();
    g.beginPath(); g.moveTo(12, -78); g.lineTo(sw && sd > 0 ? 46 : 26, sw && sd > 0 ? -84 : -60); g.stroke();
    if (o.kick && sw) { g.strokeStyle = '#1f2328'; g.lineWidth = 8; g.beginPath(); g.moveTo(sd * 10, -46); g.lineTo(sd * 50, -34); g.stroke(); }
    if (o.weapon) {
      const hx = sw ? sd * 46 : 26, hy = sw ? -84 : -60;
      if (o.weapon === 'chain') { g.strokeStyle = '#c9d1d9'; g.lineWidth = 2.5; g.setLineDash([3, 2]); g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(hx + sd * (sw ? 30 : 6), hy + (sw ? -10 : 18), hx + sd * (sw ? 44 : 4), hy + (sw ? 10 : 30)); g.stroke(); g.setLineDash([]); }
      else { g.strokeStyle = o.weapon === 'lathi' ? '#a1887f' : '#6d4c41'; g.lineWidth = o.weapon === 'lathi' ? 4 : 6; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (sw ? sd * 40 : 6), hy + (sw ? -6 : -34)); g.stroke(); }
    }
  }
  g.restore();
  if (o.down) { // the rider, thrown clear
    g.save(); g.translate(x - 40 * k * (o.side || 1), y - 6 * k); g.scale(k, k); g.rotate(-1.2);
    g.fillStyle = jacket; rr(g, -15, -40, 30, 34, 9); g.fill();
    g.fillStyle = o.cop ? '#f5f5f5' : '#30363d'; g.beginPath(); g.arc(0, -50, 12, 0, 7); g.fill();
    g.restore();
  }
}

function vehicle(g: G, c: Car, x: number, y: number, k: number) {
  const front = c.v < 0, w = (c.kind === 'bus' || c.kind === 'truck' ? 110 : c.kind === 'auto' ? 62 : 92) * k, h = (c.kind === 'bus' ? 120 : c.kind === 'truck' ? 112 : c.kind === 'auto' ? 66 : 58) * k;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x - w / 2, y - 6 * k, w, 8 * k);
  g.fillStyle = c.col; rr(g, x - w / 2, y - h, w, h - 4 * k, 8 * k); g.fill();
  if (c.kind === 'auto') { g.fillStyle = '#1f2328'; rr(g, x - w / 2 - 2 * k, y - h - 6 * k, w + 4 * k, 24 * k, 7 * k); g.fill(); g.fillStyle = '#2d6a2a'; g.fillRect(x - w / 2, y - h * 0.5, w, h * 0.18); }
  g.fillStyle = front ? '#9ecbff66' : '#1f2328'; rr(g, x - w * 0.38, y - h * 0.92, w * 0.76, h * 0.32, 4 * k); g.fill();
  if (c.kind === 'truck' && !front && k > 0.3) { g.fillStyle = '#fff'; g.font = font(10 * k); g.textAlign = 'center'; g.fillText('HORN OK PLEASE', x, y - h * 0.42); }
  if (c.kind === 'bus' && k > 0.3) { g.fillStyle = '#ffffffcc'; for (let j = 0; j < 3; j++) g.fillRect(x - w * 0.42 + j * w * 0.3, y - h * 0.55, w * 0.24, h * 0.12); }
  g.fillStyle = front ? '#fff7c2' : '#ff4d4d';
  g.fillRect(x - w * 0.44, y - h * 0.3, w * 0.14, h * 0.1); g.fillRect(x + w * 0.3, y - h * 0.3, w * 0.14, h * 0.1);
  g.fillStyle = '#111'; g.fillRect(x - w * 0.42, y - 6 * k, w * 0.16, 7 * k); g.fillRect(x + w * 0.26, y - 6 * k, w * 0.16, 7 * k);
}

function sprite(g: G, s: Spr, X: number, y: number, k: number, rw: number) {
  const x = X + rw * s.off;
  switch (s.k) {
    case 'bld': case 'shop': {
      const w = (s.w || 1) * rw, h = (s.h || 200) * k * 1.4;
      g.fillStyle = s.col || '#999'; g.fillRect(x - w / 2, y - h, w, h);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - w / 2, y - h, w, h * 0.05);
      if (s.k === 'shop') {
        for (let j = 0; j < 6; j++) { g.fillStyle = j % 2 ? '#f5f5f5' : '#d73a49'; g.fillRect(x - w / 2 + (j * w) / 6, y - h * 0.62, w / 6 + 1, h * 0.14); }
        g.fillStyle = '#1f2328'; g.fillRect(x - w * 0.4, y - h * 0.48, w * 0.8, h * 0.48);
        if (k > 0.12) { g.fillStyle = '#fff'; g.font = font(h * 0.2); g.textAlign = 'center'; g.fillText(s.t || '', x, y - h * 0.7); }
      } else {
        const cw = 26 * k, ch = 30 * k;
        if (cw > 4) { g.fillStyle = '#ffe9a8aa'; for (let yy = y - h + ch; yy < y - ch * 1.6; yy += ch * 1.6) for (let xx = x - w / 2 + cw * 0.6; xx < x + w / 2 - cw; xx += cw * 1.7) g.fillRect(xx, yy, cw, ch * 0.8); }
        g.fillStyle = '#3d2b1f'; g.fillRect(x - 24 * k, y - 60 * k, 48 * k, 60 * k);
      }
      break;
    }
    case 'lamp': g.fillStyle = '#4b5158'; g.fillRect(x - 3 * k, y - 230 * k, 6 * k, 230 * k); g.fillRect(x - (s.off > 0 ? 44 : 0) * k, y - 230 * k, 44 * k, 5 * k); g.fillStyle = '#fff3c4'; g.fillRect(x + (s.off > 0 ? -46 : 36) * k, y - 226 * k, 10 * k, 6 * k); break;
    case 'bill': g.fillStyle = '#4b5158'; g.fillRect(x - 4 * k, y - 140 * k, 8 * k, 140 * k); g.fillStyle = ['#1f6feb', '#b62324', '#1a7f37'][s.n || 0]; g.fillRect(x - 120 * k, y - 250 * k, 240 * k, 110 * k); if (k > 0.1) { g.fillStyle = '#fff'; g.font = font(34 * k); g.textAlign = 'center'; g.fillText(['OPENPLAY', 'CHAI 5₹', 'RIDE SAFE'][s.n || 0], x, y - 182 * k); } break;
    case 'tree': g.fillStyle = '#6d4c41'; g.fillRect(x - 7 * k, y - 80 * k, 14 * k, 80 * k); g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(x, y - 110 * k, 55 * k, 0, 7); g.fill(); g.fillStyle = '#388e3c'; g.beginPath(); g.arc(x - 18 * k, y - 125 * k, 30 * k, 0, 7); g.fill(); break;
    case 'pine': g.fillStyle = '#5d4037'; g.fillRect(x - 6 * k, y - 40 * k, 12 * k, 40 * k); g.fillStyle = '#1b5e20'; for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(x, y - (200 - j * 40) * k); g.lineTo(x + (50 + j * 12) * k, y - (80 - j * 20) * k); g.lineTo(x - (50 + j * 12) * k, y - (80 - j * 20) * k); g.fill(); } break;
    case 'bush': g.fillStyle = '#33691e'; g.beginPath(); g.ellipse(x, y - 22 * k, 60 * k, 26 * k, 0, 0, 7); g.fill(); break;
    case 'rock': g.fillStyle = '#7d7d7d'; g.beginPath(); g.moveTo(x - 60 * k, y); g.lineTo(x - 40 * k, y - 60 * k); g.lineTo(x + 20 * k, y - 75 * k); g.lineTo(x + 60 * k, y); g.fill(); g.fillStyle = '#9e9e9e'; g.beginPath(); g.moveTo(x - 40 * k, y - 60 * k); g.lineTo(x + 20 * k, y - 75 * k); g.lineTo(x, y - 30 * k); g.fill(); break;
    case 'mile': g.fillStyle = '#f5f5f5'; rr(g, x - 22 * k, y - 60 * k, 44 * k, 60 * k, 18 * k); g.fill(); g.fillStyle = '#f2cc60'; g.beginPath(); g.arc(x, y - 44 * k, 22 * k, Math.PI, 0); g.fill(); if (k > 0.15) { g.fillStyle = '#1f2328'; g.font = font(15 * k); g.textAlign = 'center'; g.fillText(`${s.n}km`, x, y - 18 * k); } break;
    case 'fall': g.fillStyle = '#6d6d6d'; g.fillRect(x - 90 * k, y - 360 * k, 180 * k, 360 * k); g.fillStyle = '#bfe3ff'; for (let j = 0; j < 6; j++) g.fillRect(x - 70 * k + j * 26 * k, y - 350 * k, 12 * k, 350 * k); break;
    case 'post': g.fillStyle = '#f5f5f5'; g.fillRect(x - 4 * k, y - 34 * k, 8 * k, 34 * k); g.fillStyle = '#e53935'; g.fillRect(x - 4 * k, y - 34 * k, 8 * k, 8 * k); break;
    case 'banner': {
      if (k > 2) break; // we are riding under it
      const l = X - rw * 1.15, r2 = X + rw * 1.15, top = y - 300 * k;
      g.fillStyle = '#4b5158'; g.fillRect(l - 6 * k, top, 12 * k, 300 * k); g.fillRect(r2 - 6 * k, top, 12 * k, 300 * k);
      g.fillStyle = s.t === 'FINISH' ? '#f5f5f5' : '#1f6feb'; g.fillRect(l, top, r2 - l, 64 * k);
      if (s.t === 'FINISH') for (let j = 0; j < 24; j++) { g.fillStyle = '#111'; g.fillRect(l + ((r2 - l) * j) / 24, top + (j % 2 ? 0 : 32 * k), (r2 - l) / 24, 32 * k); }
      if (k > 0.05) { g.fillStyle = s.t === 'FINISH' ? '#d73a49' : '#fff'; g.font = font(48 * k); g.textAlign = 'center'; g.fillText(s.t || '', X, top + 50 * k); }
      break;
    }
  }
}

function walker(g: G, w: Walker, x: number, y: number, k: number) {
  if (w.kind === 'cow') {
    const d = w.vx >= 0 ? 1 : -1;
    g.fillStyle = '#f0ece2'; rr(g, x - 55 * k, y - 80 * k, 110 * k, 52 * k, 14 * k); g.fill();
    g.fillStyle = '#5d4037'; g.fillRect(x - 30 * k, y - 76 * k, 26 * k, 20 * k);
    g.fillStyle = '#e8e2d4'; g.fillRect(x - 46 * k, y - 30 * k, 12 * k, 30 * k); g.fillRect(x + 34 * k, y - 30 * k, 12 * k, 30 * k);
    g.fillStyle = '#efe9dc'; g.beginPath(); g.arc(x + d * 58 * k, y - 82 * k, 18 * k, 0, 7); g.fill();
    g.strokeStyle = '#8d6e63'; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(x + d * 48 * k, y - 96 * k); g.lineTo(x + d * 40 * k, y - 112 * k); g.moveTo(x + d * 68 * k, y - 96 * k); g.lineTo(x + d * 76 * k, y - 112 * k); g.stroke();
  } else {
    g.fillStyle = w.col; rr(g, x - 12 * k, y - 70 * k, 24 * k, 42 * k, 6 * k); g.fill();
    g.fillStyle = '#c68642'; g.beginPath(); g.arc(x, y - 80 * k, 10 * k, 0, 7); g.fill();
    g.fillStyle = '#1f2328'; const st = Math.sin(w.x * 40) * 4 * k; g.fillRect(x - 10 * k + st, y - 28 * k, 8 * k, 28 * k); g.fillRect(x + 2 * k - st, y - 28 * k, 8 * k, 28 * k);
  }
}

export function draw(g: G, r: Race, me: { name: string; jacket: string }, o: { hud?: boolean } = {}) {
  const p = r.p, th = r.track.theme, camZ = p.z - PZ, base = Math.max(0, Math.floor(camZ / SEG)), pct = (camZ - base * SEG) / SEG;
  const pi = Math.min(r.segs.length - 2, Math.floor(p.z / SEG)), pf = p.z / SEG - pi;
  // in the air the camera rises with you for half the height; the other half lifts the bike on screen
  const camY = r.segs[pi].y + (r.segs[pi + 1].y - r.segs[pi].y) * pf + CAM_H + p.air * 0.5, lift = (p.air * 0.5 * (H / 2)) / CAM_H;
  const sky = g.createLinearGradient(0, 0, 0, H / 2); sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // far hills and skyline slide with the bends
  let bend = 0;
  for (let k = 0; k < Math.min(base, r.segs.length); k += 4) bend += r.segs[k].curve * 4;
  const sh = bend * 0.9;
  g.fillStyle = th.far; g.beginPath(); g.moveTo(0, H / 2 + 4);
  for (let x = 0; x <= W; x += 16) g.lineTo(x, H / 2 - 62 - Math.sin((x + sh * 0.3) / 120) * 30 - Math.sin((x + sh * 0.3) / 41) * 10);
  g.lineTo(W, H / 2 + 4); g.fill();
  g.fillStyle = th.hills;
  if (r.track.id === 'city') { for (let x = -(((sh * 0.6) % 60) + 60) % 60; x < W; x += 60) { const xi = Math.round(x + sh * 0.6), hh = 36 + Math.abs((xi * 7919 + 13) % 70); g.fillRect(x, H / 2 - hh, 46, hh + 4); } }
  else { g.beginPath(); g.moveTo(0, H / 2 + 10); for (let x = 0; x <= W; x += 16) g.lineTo(x, H / 2 - 22 - Math.sin((x + sh * 0.6) / 70) * 18); g.lineTo(W, H / 2 + 10); g.fill(); }
  // the road, near to far
  let maxY = H, x = 0, dx = -(r.segs[base].curve * pct);
  const shown: { i: number; a: Pt; b: Pt; clip: number }[] = [];
  for (let n = 0; n < DRAW; n++) {
    const i = base + n;
    if (i >= r.segs.length - 1) break;
    const A = r.segs[i], B = r.segs[i + 1];
    const a = project(p.x * ROAD - x, A.y, i * SEG, camY, camZ);
    x += dx; dx += A.curve;
    const b = project(p.x * ROAD - x, B.y, (i + 1) * SEG, camY, camZ);
    shown.push({ i, a, b, clip: maxY });
    if (a.s <= 0 || a.y <= b.y || b.y >= maxY) continue;
    const alt = Math.floor(i / 3) % 2;
    g.fillStyle = th.grass[alt]; g.fillRect(0, b.y, W, a.y - b.y + 1);
    quad(g, th.rumble[alt], a.x, a.y, a.w * 1.12, b.x, b.y, b.w * 1.12);
    quad(g, th.road[alt], a.x, a.y, a.w, b.x, b.y, b.w);
    if (A.zebra) for (let k = -5; k <= 5; k++) quad(g, '#f5f5f5', a.x + a.w * k * 0.18, a.y, a.w * 0.06, b.x + b.w * k * 0.18, b.y, b.w * 0.06);
    else {
      quad(g, th.centre, a.x - a.w * 0.025, a.y, a.w * 0.01, b.x - b.w * 0.025, b.y, b.w * 0.01);
      quad(g, th.centre, a.x + a.w * 0.025, a.y, a.w * 0.01, b.x + b.w * 0.025, b.y, b.w * 0.01);
      if (alt) for (const o of [-0.5, 0.5]) quad(g, th.lane, a.x + a.w * o, a.y, a.w * 0.014, b.x + b.w * o, b.y, b.w * 0.014);
    }
    if (i === Math.floor(r.finishZ / SEG) || i === Math.floor(r.startZ / SEG) + 4) for (let k = -6; k < 6; k++) quad(g, k % 2 ? '#111' : '#fff', a.x + (a.w * (k + 0.5)) / 6, a.y, a.w / 12, b.x + (b.w * (k + 0.5)) / 6, b.y, b.w / 12);
    const fog = n / DRAW;
    if (fog > 0.5) { g.globalAlpha = Math.min(0.85, (fog - 0.5) * 1.2); g.fillStyle = th.fog; g.fillRect(0, b.y, W, a.y - b.y + 1); g.globalAlpha = 1; }
    maxY = b.y;
  }
  // everything standing on the road, far to near
  type Obj = { z: number; kind: 0 | 1 | 2 | 3; o: any };
  const buckets = new Map<number, Obj[]>();
  const put = (z: number, kind: Obj['kind'], o: any) => { if (z <= camZ + 1 || z >= camZ + SEG * DRAW) return; const i = Math.floor(z / SEG); let e = buckets.get(i); if (!e) buckets.set(i, (e = [])); e.push({ z, kind, o }); };
  for (const c of r.cars) put(c.z, 1, c);
  for (const w of r.walkers) put(w.z, 2, w);
  for (const x2 of r.racers) put(x2.z, 3, x2);
  for (let k = 0; k < r.oil.length; k += 2) put(r.oil[k], 0, r.oil[k + 1]);
  const near: (() => void)[] = [];
  for (let n = shown.length - 1; n >= 0; n--) {
    const { i, a, b, clip } = shown[n];
    if (a.s <= 0) continue;
    const k = a.s * KS;
    g.save(); g.beginPath(); g.rect(0, 0, W, clip); g.clip();
    for (const s of r.segs[i].sprites) sprite(g, s, a.x, a.y, k, a.w);
    g.restore();
    const objs = buckets.get(i);
    if (!objs) continue;
    objs.sort((u, v) => v.z - u.z);
    for (const ob of objs) {
      const t = ob.z / SEG - i, X = a.x + (b.x - a.x) * t, Y = a.y + (b.y - a.y) * t, RW = a.w + (b.w - a.w) * t, K = RW / UPX;
      const paint = () => {
        g.save(); g.beginPath(); g.rect(0, 0, W, clip); g.clip();
        if (ob.kind === 0) { g.fillStyle = 'rgba(8,8,8,.8)'; g.beginPath(); g.ellipse(X + RW * ob.o, Y, 0.16 * RW, 0.04 * RW, 0, 0, 7); g.fill(); }
        else if (ob.kind === 1) vehicle(g, ob.o, X + RW * ob.o.x, Y, K);
        else if (ob.kind === 2) walker(g, ob.o, X + RW * ob.o.x, Y, K);
        else {
          const rd: Racer = ob.o, rx = X + RW * rd.x;
          drawBike(g, rx, Y, K, rd.cop ? '#f5f5f5' : rd.bike.col, rd.cop ? '#1f3b70' : rd.col, { swing: rd.swing, side: rd.side, weapon: rd.weapon, cop: rd.cop, down: rd.down > 0, t: r.time });
          if (rd.z >= p.z && rd.z - p.z < SEG * 7 && K > 0.3 && rd.down <= 0) { g.fillStyle = rd.cop ? '#9ecbff' : '#fff'; g.font = font(Math.min(14, 13 * K), 700); g.textAlign = 'center'; g.fillText(rd.cop ? 'POLICE' : rd.name, rx, Y - 124 * K); }
        }
        g.restore();
      };
      if (ob.z < p.z) near.push(paint); else paint();
    }
  }
  // you
  const bounce = p.v > 0 && p.down <= 0 && p.air <= 0 ? Math.sin(p.z / 260) * 1.5 : 0, PK = 1.3;
  if (lift > 1) { g.fillStyle = `rgba(0,0,0,${Math.max(0.12, 0.35 - lift / 300)})`; g.beginPath(); g.ellipse(W / 2, H - 12 + lift, 34 * PK, 7 * PK, 0, 0, 7); g.fill(); }
  if (p.nitroT > 0) { g.fillStyle = `rgba(88,166,255,${0.35 + 0.25 * Math.sin(r.time * 40)})`; g.beginPath(); g.ellipse(W / 2, H - 22 - lift, 18, 30, 0, 0, 7); g.fill(); }
  if (p.down > 0) spill(g, r, me.jacket, PK);
  else drawBike(g, W / 2, H - 14 + bounce - lift, PK, p.bike.col, me.jacket, { lean: p.steer + (lift > 1 ? -0.15 : 0), swing: p.swing, side: p.side, weapon: p.weapon, kick: p.kick });
  for (const f of near) f();
  for (const s of r.sparks) { g.fillStyle = `rgba(255,${180 + Math.floor(s.t * 150)},80,${Math.min(1, s.t * 2)})`; g.fillRect(s.x, s.y, 3, 3); }
  if (o.hud !== false) hud(g, r, me);
}

/** the spill: the bike skids on its side while the rider tumbles up the road, gets up and runs back */
function spill(g: G, r: Race, jacket: string, k: number) {
  const p = r.p, t = p.downFor - p.down, side = p.side || 1;
  // the bike, lying on its side
  g.save(); g.translate(W / 2 + side * 6, H - 22); g.scale(k, k); g.rotate(side * 1.45);
  g.fillStyle = '#111'; rr(g, -9, -30, 18, 32, 7); g.fill(); g.fillStyle = p.bike.col; rr(g, -18, -52, 36, 24, 8); g.fill(); g.fillStyle = '#d0d7de'; g.fillRect(-21, -34, 6, 9); g.fillRect(15, -34, 6, 9);
  g.restore();
  if (t < 1.1 && p.v > 1) for (let n = 0; n < 2; n++) r.sparks.push({ x: W / 2 + (r.f() - 0.5) * 30, y: H - 24, vx: (r.f() - 0.5) * 6, vy: -r.f() * 3, t: 0.3 });
  // the rider: thrown out ahead (smaller, higher up the screen), then running back to the bike
  const far = 40 + p.thrown * 150, toss = 1.1, run = Math.max(0.3, p.downFor - toss - 0.4);
  let d: number, hop = 0, roll = 0, legs = 0;
  if (t < toss) { const q = t / toss; d = far * Math.sin((q * Math.PI) / 2); hop = Math.sin(q * Math.PI) * (30 + p.thrown * 40) * (1 - q * 0.5); roll = q * 9 * side; }
  else { const q = Math.min(1, (t - toss) / run); d = far * (1 - q); legs = Math.sin(t * 18); }
  const sc = k * (1 - d / 420), x = W / 2 - side * (34 + d * 0.15), y = H - 30 - d * 0.55 - hop;
  g.save(); g.translate(x, y); g.scale(sc, sc);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 26 + hop / sc, 18, 5, 0, 0, 7); g.fill();
  if (t < toss) {
    g.rotate(roll);
    g.fillStyle = jacket; rr(g, -14, -18, 28, 32, 9); g.fill(); g.fillStyle = '#1f2328'; g.fillRect(-12, 12, 9, 14); g.fillRect(3, 12, 9, 14);
    g.fillStyle = '#30363d'; g.beginPath(); g.arc(0, -28, 12, 0, 7); g.fill();
  } else if (p.down > 0.4) {
    // running back towards you
    g.strokeStyle = '#1f2328'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-5, 10); g.lineTo(-5 - legs * 9, 30); g.moveTo(5, 10); g.lineTo(5 + legs * 9, 30); g.stroke();
    g.fillStyle = jacket; rr(g, -14, -26, 28, 38, 9); g.fill();
    g.strokeStyle = jacket; g.lineWidth = 7; g.beginPath(); g.moveTo(-12, -18); g.lineTo(-22, -4 + legs * 8); g.moveTo(12, -18); g.lineTo(22, -4 - legs * 8); g.stroke();
    g.fillStyle = '#30363d'; g.beginPath(); g.arc(0, -36, 12, 0, 7); g.fill(); g.fillStyle = '#9ecbff66'; g.fillRect(-8, -38, 16, 5);
  } else {
    // swinging a leg back over
    g.fillStyle = jacket; rr(g, -14, -26, 28, 38, 9); g.fill(); g.fillStyle = '#30363d'; g.beginPath(); g.arc(0, -36, 12, 0, 7); g.fill();
  }
  g.restore();
}

function hud(g: G, r: Race, me: { name: string }) {
  const p = r.p;
  const bar = (x0: number, y0: number, w0: number, v: number, col: string, label: string) => {
    g.fillStyle = '#e6edf3'; g.font = font(11, 700); g.textAlign = 'left'; g.fillText(label, x0, y0 - 4);
    g.fillStyle = '#30363d'; g.fillRect(x0, y0, w0, 9); g.fillStyle = col; g.fillRect(x0, y0, w0 * Math.max(0, Math.min(1, v)), 9);
  };
  g.fillStyle = 'rgba(13,17,23,.74)'; rr(g, 8, 8, 304, 108, 10); g.fill();
  g.fillStyle = '#e6edf3'; g.font = font(24); g.textAlign = 'left'; g.fillText(r.over === 'wrecked' || r.over === 'busted' ? 'DNF' : ordinal(r.place), 18, 38);
  g.font = font(12, 700); g.fillStyle = '#8b949e'; g.fillText(`of 12 · ${r.track.name} · L${r.level}`, 84, 36);
  bar(18, 58, 136, p.hp / p.maxHp, p.hp > p.maxHp * 0.35 ? '#3fb950' : '#f85149', me.name);
  bar(166, 58, 136, 1 - p.dmg / p.maxDmg, p.dmg < p.maxDmg * 0.7 ? '#e3b341' : '#f85149', 'bike');
  if (r.target) bar(18, 92, 136, r.target.hp / r.target.maxHp, r.target.cop ? '#58a6ff' : '#db61a2', r.target.cop ? 'police' : r.target.name);
  g.fillStyle = '#e6edf3'; g.font = font(11, 700); g.textAlign = 'left';
  g.fillText(`${p.weapon ? p.weapon.toUpperCase() : 'FISTS'}${p.bike.nitro || p.nitro ? `  NITRO ${p.nitro}` : ''}`, 166, 101);
  if (r.cheats.on) { g.fillStyle = '#d2a8ff'; g.textAlign = 'right'; g.fillText('CHEATS ON', 302, 54); }
  // rear-view mirror: who is right behind you
  const mx = W / 2 - 90, my = 10;
  g.fillStyle = '#0d1117cc'; rr(g, mx - 4, my - 4, 188, 46, 12); g.fill();
  g.fillStyle = r.track.theme.road[0]; rr(g, mx, my, 180, 38, 9); g.fill();
  g.save(); rr(g, mx, my, 180, 38, 9); g.clip();
  for (const x of r.racers) {
    const gap = p.z - x.z;
    if (gap <= 0 || gap > SEG * 18) continue;
    const q = 1 - gap / (SEG * 18), sx = mx + 90 - (x.x - p.x) * 70, sz = 4 + q * 9;
    g.fillStyle = x.cop ? (Math.floor(r.time * 8) % 2 ? '#58a6ff' : '#f85149') : x.col;
    g.beginPath(); g.arc(sx, my + 30 - q * 8, sz, 0, 7); g.fill();
  }
  g.restore();
  g.strokeStyle = '#8b949e'; g.lineWidth = 2; rr(g, mx, my, 180, 38, 9); g.stroke();
  // speed and distance
  g.fillStyle = 'rgba(13,17,23,.74)'; rr(g, W - 172, 8, 164, 90, 10); g.fill();
  const kmh = Math.round(p.v / KMH), fr = Math.min(1, p.v / (p.bike.top * KMH * 1.3));
  g.strokeStyle = '#30363d'; g.lineWidth = 7; g.beginPath(); g.arc(W - 130, 52, 26, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
  g.strokeStyle = p.nitroT > 0 ? '#58a6ff' : '#e3b341'; g.beginPath(); g.arc(W - 130, 52, 26, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * fr)); g.stroke();
  g.fillStyle = '#e6edf3'; g.font = font(22); g.textAlign = 'right'; g.fillText(String(kmh), W - 40, 50);
  g.fillStyle = '#8b949e'; g.font = font(11, 700); g.fillText('km/h', W - 16, 50);
  g.textAlign = 'center'; g.fillText(`${Math.max(0, (r.finishZ - p.z) / SEG / PER_KM).toFixed(1)} km to go`, W - 90, 76);
  g.fillStyle = '#30363d'; g.fillRect(W - 160, 86, 140, 5);
  for (const x of r.racers) if (!x.cop) { g.fillStyle = x.col; g.fillRect(W - 160 + 140 * Math.min(1, Math.max(0, x.z / r.finishZ)) - 1, 84, 3, 9); }
  g.fillStyle = '#fff'; g.fillRect(W - 160 + 140 * Math.min(1, p.z / r.finishZ) - 2, 82, 5, 13);
  if (r.msgT > 0 && r.msg) {
    const big = r.msgT > 90 || r.count > 0;
    g.font = font(big ? 46 : 26); g.textAlign = 'center';
    g.fillStyle = '#0d1117'; g.fillText(r.msg, W / 2 + 2, 172);
    g.fillStyle = r.over === 'busted' ? '#58a6ff' : r.over === 'wrecked' ? '#f85149' : r.count > 0 ? '#e3b341' : '#fff'; g.fillText(r.msg, W / 2, 170);
  }
}
