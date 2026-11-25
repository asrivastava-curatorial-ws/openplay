/** Operation Bichhu — the rules of the rail shooter, apart from any drawing. The camera runs on rails
 *  from one stop to the next; at each, gangsters step out of shops, pop up behind cars, run in, jump
 *  down or lean over parapets. As one takes aim a ring closes round him — green, yellow, red — and when
 *  it shuts he fires. Shoot first. Head shots, and above all shooting the gun out of a hand (a "clean
 *  shot"), score extra; bystanders and hostages must not be hit. Six rounds in the pistol: shoot
 *  off-screen or press reload. Gas cylinders explode, glass breaks, crates with guns in them hold a
 *  better weapon until you are hit or it runs dry. */

export type V3 = [number, number, number];
export type Kind = 'thug' | 'heavy' | 'sniper' | 'bomber' | 'civ' | 'boss';
export type How = 'pop' | 'step' | 'run' | 'walk' | 'stand' | 'drop';
export interface Spawn { t: number; k: Kind; at: V3; from?: V3; how?: How; wait?: number; shots?: number; hp?: number; spots?: V3[]; name?: string; hostage?: boolean; v?: number }
export interface Choice { left: string; right: string; labels: [string, string]; at: [V3, V3] }
export interface Shot { id?: string; cam: V3; look: V3; via?: V3[]; travel: number; spawns: Spawn[]; hold?: number; choice?: Choice; next?: string; title?: string; cut?: boolean }
export interface Box { min: V3; max: V3 }
export type PK = 'gas' | 'drum' | 'glass' | 'pot' | 'pickup';
export type Gun = 'pistol' | 'auto' | 'shotgun' | 'magnum';
export type Item = Gun | 'life';
export interface PropDef { id: number; k: PK; min: V3; max: V3; item?: Item; shot?: number }
export interface Stage { name: string; brief: string; shots: Shot[]; covers: Box[]; props: PropDef[] }

export type St = 'enter' | 'aim' | 'fire' | 'hide' | 'dead' | 'gone' | 'disarmed' | 'leave';
export interface Actor {
  id: number; k: Kind; v: number; x: number; y: number; z: number; face: number; hp: number; max: number;
  st: St; t: number; ring: number; wait: number; shots: number; from: V3; to: V3; how: How; anim: number;
  crouch: number; flinch: number; spot: number; spots?: V3[]; name?: string; armed: boolean; deadT: number; fall: number;
  hostage: boolean; moving: number; cycles: number; fade: number; fired: number; boomed: boolean;
}
export interface Thrown { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dur: number; spin: number; done: boolean }
export interface Fx { k: 'spark' | 'hole' | 'boom' | 'text' | 'glass' | 'pot' | 'gun' | 'smoke'; x: number; y: number; z: number; t: number; life: number; text?: string; col?: string; nx?: number; nz?: number }
export interface Stats { shots: number; hits: number; heads: number; cleans: number; civ: number; hurt: number; kills: number; time: number }

export const GUNS: Record<Gun, { name: string; mag: number; every: number; spread: number; pellets: number; dmg: number }> = {
  pistol: { name: 'Pistol', mag: 6, every: 0.13, spread: 0, pellets: 1, dmg: 1 },
  auto: { name: 'Machine pistol', mag: 40, every: 0.075, spread: 0.006, pellets: 1, dmg: 1 },
  shotgun: { name: 'Shotgun', mag: 10, every: 0.36, spread: 0.035, pellets: 6, dmg: 1 },
  magnum: { name: 'Magnum', mag: 8, every: 0.3, spread: 0, pellets: 1, dmg: 4 },
};
export const RING = [3.4, 2.3, 1.7];
export const LIVES = [8, 5, 4];
export const BOSS_HP = [24, 32, 40];
const HP: Record<Kind, number> = { thug: 1, heavy: 3, sniper: 1, bomber: 1, civ: 1, boss: 32 };
export const POINTS = { kill: 100, head: 150, clean: 400, bomb: 200, civ: -500, boom: 50, glass: 10, item: 100 };

export interface Game {
  si: number; shot: Shot; phase: 'travel' | 'fight' | 'choose' | 'clear' | 'over' | 'done'; t: number; travelT: number;
  cam: V3; look: V3; fromCam: V3; fromLook: V3;
  actors: Actor[]; thrown: Thrown[]; fx: Fx[]; spawned: Set<number>; nextId: number; props: boolean[];
  lives: number; maxLives: number; score: number; gun: Gun; ammo: number; cool: number;
  combo: number; comboT: number; hurtT: number; diff: number; events: string[]; rs: number;
  boss: Actor | null; bossName: string; stats: Stats; chooseT: number; shake: number;
}

function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const angTo = (a: number, b: number, step: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + Math.max(-step, Math.min(step, d)); };
export const stats0 = (): Stats => ({ shots: 0, hits: 0, heads: 0, cleans: 0, civ: 0, hurt: 0, kills: 0, time: 0 });

export function newGame(stage: Stage, diff: number, seed: number, carry?: { score: number; lives: number }): Game {
  const shot = stage.shots[0];
  return {
    si: 0, shot, phase: 'travel', t: 0, travelT: 0, cam: [...shot.cam], look: [...shot.look], fromCam: [...(shot.via?.[0] ?? shot.cam)], fromLook: [...shot.look],
    actors: [], thrown: [], fx: [], spawned: new Set(), nextId: 1, props: stage.props.map(() => true),
    lives: carry ? Math.min(LIVES[diff] + 2, Math.max(carry.lives + 1, LIVES[diff])) : LIVES[diff], maxLives: LIVES[diff] + 2, score: carry?.score ?? 0, gun: 'pistol', ammo: 6, cool: 0,
    combo: 0, comboT: 0, hurtT: 9, diff, events: [], rs: (Math.imul(seed + 7, 2654435761) | 1) >>> 0,
    boss: null, bossName: '', stats: stats0(), chooseT: 0, shake: 0,
  };
}

function goTo(g: Game, stage: Stage, id: string | undefined) {
  const i = id ? stage.shots.findIndex((s) => s.id === id) : g.si + 1;
  if (i < 0 || i >= stage.shots.length) { clear(g); return; }
  g.si = i; g.fromCam = [...g.cam]; g.fromLook = [...g.look]; g.shot = stage.shots[i]; g.phase = 'travel'; g.t = 0; g.travelT = 0; g.spawned = new Set();
  if (g.shot.cut) g.events.push('cut');
}
function clear(g: Game) {
  g.phase = 'clear'; g.t = 0; g.events.push('clear');
  for (const a of g.actors) if (hostile(a)) { a.st = 'leave'; a.t = 0; }
  g.thrown.forEach((b) => (b.done = true));
}

/** where the camera is on the rail: an even run through the via points while the view turns from
 *  where it was, to the way ahead, to the stop's own view (a cut jumps there while the screen is dark) */
export function railPoint(g: Game, k: number): { cam: V3; look: V3 } {
  const s = g.shot;
  if (s.cut) return k < 0.5 ? { cam: [...g.fromCam], look: [...g.fromLook] } : { cam: [...s.cam], look: [...s.look] };
  const pts: V3[] = [g.fromCam, ...(s.via ?? []), s.cam], e = ease(Math.min(1, Math.max(0, k)));
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2])), total = lens.reduce((a, b) => a + b, 0);
  const at = (d: number): V3 => {
    let i = 0;
    while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
    const f = lens[i] ? Math.min(1, d / lens[i]) : 1, a = pts[i], b = pts[i + 1];
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  };
  const cam = at(e * total);
  const yp = (from: V3, to: V3) => { const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2]; return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))]; };
  const mix = (a: number[], b: number[], w: number) => { let d = b[0] - a[0]; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return [a[0] + d * w, lerp(a[1], b[1], w)]; };
  const start = yp(g.fromCam, g.fromLook), end = yp(cam, s.look);
  let dir: number[];
  if (total < 0.5) dir = mix(start, end, e);
  else {
    const ahead = at(Math.min(total, e * total + 7)), gap = Math.hypot(ahead[0] - cam[0], ahead[2] - cam[2]);
    const path = gap > 0.4 ? [yp(cam, ahead)[0], 0] : end;
    dir = mix(mix(start, path, ease(Math.min(1, e * 3.5))), end, ease(Math.max(0, (e - 0.5) / 0.5)));
  }
  const cp = Math.cos(dir[1]);
  return { cam, look: [cam[0] + Math.sin(dir[0]) * cp * 10, cam[1] + Math.sin(dir[1]) * 10, cam[2] + Math.cos(dir[0]) * cp * 10] };
}

function spawn(g: Game, sp: Spawn) {
  const hp = sp.k === 'boss' ? sp.hp ?? BOSS_HP[g.diff] : sp.hp ?? HP[sp.k];
  const from = sp.from ?? sp.at, how: How = sp.how ?? (sp.from ? 'run' : 'pop');
  const a: Actor = {
    id: g.nextId++, k: sp.k, v: sp.v ?? Math.floor(rnd(g) * 1000), x: from[0], y: from[1], z: from[2], face: Math.atan2(g.cam[0] - from[0], g.cam[2] - from[2]), hp, max: hp,
    st: 'enter', t: 0, ring: 0, wait: (sp.wait ?? 1) * RING[g.diff] * (sp.k === 'sniper' ? 1.2 : sp.k === 'boss' ? 0.85 : 1), shots: sp.shots ?? (sp.k === 'boss' ? 999 : sp.k === 'heavy' ? 3 : 2),
    from: [...from], to: [...sp.at], how, anim: rnd(g) * 3, crouch: how === 'pop' ? 1 : 0, flinch: 0, spot: 0, spots: sp.spots, name: sp.name,
    armed: sp.k !== 'civ', deadT: 0, fall: rnd(g) < 0.5 ? -1 : 1, hostage: !!sp.hostage, moving: 0, cycles: 0, fade: 0, fired: 0, boomed: false,
  };
  if (sp.k === 'boss') { g.boss = a; g.bossName = sp.name ?? 'Boss'; g.events.push('boss'); }
  g.actors.push(a);
}

export const hostile = (a: Actor) => a.k !== 'civ' && (a.st === 'enter' || a.st === 'aim' || a.st === 'fire' || a.st === 'hide');
const live = (a: Actor) => a.st !== 'dead' && a.st !== 'gone' && a.st !== 'disarmed';

export function step(g: Game, stage: Stage, dt: number) {
  g.t += dt; g.cool = Math.max(0, g.cool - dt); g.hurtT += dt; g.shake = Math.max(0, g.shake - dt * 3);
  if (g.phase !== 'over' && g.phase !== 'done' && g.phase !== 'clear') g.stats.time += dt;
  if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
  for (const f of g.fx) f.t += dt;
  g.fx = g.fx.filter((f) => f.t < f.life);
  if (g.phase === 'over' || g.phase === 'done') return;
  for (const a of g.actors) act(g, a, dt);
  g.actors = g.actors.filter((a) => !(a.st === 'gone' || (a.st === 'dead' && a.deadT > 3.2)));
  if (g.phase === 'clear') { if (g.t > 3.2) { g.phase = 'done'; g.events.push('done'); } return; }
  const s = g.shot;
  if (g.phase === 'travel') {
    g.travelT += dt;
    const k = s.travel > 0 ? g.travelT / s.travel : 1, p = railPoint(g, k);
    g.cam = p.cam; g.look = p.look;
    if (k >= 1) { g.phase = s.choice ? 'choose' : 'fight'; g.t = 0; g.chooseT = 0; if (s.title) g.events.push('title:' + s.title); }
  }
  if (g.phase === 'choose') {
    g.chooseT += dt;
    if (g.chooseT > 12) choose(g, stage, true);
    return;
  }
  // the gangsters of this stop arrive on time (some while the camera is still moving)
  const tNow = g.phase === 'fight' ? g.t : g.travelT - s.travel;
  s.spawns.forEach((sp, i) => { if (!g.spawned.has(i) && tNow >= sp.t) { g.spawned.add(i); spawn(g, sp); } });
  // bombs in the air come at the camera
  for (const b of g.thrown) {
    if (b.done) continue;
    b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy -= 9.8 * dt;
    if (b.t >= b.dur) { b.done = true; g.fx.push({ k: 'boom', x: b.x, y: b.y, z: b.z, t: 0, life: 0.7 }); g.events.push('boom'); hurt(g, 'bomb'); }
  }
  g.thrown = g.thrown.filter((b) => !b.done);
  if (g.phase !== 'fight') return;
  if (g.boss && g.boss.st === 'dead') { clear(g); return; }
  const all = s.spawns.length === g.spawned.size;
  if (all && !g.boss && !g.actors.some(hostile) && !g.thrown.length && g.t > (s.spawns.length ? 0.5 : 0)) { goTo(g, stage, s.next); return; }
  if (s.hold && g.t > s.hold && !g.boss) {
    // they've had their chance: the rest slip away and the chase goes on
    for (const a of g.actors) if (hostile(a)) { a.st = 'leave'; a.t = 0; }
    for (let i = 0; i < s.spawns.length; i++) g.spawned.add(i);
    goTo(g, stage, s.next);
  }
}

/** where a figure stands when out of cover after stepping or popping, and so on */
function act(g: Game, a: Actor, dt: number) {
  a.t += dt; a.anim += dt; a.flinch = Math.max(0, a.flinch - dt * 4); a.moving = 0;
  const toCam = Math.atan2(g.cam[0] - a.x, g.cam[2] - a.z);
  const cover = a.how === 'pop' || a.how === 'step';
  switch (a.st) {
    case 'enter': {
      const dist = Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2]);
      const speed = a.how === 'walk' ? 1.4 : a.how === 'step' ? 2.4 : a.k === 'heavy' || a.k === 'boss' ? 3.4 : 4.4;
      const dur = a.how === 'run' || a.how === 'walk' || a.how === 'step' ? Math.max(0.3, dist / speed) : a.how === 'drop' ? 0.7 : a.how === 'stand' ? 0.05 : 0.42;
      const k = Math.min(1, a.t / dur);
      if (a.how === 'run' || a.how === 'walk' || a.how === 'step') {
        const e = a.how === 'step' ? ease(k) : k;
        a.x = lerp(a.from[0], a.to[0], e); a.z = lerp(a.from[2], a.to[2], e); a.y = lerp(a.from[1], a.to[1], e);
        if (k < 1) a.moving = speed;
        a.face = a.how !== 'step' && dist > 0.5 && k < 0.92 ? angTo(a.face, Math.atan2(a.to[0] - a.from[0], a.to[2] - a.from[2]), dt * 12) : angTo(a.face, toCam, dt * 10);
      } else if (a.how === 'drop') {
        a.x = lerp(a.from[0], a.to[0], k); a.z = lerp(a.from[2], a.to[2], k); a.y = lerp(a.from[1], a.to[1], k * k) + Math.sin(Math.PI * k) * 0.5; a.face = angTo(a.face, toCam, dt * 10);
      } else { a.x = a.to[0]; a.y = a.to[1]; a.z = a.to[2]; a.face = toCam; if (a.how === 'pop') a.crouch = 1 - ease(k); }
      if (k >= 1) {
        a.crouch = 0; a.t = 0;
        if (a.k === 'civ') a.st = a.hostage || !(a.how === 'run' || a.how === 'walk') ? 'hide' : 'leave';
        else { a.st = 'aim'; a.ring = 0; }
      }
      break;
    }
    case 'aim': {
      a.face = angTo(a.face, toCam, dt * 10);
      if (a.how === 'pop') a.crouch = Math.max(0, a.crouch - dt * 5);
      if (a.how === 'step') stepOut(a, dt);
      a.ring = Math.max(0, a.t) / a.wait;
      const throws = a.k === 'bomber' || (a.k === 'boss' && a.cycles % 3 === 2);
      if (throws && a.t > a.wait * 0.55) { lob(g, a); a.cycles++; a.st = a.k === 'boss' || a.shots > 1 ? 'hide' : 'leave'; a.shots--; a.t = 0; a.ring = 0; break; }
      if (a.ring >= 1) { a.st = 'fire'; a.t = 0; a.fired++; g.events.push('enemyfire'); hurt(g, 'shot'); }
      break;
    }
    case 'fire': if (a.t > 0.28) { a.shots--; a.cycles++; a.ring = 0; a.st = a.shots > 0 ? 'hide' : 'leave'; a.t = 0; } break;
    case 'hide': {
      if (a.k === 'civ') {
        a.face = angTo(a.face, toCam, dt * 6);
        if (a.hostage) { if (!g.actors.some((b) => b !== a && hostile(b) && Math.hypot(b.x - a.x, b.z - a.z) < 1.4)) { a.st = 'leave'; a.t = 0; } }
        else if (a.t > 2.4) { a.st = 'leave'; a.t = 0; }
        break;
      }
      if (a.k === 'boss' && a.spots?.length) {
        if (a.t <= dt * 1.01) { a.spot = (a.spot + 1) % a.spots.length; a.from = [a.x, a.y, a.z]; a.to = [...a.spots[a.spot]]; }
        const d = Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2]), dur = Math.max(0.6, d / 4), k = Math.min(1, a.t / dur);
        a.x = lerp(a.from[0], a.to[0], ease(k)); a.z = lerp(a.from[2], a.to[2], ease(k)); a.y = lerp(a.from[1], a.to[1], ease(k));
        a.crouch = Math.sin(Math.PI * k) * 0.6; if (k < 1) a.moving = 4;
        a.face = k < 0.9 && d > 0.5 ? angTo(a.face, Math.atan2(a.to[0] - a.from[0], a.to[2] - a.from[2]), dt * 12) : angTo(a.face, toCam, dt * 10);
        if (k >= 1 && a.t > dur + 0.35) { a.st = 'aim'; a.t = 0; a.crouch = 0; a.ring = 0; }
        break;
      }
      if (a.how === 'pop') a.crouch = Math.min(1, a.crouch + dt * 5);
      if (a.how === 'step') stepIn(a, dt);
      a.face = angTo(a.face, toCam, dt * 10);
      if (a.t > (cover ? 1.15 : 0.55)) { a.st = 'aim'; a.t = cover ? 0 : 0.25 * a.wait; a.ring = 0; }
      break;
    }
    case 'leave': {
      if (a.how === 'pop' && a.k !== 'civ') a.crouch = Math.min(1, a.crouch + dt * 4);
      else if (a.how === 'step' && a.k !== 'civ') stepIn(a, dt);
      else {
        a.fade = Math.min(1, a.t / 0.8);
        if (a.k === 'civ') { a.moving = 3.5; a.face = angTo(a.face, toCam + Math.PI * (a.fall > 0 ? 0.6 : -0.6), dt * 8); a.x += Math.sin(a.face) * dt * 3.5; a.z += Math.cos(a.face) * dt * 3.5; }
      }
      if (a.t > 0.8) a.st = 'gone';
      break;
    }
    case 'dead': a.deadT += dt; break;
    case 'disarmed': a.deadT += dt; a.face = angTo(a.face, toCam, dt * 6); a.fade = Math.max(0, (a.deadT - 1.3) / 0.6); if (a.deadT > 1.9) a.st = 'gone'; break;
    case 'gone': break;
  }
}
function stepOut(a: Actor, dt: number) { moveToward(a, a.to, dt * 3.2); }
function stepIn(a: Actor, dt: number) { moveToward(a, a.from, dt * 3.2); }
function moveToward(a: Actor, p: V3, d: number) { const dx = p[0] - a.x, dz = p[2] - a.z, l = Math.hypot(dx, dz); if (l < 1e-4) return; const k = Math.min(1, d / l); a.x += dx * k; a.z += dz * k; a.moving = 2.4; }

/** a bomb lobbed at the camera: it takes a little over a second to arrive and can be shot down */
function lob(g: Game, a: Actor) {
  const sx = a.x + Math.sin(a.face) * 0.3, sy = a.y + 1.8, sz = a.z + Math.cos(a.face) * 0.3;
  const tx = g.cam[0], ty = g.cam[1] - 0.25, tz = g.cam[2], d = Math.hypot(tx - sx, tz - sz), dur = Math.min(1.9, Math.max(1.1, d / 9));
  g.thrown.push({ id: g.nextId++, x: sx, y: sy, z: sz, vx: (tx - sx) / dur, vy: (ty - sy) / dur + 4.9 * dur, vz: (tz - sz) / dur, t: 0, dur, spin: rnd(g) * 6, done: false });
  g.events.push('throw');
}

function hurt(g: Game, why: string) {
  if (g.phase === 'over' || g.phase === 'clear' || g.phase === 'done') return;
  if (g.hurtT < 0.4) return;
  g.lives--; g.hurtT = 0; g.combo = 0; g.stats.hurt++; g.shake = 1;
  if (g.gun !== 'pistol') { g.gun = 'pistol'; g.ammo = 6; g.events.push('gunout'); }
  g.events.push('hurt:' + why);
  if (g.lives <= 0) { g.lives = 0; g.phase = 'over'; g.t = 0; g.events.push('over'); }
}

export interface Ray { o: V3; d: V3 }
/** where a ray first meets a box, or Infinity */
export function rayBox(r: Ray, min: V3, max: V3) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(r.d[i]) < 1e-9) { if (r.o[i] < min[i] || r.o[i] > max[i]) return Infinity; continue; }
    let a = (min[i] - r.o[i]) / r.d[i], b = (max[i] - r.o[i]) / r.d[i];
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  return t0;
}
export function raySphere(r: Ray, c: V3, rad: number) {
  const ox = r.o[0] - c[0], oy = r.o[1] - c[1], oz = r.o[2] - c[2];
  const b = ox * r.d[0] + oy * r.d[1] + oz * r.d[2], cc = ox * ox + oy * oy + oz * oz - rad * rad, h = b * b - cc;
  if (h < 0) return Infinity;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : cc < 0 ? 0 : Infinity;
}
export const SIZE: Record<Kind, number> = { thug: 1, heavy: 1.12, sniper: 1, bomber: 1, civ: 0.97, boss: 1.14 };
/** the parts of a figure the bullets test: head, three body spheres, and the hand with the gun */
export function hitParts(a: Actor): { part: 'head' | 'body' | 'gun'; c: V3; r: number }[] {
  const s = SIZE[a.k], h = a.y + (1 - a.crouch * 0.62) * s, sx = Math.cos(a.face), sz = -Math.sin(a.face), fx = Math.sin(a.face), fz = Math.cos(a.face);
  const parts: { part: 'head' | 'body' | 'gun'; c: V3; r: number }[] = [
    { part: 'head', c: [a.x, h + 0.62 * s, a.z], r: 0.14 * s },
    { part: 'body', c: [a.x, h + 0.26 * s, a.z], r: 0.29 * s },
    { part: 'body', c: [a.x, h - 0.2 * s, a.z], r: 0.25 * s },
    { part: 'body', c: [a.x, h - 0.66 * s, a.z], r: 0.21 * s },
  ];
  if (a.armed && a.st !== 'enter' && a.moving === 0) parts.push({ part: 'gun', c: [a.x + sx * 0.12 + fx * 0.52 * s, h + 0.36 * s, a.z + sz * 0.12 + fz * 0.52 * s], r: 0.12 });
  return parts;
}
/** the figure's middle, for explosions and for aiming at */
export const chest = (a: Actor): V3 => { const s = SIZE[a.k]; return [a.x, a.y + (1 - a.crouch * 0.62) * s + 0.26 * s, a.z]; };
export const headOf = (a: Actor): V3 => { const s = SIZE[a.k]; return [a.x, a.y + (1 - a.crouch * 0.62) * s + 0.62 * s, a.z]; };
const shootable = (a: Actor) => live(a) && !((a.st === 'hide' || a.st === 'leave') && a.crouch > 0.8) && !(a.st === 'enter' && a.crouch > 0.85) && a.fade < 0.9;
const activeProp = (g: Game, p: PropDef) => p.k !== 'pickup' || (p.shot === g.si && (g.phase === 'fight' || (g.phase === 'travel' && g.travelT > g.shot.travel - 0.6)));

type Hit = { t: number; kind: 'actor' | 'bomb' | 'prop' | 'sign' | 'cover' | 'none'; a?: Actor; part?: 'head' | 'body' | 'gun'; b?: Thrown; p?: number; side?: number };
/** what a ray meets first */
export function probe(g: Game, stage: Stage, ray: Ray): Hit {
  let best: Hit = { t: Infinity, kind: 'none' };
  for (const a of g.actors) {
    if (!shootable(a)) continue;
    for (const p of hitParts(a)) { const t = raySphere(ray, p.c, p.r); if (t < best.t) best = { t, kind: 'actor', a, part: p.part }; }
  }
  for (const b of g.thrown) { if (b.done) continue; const t = raySphere(ray, [b.x, b.y, b.z], 0.32); if (t < best.t) best = { t, kind: 'bomb', b }; }
  stage.props.forEach((p, i) => { if (!g.props[i] || !activeProp(g, p)) return; const t = rayBox(ray, p.min, p.max); if (t < best.t) best = { t, kind: 'prop', p: i }; });
  if (g.phase === 'choose' && g.shot.choice) g.shot.choice.at.forEach((c, i) => { const t = raySphere(ray, c, 0.95); if (t < best.t) best = { t, kind: 'sign', side: i }; });
  for (const c of stage.covers) { const t = rayBox(ray, c.min, c.max); if (t < best.t) best = { t, kind: 'cover' }; }
  return best;
}

/** one bullet along a ray: the first thing it meets takes it */
export function fire(g: Game, stage: Stage, ray: Ray, dmg = 1): Hit & { at?: V3 } {
  const h = probe(g, stage, ray);
  if (h.kind === 'none') return h;
  const at: V3 = [ray.o[0] + ray.d[0] * h.t, ray.o[1] + ray.d[1] * h.t, ray.o[2] + ray.d[2] * h.t];
  if (h.kind === 'cover') { g.fx.push({ k: 'spark', x: at[0], y: at[1], z: at[2], t: 0, life: 0.3 }, { k: 'hole', x: at[0] - ray.d[0] * 0.02, y: at[1] - ray.d[1] * 0.02, z: at[2] - ray.d[2] * 0.02, t: 0, life: 4, nx: -ray.d[0], nz: -ray.d[2] }); g.events.push('ric'); return { ...h, at }; }
  if (h.kind === 'sign') { choose(g, stage, h.side === 0); return { ...h, at }; }
  if (h.kind === 'bomb') {
    const b = h.b!; b.done = true; g.score += POINTS.bomb * Math.max(1, g.combo); g.events.push('bombshot'); g.stats.hits++;
    g.fx.push({ k: 'boom', x: b.x, y: b.y, z: b.z, t: 0, life: 0.6 }, { k: 'text', x: b.x, y: b.y + 0.4, z: b.z, t: 0, life: 1, text: `+${POINTS.bomb}` });
    return { ...h, at };
  }
  if (h.kind === 'prop') { hitProp(g, stage, h.p!, at); return { ...h, at }; }
  const a = h.a!;
  g.stats.hits++;
  if (a.k === 'civ') {
    a.st = 'dead'; a.deadT = 0; g.stats.civ++; g.score = Math.max(0, g.score + POINTS.civ); g.events.push('civ');
    g.fx.push({ k: 'text', x: a.x, y: a.y + 2.1, z: a.z, t: 0, life: 1.4, text: a.hostage ? 'Hostage hit!' : 'Bystander!', col: '#f85149' });
    hurt(g, 'civ');
    return { ...h, at };
  }
  // a shot to the gun hand disarms him, unless he's one of the big ones
  if (h.part === 'gun' && a.k !== 'boss' && a.k !== 'heavy') {
    a.st = 'disarmed'; a.armed = false; a.deadT = 0; a.ring = 0; g.stats.cleans++; combo(g);
    const pts = POINTS.clean * g.combo; g.score += pts;
    g.fx.push({ k: 'text', x: a.x, y: a.y + 2.15, z: a.z, t: 0, life: 1.3, text: `Clean shot! +${pts}`, col: '#58d6ff' }, { k: 'gun', x: at[0], y: at[1], z: at[2], t: 0, life: 1.1, nx: Math.sin(a.face) * -1.5, nz: Math.cos(a.face) * -1.5 });
    g.events.push('clean');
    return { ...h, at };
  }
  const head = h.part === 'head';
  a.hp -= head ? (a.k === 'boss' ? Math.max(3, dmg) : 99) : dmg;
  a.flinch = 1;
  if (a.hp <= 0) kill(g, a, head ? 'head' : 'body');
  else {
    g.events.push('hit');
    // a hit spoils his aim
    if (a.st === 'aim') a.t = Math.max(-0.2, a.t - (a.k === 'boss' ? 0.08 : 0.35) * a.wait);
  }
  return { ...h, at };
}
function kill(g: Game, a: Actor, how: 'head' | 'body' | 'boom') {
  a.st = 'dead'; a.deadT = 0; a.hp = 0; a.ring = 0; a.boomed = how === 'boom'; combo(g); g.stats.kills++;
  const head = how === 'head', mult = a.k === 'heavy' ? 2 : a.k === 'boss' ? 30 : a.k === 'sniper' ? 1.5 : 1;
  const pts = Math.round((POINTS.kill + (head ? POINTS.head : 0)) * g.combo * mult);
  g.score += pts; if (head) g.stats.heads++;
  g.fx.push({ k: 'text', x: a.x, y: a.y + 2.15, z: a.z, t: 0, life: 1, text: `${head ? 'Head shot! ' : how === 'boom' ? 'Boom! ' : ''}+${pts}`, col: head ? '#ffd166' : undefined });
  g.events.push(a.k === 'boss' ? 'bossdown' : head ? 'head' : 'kill');
}
function hitProp(g: Game, stage: Stage, i: number, at: V3) {
  const p = stage.props[i];
  g.props[i] = false;
  const c: V3 = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
  if (p.k === 'gas' || p.k === 'drum') { g.score += POINTS.boom; boom(g, stage, c); return; }
  if (p.k === 'glass') { g.score += POINTS.glass; g.events.push('glass'); g.fx.push({ k: 'glass', x: at[0], y: at[1], z: at[2], t: 0, life: 1.2 }); return; }
  if (p.k === 'pot') { g.score += POINTS.glass; g.events.push('pot'); g.fx.push({ k: 'pot', x: c[0], y: c[1], z: c[2], t: 0, life: 1 }); return; }
  if (p.k === 'pickup') {
    g.score += POINTS.item;
    if (p.item === 'life') { g.lives = Math.min(g.maxLives, g.lives + 1); g.events.push('life'); g.fx.push({ k: 'text', x: c[0], y: c[1] + 0.5, z: c[2], t: 0, life: 1.3, text: 'Extra life!', col: '#3fb950' }); }
    else if (p.item) { pickGun(g, p.item); g.fx.push({ k: 'text', x: c[0], y: c[1] + 0.5, z: c[2], t: 0, life: 1.3, text: GUNS[p.item].name + '!', col: '#ffd166' }); }
  }
}
/** a gas cylinder or drum goes up: everyone near it goes down, and other cylinders near it go too */
function boom(g: Game, stage: Stage, c: V3, r = 3.4) {
  g.events.push('boom'); g.shake = Math.max(g.shake, 0.6);
  g.fx.push({ k: 'boom', x: c[0], y: c[1], z: c[2], t: 0, life: 0.9 }, { k: 'smoke', x: c[0], y: c[1] + 0.5, z: c[2], t: 0, life: 2.4 });
  for (const a of g.actors) {
    if (!live(a)) continue;
    const m = chest(a);
    if (Math.hypot(m[0] - c[0], (m[1] - c[1]) * 0.6, m[2] - c[2]) > r) continue;
    if (a.k === 'civ') { a.st = 'dead'; a.deadT = 0; a.boomed = true; g.stats.civ++; g.score = Math.max(0, g.score + POINTS.civ); g.events.push('civ'); hurt(g, 'civ'); continue; }
    if (a.k === 'boss') { a.hp -= 8; a.flinch = 1; if (a.hp <= 0) kill(g, a, 'boom'); continue; }
    kill(g, a, 'boom');
  }
  for (const b of g.thrown) if (!b.done && Math.hypot(b.x - c[0], b.y - c[1], b.z - c[2]) < r) { b.done = true; g.fx.push({ k: 'boom', x: b.x, y: b.y, z: b.z, t: 0, life: 0.5 }); }
  stage.props.forEach((p, i) => {
    if (!g.props[i] || (p.k !== 'gas' && p.k !== 'drum')) return;
    const q: V3 = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
    if (Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < r) { g.props[i] = false; boom(g, stage, q, r); }
  });
}
function combo(g: Game) { g.combo = g.comboT > 0 ? Math.min(5, g.combo + 1) : 1; g.comboT = 1.6; }

/** pull the trigger: a round leaves the gun (with all its pellets) if there is one and the gun is ready */
export function trigger(g: Game, stage: Stage, rays: Ray[]) {
  if (g.phase === 'over' || g.phase === 'done' || g.phase === 'clear' || g.cool > 0) return null;
  if (g.ammo <= 0) { g.events.push('empty'); g.cool = 0.12; return null; }
  g.ammo--; g.cool = GUNS[g.gun].every; g.stats.shots++;
  const hits0 = g.stats.hits;
  g.events.push('bang:' + g.gun);
  const res = rays.map((r) => fire(g, stage, r, GUNS[g.gun].dmg));
  if (g.stats.hits > hits0 + 1) g.stats.hits = hits0 + 1; // a shotgun blast counts once
  if (g.ammo <= 0 && g.gun !== 'pistol') { g.gun = 'pistol'; g.ammo = 6; g.events.push('gunout'); }
  return res;
}
export function reload(g: Game) {
  if (g.phase === 'over' || g.phase === 'done' || g.gun !== 'pistol' || g.ammo >= GUNS.pistol.mag) return false;
  g.ammo = GUNS.pistol.mag; g.cool = Math.max(g.cool, 0.12); g.events.push('reload');
  return true;
}
export function pickGun(g: Game, gun: Gun) { g.gun = gun; g.ammo = GUNS[gun].mag; g.events.push('gun:' + gun); }
export function choose(g: Game, stage: Stage, left: boolean) { const c = g.shot.choice; if (g.phase !== 'choose' || !c) return; g.events.push('choose'); goTo(g, stage, left ? c.left : c.right); }
/** go straight to a stop, as if the camera had just arrived (for the menu's previews and for tests) */
export function jump(g: Game, stage: Stage, i: number) {
  const s = stage.shots[i]; g.si = i; g.shot = s; g.cam = [...s.cam]; g.look = [...s.look]; g.fromCam = [...s.cam]; g.fromLook = [...s.look];
  g.phase = s.choice ? 'choose' : 'fight'; g.t = 0; g.travelT = s.travel; g.spawned = new Set(); g.actors = []; g.thrown = []; g.boss = null;
}
export const accuracy = (s: Stats) => (s.shots ? Math.round((Math.min(s.hits, s.shots) / s.shots) * 100) : 0);
/** the stage-clear bonus: accuracy, clean shots and lives in hand */
export function bonus(s: Stats, lives: number) { return { acc: accuracy(s) * 50, clean: s.cleans * 200, lives: lives * 1000, civ: s.civ === 0 ? 3000 : 0 }; }
