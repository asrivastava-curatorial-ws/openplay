import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { layout, note } from '../../kits/board';
import { fmtMs } from '../../kits/puzzle';

interface S { n: number; pegs: number[][]; moves: number; start: number; end: number }
const COLS = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#39c5cf', '#4493f8', '#bc8cff', '#db61a2', '#c9d1d9', '#a5d6a7'];
const NAMES = ['A', 'B', 'C'];
const top = (p: number[]) => (p.length ? p[p.length - 1] : Infinity);
const done = (s: S) => s.pegs[2].length === s.n;

function legal(s: S): Action[] {
  if (done(s)) return [];
  const out: Action[] = [];
  for (let f = 0; f < 3; f++) for (let t = 0; t < 3; t++) if (f !== t && s.pegs[f].length && top(s.pegs[f]) < top(s.pegs[t])) out.push({ k: 'move', f, t, path: ['p' + f, 'p' + t], label: `${NAMES[f]} → ${NAMES[t]}` });
  return out;
}

/** next move of the shortest solution from any position (three pegs) */
function best(s: S): [number, number] | null {
  const where: number[] = [];
  s.pegs.forEach((p, k) => p.forEach((d) => (where[d] = k)));
  const next = (d: number, target: number): [number, number] | null => {
    if (d < 1) return null;
    if (where[d] === target) return next(d - 1, target);
    const spare = 3 - where[d] - target;
    return next(d - 1, spare) || [where[d], target];
  };
  return next(s.n, 2);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move the whole tower from peg **A** to peg **C**.

## Rules
- Move one disc at a time: tap the peg to take its top disc from, then the peg to put it on.
- A disc may never be placed on a smaller disc.

With *n* discs the best possible solution takes 2ⁿ − 1 moves: 7 for three discs, 31 for five, 1023 for ten.`,
  options: [{ key: 'discs', label: 'Discs', type: 'select', default: 5, choices: [3, 4, 5, 6, 7, 8, 9, 10].map((v) => ({ value: v, label: String(v) })) }],
  engine: {
    setup: (o) => { const n = +o.options.discs || 5; return { n, pegs: [Array.from({ length: n }, (_, i) => n - i), [], []], moves: 0, start: Date.now(), end: 0 }; },
    toAct: (s) => (done(s) ? [] : [0]),
    legal: (s) => legal(s),
    apply: (s0, a) => {
      const s: S = { ...s0, pegs: s0.pegs.map((p) => p.slice()), moves: s0.moves + 1 };
      s.pegs[a.t].push(s.pegs[a.f].pop()!);
      if (done(s)) s.end = Date.now();
      return s;
    },
    result: (s) => {
      if (!done(s)) return null;
      const opt = 2 ** s.n - 1;
      return { winners: [0], scores: [s.moves], low: true, time: s.end - s.start, text: s.moves === opt ? `Perfect! ${s.moves} moves, the fewest possible.` : `Done in ${s.moves} moves (best possible ${opt}) · ${fmtMs(s.end - s.start)}` };
    },
    status: (s) => `${s.moves} moves`,
    bot: (s) => { const m = best(s)!; return legal(s).find((a) => a.f === m[0] && a.t === m[1])!; },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const bw = 900, bh = 420, L = layout(ctx, bw, bh);
    const items: Item[] = [];
    const ox = L.bx, oy = L.by, base = oy + 370, H = Math.min(32, 270 / s.n), maxW = 270, minW = 56;
    items.push({ k: 'rect', x: ox + 20, y: base, w: bw - 40, h: 20, r: 8, fill: '#6e4b2a', stroke: '#3e2a17', sw: 2 });
    for (let k = 0; k < 3; k++) {
      const px = ox + 150 + k * 300;
      items.push({ k: 'rect', id: 'p' + k, x: px - 145, y: oy + 40, w: 290, h: 332, r: 16, fill: 'transparent', hl: 'soft' });
      items.push({ k: 'rect', x: px - 7, y: oy + 70, w: 14, h: base - oy - 70, r: 7, fill: '#9a7550', stroke: '#3e2a17', sw: 1.5, tgt: 'p' + k });
      items.push({ k: 'text', x: px, y: base + 50, t: NAMES[k] + (k === 2 ? ' · goal' : ''), size: 20, fill: k === 2 ? C.gold : C.muted, weight: 700 });
      s.pegs[k].forEach((d, j) => {
        const w = s.n === 1 ? maxW : minW + ((d - 1) * (maxW - minW)) / (s.n - 1);
        items.push({ k: 'rect', id: 'd' + d, x: px - w / 2, y: base - (j + 1) * H, w, h: H - 2, r: Math.min(12, H / 2), fill: COLS[(d - 1) % COLS.length], stroke: '#0d1117', sw: 2, tgt: 'p' + k, z: 2 });
      });
    }
    items.push(note(L, 0, `Moves: ${s.moves}`, { fill: C.fg, size: 20 }), note(L, 1, `Best possible: ${2 ** s.n - 1}`), note(L, 2, 'Tap a peg, then another'));
    return { w: L.W, h: L.H + 30, items, banner: done(s) ? 'Solved!' : undefined };
  },
};
export default game;
