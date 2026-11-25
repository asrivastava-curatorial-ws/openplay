import type { TurnGame } from '../../core/types';
import { fullGrid, solve, type KCage } from '../../kits/sudoku';
import { dailyOption, gridScene, levelOption } from '../../kits/puzzle';
import { sudokuEngine, type SudokuState } from '../sudoku';

const SIZES: Record<string, [number, number]> = { easy: [2, 3], medium: [2, 4], hard: [2, 5], expert: [3, 6] };

function makeKiller(level: string, f: () => number) {
  const sol = fullGrid(f);
  const [lo, hi] = SIZES[level] || SIZES.medium;
  const owner = Array(81).fill(-1), cages: KCage[] = [];
  for (let start = 0; start < 81; start++) {
    if (owner[start] >= 0) continue;
    const target = lo + Math.floor(f() * (hi - lo + 1)), cells = [start], used = new Set([sol[start]]);
    owner[start] = cages.length;
    while (cells.length < target) {
      const options: number[] = [];
      for (const i of cells) for (const j of [i - 9, i + 9, i % 9 ? i - 1 : -1, i % 9 < 8 ? i + 1 : -1]) if (j >= 0 && j < 81 && owner[j] < 0 && !used.has(sol[j]) && !options.includes(j)) options.push(j);
      if (!options.length) break;
      const j = options[Math.floor(f() * options.length)];
      cells.push(j); used.add(sol[j]); owner[j] = cages.length;
    }
    cages.push({ cells, sum: cells.reduce((a, i) => a + sol[i], 0) });
  }
  // reveal digits until the solution is unique
  const given = Array(81).fill(0);
  if (level === 'easy') for (let k = 0; k < 10; k++) { const i = Math.floor(f() * 81); given[i] = sol[i]; }
  for (let guard = 0; guard < 60; guard++) {
    const sols = solve(given, 2, cages, f, 60000);
    if (sols.length < 2 && !sols.capped) break;
    // two solutions (or too hard to tell quickly): reveal a digit where they differ, or any empty square
    const diff = sols.length >= 2 ? [...Array(81).keys()].filter((i) => sols[0][i] !== sols[1][i]) : [...Array(81).keys()].filter((i) => !given[i]);
    const i = diff[Math.floor(f() * diff.length)];
    given[i] = sol[i];
  }
  return { given, sol, cages };
}

const E = sudokuEngine(makeKiller, 'killer-sudoku');
type KS = SudokuState & { cages: KCage[] };

const game: TurnGame<KS> = {
  kind: 'turn',
  rules: `## Goal
Fill the grid with 1–9 so that each row, column and 3×3 box has every digit once — and the digits in each dashed **cage** add up to its small number. A digit never repeats inside a cage.

## Tips
- A two-cell cage of 3 must be 1 + 2; of 17 must be 8 + 9.
- The cells of each row, column and box always add up to 45.

Tap a square, then a number. Notes, mistakes and hints work as in Sudoku.`,
  options: [levelOption('medium'), dailyOption, { key: 'errors', label: 'Show mistakes', type: 'toggle', default: true }],
  engine: { setup: (o) => E.setup(o) as KS, toAct: E.toAct, legal: E.legal, apply: (s, a) => E.apply(s, a) as KS, result: E.result, status: E.status, bot: E.bot },
  sound: (a) => (a.k === 'set' ? 'tick' : 'click'),
  scene: (s, ctx) => gridScene({
    n: 9, box: 3, given: s.given, vals: s.vals, notes: s.notes, conflicts: E.conflicts(s), solved: E.solved(s),
    cages: s.cages.map((c) => ({ cells: c.cells, label: String(c.sum) })),
    info: [s.daily ? `Daily · ${s.daily}` : `Killer Sudoku · ${s.level}`, `Mistakes: ${s.mistakes}`, s.notesOn ? 'Notes mode on' : 'Tap a square, then a number'],
  }, ctx),
};
export default game;
