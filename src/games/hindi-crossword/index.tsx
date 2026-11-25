import { useMemo } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { aksharas, generate } from '../../kits/crossword';
import { CrosswordView } from '../../kits/CrosswordView';
import { dailySeed, todayKey } from '../../kits/puzzle';
import { WORDS } from './words';
import { hasPacks, itemsOf } from '../../core/packs';

const LEVEL: Record<string, { size: number; target: number; extra: number }> = {
  easy: { size: 9, target: 8, extra: 6 }, medium: { size: 10, target: 11, extra: 10 }, hard: { size: 11, target: 14, extra: 14 }, expert: { size: 12, target: 17, extra: 18 },
};
const ENTRIES = WORDS.map(([w, c]) => ({ units: aksharas(w), clue: c })).filter((e) => e.units.length >= 2);

function HindiCrossword(p: GameProps) {
  const L = LEVEL[p.options.level] || LEVEL.medium, daily = !!p.options.daily;
  const { grid, palette } = useMemo(() => {
    const f = rng({ seed: daily ? dailySeed('hindi-crossword-' + p.options.level) : p.seed }).f;
    const mine = itemsOf<[string, string]>('hindi-crossword').map(([w, c]) => ({ units: aksharas(w), clue: c })).filter((e) => e.units.length >= 2 && e.units.length <= L.size);
    const pool = p.options.words === 'mine' && mine.length ? mine : p.options.words === 'builtin' ? ENTRIES : [...mine, ...ENTRIES];
    const grid = generate(pool.map((e) => ({ ...e, clue: `${e.clue} (${e.units.length})` })), L.size, L.target, f);
    // the keys: every akshara in the answers plus a few look-alikes from other words
    const need = new Set(grid.cells.filter(Boolean) as string[]), all = [...new Set(pool.flatMap((e) => e.units))].filter((u) => !need.has(u)).sort(() => f() - 0.5);
    const palette = [...need, ...all.slice(0, L.extra)].sort((a, b) => a.localeCompare(b, 'hi'));
    return { grid, palette };
  }, [p.seed, p.options.level, daily, p.options.words]);
  return <CrosswordView grid={grid} palette={palette} upper={false} sfx={p.sfx} onEnd={p.onEnd} title={daily ? `आज की पहेली ${todayKey()}` : 'शब्द पहेली'} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: HindiCrossword,
  options: [
    { key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] },
    { key: 'daily', label: "Today's daily puzzle", type: 'toggle', default: false },
    { key: 'words', label: 'Words', type: 'select', default: 'both', choices: [{ value: 'both', label: 'Built-in and mine' }, { value: 'builtin', label: 'Built-in only' }, { value: 'mine', label: 'My packs only' }], when: () => hasPacks('hindi-crossword') },
  ],
  rules: `## शब्द पहेली (Hindi crossword)
Each square holds one **akshara** (syllable) — for example क, की, क्ष or प्र — so कमल fills three squares: क · म · ल.

## How to play
- Tap a square, then tap an akshara on the keys below. The keys show every akshara you need plus a few extra ones.
- Tap the same square again to switch between Across (बाएँ से दाएँ) and Down (ऊपर से नीचे).
- **Check** marks wrong squares; **Reveal** fills a square or a word.

The number after each clue is how many aksharas the answer has.`,
};
export default game;
