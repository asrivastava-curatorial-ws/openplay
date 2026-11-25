/** Brick Blitz rules and physics, in the spirit of DX-Ball 2: a board set of designed walls, multi-hit,
 *  unbreakable, explosive and invisible bricks, twenty capsules in three classes (blue mostly good,
 *  red bad, grey it depends), a ball that keeps speeding up, paddle "english", and scores that grow
 *  with the ball speed and the smaller your ball and paddle are. */
import { BOARDS, COLORS, rowsOf } from './boards';

export const W = 560, H = 720, COLS = 14, BW = 38, BH = 18, GAP = 1, TOP = 64, LEFT = (W - COLS * (BW + GAP) + GAP) / 2, PY = H - 46, PH = 12;
export const PADDLES = [44, 64, 88, 116, 148];
export const BALL_R = [4.5, 7, 12];
export const MIN_SPEED = 300, START_SPEED = 390, MAX_SPEED = 780;

export type BrickK = 'plain' | 'multi' | 'steel' | 'boom' | 'ghost';
export interface Brick { c: number; r: number; k: BrickK; hp: number; max: number; col: string; seen: boolean; flash: number }
export type PowerK =
  | 'thru' | 'setoff' | 'fire' | 'shoot' | 'grab' | 'life' | 'warp' | 'zap' | 'slow' | 'expandX'
  | 'kill' | 'shrinkBall' | 'fast' | 'superShrink' | 'falling'
  | 'expand' | 'shrink' | 'split' | 'mega' | 'eight';
export const POWERS: Record<PowerK, { cls: 'blue' | 'red' | 'grey'; name: string; tag: string; w: number }> = {
  thru: { cls: 'blue', name: 'Thru Brick', tag: 'THRU', w: 4 }, setoff: { cls: 'blue', name: 'Set Off Exploding', tag: 'BOOM', w: 4 },
  fire: { cls: 'blue', name: 'Fireball', tag: 'FIRE', w: 5 }, shoot: { cls: 'blue', name: 'Shooting Paddle', tag: 'GUNS', w: 5 },
  grab: { cls: 'blue', name: 'Grab Paddle', tag: 'GRAB', w: 5 }, life: { cls: 'blue', name: 'Extra Life', tag: '+1UP', w: 2 },
  warp: { cls: 'blue', name: 'Level Warp', tag: 'WARP', w: 1 }, zap: { cls: 'blue', name: 'Zap Bricks', tag: 'ZAP', w: 3 },
  slow: { cls: 'blue', name: 'Slow Ball', tag: 'SLOW', w: 5 }, expandX: { cls: 'blue', name: 'Expand Exploding', tag: 'EXP+', w: 3 },
  kill: { cls: 'red', name: 'Kill Paddle', tag: 'KILL', w: 2 }, shrinkBall: { cls: 'red', name: 'Shrink Ball', tag: 'TINY', w: 3 },
  fast: { cls: 'red', name: 'Fast Ball', tag: 'FAST', w: 4 }, superShrink: { cls: 'red', name: 'Super Shrink', tag: 'MINI', w: 2 },
  falling: { cls: 'red', name: 'Falling Bricks', tag: 'FALL', w: 3 },
  expand: { cls: 'grey', name: 'Expand Paddle', tag: 'WIDE', w: 6 }, shrink: { cls: 'grey', name: 'Shrink Paddle', tag: 'SLIM', w: 4 },
  split: { cls: 'grey', name: 'Split Ball', tag: 'SPLIT', w: 5 }, mega: { cls: 'grey', name: 'Mega Ball', tag: 'MEGA', w: 3 },
  eight: { cls: 'grey', name: 'Eight Ball', tag: '8', w: 2 },
};
const POWER_LIST = Object.keys(POWERS) as PowerK[];
const POWER_W = POWER_LIST.reduce((a, k) => a + POWERS[k].w, 0);

export interface Ball { x: number; y: number; vx: number; vy: number; stuck: number | null; trail: [number, number][] }
export interface Cap { x: number; y: number; k: PowerK; spin: number }
export interface Shot { x: number; y: number }
export interface Part { x: number; y: number; vx: number; vy: number; t: number; c: string; s: number }
export interface Game {
  board: number; bricks: Brick[]; balls: Ball[]; caps: Cap[]; shots: Shot[]; parts: Part[]; booms: { c: number; r: number; t: number }[];
  px: number; pvx: number; psize: number; bsize: number; speed: number; fire: boolean; thru: boolean; grab: boolean; shoot: boolean; ammo: number; reload: number; falling: boolean; fallY: number;
  lives: number; score: number; t: number; quiet: number; grabT: number; over: boolean; won: boolean; banner: string; bannerT: number; events: string[]; rand: () => number; shake: number;
}

export const brickX = (c: number) => LEFT + c * (BW + GAP);
export const brickY = (g: Game, r: number) => TOP + r * (BH + GAP) + g.fallY;
function loadBoard(i: number): Brick[] {
  const out: Brick[] = [];
  rowsOf(BOARDS[i]).forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const b: Brick = { c, r, k: 'plain', hp: 1, max: 1, col: COLORS[ch] ?? '#8b949e', seen: true, flash: 0 };
    if (ch >= '2' && ch <= '4') { b.k = 'multi'; b.hp = b.max = +ch; b.col = '#9aa4b2'; }
    else if (ch === '#') { b.k = 'steel'; b.hp = b.max = 99; b.col = '#c9a227'; }
    else if (ch === '*') { b.k = 'boom'; b.col = '#ff5a36'; }
    else if (ch === '?') { b.k = 'ghost'; b.hp = b.max = 2; b.seen = false; b.col = '#f778ba'; }
    out.push(b);
  }));
  return out;
}
export function newGame(seed = 1, board = 0): Game {
  let s = (seed >>> 0) || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g: Game = {
    board, bricks: loadBoard(board), balls: [], caps: [], shots: [], parts: [], booms: [],
    px: W / 2, pvx: 0, psize: 2, bsize: 1, speed: START_SPEED, fire: false, thru: false, grab: false, shoot: false, ammo: 3, reload: 0, falling: false, fallY: 0,
    lives: 3, score: 0, t: 0, quiet: 0, grabT: 0, over: false, won: false, banner: `Board 1 · ${BOARDS[board].name}`, bannerT: 2.5, events: [], rand, shake: 0,
  };
  serve(g);
  return g;
}
function serve(g: Game) { g.balls = [{ x: g.px, y: PY - BALL_R[g.bsize], vx: 0, vy: 0, stuck: 12, trail: [] }]; }
function resetPowers(g: Game) { g.psize = 2; g.bsize = 1; g.fire = g.thru = g.grab = g.shoot = false; g.speed = START_SPEED; g.caps = []; g.shots = []; }
export const breakable = (g: Game) => g.bricks.some((b) => b.k !== 'steel');
const at = (g: Game, c: number, r: number) => g.bricks.find((b) => b.c === c && b.r === r);
const say = (g: Game, s: string, t = 1.8) => { g.banner = s; g.bannerT = t; };

/** points for a brick, rising with the ball speed and the smaller the ball and paddle */
export function brickPoints(g: Game) {
  const sp = (g.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED);
  return Math.min(40, Math.round(10 * (1 + sp + (g.bsize === 0 ? 0.5 : 0) + Math.max(0, 2 - g.psize) * 0.75)));
}
function burst(g: Game, x: number, y: number, c: string, n = 8, s = 3) { for (let k = 0; k < n; k++) g.parts.push({ x, y, vx: (g.rand() - 0.5) * 320, vy: (g.rand() - 0.7) * 300, t: 0.5 + g.rand() * 0.4, c, s }); }
function remove(g: Game, b: Brick, pts: number, drop = true) {
  const i = g.bricks.indexOf(b);
  if (i < 0) return;
  g.bricks.splice(i, 1); g.score += pts; g.quiet = 0;
  burst(g, brickX(b.c) + BW / 2, brickY(g, b.r) + BH / 2, b.k === 'multi' ? '#c9d1d9' : b.col);
  if (drop && g.rand() < 0.15) {
    let r = g.rand() * POWER_W, k: PowerK = 'expand';
    for (const p of POWER_LIST) { r -= POWERS[p].w; if (r <= 0) { k = p; break; } }
    g.caps.push({ x: brickX(b.c) + BW / 2, y: brickY(g, b.r) + BH / 2, k, spin: 0 });
  }
  if (b.k === 'boom') explode(g, b);
}
/** an explosion takes out the eight neighbours (steel survives) and sets off explosive ones after a beat */
function explode(g: Game, b: Brick) {
  g.events.push('boom'); g.shake = Math.max(g.shake, 0.25);
  burst(g, brickX(b.c) + BW / 2, brickY(g, b.r) + BH / 2, '#ffb347', 16, 4);
  for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
    const n = at(g, b.c + dc, b.r + dr);
    if (!n || n === b || n.k === 'steel') continue;
    if (n.k === 'boom') { if (!g.booms.some((q) => q.c === n.c && q.r === n.r)) g.booms.push({ c: n.c, r: n.r, t: 0.08 }); }
    else remove(g, n, 8);
  }
}
/** a ball, a fireball or a laser shot hits a brick; returns true if the ball should bounce */
function hitBrick(g: Game, b: Brick, fire: boolean, thru: boolean, laser = false): boolean {
  b.flash = 0.15;
  const boom = b.k === 'boom';
  if (thru) { remove(g, b, fire || laser ? 8 : brickPoints(g)); if (fire && !boom) explode(g, b); g.events.push('brick'); return false; }
  if (b.k === 'steel') { g.events.push('steel'); burst(g, brickX(b.c) + BW / 2, brickY(g, b.r) + BH / 2, '#fff3b0', 4, 2); return true; }
  if (fire) { remove(g, b, 8); if (!boom) explode(g, b); return true; }
  if (b.k === 'ghost' && !b.seen) { b.seen = true; b.hp = 1; g.events.push('ghost'); g.quiet = 0; burst(g, brickX(b.c) + BW / 2, brickY(g, b.r) + BH / 2, '#ffd6ff', 6, 2); return true; }
  if (b.k === 'multi' && b.hp > 1) { b.hp--; g.score += 2; g.quiet = 0; g.events.push('multi'); return true; }
  remove(g, b, laser ? 8 : brickPoints(g)); g.events.push(b.k === 'boom' ? 'boomhit' : 'brick');
  return true;
}

export function applyPower(g: Game, k: PowerK) {
  g.score += 50; g.events.push(POWERS[k].cls === 'red' ? 'bad' : 'power');
  say(g, POWERS[k].name, 1.4);
  switch (k) {
    case 'thru': g.thru = true; break;
    case 'fire': g.fire = true; break;
    case 'setoff': for (const b of g.bricks.filter((x) => x.k === 'boom')) remove(g, b, 8, false); break;
    case 'expandX': {
      const booms = g.bricks.filter((x) => x.k === 'boom');
      for (const b of booms) for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) { const n = at(g, b.c + dc, b.r + dr); if (n && n.k !== 'steel' && n.k !== 'boom') { n.k = 'boom'; n.hp = n.max = 1; n.col = '#ff5a36'; n.seen = true; } }
      break;
    }
    case 'shoot': g.shoot = true; g.ammo = 3; break;
    case 'grab': g.grab = true; break;
    case 'life': g.lives++; g.grab = false; g.shoot = false; break;
    case 'warp': nextBoard(g, true); break;
    case 'zap': for (const b of g.bricks) if (b.k === 'steel' || b.k === 'multi' || b.k === 'ghost') { b.k = 'plain'; b.hp = b.max = 1; b.seen = true; b.col = '#ffe066'; b.flash = 0.4; } g.events.push('zap'); break;
    case 'slow': g.speed = MIN_SPEED; g.fire = false; g.thru = false; break;
    case 'kill': loseLife(g, true); break;
    case 'shrinkBall': g.bsize = Math.max(0, g.bsize - 1); g.fire = false; break;
    case 'fast': g.speed = MAX_SPEED; break;
    case 'superShrink': g.psize = 0; break;
    case 'falling': g.falling = true; break;
    case 'expand': g.psize = Math.min(PADDLES.length - 1, g.psize + 1); break;
    case 'shrink': g.psize = Math.max(0, g.psize - 1); break;
    case 'mega': g.bsize = 2; break;
    case 'split': {
      const add: Ball[] = [];
      for (const b of g.balls) { if (g.balls.length + add.length >= 24) break; const a = Math.atan2(b.vy || -1, b.vx || 0.01) + 0.45; add.push({ x: b.x, y: b.y, vx: Math.cos(a), vy: Math.sin(a), stuck: null, trail: [] }); }
      for (const b of g.balls) if (b.stuck !== null) { b.stuck = null; b.vx = 0.3; b.vy = -1; }
      g.balls.push(...add); break;
    }
    case 'eight': {
      const src = g.balls.find((b) => b.stuck === null) ?? g.balls[0];
      if (!src) break;
      src.stuck = null;
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 4 + 0.2; const b = i === 0 ? src : { x: src.x, y: src.y, vx: 0, vy: 0, stuck: null, trail: [] }; b.vx = Math.cos(a); b.vy = Math.sin(a); if (i) g.balls.push(b); }
      g.speed = MAX_SPEED; break;
    }
  }
}
function nextBoard(g: Game, warp = false) {
  if (g.board + 1 >= BOARDS.length) { g.won = true; g.over = true; g.score += 5000; g.events.push('win'); say(g, 'Board set complete!', 99); return; }
  g.board++; g.bricks = loadBoard(g.board); g.booms = []; g.fallY = 0; g.falling = false; g.quiet = 0;
  resetPowers(g); serve(g); g.events.push(warp ? 'warp' : 'clear');
  say(g, `Board ${g.board + 1} · ${BOARDS[g.board].name}`, 2.5);
}
function loseLife(g: Game, killed = false) {
  g.lives--; g.events.push(killed ? 'kill' : 'lose'); g.shake = 0.4;
  burst(g, g.px, PY, '#ff7b72', 24, 4);
  if (g.lives <= 0) { g.over = true; g.balls = []; say(g, 'Game over', 99); return; }
  resetPowers(g); serve(g); say(g, killed ? 'Paddle destroyed!' : `${g.lives} ${g.lives === 1 ? 'paddle' : 'paddles'} left`, 1.6);
}
/** launch a ball held on the paddle, or fire the guns */
export function fire(g: Game) {
  let launched = false;
  for (const b of g.balls) if (b.stuck !== null) {
    const off = b.stuck / (PADDLES[g.psize] / 2), a = -Math.PI / 2 + off * 0.9;
    b.vx = Math.cos(a); b.vy = Math.sin(a); b.stuck = null; launched = true;
  }
  if (launched) { g.events.push('launch'); return; }
  if (g.shoot && g.ammo > 0) {
    const hw = PADDLES[g.psize] / 2 - 6;
    g.shots.push({ x: g.px - hw, y: PY - 6 }, { x: g.px + hw, y: PY - 6 });
    g.ammo--; if (g.ammo === 0) g.reload = 0.9; g.events.push('shot');
  }
}

/** advance the game; px is where the player wants the paddle (pointer), or use left/right keys */
export function step(g: Game, dt: number, inp: { px?: number; left?: boolean; right?: boolean }) {
  if (g.over) { g.bannerT = Math.max(g.bannerT, 1); return; }
  g.t += dt; g.bannerT -= dt; g.shake = Math.max(0, g.shake - dt);
  const pw = PADDLES[g.psize], old = g.px;
  let target = inp.px ?? g.px;
  if (inp.left) target = g.px - 620 * dt;
  if (inp.right) target = g.px + 620 * dt;
  g.px = Math.max(pw / 2 + 4, Math.min(W - pw / 2 - 4, target));
  g.pvx = g.pvx * 0.6 + ((g.px - old) / Math.max(dt, 1e-3)) * 0.4;
  if (g.reload > 0) { g.reload -= dt; if (g.reload <= 0) g.ammo = 3; }
  // the ball creeps faster the longer it is in play
  if (g.balls.some((b) => b.stuck === null)) g.speed = Math.min(MAX_SPEED, g.speed + 4 * dt);
  // nothing broken for a long time: neutralise the unbreakable bricks so the board can be finished
  g.quiet += dt;
  if (g.quiet > 30 && g.bricks.some((b) => b.k === 'steel')) { for (const b of g.bricks) if (b.k === 'steel') { b.k = 'plain'; b.hp = b.max = 1; b.col = '#ffe066'; b.flash = 0.4; } g.quiet = 0; g.events.push('zap'); say(g, 'The steel bricks give way'); }
  for (const q of g.booms) q.t -= dt;
  for (const q of g.booms.filter((q) => q.t <= 0)) { g.booms.splice(g.booms.indexOf(q), 1); const b = at(g, q.c, q.r); if (b) remove(g, b, 8); }
  const r = BALL_R[g.bsize];
  for (const b of g.balls) {
    if (b.stuck !== null) {
      b.stuck = Math.max(-pw / 2 + 4, Math.min(pw / 2 - 4, b.stuck));
      b.x = g.px + b.stuck; b.y = PY - r;
      if (g.grab && g.balls.length > 0) { g.grabT -= dt; if (g.grabT <= 0 && g.t > 1) fire(g); }
      continue;
    }
    const n = Math.ceil((g.speed * dt) / 3);
    for (let k = 0; k < n; k++) {
      const len = Math.hypot(b.vx, b.vy) || 1;
      b.vx /= len; b.vy /= len;
      b.x += (b.vx * g.speed * dt) / n; b.y += (b.vy * g.speed * dt) / n;
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); g.events.push('wall'); }
      if (b.x > W - r) { b.x = W - r; b.vx = -Math.abs(b.vx); g.events.push('wall'); }
      if (b.y < r + 30) { b.y = r + 30; b.vy = Math.abs(b.vy); g.events.push('wall'); }
      // the paddle: where the ball lands sets the angle, a moving paddle bends it further
      if (b.vy > 0 && b.y + r >= PY && b.y < PY + PH && Math.abs(b.x - g.px) <= pw / 2 + r) {
        const off = Math.max(-1, Math.min(1, (b.x - g.px) / (pw / 2)));
        const a = Math.max(-1.25, Math.min(1.25, off * 1.08 + Math.max(-0.35, Math.min(0.35, g.pvx / 2400))));
        b.vx = Math.sin(a); b.vy = -Math.cos(a); b.y = PY - r;
        g.events.push(g.speed >= MAX_SPEED - 1 ? 'paddleMax' : 'paddle');
        if (g.speed >= MAX_SPEED - 1) burst(g, b.x, PY, '#fff3b0', 6, 2);
        if (g.falling) g.fallY = Math.min(g.fallY + 6, Math.max(g.fallY, PY - 150 - TOP - (Math.max(0, ...g.bricks.map((q) => q.r)) + 1) * (BH + GAP)));
        if (g.grab) { b.stuck = b.x - g.px; g.grabT = 4; break; }
      }
      // bricks: resolve against the deepest overlap
      let best: Brick | null = null, bestD = 0, nx = 0, ny = 0;
      for (const br of g.bricks) {
        const x0 = brickX(br.c), y0 = brickY(g, br.r);
        if (b.x + r < x0 || b.x - r > x0 + BW || b.y + r < y0 || b.y - r > y0 + BH) continue;
        const cx = Math.max(x0, Math.min(b.x, x0 + BW)), cy = Math.max(y0, Math.min(b.y, y0 + BH));
        let dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
        if (d >= r) continue;
        if (d < 1e-6) { const l = b.x - x0, rr = x0 + BW - b.x, t = b.y - y0, bt = y0 + BH - b.y, m = Math.min(l, rr, t, bt); dx = m === l ? -1 : m === rr ? 1 : 0; dy = m === t ? -1 : m === bt ? 1 : 0; d = 0; }
        else { dx /= d; dy /= d; }
        if (r - d > bestD) { bestD = r - d; best = br; nx = dx; ny = dy; }
      }
      if (best) {
        const bounce = hitBrick(g, best, g.fire, g.thru);
        if (bounce) {
          b.x += nx * bestD; b.y += ny * bestD;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
        }
      }
    }
    // never let a ball run almost flat
    if (Math.abs(b.vy) < 0.2) { b.vy = b.vy < 0 ? -0.2 : 0.2; }
    b.trail.push([b.x, b.y]); if (b.trail.length > 6) b.trail.shift();
  }
  g.balls = g.balls.filter((b) => b.y < H + 20);
  // laser shots
  for (const s of g.shots) {
    s.y -= 760 * dt;
    const br = g.bricks.find((b) => s.x > brickX(b.c) && s.x < brickX(b.c) + BW && s.y > brickY(g, b.r) && s.y < brickY(g, b.r) + BH);
    if (br) { hitBrick(g, br, g.fire, g.thru, true); if (!g.thru) s.y = -99; }
  }
  g.shots = g.shots.filter((s) => s.y > 30);
  // capsules
  for (const c of g.caps) { c.y += 150 * dt; c.spin += dt * 6; if (c.y + 9 >= PY && c.y - 9 <= PY + PH && Math.abs(c.x - g.px) < pw / 2 + 18) { c.y = H + 99; applyPower(g, c.k); if (g.over) return; } }
  g.caps = g.caps.filter((c) => c.y < H + 20);
  for (const p of g.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.t -= dt; }
  g.parts = g.parts.filter((p) => p.t > 0);
  for (const b of g.bricks) b.flash = Math.max(0, b.flash - dt);
  if (!g.balls.length && !g.over) loseLife(g);
  else if (!breakable(g) && !g.booms.length && !g.over) nextBoard(g);
}
