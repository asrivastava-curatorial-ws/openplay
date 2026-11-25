/** Tests for the games added in the 1.1 batch. */
import { describe, expect, it } from 'vitest';
import teen, { category, strength, value, type S as TP } from '../src/games/teen-patti';
import business, { BOARD, cityRent, fullSet, rentOf, type S as BB } from '../src/games/business-bharat';

/** card id from rank (2-14) and suit (0-3) */
const card = (r: number, s: number) => s * 13 + (r === 14 ? 0 : r - 1);
describe('teen patti', () => {
  it('ranks trail, pure sequence, sequence, colour, pair, high card', () => {
    const hands = [
      [card(5, 0), card(5, 1), card(5, 2)], [card(9, 1), card(10, 1), card(11, 1)], [card(9, 0), card(10, 1), card(11, 2)],
      [card(2, 3), card(7, 3), card(12, 3)], [card(13, 0), card(13, 1), card(4, 2)], [card(14, 0), card(12, 1), card(9, 2)],
    ];
    const cats = hands.map((h) => category(strength(h)));
    expect(cats).toEqual([5, 4, 3, 2, 1, 0]);
    for (let k = 1; k < hands.length; k++) expect(strength(hands[k - 1])).toBeGreaterThan(strength(hands[k]));
  });
  it('A-K-Q is the best run, then A-2-3, then K-Q-J', () => {
    const akq = strength([card(14, 0), card(13, 1), card(12, 2)]), a23 = strength([card(14, 0), card(2, 1), card(3, 2)]), kqj = strength([card(13, 0), card(12, 1), card(11, 2)]);
    expect(akq).toBeGreaterThan(a23); expect(a23).toBeGreaterThan(kqj);
  });
  it('muflis turns the order upside down and a joker is wild', () => {
    const lowCard = [card(2, 0), card(3, 1), card(5, 2)], trail = [card(8, 0), card(8, 1), card(8, 2)];
    expect(value({ v: 'muflis', joker: 0 }, lowCard)).toBeGreaterThan(value({ v: 'muflis', joker: 0 }, trail));
    // with 7s wild, 7-K-K is a trail of kings
    expect(category(value({ v: 'joker', joker: 7 }, [card(7, 0), card(13, 1), card(13, 2)]))).toBe(5);
  });
  it('computer players finish a game and no chips appear or vanish', async () => {
    for (const variant of ['classic', 'muflis', 'joker']) {
      const E = teen.engine;
      let s = E.setup({ players: 4, seed: 31, options: { variant, stack: 1000, hands: 15 } }) as TP;
      let sideShows = 0;
      for (let k = 0; k < 6000 && !E.result(s); k++) {
        const acting = E.toAct(s);
        if (!acting.length) { const total = s.pl.reduce((n, p) => n + p.stack, 0); expect(total).toBe(4000); s = E.advance!(s) as TP; continue; }
        const a = await E.bot!(s, acting[0], 2);
        if (a.k === 'side') sideShows++;
        s = E.apply(s, a, acting[0]) as TP;
      }
      expect(E.result(s)).not.toBeNull();
      expect(s.pl.reduce((n, p) => n + p.stack, 0)).toBe(4000);
      if (variant === 'classic') expect(sideShows).toBeGreaterThan(0);
    }
  });
});

describe('business bharat', () => {
  const E = business.engine;
  it('rent doubles for a whole group and climbs with houses; mortgages stop rent', () => {
    const s = E.setup({ players: 2, seed: 3, options: { rounds: 30, cash: 15000 } }) as BB;
    s.own[1] = 0; expect(fullSet(s, 1)).toBe(false);
    const single = rentOf(s, 1, 7);
    s.own[3] = 0; expect(fullSet(s, 1)).toBe(true);
    expect(rentOf(s, 1, 7)).toBe(single * 2);
    s.houses[1] = 1; expect(rentOf(s, 1, 7)).toBe(cityRent(1, 1, true));
    s.houses[1] = 5; expect(rentOf(s, 1, 7)).toBeGreaterThan(cityRent(1, 4, true));
    s.mort[3] = true; s.houses[1] = 0; expect(rentOf(s, 3, 7)).toBe(0);
    expect(BOARD.filter((q) => q.k === 'prop').length).toBe(22);
  });
  it('houses go up evenly across a group', () => {
    const s = E.setup({ players: 2, seed: 3, options: { rounds: 30, cash: 15000 } }) as BB;
    s.own[6] = s.own[8] = s.own[9] = 0;
    let L = E.legal(s, 0).filter((a) => a.k === 'build');
    expect(L.map((a) => a.pos).sort()).toEqual([6, 8, 9]);
    const t = E.apply(s, L.find((a) => a.pos === 6)!, 0) as BB;
    L = E.legal(t, 0).filter((a) => a.k === 'build');
    expect(L.map((a) => a.pos).sort()).toEqual([8, 9]);
  });
  it('computer players play whole games without breaking the rules', async () => {
    for (const players of [2, 4, 6]) {
      let s = E.setup({ players, seed: 100 + players, options: { rounds: 30, cash: 15000 } }) as BB;
      let k = 0;
      for (; k < 20000 && !E.result(s); k++) {
        const who = E.toAct(s)[0];
        s = E.apply(s, await E.bot!(s, who, 2), who) as BB;
        for (const p of s.pl) expect(p.cash).toBeGreaterThanOrEqual(0);
        s.houses.forEach((h, j) => { if (h) expect(fullSet(s, j)).toBe(true); });
      }
      expect(E.result(s), `${players} players`).not.toBeNull();
      expect(s.own.some((o) => o >= 0)).toBe(true);
    }
  });
});

import { LEVELS as MC_LEVELS, SECRET as MC_SECRET, build as mcBuild, newGame as mcNew, step as mcStep, type LevelDef as MCLevel } from '../src/games/mutant-city/engine';
/** can the agent get from the start to every place that matters? (stand cells, walks, falls, jumps up to 3 tiles and 5 across) */
function mcReach(def: MCLevel, seed = 101) {
  const { w, h, grid } = mcBuild(def, seed);
  const shard = def.gate, gate = def.gate.toUpperCase();
  const run = (open: boolean) => {
    const block = (x: number, y: number) => x < 0 || x >= w || y >= h ? true : y < 0 ? false : grid[y][x] === '#' || (!open && grid[y][x] === gate);
    const floor = (x: number, y: number) => block(x, y) || (y >= 0 && y < h && grid[y][x] === '=');
    const bad = (x: number, y: number) => y >= 0 && y < h && (grid[y][x] === '~' || grid[y][x] === '^');
    const stand = (x: number, y: number) => y >= 1 && y < h && !block(x, y) && !block(x, y - 1) && floor(x, y + 1) && !bad(x, y) && !bad(x, y + 1);
    let sx = 0, sy = 0;
    grid.forEach((row, y) => row.forEach((ch, x) => { if (ch === 'P') { sx = x; sy = y; } }));
    const seen = new Set<number>([sy * w + sx]), q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.pop()!;
      const go = (nx: number, ny: number) => { if (nx < 0 || nx >= w || ny < 0 || ny >= h || !stand(nx, ny) || seen.has(ny * w + nx)) return; seen.add(ny * w + nx); q.push([nx, ny]); };
      for (const dx of [-1, 1]) { if (stand(x + dx, y)) go(x + dx, y); else if (!block(x + dx, y) && !block(x + dx, y - 1)) { let fy = y; while (fy < h && !stand(x + dx, fy)) fy++; go(x + dx, fy); } }
      for (let dy = 0; dy <= 3; dy++) for (let dx = -5; dx <= 5; dx++) if (Math.abs(dx) <= (dy <= 1 ? 5 : dy === 2 ? 4 : 3) && !block(x, y - dy - 1)) go(x + dx, y - dy);
      for (let dy = 1; dy <= 8; dy++) for (let dx = -6; dx <= 6; dx++) go(x + dx, y + dy);
    }
    const touch = (pred: (ch: string) => boolean) => { const out: boolean[] = []; grid.forEach((row, y) => row.forEach((ch, x) => { if (pred(ch)) { let ok = false; for (let dy = 0; dy <= 4 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) if (seen.has((y + dy) * w + x + dx)) ok = true; out.push(ok); } })); return out; };
    return { touch };
  };
  const closed = run(false), open = run(true);
  return {
    shard: def.boss || def.secret ? [true] : closed.touch((ch) => ch === shard),
    hostage: open.touch((ch) => ch === 'H'), exit: open.touch((ch) => ch === 'X' || ch === 'x'),
    keys: open.touch((ch) => ch === 'K'), lockers: open.touch((ch) => ch === 'L'), secret: open.touch((ch) => ch === 'S'),
  };
}
describe('mutant city', () => {
  it('every level can be finished: shard before the gate, then hostage, keys, lockers and the exit', () => {
    for (const [i, def] of [...MC_LEVELS, MC_SECRET].entries()) for (const seed of [101, 101 + i * 37, 977]) {
      const r = mcReach(def, seed);
      for (const [what, list] of Object.entries(r)) expect(list.every(Boolean), `${def.name}: ${what} ${JSON.stringify(list)}`).toBe(true);
      if (!def.boss && !def.secret) expect(r.shard.length, def.name).toBe(1);
    }
  });
  it('the agent runs, jumps, shoots and picks things up', () => {
    const g = mcNew(0);
    const x0 = g.hero.x;
    for (let k = 0; k < 150; k++) mcStep(g, 1 / 60, { left: false, right: true, jump: false, fire: k % 10 === 0, bomb: false });
    expect(g.hero.x).toBeGreaterThan(x0 + 60);
    expect(g.score).toBeGreaterThan(0); // the gems on the start chunk
    let rose = 0;
    for (let k = 0; k < 30; k++) { mcStep(g, 1 / 60, { left: false, right: false, jump: true, fire: false, bomb: false }); rose = Math.min(rose, g.hero.vy); }
    expect(rose).toBeLessThan(-200);
  });
  it('the Skull Tank can be destroyed with plasma, and its exit then opens', () => {
    const g = mcNew(6);
    const boss = g.ents.find((e) => e.k === 'boss')!;
    expect(boss).toBeTruthy();
    g.plasma = 999; g.hero.x = boss.x - 120; g.hero.y = 12 * 16 - 6; g.hero.power = 999;
    for (let k = 0; k < 60 * 120 && !boss.dead; k++) { g.hero.face = Math.sign(boss.x - g.hero.x) || 1; mcStep(g, 1 / 120, { left: boss.x < g.hero.x, right: false, jump: false, fire: true, bomb: k % 240 === 0 }); g.dialog = ''; }
    expect(boss.dead).toBe(true);
    expect(g.grid.some((row) => row.includes('X'))).toBe(true);
    // walk to the exit
    const ex = g.grid.flatMap((row, y) => row.map((ch, x) => (ch === 'X' ? [x, y] : null))).find(Boolean)!;
    g.hero.x = ex[0] * 16 + 3; g.hero.y = ex[1] * 16 - 6;
    mcStep(g, 1 / 120, { left: false, right: false, jump: false, fire: false, bomb: false });
    expect(g.done).toBe('exit');
  });
  it('the shard opens the gate, the hostage gives the keycard and the exit needs it', () => {
    const g = mcNew(0);
    const at = (ch: string) => g.grid.flatMap((row, y) => row.map((c, x) => (c === ch ? [x, y] : null))).find(Boolean) as number[] | undefined;
    const go = (x: number, y: number, right = false) => { g.hero.x = x * 16 + 3; g.hero.y = y * 16 - 6; g.hero.vx = 0; g.hero.vy = 0; for (let k = 0; k < (right ? 40 : 4); k++) mcStep(g, 1 / 120, { left: false, right, jump: false, fire: false, bomb: false }); };
    const gate = at('R')!;
    go(gate[0] - 1, 12, true); expect(at('R')).toBeTruthy(); // no shard yet: still closed
    const shard = g.items.find((i) => i.k === 'r')!;
    go(Math.floor(shard.x / 16), Math.floor(shard.y / 16)); expect(g.shards).toContain('r');
    go(gate[0] - 1, 12, true); expect(at('R')).toBeFalsy();
    const ex = at('X')!;
    go(ex[0], ex[1]); expect(g.done).toBe(''); // no keycard
    const h = g.items.find((i) => i.k === 'H')!;
    go(Math.floor(h.x / 16), Math.floor(h.y / 16)); expect(g.card).toBe(true); expect(g.dialog).toContain('keycard');
    g.dialog = '';
    go(ex[0], ex[1]); expect(g.done).toBe('exit');
  });
  it('the secret way out in the tunnels leads to the stash', () => {
    const g = mcNew(3);
    const s = g.grid.flatMap((row, y) => row.map((c, x) => (c === 'S' ? [x, y] : null))).find(Boolean)!;
    g.hero.x = s[0] * 16 + 3; g.hero.y = s[1] * 16 - 6;
    mcStep(g, 1 / 120, { left: false, right: false, jump: false, fire: false, bomb: false });
    expect(g.done).toBe('secret');
    const b = mcNew(-1, { lives: 2, score: 5000, grenades: 1, secretFrom: 3 });
    expect(b.def.secret).toBe(true); expect(b.score).toBe(5000); expect(b.secretFrom).toBe(3);
  });
});

import { autopilot as ssPilot, continueGame as ssContinue, newGame as ssNew, step as ssStep, type Game as SSGame } from '../src/games/swarm-strike/engine';
import { STAGES as SS_STAGES } from '../src/games/swarm-strike/stages';
describe('swarm strike', () => {
  const idle = { dx: 0, dy: 0, fire: false, bomb: false, focus: false };
  const run = (g: SSGame, secs: number, until: () => boolean) => { for (let t = 0; t < secs && !until(); t += 1 / 60) { ssStep(g, 1 / 60, ssPilot(g)); g.events.length = 0; g.fx.length = 0; } };
  it('every stage can be flown to the end and its boss destroyed', () => {
    for (let st = 0; st < SS_STAGES.length; st++) {
      const g = ssNew(st, 1, 7);
      g.ship.power = 4; g.ship.sub = 'L'; g.ship.subLv = 2;
      run(g, 400, () => { g.ship.inv = 9; return g.phase === 'clear'; });
      expect(g.phase, SS_STAGES[st].name).toBe('clear');
      expect(g.boss!.hp).toBeLessThanOrEqual(0);
      expect(g.bonus).toBeGreaterThanOrEqual(10000 * (st + 1));
      expect(g.next).toBe(SS_STAGES[st].waves.length);
    }
  });
  it('a careful pilot gets through the first stage without being invincible', () => {
    const g = ssNew(0, 1, 3);
    run(g, 300, () => g.phase === 'clear' || g.phase === 'over');
    expect(g.phase).toBe('clear');
  });
  it('capsules power up the guns, medals grow in value and bombs clear the screen', () => {
    const g = ssNew(0, 1, 1), s = g.ship;
    const give = (k: any) => { g.items.push({ x: s.x, y: s.y, vx: 0, vy: 0, k, t: 0 }); ssStep(g, 1 / 60, idle); };
    give('P'); expect(s.power).toBe(2);
    give('L'); expect([s.sub, s.subLv]).toEqual(['L', 1]);
    give('L'); expect(s.subLv).toBe(2);
    give('S'); expect([s.sub, s.subLv]).toEqual(['S', 2]);
    const sc = g.score; give('medal'); give('medal'); expect(g.score - sc).toBe(300);
    for (let i = 0; i < 20; i++) g.bullets.push({ x: 100 + i * 5, y: 100, vx: 0, vy: 10, r: 4, k: 'orb', acc: 0 });
    const b = s.bombs; ssStep(g, 1 / 60, { ...idle, bomb: true });
    expect(g.bullets.length).toBe(0); expect(s.bombs).toBe(b - 1); expect(s.bombT).toBeGreaterThan(0);
  });
  it('a hit costs a ship and some power; after the last one you may continue', () => {
    const g = ssNew(1, 1, 1), s = g.ship;
    s.power = 3; s.sub = 'M'; s.subLv = 1; s.inv = 0;
    g.bullets.push({ x: s.x, y: s.y, vx: 0, vy: 0, r: 4, k: 'orb', acc: 0 });
    ssStep(g, 1 / 60, idle);
    expect(s.lives).toBe(2); expect(s.power).toBe(2); expect(s.sub).toBe(null);
    for (let k = 0; k < 200; k++) ssStep(g, 1 / 60, idle);
    s.lives = 0; s.inv = 0; s.shield = true;
    g.bullets.push({ x: s.x, y: s.y, vx: 0, vy: 0, r: 4, k: 'orb', acc: 0 });
    ssStep(g, 1 / 60, idle);
    expect(s.shield).toBe(false); expect(s.lives).toBe(0); // the shield took it
    s.inv = 0; g.bullets.push({ x: s.x, y: s.y, vx: 0, vy: 0, r: 4, k: 'orb', acc: 0 });
    ssStep(g, 1 / 60, idle);
    expect(g.phase).toBe('over');
    expect(ssContinue(g)).toBe(true);
    expect(g.phase).toBe('play'); expect(g.score).toBe(0); expect(g.continues).toBe(2); expect(s.lives).toBe(2);
  });
  it("the Hive Mind's core is shielded while its pods live", () => {
    const g = ssNew(4, 1, 1);
    g.clock = 999; g.next = SS_STAGES[4].waves.length;
    for (let k = 0; k < 60 * 8 && !(g.boss && g.boss.phase > 0); k++) ssStep(g, 1 / 60, { ...idle, dy: 0 });
    const core = g.boss!;
    expect(core.k).toBe('hivemind');
    expect(g.foes.filter((f) => f.k === 'pod').length).toBe(4);
    const before = core.hp;
    g.ship.x = core.x; g.ship.inv = 99; g.ship.power = 5;
    for (let k = 0; k < 60; k++) ssStep(g, 1 / 60, { ...idle, fire: true });
    const shielded = before - core.hp;
    for (const p of g.foes) if (p.k === 'pod') p.hp = 0;
    for (let k = 0; k < 30; k++) ssStep(g, 1 / 60, { ...idle, fire: true });
    expect(g.foes.filter((f) => f.k === 'pod').length).toBe(0);
    const mid = core.hp;
    for (let k = 0; k < 60; k++) ssStep(g, 1 / 60, { ...idle, fire: true });
    expect(mid - core.hp).toBeGreaterThan(shielded * 3);
  });
});

import { newRace as ttRace, rescue as ttRescue, step as ttStep } from '../src/games/turbo-tracks/engine';
import { TRACKS as TT_TRACKS } from '../src/games/turbo-tracks/tracks';
describe('turbo tracks', () => {
  const none = { up: false, down: false, left: false, right: false, nitro: false };
  it('six computer drivers finish every circuit, lap by lap', () => {
    for (let i = 0; i < TT_TRACKS.length; i++) {
      const rc = ttRace(i, 2, 1, 11, true);
      while (rc.phase !== 'done' && rc.t < 300) { ttStep(rc, 1 / 60, none); rc.events.length = 0; rc.fx.length = 0; }
      expect(rc.phase, TT_TRACKS[i].name).toBe('done');
      for (const c of rc.cars) { expect(c.finished, `${TT_TRACKS[i].name} ${c.name}`).toBeGreaterThan(0); expect(c.laps.length).toBe(2); }
      expect(new Set(rc.cars.map((c) => c.place)).size).toBe(6);
      expect(rc.order.length).toBe(6);
    }
  });
  it('counts laps only going forwards and puts a lost car back on the road', () => {
    const rc = ttRace(0, 3, 1, 1);
    const you = rc.cars.find((c) => !c.ai)!;
    for (let k = 0; k < 200; k++) ttStep(rc, 1 / 60, none); // the countdown
    expect(rc.phase).toBe('race');
    for (let k = 0; k < 120; k++) ttStep(rc, 1 / 60, { ...none, up: true });
    expect(you.prog).toBeGreaterThan(100);
    // reverse over the line: no lap is counted
    you.x = rc.track.pts[2].x; you.y = rc.track.pts[2].y; you.idx = 2; you.prog = 16; you.a += Math.PI;
    for (let k = 0; k < 60; k++) ttStep(rc, 1 / 60, { ...none, up: true });
    expect(you.lap).toBe(0); expect(you.prog).toBeLessThan(16);
    you.x += 900; you.y += 900;
    ttRescue(rc, you);
    const p = rc.track.pts[you.idx];
    expect(Math.hypot(you.x - p.x, you.y - p.y)).toBeLessThan(1);
  });
});

import { newMatch as fsMatch, step as fsStep } from '../src/games/five-a-side/engine';
describe('five-a-side', () => {
  const idle = { mx: 0, my: 0, pass: false, shoot: false };
  it('two computer teams play a whole match with goals, saves and tackles', () => {
    const m = fsMatch(60, [false, false], 1, 4);
    const seen = new Set<string>();
    while (m.phase !== 'over' && m.t < 200) { fsStep(m, 1 / 120, [idle, idle]); for (const e of m.events) seen.add(e); m.events.length = 0; }
    expect(m.phase).toBe('over');
    expect(m.score[0] + m.score[1]).toBeGreaterThan(0);
    for (const e of ['pass', 'shot', 'tackle', 'goal', 'whistle']) expect(seen.has(e), e).toBe(true);
  });
  it('passing hands control to the receiver, and a held shot is harder', () => {
    const m = fsMatch(60, [true, false], 1, 1);
    for (let k = 0; k < 140; k++) fsStep(m, 1 / 120, [idle, idle]);
    expect(m.phase).toBe('play');
    const kicker = m.ctrl[0];
    expect(m.owner).toBe(kicker);
    fsStep(m, 1 / 120, [{ ...idle, pass: true, mx: 0, my: -1 }, idle]);
    expect(m.owner).toBe(-1);
    expect(m.ctrl[0]).not.toBe(kicker);
    // give the ball back and shoot: a short tap and a long hold
    const speed = (hold: number) => {
      const g = fsMatch(60, [true, false], 1, 2);
      for (let k = 0; k < 140; k++) fsStep(g, 1 / 120, [idle, idle]);
      for (const p of g.pl) if (p.team === 1 && p.role) { p.x = 600; p.y = 20 + p.role * 40; }
      for (let k = 0; k < hold; k++) fsStep(g, 1 / 120, [{ ...idle, shoot: true }, idle]);
      fsStep(g, 1 / 120, [idle, idle]);
      return Math.hypot(g.ball.vx, g.ball.vy);
    };
    expect(speed(90)).toBeGreaterThan(speed(2) + 100);
  });
});

import { HALF as BD_HALF, NET as BD_NET, fly as bdFly, newGame as bdNew, step as bdStep } from '../src/games/shuttle-smash/engine';
describe('shuttle smash', () => {
  const idle = { left: false, right: false, jump: false, power: false, touch: false };
  it('the shuttle has strong drag: a hard hit slows to its falling speed', () => {
    const r = bdFly(0, 2, 30, 0, (_x, _y, t) => t > 1.2);
    expect(Math.hypot(r.vx, r.vy)).toBeLessThan(9);
    expect(r.x).toBeLessThan(12);
  });
  it('two computer players finish a game to 11 with rallies and the right winner', () => {
    const g = bdNew([false, false], 11, 1, 1, 5);
    let points = 0;
    while (g.phase !== 'over' && g.t < 900) { bdStep(g, 1 / 120, [idle, idle]); points += g.events.filter((e) => e === 'point').length; g.events.length = 0; }
    expect(g.phase).toBe('over');
    expect(g.games[g.winner as 0 | 1]).toBe(1);
    expect(points).toBeGreaterThanOrEqual(11);
    expect(Math.abs(g.s.x)).toBeLessThan(BD_HALF + 3);
    void BD_NET;
  });
  it('you serve and a rally starts; a swing at nothing misses', () => {
    const g = bdNew([true, false], 21, 1, 1, 3);
    bdStep(g, 1 / 120, [{ ...idle, power: true }, idle]);
    expect(g.phase).toBe('rally');
    expect(g.s.vx).toBeGreaterThan(0);
    const rally = g.rally;
    bdStep(g, 1 / 120, [idle, idle]); bdStep(g, 1 / 120, [{ ...idle, touch: true }, idle]);
    expect(g.rally).toBe(rally); // the shuttle is already on its way across
  });
});

import { landing as bvLanding, newGame as bvNew, step as bvStep } from '../src/games/beach-volley/engine';
describe('beach volley', () => {
  const idle = { left: false, right: false, jump: false, hit: false };
  it('four computer players finish a set with digs, sets and spikes', () => {
    const g = bvNew([false, false], 11, 1, 1, 2);
    const seen = new Set<string>();
    while (g.phase !== 'over' && g.t < 900) { bvStep(g, 1 / 120, [idle, idle]); for (const e of g.events) seen.add(e); g.events.length = 0; }
    expect(g.phase).toBe('over');
    expect(Math.max(...g.score)).toBeGreaterThanOrEqual(11);
    expect(Math.abs(g.score[0] - g.score[1])).toBeGreaterThanOrEqual(2);
    for (const e of ['serve', 'bump', 'spike', 'point']) expect(seen.has(e), e).toBe(true);
  });
  it('a held serve goes deeper than a tapped one', () => {
    const depth = (hold: number) => {
      const g = bvNew([true, false], 21, 1, 1, 1);
      for (let k = 0; k < hold; k++) bvStep(g, 1 / 120, [{ ...idle, hit: true }, idle]);
      bvStep(g, 1 / 120, [idle, idle]);
      return bvLanding(g.ball).x;
    };
    expect(depth(100)).toBeGreaterThan(depth(4) + 2);
  });
});

import { newGame as atNew, scoreText as atScore, step as atStep } from '../src/games/ace-tennis/engine';
describe('ace tennis', () => {
  const idle = { mx: 0, my: 0, top: false, slice: false };
  it('two computer players finish a short set with serves, rallies and the right score', () => {
    const g = atNew([false, false], 'clay', 4, 1, 1, 7);
    while (g.phase !== 'over' && g.t < 1500) { atStep(g, 1 / 120, [idle, idle]); g.events.length = 0; }
    expect(g.phase).toBe('over');
    const [a, b] = g.history[0];
    expect(Math.max(a, b)).toBeGreaterThanOrEqual(4);
    expect(Math.abs(a - b) >= 2 || Math.max(a, b) === 5).toBe(true);
  });
  it('tennis scoring: deuce and advantage', () => {
    const g = atNew([true, false], 'hard', 6, 1, 1, 1);
    g.pts = [3, 3]; expect(atScore(g)).toBe('Deuce');
    g.pts = [4, 3]; expect(atScore(g)).toBe('Advantage you');
    g.pts = [2, 1]; expect(atScore(g)).toBe('30 – 15');
  });
  it('you toss and serve: the ball heads for the diagonal box', () => {
    const g = atNew([true, false], 'hard', 6, 1, 1, 2);
    atStep(g, 1 / 120, [{ ...idle, top: true }, idle]);
    let k = 0;
    for (; k < 120 && g.phase === 'toss'; k++) atStep(g, 1 / 120, [{ ...idle, top: k > 40 && k % 2 === 0 }, idle]);
    expect(g.phase).toBe('serve');
    expect(g.b.vy).toBeGreaterThan(10);
    expect(g.b.vx).toBeLessThan(0); // from the deuce side, across to the left box
  });
});

import { HOOP as HR_HOOP, RIM as HR_RIM, newGame as hrNew, step as hrStep } from '../src/games/hoop-rush/engine';
describe('hoop rush', () => {
  const idle = { left: false, right: false, jump: false, shoot: false, pass: false };
  it('a computer game runs four quarters with baskets, rebounds and steals', () => {
    const g = hrNew([false, false], 60, 0, 1, 3);
    const seen = new Set<string>();
    while (g.phase !== 'over' && g.t < 600) { hrStep(g, 1 / 120, [idle, idle]); for (const e of g.events) seen.add(e); g.events.length = 0; }
    expect(g.phase).toBe('over');
    expect(g.quarter).toBeGreaterThanOrEqual(4);
    expect(g.score[0]).not.toBe(g.score[1]);
    for (const e of ['shot', 'score', 'rebound', 'dribble']) expect(seen.has(e), e).toBe(true);
  });
  it('a perfectly timed open shot from close range drops in for two', () => {
    let made = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const g = hrNew([true, false], 120, 0, 1, seed);
      g.phase = 'play'; for (const p of g.pl) { p.x = p.team === 1 ? -10 : 0; }
      const me = g.pl[0]; me.x = HR_HOOP - 3.5; me.face = 1; g.ball.holder = 0; g.ctrl[0] = 0;
      me.charge = 0.82; g.prev[0] = { ...idle, shoot: true };
      hrStep(g, 1 / 120, [idle, idle]);
      for (let k = 0; k < 400 && g.phase === 'play'; k++) hrStep(g, 1 / 120, [idle, idle]);
      if (g.score[0] === 2) made++;
    }
    expect(made).toBeGreaterThanOrEqual(7);
    void HR_RIM;
  });
});

import { RIVERS as RR_RIVERS, centre as rrCentre, flow as rrFlow, half as rrHalf, newRace as rrRace, step as rrStep } from '../src/games/rapid-run/engine';
describe('rapid run', () => {
  const idle = { left: false, right: false, fwd: false, back: false };
  it('four kayakers race to the bottom of every river', () => {
    for (let i = 0; i < RR_RIVERS.length; i++) {
      const rc = rrRace(i, 'race', 1, 3); rc.boats[0].ai = true;
      while (rc.phase !== 'done' && rc.t < 400) { rrStep(rc, 1 / 60, idle); rc.events.length = 0; rc.fx.length = 0; }
      expect(rc.phase, RR_RIVERS[i].name).toBe('done');
      expect(rc.boats.filter((b) => b.done).length).toBeGreaterThanOrEqual(3);
    }
  });
  it('gates sit in the water and the red ones in slack water below a rock', () => {
    for (let i = 0; i < RR_RIVERS.length; i++) {
      const rc = rrRace(i, 'slalom', 1, 1), d = rc.river.def;
      for (const g of rc.river.gates) {
        const c = rrCentre(d, g.y), h = rrHalf(d, g.y);
        expect(g.x1 > c - h && g.x2 < c + h, `${d.name} gate ${g.n}`).toBe(true);
        if (g.up) expect(rrFlow(rc.river, (g.x1 + g.x2) / 2, g.y)[1]).toBeLessThan(d.flow * 0.8);
      }
    }
  });
  it('alternate strokes drive the boat straight on; one side turns it', () => {
    const go = (seq: (k: number) => typeof idle) => { const rc = rrRace(0, 'slalom', 1, 1); rc.phase = 'go'; const b = rc.boats[0]; b.x = rrCentre(rc.river.def, 8); for (let k = 0; k < 120; k++) rrStep(rc, 1 / 60, seq(k)); return b; };
    const straight = go((k) => ({ ...idle, left: Math.floor(k / 25) % 2 === 0, right: Math.floor(k / 25) % 2 === 1 }));
    const turn = go(() => ({ ...idle, right: true }));
    expect(Math.abs(straight.a)).toBeLessThan(0.6);
    expect(turn.a).toBeGreaterThan(0.6);
    expect(straight.u).toBeGreaterThan(1);
  });
});

describe('updraft', () => {
  it('builds three sites with a launch facing into the wind and a flat landing field', async () => {
    const { SITES, terrain, height, slopeAt, N, CELL } = await import('../src/games/updraft/terrain');
    for (const s of SITES) {
      const T = terrain(s);
      const up = (s.windFrom * Math.PI) / 180, ux = Math.sin(up), uy = -Math.cos(up);
      expect(Math.cos(T.launch.hd) * ux + Math.sin(T.launch.hd) * uy).toBeGreaterThan(0.99);
      expect(T.launch.z - height(T, T.launch.x + ux * 200, T.launch.y + uy * 200)).toBeGreaterThan(35);
      expect(slopeAt(T, T.lz.x, T.lz.y)).toBeLessThan(0.05);
      // the physics surface passes exactly through the mesh's corners
      for (const [i, j] of [[10, 20], [200, 133], [384, 384]]) expect(height(T, i * CELL, j * CELL)).toBeCloseTo(T.h[j * N + i], 3);
      for (const [x, y, r] of s.tasks.flatMap((t) => t.tps)) { expect(x).toBeGreaterThan(r); expect(y).toBeGreaterThan(r); expect(x).toBeLessThan(16000 - r); expect(y).toBeLessThan(16000 - r); }
    }
  });
  it('glides about 8 to 1 in still air, faster and steeper on the bar', async () => {
    const { newGame, step } = await import('../src/games/updraft/engine');
    const run = (bar: number) => {
      const g = newGame(2, 'xc', 0, 1, 3), me = g.pilots[0];
      g.thermals = []; g.wind = { x: 0, y: 0, speed: 0, from: 0 }; g.phase = 'fly';
      Object.assign(me, { state: 'fly', x: 8000, y: 12000, z: 4400, hd: 0, V: 10.4 });
      for (let k = 0; k < 120 * 5; k++) step(g, 1 / 120, { turn: 0, brake: 0, bar, ears: false });
      const x0 = me.x, z0 = me.z;
      for (let k = 0; k < 120 * 20; k++) step(g, 1 / 120, { turn: 0, brake: 0, bar, ears: false });
      return (me.x - x0) / (z0 - me.z - 0.26 * (g.clock * 0) );
    };
    const trim = run(0), fast = run(1);
    expect(trim).toBeGreaterThan(6); expect(trim).toBeLessThan(9);
    expect(fast).toBeLessThan(trim);
  });
  it('a flare softens the touchdown and holding the brakes too long stalls the wing', async () => {
    const { newGame, step } = await import('../src/games/updraft/engine');
    const land = (flare: number) => {
      const g = newGame(1, 'spot', 0, 1, 5), me = g.pilots[0];
      g.thermals = []; g.wind = { x: 0, y: 0, speed: 0, from: 0 };
      for (let k = 0; k < 120 * 200 && me.state === 'fly'; k++) {
        const agl = me.z - (g.T.h[0] * 0 + require_h(g, me));
        step(g, 1 / 120, { turn: 0, brake: flare && agl < flare ? 1 : 0, bar: 0, ears: false });
      }
      return me.land!;
    };
    const require_h = (g: any, me: any) => { const { height } = terrainMod; return height(g.T, me.x, me.y); };
    const terrainMod = await import('../src/games/updraft/terrain');
    // no flare: you run in at full speed; a flare in the last couple of metres sets you down; flaring far
    // too high stalls the wing and drops you in
    const plain = land(0), timed = [0.5, 1, 1.5, 2].map(land), early = land(5);
    expect(plain.hard).toBe(true);
    for (const t of timed) { expect(t.hard).toBe(false); expect(t.gs).toBeLessThan(plain.gs - 2); }
    expect(early.hard).toBe(true);
    const g = newGame(2, 'xc', 0, 1, 3), me = g.pilots[0];
    g.thermals = []; g.phase = 'fly'; Object.assign(me, { state: 'fly', x: 8000, y: 12000, z: 4000, hd: 0, V: 10.4 });
    let stalled = false;
    for (let k = 0; k < 120 * 4; k++) { step(g, 1 / 120, { turn: 0, brake: 1, bar: 0, ears: false }); if (me.stalled > 0) stalled = true; }
    expect(stalled).toBe(true);
  });
  it('circling in a thermal climbs, and the AI field flies the task', async () => {
    const { newGame, step, finish, ranking, core } = await import('../src/games/updraft/engine');
    const g = newGame(2, 'xc', 0, 1, 9), me = g.pilots[0];
    g.phase = 'fly';
    const th = [...g.thermals].sort((a, b) => b.S - a.S)[0];
    th.t0 = g.clock - th.grow - 20; th.life = 900; th.S = 5;
    for (const p of g.pilots.slice(1)) p.state = 'landed';
    step(g, 1 / 120, { turn: 0, brake: 0, bar: 0, ears: false });
    const c = core(th, th.h0 + 600);
    Object.assign(me, { state: 'fly', x: c.x + th.R * 0.35, y: c.y, z: th.h0 + 600, hd: Math.PI / 2, V: 10 });
    const z0 = me.z;
    for (let k = 0; k < 120 * 12; k++) step(g, 1 / 120, { turn: 0.55, brake: 0.2, bar: 0, ears: false });
    expect(me.z - z0).toBeGreaterThan(100);
    // an all-computer race on Bir's short task gets someone to goal
    const r = newGame(2, 'race', 0, 2, 11);
    r.pilots[0].ai = true; r.pilots[0].launchAt = 0; r.pilots[0].skill = 0.9; r.pilots[0].mc = 1.8;
    for (let k = 0; k < 60 * 900 && r.pilots[0].state !== 'landed' && !r.pilots[0].goal; k++) { step(r, 1 / 60, { turn: 0, brake: 0, bar: 0, ears: false }); r.events.length = 0; }
    finish(r);
    const rank = ranking(r);
    expect(rank[0].goal).toBeGreaterThan(0);
    expect(r.pilots.every((p) => p.state === 'landed' || p.goal)).toBe(true);
  });
});

describe('waymark', () => {
  it('builds three areas with reachable courses on real features', async () => {
    const { AREAS, area, blockedAt, router, fastest, V, vegAt } = await import('../src/games/waymark/terrain');
    for (const d of AREAS) {
      const A = area(d);
      expect(A.courses.map((c) => c.controls.length)).toEqual([5, 8, 11]);
      expect(A.lines.some((l) => l.kind === 'path')).toBe(true);
      expect(A.lines.some((l) => l.kind === 'stream')).toBe(true);
      const rt = router(A), c = A.courses[0];
      for (const q of c.controls) expect(blockedAt(A, q.x, q.y)).toBe(false);
      const pts: [number, number][] = [c.start, ...c.controls.map((q) => [q.x, q.y] as [number, number]), c.finish];
      for (let k = 0; k < pts.length - 1; k++) { const f = fastest(rt, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]); expect(f.time).toBeLessThan(600); expect(f.time).toBeGreaterThan(Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) / 7); }
      // the map's colours match the ground you run on
      expect(vegAt(A, c.start[0], c.start[1])).not.toBe(V.WATER);
    }
  });
  it('runs fast on paths, slowly in thicket, and never through water or cliffs', async () => {
    const { AREAS, area, speedAt, PATH_SPEED, SPEED, V } = await import('../src/games/waymark/terrain');
    const A = area(AREAS[0]);
    expect(PATH_SPEED[0]).toBeGreaterThan(SPEED[V.FOREST]);
    expect(SPEED[V.FIGHT]).toBeLessThan(SPEED[V.SLOW]);
    expect(SPEED[V.WATER]).toBe(0);
    const k = A.block.findIndex((b) => b === 1), x = ((k % 800) + 0.5) * 2, y = (Math.floor(k / 800) + 0.5) * 2;
    expect(speedAt(A, x, y, 1, 0)).toBe(0);
  });
  it('punches controls only in order and finishes after the last', async () => {
    const { newRun, step, results } = await import('../src/games/waymark/engine');
    const r = newRun(0, 0, 1, 4), c = r.course, idle = { fwd: 0, turn: 0, walk: false };
    for (let k = 0; k < 400; k++) step(r, 1 / 120, idle);
    expect(r.state).toBe('run');
    const at = (x: number, y: number) => { r.x = x; r.y = y; r.events.length = 0; step(r, 1 / 120, idle); return [...r.events]; };
    expect(at(c.controls[2].x, c.controls[2].y)).toContain('wrong');
    expect(r.next).toBe(0);
    expect(at(c.finish[0], c.finish[1])).not.toContain('finish');
    for (let q = 0; q < c.controls.length; q++) { r.t += 40; expect(at(c.controls[q].x, c.controls[q].y)).toContain('punch'); }
    r.t += 40;
    expect(at(c.finish[0], c.finish[1])).toContain('finish');
    expect(r.state).toBe('done');
    const x = results(r);
    expect(x.mine.length).toBe(c.controls.length + 1);
    expect(x.rivals.length).toBe(6);
    const fastestRival = Math.min(...x.rivals.map((v) => v.total));
    expect(fastestRival).toBeGreaterThan(x.par * 0.95); expect(fastestRival).toBeLessThan(x.par * 1.6);
  });
});

describe('cover drive', () => {
  const STEP = 1 / 120;
  it('plays whole matches whose scorecards add up and follow the laws', async () => {
    const { newMatch, startMatch, step, resume, NO_CTL, winner } = await import('../src/games/cover-drive/engine');
    const how = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const overs = seed % 2 ? 5 : 2, m = newMatch(seed % 8, (seed + 3) % 8, overs, 1, seed * 31);
      m.human = -1; startMatch(m, seed % 2);
      const marks: string[][] = [[], []];
      let t = 0, seen = 0, inn = 0;
      while (!m.result && t < 3600) {
        step(m, STEP, NO_CTL); t += STEP; m.events.length = 0;
        if (m.cur !== inn) { inn = m.cur; seen = 0; }
        const I = m.inn[m.cur];
        if (I.over.length < seen) seen = 0;
        while (seen < I.over.length) marks[m.cur].push(I.over[seen++]);
        if (m.phase === 'break') resume(m);
      }
      expect(m.result).toBeTruthy();
      const max = Math.ceil(overs / 5);
      m.inn.forEach((I, i) => {
        const legal = marks[i].filter((x) => x !== 'wd').length;
        expect(I.balls).toBe(legal);
        expect(I.balls).toBeLessThanOrEqual(overs * 6);
        expect(I.extras).toBe(marks[i].filter((x) => x === 'wd').length);
        expect(I.bat.reduce((a, b) => a + b.runs, 0) + I.extras).toBe(I.runs);
        expect(I.bowl.reduce((a, b) => a + b.runs, 0)).toBe(I.runs);
        expect(I.bowl.reduce((a, b) => a + b.balls, 0)).toBe(I.balls);
        const runOuts = I.bat.filter((b) => b.out === 'run out').length;
        expect(I.bowl.reduce((a, b) => a + b.wkts, 0) + runOuts).toBe(I.wkts);
        expect(I.bat.filter((b) => b.out).length).toBe(I.wkts);
        for (const b of I.bowl) expect(b.balls).toBeLessThanOrEqual(max * 6);
        for (const b of I.bat) if (b.out) how.add(b.out.startsWith('c ') ? 'caught' : b.out.startsWith('b ') ? 'bowled' : b.out.startsWith('lbw') ? 'lbw' : b.out);
      });
      const A = m.inn[0], B = m.inn[1], w = winner(m);
      expect(m.target).toBe(A.runs + 1);
      if (B.runs >= m.target) expect(w).toBe(B.team); else if (B.runs === A.runs) expect(w).toBe(-2); else expect(w).toBe(A.team);
    }
    expect(how.has('caught')).toBe(true);
  });
  it('judges the timing of a shot and keeps ground shots down', async () => {
    const { newMatch, startMatch, step, judge, NO_CTL, HALF, SWING } = await import('../src/games/cover-drive/engine');
    const m = newMatch(0, 1, 5, 1, 77);
    startMatch(m, 0); // you bat
    let perfect = 0, early = 0;
    for (let ball = 0; ball < 6; ball++) {
      let guard = 0;
      while (m.phase !== 'flight' && guard++ < 2000) step(m, STEP, NO_CTL);
      const d = m.del!, c = d.samples.find((s) => s.z <= -HALF + 1.75)!;
      const ground = judge(m, d, 'straight', false, c.t, 0.9), loft = judge(m, d, 'straight', true, c.t, 0.9);
      if (ground.ok && !ground.edge) expect(Math.atan2(ground.vy, Math.hypot(ground.vx, ground.vz))).toBeLessThan(0.09);
      if (loft.ok && !loft.edge) expect(Math.atan2(loft.vy, Math.hypot(loft.vx, loft.vz))).toBeGreaterThan(0.3);
      if (judge(m, d, 'block', false, c.t - 0.3, 0.9).note === 'Too early') early++;
      // play it for real, starting the swing so the bat arrives right on time
      while (m.phaseT + STEP < c.t - SWING) step(m, STEP, NO_CTL);
      step(m, STEP, { ...NO_CTL, press: true, dir: 'block' });
      if (m.timing === 'Perfect') perfect++;
      guard = 0;
      while (m.phase !== 'setup' && !m.result && guard++ < 4000) step(m, STEP, NO_CTL);
      m.events.length = 0;
    }
    expect(perfect).toBeGreaterThanOrEqual(4);
    expect(early).toBe(6);
  });
  it('lets the captain change the bowler only before an over starts', async () => {
    const { newMatch, startMatch, step, pickBowler, bowlerChoices, NO_CTL } = await import('../src/games/cover-drive/engine');
    const m = newMatch(2, 5, 5, 1, 9);
    startMatch(m, 1); // they bat, you bowl
    const I = m.inn[0], cur = I.bowler, other = bowlerChoices(m).find((c) => c.ok && c.k !== cur)!;
    expect(pickBowler(m, 0)).toBe(false); // an opening batter is no bowler
    expect(pickBowler(m, other.k)).toBe(true);
    expect(I.bowler).toBe(other.k);
    expect(m.fielders.find((f) => f.role === 'bowler')!.who).toBe(other.k);
    let guard = 0;
    while (I.over.length === 0 && guard++ < 4000) step(m, STEP, { ...NO_CTL, bowl: m.phase === 'setup' && m.phaseT > 0.3 });
    expect(pickBowler(m, cur)).toBe(false);
  });
});

describe('bhoot chase', () => {
  it('has four symmetric, connected mazes without dead ends', async () => {
    const { MAZES } = await import('../src/games/bhoot-chase/mazes');
    const { parse, cellAt, COLS, ROWS } = await import('../src/games/bhoot-chase/engine');
    expect(MAZES.length).toBe(4);
    for (const def of MAZES) {
      expect(def.rows.length).toBe(ROWS);
      for (const r of def.rows) { expect(r.length).toBe(COLS); expect(r).toBe([...r].reverse().join('')); }
      const m = parse(def), openAt = (x: number, y: number) => cellAt(m, x, y) === 0;
      const seen = new Set<number>(), stack = [23 * COLS + 13];
      seen.add(stack[0]);
      while (stack.length) {
        const k = stack.pop()!, x = k % COLS, y = (k / COLS) | 0;
        let n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = (x + dx + COLS) % COLS, yy = y + dy;
          if (!openAt(x + dx, yy)) continue;
          n++;
          const kk = yy * COLS + xx;
          if (!seen.has(kk)) { seen.add(kk); stack.push(kk); }
        }
        // the cells by the house door have it as their way through
        if (!(y === 11 && (x === 13 || x === 14))) expect(n, `${def.id} dead end at ${x},${y}`).toBeGreaterThanOrEqual(2);
      }
      let opens = 0;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (openAt(x, y)) opens++;
      expect(seen.size, def.id).toBe(opens);
    }
  });
  it('sends each bhoot after its own target', async () => {
    const { newGame, target } = await import('../src/games/bhoot-chase/engine');
    const g = newGame(1, 5);
    g.wave = 1; // chasing
    g.p.x = 10 * 16 + 8; g.p.y = 20 * 16 + 8; g.p.dir = 3; // facing right at (10, 20)
    g.gs[0].x = 4 * 16 + 8; g.gs[0].y = 20 * 16 + 8;
    expect(target(g, g.gs[0])).toEqual([10, 20]);
    expect(target(g, g.gs[1])).toEqual([14, 20]);
    expect(target(g, g.gs[2])).toEqual([20, 20]); // twice the way from Vetal to two ahead of Gappu
    g.gs[3].x = 11 * 16 + 8; g.gs[3].y = 21 * 16 + 8; // close by: off to its corner
    expect(target(g, g.gs[3])).toEqual([0, 31]);
    g.gs[3].x = 25 * 16 + 8; g.gs[3].y = 5 * 16 + 8;
    expect(target(g, g.gs[3])).toEqual([10, 20]);
    g.wave = 0; // scattering
    expect(target(g, g.gs[1])).toEqual([2, -3]);
  });
  it('frightens the bhoots with a diya, and their eyes go home to be made whole', async () => {
    const { newGame, step } = await import('../src/games/bhoot-chase/engine');
    const g = newGame(1, 3);
    g.phase = 'play'; g.first = false;
    for (let k = 0; k < 120 * 3; k++) step(g, 1 / 120, null);
    expect(g.gs.filter((gh) => gh.mode === 'out').length).toBeGreaterThanOrEqual(2); // Vetal and Chudail are out
    // put Gappu next to a diya and let him eat it
    g.p.x = 1 * 16 + 8; g.p.y = 4 * 16 + 8; g.p.dir = 0; g.p.want = 0; g.p.acc = 0;
    for (let k = 0; k < 40; k++) step(g, 1 / 120, 0);
    expect(g.frightT).toBeGreaterThan(4);
    const out = g.gs.find((gh) => gh.mode === 'out')!;
    expect(out.fright).toBe(true);
    // run into it
    const before = g.score;
    g.p.x = out.x; g.p.y = out.y;
    step(g, 1 / 120, null);
    expect(g.score).toBe(before + 200);
    expect(out.mode).toBe('eyes');
    let guard = 0;
    while (out.mode !== 'out' && guard++ < 120 * 30) { step(g, 1 / 120, null); if ((g.phase as string) === 'dying') g.phase = 'play'; }
    expect(out.mode).toBe('out');
    expect(out.fright).toBe(false);
  });
  it('clears a level when the last laddoo is eaten, and moves on to the next maze', async () => {
    const { newGame, step, COLS } = await import('../src/games/bhoot-chase/engine');
    const g = newGame(1, 9, 2);
    g.phase = 'play'; g.first = false;
    for (let i = 0; i < g.dots.length; i++) g.dots[i] = 0;
    g.left = 1; g.dots[23 * COLS + 12] = 1;
    g.gs.forEach((gh) => { gh.mode = 'house'; });
    let guard = 0;
    while (g.phase === 'play' && guard++ < 400) step(g, 1 / 120, 1);
    expect(g.phase).toBe('clear');
    for (let k = 0; k < 120 * 3; k++) step(g, 1 / 120, null);
    expect(g.level).toBe(3);
    expect(g.mazeIdx).toBe(1);
    expect(g.left).toBeGreaterThan(200);
  });
});

describe('qila defence', () => {
  it('builds only on open ground, upgrades twice and sells for most of the cost', async () => {
    const { newGame, build, upgrade, sell, sellValue, canBuild, COLS, ROWS } = await import('../src/games/qila-defence/engine');
    const g = newGame(0, 1, 1);
    let road = -1;
    for (let i = 0; i < COLS * ROWS; i++) if (g.pathTiles[i]) { road = i; break; }
    expect(canBuild(g, road % COLS, (road / COLS) | 0)).toBe(false);
    expect(build(g, 'archer', road % COLS, (road / COLS) | 0)).toBe(null);
    const t = build(g, 'archer', 3, 4)!;
    expect(t).toBeTruthy();
    expect(build(g, 'cannon', 3, 4)).toBe(null); // taken
    g.gold = 1000;
    expect(upgrade(g, t)).toBe(true); expect(upgrade(g, t)).toBe(true); expect(upgrade(g, t)).toBe(false);
    expect(t.spent).toBe(70 + 60 + 110);
    const before = g.gold; const v = sellValue(t); sell(g, t);
    expect(g.gold).toBe(before + v); expect(v).toBe(Math.floor(240 * 0.7));
  });
  it('lets invaders through to knock the walls down, and pays for every one stopped', async () => {
    const { newGame, startWave, step, ENEMIES } = await import('../src/games/qila-defence/engine');
    const g = newGame(0, 1, 1), lives = g.lives;
    startWave(g);
    for (let k = 0; k < 60 * 90 && g.phase === 'wave'; k++) step(g, 1 / 60);
    expect(g.phase).toBe('build');
    expect(lives - g.lives).toBe(10 * ENEMIES.sipahi.lives); // no towers: all ten sipahis reach the gate
    const g2 = newGame(0, 1, 1);
    g2.gold = 2000;
    const { build } = await import('../src/games/qila-defence/engine');
    for (const [x, y] of [[3, 3], [3, 1], [5, 4], [5, 6], [3, 6]]) build(g2, 'archer', x, y);
    const gold0 = g2.gold;
    startWave(g2);
    for (let k = 0; k < 60 * 90 && g2.phase === 'wave'; k++) step(g2, 1 / 60);
    expect(g2.lives).toBe(g2.maxLives);
    expect(g2.kills).toBe(10);
    expect(g2.gold).toBeGreaterThan(gold0 + 10 * ENEMIES.sipahi.reward);
  });
  it('keeps arrows off nobody: cannon cannot hit flyers, the smoke slows the march', async () => {
    const { newGame, startWave, step, build, WAVES } = await import('../src/games/qila-defence/engine');
    const g = newGame(0, 1, 1);
    g.gold = 3000;
    for (const [x, y] of [[3, 3], [5, 4], [3, 6], [5, 6], [8, 7]]) build(g, 'cannon', x, y);
    g.wave = WAVES.findIndex((w) => w.every(([k]) => k === 'hawk' || k === 'sipahi')) ; // the hawk wave
    startWave(g);
    let hawkHurt = false;
    for (let k = 0; k < 60 * 60 && g.phase === 'wave'; k++) { step(g, 1 / 60); if (g.enemies.some((e) => e.kind === 'hawk' && e.hp < e.max)) hawkHurt = true; }
    expect(hawkHurt).toBe(false);
    const s = newGame(0, 1, 2);
    s.gold = 1000; build(s, 'smoke', 3, 3); startWave(s);
    let slowed = false;
    for (let k = 0; k < 60 * 30; k++) { step(s, 1 / 60); if (s.enemies.some((e) => e.slow > 0)) slowed = true; }
    expect(slowed).toBe(true);
  });
  it('wins after the fifteenth wave and counts the stars', async () => {
    const { newGame, startWave, step, stars, WAVES } = await import('../src/games/qila-defence/engine');
    const g = newGame(0, 0, 1);
    g.wave = WAVES.length - 1; startWave(g);
    g.queue.length = 0; g.enemies.length = 0;
    step(g, 1 / 60);
    expect(g.phase).toBe('won');
    expect(stars(g)).toBe(3);
  });
});

describe('gulel', () => {
  it('builds every level to stand still until it is hit', async () => {
    const { LEVELS, newGame, step } = await import('../src/games/gulel/engine');
    for (let i = 0; i < LEVELS.length; i++) {
      const g = newGame(i, 1, 1), start = g.pieces.map((p) => { const q = p.body.getPosition(); return [q.x, q.y]; });
      for (let k = 0; k < 60 * 3; k++) step(g, 1 / 60);
      expect(g.phase, LEVELS[i].name).toBe('aim');
      expect(g.pieces.some((p) => p.dead), LEVELS[i].name).toBe(false);
      g.pieces.forEach((p, j) => { const q = p.body.getPosition(); expect(Math.hypot(q.x - start[j][0], q.y - start[j][1]), `${LEVELS[i].name} ${p.kind}`).toBeLessThan(0.3); });
    }
  });
  it('launches harder the further you pull, and knocks the first fort down with a good shot', async () => {
    const { newGame, step, release, launchV, crowsLeft, MAX_PULL } = await import('../src/games/gulel/engine');
    const a = launchV({ x: -0.5, y: 0 }), b = launchV({ x: -1.0, y: 0 }), c = launchV({ x: -5, y: 0 });
    expect(b.x).toBeCloseTo(a.x * 2); expect(c.x).toBeCloseTo(launchV({ x: -MAX_PULL, y: 0 }).x);
    const g = newGame(0, 1, 1);
    while (g.phase === 'settle') step(g, 1 / 60);
    g.pull = { x: -1.3, y: -0.3 }; release(g);
    for (let k = 0; k < 60 * 12 && g.phase !== 'aim' && g.phase !== 'won'; k++) step(g, 1 / 60);
    expect(g.score).toBeGreaterThan(0);
    expect(crowsLeft(g)).toBeLessThan(2);
  });
  it('splits the pebbles, speeds the dart and bursts the coconut on a tap', async () => {
    const { newGame, step, release, ability } = await import('../src/games/gulel/engine');
    const g = newGame(3, 1, 1); // pebbles first
    while (g.phase === 'settle') step(g, 1 / 60);
    g.pull = { x: -1.2, y: -0.8 }; release(g);
    for (let k = 0; k < 20; k++) step(g, 1 / 60);
    const n = g.pieces.filter((p) => p.kind === 'shot' && !p.dead).length;
    expect(ability(g)).toBe(true);
    expect(g.pieces.filter((p) => p.kind === 'shot' && !p.dead).length).toBe(n + 2);
    expect(ability(g)).toBe(false); // once only
    const d = newGame(4, 1, 1); // stone then dart
    while (d.phase === 'settle') step(d, 1 / 60);
    d.next = 1; d.pull = { x: -1.0, y: -0.6 }; release(d);
    for (let k = 0; k < 10; k++) step(d, 1 / 60);
    const v0 = d.current!.body.getLinearVelocity().x; ability(d);
    expect(d.current!.body.getLinearVelocity().x).toBeGreaterThan(v0 * 1.8);
    const c = newGame(10, 1, 1); // ends with a coconut
    while (c.phase === 'settle') step(c, 1 / 60);
    c.next = 2; c.pull = { x: -1.2, y: -0.6 }; release(c);
    for (let k = 0; k < 30; k++) step(c, 1 / 60);
    expect(ability(c)).toBe(true);
    step(c, 1 / 60);
    expect(c.flashes.length).toBeGreaterThan(0);
  });
  it('loses when the shots run out with crows still standing', async () => {
    const { newGame, step, release } = await import('../src/games/gulel/engine');
    const g = newGame(0, 1, 1);
    while (g.phase === 'settle') step(g, 1 / 60);
    for (let s = 0; s < 3; s++) { g.pull = { x: 1.0, y: -0.2 }; release(g); for (let k = 0; k < 60 * 20 && g.phase !== 'aim' && g.phase !== 'lost'; k++) step(g, 1 / 60); }
    expect(g.phase).toBe('lost');
  });
});

describe('sun temple', () => {
  it('lays every track out without it crossing itself, and ends it in sight', async () => {
    const { TRACKS, at, D, W, H } = await import('../src/games/sun-temple/engine');
    for (const T of TRACKS) {
      const step = D / 3, n = Math.floor(T.total / step), pts = Array.from({ length: n }, (_, i) => at(T, i * step));
      for (let i = 0; i < n; i++) for (let j = i + Math.ceil((3 * D) / step); j < n; j++) expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]), `${T.name} at ${i}/${j}`).toBeGreaterThan(D + 2);
      const e = at(T, T.total);
      expect(e[0] > 0 && e[0] < W && e[1] > 0 && e[1] < H, T.name).toBe(true);
      // the wheel is clear of the channel
      for (const p of pts) expect(Math.hypot(p[0] - T.shooter[0], p[1] - T.shooter[1]), T.name).toBeGreaterThan(44 + D / 2);
    }
  });
  it('removes three of a colour, and closes a matching gap for a combo', async () => {
    const { newGame, step, D } = await import('../src/games/sun-temple/engine');
    const g = newGame(1, 3, 0);
    g.phase = 'play'; g.spawned = g.quota; g.rush = 0;
    // red red | gap | blue blue blue? no: a combo set up by hand — front: R R, then B B, then R
    const mk = (s: number, c: number) => ({ id: s, s, c, power: null, shown: s, born: 0, fly: 1, fx: 0, fy: 0 });
    g.balls = [mk(900, 0), mk(900 - D, 0), mk(900 - 2 * D, 1), mk(900 - 3 * D, 1), mk(900 - 4 * D, 0)];
    // a blue shot into the blue pair makes three and opens the gap between the reds, which then pulls shut
    const [hx, hy, ang] = (await import('../src/games/sun-temple/engine')).at(g.track, 900 - 3 * D), nx = -Math.sin(ang), ny = Math.cos(ang);
    g.shots.push({ x: hx + nx * 60, y: hy + ny * 60, vx: -nx * 400, vy: -ny * 400, c: 1, power: null });
    const score0 = g.score;
    for (let k = 0; k < 240 && g.balls.length; k++) step(g, 1 / 120);
    expect(g.score).toBeGreaterThan(score0);
    expect(g.balls.length).toBe(0); // the three reds met and went as a combo
  });
  it('loses a wheel when the chain reaches the sanctum', async () => {
    const { newGame, step } = await import('../src/games/sun-temple/engine');
    const g = newGame(1, 4, 0), lives = g.lives;
    let lost = false;
    for (let k = 0; k < 120 * 200 && !lost; k++) { step(g, 1 / 120); if (g.events.includes('lose')) lost = true; g.events.length = 0; }
    expect(lost).toBe(true);
    for (let k = 0; k < 120 * 3; k++) step(g, 1 / 120);
    expect(g.lives).toBe(lives - 1);
  });
});

describe('godown', () => {
  it('solves every level with its recorded solution, in the recorded number of pushes', async () => {
    const { LEVELS } = await import('../src/games/godown/levels');
    const { parse, replay, solved, stuck, start } = await import('../src/games/godown/engine');
    expect(LEVELS.length).toBe(40);
    for (const [i, L] of LEVELS.entries()) {
      const b = parse(L.map), s = replay(b, L.sol);
      expect(s, `level ${i + 1}`).not.toBeNull();
      expect(solved(b, s!), `level ${i + 1}`).toBe(true);
      expect(s!.pushes, `level ${i + 1}`).toBe(L.par);
      expect(b.goals.length).toBe(b.boxes0.length);
      expect(stuck(b, start(b))).toEqual([]);
    }
  });
  it('par is the fewest pushes possible (checked by a forward search on the smaller levels)', async () => {
    const { LEVELS } = await import('../src/games/godown/levels');
    const { parse } = await import('../src/games/godown/engine');
    for (const L of LEVELS.slice(0, 22)) {
      const b = parse(L.map), N = b.w * b.h, dirs = [1, b.w, -1, -b.w];
      const reach = (boxes: number[], p: number) => { const occ = new Set(boxes), seen = new Set([p]), out = [p]; for (let k = 0; k < out.length; k++) for (const d of dirs) { const n = out[k] + d; if (b.inside[n] && !occ.has(n) && !seen.has(n)) { seen.add(n); out.push(n); } } return out; };
      const key = (boxes: number[], p: number) => boxes.join(',') + ':' + Math.min(...reach(boxes, p));
      let frontier: [number[], number][] = [[b.boxes0.slice().sort((x, y) => x - y), b.keeper0]], depth = 0, found = -1;
      const seen = new Set([key(frontier[0][0], frontier[0][1])]);
      while (frontier.length && found < 0 && depth <= L.par) {
        const nextF: [number[], number][] = [];
        for (const [boxes, p] of frontier) {
          if (boxes.every((x) => b.goal[x])) { found = depth; break; }
          const occ = new Set(boxes);
          for (const c of reach(boxes, p)) for (const d of dirs) {
            const bx = c + d, to = bx + d;
            if (!occ.has(bx) || !b.inside[to] || occ.has(to)) continue;
            const nb = boxes.map((x) => (x === bx ? to : x)).sort((x, y) => x - y), k = key(nb, bx);
            if (!seen.has(k)) { seen.add(k); nextF.push([nb, bx]); }
          }
        }
        if (found < 0) { frontier = nextF; depth++; }
      }
      expect(found).toBe(L.par);
      void N;
    }
  });
});

describe('senapati', () => {
  const footprintsOk = async (list: { kind: any; x: number; y: number }[]) => {
    const { B, MAP, EDGE } = await import('../src/games/senapati/data');
    const occ = new Set<string>();
    for (const b of list) {
      const s = B[b.kind as keyof typeof B].size;
      expect(b.x >= EDGE && b.y >= EDGE && b.x + s <= MAP - EDGE && b.y + s <= MAP - EDGE, `${b.kind} at ${b.x},${b.y}`).toBe(true);
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) { const k = `${x},${y}`; expect(occ.has(k), `overlap at ${k}`).toBe(false); occ.add(k); }
    }
  };
  it('a new village is laid out cleanly, and building, upgrading, collecting and training run on the clock', async () => {
    const V = await import('../src/games/senapati/village');
    const t0 = 1_000_000;
    const v = V.newVillage(7, t0);
    await footprintsOk(v.bld);
    expect(V.palaceLevel(v)).toBe(1);
    expect(V.builders(v)).toBe(2);
    // a second cannon needs a bigger palace; an archer tower needs palace 2
    expect(V.canBuild(v, 'cannon')).toBe('palace');
    expect(V.canBuild(v, 'archer')).toBe('palace');
    // upgrading the palace takes a builder, costs gold and finishes when its time is up
    v.gold = 2000;
    const pal = v.bld.find((b) => b.kind === 'palace')!;
    expect(V.upgrade(v, pal.id, t0)).toBe('');
    expect(v.gold).toBe(1000);
    expect(V.busy(v)).toBe(1);
    expect(V.tick(v, t0 + 59_000)).toEqual([]);
    expect(V.tick(v, t0 + 61_000)).toContain('built:palace:2');
    expect(V.palaceLevel(v)).toBe(2);
    // now the archer tower can go up, where there is room
    v.gold = 2000;
    const spot = V.freeSpot(v, 'archer', 20, 20)!;
    expect(V.canPlace(v, 'archer', pal.x, pal.y)).toBe(false);
    expect(V.place(v, 'archer', spot.x, spot.y, t0 + 62_000)).toBe('');
    expect(v.bld.find((b) => b.kind === 'archer')!.lvl).toBe(0);
    V.tick(v, t0 + 62_000 + 10_001);
    expect(v.bld.find((b) => b.kind === 'archer')!.lvl).toBe(1);
    // a mine fills at its rate, up to what it holds, and collecting moves it into the stores
    const mine = v.bld.find((b) => b.kind === 'mine')!;
    mine.since = t0; mine.stock = 0;
    expect(Math.round(V.stockOf(mine, t0 + 100_000))).toBe(100);
    expect(V.stockOf(mine, t0 + 10_000_000)).toBe(500);
    v.gold = V.capOf(v, 'gold') - 30;
    expect(V.collect(v, mine.id, t0 + 100_000)).toBe(30);
    expect(Math.round(mine.stock!)).toBe(70);
    // troops train one after another, and only as many as the camps hold
    v.grain = 5000; v.army.lathait = 0;
    for (let i = 0; i < 4; i++) expect(V.train(v, 'lathait', t0)).toBe('');
    // archers wait for the barracks to reach level 2
    expect(V.train(v, 'archer', t0)).toBe('locked');
    V.tick(v, t0 + 4_100);
    expect(v.army.lathait).toBe(1);
    V.tick(v, t0 + 60_000);
    expect(v.army.lathait).toBe(4);
    for (let i = 0; i < 40; i++) V.train(v, 'lathait', t0 + 60_000);
    expect(V.armySize(v) + V.queuedSize(v)).toBe(V.housing(v));
    expect(V.canTrain(v, 'lathait')).toBe('space');
  });
  it('a battle plays out the same way every time, with stars and loot', async () => {
    const { newBattle, deploy, step, result, pct } = await import('../src/games/senapati/battle');
    const lay = [
      { id: 1, kind: 'palace' as const, lvl: 1, x: 18, y: 18, loot: { gold: 400, grain: 400 } },
      { id: 2, kind: 'treasury' as const, lvl: 1, x: 12, y: 18, loot: { gold: 600, grain: 0 } },
      { id: 3, kind: 'mine' as const, lvl: 1, x: 24, y: 18, loot: { gold: 100, grain: 0 } },
    ];
    const run = () => {
      const bt = newBattle({ layout: lay, army: { lathait: 15 }, seed: 4 });
      for (let i = 0; i < 15; i++) expect(deploy(bt, 'lathait', 1, 15 + i * 0.5)).not.toBeNull();
      expect(deploy(bt, 'lathait', 1, 20)).toBeNull();
      // the red zone round a building is no place to land
      const b2 = newBattle({ layout: lay, army: { lathait: 1 }, seed: 1 });
      expect(deploy(b2, 'lathait', 19, 17.5)).toBeNull();
      while (bt.phase !== 'over') step(bt);
      return bt;
    };
    const a = run(), b = run();
    expect(result(a)).toEqual(result(b));
    expect(pct(a)).toBe(100);
    expect(a.stars).toBe(3);
    expect(result(a).gold).toBe(1100); expect(result(a).grain).toBe(400);
  });
  it('troops break through a closed wall, sappers blow it open, and carpets fly over it', async () => {
    const { newBattle, deploy, step } = await import('../src/games/senapati/battle');
    const lay: any[] = [{ id: 1, kind: 'palace', lvl: 1, x: 18, y: 18 }];
    let id = 2;
    for (let x = 16; x <= 23; x++) for (const y of [16, 23]) lay.push({ id: id++, kind: 'wall', lvl: 3, x, y });
    for (let y = 17; y <= 22; y++) for (const x of [16, 23]) lay.push({ id: id++, kind: 'wall', lvl: 3, x, y });
    const until = (army: any, land: (bt: any) => void) => {
      const bt = newBattle({ layout: lay, army, seed: 2 });
      land(bt);
      let wallAt = -1;
      while (bt.phase !== 'over') { step(bt); if (wallAt < 0 && bt.events.some((e: string) => e.startsWith('wall:'))) wallAt = bt.t; bt.events.length = 0; }
      return { bt, wallAt };
    };
    const plain = until({ lathait: 20 }, (bt) => { for (let i = 0; i < 20; i++) deploy(bt, 'lathait', 2, 19 + (i % 4) * 0.4); });
    expect(plain.bt.palaceDown).toBe(true);
    expect(plain.wallAt).toBeGreaterThan(0);
    const keg = until({ sapper: 2, lathait: 20 }, (bt) => { deploy(bt, 'sapper', 2, 19.5); deploy(bt, 'sapper', 2, 20); for (let i = 0; i < 20; i++) deploy(bt, 'lathait', 2, 19 + (i % 4) * 0.4); });
    expect(keg.wallAt).toBeGreaterThan(0);
    expect(keg.wallAt).toBeLessThan(plain.wallAt);
    expect(keg.bt.t).toBeLessThan(plain.bt.t);
    const air = until({ carpet: 2 }, (bt) => { deploy(bt, 'carpet', 2, 19); deploy(bt, 'carpet', 2, 21); });
    expect(air.bt.palaceDown).toBe(true);
    expect(air.wallAt).toBeLessThan(0);
  });
  it('defences fight back: cannons shoot troops, traps go off, and only some defences can hit the air', async () => {
    const { newBattle, deploy, step } = await import('../src/games/senapati/battle');
    const lay: any[] = [{ id: 1, kind: 'cannon', lvl: 6, x: 18, y: 18 }, { id: 2, kind: 'bomb', lvl: 4, x: 14, y: 19 }];
    const bt = newBattle({ layout: lay, army: { lathait: 6, carpet: 1 }, seed: 1 });
    for (let i = 0; i < 6; i++) deploy(bt, 'lathait', 10, 19 + i * 0.2);
    deploy(bt, 'carpet', 10, 22);
    const seen: string[] = [];
    while (bt.phase !== 'over') { step(bt); seen.push(...bt.events); bt.events.length = 0; }
    expect(seen).toContain('trap:bomb');
    expect(seen.filter((e) => e === 'die:lathait').length).toBeGreaterThan(0);
    // the cannon can't touch the carpet, which brings it down
    expect(bt.u.find((u) => u.kind === 'carpet')!.dead).toBe(false);
    expect(bt.b[0].dead).toBe(true);
  });
  it('every bandit camp is laid out cleanly, within what its palace allows, and the bandits land all their troops', async () => {
    const { CAMPS, campLayout, raidVillage, banditArmy, banditPlan, runPlan, housingOf } = await import('../src/games/senapati/layouts');
    const { B } = await import('../src/games/senapati/data');
    const { newBattle, step, troopsLeft } = await import('../src/games/senapati/battle');
    expect(CAMPS.length).toBe(25);
    for (let i = 0; i < CAMPS.length; i++) {
      const lay = campLayout(i);
      await footprintsOk(lay);
      expect(lay.filter((b) => b.kind === 'palace').length).toBe(1);
      for (const k of ['cannon', 'archer', 'mortar', 'skybow', 'fire', 'wall', 'bomb', 'spikes'] as const) expect(lay.filter((b) => b.kind === k).length, `${k} in camp ${i + 1}`).toBeLessThanOrEqual(B[k].count[CAMPS[i].p - 1]);
      for (const b of lay) expect(b.lvl, `${b.kind} level`).toBeLessThanOrEqual(B[b.kind].hp.length);
    }
    for (let p = 1; p <= 6; p++) {
      const r = raidVillage(p, 11 + p);
      await footprintsOk(r.layout);
      const army = banditArmy(p, 3), bt = newBattle({ layout: r.layout, army, seed: 5 }), plan = banditPlan(bt, 8), done = { k: 0 };
      expect(housingOf(army)).toBeGreaterThan(0);
      for (let k = 0; k < 30 * 40; k++) { runPlan(bt, plan, done); step(bt); bt.events.length = 0; }
      expect(troopsLeft(bt)).toBe(0);
    }
  });
});

describe('traffic jam', () => {
  it('every car park can be cleared in exactly its recorded fewest moves', async () => {
    const { LEVELS } = await import('../src/games/traffic-jam/levels');
    const { parse, solve, occupancy, range } = await import('../src/games/traffic-jam/engine');
    expect(LEVELS.length).toBe(40);
    for (const [i, L] of LEVELS.entries()) {
      const cars = parse(L.board);
      expect(cars[0].id).toBe('A'); expect(cars[0].h).toBe(true); expect(cars[0].y).toBe(2);
      expect([...occupancy(cars)].filter((c) => c >= 0).length).toBe([...L.board].filter((c) => c !== 'o').length);
      expect(solve(cars)?.moves, `level ${i + 1}`).toBe(L.moves);
      if (i > 0) expect(L.moves).toBeGreaterThanOrEqual(LEVELS[i - 1].moves);
    }
    // a car only slides as far as the next car in its lane
    const cars = parse('BBoooo' + 'oooooo' + 'AAoCoo' + 'oooCoo' + 'oooooo' + 'oooooo');
    expect(range(cars, 0)).toEqual([0, 1]);
  });
  it('following the hints gets out in the fewest moves', async () => {
    const { LEVELS } = await import('../src/games/traffic-jam/levels');
    const { parse, solve, solved, moveCar } = await import('../src/games/traffic-jam/engine');
    for (const i of [0, 12, 25]) {
      let cars = parse(LEVELS[i].board), n = 0;
      while (!solved(cars) && n < 100) { const r = solve(cars)!; cars = moveCar(cars, r.first![0], r.first![1]); n++; }
      expect(n).toBe(LEVELS[i].moves);
    }
  });
});

describe('pipe link', () => {
  it('makes a spanning tree, hands it out turned, and knows when the water reaches everywhere', async () => {
    const { make, solvedOf, wet, leaks, rot, turnsNeeded } = await import('../src/games/pipe-link/engine');
    for (const [n, seed] of [[5, 1], [7, 2], [9, 3], [11, 4]]) {
      const p = make(n, seed);
      // the answer joins every square to the tank with no open ends, using n²−1 joins
      expect(solvedOf(n, p.src, p.solution)).toBe(true);
      const arms = p.solution.reduce((a, m) => a + [1, 2, 4, 8].filter((b) => m & b).length, 0);
      expect(arms).toBe(2 * (n * n - 1));
      expect(solvedOf(n, p.src, p.tiles)).toBe(false);
      // every piece is the answer's piece turned
      p.tiles.forEach((m, i) => expect([0, 1, 2, 3].some((k) => rot(m, k) === p.solution[i])).toBe(true));
      expect(turnsNeeded(p)).toBeGreaterThan(0);
      // turning each piece the fewest times solves it
      const t = p.tiles.map((m, i) => { for (let k = 0; k < 4; k++) if (rot(m, k) === p.solution[i]) return rot(m, k); return m; });
      expect(solvedOf(n, p.src, t)).toBe(true);
      expect(leaks(n, t)).toEqual([]);
      expect([...wet(n, p.src, t)].every((d) => d >= 0)).toBe(true);
    }
    expect(rot(1, 1)).toBe(2); expect(rot(8, 1)).toBe(1); expect(rot(5, 1)).toBe(10); expect(rot(3, -1)).toBe(9);
  });
});

describe('jodi', () => {
  it('has eighteen different pictures, enough for the biggest table', async () => {
    const { PICS } = await import('../src/games/jodi/pics');
    expect(PICS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(PICS.map((p) => p.name)).size).toBe(PICS.length);
  });
});

describe('word grid', () => {
  it('rolls fair dice, traces words through touching letters, and finds every word in the grid', async () => {
    const { dice, roll, trace, solveGrid, score, adjacent } = await import('../src/games/word-grid/engine');
    for (const n of [4, 5]) {
      const d = dice(n);
      expect(d.length).toBe(n * n);
      for (const die of d) { expect(die.length).toBe(6); expect(die.some((f) => 'aeiou'.includes(f))).toBe(true); }
    }
    const g = ['c', 'a', 't', 's', 'o', 'r', 'e', 'x', 'd', 'o', 'g', 'y', 'qu', 'i', 't', 'e'];
    expect(trace(g, 4, 'cat')).toEqual([0, 1, 2]);
    expect(trace(g, 4, 'tore')).not.toBeNull();
    expect(trace(g, 4, 'quit')).toEqual([12, 13, 14]);
    expect(trace(g, 4, 'cats')).toEqual([0, 1, 2, 3]);
    expect(trace(g, 4, 'cast')).toBeNull(); // the s isn't next to the a
    expect(adjacent(4, 0, 5)).toBe(true); expect(adjacent(4, 0, 2)).toBe(false);
    const list = ['cat', 'car', 'core', 'dog', 'quit', 'zzz', 'cats', 'cast', 'tar'];
    expect(solveGrid(g, 4, list, 3).sort()).toEqual(list.filter((w) => trace(g, 4, w)).sort());
    expect(solveGrid(g, 4, list, 3)).toContain('core');
    expect([3, 4, 5, 6, 7, 8].map((l) => score('a'.repeat(l)))).toEqual([1, 1, 2, 3, 5, 11]);
    expect(roll(4, 1)).toEqual(roll(4, 1));
  });
});

describe('gulal', () => {
  it('a throw takes in touching squares of the colour, and the solver finishes every board', async () => {
    const { make, play, region, done, par } = await import('../src/games/gulal/engine');
    const b = { n: 3, k: 3, cells: Uint8Array.from([0, 1, 1, 2, 1, 0, 2, 2, 2]) };
    expect(region(b).size).toBe(1);
    const a = play(b, 1);
    expect(region(b, a).size).toBe(4);
    expect(region(b, play(b, 0, a)).size).toBe(5);
    expect(done(b, play(b, 2, play(b, 0, a)))).toBe(true);
    for (const n of [10, 14]) { const bd = make(n, 6, 3), p = par(bd); expect(p).toBeGreaterThan(5); expect(p).toBeLessThan(n * 3); }
  });
});

describe('dot link', () => {
  it('cuts a path through every square into pairs whose answer fills the board', async () => {
    const { make, check, near } = await import('../src/games/dot-link/engine');
    for (const n of [5, 7, 9, 11]) for (const seed of [1, 2]) {
      const p = make(n, seed);
      const cells = p.answer.flat();
      expect(new Set(cells).size).toBe(n * n);
      for (const l of p.answer) { expect(l.length).toBeGreaterThanOrEqual(3); for (let i = 1; i < l.length; i++) expect(near(n, l[i - 1], l[i])).toBe(true); expect(near(n, l[0], l[l.length - 1])).toBe(false); }
      expect(check(p, new Map(p.answer.map((l, c) => [c, l]))).solved).toBe(true);
      expect(check(p, new Map(p.answer.slice(1).map((l, c) => [c + 1, l]))).solved).toBe(false);
    }
  });
});
