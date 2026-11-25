/** Hoop Rush — two-on-two basketball seen from the side. Dribble, pass, shoot with a timing meter,
 *  drive for lay-ups and dunks, block shots, steal the ball and fight for rebounds. A shot is real
 *  physics: it can rattle round the rim, kiss off the board or drop clean through. Metres. */
export const HALF = 14, HOOP = 12.6, RIM = 3.05, RIM_R = 0.23, BOARD = 13.0, BALL_R = 0.12, THREE = 6.75, G = 9.81;
export interface Pl { id: number; team: 0 | 1; x: number; y: number; vx: number; vy: number; face: 1 | -1; jumpHeld: boolean; charge: number; cool: number; stun: number; num: number; act: '' | 'shoot' | 'pass' | 'steal' | 'dunk' | 'block'; actT: number }
export interface Ball { x: number; y: number; vx: number; vy: number; holder: number; shooter: number; three: boolean; live: boolean; scored: boolean; spin: number; dribble: number; passTo: number; touched: number }
export interface Pad { left: boolean; right: boolean; jump: boolean; shoot: boolean; pass: boolean }
type APad = Pad & { shootNow?: boolean };
export interface Game {
  pl: Pl[]; ball: Ball; score: [number, number]; quarter: number; clock: number; quarterLen: number; shot: number; target: number; humans: [boolean, boolean]; ctrl: [number, number];
  phase: 'tip' | 'play' | 'score' | 'over' | 'break'; phaseT: number; poss: 0 | 1; diff: number; seed: number; t: number; events: string[]; call: string; prev: [Pad, Pad]; winner: -1 | 0 | 1;
}
const SPEED = 6.2, JUMP = 4.4;
function rnd(g: Game) { let t = (g.seed = (g.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const hoopOf = (team: number) => (team === 0 ? HOOP : -HOOP); // the hoop a team attacks
const dist = (a: number, b: number) => Math.abs(a - b);

export function newGame(humans: [boolean, boolean] = [true, false], quarterLen = 120, target = 0, diff = 1, seed = 1): Game {
  const pl: Pl[] = [0, 1, 2, 3].map((id) => ({ id, team: (id < 2 ? 0 : 1) as 0 | 1, x: 0, y: 0, vx: 0, vy: 0, face: id < 2 ? 1 : -1, jumpHeld: false, charge: 0, cool: 0, stun: 0, num: [7, 23, 11, 32][id], act: '', actT: 0 }));
  const g: Game = { pl, ball: { x: 0, y: 3, vx: 0, vy: 0, holder: -1, shooter: -1, three: false, live: true, scored: false, spin: 0, dribble: 0, passTo: -1, touched: -1 }, score: [0, 0], quarter: 1, clock: quarterLen, quarterLen, shot: 24, target, humans, ctrl: [0, 2], phase: 'tip', phaseT: 0, poss: 0, diff, seed: (Math.imul(seed, 2654435761) | 1) >>> 0, t: 0, events: [], call: '', prev: [blank(), blank()], winner: -1 };
  tipOff(g);
  return g;
}
const blank = (): Pad => ({ left: false, right: false, jump: false, shoot: false, pass: false });
function tipOff(g: Game) {
  const pos = [-0.7, -4, 0.7, 4];
  g.pl.forEach((p, i) => { p.x = pos[i]; p.y = p.vx = p.vy = 0; p.face = p.team === 0 ? 1 : -1; p.charge = 0; p.act = ''; });
  Object.assign(g.ball, { x: 0, y: 3.4, vx: 0, vy: 5.5, holder: -1, shooter: -1, live: true, scored: false, passTo: -1 });
  g.phase = 'tip'; g.phaseT = 0; g.shot = 24;
}
/** after a basket the other side brings the ball up from its own end */
function inbound(g: Game, team: 0 | 1) {
  const back = -hoopOf(team);
  const mates = g.pl.filter((p) => p.team === team), opps = g.pl.filter((p) => p.team !== team);
  mates[0].x = back * 0.72; mates[1].x = back * 0.45; opps[0].x = back * 0.2; opps[1].x = back * 0.05;
  for (const p of g.pl) { p.y = p.vy = p.vx = 0; p.charge = 0; p.act = ''; p.face = p.team === 0 ? 1 : -1; }
  give(g, mates[0]); g.poss = team; g.shot = 24;
  if (g.humans[team]) g.ctrl[team] = mates[0].id;
}
function give(g: Game, p: Pl) { const b = g.ball; b.holder = p.id; b.passTo = -1; b.shooter = -1; b.scored = false; g.poss = p.team; if (g.humans[p.team]) g.ctrl[p.team] = p.id; }

// ------------------------------------------------------------------ actions
/** the arc that drops through the hoop from here, given how long it should fly */
function arc(x: number, y: number, hx: number, hy: number, t: number): [number, number] { return [(hx - x) / t, (hy - y + 0.5 * G * t * t) / t]; }
function shoot(g: Game, p: Pl, quality: number) {
  const b = g.ball, hx = hoopOf(p.team), d = dist(p.x, hx), sx = p.x + p.face * 0.25, sy = p.y + 2.35;
  // contested shots are harder; so are long ones
  const guard = g.pl.filter((q) => q.team !== p.team).reduce((m, q) => Math.min(m, dist(q.x, p.x) + (q.y > 0.3 ? -0.6 : 0)), 9);
  const pressure = guard < 1.2 ? (1.2 - guard) * 0.35 : 0;
  const dunk = d < 1.9 && p.y > 0.35;
  const layup = d < 2.8;
  const stuffed = dunk && g.pl.some((q) => q.team !== p.team && q.y > 0.3 && dist(q.x, p.x) < 0.9) && rnd(g) < 0.55;
  if (stuffed) { Object.assign(b, { x: p.x + p.face * 0.3, y: p.y + 2.4, vx: -p.face * 3, vy: 1, holder: -1, shooter: -1, passTo: -1, touched: p.id }); p.cool = 0.5; g.events.push('block'); return; }
  const err = dunk ? 0.002 : (1 - quality) * 0.22 + pressure + d * 0.006 + (layup ? -0.04 : 0) + (g.humans[p.team] ? 0 : 0.06 - 0.03 * g.diff);
  const t = dunk ? 0.18 : 0.9 + d * 0.045;
  const tx = hx + (rnd(g) - 0.5) * Math.max(0, err) * 2.2, ty = RIM + 0.02;
  let [vx, vy] = arc(sx, sy, tx, ty, t);
  vy *= 1 + (rnd(g) - 0.5) * Math.max(0, err) * 0.12;
  Object.assign(b, { x: sx, y: sy, vx, vy, holder: -1, shooter: p.id, three: d > THREE, scored: false, spin: -p.face * 8, passTo: -1, touched: p.id });
  p.act = dunk ? 'dunk' : 'shoot'; p.actT = 0.5; p.charge = 0; p.cool = 0.4;
  g.events.push(dunk ? 'dunk' : 'shot');
  if (dunk) { b.x = hx - p.face * 0.05; b.y = RIM + 0.35; b.vx = 0; b.vy = -6; }
}
function pass(g: Game, p: Pl, q: Pl) {
  const b = g.ball, sx = p.x + p.face * 0.3, sy = p.y + 1.3, dx = q.x + q.vx * 0.3 - sx, t = Math.max(0.28, Math.min(0.75, Math.abs(dx) / 11));
  const [vx, vy] = arc(sx, sy, q.x + q.vx * 0.3, 1.3, t);
  Object.assign(b, { x: sx, y: sy, vx, vy, holder: -1, shooter: -1, passTo: q.id, touched: p.id });
  p.act = 'pass'; p.actT = 0.3; p.cool = 0.35; g.events.push('pass');
}

// ------------------------------------------------------------------ the computer
function think(g: Game, p: Pl): APad {
  const b = g.ball, pad: APad = blank(), mate = g.pl.find((q) => q.team === p.team && q !== p)!, hx = hoopOf(p.team), myHoop = -hx;
  const opps = g.pl.filter((q) => q.team !== p.team);
  let tx = p.x;
  if (g.phase !== 'play' && g.phase !== 'tip') return pad;
  if (g.phase === 'tip') { tx = b.x; if (b.y < 3.3 && b.vy < 0 && dist(p.x, b.x) < 1.2 && p.y === 0) pad.jump = true; }
  else if (b.holder === p.id) {
    const d = dist(p.x, hx), guard = opps.reduce((m, q) => Math.min(m, dist(q.x, p.x)), 9), open = guard > 1.6;
    const mateOpen = opps.every((q) => dist(q.x, mate.x) > 1.6);
    const blocked = opps.some((q) => Math.sign(q.x - p.x) === Math.sign(hx - p.x) && dist(q.x, p.x) < 1.1);
    if ((d < 2.2 && rnd(g) < 0.03) || (open && d < 7.6 && rnd(g) < (d > THREE ? 0.012 : 0.03)) || (blocked && d < 6 && rnd(g) < 0.008) || g.shot < 2.5) { p.charge = 0.82 + (rnd(g) - 0.5) * (0.35 - 0.1 * g.diff); return { ...blank(), shootNow: true }; }
    if (!open && mateOpen && dist(mate.x, hx) < d + 2 && rnd(g) < 0.03) pad.pass = true;
    tx = hx - Math.sign(hx) * 1.2;
    if (d < 2.6 && p.y === 0 && rnd(g) < 0.06) pad.jump = true; // going up for a dunk or lay-up
  } else if (b.holder >= 0 && g.pl[b.holder].team === p.team) {
    // spacing: the other player gets open on the wing
    const h = g.pl[b.holder];
    tx = hx - Math.sign(hx) * (dist(h.x, hx) < 5 ? 7.2 : 3.2);
  } else if (b.holder >= 0) {
    // defence: guard my man between him and my basket
    const man = opps.reduce((best, q) => (dist(q.x, p.x) < dist(best.x, p.x) ? q : best), opps[0]), carrier = g.pl[b.holder];
    const target = man === carrier || dist(carrier.x, p.x) < dist(mate.x, carrier.x) ? carrier : opps.find((q) => q !== carrier)!;
    tx = target.x + Math.sign(myHoop - target.x) * 0.85;
    if (target === carrier && dist(p.x, carrier.x) < 1.0 && p.cool <= 0 && rnd(g) < 0.004 + 0.002 * g.diff) pad.shoot = true; // a steal
    if (target === carrier && dist(carrier.x, hx) > 0 && dist(carrier.x, myHoop) < 2.6 && carrier.y > 0.2 && p.y === 0 && dist(p.x, carrier.x) < 1.3 && rnd(g) < 0.25) pad.jump = true; // meet him at the rim
    if (target === carrier && carrier.act === 'shoot' && carrier.actT > 0.35 && dist(p.x, carrier.x) < 1.4 && p.y === 0 && rnd(g) < 0.3 + 0.1 * g.diff) pad.jump = true;
  } else {
    // a loose ball: chase it (the nearer of the two) or get back
    const near = dist(p.x, b.x) <= dist(mate.x, b.x);
    tx = near ? b.x + b.vx * 0.3 : (b.shooter >= 0 && g.pl[b.shooter].team === p.team ? hx - Math.sign(hx) * 4 : myHoop * 0.6);
    if (near && b.y > 2.6 && b.y < 4.2 && b.vy < 0 && dist(p.x, b.x) < 1.0 && p.y === 0) pad.jump = true;
  }
  if (tx < p.x - 0.15) pad.left = true; else if (tx > p.x + 0.15) pad.right = true;
  return pad;
}

// ------------------------------------------------------------------ the step
function scored(g: Game, team: 0 | 1, pts: number, how: string) {
  g.score[team] += pts; g.call = how; g.phase = 'score'; g.phaseT = 0; g.events.push('score', pts === 3 ? 'three' : 'two');
  if (g.target && g.score[team] >= g.target) { g.phase = 'over'; g.winner = team; g.events.push('over'); }
}
export function step(g: Game, dt: number, pads: [Pad, Pad]) {
  g.t += dt; g.phaseT += dt;
  if (g.phase === 'over') return;
  if (g.phase === 'score') { if (g.phaseT > 1.4) { inbound(g, (1 - g.pl[g.ball.shooter >= 0 ? g.ball.shooter : 0].team) as 0 | 1); g.phase = 'play'; } }
  if (g.phase === 'break') { if (g.phaseT > 2.5) { g.clock = g.quarterLen; g.quarter++; inbound(g, (g.quarter % 2 === 0 ? 1 : 0) as 0 | 1); g.phase = 'play'; } return; }
  const b = g.ball;
  if (g.phase === 'play') {
    if (!g.target) { g.clock -= dt; if (g.clock <= 0) { g.clock = 0; g.events.push('buzzer'); if (g.quarter >= 4 && g.score[0] !== g.score[1]) { g.phase = 'over'; g.winner = g.score[0] > g.score[1] ? 0 : 1; g.events.push('over'); return; } g.phase = 'break'; g.phaseT = 0; g.call = g.quarter >= 4 ? 'OVERTIME' : `END OF Q${g.quarter}`; return; } }
    if (b.holder >= 0) { g.shot -= dt; if (g.shot <= 0) { g.call = 'SHOT CLOCK'; g.events.push('buzzer'); inbound(g, (1 - g.pl[b.holder].team) as 0 | 1); } }
  }
  // who the humans control: their ball carrier, or whoever they switched to
  for (const team of [0, 1] as const) if (g.humans[team]) { if (b.holder >= 0 && g.pl[b.holder].team === team) g.ctrl[team] = b.holder; }
  for (const p of g.pl) {
    const human = g.humans[p.team] && g.ctrl[p.team] === p.id;
    const pad: APad = human ? pads[p.team] : think(g, p);
    const prev = human ? g.prev[p.team] : blank();
    p.cool = Math.max(0, p.cool - dt); p.actT = Math.max(0, p.actT - dt); p.stun = Math.max(0, p.stun - dt);
    if (p.actT <= 0) p.act = '';
    const want = p.stun > 0 ? 0 : (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    const sp = SPEED * (b.holder === p.id ? 0.88 : 1) * (human ? 1 : 0.9 + 0.05 * g.diff);
    p.vx += (want * sp - p.vx) * Math.min(1, dt * (p.y > 0 ? 2 : 11));
    if (want) p.face = want > 0 ? 1 : -1;
    else if (b.holder !== p.id) p.face = b.x > p.x ? 1 : -1;
    p.x = Math.max(-HALF + 0.3, Math.min(HALF - 0.3, p.x + p.vx * dt));
    if (pad.jump && !p.jumpHeld && p.y === 0 && p.stun <= 0) { p.vy = JUMP; g.events.push('jump'); }
    p.jumpHeld = pad.jump;
    if (p.y > 0 || p.vy > 0) { p.vy -= G * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0) p.vy = 0; }
    // the ball carrier: hold shoot to rise through the meter, let go to shoot; pass to the team-mate
    if (b.holder === p.id && g.phase === 'play') {
      if (pad.shootNow) { shoot(g, p, 1 - Math.abs(p.charge - 0.82) * 2.4); continue; }
      if (pad.shoot) p.charge = Math.min(1.15, p.charge + dt * 1.25);
      else if (prev.shoot && p.charge > 0) { const d = dist(p.x, hoopOf(p.team)); shoot(g, p, d < 1.9 && p.y > 0.35 ? 1 : 1 - Math.abs(p.charge - 0.82) * 2.4); }
      if (pad.pass && !prev.pass && p.cool <= 0) pass(g, p, g.pl.find((q) => q.team === p.team && q !== p)!);
    } else if (g.phase === 'play') {
      // defence: steal, or switch to the other player
      if (pad.shoot && !prev.shoot && p.cool <= 0 && b.holder >= 0 && g.pl[b.holder].team !== p.team) {
        p.act = 'steal'; p.actT = 0.25; p.cool = 0.7;
        const h = g.pl[b.holder];
        if (dist(h.x, p.x) < 1.05 && Math.abs(h.y - p.y) < 0.6 && rnd(g) < (human ? 0.32 : 0.22) - (Math.abs(h.vx) > 3 ? 0.08 : 0)) { give(g, p); g.events.push('steal'); h.stun = 0.4; }
      }
      if (human && pad.pass && !prev.pass && !(b.holder >= 0 && g.pl[b.holder].team === p.team)) { const other = g.pl.find((q) => q.team === p.team && q !== p)!; g.ctrl[p.team] = other.id; g.events.push('switch'); }
    }
    if (human) g.prev[p.team] = { left: pad.left, right: pad.right, jump: pad.jump, shoot: pad.shoot, pass: pad.pass };
  }
  for (const a of g.pl) for (const c of g.pl) {
    if (a.id >= c.id || a.team === c.team || Math.abs(a.y - c.y) > 0.9) continue;
    const dx = c.x - a.x, gap = 0.55;
    if (Math.abs(dx) < gap) { const push = (gap - Math.abs(dx)) / 2 * (Math.sign(dx) || 1); a.x -= push; c.x += push; if (b.holder === a.id || b.holder === c.id) { const h = b.holder === a.id ? a : c; h.vx *= 0.5; } }
  }
  // a dunk at a defender who goes up with you can be stuffed
  // the ball
  if (b.holder >= 0) {
    const h = g.pl[b.holder];
    if (h.y > 0.2) { b.x = h.x + h.face * 0.25; b.y = h.y + 2.2; }
    else { b.dribble += dt * (3 + Math.abs(h.vx) * 0.6); const ph = Math.abs(Math.sin(b.dribble * Math.PI)); b.x = h.x + h.face * 0.35; b.y = BALL_R + ph * 0.85; if (ph < 0.08 && Math.floor(b.dribble) !== Math.floor(b.dribble - dt * 3)) g.events.push('dribble'); }
    b.vx = h.vx; b.vy = 0; b.spin = h.vx * 2;
    return;
  }
  const sub = 4;
  for (let k = 0; k < sub; k++) {
    const h = dt / sub, py = b.y;
    b.vy -= G * h; b.x += b.vx * h; b.y += b.vy * h; b.spin *= 1 - h;
    // rims (front and back) and the board, at both ends
    for (const hx of [HOOP, -HOOP]) {
      const s = Math.sign(hx);
      for (const rx of [hx - s * RIM_R, hx + s * RIM_R]) {
        const dx = b.x - rx, dy = b.y - RIM, d = Math.hypot(dx, dy), min = BALL_R + 0.02;
        if (d < min && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = rx + nx * min; b.y = RIM + ny * min; if (vn < 0) { b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny; b.vx *= 0.85; g.events.push('rim'); } }
      }
      const bx = s * BOARD;
      if (Math.abs(b.x - bx) < BALL_R && b.y > 2.9 && b.y < 4.0 && Math.sign(b.vx) === s) { b.x = bx - s * BALL_R; b.vx = -b.vx * 0.6; g.events.push('board'); }
      // through the hoop, going down
      if (py > RIM && b.y <= RIM && Math.abs(b.x - hx) < RIM_R - BALL_R * 0.4 && !b.scored) {
        b.scored = true; b.vx *= 0.2;
        const shooter = b.shooter >= 0 ? g.pl[b.shooter] : null, team = (hx > 0 ? 0 : 1) as 0 | 1;
        const pts = shooter && shooter.team === team && b.three ? 3 : 2;
        scored(g, team, pts, shooter?.act === 'dunk' ? 'DUNK!' : pts === 3 ? '3 POINTS!' : g.events.includes('rim') ? 'IN!' : 'SWISH!');
      }
    }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) > 1 ? -b.vy * 0.72 : 0; b.vx *= 0.92; if (Math.abs(b.vy) > 1) g.events.push('bounce'); }
    if (Math.abs(b.x) > HALF) { b.x = Math.sign(b.x) * HALF; b.vx = -b.vx * 0.5; }
  }
  if (g.phase !== 'play' && g.phase !== 'tip') return;
  // blocks, catches and rebounds
  for (const p of g.pl) {
    if (p.stun > 0) continue;
    const handY = p.y + (p.y > 0.2 ? 2.55 : 1.9), dx = b.x - p.x, dy = b.y - handY, d = Math.hypot(dx, dy);
    const shooterTeam = b.shooter >= 0 ? g.pl[b.shooter].team : -1;
    if (b.shooter >= 0 && shooterTeam !== p.team && b.vy > 0 && p.y > 0.3 && d < 0.45 && !b.scored) { b.vx = -b.vx * 0.6 + (rnd(g) - 0.5) * 2; b.vy = -2; b.shooter = -1; p.act = 'block'; p.actT = 0.3; g.events.push('block'); continue; }
    const catchable = d < (b.passTo === p.id ? 0.9 : 0.55) && (b.shooter < 0 || b.vy < 0 || b.y < 2.8);
    if (catchable && b.holder < 0 && p.cool <= 0 && !(b.touched === p.id && b.passTo >= 0)) {
      const wasShot = b.shooter >= 0;
      const passFromOpp = b.passTo >= 0 && g.pl[b.passTo].team !== p.team;
      if (b.passTo >= 0 && b.passTo !== p.id && !passFromOpp && g.pl[b.passTo].team === p.team) continue;
      give(g, p); g.events.push(wasShot ? 'rebound' : passFromOpp ? 'steal' : g.phase === 'tip' ? 'tip' : 'catch');
      if (g.phase === 'tip') g.phase = 'play';
      if (wasShot || passFromOpp) g.shot = 24;
      break;
    }
  }
}
export const clockText = (g: Game) => `${Math.floor(g.clock / 60)}:${String(Math.floor(g.clock % 60)).padStart(2, '0')}`;
