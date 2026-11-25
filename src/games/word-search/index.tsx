import { useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtTime } from '../../core/util';
import { THEMES as BUILTIN } from './themes';
import { packs } from '../../core/packs';

/** built-in themes plus any Word Search packs the player has imported */
const themes = (): Record<string, string[]> => ({ ...BUILTIN, ...Object.fromEntries(packs.get().filter((p) => p.kind === 'words').map((p) => [p.name, p.items as string[]])) });

const LEVEL: Record<string, { n: number; words: number; dirs: number[][] }> = {
  easy: { n: 8, words: 6, dirs: [[0, 1], [1, 0]] },
  medium: { n: 10, words: 9, dirs: [[0, 1], [1, 0], [1, 1]] },
  hard: { n: 12, words: 12, dirs: [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1]] },
  expert: { n: 15, words: 16, dirs: [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1], [-1, 1]] },
};
// English letter frequencies (per mille) for the filler letters
const FREQ = 'E127T91A82O75I70N67S63H61R60D43L40C28U28M24W24F22G20Y20P19B15V10K8J2X2Q1Z1';
const BAG = (() => { const out: string[] = []; for (const m of FREQ.matchAll(/([A-Z])(\d+)/g)) for (let k = 0; k < +m[2]; k++) out.push(m[1]); return out; })();
const COLS = ['#58a6ff', '#3fb950', '#d29922', '#db61a2', '#a371f7', '#39c5cf', '#f0883e', '#e5534b'];

interface Placed { word: string; r: number; c: number; dr: number; dc: number }
function build(n: number, words: string[], dirs: number[][], f: () => number) {
  const g: string[] = Array(n * n).fill('');
  const placed: Placed[] = [];
  for (const word of words.filter((w) => w.length <= n).sort((a, b) => b.length - a.length)) {
    for (let tries = 0; tries < 300; tries++) {
      const [dr, dc] = dirs[Math.floor(f() * dirs.length)], r = Math.floor(f() * n), c = Math.floor(f() * n);
      const er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1);
      if (er < 0 || ec < 0 || er >= n || ec >= n) continue;
      let ok = true;
      for (let k = 0; k < word.length && ok; k++) { const ch = g[(r + dr * k) * n + c + dc * k]; if (ch && ch !== word[k]) ok = false; }
      if (!ok) continue;
      for (let k = 0; k < word.length; k++) g[(r + dr * k) * n + c + dc * k] = word[k];
      placed.push({ word, r, c, dr, dc });
      break;
    }
  }
  for (let i = 0; i < n * n; i++) if (!g[i]) g[i] = BAG[Math.floor(f() * BAG.length)];
  return { g, placed };
}

function WordSearch({ options, seed, sfx, onEnd }: GameProps) {
  const L = LEVEL[options.level] || LEVEL.medium, n = L.n;
  const THEMES = themes();
  const themeName = options.theme && THEMES[options.theme] ? options.theme : Object.keys(THEMES)[Math.abs(seed) % Object.keys(THEMES).length];
  const { g, placed } = useMemo(() => {
    const f = rng({ seed }).f, pool = THEMES[themeName].filter((w) => w.length <= n).sort(() => f() - 0.5);
    return build(n, pool.slice(0, L.words), L.dirs, f);
  }, [seed, themeName, n]);
  const [found, setFound] = useState<Placed[]>([]);
  const [sel, setSel] = useState<[number, number, number, number] | null>(null);
  const t0 = useRef(Date.now());
  const svg = useRef<SVGSVGElement>(null);
  const S = 40, pad = 10, B = n * S + pad * 2;
  const cellAt = (e: PointerEvent): [number, number] => {
    const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [Math.max(0, Math.min(n - 1, Math.floor((p.y - pad) / S))), Math.max(0, Math.min(n - 1, Math.floor((p.x - pad) / S)))];
  };
  const line = (r0: number, c0: number, r1: number, c1: number): [number, number, number, number] => {
    // snap to the nearest of the eight directions
    const dr = r1 - r0, dc = c1 - c0, len = Math.max(Math.abs(dr), Math.abs(dc));
    if (!len) return [r0, c0, r0, c0];
    const ang = Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) * (Math.PI / 4), ur = Math.round(Math.sin(ang)), uc = Math.round(Math.cos(ang));
    let k = len;
    while (k > 0 && (r0 + ur * k < 0 || r0 + ur * k >= n || c0 + uc * k < 0 || c0 + uc * k >= n)) k--;
    return [r0, c0, r0 + ur * k, c0 + uc * k];
  };
  const down = (e: PointerEvent) => { if (found.length === placed.length) return; const [r, c] = cellAt(e); setSel([r, c, r, c]); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent) => { if (!sel) return; const [r, c] = cellAt(e); setSel(line(sel[0], sel[1], r, c)); };
  const up = () => {
    if (!sel) return;
    const [r0, c0, r1, c1] = sel, len = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0)) + 1, ur = Math.sign(r1 - r0), uc = Math.sign(c1 - c0);
    let s = '';
    for (let k = 0; k < len; k++) s += g[(r0 + ur * k) * n + c0 + uc * k];
    const rev = s.split('').reverse().join('');
    const hit = placed.find((p) => !found.includes(p) && (p.word === s || p.word === rev) && ((p.r === r0 && p.c === c0) || (p.r === r1 && p.c === c1)));
    setSel(null);
    if (hit) {
      const next = [...found, hit];
      setFound(next);
      sfx.play(next.length === placed.length ? 'win' : 'chime', 0.6);
      if (next.length === placed.length) { const time = Date.now() - t0.current; setTimeout(() => onEnd({ won: true, time, score: Math.round(time / 1000), lowIsBetter: true, text: `${themeName}: all ${placed.length} words in ${fmtTime(time)}` }), 900); }
    } else if (len > 1) sfx.play('tick', 0.3);
  };
  const cap = (r0: number, c0: number, r1: number, c1: number, col: string, k: string, op = 0.35) => (
    <line key={k} x1={pad + c0 * S + S / 2} y1={pad + r0 * S + S / 2} x2={pad + c1 * S + S / 2} y2={pad + r1 * S + S / 2} stroke={col} stroke-width={S * 0.78} stroke-linecap="round" opacity={op} />
  );
  return (
    <div class="ws">
      <div class="cg-hud"><span>{themeName}</span><span>Found <b>{found.length}/{placed.length}</b></span></div>
      <div class="ws-main">
        <svg ref={svg} class="cg-canvas ws-grid" viewBox={`0 0 ${B} ${B}`} onPointerDown={down as any} onPointerMove={move as any} onPointerUp={up} onPointerCancel={() => setSel(null)}>
          <rect width={B} height={B} rx="12" fill="#161b22" stroke="#30363d" stroke-width="2" />
          {found.map((p, i) => cap(p.r, p.c, p.r + p.dr * (p.word.length - 1), p.c + p.dc * (p.word.length - 1), COLS[i % COLS.length], 'f' + i))}
          {sel && cap(sel[0], sel[1], sel[2], sel[3], '#e6edf3', 'sel', 0.25)}
          {g.map((ch, i) => <text key={i} x={pad + (i % n) * S + S / 2} y={pad + Math.floor(i / n) * S + S * 0.68} text-anchor="middle" font-size={S * 0.55} font-weight="700" fill="#e6edf3" style={{ pointerEvents: 'none', userSelect: 'none' }}>{ch}</text>)}
        </svg>
        <ul class="ws-list">
          {placed.map((p) => <li key={p.word} class={found.includes(p) ? 'done' : ''}>{p.word}</li>)}
        </ul>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: WordSearch,
  options: [
    { key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy 8×8' }, { value: 'medium', label: 'Medium 10×10' }, { value: 'hard', label: 'Hard 12×12' }, { value: 'expert', label: 'Expert 15×15' }] },
    { key: 'theme', label: 'Theme', type: 'select', default: 'any', get choices() { return [{ value: 'any', label: 'Surprise me' }, ...Object.keys(themes()).map((t) => ({ value: t, label: t }))]; } },
  ],
  rules: `## Goal
Find every word in the list hidden in the grid.

## How to play
Drag across the letters of a word, in a straight line, and let go. Words run left to right and downwards on Easy, also diagonally on Medium, and in every direction — even backwards — on Hard and Expert.`,
};
export default game;
