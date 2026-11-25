/** Ace Tennis — singles tennis. A 3D ball with topspin and slice, three court surfaces, serves with a
 *  toss, faults and double faults, and full tennis scoring (deuce, advantage, tie-breaks). You play at
 *  the near end; aim with the direction keys as you hit. Lengths in metres: x across, y along the
 *  court (you at y < 0), z up. */
export const HW = 4.115, HL = 11.885, SVC = 6.4, NET = 0.95, G = 9.81;
export type Surface = 'hard' | 'clay' | 'grass';
export const SURF: Record<Surface, { e: number; f: number; name: string }> = { hard: { e: 0.72, f: 0.8, name: 'Hard court' }, clay: { e: 0.8, f: 0.72, name: 'Clay' }, grass: { e: 0.6, f: 0.9, name: 'Grass' } };
export type Spin = 'top' | 'slice' | 'flat' | 'lob';
export interface Pl { end: 0 | 1; x: number; y: number; vx: number; vy: number; swing: number; side: 1 | -1; buffer: number; btn: 'top' | 'slice'; aimX: number; aimY: number; plan: { x: number; y: number } | null; react: number }
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: Spin; bounces: number; last: 0 | 1; live: boolean; serve: boolean; trail: [number, number, number][] }
export interface Pad { mx: number; my: number; top: boolean; slice: boolean }
export interface Game {
  p: [Pl, Pl]; b: Ball; surf: Surface; humans: [boolean, boolean]; diff: number; seed: number; t: number; phase: 'toss' | 'serve' | 'rally' | 'point' | 'over'; phaseT: number;
  server: 0 | 1; second: boolean; pts: [number, number]; games: [number, number]; sets: [number, number]; setsToWin: number; gamesPerSet: number; tiebreak: boolean; tbStart: 0 | 1;
  events: string[]; call: string; prev: [Pad, Pad]; winner: -1 | 0 | 1; history: [number, number][]; rally: number;
}
const SPEED = 6.2;
const SPIN_G: Record<Spin, number> = { top: 1.35, slice: 0.78, flat: 1.0, lob: 1.15 };

function rnd(g: Game) { let t = (g.seed = (g.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const dir = (end: number) => (end === 0 ? 1 : -1); // which way a player hits along y

export function newGame(humans: [boolean, boolean] = [true, false], surf: Surface = 'hard', gamesPerSet = 6, setsToWin = 1, diff = 1, seed = 1): Game {
  const mk = (end: 0 | 1): Pl => ({ end, x: 0, y: -dir(end) * (HL + 0.8), vx: 0, vy: 0, swing: 0, side: 1, buffer: 0, btn: 'top', aimX: 0, aimY: 0, plan: null, react: 0 });
  const g: Game = {
    p: [mk(0), mk(1)], b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 'flat', bounces: 0, last: 0, live: false, serve: false, trail: [] }, surf, humans, diff, seed: (Math.imul(seed, 2654435761) | 1) >>> 0, t: 0, phase: 'toss', phaseT: 0,
    server: 0, second: false, pts: [0, 0], games: [0, 0], sets: [0, 0], setsToWin, gamesPerSet, tiebreak: false, tbStart: 0, events: [], call: '', prev: [blank(), blank()], winner: -1, history: [], rally: 0,
  };
  setupServe(g);
  return g;
}
const blank = (): Pad => ({ mx: 0, my: 0, top: false, slice: false });

/** whose turn to serve, and from which side of the centre mark */
function deuceSide(g: Game) { const n = g.tiebreak ? g.pts[0] + g.pts[1] : g.pts[0] + g.pts[1]; return n % 2 === 0; }
function setupServe(g: Game) {
  if (g.tiebreak) { const n = g.pts[0] + g.pts[1]; g.server = (n === 0 ? g.tbStart : (Math.floor((n - 1) / 2) % 2 === 0 ? 1 - g.tbStart : g.tbStart)) as 0 | 1; }
  const sv = g.p[g.server], rc = g.p[1 - g.server], right = deuceSide(g) ? 1 : -1;
  // the server stands just behind the baseline on the deuce (right) or advantage (left) side
  sv.x = right * 0.6 * dir(sv.end); sv.y = -dir(sv.end) * (HL + 0.3);
  rc.x = right * 2.2 * dir(rc.end); rc.y = -dir(rc.end) * (HL + 0.6);
  sv.vx = sv.vy = rc.vx = rc.vy = 0; sv.plan = rc.plan = null;
  Object.assign(g.b, { x: sv.x + 0.3 * dir(sv.end), y: sv.y + 0.2 * dir(sv.end), z: 1.0, vx: 0, vy: 0, vz: 0, live: false, serve: true, bounces: 0, last: g.server, trail: [] });
  g.phase = 'toss'; g.phaseT = 0; g.rally = 0;
}

// ------------------------------------------------------------------ shots
/** launch the ball from where it is to land at (tx, ty) with this spin, clearing the net */
function launch(g: Game, from: 0 | 1, tx: number, ty: number, spin: Spin, speed: number) {
  const b = g.b, ge = G * SPIN_G[spin];
  const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
  let tau = d / speed;
  for (let k = 0; k < 40; k++) {
    const vz = (0 - b.z + 0.5 * ge * tau * tau) / tau, tn = Math.abs(b.y / (dy / tau)), zn = b.z + vz * tn - 0.5 * ge * tn * tn;
    if (Math.sign(b.y) === Math.sign(ty) || zn > NET + 0.12) { b.vx = dx / tau; b.vy = dy / tau; b.vz = vz; break; }
    tau *= 1.05;
  }
  b.spin = spin; b.bounces = 0; b.last = from; b.live = true; b.trail = [];
}
function strike(g: Game, p: Pl, kind: 'top' | 'slice', aimX: number, aimY: number) {
  const b = g.b, me = p.end, d = dir(me);
  // the ideal contact is a little in front and to the side, about waist high
  const ideal = Math.hypot(b.x - (p.x + p.side * 0.75), (b.y - p.y) * d - 0.35) + Math.abs(b.z - 0.95) * 0.6;
  const q = Math.max(0, 1 - ideal / 1.6), human = g.humans[me];
  const err = (1 - q) * (human ? 1.6 : 1.3) + (human ? 0.15 : 0.78 - 0.18 * g.diff) + Math.min(0.6, g.rally * 0.03);
  let spin: Spin = kind, speed: number, depth: number;
  // pushing towards the net plays short (a drop or an angle), pushing back plays deep (a lob or a flat drive)
  if (kind === 'slice' && aimY < -0.3) { spin = 'lob'; speed = 11; depth = HL - 1.2; }
  else if (kind === 'slice' && aimY > 0.3) { spin = 'slice'; speed = 12; depth = 3.2; }
  else if (kind === 'slice') { speed = 19; depth = HL - 2.2; }
  else if (aimY > 0.3) { speed = 22; depth = HL - 5.2; }
  else if (aimY < -0.3) { spin = 'flat'; speed = 30; depth = HL - 1.3; }
  else { speed = 25; depth = HL - 1.9; }
  const tx = Math.max(-HW - 1, Math.min(HW + 1, aimX * (HW - 0.6) + (rnd(g) - 0.5) * err * 2.2));
  const ty = d * Math.min(HL + 2, depth + (rnd(g) - 0.45) * err * 2.4);
  launch(g, me, tx, ty, spin, speed * (0.9 + 0.1 * q));
  p.swing = 0.32; p.buffer = 0; g.rally++; b.serve = false;
  g.events.push(spin === 'lob' || spin === 'slice' ? 'slice' : 'hit');
  for (const q2 of g.p) q2.plan = null;
}
function serve(g: Game, p: Pl, aimX: number, kind: 'top' | 'slice') {
  const b = g.b, d = dir(p.end), right = deuceSide(g) ? 1 : -1;
  // the toss: best struck near the top
  const q = Math.max(0, 1 - Math.abs(b.z - 2.55) / 1.0), human = g.humans[p.end];
  const first = !g.second, power = first && kind === 'top';
  const err = (1 - q) * 1.2 + (human ? 0.1 : 0.4 - 0.12 * g.diff) + (power ? 0.25 : 0);
  // aim inside the diagonal service box: wide, body or down the T
  const boxX = -right * d, wide = Math.abs(aimX) > 0.3 ? (Math.sign(aimX) === boxX ? 3.4 : 0.6) : 2.0, tx = boxX * wide + (rnd(g) - 0.5) * err * 1.4;
  const ty = d * (SVC - (first ? 0.7 : 1.5) + (rnd(g) - 0.35) * err * (first ? 2.2 : 1.2));
  b.z = Math.max(b.z, 2.4);
  launch(g, p.end, tx, ty, power ? 'flat' : 'slice', power ? 46 : 32);
  b.serve = true; p.swing = 0.32; g.phase = 'serve'; g.phaseT = 0; g.events.push('serve');
}

// ------------------------------------------------------------------ the computer
function predict(g: Game, end: 0 | 1) {
  // follow the ball; the best place to meet it is around waist height after the bounce on my side
  let { x, y, z, vx, vy, vz } = g.b; const ge = G * SPIN_G[g.b.spin], s = SURF[g.surf];
  let bounced = g.b.bounces > 0 && Math.sign(y) === -dir(end), best: { x: number; y: number; t: number } | null = null;
  for (let t = 0; t < 3; t += 1 / 60) {
    vz -= ge / 60; x += vx / 60; y += vy / 60; z += vz / 60;
    if (z < 0) { z = 0; vz = -vz * s.e; vx *= s.f; vy *= s.f; if (Math.sign(y) === -dir(end)) { if (bounced) break; bounced = true; } }
    if (bounced && Math.sign(y) === -dir(end) && z > 0.5 && z < 1.5 && vz < 1.5) { best = { x, y, t }; if (vz < 0) break; }
  }
  return best;
}
function think(g: Game, p: Pl): Pad {
  const b = g.b, pad = blank(), d = dir(p.end);
  if (g.phase === 'toss') { if (g.server === p.end) { if (g.phaseT > 0.8 && !b.live && b.vz === 0) pad.top = true; if (b.vz !== 0 && b.vz < 1 && b.z > 2.3) { pad.top = !g.second || rnd(g) < 0.3; pad.slice = !pad.top; pad.mx = (rnd(g) - 0.5) * 2; } } return pad; }
  const coming = b.live && b.last !== p.end;
  let tx = 0, ty = -d * (HL + 0.4);
  if (coming) {
    if (!p.plan) { p.react = 0.2 + 0.1 * (2 - g.diff) + rnd(g) * 0.12; const pr = predict(g, p.end); p.plan = pr ? { x: pr.x - p.side * 0.75, y: pr.y - d * 0.35 } : { x: b.x, y: -d * (HL - 1) }; }
    if (g.phaseT > p.react) { tx = p.plan.x; ty = p.plan.y; }
    else { tx = p.x; ty = p.y; }
    p.side = b.x > p.x ? 1 : -1;
    const near = Math.hypot(b.x - (p.x + p.side * 0.75), b.y - p.y) < 1.25 && b.z < 2.2 && (b.bounces > 0 || Math.abs(p.y) < 4);
    if (near) { pad.top = rnd(g) < 0.8; pad.slice = !pad.top; const opp = g.p[1 - p.end]; pad.mx = (opp.x > 0 ? -1 : 1) * d * (0.5 + rnd(g) * 0.5) * (rnd(g) < 0.2 ? -1 : 1); pad.my = (rnd(g) < 0.12 ? 1 : rnd(g) < 0.1 ? -1 : 0) * -d; }
  } else { p.plan = null; tx = -b.x * 0.15; }
  const dx = tx - p.x, dy = ty - p.y, l = Math.hypot(dx, dy);
  if (l > 0.12) { pad.mx = pad.top || pad.slice ? pad.mx : dx / Math.max(l, 0.6); pad.my = pad.top || pad.slice ? pad.my : dy / Math.max(l, 0.6); }
  return pad;
}

// ------------------------------------------------------------------ scoring
const POINT_NAMES = ['0', '15', '30', '40'];
export function scoreText(g: Game) {
  const [a, b] = g.pts;
  if (g.tiebreak) return `${a} – ${b}`;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : a > b ? (g.humans[1] ? 'Adv. left' : 'Advantage you') : g.humans[1] ? 'Adv. right' : 'Advantage computer';
  return `${POINT_NAMES[Math.min(3, a)]} – ${POINT_NAMES[Math.min(3, b)]}`;
}
function winPoint(g: Game, w: 0 | 1, call: string) {
  g.call = call; g.phase = 'point'; g.phaseT = 0; g.b.live = false; g.events.push('point'); g.second = false;
  g.pts[w]++;
  const [a, b] = g.pts;
  const gameWon = g.tiebreak ? (Math.max(a, b) >= 7 && Math.abs(a - b) >= 2) : (Math.max(a, b) >= 4 && Math.abs(a - b) >= 2);
  if (!gameWon) return;
  g.games[w]++; g.pts = [0, 0]; g.events.push('game'); g.second = false;
  const [x, y] = g.games, n = g.gamesPerSet;
  const setWon = g.tiebreak || (Math.max(x, y) >= n && Math.abs(x - y) >= 2);
  if (g.tiebreak) { g.tiebreak = false; g.server = (1 - g.tbStart) as 0 | 1; }
  else g.server = (1 - g.server) as 0 | 1;
  if (setWon) {
    g.sets[w]++; g.history.push([x, y]); g.games = [0, 0]; g.events.push('set');
    if (g.sets[w] >= g.setsToWin) { g.phase = 'over'; g.winner = w; g.events.push('over'); }
  } else if (x === n && y === n) { g.tiebreak = true; g.tbStart = g.server; }
}

// ------------------------------------------------------------------ the step
export function step(g: Game, dt: number, pads: [Pad, Pad]) {
  g.t += dt; g.phaseT += dt;
  if (g.phase === 'over') return;
  if (g.phase === 'point') { if (g.phaseT > 1.7) setupServe(g); return; }
  const b = g.b, S = SURF[g.surf];
  for (const i of [0, 1] as const) {
    const p = g.p[i], pad = g.humans[i] ? pads[i] : think(g, p), prev = g.prev[i], d = dir(p.end);
    p.swing = Math.max(0, p.swing - dt); p.buffer = Math.max(0, p.buffer - dt);
    const serving = g.server === i && (g.phase === 'toss');
    // movement (the human pushes up the screen to go towards the net)
    let mx = pad.mx, my = pad.my;
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    if (serving) { mx = 0; my = 0; }
    const sp = SPEED * (g.humans[i] ? 1 : 0.9 + 0.06 * g.diff);
    p.vx += (mx * sp - p.vx) * Math.min(1, dt * 10); p.vy += (my * sp - p.vy) * Math.min(1, dt * 10);
    p.x = Math.max(-HW - 3, Math.min(HW + 3, p.x + p.vx * dt));
    p.y += p.vy * dt;
    p.y = d > 0 ? Math.max(-HL - 4, Math.min(-0.8, p.y)) : Math.min(HL + 4, Math.max(0.8, p.y));
    if (Math.abs(b.x - p.x) > 0.3 && b.last !== i) p.side = b.x > p.x ? 1 : -1;
    const pressed: 'top' | 'slice' | null = pad.top && !prev.top ? 'top' : pad.slice && !prev.slice ? 'slice' : null;
    if (pressed) { p.buffer = 0.16; p.btn = pressed; p.aimX = pad.mx; p.aimY = pad.my; if (!serving) p.swing = 0.32; }
    g.prev[i] = { ...pad };
    if (serving) {
      if (pressed && b.vz === 0 && b.z <= 1.01) { b.vz = 5.6; g.events.push('toss'); p.buffer = 0; }
      else if (p.buffer > 0 && b.vz !== 0 && b.z > 1.6) { serve(g, p, p.aimX * (g.humans[i] ? 1 : d), p.btn); }
      continue;
    }
    // hitting a ball coming my way (not before it bounces when it is a serve)
    if (p.buffer > 0 && b.live && b.last !== i && !(b.serve && b.bounces === 0)) {
      const dx = b.x - (p.x + p.side * 0.75), dy = b.y - p.y;
      if (Math.hypot(dx, dy) < 1.5 && b.z < 2.4 && b.z > 0.05) strike(g, p, p.btn, g.humans[i] ? p.aimX : p.aimX * d, g.humans[i] ? -p.aimY : p.aimY * -d);
    }
  }
  if (g.phase === 'toss') {
    const sv = g.p[g.server];
    if (b.vz !== 0) { b.vz -= G * dt; b.z += b.vz * dt; if (b.z <= 1.0) { b.z = 1.0; b.vz = 0; } }
    b.x = sv.x + 0.3 * dir(sv.end); b.y = sv.y + 0.2 * dir(sv.end);
    return;
  }
  if (!b.live) return;
  // the ball in flight
  const ge = G * SPIN_G[b.spin], sub = 4;
  for (let k = 0; k < sub; k++) {
    const h = dt / sub, py = b.y;
    b.vz -= ge * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    // the net
    if (Math.sign(py) !== Math.sign(b.y) && b.z < NET) { b.y = py; b.vy = -b.vy * 0.15; b.vx *= 0.3; b.vz = Math.min(b.vz, 0) * 0.3; g.events.push('net'); }
    if (b.z <= 0) {
      b.z = 0;
      const sideOf: 0 | 1 = b.y < 0 ? 0 : 1, hitter = b.last, inCourt = Math.abs(b.x) <= HW + 0.03 && Math.abs(b.y) <= HL + 0.03;
      if (b.bounces === 0) {
        if (sideOf === hitter) { winPoint(g, (1 - hitter) as 0 | 1, 'NET'); return; }
        const inBox = b.serve ? Math.abs(b.y) <= SVC + 0.03 && Math.sign(b.x) === (deuceSide(g) ? -1 : 1) * dir(g.server) && Math.abs(b.x) <= HW + 0.03 : inCourt;
        if (!inBox) {
          if (b.serve && !g.second) { g.second = true; g.call = 'FAULT'; g.events.push('fault'); g.phase = 'point'; g.phaseT = 0.6; b.live = false; return; }
          winPoint(g, (1 - hitter) as 0 | 1, b.serve ? 'DOUBLE FAULT' : 'OUT'); return;
        }
        g.events.push('bounce');
      } else { winPoint(g, hitter, b.serve ? 'ACE!' : g.rally > 6 ? 'WINNER!' : 'POINT'); return; }
      b.bounces++;
      b.vz = -b.vz * S.e; b.vx *= S.f; b.vy *= S.f;
      if (b.spin === 'top') { b.vx *= 1.06; b.vy *= 1.06; } else if (b.spin === 'slice') { b.vx *= 0.86; b.vy *= 0.86; b.vz *= 0.85; }
      if (b.serve) g.phase = 'rally';
    }
    if (Math.abs(b.y) > HL + 9 || Math.abs(b.x) > HW + 8) { winPoint(g, b.bounces ? b.last : ((1 - b.last) as 0 | 1), b.bounces ? 'WINNER!' : 'OUT'); return; }
  }
  if (b.serve && b.bounces > 0 && b.last !== g.server) b.serve = false;
  if (g.phase === 'serve' && b.last !== g.server) { g.phase = 'rally'; b.serve = false; g.second = false; }
  b.trail.push([b.x, b.y, b.z]); if (b.trail.length > 10) b.trail.shift();
}
