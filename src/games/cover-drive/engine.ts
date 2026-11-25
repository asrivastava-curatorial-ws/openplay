/** Cover Drive — a limited-overs cricket match. Deliveries carry real pace, swing, bounce and turn; shots
 *  are judged on timing and on whether the shot suits the line and length; fielders chase, catch, stop
 *  and throw; the batsmen run between the wickets; and the laws that matter (bowled, caught, lbw, run
 *  out, wides, the over, the chase) are applied. The pitch runs along z: the striker's stumps at
 *  z = -10.06, the bowler's at +10.06; x < 0 is the off side for the right-handed batsman. */
import { TEAMS, type BowlType, type Team } from './teams';

export const G = 9.81, HALF = 10.06, CREASE = 8.84, STUMP_W = 0.115, STUMP_H = 0.71, BALL_R = 0.036;
/** the press starts the downswing: the bat meets the ball this long afterwards */
export const SWING = 0.06;
export const boundary = (az: number) => 62 + 5 * Math.cos(2 * az);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export type Dir = 'straight' | 'cover' | 'point' | 'third' | 'fine' | 'square' | 'midwicket' | 'on' | 'block';
export const DIR_AZ: Record<Dir, number> = { straight: 0.02, cover: -0.45, point: -1.13, third: -2.0, fine: 2.15, square: 1.27, midwicket: 0.57, on: 0.3, block: 0 };
const BACK_FOOT: Record<Dir, boolean> = { straight: false, cover: false, point: true, third: true, fine: true, square: true, midwicket: false, on: false, block: false };
/** where each shot wants the ball (x and height at the bat) */
const WANT: Record<Dir, [number, number, number, number]> = {
  straight: [-0.25, 0.15, 0.1, 0.85], cover: [-0.75, -0.1, 0.1, 0.85], point: [-1.05, -0.3, 0.45, 1.35], third: [-0.85, -0.15, 0.25, 1.1],
  fine: [-0.05, 0.55, 0.15, 1.05], square: [-0.35, 0.55, 0.75, 1.75], midwicket: [-0.12, 0.5, 0.1, 0.95], on: [-0.18, 0.32, 0.1, 0.85], block: [-0.65, 0.5, 0, 1.3],
};
const POWER: Record<Dir, number> = { straight: 31, cover: 30, point: 28, third: 19, fine: 21, square: 31, midwicket: 29, on: 29, block: 6 };
export type Kind = 'fast' | 'yorker' | 'bouncer' | 'slower' | 'outswing' | 'inswing' | 'offbreak' | 'legbreak' | 'arm' | 'flight';
export const KINDS: Record<'pace' | 'spin', Kind[]> = { pace: ['fast', 'outswing', 'inswing', 'yorker', 'bouncer', 'slower'], spin: ['offbreak', 'legbreak', 'arm', 'flight'] };
export const KIND_NAME: Record<Kind, string> = { fast: 'Fast', yorker: 'Yorker', bouncer: 'Bouncer', slower: 'Slower ball', outswing: 'Out-swinger', inswing: 'In-swinger', offbreak: 'Off-break', legbreak: 'Leg-break', arm: 'Arm ball', flight: 'Flighted' };

export interface Bat { runs: number; balls: number; fours: number; sixes: number; out: string | null }
export interface Bowl { balls: number; runs: number; wkts: number; maidens: number; overRuns: number }
export interface Inn { team: number; runs: number; wkts: number; balls: number; extras: number; bat: Bat[]; bowl: Bowl[]; atA: number; atB: number; next: number; bowler: number; prevBowler: number; over: string[]; fall: string[] }
export interface Fielder { id: number; who: number; x: number; z: number; hx: number; hz: number; role: 'keeper' | 'bowler' | 'field'; task: 'set' | 'chase' | 'back' | 'return'; tx: number; tz: number; speed: number; v: number; t: number; anim: number; dive: number; throwT: number }
export interface Runner { who: number; z: number; x: number; dest: number; anim: number }
export interface Sample { t: number; x: number; y: number; z: number; air: boolean }
export interface Delivery { kind: Kind; speed: number; px: number; pz: number; swing: number; turn: number; samples: Sample[]; tArrive: number; wide: boolean }
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: number; pitched: boolean; hit: boolean; grounded: boolean; held: number; thrownTo: number; trail: number; from: number }
export type Phase = 'toss' | 'setup' | 'runup' | 'flight' | 'play' | 'dead' | 'break' | 'over';

export interface Match {
  teams: [Team, Team]; ti: [number, number]; overs: number; human: number; diff: number; seed: number; rs: number;
  inn: Inn[]; cur: number; phase: Phase; phaseT: number; t: number;
  ball: Ball; del: Delivery | null; shot: { dir: Dir; loft: boolean; t: number; at: number } | null; outcome: string; lastRuns: number;
  fielders: Fielder[]; runners: [Runner, Runner]; run: { want: number; done: number; going: boolean; boundary: number; off: boolean };
  aim: { x: number; len: number; kind: Kind; meter: number; press: number | null };
  events: string[]; msg: { text: string; t: number; big: boolean } | null; result: string | null; tossWin: number; target: number; freeHit: boolean;
  catchBy: number; aiShot: { dir: Dir; loft: boolean; dt: number } | null; timing: string;
  facer: number; contact: Contact | null; checked: boolean;
}

function rnd(m: { rs: number }) { let t = (m.rs = (m.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = (m: { rs: number }) => { let s = 0; for (let k = 0; k < 4; k++) s += rnd(m); return (s - 2) / 0.577; };
const spinType = (t: BowlType | null) => t === 'off' || t === 'leg';

function newInn(team: number, n: number): Inn {
  return { team, runs: 0, wkts: 0, balls: 0, extras: 0, bat: Array.from({ length: n }, () => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: null })), bowl: Array.from({ length: n }, () => ({ balls: 0, runs: 0, wkts: 0, maidens: 0, overRuns: 0 })), atA: 0, atB: 1, next: 2, bowler: -1, prevBowler: -1, over: [], fall: [] };
}

export function newMatch(you: number, them: number, overs: number, diff: number, seed: number): Match {
  const m: Match = {
    teams: [TEAMS[you], TEAMS[them]], ti: [you, them], overs, human: 0, diff, seed, rs: (Math.imul(seed + 7, 2654435761) | 1) >>> 0,
    inn: [], cur: 0, phase: 'toss', phaseT: 0, t: 0,
    ball: { x: 0, y: 2, z: 9, vx: 0, vy: 0, vz: 0, ax: 0, pitched: false, hit: false, grounded: false, held: -1, thrownTo: 0, trail: 0, from: -1 }, del: null, shot: null, outcome: '', lastRuns: 0,
    fielders: [], runners: [{ who: 0, z: -CREASE - 0.5, x: 0.25, dest: -CREASE - 0.5, anim: 0 }, { who: 1, z: CREASE + 0.7, x: 1.1, dest: CREASE + 0.7, anim: 0 }],
    run: { want: 0, done: 0, going: false, boundary: 0, off: false },
    aim: { x: -0.1, len: 6, kind: 'fast', meter: 0, press: null },
    events: [], msg: null, result: null, tossWin: -1, target: 0, freeHit: false, catchBy: -1, aiShot: null, timing: '',
    facer: 0, contact: null, checked: false,
  };
  return m;
}

/** after the toss: `batFirst` is the team index (0 = you) that bats first */
export function startMatch(m: Match, batFirst: number) {
  m.inn = [newInn(batFirst, 11), newInn(1 - batFirst, 11)];
  m.cur = 0;
  newOver(m);
  setField(m);
  toSetup(m);
}
export const batting = (m: Match) => m.teams[m.inn[m.cur].team];
export const bowling = (m: Match) => m.teams[1 - m.inn[m.cur].team];
export const humanBats = (m: Match) => m.inn[m.cur].team === m.human;
export const humanBowls = (m: Match) => m.human >= 0 && m.inn[m.cur].team !== m.human;
export function strikerIdx(m: Match) { return m.runners[0].z < 0 ? m.runners[0].who : m.runners[1].who; }
export function bowlerType(m: Match): 'pace' | 'spin' { const I = m.inn[m.cur]; return spinType(bowling(m).players[I.bowler].type) ? 'spin' : 'pace'; }

/** who may bowl the next over: not the man who bowled the last one, and within the over limit */
export function bowlerChoices(m: Match) {
  const I = m.inn[m.cur], max = Math.max(1, Math.ceil(m.overs / 5));
  return bowling(m).players.map((p, k) => ({ p, k, overs: I.bowl[k].balls / 6, ok: p.bowl > 0.5 && k !== I.prevBowler && I.bowl[k].balls < max * 6 })).filter((x) => x.p.bowl > 0.5);
}
/** the human captain changes the bowler before the first ball of an over */
export function pickBowler(m: Match, k: number) {
  const I = m.inn[m.cur];
  if (!humanBowls(m) || (m.phase !== 'setup' && m.phase !== 'over') || I.over.length > 0) return false;
  const c = bowlerChoices(m).find((x) => x.k === k);
  if (!c || !c.ok || k === I.bowler) return false;
  I.bowler = k; setField(m);
  for (const f of m.fielders) { f.x = f.hx; f.z = f.hz; }
  m.aim.kind = KINDS[bowlerType(m)][0];
  return true;
}
function newOver(m: Match) {
  const I = m.inn[m.cur], team = bowling(m), max = Math.max(1, Math.ceil(m.overs / 5));
  const cands = team.players.map((p, k) => ({ p, k })).filter(({ p, k }) => p.bowl > 0.5 && k !== I.bowler && I.bowl[k].balls < max * 6);
  const pool = cands.length ? cands : team.players.map((p, k) => ({ p, k })).filter(({ k }) => k !== I.bowler);
  // the computer captain opens with pace and saves the best for the end
  const overNo = Math.floor(I.balls / 6);
  pool.sort((a, b) => b.p.bowl - a.p.bowl + (spinType(a.p.type) ? (overNo < 2 ? 0.2 : -0.05) : 0) - (spinType(b.p.type) ? (overNo < 2 ? 0.2 : -0.05) : 0) + (rnd(m) - 0.5) * 0.12);
  I.prevBowler = I.bowler; I.bowler = pool[0].k; I.over = [];
  const kinds = KINDS[bowlerType(m)];
  m.aim.kind = kinds[0];
}

/** the field for this bowler: keeper, slip and ring for pace; keeper up and men deep for spin */
function setField(m: Match) {
  const spin = bowlerType(m) === 'spin', team = bowling(m), I = m.inn[m.cur];
  const keeper = team.players.findIndex((p) => p.keeper);
  const spots: [number, number][] = spin
    ? [[-1.4, 23], [-0.7, 26], [-0.25, 58], [0.3, 58], [0.95, 27], [1.6, 22], [2.6, 50], [-2.5, 45], [-0.05, 30]]
    : [[-2.85, 17], [-1.55, 23], [-0.72, 27], [-0.18, 31], [0.22, 31], [0.92, 28], [1.62, 50], [2.65, 55], [-2.45, 55]];
  const fielders: Fielder[] = [];
  const kz = spin ? -HALF - 1.1 : -HALF - 13;
  fielders.push({ id: 0, who: keeper >= 0 ? keeper : 4, x: 0.15, z: kz, hx: 0.15, hz: kz, role: 'keeper', task: 'set', tx: 0.15, tz: kz, speed: 6.4, v: 0, t: 0, anim: 0, dive: 0, throwT: 0 });
  fielders.push({ id: 1, who: I.bowler, x: -0.6, z: HALF + 1.5, hx: -0.6, hz: HALF + 1.5, role: 'bowler', task: 'set', tx: -0.6, tz: HALF + 1.5, speed: 6.6, v: 0, t: 0, anim: 0, dive: 0, throwT: 0 });
  const others = team.players.map((_, k) => k).filter((k) => k !== I.bowler && k !== fielders[0].who);
  spots.forEach(([az, d], k) => {
    const x = Math.sin(az) * d, z = -HALF + Math.cos(az) * d;
    fielders.push({ id: k + 2, who: others[k % others.length], x, z, hx: x, hz: z, role: 'field', task: 'set', tx: x, tz: z, speed: 6.6 + ((k * 37) % 10) * 0.08, v: 0, t: 0, anim: 0, dive: 0, throwT: 0 });
  });
  m.fielders = fielders;
}

function toSetup(m: Match) {
  m.phase = 'setup'; m.phaseT = 0; m.del = null; m.shot = null; m.aiShot = null; m.outcome = ''; m.catchBy = -1; m.timing = ''; m.contact = null; m.checked = false;
  m.run = { want: 0, done: 0, going: false, boundary: 0, off: false };
  const b = m.ball;
  Object.assign(b, { x: -0.6, y: 1.2, z: HALF + 1.5, vx: 0, vy: 0, vz: 0, ax: 0, pitched: false, hit: false, grounded: false, held: 1, thrownTo: 0, trail: 0, from: -1 });
  const [a, c] = m.runners;
  // whoever is nearer the striker's end takes guard there
  const sA = a.z < c.z ? a : c, sB = sA === a ? c : a;
  sA.z = -CREASE - 0.45; sA.x = 0.25; sA.dest = sA.z; sB.z = CREASE + 0.8; sB.x = 1.15; sB.dest = sB.z;
  for (const f of m.fielders) { f.x = f.hx; f.z = f.hz; f.task = 'set'; f.tx = f.hx; f.tz = f.hz; f.dive = 0; f.throwT = 0; f.v = 0; }
  m.aim.press = null; m.aim.meter = 0;
}

// ------------------------------------------------------------------ bowling
/** simulate a delivery from release to the keeper, returning samples every 1/240 s */
function flight(m: Match, kind: Kind, speed: number, px: number, pz: number, swing: number, turn: number): Delivery {
  const rx = -0.32, ry = 2.15, rz = HALF - 0.9, vh = speed * 0.985;
  const T = (rz - pz) / vh;
  const vx0 = (px - rx - 0.5 * swing * T * T) / T, vy0 = (BALL_R - ry + 0.5 * G * T * T) / T;
  let x = rx, y = ry, z = rz, vx = vx0, vy = vy0, vz = -vh, ax = swing, t = 0, pitched = false;
  const samples: Sample[] = [];
  const spin = kind === 'offbreak' || kind === 'legbreak' || kind === 'arm' || kind === 'flight';
  const dt = 1 / 240;
  while (z > -HALF - 16 && t < 3) {
    samples.push({ t, x, y, z, air: !pitched });
    vx += ax * dt; vy -= G * dt;
    const sp = Math.hypot(vx, vy, vz), k = 0.0016 * sp;
    vx -= vx * k * dt; vy -= vy * k * dt; vz -= vz * k * dt;
    x += vx * dt; y += vy * dt; z += vz * dt; t += dt;
    if (!pitched && y <= BALL_R) {
      pitched = true; y = BALL_R;
      const e = spin ? 0.42 : kind === 'bouncer' ? 0.62 : 0.55;
      vy = -vy * e; vz *= spin ? 0.8 : 0.88; vx = vx * 0.9 + turn; ax = 0;
    } else if (pitched && y <= BALL_R && vy < 0) { y = BALL_R; vy = -vy * 0.35; vz *= 0.7; vx *= 0.7; }
  }
  const at = samples.find((s) => s.z <= -CREASE - 0.3) ?? samples[samples.length - 1];
  const wide = Math.abs(at.x - 0.1) > 1.05 || at.y > 1.95;
  return { kind, speed, px, pz, swing, turn, samples, tArrive: at.t, wide };
}
/** at time t along the delivery (linear between samples) */
export function sampleAt(d: Delivery, t: number): Sample {
  const s = d.samples, i = clamp(Math.floor(t * 240), 0, s.length - 2), a = s[i], b = s[i + 1], f = clamp(t * 240 - i, 0, 1);
  return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, air: a.air };
}
const atZ = (d: Delivery, z: number) => d.samples.find((s) => s.z <= z) ?? d.samples[d.samples.length - 1];

/** pace, swing and turn for a kind of delivery from this bowler */
function deliver(m: Match, kind: Kind, px: number, len: number, err: number) {
  const P = bowling(m).players[m.inn[m.cur].bowler], skill = P.bowl;
  let speed = 36, swing = 0, turn = 0;
  const fast = P.type === 'pace' ? 1 : 0.86;
  switch (kind) {
    case 'fast': speed = 38.5 * fast; break;
    case 'yorker': speed = 38 * fast; break;
    case 'bouncer': speed = 39 * fast; break;
    case 'slower': speed = 30 * fast; break;
    case 'outswing': speed = 36 * fast; swing = -(1.6 + skill * 2.4); break;
    case 'inswing': speed = 36 * fast; swing = 1.6 + skill * 2.4; break;
    case 'offbreak': speed = 23.5; turn = 0.75 + skill * 0.9; break;
    case 'legbreak': speed = 22.5; turn = -(0.8 + skill * 1.0); break;
    case 'arm': speed = 25.5; turn = 0.1; swing = 0.6; break;
    case 'flight': speed = 20.5; turn = P.type === 'leg' ? -0.7 : 0.7; break;
  }
  speed *= 0.97 + rnd(m) * 0.06;
  const pz = clamp(-HALF + len + gauss(m) * err * 0.9, -HALF + 0.3, HALF - 3), x = px + gauss(m) * err * 0.28;
  return flight(m, kind, speed, x, pz, swing, turn);
}

/** the computer bowler's plan for the next ball */
function aiPlan(m: Match): { kind: Kind; x: number; len: number } {
  const type = bowlerType(m), r = rnd(m), I = m.inn[m.cur], death = I.balls >= (m.overs - 1) * 6 && m.overs > 1;
  if (type === 'spin') {
    const P = bowling(m).players[I.bowler];
    const kind: Kind = r < 0.55 ? (P.type === 'leg' ? 'legbreak' : 'offbreak') : r < 0.75 ? 'arm' : r < 0.9 ? 'flight' : P.type === 'leg' ? 'offbreak' : 'legbreak';
    return { kind, x: P.type === 'leg' ? -0.05 + rnd(m) * 0.15 : -0.2 + rnd(m) * 0.2, len: kind === 'flight' ? 3.4 : 5 + rnd(m) * 1.2 };
  }
  if (death && r < 0.4) return { kind: 'yorker', x: -0.05 + rnd(m) * 0.1, len: 0.7 };
  if (r < 0.12) return { kind: 'bouncer', x: 0.05, len: 10.5 + rnd(m) * 1.5 };
  if (r < 0.22) return { kind: 'yorker', x: -0.05, len: 0.9 };
  if (r < 0.32) return { kind: 'slower', x: -0.15, len: 5.5 };
  if (r < 0.5) return { kind: 'outswing', x: -0.05, len: 5.2 + rnd(m) };
  if (r < 0.62) return { kind: 'inswing', x: -0.35, len: 5.2 + rnd(m) };
  return { kind: 'fast', x: -0.12 - rnd(m) * 0.3, len: 4.5 + rnd(m) * 3 };
}

// ------------------------------------------------------------------ batting
export interface Contact { ok: boolean; edge: boolean; miss: boolean; q: number; vx: number; vy: number; vz: number; at: Sample; dir: Dir; note: string }
/** judge a shot whose bat arrives at time tp (seconds after release) */
export function judge(m: Match, d: Delivery, dir: Dir, loft: boolean, tp: number, skill: number): Contact {
  const back = BACK_FOOT[dir], zc = back ? -HALF + 0.85 : -HALF + 1.75, c = atZ(d, zc);
  const W = (0.06 + 0.06 * skill) * (m.diff === 0 && humanBats(m) ? 1.4 : m.diff >= 2 && humanBats(m) ? 0.82 : 1);
  const dt = tp - c.t, q = clamp(1 - Math.abs(dt) / W, 0, 1);
  const [x0, x1, y0, y1] = WANT[dir];
  const mx = c.x < x0 ? x0 - c.x : c.x > x1 ? c.x - x1 : 0, my = c.y < y0 ? y0 - c.y : c.y > y1 ? c.y - y1 : 0, mis = Math.hypot(mx, my * 0.8);
  const reach = c.x > -1.15 && c.x < 0.75 && c.y < 2;
  const timing = Math.abs(dt) < W * 0.35 ? 'Perfect' : dt < 0 ? (Math.abs(dt) < W ? 'Early' : 'Too early') : Math.abs(dt) < W ? 'Late' : 'Too late';
  // a late bat meets the ball deeper in the crease, or not at all once it has gone by
  const at = tp > c.t ? sampleAt(d, tp) : c;
  if (!reach || Math.abs(dt) > W * 2.1 || mis > 0.6 || at.z < -HALF + 0.3) return { ok: false, edge: false, miss: true, q: 0, vx: 0, vy: 0, vz: 0, at, dir, note: timing };
  const pe = clamp(0.04 + (1 - q) * 0.4 + mis * 0.95 - skill * 0.06 + (spinTurn(d) > 0.6 && dir !== 'block' ? 0.05 : 0), 0, 0.92);
  if (rnd(m) < pe) {
    // the edge: off the outside half behind square on the off side, or inside onto the pads and fine
    const outside = c.x < -0.1 || dir === 'cover' || dir === 'point' || dir === 'third';
    const az = outside ? -2.75 + (rnd(m) - 0.5) * 0.6 : 2.2 + rnd(m) * 0.5, v = outside ? 9 + rnd(m) * 10 + d.speed * 0.12 : 5 + rnd(m) * 6, el = outside ? 0.04 + rnd(m) * 0.3 : 0.02;
    return { ok: true, edge: true, miss: false, q, vx: v * Math.cos(el) * Math.sin(az), vy: v * Math.sin(el), vz: v * Math.cos(el) * Math.cos(az), at, dir, note: outside ? 'Edged!' : 'Inside edge' };
  }
  const p = POWER[dir] * (0.55 + 0.45 * q) * (1 + 0.006 * (d.speed - 30)) * (loft ? 1.12 : 1);
  let az = DIR_AZ[dir] + (rnd(m) - 0.5) * (0.36 + (1 - q) * 0.9) + clamp(dt / W, -1, 1) * 0.2 * (dir === 'block' ? 0 : 1);
  if (dir === 'block') az = (rnd(m) - 0.5) * 1.6;
  let el = loft ? 0.4 + rnd(m) * 0.14 + (1 - q) * 0.25 : 0.015 + (1 - q) * 0.12 * rnd(m) + my * 0.45;
  if (dir === 'block') el = 0.02;
  return { ok: true, edge: false, miss: false, q, vx: p * Math.cos(el) * Math.sin(az), vy: p * Math.sin(el), vz: p * Math.cos(el) * Math.cos(az), at, dir, note: timing };
}
const spinTurn = (d: Delivery) => Math.abs(d.turn);

/** the computer batsman's choice for this delivery */
function aiChoice(m: Match, d: Delivery): { dir: Dir; loft: boolean; dt: number } | null {
  const I = m.inn[m.cur], skill = batting(m).players[strikerIdx(m)].bat;
  const ball = atZ(d, -HALF + 1.4), full = d.pz < -HALF + 2.4, short = ball.y > 1.05, wideOff = ball.x < -0.7;
  const ballsLeft = m.overs * 6 - I.balls, need = m.cur === 1 ? m.target - I.runs : 0;
  const rrr = m.cur === 1 ? need / Math.max(1, ballsLeft) : 1.4;
  const aggr = clamp((m.cur === 1 ? Math.max(0.55, rrr / 1.6) : 0.62 + (I.balls / (m.overs * 6)) * 0.5) - I.wkts * 0.04 + (m.diff - 1) * 0.06, 0.1, 1.3);
  const r = rnd(m);
  let dir: Dir | null;
  if (wideOff) dir = r < 0.5 + aggr * 0.3 ? 'point' : null;
  else if (short) dir = r < 0.25 && aggr < 0.6 ? null : r < 0.75 ? 'square' : 'point';
  else if (full && d.pz < -HALF + 1.3) dir = r < 0.6 ? 'block' : 'straight';
  else if (full) dir = ball.x < -0.2 ? 'cover' : ball.x > 0.15 ? 'midwicket' : r < 0.5 ? 'straight' : 'on';
  else dir = r < 0.55 - aggr * 0.35 ? 'block' : ball.x < -0.25 ? (r < 0.7 ? 'cover' : 'third') : ball.x > 0.1 ? (r < 0.6 ? 'midwicket' : 'fine') : r < 0.5 ? 'on' : 'straight';
  if (!dir) return null;
  const loft = POWER[dir] >= 28 && rnd(m) < (aggr - 0.5) * 0.6;
  const sig = (0.022 + (1 - skill) * 0.05) * (m.diff === 0 ? 1.35 : m.diff >= 2 ? 0.8 : 1);
  return { dir, loft, dt: gauss(m) * sig };
}

// ------------------------------------------------------------------ the ball in the field
function fieldPath(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, n = 7, dt = 1 / 40): Sample[] {
  let { x, y, z, vx, vy, vz } = b, air = true, t = 0;
  const out: Sample[] = [];
  for (let k = 0; k < n / dt; k++) {
    out.push({ t, x, y, z, air });
    ({ x, y, z, vx, vy, vz, air } = advance(x, y, z, vx, vy, vz, air, dt));
    t += dt;
    if (Math.hypot(x, z) > 80) break;
  }
  return out;
}
function advance(x: number, y: number, z: number, vx: number, vy: number, vz: number, air: boolean, dt: number) {
  if (y > BALL_R + 0.001 || vy > 0.2) {
    vy -= G * dt;
    const sp = Math.hypot(vx, vy, vz), k = 0.0035 * sp;
    vx -= vx * k * dt; vy -= vy * k * dt; vz -= vz * k * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (y <= BALL_R) {
      y = BALL_R; air = false;
      if (vy < -1.5) { vy = -vy * 0.38; vx *= 0.72; vz *= 0.72; } else vy = 0;
    }
  } else {
    y = BALL_R; vy = 0; air = false;
    const sp = Math.hypot(vx, vz), dec = 1.6 + sp * 0.05;
    if (sp > 0.01) { const ns = Math.max(0, sp - dec * dt); vx *= ns / sp; vz *= ns / sp; }
    x += vx * dt; z += vz * dt;
  }
  return { x, y, z, vx, vy, vz, air };
}

/** who gets to the ball first, where, and when */
function plan(m: Match) {
  const b = m.ball, path = fieldPath(b);
  let best: Fielder | null = null, bt = 1e9, bs: Sample | null = null, second: Fielder | null = null, st = 1e9;
  for (const f of m.fielders) {
    const react = f.role === 'keeper' ? 0.12 : f.role === 'bowler' ? 0.5 : 0.32;
    for (const s of path) {
      if (s.y > 2.7) continue;
      const reach = f.role === 'keeper' ? 1.6 : s.air ? 1.5 : 1.1;
      const d = Math.max(0, Math.hypot(s.x - f.x, s.z - f.z) - reach);
      // a standing start: reaction, then accelerating at about 6 m/s² up to full speed
      const a = Math.max(0, s.t - react), ta = f.speed / 6, cover = a < ta ? 3 * a * a : 3 * ta * ta + f.speed * (a - ta);
      if (d <= cover || (s.t > 6.5 && s === path[path.length - 1])) {
        if (s.t < bt) { second = best; st = bt; best = f; bt = s.t; bs = s; } else if (s.t < st) { second = f; st = s.t; }
        break;
      }
    }
  }
  for (const f of m.fielders) { f.task = 'set'; f.tx = f.x; f.tz = f.z; }
  if (best && bs) { best.task = 'chase'; best.tx = bs.x; best.tz = bs.z; best.t = bt; }
  if (second && bs) { second.task = 'back'; second.tx = bs.x * 1.08 + (bs.x - second.x) * 0.1; second.tz = bs.z * 1.08; }
  // the keeper and the bowler go to their stumps for the throw
  for (const f of m.fielders) {
    if (f.task !== 'set') continue;
    if (f.role === 'keeper') { f.tx = 0.3; f.tz = -HALF - 0.6; }
    else if (f.role === 'bowler') { f.tx = 0.4; f.tz = HALF + 0.6; }
  }
  return { best, bt, bs, path };
}

// ------------------------------------------------------------------ step
export interface Ctl { dir: Dir | null; loft: boolean; press: boolean; run: boolean; stop: boolean; bowl: boolean }
export const NO_CTL: Ctl = { dir: null, loft: false, press: false, run: false, stop: false, bowl: false };

function say(m: Match, text: string, big = false) { m.msg = { text, t: m.t, big }; }

export function step(m: Match, dt: number, c: Ctl) {
  m.t += dt; m.phaseT += dt;
  if (m.phase === 'toss' || m.phase === 'break' || m.result) return;
  const human = humanBats(m);
  switch (m.phase) {
    case 'setup': {
      // human bowler sets kind and target; the computer is ready after a beat
      if (humanBowls(m)) { m.aim.meter = Math.sin(m.phaseT * 3.4); if (c.bowl && m.phaseT > 0.25) { m.aim.press = m.aim.meter; toRunup(m); } }
      else if (m.phaseT > 1.1) { const p = aiPlan(m); m.aim.kind = p.kind; m.aim.x = p.x; m.aim.len = p.len; m.aim.press = null; toRunup(m); }
      break;
    }
    case 'runup': {
      const b = m.ball, k = clamp(m.phaseT / 1.5, 0, 1);
      b.z = HALF + 1.5 + (1 - k) * 14; b.x = -0.6 + k * 0.3; b.y = 1.2 + k * 0.4;
      if (m.phaseT >= 1.5) release(m);
      break;
    }
    case 'flight': {
      const d = m.del!, t = m.phaseT, s = sampleAt(d, t), b = m.ball;
      b.x = s.x; b.y = s.y; b.z = s.z; b.pitched = !s.air;
      if (!m.shot && m.phaseT < d.tArrive + 0.02) {
        if (human && c.press) m.shot = { dir: c.dir ?? 'block', loft: c.loft, t, at: m.t };
        else if (!human && m.aiShot) { const zc = BACK_FOOT[m.aiShot.dir] ? -HALF + 0.85 : -HALF + 1.75; if (t >= atZ(d, zc).t - SWING + m.aiShot.dt) m.shot = { dir: m.aiShot.dir, loft: m.aiShot.loft, t, at: m.t }; }
        // the shot is judged once, the moment it is played
        if (m.shot) { m.contact = judge(m, d, m.shot.dir, m.shot.loft, m.shot.t + SWING, batting(m).players[m.facer].bat); m.timing = m.contact.note; m.events.push('swing'); }
      }
      if (m.contact && m.contact.ok && !b.hit && t >= m.contact.at.t - 1e-3) { hitBall(m, m.contact); break; }
      // past the bat: stumps, pads, keeper
      if (b.z < -HALF + 0.05 && !b.hit) {
        const sx = sampleAt(d, t);
        if (Math.abs(sx.x) < STUMP_W + BALL_R && sx.y < STUMP_H + BALL_R && !d.wide) { out(m, 'b', 'Bowled!'); m.events.push('stumps'); break; }
      }
      if (t >= d.tArrive && !b.hit && !m.checked) {
        m.checked = true;
        const pad = atZ(d, -HALF + 1.2), pitchLeg = d.px > 0.14 && d.turn <= 0;
        const wouldHit = (() => { const s = atZ(d, -HALF); return Math.abs(s.x) < STUMP_W + 0.02 && s.y < STUMP_H; })();
        if (!m.shot && Math.abs(pad.x - 0.12) < 0.24 && pad.y < 0.85 && wouldHit && !pitchLeg && !d.wide && rnd(m) < 0.75) { m.outcome = 'lbw'; }
        if (m.shot && !m.shot.loft && Math.abs(pad.x - 0.12) < 0.2 && pad.y < 0.8 && wouldHit && !pitchLeg && !d.wide && rnd(m) < 0.55) { m.outcome = 'lbw'; }
      }
      if (t >= d.samples[d.samples.length - 1].t - 0.01 || b.z < -HALF - 12.5) {
        if (m.outcome === 'lbw') { out(m, 'lbw', 'LBW!'); m.events.push('appeal'); break; }
        if (d.wide) { extra(m, 1, 'Wide'); break; }
        dot(m);
      }
      break;
    }
    case 'play': playStep(m, dt, c); break;
    case 'dead': {
      if (m.phaseT > 1.6) nextBall(m);
      break;
    }
    case 'over': if (m.phaseT > 1.8) toSetup(m); break;
  }
}

function toRunup(m: Match) {
  m.phase = 'runup'; m.phaseT = 0;
  const P = bowling(m).players[m.inn[m.cur].bowler];
  let err = (1.2 - P.bowl) * 0.55;
  if (humanBowls(m)) err += Math.abs(m.aim.press ?? 0) * 0.9;
  else if (humanBats(m)) err *= m.diff === 0 ? 1.5 : m.diff >= 2 ? 0.75 : 1;
  const kind = m.aim.kind, len = kind === 'yorker' ? Math.min(m.aim.len, 1.2) : kind === 'bouncer' ? Math.max(m.aim.len, 9.5) : m.aim.len;
  m.del = deliver(m, kind, m.aim.x, len, err);
}
function release(m: Match) {
  m.phase = 'flight'; m.phaseT = 0; m.ball.held = -1; m.events.push('release'); m.facer = strikerIdx(m);
  const bw = m.fielders.find((f) => f.role === 'bowler');
  if (bw) { bw.x = -1.3; bw.z = HALF - 3.2; bw.tx = bw.x; bw.tz = bw.z; }
  if (!humanBats(m)) m.aiShot = aiChoice(m, m.del!);
}

function hitBall(m: Match, ct: Contact) {
  const b = m.ball;
  b.hit = true; b.vx = ct.vx; b.vy = ct.vy; b.vz = ct.vz; b.x = ct.at.x; b.y = Math.max(0.2, ct.at.y); b.z = ct.at.z; b.trail = 1;
  // a ball driven down into the turf cannot be caught
  b.grounded = Math.atan2(ct.vy, Math.hypot(ct.vx, ct.vz)) < 0.09;
  m.events.push(ct.edge ? 'edge' : ct.q > 0.8 ? 'crack' : 'bat');
  m.phase = 'play'; m.phaseT = 0;
  const I = m.inn[m.cur];
  I.bat[m.facer].balls++;
  const p = plan(m);
  // run decision: how long before the ball is back?
  const sp = Math.hypot(b.vx, b.vz), gx = p.bs ? p.bs.x : b.x, gz = p.bs ? p.bs.z : b.z;
  const back = p.bt + 0.45 + Math.min(Math.hypot(gx, gz + HALF), Math.hypot(gx, gz - HALF)) / 27;
  const I0 = m.inn[m.cur], chase = m.cur === 1 ? (m.target - I0.runs) / Math.max(1, m.overs * 6 - I0.balls) : 1.2, keen = chase > 1.6 ? -0.4 : 0;
  m.run.want = sp < 7 ? (back > 3.7 + keen && rnd(m) < 0.6 ? 1 : 0) : back > 8.9 + keen ? 3 : back > 6.0 + keen ? 2 : back > 3.3 + keen ? 1 : 0;
  if (p.best && p.bs && p.bs.air && p.bs.t < 2.5) m.run.want = Math.min(m.run.want, 1);
  m.run.going = m.run.want > 0;
  if (m.run.going) startRun(m);
}
function startRun(m: Match) { for (const r of m.runners) r.dest = r.z < 0 ? CREASE + 0.6 : -CREASE - 0.6; m.run.going = true; m.events.push('run'); }

function playStep(m: Match, dt: number, c: Ctl) {
  const b = m.ball, I = m.inn[m.cur];
  // the batsmen
  if (humanBats(m)) {
    if (c.run && m.run.boundary === 0) { if (!m.run.going) { m.run.want = m.run.done + 1; m.run.off = false; startRun(m); } else { m.run.want = Math.max(m.run.want, m.run.done + 2); m.run.off = false; } }
    if (c.stop && m.run.going) { m.run.want = m.run.done; m.run.off = true; }
  }
  for (const r of m.runners) {
    const d = r.dest - r.z, v = 6.2 * (0.9 + batting(m).players[r.who].bat * 0.15);
    // the striker finishes his shot before setting off
    if (Math.abs(d) > 0.05 && (m.phaseT > 0.3 || m.run.done > 0)) { r.z += Math.sign(d) * Math.min(Math.abs(d), v * dt); r.anim += dt * 9; r.x += ((d > 0 ? 0.95 : -0.95) - r.x) * Math.min(1, dt * 2.5); }
  }
  if (m.run.going) {
    const home = m.runners.every((r) => Math.abs(r.dest - r.z) < 0.06);
    if (home) {
      m.run.done++; I.runs++; I.bat[ownerOfRuns(m)].runs++; bowlerRuns(m, 1);
      m.events.push('runDone');
      const back = b.thrownTo !== 0 || (b.held >= 0 && m.fielders[b.held].role !== 'field');
      if (m.run.done < m.run.want && !m.run.off && !back) startRun(m); else m.run.going = false;
      if (m.cur === 1 && I.runs >= m.target) { endInnings(m); return; }
    }
  }
  // the ball
  if (b.held < 0) {
    const r = advance(b.x, b.y, b.z, b.vx, b.vy, b.vz, !b.grounded, dt);
    if (!r.air && !b.grounded) b.grounded = true;
    b.x = r.x; b.y = r.y; b.z = r.z; b.vx = r.vx; b.vy = r.vy; b.vz = r.vz;
    if (Math.hypot(b.x, b.z) > boundary(Math.atan2(b.x, b.z)) && b.thrownTo === 0) {
      const six = !b.grounded;
      m.run.boundary = six ? 6 : 4; m.run.going = false;
      for (const r of m.runners) r.dest = r.z < 0 ? -CREASE - 0.5 : CREASE + 0.6;
      // runs already run do not count with a boundary
      I.runs -= m.run.done; I.bat[ownerOfRuns(m)].runs -= m.run.done; bowlerRuns(m, -m.run.done);
      I.runs += m.run.boundary; const bt = I.bat[strikerIdx0(m)]; bt.runs += m.run.boundary; if (six) bt.sixes++; else bt.fours++; bowlerRuns(m, m.run.boundary);
      m.run.done = 0; m.lastRuns = m.run.boundary;
      say(m, six ? 'SIX!' : 'FOUR!', true); m.events.push(six ? 'six' : 'four');
      legal(m, String(m.run.boundary)); toDead(m);
      if (m.cur === 1 && I.runs >= m.target) endInnings(m);
      return;
    }
  } else {
    // in a fielder's hands: it follows them
    const f = m.fielders[b.held];
    b.x = f.x; b.z = f.z; b.y = 1.1;
  }
  // the fielders
  for (const f of m.fielders) {
    if (f.dive > 0) f.dive = Math.max(0, f.dive - dt);
    if (b.held === f.id) {
      f.throwT += dt;
      if (f.role === 'field' && f.throwT > 0.45) throwBall(m, f);
      else if (f.role !== 'field' && !m.run.going && f.throwT > 0.35) { settle(m); return; }
      continue;
    }
    let tx = f.tx, tz = f.tz;
    if (f.task === 'chase' && b.held < 0) {
      // close in on the ball itself once near
      const dBall = Math.hypot(b.x - f.x, b.z - f.z);
      if (dBall < 6 || (b.grounded && Math.hypot(b.vx, b.vz) < 3)) { tx = b.x; tz = b.z; }
    }
    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
    const top = f.task === 'set' ? f.speed * 0.5 : f.speed;
    if (m.phaseT > (f.role === 'keeper' ? 0.12 : f.role === 'bowler' ? 0.5 : 0.32)) f.v = Math.min(top, f.v + 6 * dt, Math.sqrt(2 * 6 * d) + 0.5);
    if (d > 0.08) { const v = Math.min(d, f.v * dt); f.x += (dx / d) * v; f.z += (dz / d) * v; f.anim += dt * (2 + f.v * 1.3); } else f.v = 0;
    // gathering or catching
    if (b.held < 0 && (f.task === 'chase' || f.task === 'back' || f.role === 'keeper' || Math.hypot(b.x - f.x, b.z - f.z) < 1.2)) {
      const reach = f.role === 'keeper' ? 1.5 : 1.35, near = Math.hypot(b.x - f.x, b.z - f.z) < reach && b.y < (f.role === 'keeper' ? 2.4 : 2.6);
      if (!near) continue;
      if (b.thrownTo !== 0) {
        // only the man at the stumps takes a throw
        if (f.id === b.from || Math.abs(f.z - b.thrownTo * HALF) > 4) continue;
        b.held = f.id; f.throwT = 0; arrive(m, f); continue;
      }
      if (!b.grounded && b.hit) {
        const sp = Math.hypot(b.vx, b.vy, b.vz), hard = clamp((sp - 12) / 18, 0, 1) + (f.t < 0.7 ? 0.3 : 0) + (b.y > 2 || b.y < 0.3 ? 0.15 : 0);
        const pc = clamp(0.92 - hard * 0.45 - (humanBats(m) ? (m.diff === 0 ? 0.18 : m.diff >= 2 ? -0.04 : 0.06) : (m.diff === 0 ? -0.04 : 0.04)), 0.25, 0.97);
        if (rnd(m) < pc) { b.held = f.id; f.throwT = 0; m.catchBy = f.who; out(m, f.role === 'keeper' ? 'ct-wk' : 'ct', f.role === 'keeper' ? 'Caught behind!' : 'Caught!'); m.events.push('catch'); return; }
        // put down: it drops at his feet
        b.vx *= 0.15; b.vz *= 0.15; b.vy = Math.min(b.vy, 0) * 0.2 - 0.5; f.dive = 0.6; say(m, 'Dropped!'); m.events.push('drop');
        b.grounded = true; continue;
      }
      if (Math.hypot(b.vx, b.vz) > 17 && rnd(m) < (f.role === 'bowler' ? 0.35 : 0.1)) { b.vx *= 0.55; b.vz *= 0.55; f.dive = 0.5; f.task = 'set'; say(m, 'Misfield!'); m.events.push('misfield'); continue; }
      b.held = f.id; f.throwT = 0; b.vx = b.vy = b.vz = 0; m.events.push('gather');
    }
  }
  // a dead ball once everyone has stopped
  if (b.held >= 0 && !m.run.going && m.phaseT > 0.6 && b.thrownTo === 0 && m.fielders[b.held].throwT > 1.2) settle(m);
  if (m.phaseT > 14) settle(m);
}
export type { Contact as ShotContact };
/** odd runs off the bat belong to whoever faced */
function ownerOfRuns(m: Match) { return m.facer; }
function strikerIdx0(m: Match) { return m.facer; }
function bowlerRuns(m: Match, n: number) { const I = m.inn[m.cur]; I.bowl[I.bowler].runs += n; I.bowl[I.bowler].overRuns += n; }

function throwBall(m: Match, f: Fielder) {
  const b = m.ball;
  // throw at the end the batsmen are in danger of, or in to the keeper
  let target = 0;
  if (m.run.going) {
    const [a, c] = m.runners, ta = Math.abs(a.dest - a.z), tc = Math.abs(c.dest - c.z);
    target = (ta > tc ? a.dest : c.dest) < 0 ? -1 : 1;
  } else target = f.z < 0 ? -1 : 1;
  const tx = 0, tz = target * (HALF + 0.3), dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
  if (d < 2.5) { b.held = -1; arrive(m, f, target); return; }
  const v = 26 + rnd(m) * 4, T = d / v;
  b.held = -1; b.x = f.x; b.z = f.z; b.y = 1.8; b.vx = (dx / d) * v; b.vz = (dz / d) * v; b.vy = (0.9 - 1.8 + 0.5 * G * T * T) / T; b.grounded = false; b.thrownTo = target; b.hit = false; b.from = f.id;
  m.events.push('throw');
  // the keeper or bowler takes it at the stumps
  for (const g of m.fielders) if ((target < 0 && g.role === 'keeper') || (target > 0 && g.role === 'bowler')) { g.task = 'return'; g.tx = 0.3; g.tz = target * (HALF + 0.5); }
}
/** the ball has come back to the stumps: is anyone out of his ground? */
function arrive(m: Match, f: Fielder, end = 0) {
  const b = m.ball, e = end || (b.thrownTo || (f.z < 0 ? -1 : 1));
  b.thrownTo = 0; b.held = f.id; f.throwT = 0;
  if (m.run.going) {
    const r = m.runners.find((q) => Math.sign(q.dest) === e && Math.abs(q.z) < CREASE);
    if (r && Math.abs(f.z - e * HALF) < 4 && rnd(m) < 0.88) {
      m.events.push('stumps');
      runOut(m, r);
      return;
    }
  }
}
function runOut(m: Match, r: Runner) {
  const I = m.inn[m.cur];
  m.run.going = false;
  I.bat[r.who].out = 'run out';
  m.outcome = 'run out';
  wicket(m, r.who, 'Run out!');
}

/** the ball is dead: score the runs and move on */
function settle(m: Match) {
  if (m.phase !== 'play') return;
  const runs = m.run.done;
  m.lastRuns = runs;
  legal(m, runs ? String(runs) : '•');
  if (runs === 0 && m.outcome === '') say(m, 'No run');
  else if (runs) say(m, runs === 1 ? '1 run' : `${runs} runs`);
  toDead(m);
}
function legal(m: Match, mark: string) {
  const I = m.inn[m.cur];
  I.balls++; I.bowl[I.bowler].balls++; I.over.push(mark);
}
function dot(m: Match) {
  const I = m.inn[m.cur];
  I.bat[m.facer].balls++;
  legal(m, '•'); m.lastRuns = 0; say(m, m.shot ? 'Beaten!' : 'Left alone'); toDead(m);
}
function extra(m: Match, n: number, what: string) {
  const I = m.inn[m.cur];
  I.runs += n; I.extras += n; bowlerRuns(m, n); I.over.push('wd'); m.lastRuns = n;
  say(m, what); toDead(m);
  if (m.cur === 1 && I.runs >= m.target) endInnings(m);
}
function out(m: Match, how: string, text: string) {
  const I = m.inn[m.cur], who = m.facer, fielderName = m.catchBy >= 0 ? bowling(m).players[m.catchBy].name : '';
  const bowler = bowling(m).players[I.bowler].name;
  I.bat[who].balls += m.ball.hit ? 0 : 1;
  I.bat[who].out = how === 'b' ? `b ${bowler}` : how === 'lbw' ? `lbw b ${bowler}` : how === 'ct-wk' ? `c †${fielderName} b ${bowler}` : `c ${fielderName} b ${bowler}`;
  I.bowl[I.bowler].wkts++;
  m.outcome = how;
  wicket(m, who, text);
}
function wicket(m: Match, who: number, text: string) {
  const I = m.inn[m.cur];
  I.wkts++; I.fall.push(`${I.runs}-${I.wkts}`);
  legal(m, 'W');
  say(m, text, true); m.events.push('wicket');
  // the new batsman comes in at the dismissed man's end
  const r = m.runners.find((q) => q.who === who)!;
  if (I.wkts >= 10 || I.next >= 11) { toDead(m); m.phase = 'dead'; m.phaseT = -0.6; return; }
  r.who = I.next++;
  toDead(m);
}
function toDead(m: Match) {
  m.phase = 'dead'; m.phaseT = 0; m.run.going = false;
  for (const r of m.runners) r.dest = Math.abs(r.z + CREASE) < Math.abs(r.z - CREASE) ? -CREASE - 0.5 : CREASE + 0.6;
}
function nextBall(m: Match) {
  const I = m.inn[m.cur];
  for (const r of m.runners) r.z = r.dest;
  const done = I.wkts >= 10 || I.balls >= m.overs * 6 || (m.cur === 1 && I.runs >= m.target);
  if (done) { endInnings(m); return; }
  if (I.over.filter((x) => x !== 'wd').length >= 6) {
    const b = I.bowl[I.bowler];
    if (b.overRuns === 0) b.maidens++;
    b.overRuns = 0;
    // the ends change: the batsman at the bowler's end now faces
    for (const r of m.runners) r.z = -r.z;
    newOver(m); setField(m);
    m.phase = 'over'; m.phaseT = 0;
    say(m, `End of over ${I.balls / 6}`);
    m.events.push('over');
    return;
  }
  toSetup(m);
}
function endInnings(m: Match) {
  const I = m.inn[m.cur];
  if (m.cur === 0) {
    m.target = I.runs + 1;
    m.cur = 1; m.phase = 'break'; m.phaseT = 0;
    m.runners[0] = { who: 0, z: -CREASE - 0.5, x: 0.25, dest: -CREASE - 0.5, anim: 0 };
    m.runners[1] = { who: 1, z: CREASE + 0.7, x: 1.1, dest: CREASE + 0.7, anim: 0 };
    newOver(m); setField(m); toSetup(m); m.phase = 'break';
    m.events.push('innings');
    return;
  }
  const A = m.inn[0], B = m.inn[1], tA = m.teams[A.team], tB = m.teams[B.team];
  if (B.runs >= m.target) m.result = `${tB.name} won by ${10 - B.wkts} wicket${10 - B.wkts === 1 ? '' : 's'}`;
  else if (B.runs === m.target - 1) m.result = 'Match tied';
  else m.result = `${tA.name} won by ${m.target - 1 - B.runs} run${m.target - 1 - B.runs === 1 ? '' : 's'}`;
  m.phase = 'dead'; m.events.push('result');
}
/** resume after the innings break */
export function resume(m: Match) { if (m.phase === 'break') { m.phase = 'setup'; m.phaseT = 0; toSetup(m); } }
export function winner(m: Match) { if (!m.result) return -1; const A = m.inn[0], B = m.inn[1]; return B.runs >= m.target ? B.team : B.runs === m.target - 1 ? -2 : A.team; }
export const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
