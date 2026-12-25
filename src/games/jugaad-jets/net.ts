/** Jugaad Jets over WiFi. The host's device runs the only real match. A guest sends what its player
 *  presses, sixty times a second in small bundles, and gets pictures of the match back.
 *
 *  Waiting for the answer would make flying feel like rubber, so a guest moves its own robot at once
 *  with the same moveRobot() the host uses, and when a picture arrives it goes back to the host's
 *  position and replays what the host had not seen yet. Everybody else is shown a moment in the past,
 *  gliding between two pictures. */
import { GK, LK, TK, type GadgetK, type Item, type Rules } from './data';
import { REST, TICK, addRobot, bits, flyShot, moveRobot, newGame, newRobot, type Beast, type Bomb, type Cloud, type Crate, type Ev, type Game, type Held, type Input, type Robot, type Seat } from './engine';
import type { LiveConn, LiveHost, LivePeer } from '../../net/live';

const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;
const PH = ['ready', 'play', 'over'] as const;

// ------------------------------------------------------------------ inputs
/** [stick −100…100, buttons, aim ×1000] */
export type Wire = [number, number, number];
export const packInput = (i: Input): Wire => [Math.round(i.mx * 100), bits(i) | (i.up ? 128 : 0) | (i.down ? 256 : 0), Math.round(i.aim * 1000)];
export const openInput = (w: Wire): Input => ({ mx: Math.max(-1, Math.min(1, (+w[0] || 0) / 100)), up: !!(w[1] & 128), down: !!(w[1] & 256), aim: (+w[2] || 0) / 1000, fire: !!(w[1] & 64), bat: !!(w[1] & 1), toss: !!(w[1] & 2), reload: !!(w[1] & 4), swap: !!(w[1] & 8), pick: !!(w[1] & 16), dash: !!(w[1] & 32) });

// ------------------------------------------------------------------ robots
const packHeld = (h: Held | null) => (h ? [LK.indexOf(h.k), h.ammo, h.spare, h.tape ? TK.indexOf(h.tape) : -1] : 0);
const openHeld = (a: any): Held | null => (a ? { k: LK[a[0]], ammo: a[1], spare: a[2], tape: a[3] < 0 ? null : TK[a[3]] } : null);
/** what everybody may see of a robot */
function packRobot(r: Robot): number[] {
  const h = r.slots[r.cur];
  return [r1(r.x), r1(r.y), Math.round(r.vx), Math.round(r.vy), Math.round(r.aim * 100), (r.face > 0 ? 1 : 0) | (r.ground ? 2 : 0) | (r.jet ? 4 : 0) | (r.wet ? 8 : 0) | (r.gone ? 16 : 0) | (r.inp.fire ? 32 : 0) | (r.dash > 0 ? 64 : 0), Math.ceil(r.hp), Math.round(r.shield), h ? LK.indexOf(h.k) : -1, h?.tape ? TK.indexOf(h.tape) : -1, r1(Math.max(0, r.reload) * 10), Math.round(Math.max(0, r.batT) * 100), Math.round(r.spin * 10), r1(r.score), r.kos, r.outs, r1(Math.min(99999, r.dead) * 10), r1(Math.max(0, r.safe)), r1(r.slow), r1(Math.max(0, r.burn)), r1(r.boost), Math.round(r.walk), r.cool > 0 ? 1 : 0, Math.round(r.ddx * 9), Math.round(r.ddy * 9)];
}
/** the rest, for the player who flies it */
const packOwn = (r: Robot) => [[r3(r.x), r3(r.y), r3(r.vx), r3(r.vy), r3(r.steam), r3(r.wait), r3(r.dash), r3(r.dashCd), r3(r.ddx), r3(r.ddy), r3(r.drop), r.plank, r3(r.slow), r3(r.clog), r3(r.boost), r.prev, r3(r.cool), r3(r.reload), r3(r.swapT), r3(r.tossCd), r3(r.batT), r3(r.batCd), r.cur, r.near, r.ground ? 1 : 0, r.wet ? 1 : 0, r3(r.spin), r.streak], packHeld(r.slots[0]), packHeld(r.slots[1]), GK.map((k) => r.gad[k]), GK.indexOf(r.last)];
function openOwn(r: Robot, o: any) {
  const n = o[0]; [r.x, r.y, r.vx, r.vy, r.steam, r.wait, r.dash, r.dashCd, r.ddx, r.ddy, r.drop, r.plank, r.slow, r.clog, r.boost, r.prev, r.cool, r.reload, r.swapT, r.tossCd, r.batT, r.batCd] = n; r.cur = n[22] as 0 | 1; r.near = n[23]; r.ground = !!n[24]; r.wet = !!n[25]; r.spin = n[26]; r.streak = n[27];
  r.slots = [openHeld(o[1]), openHeld(o[2])]; GK.forEach((k, i) => { r.gad[k] = o[3][i]; }); r.last = GK[o[4]] ?? 'sutli';
}

// ------------------------------------------------------------------ the picture
export interface Snap { k: 's'; n: number; t: number; h: [number, number]; r: number[][]; p: Record<number, any>; a: Record<number, number>; b: any[]; c?: any[]; q: any[]; d: any[]; i?: number[]; v: number[]; e: Ev[] }
export interface CrewInfo { name: string; ai: number; look: number; paint: number; team: number }
export interface Config { k: 'c'; you: number; id: number; rules: Rules; crew: CrewInfo[] }
export interface Table { k: 'e'; win: number[]; rows: number[][] }
export interface Room { k: 'l'; host: string; text: string; map: string; people: { name: string; look: number; paint: number }[] }
const STAT = ['score', 'kos', 'outs', 'assists', 'best', 'six', 'bombs', 'air', 'dealt', 'loot', 'fired', 'hits'] as const;
/** events nobody else needs, or that a guest works out alone */
const PRIVATE = new Set(['lesson']);

export interface Guestbook { peer: LivePeer; look: number; paint: number; team: 0 | 1; robot: number; queue: { n: number; w: Wire }[]; ack: number; last: Input; seen: number; away: number }

export class HostNet {
  people: Guestbook[] = []; g: Game | null = null; private n = 0; private evs: Ev[] = []; private crates = ''; private cratesAt = 0; private match = 0; every = 2;
  /** the words shown to guests who wait for the match */
  room: Omit<Room, 'k' | 'people'> = { host: '', text: '', map: 'chhat' };
  onChange: () => void = () => {};
  constructor(public live: LiveHost, public me: { name: string; look: number; paint: number }) {
    live.onJoin = (p, back) => this.join(p, back); live.onLeave = (p) => this.left(p); live.onMsg = (p, d) => this.hear(p, d);
  }
  private find = (p: LivePeer) => this.people.find((q) => q.peer === p);
  private join(p: LivePeer, back: boolean) {
    let q = this.find(p);
    if (!q) { const used = [this.me.look, ...this.people.map((o) => o.look)], free = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => !used.includes(k)) ?? 0; q = { peer: p, look: free, paint: free, team: (this.people.filter((o) => o.team === 1).length <= this.people.filter((o) => o.team === 0).length ? 1 : 0), robot: -1, queue: [], ack: 0, last: REST, seen: 0, away: 0 }; this.people.push(q); }
    q.queue = []; q.away = 0;
    if (back) q.ack = 0;
    if (this.g) { this.seat(q); this.config(); this.crates = ''; if (this.g.phase === 'over') this.table(this.g); } else this.lobby();
    this.onChange();
  }
  private left(p: LivePeer) { const q = this.find(p); if (!q) return; if (this.g) { const r = this.g.crew[q.robot]; if (r) { r.ai = 2; r.inp = { ...REST, aim: r.aim }; r.mind = null; } } else this.people = this.people.filter((o) => o !== q); this.lobby(); this.onChange(); }
  /** give a guest a robot: its old one, one the computer plays, or a new one */
  private seat(q: Guestbook) {
    const g = this.g!; let r: Robot | undefined = g.crew[q.robot];
    if (!r) { const taken = new Set(this.people.map((o) => o.robot)), bots = g.crew.filter((o) => o.id > 0 && o.ai > 0 && !taken.has(o.id)); r = bots.sort((a, b) => a.score - b.score)[0]; if (!r && g.crew.length < 8) r = addRobot(g, { name: q.peer.name, ai: 0, look: q.look, paint: q.paint, team: g.rules.teams ? (g.crew.filter((o) => o.team === 0).length <= g.crew.filter((o) => o.team === 1).length ? 0 : 1) : -1 }); }
    if (!r) return; q.robot = r.id; r.ai = 0; r.name = q.peer.name; r.look = q.look; r.paint = q.paint; r.mind = null; r.inp = { ...REST, aim: r.aim };
  }
  private hear(p: LivePeer, d: any) {
    const q = this.find(p); if (!q || !d) return;
    if (d.k === 'i' && Array.isArray(d.w)) {
      q.seen = performance.now();
      (d.w as Wire[]).slice(-8).forEach((w, i, all) => { const n = d.n - all.length + 1 + i, last = q.queue.length ? q.queue[q.queue.length - 1].n : q.ack; if (n > last && Array.isArray(w)) q.queue.push({ n, w }); });
      const r = this.g?.crew[q.robot]; if (r && GK[d.g]) r.last = GK[d.g];
      return;
    }
    if (d.k === 'me') { q.look = Math.max(0, Math.min(7, d.look | 0)); q.paint = Math.max(0, Math.min(9, d.paint | 0)); if (!this.g) this.lobby(); this.onChange(); }
  }
  lobby(room?: Partial<HostNet['room']>) { if (room) this.room = { ...this.room, ...room }; if (this.g) return; this.live.cast({ k: 'l', ...this.room, people: [this.me, ...this.people.filter((q) => q.peer.online).map((q) => ({ name: q.peer.name, look: q.look, paint: q.paint }))] } satisfies Room); }
  /** seats for the people who are here, in the order they get robots after the host */
  seats(): Seat[] { return this.people.filter((q) => q.peer.online).map((q) => ({ name: q.peer.name, ai: 0, look: q.look, paint: q.paint, team: q.team })); }
  begin(g: Game) {
    this.g = g; this.evs = []; this.crates = ''; this.n = 0; this.match++; const free = g.crew.filter((r) => r.ai === 0 && r.id !== 0); this.people = this.people.filter((q) => q.peer.online);
    this.people.forEach((q, i) => { q.robot = free[i]?.id ?? -1; q.queue = []; q.ack = 0; q.last = { ...REST }; if (q.robot < 0) this.seat(q); }); this.every = this.people.length > 3 ? 3 : 2; this.config();
  }
  private config() { const g = this.g!; for (const q of this.people) if (q.peer.online) this.live.send(q.peer, { k: 'c', you: q.robot, id: this.match, rules: g.rules, crew: g.crew.map((r) => ({ name: r.name, ai: r.ai, look: r.look, paint: r.paint, team: r.team })) } satisfies Config); }
  /** hand each guest's robot one tick of what that player pressed */
  before(g: Game) {
    for (const q of this.people) {
      const r = g.crew[q.robot]; if (!r || !q.peer.online || r.ai !== 0) continue;
      while (q.queue.length > 9) { const o = q.queue.shift()!; q.ack = o.n; if (q.queue.length) q.queue[0].w[1] |= o.w[1] & 63; } // far behind: skip ahead, but keep the presses
      const nx = q.queue.shift(); if (nx) { q.last = openInput(nx.w); q.ack = nx.n; q.away = 0; } else if (++q.away > 40) q.last = { ...REST, aim: q.last.aim };
      r.inp = q.last;
    }
  }
  after(g: Game) {
    for (const e of g.ev) if (!PRIVATE.has(e.k)) this.evs.push(e);
    if (g.tick % this.every || !this.people.length) return; const to = this.people.filter((q) => q.peer.online); if (!to.length) { this.evs = []; return; }
    const p: Snap['p'] = {}, a: Snap['a'] = {}; for (const q of to) { const r = g.crew[q.robot]; if (r) { p[r.id] = packOwn(r); a[r.id] = q.ack; } }
    const crates = g.crates.map((c) => [c.id, Math.round(c.x), Math.round(c.y), c.item, c.chute ? 1 : 0, c.life === Infinity ? -1 : Math.round(c.life)]), cj = JSON.stringify(crates.map((c) => c.slice(0, 5))), sendC = cj !== this.crates || g.tick - this.cratesAt > 150; if (sendC) { this.crates = cj; this.cratesAt = g.tick; }
    const s: Snap = {
      k: 's', n: ++this.n, t: r3(g.t), h: [PH.indexOf(g.phase), r3(g.phaseT)], r: g.crew.map(packRobot), p, a, b: g.bombs.map((b) => [b.id, GK.indexOf(b.k), r1(b.x), r1(b.y), Math.round(b.vx), Math.round(b.vy), r1(Math.min(99, b.t)), b.stuck ? 1 : 0, r1(b.nx), r1(b.ny), r1(b.lit), b.by, b.batted ? 1 : 0]), ...(sendC ? { c: crates } : {}), q: g.beasts.map((b) => [b.id, b.k, Math.round(b.x), Math.round(b.y), Math.round((b.hp / b.max) * 100), b.face, b.hurt > 0 ? 1 : 0]), d: g.clouds.map((c) => [c.id, Math.round(c.x), Math.round(c.y), Math.round(c.r), r1(c.t)]), ...(g.kite ? { i: [Math.round(g.kite.x), Math.round(g.kite.y), g.kite.by] } : {}),
      v: [g.team[0], g.team[1], g.wave, g.beasts.length + g.queue.length, r1(g.rest), g.spares, g.points, r1(Math.max(0, g.gongT))], e: this.evs,
    };
    this.evs = [];
    this.live.cast(JSON.stringify(s, (_k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)), !s.c && !s.e.some((e) => e.k === 'ko' || e.k === 'over' || e.k === 'spawn' || e.k === 'wave'));
  }
  table(g: Game) { this.live.cast({ k: 'e', win: g.win, rows: g.crew.map((r) => STAT.map((k) => Math.round(r[k] * 10) / 10)) } satisfies Table); }
  end() { this.g = null; for (const q of this.people) q.robot = -1; this.people = this.people.filter((q) => q.peer.online); this.lobby(); }
}

// ------------------------------------------------------------------ a guest
const lerpA = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export class Guest {
  g: Game | null = null; me = -1; room: Room | null = null; done = false; evs: Ev[] = [];
  /** seconds since the host was last heard */
  quiet = 0;
  private seq = 0; private pend: { n: number; i: Input }[] = []; private out: Wire[] = []; private snaps: Snap[] = []; private newest = -1; private clock = 0; private view = 0; private ex = 0; private ey = 0; private id = -1; private off: () => void; private fresh = false;
  onChange: () => void = () => {};
  constructor(private conn: LiveConn) { this.off = conn.on((d) => this.hear(d)); }
  dispose() { this.off(); }
  /** the robot this player would like */
  wish(look: number, paint: number) { this.conn.send({ k: 'me', look, paint }); }
  private hear(d: any) {
    if (!d) return;
    if (d.k === 'l') { this.room = d; if (this.g) { this.g = null; this.id = -1; } this.done = false; this.onChange(); }
    else if (d.k === 'c') this.config(d);
    else if (d.k === 's') this.snap(d);
    else if (d.k === 'e' && this.g) { const t = d as Table; t.rows.forEach((row, i) => { const r = this.g!.crew[i]; if (r) STAT.forEach((k, j) => { r[k] = row[j]; }); }); this.g.win = t.win; this.g.phase = 'over'; this.done = true; this.onChange(); }
  }
  private config(c: Config) {
    if (!this.g || c.id !== this.id) {
      const g = newGame(c.rules, []); g.mirror = true; g.crates = []; g.refill = []; g.ev = []; this.g = g; this.id = c.id; this.pend = []; this.out = []; this.snaps = []; this.newest = -1; this.seq = 0; this.evs = []; this.ex = this.ey = 0; this.done = false; this.fresh = true;
    }
    this.me = c.you; const g = this.g;
    c.crew.forEach((s, i) => { let r = g.crew[i]; if (!r) { r = newRobot(i, s); r.team = s.team; r.dead = 1; g.crew.push(r); } r.name = s.name; r.ai = s.ai; r.look = s.look; r.paint = s.paint; r.team = s.team; });
    this.onChange();
  }
  private snap(s: Snap) {
    const g = this.g; if (!g) return; this.quiet = 0;
    // what happened counts even if the picture itself came late
    for (const e of s.e) { if ((e.k === 'dash' || e.k === 'land' || e.k === 'splash') && ('id' in e ? e.id === this.me : false)) continue; if (e.k === 'shot') { const o = g.shots.find((q) => q.id === e.s.id); if (o) Object.assign(o, e.s); else g.shots.push(e.s); continue; } if (e.k === 'gone') g.shots = g.shots.filter((q) => q.id !== e.id); this.evs.push(e); }
    if (s.n <= this.newest) return; this.newest = s.n; this.snaps.push(s); if (this.snaps.length > 12) this.snaps.shift();
    if (s.c) { const old = new Map(g.crates.map((c) => [c.id, c])); g.crates = s.c.map((c): Crate => { const o = old.get(c[0]), life = c[5] < 0 ? Infinity : c[5]; if (o) { Object.assign(o, { x: c[1], y: c[2], chute: !!c[4], life }); return o; } return { id: c[0], x: c[1], y: c[2], vx: 0, vy: 0, item: c[3] as Item, spot: 0, life, rest: true, chute: !!c[4] }; }); }
    [g.team[0], g.team[1], g.wave, , g.rest, g.spares, g.points] = s.v; g.queue = new Array(Math.max(0, s.v[3] - s.q.length)).fill('machhar'); if (s.v[7] > 0 && g.gongT <= 0) { const q = g.w.def.gong; if (q) g.waves.push({ x: q.x, y: q.y, r: 30, max: 820, push: 0, hit: [] }); } g.gongT = s.v[7]; g.phase = PH[s.h[0]]; g.phaseT = s.h[1];
    // my robot: back to where the host has it, then again what the host has not seen
    const r = g.crew[this.me], own = s.p[this.me], pub = s.r[this.me];
    if (r && own && pub) {
      const was = r.dead, ox = r.x + this.ex, oy = r.y + this.ey; this.scores(r, pub); openOwn(r, own); this.pend = this.pend.filter((p) => p.n > (s.a[this.me] ?? 0));
      if (r.dead <= 0 && g.phase !== 'over') { const keep = g.ev; g.ev = []; let t = s.t; for (const p of this.pend) { t += TICK; g.t = t; moveRobot(g, r, g.phase === 'play' ? p.i : { ...REST, aim: p.i.aim }, TICK); r.prev = bits(p.i); } g.ev = keep; }
      this.ex = ox - r.x; this.ey = oy - r.y; if (was > 0 || this.fresh || Math.hypot(this.ex, this.ey) > 110) this.ex = this.ey = 0;
    }
    const target = s.t + this.pend.length * TICK; if (this.fresh || Math.abs(target - this.clock) > 0.35) this.clock = target; else this.clock += (target - this.clock) * 0.06;
    if (this.fresh || Math.abs(s.t - 0.06 - this.view) > 0.5) this.view = s.t - 0.06; this.fresh = false; g.t = this.clock;
  }
  private scores(r: Robot, a: number[]) { r.gone = !!(a[5] & 16); r.hp = a[6]; r.shield = a[7]; r.score = a[13]; r.kos = a[14]; r.outs = a[15]; r.dead = a[16] / 10; r.safe = a[17]; r.burn = a[19]; }
  /** one tick: move my robot at once, tell the host, let everything else glide */
  tick(inp: Input) {
    const g = this.g; this.quiet += TICK; if (!g || this.newest < 0) return;
    this.clock += TICK; g.t = this.clock; g.ev = [];
    const w = packInput(inp), i = openInput(w), r = g.crew[this.me]; this.seq++; this.pend.push({ n: this.seq, i }); if (this.pend.length > 90) this.pend.shift(); this.out.push(w); if (this.out.length >= 2) { this.conn.send({ k: 'i', n: this.seq, w: this.out, g: r ? GK.indexOf(r.last as GadgetK) : 0 }); this.out = []; }
    if (r && r.dead <= 0 && g.phase !== 'over') { r.inp = i; moveRobot(g, r, g.phase === 'play' ? i : { ...REST, aim: i.aim }, TICK); r.prev = bits(i); for (const e of g.ev) this.evs.push(e); if (r.reload > 0) r.reload = Math.max(0.01, r.reload - TICK); if (r.batT > 0) r.batT -= TICK; if (r.batCd > 0) r.batCd -= TICK; if (r.cool > 0) r.cool -= TICK; }
    g.ev = []; this.ex *= 0.86; this.ey *= 0.86; if (r && r.dead > 0) r.dead = Math.max(0.01, r.dead - TICK);
    // shots fly on by themselves; the host says when they hit
    g.shots = g.shots.filter((s) => flyShot(g, s, TICK, () => false) === 'fly'); g.ev = [];
    for (const v of g.waves) v.r += 980 * TICK; g.waves = g.waves.filter((v) => v.r < v.max); if (g.phase === 'ready') g.phaseT = Math.max(0, g.phaseT - TICK); else g.phaseT += TICK;
    this.glide(g);
  }
  /** where my robot is drawn: corrections are spread over a few frames */
  offset(): [number, number] { return [this.ex, this.ey]; }
  private glide(g: Game) {
    const S = this.snaps, last = S[S.length - 1]; if (!last) return; this.view += TICK; const goal = last.t + Math.min(0.12, this.quiet) - 0.06; this.view += (goal - this.view) * 0.08;
    let i = S.length - 1; while (i > 0 && S[i - 1].t >= this.view) i--; if (S[i].t < this.view && i < S.length - 1) i++; const B = S[i], A = S[i - 1] ?? B, k = B.t > A.t ? Math.max(0, Math.min(1.6, (this.view - A.t) / (B.t - A.t))) : 1; while (S.length > 3 && S[1].t < this.view - 0.3) S.shift();
    const L = (a: number, b: number) => (Math.abs(b - a) > 160 ? b : a + (b - a) * k);
    B.r.forEach((b, id) => {
      const r = g.crew[id]; if (!r || id === this.me) return; const a = A.r[id] ?? b; if (r.dead > 0 && b[16] <= 0) { r.x = b[0]; r.y = b[1]; } this.scores(r, b); r.x = a[16] > 0 ? b[0] : L(a[0], b[0]); r.y = a[16] > 0 ? b[1] : L(a[1], b[1]); r.vx = b[2]; r.vy = b[3]; r.aim = lerpA(a[4] / 100, b[4] / 100, Math.min(1, k)); const f = b[5]; r.face = f & 1 ? 1 : -1; r.ground = !!(f & 2); r.jet = !!(f & 4); r.wet = !!(f & 8); r.inp.fire = !!(f & 32); r.dash = f & 64 ? 0.05 : 0;
      const h = r.slots[0]; if (b[8] >= 0) { if (h) { h.k = LK[b[8]]; h.tape = b[9] < 0 ? null : TK[b[9]]; } else r.slots[0] = { k: LK[b[8]], tape: b[9] < 0 ? null : TK[b[9]], ammo: 1, spare: 0 }; } r.cur = 0; r.reload = b[10] / 10; r.batT = b[11] / 100; r.spin = b[12] / 10; r.slow = b[18]; r.boost = b[20]; r.walk = L(a[21], b[21]); r.cool = b[22]; r.ddx = b[23] / 9; r.ddy = b[24] / 9;
    });
    const glideTo = <T extends { id: number; x: number; y: number }>(list: T[], a: any[], b: any[], xi: number, make: (n: any) => T, set: (o: T, n: any) => void): T[] => b.map((n) => { const p = a.find((q) => q[0] === n[0]) ?? n; let o = list.find((q) => q.id === n[0]); if (!o) o = make(n); set(o, n); o.x = L(p[xi], n[xi]); o.y = L(p[xi + 1], n[xi + 1]); return o; });
    g.bombs = glideTo<Bomb>(g.bombs, A.b, B.b, 2, (n) => ({ id: n[0], k: GK[n[1]], x: n[2], y: n[3], vx: 0, vy: 0, t: 1, by: n[11], team: -1, rot: 0, stuck: false, nx: 0, ny: -1, lit: 0, batted: false, hp: 1 }), (o, n) => { o.vx = n[4]; o.vy = n[5]; o.t = n[6]; o.stuck = !!n[7]; o.nx = n[8]; o.ny = n[9]; o.lit = n[10]; o.batted = !!n[12]; o.rot += n[4] * TICK * 0.06; });
    g.beasts = glideTo<Beast>(g.beasts, A.q, B.q, 2, (n) => ({ id: n[0], k: n[1], x: n[2], y: n[3], vx: 0, vy: 0, hp: 1, max: 1, t: 0, cool: 0, face: 1, hurt: 0, path: [], pathT: 0, stuck: 0 }), (o, n) => { o.hp = n[4] / 100; o.max = 1; o.face = n[5]; o.hurt = n[6] ? 0.1 : 0; });
    g.clouds = B.d.map((n): Cloud => ({ id: n[0], x: n[1], y: n[2], r: n[3], t: n[4] })); if (B.i && g.kite) { const a = A.i ?? B.i; g.kite.x = L(a[0], B.i[0]); g.kite.y = L(a[1], B.i[1]); g.kite.by = B.i[2]; }
  }
}
