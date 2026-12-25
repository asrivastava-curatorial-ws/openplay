/** Jugaad Jets — the rules and physics, with no drawing in it. Scrap robots fly on steam jets, fire
 *  home-made launchers, tape things onto them, throw firecrackers and swing cricket bats. One Game
 *  object holds everything; step() moves it on by a sixtieth of a second and leaves behind a list of
 *  events for the screen, the speakers and — over WiFi — the other players. */
import { rng } from '../../core/rng';
import { CREATURES, GADGETS, GK, LAUNCHERS, LK, ROBOTS, RULES, TK, type CreatureK, type GadgetK, type Item, type Launcher, type LauncherK, type Rules, type TapeK } from './data';
import { cast, clear, dist, normal, type Pt } from './field';
import { worldOf, type MoverDef, type TrainDef, type World } from './maps';

export const TICK = 1 / 60;
export const GRAV = 820;
const RUN = 246, AIR = 318, HOP = 235, THRUST = 1800, CLIMB = 408, FALL = 660, DIVE = 900, DASH = 830;
/** a robot is two balls: one for the legs, one for the head. FEET is where it stands. */
export const FEET = 26;
const BALL = 12, LEG = 14, HEAD = -13;
export const REACH = 60;

export interface Input { mx: number; up: boolean; down: boolean; aim: number; fire: boolean; bat: boolean; toss: boolean; reload: boolean; swap: boolean; pick: boolean; dash: boolean }
export const REST: Input = { mx: 0, up: false, down: false, aim: 0, fire: false, bat: false, toss: false, reload: false, swap: false, pick: false, dash: false };

export interface Held { k: LauncherK; ammo: number; spare: number; tape: TapeK | null }

export interface Robot {
  id: number; name: string;
  /** 0 a person, 1–3 a computer player of that strength, −1 a practice dummy */
  ai: number;
  look: number; paint: number; team: number;
  x: number; y: number; vx: number; vy: number;
  aim: number; face: 1 | -1;
  ground: boolean; plank: number; drop: number;
  steam: number; wait: number; jet: boolean; dash: number; dashCd: number; ddx: number; ddy: number;
  wet: boolean; walk: number;
  hp: number; calm: number; shield: number; boost: number; slow: number; clog: number; burn: number; burnBy: number; safe: number;
  /** seconds until the robot is back in one piece (0: playing) */
  dead: number;
  slots: [Held | null, Held | null]; cur: 0 | 1;
  cool: number; reload: number; burst: number; burstT: number; spin: number; swapT: number;
  gad: Record<GadgetK, number>; last: GadgetK; tossCd: number;
  /** a throw asked for a moment too early is kept this long */
  tossQ: number;
  batT: number; batCd: number; batHit: number[];
  score: number; kos: number; outs: number; assists: number; streak: number; best: number; six: number; bombs: number; air: number; dealt: number; loot: number; fired: number; hits: number;
  lastBy: number; lastT: number; marks: { by: number; dmg: number }[]; koT: number; multi: number;
  inp: Input; prev: number;
  /** a crate within reach that needs a button press */
  near: number;
  /** a person who left a WiFi match, or a seat waiting for one */
  gone?: boolean;
  /** notes of the computer player */
  mind?: any;
}

export interface Shot {
  id: number; l: LauncherK | 'bolt'; tape: TapeK | null;
  x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; dmg: number; grav: number;
  by: number; team: number; bounce: number; hit: number[]; batted: boolean;
}
export interface Bomb { id: number; k: GadgetK; x: number; y: number; vx: number; vy: number; t: number; by: number; team: number; rot: number; stuck: boolean; nx: number; ny: number; lit: number; batted: boolean; hp: number }
export interface Cloud { id: number; x: number; y: number; r: number; t: number }
export interface Crate { id: number; x: number; y: number; vx: number; vy: number; item: Item; spot: number; life: number; rest: boolean; chute: boolean }
export interface Beast { id: number; k: CreatureK; x: number; y: number; vx: number; vy: number; hp: number; max: number; t: number; cool: number; face: 1 | -1; hurt: number; path: Pt[]; pathT: number; stuck: number }
export interface Wave { x: number; y: number; r: number; max: number; push: number; hit: number[] }
export interface Kite { x: number; y: number; vx: number; vy: number; by: number; idle: number }

export type Ev =
  | { k: 'fire'; id: number; x: number; y: number; a: number; l: LauncherK; tape: TapeK | null }
  | { k: 'shot'; s: Shot } | { k: 'gone'; id: number; x: number; y: number }
  | { k: 'arc'; id: number; pts: number[] }
  | { k: 'hit'; x: number; y: number; nx: number; ny: number; what: 'wall' | 'metal' | 'water' | 'ping'; l: string }
  | { k: 'hurt'; id: number; by: number; dmg: number; x: number; y: number; head: boolean }
  | { k: 'ko'; id: number; by: number; how: string; x: number; y: number; vx: number; vy: number }
  | { k: 'medal'; id: number; m: string }
  | { k: 'boom'; x: number; y: number; r: number; what: string }
  | { k: 'bounce'; x: number; y: number; what: string }
  | { k: 'bat'; id: number; a: number } | { k: 'six'; id: number; x: number; y: number } | { k: 'whack'; x: number; y: number }
  | { k: 'toss'; id: number; g: GadgetK } | { k: 'dash'; id: number; x: number; y: number; a: number } | { k: 'land'; id: number; v: number } | { k: 'splash'; x: number; y: number; v: number }
  | { k: 'reload'; id: number } | { k: 'empty'; id: number } | { k: 'swap'; id: number }
  | { k: 'pick'; id: number; item: Item; x: number; y: number } | { k: 'crate'; x: number; y: number; sky: boolean }
  | { k: 'spawn'; id: number; x: number; y: number }
  | { k: 'gong'; x: number; y: number } | { k: 'bell' } | { k: 'train' }
  | { k: 'kite'; what: 'grab' | 'drop' | 'home'; id: number } | { k: 'fountain'; x: number; y: number; nx: number; ny: number }
  | { k: 'wave'; n: number; what: 'start' | 'clear' } | { k: 'beast'; b: CreatureK; x: number; y: number; what: 'in' | 'out' | 'hurt' }
  | { k: 'lesson'; n: number } | { k: 'over' } | { k: 'go' };

export interface Medal { name: string; text: string }
export const MEDALS: Record<string, Medal> = {
  first: { name: 'Bohni!', text: 'first knockout of the match' }, double: { name: 'Double Dhamaka!', text: 'two knockouts in a row' }, triple: { name: 'Hat-trick!', text: 'three knockouts in a row' }, mega: { name: 'Dhoom Machana!', text: 'four or more in a row' },
  streak3: { name: 'Josh!', text: 'three without going down' }, streak5: { name: 'Bawaal!', text: 'five without going down' }, streak8: { name: 'Ustad!', text: 'eight without going down' },
  six: { name: 'SIXER!', text: 'batted it back for a knockout' }, long: { name: 'Door ki Nazar', text: 'a knockout from far, far away' }, revenge: { name: 'Hisaab Barabar', text: 'got your own back' }, stop: { name: 'Bas Kar!', text: 'ended a rival’s streak' }, train: { name: 'Chhuk-Chhuk!', text: 'let the express do the work' }, kite: { name: 'Patang Lutera', text: 'knocked out the kite holder' },
};

/** the practice steps of the Workshop */
export interface Lesson { n: number; t: number; a: number; mark: Pt | null }

export interface Game {
  w: World; rules: Rules; t: number; tick: number; f: () => number; ids: number;
  crew: Robot[]; shots: Shot[]; bombs: Bomb[]; clouds: Cloud[]; crates: Crate[]; beasts: Beast[]; waves: Wave[];
  /** when each crate spot fills again */
  refill: number[]; sky: number;
  kite: Kite | null; gongT: number;
  phase: 'ready' | 'play' | 'over'; phaseT: number;
  team: [number, number];
  /** Night Siege: wave number, creatures still to come, the pause between waves, shared spare lives */
  wave: number; queue: CreatureK[]; queueT: number; rest: number; spares: number; points: number;
  first: boolean;
  /** highest id before this step, to tell crates put down during it */
  seen: number;
  lesson: Lesson | null;
  win: number[]; ev: Ev[];
  /** a WiFi guest's copy: it shows things but decides nothing */
  mirror?: boolean;
}

// ------------------------------------------------------------------ starting a match
export interface Seat { name: string; ai: number; look: number; paint: number; team?: number }

const held = (k: LauncherK, tape: TapeK | null = null): Held => ({ k, ammo: magOf(k, tape), spare: LAUNCHERS[k].spare, tape });
export const magOf = (k: LauncherK, tape: TapeK | null) => Math.round(LAUNCHERS[k].mag * (tape === 'hopper' ? 1.75 : 1));
export const maxHp = (r: Robot) => 100 * (ROBOTS[r.look].trait.hp ?? 1);
export const maxSteam = (g: { rules: Rules }, r: Robot) => 100 * (ROBOTS[r.look].trait.tank ?? 1) * (g.rules.steam || 1);
export const gadMax = (r: Robot, k: GadgetK) => GADGETS[k].max + (ROBOTS[r.look].trait.gadgets ?? 0);

export function newRobot(id: number, s: Seat): Robot {
  return {
    id, name: s.name, ai: s.ai, look: s.look, paint: s.paint, team: s.team ?? -1,
    x: 0, y: 0, vx: 0, vy: 0, aim: 0, face: 1, ground: false, plank: -1, drop: 0, steam: 100, wait: 0, jet: false, dash: 0, dashCd: 0, ddx: 0, ddy: 0, wet: false, walk: 0,
    hp: 100, calm: 9, shield: 0, boost: 0, slow: 0, clog: 0, burn: 0, burnBy: -1, safe: 0, dead: 0,
    slots: [held('goti'), null], cur: 0, cool: 0, reload: 0, burst: 0, burstT: 0, spin: 0, swapT: 0,
    gad: { sutli: 2, anaar: 0, dhuan: 0 }, last: 'sutli', tossCd: 0, tossQ: 0, batT: 0, batCd: 0, batHit: [],
    score: 0, kos: 0, outs: 0, assists: 0, streak: 0, best: 0, six: 0, bombs: 0, air: 0, dealt: 0, loot: 0, fired: 0, hits: 0,
    lastBy: -1, lastT: 9, marks: [], koT: 9, multi: 0, inp: { ...REST }, prev: 0, near: -1,
  };
}

export function newGame(rules: Partial<Rules>, seats: Seat[], seed = 1): Game {
  const ru: Rules = { ...RULES, ...rules }, w = worldOf(ru.map), R = rng({ seed });
  if (ru.mode === 'siege') ru.teams = false;
  const g: Game = {
    w, rules: ru, t: 0, tick: 0, f: R.f, ids: 0, crew: [], shots: [], bombs: [], clouds: [], crates: [], beasts: [], waves: [], refill: w.def.spots.map((s, i) => (s[2] === 2 ? 6 + i * 0.4 : R.f() * 3)), sky: 24,
    kite: ru.mode === 'patang' ? { x: w.def.kite[0], y: w.def.kite[1], vx: 0, vy: 0, by: -1, idle: 0 } : null, gongT: 0,
    phase: 'ready', phaseT: ru.mode === 'workshop' ? 0.6 : 2.6, team: [0, 0], wave: 0, queue: [], queueT: 0, rest: 5, spares: 0, points: 0, first: true, seen: 0, lesson: ru.mode === 'workshop' ? { n: 0, t: 0, a: 0, mark: null } : null, win: [], ev: [],
  };
  seats.forEach((s, i) => addRobot(g, { ...s, team: ru.mode === 'siege' ? 0 : ru.teams ? s.team ?? i % 2 : -1 }));
  if (ru.mode === 'siege') g.spares = 2 + seats.length;
  g.ev.length = 0;
  return g;
}
export function addRobot(g: Game, s: Seat): Robot {
  const r = newRobot(g.crew.length, s);
  g.crew.push(r);
  revive(g, r);
  return r;
}

/** put a robot back together at the safest place */
export function revive(g: Game, r: Robot) {
  const { def } = g.w, foes = g.crew.filter((o) => o !== r && o.dead <= 0 && !o.gone && (r.team < 0 || o.team !== r.team || g.rules.mode === 'siege'));
  const early = g.t < 1 && g.rules.teams;
  let best = def.spawns[0], bs = -Infinity;
  for (const p of def.spawns) {
    if (early && r.team >= 0 && (p[0] < def.w / 2) !== (r.team === 0)) continue;
    let near = 1600;
    if (g.rules.mode === 'siege') { near = 0; for (const b of g.beasts) near = Math.max(near, 900 - Math.hypot(b.x - p[0], b.y - p[1])); near = -near; for (const o of foes) near -= Math.hypot(o.x - p[0], o.y - p[1]) * 0.25; }
    else for (const o of foes) near = Math.min(near, Math.hypot(o.x - p[0], o.y - p[1]) * (clear(g.w.f, p[0], p[1], o.x, o.y) ? 0.7 : 1.1));
    const s = near + g.f() * 260 - (g.bombs.some((b) => Math.hypot(b.x - p[0], b.y - p[1]) < 150) ? 600 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  Object.assign(r, { x: best[0], y: best[1], vx: 0, vy: 0, ground: false, plank: -1, drop: 0, steam: maxSteam(g, r), wait: 0, jet: false, dash: 0, dashCd: 0, wet: false, hp: maxHp(r), calm: 9, shield: 0, boost: 0, slow: 0, clog: 0, burn: 0, safe: g.t < 1 ? 0.5 : 2.2, dead: 0, cur: 0, cool: 0, reload: 0, burst: 0, spin: 0, swapT: 0, batT: 0, batCd: 0, tossCd: 0.4, tossQ: 0, marks: [], lastBy: -1, near: -1, multi: 0 });
  r.slots = [held(g.rules.start), g.rules.start === 'goti' || g.rules.batsOnly ? null : held('goti')];
  r.gad = { sutli: g.rules.batsOnly ? 0 : 2 + (ROBOTS[r.look].trait.gadgets ?? 0), anaar: 0, dhuan: 0 }; r.last = 'sutli';
  r.aim = best[0] < def.w / 2 ? 0 : Math.PI; r.face = best[0] < def.w / 2 ? 1 : -1; r.inp = { ...REST, aim: r.aim };
  if (r.mind) r.mind = null;
  g.ev.push({ k: 'spawn', id: r.id, x: r.x, y: r.y });
}

// ------------------------------------------------------------------ things that move by the clock
export function moverAt(m: MoverDef, t: number): { x: number; y: number; w: number } {
  // eases at both ends, like something hauled by a rope
  const s = Math.sin((t / m.period + m.phase) * Math.PI * 2), e = s * (1.18 - 0.18 * s * s);
  return { x: m.x + m.dx * e, y: m.y + m.dy * e, w: m.w };
}
/** where the train is now: its left and right end, which way it runs, or null; warn: seconds until it comes */
export function trainAt(d: TrainDef, w: number, t: number): { x0: number; x1: number; dir: number } | null {
  if (t < d.first) return null;
  const n = Math.floor((t - d.first) / d.every), s = (t - d.first - n * d.every) * d.speed - 60;
  if (s - d.len > w) return null;
  return n % 2 ? { x0: w - s, x1: w - s + d.len, dir: -1 } : { x0: s - d.len, x1: s, dir: 1 };
}
export const trainDue = (d: TrainDef, t: number) => (t < d.first ? d.first - t : d.every - ((t - d.first) % d.every));

// ------------------------------------------------------------------ moving a robot
/** everything moveRobot needs to know about the match (a WiFi guest has it too) */
export type Env = Pick<Game, 'w' | 'rules' | 't' | 'kite' | 'ev' | 'mirror'>;

/** robots and walls: push both balls out, take the speed into the wall away; true when standing */
function collide(e: Env, r: Robot) {
  const f = e.w.f;
  let ground = false;
  for (let n = 0; n < 3; n++) {
    let moved = false;
    for (const dy of [LEG, HEAD]) {
      const d = dist(f, r.x, r.y + dy) - BALL;
      if (d >= 0) continue;
      const [nx, ny] = normal(f, r.x, r.y + dy);
      r.x -= nx * d; r.y -= ny * d; moved = true;
      const v = r.vx * nx + r.vy * ny;
      if (v < 0) { r.vx -= v * nx; r.vy -= v * ny; }
      if (dy === LEG && ny < -0.55) ground = true;
    }
    if (!moved) break;
  }
  if (r.y < 34) { r.y = 34; if (r.vy < 0) r.vy = 0; }
  return ground;
}

export function moveRobot(e: Env, r: Robot, inp: Input, dt: number) {
  const { def, planks } = e.w, tr = ROBOTS[r.look].trait, was = r.ground, G = GRAV * e.rules.gravity;
  r.aim = inp.aim;
  const c = Math.cos(inp.aim);
  if (Math.abs(c) > 0.04) r.face = c < 0 ? -1 : 1;
  const wet = def.water !== undefined && r.y > def.water, hold = e.kite?.by === r.id, L = r.slots[r.cur];
  const lazy = (r.slow > 0 ? 0.58 : 1) * (L && LAUNCHERS[L.k].heavy ? 0.82 : 1) * (hold ? 0.9 : 1), mx = Math.max(-1, Math.min(1, inp.mx));
  if (wet !== r.wet) { if (Math.abs(r.vy) > 110) e.ev.push({ k: 'splash', x: r.x, y: def.water!, v: Math.abs(r.vy) }); r.wet = wet; }
  const full = maxSteam(e, r), free = e.rules.steam === 0 || r.boost > 0;

  // dash: a whistle of steam in the direction you push
  if (r.dashCd > 0) r.dashCd -= dt;
  if (inp.dash && !(r.prev & 32) && r.dashCd <= 0 && (free || r.steam >= 26)) {
    let dx = mx, dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (Math.abs(dx) < 0.2 && !dy) dx = r.face;
    const q = Math.hypot(dx, dy) || 1;
    r.dash = 0.17; r.dashCd = 0.75; r.ddx = dx / q; r.ddy = dy / q; r.wait = 0.3;
    if (!free) r.steam -= 26;
    e.ev.push({ k: 'dash', id: r.id, x: r.x, y: r.y, a: Math.atan2(r.ddy, r.ddx) });
  }
  // steam: burns while the jets are on, comes back quickly on the ground and quicker still in water
  r.jet = inp.up && r.dash <= 0 && (free || r.steam > 0.5);
  if (r.jet) { if (!free) r.steam = Math.max(0, r.steam - (hold ? 58 : 41) * dt); r.wait = 0.28; }
  else if (r.wait > 0) r.wait -= dt;
  else if (r.clog <= 0) r.steam = Math.min(full, r.steam + (wet ? 150 : r.ground ? 78 : 26) * (tr.refill ?? 1) * dt);
  if (free) r.steam = full;

  if (r.dash > 0) { r.dash -= dt; r.vx = r.ddx * DASH; r.vy = r.ddy * DASH; if (r.dash <= 0) { r.vx *= 0.45; r.vy *= 0.45; } }
  else {
    // running and drifting
    const top = (r.ground ? RUN * (tr.run ?? 1) : AIR) * lazy * (wet ? 0.7 : 1), want = mx * top;
    const acc = r.ground ? (Math.abs(mx) > 0.05 ? 2300 : 2700) : Math.abs(mx) > 0.05 ? (r.jet ? 1250 : 950) : 240;
    if (r.ground || Math.abs(mx) > 0.05 || Math.abs(r.vx) > top) { const dv = want - r.vx; r.vx += Math.sign(dv) * Math.min(Math.abs(dv), (Math.abs(r.vx) > top && r.vx * want >= 0 && !r.ground ? 420 : acc) * dt); }
    else r.vx -= Math.sign(r.vx) * Math.min(Math.abs(r.vx), acc * dt);
    // gravity, jets, diving
    if (r.jet) {
      if (r.ground) { r.vy = Math.min(r.vy, -HOP); r.ground = false; }
      if (r.vy > -CLIMB * lazy) r.vy = Math.max(-CLIMB * lazy, r.vy - (THRUST * lazy - G) * dt);
      else r.vy += G * 0.6 * dt;
    } else r.vy += G * (wet ? 0.32 : inp.down ? 1.5 : 1) * dt;
    const limit = wet ? 170 : inp.down ? DIVE : tr.glide && !inp.down ? 300 : FALL;
    if (r.vy > limit) r.vy = Math.max(limit, r.vy - 2200 * dt);
    if (wet) { const k = Math.exp(-2.4 * dt); r.vx *= k; r.vy *= k; }
    for (const l of def.lifts || []) if (r.x > l.x && r.x < l.x + l.w && r.y > l.y && r.y < l.y + l.h && r.vy > -430) { r.vy += l.ay * dt; r.vx += l.ax * dt; }
  }
  if (r.drop > 0) r.drop -= dt;
  if (inp.down && r.plank >= 0 && r.dash <= 0) { r.drop = 0.22; r.plank = -1; r.ground = false; r.y += 3; }

  // move in small steps so nothing is ever jumped over
  const speed = Math.hypot(r.vx, r.vy), n = Math.max(1, Math.ceil((speed * dt) / 7)), hit = r.vy;
  let ground = false, on = -1;
  for (let k = 0; k < n; k++) {
    const y0 = r.y + FEET;
    r.x += (r.vx * dt) / n; r.y += (r.vy * dt) / n;
    if (collide(e, r)) ground = true;
    // ledges: only from above, and not while dropping through
    if (r.vy >= 0 && r.drop <= 0) {
      const y1 = r.y + FEET;
      for (let i = 0; i < planks.length; i++) {
        const p = planks[i];
        if (r.x < p.x1 - 7 || r.x > p.x2 + 7) continue;
        const py = p.y1 + (Math.max(0, Math.min(1, (r.x - p.x1) / (p.x2 - p.x1))) * (p.y2 - p.y1));
        if (y0 <= py + 5 && y1 >= py - 0.6) { r.y = py - FEET; r.vy = 0; ground = true; on = i; break; }
      }
    }
  }
  // moving ledges: trolleys, the crane's magnet and the roof of the train carry you along
  if (r.vy >= -1 && r.drop <= 0) {
    const ride = (x0: number, x1: number, y: number, dx: number, i: number) => {
      const foot = r.y + FEET;
      if (r.x < x0 - 6 || r.x > x1 + 6 || foot < y - 9 || foot > y + 13) return;
      r.y = y - FEET; r.vy = 0; r.x += dx; ground = true; on = i;
      collide(e, r);
    };
    (def.movers || []).forEach((m, i) => { const a = moverAt(m, e.t), b = moverAt(m, e.t - dt); ride(a.x - a.w / 2, a.x + a.w / 2, a.y, a.x - b.x, 1000 + i); });
    if (def.train) { const q = trainAt(def.train, def.w, e.t); if (q) ride(q.x0, q.x1, def.train.y, q.dir * def.train.speed * dt * 0.9, 2000); }
  }
  // walking down a slope: stay on it instead of bouncing off
  if (!ground && was && r.vy >= 0 && r.vy < 120 && !r.jet && r.dash <= 0 && r.drop <= 0) {
    const d = dist(e.w.f, r.x, r.y + LEG) - BALL;
    if (d < 9 && normal(e.w.f, r.x, r.y + LEG)[1] < -0.55) { r.y += Math.max(0, d); ground = true; r.vy = 0; }
  }
  if (ground && !was && hit > 250) e.ev.push({ k: 'land', id: r.id, v: hit });
  // standing still on a slope must not creep
  if (ground && Math.abs(mx) < 0.05 && Math.abs(r.vx) < 30 && on < 1000) { r.vx = 0; if (on < 0) r.vy = Math.min(r.vy, 0); }
  r.ground = ground; r.plank = on;
  if (ground) r.walk += Math.abs(r.vx) * dt;
  for (const k of ['slow', 'clog', 'boost'] as const) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
}

/** which buttons are down, to tell a press from a hold */
export const bits = (i: Input) => (i.bat ? 1 : 0) | (i.toss ? 2 : 0) | (i.reload ? 4 : 0) | (i.swap ? 8 : 0) | (i.pick ? 16 : 0) | (i.dash ? 32 : 0) | (i.fire ? 64 : 0);

// ------------------------------------------------------------------ hurting and healing
const by = (g: Game, id: number) => (id >= 0 ? g.crew[id] : undefined);
export const foes = (g: Game, a: Robot, b: Robot) => a !== b && !b.gone && (g.rules.mode === 'siege' ? false : a.team < 0 || a.team !== b.team);

export function hurt(g: Game, r: Robot, dmg: number, from: number, how: string, o: { x?: number; y?: number; kx?: number; ky?: number; head?: boolean } = {}) {
  if (r.dead > 0 || r.gone || g.phase !== 'play' || g.mirror) return;
  const a = by(g, from), self = from === r.id, mate = !!a && !self && !foes(g, a, r);
  if (o.kx || o.ky) { const k = mate ? 0.5 : 1; r.vx += (o.kx || 0) * k; r.vy += (o.ky || 0) * k; if (r.vy < -60) r.ground = false; }
  if (r.safe > 0) { g.ev.push({ k: 'hit', x: o.x ?? r.x, y: o.y ?? r.y, nx: 0, ny: -1, what: 'ping', l: '' }); return; }
  if (mate && !g.rules.friendly) return;
  let d = dmg * g.rules.damage * (self ? 0.45 : 1);
  if (r.shield > 0) { const s = Math.min(r.shield, d); r.shield -= s; d -= s; g.ev.push({ k: 'hit', x: o.x ?? r.x, y: o.y ?? r.y, nx: 0, ny: -1, what: 'ping', l: '' }); if (d <= 0) return; }
  if (r.ai < 0) d = Math.min(d, 60);
  r.hp -= d; r.calm = 0;
  if (a && !self) {
    r.lastBy = from; r.lastT = 0; a.dealt += Math.min(d, r.hp + d);
    const m = r.marks.find((q) => q.by === from);
    if (m) m.dmg += d; else r.marks.push({ by: from, dmg: d });
  }
  g.ev.push({ k: 'hurt', id: r.id, by: from, dmg: d, x: o.x ?? r.x, y: o.y ?? r.y - 10, head: !!o.head });
  if (r.hp <= 0) knockOut(g, r, from, how);
}

const give = (g: Game, r: Robot, m: string) => g.ev.push({ k: 'medal', id: r.id, m });

export function knockOut(g: Game, r: Robot, from: number, how: string) {
  if (r.dead > 0) return;
  // falling under the train still counts for whoever pushed you there
  if ((from < 0 || from === r.id) && r.lastBy >= 0 && r.lastT < 5) from = r.lastBy;
  const a = by(g, from), self = from === r.id || from < 0;
  r.hp = 0; r.outs++; r.dead = g.rules.mode === 'siege' ? 9999 : g.rules.respawn; r.jet = false;
  g.ev.push({ k: 'ko', id: r.id, by: from, how, x: r.x, y: r.y, vx: r.vx, vy: r.vy });
  const hadKite = g.kite?.by === r.id;
  if (hadKite) dropKite(g);
  // leave the best launcher behind
  const L = [r.slots[r.cur], r.slots[1 - r.cur]].find((h) => h && h.k !== 'goti' && (h.ammo > 0 || h.spare > 0));
  if (L && !g.rules.batsOnly && r.ai >= 0) g.crates.push({ id: ++g.ids, x: r.x, y: r.y, vx: r.vx * 0.3, vy: -160, item: { t: 'launcher', k: L.k, tape: L.tape, ammo: L.ammo, spare: L.spare }, spot: -1, life: 16, rest: false, chute: false });
  if (g.rules.mode === 'siege') {
    if (g.spares > 0) { g.spares--; r.dead = Math.max(3, g.rules.respawn); }
    r.streak = 0;
    return;
  }
  if (a && !self) {
    const mate = !foes(g, a, r);
    if (mate) a.score--;
    else {
      a.kos++; a.streak++; a.best = Math.max(a.best, a.streak);
      if (g.rules.mode === 'dangal') { a.score++; if (a.team >= 0) g.team[a.team]++; }
      a.multi = a.koT < 4.2 ? a.multi + 1 : 1; a.koT = 0;
      if (g.first) { g.first = false; give(g, a, 'first'); }
      if (a.multi === 2) give(g, a, 'double'); else if (a.multi === 3) give(g, a, 'triple'); else if (a.multi >= 4) give(g, a, 'mega');
      if (how === 'batted') { a.six++; give(g, a, 'six'); }
      if (how === 'train') give(g, a, 'train');
      if (how === 'sutli' || how === 'anaar' || how === 'rocket') a.bombs++;
      if (hadKite) give(g, a, 'kite');
      if (Math.hypot(a.x - r.x, a.y - r.y) > 1150 && how !== 'anaar') give(g, a, 'long');
      if (a.streak === 3) give(g, a, 'streak3'); else if (a.streak === 5) give(g, a, 'streak5'); else if (a.streak === 8) give(g, a, 'streak8');
      if (r.streak >= 4) give(g, a, 'stop');
      if (a.mind?.grudge === r.id || a.lastBy === r.id) { if (a.outs > 0 && a.lastT < 14) give(g, a, 'revenge'); }
      for (const m of r.marks) if (m.by !== from && m.dmg >= 30) { const h = by(g, m.by); if (h) h.assists++; }
    }
  } else if (g.rules.mode === 'dangal' && r.ai >= 0) { r.score--; if (r.team >= 0) g.team[r.team] = Math.max(0, g.team[r.team] - 1); }
  r.streak = 0;
}

/** a bang: hurts and throws about everything near, less through walls */
export function boom(g: Game, x: number, y: number, R: number, dmg: number, from: number, how: string, what = how) {
  g.ev.push({ k: 'boom', x, y, r: R, what });
  if (g.mirror) return;
  const f = g.w.f, a = by(g, from);
  for (const r of g.crew) {
    if (r.dead > 0 || r.gone) continue;
    const dx = r.x - x, dy = r.y - 4 - y, d = Math.max(0, Math.hypot(dx, dy) - 14);
    if (d > R) continue;
    const k = Math.pow(1 - d / R, 0.7) * (clear(f, x, y, r.x, r.y - 10) || clear(f, x, y, r.x, r.y + 10) ? 1 : 0.25), q = Math.hypot(dx, dy) || 1, p = 330 + dmg * 5;
    hurt(g, r, dmg * k, from, how, { kx: (dx / q) * p * k, ky: (dy / q) * p * k - 120 * k });
  }
  for (const b of g.beasts) { const d = Math.max(0, Math.hypot(b.x - x, b.y - y) - CREATURES[b.k].r); if (d < R && (!a || a.team === 0)) hurtBeast(g, b, dmg * Math.pow(1 - d / R, 0.7), from); }
  for (const b of g.bombs) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
    if (d > R || d < 1) continue;
    if (b.stuck) { b.hp = 0; b.t = Math.min(b.t, 0.12); } else { b.vx += (dx / d) * 420 * (1 - d / R); b.vy += (dy / d) * 420 * (1 - d / R) - 100; }
  }
  for (const c of g.crates) if (c.spot < 0) { const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy); if (d < R && d > 1) { c.vx += (dx / d) * 260; c.vy += (dy / d) * 260 - 80; c.rest = false; } }
  if (g.gongT <= 0 && g.w.def.gong && Math.hypot(g.w.def.gong.x - x, g.w.def.gong.y - y) < R + g.w.def.gong.r) ring(g);
}
function ring(g: Game) {
  const q = g.w.def.gong!;
  g.gongT = 7; g.ev.push({ k: 'gong', x: q.x, y: q.y });
  if (!g.mirror) g.waves.push({ x: q.x, y: q.y, r: 30, max: 820, push: 620, hit: [] });
}

// ------------------------------------------------------------------ launchers
export const handOf = (r: Robot): Pt => [r.x - r.face * 1, r.y + 2];
export const muzzleOf = (r: Robot, len: number): Pt => { const [x, y] = handOf(r); return [x + Math.cos(r.aim) * len, y + Math.sin(r.aim) * len]; };
export const viewOf = (r: Robot) => { const h = r.slots[r.cur]; return h ? LAUNCHERS[h.k].view * (h.tape === 'lens' ? 1.32 : 1) : 1; };
export const reloadTime = (r: Robot, h: Held) => LAUNCHERS[h.k].reload * (h.tape === 'hopper' ? 0.72 : 1) * (ROBOTS[r.look].trait.reload ?? 1);

function startReload(g: Game, r: Robot, h: Held) {
  if (r.reload > 0 || h.ammo >= magOf(h.k, h.tape) || h.spare === 0) return;
  r.reload = reloadTime(r, h); r.burst = 0; g.ev.push({ k: 'reload', id: r.id });
}

function shoot(g: Game, r: Robot, h: Held, L: Launcher) {
  const [hx, hy] = handOf(r);
  let [mx, my] = muzzleOf(r, L.len);
  const t = cast(g.w.f, hx, hy, mx, my, 2);
  if (t < 1) { mx = hx + (mx - hx) * Math.max(0, t - 0.1); my = hy + (my - hy) * Math.max(0, t - 0.1); }
  r.fired += L.pellets;
  g.ev.push({ k: 'fire', id: r.id, x: mx, y: my, a: r.aim, l: h.k, tape: h.tape });
  const push = L.kick * (r.ground ? 0.35 : 1);
  r.vx -= Math.cos(r.aim) * push; r.vy -= Math.sin(r.aim) * push * (r.ground ? 0.2 : 1);
  if (L.kind === 'arc') { coil(g, r, h, L, mx, my); return; }
  const lens = h.tape === 'lens', twin = h.tape === 'twin', moving = Math.min(1, Math.hypot(r.vx, r.vy) / 600);
  const spread = ((L.spread * (1 + moving * 0.5) * (lens ? 0.35 : 1)) * Math.PI) / 180, sp = L.speed * (lens ? 1.25 : 1);
  for (let i = 0; i < L.pellets; i++) for (let k = 0; k < (twin ? 2 : 1); k++) {
    const a = r.aim + (L.pellets > 1 ? ((i + 0.5) / L.pellets - 0.5) * 2 * spread + (g.f() - 0.5) * spread * 0.5 : (g.f() + g.f() - 1) * spread), off = twin ? (k ? 5.5 : -5.5) : 0, v = sp * (L.pellets > 1 ? 0.9 + g.f() * 0.2 : 1);
    const s: Shot = {
      id: ++g.ids, l: h.k, tape: h.tape, x: mx - Math.sin(r.aim) * off, y: my + Math.cos(r.aim) * off, vx: Math.cos(a) * v + r.vx * 0.15, vy: Math.sin(a) * v + r.vy * 0.15, age: 0, life: L.life * (lens ? 1.15 : 1), r: L.r,
      dmg: L.dmg * (twin ? 0.64 : 1), grav: L.grav, by: r.id, team: r.team, bounce: (L.bounce ?? 0) + (h.tape === 'spring' ? (L.splash ? 1 : 2) : 0), hit: [], batted: false,
    };
    g.shots.push(s);
    g.ev.push({ k: 'shot', s });
  }
}

/** the Bijli Coil: lightning to whatever is nearest the line of fire, then on to its neighbours */
function coil(g: Game, r: Robot, h: Held, L: Launcher, mx: number, my: number) {
  const range = L.range[2] * (h.tape === 'lens' ? 1.3 : 1), cone = ((h.tape === 'magnet' ? 34 : L.spread) * Math.PI) / 180, f = g.w.f;
  type T = { x: number; y: number; hit(d: number, a: Pt): void; id: string };
  const all: T[] = [];
  for (const o of g.crew) if (o !== r && o.dead <= 0 && !o.gone && foes(g, r, o)) all.push({ x: o.x, y: o.y - 4, id: 'r' + o.id, hit: (d, a) => { if (h.tape === 'kulfi') o.slow = 1.1; hurt(g, o, d, r.id, 'bijli', { x: o.x, y: o.y - 4, kx: a[0] * 26, ky: a[1] * 26 }); r.hits++; } });
  for (const b of g.beasts) all.push({ x: b.x, y: b.y, id: 'b' + b.id, hit: (d) => hurtBeast(g, b, d, r.id) });
  const pts = [mx, my], used = new Set<string>(), dmg = L.dmg * (h.tape === 'twin' ? 1.28 : 1);
  let cx = mx, cy = my, best: T | null = null, bs = Infinity;
  for (const o of all) {
    const dx = o.x - mx, dy = o.y - my, d = Math.hypot(dx, dy), da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - r.aim), Math.cos(Math.atan2(dy, dx) - r.aim)));
    if (d > range || (da > cone && d > 34) || !clear(f, mx, my, o.x, o.y)) continue;
    const s = da * 260 + d * 0.5;
    if (s < bs) { bs = s; best = o; }
  }
  const jumps = h.tape === 'spring' ? 3 : 1;
  for (let n = 0; best && n <= jumps; n++) {
    const o: T = best, a: Pt = [Math.sign(o.x - cx), Math.sign(o.y - cy)];
    pts.push(o.x, o.y); used.add(o.id); o.hit(dmg * (n ? 0.55 : 1), a); cx = o.x; cy = o.y; best = null; bs = 175;
    for (const q of all) { if (used.has(q.id)) continue; const d = Math.hypot(q.x - cx, q.y - cy); if (d < bs && clear(f, cx, cy, q.x, q.y)) { bs = d; best = q; } }
  }
  if (h.tape === 'phataka' && used.size && g.f() < 0.22) boom(g, cx, cy, 60, 16, r.id, 'bijli', 'spark');
  if (!used.size) { const a = r.aim + (g.f() - 0.5) * cone * 1.4, L2 = range * (0.55 + g.f() * 0.35), q = cast(f, mx, my, mx + Math.cos(a) * L2, my + Math.sin(a) * L2); pts.push(mx + Math.cos(a) * L2 * q, my + Math.sin(a) * L2 * q); }
  // water carries it to everyone who is in
  if (r.wet || (used.size && g.w.def.water !== undefined && cy > g.w.def.water)) for (const o of g.crew) if (o.wet && o.dead <= 0 && !used.has('r' + o.id) && Math.hypot(o.x - cx, o.y - cy) < 420) hurt(g, o, dmg * 0.5, r.id, 'bijli');
  g.ev.push({ k: 'arc', id: r.id, pts: pts.map((v) => Math.round(v)) });
}

function useLauncher(g: Game, r: Robot, inp: Input, dt: number) {
  if (r.cool > 0) r.cool -= dt;
  if (r.swapT > 0) r.swapT -= dt;
  const press = bits(inp) & ~r.prev, h = r.slots[r.cur];
  if (press & 8 && r.slots[1 - r.cur]) { r.cur = (1 - r.cur) as 0 | 1; r.reload = 0; r.burst = 0; r.spin = 0; r.swapT = 0.26; r.cool = Math.max(r.cool, 0.2); g.ev.push({ k: 'swap', id: r.id }); return; }
  if (!h || g.rules.batsOnly) return;
  const L = LAUNCHERS[h.k];
  if (r.reload > 0) {
    r.reload -= dt;
    if (r.reload <= 0) { r.reload = 0; const need = magOf(h.k, h.tape) - h.ammo, n = h.spare < 0 ? need : Math.min(need, h.spare); h.ammo += n; if (h.spare > 0) h.spare -= n; }
    return;
  }
  if (press & 4) { startReload(g, r, h); return; }
  if (L.spin) r.spin = Math.max(0, Math.min(1, r.spin + (inp.fire && h.ammo > 0 ? dt / L.spin : -dt / 0.5)));
  const go = (n: number) => { shoot(g, r, h, L); h.ammo -= n; r.safe = 0; };
  if (r.burst > 0) { r.burstT -= dt; if (r.burstT <= 0 && h.ammo > 0) { go(1); r.burst--; r.burstT += 0.062; } if (h.ammo <= 0) r.burst = 0; }
  else if (inp.fire && r.cool <= 0 && r.swapT <= 0 && (!L.spin || r.spin >= 1)) {
    if (h.ammo > 0) { r.cool += 1 / L.rate; if (r.cool < 0) r.cool = 0; go(1); if (L.burst) { r.burst = L.burst - 1; r.burstT = 0.062; } }
    else if (press & 64) g.ev.push({ k: 'empty', id: r.id });
  }
  if (h.ammo <= 0 && r.burst <= 0) {
    if (h.spare !== 0) startReload(g, r, h);
    else if (r.cool <= 0) {
      // nothing left: throw it away and take the other one
      const o = r.slots[1 - r.cur];
      r.slots[r.cur] = null;
      if (o) { r.cur = (1 - r.cur) as 0 | 1; } else { r.slots[r.cur] = held('goti'); }
      r.swapT = 0.26; r.spin = 0; g.ev.push({ k: 'swap', id: r.id });
    }
  }
}

// ------------------------------------------------------------------ gadgets, bat, dash
function toss(g: Game, r: Robot) {
  const k = r.gad[r.last] > 0 ? r.last : GK.find((q) => r.gad[q] > 0);
  if (!k || r.tossCd > 0) return;
  r.gad[k]--; r.tossCd = 0.55; r.safe = 0;
  const [hx, hy] = handOf(r), v = 640, q = cast(g.w.f, hx, hy, hx + Math.cos(r.aim) * 24, hy + Math.sin(r.aim) * 24, 6);
  g.bombs.push({ id: ++g.ids, k, x: hx + Math.cos(r.aim) * 24 * q, y: hy + Math.sin(r.aim) * 24 * q, vx: Math.cos(r.aim) * v + r.vx * 0.45, vy: Math.sin(r.aim) * v + r.vy * 0.45 - 60, t: k === 'sutli' ? 1.75 : k === 'dhuan' ? 0.9 : 45, by: r.id, team: r.team, rot: 0, stuck: false, nx: 0, ny: -1, lit: 0, batted: false, hp: 12 });
  g.ev.push({ k: 'toss', id: r.id, g: k });
}

const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function swing(g: Game, r: Robot, dt: number) {
  if (r.batCd > 0) r.batCd -= dt;
  if (r.batT <= 0) return;
  r.batT -= dt;
  const [hx, hy] = handOf(r), f = g.w.f, inFront = (x: number, y: number, wide: number) => Math.abs(turn(r.aim, Math.atan2(y - hy, x - hx))) < wide;
  for (const o of g.crew) {
    if (o === r || o.dead > 0 || o.gone || r.batHit.includes(o.id)) continue;
    const d = Math.hypot(o.x - hx, o.y - hy);
    if (d > REACH + 12 || (d > 26 && !inFront(o.x, o.y, 1.35)) || !clear(f, hx, hy, o.x, o.y)) continue;
    r.batHit.push(o.id);
    if (foes(g, r, o)) r.hits++;
    hurt(g, o, foes(g, r, o) ? 44 : 0, r.id, 'bat', { kx: Math.cos(r.aim) * 430, ky: Math.sin(r.aim) * 300 - 190 });
    g.ev.push({ k: 'whack', x: (hx + o.x) / 2, y: (hy + o.y) / 2 });
  }
  for (const b of g.beasts) { if (r.batHit.includes(-b.id)) continue; const d = Math.hypot(b.x - hx, b.y - hy) - CREATURES[b.k].r; if (d < REACH && (d < 14 || inFront(b.x, b.y, 1.35))) { r.batHit.push(-b.id); b.vx += Math.cos(r.aim) * 300; b.vy += Math.sin(r.aim) * 300 - 80; hurtBeast(g, b, 44, r.id); g.ev.push({ k: 'whack', x: (hx + b.x) / 2, y: (hy + b.y) / 2 }); } }
  // cricket: send it back
  for (const s of g.shots) {
    if (s.by === r.id && !s.bounce) continue;
    if (s.batted && s.by === r.id) continue;
    if (Math.hypot(s.x - hx, s.y - hy) > REACH + 16 || !inFront(s.x, s.y, 1.5) || s.l === 'mirchi') continue;
    const v = Math.min(1500, Math.max(620, Math.hypot(s.vx, s.vy) * 1.1));
    s.vx = Math.cos(r.aim) * v; s.vy = Math.sin(r.aim) * v; s.by = r.id; s.team = r.team; s.batted = true; s.hit = []; s.age = 0; s.life = Math.max(s.life, 0.7); s.dmg *= 1.25;
    g.ev.push({ k: 'six', id: r.id, x: s.x, y: s.y }, { k: 'shot', s });
  }
  for (const b of g.bombs) {
    if (b.stuck || (b.batted && b.by === r.id) || (b.by === r.id && b.k !== 'sutli')) continue;
    if (Math.hypot(b.x - hx, b.y - hy) > REACH + 22 || !inFront(b.x, b.y, 1.6)) continue;
    b.vx = Math.cos(r.aim) * 860 + r.vx * 0.4; b.vy = Math.sin(r.aim) * 860 - 60; b.by = r.id; b.team = r.team; b.batted = true; if (b.k === 'sutli') b.t = Math.max(b.t, 0.75);
    g.ev.push({ k: 'six', id: r.id, x: b.x, y: b.y });
  }
}

/** ramming: a dash into a rival hurts */
function ram(g: Game, r: Robot) {
  if (r.dash <= 0) return;
  for (const o of g.crew) {
    if (o === r || o.dead > 0 || o.gone || r.batHit.includes(o.id) || !foes(g, r, o) || Math.hypot(o.x - r.x, o.y - r.y) > 36) continue;
    r.batHit.push(o.id);
    hurt(g, o, 20, r.id, 'dash', { kx: r.ddx * 460, ky: r.ddy * 380 - 130 });
    g.ev.push({ k: 'whack', x: (r.x + o.x) / 2, y: (r.y + o.y) / 2 });
    r.dash = 0; r.vx *= 0.25; r.vy *= 0.25;
  }
  for (const b of g.beasts) if (!r.batHit.includes(-b.id) && Math.hypot(b.x - r.x, b.y - r.y) < 30 + CREATURES[b.k].r) { r.batHit.push(-b.id); hurtBeast(g, b, 24, r.id); b.vx += r.ddx * 300; b.vy += r.ddy * 300; }
}

// ------------------------------------------------------------------ shots in flight
/** first moment (0…1) a moving ball touches a circle, or 2 */
export function segCircle(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, R: number): number {
  const dx = x1 - x0, dy = y1 - y0, fx = x0 - cx, fy = y0 - cy, c = fx * fx + fy * fy - R * R;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy);
  if (a < 1e-9 || b >= 0) return 2;
  const q = b * b - 4 * a * c;
  if (q < 0) return 2;
  const t = (-b - Math.sqrt(q)) / (2 * a);
  return t <= 1 ? t : 2;
}

/** guide, move and bounce one shot; hits on robots are left to the caller through `touch` */
export function flyShot(g: Env & { crew: Robot[]; beasts: Beast[]; f: () => number }, s: Shot, dt: number, touch: (x0: number, y0: number, x1: number, y1: number, upTo: number) => boolean): 'fly' | 'wall' | 'done' | 'hit' {
  const f = g.w.f, def = g.w.def;
  s.age += dt; s.life -= dt;
  if (s.life <= 0) return 'done';
  if (s.l === 'rocket') { const v = Math.hypot(s.vx, s.vy) || 1, nv = Math.min(1040, v + 760 * dt), a = Math.atan2(s.vy, s.vx) + Math.sin(s.age * 17 + s.id) * 0.9 * dt; s.vx = Math.cos(a) * nv; s.vy = Math.sin(a) * nv; }
  if (s.l === 'mirchi') { const k = Math.exp(-2.6 * dt); s.vx *= k; s.vy *= k; s.r = 9 + s.age * 62; }
  if (s.tape === 'magnet') {
    const v = Math.hypot(s.vx, s.vy), a = Math.atan2(s.vy, s.vx);
    let best = 0, bs = 0.85;
    const look = (x: number, y: number) => { const d = Math.hypot(x - s.x, y - s.y); if (d > 460 || d < 8) return; const da = turn(a, Math.atan2(y - s.y, x - s.x)), q = Math.abs(da) + d / 1400; if (q < bs && clear(f, s.x, s.y, x, y)) { bs = q; best = da; } };
    for (const o of g.crew) if (o.dead <= 0 && !o.gone && o.id !== s.by && (s.team < 0 || o.team !== s.team)) look(o.x, o.y - 4);
    if (s.team === 0) for (const b of g.beasts) look(b.x, b.y);
    const lim = (s.l === 'rocket' ? 3.4 : 2600 / Math.max(500, v) + 1.1) * dt, na = a + Math.max(-lim, Math.min(lim, best));
    s.vx = Math.cos(na) * v; s.vy = Math.sin(na) * v;
  }
  s.vy += GRAV * s.grav * g.rules.gravity * dt;
  if (def.water !== undefined && s.y > def.water && s.l !== 'pichkari') { const k = Math.exp(-3.2 * dt); s.vx *= k; s.vy *= k; }
  let left = dt;
  for (let n = 0; n < 4 && left > 1e-5; n++) {
    const x1 = s.x + s.vx * left, y1 = s.y + s.vy * left, r = Math.min(s.r * 0.7, 7), t = cast(f, s.x, s.y, x1, y1, r);
    if (touch(s.x, s.y, x1, y1, t)) return 'hit';
    if (t >= 1) { s.x = x1; s.y = y1; break; }
    s.x += (x1 - s.x) * t; s.y += (y1 - s.y) * t;
    if (s.bounce <= 0) return 'wall';
    const [nx, ny] = normal(f, s.x, s.y), v = s.vx * nx + s.vy * ny;
    s.bounce--;
    if (v < 0) { const k = 1.94; s.vx -= k * v * nx; s.vy -= k * v * ny; }
    s.x += nx * 1.5; s.y += ny * 1.5; s.hit = []; s.age = Math.max(s.age, 0.3);
    g.ev.push({ k: 'bounce', x: s.x, y: s.y, what: s.l });
    left *= 1 - t;
  }
  if (s.x < -80 || s.x > def.w + 80 || s.y < -500 || s.y > def.h + 40) return 'done';
  return 'fly';
}

function bang(g: Game, s: Shot, x: number, y: number) {
  const L = s.l === 'bolt' ? null : LAUNCHERS[s.l];
  if (L?.splash) boom(g, x, y, L.splash[0] * (s.tape === 'phataka' ? 1.3 : 1), L.splash[1] * (s.tape === 'phataka' ? 1.15 : 1) * (s.tape === 'twin' ? 0.64 : 1), s.by, s.batted ? 'batted' : 'rocket');
  else if (s.tape === 'phataka' && (s.l !== 'soda' || s.id % 3 === 0) && s.l !== 'mirchi') boom(g, x, y, 52, Math.max(4, s.dmg * 0.5), s.by, s.batted ? 'batted' : s.l, 'spark');
}

function moveShots(g: Game, dt: number) {
  const keep: Shot[] = [];
  for (const s of g.shots) {
    let hx = 0, hy = 0;
    const res = flyShot(g, s, dt, (x0, y0, x1, y1, upTo) => {
      let bt = upTo, who: Robot | null = null, beast: Beast | null = null, head = false, gong = false;
      for (const r of g.crew) {
        if (r.dead > 0 || r.gone || s.hit.includes(r.id)) continue;
        if (r.id === s.by && (s.age < 0.3 || (!s.bounce && !['chakri', 'rocket'].includes(s.l)))) continue;
        if (r.id !== s.by && s.team >= 0 && r.team === s.team && !g.rules.friendly) continue;
        const m = s.r * (s.l === 'mirchi' ? 0.8 : 1);
        if (Math.abs(r.x - x0) > 90 + Math.abs(x1 - x0) || Math.abs(r.y - y0) > 90 + Math.abs(y1 - y0)) continue;
        const th = segCircle(x0, y0, x1, y1, r.x, r.y - 17, 10.5 + m), tb = Math.min(segCircle(x0, y0, x1, y1, r.x, r.y - 1, 13.5 + m), segCircle(x0, y0, x1, y1, r.x, r.y + 14, 11 + m)), t = Math.min(th, tb);
        if (t < bt) { bt = t; who = r; beast = null; head = th <= tb && Math.abs(y0 + (y1 - y0) * t - (r.y - 19)) < 11; }
      }
      if (s.team === 0 || s.team < 0) for (const b of g.beasts) { if (s.hit.includes(-b.id)) continue; const t = segCircle(x0, y0, x1, y1, b.x, b.y, CREATURES[b.k].r + s.r); if (t < bt) { bt = t; beast = b; who = null; } }
      for (const b of g.bombs) if (b.stuck && b.hp > 0) { const t = segCircle(x0, y0, x1, y1, b.x, b.y, 11 + s.r); if (t < bt && b.team !== s.team) { b.hp -= s.dmg; if (b.hp <= 0) b.t = Math.min(b.t, 0.05); bt = t; who = null; beast = null; hx = b.x; hy = b.y; } }
      const q = g.w.def.gong;
      if (q && g.gongT <= 0 && s.l !== 'mirchi') { const t = segCircle(x0, y0, x1, y1, q.x, q.y, q.r + s.r); if (t < bt) { bt = t; gong = true; who = null; beast = null; } }
      if (bt >= upTo && !gong) return false;
      hx = x0 + (x1 - x0) * bt; hy = y0 + (y1 - y0) * bt;
      if (gong) ring(g);
      const v = Math.hypot(s.vx, s.vy) || 1, kx = s.vx / v, ky = s.vy / v;
      const a = by(g, s.by);
      if (who) {
        const o = who as Robot, k = s.l === 'pichkari' ? 1.6 : 1.3, push = s.l === 'soda' ? 62 : s.l === 'pichkari' ? 260 : s.l === 'rocket' ? 240 : s.dmg * 3.2;
        if (a && a !== o) a.hits++;
        if (s.tape === 'kulfi') o.slow = Math.max(o.slow, 1.3);
        if (s.l === 'mirchi') { o.clog = 1.6; o.burn = Math.max(o.burn, 1.6); o.burnBy = s.by; }
        hurt(g, o, s.dmg * (head && s.l !== 'mirchi' ? k : 1) * (o.id === s.by ? 1.1 : 1), s.by, s.batted ? 'batted' : s.l === 'bolt' ? 'beast' : s.l, { x: hx, y: hy, kx: kx * push, ky: ky * push, head });
        s.hit.push(o.id);
        if (s.l !== 'mirchi') g.ev.push({ k: 'hit', x: hx, y: hy, nx: -kx, ny: -ky, what: 'metal', l: s.l });
      } else if (beast) { const b = beast as Beast; hurtBeast(g, b, s.dmg, s.by); s.hit.push(-b.id); if (a) a.hits++; if (s.l !== 'mirchi') g.ev.push({ k: 'hit', x: hx, y: hy, nx: -kx, ny: -ky, what: 'metal', l: s.l }); }
      // discs and chilli clouds go on through
      if ((s.l === 'chakri' || s.l === 'mirchi') && !gong) { if (s.tape === 'phataka' && s.l === 'chakri') bang(g, s, hx, hy); return false; }
      return true;
    });
    if (res === 'fly') { keep.push(s); continue; }
    if (res === 'hit') bang(g, s, hx, hy);
    else if (res === 'wall') { const [nx, ny] = normal(g.w.f, s.x, s.y); if (s.l !== 'mirchi') g.ev.push({ k: 'hit', x: s.x, y: s.y, nx, ny, what: 'wall', l: s.l }); bang(g, s, s.x, s.y); }
    else if (s.l === 'rocket') bang(g, s, s.x, s.y);
    g.ev.push({ k: 'gone', id: s.id, x: res === 'hit' ? hx : s.x, y: res === 'hit' ? hy : s.y });
  }
  g.shots = keep;
}

// ------------------------------------------------------------------ bombs, smoke, crates, kite
/** a small thing that falls, bounces and rolls */
export function bounceBall(g: Env, b: { x: number; y: number; vx: number; vy: number }, r: number, keep: number, dt: number): Pt | null {
  const f = g.w.f, def = g.w.def, wet = def.water !== undefined && b.y > def.water;
  b.vy += GRAV * g.rules.gravity * (wet ? 0.25 : 1) * dt;
  if (wet) { const k = Math.exp(-3 * dt); b.vx *= k; b.vy *= k; }
  for (const l of def.lifts || []) if (b.x > l.x && b.x < l.x + l.w && b.y > l.y && b.y < l.y + l.h) b.vy += l.ay * 0.7 * dt;
  const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6));
  let hit: Pt | null = null;
  for (let k = 0; k < n; k++) {
    const y0 = b.y + r;
    b.x += (b.vx * dt) / n; b.y += (b.vy * dt) / n;
    const d = dist(f, b.x, b.y) - r;
    if (d < 0) { const [nx, ny] = normal(f, b.x, b.y), v = b.vx * nx + b.vy * ny; b.x -= nx * d; b.y -= ny * d; if (v < 0) { b.vx -= (1 + keep) * v * nx; b.vy -= (1 + keep) * v * ny; const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty; b.vx -= tx * vt * 0.12; b.vy -= ty * vt * 0.12; hit = [nx, ny]; } }
    if (b.vy > 0) for (const p of g.w.planks) if (b.x > p.x1 && b.x < p.x2) { const py = p.y1 + ((b.x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1); if (y0 <= py + 1 && b.y + r >= py) { b.y = py - r; b.vy *= -keep; b.vx *= 0.88; hit = [0, -1]; } }
    for (const m of def.movers || []) { const q = moverAt(m, g.t); if (b.vy > 0 && Math.abs(b.x - q.x) < q.w / 2 && y0 <= q.y + 3 && b.y + r >= q.y) { b.y = q.y - r; b.vy *= -keep; b.vx *= 0.88; hit = [0, -1]; } }
  }
  return hit;
}

function moveBombs(g: Game, dt: number) {
  const keep: Bomb[] = [];
  for (const b of g.bombs) {
    b.t -= dt;
    if (!b.stuck) {
      const v0 = Math.hypot(b.vx, b.vy), hit = bounceBall(g, b, 7, b.k === 'dhuan' ? 0.35 : 0.46, dt);
      b.rot += b.vx * dt * 0.06;
      if (hit && b.k === 'anaar') { b.stuck = true; b.nx = hit[0]; b.ny = hit[1]; b.vx = b.vy = 0; b.lit = 0; g.ev.push({ k: 'bounce', x: b.x, y: b.y, what: 'stick' }); }
      else if (hit && v0 > 130) g.ev.push({ k: 'bounce', x: b.x, y: b.y, what: b.k });
      // a direct hit sets a batted bomb off
      if (b.k === 'sutli' && b.batted) for (const r of g.crew) if (r.id !== b.by && r.dead <= 0 && !r.gone && Math.hypot(r.x - b.x, r.y - b.y) < 28 && (b.team < 0 || r.team !== b.team)) b.t = 0;
    } else if (b.k === 'anaar') {
      if (b.lit > 0) {
        // the fountain: a cone of sparks away from the wall
        b.lit -= dt;
        for (const r of g.crew) { if (r.dead > 0 || r.gone || (b.team >= 0 && r.team === b.team && r.id !== b.by && !g.rules.friendly)) continue; const dx = r.x - b.x, dy = r.y - b.y, d = Math.hypot(dx, dy); if (d < 165 && (d < 24 || (dx * b.nx + dy * b.ny) / d > 0.72)) hurt(g, r, 62 * dt * (d < 90 ? 1.35 : 1), b.by, 'anaar'); }
        for (const q of g.beasts) { const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy); if (d < 190 && (dx * b.nx + dy * b.ny) / d > 0.6) hurtBeast(g, q, 90 * dt, b.by); }
        if (b.lit <= 0) { g.ev.push({ k: 'gone', id: b.id, x: b.x, y: b.y }); continue; }
      } else if (b.hp <= 0 && b.t <= 0) { boom(g, b.x + b.nx * 6, b.y + b.ny * 6, 90, 40, b.by, 'anaar'); continue; }
      else if (45 - b.t > 0.7) {
        const near = g.crew.some((r) => r.dead <= 0 && !r.gone && r.id !== b.by && r.safe <= 0 && (b.team < 0 || r.team !== b.team) && Math.hypot(r.x - (b.x + b.nx * 40), r.y - (b.y + b.ny * 40)) < 66 && clear(g.w.f, b.x + b.nx * 8, b.y + b.ny * 8, r.x, r.y)) || g.beasts.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < 90);
        if (near) { b.lit = 1.5; b.t = 99; g.ev.push({ k: 'fountain', x: b.x, y: b.y, nx: b.nx, ny: b.ny }); }
      }
    }
    if (b.t <= 0) {
      if (b.k === 'sutli') boom(g, b.x, b.y, 135, 88, b.by, b.batted ? 'batted' : 'sutli', 'sutli');
      else if (b.k === 'dhuan') { g.clouds.push({ id: ++g.ids, x: b.x, y: b.y - 20, r: 20, t: 8 }); g.ev.push({ k: 'boom', x: b.x, y: b.y, r: 60, what: 'smoke' }); }
      continue;
    }
    if (b.y > g.w.def.h + 50 || Math.abs(b.x) > 1e5) continue;
    keep.push(b);
  }
  g.bombs = keep;
  for (const c of g.clouds) { c.t -= dt; c.r = Math.min(165, c.r + (165 - c.r) * Math.min(1, dt * 3.4)); }
  g.clouds = g.clouds.filter((c) => c.t > 0);
}
/** does smoke hide (x1, y1) from (x0, y0)? */
export function smoky(g: Pick<Game, 'clouds'>, x0: number, y0: number, x1: number, y1: number) {
  for (const c of g.clouds) { const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((c.x - x0) * dx + (c.y - y0) * dy) / L)); if (Math.hypot(x0 + dx * t - c.x, y0 + dy * t - c.y) < c.r * 0.78 && c.t > 0.8) return true; }
  return false;
}

const pickOf = <T,>(f: () => number, list: [T, number][]): T => { let s = 0; for (const q of list) s += q[1]; let k = f() * s; for (const q of list) if ((k -= q[1]) <= 0) return q[0]; return list[0][0]; };
function rollItem(g: Game, tier: 1 | 2 | 3): Item {
  const f = g.f, tapes = g.rules.tapes, any = (n: 1 | 2) => { const c = LK.filter((k) => LAUNCHERS[k].tier === n && k !== g.rules.start); return c[Math.floor(f() * c.length)]; };
  if (g.rules.batsOnly) return pickOf<Item>(f, [[{ t: 'oil' }, 3], [{ t: 'steam' }, 3], [{ t: 'tawa' }, 2]]);
  if (tier === 3) return { t: 'launcher', k: any(f() < 0.6 ? 2 : 1), tape: tapes ? TK[Math.floor(f() * TK.length)] : null };
  if (tier === 2) return { t: 'launcher', k: any(2), tape: tapes && f() < 0.25 ? TK[Math.floor(f() * TK.length)] : null };
  return pickOf<Item>(f, [
    [{ t: 'launcher', k: any(1), tape: tapes && f() < 0.12 ? TK[Math.floor(f() * TK.length)] : null }, 44],
    [{ t: 'tape', k: TK[Math.floor(f() * TK.length)] }, tapes ? 18 : 0], [{ t: 'oil' }, 13], [{ t: 'steam' }, 6], [{ t: 'tawa' }, 7],
    [{ t: 'gadget', k: 'sutli', n: 2 }, 6], [{ t: 'gadget', k: 'anaar', n: 2 }, 5], [{ t: 'gadget', k: 'dhuan', n: 2 }, 4],
  ]);
}

/** take what is in a crate; asked: the player pressed the button for it. Returns true when it is gone */
export function take(g: Game, r: Robot, c: Crate, asked: boolean): boolean {
  const it = c.item;
  let ok = false, back: Item | null = null;
  if (it.t === 'oil') { if (r.hp < maxHp(r) - 1) { r.hp = Math.min(maxHp(r), r.hp + 55); r.burn = 0; ok = true; } }
  else if (it.t === 'steam') { if (r.boost < 4) { r.boost = 9; r.clog = 0; ok = true; } }
  else if (it.t === 'tawa') { if (r.shield < 30) { r.shield = 60; ok = true; } }
  else if (it.t === 'gadget') { const m = gadMax(r, it.k); if (r.gad[it.k] < m) { r.gad[it.k] = Math.min(m, r.gad[it.k] + it.n); r.last = it.k; ok = true; } }
  else if (it.t === 'tape') {
    const h = r.slots[r.cur];
    if (h && h.tape !== it.k && (!h.tape || asked)) { if (h.tape) back = { t: 'tape', k: h.tape }; h.tape = it.k; if (it.k === 'hopper') { r.reload = 0; h.ammo = Math.min(magOf(h.k, 'hopper'), h.ammo + Math.round(LAUNCHERS[h.k].mag * 0.75)); } else h.ammo = Math.min(h.ammo, magOf(h.k, h.tape)); ok = true; }
  } else {
    const same = r.slots.find((h) => h?.k === it.k), L = LAUNCHERS[it.k];
    const fresh: Held = { k: it.k, tape: it.tape, ammo: it.ammo ?? magOf(it.k, it.tape), spare: it.spare ?? L.spare };
    if (same) {
      // the same launcher again: its shots, and its tape if yours has none
      if (same.spare < L.spare * 1.5 || (it.tape && !same.tape)) { same.spare = Math.min(Math.round(L.spare * 1.5), same.spare + fresh.spare + fresh.ammo); if (it.tape && !same.tape) same.tape = it.tape; ok = true; }
    } else {
      const slot: 0 | 1 | null = r.slots[0] === null ? 0 : r.slots[1] === null ? 1 : null;
      if (slot !== null) { r.slots[slot] = fresh; if (r.slots[r.cur]?.k === 'goti' || !r.slots[r.cur]) { r.cur = slot; r.reload = 0; r.burst = 0; r.spin = 0; r.swapT = 0.2; } ok = true; }
      else if (asked) {
        const old = r.slots[r.cur]!;
        if (old.k !== 'goti') back = { t: 'launcher', k: old.k, tape: old.tape, ammo: old.ammo, spare: old.spare };
        r.slots[r.cur] = fresh; r.reload = 0; r.burst = 0; r.spin = 0; r.swapT = 0.2; ok = true;
      }
    }
  }
  if (!ok) return false;
  r.loot++;
  g.ev.push({ k: 'pick', id: r.id, item: it, x: c.x, y: c.y });
  if (back) g.crates.push({ id: ++g.ids, x: r.x, y: r.y - 10, vx: -r.face * 90, vy: -200, item: back, spot: -1, life: 14, rest: false, chute: false });
  return true;
}

function moveCrates(g: Game, dt: number) {
  const { def } = g.w;
  def.spots.forEach((s, i) => {
    if (g.refill[i] === Infinity) return;
    g.refill[i] -= dt * g.rules.crates;
    if (g.refill[i] <= 0) { g.refill[i] = Infinity; g.crates.push({ id: ++g.ids, x: s[0], y: s[1], vx: 0, vy: 0, item: rollItem(g, s[2]), spot: i, life: Infinity, rest: true, chute: false }); }
  });
  // now and then a kite lets a special crate down on a parachute
  g.sky -= dt * g.rules.crates;
  if (g.sky <= 0 && !g.lesson) {
    g.sky = 34 + g.f() * 14;
    const x = 200 + g.f() * (def.w - 400);
    g.crates.push({ id: ++g.ids, x, y: -30, vx: (g.f() - 0.5) * 30, vy: 90, item: rollItem(g, 3), spot: -1, life: 60, rest: false, chute: true });
    g.ev.push({ k: 'crate', x, y: 40, sky: true });
  }
  for (const r of g.crew) r.near = -1;
  const keep: Crate[] = [];
  for (const c of g.crates) {
    if (!c.rest) {
      if (c.chute) { c.x += c.vx * dt; c.y += c.vy * dt; if (dist(g.w.f, c.x, c.y + 16) < 2 || (def.water !== undefined && c.y > def.water)) c.chute = false; }
      else { const h = bounceBall(g, c, 14, 0.25, dt); if (h && Math.hypot(c.vx, c.vy) < 40) c.rest = !(def.movers || []).some((m) => Math.abs(moverAt(m, g.t).y - c.y - 14) < 4); }
    }
    c.life -= dt;
    let gone = c.life <= 0 || c.y > def.h + 60;
    for (const r of g.crew) {
      if (gone) break;
      if (r.dead > 0 || r.gone || r.ai < 0 || Math.abs(r.x - c.x) > 36 || Math.abs(r.y - c.y) > 44) continue;
      if (take(g, r, c, !!(bits(r.inp) & ~r.prev & 16))) gone = true;
      else if ((c.item.t === 'launcher' || c.item.t === 'tape') && r.near < 0) r.near = c.id;
    }
    if (gone) { if (c.spot >= 0) g.refill[c.spot] = def.spots[c.spot][2] === 2 ? 26 : 15 + g.f() * 7; } else keep.push(c);
  }
  // take() may have added what was put down
  for (const c of g.crates) if (c.id > g.seen && !keep.includes(c)) keep.push(c);
  g.crates = keep;
}

export function dropKite(g: Game) {
  const k = g.kite!;
  const r = by(g, k.by);
  g.ev.push({ k: 'kite', what: 'drop', id: k.by });
  if (r) { k.x = r.x; k.y = r.y - 40; k.vx = r.vx * 0.4; }
  k.by = -1; k.vy = -170; k.idle = 0;
}
function moveKite(g: Game, dt: number) {
  const k = g.kite;
  if (!k) return;
  const [hx, hy] = g.w.def.kite;
  if (k.by >= 0) {
    const r = g.crew[k.by];
    if (r.dead > 0 || r.gone) { dropKite(g); return; }
    k.x = r.x; k.y = r.y - 60;
    const s = Math.floor(r.score);
    r.score += dt;
    if (Math.floor(r.score) !== s && r.team >= 0) g.team[r.team]++;
    return;
  }
  k.idle += dt;
  k.vx += (Math.sin(g.t * 0.9) * 60 - k.vx) * dt; k.vy += (Math.cos(g.t * 1.3) * 26 - k.vy) * dt * 1.5;
  const d = dist(g.w.f, k.x, k.y);
  if (d < 40) { const [nx, ny] = normal(g.w.f, k.x, k.y); k.vx += nx * 900 * dt; k.vy += ny * 900 * dt; }
  if (k.idle > 13 || k.y < 60) { k.vx += (hx - k.x) * dt * 2; k.vy += (hy - k.y) * dt * 2; if (k.idle > 18) { k.x = hx; k.y = hy; k.vx = k.vy = 0; k.idle = 0; g.ev.push({ k: 'kite', what: 'home', id: -1 }); } }
  k.x += k.vx * dt; k.y += k.vy * dt;
  for (const r of g.crew) if (r.dead <= 0 && !r.gone && r.ai >= 0 && Math.hypot(r.x - k.x, r.y - k.y) < 52) { k.by = r.id; g.ev.push({ k: 'kite', what: 'grab', id: r.id }); break; }
}

// ------------------------------------------------------------------ Night Siege
export function hurtBeast(g: Game, b: Beast, d: number, from: number) {
  if (b.hp <= 0 || g.mirror) return;
  b.hp -= d * g.rules.damage; b.hurt = 0.12;
  const a = by(g, from), def = CREATURES[b.k];
  if (a) a.dealt += Math.min(d, b.hp + d);
  if (b.hp > 0) { if (b.k === 'haathi' && g.f() < 0.12) g.ev.push({ k: 'beast', b: b.k, x: b.x, y: b.y, what: 'hurt' }); return; }
  g.ev.push({ k: 'beast', b: b.k, x: b.x, y: b.y, what: 'out' });
  g.points += def.pts;
  if (a) { a.kos++; a.score += def.pts; a.streak++; }
  if (b.k === 'chuha') boom(g, b.x, b.y, 72, def.dmg, -1, 'beast', 'spark');
  if (b.k === 'haathi') { boom(g, b.x, b.y, 150, 0, -1, 'beast', 'sutli'); for (let i = 0; i < 3; i++) g.crates.push({ id: ++g.ids, x: b.x + (i - 1) * 40, y: b.y, vx: (i - 1) * 130, vy: -260, item: i === 1 ? { t: 'oil' } : rollItem(g, 3), spot: -1, life: 40, rest: false, chute: false }); }
  else if (g.f() < 0.07) g.crates.push({ id: ++g.ids, x: b.x, y: b.y, vx: 0, vy: -150, item: pickOf<Item>(g.f, [[{ t: 'oil' }, 3], [{ t: 'gadget', k: 'sutli', n: 2 }, 2], [{ t: 'steam' }, 1]]), spot: -1, life: 14, rest: false, chute: false });
}

export function waveOf(n: number, players: number): CreatureK[] {
  const k = 0.65 + players * 0.35, out: CreatureK[] = [], add = (c: CreatureK, m: number) => { for (let i = 0; i < Math.round(m * k); i++) out.push(c); };
  add('machhar', 4 + n * 1.5);
  if (n >= 2) add('chuha', 1 + n * 0.9);
  if (n >= 3) add('kauwa', Math.floor(n / 2));
  if (n % 5 === 0) for (let i = 0; i < Math.ceil(n / 10); i++) out.unshift('haathi');
  return out;
}

function siege(g: Game, dt: number) {
  const { def, f } = g.w, up = g.crew.filter((r) => r.dead <= 0 && !r.gone);
  if (g.rest > 0) {
    g.rest -= dt;
    if (g.rest <= 0) { g.wave++; const n = g.crew.filter((r) => !r.gone).length, all = waveOf(g.wave, n), boss = all.filter((k) => k === 'haathi'), more = all.filter((k) => k !== 'haathi'); for (let i = more.length - 1; i > 0; i--) { const j = Math.floor(g.f() * (i + 1)); [more[i], more[j]] = [more[j], more[i]]; } g.queue = [...boss, ...more]; g.queueT = 0.5; g.ev.push({ k: 'wave', n: g.wave, what: 'start' }); }
  } else if (g.queue.length) {
    g.queueT -= dt;
    if (g.queueT <= 0 && g.beasts.length < 26) {
      g.queueT = Math.max(0.22, 1.15 - g.wave * 0.06);
      const k = g.queue.shift()!, c = CREATURES[k];
      let x = 0, y = 0;
      if (k === 'chuha') { const far = def.spawns.filter((p) => up.every((r) => Math.hypot(r.x - p[0], r.y - p[1]) > 380)), p = (far.length ? far : def.spawns)[Math.floor(g.f() * (far.length || def.spawns.length))]; x = p[0]; y = p[1]; }
      else { x = g.f() < 0.5 ? 120 + g.f() * 300 : def.w - 120 - g.f() * 300; y = k === 'haathi' ? -90 : 40 + g.f() * 160; if (dist(f, x, y) < 30) y = 40; }
      const hp = c.hp * (k === 'haathi' ? 0.55 + g.wave * 0.07 + up.length * 0.22 : 1 + g.wave * 0.035);
      g.beasts.push({ id: ++g.ids, k, x, y, vx: 0, vy: 0, hp, max: hp, t: g.f() * 9, cool: 1 + g.f() * 2, face: 1, hurt: 0, path: [], pathT: 0, stuck: 0 });
      g.ev.push({ k: 'beast', b: k, x, y, what: 'in' });
    }
  } else if (!g.beasts.length) {
    g.rest = 9; g.points += 50 * g.wave; g.ev.push({ k: 'wave', n: g.wave, what: 'clear' });
    for (const r of g.crew) { if (r.gone) continue; if (r.dead > 0) revive(g, r); else r.hp = Math.min(maxHp(r), r.hp + 40); r.score += 20; }
    if (g.wave % 3 === 0) g.spares++;
  }
  if (g.phase === 'play' && !up.length && g.crew.every((r) => r.gone || r.dead > 60)) finish(g);
}

// ------------------------------------------------------------------ the clock
/** called by the computer player module so the engine does not depend on it */
export type Brain = (g: Game, r: Robot, dt: number) => Input;
export type BeastBrain = (g: Game, b: Beast, dt: number) => void;
let brain: Brain = (_g, r) => ({ ...REST, aim: r.aim }), beastBrain: BeastBrain = () => {};
export const setBrains = (a: Brain, b: BeastBrain) => { brain = a; beastBrain = b; };

export function finish(g: Game) {
  if (g.phase === 'over') return;
  g.phase = 'over'; g.phaseT = 0; g.ev.push({ k: 'over' });
  if (g.rules.mode === 'siege') { g.win = []; return; }
  if (g.rules.teams) { const [a, b] = g.team; g.win = a === b ? g.crew.map((r) => r.id) : g.crew.filter((r) => r.team === (a > b ? 0 : 1)).map((r) => r.id); return; }
  const top = Math.max(...g.crew.filter((r) => !r.gone).map((r) => Math.floor(r.score)));
  g.win = g.crew.filter((r) => !r.gone && Math.floor(r.score) === top).map((r) => r.id);
}

export function step(g: Game, dt = TICK) {
  g.t += dt; g.tick++; g.seen = g.ids;
  if (g.phase === 'ready') { g.phaseT -= dt; if (g.phaseT <= 0) { g.phase = 'play'; g.phaseT = 0; g.ev.push({ k: 'go' }); } }
  else g.phaseT += dt;
  if (g.gongT > 0) g.gongT -= dt;
  const def = g.w.def, live = g.phase === 'play';
  // the express: a bell, then the train
  const tr = def.train;
  if (tr) { const due = trainDue(tr, g.t), was = due + dt; if (due <= 3.4 && was > 3.4) g.ev.push({ k: 'bell' }); if (due > tr.every - dt - 1e-6 || (g.t >= tr.first && g.t - dt < tr.first)) g.ev.push({ k: 'train' }); }
  const train = tr ? trainAt(tr, def.w, g.t) : null;

  for (const r of g.crew) {
    if (r.gone) continue;
    r.calm += dt; r.lastT += dt; r.koT += dt;
    if (r.dead > 0) { r.dead -= dt; if (r.dead <= 0 && g.phase !== 'over') revive(g, r); else if (g.phase === 'over') r.dead = Math.max(r.dead, 0.01); continue; }
    const inp = r.ai > 0 ? brain(g, r, dt) : r.inp;
    if (r.ai > 0) r.inp = inp;
    const use = live ? inp : { ...REST, aim: inp.aim };
    if (r.dashCd <= 0 && use.dash) r.batHit = r.batT > 0 ? r.batHit : [];
    moveRobot(g, r, use, dt);
    if (!r.ground) r.air += dt;
    if (r.safe > 0) r.safe -= dt;
    if (r.tossCd > 0) r.tossCd -= dt;
    if (live) {
      const press = bits(use) & ~r.prev;
      if (use.bat && r.batCd <= 0) { r.batT = 0.2; r.batCd = 0.55; r.batHit = []; r.reload = 0; r.burst = 0; r.safe = 0; g.ev.push({ k: 'bat', id: r.id, a: r.aim }); }
      if (r.batT <= 0) useLauncher(g, r, use, dt);
      if (press & 2) r.tossQ = 0.25;
      if (r.tossQ > 0) { r.tossQ -= dt; if (r.tossCd <= 0) { r.tossQ = 0; toss(g, r); } }
      swing(g, r, dt);
      ram(g, r);
      // chilli burns until you find water; dents knock themselves out after a quiet while
      if (r.burn > 0) { r.burn = r.wet ? 0 : r.burn - dt; hurt(g, r, 6 * dt, r.burnBy, 'mirchi'); }
      else if (r.calm > 5.5 && r.hp < maxHp(r)) r.hp = Math.min(maxHp(r), r.hp + 11 * dt);
      if (train && r.dead <= 0 && r.x > train.x0 - 10 && r.x < train.x1 + 10 && r.y + FEET > tr!.y + 14 && r.y - 24 < tr!.y + tr!.h) { r.vx = train.dir * 900; r.vy = -420; if (r.safe <= 0) knockOut(g, r, -1, 'train'); }
    }
    r.prev = bits(use);
  }
  // robots do not stand inside each other
  for (let i = 0; i < g.crew.length; i++) for (let j = i + 1; j < g.crew.length; j++) {
    const a = g.crew[i], b = g.crew[j];
    if (a.dead > 0 || b.dead > 0 || a.gone || b.gone) continue;
    const dx = b.x - a.x, dy = (b.y - a.y) * 0.6, d = Math.hypot(dx, dy);
    if (d < 24 && d > 0.01) { const k = ((24 - d) / d) * 7 * dt; a.vx -= dx * k * 60; b.vx += dx * k * 60; }
  }
  moveShots(g, dt);
  moveBombs(g, dt);
  moveCrates(g, dt);
  if (live) moveKite(g, dt);
  // the gong's wave throws everyone it passes
  for (const w of g.waves) {
    w.r += 980 * dt;
    for (const r of g.crew) { const dx = r.x - w.x, dy = r.y - w.y, d = Math.hypot(dx, dy) || 1; if (r.dead <= 0 && !w.hit.includes(r.id) && d < w.r && d > w.r - 60) { w.hit.push(r.id); const k = 1 - (w.r / w.max) * 0.6; r.vx += (dx / d) * w.push * k; r.vy += (dy / d) * w.push * k - 130; r.ground = false; } }
  }
  g.waves = g.waves.filter((w) => w.r < w.max);
  if (g.rules.mode === 'siege' && live) siege(g, dt);
  for (const b of g.beasts) { b.t += dt; if (b.hurt > 0) b.hurt -= dt; beastBrain(g, b, dt); }
  if (g.beasts.length) g.beasts = g.beasts.filter((b) => b.hp > 0);
  // has somebody won?
  if (live && g.rules.mode !== 'siege' && !g.lesson) {
    const top = g.rules.teams ? Math.max(...g.team) : Math.max(...g.crew.map((r) => r.score));
    if ((g.rules.target > 0 && top >= g.rules.target) || (g.rules.minutes > 0 && g.phaseT >= g.rules.minutes * 60)) finish(g);
  }
}
/** seconds left on the clock, or −1 when there is no time limit */
export const timeLeft = (g: Game) => (g.rules.minutes > 0 && g.rules.mode !== 'siege' && !g.lesson ? Math.max(0, g.rules.minutes * 60 - (g.phase === 'ready' ? 0 : g.phase === 'over' ? g.rules.minutes * 60 : g.phaseT)) : -1);

// ------------------------------------------------------------------ end-of-match titles
export function titles(g: Game): { id: number; name: string; text: string }[] {
  const c = g.crew.filter((r) => r.ai >= 0 && !r.gone), out: { id: number; name: string; text: string }[] = [];
  const top = (name: string, f: (r: Robot) => number, min: number, text: (v: number) => string) => { let b: Robot | null = null; for (const r of c) if (f(r) >= min && (!b || f(r) > f(b))) b = r; if (b && !out.some((o) => o.id === b!.id && out.length > c.length)) out.push({ id: b.id, name, text: text(f(b)) }); };
  top('Hawai Jahaaz', (r) => r.air, 30, (v) => `${Math.round(v)} seconds in the air`);
  top('Phataka Raja', (r) => r.bombs, 2, (v) => `${v} knockouts with things that go bang`);
  top('Sixer King', (r) => r.six, 1, (v) => `${v} batted back`);
  top('Pakka Nishana', (r) => (r.fired > 25 ? (r.hits / r.fired) * 100 : 0), 22, (v) => `${Math.round(Math.min(99, v))}% of shots on target`);
  top('Kabaadiwala', (r) => r.loot, 6, (v) => `${v} crates emptied`);
  top('Josh', (r) => r.best, 3, (v) => `${v} knockouts without going down`);
  top('Dost', (r) => r.assists, 2, (v) => `${v} assists`);
  return out;
}
