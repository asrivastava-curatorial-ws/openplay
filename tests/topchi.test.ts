import { describe, expect, it } from 'vitest';
import { WK, engine as E, fly, replay, sides, type S } from '../src/games/topchi/engine';

const start = (players: number, options = {}, seed = 5): S => E.setup({ players, seed, options: { rounds: 1, wind: 0, bag: 'all', ...options } }) as S;
const rest = (s: S) => { while (!E.result(s) && !E.toAct(s).length) s = E.advance!(s) as S; return s; };

describe('Topchi', () => {
  it('a shot is the same everywhere: host, guest and replay', () => { for (const w of WK) { const s = start(3), a = E.apply(s, E.valid!(s, { k: 'fire', w, a: 61.4, p: 58 }, s.turn)!, s.turn) as S, f = replay(a), g = replay(JSON.parse(JSON.stringify(a))); expect(f).toEqual(g); expect(f.ground.every((h) => Number.isFinite(h) && h >= 6 && h <= 640), w).toBe(true); expect(f.dur).toBeLessThan(20); } });
  it('refuses what is not allowed', () => { const s = start(2, { bag: 'deal' }), t = s.turn; expect(E.valid!(s, { k: 'fire', w: 'nuke', a: 1, p: 1 }, t)).toBeNull(); expect(E.valid!(s, { k: 'fire', w: 'gola', a: 1, p: 1 }, 1 - t)).toBeNull(); expect(E.valid!(s, { k: 'fire', w: 'gola', a: 'x', p: 1 }, t)).toBeNull(); expect(E.valid!(s, { k: 'fire', w: 'gola', a: 900, p: 900 }, t)).toEqual({ k: 'fire', w: 'gola', a: 180, p: 100 }); const none = WK.find((k) => k !== 'gola' && !s.guns[t].bag[k])!; expect(E.valid!(s, { k: 'fire', w: none, a: 50, p: 50 }, t)).toBeNull(); });
  it('tea mends, a shield protects, magic moves, earth piles up', () => {
    const s = start(2), t = s.turn; s.guns[t].hp = 40; expect(fly(s.ground, s.guns, t, 'chai', 50, 50, 0, 'open', false, 1).guns[t].hp).toBe(70);
    const up = fly(s.ground, s.guns, t, 'dhaal', 50, 50, 0, 'open', false, 1).guns; expect(up[t].shield).toBe(45); expect(fly(s.ground, up, t, 'gola', 90, 20, 0, 'open', false, 1).guns[t].hp).toBe(40);
    expect(fly(s.ground, s.guns, 0, 'chhoo', 60, 60, 0, 'open', false, 1).guns[0].x).not.toBe(s.guns[0].x);
    expect(fly(s.ground, s.guns, 0, 'mitti', 60, 50, 0, 'open', false, 1).ground.reduce((a, b) => a + b, 0)).toBeGreaterThan(s.ground.reduce((a, b) => a + b, 0));
  });
  it('driving uses fuel and never leaves the field', () => { let s = start(2); const t = s.turn; for (let i = 0; i < 40; i++) { const a = E.valid!(s, { k: 'go', d: -1 }, t); if (!a) break; s = E.apply(s, a, t) as S; } expect(s.guns[t].fuel).toBeGreaterThanOrEqual(0); expect(s.guns[t].x).toBeGreaterThan(20); expect(E.toAct(s)).toEqual([t]); });
  it('plays matches with teams and rounds to the end, and the stronger computer wins', async () => {
    let good = 0; for (let g = 0; g < 8; g++) { let s = start(2, { wind: 40 }, 50 + g); for (let n = 0; n < 400 && !E.result(s); n++) { s = rest(s); if (E.result(s)) break; const t = E.toAct(s)[0]; s = E.apply(s, (await E.bot!(s, t, (t === g % 2 ? 3 : 1)))!, t) as S; } if (E.result(s)!.winners.includes(g % 2)) good++; } expect(good).toBeGreaterThanOrEqual(6);
    let s = start(4, { teams: true, rounds: 3 }); for (let n = 0; n < 1500 && !E.result(s); n++) { s = rest(s); if (E.result(s)) break; const t = E.toAct(s)[0]; s = E.apply(s, (await E.bot!(s, t, 2))!, t) as S; } expect(E.result(s)!.winners.length).toBe(2); expect(sides(s).size).toBeLessThanOrEqual(1);
  });
});
