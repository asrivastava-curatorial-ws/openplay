/** Word Grid — find as many words as you can in the grid of letter dice before the sand runs out. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { commonWords, validWords } from '../../kits/words';
import { adjacent, roll, score, solveGrid, trace, wordOf, type Grid } from './engine';

const SHARE = [0.12, 0.25, 0.45];
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function WordGrid({ options, seed, sfx, players, humans, level, onEnd }: GameProps) {
  const n = options.size === 5 ? 5 : 4, min = n === 5 ? 4 : 3, secs = +(options.time ?? 180);
  const vsBot = (players ?? 1) > 1 && !humans[1];
  const [words, setWords] = useState<{ valid: Set<string>; common: Set<string> } | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [all, setAll] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [path, setPath] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [flash, setFlash] = useState<{ t: string; ok: boolean; at: number } | null>(null);
  const [left, setLeft] = useState(secs * 1000);
  const [over, setOver] = useState(false);
  const [show, setShow] = useState<number[] | null>(null);
  const t0 = useRef(0), drag = useRef(false), boxRef = useRef<HTMLDivElement>(null), overRef = useRef(false);

  useEffect(() => {
    let gone = false;
    Promise.all([validWords(), commonWords()]).then(([valid, common]) => {
      if (gone) return;
      // roll until the grid has a fair number of words in it
      let s = seed, g = roll(n, s), sol = solveGrid(g, n, valid, min);
      for (let k = 0; k < 30 && sol.length < (n === 5 ? 90 : 45); k++) { s += 7919; g = roll(n, s); sol = solveGrid(g, n, valid, min); }
      setWords({ valid, common: new Set(common) }); setGrid(g); setAll(sol); t0.current = Date.now();
    });
    return () => { gone = true; };
  }, []);
  useEffect(() => {
    if (!grid || over || !secs) return;
    const id = setInterval(() => { const l = secs * 1000 - (Date.now() - t0.current); setLeft(l); if (l <= 0) finish(); }, 250);
    return () => clearInterval(id);
  }, [grid, over]);

  // the computer's words: a share of what's there, the short common ones more often
  const bot = useMemo(() => {
    if (!vsBot || !words) return [] as string[];
    let s = seed + 3;
    const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    return all.filter((w) => words.common.has(w) && r() < SHARE[(level ?? 2) - 1] * (w.length <= 4 ? 1.4 : w.length <= 6 ? 0.9 : 0.5));
  }, [all, words]);

  const foundRef = useRef(found); foundRef.current = found;
  const botRef = useRef(bot); botRef.current = bot;
  const allRef = useRef(all); allRef.current = all;
  const submit = (w: string) => {
    const word = w.toLowerCase();
    if (over || !words || !grid) return;
    if (word.length < min) { setFlash({ t: `${min}+ letters`, ok: false, at: Date.now() }); return; }
    if (found.includes(word)) { setFlash({ t: 'already found', ok: false, at: Date.now() }); sfx.play('error', 0.2); return; }
    if (!trace(grid, n, word)) { setFlash({ t: 'not in the grid', ok: false, at: Date.now() }); sfx.play('error', 0.2); return; }
    if (!words.valid.has(word)) { setFlash({ t: `${word.toUpperCase()}? not a word`, ok: false, at: Date.now() }); sfx.play('error', 0.2); return; }
    setFound([word, ...found]); setFlash({ t: `${word.toUpperCase()} +${score(word)}`, ok: true, at: Date.now() });
    sfx.play(word.length >= 6 ? 'chime' : 'pop', 0.4);
  };
  const finish = () => {
    if (overRef.current) return;
    overRef.current = true; setOver(true);
    sfx.play('whistle', 0.5);
    const found = foundRef.current, bot = botRef.current, all = allRef.current;
    const mine = found.filter((w) => !bot.includes(w)), theirs = bot.filter((w) => !found.includes(w));
    const me = mine.reduce((a, w) => a + score(w), 0), them = theirs.reduce((a, w) => a + score(w), 0);
    setTimeout(() => {
      if (!vsBot) onEnd({ won: found.length > 0, score: found.reduce((a, w) => a + score(w), 0), text: `${found.length} words for ${found.reduce((a, w) => a + score(w), 0)} points — the grid held ${all.length}.` });
      else onEnd({ won: me > them, draw: me === them, score: me, text: `You ${me > them ? 'win' : me < them ? 'lose' : 'tie'}, ${me} to ${them} (words you both found don't count).` });
    }, 4000);
  };

  // dragging across the dice
  const at = (e: PointerEvent) => {
    const el = boxRef.current; if (!el) return -1;
    const r = el.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * n, y = ((e.clientY - r.top) / r.height) * n;
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= n || cy >= n) return -1;
    // only near the middle of a die, so diagonals are easy
    return Math.hypot(x - cx - 0.5, y - cy - 0.5) < 0.4 ? cy * n + cx : -1;
  };
  const down = (e: PointerEvent) => { if (over || !grid) return; const i = at(e); if (i < 0) return; drag.current = true; setTyped(''); setPath([i]); sfx.play('tick', 0.15); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const i = at(e); if (i < 0) return;
    setPath((p) => {
      if (p[p.length - 1] === i) return p;
      if (p.length > 1 && p[p.length - 2] === i) return p.slice(0, -1);
      if (p.includes(i) || !adjacent(n, p[p.length - 1], i)) return p;
      sfx.play('tick', 0.12);
      return [...p, i];
    });
  };
  const up = () => { if (!drag.current) return; drag.current = false; if (grid && path.length) submit(wordOf(grid, path)); setPath([]); };
  // typing
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (over || !grid) return;
      if (/^[a-zA-Z]$/.test(e.key)) { const t = (typed + e.key).toLowerCase(); setTyped(t); setPath(trace(grid, n, t) ?? []); }
      else if (e.key === 'Backspace') { const t = typed.slice(0, -1); setTyped(t); setPath(t ? trace(grid, n, t) ?? [] : []); }
      else if (e.key === 'Enter' && typed) { submit(typed); setTyped(''); setPath([]); }
      else if (e.key === 'Escape') { setTyped(''); setPath([]); }
    };
    addEventListener('keydown', kd); return () => removeEventListener('keydown', kd);
  }, [typed, grid, over, found, words]);

  if (!grid || !words) return <div class="cg-center"><p class="muted">Shaking the dice…</p></div>;
  const pts = found.reduce((a, w) => a + score(w), 0), cur = typed ? typed.toUpperCase() : wordOf(grid, path).toUpperCase();
  const hl = new Set(show ?? path), seq = show ?? path;
  const common = all.filter((w) => words.common.has(w));
  return (
    <>
      <div class="cg-hud wg-hud">
        <span class={'wg-time' + (secs && left < 20000 && !over ? ' low' : '')}>{secs ? clock(left) : '∞'}</span>
        <span>Words <b>{found.length}</b></span>
        <span>Score <b>{pts}</b></span>
        {vsBot && <span class="muted">vs the computer</span>}
        <span class="wg-gap" />
        {!over && <button class="btn ghost" onClick={finish}>{secs ? 'Stop' : 'Finish'}</button>}
      </div>
      <div class="cg-center wg-stage">
        <div class="wg-left">
          <div class={'wg-word' + (flash && Date.now() - flash.at < 1200 && !cur ? (flash.ok ? ' ok' : ' bad') : '')}>{cur || (flash && Date.now() - flash.at < 1200 ? flash.t : ' ')}</div>
          <div class="wg-board" ref={boxRef} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} onPointerDown={(e) => down(e as unknown as PointerEvent)} onPointerMove={(e) => move(e as unknown as PointerEvent)} onPointerUp={up} onPointerCancel={up}>
            {grid.map((f, i) => (
              <div key={i} class={'wg-die' + (hl.has(i) ? ' on' : '') + (seq[0] === i ? ' first' : '')}>
                <span style={{ transform: `rotate(${((i * 37) % 7) - 3}deg)` }}>{f === 'qu' ? 'Qu' : f.toUpperCase()}</span>
              </div>
            ))}
            <svg class="wg-path" viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none">
              {seq.length > 1 && <polyline points={seq.map((i) => `${(i % n) + 0.5},${Math.floor(i / n) + 0.5}`).join(' ')} fill="none" stroke="rgba(63,169,245,.65)" stroke-width="0.16" stroke-linecap="round" stroke-linejoin="round" />}
            </svg>
          </div>
          <p class="hb-small">Drag across touching letters, or type a word and press Enter · {min}+ letters · each die once</p>
        </div>
        <div class="wg-list">
          {!over ? (
            <>
              <h4>Your words</h4>
              <div class="wg-words">{found.map((w) => <span key={w}>{w}<i>{score(w)}</i></span>)}</div>
            </>
          ) : (
            <>
              <h4>You found {found.length} of {all.length}{vsBot ? ` · the computer found ${bot.length}` : ''}</h4>
              <div class="wg-words">{found.map((w) => <span key={w} class={vsBot && bot.includes(w) ? 'both' : 'mine'} onMouseEnter={() => setShow(trace(grid, n, w))} onMouseLeave={() => setShow(null)} onClick={() => setShow(trace(grid, n, w))}>{w}<i>{score(w)}</i></span>)}</div>
              {vsBot && <><h4>The computer's words</h4><div class="wg-words">{bot.map((w) => <span key={w} class={found.includes(w) ? 'both' : 'bot'} onClick={() => setShow(trace(grid, n, w))}>{w}<i>{score(w)}</i></span>)}</div></>}
              <h4>Words you missed</h4>
              <div class="wg-words">{common.filter((w) => !found.includes(w)).slice(0, 80).map((w) => <span key={w} class="miss" onMouseEnter={() => setShow(trace(grid, n, w))} onMouseLeave={() => setShow(null)} onClick={() => setShow(trace(grid, n, w))}>{w}<i>{score(w)}</i></span>)}</div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: WordGrid,
  localPlayers: true,
  options: [
    { key: 'size', label: 'Grid', type: 'select', default: 4, choices: [{ value: 4, label: '4×4 · words of 3+' }, { value: 5, label: '5×5 · words of 4+' }] },
    { key: 'time', label: 'Time', type: 'select', default: 180, choices: [{ value: 120, label: '2 minutes' }, { value: 180, label: '3 minutes' }, { value: 300, label: '5 minutes' }, { value: 0, label: 'No clock' }] },
  ],
  rules: `## Goal
Find as many words as you can in the grid of letter dice before the time runs out.

## Making words
* Join letters that touch — across, up and down, or diagonally.
* Each die can be used once in a word.
* Words must have at least 3 letters on the 4×4 grid, 4 on the 5×5. Plurals and other forms count. **Qu** is one die.

## Scoring
| Letters | 3–4 | 5 | 6 | 7 | 8+ |
|---|---|---|---|---|---|
| Points | 1 | 2 | 3 | 5 | 11 |

## Against the computer
Words you both find don't score for either of you. The computer finds more at each level.

When the time is up you'll see every word you missed — tap one to see where it was.`,
};
export default game;
