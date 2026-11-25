/** Dot Link — join the matching dots with lines that fill every square. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { dailyOption, fmtMs, levelOption, pickSeed, todayKey } from '../../kits/puzzle';
import { check, make, near } from './engine';

const SIZE: Record<string, number> = { easy: 5, medium: 7, hard: 9, expert: 11 };
const COL = ['#e5534b', '#3fb950', '#4c8dff', '#f5c518', '#f0883e', '#39c5cf', '#db61a2', '#a371f7', '#b07a4f', '#e6edf3', '#8b949e', '#7ee787', '#ffa198', '#1f6feb', '#d29922', '#bc8cff'];
const U = 100;

function DotLink({ options, seed, sfx, onEnd }: GameProps) {
  const level = (options.level as string) || 'medium', n = SIZE[level] || 7, daily = !!options.daily;
  const sd = pickSeed({ seed, options }, 'dot-link') + n;
  const p = useMemo(() => make(n, sd), [n, sd]);
  const dotAt = useMemo(() => { const m = new Map<number, number>(); for (const d of p.dots) { m.set(d.a, d.c); m.set(d.b, d.c); } return m; }, [p]);
  const [lines, setLines] = useState<Map<number, number[]>>(() => new Map());
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const hist = useRef<Map<number, number[]>[]>([]);
  const act = useRef<{ c: number; before: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const t0 = useRef(Date.now()), [clock, setClock] = useState(0);
  useEffect(() => { setLines(new Map()); setMoves(0); setWon(false); hist.current = []; t0.current = Date.now(); }, [p]);
  useEffect(() => { if (won) return; const id = setInterval(() => setClock(Date.now() - t0.current), 1000); return () => clearInterval(id); }, [won]);
  const st = check(p, lines);
  const other = (c: number, cell: number) => { const d = p.dots[c]; return cell === d.a ? d.b : d.a; };
  const complete = (c: number, l: number[]) => l.length > 1 && dotAt.get(l[0]) === c && l[l.length - 1] === other(c, l[0]);

  const cellOf = (e: PointerEvent) => { const m = svg.current!.getScreenCTM()!.inverse(), q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m), x = Math.floor(q.x / U), y = Math.floor(q.y / U); return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x; };
  const down = (e: PointerEvent) => {
    if (won) return;
    const cell = cellOf(e); if (cell < 0) return;
    try { svg.current!.setPointerCapture(e.pointerId); } catch { /* not every pointer can be captured */ }
    const next = new Map(lines), dc = dotAt.get(cell);
    let c = -1;
    if (dc !== undefined) { c = dc; next.set(c, [cell]); }
    else for (const [k, l] of lines) { const i = l.indexOf(cell); if (i >= 0) { c = k; next.set(k, l.slice(0, i + 1)); break; } }
    if (c < 0) return;
    act.current = { c, before: JSON.stringify([...lines]) };
    hist.current.push(lines);
    setLines(next); sfx.play('tick', 0.2);
  };
  const move = (e: PointerEvent) => {
    const a = act.current; if (!a || won) return;
    const cell = cellOf(e); if (cell < 0) return;
    setLines((cur) => {
      const l = cur.get(a.c); if (!l) return cur;
      const last = l[l.length - 1];
      if (cell === last || !near(n, last, cell)) return cur;
      const next = new Map(cur);
      if (l.length >= 2 && l[l.length - 2] === cell) { next.set(a.c, l.slice(0, -1)); return next; }
      const i = l.indexOf(cell);
      if (i >= 0) { next.set(a.c, l.slice(0, i + 1)); return next; }
      if (complete(a.c, l)) return cur;
      const dc = dotAt.get(cell);
      if (dc !== undefined && dc !== a.c) return cur;
      // running over another line cuts it there
      for (const [k, ol] of cur) { if (k === a.c) continue; const j = ol.indexOf(cell); if (j >= 0) next.set(k, ol.slice(0, j)); }
      next.set(a.c, [...l, cell]);
      return next;
    });
  };
  const up = () => {
    const a = act.current; if (!a) return;
    act.current = null;
    if (JSON.stringify([...lines]) === a.before) { hist.current.pop(); return; }
    const m = moves + 1; setMoves(m);
    const l = lines.get(a.c);
    if (l && complete(a.c, l)) sfx.play('pop', 0.4);
    const s = check(p, lines);
    if (s.solved) {
      setWon(true);
      const time = Date.now() - t0.current;
      setTimeout(() => sfx.play('win', 0.6), 200);
      setTimeout(() => onEnd({ won: true, score: m, lowIsBetter: true, time, text: `Every pair joined and every square filled in ${m} moves (the fewest is ${p.dots.length}) · ${fmtMs(time)}` }), 1500);
    }
  };
  const undo = () => { const h = hist.current.pop(); if (h && !won) { setLines(h); sfx.play('click', 0.2); } };
  const restart = () => { if (won) return; hist.current.push(lines); setLines(new Map()); };
  const hint = () => {
    if (won) return;
    // lay down one line of the answer that isn't already right
    const k = p.answer.findIndex((l, c) => { const mine = lines.get(c); return !mine || mine.join() !== l.join() && mine.join() !== [...l].reverse().join(); });
    if (k < 0) return;
    hist.current.push(lines);
    const next = new Map(lines), path = p.answer[k];
    for (const [c, ol] of lines) { if (c === k) continue; const j = ol.findIndex((x) => path.includes(x)); if (j >= 0) next.set(c, ol.slice(0, j)); }
    next.set(k, path);
    setLines(next); setMoves((m) => m + 1);
    if (check(p, next).solved) { setWon(true); setTimeout(() => sfx.play('win', 0.6), 200); }
  };

  const B = n * U;
  const fillOf = new Map<number, number>();
  for (const [c, l] of lines) for (const cell of l) fillOf.set(cell, c);
  return (
    <>
      <div class="cg-hud dl-hud">
        <span>{n}×{n}{daily ? ` · daily ${todayKey()}` : ''}</span>
        <span>Joined <b>{st.joined}</b><i>/{p.dots.length}</i></span>
        <span>Filled <b>{Math.round((st.filled / (n * n)) * 100)}%</b></span>
        <span>Moves <b>{moves}</b></span>
        <span>{fmtMs(clock)}</span>
        <span class="dl-gap" />
        <button class="btn ghost" onClick={undo} disabled={!hist.current.length || won}>↶<span class="dl-wide"> Undo</span></button>
        <button class="btn ghost" onClick={restart} disabled={won}>⟲</button>
        <button class="btn ghost" onClick={hint} disabled={won}>Hint</button>
      </div>
      <div class="cg-center dl-stage">
        <svg ref={svg} viewBox={`-10 -10 ${B + 20} ${B + 20}`} class="dl-board" onPointerDown={(e) => down(e as unknown as PointerEvent)} onPointerMove={(e) => move(e as unknown as PointerEvent)} onPointerUp={up} onPointerCancel={up}>
          <rect x="-10" y="-10" width={B + 20} height={B + 20} rx="12" fill="#0d1117" stroke="#30363d" stroke-width="2" />
          {[...Array(n * n).keys()].map((i) => <rect key={i} x={(i % n) * U + 2} y={Math.floor(i / n) * U + 2} width={U - 4} height={U - 4} rx="8" fill={fillOf.has(i) ? COL[fillOf.get(i)!] : '#161b22'} fill-opacity={fillOf.has(i) ? 0.2 : 1} />)}
          {[...lines].map(([c, l]) => l.length > 1 && <polyline key={c} points={l.map((cell) => `${(cell % n) * U + U / 2},${Math.floor(cell / n) * U + U / 2}`).join(' ')} fill="none" stroke={COL[c]} stroke-width="30" stroke-linecap="round" stroke-linejoin="round" />)}
          {p.dots.map((d) => [d.a, d.b].map((cell) => (
            <g key={`${d.c}-${cell}`}>
              <circle cx={(cell % n) * U + U / 2} cy={Math.floor(cell / n) * U + U / 2} r="34" fill={COL[d.c]} stroke={lines.get(d.c) && complete(d.c, lines.get(d.c)!) ? '#ffffff' : 'rgba(0,0,0,.35)'} stroke-width="4" />
              <text x={(cell % n) * U + U / 2} y={Math.floor(cell / n) * U + U / 2 + 11} text-anchor="middle" font-size="32" font-weight="900" font-family="'JetBrains Mono',monospace" fill={d.c === 9 ? '#30363d' : '#0d1117'} opacity=".75">{d.c + 1}</text>
            </g>
          )))}
        </svg>
        {won && <div class="dl-done">Every pair joined, every square filled!</div>}
        {!won && st.joined === p.dots.length && !st.full && <div class="dl-done dl-almost">All joined — now fill every square</div>}
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: DotLink,
  options: [levelOption('medium', { easy: 'Easy (5×5)', medium: 'Medium (7×7)', hard: 'Hard (9×9)', expert: 'Expert (11×11)' }), dailyOption],
  rules: `## Goal
Join every pair of matching dots with a line — and use every square on the board.

## Drawing
* Press on a dot and drag through the squares to the other dot of the same colour (and number). Lines go up, down, left and right, never diagonally.
* Lines can't cross. Drawing through another line cuts it where you cross.
* Drag back along a line to shorten it, or start again from either of its dots.

## Solving
The puzzle is done when every pair is joined **and** every square is covered. The fewest moves is one line per colour. **Hint** draws one line of the answer.`,
};
export default game;
