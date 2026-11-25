import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { useKeys } from '../../kits/arcade';
import { answers, clueBank, validWords, type Clue } from '../../kits/words';
import { dailySeed, todayKey } from '../../kits/puzzle';

let BANK: Clue[] = [], VALID = new Set<string>();
export const ready = Promise.all([clueBank(), validWords()]).then(([b, v]) => { BANK = b; VALID = v; });

type Mark = 'hit' | 'near' | 'miss';
/** Wordle-style marking with repeated letters handled properly */
export function mark(guess: string, word: string): Mark[] {
  const out: Mark[] = Array(guess.length).fill('miss'), left: Record<string, number> = {};
  for (let i = 0; i < word.length; i++) if (guess[i] === word[i]) out[i] = 'hit'; else left[word[i]] = (left[word[i]] || 0) + 1;
  for (let i = 0; i < guess.length; i++) if (out[i] !== 'hit' && left[guess[i]] > 0) { out[i] = 'near'; left[guess[i]]--; }
  return out;
}
const ROWS = 6;
const KEYS = ['qwertyuiop', 'asdfghjkl', '⏎zxcvbnm⌫'];

function WordGuess({ options, seed, sfx, onEnd }: GameProps) {
  const len = +options.length || 5, daily = !!options.daily, hard = !!options.hard;
  const pool = useMemo(() => answers(BANK, len, 2), [len]);
  const [word, clue] = useMemo(() => { const f = rng({ seed: daily ? dailySeed('word-guess-' + len) : seed }).f; const e = pool[Math.floor(f() * pool.length)]; return [e[0], e[2]]; }, [pool, seed, daily]);
  const [rows, setRows] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(false);
  const [done, setDone] = useState<'' | 'won' | 'lost'>('');
  const t0 = useRef(Date.now());
  const say = (m: string) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 1800); };

  const known = useMemo(() => {
    const k: Record<string, Mark> = {}, rank = { miss: 1, near: 2, hit: 3 };
    for (const r of rows) mark(r, word).forEach((m, i) => { const ch = r[i]; if (!k[ch] || rank[m] > rank[k[ch]]) k[ch] = m; });
    return k;
  }, [rows, word]);

  const submit = () => {
    if (done) return;
    if (cur.length < len) { say('Not enough letters'); setShake(true); setTimeout(() => setShake(false), 400); return; }
    if (!VALID.has(cur) && !pool.some((e) => e[0] === cur)) { say('Not in the word list'); setShake(true); setTimeout(() => setShake(false), 400); sfx.play('error', 0.5); return; }
    if (hard && rows.length) {
      // every revealed hint must be used
      const last = rows[rows.length - 1], m = mark(last, word);
      for (let i = 0; i < len; i++) if (m[i] === 'hit' && cur[i] !== last[i]) { say(`Letter ${i + 1} must be ${last[i].toUpperCase()}`); return; }
      for (let i = 0; i < len; i++) if (m[i] === 'near' && !cur.includes(last[i])) { say(`Use ${last[i].toUpperCase()}`); return; }
    }
    const next = [...rows, cur];
    setRows(next); setCur('');
    sfx.play('flip', 0.6);
    const won = cur === word;
    if (won || next.length === ROWS) {
      setDone(won ? 'won' : 'lost');
      setTimeout(() => sfx.play(won ? 'win' : 'lose'), 900);
      setTimeout(() => onEnd({ won, score: won ? next.length : undefined, lowIsBetter: true, time: Date.now() - t0.current, text: `${won ? `Got it in ${next.length}!` : 'Out of guesses.'} The word was ${word.toUpperCase()} — ${clue}` }), 2600);
    }
  };
  const key = (k: string) => {
    if (done) return;
    if (k === 'Enter' || k === '⏎') submit();
    else if (k === 'Backspace' || k === '⌫') setCur((c) => c.slice(0, -1));
    else if (/^[a-zA-Z]$/.test(k) && cur.length < len) { setCur((c) => (c.length < len ? c + k.toLowerCase() : c)); sfx.play('tick', 0.3); }
  };
  useKeys((k, e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; key(k); });

  const share = () => {
    const grid = rows.map((r) => mark(r, word).map((m) => (m === 'hit' ? '🟩' : m === 'near' ? '🟨' : '⬛')).join('')).join('\n');
    navigator.clipboard?.writeText(`OpenPlay Word Guess${daily ? ' ' + todayKey() : ''} ${done === 'won' ? rows.length : 'X'}/${ROWS}\n${grid}`).then(() => say('Copied'), () => say('Could not copy'));
  };
  useEffect(() => { t0.current = Date.now(); }, [word]);

  return (
    <div class="wg">
      <div class="cg-hud"><span>{daily ? `Daily · ${todayKey()}` : `${len} letters`}</span>{hard && <span>Hard mode</span>}{done && <button class="btn" onClick={share}>Copy result</button>}</div>
      <div class="wg-msg">{msg || (done ? (done === 'won' ? 'Well done!' : word.toUpperCase()) : '')}</div>
      <div class="wg-grid" style={{ '--n': len } as any}>
        {Array.from({ length: ROWS }, (_, r) => {
          const g = r < rows.length ? rows[r] : r === rows.length ? cur : '', m = r < rows.length ? mark(g, word) : null;
          return (
            <div key={r} class={'wg-row' + (shake && r === rows.length ? ' shake' : '')}>
              {Array.from({ length: len }, (_, i) => <div key={i} class={'wg-cell' + (m ? ' ' + m[i] + ' flip' : g[i] ? ' typed' : '')} style={{ animationDelay: `${i * 0.12}s` }}>{(g[i] || '').toUpperCase()}</div>)}
            </div>
          );
        })}
      </div>
      <div class="wg-kb">
        {KEYS.map((row, r) => (
          <div key={r} class="wg-kr">
            {row.split('').map((k) => <button key={k} class={'wg-k ' + (known[k] || '') + (k === '⏎' || k === '⌫' ? ' wide' : '')} onPointerDown={(e) => { e.preventDefault(); key(k); }}>{k === '⏎' ? 'Enter' : k === '⌫' ? '⌫' : k.toUpperCase()}</button>)}
          </div>
        ))}
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: WordGuess,
  options: [
    { key: 'length', label: 'Letters', type: 'select', default: 5, choices: [4, 5, 6, 7].map((v) => ({ value: v, label: String(v) })) },
    { key: 'daily', label: "Today's daily word", type: 'toggle', default: false },
    { key: 'hard', label: 'Hard mode (use every hint)', type: 'toggle', default: false },
  ],
  rules: `## Goal
Find the hidden word in six guesses.

## How to play
Type a word and press **Enter**. After each guess the tiles show:
- **green** — right letter in the right place
- **yellow** — the letter is in the word, somewhere else
- **grey** — the letter is not in the word (or not again)

In **hard mode** every green and yellow hint must be used in the next guess. The daily word is the same for everyone each day. When the game ends you see the word's meaning.`,
};
export default game;
