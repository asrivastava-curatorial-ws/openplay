/** Bhoot Chase — eat every laddoo in the maze while four bhoots hunt you; light a diya to turn the tables. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { beep, type SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { GHOSTS, newGame, step, type Dir, type Game, type Ghost } from './engine';
import { MAZES } from './mazes';
import { View, bhoot, treat } from './view';

const SAVE = 'bhoot-chase:progress', STEP = 1 / 120;
interface Prog { hi: number; reached: number }
const STARTS = [{ level: 1, maze: 0 }, { level: 3, maze: 1 }, { level: 6, maze: 2 }, { level: 10, maze: 3 }];
const KEYDIR: Record<string, Dir> = { ArrowUp: 0, w: 0, W: 0, ArrowLeft: 1, a: 1, A: 1, ArrowDown: 2, s: 2, S: 2, ArrowRight: 3, d: 3, D: 3 };
const SND: Record<string, [SfxName, number]> = { power: ['power', 0.5], eatGhost: ['pop', 0.6], die: ['lose', 0.6], fruit: ['coin', 0.5], extra: ['win', 0.6], clear: ['chime', 0.6], fruitShow: ['tick', 0.3] };
const JINGLE = [523, 587, 659, 784, 880, 784, 659, 784, 1047, 880, 784, 659, 587, 659, 523];

function useFit(box: { current: HTMLDivElement | null }, ref: { current: HTMLCanvasElement | null }) {
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 400, h = el.clientHeight || 500; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
}

function Play({ start, diff, seed, sfx, hi, onOver, onQuit }: { start: number; diff: number; seed: number; sfx: GameProps['sfx']; hi: number; onOver(g: Game): void; onQuit(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(diff, seed, start);
  const g = gRef.current;
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__bc = g; } catch { /* storage may be off */ }
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, want: null as Dir | null, swipe: null as null | { x: number; y: number }, chomp: 0, siren: 0, reported: false, jingle: false }).current;
  const [paused, setPaused] = useState(false);
  useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((v) => !v); else if (k in KEYDIR) st.want = KEYDIR[k]; });
  useFit(box, ref);
  useEffect(() => {
    // the tune while Gappu gets READY
    const ids = JINGLE.map((f, i) => setTimeout(() => beep(f, 0.18, 0.06), 200 + i * 210));
    return () => ids.forEach(clearTimeout);
  }, []);
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt;
      while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, st.want); }
      for (const e of g.events) {
        if (e === 'dot') { st.chomp ^= 1; beep(st.chomp ? 520 : 660, 0.05, 0.035); continue; }
        const s = SND[e]; if (s) sfx.play(s[0], s[1]);
      }
      g.events.length = 0;
      // a low wail while the bhoots are frightened
      if (g.frightT > 0 && g.phase === 'play') { st.siren -= dt; if (st.siren <= 0) { st.siren = 0.2; beep(g.frightT % 0.4 < 0.2 ? 250 : 310, 0.12, 0.025); } }
      if (g.phase === 'over' && g.phaseT > 1.5 && !st.reported) { st.reported = true; onOver(g); }
    }
    view.draw(ctx, c.width, c.height, g, hi, now);
  });
  // swipe or drag anywhere to steer
  const down = (e: PointerEvent) => { st.swipe = { x: e.clientX, y: e.clientY }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent) => {
    const s = st.swipe;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) < 18) return;
    st.want = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : dy < 0 ? 0 : 2;
    st.swipe = { x: e.clientX, y: e.clientY };
  };
  const up = () => { st.swipe = null; };
  return (
    <>
      <div class="cg-hud bc-hud">
        <span>{MAZES[g.mazeIdx].name}</span>
        <span style={{ flex: 1 }} />
        <button class="btn ghost" onClick={() => setPaused(true)} aria-label="Pause">II</button>
      </div>
      <div class="cg-center bc-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={ref} class="bc-canvas" />
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Leave</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Arrows or WASD steer — press a turn early and Gappu takes it at the next corner · swipe on a touch screen · P pause</p>
          </div></div>
        )}
      </div>
    </>
  );
}

/** each bhoot in the cast list, drawn exactly as in play */
function Portrait({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, 64, 64);
    const gh = { id, mode: 'out', dir: 2, x: 0, y: 0, acc: 0, fright: false, reverse: false, dots: 0, homeX: 0, bob: 0 } as Ghost;
    bhoot(g, gh, 32, 36, 21, 0.3, 'none');
  }, [id]);
  return <canvas ref={ref} width={64} height={64} class="bc-face" />;
}

function BhootChase({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ hi: 0, reached: 1, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [start, setStart] = useState(1);
  const [run, setRun] = useState(0);
  const save = (p: Prog) => { setProg(p); disk.set(SAVE, p); };
  const over = (g: Game) => {
    save({ hi: Math.max(prog.hi, g.score), reached: Math.max(prog.reached, g.level) });
    onEnd({ won: false, score: g.score, text: `You reached level ${g.level} (${MAZES[g.mazeIdx].name}) with ${g.score} points.` });
  };
  if (screen === 'play') return <Play key={run} start={start} diff={level - 1} seed={seed + run * 131} sfx={sfx} hi={prog.hi} onOver={over} onQuit={() => setScreen('menu')} />;
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title bc-title">BHOOT<span>CHASE</span></h1>
        <p class="muted">Eat every laddoo in the maze. Four bhoots are out tonight — light a diya and chase them back to their haveli.</p>
        <div class="bc-cast">
          {GHOSTS.map((gh, i) => <div key={gh.name} class="bc-member"><Portrait id={i} /><b style={{ color: gh.col }}>{gh.name}</b><span>{gh.nick}</span></div>)}
        </div>
        <div class="field"><label>Start at</label><div class="seg">{STARTS.map((s) => <button key={s.level} class={start === s.level ? 'on' : ''} disabled={prog.reached < s.level} onClick={() => setStart(s.level)}>{MAZES[s.maze].name}{s.level > 1 ? ` (${s.level})` : ''}</button>)}</div></div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play</button>
        <p class="hb-small">High score {prog.hi} · Arrows or WASD (or swipe) to steer · a turn pressed early is taken at the next corner · P pause</p>
        <div class="bc-treats">{[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <TreatIcon key={k} k={k} />)}</div>
      </div>
    </div>
  );
}
function TreatIcon({ k }: { k: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = ref.current?.getContext('2d'); if (g) { g.clearRect(0, 0, 36, 36); treat(g, k, 18, 18, 13); } }, [k]);
  return <canvas ref={ref} width={36} height={36} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: BhootChase,
  rules: `## Goal
Steer Gappu round the maze and eat every **laddoo**. Clear the maze and the next level begins — faster, with less time to turn the tables. You start with three lives (five on easy) and earn one more at 10,000 points.

## The bhoots
Four bhoots haunt the maze, and each hunts its own way:
* **Vetal** (red) comes straight for you — and speeds up when only a few laddoos are left.
* **Chudail** (pink) aims a few tiles ahead of you to cut you off.
* **Brahmarakshas** (cyan) works with Vetal, coming at you from the other side.
* **Munjya** (orange) chases from far away but loses its nerve up close and wanders off to its corner.

Every so often they all give up the chase for a few seconds and drift to their corners — a moment to breathe.

## Diyas
Eat a flickering **diya** and the bhoots turn blue and flee. Catch them for 200, 400, 800 and 1,600 points; their eyes fly back to the haveli to be made whole again. When they start to flash, they're about to recover.

## Treats
Twice in each maze a treat appears under the haveli — a mango, a jalebi, a samosa and more as you go — worth 100 to 5,000 points if you reach it in time.

## The mazes
Haveli, Bazaar, Ghat (with two tunnels) and Mandir. The tunnels at the sides carry you across the maze, and slow the bhoots down.

## Controls
Arrows or WASD. Press a turn a little before a corner and Gappu takes it as soon as he can. On a touch screen, swipe in the direction to go. P pauses.`,
};
export default game;
