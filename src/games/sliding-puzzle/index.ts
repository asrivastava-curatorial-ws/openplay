import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { layout, note } from '../../kits/board';
import { dailyOption, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { isSolved, scramble, solveSlide } from '../../kits/slide';
import { picture, pictureKind } from '../../kits/pictures';

interface S { n: number; g: number[]; moves: number; start: number; end: number; look: string; pic: number; daily: string; seed: number }
const SIZE: Record<string, number> = { easy: 3, medium: 4, hard: 5, expert: 6 };
const done = (s: S) => isSolved(s.g);

function legal(s: S): Action[] {
  if (done(s)) return [];
  const n = s.n, z = s.g.indexOf(0), out: Action[] = [];
  for (let i = 0; i < n * n; i++) if (i !== z && (i % n === z % n || Math.floor(i / n) === Math.floor(z / n))) out.push({ k: 'slide', v: s.g[i], path: ['t' + s.g[i]] });
  return out;
}

// hint plans, kept between calls: board → tiles still to move
const plans = new Map<string, number[]>();

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Put the tiles back in order — 1, 2, 3 … row by row with the gap in the bottom-right corner — or rebuild the picture.

## How to play
Tap a tile in the same row or column as the gap to slide it (and any tiles between) into the gap.

**Hint** shows a good next move. The 3×3 hint follows the shortest possible solution.`,
  options: [
    levelOption('easy', { easy: 'Easy (3×3)', medium: 'Medium (4×4)', hard: 'Hard (5×5)', expert: 'Expert (6×6)' }),
    { key: 'look', label: 'Tiles', type: 'select', default: 'numbers', choices: [{ value: 'numbers', label: 'Numbers' }, { value: 'picture', label: 'Picture' }] },
    dailyOption,
  ],
  workerBot: true,
  engine: {
    setup: (o) => {
      const seed = pickSeed(o, 'sliding-puzzle'), n = SIZE[o.options.level] || 3, f = rng({ seed }).f;
      let g: number[];
      do g = scramble(n, { 3: 300, 4: 600, 5: 1000, 6: 1600 }[n]!, f); while (isSolved(g));
      return { n, g, moves: 0, start: Date.now(), end: 0, look: o.options.look || 'numbers', pic: Math.floor(f() * 1e6), daily: o.options.daily ? todayKey() : '', seed };
    },
    toAct: (s) => (done(s) ? [] : [0]),
    legal: (s) => legal(s),
    apply: (s0, a) => {
      const s: S = { ...s0, g: s0.g.slice() };
      const n = s.n, i = s.g.indexOf(a.v);
      let z = s.g.indexOf(0);
      const step = i % n === z % n ? (i > z ? n : -n) : i > z ? 1 : -1;
      while (z !== i) { s.g[z] = s.g[z + step]; s.g[z + step] = 0; z += step; s.moves++; }
      if (done(s)) s.end = Date.now();
      return s;
    },
    result: (s) => (done(s) ? { winners: [0], scores: [s.moves], low: true, time: s.end - s.start, text: `Solved in ${s.moves} moves · ${fmtMs(s.end - s.start)}` } : null),
    status: (s) => `${s.moves} moves`,
    bot: (s) => {
      const key = s.g.join(',');
      let plan = plans.get(key);
      if (!plan) {
        if (plans.size > 4000) plans.clear();
        plan = solveSlide(s.g, s.n) || [];
      }
      const v = plan[0] ?? legal(s).find((a) => Math.abs(s.g.indexOf(a.v) - s.g.indexOf(0)) === 1 || Math.abs(s.g.indexOf(a.v) - s.g.indexOf(0)) === s.n)!.v;
      const next = s.g.slice(), i = next.indexOf(v), z = next.indexOf(0);
      next[z] = v; next[i] = 0;
      if (plan.length > 1) plans.set(next.join(','), plan.slice(1));
      return { k: 'slide', v, path: ['t' + v] };
    },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const n = s.n, T = Math.min(124, Math.floor(560 / n)), B = n * T, L = layout(ctx, B + 40, B + 40), ox = L.bx + 20, oy = L.by + 20;
    const items: Item[] = [{ k: 'rect', x: ox - 10, y: oy - 10, w: B + 20, h: B + 20, r: 16, fill: '#0b0f14', stroke: C.line, sw: 2 }];
    const pic = s.look === 'picture', P = 600, defId = 'spp' + s.pic, kind = pictureKind(s.pic);
    if (pic) items.push({ k: 'svg', x: 0, y: 0, w: 0, h: 0, html: `<defs><g id="${defId}">${picture(kind, s.pic, P, defId)}</g></defs>` });
    const solved = done(s);
    s.g.forEach((v, i) => {
      if (!v && !solved) return;
      const x = ox + (i % n) * T, y = oy + Math.floor(i / n) * T, home = (v || n * n) - 1, ok = v && home === i;
      if (pic) {
        const hx = ((home % n) * P) / n, hy = (Math.floor(home / n) * P) / n;
        items.push({ k: 'svg', id: 't' + (v || 'z'), x: x + 2, y: y + 2, w: T - 4, h: T - 4, html: `<svg width="${T - 4}" height="${T - 4}" viewBox="${hx} ${hy} ${P / n} ${P / n}" preserveAspectRatio="none"><use href="#${defId}"/></svg><rect width="${T - 4}" height="${T - 4}" rx="6" fill="none" stroke="#0d1117" stroke-width="2"/>`, hl: 'none' });
        if (v && !solved) items.push({ k: 'text', id: 'tn' + v, x: x + 16, y: y + 24, t: String(v), size: Math.max(13, T * 0.16), fill: '#fff', stroke: '#0d1117', weight: 800, tgt: 't' + v });
      } else if (v) {
        items.push({ k: 'rect', id: 't' + v, x: x + 3, y: y + 3, w: T - 6, h: T - 6, r: 12, fill: ok ? '#1f3b2c' : '#2d333b', stroke: ok ? '#3fb950' : '#444c56', sw: 2, hl: 'none' });
        items.push({ k: 'text', id: 'tn' + v, x: x + T / 2, y: y + T * 0.64, t: String(v), size: T * 0.4, fill: C.fg, weight: 800, tgt: 't' + v });
      }
    });
    items.push(note(L, 0, `Moves: ${s.moves}`, { fill: C.fg, size: 20 }), note(L, 1, s.daily ? `Daily · ${s.daily}` : `${n}×${n} ${pic ? 'picture' : 'numbers'}`), note(L, 2, 'Tap a tile to slide it'));
    if (pic && !L.portrait) items.push({ k: 'svg', x: L.px, y: L.py + 350, w: 150, h: 150, html: `<svg width="150" height="150" viewBox="0 0 ${P} ${P}"><use href="#${defId}"/></svg><rect width="150" height="150" rx="8" fill="none" stroke="#30363d" stroke-width="2"/>` });
    return { w: L.W, h: L.H + (pic && !L.portrait ? 120 : 0), items, banner: solved ? 'Solved!' : undefined };
  },
};
export default game;
