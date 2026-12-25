/** Topchi — a turn-by-turn artillery duel. The state is plain data; a shot is worked out by fly(), a pure
 *  function that also tells the picture what happened when, so host, guests and undo all see the same. */
import type { Action, Level, TurnEngine } from '../../core/types';
import { rng } from '../../core/rng';

export const W = 1200, H = 640, CELL = 4, N = W / CELL + 1, GRAV = 330, R = 20;
export type WeaponK = keyof typeof WEAPONS;
export interface Weapon { name: string; text: string; r: number; dmg: number; n?: number; col: string; kind: 'shell' | 'split' | 'roll' | 'bounce' | 'dig' | 'dirt' | 'fountain' | 'home' | 'bolt' | 'flow' | 'raid' | 'spiral' | 'self' | 'jump' | 'fan'; tier: 1 | 2 | 3 }
export const WEAPONS = {
  gola: { name: 'Gola', text: 'The plain cannonball. Never runs out.', r: 34, dmg: 21.1, col: '#3b3148', kind: 'shell', tier: 1 },
  badagola: { name: 'Bada Gola', text: 'A much bigger one.', r: 62, dmg: 32.2, col: '#d7263d', kind: 'shell', tier: 3 },
  teen: { name: 'Teen Tirkat', text: 'Three shells side by side.', r: 27, dmg: 14.9, n: 3, col: '#2a9d8f', kind: 'fan', tier: 1 },
  laddu: { name: 'Laddu', text: 'Rolls downhill after it lands.', r: 42, dmg: 27.3, col: '#f4a127', kind: 'roll', tier: 1 },
  gend: { name: 'Tappa Gend', text: 'Bounces three times, with a bang each time.', r: 28, dmg: 14.9, n: 3, col: '#e4572e', kind: 'bounce', tier: 1 },
  chuha: { name: 'Chuha', text: 'Digs through the hill and goes off inside.', r: 50, dmg: 29.8, col: '#8d99ae', kind: 'dig', tier: 2 },
  mitti: { name: 'Mitti Bomb', text: 'Drops a heap of earth. Bury them, or build a wall.', r: 66, dmg: 0, col: '#a8643a', kind: 'dirt', tier: 1 },
  anaar: { name: 'Anaar', text: 'A fountain of sparks wherever it lands.', r: 20, dmg: 9.3, n: 9, col: '#ffd166', kind: 'fountain', tier: 2 },
  kabutar: { name: 'Kabutar', text: 'A pigeon with a parcel. Turns towards the nearest rival.', r: 34, dmg: 21.1, col: '#cfd8e3', kind: 'home', tier: 3 },
  bijli: { name: 'Bijli', text: 'Lightning strikes where the marker lands.', r: 22, dmg: 28.5, col: '#9be8ff', kind: 'bolt', tier: 2 },
  imli: { name: 'Imli Ras', text: 'Sour juice that runs downhill and eats the paint.', r: 9, dmg: 3.4, n: 16, col: '#7cb518', kind: 'flow', tier: 2 },
  hawai: { name: 'Hawai Hamla', text: 'Calls five parcels from the sky.', r: 28, dmg: 15.5, n: 5, col: '#577590', kind: 'raid', tier: 3 },
  jalebi: { name: 'Jalebi', text: 'Flies in loops. Hard to judge, sweet when it hits.', r: 48, dmg: 31, col: '#ff9f1c', kind: 'spiral', tier: 2 },
  nariyal: { name: 'Nariyal', text: 'Breaks open at the top of its flight.', r: 28, dmg: 15.5, n: 5, col: '#7f5539', kind: 'split', tier: 2 },
  phawda: { name: 'Phawda', text: 'Takes away a whole hilltop and hardly hurts.', r: 96, dmg: 6.2, col: '#adb5bd', kind: 'shell', tier: 1 },
  chhoo: { name: 'Chhoo Mantar', text: 'You reappear where it lands.', r: 0, dmg: 0, col: '#c77dff', kind: 'jump', tier: 1 },
  dhaal: { name: 'Dhaal', text: 'A shield that takes the next 45 points of damage.', r: 0, dmg: 0, col: '#48cae4', kind: 'self', tier: 1 },
  chai: { name: 'Cutting Chai', text: 'Mends 30 points.', r: 0, dmg: 0, col: '#c08552', kind: 'self', tier: 1 },
} satisfies Record<string, Weapon>;
export const WK = Object.keys(WEAPONS) as WeaponK[];
export const wep = (k: WeaponK) => WEAPONS[k] as Weapon;

export interface Gun { x: number; hp: number; shield: number; ang: number; pow: number; fuel: number; bag: Partial<Record<WeaponK, number>>; w: WeaponK; team: number; score: number; wins: number; skin: number }
export interface Shot { n: number; seat: number; w: WeaponK; a: number; p: number; wind: number; ground: number[]; guns: Gun[]; dur: number }
export interface S { seed: number; np: number; teams: number; land: LandK; guns: Gun[]; ground: number[]; turn: number; wind: number; gusts: number; walls: 'open' | 'wrap' | 'bounce'; round: number; rounds: number; phase: 'aim' | 'fly' | 'between' | 'over'; shot: Shot | null; n: number; lastWin: number; order: number }
export type LandK = 'chai' | 'kabaad' | 'chhat' | 'jantar' | 'baoli' | 'junction';

// ------------------------------------------------------------------ the ground
/** height of the ground above the bottom at x */
export const top = (g: number[], x: number) => { const q = Math.max(0, Math.min(N - 1, x / CELL)), i = Math.min(N - 2, Math.floor(q)), f = q - i; return g[i] * (1 - f) + g[i + 1] * f; };
export const slope = (g: number[], x: number) => Math.atan2(top(g, x + 9) - top(g, x - 9), 18);
function hills(r: ReturnType<typeof rng>, land: LandK): number[] {
  const base = 150 + r.f() * 90, waves = Array.from({ length: 5 }, (_, i) => [(0.6 + r.f()) * (i + 1), r.f() * 6.283, (land === 'chai' ? 95 : land === 'junction' ? 45 : 75) / (i + 1) ** 0.85] as const), g: number[] = [];
  for (let i = 0; i < N; i++) { const t = (i / (N - 1)) * 6.283; let h = base; for (const [f, p, a] of waves) h += Math.sin(t * f + p) * a; g.push(Math.max(50, Math.min(410, h))); }
  // flat roofs and steps for the towns, a deep middle for the stepwell
  if (land === 'chhat' || land === 'junction') { const w = land === 'chhat' ? 17 : 25; for (let i = 0; i < N; i += w) { const h = Math.round(g[Math.min(N - 1, i + 4)] / 22) * 22; for (let k = i; k < Math.min(N, i + w); k++) g[k] = h; } }
  if (land === 'baoli') for (let i = 0; i < N; i++) { const d = Math.abs(i - N / 2) / (N / 2); g[i] = 90 + Math.floor((d * 300) / 30) * 30 + (g[i] - base) * 0.18; }
  return g.map((h) => Math.round(h * 10) / 10);
}
/** takes a round bite out of the ground (or adds a heap); loose earth falls straight down */
function bite(g: number[], x: number, y: number, r: number, add = false): number[] {
  const o = g.slice(), a = Math.max(0, Math.ceil((x - r) / CELL)), b = Math.min(N - 1, Math.floor((x + r) / CELL));
  for (let i = a; i <= b; i++) {
    const dx = i * CELL - x, h = Math.sqrt(r * r - dx * dx);
    if (add) { o[i] = Math.min(H - 130, Math.max(o[i], Math.min(o[i] + h * 1.15, y + h))); continue; }
    const hi = Math.min(o[i], y + h), lo = Math.max(6, y - h); if (hi > lo) o[i] -= hi - lo;
  }
  return o.map((h) => Math.round(h * 10) / 10);
}

// ------------------------------------------------------------------ a shot
export interface Track { t0: number; pts: number[]; w: WeaponK; small?: boolean }
export interface Bang { t: number; x: number; y: number; r: number; w: WeaponK; kind: 'boom' | 'bolt' | 'dirt' | 'juice' | 'puff' | 'shield' | 'chai' }
export interface Flight { tracks: Track[]; bangs: Bang[]; grounds: { t: number; g: number[] }[]; hits: { t: number; seat: number; dmg: number; x: number; y: number }[]; moves: { t: number; seat: number; x: number }[]; dur: number; ground: number[]; guns: Gun[] }
export const muzzle = (g: number[], u: Gun, a: number): [number, number] => { const s = slope(g, u.x), y = top(g, u.x), q = (a * Math.PI) / 180, bx = u.x - Math.sin(s) * 19, by = y + Math.cos(s) * 19; return [bx + Math.cos(q) * 32, by + Math.sin(q) * 32]; };
export const SPEED = 7.8;
export function fly(ground: number[], guns0: Gun[], seat: number, w: WeaponK, a: number, p: number, wind: number, walls: S['walls'], teams: boolean, seed: number): Flight {
  const d = wep(w), r = rng({ seed }), F: Flight = { tracks: [], bangs: [], grounds: [], hits: [], moves: [], dur: 0, ground, guns: guns0.map((u) => ({ ...u, bag: { ...u.bag } })) }, me = F.guns[seat];
  const dt = 1 / 60, alive = (u: Gun) => u.hp > 0;
  const hurt = (t: number, i: number, dmg: number) => {
    const u = F.guns[i]; if (!alive(u) || dmg <= 0) return; let left = dmg; if (u.shield > 0) { const k = Math.min(u.shield, left); u.shield -= k; left -= k; } left = Math.round(left);
    if (left <= 0) { F.hits.push({ t, seat: i, dmg: 0, x: u.x, y: top(F.ground, u.x) }); return; }
    const real = Math.min(u.hp, left); u.hp -= real; F.hits.push({ t, seat: i, dmg: real, x: u.x, y: top(F.ground, u.x) });
    if (i === seat || (teams && u.team === me.team)) me.score -= Math.round(real / 2); else me.score += real;
  };
  const settle = (t: number, before: number[]) => { F.grounds.push({ t, g: F.ground }); F.guns.forEach((u, i) => { if (!alive(u)) return; const fall = top(before, u.x) - top(F.ground, u.x); if (fall > 34) hurt(t + 0.3, i, (fall - 34) * 0.22); }); };
  const boom = (t: number, x: number, y: number, q = d.r, dmg = d.dmg, kind: Bang['kind'] = 'boom') => {
    F.bangs.push({ t, x, y, r: q, w, kind });
    F.guns.forEach((u, i) => { const uy = top(F.ground, u.x) + 11, far = Math.max(0, Math.hypot(u.x - x, uy - y) - R); if (far < q) hurt(t, i, dmg * (1 - (far / q) * 0.72)); });
    const before = F.ground; F.ground = bite(F.ground, x, y, q); settle(t, before);
  };
  const hit = (x: number, y: number, own: boolean) => { for (let i = 0; i < F.guns.length; i++) { const u = F.guns[i]; if (!alive(u) || (own && i === seat)) continue; if (Math.hypot(u.x - x, top(F.ground, u.x) + 14 - y) < R) return i; } return -1; };
  /** flies one thing until it meets something; returns where, when and how fast */
  const loose = (t0: number, x: number, y: number, vx: number, vy: number, o: { small?: boolean; home?: boolean; spin?: boolean; apex?: boolean; safe?: number; /** seconds in which it cannot hit any cart */ clear?: number; g?: number; wind?: number } = {}) => {
    const pts = [x, y]; let t = t0, bx = x, by = y, k = 0; const mine = o.safe ?? 0.12;
    for (; k < 60 * 14; k++) {
      vx += wind * (o.wind ?? 1) * dt; vy -= GRAV * (o.g ?? 1) * dt;
      if (o.home && vy < 40) { let q: Gun | null = null, best = 1e9; F.guns.forEach((u, i) => { if (!alive(u) || i === seat || (teams && u.team === me.team)) return; const f = Math.hypot(u.x - bx, top(F.ground, u.x) - by); if (f < best) { best = f; q = u; } }); if (q) { const u = q as Gun, ang = Math.atan2(top(F.ground, u.x) + 14 - by, u.x - bx), sp = Math.hypot(vx, vy), now = Math.atan2(vy, vx), turn = Math.max(-1, Math.min(1, Math.atan2(Math.sin(ang - now), Math.cos(ang - now)) / 0.06)) * 1.9 * dt; vx = Math.cos(now + turn) * sp; vy = Math.sin(now + turn) * sp; } }
      bx += vx * dt; by += vy * dt; t += dt; let X = bx, Y = by;
      if (o.spin) { const f = (t - t0) * 9, m = Math.min(26, (t - t0) * 60); X += Math.cos(f) * m; Y += Math.sin(f) * m; }
      if (walls === 'wrap') { if (bx < 0) bx += W; if (bx > W) bx -= W; X = ((X % W) + W) % W; } else if (walls === 'bounce' && (bx < 4 || bx > W - 4)) { bx = Math.max(4, Math.min(W - 4, bx)); vx *= -0.85; }
      if (k % 2 === 0) pts.push(X, Y);
      if (o.apex && vy < 0) { F.tracks.push({ t0, pts, w, small: o.small }); return { t, x: X, y: Y, vx, vy, how: 'apex' as const, who: -1 }; }
      if (X < -300 || X > W + 300 || Y < -40) { F.tracks.push({ t0, pts, w, small: o.small }); return { t, x: X, y: Y, vx, vy, how: 'gone' as const, who: -1 }; }
      const who = X >= 0 && X <= W && t - t0 >= (o.clear ?? 0) ? hit(X, Y, t - t0 < mine) : -1;
      if (who >= 0 || (X >= 0 && X <= W && Y <= top(F.ground, X))) { pts.push(X, Y); F.tracks.push({ t0, pts, w, small: o.small }); return { t, x: X, y: Math.max(4, Y), vx, vy, how: who >= 0 ? ('gun' as const) : ('land' as const), who }; }
    }
    F.tracks.push({ t0, pts, w, small: o.small }); return { t, x: bx, y: by, vx, vy, how: 'gone' as const, who: -1 };
  };
  const [mx, my] = muzzle(ground, me, a), q = (a * Math.PI) / 180, v = p * SPEED, vx = Math.cos(q) * v, vy = Math.sin(q) * v;
  const end: number[] = [0.6];
  const land = (e: ReturnType<typeof loose>, f: () => void) => { end.push(e.t + 0.9); if (e.how !== 'gone') f(); };
  switch (d.kind) {
    case 'self': if (w === 'dhaal') { me.shield = 45; F.bangs.push({ t: 0.1, x: me.x, y: top(ground, me.x), r: 30, w, kind: 'shield' }); } else { me.hp = Math.min(100, me.hp + 30); F.bangs.push({ t: 0.1, x: me.x, y: top(ground, me.x), r: 30, w, kind: 'chai' }); } end.push(1.3); break;
    case 'shell': case 'home': case 'spiral': { const e = loose(0, mx, my, vx, vy, { home: d.kind === 'home', spin: d.kind === 'spiral' }); land(e, () => boom(e.t, e.x, e.y)); break; }
    case 'fan': { const es = [-1, 0, 1].map((k) => { const z = q + k * 0.07; return loose(0, mx, my, Math.cos(z) * v, Math.sin(z) * v); }).sort((x, y) => x.t - y.t); for (const e of es) land(e, () => boom(e.t, e.x, Math.min(e.y, top(F.ground, e.x) + 14))); break; }
    case 'split': { const e = loose(0, mx, my, vx, vy, { apex: vy > 0 }); if (e.how !== 'apex') { land(e, () => boom(e.t, e.x, e.y)); break; } F.bangs.push({ t: e.t, x: e.x, y: e.y, r: 12, w, kind: 'puff' }); const es = Array.from({ length: d.n! }, (_, k) => loose(e.t, e.x, e.y, e.vx + (k - (d.n! - 1) / 2) * 38, 30 + (k % 2) * 25, { small: true })).sort((x, y) => x.t - y.t); for (const z of es) land(z, () => boom(z.t, z.x, Math.min(z.y, top(F.ground, z.x) + 14))); break; }
    case 'bounce': { let e = loose(0, mx, my, vx, vy); for (let k = 0; k < d.n!; k++) { let more = false; land(e, () => { boom(e.t, e.x, e.y); more = e.how === 'land'; }); if (!more || k === d.n! - 1) break; const s = slope(F.ground, e.x), nx = -Math.sin(s), ny = Math.cos(s), dot = e.vx * nx + e.vy * ny; e = loose(e.t, e.x, top(F.ground, e.x) + 3, (e.vx - 2 * dot * nx) * 0.62, Math.max(130, (e.vy - 2 * dot * ny) * 0.62), { safe: 0 }); } break; }
    case 'roll': { const e = loose(0, mx, my, vx, vy); land(e, () => {
      if (e.how === 'gun') { boom(e.t, e.x, e.y); return; }
      let x = e.x, u = e.vx * 0.5, t = e.t; const pts = [x, top(F.ground, x) + 6];
      for (let k = 0; k < 60 * 7; k++) { const s = slope(F.ground, x); u += -Math.sin(s) * GRAV * 1.1 * dt; u *= 0.9945; x += u * Math.cos(s) * dt; t += dt; if (k % 2 === 0) pts.push(x, top(F.ground, x) + 6); if (x < 2 || x > W - 2 || hit(x, top(F.ground, x) + 8, false) >= 0 || (Math.abs(u) < 5 && Math.abs(s) < 0.1)) break; }
      F.tracks.push({ t0: e.t, pts, w }); boom(t, Math.max(2, Math.min(W - 2, x)), top(F.ground, x) + 5); end.push(t + 0.9); }); break; }
    case 'dig': { const e = loose(0, mx, my, vx, vy); land(e, () => {
      if (e.how === 'gun') { boom(e.t, e.x, e.y); return; }
      const sp = Math.hypot(e.vx, e.vy); let x = e.x, y = e.y, t = e.t, k = 0; const pts = [x, y], ux = (e.vx / sp) * 170, uy = Math.min(-20, (e.vy / sp) * 170);
      for (; k < 60; k++) { x += ux * dt; y = Math.max(8, y + uy * dt * (1 - k / 60)); t += dt; pts.push(x, y); if (x < 3 || x > W - 3 || (k > 6 && (y > top(F.ground, x) + 2 || hit(x, y, false) >= 0))) break; }
      F.tracks.push({ t0: e.t, pts, w }); boom(t, x, y); end.push(t + 0.9); }); break; }
    case 'dirt': { const e = loose(0, mx, my, vx, vy); land(e, () => { const b = F.ground; F.bangs.push({ t: e.t, x: e.x, y: e.y, r: d.r, w, kind: 'dirt' }); F.ground = bite(F.ground, e.x, e.y, d.r, true); settle(e.t, b); }); break; }
    case 'fountain': { const e = loose(0, mx, my, vx, vy); land(e, () => { boom(e.t, e.x, e.y, 24, 10); const y = top(F.ground, e.x) + 4, es = Array.from({ length: d.n! }, (_, k) => loose(e.t + 0.08 + k * 0.05, e.x, y, (k - (d.n! - 1) / 2) * 34 + (r.f() - 0.5) * 22, 260 + r.f() * 80, { small: true, safe: 0, clear: 0.5, wind: 0.6 })).sort((a1, b1) => a1.t - b1.t); for (const z of es) land(z, () => boom(z.t, z.x, Math.min(z.y, top(F.ground, z.x) + 8))); }); break; }
    case 'bolt': { const e = loose(0, mx, my, vx, vy); land(e, () => { const t = e.t + 0.55; F.bangs.push({ t, x: e.x, y: top(F.ground, e.x), r: d.r, w, kind: 'bolt' }); boom(t, e.x, top(F.ground, e.x)); boom(t + 0.05, e.x, top(F.ground, e.x), d.r * 0.8, 6); end.push(t + 0.9); }); break; }
    case 'raid': { const e = loose(0, mx, my, vx, vy); land(e, () => { const es = Array.from({ length: d.n! }, (_, k) => loose(e.t + 0.5 + k * 0.14, e.x + (k - (d.n! - 1) / 2) * 34, H + 30, 0, -120, { small: true, safe: 0, wind: 0.4 })).sort((a1, b1) => a1.t - b1.t); for (const z of es) land(z, () => boom(z.t, z.x, Math.min(z.y, top(F.ground, z.x) + 8))); }); break; }
    case 'flow': { const e = loose(0, mx, my, vx, vy); land(e, () => {
      F.bangs.push({ t: e.t, x: e.x, y: e.y, r: 14, w, kind: 'juice' });
      for (let k = 0; k < d.n!; k++) { let x = e.x + (k - d.n! / 2) * 1.6, t = e.t + k * 0.05, u = e.vx * 0.06 + (k - d.n! / 2) * 7; const pts = [x, top(F.ground, x) + 3], t0 = t; let who = -1; for (let j = 0; j < 150; j++) { const s = slope(F.ground, x); u += -Math.sin(s) * 300 * dt; u *= 0.985; x = Math.max(1, Math.min(W - 1, x + u * dt)); t += dt; if (j % 2 === 0) pts.push(x, top(F.ground, x) + 3); who = hit(x, top(F.ground, x) + 8, false); if (who >= 0) break; } F.tracks.push({ t0, pts, w, small: true }); if (who >= 0) hurt(t, who, d.dmg); F.bangs.push({ t, x, y: top(F.ground, x), r: d.r, w, kind: 'juice' }); const b = F.ground; F.ground = bite(F.ground, x, top(F.ground, x), d.r); settle(t, b); end.push(t + 0.5); } }); break; }
    case 'jump': { const e = loose(0, mx, my, vx, vy); land(e, () => { let x = Math.max(24, Math.min(W - 24, e.x)); for (const u of F.guns) if (u !== me && alive(u) && Math.abs(u.x - x) < 40) x = u.x + (x < u.x ? -42 : 42); me.x = Math.max(24, Math.min(W - 24, x)); F.moves.push({ t: e.t, seat, x: me.x }); F.bangs.push({ t: e.t, x: me.x, y: top(F.ground, me.x) + 12, r: 26, w, kind: 'puff' }); }); break; }
  }
  // earth on somebody's head is shrugged off: guns stand on top of the ground, always
  F.dur = Math.max(...end); F.ground = F.ground.map((h) => Math.max(6, h)); return F;
}

// ------------------------------------------------------------------ the match
const LANDS: LandK[] = ['chai', 'kabaad', 'chhat', 'jantar', 'baoli', 'junction'];
function deal(r: ReturnType<typeof rng>, wild: boolean): Partial<Record<WeaponK, number>> {
  const bag: Partial<Record<WeaponK, number>> = {}, give = (k: WeaponK, n = 1) => { bag[k] = (bag[k] ?? 0) + n; };
  if (!wild) { for (const k of WK) if (k !== 'gola') give(k, wep(k).tier === 3 ? 1 : 2); return bag; }
  const by = (t: number) => r.shuffle(WK.filter((k) => k !== 'gola' && wep(k).tier === t)); by(1).slice(0, 4).forEach((k) => give(k, 2)); by(2).slice(0, 4).forEach((k) => give(k)); by(3).slice(0, 1).forEach((k) => give(k)); return bag;
}
function begin(s: S, wild: boolean, pick: string): S {
  const r = rng(s); s.land = (LANDS.includes(pick as LandK) ? pick : LANDS[r.int(LANDS.length)]) as LandK; s.ground = hills(r, s.land);
  const spots = r.shuffle(Array.from({ length: s.np }, (_, i) => i)); if (s.teams) spots.sort((a, b) => 0 * (a - b));
  s.guns = s.guns.map((u, i) => { const n = s.teams ? (u.team === 0 ? 0 : s.np / 2) + Math.floor(i / 2) : spots[i], gap = (W - 160) / Math.max(1, s.np - 1), x = 80 + n * gap + (r.f() - 0.5) * Math.min(60, gap * 0.4); return { ...u, x: Math.max(40, Math.min(W - 40, x)), hp: 100, shield: 0, fuel: 100, ang: x < W / 2 ? 55 : 125, pow: 60, w: 'gola', bag: deal(r, wild) }; });
  // a level place for everybody
  for (const u of s.guns) { const i = Math.round(u.x / CELL), h = s.ground[i]; for (let k = Math.max(0, i - 5); k <= Math.min(N - 1, i + 5); k++) s.ground[k] = h; }
  s.turn = (s.round + r.int(s.np)) % s.np; s.order = 1; gust(s); s.phase = 'aim'; s.shot = null; return s;
}
const gust = (s: S) => { const r = rng(s); s.wind = s.gusts ? Math.round((r.f() * 2 - 1) * s.gusts) : 0; };
export const sides = (s: S) => { const set = new Set<number>(); s.guns.forEach((u, i) => { if (u.hp > 0) set.add(s.teams ? u.team : i); }); return set; };
const copy = (s: S): S => ({ ...s, guns: s.guns.map((u) => ({ ...u, bag: { ...u.bag } })) });
export const has = (u: Gun, k: WeaponK) => k === 'gola' || (u.bag[k] ?? 0) > 0;
export const canGo = (s: S, seat: number, d: number) => { const u = s.guns[seat], x = u.x + d * 12; return u.fuel >= 6 && x > 20 && x < W - 20 && Math.abs(top(s.ground, x) - top(s.ground, u.x)) < 26 && !s.guns.some((o, i) => i !== seat && o.hp > 0 && Math.abs(o.x - x) < 30); };
const fireAct = (w: WeaponK, a: number, p: number): Action => ({ k: 'fire', w, a, p, path: ['@fire'], label: `Fire ${wep(w).name}` });

export const engine: TurnEngine<S> = {
  setup: (o) => {
    const teams = o.options.teams && o.players % 2 === 0 && o.players >= 4 ? 1 : 0;
    const s: S = { seed: o.seed, np: o.players, teams, land: 'chai', guns: Array.from({ length: o.players }, (_, i) => ({ x: 0, hp: 100, shield: 0, ang: 60, pow: 60, fuel: 100, bag: {}, w: 'gola' as WeaponK, team: teams ? i % 2 : i, score: 0, wins: 0, skin: i })), ground: [], turn: 0, wind: 0, gusts: o.options.wind ?? 40, walls: o.options.walls ?? 'open', round: 1, rounds: o.options.rounds ?? 3, phase: 'aim', shot: null, n: 0, lastWin: -1, order: 1 };
    (s as any).wild = o.options.bag !== 'all'; (s as any).pick = o.options.land ?? 'any'; return begin(s, (s as any).wild, (s as any).pick);
  },
  toAct: (s) => (s.phase === 'aim' ? [s.turn] : []),
  legal: (s, seat) => {
    if (s.phase !== 'aim' || seat !== s.turn) return []; const u = s.guns[seat], out: Action[] = [];
    for (const w of WK) if (has(u, w)) for (const d of [-20, 0, 20]) out.push(fireAct(w, Math.max(5, Math.min(175, u.ang + d)), Math.max(10, Math.min(100, u.pow + d / 2))));
    for (const d of [-1, 1]) if (canGo(s, seat, d)) out.push({ k: 'go', d, path: [d < 0 ? '@left' : '@right'], label: d < 0 ? 'Drive left' : 'Drive right' });
    return out;
  },
  valid: (s, a, seat) => {
    if (s.phase !== 'aim' || seat !== s.turn || !a) return null;
    if (a.k === 'go') return (a.d === 1 || a.d === -1) && canGo(s, seat, a.d) ? { k: 'go', d: a.d } : null;
    if (a.k !== 'fire' || !WK.includes(a.w) || !has(s.guns[seat], a.w) || !Number.isFinite(a.a) || !Number.isFinite(a.p)) return null;
    return { k: 'fire', w: a.w, a: Math.round(Math.max(0, Math.min(180, a.a))), p: Math.round(Math.max(5, Math.min(100, a.p))) };
  },
  apply: (s0, a, seat) => {
    const s = copy(s0), u = s.guns[seat];
    if (a.k === 'go') { u.x += a.d * 12; u.fuel -= 6; return s; }
    const w = a.w as WeaponK; u.ang = a.a; u.pow = a.p; u.w = w; if (w !== 'gola') { u.bag[w]!--; if (!u.bag[w]) { delete u.bag[w]; } }
    const seed = (s.seed ^ (s.n * 7919)) >>> 0, f = fly(s.ground, s.guns, seat, w, a.a, a.p, s.wind, s.walls, !!s.teams, seed);
    s.n++; s.shot = { n: s.n, seat, w, a: a.a, p: a.p, wind: s.wind, ground: s.ground, guns: s.guns, dur: f.dur }; (s.shot as any).seed = seed; s.phase = 'fly'; if (!has(u, w)) u.w = 'gola'; return s;
  },
  pause: (s) => (s.phase === 'fly' ? s.shot!.dur * 1000 + 250 : 3600),
  advance: (s0) => {
    const s = copy(s0);
    if (s.phase === 'between') { s.round++; return begin(s, (s as any).wild, (s as any).pick); }
    const q = s.shot!, f = replay(s); s.ground = f.ground; s.guns = f.guns.map((u) => ({ ...u, w: has(u, u.w) ? u.w : 'gola' })); void q;
    const up = sides(s);
    if (up.size <= 1 || s.n > 400) {
      const w = [...up][0] ?? -1; s.lastWin = w; s.guns.forEach((u, i) => { if ((s.teams ? u.team : i) === w) { u.wins++; u.score += 50; } }); const need = Math.ceil((s.rounds + 1) / 2), best = Math.max(...s.guns.map((u) => u.wins));
      s.phase = s.round >= s.rounds || (best >= need && s.np === 2) ? 'over' : 'between'; return s;
    }
    let t = s.turn; do t = (t + 1) % s.np; while (s.guns[t].hp <= 0); s.turn = t; s.order++; gust(s); s.phase = 'aim'; return s;
  },
  result: (s) => { if (s.phase !== 'over') return null; const v = s.guns.map((u) => u.wins * 1000 + u.score), b = Math.max(...v), t = s.teams ? [0, 1].map((k) => s.guns.filter((u) => u.team === k).reduce((n, u) => n + u.wins * 1000 + u.score, 0)) : null; return { winners: t ? s.guns.flatMap((u, i) => (t[u.team] === Math.max(...t) ? [i] : [])) : v.flatMap((x, i) => (x === b ? [i] : [])), scores: s.guns.map((u) => u.score), text: s.rounds > 1 ? `Rounds won: ${s.guns.map((u) => u.wins).join(' · ')}` : undefined }; },
  bot: (s, seat, level) => think(s, seat, level),
};
export const replay = (s: S) => { const q = s.shot!; return fly(q.ground, q.guns, q.seat, q.w, q.a, q.p, q.wind, s.walls, !!s.teams, (q as any).seed); };

// ------------------------------------------------------------------ the computer
/** Tries many plain shots in its head, keeps the ones that land near a rival, works out the best of them
 *  with real weapons, and then shakes a little according to its strength. */
export function think(s: S, seat: number, level: Level): Action {
  const u = s.guns[seat], r = rng({ seed: (s.seed ^ (s.n * 104729) ^ (seat * 31 + level)) >>> 0 }), foe = s.guns.filter((o, i) => i !== seat && o.hp > 0 && !(s.teams && o.team === u.team));
  if (!foe.length) return fireAct('gola', 90, 100);
  if (u.hp < 45 && level > 1) { if (has(u, 'chai') && u.hp <= 70 && r.f() < 0.5) return fireAct('chai', u.ang, u.pow); if (has(u, 'dhaal') && !u.shield && r.f() < 0.6) return fireAct('dhaal', u.ang, u.pow); }
  const aims: { a: number; p: number; d: number; o: Gun }[] = [];
  for (let a = 12; a <= 168; a += level === 1 ? 8 : 4) for (let p = 28; p <= 100; p += level === 1 ? 5 : 3) {
    let [x, y] = muzzle(s.ground, u, a), vx = Math.cos((a * Math.PI) / 180) * p * SPEED, vy = Math.sin((a * Math.PI) / 180) * p * SPEED;
    for (let k = 0; k < 420; k++) { vx += s.wind / 30; vy -= GRAV / 30; x += vx / 30; y += vy / 30; if (s.walls === 'wrap') x = ((x % W) + W) % W; else if (s.walls === 'bounce') { if (x < 4 || x > W - 4) { x = Math.max(4, Math.min(W - 4, x)); vx *= -0.85; } } else if (x < 0 || x > W) break; if (y <= top(s.ground, x)) break; }
    if (x < 0 || x > W || Math.abs(x - u.x) < 46) continue; for (const o of foe) { const d = Math.hypot(o.x - x, (top(s.ground, o.x) - y) * 0.6); if (d < 150) aims.push({ a, p, d, o }); }
  }
  aims.sort((x, y) => x.d - y.d); const bag = WK.filter((k) => has(u, k) && !['self', 'jump'].includes(wep(k).kind) && k !== 'phawda' && k !== 'mitti');
  let best = -1e9, act = fireAct('gola', u.x < W / 2 ? 60 : 120, 70);
  const tries = level === 1 ? 5 : level === 2 ? 14 : 30;
  for (let i = 0; i < Math.min(tries, aims.length); i++) {
    const q = aims[Math.floor(i * (level === 3 ? 1 : 1.6)) % aims.length];
    for (const w of level === 1 ? [bag[r.int(bag.length)]] : [bag[i % bag.length], bag[(i * 7 + 3) % bag.length], 'gola' as WeaponK]) for (const [da, dp] of level === 3 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
      const f = fly(s.ground, s.guns, seat, w, q.a + da, Math.min(100, q.p + dp), s.wind, s.walls, !!s.teams, (s.seed ^ (s.n * 7919)) >>> 0); let v = 0;
      f.guns.forEach((o, k) => { const lost = s.guns[k].hp - o.hp, friend = k === seat || (s.teams && o.team === u.team); v += friend ? -lost * 1.5 - (o.hp <= 0 ? 60 : 0) : lost + (o.hp <= 0 ? 45 : 0); }); v -= q.d * 0.05 + (w === 'gola' ? 0 : 4 * wep(w).tier - 3);
      if (v > best) { best = v; act = fireAct(w, q.a + da, Math.min(100, q.p + dp)); }
    }
  }
  if (best < 1 && level > 1 && u.fuel >= 6 && r.f() < 0.35) { const d = foe[0].x > u.x ? 1 : -1; if (canGo(s, seat, d)) return { k: 'go', d, path: [d < 0 ? '@left' : '@right'], label: d < 0 ? 'Drive left' : 'Drive right' }; }
  const z = level === 1 ? 9 : level === 2 ? 4.5 : 1.7, j = () => (r.f() + r.f() - 1) * z; act.a = Math.round(Math.max(3, Math.min(177, act.a + j()))); act.p = Math.round(Math.max(10, Math.min(100, act.p + j()))); return act;
}
