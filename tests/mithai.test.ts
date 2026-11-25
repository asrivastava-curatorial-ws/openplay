/** Mithai Match: specials, combinations, blockers, goals, and a greedy player on every level. */
import { describe, expect, it } from 'vitest';
import { LEVELS, N, findMatches, hasMove, jellyLeft, newLevel, swap, tick, type Game, type Sp } from '../src/games/mithai-match/engine';

const settle = (g: Game) => { for (let k = 0; k < 2000 && (g.phase === 'clear' || g.phase === 'fall'); k++) tick(g); };
/** a board of a repeating pattern that has no lines, so tests can draw on it */
function blank(level = 0) {
  const g = newLevel(level, 3);
  for (let i = 0; i < N * N; i++) if (g.b[i]) { const r = Math.floor(i / N), c = i % N; g.b[i]!.t = [0, 1, 2, 3][(r % 2) * 2 + ((c + Math.floor(r / 2)) % 2)]; g.b[i]!.sp = ''; g.b[i]!.locked = false; }
  return g;
}
const at = (r: number, c: number) => r * N + c;
function set(g: Game, r: number, c: number, t: number, sp: Sp = '') { g.b[at(r, c)] = { t, sp, id: 900 + at(r, c), locked: false, ing: 0 }; }
/** the greedy player: the swap that clears the most, specials count extra */
function best(g: Game): [number, number] | null {
  let top: [number, number] | null = null, score = -1;
  for (let i = 0; i < N * N; i++) for (const j of [i + 1, i + N]) {
    if (j >= N * N || (j === i + 1 && j % N === 0)) continue;
    const a = g.b[i], b = g.b[j];
    if (!a || !b || a.locked || b.locked) continue;
    let v = 0;
    if (a.sp && b.sp) v = 60; else if (a.sp === 'bomb' || b.sp === 'bomb') v = 40;
    else { g.b[i] = b; g.b[j] = a; const m = findMatches(g, [i, j]); g.b[i] = a; g.b[j] = b; if (!m.hits.size) continue; v = m.hits.size + m.make.length * 6; if (a.t < 0 || b.t < 0) v += 8; }
    const bottom = Math.floor(Math.max(i, j) / N) / N;
    if (v + bottom > score) { score = v + bottom; top = [i, j]; }
  }
  return top;
}
function playOut(g: Game) { for (let k = 0; k < 400 && g.phase === 'idle'; k++) { const m = best(g); if (!m || !swap(g, m[0], m[1])) break; settle(g); } }

describe('mithai match levels', () => {
  it('every level starts with no lines and at least one move', () => {
    LEVELS.forEach((lv, k) => {
      const g = newLevel(k, 11);
      expect(findMatches(g).hits.size, `level ${k + 1}`).toBe(0);
      expect(hasMove(g), `level ${k + 1}`).toBe(true);
      if (lv.goal.k === 'ing') expect(g.b.some((s) => s && s.t < 0)).toBe(true);
    });
  });
  it('a greedy player wins most levels', () => {
    let won = 0;
    const out: string[] = [];
    LEVELS.forEach((lv, k) => {
      let w = 0;
      for (const seed of [1, 2, 3]) { const g = newLevel(k, seed); playOut(g); if (g.phase === 'won') w++; if (seed === 1) out.push(`${k + 1} ${lv.goal.k}: ${g.phase} score ${g.score} moves ${g.moves} jelly ${jellyLeft(g)} ing ${g.ingLeft} order ${g.order.map((o) => `${o.got}/${o.n}`).join(',')}`); }
      if (w) won++;
    });
    if (process.env.VERBOSE) console.log(out.join('\n'));
    expect(won).toBeGreaterThanOrEqual(LEVELS.length * 0.7);
  });
});
describe('mithai match specials', () => {
  it('four in a line makes a striped sweet, an L a wrapped one, five a thali', () => {
    let g = blank();
    set(g, 4, 0, 5); set(g, 4, 1, 5); set(g, 4, 3, 5); set(g, 3, 2, 5);
    expect(swap(g, at(3, 2), at(4, 2))).toBe(true); tick(g);
    expect(g.b[at(4, 2)]?.sp).toBe('col');
    g = blank();
    set(g, 2, 2, 5); set(g, 3, 2, 5); set(g, 4, 3, 5); set(g, 4, 4, 5); set(g, 5, 2, 5);
    expect(swap(g, at(5, 2), at(4, 2))).toBe(true); tick(g);
    expect(g.b[at(4, 2)]?.sp).toBe('wrap');
    g = blank();
    set(g, 4, 0, 5); set(g, 4, 1, 5); set(g, 4, 3, 5); set(g, 4, 4, 5); set(g, 3, 2, 5);
    expect(swap(g, at(3, 2), at(4, 2))).toBe(true); tick(g);
    expect(g.b[at(4, 2)]?.sp).toBe('bomb');
  });
  it('striped + striped clears a cross, wrapped + wrapped a 5×5 square', () => {
    let g = blank(); set(g, 4, 4, 1, 'row'); set(g, 4, 5, 2, 'col');
    expect(swap(g, at(4, 4), at(4, 5))).toBe(true); tick(g);
    expect(g.pops.length).toBeGreaterThanOrEqual(N * 2 - 1);
    g = blank(); set(g, 4, 4, 1, 'wrap'); set(g, 5, 4, 2, 'wrap');
    expect(swap(g, at(4, 4), at(5, 4))).toBe(true); tick(g);
    expect(g.pops.length).toBeGreaterThanOrEqual(25);
  });
  it('a thali clears a colour; with a striped sweet the colour turns striped; two thalis clear the board', () => {
    let g = blank(); set(g, 4, 4, 0, 'bomb');
    const zeros = g.b.filter((s) => s && s.t === 0).length;
    expect(swap(g, at(4, 4), at(4, 5))).toBe(true); tick(g);
    expect(g.pops.length).toBeGreaterThanOrEqual(zeros);
    g = blank(); set(g, 4, 4, 0, 'bomb'); set(g, 4, 5, 2, 'row');
    expect(swap(g, at(4, 4), at(4, 5))).toBe(true); tick(g);
    expect(g.pops.length).toBeGreaterThan(30);
    g = blank(); set(g, 4, 4, 0, 'bomb'); set(g, 4, 5, 2, 'bomb');
    expect(swap(g, at(4, 4), at(4, 5))).toBe(true); tick(g);
    expect(g.pops.length).toBe(N * N);
  });
  it('a swap that makes nothing is refused', () => {
    const g = blank();
    expect(swap(g, at(0, 0), at(0, 1))).toBe(false);
    expect(g.moves).toBe(LEVELS[0].moves);
  });
});
describe('mithai match blockers and goals', () => {
  it('jelly clears under a match, icing chips next to one, locks open', () => {
    const g = blank(2);
    const j0 = jellyLeft(g);
    set(g, 4, 3, 5); set(g, 4, 5, 5); set(g, 3, 4, 5);
    swap(g, at(3, 4), at(4, 4)); settle(g);
    expect(jellyLeft(g)).toBeLessThan(j0);
    const h = blank(6), ice = () => h.cells.reduce((n, c) => n + c.ice, 0), ice0 = ice();
    set(h, 4, 0, 5); set(h, 4, 1, 5); set(h, 4, 2, 1); set(h, 4, 3, 5);
    expect(swap(h, at(4, 2), at(4, 3))).toBe(true); settle(h);
    expect(ice()).toBeLessThan(ice0);
    const l = blank(9); l.b[at(1, 1)]!.locked = true; set(l, 0, 0, 5); set(l, 0, 2, 5); l.b[at(1, 1)]!.t = 5;
    expect(swap(l, at(1, 1), at(0, 1))).toBe(false); // locked sweets cannot be moved
  });
  it('chocolate grows when none is eaten', () => {
    const g = newLevel(10, 4);
    const c0 = g.cells.filter((c) => c.choco).length;
    const m = best(g)!; swap(g, m[0], m[1]); settle(g);
    const c1 = g.cells.filter((c) => c.choco).length;
    expect(c1 === c0 + 1 || c1 < c0).toBe(true);
  });
  it('dry fruit is collected at the bottom', () => {
    const g = newLevel(5, 2);
    for (let i = 0; i < N * N; i++) if (g.b[i]?.t === -1) g.b[i] = { t: 4, sp: '', id: 5000 + i, locked: false, ing: 0 };
    g.b[at(7, 3)] = { t: -1, sp: '', id: 4444, locked: false, ing: 0 };
    const left = g.ingLeft;
    // clear the sweet under it with a line on the bottom row
    for (const c of [2, 3, 4]) set(g, 8, c, 5); set(g, 8, 4, 1); set(g, 7, 4, 5);
    if (swap(g, at(7, 4), at(8, 4))) settle(g);
    expect(g.ingLeft).toBe(left - 1);
  });
  it('the goal ends the level early and the moves left become a bonus', () => {
    const g = newLevel(2, 1);
    for (const c of g.cells) c.jelly = 0;
    g.cells[at(4, 4)].jelly = 1;
    set(g, 4, 3, 5); set(g, 4, 5, 5); set(g, 3, 4, 5);
    expect(swap(g, at(3, 4), at(4, 4))).toBe(true);
    const before = g.score; settle(g);
    expect(g.phase).toBe('won');
    expect(g.moves).toBe(0);
    expect(g.score).toBeGreaterThan(before + 3000 * 5);
  });
});
