/** Tilism — the rules: a heroine with weight, in a fort of floors, gates and traps. Runs at sixty steps a
 *  second without any drawing. Units: a cell is 32 wide, a storey 64 high; y grows downwards. */
export const CW = 32, RH = 64, DT = 1 / 60, SLAB = 8;
export const HOP = 74, LEAP = 122, TALL = 46, HANG = 50, TOP = 132;
export type Act = 'idle' | 'turn' | 'run' | 'stop' | 'skid' | 'step' | 'hop' | 'leap' | 'reach' | 'hang' | 'climb' | 'lower' | 'fall' | 'land' | 'thud' | 'crouch' | 'crawl' | 'rise' | 'bump' | 'take' | 'drink' | 'arm' | 'draw' | 'sheath' | 'guard' | 'adv' | 'ret' | 'strike' | 'parry' | 'hurt' | 'die' | 'dead' | 'exit' | 'enter';
export interface Input { l?: boolean; r?: boolean; u?: boolean; d?: boolean; a?: boolean }
export interface Actor { id: number; kind: number; x: number; y: number; row: number; dir: 1 | -1; act: Act; t: number; v: number; vy: number; hp: number; max: number; sword: boolean; fell: number; edge: number; n: number; from: number; to: number; done: boolean; free: number; why: string; wait: number; seen: boolean; home: number }
/** a gate of a letter; `open` 0…1, `hold` seconds until it starts to come down. A, B and C close again, D, E and F stay open */
export interface Gate { k: string; c: number; r: number; open: number; hold: number }
export interface Slab { x: number; y: number; vy: number; c: number }
export interface Level { name: string; hint: string; rows: string[]; look: number; dir?: 1 | -1; plan: string; /** words that appear when she comes near: column, row, text */ notes?: [number, number, string][] }
export interface World {
  lv: Level; W: number; H: number; map: string[][]; t: number; oil: number; me: Actor; foes: Actor[]; gates: Gate[]; slabs: Slab[]; loose: Record<number, number>; spikes: Record<number, number>; held: string; was: Input; ev: { k: string; x: number; y: number; n?: number }[]; done: '' | 'won' | 'dead'; seed: number; exit: { c: number; r: number } | null; quiet: boolean;
}
export const SKILL = [{ hp: 3, hit: 0, parry: 0, wait: 1, look: 0 }, { hp: 2, hit: 0.5, parry: 0.12, wait: 0.95, look: 0 }, { hp: 3, hit: 0.62, parry: 0.3, wait: 0.72, look: 1 }, { hp: 3, hit: 0.72, parry: 0.48, wait: 0.56, look: 2 }, { hp: 4, hit: 0.7, parry: 0.5, wait: 0.54, look: 3 }, { hp: 5, hit: 0.76, parry: 0.56, wait: 0.48, look: 4 }];
const rnd = (w: World) => { w.seed = (Math.imul(w.seed, 1103515245) + 12345) & 0x7fffffff; return w.seed / 0x7fffffff; };
const say = (w: World, k: string, x: number, y: number, n?: number) => { if (!w.quiet) w.ev.push({ k, x, y, n }); };
export const floorY = (r: number) => (r + 1) * RH;
export const cell = (w: World, c: number, r: number) => (c < 0 || c >= w.W ? '#' : r < 0 || r >= w.H ? ' ' : w.map[r][c]);
export const wall = (w: World, c: number, r: number) => cell(w, c, r) === '#';
/** is there something to stand on in this cell? the top of a wall counts */
export const floor = (w: World, c: number, r: number) => { const q = cell(w, c, r); return q !== '#' && (q !== ' ' || (r + 1 < w.H && r >= 0 && wall(w, c, r + 1) && c >= 0 && c < w.W)); };
export const col = (x: number) => Math.floor(x / CW);
export const stands = (w: World, x: number, r: number) => floor(w, col(x - 3), r) || floor(w, col(x + 3), r);
const gateAt = (w: World, c: number, r: number) => w.gates.find((g) => g.c === c && g.r === r && g.k !== 'Z');

function actor(id: number, kind: number, c: number, r: number, dir: 1 | -1): Actor { const hp = SKILL[kind].hp; return { id, kind, x: c * CW + 16, y: floorY(r), row: r, dir, act: kind ? 'idle' : 'enter', t: 0, v: 0, vy: 0, hp, max: hp, sword: !!kind, fell: 0, edge: 0, n: 0, from: 0, to: 0, done: false, free: 0, why: '', wait: 0.6, seen: false, home: c }; }
export function newWorld(lv: Level, o: { hp?: number; max?: number; sword?: boolean; oil?: number; seed?: number; quiet?: boolean; empty?: boolean } = {}): World {
  const W = Math.max(...lv.rows.map((q) => q.length)), H = lv.rows.length, map = lv.rows.map((q) => [...q.padEnd(W, ' ')]), w: World = { lv, W, H, map, t: 0, oil: o.oil ?? 3600, me: null as any, foes: [], gates: [], slabs: [], loose: {}, spikes: {}, held: '', was: {}, ev: [], done: '', seed: o.seed ?? 7, exit: null, quiet: !!o.quiet };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const q = map[r][c]; if (q === 'S') { w.me = actor(0, 0, c, r, lv.dir ?? 1); map[r][c] = '_'; } else if (/[1-5]/.test(q)) { if (!o.empty) w.foes.push(actor(w.foes.length + 1, +q, c, r, -1)); map[r][c] = '_'; } else if (/[A-F]/.test(q)) w.gates.push({ k: q, c, r, open: 0, hold: 0 }); else if (q === 'Z') { w.gates.push({ k: 'Z', c, r, open: 0, hold: 0 }); w.exit = { c, r }; } else if (q === '^') w.spikes[r * W + c] = 0; }
  if (!w.me) throw new Error(`no start in ${lv.name}`); if (!lv.rows.some((q) => q.includes('z'))) for (const g of w.gates) if (g.k === 'Z') { g.open = 1; g.hold = 1e9; } for (const f of w.foes) f.dir = w.me.x < f.x ? -1 : 1; w.me.max = o.max ?? 3; w.me.hp = o.hp ?? w.me.max; w.me.sword = !!o.sword; return w;
}
export function clone(w: World): World { return { ...w, map: w.map.map((r) => r.slice()), me: { ...w.me }, foes: w.foes.map((f) => ({ ...f })), gates: w.gates.map((g) => ({ ...g })), slabs: w.slabs.map((s) => ({ ...s })), loose: { ...w.loose }, spikes: { ...w.spikes }, was: { ...w.was }, ev: [] }; }

/** how far one can go in a direction before a wall or a closed gate */
export function limit(w: World, x: number, r: number, dir: number, low = false): number {
  let c = col(x); for (let i = 0; i < 8; i++, c += dir) { const g = gateAt(w, c, r); if (g && g.open < (low ? 0.4 : 0.7)) { const bar = c * CW + 16; if ((bar - x) * dir > 0) return bar - 9 * dir; } if (wall(w, c + dir, r)) return (dir > 0 ? (c + 1) * CW : c * CW) - 9 * dir; } return x + dir * 999;
}
const go = (w: World, a: Actor, dx: number, low = false) => { const d = Math.sign(dx); if (!d) return false; let l = limit(w, a.x, a.row, d, low); const nx = a.x + dx; if (!a.kind) for (const f of w.foes) if (alive(f) && f.row === a.row && f.act !== 'fall' && (f.x - a.x) * d > 0 && (l - (f.x - 17 * d)) * d > 0) l = f.x - 17 * d; /* nobody walks through a sentry */ if ((nx - l) * d >= 0) { a.x = (l - a.x) * d > 0 ? l : a.x; return true; } a.x = nx; return false; };
/** distance to the end of the floor in a direction; at most `max` */
export function toEdge(w: World, x: number, r: number, dir: number, max = 96): number { for (let d = 0; d < max; d += 1) if (!floor(w, col(x + d * dir), r)) return wall(w, col(x + d * dir), r) ? max : Math.max(0, d - 1); return max; }
/** a ledge one could hold: floor of row r begins at the returned x, with air on this side */
function ledge(w: World, x: number, r: number, dir: number, near: number, far: number): number | null {
  for (let c = col(x) - 1; c <= col(x) + 2; c++) { const e = c * CW, inC = dir > 0 ? c : c - 1, outC = dir > 0 ? c - 1 : c, d = (e - x) * dir; if (d < near || d > far) continue; if (floor(w, inC, r) && !floor(w, outC, r) && !wall(w, outC, r) && !wall(w, inC, r)) return e; } return null;
}
/** standing on something is checked in these */
const GROUNDED = new Set<Act>(['turn', 'step', 'stop', 'land', 'thud', 'rise', 'bump', 'take', 'drink', 'arm', 'draw', 'sheath', 'guard', 'strike', 'parry', 'hurt']);
const act = (a: Actor, k: Act) => { a.act = k; a.t = 0; a.done = false; };
export const alive = (a: Actor) => a.act !== 'die' && a.act !== 'dead' && a.hp > 0;
export function hurt(w: World, a: Actor, n: number, why: string, push = 0) {
  if (!alive(a)) return; a.hp -= n; say(w, 'hurt', a.x, a.y - 24, a.id); if (push && a.act !== 'hang') go(w, a, push); if (a.hp <= 0) { a.hp = 0; die(w, a, why); return; } if (a.act === 'hop' || a.act === 'leap' || a.act === 'reach') { const y = floorY(a.row); fall(w, a, 0); a.fell = y; } else if (a.act !== 'fall' && a.act !== 'hang' && a.act !== 'climb' && a.act !== 'lower') act(a, 'hurt');
}
export function die(w: World, a: Actor, why: string) { if (a.act === 'die' || a.act === 'dead') return; a.hp = 0; a.why = why; act(a, 'die'); say(w, a.kind ? 'crumble' : 'died', a.x, a.y - 20, a.kind); }
/** `to` is the floor she has just left: it does not catch her again */
function fall(w: World, a: Actor, vx: number, free = 0) { a.to = Math.abs(a.y - floorY(a.row)) < 0.5 && !stands(w, a.x, a.row) ? a.row : -1; a.fell = a.y; a.v = vx; a.vy = 0; a.free = free; act(a, 'fall'); }

const foeNear = (w: World, a: Actor) => { let b: Actor | null = null; for (const f of w.foes) if (alive(f) && f.row === a.row && f.act !== 'fall' && Math.abs(f.x - a.x) < 176 && sees(w, a, f) && (!b || Math.abs(f.x - a.x) < Math.abs(b.x - a.x))) b = f; return b; };
function sees(w: World, a: Actor, b: Actor) { const d = Math.sign(b.x - a.x) || 1; return (limit(w, a.x, a.row, d) - b.x) * d >= -10; }
const itemAt = (w: World, a: Actor): [number, number] | null => { const c = col(a.x); for (const q of [c, col(a.x + a.dir * 15)]) if ('pPqls'.includes(cell(w, q, a.row))) return [q, a.row]; return null; };

function hero(w: World, i: Input) {
  const a = w.me, p = w.was, dirKey = i.r && !i.l ? 1 : i.l && !i.r ? -1 : 0, tap = (k: keyof Input) => !!i[k] && !p[k]; a.t += DT; if (a.free > 0) a.free -= DT; if (a.wait > 0) a.wait -= DT; const ground = () => { if (!stands(w, a.x, a.row)) { fall(w, a, a.v * 0.55 * a.dir); return false; } return true; };
  if (GROUNDED.has(a.act) && !ground()) { w.was = { ...i }; return; }
  switch (a.act) {
    case 'enter': if (a.t > 0.7) act(a, 'idle'); break;
    case 'idle': {
      if (!ground()) break; a.v = 0; const f = a.sword ? foeNear(w, a) : null; if (f && f.seen && Math.abs(f.x - a.x) < 150 && !dirKey) { a.dir = f.x > a.x ? 1 : -1; act(a, 'draw'); say(w, 'draw', a.x, a.y - 26); break; }
      if (i.u) { if (!dirKey && w.exit && w.exit.r === a.row && Math.abs(a.x - (w.exit.c * CW + 16)) < 24 && w.gates.find((g) => g.k === 'Z')!.open > 0.95) { a.from = a.x; a.to = w.exit.c * CW + 16; act(a, 'exit'); say(w, 'exit', a.x, a.y - 30); break; } if (dirKey === a.dir) { act(a, 'hop'); a.from = a.x; break; } if (!dirKey && tap('u')) { up(w, a); break; } }
      if (i.d && tap('d')) { if (!down(w, a)) act(a, 'crouch'); break; } if (tap('a') && !dirKey) { const q = itemAt(w, a); if (q) { a.from = q[0]; act(a, 'take'); break; } }
      if (dirKey && dirKey !== a.dir) { act(a, 'turn'); break; } if (dirKey) { if (i.a) careful(w, a); else { a.n = 0; a.v = 30; act(a, 'run'); } } break;
    }
    case 'turn': if (a.t > 0.1 && !a.done) { a.dir = -a.dir as 1 | -1; a.done = true; } if (a.t > 0.2) act(a, 'idle'); break;
    case 'step': { const u = Math.min(1, a.t / 0.36); a.x = a.from + (a.to - a.from) * u * u * (3 - 2 * u); if (u >= 1) { if (a.done) { act(a, 'idle'); } else act(a, 'idle'); } break; }
    case 'run': {
      if (tap('u')) { if (a.v > 104) { act(a, 'leap'); a.from = a.x; } else { act(a, 'hop'); a.from = a.x; } break; } if (tap('d')) { act(a, 'crouch'); break; } if (dirKey === -a.dir) { act(a, 'skid'); say(w, 'skid', a.x, a.y); break; } if (!dirKey && a.n > 12) { stopRun(w, a); break; }
      a.v = Math.min(TOP, a.v + 330 * DT); const was = a.n; a.n += a.v * DT; if (go(w, a, a.v * DT * a.dir)) { if (a.v > 70) { act(a, 'bump'); say(w, 'bump', a.x, a.y - 30); } else act(a, 'idle'); a.v = 0; break; } if (Math.floor(was / 22) !== Math.floor(a.n / 22)) say(w, 'foot', a.x, a.y); ground(); break;
    }
    case 'stop': { const u = Math.min(1, a.t / 0.26), e = 1 - (1 - u) ** 2, nx = a.from + (a.to - a.from) * e; go(w, a, nx - a.x); if (a.t > 0.14 && (dirKey || i.u)) { act(a, 'idle'); break; } if (u >= 1) act(a, 'idle'); break; }
    case 'skid': { const slide = Math.min(a.v * 0.15, Math.max(0, toEdge(w, a.x, a.row, a.dir) - 2)); if (a.t < 0.2) go(w, a, (slide / 0.2) * DT * a.dir * (a.t < 0.1 ? 1.4 : 0.6)); if (a.t > 0.3) { a.dir = -a.dir as 1 | -1; a.n = 14; a.v = 74; act(a, dirKey === a.dir ? 'run' : 'idle'); } ground(); break; }
    case 'bump': if (a.t < 0.1) go(w, a, -34 * DT * a.dir); if (a.t > 0.32) act(a, 'idle'); break;
    case 'hop': case 'leap': {
      const far = a.act === 'leap', w0 = far ? 0.05 : 0.13, len = far ? LEAP : HOP, dur = far ? 0.62 : 0.46, u = (a.t - w0) / dur; if (u < 0) { if (far) go(w, a, TOP * DT * a.dir); a.from = a.x; break; } if (!a.done) { a.done = true; a.fell = a.y; say(w, 'jump', a.x, a.y); }
      const hit = go(w, a, (len / dur) * DT * a.dir); a.y = floorY(a.row) - 4 * (far ? 17 : 13) * Math.min(1, u) * (1 - Math.min(1, u)); if (hit) { if (stands(w, a.x, a.row) && a.y > floorY(a.row) - 3) { a.y = floorY(a.row); act(a, 'land'); break; } fall(w, a, 0); a.fell = floorY(a.row); break; }
      if (u >= 1) { a.y = floorY(a.row); if (stands(w, a.x, a.row)) { say(w, 'land', a.x, a.y); if (spiked(w, a)) break; if (far && dirKey === a.dir) { a.v = TOP; a.n = 0; act(a, 'run'); } else if (far) { a.v = TOP * 0.8; stopRun(w, a); } else act(a, 'land'); } else { const e = i.d ? null : ledge(w, a.x, a.row, a.dir, -2, 19); if (e !== null) { hold(w, a, e, a.row + 1); break; } fall(w, a, (len / dur) * 0.25 * a.dir); } } break;
    }
    case 'reach': {
      if (a.t < 0.16) { if (a.edge >= 0) a.x = a.from + (a.to - a.from) * (a.t / 0.16); break; } const u = (a.t - 0.16) / 0.42; if (a.edge >= 0) { a.y = floorY(a.row) - (RH - HANG) * Math.min(1, u * 2.2); if (u > 0.46) hold(w, a, a.edge, a.row); break; }
      a.y = floorY(a.row) - 9 * 4 * Math.min(1, u) * (1 - Math.min(1, u)); if (u > 0.4 && !a.done) { a.done = true; const c = col(a.x); if (floor(w, c, a.row - 1)) { say(w, 'knock', a.x, a.y - TALL); if (cell(w, c, a.row - 1) === '=') w.loose[(a.row - 1) * w.W + c] ??= 0.1; } } if (u >= 1) { a.y = floorY(a.row); act(a, 'land'); } break;
    }
    case 'hang': { const inC = a.dir > 0 ? Math.round(a.edge / CW) : Math.round(a.edge / CW) - 1; if (!floor(w, inC, a.row - 1)) { fall(w, a, 0, 0.3); break; } if (a.t > 0.12 && i.u) { const g = gateAt(w, inC, a.row - 1), shut = g && g.open < 0.7; if (!shut || (inC * CW + 16 - (a.edge + 10 * a.dir)) * a.dir > 2) { a.from = a.x; act(a, 'climb'); say(w, 'climb', a.x, a.y - HANG); } break; } if (tap('d') || (a.t > 0.12 && i.d && !p.d)) { a.y = floorY(a.row - 1) + HANG; fall(w, a, 0, 0.45); } break; }
    case 'climb': { const u = Math.min(1, a.t / 0.62); if (u >= 1) { a.row -= 1; a.y = floorY(a.row); a.x = a.edge + 11 * a.dir; act(a, 'idle'); say(w, 'foot', a.x, a.y); } break; }
    case 'lower': { if (a.t > 0.56) { hold(w, a, a.edge, a.row + 1); } break; }
    case 'fall': {
      a.vy = Math.min(560, a.vy + 1020 * DT); const y0 = a.y; a.y += a.vy * DT; a.row = Math.max(0, Math.min(w.H - 1, Math.ceil(a.y / RH - 0.02) - 1)); if (a.v) { const l = limit(w, a.x, a.row, Math.sign(a.v)), nx = a.x + a.v * DT; if ((nx - l) * Math.sign(a.v) >= 0) a.v = 0; else a.x = nx; a.v *= 0.985; }
      if (a.free <= 0 && !i.d && a.vy < 430) for (let r = 0; r < w.H; r++) { const h = floorY(r); if (y0 - HANG <= h && a.y - HANG > h - 1) { const e = ledge(w, a.x, r, a.dir, -3, 9); if (e !== null) { hold(w, a, e, r + 1); return; } } }
      for (let r = Math.max(0, Math.floor(y0 / RH) - 1); r < w.H; r++) { const h = floorY(r); if (r !== a.to && y0 <= h + 0.01 && a.y >= h) { const c = [a.x, a.x - 7, a.x + 7].find((x) => floor(w, col(x), r) && !wall(w, col(x), r)); if (c !== undefined) { if (c !== a.x) a.x = c > a.x ? col(c) * CW + 4 : (col(c) + 1) * CW - 4; a.row = r; a.y = h; for (const d of [-1, 1]) { const l = limit(w, a.x, r, d); if ((a.x - l) * d > 0) a.x = l; } const drop = h - a.fell; a.v = 0; say(w, drop > 80 ? 'thud' : 'land', a.x, a.y); if (cell(w, col(a.x), r) === '^' && drop > 30) { w.spikes[r * w.W + col(a.x)] = 1; die(w, a, 'spikes'); return; } if (drop > 150) die(w, a, 'fall'); else if (drop > 80) { a.hp -= 1; say(w, 'hurt', a.x, a.y - 24, 0); if (a.hp <= 0) die(w, a, 'fall'); else act(a, 'thud'); } else act(a, 'land'); return; } } }
      if (a.y > w.H * RH + 70) { a.y = w.H * RH + 70; die(w, a, 'deep'); } break;
    }
    case 'land': if (a.t > 0.13 && (dirKey || i.u)) act(a, 'idle'); else if (a.t > 0.3) act(a, i.d ? 'crouch' : 'idle'); break; case 'thud': if (a.t > 0.85) act(a, 'idle'); break;
    case 'crouch': { if (a.v > 0) { const s = Math.min(a.v * DT, Math.max(0, toEdge(w, a.x, a.row, a.dir) - 2)); go(w, a, s * a.dir, true); a.v = Math.max(0, a.v - 330 * DT); } if (!i.d && a.t > 0.18) { const g = gateAt(w, col(a.x), a.row); if (!(g && g.open < 0.7 && Math.abs(a.x - g.c * CW - 16) < 9)) act(a, 'rise'); break; } if (a.v <= 0 && dirKey && a.t > 0.15) { if (dirKey !== a.dir) a.dir = dirKey as 1 | -1; a.from = a.x; act(a, 'crawl'); } if (tap('a')) { const q = itemAt(w, a); if (q) { a.from = q[0]; act(a, 'take'); } } ground(); break; }
    case 'crawl': go(w, a, (13 / 0.3) * DT * a.dir, true); if (!ground()) break; if (a.t > 0.3) { act(a, 'crouch'); a.t = 0.1; } break; case 'rise': if (a.t > 0.18) act(a, 'idle'); break;
    case 'take': if (a.t > 0.3 && !a.done) { a.done = true; const c = a.from, q = cell(w, c, a.row); w.map[a.row][c] = '_'; if (q === 's') { a.sword = true; act(a, 'arm'); say(w, 'arm', a.x, a.y - 30); } else { a.why = q; act(a, 'drink'); } } break;
    case 'drink': if (a.t > 0.62 && !a.done) { a.done = true; const q = a.why; a.why = ''; if (q === 'p') a.hp = Math.min(a.max, a.hp + 1); if (q === 'P') { a.max = Math.min(8, a.max + 1); a.hp = a.max; } if (q === 'l') w.oil += 180; say(w, 'drank', a.x, a.y - 30, 'pPql'.indexOf(q)); if (q === 'q') { a.hp -= 1; if (a.hp <= 0) { die(w, a, 'poison'); break; } } } if (a.t > 1.0) act(a, 'idle'); break;
    case 'arm': if (a.t > 1.3) act(a, 'idle'); break;
    case 'draw': if (a.t > 0.3) act(a, 'guard'); break; case 'sheath': if (a.t > 0.3) act(a, 'idle'); break;
    case 'guard': {
      const f = foeNear(w, a); if (!f || Math.abs(f.x - a.x) > 168) { if (a.t > 0.35) act(a, 'sheath'); break; } if ((f.x - a.x) * a.dir < -4) { a.dir = -a.dir as 1 | -1; a.t = 0; } if (tap('a') && a.wait <= 0) { act(a, 'strike'); break; } if (tap('u')) { act(a, 'parry'); break; } if (tap('d') && Math.abs(f.x - a.x) > 84) { act(a, 'sheath'); break; }
      if (dirKey) { const fwd = dirKey === a.dir; if (fwd && Math.abs(f.x - a.x) < 25) break; act(a, fwd ? 'adv' : 'ret'); a.from = a.x; } break;
    }
    case 'adv': case 'ret': stepFight(w, a, a.act === 'adv' ? 1 : -1); if (a.act !== 'adv' && a.act !== 'ret') break; if (tap('a') && a.wait <= 0) { act(a, 'strike'); break; } if (tap('u')) { act(a, 'parry'); break; } if (a.t > 0.23) act(a, 'guard'); break;
    case 'strike': blow(w, a, w.foes); break; case 'parry': if (a.t > 0.12 && tap('a')) { act(a, 'strike'); a.t = 0.05; a.wait = 0; } else if (a.t > 0.36) act(a, 'guard'); break;
    case 'hurt': if (a.t > 0.36) act(a, a.sword && foeNear(w, a) ? 'guard' : 'idle'); if (!stands(w, a.x, a.row)) fall(w, a, 0); break;
    case 'die': if (a.why !== 'deep' && a.why !== 'spikes' && !stands(w, a.x, a.row) && a.y < w.H * RH + 60) { a.y += 260 * DT; if (floor(w, col(a.x), Math.floor(a.y / RH) - 1) && a.y % RH < 6 && a.y > floorY(a.row)) a.row = Math.floor(a.y / RH) - 1; } if (a.t > 1.1) { act(a, 'dead'); w.done = 'dead'; } break;
    case 'exit': { const u = Math.min(1, a.t / 0.25); a.x = a.from + (a.to - a.from) * u; if (a.t > 1.5) w.done = 'won'; break; }
  }
  w.was = { ...i };
}
function stopRun(w: World, a: Actor) { const e = Math.max(0, toEdge(w, a.x, a.row, a.dir) - 2); a.from = a.x; a.to = a.x + Math.min(a.v * 0.13, e) * a.dir; act(a, 'stop'); }
function careful(w: World, a: Actor) { const l = Math.max(0, (limit(w, a.x, a.row, a.dir) - a.x) * a.dir), d = Math.min(11, toEdge(w, a.x, a.row, a.dir) - 1, l); a.from = a.x; a.to = a.x + Math.max(0, d) * a.dir; act(a, 'step'); }
function hold(w: World, a: Actor, e: number, row: number) { a.edge = e; a.row = row; a.x = e - 8 * a.dir; a.y = floorY(row - 1) + HANG; a.v = 0; a.vy = 0; act(a, 'hang'); say(w, 'grab', a.x, a.y - HANG); }
/** jump up: to a ledge if there is one within reach, else against the ceiling */
function up(w: World, a: Actor) { a.edge = -1; a.from = a.x; for (const d of [a.dir, -a.dir]) { const e = ledge(w, a.x, a.row - 1, d, -10, 30); if (e === null) continue; const x = e - 8 * d, c = col(x); if (wall(w, c, a.row) || (limit(w, a.x, a.row, Math.sign(x - a.x) || 1) - x) * (Math.sign(x - a.x) || 1) < -3) continue; a.dir = d as 1 | -1; a.edge = e; a.to = x; break; } act(a, 'reach'); }
/** climb down over an edge close by */
function down(w: World, a: Actor): boolean { for (const d of [a.dir, -a.dir]) { const e = ledge(w, a.x, a.row, d, -19, 0); if (e === null) continue; a.dir = d as 1 | -1; a.edge = e; a.from = a.x; act(a, 'lower'); return true; } return false; }
function stepFight(w: World, a: Actor, s: number) { const d = s * a.dir, nx = a.x + (17 / 0.23) * DT * d; if (a.kind && !stands(w, nx + d * 8, a.row)) return; go(w, a, nx - a.x); if (!stands(w, a.x, a.row)) fall(w, a, 0); }
function blow(w: World, a: Actor, others: Actor[]) {
  if (a.t > 0.16 && !a.done) { a.done = true; say(w, 'swing', a.x + 20 * a.dir, a.y - 28); for (const o of others) { const d = (o.x - a.x) * a.dir; if (!alive(o) || o.row !== a.row || d < -6 || d > 49 || o.act === 'fall') continue; if (o.act === 'parry' && o.t < 0.34 && o.dir === -a.dir) { say(w, 'clang', (a.x + o.x) / 2, a.y - 30); if (o.kind) o.wait = 0; act(a, 'guard'); a.wait = 0.55; /* a parried blow leaves one open */ return; } hurt(w, o, 1, 'sword', 17 * a.dir); if (!a.kind) a.wait = 0.2; break; } if (!a.kind && a.wait <= 0) a.wait = 0.1; }
  if (a.t > 0.4) act(a, 'guard');
}
function spiked(w: World, a: Actor): boolean { const c = col(a.x), k = a.row * w.W + c; if (cell(w, c, a.row) !== '^') return false; w.spikes[k] = 1; die(w, a, 'spikes'); return true; }

function foe(w: World, a: Actor) {
  const me = w.me, S = SKILL[a.kind], d = me.x - a.x, dist = Math.abs(d), near = alive(me) && me.row === a.row && dist < 250 && sees(w, a, me) && me.act !== 'fall'; a.t += DT; a.wait -= DT;
  if (near && !a.seen && dist < 230) { a.seen = true; a.wait = 0.45; say(w, 'alert', a.x, a.y - 50); } if (!near && a.seen && a.act === 'guard' && a.t > 2.5) a.seen = false;
  const parries = () => { if (me.act !== 'strike' || me.t > 0.05 || dist > 62 || a.done) return false; a.done = true; if (rnd(w) < S.parry + (a.n > 0 ? 0.2 : 0)) { act(a, 'parry'); return true; } return false; }; if (a.n > 0) a.n -= DT;
  switch (a.act) {
    case 'idle': if (a.seen && a.wait <= 0) { a.dir = d > 0 ? 1 : -1; act(a, 'guard'); a.wait = 0.2; } if (!stands(w, a.x, a.row)) fall(w, a, 0); break;
    case 'guard': {
      if (!near) { if (a.t > 1.6) act(a, 'idle'); break; } if (d * a.dir < 0 && a.t > 0.2) { a.dir = d > 0 ? 1 : -1; a.t = 0; } const armed = me.sword && ['guard', 'adv', 'ret', 'strike', 'parry', 'draw', 'hurt'].includes(me.act);
      if (parries()) break; if (near && me.act === 'adv' && me.t < 0.02 && dist < 68 && a.wait <= 0.12 && rnd(w) < S.hit * 0.55) { act(a, 'strike'); a.wait = S.wait * (0.6 + rnd(w) * 0.8); break; } if (me.act !== 'strike') a.done = false; if (a.wait > 0) break;
      if (dist > 46) { const nx = a.x + a.dir * 26, c = col(nx); if (stands(w, nx, a.row) && !'^x'.includes(cell(w, c, a.row))) { act(a, 'adv'); a.from = a.x; a.wait = dist > 90 ? 0 : 0.1 + rnd(w) * 0.25; } else a.wait = 0.3; } else if (dist < 23 && rnd(w) < 0.5) { act(a, 'ret'); a.wait = 0.15; } else if (rnd(w) < (armed ? S.hit : 0.9)) { act(a, 'strike'); a.wait = S.wait * (0.6 + rnd(w) * 0.8); } else a.wait = S.wait * 0.5 * rnd(w); break;
    }
    case 'adv': case 'ret': if (parries()) break; if (dist > 44 || a.act === 'ret') stepFight(w, a, a.act === 'adv' ? 1 : -1); if ((a.act as Act) === 'fall') break; if (a.t > 0.25) act(a, 'guard'); break; case 'strike': { blow(w, a, [me]); break; }
    case 'parry': if (a.t > 0.2 && a.wait <= 0 && dist < 50) { act(a, 'strike'); a.t = 0.03; a.wait = S.wait; } else if (a.t > 0.34) { act(a, 'guard'); a.wait = Math.min(a.wait, 0.1); } break; case 'hurt': if (a.t > 0.34) { act(a, 'guard'); a.wait = 0.1 + rnd(w) * 0.25; a.n = 1.1; /* wary after a hit */ } if (!stands(w, a.x, a.row)) fall(w, a, 0); break;
    case 'fall': { a.vy = Math.min(560, a.vy + 1020 * DT); const y0 = a.y; a.y += a.vy * DT; for (let r = a.row; r < w.H; r++) { const h = floorY(r); if (r !== a.to && y0 <= h + 0.01 && a.y >= h && stands(w, a.x, r)) { const drop = h - a.fell; a.y = h; a.row = r; say(w, 'thud', a.x, a.y); if (cell(w, col(a.x), r) === '^' || drop > 150) die(w, a, 'fall'); else { a.hp -= drop > 80 ? 1 : 0; if (a.hp <= 0) die(w, a, 'fall'); else act(a, 'guard'); } return; } } if (a.y > w.H * RH + 70) die(w, a, 'deep'); break; }
    case 'die': if (a.t > 1) act(a, 'dead'); break;
  }
  const c = col(a.x), k = a.row * w.W + c; if (alive(a) && w.spikes[k] !== undefined && w.spikes[k] > 0.6 && a.act === 'hurt') die(w, a, 'spikes');
}

/** the blades of a column: 0 open … 1 shut */
export const blade = (w: World, c: number, r: number) => { if (w.me.row !== r) return 0; const p = (w.t + c * 0.41) % 1.5; return p < 0.07 ? p / 0.07 : p < 0.17 ? 1 : p < 0.5 ? 1 - (p - 0.17) / 0.33 : 0; };
export function step(w: World, i: Input) {
  if (w.done) return; w.t += DT; const me = w.me; if (me.act !== 'enter' && me.act !== 'exit' && alive(me)) { w.oil -= DT; if (w.oil <= 0) { w.oil = 0; die(w, me, 'dark'); } } hero(w, i); for (const f of w.foes) if (f.act !== 'dead') foe(w, f);
  // plates, and gates that follow them
  let down = w.held; for (const a of [me, ...w.foes]) if (a.act !== 'dead' && a.act !== 'fall' && a.act !== 'hang' && a.act !== 'climb' && !(a.act === 'leap' && a.done) && !(a.act === 'hop' && a.done)) { const q = cell(w, col(a.x), a.row); if (/[a-fz]/.test(q) && Math.abs(a.y - floorY(a.row)) < 2) down += q; }
  for (const g of w.gates) { const on = down.includes(g.k.toLowerCase()); if (on) { if (g.hold <= 0 && g.open < 0.99) say(w, g.k === 'Z' ? 'door' : 'gate', g.c * CW + 16, floorY(g.r) - 30); g.hold = g.k > 'C' ? 1e9 : 5.2; } if (g.hold > 0) { g.open = Math.min(1, g.open + DT / (g.k === 'Z' ? 1.4 : g.k > 'C' ? 0.9 : 0.45)); g.hold -= DT; if (g.hold <= 0) say(w, 'closing', g.c * CW + 16, floorY(g.r) - 30); } else if (g.open > 0) { const was = g.open; g.open = Math.max(0, g.open - DT / 3.2); if (was > 0 && g.open === 0) say(w, 'shut', g.c * CW + 16, floorY(g.r)); } }
  // loose floors
  for (const a of [me, ...w.foes]) if (a.act !== 'dead' && a.act !== 'fall' && a.act !== 'hang' && a.act !== 'lower' && Math.abs(a.y - floorY(a.row)) < 1) { const c = col(a.x), k = a.row * w.W + c; if (cell(w, c, a.row) === '=' && w.loose[k] === undefined) { w.loose[k] = 0; say(w, 'creak', a.x, a.y); } }
  for (const k in w.loose) { w.loose[k] += DT; if (w.loose[k] > 0.42) { const r = Math.floor(+k / w.W), c = +k % w.W; delete w.loose[k]; w.map[r][c] = ' '; w.slabs.push({ x: c * CW + 16, y: floorY(r), vy: 0, c }); say(w, 'crack', c * CW + 16, floorY(r)); } }
  for (const s of w.slabs) { s.vy = Math.min(600, s.vy + 1020 * DT); const y0 = s.y; s.y += s.vy * DT; for (const a of [me, ...w.foes]) if (alive(a) && Math.abs(a.x - s.x) < 19 && y0 < a.y - 30 && s.y >= a.y - TALL && !(a.act === 'fall') && s.vy > 60) { hurt(w, a, 1, 'stone'); s.vy = 60; } for (let r = 0; r < w.H; r++) { const h = floorY(r); if (y0 < h && s.y >= h && floor(w, s.c, r)) { const q = cell(w, s.c, r); if (q === '=') { w.map[r][s.c] = ' '; w.slabs.push({ x: s.x, y: h, vy: s.vy * 0.6, c: s.c }); } else if (/[a-fz]/.test(q)) { if (!w.held.includes(q)) w.held += q; } else if (q === '_' || q === 't' || q === '|') w.map[r][s.c] = q === '_' ? ',' : q; s.y = 1e6; say(w, 'crash', s.x, h); break; } } }
  if (w.slabs.length) w.slabs = w.slabs.filter((s) => s.y < w.H * RH + 200);
  // spikes and blades
  const c = col(me.x); for (const key in w.spikes) { const k = +key, r = Math.floor(k / w.W), q = k % w.W, x = q * CW + 16, close = alive(me) && ((me.row === r && Math.abs(me.x - x) < 46) || (Math.abs(me.x - x) < 26 && me.act === 'fall' && me.y < floorY(r) && floorY(r) - me.y < 150)), was = w.spikes[k]; if (was === 0 && !close) continue; w.spikes[k] = close ? Math.min(1, was + DT / 0.12) : Math.max(0, was - DT / 1.2); if (close && was === 0) say(w, 'spikes', x, floorY(r)); }
  if (alive(me)) { const k = me.row * w.W + c; if (w.spikes[k] > 0.7 && Math.abs(me.x - c * CW - 16) < 13 && (me.act === 'run' || me.act === 'skid' || (me.act === 'stop' && me.t < 0.1)) ) die(w, me, 'spikes'); for (const q of [c - 1, c, c + 1]) if (cell(w, q, me.row) === 'x') { const b = blade(w, q, me.row); if (b > 0.6 && (w.t + q * 0.41) % 1.5 < 0.17 && Math.abs(me.x - q * CW - 16) < 9 && me.act !== 'hang') die(w, me, 'blades'); } }
  if (me.row >= 0) for (let q = Math.max(0, c - 7); q < Math.min(w.W, c + 8); q++) if (cell(w, q, me.row) === 'x') { const p = (w.t + q * 0.41) % 1.5; if (p < DT) say(w, 'blade', q * CW + 16, floorY(me.row) - 20); }
}

// ------------------------------------------------------------------ plans: moves written as text
/** T turn · W careful step · 1–9 run so many cells · H hop · J1–J9 run up and leap · U up (and climb) · D down over the edge · B let go · G take · E leave · . wait · C crouch and slide */
export class Plan {
  q: string[]; private n = 0; private at = 0; private started = false; private wantUp = false; stuck = false; private x0 = 0;
  constructor(s: string) { this.q = s.match(/J\d|[TWHUDBGE.C]|\d/g) ?? []; }
  get over() { return !this.q.length; }
  input(w: World): Input {
    const a = w.me, k = this.q[0]; if (!k || a.act === 'enter') return {}; const f: Input = a.dir > 0 ? { r: true } : { l: true }, b: Input = a.dir > 0 ? { l: true } : { r: true }, next = () => { this.q.shift(); this.started = false; this.n = 0; }; this.n++; if (this.n > 900) { this.stuck = true; return {}; }
    const calm = a.act === 'idle' || a.act === 'hang';
    if (!this.started) { if (!calm) return k === 'B' ? {} : a.act === 'crouch' ? {} : {}; this.started = true; this.at = this.n; this.x0 = a.x; this.wantUp = false; if (a.act === 'hang' && !'UB.'.includes(k)) { this.stuck = true; return {}; } }
    const t = this.n - this.at; switch (k[0]) {
      case 'T': if (t === 0) return b; if (calm && t > 2) next(); return {}; case 'W': if (t === 0) return { ...f, a: true }; if (calm && t > 2) next(); return {}; case 'H': if (t < 3) return { ...f, u: true }; if (calm && t > 6) next(); return {};
      case 'U': if (a.act === 'hang') return t % 2 ? { u: true } : {}; if (t === 0) return { u: true }; if (a.act === 'idle' && t > 4) next(); return a.act === 'climb' ? {} : {}; case 'D': if (t === 0) return { d: true }; if (a.act === 'hang' || (a.act === 'idle' && t > 4)) next(); return {};
      case 'B': if (t % 2 === 0 && a.act === 'hang') return { d: true }; if (a.act === 'idle' && t > 2) next(); return {}; case 'G': if (t === 0) return { a: true }; if (calm && t > 3) next(); return {}; case 'E': return t % 2 ? { u: true } : {}; case '.': if (t >= 30) next(); return {}; case 'C': if (t < 20) return { d: true }; if (calm) next(); return {};
      case 'J': { const d = +k.slice(1) * CW - 6; if (this.wantUp) { if (calm && t > 8) next(); return {}; } if (Math.abs(a.x - this.x0) >= d && a.v > 104) { this.wantUp = true; return { ...f, u: true }; } if (a.act !== 'run' && a.act !== 'idle') { this.stuck = true; return {}; } return f; }
      default: { const d = +k * CW - 16; if (this.wantUp) { if (calm) next(); return {}; } if (Math.abs(a.x - this.x0) >= d) { this.wantUp = true; return {}; } if (a.act !== 'run' && a.act !== 'idle') { this.wantUp = true; return {}; } return f; }
    }
  }
}
