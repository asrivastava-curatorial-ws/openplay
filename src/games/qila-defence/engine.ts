/** Qila Defence — hold the fort. Invaders march along the roads to the gate; build and upgrade towers on
 *  the open ground beside them: archers, cannon, smoke pots that slow, Mysore rocket batteries and the
 *  vajra's chain lightning. Fifteen waves to a map; let too many through and the fort falls. */

export const COLS = 20, ROWS = 12;
export type TowerKind = 'archer' | 'cannon' | 'smoke' | 'rocket' | 'vajra';
export type EnemyKind = 'sipahi' | 'runner' | 'shield' | 'horse' | 'elephant' | 'hawk' | 'ram';
export type Aim = 'first' | 'strong' | 'close' | 'last';
interface TowerSpec { name: string; desc: string; cost: number[]; range: number[]; rate: number[]; dmg: number[]; splash?: number[]; slow?: number[]; chain?: number[]; air: boolean; ground: boolean; col: string }
export const TOWERS: Record<TowerKind, TowerSpec> = {
  archer: { name: 'Archers', desc: 'Quick arrows at one target. Hit flyers.', cost: [70, 60, 110], range: [3.2, 3.6, 4.0], rate: [1.4, 1.8, 2.4], dmg: [10, 16, 25], air: true, ground: true, col: '#b08968' },
  cannon: { name: 'Cannon', desc: 'Slow, heavy shot that bursts on the ground.', cost: [110, 90, 160], range: [2.8, 3.1, 3.4], rate: [0.55, 0.65, 0.75], dmg: [26, 42, 70], splash: [1.0, 1.2, 1.45], air: false, ground: true, col: '#868e96' },
  smoke: { name: 'Smoke pot', desc: 'Choking smoke slows and wears down all who march through.', cost: [90, 70, 120], range: [2.2, 2.5, 2.8], rate: [0, 0, 0], dmg: [3, 5, 8], slow: [0.3, 0.38, 0.46], air: false, ground: true, col: '#a9a39b' },
  rocket: { name: 'Rockets', desc: 'Mysore rockets: long reach, big hits, air and ground.', cost: [150, 130, 220], range: [4.5, 5.0, 5.6], rate: [0.4, 0.5, 0.62], dmg: [55, 90, 150], splash: [0.6, 0.7, 0.8], air: true, ground: true, col: '#c2410c' },
  vajra: { name: 'Vajra', desc: 'Lightning that leaps from foe to foe, through any armour.', cost: [180, 150, 250], range: [3.0, 3.3, 3.6], rate: [0.8, 1.0, 1.2], dmg: [30, 48, 75], chain: [3, 4, 5], air: true, ground: true, col: '#4dabf7' },
};
export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
interface EnemySpec { name: string; hp: number; speed: number; reward: number; armor: number; flying: boolean; lives: number; size: number }
export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  sipahi: { name: 'Sipahi', hp: 40, speed: 1.0, reward: 5, armor: 0, flying: false, lives: 1, size: 0.3 },
  runner: { name: 'Runner', hp: 26, speed: 1.9, reward: 5, armor: 0, flying: false, lives: 1, size: 0.26 },
  shield: { name: 'Shield-bearer', hp: 75, speed: 0.85, reward: 9, armor: 4, flying: false, lives: 1, size: 0.32 },
  horse: { name: 'Horseman', hp: 95, speed: 1.6, reward: 10, armor: 1, flying: false, lives: 1, size: 0.36 },
  elephant: { name: 'War elephant', hp: 440, speed: 0.55, reward: 34, armor: 6, flying: false, lives: 3, size: 0.5 },
  hawk: { name: 'Hawk rider', hp: 48, speed: 1.3, reward: 8, armor: 0, flying: true, lives: 1, size: 0.3 },
  ram: { name: 'Siege ram', hp: 1500, speed: 0.42, reward: 120, armor: 8, flying: false, lives: 5, size: 0.56 },
};
export interface MapDef { id: string; name: string; blurb: string; theme: 'desert' | 'river' | 'plateau'; paths: [number, number][][]; water: [number, number, number, number][]; hp: number }
export const MAPS: MapDef[] = [
  { id: 'amber', name: 'Amber Pass', blurb: 'A winding road through the sandstone hills.', theme: 'desert', hp: 1.2, water: [],
    paths: [[[-1, 2], [4, 2], [4, 8], [9, 8], [9, 3], [14, 3], [14, 9], [17, 9], [17, 5], [20, 5]]] },
  { id: 'ganga', name: 'Ganga Ford', blurb: 'They cross the river twice on the way to the gate.', theme: 'river', hp: 1.3, water: [[9, 0, 2, 12]],
    paths: [[[-1, 9], [5, 9], [5, 3], [13, 3], [13, 9], [16, 9], [16, 2], [20, 2]]] },
  { id: 'deccan', name: 'Deccan Plateau', blurb: 'Two roads meet on the red earth — and come on together.', theme: 'plateau', hp: 0.95, water: [],
    paths: [[[-1, 2], [7, 2], [7, 6], [13, 6], [13, 9], [20, 9]], [[-1, 10], [4, 10], [4, 6], [7, 6], [13, 6], [13, 9], [20, 9]]] },
];
/** the waves: groups of [kind, count, seconds between, start time] */
type Group = [EnemyKind, number, number, number];
export const WAVES: Group[][] = [
  [['sipahi', 10, 1.1, 0]],
  [['sipahi', 12, 0.9, 0], ['runner', 6, 0.8, 6]],
  [['runner', 10, 0.6, 0], ['sipahi', 12, 0.8, 3]],
  [['shield', 8, 1.3, 0], ['sipahi', 10, 0.8, 4]],
  [['horse', 6, 1.4, 0], ['sipahi', 12, 0.7, 2]],
  [['hawk', 12, 0.9, 0], ['sipahi', 8, 0.9, 5]],
  [['elephant', 2, 5, 0], ['sipahi', 14, 0.6, 2]],
  [['shield', 10, 1.0, 0], ['horse', 8, 1.1, 5]],
  [['runner', 18, 0.45, 0], ['hawk', 10, 0.8, 4]],
  [['ram', 1, 1, 0], ['sipahi', 14, 0.7, 1], ['shield', 6, 1.2, 6]],
  [['elephant', 4, 3.5, 0], ['shield', 12, 0.9, 2]],
  [['horse', 14, 0.7, 0], ['hawk', 14, 0.7, 3]],
  [['elephant', 6, 2.6, 0], ['runner', 20, 0.4, 4]],
  [['shield', 20, 0.6, 0], ['horse', 10, 0.8, 4], ['hawk', 12, 0.8, 8]],
  [['ram', 2, 9, 0], ['elephant', 4, 3, 3], ['horse', 12, 0.7, 6], ['hawk', 12, 0.7, 10]],
];

export interface Enemy { id: number; kind: EnemyKind; path: number; d: number; x: number; y: number; hp: number; max: number; slow: number; burn: number; alive: boolean; t: number; hit: number }
export interface Tower { id: number; kind: TowerKind; tx: number; ty: number; level: number; cd: number; aim: number; mode: Aim; spent: number; kills: number; flash: number }
export interface Shot { kind: 'arrow' | 'ball' | 'rocket'; x: number; y: number; tx: number; ty: number; target: number; dmg: number; splash: number; t: number; T: number; sx: number; sy: number; vx: number; vy: number; from: number }
export interface Fx { kind: 'boom' | 'bolt' | 'coin' | 'puff' | 'leak'; x: number; y: number; t: number; pts?: [number, number][]; r?: number; text?: string }
export type Phase = 'build' | 'wave' | 'won' | 'lost';
export interface Game {
  map: number; def: MapDef; diff: number; gold: number; lives: number; maxLives: number; wave: number; phase: Phase; t: number; waveT: number;
  queue: { kind: EnemyKind; at: number; path: number }[]; enemies: Enemy[]; towers: Tower[]; shots: Shot[]; fx: Fx[];
  pathTiles: Uint8Array; build: Uint8Array; decor: Uint8Array; lens: number[][]; total: number[];
  nextId: number; events: string[]; rs: number; leaked: number; kills: number;
}

function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const hash = (a: number, b: number) => { let h = Math.imul(a + 31, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function newGame(map: number, diff: number, seed: number): Game {
  const def = MAPS[map], N = COLS * ROWS;
  const pathTiles = new Uint8Array(N), build = new Uint8Array(N), decor = new Uint8Array(N);
  const lens: number[][] = [], total: number[] = [];
  for (const p of def.paths) {
    const L: number[] = []; let sum = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], len = Math.abs(bx - ax) + Math.abs(by - ay);
      L.push(len); sum += len;
      const sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
      for (let k = 0; k <= len; k++) { const x = ax + sx * k, y = ay + sy * k; if (x >= 0 && x < COLS && y >= 0 && y < ROWS) pathTiles[y * COLS + x] = 1; }
    }
    lens.push(L); total.push(sum);
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x;
    if (pathTiles[i]) continue;
    const wet = def.water.some(([wx, wy, ww, wh]) => x >= wx && x < wx + ww && y >= wy && y < wy + wh);
    if (wet) { decor[i] = 3; continue; }
    // the fort stands at the end of the road
    const end = def.paths[0][def.paths[0].length - 1];
    if (x >= COLS - 2 && Math.abs(y - end[1]) <= 2) { decor[i] = 4; continue; }
    const h = hash(x + map * 37, y);
    if (h < 0.09) { decor[i] = h < 0.05 ? 1 : 2; continue; } // trees and rocks
    build[i] = 1;
  }
  const g: Game = {
    // a second road needs a second line of towers from the start
    map, def, diff, gold: (diff === 0 ? 320 : diff >= 2 ? 210 : 240) + (def.paths.length - 1) * 150, lives: diff === 0 ? 25 : diff >= 2 ? 15 : 20, maxLives: 0, wave: 0, phase: 'build', t: 0, waveT: 0,
    queue: [], enemies: [], towers: [], shots: [], fx: [], pathTiles, build, decor, lens, total,
    nextId: 1, events: [], rs: (Math.imul(seed + 5, 2654435761) | 1) >>> 0, leaked: 0, kills: 0,
  };
  g.maxLives = g.lives;
  return g;
}

/** where an invader d tiles along path p stands (tile units, centres at +0.5) */
export function posAt(g: Game, p: number, d: number): [number, number] {
  const pts = g.def.paths[p], L = g.lens[p];
  let r = Math.max(0, d);
  for (let i = 0; i < L.length; i++) {
    if (r <= L[i] || i === L.length - 1) { const k = L[i] ? Math.min(1, r / L[i]) : 0, [ax, ay] = pts[i], [bx, by] = pts[i + 1]; return [ax + (bx - ax) * k + 0.5, ay + (by - ay) * k + 0.5]; }
    r -= L[i];
  }
  const e = pts[pts.length - 1]; return [e[0] + 0.5, e[1] + 0.5];
}
/** which way the road runs at distance d: the unit vector of the stretch underfoot */
export function dirAt(g: Game, p: number, d: number): [number, number] {
  const pts = g.def.paths[p], L = g.lens[p];
  let r = Math.max(0, d);
  for (let i = 0; i < L.length; i++) { if (r <= L[i] || i === L.length - 1) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; return [Math.sign(bx - ax), Math.sign(by - ay)]; } r -= L[i]; }
  return [1, 0];
}
const hpScale = (g: Game) => g.def.hp * (1 + 0.13 * (g.wave - 1) + 0.12 * Math.max(0, g.wave - 7)) * (g.diff === 0 ? 0.78 : g.diff >= 2 ? 1.2 : 1);

export function startWave(g: Game) {
  if (g.phase === 'won' || g.phase === 'lost' || g.wave >= WAVES.length) return false;
  // calling a wave early earns a bonus
  if (g.phase === 'wave') { const b = 10 + g.wave * 2; g.gold += b; g.fx.push({ kind: 'coin', x: COLS / 2, y: 1, t: 0, text: `+${b} early` }); }
  const base = g.phase === 'wave' ? g.waveT : 0;
  g.wave++; g.phase = 'wave';
  if (base === 0) g.waveT = 0;
  let n = 0;
  for (const [kind, count, gap, at] of WAVES[g.wave - 1]) for (let i = 0; i < count; i++) g.queue.push({ kind, at: g.waveT + at + i * gap, path: n++ % g.def.paths.length });
  g.queue.sort((a, b) => a.at - b.at);
  g.events.push('wave');
  return true;
}

export const towerAt = (g: Game, tx: number, ty: number) => g.towers.find((t) => t.tx === tx && t.ty === ty) ?? null;
export const canBuild = (g: Game, tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && g.build[ty * COLS + tx] === 1 && !towerAt(g, tx, ty);
export function build(g: Game, kind: TowerKind, tx: number, ty: number) {
  const c = TOWERS[kind].cost[0];
  if (!canBuild(g, tx, ty) || g.gold < c || g.phase === 'won' || g.phase === 'lost') return null;
  g.gold -= c;
  const t: Tower = { id: g.nextId++, kind, tx, ty, level: 0, cd: 0.2, aim: -Math.PI / 2, mode: 'first', spent: c, kills: 0, flash: 0 };
  g.towers.push(t); g.events.push('build');
  return t;
}
export const upgradeCost = (t: Tower) => (t.level < 2 ? TOWERS[t.kind].cost[t.level + 1] : 0);
export function upgrade(g: Game, t: Tower) {
  const c = upgradeCost(t);
  if (!c || g.gold < c) return false;
  g.gold -= c; t.level++; t.spent += c; g.events.push('upgrade');
  return true;
}
export const sellValue = (t: Tower) => Math.floor(t.spent * 0.7);
export function sell(g: Game, t: Tower) { g.gold += sellValue(t); g.towers = g.towers.filter((x) => x !== t); g.events.push('sell'); }

function hurt(g: Game, e: Enemy, dmg: number, pierce = false) {
  if (!e.alive) return;
  const a = pierce ? 0 : ENEMIES[e.kind].armor;
  e.hp -= Math.max(dmg * 0.25, dmg - a); e.hit = 0.12;
  if (e.hp <= 0) {
    e.alive = false; const rw = ENEMIES[e.kind].reward;
    g.gold += rw; g.kills++; g.fx.push({ kind: 'coin', x: e.x, y: e.y, t: 0, text: `+${rw}` }); g.events.push(e.kind === 'elephant' || e.kind === 'ram' ? 'bigkill' : 'kill');
  }
}
function splash(g: Game, x: number, y: number, r: number, dmg: number, air: boolean) {
  for (const e of g.enemies) if (e.alive && (air || !ENEMIES[e.kind].flying)) { const d = Math.hypot(e.x - x, e.y - y); if (d <= r) hurt(g, e, dmg * (d < r * 0.4 ? 1 : 0.6)); }
}
export const rangeOf = (t: Tower) => TOWERS[t.kind].range[t.level];
function pick(g: Game, t: Tower) {
  const S = TOWERS[t.kind], R = rangeOf(t), cx = t.tx + 0.5, cy = t.ty + 0.5;
  let best: Enemy | null = null, bv = -Infinity;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const fl = ENEMIES[e.kind].flying;
    if ((fl && !S.air) || (!fl && !S.ground)) continue;
    const d = Math.hypot(e.x - cx, e.y - cy);
    if (d > R) continue;
    const v = t.mode === 'first' ? e.d : t.mode === 'last' ? -e.d : t.mode === 'strong' ? e.hp : -d;
    if (v > bv) { bv = v; best = e; }
  }
  return best;
}

export function step(g: Game, dt: number) {
  g.t += dt;
  for (const f of g.fx) f.t += dt;
  g.fx = g.fx.filter((f) => f.t < (f.kind === 'coin' ? 1.1 : f.kind === 'bolt' ? 0.18 : 0.6));
  if (g.phase === 'won' || g.phase === 'lost') return;
  if (g.phase === 'wave') g.waveT += dt;
  // invaders arrive
  while (g.queue.length && g.queue[0].at <= g.waveT) {
    const q = g.queue.shift()!, S = ENEMIES[q.kind], hp = Math.round(S.hp * hpScale(g));
    const [x, y] = posAt(g, q.path, 0);
    g.enemies.push({ id: g.nextId++, kind: q.kind, path: q.path, d: 0, x, y, hp, max: hp, slow: 0, burn: 0, alive: true, t: rnd(g) * 10, hit: 0 });
  }
  // smoke: everyone inside is slowed and choked
  for (const e of g.enemies) e.slow = 0;
  for (const t of g.towers) {
    if (t.kind !== 'smoke') continue;
    const R = rangeOf(t), cx = t.tx + 0.5, cy = t.ty + 0.5, S = TOWERS.smoke;
    for (const e of g.enemies) if (e.alive && !ENEMIES[e.kind].flying && Math.hypot(e.x - cx, e.y - cy) <= R) { e.slow = Math.max(e.slow, S.slow![t.level]); hurt(g, e, S.dmg[t.level] * dt, true); }
  }
  // the march
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const S = ENEMIES[e.kind];
    e.t += dt; e.hit = Math.max(0, e.hit - dt);
    e.d += S.speed * (1 - e.slow) * dt;
    [e.x, e.y] = posAt(g, e.path, e.d);
    if (e.d >= g.total[e.path]) {
      e.alive = false; g.lives -= S.lives; g.leaked += S.lives; g.fx.push({ kind: 'leak', x: e.x, y: e.y, t: 0 }); g.events.push('leak');
      if (g.lives <= 0) { g.lives = 0; g.phase = 'lost'; g.events.push('lost'); return; }
    }
  }
  // the towers
  for (const t of g.towers) {
    t.flash = Math.max(0, t.flash - dt);
    if (t.kind === 'smoke') continue;
    t.cd -= dt;
    const e = pick(g, t);
    if (e) { const want = Math.atan2(e.y - (t.ty + 0.5), e.x - (t.tx + 0.5)); let d = want - t.aim; d = Math.atan2(Math.sin(d), Math.cos(d)); t.aim += d * Math.min(1, dt * 12); }
    if (!e || t.cd > 0) continue;
    const S = TOWERS[t.kind], cx = t.tx + 0.5, cy = t.ty + 0.5, dmg = S.dmg[t.level];
    t.cd = 1 / S.rate[t.level]; t.flash = 0.12;
    if (t.kind === 'archer') { g.shots.push({ kind: 'arrow', x: cx, y: cy, tx: e.x, ty: e.y, target: e.id, dmg, splash: 0, t: 0, T: 0, sx: cx, sy: cy, vx: 0, vy: 0, from: t.id }); g.events.push('arrow'); }
    else if (t.kind === 'cannon') {
      // lead the target by the time of flight
      const d0 = Math.hypot(e.x - cx, e.y - cy), T = 0.35 + d0 / 8, [lx, ly] = posAt(g, e.path, e.d + ENEMIES[e.kind].speed * (1 - e.slow) * T);
      g.shots.push({ kind: 'ball', x: cx, y: cy, tx: lx, ty: ly, target: e.id, dmg, splash: S.splash![t.level], t: 0, T, sx: cx, sy: cy, vx: 0, vy: 0, from: t.id }); g.events.push('cannon');
    } else if (t.kind === 'rocket') {
      const a = t.aim; g.shots.push({ kind: 'rocket', x: cx, y: cy, tx: e.x, ty: e.y, target: e.id, dmg, splash: S.splash![t.level], t: 0, T: 0, sx: cx, sy: cy, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, from: t.id }); g.events.push('rocket');
    } else if (t.kind === 'vajra') {
      // the bolt leaps on to the nearest foe it has not yet struck
      const hitIds = new Set<number>(), pts: [number, number][] = [[cx, cy - 0.3]];
      let cur: Enemy | null = e, amount = dmg;
      for (let k = 0; k < S.chain![t.level] && cur; k++) {
        hitIds.add(cur.id); pts.push([cur.x, cur.y]); hurt(g, cur, amount, true); amount *= 0.72;
        let nx: Enemy | null = null, nd = 1.8;
        for (const o of g.enemies) if (o.alive && !hitIds.has(o.id)) { const d = Math.hypot(o.x - cur.x, o.y - cur.y); if (d < nd) { nd = d; nx = o; } }
        cur = nx;
      }
      g.fx.push({ kind: 'bolt', x: cx, y: cy, t: 0, pts }); g.events.push('zap');
    }
  }
  // shots in flight
  for (const s of g.shots) {
    s.t += dt;
    const tg = g.enemies.find((e) => e.id === s.target && e.alive);
    if (s.kind === 'arrow') {
      if (tg) { s.tx = tg.x; s.ty = tg.y; }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), v = 14 * dt;
      if (d <= v) { if (tg) hurt(g, tg, s.dmg); s.t = 99; } else { s.x += (dx / d) * v; s.y += (dy / d) * v; }
    } else if (s.kind === 'ball') {
      const k = Math.min(1, s.t / s.T);
      s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
      if (k >= 1) { splash(g, s.tx, s.ty, s.splash, s.dmg, false); g.fx.push({ kind: 'boom', x: s.tx, y: s.ty, t: 0, r: s.splash }); g.events.push('boom'); s.t = 99; }
    } else {
      if (tg) { s.tx = tg.x; s.ty = tg.y; }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), sp = Math.min(11, 3 + s.t * 16);
      const want = Math.atan2(dy, dx), cur = Math.atan2(s.vy, s.vx); let da = want - cur; da = Math.atan2(Math.sin(da), Math.cos(da));
      const a = cur + Math.max(-1, Math.min(1, da)) * Math.min(1, dt * 7);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (d < 0.25 || s.t > 3) { if (tg) hurt(g, tg, s.dmg * 0.7); splash(g, s.x, s.y, s.splash, s.dmg * 0.3, true); g.fx.push({ kind: 'boom', x: s.x, y: s.y, t: 0, r: s.splash * 0.8 }); g.events.push('boom'); s.t = 99; }
    }
  }
  g.shots = g.shots.filter((s) => s.t < 98);
  g.enemies = g.enemies.filter((e) => e.alive);
  // the wave is over when the last invader has fallen
  if (g.phase === 'wave' && !g.queue.length && !g.enemies.length) {
    const bonus = 12 + g.wave * 3;
    g.gold += bonus; g.fx.push({ kind: 'coin', x: COLS / 2, y: 1.2, t: 0, text: `Wave ${g.wave} held · +${bonus}` });
    if (g.wave >= WAVES.length) { g.phase = 'won'; g.events.push('won'); }
    else { g.phase = 'build'; g.events.push('clear'); }
  }
}
/** stars for a won map: by the fort's walls still standing */
export const stars = (g: Game) => (g.phase !== 'won' ? 0 : g.lives >= g.maxLives * 0.9 ? 3 : g.lives >= g.maxLives * 0.5 ? 2 : 1);
