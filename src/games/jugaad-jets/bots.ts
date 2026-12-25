/** Jugaad Jets — the computer players and the creatures of the Night Siege. A robot looks around a few
 *  times a second, decides what it wants (a fight, a crate, the kite, a quiet corner), finds a way
 *  there, and then works the same buttons a person has: sticks, trigger, bat, bombs. It only knows
 *  what it could see, reacts late and aims badly in proportion to its strength. */
import { CREATURES, GADGETS, GK, LAUNCHERS, SKILL, type LauncherK, type TapeK } from './data';
import { cast, clear, dist, findPath, normal, type Pt } from './field';
import { GRAV, REACH, REST, boom, foes, hurt, magOf, maxHp, maxSteam, setBrains, smoky, trainDue, viewOf, type Beast, type Bomb, type Crate, type Game, type Held, type Input, type Robot } from './engine';

type GoalK = 'crate' | 'fight' | 'roam' | 'kite' | 'flee';
interface Mind {
  think: number;
  goal: { k: GoalK; x: number; y: number; id: number; t: number } | null;
  path: Pt[]; at: number; pathT: number; gx: number; gy: number;
  /** who it is after: a robot id, or −(creature id) */
  foe: number; seen: number; lost: number; lx: number; ly: number; vis: boolean;
  err: number; want: number; errT: number;
  trig: number; hold: boolean;
  side: number; sideT: number; hop: number; hopT: number;
  rest: boolean; full: boolean;
  chkT: number; cx: number; cy: number; shake: number; shakeX: number;
  tossT: number; tossA: number | null; batT: number; swapT: number;
  bored: Map<number, number>;
  /** how long it has been standing at a crate it cannot make up its mind about */
  idle: number;
  grudge: number;
}
const mindOf = (g: Game, r: Robot): Mind => (r.mind ??= {
  think: g.f() * 0.2, goal: null, path: [], at: 0, pathT: 0, gx: 0, gy: 0, foe: NaN, seen: 0, lost: 9, lx: 0, ly: 0, vis: false, err: 0, want: 0, errT: 0, trig: 0, hold: false, side: 1, sideT: 0, hop: 0, hopT: 0,
  rest: false, full: false, chkT: 1, cx: r.x, cy: r.y, shake: 0, shakeX: 0, tossT: 1 + g.f() * 2, tossA: null, batT: 0, swapT: 0, bored: new Map(), idle: 0, grudge: -1,
} as Mind);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface Target { x: number; y: number; vx: number; vy: number; id: number; r: number; hp: number }
const asTarget = (o: Robot): Target => ({ x: o.x, y: o.y, vx: o.vx, vy: o.vy, id: o.id, r: 14, hp: o.hp });
const asBeast = (b: Beast): Target => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, id: -b.id, r: CREATURES[b.k].r, hp: b.hp });
const lookup = (g: Game, id: number): Target | null => {
  if (Number.isNaN(id)) return null;
  if (id < 0) { const b = g.beasts.find((q) => q.id === -id); return b ? asBeast(b) : null; }
  const o = g.crew[id];
  return o && o.dead <= 0 && !o.gone ? asTarget(o) : null;
};

/** how much a launcher is worth to somebody who has nothing */
const WORTH: Record<LauncherK, number> = { goti: 10, nutbolt: 52, soda: 46, stapler: 60, pichkari: 62, rocket: 72, chakri: 50, bijli: 54, mirchi: 48, charkha: 74 };
const worth = (h: { k: LauncherK; tape: TapeK | null } | null) => (h ? WORTH[h.k] + (h.tape ? 14 : 0) : 0);
/** how well a launcher suits a distance, 0…1 */
export function suits(h: Held | null, d: number): number {
  if (!h || (h.ammo <= 0 && h.spare === 0)) return 0;
  const [lo, best, hi] = LAUNCHERS[h.k].range, k = h.tape === 'lens' ? 1.25 : 1;
  if (d > hi * k) return 0.05;
  const q = d < lo ? 0.45 : d < best ? 1 : 1 - ((d - best) / (hi * k - best)) * 0.65;
  return q * (0.5 + worth(h) / 150) * (h.ammo <= 0 ? 0.6 : 1);
}

/** the danger of being on the tracks when the express is close */
const onTracks = (g: Game, y: number) => { const tr = g.w.def.train; return !!tr && y > tr.y - 34; };
const trainNear = (g: Game) => { const tr = g.w.def.train; if (!tr) return false; const due = trainDue(tr, g.t), len = (g.w.def.w + tr.len) / tr.speed; return due < 3.6 || (g.t > tr.first && tr.every - due < len + 0.2); };

function goTo(g: Game, r: Robot, m: Mind, x: number, y: number, force = false) {
  if (!force && m.pathT > 0 && Math.hypot(x - m.gx, y - m.gy) < 70 && m.at < m.path.length) return;
  m.gx = x; m.gy = y; m.pathT = 0.9 + g.f() * 0.5; m.at = 0;
  const danger = trainNear(g);
  m.path = findPath(g.w.nav, r.x, r.y, x, y, danger ? (_x, py) => (onTracks(g, py) ? 14 : 0) : undefined) ?? [];
}

/** work the stick and the jets along the path; true when it has arrived */
function follow(g: Game, r: Robot, m: Mind, inp: Input): boolean {
  if (m.at >= m.path.length) return true;
  const f = g.w.f, open = (p: Pt) => clear(f, r.x, r.y + 12, p[0], p[1] + 8, 11) && clear(f, r.x, r.y - 12, p[0], p[1] - 8, 11);
  // cut corners: head for the furthest point it can fly to in a straight line
  let best = m.at;
  for (let i = m.at; i < Math.min(m.path.length, m.at + 9); i++) { if (Math.hypot(m.path[i][0] - r.x, m.path[i][1] - r.y) < 30) best = Math.min(m.path.length, i + 1); else if (open(m.path[i])) best = i; }
  m.at = best;
  if (m.at >= m.path.length) return true;
  const [wx, wy] = m.path[m.at], dx = wx - r.x, dy = wy - r.y, full = maxSteam(g, r);
  // how far it has to climb before the path levels out
  let climb = 0;
  for (let i = m.at; i < Math.min(m.path.length, m.at + 14); i++) climb = Math.max(climb, r.y - m.path[i][1]);
  if (r.steam < 9 && g.rules.steam !== 0 && r.boost <= 0) m.rest = true;
  if (r.ground && climb > 90 && r.steam < Math.min(full * 0.92, climb * 0.17 + 18) && g.rules.steam !== 0 && r.boost <= 0) m.rest = true;
  if (m.rest && r.steam > Math.min(full * 0.9, Math.max(45, climb * 0.17 + 18))) m.rest = false;
  if (Math.abs(dx) > 7) inp.mx = Math.sign(dx) * Math.min(1, Math.abs(dx) / 34 + 0.25);
  if (m.rest) {
    if (r.ground) { if (dy < -40) inp.mx = 0; return false; }
    // gliding down to a rest: keep off the jets unless it is falling into nothing
    if (r.vy > 420 && r.steam > 3) inp.up = true;
    return false;
  }
  const falling = r.vy > 40, far = Math.abs(dx) > 46;
  if (dy < -14) inp.up = true;
  else if (!r.ground && falling && far && dy < 34 && cast(f, r.x + Math.sign(dx) * 30, r.y, r.x + Math.sign(dx) * 30, r.y + 90, 4) >= 1) inp.up = true;
  if (dy > 26 && Math.abs(dx) < 54) { if (r.plank >= 0) inp.down = true; else if (!r.ground && dy > 130) inp.down = true; }
  // brake before landing on something harmful, and steer round the edge of the ledge it stands on
  if (r.ground && r.plank < 0 && dy > 40 && Math.abs(dx) < 16) inp.mx = (m.side || 1) * 0.8;
  return false;
}

/** the angle that lobs a gadget onto a point, or null when it is out of reach */
export function lobAngle(g: Game, dx: number, dy: number, high: boolean, v = 640): number | null {
  const G = GRAV * g.rules.gravity, x = Math.abs(dx), y = -dy, q = v ** 4 - G * (G * x * x + 2 * y * v * v);
  if (q < 0 || x < 8) return null;
  const t = Math.atan2(v * v + (high ? 1 : -1) * Math.sqrt(q), G * x);
  return dx < 0 ? Math.PI + t : -t;
}

/** weigh up the crates it knows about */
function bestCrate(g: Game, r: Robot, m: Mind, safe: boolean): { c: Crate; v: number } | null {
  let best: Crate | null = null, bv = 0;
  const cur = r.slots[r.cur], other = r.slots[1 - r.cur], mine = Math.max(worth(cur), worth(other)), hurtBy = 1 - r.hp / maxHp(r), danger = trainNear(g);
  for (const c of g.crates) {
    if (c.chute && c.y < 100) continue;
    if ((m.bored.get(c.id) ?? 0) > g.t || (danger && onTracks(g, c.y))) continue;
    const it = c.item, d = Math.hypot(c.x - r.x, (c.y - r.y) * 1.25);
    let v = 0;
    if (it.t === 'oil') v = hurtBy > 0.3 ? 60 + hurtBy * 190 : 0;
    else if (it.t === 'tawa') v = r.shield < 25 ? 52 : 0;
    else if (it.t === 'steam') v = r.boost < 1 ? 18 : 0;
    else if (it.t === 'gadget') v = r.gad[it.k] < GADGETS[it.k].max ? 26 : 0;
    else if (it.t === 'tape') v = cur && cur.k !== 'goti' && !cur.tape ? 46 : cur && !cur.tape ? 16 : 0;
    else { const same = r.slots.find((h) => h?.k === it.k), w = worth(it), low = Math.min(worth(cur), worth(other)); v = same ? (same.spare >= 0 && same.spare < LAUNCHERS[it.k].spare * 0.6 ? 56 : 0) : !other ? w * 1.25 : mine < 20 ? w * 1.25 : w > low + 8 ? w * (low < 20 ? 0.8 : 0.45) : 0; }
    v = (v * 420) / (d + 230);
    if (safe && it.t === 'oil') v *= 2;
    if (v > bv) { bv = v; best = c; }
  }
  return best ? { c: best, v: bv } : null;
}

function decide(g: Game, r: Robot, m: Mind) {
  const sk = SKILL[r.ai - 1], f = g.w.f, siege = g.rules.mode === 'siege', reach = 940 * viewOf(r) + 120, k = g.kite;
  // who can it see?
  let foe: Target | null = null, bs = Infinity, vis = false;
  const list: Target[] = siege ? g.beasts.map(asBeast) : g.crew.filter((o) => o.dead <= 0 && foes(g, r, o)).map(asTarget);
  for (const o of list) {
    const d = Math.hypot(o.x - r.x, o.y - r.y), v = d < reach && (clear(f, r.x, r.y - 8, o.x, o.y - 6) || clear(f, r.x, r.y - 8, o.x, o.y - 18)) && !smoky(g, r.x, r.y, o.x, o.y);
    let s = d * (v ? 1 : 2.4) + (o.id === m.foe ? -140 : 0) + (o.id === m.grudge ? -120 : 0) + o.hp * 0.8;
    if (k && k.by === o.id) s -= 700;
    if (siege && o.r < 14 && d < 160) s -= 260;
    if (!v && d > 1500) s += 800;
    if (s < bs) { bs = s; foe = o; vis = v; }
  }
  if (foe) {
    if (foe.id !== m.foe) { m.foe = foe.id; m.seen = 0; }
    m.vis = vis;
    if (vis) { m.lx = foe.x; m.ly = foe.y; m.lost = 0; }
  } else { m.foe = NaN; m.vis = false; }
  const cur = r.slots[r.cur], d = foe ? Math.hypot(foe.x - r.x, foe.y - r.y) : 9999, weak = r.hp < sk.regroup && !siege, armed = worth(cur) > 20 || worth(r.slots[1 - r.cur]) > 20;
  // what does it want?
  const crate = bestCrate(g, r, m, weak), set = (gk: GoalK, x: number, y: number, id = 0, t = 6) => { if (!m.goal || m.goal.k !== gk || m.goal.id !== id) m.goal = { k: gk, x, y, id, t }; else { m.goal.x = x; m.goal.y = y; } };
  if (trainNear(g) && onTracks(g, r.y)) { const e = g.w.def.spawns.filter((p) => !onTracks(g, p[1])).sort((a, b) => Math.hypot(a[0] - r.x, a[1] - r.y) - Math.hypot(b[0] - r.x, b[1] - r.y))[0]; if (e) { set('flee', e[0], e[1], 900, 4); return; } }
  if (k && k.by === r.id) {
    // run with the kite: to the corner furthest from everybody
    if (!m.goal || m.goal.k !== 'flee' || m.goal.t <= 0 || Math.hypot(m.goal.x - r.x, m.goal.y - r.y) < 60) {
      let bp = g.w.def.spawns[0], b = -Infinity;
      for (const p of g.w.def.spawns) { let q = g.f() * 200 - Math.hypot(p[0] - r.x, p[1] - r.y) * 0.3; for (const o of list) q += Math.min(700, Math.hypot(o.x - p[0], o.y - p[1])) * 0.5; if (onTracks(g, p[1])) q -= 600; if (q > b) { b = q; bp = p; } }
      m.goal = { k: 'flee', x: bp[0], y: bp[1], id: 1, t: 7 };
    }
    return;
  }
  if (k && k.by < 0 && (armed || g.t > 12 || Math.hypot(k.x - r.x, k.y - r.y) < 700)) { set('kite', k.x, k.y + 6); return; }
  if (weak && !crate && vis && r.calm < 4) { const e = g.w.def.spawns.reduce((a, p) => (Math.hypot(p[0] - r.x, p[1] - r.y) > 260 && Math.hypot(p[0] - foe!.x, p[1] - foe!.y) - Math.hypot(p[0] - r.x, p[1] - r.y) > Math.hypot(a[0] - foe!.x, a[1] - foe!.y) - Math.hypot(a[0] - r.x, a[1] - r.y) ? p : a), g.w.def.spawns[0]); if (m.goal?.k !== 'flee' || m.goal.t <= 0) m.goal = { k: 'flee', x: e[0], y: e[1], id: 2, t: 4 }; return; }
  const eager = !armed ? 0.3 : weak ? 0.2 : 1;
  if (crate && (crate.v > (vis ? 88 : m.lost < 4 ? 64 : 38) * eager || (crate.v > 8 && !foe))) { set('crate', crate.c.x, crate.c.y, crate.c.id, 7); return; }
  if (foe && (vis || m.lost < 6 || d < 1400 || k?.by === foe.id)) { set('fight', vis || k?.by === foe.id || m.lost > 6 ? foe.x : m.lx, vis || k?.by === foe.id || m.lost > 6 ? foe.y : m.ly, foe.id, 9); return; }
  if (!m.goal || m.goal.k !== 'roam' || m.goal.t <= 0 || Math.hypot(m.goal.x - r.x, m.goal.y - r.y) < 70) {
    const all = [...g.w.def.spots.map((s): Pt => [s[0], s[1]]), ...g.w.def.spawns].filter((p) => !onTracks(g, p[1]) || !trainNear(g)), p = all[Math.floor(g.f() * all.length)];
    m.goal = { k: 'roam', x: p[0], y: p[1], id: 3, t: 11 };
  }
}

function think(g: Game, r: Robot, dt: number): Input {
  const m = mindOf(g, r), sk = SKILL[r.ai - 1], inp: Input = { ...REST, aim: r.aim }, f = g.w.f;
  m.think -= dt; m.pathT -= dt; m.sideT -= dt; m.hopT -= dt; m.hop -= dt; m.tossT -= dt; m.batT -= dt; m.swapT -= dt; m.lost += dt; m.errT -= dt; m.trig -= dt;
  if (m.goal) m.goal.t -= dt;
  if (g.phase !== 'play') return inp;
  if (r.lastBy >= 0 && r.lastT < 0.05) m.grudge = r.lastBy;
  if (m.think <= 0) { m.think = 0.13 + g.f() * 0.1; decide(g, r, m); }
  const foe = lookup(g, m.foe), cur = r.slots[r.cur], L = cur ? LAUNCHERS[cur.k] : null, d = foe ? Math.hypot(foe.x - r.x, foe.y - r.y) : 9999, vis = !!foe && m.vis;
  m.seen = vis ? m.seen + dt : 0;

  // ---- where to go
  const goal = m.goal, bats = g.rules.batsOnly;
  let dance = false;
  if (goal && goal.t <= 0 && goal.k === 'crate') { m.bored.set(goal.id, g.t + 9); m.goal = null; }
  if (goal?.k === 'crate' && !g.crates.some((c) => c.id === goal.id)) m.goal = null;
  if (m.goal) {
    const G = m.goal, [lo, best] = bats ? [0, 20] : L ? [L.range[0], L.range[1]] : [0, 200];
    if (G.k === 'fight' && vis && d < Math.max(best * 1.25, 90) && (d > lo * 0.8 || bats)) dance = !bats;
    if (G.k === 'fight' && bats && d < 150) { inp.mx = Math.sign(foe!.x - r.x); if (foe!.y < r.y - 20 && !m.rest) inp.up = true; if (foe!.y > r.y + 40) inp.down = true; dance = false; m.at = m.path.length; }
    else if (!dance) { goTo(g, r, m, G.x, G.y); if (follow(g, r, m, inp) && G.k !== 'fight') { if (G.k === 'roam' || G.k === 'flee') G.t = 0; else if (G.k === 'crate') { inp.mx = Math.sign(G.x - r.x) * Math.min(1, Math.abs(G.x - r.x) / 20); if (G.y < r.y - 16) inp.up = true; } else if (G.k === 'kite') { inp.mx = Math.sign(G.x - r.x) * Math.min(1, Math.abs(G.x - r.x) / 20); if (G.y < r.y - 6) inp.up = true; } } }
  }
  if (dance && foe && L) {
    // circle, back off, close in; hop now and then to spoil their aim
    const away = Math.sign(r.x - foe.x) || 1, lo = L.range[0], best = L.range[1];
    if (m.sideT <= 0) { m.sideT = 0.45 + g.f() * 1.1; m.side = d < lo * 1.6 ? away : d > best ? -away : g.f() < 0.5 ? 1 : -1; if (g.f() < 0.2) m.side = 0; }
    if (m.side && dist(f, r.x + m.side * 46, r.y) < 12) { m.side = -m.side; m.sideT = 0.7; }
    inp.mx = m.side * (r.ai === 1 ? 0.7 : 1);
    if (r.steam < 14) m.rest = true;
    if (m.rest && r.steam > 58) m.rest = false;
    if (m.hopT <= 0 && !m.rest) { m.hopT = 0.7 + g.f() * (2.2 - sk.dodge * 1.3); m.hop = 0.18 + g.f() * 0.55; }
    if (m.hop > 0 && !m.rest) inp.up = true;
    if (!r.ground && r.vy > 260 && !m.rest && cast(f, r.x, r.y, r.x, r.y + 260, 6) >= 1) inp.up = true;
    if (foe.y < r.y - 150 && !m.rest && g.f() < 0.5) inp.up = true;
    if (foe.y > r.y + 120 && r.plank >= 0 && d > 150) inp.down = true;
  }
  // ---- dodging
  const worry = g.bombs.find((b: Bomb) => b.k === 'sutli' && b.t < 0.2 + sk.dodge * 0.9 && Math.hypot(b.x - r.x, b.y - r.y) < 150 && (b.by === r.id || b.team < 0 || b.team !== r.team));
  const near = worry && Math.hypot(worry.x - r.x, worry.y - r.y) < REACH + 14;
  if (worry && near && r.ai === 3 && r.batCd <= 0 && worry.by !== r.id && foe && m.batT <= 0) { inp.aim = Math.atan2(foe.y - 30 - r.y, foe.x - r.x); if (Math.abs(wrap(Math.atan2(worry.y - r.y, worry.x - r.x) - inp.aim)) < 1.5) { inp.bat = true; m.batT = 1; return inp; } }
  if (worry && sk.dodge > 0.2) { inp.mx = Math.sign(r.x - worry.x) || 1; if (dist(f, r.x + inp.mx * 40, r.y) < 12) inp.mx = -inp.mx; inp.up = r.steam > 6; if (r.ai === 3 && r.dashCd <= 0 && r.steam > 30 && worry.t < 0.35) inp.dash = true; }
  if (sk.dodge > 0.3 && r.dashCd <= 0 && r.steam > 40) for (const s of g.shots) {
    if (s.dmg < 26 || s.by === r.id || (s.team >= 0 && s.team === r.team)) continue;
    const dx = r.x - s.x, dy = r.y - s.y, q = Math.hypot(dx, dy), v = Math.hypot(s.vx, s.vy) || 1;
    if (q < 60 || q / v > 0.3 || (dx * s.vx + dy * s.vy) / (q * v) < 0.985) continue;
    if (g.f() < sk.dodge * 0.35) { inp.dash = true; inp.mx = Math.abs(s.vy) > Math.abs(s.vx) ? (g.f() < 0.5 ? 1 : -1) : 0; inp.up = Math.abs(s.vx) >= Math.abs(s.vy); inp.down = false; }
    break;
  }
  // ---- not getting stuck
  m.chkT -= dt;
  if (m.chkT <= 0) {
    m.chkT = 1.1;
    if (!dance && !m.rest && m.goal && Math.hypot(r.x - m.cx, r.y - m.cy) < 22 && Math.hypot(m.goal.x - r.x, m.goal.y - r.y) > 50) { m.shake = 0.35 + g.f() * 0.5; m.shakeX = g.f() < 0.5 ? 1 : -1; m.path = []; m.at = 0; m.pathT = 0; if (m.goal.k === 'crate' && g.f() < 0.4) { m.bored.set(m.goal.id, g.t + 8); m.goal = null; } else if (m.goal.k !== 'fight') m.goal.t -= 3; }
    m.cx = r.x; m.cy = r.y;
  }
  if (m.shake > 0) { m.shake -= dt; inp.mx = m.shakeX; inp.up = r.steam > 5 && m.shake > 0.15; inp.down = r.plank >= 0 && m.shake < 0.2; }

  // ---- hands: which launcher, where to point it, when to pull
  if (cur && !bats && m.swapT <= 0) {
    m.swapT = 0.5;
    const o = r.slots[1 - r.cur], dd = foe ? d : 400;
    if (o && r.reload <= 0 && suits(o, dd) > suits(cur, dd) * (cur.ammo <= 0 ? 0.8 : 1.4)) { inp.swap = true; m.swapT = 1.6; }
    else if (!vis && cur.ammo < magOf(cur.k, cur.tape) * 0.55 && cur.spare !== 0 && r.reload <= 0 && m.lost > 0.8) inp.reload = true;
  }
  // both hands full: swap to the weaker launcher, then trade it in
  if (r.near >= 0) {
    const c = g.crates.find((q) => q.id === r.near), o = r.slots[1 - r.cur];
    m.idle += dt;
    if (c && c.item.t === 'launcher') { const w = worth(c.item); if (o && worth(o) < worth(cur) && w > worth(o) + 6 && r.reload <= 0) { if (!vis || d > 300) { inp.swap = !(r.prev & 8); m.swapT = 0.9; } } else if (w > worth(cur) + 6) inp.pick = !(r.prev & 16); }
    if (m.idle > 1.1 && c) { m.bored.set(c.id, g.t + 10); if (m.goal?.k === 'crate' && m.goal.id === c.id) m.goal = null; m.idle = 0; }
  } else m.idle = 0;

  if (!foe || (!vis && m.lost > 1.4)) {
    // look where it is going
    const p = m.path[Math.min(m.path.length - 1, m.at + 2)], a = p ? Math.atan2((p[1] - r.y) * 0.5, p[0] - r.x) : r.face > 0 ? 0 : Math.PI;
    inp.aim = r.aim + Math.max(-4 * dt, Math.min(4 * dt, wrap(a - r.aim)));
    return inp;
  }
  const hx = r.x, hy = r.y - 5, sp = !L ? 900 : L.kind === 'arc' ? 1e6 : cur!.k === 'rocket' ? 830 : cur!.k === 'mirchi' ? 330 : L.speed * (cur!.tape === 'lens' ? 1.25 : 1);
  let ax = vis ? foe.x : m.lx, ay = (vis ? foe.y : m.ly) - (foe.r > 30 ? 0 : r.ai === 3 && cur?.k === 'pichkari' ? 15 : 3);
  const T = Math.min(0.9, Math.hypot(ax - hx, ay - hy) / sp);
  if (vis) { ax += foe.vx * T * sk.lead; ay += foe.vy * T * sk.lead * 0.8; }
  if (L) ay -= 0.5 * GRAV * L.grav * g.rules.gravity * T * T;
  // the hand shakes: a new error every so often, worse when surprised or against something quick
  if (m.errT <= 0) { m.errT = 0.22 + g.f() * 0.3; m.want = ((g.f() + g.f() - 1) * sk.err * (1 + 1.6 * Math.exp(-m.seen / 0.7)) * (1 + Math.hypot(foe.vx - r.vx, foe.vy - r.vy) / 900) * Math.PI) / 180; }
  m.err += (m.want - m.err) * Math.min(1, dt * 7);
  const goodA = Math.atan2(ay - hy, ax - hx), a = goodA + m.err, lim = sk.turn * dt;
  inp.aim = r.aim + Math.max(-lim, Math.min(lim, wrap(a - r.aim)));

  // a bat at arm's length
  if (vis && d < REACH + foe.r * 0.6 && r.batCd <= 0 && m.batT <= 0 && m.seen > sk.react * 0.6) { inp.aim = goodA; inp.bat = true; m.batT = bats ? 0.6 : 0.8 + g.f() * (1.6 - sk.trigger); return inp; }
  if (bats) { if (vis && d < 260 && d > 90 && r.dashCd <= 0 && r.steam > 45 && g.f() < 0.03 + sk.dodge * 0.04) { inp.dash = true; inp.mx = Math.sign(foe.x - r.x); inp.up = foe.y < r.y - 40; inp.down = foe.y > r.y + 40; } return inp; }

  // gadgets: over a wall at somebody it just lost, or at a target that stands still
  if (m.tossT <= 0) {
    m.tossT = 1.1 + g.f() * 1.6;
    const k = r.gad.sutli > 0 ? 'sutli' : GK.find((q) => r.gad[q] > 0), hidden = !vis && m.lost > 0.25;
    if (k && g.f() < sk.gadget && d > 150 && d < 560 && (hidden || foe.r > 30 || Math.hypot(foe.vx, foe.vy) < 170 || g.f() < 0.4)) {
      const la = lobAngle(g, (vis ? foe.x + foe.vx * 0.5 : m.lx) - hx, (vis ? foe.y : m.ly) + 10 - hy, hidden);
      if (la !== null && cast(f, hx, hy, hx + Math.cos(la) * 90, hy + Math.sin(la) * 90, 8) >= 1) { inp.aim = la; inp.toss = true; return inp; }
    }
    if (r.gad.dhuan > 0 && m.goal?.k === 'flee' && r.calm < 2) { r.last = 'dhuan'; inp.aim = Math.PI / 2; inp.toss = true; return inp; }
  }
  if (!cur || !L || !vis || r.reload > 0) return inp;
  // the trigger: only when it points about right, in bursts rather than for ever
  const off = Math.abs(wrap(goodA - inp.aim)), wide = Math.atan2(foe.r + 8, Math.max(30, d)) + (L.pellets > 1 ? 0.1 : L.kind === 'arc' ? 0.26 : L.kind === 'cloud' ? 0.16 : 0.02) + (cur.tape === 'magnet' ? 0.14 : 0) + (sk.err * Math.PI) / 420;
  const far = L.range[2] * (cur.tape === 'lens' ? 1.25 : 1);
  if (m.seen < sk.react || d > far * 1.08) return inp;
  if (m.trig <= 0) { m.hold = !m.hold; m.trig = m.hold ? 0.5 + g.f() * 0.9 : (1 - sk.trigger) * (0.4 + g.f() * 0.7) + 0.05; }
  const unsafe = !!L.splash && (d < L.splash[0] * 0.95 || cast(f, hx, hy, hx + Math.cos(inp.aim) * 130, hy + Math.sin(inp.aim) * 130, 5) < 1);
  const mates = r.team >= 0 && !!L.splash && g.crew.some((o) => o !== r && o.team === r.team && o.dead <= 0 && Math.hypot(o.x - foe.x, o.y - foe.y) < 90) && g.rules.friendly;
  if (off < wide && !unsafe && !mates && (m.hold || L.rate < 3)) inp.fire = true;
  // a spinning launcher wants a head start
  if (L.spin && d < far) inp.fire = inp.fire || (r.spin > 0.2 && off < wide * 3) || off < wide * 2;
  return inp;
}

// ------------------------------------------------------------------ creatures
function creature(g: Game, b: Beast, dt: number) {
  const def = CREATURES[b.k], f = g.w.f;
  b.cool -= dt; b.pathT -= dt;
  let to: Robot | null = null, bd = Infinity;
  for (const r of g.crew) { if (r.dead > 0 || r.gone) continue; const d = Math.hypot(r.x - b.x, r.y - b.y); if (d < bd) { bd = d; to = r; } }
  const speed = def.speed * (1 + g.wave * 0.018);
  if (!to) { b.vx *= 1 - dt; b.vy *= 1 - dt; b.x += b.vx * dt; b.y += b.vy * dt; return; }
  const see = clear(f, b.x, b.y, to.x, to.y, 6);
  let tx = to.x, ty = to.y;
  if (b.k !== 'haathi' && !see) {
    if (b.pathT <= 0) { b.pathT = 0.8 + g.f() * 0.5; b.path = findPath(g.w.nav, b.x, b.y, to.x, to.y) ?? []; }
    while (b.path.length && Math.hypot(b.path[0][0] - b.x, b.path[0][1] - b.y) < 34) b.path.shift();
    if (b.path.length) { [tx, ty] = b.path[0]; }
  } else b.path = [];
  const steer = (x: number, y: number, k: number) => { const dx = x - b.x, dy = y - b.y, q = Math.hypot(dx, dy) || 1; b.vx += ((dx / q) * speed - b.vx) * Math.min(1, dt * k); b.vy += ((dy / q) * speed - b.vy) * Math.min(1, dt * k); };
  const shoot = (a: number, v: number, dmg: number, grav: number, r = 6) => {
    const s = { id: ++g.ids, l: 'bolt' as const, tape: null, x: b.x + Math.cos(a) * def.r * 0.8, y: b.y + Math.sin(a) * def.r * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 3.4, r, dmg, grav, by: -2, team: 1, bounce: 0, hit: [], batted: false };
    g.shots.push(s); g.ev.push({ k: 'shot', s });
  };
  if (b.k === 'machhar') {
    // dart in, sting, dart out
    const back = b.cool > 0 && bd < 120;
    steer(back ? b.x * 2 - to.x : tx + Math.sin(b.t * 5 + b.id) * 34, back ? b.y - 60 : ty - 8 + Math.cos(b.t * 6.3 + b.id) * 30, 3.4);
    if (bd < 30 && b.cool <= 0) { b.cool = 0.95; hurt(g, to, def.dmg, -2, 'beast', { x: to.x, y: to.y - 8, kx: Math.sign(b.vx) * 40 }); }
  } else if (b.k === 'kauwa') {
    const hx = to.x + Math.sin(b.t * 0.9 + b.id) * 190, hy = to.y - 230;
    if (see) steer(hx, hy, 2); else steer(tx, ty - 6, 3);
    if (b.cool <= 0 && b.y < to.y - 70 && Math.abs(to.x - b.x) < 150 && see) { b.cool = 1.5 + g.f(); shoot(Math.PI / 2 + (b.x - to.x) * 0.003, 240, def.dmg, 0.6, 7); }
  } else if (b.k === 'haathi') {
    // floats on its balloons straight through everything
    steer(to.x + Math.sin(b.t * 0.4) * 200, to.y - 130 + Math.sin(b.t * 1.1) * 40, 0.9);
    if (b.cool <= 0 && bd < 1100) { b.cool = 2.7 - Math.min(1.1, g.wave * 0.05); const a = Math.atan2(to.y - b.y, to.x - b.x), n = g.wave >= 10 ? 7 : 5; for (let i = 0; i < n; i++) shoot(a + (i - (n - 1) / 2) * 0.13, 430, 15, 0.05, 8); g.ev.push({ k: 'boom', x: b.x + Math.cos(a) * 90, y: b.y + Math.sin(a) * 60, r: 30, what: 'puff' }); }
    if (bd < 96) hurt(g, to, def.dmg * dt * 2.2, -2, 'beast', { kx: Math.sign(to.x - b.x) * 900 * dt, ky: -500 * dt });
  } else {
    // the rat: runs, leaps, and goes off
    const dx = tx - b.x, dy = ty - b.y, on = dist(f, b.x, b.y + 4) < def.r + 3;
    if (on) { b.vx += (Math.sign(dx) * speed - b.vx) * Math.min(1, dt * 9); if (b.cool <= 0 && (dy < -26 || dist(f, b.x + Math.sign(b.vx) * 24, b.y) < 10)) { b.cool = 0.5; const h = Math.min(250, Math.max(50, -dy + 34)); b.vy = -Math.sqrt(2 * GRAV * g.rules.gravity * h); if (Math.abs(dx) < 40) b.vx = Math.sign(dx || 1) * 60; } }
    else b.vx += (Math.sign(dx) * speed * 0.8 - b.vx) * Math.min(1, dt * 2.5);
    b.vy += GRAV * g.rules.gravity * dt;
    const px = b.x;
    slide(g, b, def.r, dt);
    if (Math.abs(b.x - px) < 0.4 && on) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt * 2);
    if (b.stuck > 1.2) { b.stuck = 0; b.vy = -420; b.vx = (g.f() < 0.5 ? -1 : 1) * 160; }
    if (bd < 38) b.hp = 0.001;
    if (b.hp <= 0.001) { b.hp = 0; g.ev.push({ k: 'beast', b: b.k, x: b.x, y: b.y, what: 'out' }); boom(g, b.x, b.y, 74, def.dmg, -2, 'beast', 'spark'); }
    b.face = b.vx < 0 ? -1 : 1;
    return;
  }
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.k !== 'haathi') { const q = dist(f, b.x, b.y) - def.r; if (q < 0) { const [nx, ny] = normal(f, b.x, b.y); b.x -= nx * q; b.y -= ny * q; const v = b.vx * nx + b.vy * ny; if (v < 0) { b.vx -= v * nx; b.vy -= v * ny; } } if (b.y < 20) b.y = 20; }
  b.face = to.x < b.x ? -1 : 1;
}
/** a ball that runs along the ground and lands on ledges */
function slide(g: Game, b: Beast, r: number, dt: number) {
  const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6));
  for (let k = 0; k < n; k++) {
    const y0 = b.y + r;
    b.x += (b.vx * dt) / n; b.y += (b.vy * dt) / n;
    const q = dist(g.w.f, b.x, b.y) - r;
    if (q < 0) { const [nx, ny] = normal(g.w.f, b.x, b.y); b.x -= nx * q; b.y -= ny * q; const v = b.vx * nx + b.vy * ny; if (v < 0) { b.vx -= v * nx; b.vy -= v * ny; } }
    if (b.vy > 0) for (const p of g.w.planks) if (b.x > p.x1 && b.x < p.x2) { const py = p.y1 + ((b.x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1); if (y0 <= py + 2 && b.y + r >= py && !(b.path.length && b.path[0][1] > py + 30 && Math.abs(b.path[0][0] - b.x) < 40)) { b.y = py - r; b.vy = 0; } }
  }
}

setBrains(think, creature);
