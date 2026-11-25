/** Sun Temple — fire marbles from the chariot wheel into the rolling chain; three of a colour vanish. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { beep, type SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { H, LEVELS, TRACKS, W, aimAt, danger, fire, newGame, step, swap, type Game } from './engine';
import { View, wheel } from './view';

const SAVE = 'sun-temple:progress', STEP = 1 / 120;
interface Prog { hi: number; reached: number }
const SND: Record<string, [SfxName, number]> = { shoot: ['shoot', 0.25], swap: ['tick', 0.3], insert: ['place', 0.3], miss: ['whoosh', 0.1], power: ['power', 0.5], lose: ['lose', 0.6], clear: ['win', 0.6], level: ['chime', 0.4] };

function useFit(box: { current: HTMLDivElement | null }, ref: { current: HTMLCanvasElement | null }) {
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 600, h = el.clientHeight || 400; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
}

function Play({ start, diff, seed, sfx, hi, onOver, onQuit, onReach }: { start: number; diff: number; seed: number; sfx: GameProps['sfx']; hi: number; onOver(g: Game): void; onQuit(): void; onReach(level: number, score: number): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(diff, seed, start);
  const g = gRef.current;
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__st = { g, fire: () => fire(g), aim: (x: number, y: number) => aimAt(g, x, y), step: (s: number) => { for (let k = 0; k < s * 120; k++) step(g, STEP); g.events.length = 0; } }; } catch { /* storage may be off */ }
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, reported: false, warn: 0, keyAim: 0, lvl: -1, sig: '' }).current;
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);
  const keys = useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((v) => !v);
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Enter') fire(g);
    else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'x' || k === 'X') swap(g);
  });
  useFit(box, ref);
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      const k = keys.current, l = k.has('ArrowLeft') || k.has('a') || k.has('A'), r = k.has('ArrowRight') || k.has('d') || k.has('D');
      if (l || r) g.aim += (r ? 1 : -1) * dt * 2.6;
      st.acc += dt;
      let n = 0;
      while (st.acc >= STEP && n++ < 12) { st.acc -= STEP; step(g, STEP); }
      for (const e of g.events) {
        if (e === 'match' || e === 'combo') { const lv = Math.min(6, g.combo); beep(520 + lv * 110, 0.12, 0.08); if (e === 'combo') setTimeout(() => beep(760 + lv * 120, 0.14, 0.07), 90); continue; }
        const s = SND[e]; if (s) sfx.play(s[0], s[1]);
      }
      g.events.length = 0;
      // a warning knell as the chain nears the sanctum
      const dz = danger(g);
      if (dz > 0.8 && g.phase === 'play') { st.warn -= dt; if (st.warn <= 0) { st.warn = 0.9 - (dz - 0.8) * 2.5; beep(220, 0.18, 0.06); } }
      if (g.level !== st.lvl) { st.lvl = g.level; onReach(g.level + g.cycle * LEVELS.length, g.score); }
      if (g.phase === 'over' && !st.reported && g.phaseT > 1) { st.reported = true; onOver(g); setTick((t) => t + 1); }
      // the bar above only redraws when something on it changes
      const sig = `${g.score}|${g.lives}|${g.level}|${g.cycle}|${Math.round((g.spawned / g.quota) * 60)}`;
      if (sig !== st.sig) { st.sig = sig; setTick((t) => t + 1); }
    }
    view.draw(ctx, c.width, c.height, g, now);
  });
  const pt = (e: PointerEvent) => { const c = ref.current!, r = c.getBoundingClientRect(), dpr = c.width / r.width; return view.toWorld((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr); };
  const move = (e: PointerEvent) => { if (paused) return; const p = pt(e); aimAt(g, p.x, p.y); };
  const down = (e: PointerEvent) => {
    if (paused) return;
    if (e.button === 2) { swap(g); return; }
    const p = pt(e), [sx, sy] = g.track.shooter;
    // a tap on the wheel itself swaps the marbles; anywhere else aims and fires
    if (Math.hypot(p.x - sx, p.y - sy) < 48) { swap(g); return; }
    aimAt(g, p.x, p.y); fire(g);
  };
  const reached = g.spawned / g.quota;
  return (
    <>
      <div class="cg-hud stp-hud">
        <span class="stp-lv">{g.cycle ? `${g.cycle + 1}·` : ''}{g.level + 1}. {g.track.name}</span>
        <span class="stp-bar" title="How much of the chain has come out"><i style={{ width: `${Math.round(reached * 100)}%` }} /></span>
        <span class="stp-lives">{'◎'.repeat(Math.max(0, g.lives))}</span>
        <span style={{ flex: 1 }} />
        <span class="stp-score">{g.score}<i> / {Math.max(hi, g.score)}</i></span>
        <button class="btn ghost" onClick={() => swap(g)} title="Swap marbles (right-click, S or ↓)">⇄</button>
        <button class="btn ghost" onClick={() => setPaused(true)} aria-label="Pause">II</button>
      </div>
      <div class="cg-center stp-stage" ref={box} onPointerMove={move} onPointerDown={down} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={ref} class="stp-canvas" />
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}><button class="btn primary" onClick={() => setPaused(false)}>Resume</button><button class="btn ghost" onClick={onQuit}>Leave</button></div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Aim with the mouse and click to fire · right-click swaps the two marbles · on a touch screen tap where to fire and tap the wheel to swap · keys: ← → aim, ↑ or Space fire, ↓ swap · P pause</p>
          </div></div>
        )}
        {g.phase === 'over' && st.reported && (
          <div class="overlay"><div class="panel center">
            <h2>The chain reached the sanctum</h2>
            <p>Score <b>{g.score}</b> · track {g.level + 1 + g.cycle * LEVELS.length}</p>
            <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={onQuit}>Tracks</button></div>
          </div></div>
        )}
      </div>
    </>
  );
}

function Thumb({ i }: { i: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, x = c?.getContext('2d');
    if (!c || !x) return;
    const T = TRACKS[LEVELS[i].track], s = c.width / W;
    x.fillStyle = '#c28a55'; x.fillRect(0, 0, c.width, c.height);
    x.save(); x.scale(s, s); x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = '#8a6239'; x.lineWidth = 44; x.beginPath(); T.pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
    x.strokeStyle = '#5c3d22'; x.lineWidth = 28; x.stroke();
    const e = T.pts[T.pts.length - 1]; x.fillStyle = '#d4a017'; x.beginPath(); x.arc(e[0], e[1], 34, 0, Math.PI * 2); x.fill();
    wheel(x, T.shooter[0], T.shooter[1], 50, -Math.PI / 2);
    x.restore();
  }, [i]);
  return <canvas ref={ref} width={260} height={169} />;
}

function SunTemple({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ hi: 0, reached: 0, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [start, setStart] = useState(0);
  const [run, setRun] = useState(0);
  const save = (p: Prog) => { setProgS(p); disk.set(SAVE, p); };
  const reach = (lv: number, score: number) => { const p = disk.get<Prog>(SAVE, prog); if (lv > (p.reached ?? 0) || score > (p.hi ?? 0)) save({ hi: Math.max(p.hi ?? 0, score), reached: Math.min(LEVELS.length - 1, Math.max(p.reached ?? 0, lv)) }); };
  const over = (g: Game) => {
    const total = g.level + g.cycle * LEVELS.length;
    save({ hi: Math.max(prog.hi, g.score), reached: Math.min(LEVELS.length - 1, Math.max(prog.reached, total)) });
    onEnd({ won: total >= LEVELS.length, score: g.score, text: total >= LEVELS.length ? `All eight tracks cleared and on into round ${g.cycle + 1}, with ${g.score} points.` : `The chain reached the sanctum on ${g.track.name}, with ${g.score} points.` });
  };
  if (screen === 'play') return <Play key={run} start={start} diff={level - 1} seed={seed + run * 71} sfx={sfx} hi={prog.hi} onOver={over} onQuit={() => setScreen('menu')} onReach={reach} />;
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title stp-title">SUN<span>TEMPLE</span></h1>
        <p class="muted">A chain of marbles rolls towards the sanctum. Fire from the chariot wheel: three of a colour together vanish — and when the gap closes on two that match, they go too.</p>
        <div class="tt-tracks">
          {LEVELS.map((L, i) => (
            <button key={i} class={'tt-track stp-track' + (start === i ? ' on' : '')} disabled={i > prog.reached} onClick={() => setStart(i)}>
              <Thumb i={i} /><b>{i + 1}. {TRACKS[L.track].name}</b><span>{L.colors} colours · {L.quota} marbles</span>
            </button>
          ))}
        </div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play {TRACKS[LEVELS[start].track].name}</button>
        <p class="hb-small">High score {prog.hi} · aim with the mouse and click to fire, right-click to swap · tap to fire on a touch screen, tap the wheel to swap</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: SunTemple,
  rules: `## Goal
A chain of coloured marbles rolls along the channel towards the sanctum. Fire marbles from the stone chariot wheel to make groups of **three or more** of a colour — they vanish. Clear the whole chain before its head reaches the gilded sun at the end of the channel.

## Shooting
The wheel holds two marbles: the one at its notch fires next, the small one at the hub comes after. **Swap** them when the other colour fits better. A marble joins the chain where it strikes it, on the side it came in.

## Combos
When a group vanishes, the chain in front stops — and if the marbles on either side of the gap are the same colour, the front part rolls back to meet the rest. If that makes three, they go too: a **combo**, worth more each time it happens.

## Special marbles
* **Hourglass** — the chain slows down for a while.
* **Circling arrow** — the chain rolls backwards for a moment.
* **Starburst** — clears every marble near it.

They work when they're part of a group that vanishes.

## Tracks
Eight tracks — the Courtyard, the Serpent, the Chariot Wheel, the Spiral, the Steps, the Lotus, the River and the Sunburst — with more colours and longer chains as you go. After the eighth the round begins again, faster. You have three wheels (five on easy); one is lost each time the chain reaches the sanctum.

## Controls
Mouse: aim and click to fire, right-click to swap. Touch: tap where you want to fire, tap the wheel to swap. Keys: ← → aim, ↑ or Space fire, ↓ or S swap, P pause.`,
};
export default game;
