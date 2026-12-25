/** Jugaad Jets: arenas, launchers, computer players, the tutorial and WiFi play over a slow line. */
import { describe, expect, it } from 'vitest';
import { LAUNCHERS, LK, TK, type LauncherK, type TapeK } from '../src/games/jugaad-jets/data';
import { REST, TICK, magOf, maxHp, newGame, step, trainAt, type Ev, type Game, type Input, type Robot, type Seat } from '../src/games/jugaad-jets/engine';
import '../src/games/jugaad-jets/bots';
import { cast, clear, dist, findPath } from '../src/games/jugaad-jets/field';
import { MAPS, worldOf } from '../src/games/jugaad-jets/maps';
import { STEPS, teach } from '../src/games/jugaad-jets/lesson';
import { Guest, HostNet, openInput, packInput } from '../src/games/jugaad-jets/net';
import { LiveHost, type HostBridge, type HostEv, type LiveConn } from '../src/net/live';

const seats = (...ai: number[]): Seat[] => ai.map((a, i) => ({ name: 'R' + i, ai: a, look: i % 8, paint: i }));
/** two people facing each other on the street of Purani Chhat, ready to go */
function duel(rules = {}, gap = 200): [Game, Robot, Robot] {
  const g = newGame({ map: 'chhat', target: 0, minutes: 0, ...rules }, seats(0, 0), 3); g.phase = 'play'; g.crates = []; g.refill.fill(1e9); g.sky = 1e9;
  const [a, b] = g.crew; for (const [r, x] of [[a, 1480], [b, 1480 + gap]] as [Robot, number][]) { r.x = x; r.y = 1414; r.safe = 0; r.vx = r.vy = 0; } a.inp = { ...REST, aim: 0 }; b.inp = { ...REST, aim: Math.PI };
  return [g, a, b];
}
const run = (g: Game, s: number, f?: (g: Game) => void) => { const all: Ev[] = []; for (let i = 0; i < Math.round(s / TICK); i++) { g.ev = []; f?.(g); step(g); all.push(...g.ev); } return all; };
const give = (r: Robot, k: LauncherK, tape: TapeK | null = null) => { r.slots = [{ k, tape, ammo: magOf(k, tape), spare: LAUNCHERS[k].spare }, null]; r.cur = 0; r.reload = 0; r.cool = 0; };

describe('Jugaad Jets arenas', () => {
  for (const m of MAPS) it(`${m.name}: everything can be reached`, () => {
    const w = worldOf(m.id), [x0, y0] = m.spawns[0];
    for (const [x, y] of [...m.spawns, ...m.spots, m.kite] as [number, number][]) { expect(dist(w.f, x, y), `${x},${y} is inside a wall`).toBeGreaterThan(10); if (x !== x0 || y !== y0) expect(findPath(w.nav, x0, y0, x, y), `no way to ${x},${y}`).toBeTruthy(); }
    expect(m.spots.some((s) => s[2] === 2)).toBe(true); expect(m.spawns.length).toBeGreaterThanOrEqual(8);
  });
});

describe('Jugaad Jets rules', () => {
  it('flies on steam, runs out, and fills up again on the ground', () => {
    const [g, a] = duel(), y = a.y; a.inp = { ...REST, up: true }; run(g, 1.2); expect(a.y).toBeLessThan(y - 250); expect(a.steam).toBeLessThan(75);
    run(g, 3); expect(a.steam).toBeLessThan(5); a.inp = { ...REST }; run(g, 5); expect(a.ground).toBe(true); expect(a.steam).toBeGreaterThan(95);
  });
  it('a dash is quick, costs steam and rams', () => { const [g, a, b] = duel({}, 110), hp = b.hp; a.inp = { ...REST, mx: 1, dash: true }; run(g, 0.3); expect(b.hp).toBeLessThan(hp - 10); expect(a.steam).toBeLessThan(95); });
  for (const k of LK) for (const tape of [null, ...TK]) it(`${LAUNCHERS[k].name}${tape ? ' with ' + tape : ''} hurts whoever is in front`, () => {
    const near = LAUNCHERS[k].range[1] * 0.5, [g, a, b] = duel({}, Math.min(230, Math.max(70, near))); give(a, k, tape); a.inp = { ...REST, aim: 0, fire: true };
    const hp = b.hp, evs = run(g, 2.4, () => { b.vx = 0; }); expect(b.hp < hp || b.outs > 0).toBe(true); expect(evs.some((e) => e.k === 'fire')).toBe(true);
    for (const r of g.crew) expect(Number.isFinite(r.x + r.y + r.vx + r.vy + r.hp)).toBe(true);
  });
  it('reloads, runs dry and falls back on the marble pistol', () => { const [g, a, b] = duel(); b.y = 200; give(a, 'rocket'); a.slots[1] = { k: 'goti', ammo: 12, spare: -1, tape: null }; a.inp = { ...REST, aim: -1.2, fire: true }; const evs = run(g, 30, () => { b.x = 100; b.y = 1160; a.hp = 100; a.dead = 0; }); expect(evs.filter((e) => e.k === 'fire' && e.l === 'rocket').length).toBe(8); expect(a.slots[a.cur]!.k).toBe('goti'); });
  it('a cricket bat sends a rocket back, and that counts as a six', () => {
    const [g, a, b] = duel({}, 330); give(b, 'rocket'); b.hp = 20; b.inp = { ...REST, aim: Math.PI, fire: true }; let six = false;
    run(g, 2.5, () => { if (g.shots.length) b.inp = { ...REST, aim: Math.PI }; const s = g.shots.find((q) => !q.batted); a.inp = { ...REST, aim: 0, bat: !!s && s.x - a.x < 84 }; if (a.six) six = true; }); expect(six).toBe(true); expect(b.outs).toBe(1); expect(a.score).toBe(1);
  });
  it('sutli bombs bounce and bang; smoke hides', () => { const [g, a, b] = duel({}, 260); a.tossCd = 0; a.inp = { ...REST, aim: -0.35, toss: true }; const hp = b.hp, evs = run(g, 2.6, () => { b.vx = 0; b.x = 1740; }); expect(evs.some((e) => e.k === 'boom' && e.what === 'sutli')).toBe(true); expect(b.hp).toBeLessThan(hp); expect(a.gad.sutli).toBe(1); });
  it('dents mend after a quiet while, but a knocked-out robot has to wait', () => { const [g, a, b] = duel({ respawn: 2 }); b.hp = 5; give(a, 'stapler'); a.inp = { ...REST, fire: true, aim: 0 }; run(g, 1); expect(b.outs).toBe(1); expect(a.kos).toBe(1); a.inp = { ...REST }; run(g, 2.2); expect(b.dead).toBeLessThanOrEqual(0); expect(b.hp).toBe(maxHp(b)); a.hp = 40; a.calm = 0; run(g, 8); expect(a.hp).toBeGreaterThan(55); });
  it('teams share a score and do not hurt each other', () => { const g = newGame({ teams: true, target: 2, minutes: 0, map: 'chhat' }, seats(0, 0, 0, 0), 1); g.phase = 'play'; const [a, b, c] = g.crew; expect([a.team, b.team, c.team]).toEqual([0, 1, 0]); for (const r of g.crew) { r.safe = 0; r.y = 1414; } a.x = 1450; c.x = 1540; b.x = 2300; g.crew[3].x = 700; give(a, 'nutbolt'); a.inp = { ...REST, fire: true, aim: 0 }; const hp = c.hp; run(g, 1); expect(c.hp).toBe(hp); });
  it('the express knocks out whoever stands on the track, and carries whoever stands on its roof', () => {
    const g = newGame({ map: 'junction', target: 0, minutes: 0 }, seats(0, 0), 1), [a, b] = g.crew, t = g.w.def.train!; g.phase = 'play'; for (const r of g.crew) r.safe = 0; let rode = 0;
    run(g, t.first + 4, () => { if (a.dead <= 0 && a.outs === 0) { a.x = 1600; a.y = 1394; } const q = trainAt(t, g.w.def.w, g.t); if (q && !rode && q.x1 > 1900 && q.x0 < 1300) { b.x = 1450; b.y = t.y - 26; b.vy = 0; b.dead = 0; rode = 1; } else if (rode && b.plank === 2000) rode++; }); expect(a.outs).toBeGreaterThan(0); expect(rode).toBeGreaterThan(6);
  });
  it('the gong throws everybody', () => { const g = newGame({ map: 'jantar', target: 0, minutes: 0 }, seats(0, 0), 1), [a] = g.crew, q = g.w.def.gong!; g.phase = 'play'; a.x = q.x; a.y = q.y + 150; a.vx = a.vy = 0; a.inp = { ...REST, fire: true, aim: -Math.PI / 2 }; let top = 0; const evs = run(g, 0.7, () => { top = Math.max(top, Math.hypot(a.vx, a.vy)); }); expect(evs.some((e) => e.k === 'gong')).toBe(true); expect(top).toBeGreaterThan(300); });
  it('the kite gives a point a second to whoever holds it', () => { const g = newGame({ mode: 'patang', map: 'chhat', target: 5, minutes: 0 }, seats(0, 0), 1), [a] = g.crew; g.phase = 'play'; g.sky = 1e9; a.x = g.kite!.x; a.y = g.kite!.y; run(g, 3, () => { a.inp = { ...REST, up: true }; }); expect(g.kite!.by).toBe(0); expect(a.score).toBeGreaterThan(2); run(g, 4); expect(g.phase).toBe('over'); expect(g.win).toEqual([0]); });
});

describe('Jugaad Jets computer players', () => {
  for (const m of MAPS) it(`finish a match at ${m.name}`, () => {
    const g = newGame({ map: m.id, target: 10, minutes: 4 }, seats(1, 2, 3, 2), 11); let worst = 0; const at = g.crew.map(() => ({ x: 0, y: 0, t: 0 }));
    while (g.phase !== 'over' && g.t < 250) { g.ev = []; step(g); for (const r of g.crew) { if (!Number.isFinite(r.x + r.y)) throw new Error('lost a robot'); const q = at[r.id]; if (r.dead > 0 || Math.hypot(r.x - q.x, r.y - q.y) > 34) { q.x = r.x; q.y = r.y; q.t = 0; } else worst = Math.max(worst, (q.t += TICK)); if (r.dead <= 0) expect(dist(g.w.f, r.x, r.y)).toBeGreaterThan(-2); } }
    expect(g.phase).toBe('over'); expect(g.crew.reduce((n, r) => n + r.kos, 0)).toBeGreaterThan(8); expect(worst, 'somebody stood about').toBeLessThan(14);
  });
  it('the better ones win', () => { let good = 0, poor = 0; for (let s = 1; s <= 5; s++) { const g = newGame({ map: MAPS[s % 6].id, target: 12, minutes: 4 }, seats(3, 1, 3, 1), s * 31); while (g.phase !== 'over') { g.ev = []; step(g); } good += g.crew[0].kos + g.crew[2].kos; poor += g.crew[1].kos + g.crew[3].kos; } expect(good).toBeGreaterThan(poor * 1.35); });
  it('hold out against the Night Siege for a few waves', () => { const g = newGame({ mode: 'siege', map: 'kabaad' }, seats(2, 2), 4); let boss = false; while (g.phase !== 'over' && g.wave < 6 && g.t < 500) { g.ev = []; step(g); if (g.beasts.some((b) => b.k === 'haathi')) boss = true; } expect(g.wave).toBeGreaterThanOrEqual(5); expect(boss).toBe(true); expect(g.points).toBeGreaterThan(500); });
});

describe('Jugaad Jets workshop', () => {
  it('can be finished step by step', () => {
    const g = newGame({ mode: 'workshop', map: 'chhat' }, seats(0), 1), me = g.crew[0]; me.x = 1500; me.y = 1400; let done = false, t = 0; const seen = new Set<number>();
    for (const s of STEPS) if (s.mark) expect(cast(g.w.f, s.mark[0], s.mark[1], s.mark[0], s.mark[1] + 40, 1) < 1 || g.w.planks.some((p) => s.mark![0] > p.x1 && s.mark![0] < p.x2 && Math.abs(p.y1 - s.mark![1] - 26) < 4), `nothing to stand on at ${s.mark}`).toBe(true);
    while (!done && t < 200) {
      t += TICK; g.ev = []; const L = g.lesson!, n = L.n, i: Input = { ...REST, aim: me.aim }; seen.add(n);
      if (g.phase === 'play') {
        const foe = g.crew.find((r) => r.id !== 0 && !r.gone && r.dead <= 0);
        if (L.mark && Math.hypot(L.mark[0] - me.x, L.mark[1] - me.y) > 20) { me.x += Math.sign(L.mark[0] - me.x) * 4; if (n === 1) { me.x = L.mark[0]; me.y = L.mark[1]; me.vy = 0; } if (n === 2) i.down = g.tick % 40 < 4; }
        if (n === 3 || n === 8) { if (foe) { me.hp = 100; i.aim = Math.atan2(foe.y - me.y - 2, foe.x - me.x); i.fire = true; if (n === 3) { const s = [-120, 120].find((o) => dist(g.w.f, foe.x + o, foe.y) > 20 && clear(g.w.f, foe.x + o, foe.y, foe.x, foe.y))!; me.x = foe.x + s; me.y = foe.y; me.vy = 0; } else { me.x = foe.x - 150; me.y = foe.y; me.vy = 0; } } }
        if (n === 4) i.dash = g.tick % 90 < 3; if (n === 5) { const s = g.shots.find((q) => q.by === -3); if (s) { i.aim = s.x < me.x ? Math.PI : 0; i.bat = Math.abs(s.x - me.x) < 82 && g.tick % 3 === 0; } }
        if (n === 6 && foe) { me.x = foe.x + (foe.x > 1580 ? -180 : 180); me.y = 1414; me.vy = 0; i.aim = foe.x > me.x ? 0.25 : Math.PI - 0.25; i.toss = g.tick % 60 < 3; } if (n === 7) { me.y = 1414; const c = g.crates.find((q) => q.life < 1e6 && q.y > 1300 && (q.item.t === 'launcher' || q.item.t === 'tape')); if (c) me.x += Math.sign(c.x - me.x) * 4; }
      }
      me.inp = i; step(g); done = teach(g, me, g.ev.slice(), TICK);
    }
    expect([...seen]).toEqual(STEPS.map((_, i) => i)); expect(done).toBe(true);
  });
});

// ------------------------------------------------------------------ WiFi
describe('Jugaad Jets over WiFi', () => {
  it('inputs survive the trip', () => { const i: Input = { mx: -0.42, up: true, down: false, aim: 1.234, fire: true, bat: false, toss: true, reload: false, swap: true, pick: false, dash: true }; expect(openInput(packInput(i))).toEqual(i); expect(Number.isFinite(openInput([NaN, 0, 'x' as any]).aim)).toBe(true); });
  it('a guest moves without waiting, sees the same match, can join late and come back', async () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let now = 0; const q: { at: number; n: number; f: () => void }[] = [], last: Record<string, number> = {}; let n = 0;
    const later = (line: string, f: () => void) => { const at = Math.max(last[line] || 0, now + 45 + rnd() * 25); last[line] = at; q.push({ at, n: n++, f }); }, pump = () => { q.sort((a, b) => a.at - b.at || a.n - b.n); while (q.length && q[0].at <= now) q.shift()!.f(); };
    let ear: (e: HostEv) => void = () => {}; const ears = new Map<number, (m: any) => void>(); let bytes = 0;
    const bridge: HostBridge = { start: async () => ({ port: 47800, addrs: ['192.168.1.5'] }), listen: async (f) => { ear = f; return () => {}; }, info() {}, send(cs, msg) { for (const c of cs) { bytes += msg.length; later('d' + c, () => ears.get(c)?.(JSON.parse(msg))); } }, kick() {}, stop() {} };
    const live = new LiveHost({ id: 'jugaad-jets', name: 'Jugaad Jets' }, 'Host', 4); await live.start(bridge); expect(live.joinUrl()).toBe(`http://192.168.1.5:47800/#/remote?room=${live.room}`); const net = new HostNet(live, { name: 'Host', look: 0, paint: 0 });
    class Phone { guest: Guest | null = null; token = ''; no = ''; subs = new Set<(d: any) => void>(); c = 0; constructor(c: number, public name: string, room = live.room) { this.open(c, room); }
      open(c: number, room = live.room) { this.c = c; ears.set(c, (m) => { if (m.t === 'welcome') this.token = m.token; if (m.t === 'deny') this.no = m.reason; if (m.t === 'live') this.subs.forEach((f) => f(m.d)); if (m.t === 'start' && !this.guest) this.guest = new Guest({ id: m.seat, name: this.name, lost: false, leave() {}, send: (d) => { const k = this.c; later('u' + k, () => ear({ kind: 'msg', client: k, data: JSON.stringify({ t: 'live', d }) })); }, on: (f) => { this.subs.add(f); return () => { this.subs.delete(f); }; } } satisfies LiveConn); }); later('u' + c, () => ear({ kind: 'join', client: c })); later('u' + c, () => ear({ kind: 'msg', client: c, data: JSON.stringify({ t: 'hello', room, name: this.name, token: this.token }) })); }
      drop() { const c = this.c; ears.delete(c); later('u' + c, () => ear({ kind: 'leave', client: c })); } }
    const wait = (ms: number, f?: () => void) => { for (let t = 0; t < ms; t += 1000 / 60) { now += 1000 / 60; pump(); f?.(); } }, a = new Phone(1, 'Asha'), bad = new Phone(2, 'Nosy', '0000'); wait(400);
    expect(bad.no).toBe('Wrong room code.'); expect(net.people.map((p) => p.peer.name)).toEqual(['Asha']); a.guest!.wish(5, 6); wait(200); expect(a.guest!.room!.people[1]).toEqual({ name: 'Asha', look: 5, paint: 6 });
    const g = newGame({ map: 'kabaad', target: 0, minutes: 3 }, [{ name: 'Host', ai: 2, look: 0, paint: 0 }, ...net.seats(), { name: 'Bot', ai: 2, look: 3, paint: 3 }], 5); net.begin(g);
    const host = () => { g.ev = []; net.before(g); step(g); net.after(g); }, hand = { i: { ...REST } as Input, t: 0 }, press = () => { if ((hand.t -= TICK) < 0) { hand.t = 0.2 + rnd() * 0.6; hand.i = { ...REST, mx: rnd() < 0.4 ? 1 : rnd() < 0.6 ? -1 : 0, up: rnd() < 0.5, down: rnd() < 0.1, aim: rnd() * 6 - 3, fire: rnd() < 0.5, dash: rnd() < 0.2 }; } return hand.i; };
    const was = new Map<number, [number, number]>(), off: number[] = []; let answered = 0;
    wait(20000, () => { host(); a.guest!.tick(press()); a.guest!.evs = []; const gg = a.guest!.g; if (!gg) return; const me = gg.crew[a.guest!.me], k = net.people[0]; was.set((a.guest as any).seq, [me.x, me.y]); const then = was.get(k.ack), real = g.crew[k.robot]; if (then && real.dead <= 0 && me.dead <= 0 && g.t > 4) { off.push(Math.hypot(then[0] - real.x, then[1] - real.y)); answered = k.ack; } });
    off.sort((x, y) => x - y); expect(off.length).toBeGreaterThan(400); expect(off[off.length >> 1]).toBeLessThan(0.5); expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(14); expect(answered).toBeGreaterThan(900); expect(bytes / 20 / 1024).toBeLessThan(70);
    const b = new Phone(3, 'Late'); wait(500, () => { host(); a.guest!.tick(press()); b.guest?.tick(REST); }); expect(b.guest!.me).toBe(2); expect(g.crew[2].name).toBe('Late'); expect(g.crew[2].ai).toBe(0);
    a.drop(); wait(400, host); expect(g.crew[1].ai).toBe(2); a.open(4); wait(500, () => { host(); a.guest!.tick(press()); }); expect(g.crew[1].ai).toBe(0); expect(a.guest!.me).toBe(1);
    g.phase = 'over'; g.win = [1]; net.table(g); wait(200); expect(a.guest!.done).toBe(true); expect(a.guest!.g!.crew.map((r) => r.kos)).toEqual(g.crew.map((r) => r.kos)); net.end(); wait(200); expect(a.guest!.g).toBe(null); expect(a.guest!.room!.people.length).toBe(3);
  });
});
