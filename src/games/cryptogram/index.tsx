import { useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtTime } from '../../core/util';
import { useKeys } from '../../kits/arcade';
import { QUOTES } from './quotes';
import { hasPacks, itemsOf } from '../../core/packs';

const LEVEL: Record<string, { reveal: number; max: number }> = { easy: { reveal: 4, max: 70 }, medium: { reveal: 2, max: 100 }, hard: { reveal: 1, max: 200 }, expert: { reveal: 0, max: 200 } };
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function Cryptogram({ options, seed, sfx, onEnd }: GameProps) {
  const L = LEVEL[options.level] || LEVEL.medium;
  const { text, source, key, start } = useMemo(() => {
    const mine = itemsOf<[string, string]>('quotes'), all = options.quotes === 'mine' && mine.length ? mine : options.quotes === 'builtin' ? QUOTES : [...QUOTES, ...mine];
    const f = rng({ seed }).f, fits = all.filter(([q]) => q.length <= L.max && q.replace(/[^a-z]/gi, '').length >= 12), pool = fits.length ? fits : all;
    const [q, src] = pool[Math.floor(f() * pool.length)];
    // a derangement: no letter stands for itself
    let perm: string[];
    do { perm = AZ.split('').sort(() => f() - 0.5); } while (perm.some((ch, i) => ch === AZ[i]));
    const key: Record<string, string> = {}; // plain → cipher
    AZ.split('').forEach((ch, i) => (key[ch] = perm[i]));
    const letters = [...new Set(q.toUpperCase().replace(/[^A-Z]/g, ''))].sort(() => f() - 0.5);
    const start: Record<string, string> = {}; // cipher → guess
    for (const ch of letters.slice(0, L.reveal)) start[key[ch]] = ch;
    return { text: q.toUpperCase(), source: src, key, start };
  }, [seed, options.quotes, options.level]);
  const plainOf = useMemo(() => { const m: Record<string, string> = {}; for (const [p, c] of Object.entries(key)) m[c] = p; return m; }, [key]);
  const [guess, setGuess] = useState<Record<string, string>>(start);
  const [sel, setSel] = useState<string>('');
  const [hints, setHints] = useState(0);
  const t0 = useRef(Date.now());
  const ciphers = useMemo(() => [...new Set(text.replace(/[^A-Z]/g, '').split('').map((ch) => key[ch]))], [text]);
  const solved = ciphers.every((c) => guess[c] === plainOf[c]);
  const fixed = (c: string) => start[c] !== undefined;

  const finish = (g: Record<string, string>, h: number) => {
    if (!ciphers.every((c) => g[c] === plainOf[c])) return;
    sfx.play('win');
    const time = Date.now() - t0.current;
    setTimeout(() => onEnd({ won: true, time, score: h, lowIsBetter: true, text: `Solved in ${fmtTime(time)}${h ? ` with ${h} hint${h > 1 ? 's' : ''}` : ''}. — ${source}` }), 1400);
  };
  const order = text.split('').filter((ch) => /[A-Z]/.test(ch)).map((ch) => key[ch]);
  const nextOpen = (from: string, g: Record<string, string>) => {
    const i = order.indexOf(from);
    for (let k = 1; k <= order.length; k++) { const c = order[(i + k) % order.length]; if (!g[c]) return c; }
    return from;
  };
  const assign = (letter: string) => {
    if (!sel || solved || fixed(sel)) return;
    const g = { ...guess };
    for (const c of Object.keys(g)) if (g[c] === letter && !fixed(c)) delete g[c];
    if (letter) g[sel] = letter; else delete g[sel];
    setGuess(g);
    sfx.play('tick', 0.3);
    if (letter) setSel(nextOpen(sel, g));
    finish(g, hints);
  };
  const hint = () => {
    if (solved) return;
    const c = sel && guess[sel] !== plainOf[sel] ? sel : ciphers.find((x) => guess[x] !== plainOf[x])!;
    const g = { ...guess };
    for (const k of Object.keys(g)) if (g[k] === plainOf[c]) delete g[k];
    g[c] = plainOf[c];
    setGuess(g); setHints(hints + 1); setSel(nextOpen(c, g));
    finish(g, hints + 1);
  };
  useKeys((k, e) => {
    if (e.ctrlKey || e.metaKey) return;
    if (/^[a-zA-Z]$/.test(k)) assign(k.toUpperCase());
    else if (k === 'Backspace' || k === 'Delete') assign('');
    else if (k === 'ArrowRight' || k === 'ArrowLeft') { const i = order.indexOf(sel); setSel(order[(i + (k === 'ArrowRight' ? 1 : order.length - 1)) % order.length]); }
  });
  const used = new Set(Object.values(guess));
  return (
    <div class="cr">
      <div class="cg-hud"><span>Hints <b>{hints}</b></span><button class="btn" onClick={hint} disabled={solved}>Hint</button></div>
      <div class="cr-text">
        {text.split(' ').map((w, wi) => (
          <span key={wi} class="cr-word">
            {w.split('').map((ch, i) => {
              if (!/[A-Z]/.test(ch)) return <span key={i} class="cr-p">{ch}</span>;
              const c = key[ch], g = guess[c];
              return (
                <button key={i} class={'cr-cell' + (sel === c ? ' sel' : '') + (fixed(c) ? ' fixed' : '') + (solved ? ' ok' : '')} onClick={() => setSel(c)}>
                  <b>{g || ''}</b><small>{c}</small>
                </button>
              );
            })}
          </span>
        ))}
      </div>
      {solved && <p class="cr-src">— {source}</p>}
      <div class="hm-kb">
        {AZ.split('').map((ch) => <button key={ch} class={'wg-k' + (used.has(ch) ? ' miss' : '')} disabled={solved} onPointerDown={(e) => { e.preventDefault(); assign(ch); }}>{ch}</button>)}
        <button class="wg-k wide" disabled={solved} onPointerDown={(e) => { e.preventDefault(); assign(''); }}>⌫</button>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Cryptogram,
  options: [{ key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] }, { key: 'quotes', label: 'Quotations', type: 'select', default: 'both', choices: [{ value: 'both', label: 'Built-in and mine' }, { value: 'builtin', label: 'Built-in only' }, { value: 'mine', label: 'My packs only' }], when: () => hasPacks('quotes') }],
  rules: `## Goal
Decode a famous quotation. Every letter has been swapped for another letter — the same one each time it appears — and no letter stands for itself.

## How to play
Tap a square (its code letter is shown small underneath), then type or tap the letter you think it stands for: it fills every square with that code letter. A letter can only stand in for one code letter.

## Tips
Look for one-letter words (A, I), common short words (THE, AND, OF, TO) and apostrophes ('S, 'T). Easy starts with four letters solved, Medium with two, Hard with one.

The quotations come from writers of long ago, old translations, scripture and proverbs.`,
};
export default game;
