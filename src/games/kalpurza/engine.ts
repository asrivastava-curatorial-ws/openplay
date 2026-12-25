/** Kalpurza — build a machine from odds and ends, press Start and watch. Rigid bodies by planck.js; what is
 *  special about each part (belts, fans, flames, switches…) is worked out here. x goes right, y up, metres. */
import { Box, Chain, Circle, DistanceJoint, Edge, Polygon, PrismaticJoint, PulleyJoint, RevoluteJoint, Vec2, World, type Body, type Contact, type Joint } from 'planck';

export const W = 24, H = 13.5, STEP = 1 / 60;
export type Kind = keyof typeof PARTS;
export interface Def { name: string; text: string; w: number; h: number; /** turning step in degrees; 0 = does not turn */ turn: number; power?: boolean; moves?: boolean; ball?: boolean }
export const PARTS = {
  ball: { name: 'Cricket ball', text: 'Rolls well, bounces a little.', w: 0.6, h: 0.6, turn: 0, moves: true, ball: true }, gend: { name: 'Rubber ball', text: 'Light, and bounces a lot.', w: 0.8, h: 0.8, turn: 0, moves: true, ball: true }, loha: { name: 'Iron ball', text: 'Very heavy. Magnets like it.', w: 0.7, h: 0.7, turn: 0, moves: true, ball: true },
  plank: { name: 'Plank', text: 'Turn it to make a slide.', w: 3.2, h: 0.24, turn: 15 }, short: { name: 'Short plank', text: 'For small corners.', w: 1.6, h: 0.24, turn: 15 }, curve: { name: 'Bend', text: 'A quarter of a circle.', w: 1.8, h: 1.8, turn: 90 },
  cot: { name: 'Charpai', text: 'Throws everything back up.', w: 2.2, h: 0.7, turn: 15 }, belt: { name: 'Belt', text: 'Carries things along. Turn it to change direction.', w: 3.2, h: 0.44, turn: 180, power: true }, fan: { name: 'Fan', text: 'Blows light things away.', w: 1, h: 1.3, turn: 45, power: true },
  seesaw: { name: 'Seesaw', text: 'One end down, the other up.', w: 3.8, h: 1.1, turn: 0, moves: true }, domino: { name: 'Domino', text: 'Falls over and takes the next one along.', w: 0.26, h: 1.3, turn: 0, moves: true }, crate: { name: 'Crate', text: 'A wooden box.', w: 0.9, h: 0.9, turn: 0, moves: true },
  taraju: { name: 'Balance', text: 'Two pans on one rope.', w: 4.4, h: 4, turn: 180, moves: true }, button: { name: 'Switch', text: 'Turns on everything of its colour when something lands on it.', w: 1, h: 0.36, turn: 90, power: true }, lamp: { name: 'Lamp', text: 'Shines when its colour is on.', w: 0.8, h: 1.2, turn: 0, power: true },
  bell: { name: 'Bell', text: 'Rings when it is hit.', w: 1, h: 1.1, turn: 0 }, basket: { name: 'Basket', text: 'Catch things in it.', w: 1.7, h: 1.3, turn: 0 }, diya: { name: 'Diya', text: 'Burns rope and lights fuses.', w: 0.8, h: 0.7, turn: 0 }, hang: { name: 'Iron ball on a rope', text: 'Drops when the rope burns through.', w: 0.7, h: 2.9, turn: 0, moves: true },
  sutli: { name: 'Sutli bomb', text: 'Goes off when lit or hit hard.', w: 0.7, h: 0.7, turn: 0, moves: true }, rocket: { name: 'Rocket', text: 'Flies where it points when its tail is lit.', w: 0.5, h: 1.4, turn: 45, moves: true }, balloon: { name: 'Balloon', text: 'Goes up until something stops it.', w: 1, h: 1.2, turn: 0, moves: true }, spike: { name: 'Thorn', text: 'Pops balloons.', w: 0.6, h: 0.8, turn: 90 },
  flint: { name: 'Flint', text: 'Sparks for a moment when it is hit.', w: 0.8, h: 0.6, turn: 0 }, hen: { name: 'Hen', text: 'Runs the way she looks when she hears a bell or a bang.', w: 0.9, h: 0.9, turn: 180, moves: true },
  magnet: { name: 'Magnet', text: 'Pulls iron from four metres away.', w: 1.2, h: 1, turn: 90 }, matka: { name: 'Clay pot', text: 'Breaks when it is hit hard.', w: 0.9, h: 0.9, turn: 0, moves: true }, wall: { name: 'Wall', text: '', w: 1, h: 1, turn: 90 },
} satisfies Record<string, Def>;
export const KINDS = (Object.keys(PARTS) as Kind[]).filter((k) => k !== 'wall');
export const def = (k: Kind) => PARTS[k] as Def;
export const COLOURS = ['', '#ef476f', '#118ab2', '#06a77d'];
/** a: degrees, anticlockwise; c: colour for switches and what they turn on (0: always on); w, h: walls only */
export interface Part { k: Kind; x: number; y: number; a: number; c: number; w?: number; h?: number }
export interface Goal { k: 'in' | 'ring' | 'lamp' | 'pop' | 'boom' | 'break'; n: number }
export interface Level { name: string; hint: string; parts: Part[]; tray: Partial<Record<Kind, number>>; goals: Goal[]; plan: Part[] }
/** "plank 5 10 -15" = part, place, turn; "belt 5 3 0 c1" with colour 1; "wall 3 4 2 0.5" with its size */
export function read(s: string): Part[] {
  return s.split(/\s*;\s*/).filter((q) => q.trim()).map((q) => { const t = q.trim().split(/\s+/), k = t[0] as Kind; if (!PARTS[k]) throw new Error(`no such part: ${q}`); let c = 0; const n = t.slice(1).filter((v) => { if (/^c\d$/.test(v)) { c = +v[1]; return false; } return true; }).map(Number); if (n.length < 2 || n.some((v) => !Number.isFinite(v))) throw new Error(`cannot read "${q}"`); return k === 'wall' ? { k, x: n[0], y: n[1], a: n[4] ?? 0, c, w: n[2] ?? 1, h: n[3] ?? 1 } : { k, x: n[0], y: n[1], a: n[2] ?? 0, c }; });
}
export const write = (p: Part[]) => p.map((q) => (q.k === 'wall' ? `wall ${q.x} ${q.y} ${q.w} ${q.h}${q.a ? ' ' + q.a : ''}` : `${q.k} ${q.x} ${q.y}${q.a || q.c ? ' ' + q.a : ''}${q.c ? ' c' + q.c : ''}`)).join('; ');
export const readGoals = (s: string): Goal[] => s.split(/\s+/).filter(Boolean).map((g) => { const [k, n] = g.split(':'); return { k: k as Goal['k'], n: +(n ?? 1) }; });

export interface Thing { p: Part; body: Body | null; extra: Body[]; mine: boolean; r: number; on: boolean; lit: number; gone: boolean; hit: number; t: number; joint: Joint | null; ring: number; start: { x: number; y: number } }
export interface Machine { world: World; things: Thing[]; t: number; power: boolean[]; ev: { k: string; x: number; y: number }[]; goals: Goal[]; got: number[]; won: boolean; inside: Map<Body, number>; /** what the hens will hear next */ noise: { x: number; y: number }[]; /** power has come on: sleeping things on belts must wake up */ wake: boolean }
const RAD = Math.PI / 180, LOUD = ['ring', 'boom', 'pop', 'smash'];
function say(M: Machine, k: string, x: number, y: number) { M.ev.push({ k, x, y }); if (LOUD.includes(k)) M.noise.push({ x, y }); }
export const size = (p: Part): [number, number] => (p.k === 'wall' ? [p.w ?? 1, p.h ?? 1] : [def(p.k).w, def(p.k).h]);

export function build(parts: Part[], goals: Goal[], mineFrom = parts.length): Machine {
  const world = new World({ gravity: Vec2(0, -10), allowSleep: true }), M: Machine = { world, things: [], t: 0, power: [true, false, false, false], ev: [], goals, got: goals.map(() => 0), won: false, inside: new Map(), noise: [], wake: false };
  const frame = world.createBody(); for (const [a, b] of [[Vec2(0, 0), Vec2(W, 0)], [Vec2(0, 0), Vec2(0, H * 3)], [Vec2(W, 0), Vec2(W, H * 3)]] as [Vec2, Vec2][]) frame.createFixture({ shape: Edge(a, b), friction: 0.6, restitution: 0.1 });
  parts.forEach((p, i) => {
    const [w, h] = size(p), a = p.a * RAD, D = def(p.k), T: Thing = { p, body: null, extra: [], mine: i >= mineFrom, r: 0, on: false, lit: 0, gone: false, hit: 0, t: 0, joint: null, ring: 0, start: { x: p.x, y: p.y } }; M.things.push(T);
    const dyn = (o: object = {}) => world.createBody({ type: 'dynamic', position: Vec2(p.x, p.y), angle: a, linearDamping: 0.02, angularDamping: 0.12, userData: T, ...o }), fix = () => world.createBody({ position: Vec2(p.x, p.y), angle: a, userData: T });
    const ball = (r: number, density: number, restitution: number, o: object = {}) => { T.r = r; T.body = dyn(o); T.body.createFixture({ shape: Circle(r), density, friction: 0.45, restitution }); if (r < 0.5) T.body.setBullet(true); };
    switch (p.k) {
      case 'ball': ball(0.3, 1.6, 0.35); break; case 'gend': ball(0.4, 0.35, 0.74); break; case 'loha': ball(0.35, 8, 0.04); break;
      case 'plank': case 'short': case 'wall': T.body = fix(); T.body.createFixture({ shape: Box(w / 2, h / 2), friction: 0.4, restitution: 0.12 }); break;
      case 'curve': { T.body = fix(); const v: Vec2[] = []; for (let q = 0; q <= 14; q++) { const t = Math.PI + (q / 14) * (Math.PI / 2); v.push(Vec2(0.9 + Math.cos(t) * 1.8, 0.9 + Math.sin(t) * 1.8)); } for (let q = 14; q >= 0; q--) { const t = Math.PI + (q / 14) * (Math.PI / 2); v.push(Vec2(0.9 + Math.cos(t) * 2.0, 0.9 + Math.sin(t) * 2.0)); } T.body.createFixture({ shape: Chain(v, true), friction: 0.15, restitution: 0.05 }); break; }
      case 'cot': T.body = fix(); T.body.createFixture({ shape: Box(1.1, 0.14, Vec2(0, 0.2)), friction: 0.5, restitution: 0.3 }); for (const x of [-0.95, 0.95]) T.body.createFixture({ shape: Box(0.09, 0.3, Vec2(x, -0.05)), friction: 0.4 }); break;
      case 'belt': T.body = fix(); T.body.createFixture({ shape: Box(1.4, 0.22), friction: 0.95 }); for (const x of [-1.4, 1.4]) T.body.createFixture({ shape: Circle(Vec2(x, 0), 0.22), friction: 0.95 }); break;
      case 'fan': T.body = fix(); T.body.createFixture({ shape: Box(0.3, 0.6, Vec2(-0.12, 0)), friction: 0.4 }); break;
      case 'seesaw': { const base = fix(); base.createFixture({ shape: Polygon([Vec2(-0.45, -0.55), Vec2(0.45, -0.55), Vec2(0, 0.28)]), friction: 0.6 }); T.body = world.createBody({ type: 'dynamic', position: Vec2(p.x, p.y + 0.42), angularDamping: 0.8, userData: T, allowSleep: false }); T.body.createFixture({ shape: Box(1.9, 0.09), density: 0.7, friction: 0.7, restitution: 0.02 }); for (const x of [-1.86, 1.86]) T.body.createFixture({ shape: Box(0.05, 0.13, Vec2(x, 0.12)), density: 0.2, friction: 0.6 }); T.joint = world.createJoint(new RevoluteJoint({ enableLimit: true, lowerAngle: -0.36, upperAngle: 0.36, collideConnected: false }, base, T.body, Vec2(p.x, p.y + 0.42))); T.extra.push(base); break; }
      case 'domino': T.body = dyn({ angularDamping: 0.02 }); T.body.createFixture({ shape: Box(0.13, 0.6, Vec2(0, 0.05)), density: 1.1, friction: 0.3, restitution: 0.02 }); T.body.createFixture({ shape: Box(0.13, 0.05, Vec2(0, -0.6)), density: 1.1, friction: 2.6, restitution: 0 }); /* a foot that grips, so that a push tips it */ break;
      case 'crate': T.body = dyn(); T.body.createFixture({ shape: Box(0.45, 0.45), density: 0.55, friction: 0.55, restitution: 0.06 }); break;
      case 'matka': T.body = dyn(); T.body.createFixture({ shape: Circle(0.42), density: 0.7, friction: 0.6, restitution: 0.05 }); T.body.setAngularDamping(6); break;
      case 'taraju': { const s = p.a ? -1 : 1, top = p.y + 1.9; for (const [k, dx, dy] of [[0, -1.6 * s, 0.6], [1, 1.6 * s, -1.2]]) { const b = world.createBody({ type: 'dynamic', position: Vec2(p.x + dx, p.y + dy), fixedRotation: true, userData: T, allowSleep: false, linearDamping: 0.25 }); b.createFixture({ shape: Box(0.62, 0.07), density: 2, friction: 0.7 }); for (const e of [-0.6, 0.6]) b.createFixture({ shape: Box(0.04, 0.24, Vec2(e, 0.2)), density: 0.4, friction: 0.3 }); if (k) T.extra.push(b); else T.body = b; world.createJoint(new PrismaticJoint({ enableLimit: true, lowerTranslation: p.y - 1.3 - (p.y + dy), upperTranslation: p.y + 0.7 - (p.y + dy) }, frame, b, b.getPosition(), Vec2(0, 1))); } const A = T.body!, B = T.extra[0], pa = A.getPosition(), pb = B.getPosition(); T.joint = world.createJoint(new PulleyJoint({ collideConnected: true }, A, B, Vec2(pa.x, top), Vec2(pb.x, top), pa, pb, 1)); break; }
      case 'button': T.body = fix(); T.body.createFixture({ shape: Box(0.5, 0.09, Vec2(0, -0.09)), friction: 0.5 }); T.body.createFixture({ shape: Box(0.36, 0.16, Vec2(0, 0.06)), friction: 0.5 }); break;
      case 'lamp': break;
      case 'bell': T.body = fix(); T.body.createFixture({ shape: Polygon([Vec2(-0.48, -0.42), Vec2(0.48, -0.42), Vec2(0.26, 0.4), Vec2(-0.26, 0.4)]), friction: 0.3, restitution: 0.4 }); break;
      case 'basket': T.body = fix(); T.body.createFixture({ shape: Box(0.62, 0.08, Vec2(0, -0.57)), friction: 0.8, restitution: 0 }); T.body.createFixture({ shape: Box(0.06, 0.62, Vec2(-0.74, 0), 0.14), friction: 0.4 }); T.body.createFixture({ shape: Box(0.06, 0.62, Vec2(0.74, 0), -0.14), friction: 0.4 }); break;
      case 'diya': T.body = fix(); T.body.createFixture({ shape: Box(0.38, 0.14, Vec2(0, -0.2)), friction: 0.5 }); break;
      case 'hang': { T.r = 0.35; T.body = world.createBody({ type: 'dynamic', position: Vec2(p.x, p.y - 1.1), userData: T, bullet: true }); T.body.createFixture({ shape: Circle(0.35), density: 8, friction: 0.45, restitution: 0.04 }); T.joint = world.createJoint(new DistanceJoint({}, frame, T.body, Vec2(p.x, p.y + 1.45), Vec2(p.x, p.y - 0.8))); break; }
      case 'sutli': T.r = 0.35; T.body = dyn({ angularDamping: 2.5 }); T.body.createFixture({ shape: Circle(0.35), density: 1.4, friction: 0.7, restitution: 0.1 }); break;
      case 'rocket': T.body = dyn({ angularDamping: 3 }); T.body.createFixture({ shape: Box(0.2, 0.62), density: 0.7, friction: 0.6, restitution: 0.05 }); break;
      case 'balloon': ball(0.48, 0.1, 0.25, { gravityScale: -0.42, linearDamping: 0.9 }); break;
      case 'spike': T.body = fix(); T.body.createFixture({ shape: Polygon([Vec2(-0.24, -0.4), Vec2(0.24, -0.4), Vec2(0, 0.4)]), friction: 0.4 }); break;
      case 'flint': T.body = fix(); T.body.createFixture({ shape: Box(0.38, 0.28), friction: 0.6, restitution: 0.1 }); break;
      case 'hen': T.r = 0.42; T.body = dyn({ angle: 0, fixedRotation: true, allowSleep: false }); T.body.createFixture({ shape: Circle(Vec2(0, 0), 0.42), density: 1.2, friction: 0.35, restitution: 0 }); break;
      case 'magnet': T.body = fix(); T.body.createFixture({ shape: Box(0.58, 0.46), friction: 0.6 }); break;
    }
    if (D.turn && p.k === 'button' && !p.c) p.c = 1;
  });
  world.on('pre-solve', (c: Contact) => { for (const [f, o] of [[c.getFixtureA(), c.getFixtureB()], [c.getFixtureB(), c.getFixtureA()]]) { const T = f.getBody().getUserData() as Thing | null; if (T && T.p.k === 'belt' && f.getBody().getType() === 'static' && live(M, T)) { const m = c.getWorldManifold(null), up = m ? m.normal : null; if (!up) continue; const s = (f === c.getFixtureA() ? 1 : -1) * (T.p.a >= 90 && T.p.a < 270 ? -1 : 1); c.setTangentSpeed(3.4 * s); void o; } } });
  world.on('post-solve', (c: Contact, im: any) => {
    const n = Math.max(...im.normalImpulses.slice(0, 2)), A = c.getFixtureA().getBody(), B = c.getFixtureB().getBody(); for (const [me, him] of [[A, B], [B, A]] as [Body, Body][]) {
      const T = me.getUserData() as Thing | null; if (!T) continue; const at = me.getPosition(), speed = n / Math.max(0.05, Math.min(me.getMass() || 99, him.getMass() || 99));
      if (T.p.k === 'bell' && speed > 0.7 && M.t - T.ring > 0.35) { T.ring = M.t; T.hit++; say(M, 'ring', at.x, at.y); } if (T.p.k === 'button' && him.getMass() > 0.05 && !T.on) { T.on = true; M.power[T.p.c || 1] = true; M.wake = true; say(M, 'click', at.x, at.y); }
      if (T.p.k === 'rocket' && T.lit > 0 && T.lit < 1.25 && speed > 4) T.lit = 0.001; if (T.p.k === 'flint' && speed > 1 && T.lit <= 0) { T.lit = 1.1; say(M, 'spark', at.x, at.y + 0.4); } if (T.p.k === 'sutli' && speed > 7.5 && !T.lit) T.lit = 0.05; if (T.p.k === 'matka' && speed > 4.2 && n > 0.9) T.lit = 0.01; if (T.body === me && def(T.p.k).moves && speed > 1.6 && M.t - T.t > 0.12) { T.t = M.t; say(M, T.p.k === 'loha' || T.p.k === 'hang' ? 'clang' : T.p.k === 'gend' || T.p.k === 'balloon' ? 'boing' : 'knock', at.x, at.y); }
      if (T.p.k === 'balloon') { const O = him.getUserData() as Thing | null; if (O && O.p.k === 'spike') T.lit = 0.01; }
    }
  });
  return M;
}
export const live = (M: Machine, T: Thing) => !T.p.c || M.power[T.p.c];
const dir = (a: number) => Vec2(Math.cos(a * RAD), Math.sin(a * RAD));
function light(M: Machine, x: number, y: number, r: number) { for (const T of M.things) { if (T.gone || T.lit || !T.body) continue; const q = T.body.getPosition(); if (T.p.k === 'sutli' && Math.hypot(q.x - x, q.y - y) < r + 0.8) { T.lit = 0.9; say(M, 'fizz', q.x, q.y); } if (T.p.k === 'rocket') { const e = T.body.getWorldPoint(Vec2(0, -0.6)); if (Math.hypot(e.x - x, e.y - y) < r + 0.95) { T.lit = 1.4; T.body.setGravityScale(0.12); T.body.setLinearDamping(1.7); say(M, 'whoosh', q.x, q.y); } } if (T.p.k === 'balloon' && Math.hypot(q.x - x, q.y - y) < r + 0.5) T.lit = 0.01; if (T.p.k === 'hang' && T.joint) { const ax = T.p.x, ay = T.p.y + 1.45, dx = q.x - ax, dy = q.y - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); if (Math.hypot(ax + dx * u - x, ay + dy * u - y) < r + 0.36) { T.hit++; if (T.hit > 25) { M.world.destroyJoint(T.joint); T.joint = null; say(M, 'snap', x, y); } } } } }
function blast(M: Machine, T: Thing) { const c = T.body!.getPosition(), at = { x: c.x, y: c.y }; T.gone = true; M.world.destroyBody(T.body!); say(M, 'boom', at.x, at.y); for (const O of M.things) for (const b of O.body ? [O.body, ...O.extra] : []) { if (O.gone || b.getType() !== 'dynamic') continue; const q = b.getPosition(), dx = q.x - at.x, dy = q.y - at.y + 0.15, d = Math.hypot(dx, dy); if (d > 3.4) continue; const f = (1 - d / 3.4) * 11 * Math.min(1.2, b.getMass()); b.applyLinearImpulse(Vec2((dx / (d || 1)) * f, (dy / (d || 1)) * f), q, true); if (O.p.k === 'matka' && d < 2.4) O.lit = 0.01; if (O.p.k === 'sutli' && !O.lit && d < 2) O.lit = 0.15; if (O.p.k === 'rocket' && !O.lit && d < 2) { O.lit = 1.4; b.setGravityScale(0.12); b.setLinearDamping(1.7); } if (O.p.k === 'balloon' && !O.lit && d < 2.2) O.lit = 0.01; if (O.p.k === 'hang' && O.joint && d < 1.6) { M.world.destroyJoint(O.joint); O.joint = null; } } }

export function step(M: Machine) {
  if (M.t > 90) return; M.t += STEP; if (M.wake) { M.wake = false; for (let b = M.world.getBodyList(); b; b = b.getNext()) if (b.getType() === 'dynamic') b.setAwake(true); }
  const { things } = M;
  for (const T of things) {
    if (T.gone) continue; const p = T.p, b = T.body;
    if (p.k === 'fan' && live(M, T)) { const d = dir(p.a); for (const O of things) for (const q of O.body ? [O.body, ...O.extra] : []) { if (O.gone || q.getType() !== 'dynamic') continue; const c = q.getPosition(), dx = c.x - p.x, dy = c.y - p.y, u = dx * d.x + dy * d.y, v = Math.abs(-dx * d.y + dy * d.x); if (u < 0.1 || u > 6 || v > 0.95) continue; const f = (1 - u / 6.6) * 9 * (O.p.k === 'balloon' ? 0.35 : O.r ? O.r * 1.1 : 0.4); const o = -dx * d.y + dy * d.x, V = q.getLinearVelocity(), lv = -V.x * d.y + V.y * d.x, pull = O.r ? -q.getMass() * (o * 9 + lv * 2.2) : 0; /* the stream holds round things in its middle */ const F = f - (O.r ? q.getMass() * 0.9 * (V.x * d.x + V.y * d.y) : 0); q.applyForceToCenter(Vec2(d.x * F - d.y * pull, d.y * F + d.x * pull), true); } }
    if (p.k === 'magnet') for (const O of things) if (O.body && !O.gone && (O.p.k === 'loha' || (O.p.k === 'hang' && !O.joint))) { const c = O.body.getPosition(), dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy); if (d < 4.2 && d > 0.3) { const f = Math.min(130, 260 / (d * d)); O.body.applyForceToCenter(Vec2((dx / d) * f, (dy / d) * f), true); if (d < 1.25) { const v = O.body.getLinearVelocity(); O.body.setLinearVelocity(Vec2(v.x * 0.86, v.y * 0.86)); O.body.setAngularVelocity(O.body.getAngularVelocity() * 0.8); } } }
    if (p.k === 'cot' && b) { const n = Vec2(-Math.sin(p.a * RAD), Math.cos(p.a * RAD)); for (let e = b.getContactList(); e; e = e.next!) { if (!e.contact.isTouching() || !e.other) continue; const o = e.other; if (o.getType() !== 'dynamic') continue; const l = b.getLocalPoint(o.getPosition()); if (l.y < 0.25 || Math.abs(l.x) > 1.25) continue; const v = o.getLinearVelocity(), s = v.x * n.x + v.y * n.y, want = 9.2; if (s < want * 0.9) { o.setLinearVelocity(Vec2(v.x + n.x * (want - s), v.y + n.y * (want - s))); o.setAwake(true); say(M, 'spring', p.x, p.y); T.ring = M.t; } } }
    if (p.k === 'diya') light(M, p.x, p.y + 0.3, 0.22); if (p.k === 'flint' && T.lit > 0) { T.lit -= STEP; light(M, p.x, p.y + 0.55, 0.3); }
    if (p.k === 'hen' && b && T.on) { T.lit += STEP; const v = b.getLinearVelocity(), s = T.hit % 2 ? -1 : 1, f = (p.a ? -1 : 1) * s; b.setLinearVelocity(Vec2(v.x + (f * 2.7 - v.x) * 0.2, v.y)); T.ring = Math.abs(v.x) < 0.5 ? T.ring + STEP : 0; if (T.ring > 0.35) { T.ring = -0.3; T.hit++; } if (T.lit > 6) { T.on = false; T.lit = 0; T.ring = 0; } }
    if (p.k === 'rocket' && T.lit > 0 && b) { T.lit -= STEP; const up = b.getWorldVector(Vec2(0, 1)), e = b.getWorldPoint(Vec2(0, -0.75)); b.applyForceToCenter(Vec2(up.x * b.getMass() * 26, up.y * b.getMass() * 26), true); light(M, e.x, e.y, 0.2); if (T.lit <= 0) blast(M, T); continue; }
    if (p.k === 'sutli' && T.lit > 0) { T.lit -= STEP; if (T.lit <= 0) { blast(M, T); count(M, 'boom'); } continue; }
    if ((p.k === 'balloon' || p.k === 'matka') && T.lit > 0 && b) { const c = b.getPosition(); T.gone = true; say(M, p.k === 'balloon' ? 'pop' : 'smash', c.x, c.y); M.world.destroyBody(b); count(M, p.k === 'balloon' ? 'pop' : 'break'); }
    if (p.k === 'balloon' && b && !T.gone && b.getPosition().y > H - 0.5) { b.setPosition(Vec2(b.getPosition().x, H - 0.5)); const v = b.getLinearVelocity(); b.setLinearVelocity(Vec2(v.x * 0.98, Math.min(0, v.y))); }
  }
  M.world.step(STEP, 8, 4);
  for (const e of M.noise) for (const T of things) if (T.p.k === 'hen' && T.body && !T.on) { const q = T.body.getPosition(); if (Math.hypot(q.x - e.x, q.y - e.y) < 8) { T.on = true; T.lit = 0; say(M, 'cluck', q.x, q.y); } } M.noise.length = 0;
  // what counts: things resting in a basket, bells rung, lamps shining
  let n = 0; for (const B of things) if (B.p.k === 'basket') for (const T of things) if (T.body && !T.gone && T.body.getType() === 'dynamic' && (def(T.p.k).ball || T.p.k === 'hang')) { const l = B.body!.getLocalPoint(T.body.getPosition()), ok = Math.abs(l.x) < 0.72 && l.y > -0.6 && l.y < 0.5; if (ok) { const t = (M.inside.get(T.body) ?? 0) + STEP; M.inside.set(T.body, t); if (t > 0.5) n++; } }
  M.goals.forEach((g, i) => { if (g.k === 'in') M.got[i] = n; else if (g.k === 'ring') M.got[i] = things.filter((T) => T.p.k === 'bell' && T.hit).length; else if (g.k === 'lamp') M.got[i] = things.filter((T) => T.p.k === 'lamp' && T.p.c && M.power[T.p.c]).length; });
  if (!M.won && M.goals.length && M.goals.every((g, i) => M.got[i] >= g.n)) { M.won = true; say(M, 'won', W / 2, H / 2); }
}
const count = (M: Machine, k: Goal['k']) => M.goals.forEach((g, i) => { if (g.k === k) M.got[i]++; });

interface Bx { x: number; y: number; w: number; h: number; a: number; rope?: boolean }
/** the boxes a part fills, for keeping parts out of each other */
export function boxes(p: Part): Bx[] {
  const [w, h] = size(p), a = p.a * RAD, b = (dx: number, dy: number, bw: number, bh: number, rope = false): Bx => ({ x: p.x + dx, y: p.y + dy, w: bw / 2 - 0.05, h: bh / 2 - 0.05, a: 0, rope });
  if (p.k === 'taraju') { const s = p.a ? -1 : 1; return [b(-1.6 * s, 0.6, 1.3, 0.2), b(1.6 * s, -1.2, 1.3, 0.2), b(0, 1.9, 3.8, 0.3)]; }
  if (p.k === 'hang') return [b(0, -1.1, 0.7, 0.7), b(0, 0.35, 0.16, 2.1, true)]; if (p.k === 'seesaw') return [b(0, 0.42, 3.8, 0.25), b(0, -0.25, 0.6, 0.7)]; if (p.k === 'cot') return [{ x: p.x - Math.sin(a) * 0.2, y: p.y + Math.cos(a) * 0.2, w: 1.05, h: 0.1, a }];
  if (p.k === 'curve' || p.k === 'lamp') return []; if (p.k === 'basket') return [b(-0.74, 0, 0.2, 1.2), b(0.74, 0, 0.2, 1.2), b(0, -0.55, 1.4, 0.2)];
  return [{ x: p.x, y: p.y, w: w / 2 - 0.05, h: h / 2 - 0.05, a: p.k === 'belt' || p.k === 'hen' ? 0 : a }];
}
/** do two parts lie in each other? planks may cross, and flames may touch ropes */
export function clash(a: Part, b: Part): boolean {
  const thin = (p: Part) => ['plank', 'short', 'wall'].includes(p.k), fire = (p: Part) => p.k === 'diya' || p.k === 'flint'; if (thin(a) && thin(b)) return false;
  const ax = (o: Bx) => [[Math.cos(o.a), Math.sin(o.a)], [-Math.sin(o.a), Math.cos(o.a)]], half = (o: Bx, x: number, y: number) => { const [u, v] = ax(o); return o.w * Math.abs(u[0] * x + u[1] * y) + o.h * Math.abs(v[0] * x + v[1] * y); };
  return boxes(a).some((A) => boxes(b).some((B) => { if ((A.rope && (fire(b) || thin(b))) || (B.rope && (fire(a) || thin(a)))) return false; for (const [x, y] of [...ax(A), ...ax(B)]) if (Math.abs((B.x - A.x) * x + (B.y - A.y) * y) > half(A, x, y) + half(B, x, y)) return false; return true; }));
}
export const fits = (p: Part, all: Part[]) => p.x > 0.2 && p.x < W - 0.2 && p.y > 0.1 && p.y < H - 0.1 && !all.some((q) => q !== p && clash(p, q));
/** how high the middle of a part stands above what it stands on */
export const FOOT: Partial<Record<Kind, number>> = { ball: 0.3, gend: 0.4, loha: 0.35, cot: 0.35, seesaw: 0.55, domino: 0.65, crate: 0.45, button: 0.18, basket: 0.65, diya: 0.35, flint: 0.28, hen: 0.42, sutli: 0.35, rocket: 0.62, spike: 0.4, matka: 0.42, bell: 0.42, belt: 0.22, fan: 0.6, magnet: 0.46 };
/** sets a part down on the floor, a shelf or a crate if it is held close above or below one */
export function settle(p: Part, all: Part[]): Part {
  const f = FOOT[p.k], out = { ...p, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; if (f === undefined || (p.a % 360 !== 0 && p.k !== 'hen' && p.k !== 'belt')) return out;
  const tops: number[] = [0]; for (const q of all) { if (q === p) continue; const [w, h] = size(q), up = q.k === 'wall' && q.a % 180 !== 0, qw = up ? h : w, qh = up ? w : h; if ((['wall', 'plank', 'short'].includes(q.k) && (up || q.a % 180 === 0)) || q.k === 'crate' || q.k === 'belt') if (Math.abs(p.x - q.x) < qw / 2 + 0.1) tops.push(q.y + qh / 2); }
  let best = Infinity; for (const t of tops) { const d = Math.abs(p.y - f - t); if (d < 0.36 && d < best) { best = d; out.y = Math.round((t + f) * 1000) / 1000 + 0.002; } } return out;
}
export const ALL_GOALS: Goal[] = (['in', 'ring', 'lamp', 'pop', 'boom', 'break'] as Goal['k'][]).map((k) => ({ k, n: 999 }));
/** a machine or puzzle as one line of text, for sharing */
export const toText = (l: Pick<Level, 'name' | 'goals' | 'parts' | 'plan'>) => [`Kalpurza: ${l.name.replace(/\|/g, '/')}`, l.goals.map((g) => `${g.k}:${g.n}`).join(' '), write(l.parts), write(l.plan)].join(' | ');
export function fromText(s: string): Level | null {
  try {
    const q = s.trim().split('|').map((v) => v.trim()); if (q.length < 3 || !/^kalpurza\s*:/i.test(q[0])) return null; const tidy = (v: string) => read(v ?? '').slice(0, 140).map((p) => ({ ...p, x: Math.max(0, Math.min(W, p.x)), y: Math.max(0, Math.min(H, p.y)), a: ((Math.round(p.a) % 360) + 360) % 360, c: Math.min(3, p.c), ...(p.k === 'wall' ? { w: Math.max(0.2, Math.min(24, p.w ?? 1)), h: Math.max(0.2, Math.min(13, p.h ?? 1)) } : {}) }));
    const parts = tidy(q[2]), plan = tidy(q[3]).filter((p) => p.k !== 'wall'), tray: Level['tray'] = {}; for (const p of plan) tray[p.k] = (tray[p.k] ?? 0) + 1; const goals = readGoals(q[1]).filter((g) => ALL_GOALS.some((a) => a.k === g.k) && g.n > 0 && g.n < 99); return { name: q[0].replace(/^kalpurza\s*:\s*/i, '').slice(0, 28) || 'Machine', hint: '', parts, plan, tray, goals };
  } catch { return null; }
}
