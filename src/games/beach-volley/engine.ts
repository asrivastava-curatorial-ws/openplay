/** Beach Volley — two-a-side beach volleyball from the side. Each team gets three touches: dig or
 *  pass to your partner, set the ball up by the net, then jump and spike it — or block the other
 *  side's spike at the net. You play whichever of your pair should touch the ball next; the computer
 *  moves your partner and the other team. Rally scoring. Lengths in metres. */
export const HALF = 8, NET = 2.3, BALL_R = 0.11, G = 9.81;
export interface Pl { id: number; team: 0 | 1; x: number; y: number; vx: number; vy: number; act: number; kind: '' | 'pass' | 'set' | 'spike' | 'block' | 'serve'; jumpHeld: boolean; buffer: number; ai: { tx: number; jump: number; hit: boolean } }
export interface Ball { x: number; y: number; vx: number; vy: number; spin: number; last: number; touches: number; team: -1 | 0 | 1; live: boolean; net: boolean }
export interface Pad { left: boolean; right: boolean; jump: boolean; hit: boolean }
export interface Game {
  pl: Pl[]; ball: Ball; score: [number, number]; sets: [number, number]; target: number; bestOf: number; server: number; phase: 'serve' | 'rally' | 'point' | 'over'; phaseT: number;
  humans: [boolean, boolean]; ctrl: [number, number]; next: [number, number]; diff: number; t: number; events: string[]; call: string; seed: number; prev: [Pad, Pad]; winner: -1 | 0 | 1; charge: number; serveTurn: [number, number];
}
const SPEED = 5.2, JUMP = 4.6, DRAG = 0.012;

function rnd(g: Game) { let t = (g.seed = (g.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const side = (team: number) => (team === 0 ? -1 : 1);
const partner = (g: Game, p: Pl) => g.pl.find((q) => q.team === p.team && q !== p)!;

export function newGame(humans: [boolean, boolean] = [true, false], target = 15, bestOf = 1, diff = 1, seed = 1): Game {
  const pl: Pl[] = [0, 1, 2, 3].map((id) => ({ id, team: (id < 2 ? 0 : 1) as 0 | 1, x: 0, y: 0, vx: 0, vy: 0, act: 0, kind: '', jumpHeld: false, buffer: 0, ai: { tx: 0, jump: 0, hit: false } }));
  const g: Game = { pl, ball: { x: 0, y: 1, vx: 0, vy: 0, spin: 0, last: -1, touches: 0, team: -1, live: false, net: false }, score: [0, 0], sets: [0, 0], target, bestOf, server: 0, phase: 'serve', phaseT: 0, humans, ctrl: [0, 2], next: [0, 2], diff, t: 0, events: [], call: '', seed: (Math.imul(seed, 2654435761) | 1) >>> 0, prev: [blank(), blank()], winner: -1, charge: 0, serveTurn: [0, 2] };
  setServe(g);
  return g;
}
const blank = (): Pad => ({ left: false, right: false, jump: false, hit: false });

function setServe(g: Game) {
  const sv = g.pl[g.server], sd = side(sv.team);
  for (const p of g.pl) { const s = side(p.team), front = p.id % 2 === 0; p.x = s * (front ? 2.2 : 5.4); p.y = p.vx = p.vy = 0; p.act = 0; p.kind = ''; }
  sv.x = sd * (HALF + 0.6);
  const mate = partner(g, sv); mate.x = sd * 2.0;
  Object.assign(g.ball, { x: sv.x - sd * 0.3, y: 1.1, vx: 0, vy: 0, last: sv.id, touches: 0, team: sv.team, live: false, net: false });
  g.phase = 'serve'; g.phaseT = 0; g.charge = 0;
  for (const t of [0, 1] as const) { g.next[t] = t === sv.team ? sv.id : g.pl.filter((p) => p.team === t)[0].id; g.ctrl[t] = g.next[t]; }
}

/** a throw from (x, y) that reaches (tx, ty) after `time` seconds (drag is small enough to ignore here, then corrected) */
function lob(x: number, y: number, tx: number, ty: number, time: number): [number, number] {
  const vx = (tx - x) / time, vy = (ty - y + 0.5 * G * time * time) / time;
  return [vx * (1 + DRAG * Math.abs(vx) * time * 0.5), vy];
}
/** where the ball will be when it next comes down to height h (on any side) */
export function landing(b: { x: number; y: number; vx: number; vy: number }, h = 0, max = 4): { x: number; t: number } {
  let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
  for (let t = 0; t < max; t += 1 / 120) {
    const v = Math.hypot(vx, vy); vx -= DRAG * v * vx / 120; vy -= (G + DRAG * v * vy) / 120; x += vx / 120; y += vy / 120;
    if (vy < 0 && y <= h) return { x, t };
  }
  return { x, t: max };
}

function play(g: Game, p: Pl, kind: Pl['kind'], aim = 0) {
  const b = g.ball, s = side(p.team), mate = partner(g, p);
  let v: [number, number];
  const err = () => (rnd(g) - 0.5) * (g.humans[p.team] && g.ctrl[p.team] === p.id ? 0.6 : 1.1 - 0.3 * g.diff);
  if (kind === 'serve') {
    const pow = g.charge, depth = 3.5 + pow * 4.8 + err() * 0.8;
    v = lob(b.x, b.y, -s * depth, 0, 1.15 + (1 - pow) * 0.5);
  } else if (kind === 'spike') {
    const depth = aim > 0 ? 7.2 : aim < 0 ? 3.0 : 5.2;
    const tx = -s * (depth + err()), d = Math.abs(tx - b.x), sp = 17 + 3 * g.diff * (g.humans[p.team] ? 0 : 1);
    v = lob(b.x, b.y, tx, 0, d / sp);
  } else if (kind === 'block') {
    v = rnd(g) < 0.55 ? [-s * 5.5, -4.5] : [-s * (2 + rnd(g) * 3), 2.5 + rnd(g) * 2];
  } else if (b.touches >= 2 && b.team === p.team) {
    // the third touch has to go over: a deep, safe ball
    v = lob(b.x, b.y, -s * (5.5 + err()), 0, 1.5);
  } else if (b.team === p.team && b.touches === 1) {
    // the set: up high by the net for the partner to hit
    v = lob(b.x, b.y, s * 1.1 + err() * 0.4, 3.2, 1.0);
  } else {
    // the pass: up to the partner near the net
    v = lob(b.x, b.y, s * Math.min(2.4, Math.abs(mate.x) + 0.2) + err() * 0.5, 2.8, 1.15);
  }
  b.vx = v[0]; b.vy = v[1]; b.spin = (rnd(g) - 0.5) * 20;
  const sameTeam = b.team === p.team && b.live;
  if (kind === 'block') { b.touches = 0; b.team = p.team; b.last = p.id; }
  else if (kind === 'serve') { b.touches = 0; b.team = p.team; b.last = p.id; b.live = true; }
  else {
    if (sameTeam && b.last === p.id && b.touches > 0 && g.pl[b.last].kind !== 'block') { fault(g, p.team, 'DOUBLE HIT'); return; }
    b.touches = sameTeam ? b.touches + 1 : 1; b.team = p.team; b.last = p.id;
    if (b.touches > 3) { fault(g, p.team, 'FOUR HITS'); return; }
  }
  p.kind = kind; p.act = 0.3; p.buffer = 0; b.net = false;
  g.events.push(kind === 'spike' ? 'spike' : kind === 'block' ? 'block' : kind === 'serve' ? 'serve' : 'bump');
  // who goes next for each side
  if (kind === 'serve' || kind === 'spike' || kind === 'block' || b.touches >= 3) {
    const other = (1 - p.team) as 0 | 1, land = landing(b, 1.0);
    const mates = g.pl.filter((q) => q.team === other);
    g.next[other] = mates.sort((a, c) => Math.abs(a.x - land.x) - Math.abs(c.x - land.x))[0].id;
    g.next[p.team] = -1;
  } else g.next[p.team] = b.touches === 1 ? mate.id : b.touches === 2 ? mate.id : -1;
  for (const t of [0, 1] as const) if (g.next[t] >= 0) g.ctrl[t] = g.next[t];
}
function fault(g: Game, team: number, call: string) { point(g, (1 - team) as 0 | 1, call); }
function point(g: Game, to: 0 | 1, call: string) {
  g.score[to]++; g.call = call; g.phase = 'point'; g.phaseT = 0; g.ball.live = false; g.events.push('point');
  const [a, b] = g.score, tg = g.sets[0] + g.sets[1] === 2 ? 15 : g.target;
  if ((a >= tg || b >= tg) && Math.abs(a - b) >= 2) {
    const w = a > b ? 0 : 1; g.sets[w]++; g.events.push('set');
    if (g.sets[w] > g.bestOf / 2) { g.phase = 'over'; g.winner = w as 0 | 1; g.events.push('over'); }
    else g.call = `SET — ${g.sets[0]}–${g.sets[1]}`;
  }
  // the side that wins the rally serves; a side-out passes the serve to the other partner next time
  const cur = g.pl[g.server].team;
  if (cur !== to) { const mates = g.pl.filter((p) => p.team === to).map((p) => p.id); g.serveTurn[to] = mates[(mates.indexOf(g.serveTurn[to]) + 1) % 2]; g.server = g.serveTurn[to]; }
}

// ------------------------------------------------------------------ the computer's players
function think(g: Game, p: Pl): Pad {
  const b = g.ball, s = side(p.team), pad = blank(), mate = partner(g, p);
  if (g.phase === 'serve') { if (g.server === p.id && g.phaseT > 1.1) { g.charge = 0.55 + rnd(g) * 0.35; pad.hit = true; } return pad; }
  let tx = p.x;
  const onMySide = Math.sign(b.x) === s, mine = g.next[p.team] === p.id;
  const lastKind = b.last >= 0 ? g.pl[b.last].kind : '';
  if (b.live && mine && !(lastKind === 'spike' && g.pl[b.last].team !== p.team && g.pl[b.last].act > 0.12 + 0.04 * (2 - g.diff))) {
    const touches = b.team === p.team ? b.touches : 0;
    if (touches === 2) {
      // the attack: wait under the set and jump into it
      const land = landing(b, 2.9), stand = land.x + s * 0.55;
      tx = stand;
      if (land.t < 0.42 + 0.03 * (2 - g.diff) && Math.abs(p.x - stand) < 0.9 && p.y === 0) pad.jump = true;
      if (p.y > 0.3 && Math.hypot(b.x - p.x + s * 0.25, b.y - (p.y + 2.35)) < 0.75) { pad.hit = true; p.ai.tx = rnd(g) < 0.5 ? 1 : rnd(g) < 0.5 ? -1 : 0; }
    } else {
      const land = landing(b, touches === 1 ? 2.1 : 1.0);
      tx = land.x + s * 0.25;
      if (touches === 1 && Math.hypot(b.x - p.x, b.y - (p.y + 2.1)) < 0.6) pad.hit = true;
    }
  } else if (b.live) {
    // the other player: block or get in position
    const theyAttack = b.team !== p.team && b.team >= 0 && b.touches === 2 && Math.abs(b.x) < 3 && !onMySide;
    const front = Math.abs(p.x) < Math.abs(mate.x);
    if (theyAttack && front) { tx = s * 0.6; const land = landing(b, 2.6); if (land.t < 0.5 && p.y === 0 && p.ai.jump !== g.t && rnd(g) < 0.012 + 0.006 * g.diff) pad.jump = true; }
    else if (b.team === p.team && b.touches === 1) tx = s * 2.6; // the hitter backs off for the approach
    else tx = s * (front ? 2.0 : 5.0);
  }
  if (tx < p.x - 0.1) pad.left = true; else if (tx > p.x + 0.1) pad.right = true;
  return pad;
}

// ------------------------------------------------------------------ the step
export function step(g: Game, dt: number, pads: [Pad, Pad]) {
  g.t += dt; g.phaseT += dt;
  if (g.phase === 'over') return;
  if (g.phase === 'point' && g.phaseT > 1.8) { if (g.call.startsWith('SET')) g.score = [0, 0]; setServe(g); }
  const b = g.ball;
  for (const p of g.pl) {
    const human = g.humans[p.team] && g.ctrl[p.team] === p.id, pad = human ? pads[p.team] : think(g, p), prev = human ? g.prev[p.team] : blank(), s = side(p.team);
    p.act = Math.max(0, p.act - dt); p.buffer = Math.max(0, p.buffer - dt);
    const serving = g.phase === 'serve' && g.server === p.id;
    const want = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    p.vx += (want * SPEED * (human ? 1 : 0.9 + 0.05 * g.diff) - p.vx) * Math.min(1, dt * (p.y > 0 ? 3 : 12));
    if (serving) p.vx = 0;
    p.x += p.vx * dt;
    const lo = s < 0 ? -(HALF + 1.2) : 0.32, hi = s < 0 ? -0.32 : HALF + 1.2;
    p.x = Math.max(lo, Math.min(hi, p.x));
    if (pad.jump && !p.jumpHeld && p.y === 0 && !serving) { p.vy = JUMP; g.events.push('jump'); }
    p.jumpHeld = pad.jump;
    if (p.y > 0 || p.vy > 0) { p.vy -= G * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0) { p.vy = 0; g.events.push('land'); } }
    if (serving) {
      if (human) { if (pad.hit) g.charge = Math.min(1, g.charge + dt * 1.1); if (!pad.hit && prev.hit) { b.vy = 0; play(g, p, 'serve'); g.phase = 'rally'; g.phaseT = 0; } }
      else if (pad.hit) { play(g, p, 'serve'); g.phase = 'rally'; g.phaseT = 0; }
      b.x = p.x - s * 0.3; b.y = 1.1 + Math.abs(Math.sin(g.t * 4)) * 0.25 * (1 - g.charge);
      if (human) g.prev[p.team] = { ...pad };
      continue;
    }
    if (pad.hit && !prev.hit) p.buffer = 0.15;
    // contacts
    if (b.live && g.phase === 'rally' && p.act <= 0) {
      const head = p.y + 1.85, arms = p.y + 0.85, reachUp = p.y + 2.35, canTouch = !(b.team === p.team && b.touches >= 3);
      const nearNet = Math.abs(p.x) < 1.6, airborne = p.y > 0.25;
      // a block: hands up above the net catch a ball crossing towards you
      if (airborne && nearNet && Math.sign(b.vx) === s && Math.abs(b.x - p.x) < 0.45 && b.y > NET && Math.abs(b.y - reachUp) < 0.35 && b.team !== p.team && rnd(g) < (human ? 0.8 : 0.45 + 0.1 * g.diff)) { play(g, p, 'block'); continue; }
      if (canTouch && p.buffer > 0) {
        const dHigh = Math.hypot(b.x - p.x + s * 0.2, b.y - reachUp), dSet = Math.hypot(b.x - p.x, b.y - (head + 0.3)), dLow = Math.hypot(b.x - p.x, b.y - arms);
        if (airborne && dHigh < 0.85 && (b.team === p.team || b.touches === 0) && Math.sign(b.x) === s) { const aim = (pad.right ? 1 : 0) - (pad.left ? 1 : 0); play(g, p, 'spike', aim * -s); continue; }
        if (dSet < 0.75 || dLow < 0.75) { play(g, p, dSet < dLow ? 'set' : 'pass'); continue; }
      }
      // a dig happens by itself when the ball drops onto your forearms
      if (canTouch && b.vy < 0 && Math.sign(b.x) === s && Math.hypot(b.x - p.x, b.y - arms) < 0.5 && !(b.team === p.team && b.last === p.id)) {
        const fast = Math.hypot(b.vx, b.vy) > 11;
        if (fast && rnd(g) > (human ? 0.7 : 0.3 + 0.12 * g.diff)) { b.vx = -b.vx * 0.25 + (rnd(g) - 0.5) * 5; b.vy = 2 + rnd(g) * 3; b.team = p.team; b.touches = Math.min(3, b.touches + 1); b.last = p.id; p.act = 0.3; g.events.push('shank'); continue; }
        play(g, p, 'pass'); continue;
      }
    }
    if (human) g.prev[p.team] = { ...pad };
  }
  if (g.phase !== 'rally' || !b.live) return;
  // the ball
  const sub = 3;
  for (let k = 0; k < sub; k++) {
    const h = dt / sub, v = Math.hypot(b.vx, b.vy), px = b.x;
    b.vx -= DRAG * v * b.vx * h; b.vy -= (G + DRAG * v * b.vy) * h;
    b.x += b.vx * h; b.y += b.vy * h;
    // the net: the tape and the mesh push the ball back
    if (Math.sign(px) !== Math.sign(b.x) && b.y < NET + BALL_R) { b.x = px; b.vx = -b.vx * 0.3; b.vy *= 0.6; if (!b.net) g.events.push('net'); b.net = true; }
    // bodies: anything not played bounces off heads and shoulders
    for (const p of g.pl) {
      const cx = p.x, cy = p.y + 1.7, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d < 0.3 && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; b.x = cx + nx * 0.3; b.y = cy + ny * 0.3; if (b.team === p.team && b.last !== p.id) b.touches++; else if (b.team !== p.team) { b.team = p.team; b.touches = 1; } b.last = p.id; g.events.push('bump'); } }
    }
    if (b.y <= BALL_R) {
      const out = Math.abs(b.x) > HALF + 0.05, landSide = b.x < 0 ? 0 : 1;
      const lastTeam = b.last >= 0 ? g.pl[b.last].team : -1;
      if (out) point(g, (lastTeam === 0 ? 1 : 0) as 0 | 1, 'OUT');
      else point(g, (1 - landSide) as 0 | 1, 'IN');
      g.events.push('sand');
      return;
    }
  }
  b.spin *= 1 - dt * 0.3;
}
