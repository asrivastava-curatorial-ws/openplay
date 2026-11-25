/** Traffic Jam — get the auto-rickshaw out of the packed car park. */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useKeys } from '../../kits/arcade';
import { GROUPS, LEVELS } from './levels';
import { N, ROW, moveCar, parse, range, solve, solved, type Car } from './engine';

const SAVE = 'traffic-jam:progress', U = 100;
interface Prog { best: Record<number, number> }
const PAINT = ['#d7263d', '#1b998b', '#2e86de', '#f4a259', '#8e44ad', '#16a085', '#c0392b', '#e67e22', '#2c3e50', '#7f8c8d', '#27ae60', '#d35400', '#6c5ce7', '#b33771'];
const hashOf = (s: string) => { let h = 7; for (const ch of s) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0; return h; };

/** a vehicle seen from above, drawn along +x, len cells long */
function Vehicle({ car, lvl, hint }: { car: Car; lvl: number; hint: boolean }) {
  const L = car.len * U - 14, W = U - 18, hero = car.id === 'A', h = hashOf(car.id + lvl), col = PAINT[h % PAINT.length];
  const back = !hero && h % 2 === 1; // some face the other way
  let body: JSX.Element;
  if (hero) {
    // the auto-rickshaw: a narrow nose with one wheel, the cabin and its canopy
    body = (
      <g>
        <rect x={L - 44} y={W / 2 - 9} width="40" height="18" rx="7" fill="#1e1e1e" />
        <path d={`M8 6 Q4 ${W / 2} 8 ${W - 6} L${L - 58} ${W - 2} Q${L - 4} ${W - 8} ${L - 2} ${W / 2} Q${L - 4} 8 ${L - 58} 2 Z`} fill="#f5c518" stroke="#2b2b2b" stroke-width="3" />
        <path d={`M${L - 66} 8 Q${L - 20} 12 ${L - 16} ${W / 2} Q${L - 20} ${W - 12} ${L - 66} ${W - 8} Z`} fill="#3fa34d" />
        <rect x="14" y="6" width={L - 88} height={W - 12} rx="14" fill="#232323" />
        <rect x="22" y="12" width={L - 104} height={W - 24} rx="10" fill="#3a3a3a" />
        <path d={`M${L - 76} 10 L${L - 60} ${W / 2} L${L - 76} ${W - 10}`} fill="none" stroke="#9fd3ff" stroke-width="5" stroke-linecap="round" />
        <circle cx={L - 8} cy={W / 2} r="5" fill="#fff6b0" />
        <rect x="2" y="12" width="5" height="10" rx="2" fill="#e5534b" /><rect x="2" y={W - 22} width="5" height="10" rx="2" fill="#e5534b" />
      </g>
    );
  } else if (car.len === 3 && h % 3 !== 0) {
    // a goods truck: painted cab, loaded bed
    const cab = ['#e67e22', '#2e86de', '#c0392b', '#16a085'][h % 4];
    body = (
      <g>
        <rect x="2" y="2" width={L - 64} height={W - 4} rx="6" fill="#7a5a3a" stroke="#3d2b1a" stroke-width="3" />
        {[0, 1, 2, 3].map((k) => <rect key={k} x={10 + k * ((L - 80) / 4)} y="10" width={(L - 80) / 4 - 6} height={W - 20} rx="3" fill={k % 2 ? '#c9a46a' : '#b58b52'} stroke="#7a5a3a" stroke-width="2" />)}
        <path d={`M10 ${W / 2} L${L - 70} ${W / 2}`} stroke="#3d2b1a" stroke-width="3" />
        <rect x={L - 60} y="4" width="58" height={W - 8} rx="10" fill={cab} stroke="#2b2b2b" stroke-width="3" />
        <rect x={L - 30} y="10" width="16" height={W - 20} rx="4" fill="#9fd3ff" />
        <path d={`M${L - 56} 12 l10 6 l-10 6 M${L - 56} ${W - 24} l10 6 l-10 6`} stroke="#f5c518" stroke-width="3" fill="none" />
        <circle cx={L - 6} cy="12" r="4" fill="#fff6b0" /><circle cx={L - 6} cy={W - 12} r="4" fill="#fff6b0" />
      </g>
    );
  } else if (car.len === 3) {
    // a bus with roof hatches
    body = (
      <g>
        <rect x="2" y="2" width={L - 4} height={W - 4} rx="12" fill="#2e6fb5" stroke="#173a5e" stroke-width="3" />
        <rect x="10" y="10" width={L - 20} height={W - 20} rx="8" fill="#e8eef5" />
        {[0, 1, 2].map((k) => <rect key={k} x={30 + k * ((L - 80) / 2)} y={W / 2 - 12} width="34" height="24" rx="4" fill="#b8c6d6" stroke="#7d8fa3" stroke-width="2" />)}
        <rect x={L - 14} y="10" width="10" height={W - 20} rx="3" fill="#9fd3ff" />
        <circle cx={L - 6} cy="10" r="4" fill="#fff6b0" /><circle cx={L - 6} cy={W - 10} r="4" fill="#fff6b0" />
      </g>
    );
  } else {
    // a car: body, windscreen, roof, back window, lights, mirrors
    body = (
      <g>
        <rect x={L * 0.62} y="-3" width="9" height="7" rx="2" fill={col} /><rect x={L * 0.62} y={W - 4} width="9" height="7" rx="2" fill={col} />
        <rect x="2" y="2" width={L - 4} height={W - 4} rx="18" fill={col} stroke="rgba(0,0,0,.45)" stroke-width="3" />
        <path d={`M${L * 0.6} 10 Q${L * 0.74} ${W / 2} ${L * 0.6} ${W - 10} L${L * 0.48} ${W - 14} L${L * 0.48} 14 Z`} fill="#25384d" />
        <rect x={L * 0.26} y="14" width={L * 0.22} height={W - 28} rx="6" fill="rgba(255,255,255,.18)" />
        <path d={`M${L * 0.22} 12 L${L * 0.26} 14 L${L * 0.26} ${W - 14} L${L * 0.22} ${W - 12} Q${L * 0.12} ${W / 2} ${L * 0.22} 12 Z`} fill="#25384d" />
        <circle cx={L - 8} cy="12" r="4.5" fill="#fff6b0" /><circle cx={L - 8} cy={W - 12} r="4.5" fill="#fff6b0" />
        <rect x="4" y="9" width="5" height="10" rx="2" fill="#e5534b" /><rect x="4" y={W - 19} width="5" height="10" rx="2" fill="#e5534b" />
      </g>
    );
  }
  // turned to its lane, and the other way round for some
  const tf = car.h ? (back ? `translate(${L} ${W}) rotate(180)` : '') : back ? `translate(${W} 0) rotate(90)` : `translate(0 ${L}) rotate(-90)`;
  return (
    <g>
      <rect x="4" y="6" width={car.h ? L : W} height={car.h ? W : L} rx="16" fill="rgba(0,0,0,.35)" transform="translate(4 5)" />
      <g transform={tf}>{body}</g>
      {hint && <rect x="-4" y="-4" width={(car.h ? L : W) + 8} height={(car.h ? W : L) + 8} rx="20" fill="none" stroke="#ffd43b" stroke-width="5" stroke-dasharray="12 8" />}
    </g>
  );
}

function Mini({ i }: { i: number }) {
  const cars = useMemo(() => parse(LEVELS[i].board), [i]);
  return (
    <svg viewBox="-4 -4 68 68" class="tj-mini">
      <rect x="-4" y="-4" width="68" height="68" rx="6" fill="#3b3f45" />
      {cars.map((c) => <rect key={c.id} x={c.x * 10 + 1} y={c.y * 10 + 1} width={(c.h ? c.len : 1) * 10 - 2} height={(c.h ? 1 : c.len) * 10 - 2} rx="2.5" fill={c.id === 'A' ? '#f5c518' : c.len === 3 ? '#8b949e' : '#58a6ff'} />)}
      <rect x="60" y={ROW * 10 + 1} width="4" height="8" fill="#f5c518" />
    </svg>
  );
}

function Play({ index, sfx, best, onSolved, onLevels, onNext }: { index: number; sfx: GameProps['sfx']; best?: number; onSolved(i: number, moves: number): void; onLevels(): void; onNext(): void }) {
  const L = LEVELS[index];
  const [cars, setCars] = useState<Car[]>(() => parse(L.board));
  const [moves, setMoves] = useState(0);
  const hist = useRef<{ cars: Car[]; moves: number }[]>([]);
  const [drag, setDrag] = useState<{ i: number; p: number; lo: number; hi: number; start: number; at: number } | null>(null);
  const [sel, setSel] = useState(0);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [out, setOut] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const done = solved(cars);
  const commit = (i: number, p: number) => {
    const c = cars[i], was = c.h ? c.x : c.y;
    if (p === was) return;
    hist.current.push({ cars, moves });
    const next = moveCar(cars, i, p), m = moves + 1;
    setCars(next); setMoves(m); setHint(null);
    sfx.play('move', 0.35);
    if (solved(next)) { setTimeout(() => setOut(true), 60); setTimeout(() => { sfx.play('win', 0.6); onSolved(index, m); }, 650); }
  };
  const local = (e: PointerEvent) => { const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: p.x / U, y: p.y / U }; };
  const down = (e: PointerEvent, i: number) => {
    if (done) return;
    e.stopPropagation(); try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* not every pointer can be captured */ }
    const p = local(e), [lo, hi] = range(cars, i), c = cars[i];
    setSel(i);
    setDrag({ i, p: c.h ? c.x : c.y, lo, hi, start: c.h ? c.x : c.y, at: c.h ? p.x : p.y });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const p = local(e), c = cars[drag.i], d = (c.h ? p.x : p.y) - drag.at;
    setDrag({ ...drag, p: Math.max(drag.lo, Math.min(drag.hi, drag.start + d)) });
  };
  const up = () => { if (!drag) return; commit(drag.i, Math.round(drag.p)); setDrag(null); };
  const undo = () => { const h = hist.current.pop(); if (h && !out) { setCars(h.cars); setMoves(h.moves); setHint(null); sfx.play('click', 0.2); } };
  const restart = () => { if (out) return; if (moves) hist.current.push({ cars, moves }); setCars(parse(L.board)); setMoves(0); setHint(null); };
  const showHint = () => { if (done) return; const r = solve(cars); if (r?.first) { setHint(r.first); setSel(r.first[0]); setUsedHint(true); } };
  useKeys((k) => {
    if (out) { if (k === 'Enter' || k === 'n' || k === 'N') onNext(); return; }
    if (k === 'Tab') { setSel((s) => (s + 1) % cars.length); return; }
    const c = cars[sel], d = (c.h ? (k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0) : k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0);
    if (d) { const [lo, hi] = range(cars, sel), p = (c.h ? c.x : c.y) + d; if (p >= lo && p <= hi) commit(sel, p); return; }
    if (k === 'u' || k === 'U' || k === 'z' || k === 'Z' || k === 'Backspace') undo();
    else if (k === 'r' || k === 'R') restart();
    else if (k === 'h' || k === 'H') showHint();
  });
  useEffect(() => { if (hint) { const t = setTimeout(() => setHint(null), 4000); return () => clearTimeout(t); } }, [hint]);

  const B = N * U;
  return (
    <>
      <div class="cg-hud tj-hud">
        <span class="tj-name">Level {index + 1}<i> · {GROUPS[Math.floor(index / 10)]}</i></span>
        <span>Moves <b>{moves}</b><i> / fewest {L.moves}</i></span>
        <span class="tj-gap" />
        <button class="btn ghost" onClick={undo} disabled={!hist.current.length || out} title="Undo (U)">↶<span class="tj-wide"> Undo</span></button>
        <button class="btn ghost" onClick={restart} disabled={out} title="Start again (R)">⟲</button>
        <button class="btn ghost" onClick={showHint} disabled={done} title="Show the next move (H)">Hint</button>
        <button class="btn ghost" onClick={onLevels}>Levels</button>
      </div>
      <div class="cg-center tj-stage">
        <svg ref={svg} viewBox={`-40 -40 ${B + 140} ${B + 80}`} class="tj-board" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <defs>
            <pattern id="tj-asphalt" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#3b3f45" /><circle cx="7" cy="9" r="1.2" fill="#4a4f57" /><circle cx="28" cy="21" r="1" fill="#33373c" /><circle cx="17" cy="33" r="1.3" fill="#474c53" /></pattern>
          </defs>
          {/* the kerb round the car park, with the gate on the right */}
          <rect x="-36" y="-36" width={B + 72} height={B + 72} rx="22" fill="#c9b99a" />
          <rect x="-20" y="-20" width={B + 40} height={B + 40} rx="12" fill="#8b7d66" />
          <rect x="-12" y="-12" width={B + 24} height={B + 24} rx="8" fill="url(#tj-asphalt)" />
          <rect x={B - 4} y={ROW * U + 2} width="140" height={U - 4} fill="url(#tj-asphalt)" />
          {[0, 1, 2, 3].map((k) => <path key={k} d={`M${B + 30 + k * 22} ${ROW * U + 18} l14 ${U / 2 - 18} l-14 ${U / 2 - 18}`} fill="none" stroke="#f5c518" stroke-width="7" opacity={0.85 - k * 0.15} />)}
          <rect x={B + 10} y={ROW * U - 22} width="12" height="22" fill="#d7263d" /><rect x={B + 10} y={ROW * U + U} width="12" height="22" fill="#d7263d" />
          <text x={B + 70} y={ROW * U - 12} text-anchor="middle" font-size="18" font-weight="800" font-family="'JetBrains Mono',monospace" fill="#f5c518">EXIT</text>
          {/* parking bays */}
          {[...Array(N - 1).keys()].map((k) => <g key={k}><path d={`M${(k + 1) * U} -8 V${B + 8}`} stroke="rgba(255,255,255,.12)" stroke-width="3" stroke-dasharray="14 12" /><path d={`M-8 ${(k + 1) * U} H${B + 8}`} stroke="rgba(255,255,255,.12)" stroke-width="3" stroke-dasharray="14 12" /></g>)}
          {cars.map((c, i) => {
            const p = drag?.i === i ? drag.p : c.h ? c.x : c.y;
            const x = (c.h ? p : c.x) * U + (c.h ? 7 : 9) + (i === 0 && out ? 3.2 * U : 0), y = (c.h ? c.y : p) * U + (c.h ? 9 : 7);
            const w = c.h ? c.len * U - 14 : U - 18, h = c.h ? U - 18 : c.len * U - 14;
            return (
              <g key={c.id} class={'tj-car' + (drag?.i === i ? ' drag' : '') + (i === 0 && out ? ' gone' : '')} style={{ transform: `translate(${x}px, ${y}px)` }} onPointerDown={(e) => down(e as unknown as PointerEvent, i)}>
                <Vehicle car={c} lvl={index} hint={hint?.[0] === i} />
                {sel === i && !drag && !out && <rect x="-6" y="-6" width={w + 12} height={h + 12} rx="22" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3" class="tj-sel" />}
              </g>
            );
          })}
          {hint && (() => { const c = cars[hint[0]], from = c.h ? c.x : c.y, d = hint[1] - from, cx = (c.x + (c.h ? c.len / 2 : 0.5)) * U, cy = (c.y + (c.h ? 0.5 : c.len / 2)) * U; return <path d={c.h ? `M${cx} ${cy} h${d * U * 0.7}` : `M${cx} ${cy} v${d * U * 0.7}`} stroke="#ffd43b" stroke-width="10" stroke-linecap="round" marker-end="url(#tj-arrow)" class="tj-hintline" />; })()}
          <defs><marker id="tj-arrow" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4 Z" fill="#ffd43b" /></marker></defs>
        </svg>
        {out && (
          <div class="overlay"><div class="panel center">
            <h2>Out of the jam!</h2>
            <p>{moves} moves{moves <= L.moves ? ' — the fewest possible ★' : ` (it can be done in ${L.moves})`}{usedHint ? ' · with hints' : ''}</p>
            {best !== undefined && <p class="muted">Your best: {best} moves</p>}
            <div class="row" style={{ justifyContent: 'center' }}>
              {index < LEVELS.length - 1 && <button class="btn primary" onClick={onNext}>Next level</button>}
              <button class="btn ghost" onClick={() => { setOut(false); hist.current = []; setCars(parse(L.board)); setMoves(0); setUsedHint(false); }}>Play again</button>
              <button class="btn ghost" onClick={onLevels}>Levels</button>
            </div>
          </div></div>
        )}
      </div>
    </>
  );
}

function TrafficJam({ sfx, onEnd }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ best: {}, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const firstOpen = () => { const k = LEVELS.findIndex((_, i) => prog.best[i] === undefined); return k < 0 ? 0 : k; };
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [lv, setLv] = useState(firstOpen);
  const [run, setRun] = useState(0);
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__tj = { play: (i: number) => { setLv(i); setRun((n) => n + 1); setScreen('play'); } }; } catch { /* storage may be off */ }
  const solvedLv = (i: number, m: number) => {
    const p = disk.get<Prog>(SAVE, { best: {} }), before = Object.keys(p.best ?? {}).length;
    const next: Prog = { best: { ...(p.best ?? {}), [i]: Math.min(p.best?.[i] ?? Infinity, m) } };
    disk.set(SAVE, next); setProgS(next);
    if (Object.keys(next.best).length === LEVELS.length && before < LEVELS.length) {
      const stars = LEVELS.filter((L, k) => next.best[k] <= L.moves).length;
      setTimeout(() => onEnd({ won: true, score: stars, text: `All ${LEVELS.length} car parks cleared, ${stars} of them in the fewest moves.` }), 1500);
    }
  };
  if (screen === 'play') return <Play key={lv + ':' + run} index={lv} sfx={sfx} best={prog.best[lv]} onSolved={solvedLv} onLevels={() => setScreen('menu')} onNext={() => { setLv((i) => Math.min(LEVELS.length - 1, i + 1)); setRun((n) => n + 1); }} />;
  const done = Object.keys(prog.best).length, stars = LEVELS.filter((L, k) => prog.best[k] !== undefined && prog.best[k] <= L.moves).length;
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="gd-menu">
        <h1 class="gd-title tj-title">TRAFFIC<span>JAM</span></h1>
        <p class="muted">The car park is packed and the auto-rickshaw has a fare waiting. Slide the cars, buses and trucks along their lanes — forwards and backwards only — until the rickshaw can drive out of the gate.</p>
        <div class="row" style={{ justifyContent: 'center', gap: '10px', margin: '6px 0 14px' }}>
          <button class="btn primary big" onClick={() => { setLv(firstOpen()); setRun((n) => n + 1); setScreen('play'); }}>{done ? `Continue · level ${firstOpen() + 1}` : 'Start'}</button>
          <span class="muted">{done}/{LEVELS.length} solved · {stars} ★ in the fewest moves</span>
        </div>
        {GROUPS.map((name, gi) => (
          <section key={name}>
            <h3 class="gd-group">{name}<span>{['5–12 moves', '13–22 moves', '23–34 moves', '35–49 moves'][gi]}</span></h3>
            <div class="gd-levels">
              {LEVELS.slice(gi * 10, gi * 10 + 10).map((L, k) => {
                const i = gi * 10 + k, b = prog.best[i];
                return (
                  <button key={i} class={'gd-lv' + (b !== undefined ? ' done' : '')} onClick={() => { setLv(i); setRun((n) => n + 1); setScreen('play'); }} title={b !== undefined ? `Best ${b} moves (fewest ${L.moves})` : `Can be done in ${L.moves} moves`}>
                    <Mini i={i} /><b>{i + 1}</b><span>{b !== undefined ? (b <= L.moves ? '★' : '✓') : ''}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <p class="hb-small">Drag a vehicle along its lane · or Tab to pick one and the arrow keys to slide it · H hint · U undo · R restart</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: TrafficJam,
  rules: `## Goal
Get the yellow auto-rickshaw out through the gate on the right.

## Rules
* Every car, bus and truck can only drive forwards or backwards along its own lane — cars going across stay across, cars going up and down stay up and down.
* Nothing can jump over anything else.
* Sliding one vehicle any distance counts as **one move**.

## Scoring
Every car park shows the fewest moves it can be done in — match it for a ★. **Hint** shows the next move of a best solution from wherever you are.

## Levels
Forty car parks in four rounds — Morning traffic, Market road, Station square and the Festival rush — from 5 moves up to 49.

## Controls
Drag a vehicle with the mouse or a finger. On the keyboard, Tab picks the next vehicle and the arrow keys slide it a space. H hint, U undo, R restart.`,
};
export default game;
