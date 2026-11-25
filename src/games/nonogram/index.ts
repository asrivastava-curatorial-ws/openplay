import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { layout, note } from '../../kits/board';
import { dailyOption, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { clueOf, cluesFor, givensFor, lineSolve, randomPicture, solveLine } from '../../kits/nonogram';
import { PICTURES } from './pictures';
import { hasPacks, itemsOf, type NonoItem } from '../../core/packs';

interface S {
  w: number; h: number; sol: number[]; marks: number[]; given: number[]; mode: 'fill' | 'cross';
  rows: number[][]; cols: number[][]; name: string; colors: string[] | null;
  start: number; end: number; daily: string; seed: number; showErr: boolean;
}
const SIZE: Record<string, number> = { easy: 5, medium: 10, hard: 15, expert: 20 };
const filled = (s: S, i: number) => s.given[i] === 1 || s.marks[i] === 1;
const done = (s: S) => s.sol.every((v, i) => (v === 1) === filled(s, i));

const act = (s: S, i: number): Action => {
  const m = s.marks[i], to = s.mode === 'fill' ? (m === 1 ? 0 : 1) : m === 2 ? 0 : 2;
  return { k: 'mark', i, to, path: ['c' + i] };
};
const modeAct = (s: S): Action => ({ k: 'mode', path: ['@mode'], label: s.mode === 'fill' ? 'Mode: fill' : 'Mode: cross ✕' });

function legal(s: S): Action[] {
  if (done(s)) return [];
  const out: Action[] = [];
  for (let i = 0; i < s.w * s.h; i++) if (s.given[i] < 0) out.push(act(s, i));
  out.push(modeAct(s));
  return out;
}

/** what the player has settled so far (their fills and crosses, plus the givens) */
const known = (s: S) => s.marks.map((m, i) => (s.given[i] >= 0 ? s.given[i] : m === 1 ? 1 : m === 2 ? 0 : -1));

/** a square that one row or column already decides, preferring squares to fill */
function nextDeduction(s: S): [number, number] | null {
  const g = known(s), w = s.w, h = s.h;
  let cross: [number, number] | null = null;
  for (let r = 0; r < h; r++) {
    const line = g.slice(r * w, r * w + w), res = solveLine(s.rows[r], line);
    if (res) for (let c = 0; c < w; c++) if (line[c] === -1 && res[c] !== -1) { if (res[c] === 1) return [r * w + c, 1]; cross = cross || [r * w + c, 0]; }
  }
  for (let c = 0; c < w; c++) {
    const line = Array.from({ length: h }, (_, r) => g[r * w + c]), res = solveLine(s.cols[c], line);
    if (res) for (let r = 0; r < h; r++) if (line[r] === -1 && res[r] !== -1) { if (res[r] === 1) return [r * w + c, 1]; cross = cross || [r * w + c, 0]; }
  }
  return cross;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Find the hidden picture. The numbers beside each row and above each column give the lengths of the runs of filled squares in that line, in order, with at least one empty square between runs.

## How to play
- Tap a square to fill it. Switch **Mode** to *cross* to mark squares you know are empty (✕) — crosses are only notes.
- A row or column's numbers turn grey when its filled squares match them.

Every puzzle can be solved by logic alone, one line at a time. **Hint** fills (or crosses) a square that some line already decides. Choose *Pictures* for hand-drawn images that appear in colour when solved.`,
  options: [
    { key: 'source', label: 'Puzzle', type: 'select', default: 'generated', get choices() { return [{ value: 'generated', label: 'Generated' }, { value: 'pictures', label: 'Pictures' }, ...(hasPacks('nonogram') ? [{ value: 'mine', label: 'My pictures' }] : [])]; } },
    { ...levelOption('medium', { easy: 'Easy (5×5)', medium: 'Medium (10×10)', hard: 'Hard (15×15)', expert: 'Expert (20×20)' }), when: (o) => !o.source || o.source === 'generated' },
    { ...dailyOption, when: (o) => !o.source || o.source === 'generated' },
    { key: 'errors', label: 'Show mistakes', type: 'toggle', default: false },
  ],
  engine: {
    setup: (o) => {
      const mine = o.options.source === 'mine' ? itemsOf<NonoItem>('nonogram') : [], pics = o.options.source === 'pictures' || mine.length > 0;
      const seed = pics ? o.seed : pickSeed(o, 'nonogram'), f = rng({ seed }).f;
      let w: number, h: number, sol: number[], name: string, colors: string[] | null = null;
      if (pics) {
        const list = mine.length ? mine : PICTURES, p = list[Math.floor(f() * list.length)];
        h = p.rows.length; w = p.rows[0].length; name = p.name;
        sol = p.rows.join('').split('').map((ch) => (ch === '.' ? 0 : 1));
        colors = p.rows.join('').split('').map((ch) => p.colors[ch] || '');
      } else {
        w = h = SIZE[o.options.level] || 10; name = `${w}×${h}`;
        sol = randomPicture(w, h, f, 0.5);
      }
      const { rows, cols } = cluesFor(sol, w, h);
      const given = givensFor(sol, w, h, f);
      return { w, h, sol, marks: Array(w * h).fill(0), given, mode: 'fill', rows, cols, name, colors, start: Date.now(), end: 0, daily: !pics && o.options.daily ? todayKey() : '', seed, showErr: !!o.options.errors };
    },
    toAct: (s) => (done(s) ? [] : [0]),
    legal: (s) => legal(s),
    apply: (s0, a) => {
      const s: S = { ...s0, marks: s0.marks.slice() };
      if (a.k === 'mode') s.mode = s.mode === 'fill' ? 'cross' : 'fill';
      else s.marks[a.i] = a.to;
      if (done(s)) s.end = Date.now();
      return s;
    },
    result: (s) => (done(s) ? { winners: [0], time: s.end - s.start, text: `${s.colors ? `It's a ${s.name.toLowerCase()}! ` : ''}Solved in ${fmtMs(s.end - s.start)}` } : null),
    status: (s) => `${s.marks.filter((m, i) => m === 1 && s.given[i] < 0).length + s.given.filter((g) => g === 1).length}/${s.sol.filter(Boolean).length} filled`,
    bot: (s) => {
      // undo a wrong mark first, then make a deduction
      const wrong = s.marks.findIndex((m, i) => (m === 1 && !s.sol[i]) || (m === 2 && s.sol[i]));
      if (wrong >= 0) return act(s, wrong);
      const d = nextDeduction(s) || [s.sol.findIndex((v, i) => v && !filled(s, i)), 1];
      const [i, v] = d;
      if ((v === 1) !== (s.mode === 'fill')) return modeAct(s);
      return act(s, i);
    },
  },
  sound: (a) => (a.k === 'mode' ? 'click' : 'tick'),
  scene: (s, ctx) => {
    const w = s.w, h = s.h, maxR = Math.max(1, ...s.rows.map((r) => r.length)), maxC = Math.max(1, ...s.cols.map((c) => c.length));
    const rcw = maxR * 0.62 + 0.5, cch = maxC * 0.62 + 0.5;
    const cell = Math.min(46, Math.floor(Math.min(780 / (w + rcw), (ctx.portrait ? 760 : 700) / (h + cch))));
    const bw = Math.ceil((w + rcw) * cell) + 20, bh = Math.ceil((h + cch) * cell) + 20, L = layout(ctx, bw, bh);
    const gx = L.bx + 10 + rcw * cell, gy = L.by + 10 + cch * cell, fs = Math.max(10, cell * 0.5);
    const items: Item[] = [];
    const solved = done(s);
    const marksLine = (cells: number[]) => clueOf(cells.map((i) => (filled(s, i) ? 1 : 0)));
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, k) => x === b[k]);
    items.push({ k: 'rect', x: gx - 2, y: gy - 2, w: w * cell + 4, h: h * cell + 4, r: 3, fill: '#30363d', stroke: '#8b949e', sw: 2 });
    for (let r = 0; r < h; r++) {
      const cl = s.rows[r].length ? s.rows[r] : [0], ok = same(marksLine([...Array(w).keys()].map((c) => r * w + c)), s.rows[r]);
      if (r % 2 === 0) items.push({ k: 'rect', x: gx - rcw * cell, y: gy + r * cell, w: rcw * cell - 4, h: cell, r: 3, fill: '#161b22' });
      cl.forEach((v, k) => items.push({ k: 'text', x: gx - cell * 0.4 - (cl.length - 1 - k) * cell * 0.62, y: gy + r * cell + cell * 0.68, t: String(v), size: fs, fill: ok ? '#545d68' : C.fg, weight: 700, still: true }));
    }
    for (let c = 0; c < w; c++) {
      const cl = s.cols[c].length ? s.cols[c] : [0], ok = same(marksLine([...Array(h).keys()].map((r) => r * w + c)), s.cols[c]);
      if (c % 2 === 0) items.push({ k: 'rect', x: gx + c * cell, y: gy - cch * cell, w: cell, h: cch * cell - 4, r: 3, fill: '#161b22' });
      cl.forEach((v, k) => items.push({ k: 'text', x: gx + c * cell + cell / 2, y: gy - cell * 0.3 - (cl.length - 1 - k) * cell * 0.62, t: String(v), size: fs, fill: ok ? '#545d68' : C.fg, weight: 700, still: true }));
    }
    for (let i = 0; i < w * h; i++) {
      const x = gx + (i % w) * cell, y = gy + Math.floor(i / w) * cell, isF = filled(s, i), bad = s.showErr && s.marks[i] === 1 && !s.sol[i];
      const fill = solved && s.colors ? s.colors[i] || '#0d1117' : isF ? (bad ? '#f85149' : s.given[i] === 1 ? '#8b949e' : '#c9d1d9') : '#0d1117';
      items.push({ k: 'rect', id: s.given[i] < 0 && !solved ? 'c' + i : undefined, x: x + 1, y: y + 1, w: cell - 2, h: cell - 2, r: 2, fill, hl: 'none', still: true });
      if (!solved && (s.marks[i] === 2 || s.given[i] === 0)) items.push({ k: 'text', x: x + cell / 2, y: y + cell * 0.7, t: '✕', size: cell * 0.55, fill: s.given[i] === 0 ? '#545d68' : '#768390', font: 'sym', tgt: s.given[i] < 0 ? 'c' + i : undefined });
    }
    for (let k = 5; k < w; k += 5) items.push({ k: 'line', x: gx + k * cell, y: gy, x2: gx + k * cell, y2: gy + h * cell, stroke: '#8b949e', sw: 2 });
    for (let k = 5; k < h; k += 5) items.push({ k: 'line', x: gx, y: gy + k * cell, x2: gx + w * cell, y2: gy + k * cell, stroke: '#8b949e', sw: 2 });
    const title = solved && s.colors ? s.name : s.colors ? `Picture ${w}×${h}` : s.daily ? `Daily · ${s.daily}` : `Nonogram ${s.name}`;
    items.push(note(L, 0, title, { fill: C.fg, size: 20 }), note(L, 1, s.mode === 'fill' ? 'Mode: fill' : 'Mode: cross ✕', { fill: s.mode === 'fill' ? C.accent : C.gold }), note(L, 2, 'Tap squares to fill them'));
    return { w: L.W, h: L.H, items, banner: solved ? 'Solved!' : undefined };
  },
};
export default game;
