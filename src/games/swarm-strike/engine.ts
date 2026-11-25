/** Swarm Strike — rules and simulation for a vertically scrolling shoot-'em-up against an armada of
 *  space insects. Five stages, each with scripted waves, a few mid-sized brutes and a giant insect
 *  boss. The main gun powers up to level 5; coloured capsules give a side weapon (spread shot, laser
 *  or homing missiles) that also levels up; bombs clear the screen. Deterministic for a seed. */
import { STAGES, type WaveDef } from './stages';

export const W = 360, H = 480;
export type Theme = 'orbit' | 'belt' | 'moon' | 'burrow' | 'nest';
export type BossKind = 'queen' | 'ironshell' | 'widow' | 'empress' | 'hivemind';
export type FoeKind = 'drone' | 'wasp' | 'beetle' | 'spider' | 'mantis' | 'carrier' | 'turret' | 'spiderling' | 'juggernaut' | 'pod' | BossKind;
export type Move = 'down' | 'sine' | 'sweepL' | 'sweepR' | 'dive' | 'hover' | 'sideL' | 'sideR' | 'vee' | 'ground' | 'chase' | 'crawl' | 'orbit' | 'boss';
export type ItemKind = 'P' | 'S' | 'L' | 'M' | 'bomb' | 'shield' | 'life' | 'medal';
export type Sub = 'S' | 'L' | 'M' | null;

export interface Ship { x: number; y: number; vx: number; lives: number; bombs: number; power: number; sub: Sub; subLv: number; shield: boolean; inv: number; dead: number; cool: number; subCool: number; bombT: number; laser: number; bombHeld: boolean }
export interface Foe {
  id: number; k: FoeKind; x: number; y: number; vx: number; vy: number; hp: number; max: number; r: number; mv: Move; ox: number; oy: number; tt: number; spd: number;
  fire: number; form: number; drop?: ItemKind; boss: boolean; mid: boolean; flash: number; ang: number; phase: number; hold: number; parent: number; entered: boolean; pts: number; a: number; b: number;
}
export interface Bullet { x: number; y: number; vx: number; vy: number; r: number; k: 'orb' | 'needle' | 'web' | 'big'; acc: number }
export interface Beam { x: number; y: number; ang: number; warn: number; life: number; w: number; owner: number }
export interface Shot { x: number; y: number; vx: number; vy: number; dmg: number; k: 'main' | 'spread' | 'missile'; t: number; tgt: number }
export interface Item { x: number; y: number; vx: number; vy: number; k: ItemKind; t: number }
export interface Fx { k: 'boom' | 'big' | 'huge' | 'hit' | 'text' | 'bomb' | 'pick'; x: number; y: number; text?: string; c?: string }
export interface Input { dx: number; dy: number; fire: boolean; bomb: boolean; focus: boolean; drag?: { x: number; y: number } }
interface Pending { at: number; f: Foe }
interface Form { left: number; killed: number; n: number }

export interface Game {
  stage: number; diff: number; t: number; clock: number; scroll: number; ship: Ship;
  foes: Foe[]; bullets: Bullet[]; beams: Beam[]; shots: Shot[]; items: Item[]; pending: Pending[];
  next: number; phase: 'play' | 'warning' | 'boss' | 'clear' | 'over'; phaseT: number; boss: Foe | null;
  score: number; medal: number; extend: number; events: string[]; fx: Fx[]; ids: number; seed: number;
  forms: Map<number, Form>; misses: number; stageMisses: number; kills: number; bonus: number; continues: number;
}

// ------------------------------------------------------------------ data
const SIZE: Record<FoeKind, [hp: number, r: number, pts: number]> = {
  drone: [2, 10, 100], wasp: [3, 11, 150], beetle: [16, 16, 500], spider: [22, 16, 800], mantis: [30, 17, 1200], carrier: [42, 22, 2000], turret: [10, 13, 300],
  spiderling: [1, 7, 50], juggernaut: [320, 34, 10000], pod: [110, 15, 3000],
  queen: [1100, 44, 30000], ironshell: [1500, 50, 40000], widow: [1800, 44, 50000], empress: [2100, 46, 60000], hivemind: [2400, 52, 100000],
};
export const BOSSES: BossKind[] = ['queen', 'ironshell', 'widow', 'empress', 'hivemind'];
export const BOSS_NAME: Record<BossKind, string> = { queen: 'HORNET QUEEN', ironshell: 'IRONSHELL', widow: 'THE WIDOW', empress: 'MANTIS EMPRESS', hivemind: 'HIVE MIND' };
const MEDALS = [100, 200, 500, 1000, 2000, 5000];
const SHIP_R = 3, SPEED = 200;

function rng(g: Game) { let t = (g.seed = (g.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export function newShip(): Ship {
  return { x: W / 2, y: H - 60, vx: 0, lives: 3, bombs: 3, power: 1, sub: null, subLv: 0, shield: false, inv: 2, dead: 0, cool: 0, subCool: 0, bombT: 0, laser: 0, bombHeld: false };
}
/** start a stage; pass the previous game to carry the ship, score and medals over */
export function newGame(stage = 0, diff = 1, seed = 1, prev?: Game): Game {
  const g: Game = {
    stage, diff, t: 0, clock: 0, scroll: 0, ship: prev ? { ...prev.ship, x: W / 2, y: H - 60, inv: 2, dead: 0, laser: 0, bombT: 0 } : newShip(),
    foes: [], bullets: [], beams: [], shots: [], items: [], pending: [], next: 0, phase: 'play', phaseT: 0, boss: null,
    score: prev?.score ?? 0, medal: prev?.medal ?? 0, extend: prev?.extend ?? 50000, events: [], fx: [], ids: 1, seed: (seed * 2654435761) | 0,
    forms: new Map(), misses: prev?.misses ?? 0, stageMisses: 0, kills: prev?.kills ?? 0, bonus: 0, continues: prev?.continues ?? 3,
  };
  return g;
}

function make(g: Game, k: FoeKind, x: number, y: number, mv: Move, o: Partial<Foe> = {}): Foe {
  const [hp, r, pts] = SIZE[k];
  const boss = BOSSES.includes(k as BossKind);
  const scale = boss || k === 'juggernaut' || k === 'pod' ? 0.85 + 0.15 * g.diff : 1;
  return { id: g.ids++, k, x, y, vx: 0, vy: 0, hp: Math.round(hp * scale), max: Math.round(hp * scale), r, mv, ox: x, oy: y, tt: 0, spd: 60, fire: 1 + rng(g) * 1.5, form: 0, boss, mid: k === 'juggernaut', flash: 0, ang: 0, phase: 0, hold: 3.5, parent: 0, entered: false, pts, a: 0, b: 0, ...o };
}

/** queue the enemies of one scripted wave */
function spawnWave(g: Game, w: WaveDef) {
  const [, k, mv, n, x, o = {}] = w;
  const form = g.ids;
  g.forms.set(form, { left: n, killed: 0, n });
  const gap = o.gap ?? (mv === 'dive' || mv === 'chase' ? 0.45 : 0.32);
  const sideBySide = mv === 'hover' || mv === 'ground' || mv === 'vee' || (mv === 'down' && n > 1 && o.spread);
  for (let i = 0; i < n; i++) {
    let fx = x, fy = -24, at = g.clock + i * gap;
    if (sideBySide) {
      at = g.clock;
      if (mv === 'vee') { const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1; fx = x + (i === 0 ? 0 : side * row * 26); fy = -24 - row * 22; }
      else { const sp = o.spread ?? 100; fx = n === 1 ? x : x - (sp * (n - 1)) / 2 + sp * i; }
      if (mv === 'ground') fy = -30;
    }
    if (x < 0) fx = 30 + rng(g) * (W - 60);
    if (mv === 'sideL') { fx = -20; fy = o.y ?? 100; }
    if (mv === 'sideR') { fx = W + 20; fy = o.y ?? 100; }
    const f = make(g, k, fx, fy, mv, { form, spd: o.spd ?? (mv === 'down' ? 70 : mv === 'sine' ? 75 : mv === 'vee' ? 65 : mv === 'sideL' || mv === 'sideR' ? 110 : 90), oy: o.y ?? (mv === 'hover' ? 110 : mv === 'dive' ? 130 : fy), hold: o.hold ?? 3.5, drop: o.drop });
    if (mv === 'vee') f.oy = fy;
    g.pending.push({ at, f });
  }
}

// ------------------------------------------------------------------ helpers
const aimAt = (g: Game, x: number, y: number) => Math.atan2(g.ship.y - y, g.ship.x - x);
function bullet(g: Game, x: number, y: number, ang: number, sp: number, k: Bullet['k'] = 'orb', acc = 0) {
  const s = sp * (0.8 + 0.2 * g.diff);
  const r = k === 'big' ? 7 : k === 'web' ? 6 : k === 'needle' ? 3 : 4;
  g.bullets.push({ x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s, r, k, acc });
}
function fan(g: Game, x: number, y: number, n: number, spread: number, sp: number, centre = aimAt(g, x, y), k: Bullet['k'] = 'orb') {
  for (let i = 0; i < n; i++) bullet(g, x, y, centre + (n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1)), sp, k);
}
function ring(g: Game, x: number, y: number, n: number, sp: number, off = 0, k: Bullet['k'] = 'orb') {
  for (let i = 0; i < n; i++) bullet(g, x, y, off + (i * Math.PI * 2) / n, sp, k);
}
/** how much busier the shooting gets: by difficulty and as the stages go on */
const busy = (g: Game) => (0.75 + 0.25 * g.diff) * (1 + g.stage * 0.08);
const say = (g: Game, x: number, y: number, text: string, c = '#ffe066') => g.fx.push({ k: 'text', x, y, text, c });

function addScore(g: Game, n: number) {
  g.score += n;
  while (g.score >= g.extend) { g.ship.lives++; g.extend += g.extend < 100000 ? 100000 : 150000; g.events.push('extend'); say(g, W / 2, H / 2, 'EXTRA SHIP', '#7ee787'); }
}
function drop(g: Game, x: number, y: number, k: ItemKind) { g.items.push({ x, y, vx: (rng(g) - 0.5) * 30, vy: -60, k, t: 0 }); }

function kill(g: Game, f: Foe) {
  if (f.hp <= -999) return;
  f.hp = -999;
  g.kills++;
  addScore(g, f.pts);
  const big = f.boss || f.mid || f.k === 'carrier' || f.k === 'pod';
  g.fx.push({ k: f.boss ? 'huge' : big || f.r >= 16 ? 'big' : 'boom', x: f.x, y: f.y, c: f.k });
  g.events.push(f.boss ? 'bossdie' : big ? 'bigkill' : 'kill');
  if (f.drop) drop(g, f.x, f.y, f.drop);
  else if (f.k === 'carrier' || f.mid) drop(g, f.x, f.y, (['P', 'S', 'L', 'M'] as ItemKind[])[Math.floor(rng(g) * 4)]);
  else if (!f.boss && rng(g) < 0.012) drop(g, f.x, f.y, rng(g) < 0.6 ? 'bomb' : 'shield');
  const form = g.forms.get(f.form);
  if (form) { form.left--; form.killed++; if (form.left === 0 && form.killed === form.n && form.n >= 4) { drop(g, f.x, f.y, 'medal'); } }
  if (f.k === 'pod' && g.boss) { const pods = g.foes.filter((p) => p.k === 'pod' && p.hp > 0 && p !== f).length; if (pods === 0) { say(g, g.boss.x, g.boss.y + 60, 'THE CORE IS EXPOSED', '#ff7b72'); g.events.push('warning'); } }
  if (f.boss) {
    g.phase = 'clear'; g.phaseT = 0; g.bullets = []; g.beams = [];
    for (const o of g.foes) if (o !== f && o.hp > 0) { o.hp = -999; g.fx.push({ k: 'boom', x: o.x, y: o.y }); }
    const noMiss = g.stageMisses === 0;
    g.bonus = 10000 * (g.stage + 1) + (noMiss ? 20000 : 0);
    addScore(g, g.bonus);
  }
}
function damage(g: Game, f: Foe, n: number) {
  if (f.hp <= 0 || !f.entered) return;
  if (f.k === 'hivemind') { const pods = g.foes.filter((p) => p.k === 'pod' && p.hp > 0).length; n *= pods >= 3 ? 0.15 : pods > 0 ? 0.4 : 1; }
  f.hp -= n; f.flash = 0.06;
  if (f.hp <= 0) kill(g, f);
}

function hitShip(g: Game) {
  const s = g.ship;
  if (s.inv > 0 || s.dead > 0 || s.bombT > 0) return;
  if (s.shield) { s.shield = false; s.inv = 1.2; g.events.push('shield'); g.fx.push({ k: 'hit', x: s.x, y: s.y, c: 'shield' }); return; }
  s.dead = 1.4; s.lives--; g.misses++; g.stageMisses++; g.events.push('die'); g.fx.push({ k: 'big', x: s.x, y: s.y, c: 'ship' });
  g.medal = 0;
  // lose a level of power, and scatter some of it to pick up again
  if (s.power > 1) { s.power--; drop(g, s.x, s.y, 'P'); }
  if (s.sub) { s.subLv--; if (s.subLv <= 0) { drop(g, s.x, s.y, s.sub); s.sub = null; s.subLv = 0; } }
  s.laser = 0;
  if (s.lives < 0) { g.phase = 'over'; g.phaseT = 0; g.events.push('over'); }
}

function useBomb(g: Game) {
  const s = g.ship;
  if (s.bombs <= 0 || s.dead > 0 || s.bombT > 0) return;
  s.bombs--; s.bombT = 2.4; g.events.push('bomb'); g.fx.push({ k: 'bomb', x: s.x, y: s.y });
  addScore(g, g.bullets.length * 10);
  g.bullets = []; g.beams = [];
  for (const f of g.foes) if (f.hp > 0 && f.entered) damage(g, f, f.boss ? 60 : f.mid ? 80 : 45);
}

function pickup(g: Game, it: Item) {
  const s = g.ship;
  g.events.push(it.k === 'medal' ? 'medal' : 'item');
  g.fx.push({ k: 'pick', x: it.x, y: it.y, c: it.k });
  switch (it.k) {
    case 'P': if (s.power < 5) { s.power++; say(g, it.x, it.y - 12, s.power === 5 ? 'MAX POWER' : 'POWER UP'); g.events.push('power'); } else { addScore(g, 2000); say(g, it.x, it.y - 12, '2000'); } break;
    case 'S': case 'L': case 'M': {
      if (s.sub === it.k) { if (s.subLv < 3) { s.subLv++; g.events.push('power'); } else addScore(g, 2000); }
      else { s.sub = it.k; s.subLv = Math.max(1, s.subLv); g.events.push('power'); }
      say(g, it.x, it.y - 12, ({ S: 'SPREAD', L: 'LASER', M: 'MISSILES' } as Record<string, string>)[it.k] + ' ' + s.subLv);
      break;
    }
    case 'bomb': s.bombs = Math.min(6, s.bombs + 1); say(g, it.x, it.y - 12, 'BOMB'); break;
    case 'shield': s.shield = true; say(g, it.x, it.y - 12, 'SHIELD'); break;
    case 'life': s.lives++; say(g, it.x, it.y - 12, '1UP', '#7ee787'); break;
    case 'medal': { const v = MEDALS[Math.min(MEDALS.length - 1, g.medal)]; addScore(g, v); g.medal++; say(g, it.x, it.y - 12, String(v), '#ffd33d'); break; }
  }
}

// ------------------------------------------------------------------ the player's guns
function shoot(g: Game, fire: boolean, dt: number) {
  const s = g.ship;
  s.cool -= dt; s.subCool -= dt;
  s.laser = fire && s.sub === 'L' ? Math.min(1, s.laser + dt * 6) : Math.max(0, s.laser - dt * 8);
  if (!fire) return;
  if (s.cool <= 0) {
    s.cool = 0.075;
    const pat: [number, number][] = [
      [[-5, 0], [5, 0]],
      [[-5, 0], [5, 0], [-12, -0.05], [12, 0.05]],
      [[-4, 0], [4, 0], [-11, -0.05], [11, 0.05], [0, 0]],
      [[-4, 0], [4, 0], [-11, -0.06], [11, 0.06], [-17, -0.12], [17, 0.12]],
      [[-4, 0], [4, 0], [-11, -0.05], [11, 0.05], [-17, -0.11], [17, 0.11], [-22, -0.18], [22, 0.18]],
    ][s.power - 1] as [number, number][];
    for (const [ox, a] of pat) g.shots.push({ x: s.x + ox, y: s.y - 14, vx: Math.sin(a) * 640, vy: -Math.cos(a) * 640, dmg: 1, k: 'main', t: 1, tgt: 0 });
    g.events.push('shot');
  }
  if (s.sub === 'S' && s.subCool <= 0) {
    s.subCool = 0.16;
    const angs = [[0.32], [0.26, 0.5], [0.22, 0.42, 0.64]][s.subLv - 1];
    for (const a of angs) for (const sd of [-1, 1]) g.shots.push({ x: s.x + sd * 8, y: s.y - 6, vx: Math.sin(a * sd) * 520, vy: -Math.cos(a * sd) * 520, dmg: 1.2, k: 'spread', t: 1, tgt: 0 });
  }
  if (s.sub === 'M' && s.subCool <= 0) {
    s.subCool = 0.42;
    for (let i = 0; i < s.subLv; i++) { const sd = i % 2 ? 1 : -1; g.shots.push({ x: s.x + sd * (10 + i * 3), y: s.y, vx: sd * (60 + i * 30), vy: -120, dmg: 3, k: 'missile', t: 3, tgt: 0 }); }
    g.events.push('missile');
  }
}

// ------------------------------------------------------------------ enemies
function behave(g: Game, f: Foe, dt: number) {
  const s = g.ship;
  f.tt += dt; f.flash = Math.max(0, f.flash - dt); f.fire -= dt;
  switch (f.mv) {
    case 'down': f.y += f.spd * dt; break;
    case 'sine': f.y += f.spd * dt; f.x = f.ox + Math.sin(f.tt * 2.2) * 52; break;
    case 'vee': f.y += f.spd * dt; f.x = f.ox + Math.sin(f.tt * 1.3) * 24; break;
    case 'sweepL': case 'sweepR': {
      const u = Math.min(1.25, f.tt / (380 / f.spd)), m = f.mv === 'sweepL' ? 1 : -1, x0 = f.ox, x3 = m > 0 ? W + 40 : -40;
      const P = [[x0, -24], [x0, H * 0.62], [m > 0 ? W * 0.78 : W * 0.22, H * 0.62], [x3, H * 0.18]];
      const b = (i: number) => { const v = Math.min(1, u), w = 1 - v; return w * w * w * P[0][i] + 3 * w * w * v * P[1][i] + 3 * w * v * v * P[2][i] + v * v * v * P[3][i]; };
      f.x = b(0) + (u > 1 ? m * (u - 1) * 300 : 0); f.y = b(1) - (u > 1 ? (u - 1) * 200 : 0);
      break;
    }
    case 'dive':
      if (f.y < f.oy && f.a === 0) f.y += 160 * dt;
      else { if (f.a === 0) { f.a = 1; const ang = aimAt(g, f.x, f.y); f.vx = Math.cos(ang) * 210; f.vy = Math.max(80, Math.sin(ang) * 210); } f.x += f.vx * dt; f.y += f.vy * dt; }
      f.ang = Math.atan2(f.vy || 1, f.vx);
      break;
    case 'chase': {
      if (f.tt < 0.01) f.ang = Math.PI / 2;
      if (f.tt < 2.4) { const want = aimAt(g, f.x, f.y); let d = want - f.ang; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; f.ang += Math.max(-3 * dt, Math.min(3 * dt, d)); }
      const sp = 150 + g.stage * 8; f.x += Math.cos(f.ang) * sp * dt; f.y += Math.sin(f.ang) * sp * dt;
      break;
    }
    case 'hover': {
      if (f.tt < 1.3) f.y += (f.oy - f.y) * Math.min(1, dt * 3.2);
      else if (f.tt > 1.3 + f.hold) { f.vy = Math.min(140, f.vy + 90 * dt); f.y += f.vy * dt; }
      if (f.k === 'mantis' || f.k === 'juggernaut') f.x = f.ox + Math.sin(f.tt * (f.mid ? 0.6 : 1.1)) * (f.mid ? 90 : 40);
      break;
    }
    case 'sideL': case 'sideR': f.x += (f.mv === 'sideL' ? 1 : -1) * f.spd * dt; f.y = f.oy + Math.sin(f.tt * 2) * 14 + f.tt * 10; break;
    case 'ground': f.y += STAGES[g.stage].scroll * dt; break;
    case 'crawl': { const ang = aimAt(g, f.x, f.y) + Math.sin(f.tt * 6) * 0.6; f.x += Math.cos(ang) * 70 * dt; f.y += Math.sin(ang) * 70 * dt; if (f.tt > 7) f.y += 200 * dt; break; }
    case 'orbit': {
      const p = g.foes.find((q) => q.id === f.parent);
      if (!p || p.hp <= 0) { f.y += 60 * dt; break; }
      f.a += dt * 0.9; f.x = p.x + Math.cos(f.a) * 86; f.y = p.y + Math.sin(f.a) * 62 + 10;
      f.entered = p.entered;
      break;
    }
    case 'boss': bossMove(g, f, dt); break;
  }
  if (f.boss) f.entered = f.phase > 0;
  else if (!f.entered && f.mv !== 'orbit' && f.y > -f.r * 0.5 && f.x > -f.r && f.x < W + f.r) f.entered = true;
  // shooting
  if (f.fire > 0 || !f.entered || s.dead > 0 || f.y > H * 0.72 || f.y < 8 || g.phase === 'clear') return;
  const k = busy(g);
  switch (f.k) {
    case 'drone': f.fire = (2.2 + rng(g) * 3) / k; if (g.stage > 0 || rng(g) < 0.3) bullet(g, f.x, f.y, aimAt(g, f.x, f.y), 120); break;
    case 'beetle': f.fire = 1.7 / k; fan(g, f.x, f.y + 8, 3, 0.3, 130); break;
    case 'spider': f.fire = 1.5 / k; if (f.tt > 1 && f.tt < 1.3 + f.hold) ring(g, f.x, f.y, g.stage >= 3 ? 14 : 10, 95, f.tt); break;
    case 'mantis': f.fire = 1.1 / k; if ((f.b = 1 - f.b)) fan(g, f.x, f.y + 6, 2, 0.18, 175, undefined, 'needle'); else fan(g, f.x, f.y + 6, 5, 0.9, 120); break;
    case 'carrier': f.fire = 2.6 / k; if (g.stage > 0) { for (const sd of [-1, 1]) g.foes.push(make(g, 'drone', f.x + sd * 16, f.y, 'dive', { entered: true, oy: f.y + 40 })); } else ring(g, f.x, f.y, 8, 80, f.tt); break;
    case 'turret': f.fire = (g.stage >= 3 ? 1.4 : 1.9) / k; f.ang = aimAt(g, f.x, f.y); fan(g, f.x, f.y, g.stage >= 3 ? 2 : 1, 0.12, 140); break;
    case 'pod': f.fire = 1.6 / k; bullet(g, f.x, f.y, aimAt(g, f.x, f.y), 140); break;
    case 'juggernaut': {
      f.fire = 0.9 / k; f.b++;
      if (f.b % 4 === 0) ring(g, f.x, f.y, 16, 100, f.tt * 0.7); else fan(g, f.x, f.y + 20, 5, 0.7, 135);
      break;
    }
    default: if (f.boss) bossFire(g, f);
  }
}

// ------------------------------------------------------------------ bosses
function bossMove(g: Game, f: Foe, dt: number) {
  const enterY = f.k === 'widow' ? 120 : 104;
  if (f.phase === 0) { f.y += (enterY - f.y) * Math.min(1, dt * 1.2); if (f.y > enterY - 6) { f.phase = 1; f.tt = 0; f.fire = 1; } return; }
  const t = f.tt;
  switch (f.k as BossKind) {
    case 'queen': f.x = W / 2 + Math.sin(t * 0.7) * 110; f.y = enterY + Math.sin(t * 1.4) * 22; break;
    case 'ironshell':
      // a charge at the ship now and then, once it is hurt
      if (f.a > 0) { f.a -= dt; f.y = enterY + Math.sin((1 - f.a / 1.6) * Math.PI) * 210; }
      else { f.x += (W / 2 + Math.sin(t * 0.5) * 95 - f.x) * Math.min(1, dt * 2); f.y += (enterY - f.y) * Math.min(1, dt * 3); }
      break;
    case 'widow': f.x = W / 2 + Math.sin(t * 0.6) * 85; f.y = enterY + Math.sin(t * 0.9) * 44; break;
    case 'empress': {
      if (f.a <= 0) { f.a = 2.4; f.ox = 60 + rng(g) * (W - 120); }
      f.a -= dt; f.x += (f.ox - f.x) * Math.min(1, dt * 2.6); f.y = enterY + Math.sin(t * 1.7) * 12;
      break;
    }
    case 'hivemind': f.x = W / 2 + Math.sin(t * 0.4) * 50; f.y = enterY + 6 + Math.sin(t * 0.8) * 14; break;
  }
}
function bossFire(g: Game, f: Foe) {
  const hpf = f.hp / f.max, stage = hpf > 0.66 ? 0 : hpf > 0.33 ? 1 : 2, k = busy(g);
  f.b = (f.b || 0) + 1; // attack counter
  const n = f.b;
  switch (f.k as BossKind) {
    case 'queen':
      f.fire = (stage === 2 ? 0.55 : 0.9) / k;
      fan(g, f.x, f.y + 26, stage ? 7 : 5, 0.9, 130);
      if (n % 5 === 0) for (const sd of [-1, 1]) { const w = make(g, 'wasp', f.x + sd * 40, f.y + 10, 'chase', { entered: true }); g.foes.push(w); }
      if (stage >= 1 && n % 3 === 0) ring(g, f.x, f.y, 14, 90, n * 0.3);
      if (stage === 2) for (let i = 0; i < 6; i++) bullet(g, f.x - 30 + rng(g) * 60, f.y + 36, Math.PI / 2 + (rng(g) - 0.5) * 0.2, 190 + i * 12, 'needle');
      break;
    case 'ironshell':
      f.fire = (stage === 2 ? 0.75 : 1.15) / k;
      for (const sd of [-1, 1]) fan(g, f.x + sd * 30, f.y + 30, 7, 0.9, 120, Math.PI / 2 + sd * 0.25);
      if (n % 2 === 0) for (let i = 0; i < 3; i++) bullet(g, f.x, f.y + 34, aimAt(g, f.x, f.y), 160 + i * 25, 'big');
      if (stage >= 1 && n % 6 === 0 && f.a <= 0) { f.a = 1.6; g.events.push('warning'); }
      if (stage === 2 && n % 3 === 0) ring(g, f.x, f.y, 18, 85, n * 0.2);
      break;
    case 'widow':
      f.fire = (stage === 2 ? 0.7 : 1.1) / k;
      ring(g, f.x, f.y, 16, 90, (n % 2) * (Math.PI / 16));
      if (n % 2 === 0) bullet(g, f.x, f.y + 20, aimAt(g, f.x, f.y), 85, 'web');
      if (stage >= 1 && n % 4 === 0) for (const sd of [-1, 0, 1]) g.foes.push(make(g, 'spiderling', f.x + sd * 26, f.y + 30, 'crawl', { entered: true }));
      if (stage >= 1 && n % 5 === 0) for (let i = 0; i < 24; i++) bullet(g, f.x, f.y, i * 0.55 + n, 70 + i * 3, 'orb');
      break;
    case 'empress':
      f.fire = (stage === 2 ? 0.7 : 1.0) / k;
      for (const sd of [-1, 1]) fan(g, f.x + sd * 34, f.y + 10, 9, 1.1, 125, Math.PI / 2 + sd * 0.45, 'needle');
      if (n % 2 === 0) for (let i = 0; i < 3; i++) bullet(g, f.x, f.y + 30, aimAt(g, f.x, f.y) + (i - 1) * 0.06, 190, 'needle');
      if (stage >= 1 && n % 4 === 0) {
        const a = aimAt(g, f.x, f.y + 24);
        const offs = stage === 2 ? [-0.32, 0.32] : [0];
        for (const o of offs) g.beams.push({ x: f.x, y: f.y + 24, ang: a + o, warn: 0.9, life: 0.8, w: 14, owner: f.id });
        g.events.push('charge');
      }
      break;
    case 'hivemind': {
      const pods = g.foes.filter((p) => p.k === 'pod' && p.hp > 0).length;
      f.fire = (pods ? 0.16 : 0.12) / k;
      // a double spiral, with breaks
      const cyc = n % 40;
      if (cyc < 26) for (const sd of [0, Math.PI]) bullet(g, f.x, f.y, n * 0.27 + sd, 105);
      if (cyc === 30) ring(g, f.x, f.y, 24, 80, n);
      if (cyc === 34 && stage >= 1) ring(g, f.x, f.y, 24, 120, n + 0.13);
      if (stage === 2 && n % 25 === 0) for (const sd of [-1, 1]) g.foes.push(make(g, 'drone', f.x + sd * 50, f.y + 20, 'dive', { entered: true, oy: f.y + 60 }));
      if (!pods && n % 8 === 0) fan(g, f.x, f.y + 30, 5, 0.6, 150);
      break;
    }
  }
}
function spawnBoss(g: Game) {
  const k = BOSSES[g.stage];
  const b = make(g, k, W / 2, -80, 'boss', { entered: false });
  g.boss = b; g.foes.push(b);
  if (k === 'hivemind') for (let i = 0; i < 4; i++) g.foes.push(make(g, 'pod', W / 2, -80, 'orbit', { parent: b.id, a: (i * Math.PI) / 2 }));
}

// ------------------------------------------------------------------ the step
/** advance by dt seconds (at most 1/60) */
export function step(g: Game, dt: number, inp: Input) {
  g.t += dt; g.phaseT += dt;
  const st = STAGES[g.stage], s = g.ship;
  g.scroll += st.scroll * dt;
  if (g.phase === 'over') return;
  // the wave clock stops while a mid-sized brute is around
  const midAlive = g.foes.some((f) => f.mid && f.hp > 0);
  if (g.phase === 'play' && !midAlive) g.clock += dt;
  while (g.phase === 'play' && g.next < st.waves.length && st.waves[g.next][0] <= g.clock) spawnWave(g, st.waves[g.next++]);
  for (let i = g.pending.length - 1; i >= 0; i--) if (g.pending[i].at <= g.clock || midAlive) { g.foes.push(g.pending[i].f); g.pending.splice(i, 1); }
  if (g.phase === 'play' && g.next >= st.waves.length && g.clock > st.length && (g.foes.every((f) => f.hp <= 0 || f.mv === 'ground') || g.clock > st.length + 8)) { g.phase = 'warning'; g.phaseT = 0; g.events.push('warning'); }
  if (g.phase === 'warning' && g.phaseT > 2.6) { g.phase = 'boss'; g.phaseT = 0; spawnBoss(g); }
  // the ship
  if (s.dead > 0) {
    s.dead -= dt;
    if (s.dead <= 0 && (g.phase as string) !== 'over') { Object.assign(s, { x: W / 2, y: H - 50, inv: 2.6, bombs: Math.max(s.bombs, 2) }); g.bullets = g.bullets.filter((b) => Math.hypot(b.x - s.x, b.y - s.y) > 90); }
  } else {
    const sp = SPEED * (inp.focus ? 0.5 : 1);
    let mx = inp.dx, my = inp.dy;
    const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    const ox = s.x;
    s.x += mx * sp * dt; s.y += my * sp * dt;
    if (inp.drag) { s.x += inp.drag.x; s.y += inp.drag.y; }
    s.x = Math.max(12, Math.min(W - 12, s.x)); s.y = Math.max(24, Math.min(H - 16, s.y));
    s.vx = (s.x - ox) / Math.max(dt, 1e-6);
    s.inv = Math.max(0, s.inv - dt); s.bombT = Math.max(0, s.bombT - dt);
    if (inp.bomb && !s.bombHeld) useBomb(g);
    shoot(g, inp.fire && g.phase !== 'clear', dt);
  }
  s.bombHeld = inp.bomb;
  // player shots
  const live = g.foes.filter((f) => f.hp > 0 && f.entered);
  for (const sh of g.shots) {
    sh.t -= dt;
    if (sh.k === 'missile') {
      let tg = live.find((f) => f.id === sh.tgt);
      if (!tg) { let best = 1e9; for (const f of live) { const d = Math.hypot(f.x - sh.x, f.y - sh.y) - (f.boss ? 60 : 0); if (d < best && f.y < sh.y + 40) { best = d; tg = f; } } sh.tgt = tg?.id ?? 0; }
      const want = tg ? Math.atan2(tg.y - sh.y, tg.x - sh.x) : -Math.PI / 2, cur = Math.atan2(sh.vy, sh.vx);
      let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const ang = cur + Math.max(-7 * dt, Math.min(7 * dt, d)), spd = Math.min(420, Math.hypot(sh.vx, sh.vy) + 600 * dt);
      sh.vx = Math.cos(ang) * spd; sh.vy = Math.sin(ang) * spd;
    }
    sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    if (sh.y < -20 || sh.x < -20 || sh.x > W + 20 || sh.y > H + 20) { sh.t = 0; continue; }
    for (const f of live) {
      if (f.hp <= 0) continue;
      const rr = f.r + (sh.k === 'missile' ? 5 : 3);
      if (Math.abs(f.x - sh.x) < rr && Math.abs(f.y - sh.y) < rr && Math.hypot(f.x - sh.x, f.y - sh.y) < rr) {
        damage(g, f, sh.dmg); sh.t = 0;
        g.fx.push({ k: 'hit', x: sh.x, y: sh.y - 4, c: sh.k === 'missile' ? 'missile' : undefined });
        if (sh.k === 'missile') g.events.push('hit');
        break;
      }
    }
  }
  g.shots = g.shots.filter((x) => x.t > 0);
  // the laser: a beam straight up that burns through everything in its path
  if (s.laser > 0.5 && s.dead <= 0) {
    const w = [0, 5, 8, 12][s.subLv], dps = [0, 16, 26, 38][s.subLv];
    for (const f of live) if (f.hp > 0 && f.y < s.y && Math.abs(f.x - s.x) < f.r + w) { damage(g, f, dps * dt); if (Math.floor(g.t * 30) % 3 === 0) g.fx.push({ k: 'hit', x: f.x + (s.x - f.x) * 0.5, y: f.y + f.r * 0.6, c: 'laser' }); }
    if (Math.floor(g.t * 8) !== Math.floor((g.t - dt) * 8)) g.events.push('laser');
  }
  // enemies
  for (const f of g.foes) if (f.hp > 0) behave(g, f, dt);
  for (const f of g.foes) {
    if (f.hp <= 0) continue;
    const gone = f.entered && !f.boss && (f.y > H + 40 || f.y < -90 || f.x < -70 || f.x > W + 70) || (f.mv === 'hover' && f.y > H + 30) || (!f.entered && f.tt > 12);
    if (gone) { f.hp = -1; const form = g.forms.get(f.form); if (form) form.left--; }
    else if (s.dead <= 0 && f.entered && f.mv !== 'ground' && Math.hypot(f.x - s.x, f.y - s.y) < f.r * (f.boss ? 0.75 : 0.7) + SHIP_R) hitShip(g);
  }
  g.foes = g.foes.filter((f) => f.hp > 0);
  // enemy bullets and beams
  for (const b of g.bullets) {
    if (b.acc) { b.vx *= 1 + b.acc * dt; b.vy *= 1 + b.acc * dt; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (s.dead <= 0 && Math.abs(b.x - s.x) < b.r + SHIP_R && Math.abs(b.y - s.y) < b.r + SHIP_R && Math.hypot(b.x - s.x, b.y - s.y) < b.r * 0.8 + SHIP_R) { b.x = -999; hitShip(g); }
  }
  g.bullets = g.bullets.filter((b) => b.x > -20 && b.x < W + 20 && b.y > -30 && b.y < H + 20);
  for (const bm of g.beams) {
    const o = g.foes.find((f) => f.id === bm.owner);
    if (o) { bm.x = o.x; bm.y = o.y + 24; }
    if (bm.warn > 0) { bm.warn -= dt; if (bm.warn <= 0) g.events.push('beam'); continue; }
    bm.life -= dt;
    // distance from the ship to the beam's line
    const dx = Math.cos(bm.ang), dy = Math.sin(bm.ang), px = s.x - bm.x, py = s.y - bm.y, along = px * dx + py * dy, off = Math.abs(px * dy - py * dx);
    if (s.dead <= 0 && along > 0 && off < bm.w / 2 + SHIP_R) hitShip(g);
  }
  g.beams = g.beams.filter((b) => b.life > 0 && g.foes.some((f) => f.id === b.owner));
  // items drift down and are pulled in when the ship comes close (or flies high up the screen)
  for (const it of g.items) {
    it.t += dt;
    const d = Math.hypot(s.x - it.x, s.y - it.y), pull = s.dead <= 0 && (d < 60 || s.y < H * 0.28 || g.phase === 'clear');
    if (pull) { it.vx = ((s.x - it.x) / (d || 1)) * 340; it.vy = ((s.y - it.y) / (d || 1)) * 340; }
    else { it.vy = Math.min(55, it.vy + 120 * dt); if (it.x < 10 || it.x > W - 10) it.vx = -it.vx; }
    it.x += it.vx * dt; it.y += it.vy * dt;
    if (s.dead <= 0 && d < 18) { it.t = -1; pickup(g, it); }
  }
  g.items = g.items.filter((it) => it.t >= 0 && it.y < H + 20);
}

/** carry on after the last ship is lost: three continues, the score starts again from nothing */
export function continueGame(g: Game) {
  if (g.continues <= 0) return false;
  g.continues--; g.score = 0; g.medal = 0; g.extend = 50000;
  Object.assign(g.ship, { lives: 2, bombs: 3, dead: 0, inv: 3, x: W / 2, y: H - 50, power: Math.max(2, g.ship.power) });
  g.bullets = []; g.beams = [];
  g.phase = g.boss && g.boss.hp > 0 ? 'boss' : g.next >= STAGES[g.stage].waves.length && g.clock > STAGES[g.stage].length ? 'warning' : 'play';
  g.phaseT = 0;
  return true;
}

/** a simple pilot for the title-screen demo and the tests: keep shooting, stay low, dodge */
export function autopilot(g: Game): Input {
  const s = g.ship;
  let dx = 0, dy = 0, best = 1e9;
  for (const b of g.bullets) { const d = Math.hypot(b.x - s.x, b.y - s.y); if (d < best && b.y < s.y + 10) { best = d; dx = s.x - b.x; dy = s.y - b.y; } }
  for (const bm of g.beams) { const d = Math.abs((s.x - bm.x) * Math.sin(bm.ang) - (s.y - bm.y) * Math.cos(bm.ang)); if (d < 30) { best = Math.min(best, 20); dx = s.x < bm.x ? -1 : 1; dy = 0; } }
  const tgt = g.boss ?? g.foes.find((f) => f.entered && f.y < s.y - 40);
  let mx = tgt ? Math.max(-1, Math.min(1, (tgt.x - s.x) / 40)) * 0.7 : (W / 2 - s.x) / 100, my = (H - 70 - s.y) / 60;
  for (const it of g.items) if (Math.abs(it.y - s.y) < 120) { mx = Math.max(-1, Math.min(1, (it.x - s.x) / 30)); break; }
  if (best < 42) { mx = Math.sign(dx) || 1; my = Math.sign(dy) * 0.5; }
  return { dx: mx, dy: my, fire: true, bomb: best < 12 && s.bombs > 0, focus: false };
}
