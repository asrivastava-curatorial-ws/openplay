import { useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { useKeys } from '../../kits/arcade';
import { clueBank, type Clue } from '../../kits/words';

let BANK: Clue[] = [];
export const ready = clueBank().then((b) => { BANK = b; });

const LEVEL: Record<string, { tier: number; len: [number, number]; phrases: boolean; lives: number }> = {
  easy: { tier: 1, len: [4, 7], phrases: false, lives: 8 },
  medium: { tier: 2, len: [5, 9], phrases: true, lives: 7 },
  hard: { tier: 3, len: [6, 11], phrases: true, lives: 6 },
  expert: { tier: 4, len: [7, 13], phrases: true, lives: 6 },
};
const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

/** the drawing, one part per wrong guess (scaled to the number of lives) */
function Gallows({ wrong, lives }: { wrong: number; lives: number }) {
  const parts = [
    <line key="b" x1="20" y1="230" x2="150" y2="230" />, <line key="p" x1="50" y1="230" x2="50" y2="20" />, <line key="t" x1="50" y1="20" x2="140" y2="20" />,
    <line key="r" x1="140" y1="20" x2="140" y2="50" />, <circle key="h" cx="140" cy="70" r="20" />, <line key="bo" x1="140" y1="90" x2="140" y2="150" />,
    <line key="la" x1="140" y1="105" x2="115" y2="130" />, <line key="ra" x1="140" y1="105" x2="165" y2="130" />, <line key="ll" x1="140" y1="150" x2="118" y2="190" />, <line key="rl" x1="140" y1="150" x2="162" y2="190" />,
  ];
  // the frame is always there; the figure appears in `lives` steps
  const figure = parts.slice(3), shown = Math.round((wrong / lives) * figure.length);
  return (
    <svg viewBox="0 0 190 240" class="hm-art">
      <g stroke="#8b949e" stroke-width="6" stroke-linecap="round" fill="none">{parts.slice(0, 3)}</g>
      <g stroke="#e6edf3" stroke-width="5" stroke-linecap="round" fill="none">{figure.slice(0, shown)}</g>
    </svg>
  );
}

function Hangman({ options, seed, sfx, onEnd }: GameProps) {
  const L = LEVEL[options.level] || LEVEL.medium;
  const [word, clue, gaps] = useMemo(() => {
    const pool = BANK.filter(([w, t, c]) => t <= L.tier && w.length >= L.len[0] && w.length <= L.len[1] && (L.phrases || !/\(\d+(,\d+)+\)$/.test(c)));
    const e = pool[Math.floor(rng({ seed }).f() * pool.length)];
    const m = e[2].match(/\((\d+(?:,\d+)+)\)$/), lens = m ? m[1].split(',').map(Number) : [e[0].length];
    const gapsAt = new Set<number>(); let acc = 0; for (const n of lens.slice(0, -1)) { acc += n; gapsAt.add(acc); }
    return [e[0], e[2].replace(/\s*\(\d+(,\d+)+\)$/, ''), gapsAt];
  }, [seed, options.level]);
  const [guessed, setGuessed] = useState<string[]>([]);
  const t0 = useRef(Date.now());
  const wrong = guessed.filter((g) => !word.includes(g)).length;
  const won = word.split('').every((ch) => guessed.includes(ch)), lost = wrong >= L.lives, over = won || lost;
  const guess = (ch: string) => {
    if (over || guessed.includes(ch)) return;
    const next = [...guessed, ch];
    setGuessed(next);
    const hit = word.includes(ch);
    sfx.play(hit ? 'tick' : 'error', 0.5);
    const w = next.filter((g) => !word.includes(g)).length, nowWon = word.split('').every((c) => next.includes(c));
    if (nowWon || w >= L.lives) {
      setTimeout(() => sfx.play(nowWon ? 'win' : 'lose'), 300);
      setTimeout(() => onEnd({ won: nowWon, score: w, lowIsBetter: true, time: Date.now() - t0.current, text: `${nowWon ? (w ? `Saved with ${w} wrong guess${w > 1 ? 'es' : ''}.` : 'Perfect — no wrong guesses!') : 'Out of guesses.'} ${word.toUpperCase()}: ${clue}` }), 1500);
    }
  };
  useKeys((k, e) => { if (!e.ctrlKey && !e.metaKey && /^[a-zA-Z]$/.test(k)) guess(k.toLowerCase()); });
  return (
    <div class="hm">
      <div class="cg-hud"><span>Wrong <b>{wrong}/{L.lives}</b></span></div>
      <div class="hm-main">
        <Gallows wrong={wrong} lives={L.lives} />
        <div class="hm-side">
          {options.clue !== false && <p class="hm-clue">{clue}</p>}
          <div class="hm-word">
            {word.split('').map((ch, i) => (
              <span key={i} class={'hm-l' + (gaps.has(i) ? ' gap' : '') + (lost && !guessed.includes(ch) ? ' miss' : '')}>{guessed.includes(ch) || lost ? ch.toUpperCase() : ''}</span>
            ))}
          </div>
        </div>
      </div>
      <div class="hm-kb">
        {ALPHA.split('').map((ch) => <button key={ch} class={'wg-k' + (guessed.includes(ch) ? (word.includes(ch) ? ' hit' : ' miss') : '')} disabled={over || guessed.includes(ch)} onPointerDown={(e) => { e.preventDefault(); guess(ch); }}>{ch.toUpperCase()}</button>)}
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Hangman,
  options: [
    { key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] },
    { key: 'clue', label: 'Show the clue', type: 'toggle', default: true },
  ],
  rules: `## Goal
Guess the hidden word (or phrase) one letter at a time before the drawing is finished.

## How to play
Tap a letter or type it. Right letters fill their places; each wrong letter adds to the drawing. Easy gives eight wrong guesses, Medium seven, Hard and Expert six. The clue is the word's dictionary meaning — switch it off for a harder game.`,
};
export default game;
