/** Gulel — knock down the crows' forts with a slingshot. Fifteen levels in the orchard, the village and the temple ruins. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { AMMO, LEVELS, MAX_PULL, PLACES, SLING, ability, crowsLeft, newGame, release, stars, step, type Ammo, type Game } from './engine';
import { View, shot } from './view';

const SAVE = 'gulel:progress', STEP = 1 / 60;
interface Prog { stars: number[]; best: number[]; done: boolean }
const SND: Record<string, [SfxName, number]> = { launch: ['whoosh', 0.45], split: ['pop', 0.4], dash: ['zap', 0.4], boom: ['boom', 0.7], crow: ['pop', 0.6], caw: ['tick', 0.4], crack: ['thud', 0.45], shatter: ['card', 0.5], snap: ['kick', 0.35], won: ['win', 0.6], lost: ['lose', 0.5] };

function useFit(box: { current: HTMLDivElement | null }, ref: { current: HTMLCanvasElement | null }) {
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 600, h = el.clientHeight || 400; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
}
function AmmoIcon({ a, size = 26 }: { a: Ammo; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const x = ref.current?.getContext('2d'); if (x) { x.clearRect(0, 0, size * 2, size * 2); shot(x, a, size, size, size * 0.62, a === 'dart' ? 0 : 0, 0.3); } }, [a]);
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: `${size}px`, height: `${size}px` }} title={`${AMMO[a].name}: ${AMMO[a].tip}`} />;
}

function Play({ level, diff, sfx, onWin, onNext, onQuit }: { level: number; diff: number; sfx: GameProps['sfx']; onWin(g: Game): void; onNext(): void; onQuit(): void }) {
  const [run, setRun] = useState(0);
  const gRef = useRef<{ g: Game; run: number } | null>(null);
  if (!gRef.current || gRef.current.run !== run) gRef.current = { g: newGame(level, diff, run + 1), run };
  const g = gRef.current.g;
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__gl = { g, release: () => release(g), ability: () => ability(g), step: (s: number) => { for (let k = 0; k < s * 60; k++) step(g, STEP); g.events.length = 0; } }; } catch { /* storage may be off */ }
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, drag: null as null | { abs: boolean; x0: number; y0: number }, done: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);
  useFit(box, ref);
  const restart = () => { st.done = false; st.drag = null; setRun((n) => n + 1); };
  useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((v) => !v);
    else if (k === 'r' || k === 'R') restart();
    else if (k === ' ' || k === 'Enter') { if (g.phase === 'fly') ability(g); else if (g.phase === 'aim' && g.pull) release(g); }
    else if (g.phase === 'aim' && k.startsWith('Arrow')) {
      // fine aim from the keys: left and right tilt the angle, up and down the strength
      const p = g.pull ?? { x: -1.2, y: -0.55 }, ang = Math.atan2(p.y, p.x), len = Math.hypot(p.x, p.y);
      const na = ang + (k === 'ArrowUp' ? 0 : k === 'ArrowDown' ? 0 : k === 'ArrowLeft' ? 0.035 : -0.035), nl = Math.max(0.3, Math.min(MAX_PULL, len + (k === 'ArrowUp' ? 0.05 : k === 'ArrowDown' ? -0.05 : 0)));
      g.pull = { x: Math.cos(na) * nl, y: Math.sin(na) * nl };
    }
  });
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt;
      let n = 0;
      while (st.acc >= STEP && n++ < 6) { st.acc -= STEP; step(g, STEP); }
      const seen = new Set<string>();
      for (const e of g.events) { if (seen.has(e)) continue; seen.add(e); const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
      g.events.length = 0;
      if (g.phase === 'won' && !st.done && g.phaseT > 1) { st.done = true; onWin(g); setTick((t) => t + 1); }
      if (g.phase === 'lost' && !st.done && g.phaseT > 0.8) { st.done = true; setTick((t) => t + 1); }
    }
    view.draw(ctx, c.width, c.height, g, now, paused ? 0 : dt, null);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.15; setTick((t) => t + 1); }
  });
  const world = (e: PointerEvent) => { const c = ref.current!, r = c.getBoundingClientRect(), dpr = c.width / r.width; return { x: view.wx((e.clientX - r.left) * dpr, c.width), y: view.wy((e.clientY - r.top) * dpr, c.height), px: e.clientX, py: e.clientY }; };
  const down = (e: PointerEvent) => {
    if (paused) return;
    if (g.phase === 'fly') { ability(g); return; }
    if (g.phase !== 'aim') return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = world(e), near = Math.hypot(p.x - SLING.x, p.y - SLING.y) < 2.2;
    // grab the pouch and pull it back — or drag anywhere, and the pull follows your finger
    st.drag = { abs: near, x0: p.px, y0: p.py };
    if (near) g.pull = { x: p.x - SLING.x, y: p.y - SLING.y };
  };
  const move = (e: PointerEvent) => {
    if (!st.drag || g.phase !== 'aim') return;
    const p = world(e);
    if (st.drag.abs) g.pull = { x: p.x - SLING.x, y: p.y - SLING.y };
    else { const s = view.cam.s / (ref.current!.width / ref.current!.getBoundingClientRect().width), k = 1.6; g.pull = { x: ((p.px - st.drag.x0) / s) * k, y: (-(p.py - st.drag.y0) / s) * k }; }
  };
  const up = () => { if (st.drag && g.phase === 'aim') release(g); st.drag = null; };
  const left = g.shots.length - g.next, last = level === LEVELS.length - 1;
  return (
    <>
      <div class="cg-hud gl-hud">
        <span class="gl-name">{level + 1}. {LEVELS[level].name}</span>
        <span class="gl-ammo">{g.shots.slice(g.next).map((a, i) => <AmmoIcon key={i + ':' + a} a={a} size={20} />)}</span>
        <span class="gl-crows">Crows {crowsLeft(g)}</span>
        <span style={{ flex: 1 }} />
        <span class="gl-score">{g.score}</span>
        <button class="btn ghost" onClick={restart} title="Try again (R)">↻</button>
        <button class="btn ghost" onClick={() => setPaused(true)} aria-label="Pause">II</button>
      </div>
      <div class="cg-center gl-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={ref} class="gl-canvas" />
        {g.phase === 'aim' && !g.pull && g.next === 0 && <div class="gl-tip">Pull the gulel back and let go · {AMMO[g.shots[0]].tip}</div>}
        {g.phase === 'aim' && !g.pull && g.next > 0 && g.shots[g.next] !== g.shots[g.next - 1] && <div class="gl-tip">{AMMO[g.shots[g.next]].name}: {AMMO[g.shots[g.next]].tip}</div>}
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}><button class="btn primary" onClick={() => setPaused(false)}>Resume</button><button class="btn" onClick={() => { setPaused(false); restart(); }}>Restart</button><button class="btn ghost" onClick={onQuit}>Levels</button></div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Drag the pouch back and let go · tap while a shot flies to use its power · arrows fine-tune the aim, Space shoots · R restart · P pause</p>
          </div></div>
        )}
        {(g.phase === 'won' || g.phase === 'lost') && st.done && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2 style={{ color: g.phase === 'won' ? 'var(--ok)' : undefined }}>{g.phase === 'won' ? 'The crows have flown!' : 'The crows are still there'}</h2>
            {g.phase === 'won' && <p class="gl-stars">{'★'.repeat(stars(g))}<i>{'★'.repeat(3 - stars(g))}</i></p>}
            <p>Score <b>{g.score}</b>{g.phase === 'won' && left ? ` · ${left} shot${left > 1 ? 's' : ''} to spare` : ''}</p>
            <div class="row" style={{ justifyContent: 'center' }}>
              {g.phase === 'won' && !last && <button class="btn primary" onClick={onNext}>Next level</button>}
              <button class={'btn' + (g.phase === 'lost' ? ' primary' : '')} onClick={restart}>Try again</button>
              <button class="btn ghost" onClick={onQuit}>Levels</button>
            </div>
          </div></div>
        )}
      </div>
    </>
  );
}

function Gulel({ sfx, onEnd, level: diff }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ stars: [], best: [], done: false, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [lvl, setLvl] = useState<number | null>(null);
  const setProg = (p: Prog) => { setProgS(p); disk.set(SAVE, p); };
  const win = (g: Game) => {
    const s = [...prog.stars], b = [...prog.best];
    s[g.level] = Math.max(s[g.level] ?? 0, stars(g)); b[g.level] = Math.max(b[g.level] ?? 0, g.score);
    const all = g.level === LEVELS.length - 1 && !prog.done;
    setProg({ stars: s, best: b, done: prog.done || all });
    if (all) onEnd({ won: true, score: b.reduce((x, y) => x + (y || 0), 0), text: `All ${LEVELS.length} forts knocked down, with ${s.reduce((x, y) => x + (y || 0), 0)} stars.` });
  };
  if (lvl !== null) return <Play key={lvl} level={lvl} diff={diff - 1} sfx={sfx} onWin={win} onNext={() => setLvl(Math.min(LEVELS.length - 1, lvl + 1))} onQuit={() => setLvl(null)} />;
  const open = (i: number) => i === 0 || (prog.stars[i - 1] ?? 0) > 0 || (prog.stars[i] ?? 0) > 0;
  const total = prog.stars.reduce((x, y) => x + (y || 0), 0);
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title gl-title">GULEL</h1>
        <p class="muted">The crows have stolen the mangoes and built forts of bamboo, clay pots and stone. Pull back the gulel and send them packing.</p>
        <p class="hb-small">★ {total} / {LEVELS.length * 3}</p>
        {PLACES.map((pl, pi) => (
          <div key={pl.name} class="gl-place">
            <h3>{pl.name}</h3>
            <div class="gl-levels">
              {LEVELS.map((L, i) => L.place !== pi ? null : (
                <button key={i} class={'gl-lv' + (open(i) ? '' : ' locked')} disabled={!open(i)} onClick={() => setLvl(i)} title={L.name}>
                  <b>{i + 1}</b><span>{L.name}</span><i>{'★'.repeat(prog.stars[i] ?? 0)}<em>{'★'.repeat(3 - (prog.stars[i] ?? 0))}</em></i>
                </button>
              ))}
            </div>
          </div>
        ))}
        <div class="gl-ammo-list">{(Object.keys(AMMO) as Ammo[]).map((a) => <div key={a}><AmmoIcon a={a} size={30} /><b>{AMMO[a].name}</b><span>{AMMO[a].tip}</span></div>)}</div>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Gulel,
  rules: `## Goal
The crows have stolen the orchard's mangoes and holed up in forts of bamboo, clay pots and stone. Knock out **every crow** with the shots you're given and the level is won. Shots you don't need score a bonus; score high for up to three stars.

## Shooting
Drag the gulel's pouch back and let go — the further you pull, the harder it flies. The dotted line shows where the shot will go (all the way on the easy level, only the start on the hard one). On a touch screen you can drag anywhere on the screen. With a keyboard, the arrows tilt the aim and change the strength, and Space lets fly.

## The shots
* **Stone** — a plain stone.
* **Pebbles** — tap in the air to split into three.
* **Dart** — tap in the air for a burst of speed; good against bamboo.
* **Iron ball** — heavy enough to smash stone.
* **Coconut bomb** — tap to set it off, or it bursts soon after it lands.

## The forts
Clay pots shatter easily, bamboo snaps, stone takes a lot of breaking. Red **firecracker** boxes explode when they're hit hard. Crows are knocked out by a solid blow — a falling beam does nicely — or by being knocked off the ground altogether. The **Kauwa Raja**, with his crown, takes much more.

## Places
Five levels each in the Mango Orchard, the Village and the Temple Ruins; win a level to open the next.`,
};
export default game;
