import type { TurnGame, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { makeSudoku, PEERS } from '../../kits/sudoku';
import { dailyOption, entryActions, fmtMs, gridScene, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { hasPacks, itemsOf, type SudokuItem } from '../../core/packs';

export interface SudokuState { given: number[]; sol: number[]; vals: number[]; notes: number[][]; notesOn: boolean; mistakes: number; start: number; end: number; level: string; daily: string; seed: number; showErr: boolean }

export function sudokuEngine(make: (level: string, f: () => number) => { given: number[]; sol: number[]; extra?: any }, id: string) {
  const solved = (s: SudokuState) => s.vals.every((v, i) => s.given[i] || v === s.sol[i]);
  const conflicts = (s: SudokuState) => {
    const out = new Set<number>();
    const val = (i: number) => s.given[i] || s.vals[i];
    for (let i = 0; i < 81; i++) {
      if (!s.vals[i]) continue;
      if (PEERS[i].some((j) => val(j) === s.vals[i]) || (s.showErr && s.vals[i] !== s.sol[i])) out.add(i);
    }
    return out;
  };
  return {
    setup: (o: { seed: number; options: Record<string, any> }) => {
      const pack = o.options.source === 'pack', seed = pack ? o.seed : pickSeed(o, id), level = pack ? 'pack' : o.options.level || 'medium';
      const r = rng({ seed });
      const p = make(level, r.f);
      return { ...p, vals: Array(81).fill(0), notes: Array.from({ length: 81 }, () => []), notesOn: false, mistakes: 0, start: Date.now(), end: 0, level, daily: o.options.daily && !pack ? todayKey() : '', seed, showErr: o.options.errors !== false } as SudokuState;
    },
    toAct: (s: SudokuState) => (solved(s) ? [] : [0]),
    legal: (s: SudokuState) => (solved(s) ? [] : entryActions(9, s.given.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0), s.notesOn)),
    apply: (s0: SudokuState, a: Action): SudokuState => {
      const s: SudokuState = { ...s0, vals: s0.vals.slice(), notes: s0.notes.map((n) => n.slice()) };
      if (a.k === 'notes') { s.notesOn = !s.notesOn; return s; }
      if (a.k === 'note') { const n = s.notes[a.i]; s.notes[a.i] = n.includes(a.v) ? n.filter((x) => x !== a.v) : [...n, a.v].sort(); return s; }
      s.vals[a.i] = a.v;
      if (a.v) {
        if (a.v !== s.sol[a.i]) s.mistakes++;
        s.notes[a.i] = [];
        for (const j of PEERS[a.i]) s.notes[j] = s.notes[j].filter((x) => x !== a.v);
      }
      if (solved(s)) s.end = Date.now();
      return s;
    },
    result: (s: SudokuState) => (solved(s) ? { winners: [0], time: s.end - s.start, text: `Solved in ${fmtMs(s.end - s.start)}${s.mistakes ? ` with ${s.mistakes} mistake${s.mistakes > 1 ? 's' : ''}` : ''}` } : null),
    status: (s: SudokuState) => (solved(s) ? '' : `${s.vals.filter((v, i) => !s.given[i] && v).length}/${s.given.filter((g) => !g).length} filled · ${s.mistakes} mistakes`),
    bot: (s: SudokuState) => {
      // hint: a cell with a single possible digit, otherwise any wrong or empty cell
      if (s.notesOn) return { k: 'notes', path: ['@notes'], label: 'Notes: on' };
      const val = (i: number) => s.given[i] || s.vals[i];
      let pick = -1;
      for (let i = 0; i < 81 && pick < 0; i++) {
        if (s.given[i] || s.vals[i] === s.sol[i]) continue;
        const used = new Set(PEERS[i].map(val));
        if ([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => !used.has(v)).length === 1) pick = i;
      }
      if (pick < 0) pick = s.vals.findIndex((v, i) => !s.given[i] && v !== s.sol[i]);
      return { k: 'set', i: pick, v: s.sol[pick], path: ['c' + pick, '@n' + s.sol[pick]], label: String(s.sol[pick]), btn: { ['@n' + s.sol[pick]]: String(s.sol[pick]) } };
    },
    conflicts,
    solved,
  };
}

const E = sudokuEngine((level, f) => { const mine = itemsOf<SudokuItem>('sudoku'); return level === 'pack' && mine.length ? mine[Math.floor(f() * mine.length)] : makeSudoku(level === 'pack' ? 'medium' : level, f); }, 'sudoku');
const game: TurnGame<SudokuState> = {
  kind: 'turn',
  rules: `## Goal
Fill the grid so that every row, every column and every 3×3 box contains the digits 1 to 9 exactly once.

## Play
- Tap an empty square, then a number. **Erase** clears it.
- Turn **Notes** on to pencil in candidates instead; placing a digit removes it from the notes around it.
- Squares that clash with another digit (or, with the option on, that are wrong) turn red.
- Puzzles are generated on your device in four difficulties. The **daily puzzle** is the same for everyone on the same day. Use **Hint** when stuck.`,
  options: [
    { key: 'source', label: 'Puzzles', type: 'select', default: 'generated', choices: [{ value: 'generated', label: 'Generated' }, { value: 'pack', label: 'From my packs' }], when: () => hasPacks('sudoku') },
    { ...levelOption('medium'), when: (o) => o.source !== 'pack' },
    { ...dailyOption, when: (o) => o.source !== 'pack' },
    { key: 'errors', label: 'Show mistakes', type: 'toggle', default: true },
  ],
  engine: { setup: E.setup, toAct: E.toAct, legal: E.legal, apply: E.apply, result: E.result, status: E.status, bot: E.bot },
  sound: (a) => (a.k === 'set' ? 'tick' : 'click'),
  scene: (s, ctx) => gridScene({
    n: 9, box: 3, given: s.given, vals: s.vals, notes: s.notes, conflicts: E.conflicts(s), solved: E.solved(s),
    info: [s.daily ? `Daily · ${s.daily}` : s.level === 'pack' ? 'Sudoku · from my packs' : `Sudoku · ${s.level}`, `Mistakes: ${s.mistakes}`, s.notesOn ? 'Notes mode on' : 'Tap a square, then a number'],
  }, ctx),
};
export default game;
