/** Pinball: Nebula Patrol — table layout, ball physics and rules. The table is 400×780 units with y
 *  pointing down the table. Physics runs in small substeps: walls and posts are segments and circles,
 *  flippers are tapered capsules that hand their speed to the ball, bumpers and slingshots kick, and
 *  kickout holes, rollovers, drop targets, a ramp, an orbit and a gravity well drive the missions.
 *
 *  The rules follow the old space-cadet tables: hit a mission target to pick a mission, shoot the
 *  launch ramp to accept it, finish it to be promoted (Cadet up to Fleet Admiral). Fuel drains while
 *  you play and the ramp refuels you; run dry and the mission is lost. */

export const TW = 400, TH = 780, R = 9.5, PLUNGE_Y = 724;
const G = 1250, SUB = 12;
export type P = [number, number];
interface Seg { a: P; b: P; r: number; e: number; kick?: number; tag?: string; oneWay?: P; on?: (g: Game) => boolean }
interface Circ { c: P; r: number; e: number; kick?: number; tag?: string; on?: (g: Game) => boolean }
export interface Flipper { p: P; len: number; r1: number; r2: number; rest: number; up: number; a: number; w: number; side: -1 | 1; held: boolean }
export interface Ball { x: number; y: number; vx: number; vy: number; held: number; hole: string; ramp: number; trail: P[]; inside: Record<string, boolean> }
export interface Sensor { id: string; c: P; r: number }

// ------------------------------------------------------------------ the table
const segs: Seg[] = [], circs: Circ[] = [];
const wall = (pts: P[], e = 0.45, r = 3, tag?: string) => { for (let i = 0; i + 1 < pts.length; i++) segs.push({ a: pts[i], b: pts[i + 1], r, e, tag }); };
const arc = (cx: number, cy: number, rad: number, a0: number, a1: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad] as P; });
// outer shell: a big arch over the top, the left wall, the right wall beside the shooter lane
wall(arc(200, 200, 190, Math.PI, Math.PI * 2, 30));
wall([[10, 200], [10, 640], [16, 790]]);
wall([[390, 200], [390, 780]]);
// shooter lane and its one-way gate at the top
wall([[362, 780], [362, 268]], 0.3, 3);
segs.push({ a: [362, 268], b: [390, 238], r: 2.5, e: 0.3, oneWay: [0, -1], tag: 'gate' });
// lower left: outlane / inlane divider, the inlane guide onto the flipper, slingshot
wall([[42, 560], [42, 640], [108, 690]], 0.3, 3);
wall([[42, 640], [46, 790]], 0.3, 3);
wall([[72, 560], [72, 626]], 0.4, 4); wall([[72, 626], [104, 650]], 0.4, 4);
segs.push({ a: [104, 650], b: [72, 560], r: 4, e: 0.6, kick: 520, tag: 'sling' });
// lower right, mirrored about x = 185 (the shooter lane takes the rest)
const mx = (p: P): P => [370 - p[0], p[1]];
wall(([[42, 560], [42, 640], [108, 690]] as P[]).map(mx), 0.3, 3);
wall(([[42, 640], [46, 790]] as P[]).map(mx), 0.3, 3);
wall([[298, 560], [298, 626]], 0.4, 4); wall([[298, 626], [266, 650]], 0.4, 4);
segs.push({ a: [266, 650], b: [298, 560], r: 4, e: 0.6, kick: 520, tag: 'sling' });
// the hyperspace chute up the left side: its mouth faces the right flipper's cross-table shot
wall([[62, 336], [48, 290], [48, 260], [62, 218]], 0.35, 3);
// a one-way gate over the chute: balls fly up through it, balls coming down the arch roll off into the field
segs.push({ a: [10, 210], b: [64, 214], r: 2.5, e: 0.25, oneWay: [0, -1], tag: 'gate' });
// three re-entry lanes at the top
export const LANES_X = [150, 194, 238];
for (const x of [128, 172, 216, 260]) wall([[x, 70], [x, 118]], 0.4, 3);
for (const c of [[128, 70], [172, 70], [216, 70], [260, 70], [62, 336], [72, 560], [298, 560]] as P[]) circs.push({ c, r: 4, e: 0.5 });
// attack bumpers
export const BUMPERS: P[] = [[128, 182], [192, 166], [160, 238]];
for (const c of BUMPERS) circs.push({ c, r: 21, e: 0.6, kick: 760, tag: 'bumper' });
// mission targets stacked on the right (top, middle, bottom), drop targets guarding the black hole
export const MTARGETS: P[] = [[352, 360], [352, 398], [352, 436]];
MTARGETS.forEach(([x, y], i) => segs.push({ a: [x, y - 14], b: [x, y + 14], r: 3, e: 0.5, tag: `mt${i}` }));
export const DROPS: number[] = [158, 185, 212];
DROPS.forEach((x, i) => segs.push({ a: [x - 11, 386], b: [x + 11, 386], r: 4, e: 0.35, tag: `drop${i}`, on: (g) => g.drops[i] }));
// the centre post that hyperspace raises between the flippers
export const POST: P = [185, 748];
circs.push({ c: POST, r: 6, e: 0.5, on: (g) => g.post > 0 });
// flippers
export const makeFlippers = (): Flipper[] => [
  { p: [112, 696], len: 62, r1: 11, r2: 6, rest: 0.5, up: -0.42, a: 0.5, w: 0, side: -1, held: false },
  { p: [258, 696], len: 62, r1: 11, r2: 6, rest: Math.PI - 0.5, up: Math.PI + 0.42, a: Math.PI - 0.5, w: 0, side: 1, held: false },
];
// sensors: re-entry lanes, the four F-U-E-L lanes at the bottom, the chute and the ramp mouth
export const SENSORS: Sensor[] = [
  { id: 're0', c: [150, 98], r: 10 }, { id: 're1', c: [194, 98], r: 10 }, { id: 're2', c: [238, 98], r: 10 },
  { id: 'lane0', c: [26, 660], r: 11 }, { id: 'lane1', c: [57, 600], r: 11 }, { id: 'lane2', c: [313, 600], r: 11 }, { id: 'lane3', c: [345, 660], r: 11 },
  { id: 'orbit', c: [28, 300], r: 14 }, { id: 'ramp', c: [300, 252], r: 15 },
];
export const HOLES: Record<string, P> = { wormA: [86, 318], wormB: [292, 318], black: [185, 330] };
export const WELL: P = [185, 496];
/** the launch ramp: a plastic tube from the right of the table over to the left inlane */
export const RAMP: P[] = [[300, 252], [308, 196], [296, 150], [256, 131], [190, 129], [124, 137], [82, 166], [62, 220], [57, 330], [57, 450], [57, 540]];
export { segs as SEGS, circs as CIRCS };

// ------------------------------------------------------------------ rules
export const RANKS = ['Cadet', 'Ensign', 'Lieutenant', 'Captain', 'Lt Commander', 'Commander', 'Commodore', 'Admiral', 'Fleet Admiral'];
export type What = 'ramp' | 're' | 'bumper' | 'target' | 'orbit' | 'worm' | 'black' | 'drop' | 'lanes' | 'jackpot';
export interface Mission { name: string; goal: string; what: What; n: number; pts: number }
const M = (name: string, goal: string, what: What, n: number, pts: number): Mission => ({ name, goal, what, n, pts });
/** four missions for each group of ranks: picked by the top, middle or bottom mission target, or all three lit */
export const TIERS: Mission[][] = [
  [M('Launch Training', 'Shoot the launch ramp', 'ramp', 3, 500000), M('Re-entry Training', 'Roll through the re-entry lanes', 're', 3, 500000),
    M('Target Practice', 'Hit the attack bumpers', 'bumper', 8, 500000), M('Science', 'Hit any targets', 'target', 9, 750000)],
  [M('Comet Chase', 'Shoot the hyperspace chute', 'orbit', 2, 750000), M('Satellite Salvage', 'Sink the wormholes', 'worm', 3, 750000),
    M('Asteroid Sweep', 'Knock down drop targets', 'drop', 6, 750000), M('Rescue Run', 'Open and sink the black hole', 'black', 1, 1000000)],
  [M('Recon Flight', 'Shoot the launch ramp', 'ramp', 4, 1000000), M('Radiation Storm', 'Hit the attack bumpers', 'bumper', 20, 1000000),
    M('Wormhole Survey', 'Sink the wormholes', 'worm', 4, 1000000), M('Time Rift', 'Shoot the hyperspace chute', 'orbit', 3, 1500000)],
  [M('Plague Ship', 'Roll over the fuel lanes', 'lanes', 8, 1500000), M('Alien Armada', 'Hit any targets', 'target', 15, 1500000),
    M('Deep Patrol', 'Roll through the re-entry lanes', 're', 6, 1500000), M('Black Hole Alert', 'Sink the black hole', 'black', 2, 2000000)],
];
export const MAELSTROM = M('Maelstrom', 'Three balls! Sink the black hole for jackpots', 'jackpot', 3, 5000000);
export const tierOf = (rank: number) => (rank === 0 ? 0 : rank <= 2 ? 1 : rank <= 4 ? 2 : 3);
const FUEL_STEP = 20;

export interface Game {
  balls: Ball[]; flip: Flipper[]; score: number; ball: number; extra: number; rank: number;
  sel: number; mission: Mission | null; prog: number; missionsDone: number; mLit: boolean[];
  re: boolean[]; fuel: boolean[]; fuelT: number; hyper: number; post: number; bumpLv: number; outExtra: boolean; extraLit: boolean;
  mult: number; save: number; plunger: number; pulling: boolean; tilt: number; tilted: boolean; over: boolean;
  drops: boolean[]; bankT: number; bumpFlash: number[]; tFlash: number[]; well: number; jackpots: number;
  unlimited: boolean; debug: boolean; red: boolean; events: string[]; msgs: string[]; t: number; nudge: P;
  ballSaved: boolean; lastL: boolean; lastR: boolean;
}
const newBall = (): Ball => ({ x: 376, y: 712, vx: 0, vy: 0, held: 0, hole: '', ramp: -1, trail: [], inside: {} });
export function newGame(): Game {
  return {
    balls: [newBall()], flip: makeFlippers(), score: 0, ball: 1, extra: 0, rank: 0,
    sel: -1, mission: null, prog: 0, missionsDone: 0, mLit: [false, false, false],
    re: [false, false, false], fuel: [true, true, true, true], fuelT: 0, hyper: 0, post: 0, bumpLv: 0, outExtra: false, extraLit: false,
    mult: 1, save: 0, plunger: 0, pulling: false, tilt: 0, tilted: false, over: false,
    drops: [true, true, true], bankT: 0, bumpFlash: [0, 0, 0], tFlash: [0, 0, 0], well: 0, jackpots: 0,
    unlimited: false, debug: false, red: false, events: [], msgs: ['Welcome aboard, Cadet!'], t: 0, nudge: [0, 0],
    ballSaved: false, lastL: false, lastR: false,
  };
}
/** the mission the lit targets point at */
export function selected(g: Game): Mission | null {
  if (g.sel < 0) return null;
  if (g.sel === 3 && g.rank >= 7) return MAELSTROM;
  return TIERS[tierOf(g.rank)][g.sel];
}
export const need = (g: Game) => (g.mission ? g.mission.n + (g.rank >= 8 && g.mission !== MAELSTROM ? Math.ceil(g.mission.n / 2) : 0) : 0);
/** the line the side panel shows */
export function status(g: Game): string {
  if (g.over) return 'Game over';
  if (g.mission) return `${g.mission.name}: ${g.mission.goal} (${g.prog}/${need(g)})`;
  const s = selected(g);
  if (s) return `${s.name} selected — shoot the launch ramp to accept`;
  return 'Hit the mission targets to select a mission';
}
export const blackOpen = (g: Game) => !g.drops.some(Boolean) || g.mission === MAELSTROM || g.extraLit;
const add = (g: Game, pts: number, mult = true) => { g.score += pts * (mult ? g.mult : 1); };
function say(g: Game, s: string) { g.msgs.push(s); if (g.msgs.length > 4) g.msgs.shift(); }
function progress(g: Game, what: What, k = 1) {
  const m = g.mission;
  if (!m || m.what !== what) return;
  g.prog += k;
  const n = need(g);
  if (g.prog < n) { say(g, `${m.name}: ${g.prog}/${n}`); return; }
  add(g, m.pts, false); g.missionsDone++; g.events.push('mission');
  say(g, `Mission completed! ${m.pts.toLocaleString('en-IN')}`);
  g.mission = null; g.prog = 0; g.sel = -1; g.mLit.fill(false);
  if (g.rank < RANKS.length - 1) { g.rank++; g.events.push('rank'); say(g, `Promoted to ${RANKS[g.rank]}!`); }
  if (g.missionsDone % 3 === 0) { g.extraLit = true; say(g, 'Extra ball lit at the black hole'); }
}
function abort(g: Game, why: string) {
  if (!g.mission) return;
  say(g, `${why} — ${g.mission.name} aborted`); g.events.push('abort');
  g.mission = null; g.prog = 0;
}
function accept(g: Game) {
  const m = selected(g);
  if (!m) return;
  g.mission = m; g.prog = 0; add(g, 10000); g.events.push('accept');
  say(g, `Mission accepted: ${m.name} — ${m.goal}`);
  if (m === MAELSTROM) startMultiball(g);
}
function startMultiball(g: Game) {
  g.events.push('multi');
  for (let k = 0; k < 2; k++) { const b = newBall(); b.x = HOLES.black[0] + (k ? 16 : -16); b.y = HOLES.black[1] + 24; b.vx = k ? 170 : -170; b.vy = 260; g.balls.push(b); }
  g.save = Math.max(g.save, 12);
}
/** the typed codes from the original table */
export const CODES = ['hidden test', '1max', 'bmax', 'gmax', 'rmax', 'hmax', 'omax'];
export function code(g: Game, c: string): string {
  switch (c) {
    case 'hidden test': g.debug = !g.debug; return g.debug ? 'Hidden test: drag the ball with the mouse' : 'Hidden test off';
    case '1max': g.extra++; g.events.push('extra'); return 'Extra ball!';
    case 'bmax': g.unlimited = !g.unlimited; return g.unlimited ? 'Unlimited balls' : 'Unlimited balls off';
    case 'gmax': g.well = 12; g.events.push('well'); return 'Gravity well active';
    case 'rmax': if (g.rank < RANKS.length - 1) { g.rank++; g.events.push('rank'); } return `Promoted to ${RANKS[g.rank]}`;
    case 'hmax': g.score = 1_000_000_000; return '1,000,000,000 points';
    case 'omax': g.red = !g.red; return g.red ? 'Red alert!' : 'Colours restored';
  }
  return '';
}

// ------------------------------------------------------------------ physics
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function collideSeg(b: Ball, s: Seg) {
  const ax = s.a[0], ay = s.a[1], dx = s.b[0] - ax, dy = s.b[1] - ay, L2 = dx * dx + dy * dy;
  const t = clamp(((b.x - ax) * dx + (b.y - ay) * dy) / L2, 0, 1), px = ax + t * dx, py = ay + t * dy;
  let nx = b.x - px, ny = b.y - py;
  const d = Math.hypot(nx, ny), lim = R + s.r;
  if (d >= lim || d < 1e-6) return 0;
  nx /= d; ny /= d;
  if (s.oneWay && b.vx * s.oneWay[0] + b.vy * s.oneWay[1] > 0) return 0;
  b.x += nx * (lim - d); b.y += ny * (lim - d);
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + s.e) * vn * nx; b.vy -= (1 + s.e) * vn * ny;
    if (s.kick && -vn > 60) { b.vx += nx * s.kick; b.vy += ny * s.kick; }
    // a little friction along the wall
    const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty; b.vx -= tx * vt * 0.02; b.vy -= ty * vt * 0.02;
    return -vn;
  }
  return 0.001;
}
function collideCirc(b: Ball, c: Circ) {
  let nx = b.x - c.c[0], ny = b.y - c.c[1];
  const d = Math.hypot(nx, ny), lim = R + c.r;
  if (d >= lim || d < 1e-6) return 0;
  nx /= d; ny /= d;
  b.x = c.c[0] + nx * lim; b.y = c.c[1] + ny * lim;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= (1 + c.e) * vn * nx; b.vy -= (1 + c.e) * vn * ny; }
  if (c.kick) { b.vx += nx * c.kick * 0.55; b.vy += ny * c.kick * 0.55; }
  return Math.max(1, -vn);
}
function collideFlipper(b: Ball, f: Flipper) {
  const tx = f.p[0] + Math.cos(f.a) * f.len, ty = f.p[1] + Math.sin(f.a) * f.len;
  const dx = tx - f.p[0], dy = ty - f.p[1], L2 = dx * dx + dy * dy;
  const t = clamp(((b.x - f.p[0]) * dx + (b.y - f.p[1]) * dy) / L2, 0, 1), px = f.p[0] + t * dx, py = f.p[1] + t * dy;
  let nx = b.x - px, ny = b.y - py;
  const d = Math.hypot(nx, ny), lim = R + f.r1 + (f.r2 - f.r1) * t;
  if (d >= lim || d < 1e-6) return;
  nx /= d; ny /= d;
  b.x += nx * (lim - d); b.y += ny * (lim - d);
  // speed of the flipper surface where it touches the ball
  const rx = px - f.p[0], ry = py - f.p[1], fvx = -f.w * ry, fvy = f.w * rx;
  const rvx = b.vx - fvx, rvy = b.vy - fvy, vn = rvx * nx + rvy * ny;
  if (vn < 0) { const e = 0.28; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
}

function hitTag(g: Game, tag: string, b: Ball) {
  if (tag === 'bumper') {
    const i = BUMPERS.findIndex((c) => Math.hypot(b.x - c[0], b.y - c[1]) < 40);
    if (i >= 0) g.bumpFlash[i] = 0.18;
    add(g, 500 * (1 + g.bumpLv) + g.rank * 100); g.events.push('bumper'); progress(g, 'bumper');
  } else if (tag === 'sling') { add(g, 100); g.events.push('sling'); }
  else if (tag.startsWith('mt')) missionTarget(g, +tag[2]);
  else if (tag.startsWith('drop')) {
    const i = +tag[4];
    if (!g.drops[i]) return;
    g.drops[i] = false; add(g, 3000); g.events.push('drop');
    progress(g, 'drop'); progress(g, 'target');
    if (!g.drops.some(Boolean)) { add(g, 20000); g.bankT = 30; g.well = Math.max(g.well, 6); g.events.push('bank'); say(g, 'Target bank down — the black hole is open'); }
  }
}
function missionTarget(g: Game, i: number) {
  g.tFlash[i] = 0.3; g.events.push('target');
  if (g.mission) { add(g, 1500); progress(g, 'target'); return; }
  add(g, 1000);
  if (g.mLit.every(Boolean)) g.mLit.fill(false);
  g.mLit[i] = true;
  g.sel = g.mLit.every(Boolean) ? 3 : i;
  say(g, `${selected(g)!.name} selected — shoot the launch ramp`);
}
function sense(g: Game, b: Ball, id: string) {
  if (id.startsWith('re')) {
    const i = +id[2];
    g.re[i] = true; add(g, 500); g.events.push('roll'); progress(g, 're');
    if (g.re.every(Boolean)) {
      g.re.fill(false); g.bumpLv = Math.min(3, g.bumpLv + 1); g.mult = Math.min(5, g.mult + 1); add(g, 10000); g.events.push('mult');
      say(g, `Re-entry complete — bumpers upgraded, field ×${g.mult}`);
    }
  } else if (id.startsWith('lane')) {
    const i = +id[4], out = i === 0 || i === 3;
    add(g, out ? 1000 : 2000); g.events.push('roll');
    if (!g.fuel[i]) { g.fuel[i] = true; g.fuelT = 0; }
    progress(g, 'lanes');
    if (out && g.outExtra) { g.outExtra = false; g.extra++; g.events.push('extra'); say(g, 'Extra ball!'); }
  } else if (id === 'orbit' && b.vy < -200) {
    g.hyper++;
    const pts = [10000, 25000, 50000, 100000][g.hyper - 1] + g.rank * 2500;
    add(g, pts); g.events.push('orbit');
    if (g.hyper >= 4) { g.hyper = 0; g.post = 25; g.outExtra = true; g.events.push('hyper'); say(g, 'Hyperspace jump! Centre post up, extra ball at the outlanes'); }
    else say(g, `Hyperspace ${g.hyper}/4 — ${(pts * g.mult).toLocaleString('en-IN')}`);
    progress(g, 'orbit');
  }
}
function rampDone(g: Game) {
  add(g, 5000 + 1000 * g.rank); g.events.push('rampDone');
  const low = g.fuel.some((f) => !f);
  g.fuel.fill(true); g.fuelT = 0;
  if (!g.mission && g.sel >= 0) accept(g);
  else { say(g, low ? 'Launch ramp — refuelled' : 'Launch ramp'); progress(g, 'ramp'); }
}
function holeScore(g: Game, id: string) {
  if (id === 'black') {
    if (g.extraLit) { g.extraLit = false; g.extra++; say(g, 'Extra ball!'); g.events.push('extra'); }
    if (g.mission === MAELSTROM) { add(g, 500000, false); g.jackpots++; g.events.push('jackpot'); say(g, 'JACKPOT! 5,00,000'); progress(g, 'jackpot'); }
    else { add(g, 25000); say(g, 'Black hole 25,000'); progress(g, 'black'); }
    if (!g.drops.some(Boolean)) { g.drops.fill(true); g.bankT = 0; }
  } else { add(g, 10000); say(g, 'Wormhole jump 10,000'); progress(g, 'worm'); }
}

/** advance the game by dt seconds; input: flippers held, plunger held */
export function step(g: Game, dt: number, inp: { left: boolean; right: boolean; plunge: boolean }) {
  if (g.over) return;
  g.t += dt;
  const h = dt / SUB;
  for (const f of g.flip) f.held = !g.tilted && (f.side < 0 ? inp.left : inp.right);
  // flipper buttons shift the lit re-entry lanes, as on real tables
  if (inp.left && !g.lastL) { g.re.push(g.re.shift()!); g.events.push('flip'); }
  if (inp.right && !g.lastR) { g.re.unshift(g.re.pop()!); g.events.push('flip'); }
  g.lastL = inp.left; g.lastR = inp.right;
  // plunger
  const lane = g.balls.find((b) => b.x > 362 && b.y > 600 && Math.abs(b.vy) < 40);
  if (inp.plunge) { g.pulling = true; g.plunger = Math.min(1, g.plunger + dt * 1.4); }
  else if (g.pulling) {
    g.pulling = false;
    if (lane) { lane.y = PLUNGE_Y - R - 2.5; lane.vy = -(650 + 1250 * g.plunger); lane.vx = 0; g.events.push('launch'); if (g.save <= 0 && !g.ballSaved) g.save = 8; }
    g.plunger = 0;
  }
  if (g.save > 0) g.save -= dt;
  if (g.well > 0) g.well -= dt;
  if (g.post > 0) g.post -= dt;
  if (g.bankT > 0) { g.bankT -= dt; if (g.bankT <= 0) { g.drops.fill(true); say(g, 'Targets reset'); } }
  g.tilt = Math.max(0, g.tilt - dt * 0.6);
  for (let i = 0; i < 3; i++) { g.bumpFlash[i] = Math.max(0, g.bumpFlash[i] - dt); g.tFlash[i] = Math.max(0, g.tFlash[i] - dt); }
  // fuel burns while a ball is out on the table
  if (g.balls.some((b) => b.x < 362 || b.y < 268)) {
    g.fuelT += dt;
    if (g.fuelT >= FUEL_STEP) {
      g.fuelT = 0;
      const i = g.fuel.lastIndexOf(true);
      if (i >= 0) {
        g.fuel[i] = false; g.events.push('fuel');
        const left = g.fuel.filter(Boolean).length;
        if (left === 0) { say(g, 'Fuel empty!'); if (g.mission && g.mission !== MAELSTROM) abort(g, 'Out of fuel'); }
        else if (left === 1) say(g, 'Fuel low — shoot the launch ramp');
      }
    }
  }
  for (let s = 0; s < SUB; s++) {
    for (const f of g.flip) {
      const target = f.held ? f.up : f.rest, speed = f.held ? 34 : 18, prev = f.a;
      if (Math.abs(target - f.a) < speed * h) f.a = target; else f.a += Math.sign(target - f.a) * speed * h;
      f.w = (f.a - prev) / h;
    }
    for (const b of g.balls) {
      if (b.hole) continue;
      if (b.ramp >= 0) { rideRamp(g, b, h); continue; }
      if (b.held > 0) continue;
      b.vy += G * h;
      if (g.well > 0) { const dx = WELL[0] - b.x, dy = WELL[1] - b.y, d = Math.hypot(dx, dy); if (d < 120 && d > 1) { const f = 2600 * (1 - d / 120); b.vx += (dx / d) * f * h + (-dy / d) * f * 0.4 * h; b.vy += (dy / d) * f * h + (dx / d) * f * 0.4 * h; } }
      b.vx += g.nudge[0]; b.vy += g.nudge[1];
      const sp = Math.hypot(b.vx, b.vy), max = 2400;
      if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
      b.x += b.vx * h; b.y += b.vy * h;
      for (const sg of segs) {
        if (sg.on && !sg.on(g)) continue;
        const hit = collideSeg(b, sg);
        if (hit > 50 && sg.tag && sg.tag !== 'gate') hitTag(g, sg.tag, b);
      }
      for (const c of circs) { if (c.on && !c.on(g)) continue; const hit = collideCirc(b, c); if (hit && c.tag) hitTag(g, c.tag, b); }
      for (const f of g.flip) collideFlipper(b, f);
      if (b.x > 362) collideSeg(b, { a: [362, PLUNGE_Y + g.plunger * 28], b: [390, PLUNGE_Y + g.plunger * 28], r: 2, e: 0.05 });
      b.vx *= 1 - 0.08 * h; b.vy *= 1 - 0.04 * h;
      // sensors fire once each time the ball enters them
      for (const se of SENSORS) {
        const inside = Math.hypot(b.x - se.c[0], b.y - se.c[1]) < se.r;
        if (inside && !b.inside[se.id]) {
          if (se.id !== 'ramp') sense(g, b, se.id);
          else if (b.vy < -350) { b.ramp = 0; b.vx = 0; b.vy = 0; g.events.push('ramp'); }
        }
        b.inside[se.id] = inside;
      }
      if (b.ramp >= 0) continue;
      // kickout holes swallow a ball that is not flying too fast
      for (const [id, c] of Object.entries(HOLES)) {
        if (id === 'black' && !blackOpen(g)) continue;
        if (Math.hypot(b.x - c[0], b.y - c[1]) < 13 && Math.hypot(b.vx, b.vy) < 1600) { b.hole = id; b.held = 0.9; b.x = c[0]; b.y = c[1]; b.vx = b.vy = 0; g.events.push('hole'); holeScore(g, id); break; }
      }
    }
    g.nudge = [0, 0];
    // balls bump each other in multiball
    for (let i = 0; i < g.balls.length; i++) for (let j = i + 1; j < g.balls.length; j++) {
      const a = g.balls[i], c = g.balls[j];
      if (a.hole || c.hole || a.ramp >= 0 || c.ramp >= 0) continue;
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < R * 2) {
        const nx = dx / d, ny = dy / d, p = (R * 2 - d) / 2;
        a.x -= nx * p; a.y -= ny * p; c.x += nx * p; c.y += ny * p;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) { a.vx += rv * nx; a.vy += rv * ny; c.vx -= rv * nx; c.vy -= rv * ny; }
      }
    }
  }
  // holes hold the ball for a moment, then spit it out (wormholes swap ends)
  for (const b of g.balls) {
    b.trail.push([b.x, b.y]); if (b.trail.length > 8) b.trail.shift();
    if (!b.hole) continue;
    b.held -= dt;
    if (b.held > 0) continue;
    const id = b.hole; b.hole = ''; b.held = 0;
    if (id === 'wormA') { [b.x, b.y] = [HOLES.wormB[0], HOLES.wormB[1] + 18]; b.vx = 80; b.vy = 260; }
    else if (id === 'wormB') { [b.x, b.y] = [HOLES.wormA[0], HOLES.wormA[1] + 18]; b.vx = -80; b.vy = 260; }
    else { b.y = HOLES.black[1] + 18; b.vx = (Math.random() - 0.5) * 200; b.vy = 300; }
    b.trail = [];
    g.events.push('eject');
  }
  // drains
  for (const b of g.balls.slice()) {
    if (b.y < TH + 20) continue;
    g.balls.splice(g.balls.indexOf(b), 1);
    if (g.balls.length) {
      g.events.push('drain1');
      if (g.balls.length === 1 && g.mission === MAELSTROM) { say(g, 'Maelstrom over'); g.mission = null; g.prog = 0; g.sel = -1; g.mLit.fill(false); }
      continue;
    }
    if (g.save > 0 && !g.tilted) { g.balls.push(newBall()); g.ballSaved = true; g.save = 0; g.events.push('saved'); say(g, 'Ball saved — re-deploy!'); continue; }
    endBall(g);
  }
}
function rideRamp(g: Game, b: Ball, h: number) {
  // follow the tube at a steady speed, then drop into the left inlane
  let left = 900 * h;
  while (left > 0 && b.ramp < RAMP.length - 1) {
    const [tx, ty] = RAMP[b.ramp + 1], dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    if (d <= left) { b.x = tx; b.y = ty; b.ramp++; left -= d; } else { b.x += (dx / d) * left; b.y += (dy / d) * left; left = 0; }
  }
  if (b.ramp >= RAMP.length - 1) { b.ramp = -1; b.vx = 0; b.vy = 380; rampDone(g); }
}
function endBall(g: Game) {
  const bonus = g.tilted ? 0 : g.missionsDone * 10000 + g.rank * 25000;
  if (bonus) { add(g, bonus); say(g, `End-of-ball bonus ${(bonus * g.mult).toLocaleString('en-IN')}`); }
  g.mult = 1; g.re.fill(false); g.fuel.fill(true); g.fuelT = 0; g.drops.fill(true); g.bankT = 0; g.hyper = 0; g.post = 0; g.well = 0; g.bumpLv = 0;
  g.tilted = false; g.tilt = 0; g.save = 0; g.ballSaved = false;
  if (g.unlimited) { g.balls.push(newBall()); g.events.push('drain'); return; }
  if (g.extra > 0) { g.extra--; g.balls.push(newBall()); g.events.push('drain'); say(g, 'Shoot again!'); return; }
  if (g.ball >= 3) { g.over = true; g.events.push('over'); return; }
  g.ball++; g.balls.push(newBall()); g.events.push('drain');
}
/** bump the table; too many in a row tilts it */
export function nudge(g: Game, dx: number, dy: number) {
  if (g.over || g.tilted) return;
  g.nudge = [dx * 90, dy * 90];
  g.tilt += 1;
  g.events.push('nudge');
  if (g.tilt > 3.2) { g.tilted = true; g.events.push('tilt'); say(g, 'TILT'); }
}
/** hidden test: put the ball where the pointer is */
export function drag(g: Game, x: number, y: number, vx: number, vy: number) {
  const b = g.balls[0];
  if (!b || !g.debug) return;
  b.x = clamp(x, 20, TW - 20); b.y = clamp(y, 20, TH - 10); b.vx = vx; b.vy = vy; b.hole = ''; b.ramp = -1; b.held = 0;
}
