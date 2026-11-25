/** Shuttle Smash — singles badminton seen from the side. The shuttle flies with real drag (it slows
 *  hard and drops steeply), shots are chosen by where you meet it — overhead, chest-high or low —
 *  and which button you press: power (smash, clear, drive, lift) or touch (drop, block, net shot).
 *  Rally-point scoring. All lengths in metres. */
export const HALF = 6.7, NET = 1.55, SHORT = 1.98, G = 9.81, K = G / (6.8 * 6.8);
export type Shot = 'smash' | 'clear' | 'drop' | 'drive' | 'lift' | 'net' | 'serveHigh' | 'serveShort' | 'block';
export interface Player { side: -1 | 1; x: number; y: number; vx: number; vy: number; swing: number; kind: 'over' | 'mid' | 'under'; cool: number; jumpHeld: boolean; buffer: number; bufferBtn: 'power' | 'touch'; plan: { x: number; t: number; jump: boolean; at: number } | null; serving: boolean; react: number }
export interface Shuttle { x: number; y: number; vx: number; vy: number; last: -1 | 1; live: boolean; hitAt: number; trail: [number, number][]; net: boolean }
export interface Pad { left: boolean; right: boolean; jump: boolean; power: boolean; touch: boolean }
export interface Game {
  p: [Player, Player]; s: Shuttle; score: [number, number]; games: [number, number]; target: number; bestOf: number; server: 0 | 1; phase: 'serve' | 'rally' | 'point' | 'over'; phaseT: number;
  humans: [boolean, boolean]; diff: number; t: number; events: string[]; call: string; seed: number; prev: [Pad, Pad]; winner: -1 | 0 | 1; rally: number; lastShot: Shot | '';
}
const SPEED = 5.4, JUMP = 3.7, REACH: Record<Player['kind'], [number, number, number]> = { over: [0.32, 2.05, 0.95], mid: [0.62, 1.3, 0.75], under: [0.55, 0.62, 0.78] };

function rnd(g: Game) { let t = (g.seed = (g.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const toward = (p: Player) => -p.side; // the net is towards x = 0

export function newGame(humans: [boolean, boolean] = [true, false], target = 21, bestOf = 3, diff = 1, seed = 1): Game {
  const mk = (side: -1 | 1): Player => ({ side, x: side * 3.4, y: 0, vx: 0, vy: 0, swing: 0, kind: 'mid', cool: 0, jumpHeld: false, buffer: 0, bufferBtn: 'power', plan: null, serving: false, react: 0 });
  const g: Game = { p: [mk(-1), mk(1)], s: { x: 0, y: 0, vx: 0, vy: 0, last: -1, live: false, hitAt: 0, trail: [], net: false }, score: [0, 0], games: [0, 0], target, bestOf, server: 0, phase: 'serve', phaseT: 0, humans, diff, t: 0, events: [], call: '', seed: (Math.imul(seed, 2654435761) | 1) >>> 0, prev: [blank(), blank()], winner: -1, rally: 0, lastShot: '' };
  setServe(g);
  return g;
}
const blank = (): Pad => ({ left: false, right: false, jump: false, power: false, touch: false });

function setServe(g: Game) {
  const sv = g.p[g.server], rc = g.p[1 - g.server];
  sv.x = sv.side * 2.6; rc.x = rc.side * 3.0; sv.y = rc.y = 0; sv.vx = rc.vx = sv.vy = rc.vy = 0; sv.serving = true; rc.serving = false; sv.plan = rc.plan = null;
  Object.assign(g.s, { x: sv.x + toward(sv) * 0.45, y: 0.95, vx: 0, vy: 0, live: false, last: sv.side, trail: [], net: false });
  g.phase = 'serve'; g.phaseT = 0; g.rally = 0;
}

/** fly the shuttle forward (for aiming and for the computer's footwork) */
export function fly(x: number, y: number, vx: number, vy: number, until: (x: number, y: number, t: number) => boolean, dt = 1 / 120, max = 4) {
  for (let t = 0; t < max; t += dt) {
    const v = Math.hypot(vx, vy);
    vx += -K * v * vx * dt; vy += (-G - K * v * vy) * dt;
    const px = x; x += vx * dt; y += vy * dt;
    if (until(x, y, t + dt)) return { x, y, vx, vy, t: t + dt, crossed: Math.sign(px) !== Math.sign(x) };
  }
  return { x, y, vx, vy, t: max, crossed: false };
}
/** find a launch angle that sends the shuttle at this speed to land near `tx` and clear the net */
function aim(g: Game, sx: number, sy: number, side: number, speed: number, tx: number, up: boolean) {
  let best: [number, number] | null = null, bd = Infinity;
  for (let deg = up ? -10 : -55; deg <= (up ? 82 : 35); deg += 1.5) {
    const a = (deg * Math.PI) / 180, vx = -side * Math.cos(a) * speed, vy = Math.sin(a) * speed;
    let cleared = Math.sign(sx) !== side ? true : false, ok = true;
    const r = fly(sx, sy, vx, vy, (x, y) => {
      if (!cleared && Math.sign(x) !== side) { if (y < NET + 0.08) { ok = false; return true; } cleared = true; }
      return y <= 0;
    });
    if (!ok || !cleared) continue;
    const d = Math.abs(r.x - tx);
    if (d < bd) { bd = d; best = [vx, vy]; }
  }
  return best;
}
function hit(g: Game, p: Player, btn: 'power' | 'touch', push: number) {
  const s = g.s, side = p.side, h = s.y, airborne = p.y > 0.15;
  const quality = 1 - Math.min(1, Math.hypot(s.x - (p.x + toward(p) * REACH[p.kind][0]), s.y - (p.y + REACH[p.kind][1])) / REACH[p.kind][2]);
  let shot: Shot, speed: number, depth: number, up = true;
  if (p.serving && !s.live) { shot = btn === 'power' ? 'serveHigh' : 'serveShort'; speed = shot === 'serveHigh' ? 17 : 7.2; depth = shot === 'serveHigh' ? 5.9 : 2.35; }
  else if (h > 1.85) {
    if (btn === 'power' && (push >= 0 || airborne)) { shot = 'smash'; speed = airborne ? 33 : 27; depth = 2.6 + (push < 0 ? 1.6 : 0.8) + rnd(g) * 0.8; up = false; }
    else if (btn === 'power') { shot = 'clear'; speed = 21; depth = 5.9 + rnd(g) * 0.6; }
    else { shot = 'drop'; speed = 9; depth = 1.0 + (push > 0 ? -0.3 : push < 0 ? 0.6 : 0) + rnd(g) * 0.4; }
  } else if (h > 1.05) {
    if (btn === 'power') { shot = 'drive'; speed = 18; depth = 4.4 + rnd(g) * 1.2; up = false; }
    else { shot = 'block'; speed = 7; depth = 1.1 + rnd(g) * 0.5; }
  } else {
    if (btn === 'power') { shot = 'lift'; speed = 19; depth = 5.7 + rnd(g) * 0.5; }
    else { shot = 'net'; speed = 5.2; depth = 0.45 + rnd(g) * 0.4; }
  }
  // depth is measured from the net into the other half; a poor contact spreads the shot
  const spread = (1 - Math.max(0, quality)) * 1.6 + (g.humans[side < 0 ? 0 : 1] ? 0 : 1.05 - 0.3 * g.diff) * (rnd(g) - 0.42) * 2;
  const tx = -side * Math.max(0.3, depth + spread * (rnd(g) - 0.35));
  let v = aim(g, s.x, s.y, side, speed, tx, up);
  if (!v && !up) { v = aim(g, s.x, s.y, side, speed * 0.75, tx, true); shot = shot === 'smash' ? 'clear' : shot; }
  if (!v) v = aim(g, s.x, s.y, side, speed, -side * 3, true) ?? [-side * 6, 7];
  s.vx = v[0]; s.vy = v[1]; s.last = side; s.live = true; s.hitAt = g.t; s.net = false;
  p.serving = false; p.cool = 0.28; g.rally++; g.lastShot = shot;
  g.events.push(shot === 'smash' ? 'smash' : shot === 'net' || shot === 'drop' || shot === 'block' || shot === 'serveShort' ? 'soft' : 'hit');
  for (const q of g.p) q.plan = null;
}

// ------------------------------------------------------------------ the computer's player
function plan(g: Game, p: Player) {
  const s = g.s, side = p.side;
  let best: Player['plan'] = null;
  // walk along the coming flight and take the first point it can reach in time
  let cx = s.x, cy = s.y, vx = s.vx, vy = s.vy;
  const reach = SPEED * (0.88 + 0.08 * g.diff);
  for (let t = 0; t < 3.5; t += 1 / 60) {
    const v = Math.hypot(vx, vy); vx += -K * v * vx / 60; vy += (-G - K * v * vy) / 60; cx += vx / 60; cy += vy / 60;
    if (cy <= 0.05) break;
    if (Math.sign(cx) !== side || Math.abs(cx) > HALF + 0.6) continue;
    const high = cy > 2.6 && cy < 3.4, ok = (cy > 0.35 && cy < 2.95) || high;
    if (!ok) continue;
    const stand = cx - toward(p) * (cy > 1.85 ? 0.32 : 0.55);
    if (Math.abs(stand - p.x) / reach <= t - p.react) { best = { x: stand, t: g.t + t, jump: high, at: cy }; if (cy > 1.9 || t > 0.6) break; }
  }
  p.plan = best ?? { x: s.x - toward(p) * 0.5, t: g.t + 0.5, jump: false, at: 1 };
}
function think(g: Game, p: Player): Pad {
  const s = g.s, pad = blank();
  if (g.phase === 'serve') {
    if (p.serving && g.phaseT > 0.9 + rnd(g) * 0.02) { if (rnd(g) < 0.5) pad.power = true; else pad.touch = true; }
    return pad;
  }
  const coming = s.live && s.last !== p.side;
  let tx = p.side * 3.2;
  if (coming) {
    if (!p.plan) { p.react = 0.26 - 0.06 * g.diff + (g.lastShot === 'smash' ? 0.14 : g.lastShot === 'drive' ? 0.06 : 0); plan(g, p); }
    tx = p.plan!.x;
    const left = p.plan!.t - g.t;
    if (p.plan!.jump && left < 0.32 && p.y === 0) pad.jump = true;
    // swing as the shuttle arrives
    const kind: Player['kind'] = s.y > 1.85 ? 'over' : s.y > 1.05 ? 'mid' : 'under', [ox, oy, r] = REACH[kind];
    if (Math.hypot(s.x - (p.x + toward(p) * ox), s.y - (p.y + oy)) < r * 0.8 && p.cool <= 0) {
      const nearNet = Math.abs(p.x) < 2.8, opp = g.p[p.side < 0 ? 1 : 0], oppDeep = Math.abs(opp.x) > 4.2;
      if (kind === 'over') { if (nearNet || rnd(g) < 0.45 + 0.1 * g.diff) pad.power = true; else if (oppDeep && rnd(g) < 0.6) pad.touch = true; else pad.power = true; }
      else if (kind === 'mid') { if (rnd(g) < 0.65) pad.power = true; else pad.touch = true; }
      else { if (nearNet && rnd(g) < 0.55) pad.touch = true; else pad.power = true; }
    }
  } else p.plan = null;
  if (tx < p.x - 0.08) pad.left = true; else if (tx > p.x + 0.08) pad.right = true;
  return pad;
}

// ------------------------------------------------------------------ the step
function point(g: Game, to: 0 | 1, call: string) {
  g.score[to]++; g.call = call; g.phase = 'point'; g.phaseT = 0; g.s.live = false; g.events.push('point');
  const [a, b] = g.score, tg = g.target, cap = tg === 21 ? 30 : tg + 4;
  const won = (x: number, y: number) => (x >= tg && x - y >= 2) || x >= cap;
  if (won(a, b) || won(b, a)) {
    const w = won(a, b) ? 0 : 1;
    g.games[w]++; g.events.push('game');
    if (g.games[w] > g.bestOf / 2) { g.phase = 'over'; g.winner = w as 0 | 1; g.events.push('over'); }
    else g.call = `GAME — ${g.games[0]}–${g.games[1]}`;
  }
  g.server = to;
}
export function step(g: Game, dt: number, pads: [Pad, Pad]) {
  g.t += dt; g.phaseT += dt;
  if (g.phase === 'over') return;
  if (g.phase === 'point') {
    if (g.phaseT > 1.6) { if (g.call.startsWith('GAME')) g.score = [0, 0]; setServe(g); }
  }
  const s = g.s;
  for (const i of [0, 1] as const) {
    const p = g.p[i], pad = g.humans[i] ? pads[i] : think(g, p), prev = g.prev[i];
    p.cool = Math.max(0, p.cool - dt); p.swing = Math.max(0, p.swing - dt); p.buffer = Math.max(0, p.buffer - dt);
    const serving = g.phase === 'serve';
    // running, held back to your own half; servers stay put
    const want = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    if (serving && p.serving) p.vx = 0;
    else p.vx += (want * SPEED * (g.humans[i] ? 1 : 0.92 + 0.05 * g.diff) - p.vx) * Math.min(1, dt * 14);
    p.x += p.vx * dt;
    const inner = p.side * 0.35, outer = p.side * (HALF + 0.8);
    p.x = p.side < 0 ? Math.max(outer, Math.min(inner, p.x)) : Math.min(outer, Math.max(inner, p.x));
    if (pad.jump && !p.jumpHeld && p.y === 0 && !(serving && p.serving)) { p.vy = JUMP; g.events.push('jump'); }
    p.jumpHeld = pad.jump;
    if (p.y > 0 || p.vy > 0) { p.vy -= G * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0) p.vy = 0; }
    // a swing: hit if the shuttle is in reach now or arrives within a moment
    const pressed: 'power' | 'touch' | null = pad.power && !prev.power ? 'power' : pad.touch && !prev.touch ? 'touch' : null;
    if (pressed && p.cool <= 0) { p.buffer = 0.14; p.bufferBtn = pressed; p.kind = s.y - p.y > 1.7 ? 'over' : s.y - p.y > 1.0 ? 'mid' : 'under'; p.swing = 0.28; p.cool = 0.25; g.events.push('swish'); }
    const mine = (serving && p.serving) || (s.live && s.last !== p.side) || (serving && p.serving);
    if (p.buffer > 0 && mine) {
      const kind: Player['kind'] = s.y - p.y > 1.7 ? 'over' : s.y - p.y > 1.0 ? 'mid' : 'under', [ox, oy, r] = REACH[kind];
      const d = Math.hypot(s.x - (p.x + toward(p) * ox), s.y - (p.y + oy));
      if (d < r || (serving && p.serving)) { p.kind = kind; p.swing = 0.28; p.buffer = 0; hit(g, p, p.bufferBtn, (pad.right ? 1 : 0) - (pad.left ? 1 : 0) === toward(p) ? 1 : (pad.right ? 1 : 0) - (pad.left ? 1 : 0) === -toward(p) ? -1 : 0); }
    }
    g.prev[i] = { ...pad };
  }
  if (g.phase === 'serve') {
    if (s.live) { g.phase = 'rally'; g.phaseT = 0; }
    else { const sv = g.p[g.server]; s.x = sv.x + toward(sv) * 0.45; s.y = 0.95 + Math.sin(g.t * 3) * 0.02; return; }
  }
  if (!s.live) return;
  // the shuttle
  const sub = 4;
  for (let k = 0; k < sub; k++) {
    const h = dt / sub, v = Math.hypot(s.vx, s.vy), px = s.x;
    s.vx += -K * v * s.vx * h; s.vy += (-G - K * v * s.vy) * h;
    s.x += s.vx * h; s.y += s.vy * h;
    if (Math.sign(px) !== Math.sign(s.x) && !s.net) {
      if (s.y < NET) { s.net = true; s.x = px; s.vx = -s.vx * 0.08; s.vy = Math.min(0, s.vy) * 0.3; g.events.push('net'); }
    }
    if (s.y <= 0) {
      s.y = 0;
      const landSide = Math.sign(s.x) || 1, out = Math.abs(s.x) > HALF + 0.02;
      const servedShortFault = g.rally === 1 && Math.abs(s.x) < SHORT;
      const loser = out || servedShortFault ? s.last : landSide;
      const to: 0 | 1 = loser < 0 ? 1 : 0;
      point(g, to, s.net ? 'NET' : out ? 'OUT' : servedShortFault ? 'SHORT SERVE' : 'IN');
      return;
    }
  }
  s.trail.push([s.x, s.y]); if (s.trail.length > 14) s.trail.shift();
}
