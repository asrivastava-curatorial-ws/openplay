/** Pipe Link — turn the pipes until water from the tank reaches every house. */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { dailyOption, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { bit, leaks, make, rot, solvedOf, turnsNeeded, wet } from './engine';

const SIZE: Record<string, number> = { easy: 5, medium: 7, hard: 9, expert: 11 };
const U = 100;
const ARM: Record<number, [number, number]> = { 0: [50, 0], 1: [100, 50], 2: [50, 100], 3: [0, 50] };

/** one piece: its arms out from the middle and the water in them (turned with the piece), then the joint,
 *  house or tank in the middle (which stays upright) */
function Piece({ mask, isSrc, water, ends, part }: { mask: number; isSrc: boolean; water: boolean; ends: boolean; part: 'pipes' | 'middle' }) {
  const arms = [0, 1, 2, 3].filter((d) => mask & bit(d));
  const line = (d: number, w: number, col: string, key: string, extra: JSX.SVGAttributes<SVGPathElement> = {}) => <path key={key} d={`M50 50 L${ARM[d][0]} ${ARM[d][1]}`} stroke={col} stroke-width={w} stroke-linecap={arms.length === 1 ? 'round' : 'butt'} {...extra} />;
  if (part === 'pipes') return (
    <g>
      {arms.map((d) => line(d, 30, '#1f2328', 'o' + d))}
      {arms.map((d) => line(d, 22, '#8c959f', 'p' + d))}
      {arms.map((d) => line(d, 6, '#c9d1d9', 'h' + d, { transform: 'translate(-4 -4)', opacity: 0.7 }))}
      {arms.map((d) => line(d, 11, water ? '#3fa9f5' : '#30363d', 'w' + d, { class: 'pl-water' }))}
      {/* collars where the pipe meets the edge of the square */}
      {arms.map((d) => { const [x, y] = ARM[d], h = d % 2 === 0; return <rect key={'c' + d} x={h ? x - 17 : x - (d === 1 ? 8 : 0)} y={h ? y - (d === 2 ? 8 : 0) : y - 17} width={h ? 34 : 8} height={h ? 8 : 34} rx="2" fill="#6e7781" />; })}
    </g>
  );
  return (
    <g>
      {isSrc ? (
        // the overhead water tank
        <g>
          <circle cx="50" cy="50" r="33" fill="#1b1f24" stroke="#000" stroke-width="3" />
          {[24, 16, 8].map((r) => <circle key={r} cx="50" cy="50" r={r + 6} fill="none" stroke="#30363d" stroke-width="2.5" />)}
          <circle cx="50" cy="50" r="10" fill="#3fa9f5" /><circle cx="46" cy="46" r="3" fill="#a8dcff" />
        </g>
      ) : ends ? (
        // a house at the end of the line: dark until the water comes
        <g>
          <rect x="30" y="40" width="40" height="30" fill={water ? '#e8d5b0' : '#8b7d66'} stroke="#3d2b1a" stroke-width="2.5" />
          <path d="M25 42 L50 22 L75 42 Z" fill={water ? '#c0392b' : '#6e3a30'} stroke="#3d2b1a" stroke-width="2.5" stroke-linejoin="round" />
          <rect x="44" y="52" width="12" height="18" fill="#3d2b1a" />
          <rect x="34" y="47" width="8" height="8" fill={water ? '#ffd43b' : '#30363d'} /><rect x="58" y="47" width="8" height="8" fill={water ? '#ffd43b' : '#30363d'} />
          {water && <path d="M62 24 q4 6 0 9 q-4 -3 0 -9 Z" fill="#3fa9f5" />}
        </g>
      ) : arms.length > 1 && !(arms.length === 2 && arms[1] - arms[0] === 2) ? (
        <g>
          <circle cx="50" cy="50" r="18" fill="#1f2328" /><circle cx="50" cy="50" r="14" fill="#8c959f" />
          <circle cx="50" cy="50" r="7" fill={water ? '#3fa9f5' : '#30363d'} class="pl-water" />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={50 + Math.cos(k * 1.5708 + 0.785) * 10} cy={50 + Math.sin(k * 1.5708 + 0.785) * 10} r="1.6" fill="#c9d1d9" />)}
        </g>
      ) : null}
    </g>
  );
}

function PipeLink({ options, seed, sfx, onEnd }: GameProps) {
  const level = (options.level as string) || 'medium', n = SIZE[level] || 7, daily = !!options.daily;
  const sd = pickSeed({ seed, options }, 'pipe-link') + (daily ? n : 0);
  const puzzle = useMemo(() => make(n, sd), [n, sd]);
  const [tiles, setTiles] = useState(puzzle.tiles);
  const [turns, setTurns] = useState(puzzle.tiles.map(() => 0));
  const [locked, setLocked] = useState<Set<number>>(() => new Set());
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const hist = useRef<{ i: number; k: number }[]>([]);
  const t0 = useRef(Date.now()), [clock, setClock] = useState(0);
  const press = useRef<{ i: number; at: number; t: number | null } | null>(null);
  const best = useMemo(() => turnsNeeded(puzzle), [puzzle]);
  useEffect(() => { setTiles(puzzle.tiles); setTurns(puzzle.tiles.map(() => 0)); setLocked(new Set()); setMoves(0); setWon(false); hist.current = []; t0.current = Date.now(); }, [puzzle]);
  useEffect(() => { if (won) return; const id = setInterval(() => setClock(Date.now() - t0.current), 1000); return () => clearInterval(id); }, [won]);

  const depth = useMemo(() => wet(n, puzzle.src, tiles), [tiles]);
  const open = useMemo(() => new Set(leaks(n, tiles)), [tiles]);
  const houses = tiles.filter((m, i) => i !== puzzle.src && [1, 2, 4, 8].includes(m)).length;
  const lit = tiles.filter((m, i) => i !== puzzle.src && [1, 2, 4, 8].includes(m) && depth[i] >= 0).length;

  const turn = (i: number, k: number, record = true) => {
    if (won || locked.has(i)) return;
    const next = tiles.slice(); next[i] = rot(next[i], k);
    const tt = turns.slice(); tt[i] += k;
    setTiles(next); setTurns(tt); setMoves((m) => m + Math.abs(k));
    if (record) hist.current.push({ i, k });
    sfx.play('tick', 0.25);
    if (solvedOf(n, puzzle.src, next)) {
      setWon(true);
      const time = Date.now() - t0.current, used = moves + Math.abs(k);
      setTimeout(() => sfx.play('win', 0.6), 300);
      setTimeout(() => onEnd({ won: true, score: used, lowIsBetter: true, time, text: `Water for every house in ${used} turns (it can be done in ${best}) · ${fmtMs(time)}` }), 1800);
    }
  };
  const undo = () => { const h = hist.current.pop(); if (h && !won) { const next = tiles.slice(); next[h.i] = rot(next[h.i], -h.k); const tt = turns.slice(); tt[h.i] -= h.k; setTiles(next); setTurns(tt); setMoves((m) => Math.max(0, m - Math.abs(h.k))); sfx.play('click', 0.2); } };
  const toggleLock = (i: number) => { if (won) return; const s = new Set(locked); if (s.has(i)) s.delete(i); else s.add(i); setLocked(s); sfx.play('click', 0.3); };
  const down = (e: PointerEvent, i: number) => {
    e.preventDefault();
    if (e.button === 2 || e.shiftKey) { turn(i, -1); return; }
    const p = { i, at: Date.now(), t: null as number | null };
    p.t = setTimeout(() => { if (press.current === p) { press.current = null; toggleLock(i); } }, 450) as unknown as number;
    press.current = p;
  };
  const up = (i: number) => { const p = press.current; if (!p || p.i !== i) return; press.current = null; if (p.t) clearTimeout(p.t); turn(i, 1); };
  const hint = () => {
    // turn one wrong piece the right way round
    for (let i = 0; i < tiles.length; i++) { if (locked.has(i) || tiles[i] === puzzle.solution[i]) continue; for (let k = 1; k < 4; k++) if (rot(tiles[i], k) === puzzle.solution[i]) { turn(i, k); const s = new Set(locked); s.add(i); setLocked(s); return; } }
  };

  const B = n * U;
  return (
    <>
      <div class="cg-hud pl-hud">
        <span>{n}×{n}{daily ? ` · daily ${todayKey()}` : ''}</span>
        <span>Houses <b>{lit}</b><i>/{houses}</i></span>
        <span>Turns <b>{moves}</b><i> · fewest {best}</i></span>
        <span>{fmtMs(clock)}</span>
        <span class="pl-gap" />
        <button class="btn ghost" onClick={undo} disabled={!hist.current.length || won}>↶<span class="pl-wide"> Undo</span></button>
        <button class="btn ghost" onClick={hint} disabled={won}>Hint</button>
      </div>
      <div class="cg-center pl-stage" onContextMenu={(e) => e.preventDefault()}>
        <svg viewBox={`-16 -16 ${B + 32} ${B + 32}`} class="pl-board">
          <rect x="-16" y="-16" width={B + 32} height={B + 32} rx="16" fill="#2a221b" />
          {tiles.map((m, i) => {
            const x = (i % n) * U, y = Math.floor(i / n) * U, w = depth[i] >= 0, isSrc = i === puzzle.src, ends = [1, 2, 4, 8].includes(m);
            return (
              <g key={i} transform={`translate(${x} ${y})`} class="pl-cell" onPointerDown={(e) => down(e as unknown as PointerEvent, i)} onPointerUp={() => up(i)} onPointerLeave={() => { if (press.current?.i === i) { if (press.current.t) clearTimeout(press.current.t); press.current = null; } }}>
                <rect x="3" y="3" width={U - 6} height={U - 6} rx="10" fill={locked.has(i) ? '#3d3426' : '#4a3f35'} stroke={open.has(i) && w ? '#f85149' : '#5a4d40'} stroke-width={open.has(i) && w ? 3 : 2} />
                <g class="pl-turn" style={{ transform: `rotate(${turns[i] * 90}deg)`, transformOrigin: '50px 50px' }}>
                  <Piece mask={puzzle.tiles[i]} isSrc={isSrc} water={w} ends={ends && !isSrc} part="pipes" />
                </g>
                <Piece mask={puzzle.tiles[i]} isSrc={isSrc} water={w} ends={ends && !isSrc} part="middle" />
                {locked.has(i) && <g><circle cx="84" cy="16" r="10" fill="#d29922" /><rect x="79" y="15" width="10" height="8" rx="1.5" fill="#1f2328" /><path d="M81 15 v-3 a3 3 0 0 1 6 0 v3" fill="none" stroke="#1f2328" stroke-width="2" /></g>}
              </g>
            );
          })}
        </svg>
        {won && <div class="pl-done">Water for every house!</div>}
      </div>
      <p class="hb-small pl-help">Tap a pipe to turn it · right-click or shift-click turns it back · hold to lock a piece you're sure of</p>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: PipeLink,
  options: [levelOption('medium', { easy: 'Easy (5×5)', medium: 'Medium (7×7)', hard: 'Hard (9×9)', expert: 'Expert (11×11)' }), dailyOption],
  rules: `## Goal
Bring water from the tank in the middle to every house.

## Rules
* Tap a piece of pipe to turn it a quarter turn. Right-click (or shift-click) turns it back.
* The puzzle is solved when every pipe joins up with its neighbour — no pipe pointing at a wall or at nothing — and the water reaches every square.
* Water flows as soon as pipes join, so you can see how far it has got. A square whose wet pipe points nowhere is outlined in red.

## Tips
* Pieces at the edge can't point outwards — start there, and at the corners.
* A straight piece next to the edge must run along it.
* Hold a piece to **lock** it once you're sure; locked pieces can't be turned by accident.

**Hint** turns one piece the right way round and locks it. Every puzzle shows the fewest turns it needs.`,
};
export default game;
