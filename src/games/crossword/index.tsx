import { useMemo } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { generate } from '../../kits/crossword';
import { CrosswordView } from '../../kits/CrosswordView';
import { dailySeed, todayKey } from '../../kits/puzzle';
import { clueBank, type Clue } from '../../kits/words';

let BANK: Clue[] = [];
export const ready = clueBank().then((b) => { BANK = b; });

const LEVEL: Record<string, { size: number; target: number; tier: number; len: [number, number]; phrases: boolean }> = {
  easy: { size: 11, target: 10, tier: 1, len: [3, 8], phrases: false },
  medium: { size: 13, target: 14, tier: 2, len: [3, 10], phrases: false },
  hard: { size: 15, target: 18, tier: 3, len: [3, 12], phrases: true },
  expert: { size: 17, target: 22, tier: 4, len: [4, 13], phrases: true },
};

function Crossword(p: GameProps) {
  const L = LEVEL[p.options.level] || LEVEL.medium, daily = !!p.options.daily;
  const grid = useMemo(() => {
    const entries = BANK.filter(([w, t, c]) => t <= L.tier && w.length >= L.len[0] && w.length <= L.len[1] && (L.phrases || !/\(\d+(,\d+)+\)$/.test(c)))
      .map(([w, , c]) => ({ units: w.split(''), clue: /\(\d+(,\d+)+\)$/.test(c) ? c[0].toUpperCase() + c.slice(1) : `${c[0].toUpperCase() + c.slice(1)} (${w.length})` }));
    return generate(entries, L.size, L.target, rng({ seed: daily ? dailySeed('crossword-' + p.options.level) : p.seed }).f);
  }, [p.seed, p.options.level, daily]);
  return <CrosswordView grid={grid} sfx={p.sfx} onEnd={p.onEnd} title={daily ? `Daily crossword ${todayKey()}` : 'Crossword'} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: Crossword,
  options: [
    { key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] },
    { key: 'daily', label: "Today's daily crossword", type: 'toggle', default: false },
  ],
  rules: `## Goal
Fill the grid with the answers to the clues. Each clue gives the number of letters; phrases show the length of each word, such as (3,5).

## How to play
- Tap a square, then type or tap letters. Tap the same square again (or press Space) to switch between Across and Down.
- **Tab** or **Enter** goes to the next clue; the arrow keys move around the grid.
- **Check** marks wrong letters in red; **Reveal** fills a square or a whole word.

New puzzles are made from a bank of over 50,000 clues. Easy uses everyday words; Expert adds rarer words and phrases.`,
};
export default game;
