/** Senapati battles: troops landed at the edge of a village pick their own targets and fight on their
 *  own. Ground troops find their way on a half-tile grid — round the walls if there is a way in, through
 *  them if there is not — air troops fly straight. Defences pick the nearest troop in range; traps lie
 *  hidden until something steps near. Loot comes out of the stores as they are damaged. Fixed steps and
 *  a seeded generator, so the same landings always play out the same way. */
import { B, BATTLE_SECS, HERO, MAP, SCOUT_SECS, T, isTarget, type BCat, type BKind, type TKind } from './data';

export interface VB { id: number; kind: BKind; lvl: number; x: number; y: number; loot?: { gold: number; grain: number } }
export type UKind = TKind | 'hero';
export interface SB {
  i: number; id: number; kind: BKind; cat: BCat; lvl: number; x: number; y: number; s: number; hp: number; max: number; dead: boolean;
  cx: number; cy: number; x0: number; y0: number; x1: number; y1: number;
  cool: number; tgt: number; aim: number; gold: number; grain: number; took: number; armed: boolean; fuse: number; seen: boolean; hitT: number;
}
export interface SU {
  id: number; kind: UKind; lvl: number; x: number; y: number; hp: number; max: number; dead: boolean; air: boolean;
  tgt: number; wall: number; nx: number; ny: number; cool: number; face: number; st: 'walk' | 'attack'; anim: number; swing: number; boost: number; deadT: number;
}
export type ShotKind = 'ball' | 'arrow' | 'shell' | 'bolt' | 'flame' | 'tarrow' | 'pot';
export interface Shot { k: ShotKind; x0: number; y0: number; h0: number; x1: number; y1: number; t: number; dur: number; dmg: number; splash: number; unit: number; bld: number; air: boolean; ground: boolean; from: number; mul: number }
export interface Fx { k: 'boom' | 'smoke' | 'dust' | 'spark' | 'fire' | 'drum'; x: number; y: number; r: number; t: number; life: number }
export interface Battle {
  t: number; fightT: number; phase: 'scout' | 'fight' | 'over'; why: '' | 'time' | 'all' | 'army' | 'quit'; overT: number;
  b: SB[]; u: SU[]; shots: Shot[]; fx: Fx[];
  army: Record<TKind, number>; tl: Record<TKind, number>; hero: { lvl: number; hp: number; out: boolean; drum: number; used: boolean } | null;
  total: number; down: number; palaceDown: boolean; stars: number;
  avail: { gold: number; grain: number }; loot: { gold: number; grain: number };
  block: Uint8Array; wallAt: Int32Array; noLand: Uint8Array; wallVer: number;
  fields: Map<string, { f: Float32Array; ver: number }>; budget: number;
  events: string[]; rs: number; deployed: number;
}

export const HC = MAP * 2;
const WALL_COST = [16, 1.2], SQ2 = Math.SQRT2;
const RESOURCE = new Set<BKind>(['mine', 'farm', 'treasury', 'granary', 'palace']);
const empty = (): Record<TKind, number> => ({ lathait: 0, archer: 0, chor: 0, hathi: 0, sapper: 0, carpet: 0 });
function rnd(bt: { rs: number }) { let t = (bt.rs = (bt.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export function newBattle(o: { layout: VB[]; army: Partial<Record<TKind, number>>; tl?: Partial<Record<TKind, number>>; hero?: { lvl: number; hp: number } | null; seed: number }): Battle {
  const b: SB[] = o.layout.map((v, i) => {
    const d = B[v.kind], s = d.size, max = d.hp[Math.max(0, v.lvl - 1)] ?? d.hp[0];
    const inset = d.cat === 'wall' || d.cat === 'trap' ? 0 : 0.5;
    return {
      i, id: v.id, kind: v.kind, cat: d.cat, lvl: Math.max(1, v.lvl), x: v.x, y: v.y, s, hp: max, max, dead: false,
      cx: v.x + s / 2, cy: v.y + s / 2, x0: v.x + inset, y0: v.y + inset, x1: v.x + s - inset, y1: v.y + s - inset,
      cool: 0.5 + (i % 7) * 0.07, tgt: -1, aim: Math.PI * 0.75, gold: v.loot?.gold ?? 0, grain: v.loot?.grain ?? 0, took: 0, armed: d.cat === 'trap', fuse: -1, seen: false, hitT: 9,
    };
  });
  const bt: Battle = {
    t: 0, fightT: 0, phase: 'scout', why: '', overT: 0, b, u: [], shots: [], fx: [],
    army: { ...empty(), ...o.army }, tl: { lathait: 1, archer: 1, chor: 1, hathi: 1, sapper: 1, carpet: 1, ...o.tl },
    hero: o.hero ? { lvl: o.hero.lvl, hp: o.hero.hp, out: false, drum: 0, used: false } : null,
    total: b.filter((x) => isTarget(x.kind)).length, down: 0, palaceDown: false, stars: 0,
    avail: { gold: Math.floor(b.reduce((a, x) => a + x.gold, 0)), grain: Math.floor(b.reduce((a, x) => a + x.grain, 0)) }, loot: { gold: 0, grain: 0 },
    block: new Uint8Array(HC * HC), wallAt: new Int32Array(HC * HC).fill(-1), noLand: new Uint8Array(MAP * MAP), wallVer: 0,
    fields: new Map(), budget: 0, events: [], rs: (Math.imul(o.seed + 41, 2654435761) | 1) >>> 0, deployed: 0,
  };
  for (const x of b) {
    if (x.cat === 'trap') continue;
    if (x.cat === 'wall') { for (let cy = 2 * x.y; cy < 2 * x.y + 2; cy++) for (let cx = 2 * x.x; cx < 2 * x.x + 2; cx++) { bt.block[cy * HC + cx] = 2; bt.wallAt[cy * HC + cx] = x.i; } }
    else for (let cy = Math.round(2 * x.y0); cy < Math.round(2 * x.y1); cy++) for (let cx = Math.round(2 * x.x0); cx < Math.round(2 * x.x1); cx++) bt.block[cy * HC + cx] = 1;
    // troops can't land on or right next to a building
    if (x.cat === 'obstacle') continue;
    for (let ty = x.y - 1; ty <= x.y + x.s; ty++) for (let tx = x.x - 1; tx <= x.x + x.s; tx++) if (tx >= 0 && ty >= 0 && tx < MAP && ty < MAP) bt.noLand[ty * MAP + tx] = 1;
  }
  return bt;
}

export const canLand = (bt: Battle, x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP && !bt.noLand[Math.floor(y) * MAP + Math.floor(x)];
export const pct = (bt: Battle) => (bt.total ? Math.floor((bt.down / bt.total) * 100) : 0);
export const timeLeft = (bt: Battle) => (bt.phase === 'scout' ? SCOUT_SECS - bt.t : Math.max(0, BATTLE_SECS - bt.fightT));
export const troopsLeft = (bt: Battle) => Object.values(bt.army).reduce((a, n) => a + n, 0) + (bt.hero && !bt.hero.out && bt.hero.hp > 0 ? 1 : 0);

function begin(bt: Battle) { if (bt.phase === 'scout') { bt.phase = 'fight'; bt.events.push('begin'); } }
function addUnit(bt: Battle, kind: UKind, lvl: number, x: number, y: number, hp?: number) {
  const max = kind === 'hero' ? HERO.hp[lvl - 1] : T[kind].hp[lvl - 1];
  const u: SU = { id: bt.u.length, kind, lvl, x, y, hp: hp ?? max, max, dead: false, air: kind !== 'hero' && !!T[kind].air, tgt: -1, wall: -1, nx: x, ny: y, cool: 0.2 + rnd(bt) * 0.4, face: 0, st: 'walk', anim: rnd(bt) * 3, swing: 9, boost: 0, deadT: 0 };
  bt.u.push(u); bt.deployed++;
  return u;
}
/** land one troop of a kind where the player tapped */
export function deploy(bt: Battle, kind: TKind, x: number, y: number) {
  if (bt.phase === 'over' || bt.army[kind] <= 0 || !canLand(bt, x, y)) return null;
  bt.army[kind]--; begin(bt);
  bt.events.push('deploy');
  return addUnit(bt, kind, bt.tl[kind] ?? 1, x + (rnd(bt) - 0.5) * 0.3, y + (rnd(bt) - 0.5) * 0.3);
}
export function deployHero(bt: Battle, x: number, y: number) {
  const h = bt.hero;
  if (!h || h.out || h.hp <= 0 || bt.phase === 'over' || !canLand(bt, x, y)) return null;
  h.out = true; begin(bt); bt.events.push('hero');
  return addUnit(bt, 'hero', h.lvl, x, y, h.hp);
}
/** the war drum: troops round the Senapati hit harder and heal for a few seconds */
export function drum(bt: Battle) {
  const h = bt.hero, u = bt.u.find((x) => x.kind === 'hero' && !x.dead);
  if (!h || !u || h.used || bt.phase === 'over') return false;
  h.used = true; h.drum = HERO.drum.secs; bt.events.push('drum');
  bt.fx.push({ k: 'drum', x: u.x, y: u.y, r: HERO.drum.radius, t: 0, life: 0.8 });
  return true;
}
export function surrender(bt: Battle) { if (bt.phase !== 'over') end(bt, 'quit'); }
function end(bt: Battle, why: Battle['why']) { bt.phase = 'over'; bt.why = why; bt.overT = 0; bt.events.push('over'); }

/** distance from a point to a building's body */
function distTo(x: number, y: number, s: SB) { const dx = Math.max(s.x0 - x, 0, x - s.x1), dy = Math.max(s.y0 - y, 0, y - s.y1); return Math.hypot(dx, dy); }

// ------------------------------------------------------------------ the way in
/** cost to walk from every half-cell to within reach of a building (Dijkstra out from the cells in reach) */
function field(bt: Battle, s: SB, range: number, wc: number): Float32Array {
  const key = `${s.i}:${range}:${wc}`, have = bt.fields.get(key);
  if (have && (have.ver === bt.wallVer || bt.budget <= 0)) return have.f;
  bt.budget--;
  const N = HC * HC, f = have?.f ?? new Float32Array(N);
  f.fill(Infinity);
  const heap = new Heap(N), wcost = WALL_COST[wc];
  // the cells from which the building is in reach
  const r = range + 0.25, lo = (v: number) => Math.max(0, Math.floor((v - r) * 2)), hi = (v: number) => Math.min(HC - 1, Math.ceil((v + r) * 2));
  for (let cy = lo(s.y0); cy <= hi(s.y1); cy++) for (let cx = lo(s.x0); cx <= hi(s.x1); cx++) {
    const k = cy * HC + cx;
    if (bt.block[k] === 1) continue;
    if (distTo((cx + 0.5) / 2, (cy + 0.5) / 2, s) <= range - 0.02) { const c0 = bt.block[k] === 2 ? wcost : 0; f[k] = c0; heap.push(k, c0); }
  }
  while (heap.n) {
    const k = heap.pop(), d = f[k], cx = k % HC, cy = (k - cx) / HC;
    if (heap.lastKey > d + 1e-6) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= HC || ny >= HC) continue;
      const nk = ny * HC + nx, bl = bt.block[nk];
      if (bl === 1) continue;
      if (dx && dy && (bt.block[cy * HC + nx] !== 0 || bt.block[ny * HC + cx] !== 0)) continue;
      const step = (dx && dy ? SQ2 : 1) * (bl === 2 ? wcost : 1), nd = d + step;
      if (nd < f[nk]) { f[nk] = nd; heap.push(nk, nd); }
    }
  }
  bt.fields.set(key, { f, ver: bt.wallVer });
  return f;
}
class Heap {
  k: Int32Array; v: Float32Array; n = 0; lastKey = 0;
  constructor(cap: number) { this.k = new Int32Array(cap * 4); this.v = new Float32Array(cap * 4); }
  push(k: number, v: number) {
    if (this.n >= this.k.length) { const nk = new Int32Array(this.k.length * 2), nv = new Float32Array(this.k.length * 2); nk.set(this.k); nv.set(this.v); this.k = nk; this.v = nv; }
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.v[p] <= v) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const top = this.k[0]; this.lastKey = this.v[0];
    const k = this.k[--this.n], v = this.v[this.n];
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= this.n) break; if (c + 1 < this.n && this.v[c + 1] < this.v[c]) c++; if (this.v[c] >= v) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; }
    this.k[i] = k; this.v[i] = v;
    return top;
  }
}

// ------------------------------------------------------------------ choosing targets
const isDefence = (s: SB) => s.cat === 'defence';
function pickTarget(bt: Battle, u: SU) {
  const pref = u.kind === 'hero' ? 'any' : T[u.kind].prefer;
  let best = -1, bd = Infinity, any = -1, ad = Infinity;
  for (const s of bt.b) {
    if (s.dead) continue;
    // sappers make for the nearest wall
    if (pref === 'wall' && s.cat === 'wall') { const d = distTo(u.x, u.y, s); if (d < bd) { bd = d; best = s.i; } continue; }
    if (!isTarget(s.kind)) continue;
    const d = distTo(u.x, u.y, s);
    if (d < ad) { ad = d; any = s.i; }
    const ok = pref === 'resource' ? RESOURCE.has(s.kind) : pref === 'defence' ? isDefence(s) : pref !== 'wall';
    if (ok && d < bd) { bd = d; best = s.i; }
  }
  return best >= 0 ? best : any;
}
function pickVictim(bt: Battle, d: SB, range: number, minRange: number, air: boolean, ground: boolean) {
  let best = -1, bd = Infinity;
  for (const u of bt.u) {
    if (u.dead || (u.air ? !air : !ground)) continue;
    const dd = Math.hypot(u.x - d.cx, u.y - d.cy);
    if (dd <= range && dd >= minRange && dd < bd) { bd = dd; best = u.id; }
  }
  return best;
}

// ------------------------------------------------------------------ harm
function hurtBuilding(bt: Battle, s: SB, dmg: number) {
  if (s.dead || s.cat === 'trap' || s.cat === 'obstacle') return;
  const before = s.hp;
  s.hp = Math.max(0, s.hp - dmg); s.hitT = 0;
  // loot comes out as a store is broken open
  if (s.gold || s.grain) {
    const share = (before - s.hp) / s.max;
    const g = Math.min(s.gold - s.took * s.gold, s.gold * share), r = Math.min(s.grain - s.took * s.grain, s.grain * share);
    s.took = Math.min(1, s.took + share);
    bt.loot.gold += g; bt.loot.grain += r;
  }
  if (s.hp <= 0) {
    s.dead = true;
    if (s.gold || s.grain) { bt.loot.gold += s.gold * (1 - s.took); bt.loot.grain += s.grain * (1 - s.took); s.took = 1; }
    if (s.cat === 'wall') {
      for (let cy = 2 * s.y; cy < 2 * s.y + 2; cy++) for (let cx = 2 * s.x; cx < 2 * s.x + 2; cx++) { bt.block[cy * HC + cx] = 0; bt.wallAt[cy * HC + cx] = -1; }
      bt.wallVer++;
      bt.events.push('wall:' + s.i);
    } else {
      // the ruins can be walked over
      for (let cy = Math.round(2 * s.y0); cy < Math.round(2 * s.y1); cy++) for (let cx = Math.round(2 * s.x0); cx < Math.round(2 * s.x1); cx++) bt.block[cy * HC + cx] = 0;
      bt.down++;
      if (s.kind === 'palace') { bt.palaceDown = true; }
      bt.events.push('down:' + s.i);
      bt.fx.push({ k: 'smoke', x: s.cx, y: s.cy, r: s.s * 0.6, t: 0, life: 1.6 });
      bt.fx.push({ k: 'boom', x: s.cx, y: s.cy, r: s.s * 0.5, t: 0, life: 0.6 });
    }
    const st = starsOf(bt);
    if (st > bt.stars) { bt.stars = st; bt.events.push('star'); }
  }
}
export function starsOf(bt: Battle) { const p = pct(bt); return (p >= 50 ? 1 : 0) + (bt.palaceDown ? 1 : 0) + (p >= 100 ? 1 : 0); }
function hurtUnit(bt: Battle, u: SU, dmg: number) {
  if (u.dead) return;
  u.hp -= dmg;
  if (u.hp <= 0) { u.hp = 0; u.dead = true; u.deadT = 0; bt.events.push('die:' + u.kind); if (u.kind === 'hero' && bt.hero) bt.hero.hp = 0; }
}
function splashUnits(bt: Battle, x: number, y: number, r: number, dmg: number, air: boolean, ground: boolean) {
  for (const u of bt.u) if (!u.dead && (u.air ? air : ground) && Math.hypot(u.x - x, u.y - y) <= r + (u.kind === 'hathi' ? 0.5 : 0.15)) hurtUnit(bt, u, dmg);
}
function splashBuildings(bt: Battle, x: number, y: number, r: number, dmg: number, wallMul: number) {
  for (const s of bt.b) if (!s.dead && s.cat !== 'trap' && s.cat !== 'obstacle' && distTo(x, y, s) <= r) hurtBuilding(bt, s, s.cat === 'wall' ? dmg * wallMul : dmg);
}

// ------------------------------------------------------------------ one step
export const STEP = 1 / 30;
export function step(bt: Battle, dt = STEP) {
  bt.t += dt; bt.budget = 6;
  for (const f of bt.fx) f.t += dt;
  bt.fx = bt.fx.filter((f) => f.t < f.life);
  for (const s of bt.b) s.hitT += dt;
  if (bt.phase === 'over') { bt.overT += dt; for (const u of bt.u) { u.anim += dt; if (u.dead) u.deadT += dt; } moveShots(bt, dt); return; }
  if (bt.phase === 'scout') { if (bt.t >= SCOUT_SECS) begin(bt); }
  else bt.fightT += dt;
  if (bt.hero) bt.hero.drum = Math.max(0, bt.hero.drum - dt);
  const heroU = bt.hero && bt.hero.drum > 0 ? bt.u.find((x) => x.kind === 'hero' && !x.dead) : undefined;

  for (const u of bt.u) {
    if (u.dead) { u.deadT += dt; continue; }
    u.anim += dt; u.swing += dt; u.cool -= dt;
    u.boost = heroU && Math.hypot(u.x - heroU.x, u.y - heroU.y) <= HERO.drum.radius ? 1 : 0;
    if (u.boost) u.hp = Math.min(u.max, u.hp + HERO.drum.heal * dt);
    act(bt, u, dt);
  }
  separate(bt);
  defend(bt, dt);
  traps(bt, dt);
  moveShots(bt, dt);
  if (bt.hero) { const hu = bt.u.find((x) => x.kind === 'hero'); if (hu) bt.hero.hp = hu.hp; }

  if (bt.phase === 'fight') {
    if (bt.down >= bt.total) end(bt, 'all');
    else if (bt.fightT >= BATTLE_SECS) end(bt, 'time');
    else if (troopsLeft(bt) === 0 && bt.u.every((u) => u.dead) && !bt.shots.some((s) => s.from < 0)) end(bt, 'army');
  }
}

function act(bt: Battle, u: SU, dt: number) {
  const def = u.kind === 'hero' ? null : T[u.kind];
  const range = u.kind === 'hero' ? HERO.range : def!.range, speed = u.kind === 'hero' ? HERO.speed : def!.speed;
  const every = u.kind === 'hero' ? HERO.every : def!.every;
  const dmg = (u.kind === 'hero' ? HERO.dmg[u.lvl - 1] : def!.dmg[u.lvl - 1]) * (u.boost ? 1 + HERO.drum.boost : 1);
  let tgt = u.tgt >= 0 ? bt.b[u.tgt] : null;
  if (!tgt || tgt.dead) { u.tgt = pickTarget(bt, u); u.wall = -1; tgt = u.tgt >= 0 ? bt.b[u.tgt] : null; }
  if (!tgt) { u.st = 'walk'; return; }
  // a wall in the way is broken first
  let aim: SB = tgt;
  if (tgt.cat === 'wall') u.wall = tgt.i;
  if (u.wall >= 0) { const w = bt.b[u.wall]; if (w.dead) u.wall = -1; else aim = w; }
  const d = distTo(u.x, u.y, aim);
  if (d <= range + 0.02) {
    u.st = 'attack';
    u.face = Math.atan2(aim.cy - u.y, aim.cx - u.x);
    if (u.cool <= 0) {
      u.cool = every; u.swing = 0;
      strike(bt, u, aim, dmg, def);
    }
    return;
  }
  u.st = 'walk';
  if (u.air) { moveToward(u, aim.cx, aim.cy, speed * dt); return; }
  // on foot: follow the way in, downhill
  const f = field(bt, tgt, Math.max(0.5, Math.floor(range * 2) / 2), def?.prefer === 'wall' ? 1 : 0);
  let cx = Math.floor(u.x * 2), cy = Math.floor(u.y * 2);
  cx = Math.min(HC - 1, Math.max(0, cx)); cy = Math.min(HC - 1, Math.max(0, cy));
  const here = cy * HC + cx;
  // close enough to the next cell: choose another
  if (Math.hypot(u.nx - u.x, u.ny - u.y) < 0.06 || !isFinite(f[Math.floor(u.ny * 2) * HC + Math.floor(u.nx * 2)])) {
    let best = here, bv = f[here];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= HC || ny >= HC) continue;
      const nk = ny * HC + nx;
      if (bt.block[nk] === 1) continue;
      if (dx && dy && (bt.block[cy * HC + nx] !== 0 || bt.block[ny * HC + cx] !== 0)) continue;
      if (f[nk] < bv - 1e-4) { bv = f[nk]; best = nk; }
    }
    if (best === here) {
      // nowhere better to go (a stale map, or boxed in): head straight for the target
      moveToward(u, tgt.cx, tgt.cy, speed * dt * 0.5);
      return;
    }
    if (bt.block[best] === 2) { u.wall = bt.wallAt[best]; return; }
    u.nx = ((best % HC) + 0.5) / 2; u.ny = (Math.floor(best / HC) + 0.5) / 2;
  }
  const nk = Math.floor(u.ny * 2) * HC + Math.floor(u.nx * 2);
  if (bt.block[nk] === 2) { u.wall = bt.wallAt[nk]; return; }
  moveToward(u, u.nx, u.ny, speed * dt);
}
function moveToward(u: SU, x: number, y: number, dist: number) {
  const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  u.face = Math.atan2(dy, dx);
  const k = Math.min(1, dist / d);
  u.x += dx * k; u.y += dy * k;
}
function strike(bt: Battle, u: SU, s: SB, dmg: number, def: (typeof T)[TKind] | null) {
  const mul = def?.resMul && RESOURCE.has(s.kind) ? def.resMul : 1;
  if (u.kind === 'archer') { bt.shots.push({ k: 'tarrow', x0: u.x, y0: u.y, h0: 0.6, x1: s.cx, y1: s.cy, t: 0, dur: Math.max(0.12, distTo(u.x, u.y, s) / 14), dmg, splash: 0, unit: -1, bld: s.i, air: false, ground: false, from: -1, mul }); return; }
  if (u.kind === 'carpet') { bt.shots.push({ k: 'pot', x0: u.x, y0: u.y, h0: 2.4, x1: s.cx, y1: s.cy, t: 0, dur: 0.55, dmg, splash: def!.splash!, unit: -1, bld: s.i, air: false, ground: false, from: -1, mul: 1 }); return; }
  if (u.kind === 'sapper') {
    // the keg goes up, and the sapper with it
    splashBuildings(bt, u.x, u.y, def!.splash!, dmg, def!.wallMul!);
    bt.fx.push({ k: 'boom', x: u.x, y: u.y, r: def!.splash!, t: 0, life: 0.5 });
    bt.events.push('keg');
    u.hp = 0; u.dead = true; u.deadT = 0;
    return;
  }
  hurtBuilding(bt, s, dmg * mul);
  bt.events.push(u.kind === 'hathi' ? 'stomp' : 'hit');
}

/** troops on foot give each other a little room */
function separate(bt: Battle) {
  const cell = new Map<number, SU[]>();
  for (const u of bt.u) if (!u.dead && !u.air) { const k = Math.floor(u.y) * MAP + Math.floor(u.x); (cell.get(k) ?? cell.set(k, []).get(k)!).push(u); }
  for (const u of bt.u) {
    if (u.dead || u.air || u.st === 'attack') continue;
    const r0 = u.kind === 'hathi' ? 0.55 : u.kind === 'hero' ? 0.4 : 0.26;
    let px = 0, py = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const list = cell.get((Math.floor(u.y) + dy) * MAP + Math.floor(u.x) + dx);
      if (!list) continue;
      for (const v of list) {
        if (v === u) continue;
        const r = r0 + (v.kind === 'hathi' ? 0.55 : v.kind === 'hero' ? 0.4 : 0.26), ex = u.x - v.x, ey = u.y - v.y, d = Math.hypot(ex, ey);
        if (d < r && d > 1e-4) { const k = ((r - d) / r) * 0.04; px += (ex / d) * k; py += (ey / d) * k; }
        else if (d <= 1e-4) { px += (u.id % 2 ? 0.02 : -0.02); }
      }
    }
    if (!px && !py) continue;
    const nx = u.x + px, ny = u.y + py, c = Math.floor(ny * 2) * HC + Math.floor(nx * 2);
    if (nx > 0 && ny > 0 && nx < MAP && ny < MAP && bt.block[c] === 0) { u.x = nx; u.y = ny; }
  }
}

function defend(bt: Battle, dt: number) {
  for (const d of bt.b) {
    if (d.dead || d.cat !== 'defence') continue;
    const D = B[d.kind], range = D.range!, minR = D.minRange ?? 0;
    d.cool -= dt;
    let t = d.tgt >= 0 ? bt.u[d.tgt] : null;
    if (t && (t.dead || Math.hypot(t.x - d.cx, t.y - d.cy) > range || (t.air ? !D.air : !D.ground))) t = null;
    if (!t) { const k = pickVictim(bt, d, range, minR, !!D.air, !!D.ground); d.tgt = k; t = k >= 0 ? bt.u[k] : null; }
    if (!t) continue;
    // turn towards the target
    const want = Math.atan2(t.y - d.cy, t.x - d.cx);
    let da = want - d.aim; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    d.aim += Math.sign(da) * Math.min(Math.abs(da), dt * 6);
    if (d.cool > 0) continue;
    d.cool = D.every!;
    const dmg = D.dmg![d.lvl - 1], dist = Math.hypot(t.x - d.cx, t.y - d.cy);
    const h0 = d.kind === 'archer' ? 2.6 : d.kind === 'skybow' ? 2.8 : d.kind === 'fire' ? 3 : 1.1;
    const k: ShotKind = d.kind === 'cannon' ? 'ball' : d.kind === 'archer' ? 'arrow' : d.kind === 'mortar' ? 'shell' : d.kind === 'skybow' ? 'bolt' : 'flame';
    const speed = k === 'ball' ? 13 : k === 'arrow' ? 17 : k === 'bolt' ? 20 : k === 'flame' ? 9 : 0;
    bt.shots.push({ k, x0: d.cx, y0: d.cy, h0, x1: t.x, y1: t.y, t: 0, dur: k === 'shell' ? 1.6 : Math.max(0.1, dist / speed), dmg, splash: D.splash ?? 0, unit: k === 'shell' ? -1 : t.id, bld: -1, air: !!D.air, ground: !!D.ground, from: d.i, mul: 1 });
    bt.events.push('fire:' + d.kind);
  }
}

function traps(bt: Battle, dt: number) {
  for (const s of bt.b) {
    if (s.cat !== 'trap' || s.dead) continue;
    const D = B[s.kind], x = s.x + 0.5, y = s.y + 0.5;
    if (s.fuse < 0) {
      if (bt.u.some((u) => !u.dead && !u.air && Math.hypot(u.x - x, u.y - y) <= D.trigger!)) { s.fuse = s.kind === 'bomb' ? 0.45 : 0; s.seen = true; }
      else continue;
    }
    s.fuse -= dt;
    if (s.fuse > 0) continue;
    splashUnits(bt, x, y, D.splash!, D.dmg![s.lvl - 1], false, true);
    s.dead = true; s.armed = false;
    bt.fx.push({ k: s.kind === 'bomb' ? 'boom' : 'dust', x, y, r: D.splash!, t: 0, life: 0.6 });
    bt.events.push('trap:' + s.kind);
  }
}

function moveShots(bt: Battle, dt: number) {
  for (const sh of bt.shots) {
    sh.t += dt;
    // homing shots follow their target
    if (sh.unit >= 0) { const u = bt.u[sh.unit]; if (!u.dead) { sh.x1 = u.x; sh.y1 = u.y; } }
  }
  const landed = bt.shots.filter((s) => s.t >= s.dur);
  bt.shots = bt.shots.filter((s) => s.t < s.dur);
  for (const sh of landed) {
    if (sh.from >= 0) {
      if (sh.splash > 0) { splashUnits(bt, sh.x1, sh.y1, sh.splash, sh.dmg, sh.air, sh.ground); bt.fx.push({ k: sh.k === 'flame' ? 'fire' : 'boom', x: sh.x1, y: sh.y1, r: sh.splash, t: 0, life: 0.5 }); bt.events.push('boom'); }
      else if (sh.unit >= 0) { const u = bt.u[sh.unit]; if (!u.dead) hurtUnit(bt, u, sh.dmg); bt.fx.push({ k: 'spark', x: sh.x1, y: sh.y1, r: 0.3, t: 0, life: 0.25 }); }
    } else if (sh.bld >= 0) {
      const s = bt.b[sh.bld];
      if (sh.k === 'pot') { splashBuildings(bt, sh.x1, sh.y1, sh.splash, sh.dmg, 1); bt.fx.push({ k: 'boom', x: sh.x1, y: sh.y1, r: sh.splash, t: 0, life: 0.5 }); bt.events.push('boom'); }
      else if (!s.dead) hurtBuilding(bt, s, sh.dmg * sh.mul);
    }
  }
}

/** what the raid took home */
export function result(bt: Battle) {
  const used = empty();
  for (const u of bt.u) if (u.kind !== 'hero') used[u.kind]++;
  return { stars: bt.stars, pct: pct(bt), gold: Math.floor(bt.loot.gold), grain: Math.floor(bt.loot.grain), used, heroHp: bt.hero ? bt.hero.hp : 0 };
}
