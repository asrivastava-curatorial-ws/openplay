/** Gulal — spread the coloured powder from the corner until the whole courtyard is one colour. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { dailyOption, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { done, make, par, play, region } from './engine';

const SIZE: Record<string, [number, number]> = { easy: [10, 3], medium: [14, 1], hard: [18, 0], expert: [22, 0] };
const COLORS = ['#e8368f', '#f08a24', '#f5c518', '#3fb950', '#2e86de', '#8e44ad'];
const NAMES = ['pink', 'saffron', 'yellow', 'green', 'blue', 'purple'];

function Gulal({ options, seed, sfx, onEnd }: GameProps) {
  const level = (options.level as string) || 'medium', [n, spare] = SIZE[level] ?? SIZE.medium, daily = !!options.daily;
  const sd = pickSeed({ seed, options }, 'gulal') + n;
  const board = useMemo(() => make(n, 6, sd), [n, sd]);
  const limit = useMemo(() => par(board) + spare, [board]);
  const [cells, setCells] = useState(board.cells);
  const [moves, setMoves] = useState(0);
  const [wave, setWave] = useState<Int16Array>(() => new Int16Array(n * n));
  const [hist, setHist] = useState<Uint8Array[]>([]);
  useEffect(() => { setCells(board.cells); setMoves(0); setHist([]); }, [board]);
  const won = done(board, cells), lost = !won && moves >= limit;
  const held = useMemo(() => region(board, cells), [cells]);
  const throwColor = (c: number) => {
    if (won || lost || c === cells[0]) return;
    const next = play(board, c, cells), r = region(board, next), w = new Int16Array(n * n);
    r.order.forEach((p, k) => (w[p] = k));
    setWave(w); setHist([...hist, cells]); setCells(next);
    const m = moves + 1; setMoves(m);
    sfx.play('whoosh', 0.25);
    if (done(board, next)) { setTimeout(() => sfx.play('win', 0.6), 300); setTimeout(() => onEnd({ won: true, score: m, lowIsBetter: true, text: `The whole courtyard in ${m} throws (you had ${limit}).` }), 1600); }
    else if (m >= limit) { setTimeout(() => sfx.play('lose', 0.5), 300); setTimeout(() => onEnd({ won: false, score: r.size, text: `Out of throws — ${Math.round((r.size / (n * n)) * 100)}% of the courtyard was ${NAMES[c]}.` }), 1600); }
  };
  const undo = () => { if (!hist.length || won || lost) return; setCells(hist[hist.length - 1]); setHist(hist.slice(0, -1)); setMoves((m) => m - 1); };
  useEffect(() => {
    const kd = (e: KeyboardEvent) => { const k = +e.key; if (k >= 1 && k <= 6) throwColor(k - 1); else if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') undo(); };
    addEventListener('keydown', kd); return () => removeEventListener('keydown', kd);
  });
  const U = 10, B = n * U, step = Math.max(1, Math.floor(held.size / 40));
  return (
    <>
      <div class="cg-hud gu-hud">
        <span>{n}×{n}{daily ? ` · daily ${todayKey()}` : ''}</span>
        <span>Throws <b class={limit - moves <= 3 && !won ? 'gu-low' : ''}>{moves}</b><i>/{limit}</i></span>
        <span>Held <b>{Math.round((held.size / (n * n)) * 100)}%</b></span>
        <span class="gu-gap" />
        <button class="btn ghost" onClick={undo} disabled={!hist.length || won || lost}>↶ Undo</button>
      </div>
      <div class="cg-center gu-stage">
        <svg viewBox={`-6 -6 ${B + 12} ${B + 12}`} class="gu-board">
          <rect x="-6" y="-6" width={B + 12} height={B + 12} rx="6" fill="#c9b99a" />
          {[...cells].map((c, i) => {
            const x = (i % n) * U, y = Math.floor(i / n) * U;
            return <rect key={i} x={x} y={y} width={U + 0.4} height={U + 0.4} fill={COLORS[c]} class="gu-cell" style={{ transitionDelay: `${held.own[i] ? Math.min(600, Math.floor(wave[i] / step) * 12) : 0}ms` }} onClick={() => throwColor(c)} />;
          })}
          <circle cx="0" cy="0" r="3" fill="#fff" opacity=".85" />
        </svg>
        {(won || lost) && <div class={'gu-done' + (won ? '' : ' lost')}>{won ? 'Happy Holi!' : 'Out of throws'}</div>}
      </div>
      <div class="pad gu-pad">
        {COLORS.map((col, c) => (
          <button key={c} class={'gu-bowl' + (c === cells[0] ? ' cur' : '')} onClick={() => throwColor(c)} disabled={won || lost || c === cells[0]} aria-label={NAMES[c]} title={`${NAMES[c]} (${c + 1})`}>
            <svg viewBox="0 0 60 44"><ellipse cx="30" cy="34" rx="27" ry="8" fill="#b8a07a" /><ellipse cx="30" cy="31" rx="25" ry="7" fill="#d9c49a" /><path d={`M10 31 Q30 ${c === cells[0] ? 20 : 2} 50 31 Z`} fill={col} /><ellipse cx="30" cy="31" rx="20" ry="4.5" fill={col} /></svg>
          </button>
        ))}
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Gulal,
  options: [levelOption('medium', { easy: 'Easy (10×10)', medium: 'Medium (14×14)', hard: 'Hard (18×18)', expert: 'Expert (22×22)' }), dailyOption],
  rules: `## Goal
Turn the whole courtyard one colour before you run out of throws.

## Playing
* You hold the patch in the **top-left corner** — every square joined to it in the same colour.
* Pick a bowl of gulal (or tap a square of that colour). Your whole patch turns that colour, and takes in every square of it that touches the patch.
* Your patch only grows. Choose the colour that adds most — and think a throw ahead.

The throws you have are set by a careful solver: on Easy you get a few to spare, on Hard and Expert none at all. Keys 1–6 throw the colours; U undoes.`,
};
export default game;
