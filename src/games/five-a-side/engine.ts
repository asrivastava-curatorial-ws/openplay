/** Five-a-Side — indoor football: two teams of five (a keeper and four outfield players) on a pitch
 *  with boards round it, so the ball never goes out. Dribble, pass, shoot, slide-tackle; the
 *  computer runs the keepers, your team-mates and the other side. Deterministic for a seed. */
export const PW = 640, PH = 400, GOAL = 100, BAR = 26;
export const GT = (PH - GOAL) / 2, GB = (PH + GOAL) / 2;
export interface Pl { id: number; team: 0 | 1; role: number; x: number; y: number; vx: number; vy: number; fx: number; fy: number; cool: number; slide: number; down: number; num: number; hold: number; skill: number; contact: number }
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number }
export interface Pad { mx: number; my: number; pass: boolean; shoot: boolean }
export interface Match {
  pl: Pl[]; ball: Ball; owner: number; last: number; score: [number, number]; t: number; half: number; halfLen: number; phase: 'kickoff' | 'play' | 'goal' | 'half' | 'over';
  phaseT: number; kick: 0 | 1; ctrl: [number, number]; humans: [boolean, boolean]; events: string[]; seed: number; diff: number; scorer: number; charge: [number, number]; prev: [Pad, Pad]; switchT: [number, number];
  shots: [number, number]; names: [string, string]; lastGoal: 0 | 1;
}

const R = 9, SPEED = 128, BALL_SPEED = 112, GK_SPEED = 120;
let DT = 1 / 60;
/** a chance per sixtieth of a second, whatever the step */
const per = (m: Match, p: number) => rnd(m) < 1 - Math.pow(1 - Math.min(0.99, p), DT * 60);
// home spots (attacking to the right) for roles 1-4, when attacking and when defending
const ATT: [number, number][] = [[0.36, 0.27], [0.36, 0.73], [0.7, 0.32], [0.7, 0.68]];
const DEF: [number, number][] = [[0.17, 0.35], [0.17, 0.65], [0.4, 0.33], [0.4, 0.67]];

function rnd(m: Match) { let t = (m.seed = (m.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const goalX = (team: number) => (team === 0 ? PW : 0); // the goal a team attacks
const ownGoalX = (team: number) => (team === 0 ? 0 : PW);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export function newMatch(halfLen = 150, humans: [boolean, boolean] = [true, false], diff = 1, seed = 1, names: [string, string] = ['Blue', 'Red']): Match {
  const pl: Pl[] = [];
  for (const team of [0, 1] as const) for (let role = 0; role < 5; role++) pl.push({ id: pl.length, team, role, x: 0, y: 0, vx: 0, vy: 0, fx: team ? -1 : 1, fy: 0, cool: 0, slide: 0, down: 0, num: [1, 3, 4, 7, 9][role], hold: 0, skill: team === 1 && !humans[1] ? 0.9 + 0.08 * diff : 1, contact: 0 });
  const m: Match = { pl, ball: { x: PW / 2, y: PH / 2, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 }, owner: -1, last: -1, score: [0, 0], t: 0, half: 1, halfLen, phase: 'kickoff', phaseT: 0, kick: 0, ctrl: [4, 9], humans, events: [], seed: (Math.imul(seed, 2654435761) | 1) >>> 0, diff, scorer: -1, charge: [0, 0], prev: [blank(), blank()], switchT: [0, 0], shots: [0, 0], names, lastGoal: 0 };
  kickoff(m, 0);
  return m;
}
const blank = (): Pad => ({ mx: 0, my: 0, pass: false, shoot: false });

/** line everyone up in their own half; `team` kicks off */
function kickoff(m: Match, team: 0 | 1) {
  for (const p of m.pl) {
    const [hx, hy] = p.role === 0 ? [0.03, 0.5] : DEF[p.role - 1];
    const x = (p.role === 0 ? hx : hx * 0.9 + 0.05) * PW;
    p.x = p.team === 0 ? x : PW - x; p.y = hy * PH; p.vx = p.vy = 0; p.slide = p.down = p.cool = p.hold = 0; p.fx = p.team ? -1 : 1; p.fy = 0;
  }
  const taker = m.pl.find((p) => p.team === team && p.role === 4)!, mate = m.pl.find((p) => p.team === team && p.role === 3)!;
  taker.x = PW / 2 + (team ? 10 : -10); taker.y = PH / 2;
  mate.x = PW / 2 + (team ? 22 : -22); mate.y = PH / 2 - 40;
  Object.assign(m.ball, { x: PW / 2, y: PH / 2, z: 0, vx: 0, vy: 0, vz: 0 });
  m.owner = taker.id; m.last = taker.id; m.kick = team; m.phase = 'kickoff'; m.phaseT = 0;
  m.ctrl = [m.humans[0] ? (team === 0 ? taker.id : 4) : 4, m.humans[1] ? (team === 1 ? taker.id : 9) : 9];
}

// ------------------------------------------------------------------ the ball
function kickBall(m: Match, p: Pl, vx: number, vy: number, vz: number, ev = 'kick') {
  Object.assign(m.ball, { vx, vy, vz, z: Math.max(m.ball.z, 1) });
  m.owner = -1; m.last = p.id; p.cool = 0.32; m.events.push(ev);
}
function passTo(m: Match, p: Pl, q: Pl) {
  const lead = 0.35, tx = q.x + q.vx * lead + (q.team === 0 ? 8 : -8), ty = q.y + q.vy * lead, dx = tx - m.ball.x, dy = ty - m.ball.y, d = Math.hypot(dx, dy) || 1;
  const sp = Math.max(190, Math.min(430, 130 + d * 1.35)), loft = d > 230 ? 90 + d * 0.15 : 0;
  kickBall(m, p, (dx / d) * sp, (dy / d) * sp, loft, 'pass');
}
function shoot(m: Match, p: Pl, power: number, aim: number) {
  const gx = goalX(p.team), towards = Math.sign(gx - p.x) === Math.sign(p.fx) || Math.abs(p.fx) < 0.3;
  let tx = gx, ty = PH / 2 + aim * (GOAL / 2 - 10) + (rnd(m) - 0.5) * (1.2 - p.skill * 0.5) * 34 * (0.6 + power);
  if (!towards) { tx = p.x + p.fx * 300; ty = p.y + p.fy * 300; } // a clearance
  const dx = tx - m.ball.x, dy = ty - m.ball.y, d = Math.hypot(dx, dy) || 1, sp = 290 + power * 270;
  kickBall(m, p, (dx / d) * sp, (dy / d) * sp, power > 0.65 ? 40 + (power - 0.65) * 380 + rnd(m) * 40 : 14 + power * 30, 'shot');
  m.shots[p.team]++;
}
function moveBall(m: Match, dt: number) {
  const b = m.ball;
  if (m.owner >= 0) {
    const p = m.pl[m.owner], tx = p.x + p.fx * 10, ty = p.y + p.fy * 10;
    b.x += (tx - b.x) * Math.min(1, dt * 18); b.y += (ty - b.y) * Math.min(1, dt * 18); b.z = 0; b.vx = p.vx; b.vy = p.vy; b.vz = 0;
    b.spin += Math.hypot(p.vx, p.vy) * dt * 0.12;
    return;
  }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z > 0 || b.vz > 0) { b.vz -= 620 * dt; if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 60 ? -b.vz * 0.45 : 0; if (b.vz) m.events.push('bounce'); } }
  if (b.z <= 0.5) { const f = Math.exp(-1.15 * dt), sp = Math.hypot(b.vx, b.vy); b.vx *= f; b.vy *= f; if (sp < 22 * dt * 10) { b.vx *= 0.9; b.vy *= 0.9; } }
  b.spin += Math.hypot(b.vx, b.vy) * dt * 0.12;
  // goals and the boards
  const inMouth = b.y > GT + 3 && b.y < GB - 3;
  if (b.x < 0 || b.x > PW) {
    if (inMouth && b.z < BAR) { goal(m, b.x < 0 ? 1 : 0); return; }
    if (inMouth && b.z >= BAR && b.z < BAR + 6) { b.vz = -Math.abs(b.vz) * 0.5; m.events.push('post'); }
    b.x = b.x < 0 ? 0 : PW; b.vx = -b.vx * 0.62; m.events.push('board');
  }
  if (b.y < 0 || b.y > PH) { b.y = b.y < 0 ? 0 : PH; b.vy = -b.vy * 0.62; m.events.push('board'); }
  // the posts
  for (const gx of [0, PW]) for (const py of [GT, GB]) { const dx = b.x - gx, dy = b.y - py, d = Math.hypot(dx, dy); if (d < 5 && b.z < BAR) { const nx = dx / (d || 1), ny = dy / (d || 1), vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; m.events.push('post'); } } }
}
function goal(m: Match, team: 0 | 1) {
  m.score[team]++; m.scorer = m.last; m.lastGoal = team; m.phase = 'goal'; m.phaseT = 0; m.events.push('goal');
  Object.assign(m.ball, { vx: 0, vy: 0, vz: 0, z: 0 }); m.ball.x = team === 0 ? PW + 12 : -12; m.owner = -1;
}

// ------------------------------------------------------------------ the computer's players
function home(m: Match, p: Pl): [number, number] {
  const att = m.owner >= 0 && m.pl[m.owner].team === p.team;
  const [hx, hy] = (att ? ATT : DEF)[p.role - 1];
  const b = m.ball, shiftX = (p.team === 0 ? b.x - PW / 2 : PW / 2 - b.x) * 0.38, shiftY = (b.y - PH / 2) * 0.28;
  const x = Math.max(30, Math.min(PW - 40, hx * PW + shiftX)), y = Math.max(24, Math.min(PH - 24, hy * PH + shiftY));
  return [p.team === 0 ? x : PW - x, y];
}
/** how soon could this player reach the (moving) ball? */
function reachTime(m: Match, p: Pl) {
  const b = m.ball;
  for (let t = 0; t < 3; t += 0.1) { const f = Math.exp(-1.15 * t), bx = b.x + (b.vx * (1 - f)) / 1.15, by = b.y + (b.vy * (1 - f)) / 1.15; if (Math.hypot(bx - p.x, by - p.y) <= SPEED * t + 8) return t; }
  return 3 + dist(p, b) / SPEED;
}
function chaser(m: Match, team: number, skipGk = true) {
  let best: Pl | null = null, bt = Infinity;
  for (const p of m.pl) if (p.team === team && (!skipGk || p.role) && p.down <= 0) { const t = reachTime(m, p); if (t < bt) { bt = t; best = p; } }
  return best!;
}
function laneOpen(m: Match, from: { x: number; y: number }, to: { x: number; y: number }, team: number, pad = 16) {
  const dx = to.x - from.x, dy = to.y - from.y, L = Math.hypot(dx, dy) || 1;
  for (const o of m.pl) {
    if (o.team === team) continue;
    const u = ((o.x - from.x) * dx + (o.y - from.y) * dy) / (L * L);
    if (u < 0.05 || u > 1) continue;
    const px = from.x + dx * u, py = from.y + dy * u;
    if (Math.hypot(o.x - px, o.y - py) < pad + (o.role === 0 ? 4 : 0)) return false;
  }
  return true;
}
function bestPass(m: Match, p: Pl, dirx = 0, diry = 0) {
  let best: Pl | null = null, bs = -Infinity;
  for (const q of m.pl) {
    if (q.team !== p.team || q === p || q.down > 0) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < 30 || d > 380) continue;
    let s = (p.team === 0 ? q.x - p.x : p.x - q.x) * 0.6 - d * 0.15;
    const press = Math.min(...m.pl.filter((o) => o.team !== p.team).map((o) => dist(o, q)));
    s += Math.min(70, press) * 1.2;
    if (!laneOpen(m, p, q, p.team)) s -= 120;
    if (q.role === 0) s -= 80;
    if (dirx || diry) { const c = (dx * dirx + dy * diry) / (d * Math.hypot(dirx, diry)); s += c * 220 - (c < 0.2 ? 400 : 0); }
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}
interface Act { mx: number; my: number; pass?: Pl | null; shoot?: [number, number]; slide?: boolean }
function think(m: Match, p: Pl): Act {
  const b = m.ball, own = m.owner >= 0 ? m.pl[m.owner] : null, mine = own?.team === p.team, gx = goalX(p.team);
  const to = (x: number, y: number, slow = 6): Act => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); return d < slow ? { mx: 0, my: 0 } : { mx: dx / d, my: dy / d }; };
  // the keeper
  if (p.role === 0) {
    const ox = ownGoalX(p.team), dir = p.team === 0 ? 1 : -1;
    if (own === p) { if (p.hold > 0.7) { const q = bestPass(m, p); if (q) return { mx: 0, my: 0, pass: q }; return { mx: 0, my: 0, shoot: [0.7, 0] }; } return { mx: 0, my: 0 }; }
    const coming = (ox === 0 ? b.vx < -120 : b.vx > 120) && m.owner < 0;
    if (coming) { const t = (ox + dir * 10 - b.x) / (b.vx || 1); if (t > 0 && t < 1.6) { const yy = b.y + b.vy * t; return to(ox + dir * 12, Math.max(GT - 14, Math.min(GB + 14, yy)), 1); } }
    const near = Math.abs(b.x - ox) < 90 && b.y > GT - 50 && b.y < GB + 50;
    if (near && m.owner < 0) return to(b.x, b.y, 1);
    const yy = PH / 2 + (b.y - PH / 2) * 0.45;
    return to(ox + dir * (14 + Math.min(26, Math.abs(b.x - ox) * 0.05)), Math.max(GT + 6, Math.min(GB - 6, yy)), 3);
  }
  // on the ball
  if (own === p) {
    const dGoal = Math.hypot(gx - p.x, PH / 2 - p.y), facing = (gx - p.x) * p.fx > 0;
    const press = m.pl.filter((o) => o.team !== p.team && o.role && dist(o, p) < 34).length;
    const aim = (rnd(m) < 0.5 ? -1 : 1) * (0.45 + rnd(m) * 0.5);
    if (dGoal < 100 + 60 * p.skill && facing) return { mx: 0, my: 0, shoot: [0.55 + rnd(m) * 0.35, aim] };
    if (dGoal < 220 && facing && laneOpen(m, p, { x: gx, y: PH / 2 + aim * 30 }, p.team, 12) && per(m, 0.035 * p.skill)) return { mx: 0, my: 0, shoot: [0.7 + rnd(m) * 0.3, aim] };
    if (press && per(m, 0.06 + 0.04 * press)) { const q = bestPass(m, p); if (q && laneOpen(m, p, q, p.team)) return { mx: 0, my: 0, pass: q }; }
    // dribble at goal, steering round defenders and away from the boards
    let dx = gx - p.x, dy = PH / 2 - p.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    for (const o of m.pl) { if (o.team === p.team) continue; const ox = o.x - p.x, oy = o.y - p.y, od = Math.hypot(ox, oy); if (od < 70 && ox * dx + oy * dy > -10) { dx -= (ox / od) * (70 - od) / 50; dy -= (oy / od) * (70 - od) / 50; } }
    if (p.y < 30) dy += 0.6; if (p.y > PH - 30) dy -= 0.6;
    const l = Math.hypot(dx, dy) || 1; return { mx: dx / l, my: dy / l };
  }
  // chasing a loose ball, or pressing the man on it
  const myChaser = chaser(m, p.team);
  if (!mine && myChaser === p) {
    if (own && dist(p, own) < 26 && p.cool <= 0 && per(m, 0.02 * p.skill)) return { ...to(b.x, b.y, 0), slide: true };
    const lead = own ? 0.25 : Math.min(0.6, reachTime(m, p));
    return to(b.x + b.vx * lead * 0.6, b.y + b.vy * lead * 0.6, 0);
  }
  // the second man covers the goal side of the ball
  if (own && !mine) {
    const second = m.pl.filter((q) => q.team === p.team && q.role && q !== myChaser).sort((a, c) => dist(a, b) - dist(c, b))[0];
    if (second === p) { const ox = ownGoalX(p.team), k = 0.55; return to(b.x + (ox - b.x) * k * 0.5, b.y + (PH / 2 - b.y) * k * 0.5, 8); }
  }
  // otherwise take up position; attackers drift into space
  let [hx, hy] = home(m, p);
  if (mine) { const near = m.pl.filter((o) => o.team !== p.team).sort((a, c) => dist(a, p) - dist(c, p))[0]; if (near && dist(near, p) < 50) { hy += (p.y - near.y) * 0.6; hx += (p.team === 0 ? 20 : -20); } }
  return to(hx, hy, 8);
}

// ------------------------------------------------------------------ the step
function nearestTo(m: Match, team: number, x: number, y: number, except = -1) {
  let best = -1, bd = Infinity;
  for (const p of m.pl) if (p.team === team && p.role && p.id !== except) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p.id; } }
  return best;
}
export function step(m: Match, dt: number, pads: [Pad, Pad]) {
  DT = dt;
  m.phaseT += dt;
  if (m.phase === 'goal') { if (m.phaseT > 2.6) { if (m.t >= m.halfLen * m.half) nextHalf(m); else kickoff(m, m.lastGoal === 0 ? 1 : 0); } return; }
  if (m.phase === 'half') { if (m.phaseT > 3) { m.half = 2; kickoff(m, 1); m.events.push('whistle'); } return; }
  if (m.phase === 'over') return;
  if (m.phase === 'kickoff') { if (m.phaseT > 1.1) { m.phase = 'play'; m.events.push('whistle'); } }
  else {
    m.t += dt;
    if (m.t >= m.halfLen * m.half && (m.owner >= 0 || Math.hypot(m.ball.vx, m.ball.vy) < 400)) { nextHalf(m); return; }
  }
  const playing = m.phase === 'play';
  // who the people control
  for (const team of [0, 1] as const) {
    if (!m.humans[team]) continue;
    const pad = pads[team], prev = m.prev[team], cur = m.pl[m.ctrl[team]];
    const own = m.owner >= 0 ? m.pl[m.owner] : null;
    m.switchT[team] -= dt;
    if (own && own.team === team && own.role && own.id !== m.ctrl[team]) m.ctrl[team] = own.id;
    else if ((!own || own.team !== team) && !(pad.shoot && !prev.shoot)) {
      const near = nearestTo(m, team, m.ball.x, m.ball.y);
      if (near >= 0 && near !== cur.id && dist(m.pl[near], m.ball) + 45 < dist(cur, m.ball) && m.switchT[team] <= 0) { m.ctrl[team] = near; m.switchT[team] = 0.6; }
    }
    if (pad.shoot && !prev.shoot && (!own || own.team !== team)) { const near = nearestTo(m, team, m.ball.x, m.ball.y, cur.id); if (near >= 0) { m.ctrl[team] = near; m.switchT[team] = 0.8; m.events.push('switch'); } }
  }
  for (const p of m.pl) {
    p.cool = Math.max(0, p.cool - dt); p.down = Math.max(0, p.down - dt);
    if (m.owner === p.id) p.hold += dt;
    let act: Act;
    const human = m.humans[p.team] && m.ctrl[p.team] === p.id;
    if (!playing && m.owner !== p.id) act = { mx: 0, my: 0 };
    else if (human) {
      const pad = pads[p.team], prev = m.prev[p.team], l = Math.hypot(pad.mx, pad.my);
      act = { mx: l > 1 ? pad.mx / l : pad.mx, my: l > 1 ? pad.my / l : pad.my };
      if (m.owner === p.id) {
        if (pad.pass && !prev.pass && playing) act.pass = bestPass(m, p, pad.mx || p.fx, pad.my || p.fy);
        if (pad.shoot) m.charge[p.team] = Math.min(1, m.charge[p.team] + dt * 1.3);
        if (!pad.shoot && prev.shoot && playing) { act.shoot = [Math.max(0.25, m.charge[p.team]), pad.my]; }
        if (!pad.shoot) m.charge[p.team] = 0;
      } else { m.charge[p.team] = 0; if (pad.pass && !prev.pass && p.slide <= 0 && p.cool <= 0 && playing) act.slide = true; }
    } else act = playing || m.owner === p.id ? think(m, p) : { mx: 0, my: 0 };
    if (m.phase === 'kickoff' && m.owner === p.id) act = { mx: 0, my: 0 };
    // actions
    if (m.owner === p.id && act.pass) { passTo(m, p, act.pass); if (m.humans[p.team]) m.ctrl[p.team] = act.pass.id; }
    else if (m.owner === p.id && act.shoot) shoot(m, p, act.shoot[0], act.shoot[1]);
    if (act.slide && p.slide <= 0) { p.slide = 0.42; p.cool = 0.9; const l = Math.hypot(act.mx, act.my); if (l > 0.1) { p.fx = act.mx / l; p.fy = act.my / l; } m.events.push('slide'); }
    // movement
    let sp = (p.role === 0 ? GK_SPEED : m.owner === p.id ? BALL_SPEED : SPEED) * (p.team === 1 && !m.humans[1] ? 0.94 + 0.05 * m.diff : 1);
    if (p.down > 0) { p.vx *= 0.85; p.vy *= 0.85; }
    else if (p.slide > 0) { p.slide -= dt; p.vx = p.fx * 230 * (p.slide / 0.42 + 0.3); p.vy = p.fy * 230 * (p.slide / 0.42 + 0.3); }
    else {
      if (p.role === 0 && m.owner < 0 && Math.hypot(m.ball.vx, m.ball.vy) > 200) sp *= 1.35; // a dive
      const ax = act.mx * sp, ay = act.my * sp;
      p.vx += (ax - p.vx) * Math.min(1, dt * 9); p.vy += (ay - p.vy) * Math.min(1, dt * 9);
      const v = Math.hypot(p.vx, p.vy);
      if (v > 20) { p.fx = p.vx / v; p.fy = p.vy / v; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    // keepers stay near their goal; everyone stays on the pitch
    if (p.role === 0) { const ox = ownGoalX(p.team); p.x = ox === 0 ? Math.min(Math.max(p.x, 4), 110) : Math.max(Math.min(p.x, PW - 4), PW - 110); }
    p.x = Math.max(R, Math.min(PW - R, p.x)); p.y = Math.max(R, Math.min(PH - R, p.y));
  }
  // bodies push each other apart
  for (let i = 0; i < m.pl.length; i++) for (let j = i + 1; j < m.pl.length; j++) {
    const a = m.pl[i], c = m.pl[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < R * 2) {
      const push = (R * 2 - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      // a slide that hits a man without the ball knocks him over
      for (const [s, o] of [[a, c], [c, a]] as [Pl, Pl][]) if (s.slide > 0 && o.team !== s.team && o.down <= 0) { o.down = m.owner === o.id ? 0.5 : 0.9; if (m.owner === o.id) { const b = m.ball; m.owner = -1; b.vx = s.fx * 170 + (rnd(m) - 0.5) * 60; b.vy = s.fy * 170 + (rnd(m) - 0.5) * 60; m.last = s.id; m.events.push('tackle'); } else m.events.push('foul'); }
    }
  }
  // winning the ball
  const b = m.ball;
  if (b.z < 14 && (playing || m.phase === 'kickoff')) {
    for (const p of m.pl) {
      if (p.down > 0 || m.owner === p.id) continue;
      const d = Math.hypot(b.x - p.x - p.fx * 6, b.y - p.y - p.fy * 6);
      if (d > (p.role === 0 ? 15 : 12)) { p.contact = 0; continue; }
      if (m.owner < 0) {
        if (p.cool > 0) continue;
        const fast = Math.hypot(b.vx, b.vy);
        // the keeper smothers shots; outfield players trap all but the hardest
        if (fast > 330 && p.role !== 0 && rnd(m) < 0.55) { b.vx = -b.vx * 0.35 + p.vx; b.vy = -b.vy * 0.35 + p.vy; p.cool = 0.2; m.events.push('block'); continue; }
        if (fast > 300 && p.role === 0 && rnd(m) < 0.2 * (1.2 - p.skill)) { b.vx = -b.vx * 0.4; b.vy = (rnd(m) - 0.5) * 200; p.cool = 0.25; m.events.push('save'); continue; }
        if (p.role === 0 && fast > 220) m.events.push('save');
        m.owner = p.id; m.last = p.id; p.hold = 0; m.events.push('trap');
      } else if (m.pl[m.owner].team !== p.team) {
        p.contact += dt;
        if (p.slide > 0 || p.contact > 0.22 + 0.25 * (m.pl[m.owner].skill - p.skill + 0.5)) { const o = m.pl[m.owner]; o.cool = 0.4; m.owner = p.id; m.last = p.id; p.contact = 0; p.hold = 0; m.events.push('tackle'); }
      }
    }
  }
  moveBall(m, dt);
  m.prev = [{ ...pads[0] }, { ...pads[1] }];
}
function nextHalf(m: Match) {
  if (m.half === 1) { m.phase = 'half'; m.phaseT = 0; m.events.push('whistle'); m.owner = -1; }
  else { m.phase = 'over'; m.phaseT = 0; m.events.push('whistle', 'over'); }
}
export const clock = (m: Match) => { const s = Math.max(0, Math.min(m.halfLen * 2, m.t)), shown = Math.floor((s / (m.halfLen * 2)) * 40 * 60); return `${String(Math.floor(shown / 60)).padStart(2, '0')}:${String(shown % 60).padStart(2, '0')}`; };
