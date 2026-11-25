/** Shared turn-engine for Latin-square puzzles (Calcudoku, Futoshiki). */
import type { TurnGame, Action, OptionDef } from '../core/types';
import { rng } from '../core/rng';
import { dailyOption, entryActions, fmtMs, gridScene, levelOption, pickSeed, todayKey, type Cage } from './puzzle';
import { isLatin } from './latin';

export interface LatinState { n: number; sol: number[]; given: number[]; vals: number[]; notes: number[][]; notesOn: boolean; start: number; end: number; level: string; daily: string; seed: number; cages: Cage[]; ineq: [number, number, string][]; mistakes: number; data?: any }

export function makeLatinGame(o: {
  id: string; rules: string; options?: OptionDef[];
  make(level: string, f: () => number): { n: number; sol: number[]; given: number[]; cages?: Cage[]; ineq?: [number, number, string][]; data?: any };
  /** do the player's complete entries satisfy the clues? */
  check(s: LatinState, g: number[]): boolean;
  /** cells breaking a clue (for red highlights) */
  broken?(s: LatinState, g: number[]): number[];
  title: string;
}): TurnGame<LatinState> {
  const full = (s: LatinState) => s.vals.map((v, i) => s.given[i] || v);
  const solved = (s: LatinState) => { const g = full(s); return g.every(Boolean) && isLatin(g, s.n) && o.check(s, g); };
  const conflicts = (s: LatinState) => {
    const g = full(s), n = s.n, out = new Set<number>();
    for (let i = 0; i < n * n; i++) {
      if (!s.vals[i]) continue;
      const r = Math.floor(i / n), c = i % n;
      for (let k = 0; k < n; k++) { if (k !== c && g[r * n + k] === g[i]) out.add(i); if (k !== r && g[k * n + c] === g[i]) out.add(i); }
    }
    (o.broken?.(s, g) || []).forEach((i) => { if (!s.given[i]) out.add(i); });
    return out;
  };
  return {
    kind: 'turn',
    rules: o.rules,
    options: [levelOption('medium', { easy: 'Easy (4×4)', medium: 'Medium (5×5)', hard: 'Hard (6×6)', expert: 'Expert (7×7)' }), dailyOption, ...(o.options || [])],
    engine: {
      setup: (op) => {
        const seed = pickSeed(op, o.id), level = op.options.level || 'medium', r = rng({ seed });
        const p = o.make(level, r.f);
        return { n: p.n, sol: p.sol, given: p.given, vals: Array(p.n * p.n).fill(0), notes: Array.from({ length: p.n * p.n }, () => []), notesOn: false, start: Date.now(), end: 0, level, daily: op.options.daily ? todayKey() : '', seed, cages: p.cages || [], ineq: p.ineq || [], mistakes: 0, data: p.data };
      },
      toAct: (s) => (solved(s) ? [] : [0]),
      legal: (s) => (solved(s) ? [] : entryActions(s.n, s.given.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0), s.notesOn)),
      apply: (s0, a: Action) => {
        const s: LatinState = { ...s0, vals: s0.vals.slice(), notes: s0.notes.map((x) => x.slice()) };
        if (a.k === 'notes') { s.notesOn = !s.notesOn; return s; }
        if (a.k === 'note') { const nn = s.notes[a.i]; s.notes[a.i] = nn.includes(a.v) ? nn.filter((x) => x !== a.v) : [...nn, a.v].sort(); return s; }
        s.vals[a.i] = a.v;
        if (a.v && a.v !== s.sol[a.i]) s.mistakes++;
        if (a.v) { s.notes[a.i] = []; const n = s.n, r = Math.floor(a.i / n), c = a.i % n; for (let k = 0; k < n; k++) { s.notes[r * n + k] = s.notes[r * n + k].filter((x) => x !== a.v); s.notes[k * n + c] = s.notes[k * n + c].filter((x) => x !== a.v); } }
        if (solved(s)) s.end = Date.now();
        return s;
      },
      result: (s) => (solved(s) ? { winners: [0], score: Math.round((s.end - s.start) / 1000), text: `Solved in ${fmtMs(s.end - s.start)}` } : null),
      status: (s) => (solved(s) ? '' : `${s.vals.filter(Boolean).length}/${s.given.filter((g) => !g).length} filled`),
      bot: (s) => {
        if (s.notesOn) return { k: 'notes', path: ['@notes'], label: 'Notes: on' };
        const i = s.vals.findIndex((v, k) => !s.given[k] && v !== s.sol[k]), v = s.sol[i];
        return { k: 'set', i, v, path: ['c' + i, '@n' + v], label: String(v), btn: { ['@n' + v]: String(v) } };
      },
    },
    sound: (a) => (a.k === 'set' ? 'tick' : 'click'),
    scene: (s, ctx) => gridScene({ n: s.n, box: 0, given: s.given, vals: s.vals, notes: s.notes, conflicts: conflicts(s), cages: s.cages, ineq: s.ineq, solved: solved(s), info: [s.daily ? `Daily · ${s.daily}` : `${o.title} · ${s.n}×${s.n}`, s.notesOn ? 'Notes mode on' : 'Tap a square, then a number'] }, ctx),
  };
}

export const SIZE_FOR: Record<string, number> = { easy: 4, medium: 5, hard: 6, expert: 7 };
