import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/games/kalpurza/levels';
import { ALL_GOALS, build, fits, fromText, read, settle, step, toText, write, type Part } from '../src/games/kalpurza/engine';

const go = (parts: Part[], goals: Parameters<typeof build>[1], secs = 40) => { const M = build(parts.map((p) => ({ ...p })), goals); while (M.t < secs && !M.won) step(M); return M; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shaky = (p: Part): Part => (p.k === 'wall' ? p : { ...p, x: p.x + (rnd() - 0.5) * 0.06, y: p.y + rnd() * 0.03 });

describe('Kalpurza', () => {
  it('has thirty puzzles; every solution fits on the board and into the tray', () => {
    expect(LEVELS.length).toBe(30);
    for (const l of LEVELS) { const n: Record<string, number> = {}; for (const p of l.plan) { n[p.k] = (n[p.k] ?? 0) + 1; expect(fits(p, [...l.parts, ...l.plan]), `${l.name}: ${p.k}`).toBe(true); } for (const k in n) expect(n[k], l.name).toBeLessThanOrEqual((l.tray as Record<string, number>)[k] ?? 0); }
  });
  it('every solution works, and nothing solves itself', () => { for (const l of LEVELS) { expect(go([...l.parts, ...l.plan], l.goals).won, l.name).toBe(true); expect(go(l.parts, l.goals, 25).won, l.name + ' alone').toBe(false); } });
  it('solutions also work a few centimetres off', () => { let ok = 0, all = 0; for (const l of LEVELS) { let k = 0; for (let i = 0; i < 6; i++) if (go([...l.parts, ...l.plan].map(shaky), l.goals).won) k++; ok += k; all += 6; expect(k, l.name).toBeGreaterThanOrEqual(3); } expect(ok / all).toBeGreaterThan(0.94); }, 60000);
  it('parts do what they say', () => {
    const got = (s: string, secs = 8) => { const M = build(read(s), ALL_GOALS); while (M.t < secs) step(M); return M; };
    expect(got('ball 5 5; cot 5 0.35').things[0].body!.getPosition().y).toBeGreaterThan(0.8);                         // the charpai keeps throwing
    expect(got('ball 5 6; belt 5 5 0').things[0].body!.getPosition().x).toBeGreaterThan(8); expect(got('ball 9 6; belt 9 5 180').things[0].body!.getPosition().x).toBeLessThan(6);
    expect(got('gend 4 8; fan 4 0.8 90').things[0].body!.getPosition().y).toBeGreaterThan(2.5);                       // rides on the wind
    expect(got('hang 6 8; diya 5.5 8').things[0].joint).toBeNull(); expect(got('hang 6 8; diya 9 8').things[0].joint).not.toBeNull();
    expect(got('ball 5 6; button 5 0.18 0 c2; lamp 9 5 0 c2; lamp 11 5 0 c1').got[2]).toBe(1);
    expect(got('sutli 5 0.35; diya 5.8 0.35; matka 3.6 0.42; matka 12 0.42').got.slice(4)).toEqual([1, 1]);
    expect(got('bell 5 3; ball 5 7; hen 8 0.42').things[2].body!.getPosition().x).toBeGreaterThan(11); expect(got('hen 8 0.42').things[0].body!.getPosition().x).toBeCloseTo(8, 1);
    expect(got('loha 5 1; wall 6 0.4 8 0.3; magnet 8.4 1.2').things[0].body!.getPosition().x).toBeGreaterThan(6.4); expect(got('gend 5 1; wall 6 0.4 8 0.3; magnet 8.4 1.2').things[0].body!.getPosition().x).toBeCloseTo(5, 0);
    expect(got('balloon 5 3; spike 5 9 180; wall 5 10 3 0.3').got[3]).toBe(1);
  });
  it('machines can be shared as text', () => {
    for (const l of LEVELS) { const t = toText(l), b = fromText(t)!; expect(toText(b)).toBe(toText({ ...b })); expect(b.parts.length).toBe(l.parts.length); expect(go([...b.parts, ...b.plan], b.goals).won, l.name).toBe(true); }
    for (const bad of ['', 'hello', 'Kalpurza: x', 'Kalpurza: x | in:1 | nonsense 3 4 | ', 'Kalpurza: x | in:1 | ball a b | ']) expect(fromText(bad)).toBeNull(); expect(write(read('wall 3 4 2 0.5; belt 5 3 180 c1'))).toBe('wall 3 4 2 0.5; belt 5 3 180 c1');
  });
  it('parts set themselves down', () => { const w = read('wall 5 4 6 0.3'); expect(settle({ k: 'domino', x: 5.04, y: 4.6, a: 0, c: 0 }, w).y).toBeCloseTo(4.8, 1); expect(settle({ k: 'cot', x: 12, y: 0.5, a: 0, c: 0 }, w).y).toBeCloseTo(0.35, 1); expect(settle({ k: 'ball', x: 12, y: 6.04, a: 0, c: 0 }, w).y).toBe(6); });
});
