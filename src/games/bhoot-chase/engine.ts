/** Bhoot Chase — a maze chase. Gappu eats laddoos through the lanes of an old haveli while four bhoots hunt
 *  him, each in its own way: Vetal makes straight for him, Chudail cuts him off ahead, Brahmarakshas closes
 *  the pincer from beyond Vetal, and Munjya loses its nerve when it gets close. A diya turns the tables for
 *  a few seconds. Positions are kept in sixteenths of a tile so that every turn happens exactly at a tile
 *  centre. */
import { MAZES, type MazeDef } from './mazes';

export const COLS = 28, ROWS = 31, U = 16;
export type Dir = 0 | 1 | 2 | 3; // up, left, down, right — also the order in which ties are broken
export const DX = [0, -1, 0, 1], DY = [-1, 0, 1, 0];
const REV = (d: Dir) => ((d + 2) % 4) as Dir;
const BASE = 9.2; // tiles a second at full speed
export const GHOSTS = [
  { name: 'Vetal', col: '#ff5a4f', nick: 'Straight for you' },
  { name: 'Chudail', col: '#ff8fd0', nick: 'Cuts you off' },
  { name: 'Brahmarakshas', col: '#4fdcea', nick: 'The pincer' },
  { name: 'Munjya', col: '#ffb347', nick: 'Loses its nerve' },
];
/** where each bhoot heads when the waves send them home: off the corners of the maze */
const CORNERS: [number, number][] = [[25, -3], [2, -3], [27, 31], [0, 31]];
export const TREATS = [
  { name: 'Mango', pts: 100 }, { name: 'Jalebi', pts: 300 }, { name: 'Samosa', pts: 500 }, { name: 'Kulfi', pts: 700 },
  { name: 'Barfi', pts: 1000 }, { name: 'Coconut', pts: 2000 }, { name: 'Lotus', pts: 3000 }, { name: 'Temple bell', pts: 5000 },
];
const DOOR_X = 14 * U, OUT_Y = 11 * U + 8, HOUSE_Y = 14 * U + 8;

export interface Maze { def: MazeDef; cell: Uint8Array; slow: Uint8Array; wrap: Uint8Array }
/** 0 open · 1 wall · 2 the house door · 3 inside the house */
export function parse(def: MazeDef): Maze {
  const cell = new Uint8Array(COLS * ROWS), slow = new Uint8Array(COLS * ROWS), wrap = new Uint8Array(ROWS);
  def.rows.forEach((r, y) => {
    for (let x = 0; x < COLS; x++) {
      const c = r[x];
      cell[y * COLS + x] = c === '#' ? 1 : c === '-' ? 2 : c === 'G' ? 3 : 0;
      if (c === 'T') slow[y * COLS + x] = 1;
    }
    if (r[0] !== '#') wrap[y] = 1;
  });
  return { def, cell, slow, wrap };
}
export function cellAt(m: Maze, x: number, y: number) {
  if (y < 0 || y >= ROWS) return 1;
  if (x < 0 || x >= COLS) { if (!m.wrap[y]) return 1; x = (x + COLS) % COLS; }
  return m.cell[y * COLS + x];
}
const open = (m: Maze, x: number, y: number) => cellAt(m, x, y) === 0;

export interface Actor { x: number; y: number; dir: Dir; acc: number }
export interface Player extends Actor { want: Dir | null; stall: number; moving: boolean; chomp: number }
export type GMode = 'house' | 'leave' | 'out' | 'eyes' | 'enter';
export interface Ghost extends Actor { id: number; mode: GMode; fright: boolean; reverse: boolean; dots: number; homeX: number; bob: number }
export type Phase = 'ready' | 'play' | 'eat' | 'dying' | 'clear' | 'over';
export interface Game {
  diff: number; level: number; mazeIdx: number; maze: Maze; score: number; lives: number; extra: boolean;
  dots: Uint8Array; left: number; total: number; eaten: number;
  p: Player; gs: Ghost[];
  phase: Phase; phaseT: number; t: number; first: boolean;
  wave: number; waveT: number; frightT: number; frightLen: number; chain: number; eatAt: { x: number; y: number; pts: number } | null;
  fruit: { kind: number; t: number } | null; fruitsShown: number; got: number[];
  idle: number; useGlobal: boolean; globalDots: number;
  events: string[]; pops: { x: number; y: number; text: string; t: number; col: string }[];
  rs: number;
}

function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

/** the maze for each level: two at the haveli, three in the bazaar, four at the ghat, four at the mandir, then the last two by turns */
export function mazeFor(level: number) { if (level <= 2) return 0; if (level <= 5) return 1; if (level <= 9) return 2; if (level <= 13) return 3; return 2 + (Math.floor((level - 14) / 4) % 2); }
export function speeds(level: number) {
  if (level === 1) return { p: 0.8, pf: 0.9, g: 0.75, gt: 0.4, gf: 0.5, e: 1.0 };
  if (level <= 4) return { p: 0.9, pf: 0.95, g: 0.85, gt: 0.45, gf: 0.55, e: 1.1 };
  if (level <= 20) return { p: 1, pf: 1, g: 0.95, gt: 0.5, gf: 0.6, e: 1.2 };
  return { p: 0.9, pf: 0.9, g: 0.95, gt: 0.5, gf: 0.95, e: 1.2 };
}
const FRIGHT = [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1];
const elroyDots = (level: number) => (level === 1 ? 20 : level === 2 ? 30 : level <= 5 ? 40 : level <= 8 ? 50 : level <= 11 ? 60 : level <= 14 ? 80 : level <= 18 ? 100 : 120);
function waves(level: number) { return level === 1 ? [7, 20, 7, 20, 5, 20, 5, Infinity] : level <= 4 ? [7, 20, 7, 20, 5, 1033, 1 / 60, Infinity] : [5, 20, 5, 20, 5, 1037, 1 / 60, Infinity]; }
const treatFor = (level: number) => (level === 1 ? 0 : level === 2 ? 1 : level <= 4 ? 2 : level <= 6 ? 3 : level <= 8 ? 4 : level <= 10 ? 5 : level <= 12 ? 6 : 7);
const DOT_LIMIT = (level: number, id: number) => (level === 1 ? [0, 0, 30, 60][id] : level === 2 ? [0, 0, 0, 50][id] : 0);

export function newGame(diff: number, seed: number, startLevel = 1): Game {
  const g = {
    diff, level: startLevel, mazeIdx: 0, maze: parse(MAZES[0]), score: 0, lives: diff === 0 ? 5 : 3, extra: false,
    dots: new Uint8Array(COLS * ROWS), left: 0, total: 0, eaten: 0,
    p: null as unknown as Player, gs: [] as Ghost[],
    phase: 'ready' as Phase, phaseT: 0, t: 0, first: true,
    wave: 0, waveT: 0, frightT: 0, frightLen: 0, chain: 0, eatAt: null,
    fruit: null, fruitsShown: 0, got: [] as number[],
    idle: 0, useGlobal: false, globalDots: 0,
    events: [] as string[], pops: [] as Game['pops'], rs: (Math.imul(seed + 17, 2654435761) | 1) >>> 0,
  };
  newLevel(g);
  return g;
}
function newLevel(g: Game) {
  g.mazeIdx = mazeFor(g.level); g.maze = parse(MAZES[g.mazeIdx]);
  g.left = 0;
  g.maze.def.rows.forEach((r, y) => { for (let x = 0; x < COLS; x++) { const c = r[x], v = c === '.' ? 1 : c === 'o' ? 2 : 0; g.dots[y * COLS + x] = v; if (v) g.left++; } });
  g.total = g.left; g.eaten = 0; g.fruitsShown = 0; g.fruit = null; g.useGlobal = false;
  g.gs = GHOSTS.map((_, id) => ({ id, x: 0, y: 0, dir: 1 as Dir, acc: 0, mode: 'house' as GMode, fright: false, reverse: false, dots: 0, homeX: [DOOR_X, DOOR_X, 12 * U, 16 * U][id], bob: 0 }));
  resetActors(g);
}
function resetActors(g: Game) {
  g.p = { x: DOOR_X, y: 23 * U + 8, dir: 1, acc: 0, want: null, stall: 0, moving: false, chomp: 0 };
  for (const gh of g.gs) {
    gh.acc = 0; gh.fright = false; gh.reverse = false; gh.bob = 0;
    if (gh.id === 0) { gh.mode = 'out'; gh.x = DOOR_X; gh.y = OUT_Y; gh.dir = 1; }
    else { gh.mode = 'house'; gh.x = gh.homeX; gh.y = HOUSE_Y; gh.dir = gh.id === 1 ? 2 : 0; }
  }
  g.wave = 0; g.waveT = 0; g.frightT = 0; g.idle = 0; g.fruit = null;
  g.phase = 'ready'; g.phaseT = 0;
}

const tileOf = (a: Actor) => [(((a.x >> 4) % COLS) + COLS) % COLS, a.y >> 4] as const;
const atCentre = (a: Actor) => (a.x & 15) === 8 && (a.y & 15) === 8;
const scattering = (g: Game) => g.wave % 2 === 0;
function elroy(g: Game) { const d = elroyDots(g.level); return g.left <= d / 2 ? 2 : g.left <= d ? 1 : 0; }

/** the tile a bhoot is aiming for */
export function target(g: Game, gh: Ghost): [number, number] {
  const p = g.p, [px, py] = tileOf(p);
  if (gh.mode === 'eyes') return [13, 11];
  if (scattering(g) && !(gh.id === 0 && elroy(g) > 0)) return CORNERS[gh.id];
  if (gh.id === 0) return [px, py];
  if (gh.id === 1) return [px + DX[p.dir] * 4, py + DY[p.dir] * 4];
  if (gh.id === 2) { const ax = px + DX[p.dir] * 2, ay = py + DY[p.dir] * 2, [vx, vy] = tileOf(g.gs[0]); return [ax * 2 - vx, ay * 2 - vy]; }
  const [gx, gy] = tileOf(gh);
  return (gx - px) ** 2 + (gy - py) ** 2 > 64 ? [px, py] : CORNERS[3];
}
function choose(g: Game, gh: Ghost): Dir {
  const [cx, cy] = tileOf(gh), back = REV(gh.dir);
  const opts: Dir[] = [];
  for (const d of [0, 1, 2, 3] as Dir[]) if (d !== back && open(g.maze, cx + DX[d], cy + DY[d])) opts.push(d);
  if (!opts.length) return back;
  if (gh.fright && gh.mode === 'out') return opts[Math.floor(rnd(g) * opts.length)];
  const [tx, ty] = target(g, gh);
  let best = opts[0], bd = Infinity;
  for (const d of opts) { const nx = cx + DX[d], ny = cy + DY[d], dd = (nx - tx) ** 2 + (ny - ty) ** 2; if (dd < bd) { bd = dd; best = d; } }
  return best;
}

/** advance an actor one sixteenth of a tile at a time, calling `decide` at every tile centre */
function travel(a: Actor, units: number, decide: (a: Actor) => boolean) {
  a.acc += units;
  while (a.acc >= 1) {
    a.acc -= 1;
    if (atCentre(a) && !decide(a)) { a.acc = 0; return; }
    a.x += DX[a.dir]; a.y += DY[a.dir];
    if (a.x < 0) a.x += COLS * U; else if (a.x >= COLS * U) a.x -= COLS * U;
  }
}

function eatDot(g: Game, x: number, y: number) {
  const i = y * COLS + x, v = g.dots[i];
  if (!v) return;
  g.dots[i] = 0; g.left--; g.eaten++; g.idle = 0;
  if (v === 1) { add(g, 10); g.p.stall = 1 / 60; g.events.push('dot'); }
  else {
    add(g, 50); g.p.stall = 3 / 60; g.events.push('power');
    g.frightLen = (FRIGHT[g.level - 1] ?? 0) * (g.diff === 0 ? 1.4 : g.diff >= 2 ? 0.75 : 1);
    g.chain = 0;
    for (const gh of g.gs) if (gh.mode !== 'eyes' && gh.mode !== 'enter') { if (gh.mode === 'out') gh.reverse = true; gh.fright = g.frightLen > 0; }
    g.frightT = g.frightLen;
  }
  // the bhoots in the house leave as laddoos are eaten
  if (g.useGlobal) { g.globalDots++; }
  else { const nx = g.gs.find((gh) => gh.mode === 'house'); if (nx) nx.dots++; }
  if (g.eaten === 70 || g.eaten === 170) { g.fruit = { kind: treatFor(g.level), t: 9.5 }; g.fruitsShown++; g.events.push('fruitShow'); }
  if (g.left === 0) { g.phase = 'clear'; g.phaseT = 0; g.events.push('clear'); }
}
function add(g: Game, pts: number) {
  g.score += pts;
  if (!g.extra && g.score >= 10000) { g.extra = true; g.lives++; g.events.push('extra'); }
}

function releaseGhosts(g: Game, dt: number) {
  g.idle += dt;
  const inHouse = g.gs.filter((gh) => gh.mode === 'house');
  if (!inHouse.length) { g.useGlobal = false; return; }
  const next = inHouse[0];
  if (g.useGlobal) {
    const need = [0, 7, 17, 32][next.id];
    if (g.globalDots >= need) next.mode = 'leave';
  } else if (next.dots >= DOT_LIMIT(g.level, next.id)) next.mode = 'leave';
  if (g.idle >= (g.level >= 5 ? 3 : 4)) { next.mode = 'leave'; g.idle = 0; }
}

export function step(g: Game, dt: number, want: Dir | null) {
  g.t += dt; g.phaseT += dt;
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter((p) => p.t < 1.6);
  switch (g.phase) {
    case 'ready': if (g.phaseT >= (g.first ? 3.6 : 2)) { g.phase = 'play'; g.phaseT = 0; g.first = false; } return;
    case 'eat': if (g.phaseT >= 0.9) { g.phase = 'play'; g.phaseT = 0; g.eatAt = null; } else { moveEyes(g, dt); } return;
    case 'dying':
      if (g.phaseT >= 1.8) {
        g.lives--;
        if (g.lives <= 0) { g.phase = 'over'; g.phaseT = 0; g.events.push('over'); return; }
        g.useGlobal = true; g.globalDots = 0;
        resetActors(g);
      }
      return;
    case 'clear':
      if (g.phaseT >= 2.4) { g.level++; newLevel(g); g.events.push('level'); }
      return;
    case 'over': return;
  }
  const sp = speeds(g.level), m = g.maze, p = g.p;
  // the waves of scatter and chase, paused while the bhoots are frightened
  if (g.frightT > 0) {
    g.frightT -= dt;
    if (g.frightT <= 0) { g.frightT = 0; for (const gh of g.gs) gh.fright = false; }
  } else {
    g.waveT += dt;
    const W = waves(g.level);
    if (g.waveT >= W[g.wave] && g.wave < W.length - 1) { g.waveT = 0; g.wave++; for (const gh of g.gs) if (gh.mode === 'out') gh.reverse = true; }
  }
  if (g.fruit) { g.fruit.t -= dt; if (g.fruit.t <= 0) g.fruit = null; }
  releaseGhosts(g, dt);
  // Gappu
  if (want !== null) p.want = want;
  if (p.want !== null && p.want === REV(p.dir)) p.dir = p.want;
  if (p.stall > 0) p.stall -= dt;
  else {
    const fr = g.frightT > 0;
    travel(p, (fr ? sp.pf : sp.p) * BASE * U * dt, () => {
      const [tx, ty] = tileOf(p);
      eatDot(g, tx, ty);
      if (p.want !== null && p.want !== p.dir && open(m, tx + DX[p.want], ty + DY[p.want])) p.dir = p.want;
      if (!open(m, tx + DX[p.dir], ty + DY[p.dir])) { p.moving = false; return false; }
      p.moving = true; return true;
    });
    if (p.moving) p.chomp += dt * 14;
  }
  if (g.phase !== 'play') return;
  // the treat under the house
  if (g.fruit && Math.abs(p.x - DOOR_X) < 10 && Math.abs(p.y - (17 * U + 8)) < 10) {
    const T = TREATS[g.fruit.kind]; add(g, T.pts); g.got.push(g.fruit.kind); g.pops.push({ x: DOOR_X, y: 17 * U + 8, text: String(T.pts), t: 0, col: '#ff9de2' }); g.fruit = null; g.events.push('fruit');
  }
  // the bhoots
  const el = elroy(g);
  for (const gh of g.gs) moveGhost(g, gh, dt, sp, el);
  collide(g);
}
function ghostSpeed(g: Game, gh: Ghost, sp: ReturnType<typeof speeds>, el: number) {
  const k = g.diff === 0 ? 0.92 : g.diff >= 2 ? 1.04 : 1;
  if (gh.mode === 'eyes' || gh.mode === 'enter') return 1.7;
  if (gh.mode === 'house' || gh.mode === 'leave') return 0.5;
  const [tx, ty] = tileOf(gh);
  if (g.maze.slow[ty * COLS + tx]) return sp.gt;
  if (gh.fright) return sp.gf;
  if (gh.id === 0 && el) return (sp.g + 0.05 * el) * k;
  return sp.g * k;
}
function moveEyes(g: Game, dt: number) { const sp = speeds(g.level); for (const gh of g.gs) if (gh.mode === 'eyes' || gh.mode === 'enter') moveGhost(g, gh, dt, sp, 0); }
function moveGhost(g: Game, gh: Ghost, dt: number, sp: ReturnType<typeof speeds>, el: number) {
  const units = ghostSpeed(g, gh, sp, el) * BASE * U * dt;
  if (gh.mode === 'out' || gh.mode === 'eyes') {
    travel(gh, units, () => {
      const [tx, ty] = tileOf(gh);
      if (gh.mode === 'eyes' && ty === 11 && (tx === 13 || tx === 14)) { gh.mode = 'enter'; return false; }
      if (gh.reverse) { gh.reverse = false; const r = REV(gh.dir); if (open(g.maze, tx + DX[r], ty + DY[r])) { gh.dir = r; return true; } }
      gh.dir = choose(g, gh);
      return true;
    });
    return;
  }
  // inside the house the bhoots follow their own paths, through the door
  gh.acc += units;
  while (gh.acc >= 1) {
    gh.acc -= 1;
    if (gh.mode === 'house') { gh.y += gh.dir === 0 ? -1 : 1; if (gh.y <= HOUSE_Y - 6) gh.dir = 2; else if (gh.y >= HOUSE_Y + 6) gh.dir = 0; }
    else if (gh.mode === 'leave') {
      if (gh.x !== DOOR_X) { gh.x += Math.sign(DOOR_X - gh.x); gh.dir = gh.x < DOOR_X ? 3 : 1; }
      else if (gh.y > OUT_Y) { gh.y -= 1; gh.dir = 0; }
      else { gh.mode = 'out'; gh.dir = 1; gh.acc = 0; return; }
    } else {
      if (gh.x !== DOOR_X) gh.x += Math.sign(DOOR_X - gh.x);
      else if (gh.y < HOUSE_Y) { gh.y += 1; gh.dir = 2; }
      else { gh.mode = 'leave'; gh.fright = false; gh.acc = 0; return; }
    }
  }
}
function collide(g: Game) {
  const p = g.p;
  for (const gh of g.gs) {
    if (gh.mode !== 'out') continue;
    let dx = Math.abs(gh.x - p.x); if (dx > COLS * U / 2) dx = COLS * U - dx;
    if (dx >= 10 || Math.abs(gh.y - p.y) >= 10) continue;
    if (gh.fright) {
      const pts = 200 * 2 ** g.chain; g.chain = Math.min(3, g.chain + 1);
      add(g, pts); gh.fright = false; gh.mode = 'eyes';
      g.eatAt = { x: gh.x, y: gh.y, pts }; g.pops.push({ x: gh.x, y: gh.y, text: String(pts), t: 0, col: '#79e2ff' });
      g.phase = 'eat'; g.phaseT = 0; g.events.push('eatGhost');
      return;
    }
    g.phase = 'dying'; g.phaseT = 0; g.events.push('die');
    return;
  }
}
/** the bhoot's look: blue and flashing when frightened */
export function frightLook(g: Game, gh: Ghost): 'none' | 'blue' | 'flash' {
  if (!gh.fright) return 'none';
  return g.frightT < Math.min(2, g.frightLen * 0.4) && Math.floor(g.frightT * 5) % 2 === 0 ? 'flash' : 'blue';
}
