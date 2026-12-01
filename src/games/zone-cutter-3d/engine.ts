/** Zone Cutter 3D rules: a grid of land and sea inside a walled room. The cutter flies over the land
 *  freely; out over the sea it leaves a trail and cannot stop or turn back. Reaching land again closes
 *  the trail, and every part of the sea with no sea monster in it becomes land. Claim the target share
 *  before the clock runs out. Sea monsters kill you by touching your trail (or you, out at sea); land
 *  cubes roll over the land you have claimed; drones fly over everything and dive at you. The outer rim
 *  is always safe: nothing can reach you there. */
import { rng } from '../../core/rng';
import { CHALLENGES, CLASSIC_LEVELS, MON_INFO, applyPattern, classicDef, freeDef, survivalDef, type FreeOpts, type LevelDef, type MonK } from './levels';

export const GW = 60, GH = 40, BORDER = 2, SEA = 0, LAND = 1, TRAIL = 2;
export type Mode = 'classic' | 'challenge' | 'trial' | 'survival' | 'free';
export type BonusK = 'life' | 'time' | 'money' | 'slow' | 'speed' | 'freeze' | 'surprise';
export const BONUS_INFO: Record<BonusK, { name: string; col: string }> = {
  life: { name: 'Extra life', col: '#f85149' }, time: { name: 'Extra time', col: '#58a6ff' }, money: { name: 'Bonus points', col: '#e3b341' },
  slow: { name: 'Slow monsters', col: '#3fb950' }, speed: { name: 'Speed up', col: '#f0883e' }, freeze: { name: 'Freeze', col: '#79c0ff' }, surprise: { name: 'Surprise', col: '#a371f7' },
};
export type Phase = 'cruise' | 'lock' | 'dive' | 'climb';
export interface Mon {
  k: MonK; x: number; y: number; vx: number; vy: number; r: number; land: boolean; air: boolean; cool: number; id: number;
  /** land cubes roll from cell (cx, cy) to (nx, ny); roll runs 0 → 1. drop > 0 while one falls in from above */
  cx: number; cy: number; nx: number; ny: number; roll: number; drop: number;
  /** drones: height above the sea, what they are doing, time left in it and where they are diving */
  alt: number; phase: Phase; pt: number; tx: number; ty: number;
}
export interface Bonus { k: BonusK; x: number; y: number; t: number; id: number }
export type Ev =
  | { k: 'claim'; n: number; x: number; y: number }
  | { k: 'die'; x: number; y: number; why: string }
  | { k: 'bonus'; b: string; good: boolean; text: string; x: number; y: number }
  | { k: 'eat'; x: number; y: number }
  | { k: 'clear'; bonus: number } | { k: 'over' } | { k: 'start' } | { k: 'life' } | { k: 'warn' } | { k: 'cut' } | { k: 'spawn'; x: number; y: number }
  | { k: 'drop'; x: number; y: number } | { k: 'land'; x: number; y: number } | { k: 'lock'; x: number; y: number } | { k: 'slam'; x: number; y: number };
export interface Game {
  mode: Mode; grid: Uint8Array; born: Float32Array; px: number; py: number; prev: [number, number]; dir: [number, number]; want: [number, number]; acc: number;
  trail: number[]; cutFrom: [number, number]; mons: Mon[]; bonuses: Bonus[]; level: number; def: LevelDef; lives: number; score: number; time: number; clock: number;
  fx: { slow: number; freeze: number; speed: number; fast: number }; state: 'intro' | 'play' | 'dying' | 'clear' | 'over'; stateT: number; safe: number; t: number;
  claimed: number; total: number; nextBonus: number; nextLife: number; ids: number; events: Ev[]; f: () => number; result: '' | 'lost' | 'won' | 'time';
  free?: FreeOpts; cleared: number; stopOnLand: boolean; warned: boolean; dirty: number;
  /** land cubes waiting for enough claimed land to drop onto */
  pend: MonK[]; dropT: number;
}

const at = (g: Game, x: number, y: number) => (x < 0 || y < 0 || x >= GW || y >= GH ? -1 : g.grid[y * GW + x]);
export const inner = (x: number, y: number) => x >= BORDER && y >= BORDER && x < GW - BORDER && y < GH - BORDER;
/** the outer rim: nothing can hurt you there */
export const onRim = (g: Game) => !inner(g.px, g.py);
export const CRUISE = 3.4, LOCK_T = 1.5, DIVE_T = 0.42, CLIMB_T = 0.9;
export const pct = (g: Game) => g.claimed / g.total;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function defFor(g: Game, n: number): LevelDef {
  if (g.mode === 'challenge') return CHALLENGES[n - 1];
  if (g.mode === 'survival') return survivalDef(n);
  if (g.mode === 'free') return freeDef(g.free!, n);
  return classicDef(n);
}

export function newGame(mode: Mode, o: { seed: number; level?: number; free?: FreeOpts }): Game {
  const g: Game = {
    mode, grid: new Uint8Array(GW * GH), born: new Float32Array(GW * GH), px: 0, py: 0, prev: [0, 0], dir: [0, 0], want: [0, 0], acc: 0, trail: [], cutFrom: [0, 0],
    mons: [], bonuses: [], level: 1, def: classicDef(1), lives: mode === 'survival' ? 1 : 3, score: 0, time: 0, clock: mode === 'trial' ? 180 : 0,
    fx: { slow: 0, freeze: 0, speed: 0, fast: 0 }, state: 'intro', stateT: 0, safe: 0, t: 0, claimed: 0, total: 1, nextBonus: 0, nextLife: 20000, ids: 0, events: [],
    f: rng({ seed: o.seed }).f, result: '', free: o.free, cleared: 0, stopOnLand: false, warned: false, dirty: 1, pend: [], dropT: 0,
  };
  startLevel(g, o.level ?? 1);
  return g;
}

const mon = (g: Game, k: MonK, x: number, y: number): Mon => ({
  k, x, y, vx: g.f() < 0.5 ? -1 : 1, vy: g.f() < 0.5 ? -1 : 1, r: MON_INFO[k].r, land: MON_INFO[k].land, air: !!MON_INFO[k].air, cool: 0, id: ++g.ids,
  cx: x, cy: y, nx: x, ny: y, roll: 1, drop: 0, alt: CRUISE, phase: 'cruise', pt: 4 + g.f() * 4, tx: x, ty: y,
});
/** land a cube can roll onto: claimed land inside the rim that no other cube is on or heading for */
function walkable(g: Game, x: number, y: number, self?: Mon) {
  if (!inner(x, y) || g.grid[y * GW + x] !== LAND) return false;
  return !g.mons.some((o) => o !== self && o.land && ((o.cx === x && o.cy === y) || (o.nx === x && o.ny === y)));
}
/** sizes of the connected patches of claimed land inside the rim */
function patches(g: Game) {
  const lab = new Int32Array(GW * GH).fill(-1), size: number[] = [];
  for (let s0 = 0; s0 < GW * GH; s0++) {
    if (lab[s0] >= 0 || g.grid[s0] !== LAND || !inner(s0 % GW, (s0 / GW) | 0)) continue;
    const id = size.length, st = [s0]; let n = 0; lab[s0] = id;
    while (st.length) {
      const i = st.pop()!, x = i % GW, y = (i / GW) | 0; n++;
      for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy, j = yy * GW + xx; if (inner(xx, yy) && g.grid[j] === LAND && lab[j] < 0) { lab[j] = id; st.push(j); } }
    }
    size.push(n);
  }
  return { lab, size };
}
/** put a land cube on a roomy patch of claimed land, well away from you; null if there is none yet */
function placeCube(g: Game, k: MonK, falling: boolean) {
  const { lab, size } = patches(g), f = g.f;
  for (let tries = 0; tries < 300; tries++) {
    const x = BORDER + Math.floor(f() * (GW - 2 * BORDER)), y = BORDER + Math.floor(f() * (GH - 2 * BORDER)), i = y * GW + x;
    if (lab[i] < 0 || size[lab[i]] < 24 || !walkable(g, x, y) || Math.abs(x - g.px) + Math.abs(y - g.py) < 9) continue;
    const m = mon(g, k, x, y);
    if (falling) { m.drop = 1.3; g.events.push({ k: 'drop', x, y }); }
    g.mons.push(m);
    return m;
  }
  return null;
}
function spawn(g: Game, k: MonK) {
  const info = MON_INFO[k], f = g.f;
  if (info.land) { if (!placeCube(g, k, false)) g.pend.push(k); return null; }
  for (let tries = 0; tries < 400; tries++) {
    const x = BORDER + 2 + Math.floor(f() * (GW - 2 * BORDER - 4)), y = BORDER + 2 + Math.floor(f() * (GH - 2 * BORDER - 4));
    if (Math.abs(x - g.px) + Math.abs(y - g.py) < (info.air ? 14 : 10)) continue;
    const m = mon(g, k, x, y);
    if (info.air) { const a = f() * Math.PI * 2; m.vx = Math.cos(a); m.vy = Math.sin(a); g.mons.push(m); return m; }
    if (k === 'big') { m.x += 0.5; m.y += 0.5; }
    if (blocked(g, m, m.x, m.y)) continue;
    // keep sea monsters out of tiny pockets
    let room = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(g, Math.round(m.x) + dx, Math.round(m.y) + dy) === SEA) room++;
    if (room < 16) continue;
    g.mons.push(m);
    return m;
  }
  return null;
}

export function startLevel(g: Game, n: number) {
  g.level = n; g.def = defFor(g, n);
  const d = g.def;
  g.grid.fill(SEA); g.born.fill(-9);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (!inner(x, y)) g.grid[y * GW + x] = LAND;
  if (d.pattern) applyPattern(g.grid, GW, GH, BORDER, d.pattern, rng({ seed: d.seed }).f);
  g.total = (GW - 2 * BORDER) * (GH - 2 * BORDER);
  g.claimed = 0;
  for (let y = BORDER; y < GH - BORDER; y++) for (let x = BORDER; x < GW - BORDER; x++) if (g.grid[y * GW + x] === LAND) g.claimed++;
  g.px = GW >> 1; g.py = 0; g.prev = [g.px, g.py]; g.dir = [0, 0]; g.want = [0, 0]; g.acc = 0; g.trail = []; g.cutFrom = [g.px, g.py];
  g.mons = []; g.bonuses = []; g.pend = []; g.dropT = 4;
  for (const k of Object.keys(d.mons) as MonK[]) for (let i = 0; i < (d.mons[k] || 0); i++) spawn(g, k);
  g.nextBonus = 5 + g.f() * 4; g.time = d.time; g.warned = false;
  g.fx = { slow: 0, freeze: 0, speed: 0, fast: 0 };
  g.state = 'intro'; g.stateT = 2.2; g.safe = 0; g.dirty++;
  g.events.push({ k: 'start' });
}

/** cells a round monster at (x, y) overlaps */
function cells(x: number, y: number, r: number, out: number[]) {
  out.length = 0;
  const x0 = Math.floor(x - r + 0.5), x1 = Math.floor(x + r + 0.5 - 1e-6), y0 = Math.floor(y - r + 0.5), y1 = Math.floor(y + r + 0.5 - 1e-6);
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) out.push(xx, yy);
  return out;
}
const tmp: number[] = [];
function blocked(g: Game, m: Mon, x: number, y: number) {
  cells(x, y, m.r, tmp);
  for (let k = 0; k < tmp.length; k += 2) { const v = at(g, tmp[k], tmp[k + 1]); if (v < 0 || (m.land ? v !== LAND : v === LAND)) return true; }
  return false;
}

function die(g: Game, why: string) {
  if (g.state !== 'play' || (g.safe > 0 && why !== 'Time is up')) return;
  g.events.push({ k: 'die', x: g.px, y: g.py, why });
  for (const i of g.trail) g.grid[i] = SEA;
  g.trail = []; g.dirty++;
  g.state = 'dying'; g.stateT = 1.6; g.dir = [0, 0]; g.want = [0, 0]; g.acc = 0;
  if (g.mode === 'trial') g.clock = Math.max(0, g.clock - 10);
  else g.lives--;
  // back where the cut started — or onto the nearest bit of the safe rim if a cube or drone is close
  let [rx, ry] = g.cutFrom;
  const near = g.mons.some((m) => (m.land || m.air) && Math.hypot(m.x - rx, m.y - ry) < 5);
  if (at(g, rx, ry) !== LAND || (inner(rx, ry) && near)) {
    const cx = Math.max(1, Math.min(GW - 2, rx)), cy = Math.max(1, Math.min(GH - 2, ry));
    const opts: [number, number, number][] = [[cx, 1, ry], [cx, GH - 2, GH - 1 - ry], [1, cy, rx], [GW - 2, cy, GW - 1 - rx]];
    opts.sort((a, b) => a[2] - b[2]);
    [rx, ry] = opts[0];
  }
  g.px = rx; g.py = ry; g.prev = [rx, ry]; g.cutFrom = [rx, ry];
}

function give(g: Game, k: BonusK, x: number, y: number) {
  let kind: string = k;
  if (k === 'surprise') kind = ['life', 'time', 'money', 'slow', 'speed', 'freeze', 'fast', 'ball', 'fast', 'ball', 'money'][Math.floor(g.f() * 11)];
  let good = true, text = '';
  switch (kind) {
    case 'life': if (g.mode === 'trial') { g.clock += 15; text = '+15 seconds'; } else { g.lives++; text = 'Extra life!'; } break;
    case 'time': if (g.mode === 'trial') { g.clock += 20; text = '+20 seconds'; } else if (Number.isFinite(g.time)) { g.time += 30; text = '+30 seconds'; } else { g.score += 300 * g.level; text = `+${300 * g.level} points`; } break;
    case 'money': g.score += 500 * g.level; text = `+${500 * g.level} points`; break;
    case 'slow': g.fx.slow = 10; text = 'Monsters slowed'; break;
    case 'speed': g.fx.speed = 10; text = 'Speed up!'; break;
    case 'freeze': g.fx.freeze = 6; text = 'Monsters frozen'; break;
    case 'fast': g.fx.fast = 8; good = false; text = 'Surprise! Monsters speed up'; break;
    case 'ball': spawn(g, 'ball'); good = false; text = 'Surprise! Another ball'; break;
  }
  g.events.push({ k: 'bonus', b: kind, good, text, x, y });
}

function close(g: Game) {
  const grid = g.grid, reach = new Uint8Array(GW * GH), stack: number[] = [];
  for (const i of g.trail) grid[i] = LAND;
  for (const m of g.mons) if (!m.land) {
    cells(m.x, m.y, m.r, tmp);
    for (let k = 0; k < tmp.length; k += 2) { const i = tmp[k + 1] * GW + tmp[k]; if (at(g, tmp[k], tmp[k + 1]) === SEA && !reach[i]) { reach[i] = 1; stack.push(i); } }
  }
  while (stack.length) {
    const i = stack.pop()!, x = i % GW;
    for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && grid[j] === SEA && !reach[j]) { reach[j] = 1; stack.push(j); }
  }
  const got = g.trail.slice();
  for (let i = 0; i < GW * GH; i++) if (grid[i] === SEA && !reach[i]) { grid[i] = LAND; got.push(i); }
  for (const i of got) { const dx = (i % GW) - g.px, dy = Math.floor(i / GW) - g.py; g.born[i] = g.t + Math.min(0.7, Math.sqrt(dx * dx + dy * dy) * 0.018); }
  g.trail = []; g.dirty++;
  g.claimed += got.length;
  const n = got.length, pts = Math.round(n * 10 * g.level * (n > 150 ? 1.5 : 1));
  g.score += pts;
  g.events.push({ k: 'claim', n, x: g.px, y: g.py });
  for (const b of g.bonuses.slice()) if (grid[b.y * GW + b.x] === LAND) { g.bonuses.splice(g.bonuses.indexOf(b), 1); give(g, b.k, b.x, b.y); }
  if (g.stopOnLand) g.want = [0, 0];
  if (pct(g) >= g.def.goal) {
    const left = Number.isFinite(g.time) ? Math.max(0, g.time) : 0;
    const bonus = Math.round((pct(g) - g.def.goal) * 10000 * g.level + left * 10 * g.level + 1000 * g.level);
    g.score += bonus; g.state = 'clear'; g.stateT = 3; g.cleared++; g.trail = [];
    g.events.push({ k: 'clear', bonus });
  }
}

function movePlayer(g: Game) {
  const onLand = at(g, g.px, g.py) === LAND;
  let [dx, dy] = g.want;
  if (!onLand) {
    if (!dx && !dy) [dx, dy] = g.dir; // out at sea you cannot stop…
    else if (dx === -g.dir[0] && dy === -g.dir[1]) [dx, dy] = g.dir; // …or turn back onto your trail
  }
  if (!dx && !dy) { g.dir = [0, 0]; return; }
  const nx = g.px + dx, ny = g.py + dy, v = at(g, nx, ny);
  if (v < 0) { g.dir = [0, 0]; return; }
  if (v === TRAIL) { die(g, 'You flew into your own trail'); return; }
  g.dir = [dx, dy]; g.prev = [g.px, g.py]; g.px = nx; g.py = ny;
  if (v === SEA) {
    if (onLand) { g.cutFrom = [g.prev[0], g.prev[1]]; g.events.push({ k: 'cut' }); }
    g.grid[ny * GW + nx] = TRAIL; g.trail.push(ny * GW + nx); g.dirty++;
  } else if (g.trail.length) close(g);
  for (const b of g.bonuses) if (b.x === g.px && b.y === g.py) { g.bonuses.splice(g.bonuses.indexOf(b), 1); give(g, b.k, b.x, b.y); break; }
}

function moveMons(g: Game, dt: number) {
  const tm = (g.state === 'play' || g.state === 'dying' ? 1 : 0) * (g.fx.freeze > 0 ? 0 : g.fx.slow > 0 ? 0.5 : 1) * (g.fx.fast > 0 ? 1.45 : 1);
  const mult = tm * g.def.speed;
  if (!mult) return;
  for (const m of g.mons) {
    const sp = MON_INFO[m.k].speed * mult;
    if (m.cool > 0) m.cool -= dt;
    if (m.land) { rollCube(g, m, sp, dt); continue; }
    if (m.air) { fly(g, m, sp, dt * tm); continue; }
    // sea monsters bounce diagonally
    const nx = m.x + m.vx * sp * dt, ny = m.y + m.vy * sp * dt;
    if (blocked(g, m, nx, m.y)) { if (m.k === 'eater') eat(g, m, Math.round(nx + m.vx * m.r), Math.round(m.y)); m.vx = -m.vx; } else m.x = nx;
    if (blocked(g, m, m.x, ny)) { if (m.k === 'eater') eat(g, m, Math.round(m.x), Math.round(ny + m.vy * m.r)); m.vy = -m.vy; } else m.y = ny;
  }
}

/** a land cube tips over one edge at a time: straight on while it can, turning at walls and the sea;
 *  a hunter turns towards you whenever you are out on the claimed land */
function rollCube(g: Game, m: Mon, sp: number, dt: number) {
  if (m.drop > 0) { m.drop -= dt; if (m.drop <= 0) { m.drop = 0; g.events.push({ k: 'land', x: m.cx, y: m.cy }); } return; }
  if (m.roll >= 1) {
    m.cx = m.nx; m.cy = m.ny; m.roll = 0;
    let opts = DIRS.filter(([dx, dy]) => walkable(g, m.cx + dx, m.cy + dy, m));
    const ahead = opts.find(([dx, dy]) => dx === m.vx && dy === m.vy), fwd = opts.filter(([dx, dy]) => dx !== -m.vx || dy !== -m.vy);
    if (fwd.length) opts = fwd;
    let d: [number, number] | undefined;
    if (m.k === 'hunter' && inner(g.px, g.py) && g.state === 'play' && Math.abs(g.px - m.cx) + Math.abs(g.py - m.cy) < 26 && g.f() < 0.85) {
      let best = Infinity;
      for (const o of opts) { const dd = Math.abs(g.px - m.cx - o[0]) + Math.abs(g.py - m.cy - o[1]); if (dd < best) { best = dd; d = o; } }
    } else d = ahead && g.f() > 0.12 ? ahead : opts[Math.floor(g.f() * opts.length)];
    if (d) { m.vx = d[0]; m.vy = d[1]; m.nx = m.cx + d[0]; m.ny = m.cy + d[1]; }
    else { m.nx = m.cx; m.ny = m.cy; m.roll = 0.6; } // boxed in: wait a moment and look again
  } else if ((m.nx !== m.cx || m.ny !== m.cy) && m.roll < 0.5 && !walkable(g, m.nx, m.ny, m)) {
    // the land ahead just went (an eater bit it): tip back
    m.nx = m.cx; m.ny = m.cy;
  }
  m.roll = Math.min(1, m.roll + sp * dt);
  m.x = m.cx + (m.nx - m.cx) * m.roll; m.y = m.cy + (m.ny - m.cy) * m.roll;
}

/** a drone cruises over the field, picks out where you are, hovers over it and dives */
function fly(g: Game, m: Mon, sp: number, dt: number) {
  const x0 = BORDER, x1 = GW - 1 - BORDER, y0 = BORDER, y1 = GH - 1 - BORDER;
  const glide = (tx: number, ty: number, s: number) => {
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const k = Math.min(1, (s * dt) / d); m.x += dx * k; m.y += dy * k;
  };
  m.pt -= dt;
  switch (m.phase) {
    case 'cruise':
      m.x += m.vx * sp * dt; m.y += m.vy * sp * dt;
      if (m.x < x0 || m.x > x1) { m.vx = -m.vx; m.x = Math.max(x0, Math.min(x1, m.x)); }
      if (m.y < y0 || m.y > y1) { m.vy = -m.vy; m.y = Math.max(y0, Math.min(y1, m.y)); }
      m.alt += (CRUISE - m.alt) * Math.min(1, dt * 3);
      if (m.pt <= 0) {
        if (g.state === 'play' && inner(g.px, g.py) && g.safe <= 0) { m.phase = 'lock'; m.pt = LOCK_T; m.tx = g.px; m.ty = g.py; g.events.push({ k: 'lock', x: m.tx, y: m.ty }); }
        else m.pt = 0.8;
      }
      break;
    case 'lock':
      glide(m.tx, m.ty, sp * 3.2);
      if (m.pt <= 0) { m.phase = 'dive'; m.pt = DIVE_T; }
      break;
    case 'dive': {
      glide(m.tx, m.ty, 40);
      const p = Math.max(0, m.pt / DIVE_T); m.alt = 0.35 + (CRUISE - 0.35) * p * p;
      if (m.pt <= 0) { m.x = m.tx; m.y = m.ty; m.alt = 0.35; slam(g, m); m.phase = 'climb'; m.pt = CLIMB_T; }
      break;
    }
    case 'climb':
      m.alt = 0.35 + (CRUISE - 0.35) * (1 - Math.max(0, m.pt / CLIMB_T));
      if (m.pt <= 0) { m.phase = 'cruise'; m.pt = 6 + g.f() * 5; const a = g.f() * Math.PI * 2; m.vx = Math.cos(a); m.vy = Math.sin(a); }
      break;
  }
}
function slam(g: Game, m: Mon) {
  g.events.push({ k: 'slam', x: m.tx, y: m.ty });
  if (g.state !== 'play' || g.safe > 0) return;
  if (inner(g.px, g.py) && Math.hypot(g.px - m.tx, g.py - m.ty) < 1.2) { die(g, 'A hornet drone got you'); return; }
  if (g.trail.some((i) => Math.hypot((i % GW) - m.tx, Math.floor(i / GW) - m.ty) < 1)) die(g, 'A hornet drone hit your trail');
}

function eat(g: Game, m: Mon, x: number, y: number) {
  if (m.cool > 0 || !inner(x, y) || at(g, x, y) !== LAND) return;
  if (Math.abs(x - g.px) + Math.abs(y - g.py) <= 1) return; // not from under you
  if (g.mons.some((o) => o.land && ((o.cx === x && o.cy === y) || (o.nx === x && o.ny === y)))) return;
  g.grid[y * GW + x] = SEA; g.claimed--; g.dirty++; m.cool = 0.7;
  g.events.push({ k: 'eat', x, y });
}

export function step(g: Game, dt: number) {
  g.t += dt;
  for (const k of ['slow', 'freeze', 'speed', 'fast'] as const) if (g.fx[k] > 0) g.fx[k] = Math.max(0, g.fx[k] - dt);
  if (g.safe > 0) g.safe -= dt;
  if (g.state === 'over') return;
  if (g.state === 'intro') { g.stateT -= dt; if (g.stateT <= 0) g.state = 'play'; return; }
  if (g.state === 'clear') {
    g.stateT -= dt;
    if (g.stateT <= 0) {
      if (g.mode === 'challenge' || (g.mode === 'classic' && g.level >= CLASSIC_LEVELS)) { g.state = 'over'; g.result = 'won'; g.events.push({ k: 'over' }); }
      else { if (g.mode === 'trial') g.clock += 40; startLevel(g, g.level + 1); }
    }
    return;
  }
  if (g.state === 'dying') {
    g.stateT -= dt; for (let left = dt; left > 1e-6; left -= 1 / 120) moveMons(g, Math.min(1 / 120, left));
    if (g.stateT <= 0) {
      if (g.lives <= 0 || (g.mode === 'trial' && g.clock <= 0)) { g.state = 'over'; g.result = g.mode === 'trial' ? 'time' : 'lost'; g.events.push({ k: 'over' }); }
      else { g.state = 'play'; g.safe = 2; }
    }
    return;
  }
  // ---- playing
  if (g.mode === 'trial') {
    g.clock -= dt;
    if (g.clock <= 0) { g.clock = 0; g.state = 'over'; g.result = 'time'; g.events.push({ k: 'over' }); return; }
  } else if (Number.isFinite(g.time)) {
    g.time -= dt;
    if (g.time <= 15 && !g.warned) { g.warned = true; g.events.push({ k: 'warn' }); }
    if (g.time <= 0) { die(g, 'Time is up'); g.time = g.def.time * 0.6; g.warned = false; return; }
  }
  const stepT = 1 / (12 * (g.fx.speed > 0 ? 1.4 : 1));
  g.acc += dt;
  while (g.acc >= stepT && g.state === 'play') { g.acc -= stepT; movePlayer(g); }
  if (g.state !== 'play') return;
  for (let left = dt; left > 1e-6 && g.state === 'play'; left -= 1 / 120) { moveMons(g, Math.min(1 / 120, left)); collide(g); }
  if (g.state !== 'play') return;
  // waiting cubes drop in once there is room for them on the claimed land
  if (g.pend.length && g.fx.freeze <= 0) { g.dropT -= dt; if (g.dropT <= 0) { g.dropT = 1.5; if (placeCube(g, g.pend[0], true)) g.pend.shift(); } }
  // bonuses come and go
  for (const b of g.bonuses) b.t -= dt;
  g.bonuses = g.bonuses.filter((b) => b.t > 0 && g.grid[b.y * GW + b.x] !== LAND);
  g.nextBonus -= dt;
  if (g.nextBonus <= 0) spawnBonus(g);
  if (g.score >= g.nextLife) { g.nextLife = Math.round(g.nextLife * 2.5); if (g.mode !== 'trial') { g.lives++; g.events.push({ k: 'life' }); } }
}

function collide(g: Game) {
  if (g.safe <= 0) {
    const atSea = at(g, g.px, g.py) !== LAND, rim = !inner(g.px, g.py);
    for (const m of g.mons) {
      if (m.air) continue; // drones only hurt when they dive
      const d = Math.hypot(m.x - g.px, m.y - g.py);
      if (m.land) { if (!rim && m.drop <= 0 && d < 0.8) { die(g, `A ${MON_INFO[m.k].name.toLowerCase()} got you`); break; } continue; }
      if (atSea && d < m.r + 0.42) { die(g, `A ${MON_INFO[m.k].name.toLowerCase()} hit you`); break; }
      if (g.trail.length) {
        cells(m.x, m.y, m.r + 0.05, tmp);
        let hit = false;
        for (let k = 0; k < tmp.length; k += 2) if (at(g, tmp[k], tmp[k + 1]) === TRAIL) { hit = true; break; }
        if (hit) { die(g, `A ${MON_INFO[m.k].name.toLowerCase()} hit your trail`); break; }
      }
    }
  }
}

function spawnBonus(g: Game) {
  {
    g.nextBonus = 8 + g.f() * 7;
    const roll = g.f() * 100, k: BonusK = roll < 26 ? 'money' : roll < 44 ? 'time' : roll < 58 ? 'slow' : roll < 70 ? 'speed' : roll < 80 ? 'freeze' : roll < 87 ? 'life' : 'surprise';
    for (let tries = 0; tries < 60; tries++) {
      const x = BORDER + Math.floor(g.f() * (GW - 2 * BORDER)), y = BORDER + Math.floor(g.f() * (GH - 2 * BORDER));
      if (at(g, x, y) !== SEA || g.mons.some((m) => Math.abs(m.x - x) + Math.abs(m.y - y) < 4)) continue;
      const b = { k, x, y, t: 14, id: ++g.ids };
      g.bonuses.push(b); g.events.push({ k: 'spawn', x, y });
      break;
    }
  }
}

/** steer: [dx, dy] while a direction is held; [0, 0] stops on land (out at sea you keep flying) */
export function steer(g: Game, d: [number, number], fromTouch: boolean) { g.want = d; g.stopOnLand = fromTouch; }
