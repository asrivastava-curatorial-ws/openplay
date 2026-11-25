/** Turbo Tracks — a top-down circuit racer: six circuits from a riverside park to a night street race
 *  round the docks, five computer rivals, nitro, drifting, a championship, quick races and time trials. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { engineLoop, type LoopSound } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { DRIVERS, POINTS, buildTrack, lapTime, newRace, rescue, step, type Controls, type Race } from './engine';
import { TRACKS } from './tracks';
import { View } from './view';

const SAVE = 'turbo-tracks:progress', STEP = 1 / 120;
interface Prog { best: Record<number, number>; cups: number; autoGas: boolean }
interface Cup { race: number; points: number[] }
type Mode = 'cup' | 'quick' | 'trial';
const SND: Record<string, [SfxName, number]> = { beep: ['tick', 0.8], go: ['chime', 0.7], lap: ['coin', 0.5], lastLap: ['chime', 0.6], finish: ['win', 0.7], crash: ['thud', 0.6], bump: ['thud', 0.35], nitro: ['whoosh', 0.6], rescue: ['pop', 0.5] };
const ord = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
const KEYS = { up: ['ArrowUp', 'w', 'W'], down: ['ArrowDown', 's', 'S'], left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], nitro: [' ', 'Shift', 'n', 'N'] };

function TrackShape({ i, size = 120 }: { i: number; size?: number }) {
  const d = useMemo(() => {
    const tr = buildTrack(TRACKS[i], 1), [x0, y0, x1, y1] = tr.box, s = size / Math.max(x1 - x0, y1 - y0);
    return { path: tr.pts.filter((_, k) => k % 4 === 0).map((p, k) => `${k ? 'L' : 'M'}${((p.x - x0) * s).toFixed(1)} ${((p.y - y0) * s).toFixed(1)}`).join('') + 'Z', w: (x1 - x0) * s, h: (y1 - y0) * s, sx: (tr.pts[0].x - x0) * s, sy: (tr.pts[0].y - y0) * s };
  }, [i, size]);
  return <svg width={d.w} height={d.h} viewBox={`0 0 ${d.w} ${d.h}`}><path d={d.path} fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" /><circle cx={d.sx} cy={d.sy} r="4" fill="#e5534b" /></svg>;
}

function RaceView({ track, laps, mode, diff, seed, sfx, autoGas, onDone, onQuit }: { track: number; laps: number; mode: Mode; diff: number; seed: number; sfx: GameProps['sfx']; autoGas: boolean; onDone(rc: Race): void; onQuit(): void }) {
  const rcRef = useRef<Race | null>(null);
  if (!rcRef.current) { const rc = newRace(track, laps, diff, seed); if (mode === 'trial') rc.cars = rc.cars.filter((c) => !c.ai); rcRef.current = rc; }
  const rc = rcRef.current;
  const you = rc.cars.find((c) => !c.ai)!;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const eng = useRef<LoopSound | null>(null);
  const touch = useRef<Controls>({ up: false, down: false, left: false, right: false, nitro: false });
  const st = useRef({ acc: 0, reported: false, usedTouch: false, hudT: 0, banner: '', bannerT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ place: you.place, lap: 0, t: 0, best: 0, nitro: 3, kmh: 0, wrong: false, count: 3, phase: rc.phase as string, last: '' });
  const keys = useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p);
    if ((k === 'r' || k === 'R') && rc.phase === 'race' && !you.finished) rescue(rc, you);
  });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    eng.current = engineLoop();
    const blur = () => setPaused(true);
    addEventListener('blur', blur);
    return () => { ro.disconnect(); eng.current?.stop(); removeEventListener('blur', blur); };
  }, []);
  const controls = (): Controls => {
    const k = keys.current, t = touch.current, has = (list: string[]) => list.some((x) => k.has(x));
    return { up: has(KEYS.up) || t.up || (st.usedTouch && autoGas && !t.down), down: has(KEYS.down) || t.down, left: has(KEYS.left) || t.left, right: has(KEYS.right) || t.right, nitro: has(KEYS.nitro) || t.nitro };
  };
  useLoop((dt, now) => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;
    if (!view.current) view.current = new View(rc.track, g);
    if (!paused) {
      st.acc += dt;
      const ctl = controls();
      while (st.acc >= STEP) { st.acc -= STEP; step(rc, STEP, ctl); }
      if (you.lost > 4) rescue(rc, you);
    }
    view.current.draw(g, c.width, c.height, rc, you, now, paused ? 0 : dt);
    for (const e of rc.events) {
      const s = SND[e]; if (s) sfx.play(s[0], s[1]);
      if (e === 'crash') view.current.shake = 0.3;
      if (e === 'lastLap' || e === 'lap' || e === 'finish') { st.banner = e === 'lastLap' ? 'FINAL LAP' : e === 'finish' ? (rc.cars.length > 1 ? `${ord(you.place).toUpperCase()} PLACE` : 'FINISHED') : `LAP ${Math.min(rc.laps, you.lap + 1)}`; st.bannerT = 2; }
    }
    rc.events.length = 0;
    st.bannerT -= dt;
    const sp = Math.hypot(you.vx, you.vy);
    eng.current?.set(paused ? 0 : 0.15 + Math.min(1.25, sp / 480) + you.thr * 0.1, rc.phase === 'done' ? 0.4 : 1);
    st.hudT -= dt;
    if (st.hudT <= 0) {
      st.hudT = 0.1;
      setHud({ place: you.place, lap: Math.min(rc.laps, Math.max(1, you.lap + 1)), t: rc.phase === 'count' ? 0 : you.finished || rc.t, best: you.best, nitro: you.nitro, kmh: Math.round(sp * 0.42), wrong: you.wrong > 0.8, count: Math.ceil(3 - rc.t), phase: rc.phase, last: st.bannerT > 0 ? st.banner : '' });
    }
    if (rc.phase === 'done' && !st.reported && rc.t - rc.doneAt > 1.2) { st.reported = true; onDone(rc); }
  });
  const hold = (k: keyof Controls) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); st.usedTouch = true; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; },
    onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault(),
  });
  const n = rc.cars.length;
  return (
    <>
      <div class="cg-hud tt-hud">
        {mode !== 'trial' && <span class="tt-pos">{ord(hud.place)}<i>/{n}</i></span>}
        <span>LAP <b>{hud.lap}</b>/{rc.laps}</span>
        <span>TIME <b>{lapTime(hud.t)}</b></span>
        {hud.best > 0 && <span>BEST <b>{lapTime(hud.best)}</b></span>}
        <span class="tt-nitro" title="Nitro">{Array.from({ length: 3 }, (_, i) => <i key={i} class={i < hud.nitro ? 'on' : ''} />)}</span>
        <span class="tt-speed"><b>{hud.kmh}</b> km/h</span>
      </div>
      <div class="cg-center tt-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas tt-canvas" />
        {hud.phase === 'count' && <div class="tt-big">{hud.count > 0 ? hud.count : 'GO!'}</div>}
        {hud.wrong && <div class="tt-banner warn">WRONG WAY</div>}
        {hud.last && <div class="tt-banner">{hud.last}</div>}
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Quit race</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>↑ or W accelerate · ↓ or S brake and reverse · ← → or A D steer · Space or Shift nitro (three per race) · R back on the road · P pause</p>
          </div></div>
        )}
      </div>
      <div class="pad tt-pad">
        <div class="tt-group">
          <button class="btn" aria-label="steer left" {...hold('left')}>◀</button>
          <button class="btn" aria-label="steer right" {...hold('right')}>▶</button>
        </div>
        <button class="btn ghost" aria-label="Pause" onClick={() => setPaused(true)}>II</button>
        <div class="tt-group">
          <button class="btn" aria-label="nitro" {...hold('nitro')}>NOS</button>
          <button class="btn" aria-label="brake" {...hold('down')}>BRAKE</button>
          {!autoGas && <button class="btn primary" aria-label="accelerate" {...hold('up')}>GAS</button>}
        </div>
      </div>
    </>
  );
}

function TurboTracks({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ best: {}, cups: 0, autoGas: true, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'race' | 'result' | 'cup'>('menu');
  const [mode, setMode] = useState<Mode>('cup');
  const [track, setTrack] = useState(0);
  const [laps, setLaps] = useState(3);
  const [cup, setCup] = useState<Cup | null>(null);
  const [last, setLast] = useState<Race | null>(null);
  const [run, setRun] = useState(0);
  const diff = level === 1 ? 0 : level === 3 ? 2 : 1;
  const save = (p: Prog) => { setProg(p); disk.set(SAVE, p); };
  const go = (m: Mode, t: number) => { setMode(m); setTrack(t); setRun((n) => n + 1); setScreen('race'); sfx.play('click', 0.5); };
  const done = (rc: Race) => {
    setLast(rc);
    const you = rc.cars.find((c) => !c.ai)!;
    const p: Prog = { ...prog, best: { ...prog.best } };
    if (you.best && (!p.best[track] || you.best < p.best[track])) p.best[track] = you.best;
    if (mode === 'cup' && cup) {
      const pts = cup.points.slice();
      for (const c of rc.cars) pts[c.id] += POINTS[c.place - 1] ?? 0;
      const nc = { race: cup.race, points: pts };
      setCup(nc);
      if (cup.race === TRACKS.length - 1) {
        const rank = pts.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]), won = rank[0][1] === 0;
        if (won) p.cups++;
        onEnd({ won, score: pts[0], text: won ? `Champion with ${pts[0]} points!` : `You finished the championship ${ord(rank.findIndex((r) => r[1] === 0) + 1)} with ${pts[0]} points.` });
      }
    } else if (mode === 'quick') onEnd({ won: you.place === 1, score: Math.max(0, 7 - you.place) * 10, text: `${ord(you.place)} at ${TRACKS[track].name}.` });
    save(p);
    setScreen('result');
  };
  if (screen === 'race') return <RaceView key={run} track={track} laps={mode === 'cup' ? TRACKS[track].laps : laps} mode={mode} diff={diff} seed={seed + run * 31} sfx={sfx} autoGas={prog.autoGas} onDone={done} onQuit={() => setScreen('menu')} />;
  if (screen === 'result' && last) {
    const rank = [...last.cars].sort((a, b) => a.place - b.place), you = last.cars.find((c) => !c.ai)!;
    const cupOver = mode === 'cup' && cup && cup.race === TRACKS.length - 1;
    return (
      <div class="cg-center" style={{ overflowY: 'auto' }}><div class="panel center tt-panel">
        <h2 style={{ color: mode === 'trial' || you.place === 1 ? 'var(--ok)' : undefined }}>{mode === 'trial' ? 'Time trial' : you.finished ? `You finished ${ord(you.place)}` : 'Race over'}</h2>
        <p class="muted">{TRACKS[track].name} · {last.laps} laps{you.best ? ` · your best lap ${lapTime(you.best)}` : ''}{prog.best[track] === you.best && you.best ? ' — a track record!' : ''}</p>
        <table class="tt-table"><thead><tr><th>#</th><th>Driver</th><th>Time</th><th>Best lap</th>{mode === 'cup' && <th>Pts</th>}</tr></thead><tbody>
          {rank.map((c) => <tr key={c.id} class={c.ai ? '' : 'you'}><td>{c.place}</td><td><i class="tt-dot" style={{ background: c.color }} />{c.name}</td><td>{c.finished ? lapTime(c.finished) : '—'}</td><td>{c.best ? lapTime(c.best) : '—'}</td>{mode === 'cup' && <td>+{POINTS[c.place - 1] ?? 0}</td>}</tr>)}
        </tbody></table>
        {mode === 'cup' && cup && (
          <>
            <h3 style={{ marginTop: '10px' }}>{cupOver ? 'Final standings' : `Championship after race ${cup.race + 1} of ${TRACKS.length}`}</h3>
            <table class="tt-table"><tbody>
              {cup.points.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]).map(([p, i], k) => <tr key={i} class={i === 0 ? 'you' : ''}><td>{k + 1}</td><td><i class="tt-dot" style={{ background: DRIVERS[i][1] }} />{DRIVERS[i][0]}</td><td>{p} pts</td></tr>)}
            </tbody></table>
          </>
        )}
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          {mode === 'cup' && cup && !cupOver && <button class="btn primary" onClick={() => { const nc = { ...cup, race: cup.race + 1 }; setCup(nc); go('cup', nc.race); }}>Next: {TRACKS[cup.race + 1].name}</button>}
          {mode !== 'cup' && <button class="btn primary" onClick={() => go(mode, track)}>Race again</button>}
          <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
        </div>
      </div></div>
    );
  }
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title">TURBO<span>TRACKS</span></h1>
        <div class="seg tt-modes">
          {(['cup', 'quick', 'trial'] as Mode[]).map((m) => <button key={m} class={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'cup' ? 'Championship' : m === 'quick' ? 'Quick race' : 'Time trial'}</button>)}
        </div>
        {mode === 'cup' ? (
          <div class="tt-cup">
            <p class="muted">Six races, one on each circuit. Points for the top six: {POINTS.join(', ')}. {prog.cups > 0 ? `You have won the championship ${prog.cups} ${prog.cups === 1 ? 'time' : 'times'}.` : ''}</p>
            <div class="tt-strip">{TRACKS.map((t, i) => <div key={i} class="tt-mini"><TrackShape i={i} size={70} /><span>{i + 1}. {t.name}</span></div>)}</div>
            <button class="btn primary big" onClick={() => { setCup({ race: 0, points: [0, 0, 0, 0, 0, 0] }); go('cup', 0); }}>Start the championship</button>
          </div>
        ) : (
          <>
            <div class="tt-tracks">
              {TRACKS.map((t, i) => (
                <button key={i} class={`tt-track${track === i ? ' on' : ''}`} onClick={() => setTrack(i)}>
                  <TrackShape i={i} />
                  <b>{t.name}</b><span>{t.place}</span>
                  {prog.best[i] ? <i>Best lap {lapTime(prog.best[i])}</i> : null}
                </button>
              ))}
            </div>
            <div class="row" style={{ justifyContent: 'center', alignItems: 'center', gap: '10px' }}>
              <span class="muted">Laps</span>
              <div class="seg">{[2, 3, 5].map((n) => <button key={n} class={laps === n ? 'on' : ''} onClick={() => setLaps(n)}>{n}</button>)}</div>
              <button class="btn primary big" onClick={() => go(mode, track)}>{mode === 'trial' ? 'Start the clock' : 'Race'}</button>
            </div>
          </>
        )}
        <label class="tt-auto"><input type="checkbox" checked={prog.autoGas} onChange={(e) => save({ ...prog, autoGas: (e.target as HTMLInputElement).checked })} /> Accelerate by itself on touch screens</label>
        <p class="hb-small">↑ / W accelerate · ↓ / S brake · ← → / A D steer · Space or Shift nitro · R back on the road · P pause</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: TurboTracks,
  rules: `## Goal
Race five computer drivers round six circuits. Finish first — or win the championship over all six races.

## Driving
* The car drifts when you turn hard at speed; the grass, sand or snow beside the road slows you down and has less grip.
* On **Snowy Pass** the pale blue patches are ice: almost no grip at all.
* **Nitro** gives a burst of speed. You have three per race — save them for the straights.
* Bump the other cars out of the way, but hitting walls, buildings, trees and tyre stacks hurts your speed.
* Lost or stuck? Press **R** to be put back on the road.

## Modes
**Championship** — six races; points 10, 6, 4, 3, 2, 1 for the first six places. **Quick race** — pick a circuit and the number of laps. **Time trial** — just you and the clock, chasing your best lap.

## Controls
↑ / W accelerate · ↓ / S brake and reverse · ← → / A D steer · Space or Shift nitro · R back on the road · P pause. On a touch screen use the buttons; the car can accelerate by itself.

The computer drivers get faster with the level in Settings.`,
};
export default game;
