import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { layout, note } from '../../kits/board';
import { dailyOption, entryActions, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { makeKakuro, type Run } from '../../kits/kakuro';

interface S {
  n: number; white: boolean[]; runs: Run[]; sol: number[]; given: number[]; vals: number[]; notes: number[][]; notesOn: boolean;
  mistakes: number; start: number; end: number; daily: string; seed: number; showErr: boolean;
}
const SIZE: Record<string, [number, number]> = { easy: [6, 4], medium: [8, 5], hard: [10, 6], expert: [12, 7] };
const val = (s: S, i: number) => s.given[i] || s.vals[i];
const solved = (s: S) => s.white.every((w, i) => !w || val(s, i) === s.sol[i]);

function conflicts(s: S) {
  const out = new Set<number>();
  for (const r of s.runs) {
    const seen = new Map<number, number>();
    let sum = 0, full = true;
    for (const i of r.cells) {
      const v = val(s, i);
      if (!v) { full = false; continue; }
      sum += v;
      if (seen.has(v)) { out.add(i); out.add(seen.get(v)!); } else seen.set(v, i);
    }
    if (full ? sum !== r.sum : sum >= r.sum) r.cells.forEach((i) => { if (s.vals[i]) out.add(i); });
  }
  if (s.showErr) s.white.forEach((w, i) => { if (w && s.vals[i] && s.vals[i] !== s.sol[i]) out.add(i); });
  for (const i of [...out]) if (s.given[i]) out.delete(i);
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Fill every white square with a digit from 1 to 9.

## Rules
- The number in a shaded square is the total of the run of white squares next to it: the number **above** the diagonal is for the run to the **right**, the number **below** it is for the run **downwards**.
- A digit may not repeat within a run.

## Tips
Some totals can be made in one way only: 3 in two squares is always 1 + 2, 17 in two squares is 8 + 9, 6 in three squares is 1 + 2 + 3 and 24 in three is 7 + 8 + 9. Start there.

Every puzzle has exactly one answer.`,
  options: [
    levelOption('medium', { easy: 'Easy (6×6)', medium: 'Medium (8×8)', hard: 'Hard (10×10)', expert: 'Expert (12×12)' }),
    dailyOption,
    { key: 'errors', label: 'Show mistakes', type: 'toggle', default: false },
  ],
  engine: {
    setup: (o) => {
      const seed = pickSeed(o, 'kakuro'), [n, maxRun] = SIZE[o.options.level] || SIZE.medium, f = rng({ seed }).f;
      const p = makeKakuro(n, maxRun, f);
      return { ...p, vals: Array(n * n).fill(0), notes: Array.from({ length: n * n }, () => []), notesOn: false, mistakes: 0, start: Date.now(), end: 0, daily: o.options.daily ? todayKey() : '', seed, showErr: !!o.options.errors };
    },
    toAct: (s) => (solved(s) ? [] : [0]),
    legal: (s): Action[] => (solved(s) ? [] : entryActions(9, s.white.map((w, i) => (w && !s.given[i] ? i : -1)).filter((i) => i >= 0), s.notesOn)),
    apply: (s0, a) => {
      const s: S = { ...s0, vals: s0.vals.slice(), notes: s0.notes.map((x) => x.slice()) };
      if (a.k === 'notes') { s.notesOn = !s.notesOn; return s; }
      if (a.k === 'note') { const nn = s.notes[a.i]; s.notes[a.i] = nn.includes(a.v) ? nn.filter((x) => x !== a.v) : [...nn, a.v].sort(); return s; }
      s.vals[a.i] = a.v;
      if (a.v) {
        if (a.v !== s.sol[a.i]) s.mistakes++;
        s.notes[a.i] = [];
        for (const r of s.runs) if (r.cells.includes(a.i)) for (const j of r.cells) s.notes[j] = s.notes[j].filter((x) => x !== a.v);
      }
      if (solved(s)) s.end = Date.now();
      return s;
    },
    result: (s) => (solved(s) ? { winners: [0], time: s.end - s.start, text: `Solved in ${fmtMs(s.end - s.start)}${s.mistakes ? ` with ${s.mistakes} mistake${s.mistakes > 1 ? 's' : ''}` : ''}` } : null),
    status: (s) => `${s.white.filter((w, i) => w && val(s, i)).length}/${s.white.filter(Boolean).length} filled`,
    bot: (s) => {
      if (s.notesOn) return { k: 'notes', path: ['@notes'], label: 'Notes: on' };
      const i = s.white.findIndex((w, k) => w && !s.given[k] && s.vals[k] !== s.sol[k]), v = s.sol[i];
      return { k: 'set', i, v, path: ['c' + i, '@n' + v], label: String(v), btn: { ['@n' + v]: String(v) } };
    },
  },
  sound: (a) => (a.k === 'set' ? 'tick' : 'click'),
  scene: (s, ctx) => {
    const n = s.n, cell = Math.min(86, Math.floor((ctx.portrait ? 600 : 720) / n)), B = n * cell, L = layout(ctx, B + 20, B + 20);
    const ox = L.bx + 10, oy = L.by + 10, bad = conflicts(s), done = solved(s);
    const items: Item[] = [{ k: 'rect', x: ox - 4, y: oy - 4, w: B + 8, h: B + 8, r: 6, fill: '#30363d' }];
    const across = new Map<number, number>(), down = new Map<number, number>();
    for (const r of s.runs) (r.across ? across : down).set(r.clue, r.sum);
    for (let i = 0; i < n * n; i++) {
      const x = ox + (i % n) * cell, y = oy + Math.floor(i / n) * cell;
      if (!s.white[i]) {
        items.push({ k: 'rect', x: x + 1, y: y + 1, w: cell - 2, h: cell - 2, r: 2, fill: '#21262d' });
        const a = across.get(i), d = down.get(i);
        if (a !== undefined || d !== undefined) {
          items.push({ k: 'line', x: x + 3, y: y + 3, x2: x + cell - 3, y2: y + cell - 3, stroke: '#545d68', sw: 1.5 });
          if (a !== undefined) items.push({ k: 'text', x: x + cell * 0.7, y: y + cell * 0.4, t: String(a), size: cell * 0.27, fill: C.gold, weight: 700 });
          if (d !== undefined) items.push({ k: 'text', x: x + cell * 0.3, y: y + cell * 0.86, t: String(d), size: cell * 0.27, fill: C.gold, weight: 700 });
        }
        continue;
      }
      const v = val(s, i), given = !!s.given[i];
      items.push({ k: 'rect', id: given || done ? undefined : 'c' + i, x: x + 1, y: y + 1, w: cell - 2, h: cell - 2, r: 2, fill: bad.has(i) ? '#5a1e1e' : given ? '#1c2128' : '#0d1117', hl: 'none' });
      if (v) items.push({ k: 'text', x: x + cell / 2, y: y + cell * 0.68, t: String(v), size: cell * 0.5, fill: given ? C.fg : bad.has(i) ? '#ff7b72' : '#58a6ff', weight: given ? 800 : 600, tgt: given ? undefined : 'c' + i });
      else for (const m of s.notes[i]) items.push({ k: 'text', x: x + (((m - 1) % 3) + 0.5) * (cell / 3), y: y + (Math.floor((m - 1) / 3) + 0.8) * (cell / 3), t: String(m), size: cell / 4.4, fill: C.muted, tgt: 'c' + i });
    }
    items.push(note(L, 0, s.daily ? `Daily · ${s.daily}` : `Kakuro · ${n}×${n}`, { fill: C.fg, size: 20 }), note(L, 1, s.notesOn ? 'Notes mode on' : 'Tap a square, then a digit'), note(L, 2, s.showErr ? `Mistakes: ${s.mistakes}` : ''));
    return { w: L.W, h: L.H, items, banner: done ? 'Solved!' : undefined };
  },
};
export default game;
