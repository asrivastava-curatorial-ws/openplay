/** Godown — a porter in a grain godown pushes every sack onto a marked bay. Sacks can only be pushed,
 *  never pulled, and only one at a time. */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { swipe, useKeys } from '../../kits/arcade';
import { GROUPS, LEVELS } from './levels';
import { LETTERS, move, onBay, parse, solved, start, stuck, walkTo, type Board, type Dir, type State } from './engine';

const SAVE = 'godown:progress', S = 64;
interface Best { moves: number; pushes: number }
interface Prog { best: Record<number, Best> }
const KEYDIR: Record<string, Dir> = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3, d: 0, s: 1, a: 2, w: 3, D: 0, S: 1, A: 2, W: 3 };
const hash = (i: number) => { let h = Math.imul(i + 17, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** the floor, walls and bays, drawn once per level */
function Room({ b }: { b: Board }) {
  const { w, h, wall, inside, goal } = b;
  const isWall = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && wall[y * w + x] === 1;
  const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x] === 1;
  const near = (x: number, y: number) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isFloor(x + dx, y + dy)) return true; return false; };
  const out: JSX.Element[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, X = x * S, Y = y * S;
    if (inside[i]) {
      out.push(<rect key={'f' + i} x={X} y={Y} width={S} height={S} fill="#5f584e" />, <rect key={'g' + i} x={X + 2} y={Y + 2} width={S - 4} height={S - 4} rx="3" fill={hash(i) < 0.5 ? '#6f675b' : '#6b6357'} />);
      for (let k = 0; k < 3; k++) out.push(<circle key={`s${i}-${k}`} cx={X + 8 + hash(i * 7 + k) * 48} cy={Y + 8 + hash(i * 13 + k) * 48} r={1 + hash(i * 3 + k) * 1.4} fill="#4c463e" opacity=".55" />);
      // the shadow the walls cast across the floor
      if (isWall(x - 1, y)) out.push(<rect key={'l' + i} x={X} y={Y} width="12" height={S} fill="url(#gd-shl)" />);
      if (goal[i]) out.push(
        <g key={'b' + i} transform={`translate(${X} ${Y})`}>
          <rect x="9" y="9" width="46" height="46" rx="5" fill="rgba(227,179,65,.14)" stroke="#e3b341" stroke-width="3" stroke-dasharray="8 5" />
          <path d="M24 24 L40 40 M40 24 L24 40" stroke="#e3b341" stroke-width="3" stroke-linecap="round" opacity=".75" />
        </g>,
      );
    }
  }
  // walls: brick tops, a lit edge, and the face that stands up from the floor below
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, X = x * S, Y = y * S;
    if (!wall[i] || !near(x, y)) continue;
    out.push(<rect key={'w' + i} x={X} y={Y} width={S} height={S} fill="url(#gd-brick)" />);
    if (!isWall(x, y - 1)) out.push(<rect key={'t' + i} x={X} y={Y} width={S} height="4" fill="#d98a66" opacity=".7" />);
    if (!isWall(x - 1, y)) out.push(<rect key={'e' + i} x={X} y={Y} width="3" height={S} fill="#d98a66" opacity=".4" />);
    if (isFloor(x, y + 1)) out.push(<rect key={'v' + i} x={X} y={Y + S} width={S} height="13" fill="url(#gd-face)" />);
  }
  return <g>{out}</g>;
}

function Sack({ b, at, bay, dead }: { b: Board; at: number; bay: boolean; dead: boolean }) {
  const x = (at % b.w) * S, y = Math.floor(at / b.w) * S;
  return (
    <g class="gd-mov" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <ellipse cx="36" cy="40" rx="23" ry="19" fill="rgba(0,0,0,.32)" />
      <path d="M11 27 Q9 51 22 55 Q32 58 42 55 Q55 51 53 27 Q51 16 40 15 L24 15 Q13 16 11 27 Z" fill={bay ? 'url(#gd-jute-ok)' : 'url(#gd-jute)'} stroke="#5e4020" stroke-width="1.5" />
      <path d="M14 33 Q32 38 50 33" stroke="#7a5528" stroke-width="1.3" fill="none" opacity=".55" />
      <path d="M15 45 Q32 50 49 45" stroke="#7a5528" stroke-width="1.1" fill="none" opacity=".4" />
      {/* the grain stencil */}
      <g stroke="#5a3b17" stroke-width="1.6" fill="#5a3b17" opacity=".42">
        <path d="M32 51 V31" fill="none" />
        {[0, 1, 2].map((k) => <g key={k}><ellipse cx="28.6" cy={34 + k * 5} rx="3.2" ry="1.6" transform={`rotate(-35 28.6 ${34 + k * 5})`} /><ellipse cx="35.4" cy={34 + k * 5} rx="3.2" ry="1.6" transform={`rotate(35 35.4 ${34 + k * 5})`} /></g>)}
        <ellipse cx="32" cy="29.5" rx="1.6" ry="3" />
      </g>
      <ellipse cx="32" cy="15" rx="9.5" ry="5" fill="#b58b52" stroke="#5e4020" stroke-width="1.3" />
      <path d="M25.5 13.5 Q32 7.5 38.5 13.5" stroke="#e8d9b0" stroke-width="2" fill="none" stroke-linecap="round" />
      {bay && <g><circle cx="50" cy="16" r="7.5" fill="#3fb950" stroke="#0d1117" stroke-width="1.5" /><path d="M46.5 16 L49 18.6 L53.6 13.6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" /></g>}
      {dead && <g><circle cx="50" cy="16" r="7.5" fill="#f85149" stroke="#0d1117" stroke-width="1.5" /><path d="M50 12 V17 M50 19.6 V20" stroke="#fff" stroke-width="2.4" stroke-linecap="round" /></g>}
    </g>
  );
}

function Porter({ b, at, angle, pushing, stride }: { b: Board; at: number; angle: number; pushing: boolean; stride: number }) {
  const x = (at % b.w) * S, y = Math.floor(at / b.w) * S, sw = stride % 2 ? 3.5 : -3.5;
  const arm = (ax: number, ay: number, len: number) => <g><rect x={ax} y={ay} width="8" height={len} rx="4" fill="#2f5fa8" stroke="#1f3f72" stroke-width="1" /><circle cx={ax + 4} cy={ay + 1} r="4.2" fill="#b9784f" stroke="#7a4a2c" stroke-width="1" /></g>;
  return (
    <g class="gd-mov" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g class="gd-turn" style={{ transform: `rotate(${angle}deg)`, transformOrigin: '32px 32px' }}>
        <ellipse cx="35" cy="38" rx="20" ry="14" fill="rgba(0,0,0,.32)" />
        {pushing ? <>{arm(14.5, 5, 27)}{arm(41.5, 5, 27)}</> : <>{arm(11, 24 + sw, 17)}{arm(45, 24 - sw, 17)}</>}
        <ellipse cx="32" cy="35" rx="19" ry="12" fill="#3a6fc0" stroke="#1f3f72" stroke-width="1.3" />
        <path d="M17.5 31 Q27 40 41 45.5" stroke="#f0ece0" stroke-width="5" fill="none" stroke-linecap="round" />
        <circle cx="32" cy="29" r="10.2" fill="#b9784f" stroke="#7a4a2c" stroke-width="1" />
        <ellipse cx="32" cy="19.2" rx="2.3" ry="1.9" fill="#a5663f" />
        <path d="M22.1 30.6 A10.2 10.2 0 1 0 41.9 30.6 Q32 23.6 22.1 30.6 Z" fill="#d93a2b" stroke="#8f2219" stroke-width="1" />
        <path d="M24 34 Q32 29.6 40 34 M25.6 37.6 Q32 34 38.4 37.6" stroke="#f47a5e" stroke-width="1.6" fill="none" />
        <circle cx="32" cy="27.6" r="2.1" fill="#f2c94c" stroke="#8f6a12" stroke-width=".8" />
      </g>
    </g>
  );
}

function Defs() {
  return (
    <defs>
      <pattern id="gd-brick" width="32" height="16" patternUnits="userSpaceOnUse">
        <rect width="32" height="16" fill="#6e2c1c" />
        <rect x="1" y="1" width="30" height="6" rx="1" fill="#a4482f" />
        <rect x="-15" y="9" width="30" height="6" rx="1" fill="#97412a" />
        <rect x="17" y="9" width="30" height="6" rx="1" fill="#97412a" />
        <rect x="3" y="2" width="12" height="1.4" fill="#c86b4c" opacity=".6" />
        <rect x="20" y="10" width="9" height="1.4" fill="#c06044" opacity=".5" />
      </pattern>
      <linearGradient id="gd-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a1d12" /><stop offset="1" stop-color="#4a1d12" stop-opacity="0" /></linearGradient>
      <linearGradient id="gd-shl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35" /><stop offset="1" stop-color="#000" stop-opacity="0" /></linearGradient>
      <radialGradient id="gd-jute" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#ead09a" /><stop offset=".55" stop-color="#c79c5d" /><stop offset="1" stop-color="#8a6233" /></radialGradient>
      <radialGradient id="gd-jute-ok" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#e9e2a2" /><stop offset=".55" stop-color="#b7ad5e" /><stop offset="1" stop-color="#6f7433" /></radialGradient>
    </defs>
  );
}

function Mini({ i }: { i: number }) {
  const b = useMemo(() => parse(LEVELS[i].map), [i]), u = 6;
  const cells: JSX.Element[] = [];
  for (let k = 0; k < b.w * b.h; k++) {
    const x = (k % b.w) * u, y = Math.floor(k / b.w) * u;
    if (b.wall[k]) cells.push(<rect key={k} x={x} y={y} width={u} height={u} fill="#8f3f2b" />);
    else if (b.inside[k]) cells.push(<rect key={k} x={x} y={y} width={u} height={u} fill={b.goal[k] ? '#e3b341' : '#5f584e'} />);
    if (b.boxes0.includes(k)) cells.push(<circle key={'b' + k} cx={x + u / 2} cy={y + u / 2} r={u * 0.42} fill="#d7b072" />);
    if (b.keeper0 === k) cells.push(<circle key="p" cx={x + u / 2} cy={y + u / 2} r={u * 0.36} fill="#d93a2b" />);
  }
  return <svg viewBox={`0 0 ${b.w * u} ${b.h * u}`} class="gd-mini">{cells}</svg>;
}

function Play({ index, sfx, best, onSolved, onLevels, onNext }: { index: number; sfx: GameProps['sfx']; best?: Best; onSolved(i: number, r: Best): void; onLevels(): void; onNext(): void }) {
  const L = LEVELS[index], b = useMemo(() => parse(L.map), [index]);
  const [s, setS] = useState<State>(() => start(b));
  const cur = useRef(s), hist = useRef<State[]>([]), q = useRef<Dir[]>([]), timer = useRef<number | null>(null);
  const look = useRef({ angle: 180, stride: 0, pushing: false, demo: false, shown: false, done: false });
  const [, redraw] = useState(0);
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const won = solved(b, s), dead = useMemo(() => new Set(stuck(b, s)), [s]);
  const set = (n: State) => { cur.current = n; setS(n); };
  const stopWalk = () => { q.current = []; if (timer.current) { clearInterval(timer.current); timer.current = null; } };
  const turn = (d: Dir) => { const want = [90, 180, 270, 0][d], a = look.current.angle, dlt = ((((want - a) % 360) + 540) % 360) - 180; look.current.angle = a + dlt; };

  const step = (d: Dir, fromDemo = false) => {
    if (solved(b, cur.current) && !fromDemo) return false;
    const r = move(b, cur.current, d);
    turn(d);
    if (!r) { redraw((n) => n + 1); return false; }
    hist.current.push(cur.current);
    look.current.stride++; look.current.pushing = r.step.push >= 0;
    if (r.step.push >= 0) {
      const to = r.s.boxes[r.step.push];
      sfx.play(b.goal[to] ? 'place' : 'thud', b.goal[to] ? 0.45 : 0.22);
    }
    set(r.s);
    if (solved(b, r.s) && !fromDemo && !look.current.demo) { look.current.done = true; setTimeout(() => sfx.play('win', 0.6), 160); onSolved(index, { moves: r.s.moves, pushes: r.s.pushes }); }
    return true;
  };
  const walk = (dirs: Dir[], ms = 78) => {
    stopWalk(); q.current = dirs.slice();
    if (!q.current.length) return;
    step(q.current.shift()!);
    timer.current = setInterval(() => { const d = q.current.shift(); if (d === undefined || !step(d)) stopWalk(); }, ms) as unknown as number;
  };
  const undo = () => { stopWalk(); if (look.current.demo) return; const p = hist.current.pop(); if (p) { look.current.pushing = false; set(p); sfx.play('click', 0.2); } };
  const restart = () => { stopWalk(); look.current.demo = false; look.current.shown = false; if (cur.current.moves) hist.current.push(cur.current); look.current.pushing = false; set(start(b)); };
  // the solution, played out at walking pace
  const showMe = () => {
    stopWalk(); look.current.demo = true; look.current.shown = false; hist.current = []; set(start(b));
    const moves = [...L.sol].map((ch) => LETTERS.indexOf(ch.toLowerCase()) as Dir);
    let k = 0;
    timer.current = setInterval(() => {
      if (k >= moves.length) { stopWalk(); look.current.shown = true; redraw((n) => n + 1); return; }
      step(moves[k++], true);
    }, 150) as unknown as number;
  };
  const endDemo = () => { stopWalk(); look.current.demo = false; look.current.shown = false; hist.current = []; set(start(b)); };
  useEffect(() => () => stopWalk(), []);

  // keys, held keys repeat
  const held = useRef<{ key: string; t: number } | null>(null);
  const keys = useKeys((k) => {
    if (look.current.demo) { if (k === 'Escape' || k === ' ') endDemo(); return; }
    const d = KEYDIR[k];
    if (d !== undefined) { stopWalk(); step(d); held.current = { key: k, t: performance.now() }; return; }
    if (k === 'u' || k === 'U' || k === 'z' || k === 'Z' || k === 'Backspace') undo();
    else if (k === 'r' || k === 'R') restart();
    else if ((k === 'n' || k === 'N' || k === 'Enter') && solved(b, cur.current)) onNext();
  });
  useEffect(() => {
    const id = setInterval(() => {
      const h = held.current;
      if (!h || look.current.demo) return;
      if (!keys.current.has(h.key)) { held.current = null; return; }
      if (performance.now() - h.t > 230) step(KEYDIR[h.key]);
    }, 95);
    return () => clearInterval(id);
  }, []);
  // swipes move a square; a tap walks to a square, or pushes the sack beside the porter
  useEffect(() => {
    if (!box.current) return;
    return swipe(box.current, (dir, e) => {
      if (look.current.demo) return;
      if (dir !== 'tap') { stopWalk(); step(({ right: 0, down: 1, left: 2, up: 3 } as const)[dir]); return; }
      const el = svg.current, m = el?.getScreenCTM();
      if (!el || !m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), x = Math.floor(p.x / S), y = Math.floor(p.y / S);
      if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
      const i = y * b.w + x, c = cur.current, kx = c.keeper % b.w, ky = Math.floor(c.keeper / b.w);
      if (c.boxes.includes(i)) { if (Math.abs(kx - x) + Math.abs(ky - y) === 1) { stopWalk(); step((x > kx ? 0 : x < kx ? 2 : y > ky ? 1 : 3) as Dir); } return; }
      const path = walkTo(b, c, i);
      if (path) walk(path);
    }, 22);
  }, [index]);

  const placed = onBay(b, s), lk = look.current;
  return (
    <>
      <div class="cg-hud gd-hud">
        <span class="gd-name">Level {index + 1}<i> · {GROUPS[Math.floor(index / 10)]}</i></span>
        <span>Moves <b>{s.moves}</b></span>
        <span>Pushes <b>{s.pushes}</b><i> / best {L.par}</i></span>
        <span class="gd-sacks">Sacks <b>{placed}</b>/{b.goals.length}</span>
        <span class="gd-gap" />
        <button class="btn ghost gd-kb" onClick={undo} disabled={!hist.current.length || lk.demo} title="Undo (U, Z or Backspace)">↶<span class="gd-wide"> Undo</span></button>
        <button class="btn ghost gd-kb" onClick={restart} title="Start the level again (R)">⟲</button>
        <button class="btn ghost" onClick={lk.demo ? endDemo : showMe} title="Watch a solution with the fewest pushes">{lk.demo ? 'Stop' : 'Show me'}</button>
        <button class="btn ghost" onClick={onLevels}>Levels</button>
      </div>
      <div class="cg-center gd-stage" ref={box}>
        <svg ref={svg} viewBox={`-6 -6 ${b.w * S + 12} ${b.h * S + 12}`} class="gd-board" preserveAspectRatio="xMidYMid meet">
          <Defs />
          <Room b={b} />
          {s.boxes.map((at, k) => <Sack key={k} b={b} at={at} bay={b.goal[at] === 1} dead={dead.has(at)} />)}
          <Porter b={b} at={s.keeper} angle={lk.angle} pushing={lk.pushing} stride={lk.stride} />
        </svg>
        {dead.size > 0 && !won && !lk.demo && <div class="gd-tip">A sack in a corner can't be moved again — undo to get it out.</div>}
        {lk.demo && <div class="gd-tip">{lk.shown ? `Done in ${L.par} pushes. ` : 'Watching a solution… '}<button class="btn primary" onClick={endDemo}>{lk.shown ? 'Try it yourself' : 'Stop'}</button></div>}
        {won && lk.done && (
          <div class="overlay"><div class="panel center">
            <h2>Bays filled!</h2>
            <p>{s.moves} moves · {s.pushes} pushes{s.pushes <= L.par ? ' — the fewest possible ★' : ` (it can be done in ${L.par})`}</p>
            {best && <p class="muted">Your best: {best.pushes} pushes, {best.moves} moves</p>}
            <div class="row" style={{ justifyContent: 'center' }}>
              {index < LEVELS.length - 1 && <button class="btn primary" onClick={onNext}>Next level</button>}
              <button class="btn ghost" onClick={() => { look.current.done = false; restart(); }}>Play again</button>
              <button class="btn ghost" onClick={onLevels}>Levels</button>
            </div>
          </div></div>
        )}
      </div>
      <div class="pad gd-pad">
        {([[2, '◀'], [3, '▲'], [1, '▼'], [0, '▶']] as const).map(([d, t]) => <button key={d} class="btn" aria-label={['right', 'down', 'left', 'up'][d]} onPointerDown={(e) => { e.preventDefault(); if (!lk.demo) { stopWalk(); step(d); } }}>{t}</button>)}
        <button class="btn" aria-label="undo" onPointerDown={(e) => { e.preventDefault(); undo(); }}>↶</button>
        <button class="btn" aria-label="restart" onPointerDown={(e) => { e.preventDefault(); restart(); }}>⟲</button>
      </div>
    </>
  );
}

function Godown({ sfx, onEnd }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ best: {}, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const firstOpen = () => { const k = LEVELS.findIndex((_, i) => !prog.best[i]); return k < 0 ? 0 : k; };
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [lv, setLv] = useState(firstOpen);
  const [run, setRun] = useState(0);
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__gd = { play: (i: number) => { setLv(i); setRun((n) => n + 1); setScreen('play'); } }; } catch { /* storage may be off */ }
  const solvedLv = (i: number, r: Best) => {
    const p = disk.get<Prog>(SAVE, { best: {} }), before = Object.keys(p.best ?? {}).length, old = p.best?.[i];
    const keep = !old || r.pushes < old.pushes || (r.pushes === old.pushes && r.moves < old.moves) ? r : old;
    const next: Prog = { best: { ...(p.best ?? {}), [i]: keep } };
    disk.set(SAVE, next); setProgS(next);
    const all = Object.keys(next.best).length;
    if (all === LEVELS.length && before < LEVELS.length) {
      const stars = LEVELS.filter((L, k) => next.best[k]?.pushes <= L.par).length;
      setTimeout(() => onEnd({ won: true, score: stars, text: `Every bay in every godown filled — all ${LEVELS.length} levels, ${stars} of them in the fewest pushes.` }), 1800);
    }
  };
  if (screen === 'play') return <Play key={lv + ':' + run} index={lv} sfx={sfx} best={prog.best[lv]} onSolved={solvedLv} onLevels={() => setScreen('menu')} onNext={() => { setLv((i) => Math.min(LEVELS.length - 1, i + 1)); setRun((n) => n + 1); }} />;
  const done = Object.keys(prog.best).length, stars = LEVELS.filter((L, k) => prog.best[k] && prog.best[k].pushes <= L.par).length;
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="gd-menu">
        <h1 class="gd-title">GO<span>DOWN</span></h1>
        <p class="muted">You're the porter in a grain godown. Push every sack of grain onto a marked bay — but a sack can only be pushed, never pulled, and only one at a time. Push one into a corner and it's stuck there.</p>
        <div class="row" style={{ justifyContent: 'center', gap: '10px', margin: '6px 0 14px' }}>
          <button class="btn primary big" onClick={() => { setLv(firstOpen()); setRun((n) => n + 1); setScreen('play'); }}>{done ? `Continue · level ${firstOpen() + 1}` : 'Start'}</button>
          <span class="muted">{done}/{LEVELS.length} solved · {stars} ★ in the fewest pushes</span>
        </div>
        {GROUPS.map((name, gi) => (
          <section key={name}>
            <h3 class="gd-group">{name}<span>{['two sacks', 'three sacks', 'three or four sacks', 'four or five sacks'][gi]}</span></h3>
            <div class="gd-levels">
              {LEVELS.slice(gi * 10, gi * 10 + 10).map((L, k) => {
                const i = gi * 10 + k, bst = prog.best[i];
                return (
                  <button key={i} class={'gd-lv' + (bst ? ' done' : '')} onClick={() => { setLv(i); setRun((n) => n + 1); setScreen('play'); }} title={bst ? `Best ${bst.pushes} pushes (fewest possible ${L.par})` : `Can be done in ${L.par} pushes`}>
                    <Mini i={i} />
                    <b>{i + 1}</b><span>{bst ? (bst.pushes <= L.par ? '★' : '✓') : ''}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <p class="hb-small">Arrow keys or WASD to walk and push (hold to keep going) · tap a square to walk there, tap a sack beside you to push it · swipe on a touch screen · U undo · R restart</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Godown,
  rules: `## Goal
Push every sack onto a marked bay. The level is done when each bay has a sack on it.

## Rules
* The porter walks up, down, left and right.
* Walking into a sack **pushes** it one square — if the square beyond it is clear.
* Sacks can't be pulled, and you can't push two at once.
* A sack pushed into a corner can never come out again, and one pushed against a wall can only slide along it. A red mark warns you when a sack is stuck; **undo** as far back as you need.

## Scoring
Every level shows the fewest pushes it can be done in. Match it for a ★. **Show me** plays a solution with the fewest pushes.

## Levels
Forty levels in four godowns — the Loading bay, the Grain store, the Cold store and the Spice godown — from two sacks up to five.

## Controls
Arrow keys or WASD (hold to keep walking) · tap a floor square to walk there · tap a sack next to the porter to push it · swipe on a touch screen · U, Z or Backspace undo · R restart · N next level.`,
};
export default game;
