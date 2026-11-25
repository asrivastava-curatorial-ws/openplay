/** Zone Cutter 3D rules: a grid of land and sea. The cutter flies over the land freely; out over the
 *  sea it leaves a trail and cannot stop or turn back. Reaching land again closes the trail, and every
 *  part of the sea with no sea monster in it becomes land. Claim the target share before the clock runs
 *  out. Sea monsters kill you by touching your trail (or you, out at sea); land monsters roam the land. */
import { rng } from '../../core/rng';
import { CHALLENGES, CLASSIC_LEVELS, MON_INFO, applyPattern, classicDef, freeDef, survivalDef, type FreeOpts, type LevelDef, type MonK } from './levels';

export const GW = 60, GH = 40, BORDER = 2, SEA = 0, LAND = 1, TRAIL = 2;
export type Mode = 'classic' | 'challenge' | 'trial' | 'survival' | 'free';
export type BonusK = 'life' | 'time' | 'money' | 'slow' | 'speed' | 'freeze' | 'surprise';
export const BONUS_INFO: Record<BonusK, { name: string; col: string }> = {
  life: { name: 'Extra life', col: '#f85149' }, time: { name: 'Extra time', col: '#58a6ff' }, money: { name: 'Bonus points', col: '#e3b341' },
  slow: { name: 'Slow monsters', col: '#3fb950' }, speed: { name: 'Speed up', col: '#f0883e' }, freeze: { name: 'Freeze', col: '#79c0ff' }, surprise: { name: 'Surprise', col: '#a371f7' },
};
export interface Mon { k: MonK; x: number; y: number; vx: number; vy: number; r: number; land: boolean; cool: number; id: number }
export interface Bonus { k: BonusK; x: number; y: number; t: number; id: number }
export type Ev =
  | { k: 'claim'; n: number; x: number; y: number }
  | { k: 'die'; x: number; y: number; why: string }
  | { k: 'bonus'; b: string; good: boolean; text: string; x: number; y: number }
  | { k: 'eat'; x: number; y: number }
  | { k: 'clear'; bonus: number } | { k: 'over' } | { k: 'start' } | { k: 'life' } | { k: 'warn' } | { k: 'cut' } | { k: 'spawn'; x: number; y: number };
export interface Game {
  mode: Mode; grid: Uint8Array; born: Float32Array; px: number; py: number; prev: [number, number]; dir: [number, number]; want: [number, number]; acc: number;
  trail: number[]; cutFrom: [number, number]; mons: Mon[]; bonuses: Bonus[]; level: number; def: LevelDef; lives: number; score: number; time: number; clock: number;
  fx: { slow: number; freeze: number; speed: number; fast: number }; state: 'intro' | 'play' | 'dying' | 'clear' | 'over'; stateT: number; safe: number; t: number;
  claimed: number; total: number; nextBonus: number; nextLife: number; ids: number; events: Ev[]; f: () => number; result: '' | 'lost' | 'won' | 'time';
  free?: FreeOpts; cleared: number; stopOnLand: boolean; warned: boolean; dirty: number;
}

const at = (g: Game, x: number, y: number) => (x < 0 || y < 0 || x >= GW || y >= GH ? -1 : g.grid[y * GW + x]);
const inner = (x: number, y: number) => x >= BORDER && y >= BORDER && x < GW - BORDER && y < GH - BORDER;
export const pct = (g: Game) => g.claimed / g.total;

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
    f: rng({ seed: o.seed }).f, result: '', free: o.free, cleared: 0, stopOnLand: false, warned: false, dirty: 1,
  };
  startLevel(g, o.level ?? 1);
  return g;
}

function spawn(g: Game, k: MonK) {
  const info = MON_INFO[k], f = g.f;
  for (let tries = 0; tries < 400; tries++) {
    let x: number, y: number;
    if (info.land) {
      // somewhere on the land, well away from you
      x = Math.floor(f() * GW); y = Math.floor(f() * GH);
      if (at(g, x, y) !== LAND || Math.abs(x - g.px) + Math.abs(y - g.py) < 18) continue;
    } else {
      x = BORDER + 2 + Math.floor(f() * (GW - 2 * BORDER - 4)); y = BORDER + 2 + Math.floor(f() * (GH - 2 * BORDER - 4));
      if (Math.abs(x - g.px) + Math.abs(y - g.py) < 10) continue;
    }
    const m: Mon = { k, x, y, vx: f() < 0.5 ? -1 : 1, vy: f() < 0.5 ? -1 : 1, r: info.r, land: info.land, cool: 0, id: ++g.ids };
    if (k === 'big') { m.x += 0.5; m.y += 0.5; }
    if (blocked(g, m, m.x, m.y)) continue;
    if (!info.land) { // keep sea monsters out of tiny pockets
      let room = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(g, Math.round(m.x) + dx, Math.round(m.y) + dy) === SEA) room++;
      if (room < 16) continue;
    }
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
  g.mons = []; g.bonuses = [];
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
  // back where the cut started — unless a land monster is waiting there
  let [rx, ry] = g.cutFrom;
  const landMons = g.mons.filter((m) => m.land);
  const danger = (x: number, y: number) => landMons.reduce((d, m) => Math.min(d, Math.abs(m.x - x) + Math.abs(m.y - y)), 99);
  if (at(g, rx, ry) !== LAND || danger(rx, ry) < 5) {
    let best = -1;
    for (let k = 0; k < 80; k++) {
      const x = Math.floor(g.f() * GW), y = g.f() < 0.5 ? 0 : GH - 1;
      if (at(g, x, y) === LAND && danger(x, y) > best) { best = danger(x, y); rx = x; ry = y; }
    }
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

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function moveMons(g: Game, dt: number) {
  const mult = (g.state === 'play' || g.state === 'dying' ? 1 : 0) * (g.fx.freeze > 0 ? 0 : g.fx.slow > 0 ? 0.5 : 1) * (g.fx.fast > 0 ? 1.45 : 1) * g.def.speed;
  if (!mult) return;
  const onLand = at(g, g.px, g.py) === LAND;
  for (const m of g.mons) {
    const sp = MON_INFO[m.k].speed * mult;
    if (m.cool > 0) m.cool -= dt;
    if (m.k === 'hunter' && onLand && g.state === 'play' && Math.abs(g.px - m.x) + Math.abs(g.py - m.y) < 24) {
      // creep towards you along the land
      const tx = Math.sign(g.px - m.x), ty = Math.sign(g.py - m.y), s = sp * dt;
      const ax = Math.abs(g.px - m.x) > Math.abs(g.py - m.y);
      const tryMove = (dx: number, dy: number) => { if (!dx && !dy) return false; const nx = m.x + dx * s, ny = m.y + dy * s; if (blocked(g, m, nx, ny)) return false; m.x = nx; m.y = ny; return true; };
      if (!(ax ? tryMove(tx, 0) || tryMove(0, ty) : tryMove(0, ty) || tryMove(tx, 0))) for (const [dx, dy] of DIRS) if (tryMove(dx, dy)) break;
      continue;
    }
    // everyone else bounces diagonally
    const nx = m.x + m.vx * sp * dt, ny = m.y + m.vy * sp * dt;
    if (blocked(g, m, nx, m.y)) { if (m.k === 'eater') eat(g, m, Math.round(nx + m.vx * m.r), Math.round(m.y)); m.vx = -m.vx; } else m.x = nx;
    if (blocked(g, m, m.x, ny)) { if (m.k === 'eater') eat(g, m, Math.round(m.x), Math.round(ny + m.vy * m.r)); m.vy = -m.vy; } else m.y = ny;
  }
}

function eat(g: Game, m: Mon, x: number, y: number) {
  if (m.cool > 0 || !inner(x, y) || at(g, x, y) !== LAND) return;
  if (Math.abs(x - g.px) + Math.abs(y - g.py) <= 1) return; // not from under you
  if (g.mons.some((o) => o.land && Math.round(o.x) === x && Math.round(o.y) === y)) return;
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
  // bonuses come and go
  for (const b of g.bonuses) b.t -= dt;
  g.bonuses = g.bonuses.filter((b) => b.t > 0 && g.grid[b.y * GW + b.x] !== LAND);
  g.nextBonus -= dt;
  if (g.nextBonus <= 0) spawnBonus(g);
  if (g.score >= g.nextLife) { g.nextLife = Math.round(g.nextLife * 2.5); if (g.mode !== 'trial') { g.lives++; g.events.push({ k: 'life' }); } }
}

function collide(g: Game) {
  if (g.safe <= 0) {
    const atSea = at(g, g.px, g.py) !== LAND;
    for (const m of g.mons) {
      const d = Math.hypot(m.x - g.px, m.y - g.py);
      if (m.land) { if (d < m.r + 0.45) { die(g, `A ${MON_INFO[m.k].name.toLowerCase()} got you`); break; } continue; }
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
