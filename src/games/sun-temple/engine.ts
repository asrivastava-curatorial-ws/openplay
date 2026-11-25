/** Sun Temple — a chain of coloured marbles rolls along a channel carved in the temple floor towards the
 *  sanctum. The stone chariot wheel at the centre turns to aim and fires marbles into the chain: three or
 *  more of a colour together vanish, and a gap with the same colour on both sides pulls itself shut for
 *  a combo. Clear the whole chain before it reaches the end. */

export const W = 1000, H = 650, R = 15, D = R * 2;
export const COLORS = ['#e5534b', '#4c8dff', '#3fb950', '#f2c94c', '#bc6cf5', '#f0f6fc'];
export type Power = 'slow' | 'reverse' | 'bomb' | null;
export interface Track { name: string; pts: [number, number][]; len: number[]; total: number; shooter: [number, number] }
export interface Ball { id: number; s: number; c: number; power: Power; shown: number; born: number; fly: number; fx: number; fy: number }
export interface Shot { x: number; y: number; vx: number; vy: number; c: number; power: Power }
export type Phase = 'ready' | 'play' | 'lose' | 'clear' | 'over';
export interface Game {
  level: number; cycle: number; diff: number; track: Track; balls: Ball[]; shots: Shot[]; spawned: number; quota: number; colors: number;
  aim: number; cur: number; next: number; curPow: Power; score: number; lives: number; phase: Phase; phaseT: number; t: number;
  speed: number; rush: number; slow: number; reverse: number; combo: number; comboT: number; nextId: number; rs: number;
  events: string[]; bursts: { x: number; y: number; c: number; t: number }[]; pops: { x: number; y: number; text: string; t: number }[]; cooldown: number;
}

function rnd(g: { rs: number }) { let t = (g.rs = (g.rs + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

/** a smooth curve through the control points (Catmull-Rom), sampled finely, with its arc lengths */
function curve(ctrl: [number, number][], shooter: [number, number], name: string): Track {
  const pts: [number, number][] = [];
  const P = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  pts.push(ctrl[ctrl.length - 1]);
  return measure(pts, shooter, name);
}
function measure(pts: [number, number][], shooter: [number, number], name: string): Track {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { name, pts, len, total: len[len.length - 1], shooter };
}
function spiral(cx: number, cy: number, r0: number, r1: number, a0: number, turns: number, wob = 0, k = 0, entry: [number, number] | null = null): [number, number][] {
  const out: [number, number][] = [];
  if (entry) out.push(entry);
  const n = Math.round(turns * 90);
  for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + u * turns * Math.PI * 2, r = r0 + (r1 - r0) * u + wob * Math.sin(a * k); out.push([cx + Math.cos(a) * r * 1.18, cy + Math.sin(a) * r * 0.92]); }
  return out;
}
/** straight rows joined by half-circle turns, the first row entering from off the floor */
function steps(rows: number[], xl: number, xr: number, entry: [number, number], endX: number): [number, number][] {
  const out: [number, number][] = [entry];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r], left = r % 2 === 0, last = r === rows.length - 1;
    const x0 = left ? xr : xl, x1 = last ? endX : left ? xl : xr, n = Math.max(2, Math.round(Math.abs(x1 - x0) / 12));
    for (let i = r ? 1 : 0; i <= n; i++) out.push([x0 + ((x1 - x0) * i) / n, y]);
    if (last) break;
    const rad = (rows[r + 1] - y) / 2, cy = y + rad;
    for (let i = 1; i < 24; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 24; out.push([left ? xl - Math.cos(a) * rad : xr + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
  }
  return out;
}
export const TRACKS: Track[] = [
  curve([[-40, 80], [220, 62], [520, 58], [800, 78], [930, 200], [940, 390], [860, 545], [640, 592], [380, 592], [190, 540], [105, 410], [150, 285], [270, 215], [330, 270]], [540, 345], 'The courtyard'),
  curve([[-40, 70], [700, 70], [880, 95], [905, 170], [840, 215], [300, 215], [130, 245], [110, 320], [180, 360], [720, 360], [880, 395], [900, 470], [820, 505], [240, 505]], [520, 588], 'The serpent'),
  measure(spiral(500, 320, 248, 150, Math.PI, 1.55, 0, 0, [-40, 320]), [500, 320], 'The chariot wheel'),
  measure(spiral(500, 320, 262, 92, -Math.PI / 2, 2.1, 0, 0, [500, -40]), [500, 320], 'The spiral'),
  measure(steps([66, 172, 278, 384, 490], 150, 850, [1040, 66], 330), [500, 590], 'The steps'),
  measure(spiral(500, 320, 240, 112, -Math.PI / 2, 1.15, 32, 5, [500, -40]), [500, 320], 'The lotus'),
  curve([[-40, 560], [180, 570], [330, 470], [330, 300], [250, 150], [330, 60], [520, 80], [600, 230], [520, 390], [600, 540], [800, 580], [930, 470], [930, 250], [840, 120], [700, 150]], [770, 330], 'The river'),
  measure(spiral(500, 320, 270, 125, 0, 1.75, 26, 8, [1040, 320]), [500, 320], 'The sunburst'),
];
export const LEVELS = [
  { track: 0, colors: 4, quota: 60, speed: 26 }, { track: 1, colors: 4, quota: 70, speed: 27 }, { track: 2, colors: 5, quota: 72, speed: 27 }, { track: 3, colors: 5, quota: 80, speed: 28 },
  { track: 4, colors: 5, quota: 84, speed: 30 }, { track: 5, colors: 6, quota: 86, speed: 26 }, { track: 6, colors: 6, quota: 92, speed: 31 }, { track: 7, colors: 6, quota: 100, speed: 32 },
];

/** where a ball s along the track sits, and the way the track runs there */
export function at(T: Track, s: number): [number, number, number] {
  const L = T.len;
  if (s <= 0) { const [a, b] = [T.pts[0], T.pts[1]], ang = Math.atan2(b[1] - a[1], b[0] - a[0]); return [a[0] + Math.cos(ang) * s, a[1] + Math.sin(ang) * s, ang]; }
  if (s >= T.total) { const n = T.pts.length, [a, b] = [T.pts[n - 2], T.pts[n - 1]]; return [b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; }
  let lo = 0, hi = L.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
  const k = (s - L[lo]) / (L[hi] - L[lo] || 1), a = T.pts[lo], b = T.pts[hi];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])];
}

export function newGame(diff: number, seed: number, level = 0, cycle = 0, score = 0, lives?: number): Game {
  const L = LEVELS[level];
  const g: Game = {
    level, cycle, diff, track: TRACKS[L.track], balls: [], shots: [], spawned: 0, quota: L.quota + cycle * 15, colors: diff === 0 ? Math.min(L.colors, 5) : L.colors,
    aim: -Math.PI / 2, cur: 0, next: 0, curPow: null, score, lives: lives ?? (diff === 0 ? 5 : 3), phase: 'ready', phaseT: 0, t: 0,
    speed: L.speed * (1 + cycle * 0.15) * (diff === 0 ? 0.82 : diff >= 2 ? 1.15 : 1), rush: 1.6, slow: 0, reverse: 0, combo: 0, comboT: 0, nextId: 1,
    rs: (Math.imul(seed + 29, 2654435761) | 1) >>> 0, events: [], bursts: [], pops: [], cooldown: 0,
  };
  g.cur = Math.floor(rnd(g) * g.colors); g.next = Math.floor(rnd(g) * g.colors);
  return g;
}

/** the shooter only offers colours still in the chain */
function pickColor(g: Game) {
  const have = [...new Set(g.balls.map((b) => b.c))];
  if (!have.length) return Math.floor(rnd(g) * g.colors);
  return have[Math.floor(rnd(g) * have.length)];
}
function newBall(g: Game, s: number): Ball {
  // mostly in runs, the way a chain should come: two or three of a colour together
  const prev = g.balls[g.balls.length - 1];
  const c = prev && rnd(g) < 0.42 ? prev.c : Math.floor(rnd(g) * g.colors);
  const power: Power = g.spawned > 8 && rnd(g) < 0.028 ? (['slow', 'reverse', 'bomb'] as const)[Math.floor(rnd(g) * 3)] : null;
  g.spawned++;
  return { id: g.nextId++, s, c, power, shown: s, born: g.t, fly: 1, fx: 0, fy: 0 };
}

export function fire(g: Game) {
  if (g.phase !== 'play' || g.cooldown > 0 || g.shots.length > 1) return false;
  const [sx, sy] = g.track.shooter, sp = 720;
  g.shots.push({ x: sx + Math.cos(g.aim) * 38, y: sy + Math.sin(g.aim) * 38, vx: Math.cos(g.aim) * sp, vy: Math.sin(g.aim) * sp, c: g.cur, power: null });
  g.cur = g.next; g.next = pickColor(g); g.cooldown = 0.18; g.events.push('shoot');
  return true;
}
export function swap(g: Game) { if (g.phase !== 'play') return; [g.cur, g.next] = [g.next, g.cur]; g.events.push('swap'); }
export function aimAt(g: Game, x: number, y: number) { const [sx, sy] = g.track.shooter; g.aim = Math.atan2(y - sy, x - sx); }

/** groups of touching balls, front (nearest the end) first */
function segments(g: Game) {
  const segs: number[][] = [];
  for (let i = 0; i < g.balls.length; i++) {
    if (i && g.balls[i - 1].s - g.balls[i].s <= D + 0.5) segs[segs.length - 1].push(i); else segs.push([i]);
  }
  return segs;
}
/** look round index i for a run of one colour among touching balls; remove it if it is three or more */
function resolve(g: Game, i: number, fromShot: boolean): boolean {
  const b = g.balls;
  if (i < 0 || i >= b.length) return false;
  const c = b[i].c;
  let lo = i, hi = i;
  while (lo > 0 && b[lo - 1].c === c && b[lo - 1].s - b[lo].s <= D + 1) lo--;
  while (hi < b.length - 1 && b[hi + 1].c === c && b[hi].s - b[hi + 1].s <= D + 1) hi++;
  const n = hi - lo + 1;
  if (n < 3) return false;
  if (!fromShot) g.combo++; else g.combo = Math.max(1, g.combo);
  g.comboT = 1.2;
  const run = b.slice(lo, hi + 1), pts = n * 10 * Math.max(1, g.combo) + (n > 3 ? (n - 3) * 20 : 0);
  g.score += pts;
  const mid = at(g.track, run[Math.floor(run.length / 2)].s);
  g.pops.push({ x: mid[0], y: mid[1], text: g.combo > 1 ? `${pts} · combo ×${g.combo}` : String(pts), t: 0 });
  for (const r of run) { const [x, y] = at(g.track, r.s); g.bursts.push({ x, y, c: r.c, t: 0 }); }
  b.splice(lo, n);
  g.events.push(g.combo > 1 ? 'combo' : 'match');
  // powers carried by the vanished balls
  for (const r of run) if (r.power) {
    g.events.push('power');
    if (r.power === 'slow') g.slow = 7;
    else if (r.power === 'reverse') g.reverse = 2.6;
    else if (r.power === 'bomb') { const [bx, by] = at(g.track, r.s); g.bursts.push({ x: bx, y: by, c: -1, t: 0 }); for (let k = b.length - 1; k >= 0; k--) { const [x, y] = at(g.track, b[k].s); if (Math.hypot(x - bx, y - by) < 95) { g.bursts.push({ x, y, c: b[k].c, t: 0 }); b.splice(k, 1); g.score += 10; } } }
  }
  return true;
}

export function step(g: Game, dt: number) {
  g.t += dt; g.phaseT += dt; g.cooldown = Math.max(0, g.cooldown - dt);
  for (const x of g.bursts) x.t += dt;
  g.bursts = g.bursts.filter((x) => x.t < 0.5);
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter((p) => p.t < 1.2);
  if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
  const T = g.track;
  switch (g.phase) {
    case 'ready': if (g.phaseT > 1.2) { g.phase = 'play'; g.phaseT = 0; } return;
    case 'lose': {
      // the chain pours into the sanctum
      for (const b of g.balls) b.s += 600 * dt;
      g.balls = g.balls.filter((b) => b.s < T.total + 40);
      if (g.phaseT > 2.2) { g.lives--; if (g.lives <= 0) { g.phase = 'over'; g.phaseT = 0; g.events.push('over'); } else { const n = newGame(g.diff, g.rs, g.level, g.cycle, g.score, g.lives); Object.assign(g, n); } }
      return;
    }
    case 'clear': if (g.phaseT > 2.5) { const lv = (g.level + 1) % LEVELS.length, cy = g.cycle + (g.level + 1 >= LEVELS.length ? 1 : 0), n = newGame(g.diff, g.rs, lv, cy, g.score, g.lives); Object.assign(g, n); g.events.push('level'); } return;
    case 'over': return;
  }
  // the chain: the back pushes, gaps with matching ends close up, near the end it slows a little
  const front = g.balls[0], danger = front ? front.s / T.total : 0;
  const v = g.speed * (g.rush > 0 ? 6 : 1) * (g.slow > 0 ? 0.4 : 1) * (danger > 0.82 && g.rush <= 0 ? 0.75 : 1);
  g.rush = Math.max(0, g.rush - dt); g.slow = Math.max(0, g.slow - dt);
  if (g.reverse > 0) {
    // the whole chain rolls back together
    g.reverse = Math.max(0, g.reverse - dt);
    for (const b of g.balls) b.s -= g.speed * 2.2 * dt;
  } else if (g.balls.length) {
    const before = segments(g), segOf = new Int32Array(g.balls.length);
    before.forEach((sg, k) => sg.forEach((i) => (segOf[i] = k)));
    for (const i of before[before.length - 1]) g.balls[i].s += v * dt;
    // a group whose rear ball matches the ball across the gap rolls back to meet it
    for (let k = 0; k < before.length - 1; k++) {
      const a = before[k], bseg = before[k + 1];
      if (g.balls[a[a.length - 1]].c === g.balls[bseg[0]].c) for (const i of a) g.balls[i].s -= Math.max(130, g.speed * 4.5) * dt;
    }
    // balls pushed into the ones ahead push them on; two groups that meet are checked for a run at the join
    let met = -1;
    for (let i = g.balls.length - 2; i >= 0; i--) {
      const a = g.balls[i], b = g.balls[i + 1];
      if (a.s < b.s + D + 0.5) { if (segOf[i] !== segOf[i + 1] && met < 0) met = i; a.s = b.s + D; }
    }
    if (met >= 0 && g.phase === 'play') resolve(g, met, false);
  }
  // new balls roll in from the start
  while (g.spawned < g.quota && g.reverse <= 0 && (!g.balls.length || g.balls[g.balls.length - 1].s >= D)) {
    const tail = g.balls[g.balls.length - 1];
    g.balls.push(newBall(g, tail ? tail.s - D : 0));
  }
  if (g.reverse > 0) { const n0 = g.balls.length; g.balls = g.balls.filter((b) => b.s > -D * 2); if (g.balls.length < n0) g.spawned -= n0 - g.balls.length; }
  for (const b of g.balls) { b.shown += (b.s - b.shown) * Math.min(1, dt * 18); if (b.fly < 1) b.fly = Math.min(1, b.fly + dt * 12); }
  // shots fly, and either join the chain or leave the screen
  for (let k = g.shots.length - 1; k >= 0; k--) {
    const sh = g.shots[k];
    const n = Math.ceil((Math.hypot(sh.vx, sh.vy) * dt) / (R * 0.6));
    let hit = -1;
    for (let j = 0; j < n && hit < 0; j++) {
      sh.x += (sh.vx * dt) / n; sh.y += (sh.vy * dt) / n;
      for (let i = 0; i < g.balls.length; i++) { const [x, y] = at(T, g.balls[i].s); if (g.balls[i].s > 0 && (x - sh.x) ** 2 + (y - sh.y) ** 2 < (D * 0.92) ** 2) { hit = i; break; } }
    }
    if (hit >= 0) { g.shots.splice(k, 1); insert(g, hit, sh); continue; }
    if (sh.x < -40 || sh.y < -40 || sh.x > W + 40 || sh.y > H + 40) { g.shots.splice(k, 1); g.events.push('miss'); }
  }
  // the end of the track, or the end of the chain
  if (g.balls.length && g.balls[0].s >= T.total) { g.phase = 'lose'; g.phaseT = 0; g.shots.length = 0; g.events.push('lose'); return; }
  // the wheel never holds a colour that has gone from the chain (cleared, rolled off the start, or a new chain)
  recolor(g);
  if (g.spawned >= g.quota && !g.balls.length && g.phase === 'play') {
    const bonus = 1000 + g.level * 250; g.score += bonus; g.pops.push({ x: W / 2, y: H / 2, text: `+${bonus}`, t: 0 });
    g.phase = 'clear'; g.phaseT = 0; g.shots.length = 0; g.events.push('clear');
  }
}
/** a shot joins the chain beside the ball it hit, on the side it came in; the chain in front makes room */
function insert(g: Game, hit: number, sh: Shot) {
  const T = g.track, hb = g.balls[hit], [hx, hy, ang] = at(T, hb.s);
  const ahead = (sh.x - hx) * Math.cos(ang) + (sh.y - hy) * Math.sin(ang) > 0;
  const idx = ahead ? hit : hit + 1, s = ahead ? hb.s + D : hb.s;
  g.balls.splice(idx, 0, { id: g.nextId++, s, c: sh.c, power: null, shown: s, born: g.t, fly: 0, fx: sh.x, fy: sh.y });
  for (let i = idx + 1; i < g.balls.length && !ahead && i === idx + 1; i++) g.balls[i].s = Math.min(g.balls[i].s, s - D);
  for (let i = idx - 1; i >= 0; i--) if (g.balls[i].s < g.balls[i + 1].s + D) g.balls[i].s = g.balls[i + 1].s + D;
  g.events.push('insert');
  g.combo = 0;
  resolve(g, idx, true);
}
function recolor(g: Game) {
  const have = new Set(g.balls.map((b) => b.c));
  if (!have.size) return;
  if (!have.has(g.cur)) g.cur = pickColor(g);
  if (!have.has(g.next)) g.next = pickColor(g);
}
/** how far the front of the chain has come, 0..1 */
export const danger = (g: Game) => (g.balls.length ? g.balls[0].s / g.track.total : 0);
