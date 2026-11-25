/** Swarm Strike — a vertically scrolling shoot-'em-up: fly through five stages of space insects,
 *  power up the main gun, pick a side weapon (spread shot, laser or homing missiles) and bring down
 *  the giant insect boss at the end of each stage. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { H, W, autopilot, continueGame, newGame, step, type Game, type Input } from './engine';
import { STAGES } from './stages';
import { Renderer } from './view';

const SAVE = 'swarm-strike:progress', STEP = 1 / 120;
interface Prog { hi: number; reached: number; auto: boolean }
const SND: Record<string, [SfxName, number]> = {
  shot: ['shoot', 0.1], missile: ['whoosh', 0.18], laser: ['zap', 0.14], hit: ['tick', 0.2], kill: ['pop', 0.35], bigkill: ['boom', 0.55], bossdie: ['boom', 1], item: ['coin', 0.4], medal: ['coin', 0.5],
  power: ['power', 0.6], bomb: ['boom', 0.9], die: ['lose', 0.6], shield: ['bounce', 0.5], warning: ['siren', 0.5], extend: ['win', 0.6], over: ['lose', 0.7], charge: ['whoosh', 0.4], beam: ['zap', 0.6],
};
const DIRS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1], A: [-1, 0], D: [1, 0], W: [0, -1], S: [0, 1] };
const FIRE = new Set(['z', 'Z', ' ', 'j', 'J', 'Control']);
const BOMB = new Set(['x', 'X', 'k', 'K', 'b', 'B', 'Enter']);

/** a canvas that fills its box and keeps the device pixel ratio */
function useFit(box: { current: HTMLDivElement | null }, ref: { current: HTMLCanvasElement | null }) {
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || W, h = el.clientHeight || H; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
}

function Play({ stage, prev, diff, auto, seed, sfx, onClear, onOver, onQuit }: { stage: number; prev?: Game; diff: number; auto: boolean; seed: number; sfx: GameProps['sfx']; onClear(g: Game): void; onOver(g: Game): void; onQuit(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(stage, diff, seed + stage * 101, prev);
  const g = gRef.current;
  // the screenshot tour can reach the game when this flag is set
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__ssGame = g; } catch { /* storage may be off */ }
  const rRef = useRef<Renderer | null>(null);
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, reported: false, drag: { x: 0, y: 0 }, touching: 0, bombTap: false, last: null as null | { x: number; y: number }, overT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [count, setCount] = useState(9);
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useFit(box, ref);
  const scale = () => { const c = ref.current!; return Math.min(c.clientWidth / W, c.clientHeight / H) || 1; };
  const input = (): Input => {
    let dx = 0, dy = 0, fire = auto, bomb = st.bombTap;
    for (const k of keys.current) { const d = DIRS[k]; if (d) { dx += d[0]; dy += d[1]; } if (FIRE.has(k)) fire = true; if (BOMB.has(k)) bomb = true; }
    if (st.touching) fire = true;
    const drag = { x: st.drag.x, y: st.drag.y };
    st.drag.x = 0; st.drag.y = 0;
    return { dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)), fire, bomb, focus: keys.current.has('Shift'), drag };
  };
  useLoop((dt, now) => {
    const c = ref.current;
    if (!c) return;
    const frozen = paused || over;
    if (!frozen) {
      st.acc += dt;
      const inp = input();
      let first = true;
      while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, first ? inp : { ...inp, drag: undefined }); first = false; }
      st.bombTap = false;
    }
    const ctx = c.getContext('2d');
    if (ctx) { if (!rRef.current) rRef.current = new Renderer(STAGES[stage].theme); rRef.current.draw(ctx, c.width, c.height, g, now, frozen ? 0 : dt); }
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
    g.events.length = 0;
    if (g.phase === 'clear' && g.phaseT > 4.6 && !st.reported) { st.reported = true; onClear(g); }
    if (g.phase === 'over' && !over && g.phaseT > 1.2) { setOver(true); st.overT = 9.99; setCount(9); }
    if (over) { st.overT -= dt; const n = Math.max(0, Math.ceil(st.overT) - 1); if (n !== count) setCount(n); if (st.overT <= 0 && !st.reported) { st.reported = true; onOver(g); } }
  });
  // touch and mouse: drag anywhere to fly the ship; it moves as far as your finger does
  const down = (e: PointerEvent) => { if (paused || over) return; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); st.touching++; st.last = { x: e.clientX, y: e.clientY }; };
  const move = (e: PointerEvent) => { if (!st.last) return; const s = scale() / 1.35; st.drag.x += (e.clientX - st.last.x) / s; st.drag.y += (e.clientY - st.last.y) / s; st.last = { x: e.clientX, y: e.clientY }; };
  const up = () => { st.touching = Math.max(0, st.touching - 1); if (!st.touching) st.last = null; };
  const cont = () => { if (continueGame(g)) { setOver(false); st.reported = false; } };
  return (
    <>
      <div class="cg-center ss-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas ss-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
        <div class="ss-buttons">
          <button class="btn ghost" aria-label="Pause" onClick={() => setPaused(true)}>II</button>
          <button class="btn ss-bomb" aria-label="Bomb" onPointerDown={(e) => { e.stopPropagation(); st.bombTap = true; }}>BOMB</button>
        </div>
        {paused && !over && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Title screen</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Arrows or WASD fly · Z, Space or J fire (or turn on auto-fire) · X, K or Enter bomb · hold Shift to fly slowly · P pause. On a touch screen drag anywhere to fly — the guns fire while you touch.</p>
          </div></div>
        )}
        {over && (
          <div class="overlay"><div class="panel center ss-panel">
            <h2 style={{ color: '#ff7b72' }}>Game over</h2>
            <p>Score <b>{g.score}</b></p>
            {g.continues > 0 ? (
              <>
                <p class="muted">Continue? Your score starts again from zero. {g.continues} {g.continues === 1 ? 'continue' : 'continues'} left.</p>
                <div class="ss-count">{count}</div>
                <div class="row" style={{ justifyContent: 'center' }}>
                  <button class="btn primary" onClick={cont}>Continue</button>
                  <button class="btn ghost" onClick={() => { if (!st.reported) { st.reported = true; onOver(g); } }}>Give up</button>
                </div>
              </>
            ) : <button class="btn primary" onClick={() => { if (!st.reported) { st.reported = true; onOver(g); } }}>OK</button>}
          </div></div>
        )}
      </div>
    </>
  );
}

function Title({ prog, onStart, onAuto }: { prog: Prog; onStart(i: number): void; onAuto(v: boolean): void }) {
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const demo = useRef<{ g: Game; r: Renderer } | null>(null);
  useFit(box, ref);
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!demo.current) { const g = newGame(0, 1, 99); g.ship.power = 3; g.ship.sub = 'M'; g.ship.subLv = 2; demo.current = { g, r: new Renderer('orbit') }; }
    const d = demo.current;
    for (let i = 0; i < 2; i++) step(d.g, dt / 2, autopilot(d.g));
    d.g.events.length = 0;
    if (d.g.phase === 'over' || d.g.phase === 'clear' || d.g.t > 60) { const g = newGame(Math.floor(Math.random() * 2), 1, Math.floor(Math.random() * 1e6)); g.ship.power = 3; demo.current = { g, r: new Renderer(STAGES[g.stage].theme) }; }
    d.r.draw(ctx, c.width, c.height, d.g, now, dt, false);
  });
  return (
    <div class="cg-center ss-stage" ref={box}>
      <canvas ref={ref} class="cg-canvas ss-canvas" style={{ opacity: 0.55 }} />
      <div class="ss-title">
        <h1>SWARM<br />STRIKE</h1>
        <p>The insect armada is coming. Five stages. Five giant bugs. One ship.</p>
        <div class="col" style={{ gap: '8px', alignItems: 'center' }}>
          <button class="btn primary big" onClick={() => onStart(0)}>Start</button>
          {prog.reached > 0 && <div class="ss-stages">{STAGES.map((s, i) => <button key={i} class="btn" disabled={i > prog.reached} onClick={() => onStart(i)}>{i + 1}. {i <= prog.reached ? s.name : '???'}</button>)}</div>}
          <label class="ss-auto"><input type="checkbox" checked={prog.auto} onChange={(e) => onAuto((e.target as HTMLInputElement).checked)} /> Auto-fire</label>
          {prog.hi > 0 && <p class="ss-hi">HIGH SCORE {String(prog.hi).padStart(8, '0')}</p>}
        </div>
      </div>
    </div>
  );
}

function SwarmStrike({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ hi: 0, reached: 0, auto: true, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'title' | 'play' | 'end'>('title');
  const [stage, setStage] = useState(0);
  const [prev, setPrev] = useState<Game | undefined>(undefined);
  const [result, setResult] = useState<{ won: boolean; score: number; stage: number } | null>(null);
  const [run, setRun] = useState(0);
  const diff = level === 1 ? 0.75 : level === 3 ? 1.3 : 1;
  const save = (p: Prog) => { setProg(p); disk.set(SAVE, p); };
  const start = (i: number, carry?: Game) => { setStage(i); setPrev(carry); setRun((n) => n + 1); setScreen('play'); };
  const finish = (won: boolean, g: Game) => {
    const p = { ...prog, hi: Math.max(prog.hi, g.score), reached: Math.max(prog.reached, won ? STAGES.length - 1 : g.stage) };
    save(p); setResult({ won, score: g.score, stage: g.stage }); setScreen('end');
    onEnd({ won, score: g.score, text: won ? 'The Hive Mind is destroyed and the swarm scatters across the stars.' : `Shot down in stage ${g.stage + 1}, ${STAGES[g.stage].name}.` });
  };
  const clear = (g: Game) => {
    if (g.stage === STAGES.length - 1) { finish(true, g); return; }
    save({ ...prog, hi: Math.max(prog.hi, g.score), reached: Math.max(prog.reached, g.stage + 1) });
    start(g.stage + 1, g);
  };
  if (screen === 'play') return <Play key={run} stage={stage} prev={prev} diff={diff} auto={prog.auto} seed={seed} sfx={sfx} onClear={clear} onOver={(g) => finish(false, g)} onQuit={() => setScreen('title')} />;
  if (screen === 'end' && result) {
    return (
      <div class="cg-center"><div class="panel center ss-panel">
        <h2 style={{ color: result.won ? 'var(--ok)' : '#ff7b72' }}>{result.won ? 'The swarm is destroyed!' : 'Game over'}</h2>
        <p class="muted">{result.won ? 'All five stages cleared.' : `You reached stage ${result.stage + 1}: ${STAGES[result.stage].name}.`}</p>
        <p style={{ fontSize: '20px' }}>Score <b>{result.score}</b>{result.score >= prog.hi && result.score > 0 ? ' — a new high score!' : ''}</p>
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          {!result.won && result.stage > 0 && <button class="btn primary" onClick={() => start(result.stage)}>Try stage {result.stage + 1} again</button>}
          <button class={`btn${result.won || result.stage === 0 ? ' primary' : ''}`} onClick={() => start(0)}>Play from stage 1</button>
          <button class="btn ghost" onClick={() => setScreen('title')}>Title screen</button>
        </div>
      </div></div>
    );
  }
  return <Title prog={prog} onStart={(i) => start(i)} onAuto={(v) => save({ ...prog, auto: v })} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: SwarmStrike,
  rules: `## Goal
Fly through five stages — Lunar Orbit, the Asteroid Belt, the Hive Moon, the Burrows and the Queen's Nest — and destroy the giant insect waiting at the end of each.

## Weapons
* **Main gun** — red **P** capsules power it up, five levels from two streams to a wide fan.
* **Side weapon** — coloured orbs: **S** spread shot (orange), **L** laser that burns through everything in a line (blue), **M** homing missiles (green). Collect the same colour again to level it up to 3; a different colour swaps the weapon.
* **Bombs** — clear every bullet on the screen, hurt everything and keep you safe for a moment.
* **Shield** — takes one hit for you.

Big carrier bugs and the brutes in the middle of stages drop power-ups. Destroy a whole formation for a **medal**: each medal is worth more than the last (100, 200, 500 … 5000) until you lose a ship. Fly to the top of the screen to pull every item towards you.

## Getting hit
Your ship's weak spot is the small dot in its middle — bullets have to hit that. Losing a ship costs one level of main-gun power and one level of the side weapon (you can pick them up again). Extra ships come at 50 000 and 150 000 points and every 150 000 after that. When the last ship is lost you may continue three times; the score starts again.

## Bosses
**Hornet Queen**, **Ironshell** (it charges!), **The Widow**, the **Mantis Empress** (watch for the dotted line — a laser follows) and the **Hive Mind**, whose core is protected while its four pods are alive.

## Controls
Arrows or WASD fly · Z, Space or J fire (auto-fire is on unless you turn it off) · X, K or Enter bomb · hold Shift to fly slowly · P pause. On a touch screen, drag anywhere to fly; the BOMB button is at the bottom.

The difficulty follows the level setting in Settings.`,
};
export default game;
