import { useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { useKeys } from '../../kits/arcade';
import { answers, clueBank, validWords, type Clue } from '../../kits/words';

let BANK: Clue[] = [], VALID = new Set<string>();
export const ready = Promise.all([clueBank(), validWords()]).then(([b, v]) => { BANK = b; VALID = v; });

const CFG: Record<string, { tier: number; len: [number, number]; bonus: [number, number] }> = {
  easy: { tier: 1, len: [4, 5], bonus: [4, 5] },
  medium: { tier: 2, len: [5, 6], bonus: [5, 6] },
  hard: { tier: 2, len: [5, 7], bonus: [6, 7] },
  expert: { tier: 3, len: [6, 7], bonus: [6, 8] },
};
interface Knot { word: string; clue: string; circles: number[]; jumble: string }

function shuffleWord(w: string, f: () => number) {
  for (let k = 0; k < 40; k++) {
    const a = w.split('');
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const s = a.join('');
    if (s !== w && !VALID.has(s)) return s;
  }
  return w.split('').reverse().join('');
}

/** four jumbles whose circled letters spell a fifth (bonus) word */
export function makeKnots(level: string, f: () => number): { knots: Knot[]; bonus: Knot } {
  const c = CFG[level] || CFG.medium;
  const pool = answers(BANK, c.len, c.tier), bonusPool = answers(BANK, c.bonus, c.tier);
  for (let attempt = 0; attempt < 400; attempt++) {
    const [B, , bclue] = bonusPool[Math.floor(f() * bonusPool.length)];
    const letters = B.split('').sort(() => f() - 0.5), groups: string[][] = [[], [], [], []];
    letters.forEach((ch, i) => groups[i % 4].push(ch));
    const knots: Knot[] = [];
    for (const grp of groups) {
      const cands = pool.filter(([w]) => w !== B && !knots.some((k) => k.word === w) && grp.every((ch) => w.split('').filter((x) => x === ch).length >= grp.filter((x) => x === ch).length));
      if (!cands.length) break;
      const [w, , clue] = cands[Math.floor(f() * cands.length)], circles: number[] = [];
      for (const ch of grp) { const opts = w.split('').map((x, i) => (x === ch && !circles.includes(i) ? i : -1)).filter((i) => i >= 0); circles.push(opts[Math.floor(f() * opts.length)]); }
      knots.push({ word: w, clue, circles: circles.sort((a, b) => a - b), jumble: shuffleWord(w, f) });
    }
    if (knots.length === 4) {
      const circled = knots.flatMap((k) => k.circles.map((i) => k.word[i])).join('');
      return { knots, bonus: { word: B, clue: bclue, circles: [], jumble: shuffleWord(circled, f) } };
    }
  }
  throw new Error('could not build a puzzle');
}

function Row({ k, guess, solved, active, onTile, onSlot, shake, showClue, onClue, isBonus }: {
  k: Knot; guess: (number | null)[]; solved: boolean; active: boolean; onTile(i: number): void; onSlot(j: number): void; shake: boolean; showClue: boolean; onClue(): void; isBonus?: boolean;
}) {
  const used = new Set(guess.filter((x) => x !== null) as number[]);
  return (
    <div class={'lk-row' + (active ? ' active' : '') + (solved ? ' solved' : '') + (isBonus ? ' bonus' : '')}>
      <div class="lk-tiles">{k.jumble.split('').map((ch, i) => <button key={i} class="lk-tile" disabled={solved || used.has(i)} onClick={() => onTile(i)}>{ch.toUpperCase()}</button>)}</div>
      <div class={'lk-slots' + (shake ? ' shake' : '')}>
        {k.word.split('').map((ch, j) => <button key={j} class={'lk-slot' + (k.circles.includes(j) ? ' ring' : '')} disabled={solved} onClick={() => onSlot(j)}>{solved ? ch.toUpperCase() : guess[j] !== null ? k.jumble[guess[j]!].toUpperCase() : ''}</button>)}
        {!isBonus && <button class="lk-q" onClick={onClue} title="Show the clue">?</button>}
      </div>
      {(showClue || isBonus) && <p class="lk-clue">{isBonus ? 'Final word: ' : ''}{k.clue}</p>}
    </div>
  );
}

function LetterKnots({ options, seed, sfx, onEnd }: GameProps) {
  const { knots, bonus } = useMemo(() => makeKnots(options.level, rng({ seed }).f), [seed, options.level]);
  const all = [...knots, bonus];
  const [guess, setGuess] = useState<(number | null)[][]>(() => all.map((k) => Array(k.word.length).fill(null)));
  const [solved, setSolved] = useState<boolean[]>(() => all.map(() => false));
  const [clues, setClues] = useState<boolean[]>(() => all.map(() => !!options.clues));
  const [shake, setShake] = useState(-1);
  const [hints, setHints] = useState(0);
  const t0 = useRef(Date.now());
  const active = solved.slice(0, 4).every(Boolean) ? (solved[4] ? -1 : 4) : solved.findIndex((s, i) => i < 4 && !s);

  const check = (row: number, g: (number | null)[]) => {
    const k = all[row];
    if (g.some((x) => x === null)) return;
    const s = g.map((x) => k.jumble[x!]).join('');
    if (s === k.word) {
      const ns = solved.slice(); ns[row] = true; setSolved(ns);
      sfx.play(row === 4 ? 'win' : 'chime', 0.6);
      if (row === 4) {
        const score = 4 * 100 + 200 - hints * 25, time = Date.now() - t0.current;
        setTimeout(() => onEnd({ won: true, score, time, text: `Score ${score}${hints ? ` (${hints} hint${hints > 1 ? 's' : ''})` : ''}. Final word: ${bonus.word.toUpperCase()}` }), 1200);
      }
    } else { setShake(row); sfx.play('error', 0.5); setTimeout(() => setShake(-1), 400); }
  };
  const tile = (row: number, i: number) => {
    if (row !== active) return;
    const g = guess[row].slice(), j = g.indexOf(null);
    if (j < 0) return;
    g[j] = i;
    const ng = guess.slice(); ng[row] = g; setGuess(ng);
    sfx.play('tick', 0.3);
    check(row, g);
  };
  const slot = (row: number, j: number) => {
    if (row !== active) return;
    const g = guess[row].slice();
    g[j] = null;
    const ng = guess.slice(); ng[row] = g; setGuess(ng);
  };
  const hint = () => {
    if (active < 0) return;
    const k = all[active], g = guess[active].slice();
    // first slot that is empty or wrong gets the right letter
    const j = k.word.split('').findIndex((ch, x) => g[x] === null || k.jumble[g[x]!] !== ch);
    if (j < 0) return;
    for (let x = 0; x < g.length; x++) if (x !== j && g[x] !== null && k.jumble[g[x]!] !== k.word[x]) g[x] = null;
    const usedOk = new Set(g.filter((x, idx) => x !== null && idx !== j) as number[]);
    const src = k.jumble.split('').findIndex((ch, i) => ch === k.word[j] && !usedOk.has(i));
    g.forEach((x, idx) => { if (x === src && idx !== j) g[idx] = null; });
    g[j] = src;
    const ng = guess.slice(); ng[active] = g; setGuess(ng);
    setHints((h) => h + 1);
    check(active, g);
  };
  useKeys((key, e) => {
    if (e.ctrlKey || e.metaKey || active < 0) return;
    const k = all[active], g = guess[active];
    if (key === 'Backspace') { const j = g.map((x) => x !== null).lastIndexOf(true); if (j >= 0) slot(active, j); return; }
    if (/^[a-zA-Z]$/.test(key)) { const used = new Set(g.filter((x) => x !== null)); const i = k.jumble.split('').findIndex((ch, x) => ch === key.toLowerCase() && !used.has(x)); if (i >= 0) tile(active, i); }
  });

  return (
    <div class="lk">
      <div class="cg-hud"><span>Words <b>{solved.slice(0, 4).filter(Boolean).length}/4</b></span><span>Hints <b>{hints}</b></span><button class="btn" onClick={hint} disabled={active < 0}>Hint</button></div>
      <div class="lk-list">
        {knots.map((k, row) => <Row key={row} k={k} guess={guess[row]} solved={solved[row]} active={row === active} onTile={(i) => tile(row, i)} onSlot={(j) => slot(row, j)} shake={shake === row} showClue={clues[row]} onClue={() => { const c = clues.slice(); c[row] = !c[row]; setClues(c); }} />)}
        {solved.slice(0, 4).every(Boolean) && <Row k={bonus} guess={guess[4]} solved={solved[4]} active={active === 4} onTile={(i) => tile(4, i)} onSlot={(j) => slot(4, j)} shake={shake === 4} showClue onClue={() => {}} isBonus />}
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: LetterKnots,
  options: [
    { key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] },
    { key: 'clues', label: 'Show clues from the start', type: 'toggle', default: false },
  ],
  rules: `## Goal
Untangle four scrambled words, then use their **circled** letters to untangle the final word.

## How to play
Tap the scrambled letters in order (or type them) to spell the word. Tap a placed letter to take it back. **?** shows the word's meaning; **Hint** places one right letter (−25 points).

Each word scores 100 and the final word 200.`,
};
export default game;
