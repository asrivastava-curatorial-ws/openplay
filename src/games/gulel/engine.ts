/** Gulel — the crows have stolen the orchard's mangoes and built themselves forts of bamboo, clay pots and
 *  stone. Pull back the gulel and knock them down. Rigid-body physics by planck.js (a port of Box2D);
 *  blocks and crows take damage from the impulses of every collision. */
import { Box, Circle, Edge, World, type Body, type Contact } from 'planck';

export type Mat = 'bamboo' | 'clay' | 'stone' | 'cracker' | 'earth';
export type Kind = Mat | 'crow' | 'raja' | 'shot';
export type Ammo = 'stone' | 'split' | 'dart' | 'iron' | 'coconut';
export const AMMO: Record<Ammo, { name: string; r: number; density: number; tip: string }> = {
  stone: { name: 'Stone', r: 0.22, density: 3, tip: 'A plain stone.' },
  split: { name: 'Pebbles', r: 0.2, density: 3, tip: 'Tap in the air to split into three.' },
  dart: { name: 'Dart', r: 0.18, density: 3.4, tip: 'Tap in the air for a burst of speed — splinters bamboo.' },
  iron: { name: 'Iron ball', r: 0.3, density: 9, tip: 'Heavy: smashes stone.' },
  coconut: { name: 'Coconut bomb', r: 0.28, density: 2, tip: 'Tap to burst it — or it goes off soon after landing.' },
};
const MAT: Record<Exclude<Kind, 'shot'>, { density: number; friction: number; hp: number; pts: number }> = {
  bamboo: { density: 0.7, friction: 0.65, hp: 60, pts: 500 },
  clay: { density: 1.1, friction: 0.55, hp: 24, pts: 300 },
  stone: { density: 2.6, friction: 0.75, hp: 170, pts: 800 },
  cracker: { density: 0.9, friction: 0.6, hp: 18, pts: 400 },
  earth: { density: 0, friction: 0.9, hp: Infinity, pts: 0 },
  crow: { density: 0.8, friction: 0.5, hp: 16, pts: 5000 },
  raja: { density: 1, friction: 0.5, hp: 60, pts: 15000 },
};
export const SLING = { x: 3, y: 2.25 }, MAX_PULL = 1.7, POWER = 14.2, G = 10;
export interface Piece { id: number; kind: Kind; body: Body; hp: number; max: number; w: number; h: number; r: number; dead: boolean; ammo?: Ammo; t: number; landed: number; used: boolean }
interface Spec { kind: Exclude<Kind, 'shot'>; x: number; y: number; w: number; h: number; r: number; a: number }
export class Builder {
  specs: Spec[] = [];
  post(x: number, y: number, h = 1.6, kind: Mat = 'bamboo', w = 0.22) { this.specs.push({ kind, x, y: y + h / 2, w, h, r: 0, a: 0 }); return y + h; }
  beam(x: number, y: number, w = 2.2, kind: Mat = 'bamboo', h = 0.22) { this.specs.push({ kind, x, y: y + h / 2, w, h, r: 0, a: 0 }); return y + h; }
  block(x: number, y: number, w = 0.6, kind: Mat = 'stone', h = w) { this.specs.push({ kind, x, y: y + h / 2, w, h, r: 0, a: 0 }); return y + h; }
  pot(x: number, y: number) { return this.block(x, y, 0.48, 'clay', 0.58); }
  cracker(x: number, y: number) { return this.block(x, y, 0.5, 'cracker', 0.5); }
  earth(x: number, y: number, w: number, h: number) { this.specs.push({ kind: 'earth', x, y: y + h / 2, w, h, r: 0, a: 0 }); return y + h; }
  crow(x: number, y: number, big = false) { const r = big ? 0.5 : 0.32; this.specs.push({ kind: big ? 'raja' : 'crow', x, y: y + r, w: 0, h: 0, r, a: 0 }); }
  /** two posts and a beam: returns the height of the top */
  frame(x: number, y: number, w = 2.2, h = 1.6, kind: Mat = 'bamboo', top: Mat = kind) { this.post(x - w / 2 + 0.11, y, h, kind); this.post(x + w / 2 - 0.11, y, h, kind); return this.beam(x, y + h, w, top); }
  pillar(x: number, y: number, n: number, kind: Mat = 'stone', s = 0.6) { let t = y; for (let i = 0; i < n; i++) t = this.block(x, t, s, kind); return t; }
}
export interface LevelDef { name: string; place: 0 | 1 | 2; shots: Ammo[]; stars: [number, number, number]; width: number; build(b: Builder): void }
export const PLACES = [{ name: 'Mango Orchard' }, { name: 'The Village' }, { name: 'Temple Ruins' }];
export const LEVELS: LevelDef[] = [
  { name: 'Breakfast thieves', place: 0, shots: ['stone', 'stone', 'stone'], stars: [0, 20000, 27500], width: 26, build(b) { const t = b.frame(19, 0); b.crow(19, 0); b.crow(19, t); } },
  { name: 'Two huts', place: 0, shots: ['stone', 'stone', 'stone'], stars: [0, 20000, 27500], width: 28, build(b) { const t = b.frame(17, 0); b.crow(17, 0); b.crow(17, t); const u = b.frame(22, 0); b.crow(22, 0); b.beam(22, u, 1.2); b.crow(22, u + 0.22); } },
  { name: 'The watchtower', place: 0, shots: ['stone', 'stone', 'split'], stars: [0, 26500, 36500], width: 28, build(b) { const a = b.frame(20, 0); const c = b.frame(20, a); const d = b.frame(20, c, 1.6, 1.2); b.crow(20, 0); b.crow(20, a); b.crow(20, c); b.crow(20, d); } },
  { name: 'A wall of pots', place: 0, shots: ['split', 'stone', 'split'], stars: [0, 23500, 32000], width: 28, build(b) {
    for (let i = 0; i < 4; i++) { let y = 0; for (let j = 0; j < 3; j++) y = b.pot(15.6 + i * 0.5, y); }
    const t = b.frame(20.5, 0, 2.6, 1.0); b.crow(20.5, 0); b.crow(20.5, t); b.pot(22.6, 0); b.crow(23.6, 0);
  } },
  { name: 'Stone pillars', place: 0, shots: ['stone', 'dart', 'stone', 'dart'], stars: [0, 29500, 41000], width: 30, build(b) {
    const h = b.pillar(18, 0, 3); b.pillar(21.4, 0, 3); const t = b.beam(19.7, h, 4.2); b.crow(19.7, 0); b.crow(18.25, t); b.crow(21.15, t); const u = b.frame(19.7, t, 1.6, 1.0); b.crow(19.7, t); b.crow(19.7, u);
  } },
  { name: 'The village gate', place: 1, shots: ['stone', 'iron', 'stone'], stars: [0, 23500, 32500], width: 30, build(b) {
    const h = b.pillar(18, 0, 4, 'stone'); b.pillar(22, 0, 4, 'stone'); const t = b.beam(20, h, 4.8, 'bamboo', 0.3); b.crow(19.4, 0); b.cracker(20.6, 0); b.crow(19, t); b.crow(21, t); b.pot(23.2, 0); b.crow(23.2, 0.58);
  } },
  { name: 'The firecracker shop', place: 1, shots: ['stone', 'dart', 'stone'], stars: [0, 29000, 40000], width: 30, build(b) {
    const t = b.frame(19, 0, 3.2, 1.6); b.cracker(18.2, 0); b.cracker(19.8, 0); b.crow(19, 0); b.cracker(19, t); b.crow(18, t); b.crow(20, t);
    const u = b.frame(23, 0, 2.0, 1.2); b.crow(23, 0); b.cracker(23, u);
  } },
  { name: 'The stone fort', place: 1, shots: ['iron', 'iron', 'stone'], stars: [0, 20500, 28500], width: 30, build(b) {
    const h = b.pillar(18, 0, 3, 'stone'); b.pillar(21.6, 0, 3, 'stone'); b.pillar(19.8, 0, 1, 'stone');
    b.crow(18.9, 0); b.crow(20.7, 0); const t = b.beam(19.8, h, 4.4, 'stone', 0.4); b.block(18.6, t, 0.6); b.block(21, t, 0.6); b.crow(19.8, t);
  } },
  { name: 'On the hill', place: 1, shots: ['stone', 'split', 'dart', 'iron'], stars: [0, 27500, 38000], width: 32, build(b) {
    const g = b.earth(21, 0, 6, 2.2); const t = b.frame(19.6, g, 2.2, 1.4); b.crow(19.6, g); b.crow(19.6, t); const u = b.frame(22.4, g, 2.2, 1.4, 'clay', 'bamboo'); b.crow(22.4, g); b.pot(22.4, u); b.crow(17, 0);
  } },
  { name: 'The Kauwa Raja', place: 1, shots: ['stone', 'iron', 'coconut', 'dart'], stars: [0, 33500, 46000], width: 32, build(b) {
    b.pillar(19, 0, 2, 'stone'); b.pillar(22, 0, 2, 'stone'); b.beam(20.5, 1.2, 3.6, 'stone', 0.3); b.crow(20.5, 0, true); b.crow(20.5, 1.5);
    const t = b.frame(24.5, 0, 2.0, 1.6); b.crow(24.5, 0); b.crow(24.5, t);
  } },
  { name: 'Temple steps', place: 2, shots: ['split', 'stone', 'coconut'], stars: [0, 20000, 27500], width: 32, build(b) {
    b.earth(19, 0, 2, 1); b.earth(21, 0, 2, 2); b.earth(23, 0, 2, 3);
    b.pot(18.6, 1); b.crow(19.3, 1); b.frame(21, 2, 1.6, 1.0); b.crow(21, 2); b.frame(23, 3, 1.6, 1.2, 'stone', 'bamboo'); b.crow(23, 3); b.crow(17, 0);
  } },
  { name: 'Fallen pillars', place: 2, shots: ['dart', 'iron', 'stone', 'split'], stars: [0, 28500, 39500], width: 32, build(b) {
    const c = b.pillar(18, 0, 4, 'stone', 0.5); b.pillar(21, 0, 4, 'stone', 0.5); b.pillar(24, 0, 4, 'stone', 0.5);
    b.crow(19.5, 0); b.crow(22.5, 0); const t = b.beam(19.5, c, 2.9); b.beam(22.5, c, 2.9); b.crow(19.5, t); b.crow(22.5, t); b.pot(18.4, t); b.pot(23.6, t);
  } },
  { name: 'Crackers everywhere', place: 2, shots: ['stone', 'stone', 'coconut'], stars: [0, 32000, 44500], width: 32, build(b) {
    for (const x of [17.5, 20.5, 23.5]) { const t = b.frame(x, 0, 2.0, 1.4); b.cracker(x - 0.4, 0); b.crow(x + 0.35, 0); const u = b.frame(x, t, 1.6, 1.0); b.cracker(x, t); b.crow(x, u); }
  } },
  { name: 'The tall gopuram', place: 2, shots: ['iron', 'dart', 'split', 'coconut', 'stone'], stars: [0, 46500, 64500], width: 32, build(b) {
    let y = 0; const mats: Mat[] = ['stone', 'stone', 'bamboo', 'bamboo', 'clay'];
    for (let i = 0; i < 5; i++) { const w = 3.2 - i * 0.4; b.crow(21, y); y = b.frame(21, y, w, 1.3, mats[i], i < 2 ? 'stone' : 'bamboo'); }
    b.crow(21, y); b.pot(17.5, 0); b.crow(17.5, 0.58);
  } },
  { name: "The Raja's last stand", place: 2, shots: ['iron', 'coconut', 'dart', 'split', 'iron'], stars: [0, 60500, 83500], width: 34, build(b) {
    const g = b.earth(22, 0, 5, 1.2);
    const h = b.pillar(20, g, 3, 'stone'); b.pillar(24, g, 3, 'stone'); const t = b.beam(22, h, 5.0, 'stone', 0.35);
    b.crow(22, g, true); b.cracker(20.9, g); b.cracker(23.1, g); const u = b.frame(22, t, 2.4, 1.4); b.crow(22, t, true); b.crow(22, u);
    const v = b.frame(17.5, 0, 2.0, 1.4); b.crow(17.5, 0); b.crow(17.5, v); const w = b.frame(27, 0, 2.0, 1.4, 'stone', 'bamboo'); b.crow(27, 0); b.crow(27, w);
  } },
];

export type Phase = 'settle' | 'aim' | 'fly' | 'wait' | 'won' | 'lost';
export interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; col: string; s: number }
export interface Game {
  level: number; def: LevelDef; diff: number; world: World; pieces: Piece[]; shots: Ammo[]; next: number; score: number; phase: Phase; phaseT: number; t: number;
  current: Piece | null; pull: { x: number; y: number } | null; events: string[]; sparks: Spark[]; pops: { x: number; y: number; text: string; t: number }[];
  pending: { p: Piece; d: number }[]; booms: { x: number; y: number; r: number; dmg: number }[]; flashes: { x: number; y: number; r: number; t: number }[]; nextId: number; calm: number; rs: number; trail: [number, number][]; trails: [number, number][][];
}
function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export function newGame(level: number, diff: number, seed = 1): Game {
  const def = LEVELS[level], world = new World({ gravity: { x: 0, y: -G } });
  const g: Game = { level, def, diff, world, pieces: [], shots: [...def.shots], next: 0, score: 0, phase: 'settle', phaseT: 0, t: 0, current: null, pull: null, events: [], sparks: [], pops: [], pending: [], booms: [], flashes: [], nextId: 1, calm: 0, rs: (Math.imul(seed + 3, 2654435761) | 1) >>> 0, trail: [], trails: [] };
  const ground = world.createBody();
  ground.createFixture(new Edge({ x: -20, y: 0 }, { x: def.width + 40, y: 0 }), { friction: 0.9 });
  const b = new Builder(); def.build(b);
  for (const s of b.specs) {
    const M = MAT[s.kind], stat = s.kind === 'earth';
    const bird = s.kind === 'crow' || s.kind === 'raja';
    // a perched crow does not roll off its beam
    const body = stat ? world.createBody({ position: { x: s.x, y: s.y } }) : world.createDynamicBody({ position: { x: s.x, y: s.y }, angle: s.a, angularDamping: bird ? 6 : 0.1 });
    if (s.r) body.createFixture(new Circle(s.r), { density: M.density, friction: M.friction, restitution: 0.25 });
    else body.createFixture(new Box(s.w / 2, s.h / 2), { density: M.density || 1, friction: M.friction, restitution: 0.05 });
    const hp = M.hp * (s.kind === 'crow' || s.kind === 'raja' ? (diff === 0 ? 0.7 : diff >= 2 ? 1.25 : 1) : 1);
    const p: Piece = { id: g.nextId++, kind: s.kind, body, hp, max: hp, w: s.w, h: s.h, r: s.r, dead: false, t: 0, landed: -1, used: false };
    body.setUserData(p);
    g.pieces.push(p);
  }
  // damage comes from blows, not from loads: each contact's impulse is compared with its last
  const last = new WeakMap<Contact, number>();
  world.on('post-solve', (c, imp) => {
    const n0 = imp.normalImpulses[0] + (imp.normalImpulses[1] ?? 0), prev = last.get(c) ?? 0;
    last.set(c, n0);
    if (g.phase === 'settle') return;
    const a = c.getFixtureA().getBody().getUserData() as Piece | null, bb = c.getFixtureB().getBody().getUserData() as Piece | null;
    const n = n0 - prev;
    const shot = a?.kind === 'shot' ? a : bb?.kind === 'shot' ? bb : null;
    if (shot && shot.landed < 0) shot.landed = g.t;
    const thr = 0.5;
    if (n <= thr) return;
    // a light piece feels a blow more: scale by its own mass, nearer the change in its speed
    const hit = (q: Piece | null) => { if (q) g.pending.push({ p: q, d: ((n - thr) * 7) / Math.pow(Math.max(0.25, q.body.getMass() || 1), 0.5) }); };
    hit(a); hit(bb);
  });
  return g;
}
export const crowsLeft = (g: Game) => g.pieces.filter((p) => !p.dead && (p.kind === 'crow' || p.kind === 'raja')).length;
/** the launch speed for a pull back from the sling's rest */
export function launchV(pull: { x: number; y: number }) { const l = Math.min(MAX_PULL, Math.hypot(pull.x, pull.y)), k = l / (Math.hypot(pull.x, pull.y) || 1); return { x: -pull.x * k * POWER, y: -pull.y * k * POWER }; }
/** where the shot will go, for the dotted line */
export function preview(pull: { x: number; y: number }, n = 40, dt = 0.06) {
  const v = launchV(pull), l = Math.min(MAX_PULL, Math.hypot(pull.x, pull.y)), k = l / (Math.hypot(pull.x, pull.y) || 1);
  const x0 = SLING.x + pull.x * k, y0 = SLING.y + pull.y * k, out: [number, number][] = [];
  for (let i = 1; i <= n; i++) { const t = i * dt, y = y0 + v.y * t - 0.5 * G * t * t; if (y < 0) break; out.push([x0 + v.x * t, y]); }
  return out;
}
export function release(g: Game) {
  if (g.phase !== 'aim' || !g.pull || g.next >= g.shots.length) return false;
  const pull = g.pull, l = Math.hypot(pull.x, pull.y);
  g.pull = null;
  if (l < 0.25) return false;
  const ammo = g.shots[g.next++], A = AMMO[ammo], v = launchV(pull), k = Math.min(MAX_PULL, l) / l;
  const body = g.world.createDynamicBody({ position: { x: SLING.x + pull.x * k, y: SLING.y + pull.y * k }, bullet: true, angularDamping: 2.2 });
  body.createFixture(new Circle(A.r), { density: A.density, friction: 0.6, restitution: ammo === 'coconut' ? 0.15 : 0.3 });
  body.setLinearVelocity(v);
  body.setAngularVelocity(-v.x * 0.6);
  const p: Piece = { id: g.nextId++, kind: 'shot', body, hp: Infinity, max: Infinity, w: 0, h: 0, r: A.r, dead: false, ammo, t: 0, landed: -1, used: false };
  body.setUserData(p); g.pieces.push(p); g.current = p;
  g.phase = 'fly'; g.phaseT = 0; g.trail = []; g.events.push('launch');
  return true;
}
/** the shot's power, on a tap while it flies */
export function ability(g: Game) {
  const p = g.current;
  if (!p || p.dead || p.used || g.phase !== 'fly') return false;
  const v = p.body.getLinearVelocity(), pos = p.body.getPosition();
  if (p.ammo === 'split') {
    p.used = true;
    for (const da of [-0.2, 0.2]) {
      const ca = Math.cos(da), sa = Math.sin(da), body = g.world.createDynamicBody({ position: { x: pos.x, y: pos.y + da }, bullet: true, angularDamping: 2.2 });
      body.createFixture(new Circle(0.15), { density: 3, friction: 0.6, restitution: 0.3 });
      body.setLinearVelocity({ x: v.x * ca - v.y * sa, y: v.x * sa + v.y * ca });
      const q: Piece = { id: g.nextId++, kind: 'shot', body, hp: Infinity, max: Infinity, w: 0, h: 0, r: 0.15, dead: false, ammo: 'stone', t: 0, landed: -1, used: true };
      body.setUserData(q); g.pieces.push(q);
    }
    g.events.push('split'); return true;
  }
  if (p.ammo === 'dart') { p.used = true; p.body.setLinearVelocity({ x: v.x * 2.1, y: v.y * 2.1 }); g.events.push('dash'); return true; }
  if (p.ammo === 'coconut') { p.used = true; explode(g, pos.x, pos.y, 2.6, 140); p.dead = true; g.world.destroyBody(p.body); return true; }
  return false;
}
function explode(g: Game, x: number, y: number, r: number, dmg: number) {
  g.booms.push({ x, y, r, dmg });
}
function doBooms(g: Game) {
  while (g.booms.length) {
    const { x, y, r, dmg } = g.booms.shift()!;
    g.flashes.push({ x, y, r, t: 0 }); g.events.push('boom');
    for (let k = 0; k < 26; k++) { const a = rnd(g) * Math.PI * 2, s = 2 + rnd(g) * 7; g.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.5 + rnd(g) * 0.5, col: k % 3 ? '#ffa94d' : '#ffe066', s: 0.08 + rnd(g) * 0.1 }); }
    for (const p of g.pieces) {
      if (p.dead || p.kind === 'earth') continue;
      const pos = p.body.getPosition(), dx = pos.x - x, dy = pos.y - y, d = Math.hypot(dx, dy);
      if (d > r) continue;
      const f = 1 - d / r, m = p.body.getMass(), imp = 9 * f * Math.min(4, m + 0.5);
      p.body.applyLinearImpulse({ x: (dx / (d || 1)) * imp, y: (dy / (d || 1)) * imp + imp * 0.3 }, pos, true);
      if (p.kind !== 'shot') hurt(g, p, dmg * f);
    }
  }
}
function hurt(g: Game, p: Piece, d: number) {
  if (p.dead || p.kind === 'shot' || p.kind === 'earth') return;
  p.hp -= d;
  if (p.hp > 0) { if (d > 4 && (p.kind === 'crow' || p.kind === 'raja')) g.events.push('caw'); return; }
  p.dead = true;
  const pos = p.body.getPosition(), M = MAT[p.kind as Exclude<Kind, 'shot'>];
  g.score += M.pts; g.pops.push({ x: pos.x, y: pos.y + 0.4, text: String(M.pts), t: 0 });
  const col = p.kind === 'bamboo' ? '#c9b458' : p.kind === 'clay' ? '#c2551b' : p.kind === 'stone' ? '#8d8478' : p.kind === 'cracker' ? '#e03131' : '#212529';
  for (let k = 0; k < (p.kind === 'crow' || p.kind === 'raja' ? 14 : 10); k++) { const a = rnd(g) * Math.PI * 2, s = 1 + rnd(g) * 4; g.sparks.push({ x: pos.x + (rnd(g) - 0.5) * Math.max(p.w, p.r * 2), y: pos.y + (rnd(g) - 0.5) * Math.max(p.h, p.r * 2), vx: Math.cos(a) * s, vy: Math.sin(a) * s + 2, t: 0, life: 0.6 + rnd(g) * 0.6, col: p.kind === 'crow' || p.kind === 'raja' ? (k % 2 ? '#212529' : '#495057') : col, s: 0.06 + rnd(g) * 0.12 }); }
  g.events.push(p.kind === 'crow' || p.kind === 'raja' ? 'crow' : p.kind === 'stone' ? 'crack' : p.kind === 'clay' ? 'shatter' : 'snap');
  g.world.destroyBody(p.body);
  if (p.kind === 'cracker') explode(g, pos.x, pos.y, 2.4, 110);
}

export function step(g: Game, dt: number) {
  g.t += dt; g.phaseT += dt;
  g.world.step(dt, 8, 3);
  for (const { p, d } of g.pending) hurt(g, p, d);
  g.pending.length = 0;
  doBooms(g);
  for (const s of g.sparks) { s.t += dt; s.vy -= G * dt * 0.6; s.x += s.vx * dt; s.y += s.vy * dt; }
  g.sparks = g.sparks.filter((s) => s.t < s.life);
  for (const f of g.flashes) f.t += dt;
  g.flashes = g.flashes.filter((f) => f.t < 0.5);
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter((p) => p.t < 1.4);
  // anything off the edge of the world is gone (a crow knocked out of sight counts)
  for (const p of g.pieces) {
    if (p.dead) continue;
    const pos = p.body.getPosition();
    if (pos.y < -4 || pos.x < -12 || pos.x > g.def.width + 25) { if (p.kind === 'shot') { p.dead = true; g.world.destroyBody(p.body); } else hurt(g, p, Infinity); }
  }
  // coconuts go off a little after landing
  for (const p of g.pieces) if (!p.dead && p.ammo === 'coconut' && !p.used && p.landed >= 0 && g.t - p.landed > 1.6) { p.used = true; const pos = p.body.getPosition(); explode(g, pos.x, pos.y, 2.6, 140); p.dead = true; g.world.destroyBody(p.body); }
  if (g.current && !g.current.dead && g.phase === 'fly') { const pos = g.current.body.getPosition(); g.trail.push([pos.x, pos.y]); }
  switch (g.phase) {
    case 'settle': if (g.phaseT > 1.4) { g.phase = 'aim'; g.phaseT = 0; } break;
    case 'fly': {
      const p = g.current, v = p && !p.dead ? p.body.getLinearVelocity() : { x: 0, y: 0 };
      const slow = !p || p.dead || (Math.hypot(v.x, v.y) < 0.6 && g.phaseT > 1.2);
      if (slow || g.phaseT > 9) { g.phase = 'wait'; g.phaseT = 0; g.trails = [g.trail, ...g.trails].slice(0, 2); }
      break;
    }
    case 'wait': {
      // wait for the dust to settle
      let moving = false;
      for (const p of g.pieces) if (!p.dead && p.kind !== 'earth') { const v = p.body.getLinearVelocity(); if (Math.hypot(v.x, v.y) > 0.25 || Math.abs(p.body.getAngularVelocity()) > 0.4) { moving = true; break; } }
      g.calm = moving ? 0 : g.calm + dt;
      if (crowsLeft(g) === 0 && (g.calm > 0.6 || g.phaseT > 3)) {
        const left = g.shots.length - g.next, bonus = left * 10000;
        g.score += bonus; if (bonus) g.pops.push({ x: SLING.x, y: SLING.y + 1.5, text: `+${bonus}`, t: 0 });
        g.phase = 'won'; g.phaseT = 0; g.events.push('won');
      } else if (g.calm > 1.0 || g.phaseT > 6) {
        for (const p of g.pieces) if (!p.dead && p.kind === 'shot') { p.dead = true; g.world.destroyBody(p.body); }
        if (g.next >= g.shots.length) { g.phase = 'lost'; g.phaseT = 0; g.events.push('lost'); }
        else { g.phase = 'aim'; g.phaseT = 0; g.current = null; }
      }
      break;
    }
  }
}
export function stars(g: Game) { const s = g.def.stars; return g.phase !== 'won' ? 0 : g.score >= s[2] ? 3 : g.score >= s[1] ? 2 : 1; }
