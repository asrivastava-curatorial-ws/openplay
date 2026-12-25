/** Ulka — rocks, drift and a small ship. Plain data, 60 steps a second, everything wraps round. */
import { rng, type Seeded } from '../../core/rng';

export const W = 1280, H = 800, SIZES = [15, 28, 50];
export type RockK = 'stone' | 'ice' | 'metal' | 'ember';
export type PowerK = 'teen' | 'tez' | 'kavach' | 'dheere' | 'kiran' | 'bam' | 'life';
export const POWERS: Record<PowerK, { name: string; col: string; text: string }> = {
  teen: { name: 'Triple', col: '#ffd23f', text: 'three shots at once' }, tez: { name: 'Rapid', col: '#ff9f1c', text: 'a quicker gun' }, kavach: { name: 'Shield', col: '#4cc9f0', text: 'takes one hit' }, dheere: { name: 'Slow', col: '#b388ff', text: 'everything else slows down' },
  kiran: { name: 'Ray', col: '#ff4d6d', text: 'shots go right through' }, bam: { name: 'Blast', col: '#ffffff', text: 'breaks everything on the screen' }, life: { name: 'Ship', col: '#7ee787', text: 'one more ship' },
};
export interface Body { x: number; y: number; vx: number; vy: number }
export interface Ship extends Body { a: number; on: boolean; dead: number; safe: number; cool: number; teen: number; tez: number; kiran: number; shield: number; lives: number; score: number; next: number; jump: number; held: boolean; hyper: boolean; fired: number; hit: number }
export interface Rock extends Body { r: number; s: number; k: RockK; hp: number; rot: number; spin: number; seed: number; flash: number }
export interface Bullet extends Body { t: number; who: number; thru: boolean; hits: number[] }
export interface Kite extends Body { small: boolean; t: number; gun: number; hp: number; turn: number }
export interface Rahu extends Body { hp: number; max: number; plates: number[]; a: number; t: number; gun: number; flash: number }
export interface Game extends Seeded { new: boolean; co: boolean; t: number; wave: number; ships: Ship[]; rocks: Rock[]; shots: Bullet[]; bad: Bullet[]; kites: Kite[]; boss: Rahu | null; drops: (Body & { k: PowerK; t: number })[]; slow: number; rest: number; kiteIn: number; over: number; done: boolean; ev: { k: string; x: number; y: number; n?: number; c?: string }[]; r: ReturnType<typeof rng>; id: number }
export interface Input { left?: boolean; right?: boolean; thrust?: boolean; fire?: boolean; hyper?: boolean; /** sticks: turn towards this angle */ to?: number }

const wrap = (b: Body) => { if (b.x < -60) b.x += W + 120; else if (b.x > W + 60) b.x -= W + 120; if (b.y < -60) b.y += H + 120; else if (b.y > H + 60) b.y -= H + 120; };
export const gap = (a: Body, b: Body): [number, number] => { let x = b.x - a.x, y = b.y - a.y; const w = W + 120, h = H + 120; if (x > w / 2) x -= w; if (x < -w / 2) x += w; if (y > h / 2) y -= h; if (y < -h / 2) y += h; return [x, y]; };
const far = (a: Body, b: Body) => Math.hypot(...gap(a, b));
const ship = (n: number, co: boolean): Ship => ({ x: W / 2 + (co ? (n ? 70 : -70) : 0), y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, on: false, dead: 0, safe: 150, cool: 0, teen: 0, tez: 0, kiran: 0, shield: 0, lives: 3, score: 0, next: 10000, jump: 0, held: false, hyper: false, fired: 0, hit: 0 });

export function newGame(seed: number, o: { modern: boolean; co?: boolean }): Game { const g = { seed, new: o.modern, co: !!o.co, t: 0, wave: 0, ships: o.co ? [ship(0, true), ship(1, true)] : [ship(0, false)], rocks: [], shots: [], bad: [], kites: [], boss: null, drops: [], slow: 0, rest: 60, kiteIn: 900, over: 0, done: false, ev: [], id: 1 } as unknown as Game; g.r = rng(g); return g; }
const say = (g: Game, k: string, b: { x: number; y: number }, n?: number, c?: string) => g.ev.push({ k, x: b.x, y: b.y, n, c });
export function rock(g: Game, x: number, y: number, s: number, k: RockK, vx?: number, vy?: number): Rock { const a = g.r.f() * 6.283, v = (30 + g.r.f() * 45 + g.wave * 2.5) * (k === 'ice' ? 1.5 : k === 'metal' ? 0.75 : 1) * (s === 2 ? 1 : s === 1 ? 1.5 : 2.1), q: Rock = { x, y, vx: vx ?? Math.cos(a) * v, vy: vy ?? Math.sin(a) * v, r: SIZES[s], s, k, hp: k === 'metal' ? 1 + s : 1, rot: g.r.f() * 6, spin: (g.r.f() - 0.5) * 1.6, seed: g.id++, flash: 0 }; g.rocks.push(q); return q; }
function wave(g: Game) {
  g.wave++; say(g, 'wave', { x: W / 2, y: H / 2 }, g.wave);
  if (g.new && g.wave % 5 === 0) { const n = g.wave / 5; g.boss = { x: W / 2, y: -90, vx: 40, vy: 30, hp: 26 + n * 14, max: 26 + n * 14, plates: Array(8).fill(2 + n), a: 0, t: 0, gun: 120, flash: 0 }; for (let i = 0; i < 2; i++) rock(g, g.r.f() * W, i ? H + 50 : -50, 2, 'stone'); say(g, 'boss', g.boss); return; }
  const n = Math.min(12, 3 + g.wave), kinds: RockK[] = !g.new ? ['stone'] : g.wave < 2 ? ['stone'] : g.wave < 3 ? ['stone', 'stone', 'ice'] : g.wave < 4 ? ['stone', 'ice', 'ember'] : ['stone', 'stone', 'ice', 'ember', 'metal'];
  for (let i = 0; i < n; i++) { const side = g.r.int(4), x = side === 0 ? -50 : side === 1 ? W + 50 : g.r.f() * W, y = side === 2 ? -50 : side === 3 ? H + 50 : side > 1 ? 0 : g.r.f() * H; rock(g, x, y, 2, kinds[g.r.int(kinds.length)]); }
}
function points(g: Game, who: number, n: number, at: Body) { const s = g.ships[who]; if (!s) return; s.score += n; if (s.score >= s.next) { s.next += 15000; s.lives++; say(g, 'life', at); } }
export function smash(g: Game, q: Rock, who: number, hard = false) {
  if (!g.rocks.includes(q)) return; if (!hard && --q.hp > 0) { q.flash = 0.15; say(g, 'clang', q); return; }
  g.rocks.splice(g.rocks.indexOf(q), 1); points(g, who, [100, 50, 20][q.s] * (q.k === 'metal' ? 3 : q.k === 'stone' ? 1 : 2), q); say(g, 'crack', q, q.s, q.k);
  if (q.s > 0) for (let i = 0; i < (q.k === 'ice' ? 3 : 2); i++) { const a = g.r.f() * 6.283, v = (50 + g.r.f() * 70 + g.wave * 3) * (q.s === 2 ? 1 : 1.5); rock(g, q.x + Math.cos(a) * q.r * 0.4, q.y + Math.sin(a) * q.r * 0.4, q.s - 1, q.k, q.vx * 0.5 + Math.cos(a) * v, q.vy * 0.5 + Math.sin(a) * v); }
  if (q.k === 'ember') { say(g, 'burst', q, 110); for (const o of g.rocks.slice()) if (o.k !== 'ember' || o.s >= q.s) { if (far(o, q) < 100 + o.r && o.s <= q.s && g.r.f() < 0.75 && o.k !== 'ember') smash(g, o, who, true); } for (const s of g.ships) if (!s.dead && !s.safe && far(s, q) < 62) crash(g, s); }
  if (g.new && q.s < 2 && g.drops.length < 3 && g.r.f() < 0.075) drop(g, q);
}
function drop(g: Game, at: Body) { const all: PowerK[] = ['teen', 'teen', 'tez', 'tez', 'kavach', 'kavach', 'dheere', 'kiran', 'kiran', 'bam', 'life'], k = all[g.r.int(all.length)]; g.drops.push({ x: at.x, y: at.y, vx: (g.r.f() - 0.5) * 60, vy: (g.r.f() - 0.5) * 60, k, t: 600 }); }
function crash(g: Game, s: Ship) { if (s.dead || s.safe) return; if (s.shield) { s.shield = 0; s.safe = 60; say(g, 'shield', s); return; } s.lives--; s.dead = 110; s.teen = s.tez = s.kiran = 0; say(g, 'die', s); }

function fly(g: Game, s: Ship, i: Input, n: number) {
  const dt = 1 / 60;
  if (s.dead) { if (--s.dead > 0 || s.lives <= 0) { if (s.dead <= 0) s.dead = 1; return; } const c = { x: W / 2 + (g.co ? (n ? 70 : -70) : 0), y: H / 2, vx: 0, vy: 0 }; if (g.rocks.some((q) => far(q, c) < q.r + 90) && s.held !== true && s.jump++ < 240) { s.dead = 1; return; } Object.assign(s, c, { dead: 0, safe: 150, a: -Math.PI / 2, jump: 0 }); say(g, 'warp', s); return; }
  if (s.safe) s.safe--; if (s.cool) s.cool--; if (s.teen) s.teen--; if (s.tez) s.tez--; if (s.kiran) s.kiran--;
  if (i.to !== undefined) { const d = Math.atan2(Math.sin(i.to - s.a), Math.cos(i.to - s.a)); s.a += Math.max(-0.13, Math.min(0.13, d)); } else { if (i.left) s.a -= 4.3 * dt; if (i.right) s.a += 4.3 * dt; }
  s.on = !!i.thrust; if (s.on) { s.vx += Math.cos(s.a) * 430 * dt; s.vy += Math.sin(s.a) * 430 * dt; } const f = Math.exp(-(s.on ? 0.55 : 0.4) * dt); s.vx *= f; s.vy *= f; const v = Math.hypot(s.vx, s.vy); if (v > 520) { s.vx *= 520 / v; s.vy *= 520 / v; } s.x += s.vx * dt; s.y += s.vy * dt; wrap(s);
  const mine = g.shots.filter((b) => b.who === n).length;
  if (i.fire && !s.cool && (g.new || !s.held) && mine < (g.new ? 26 : 4)) { s.cool = g.new ? (s.tez ? 6 : 12) : 3; s.held = true; s.fired++; for (const k of s.teen ? [-0.16, 0, 0.16] : [0]) { const a = s.a + k; g.shots.push({ x: s.x + Math.cos(a) * 18, y: s.y + Math.sin(a) * 18, vx: Math.cos(a) * 640 + s.vx * 0.4, vy: Math.sin(a) * 640 + s.vy * 0.4, t: 62, who: n, thru: s.kiran > 0, hits: [] }); } say(g, 'fire', s, n); } if (!i.fire) s.held = false;
  if (i.hyper && !s.hyper) { s.hyper = true; say(g, 'warp', s); let best = [W / 2, H / 2], bd = -1; for (let k = 0; k < (g.new ? 12 : 2); k++) { const p = { x: 60 + g.r.f() * (W - 120), y: 60 + g.r.f() * (H - 120), vx: 0, vy: 0 }, d = Math.min(...g.rocks.map((q) => far(q, p) - q.r), 999); if (d > bd) { bd = d; best = [p.x, p.y]; } } s.x = best[0]; s.y = best[1]; s.vx = s.vy = 0; say(g, 'warp', s); } if (!i.hyper) s.hyper = false;
}
export function step(g: Game, ins: Input[]) {
  if (g.done) return; g.t++; const dt = 1 / 60, m = g.slow > 0 ? 0.4 : 1; if (g.slow) g.slow--;
  g.ships.forEach((s, n) => fly(g, s, ins[n] ?? {}, n));
  if (g.ships.every((s) => s.lives <= 0)) { if (++g.over > 150) g.done = true; }
  for (const b of g.shots) { b.x += b.vx * dt; b.y += b.vy * dt; b.t--; wrap(b); } for (const b of g.bad) { b.x += b.vx * dt * m; b.y += b.vy * dt * m; b.t -= m; wrap(b); }
  for (const q of g.rocks) { q.x += q.vx * dt * m; q.y += q.vy * dt * m; q.rot += q.spin * dt * m; q.flash = Math.max(0, q.flash - dt); wrap(q); }
  for (const d of g.drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.t--; wrap(d); } g.drops = g.drops.filter((d) => d.t > 0);
  // kites: the big one wanders, the small one aims
  if (!g.boss && g.wave && --g.kiteIn <= 0) { const small = g.r.f() < Math.min(0.75, g.wave * 0.09), left = g.r.f() < 0.5; g.kites.push({ x: left ? -50 : W + 50, y: 80 + g.r.f() * (H - 160), vx: (left ? 1 : -1) * (small ? 165 : 115), vy: 0, small, t: 0, gun: 60, hp: 1, turn: 40 }); g.kiteIn = Math.max(420, 1250 - g.wave * 60); say(g, 'kite', { x: 0, y: 0 }, small ? 1 : 0); }
  const live = g.ships.filter((s) => !s.dead && s.lives > 0);
  for (const k of g.kites) { k.t += m; k.x += k.vx * dt * m; k.y += k.vy * dt * m; if ((k.turn -= m) <= 0) { k.turn = 50 + g.r.f() * 60; k.vy = (g.r.int(3) - 1) * 95; } if (k.y < 30) k.vy = 90; if (k.y > H - 30) k.vy = -90; if ((k.gun -= m) <= 0 && live.length) { k.gun = k.small ? 62 : 85; const s = live[g.r.int(live.length)], [dx, dy] = gap(k, s), a = k.small ? Math.atan2(dy + s.vy * 0.4, dx + s.vx * 0.4) + (g.r.f() - 0.5) * Math.max(0.08, 0.5 - g.wave * 0.03) : g.r.f() * 6.283; g.bad.push({ x: k.x, y: k.y, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, t: 100, who: -1, thru: false, hits: [] }); say(g, 'spit', k); } }
  g.kites = g.kites.filter((k) => (k.vx > 0 ? k.x < W + 70 : k.x > -70));
  const B = g.boss;
  if (B) {
    B.t += m; B.a += (0.6 + (1 - B.hp / B.max)) * dt * m; B.flash = Math.max(0, B.flash - dt); const s = live[0]; if (s) { const [dx, dy] = gap(B, s), d = Math.hypot(dx, dy) || 1; B.vx += (dx / d) * 26 * dt * m; B.vy += (dy / d) * 26 * dt * m; } const v = Math.hypot(B.vx, B.vy); if (v > 85) { B.vx *= 85 / v; B.vy *= 85 / v; } B.x += B.vx * dt * m; B.y += B.vy * dt * m; wrap(B);
    if ((B.gun -= m) <= 0) { B.gun = Math.max(55, 130 - g.wave * 2 - (1 - B.hp / B.max) * 45); const n = 6 + Math.floor((1 - B.hp / B.max) * 6), o = g.r.f() * 6; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283; g.bad.push({ x: B.x + Math.cos(a) * 60, y: B.y + Math.sin(a) * 60, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, t: 170, who: -1, thru: false, hits: [] }); } say(g, 'spit', B); if (g.rocks.length < 5) rock(g, B.x, B.y, 1, 'stone'); }
  }
  // what the shots meet
  for (const b of g.shots) {
    if (b.t <= 0) continue;
    for (const q of g.rocks) if (!b.hits.includes(q.seed) && far(b, q) < q.r + 3) { b.hits.push(q.seed); if (g.ships[b.who]) g.ships[b.who].hit++; smash(g, q, b.who); if (!b.thru) { b.t = 0; break; } }
    if (b.t > 0) for (const k of g.kites) if (far(b, k) < (k.small ? 17 : 27)) { b.t = 0; k.hp = 0; points(g, b.who, k.small ? 1000 : 200, k); say(g, 'crack', k, 1, 'kite'); if (g.new) drop(g, k); break; }
    if (B && b.t > 0) { const [dx, dy] = gap(B, b), d = Math.hypot(dx, dy); if (d < 84 && d > 58) { const i = Math.floor((((Math.atan2(dy, dx) - B.a) / 6.283) % 1 + 1) % 1 * 8); if (B.plates[i] > 0) { B.plates[i]--; b.t = 0; say(g, 'clang', b); if (!B.plates[i]) { points(g, b.who, 150, b); say(g, 'crack', b, 0, 'metal'); } } } else if (d < 40) { b.t = 0; B.hp -= b.thru ? 2 : 1; B.flash = 0.12; say(g, 'clang', b); if (B.hp <= 0) { points(g, b.who, 5000, B); say(g, 'boom', B, 220); for (let i = 0; i < 3; i++) drop(g, { ...B, x: B.x + (i - 1) * 50 }); g.boss = null; g.bad = []; break; } } }
  }
  g.kites = g.kites.filter((k) => k.hp > 0); g.shots = g.shots.filter((b) => b.t > 0);
  for (const s of live) {
    if (s.dead) continue; for (const d of g.drops) if (far(s, d) < 34) { d.t = 0; say(g, 'power', s, 0, d.k); if (d.k === 'teen' || d.k === 'tez' || d.k === 'kiran') s[d.k] = 720; else if (d.k === 'kavach') s.shield = 1; else if (d.k === 'dheere') g.slow = 420; else if (d.k === 'life') s.lives++; else { say(g, 'boom', s, 900); for (const q of g.rocks.slice()) if (q.s > 0) smash(g, q, g.ships.indexOf(s), true); else smash(g, q, g.ships.indexOf(s), true); g.bad = []; if (g.boss) g.boss.hp = Math.max(1, g.boss.hp - 8); } points(g, g.ships.indexOf(s), 50, s); }
    if (s.safe) continue;
    for (const q of g.rocks) if (far(s, q) < q.r * 0.9 + 9) { const was = s.shield; crash(g, s); smash(g, q, g.ships.indexOf(s), true); if (!was) break; }
    for (const b of g.bad) if (!s.dead && b.t > 0 && far(s, b) < 13) { b.t = 0; crash(g, s); }
    for (const k of g.kites) if (!s.dead && far(s, k) < (k.small ? 25 : 34)) { k.hp = 0; crash(g, s); say(g, 'crack', k, 1, 'kite'); } if (B && !s.dead && far(s, B) < 92) crash(g, s);
  }
  g.kites = g.kites.filter((k) => k.hp > 0); g.bad = g.bad.filter((b) => b.t > 0); g.drops = g.drops.filter((d) => d.t > 0);
  if (!g.rocks.length && !g.kites.length && !g.boss && !g.over) { if (--g.rest <= 0) { g.rest = 100; wave(g); } } else if (g.wave) g.rest = 100;
}
/** a computer pilot: for the title picture and the tests */
export function pilot(g: Game, n: number): Input {
  const s = g.ships[n]; if (!s || s.dead) return {}; let best: Body | null = null, bd = 1e9; const all: (Body & { r: number })[] = [...g.rocks, ...g.kites.map((k) => ({ ...k, r: 20 })), ...(g.boss ? [{ ...g.boss, r: 80 }] : [])], i: Input = {};
  let px = 0, py = 0, fear = 0; for (const q of [...all, ...g.bad.map((b) => ({ ...b, r: 4 }))]) { const [dx, dy] = gap(s, q), d = Math.hypot(dx, dy) - q.r, rx = q.vx - s.vx, ry = q.vy - s.vy, near = -(dx * rx + dy * ry) / (rx * rx + ry * ry + 1), t = Math.max(0, Math.min(1.1, near)), c = Math.hypot(dx + rx * t, dy + ry * t) - q.r; if (d < bd && q.r > 5) { bd = d; best = q; } if (c < 34 && t < 1.1) { const w = (1.3 - t) / Math.max(12, d); px -= dx * w; py -= dy * w; fear = Math.max(fear, 1.2 - t); } }
  for (const d of g.drops) if (far(s, d) < 260 && fear < 0.4) { const [dx, dy] = gap(s, d); px += dx; py += dy; fear = 0.6; }
  if (fear > 0.45) { i.to = Math.atan2(py, px); const d = Math.atan2(Math.sin(i.to - s.a), Math.cos(i.to - s.a)); i.thrust = Math.abs(d) < 0.9; i.fire = g.t % 8 < 4; if (fear > 1.12 && bd < 26 && g.t % 40 === 0) i.hyper = true; return i; }
  if (best) { const [dx, dy] = gap(s, best), t = Math.hypot(dx, dy) / 640; i.to = Math.atan2(dy + (best.vy - s.vy * 0.6) * t, dx + (best.vx - s.vx * 0.6) * t); const d = Math.atan2(Math.sin(i.to - s.a), Math.cos(i.to - s.a)); i.fire = Math.abs(d) < 0.12 && g.t % 8 < 4; if (bd > 420 && Math.abs(d) < 0.3) i.thrust = Math.hypot(s.vx, s.vy) < 120; } return i;
}
