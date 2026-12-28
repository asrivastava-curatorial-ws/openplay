/** Snake Arena 3D — a freely-turning 3D snake in the spirit of AxySnake. Choose one of three snakes,
 *  grow long enough for a friend to bring the key, eat it and slip out through the garden gate. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { LEVELS, SNAKES, newGame, nextLevel, step, type Game, type Kind } from './engine';
import { CAM_NAMES, SnakeView, type CamMode } from './view';
import { Clock, LAG } from '../../kits/arcade';

const SAVE = 'snake-arena-3d:progress';
type Prog = { unlocked: number; endless: number; kind: Kind; cam: CamMode };
const SOUND: Record<string, [SfxName, number]> = {
  eat: ['pop', 0.5], stone: ['thud', 0.6], bite: ['error', 0.5], crash: ['boom', 0.55], monster: ['siren', 0.4], key: ['win', 0.6], bird: ['chime', 0.5], drop: ['chime', 0.4],
  prize: ['coin', 0.6], prizeUp: ['tick', 0.4], steal: ['whoosh', 0.4], sting: ['error', 0.4], clear: ['win', 0.7], over: ['lose', 0.6],
};
type Hud = { level: string; len: number; need: number; key: boolean; keyOut: boolean; lives: number; time: number; score: number; msg: string; state: Game['state']; mode: Game['mode'] };
const hudOf = (g: Game): Hud => ({ level: g.lv.name, len: g.len, need: g.lv.need, key: g.hasKey, keyOut: !!g.key || !!g.bird, lives: g.lives, time: g.time, score: g.score, msg: g.msgT > 0 ? g.msg : '', state: g.state, mode: g.mode });

function Play({ kind, mode, level, sfx, prog, save, onQuit, onDone }: { kind: Kind; mode: Game['mode']; level: number; sfx: GameProps['sfx']; prog: Prog; save(p: Partial<Prog>): void; onQuit(): void; onDone(g: Game): void }) {
  const mount = useRef<HTMLDivElement>(null);
  const st = useRef({ g: newGame(kind, mode, level, Date.now() & 0xffff), view: null as SnakeView | null, keys: new Set<string>(), touch: 0, paused: false, done: false, cam: prog.cam ?? 0, drag: null as null | { x: number; y: number; dx: number; dy: number } }).current;
  const [hud, setHud] = useState<Hud>(() => hudOf(st.g));
  const [paused, setPaused] = useState(false);
  const [cam, setCam] = useState<CamMode>(prog.cam ?? 0);
  const [noGL, setNoGL] = useState(false);
  const pause = (p: boolean) => { st.paused = p; setPaused(p); };
  const cycleCam = () => setCam((c) => { const n = ((c + 1) % 3) as CamMode; if (st.view) st.view.mode = n; st.cam = n; save({ cam: n }); return n; });
  useEffect(() => {
    try { st.view = new SnakeView(mount.current!); st.view.mode = cam; } catch { setNoGL(true); return; }
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'p' || k === 'escape' || k === ' ') { pause(!st.paused); return; }
      if (k === 'c' || k === 'v') { cycleCam(); return; }
      st.keys.add(k);
    };
    const up = (e: KeyboardEvent) => st.keys.delete(e.key.toLowerCase());
    const blur = () => st.keys.clear();
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    let raf = 0, hudT = 0, alive = true; const clock = new Clock(LAG);
    const frame = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const dt = clock.next(now);
      const g = st.g, k = st.keys;
      if (!st.paused && !document.hidden) {
        // behind the snake, ← → turn it; with the garden in view the arrows (or a drag) point the way to go
        const ax = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0), ay = (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0);
        let steer: number, boost: number;
        if (st.cam === 0) { steer = ax + st.touch; boost = -ay; }
        else {
          const dx = st.drag && Math.hypot(st.drag.dx, st.drag.dy) > 14 ? st.drag.dx : ax, dy = st.drag && Math.hypot(st.drag.dx, st.drag.dy) > 14 ? st.drag.dy : ay;
          if (dx || dy) { const d = Math.atan2(dy, dx) - g.a; steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 4)); } else steer = st.touch;
          boost = (k.has('shift') ? 1 : 0) - (k.has('control') ? 1 : 0);
        }
        const n = Math.ceil(dt / (1 / 60) - 1e-6);
        for (let i = 0; i < n; i++) step(g, dt / n, Math.max(-1, Math.min(1, steer)), boost);
        for (const e of new Set(g.events)) { const s = SOUND[e]; if (s) sfx.play(s[0], s[1]); }
        g.events.length = 0;
        if (g.state === 'clear' && g.stateT > 2.6) {
          save({ unlocked: Math.max(prog.unlocked, g.level + 1) });
          if (!nextLevel(g) && !st.done) { st.done = true; onDone(g); }
        }
        if (g.state === 'over' && !st.done) { st.done = true; setTimeout(() => onDone(g), 1500); }
      }
      st.view?.render(g, now / 1000, dt);
      hudT -= dt;
      if (hudT <= 0) { hudT = 0.1; setHud(hudOf(g)); }
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); st.view?.dispose(); };
  }, []);
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__sa = { g: () => st.g, cam: (n: CamMode) => { setCam(n); if (st.view) st.view.mode = n; }, step: (sec: number, steer = 0, boost = 0) => { for (let k = 0; k < sec * 60; k++) step(st.g, 1 / 60, steer, boost); } }; } catch { /* storage may be off */ }
  const hold = (d: number) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); st.touch = d; },
    onPointerUp: () => { if (st.touch === d) st.touch = 0; }, onPointerCancel: () => { if (st.touch === d) st.touch = 0; }, onLostPointerCapture: () => { if (st.touch === d) st.touch = 0; },
  });
  const mm = Math.floor(hud.time / 60), ss = String(Math.floor(hud.time % 60)).padStart(2, '0');
  if (noGL) return <div class="cg-center"><div class="panel center"><h2>3D graphics needed</h2><p class="muted">This game needs WebGL, which is not available here.</p><button class="btn" onClick={onQuit}>Back</button></div></div>;
  return (
    <>
      <div class="cg-hud sa-hud">
        <span class="sa-name">{hud.level}</span>
        {hud.mode === 'adventure' ? (
          <span class="sa-len" title="Length">
            <i style={{ width: `${Math.min(100, (hud.len / hud.need) * 100)}%`, background: hud.len >= hud.need ? '#3fb950' : '#d29922' }} />
            <b>{hud.len}/{hud.need}</b>
          </span>
        ) : <span>Length <b>{hud.len}</b></span>}
        {hud.mode === 'adventure' && <span class={`sa-key${hud.key ? ' on' : hud.keyOut ? ' out' : ''}`} title={hud.key ? 'Gate open' : hud.keyOut ? 'The key is in the garden' : 'Grow to get the key'}>🔑</span>}
        {hud.mode === 'adventure' && <span style={{ color: hud.time < 20 ? '#ff7b72' : undefined }}>⏱ {mm}:{ss}</span>}
        <span style={{ color: '#ff7b72' }}>{'♥'.repeat(Math.max(0, Math.min(9, hud.lives)))}</span>
        <span>{hud.score.toLocaleString('en-IN')}</span>
      </div>
      <div class="sa-stage">
        <div class="sa-gl" ref={mount}
          onPointerDown={(e) => { if (st.cam === 0) return; st.drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { if (st.drag) { st.drag.dx = e.clientX - st.drag.x; st.drag.dy = e.clientY - st.drag.y; } }}
          onPointerUp={() => { st.drag = null; }} onPointerCancel={() => { st.drag = null; }} />
        {hud.msg && <div class="sa-toast">{hud.msg}</div>}
        <button class="btn ghost sa-cam" onClick={cycleCam} title="Camera (C)">🎥 {CAM_NAMES[cam]}</button>
        {cam !== 0 && <div class="sa-steerhint">{'Arrows point the way · drag to steer'}</div>}
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <p class="muted">{cam === 0 ? '← → (or A D) turn the snake · ↑ ↓ speed up and slow down' : 'Arrow keys (or W A S D) point the way to go · Shift faster · Ctrl slower · on a touch screen, drag on the garden'} · C camera · Space or P pause</p>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => pause(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Quit to menu</button>
            </div>
          </div></div>
        )}
      </div>
      <div class="pad sa-pad">
        <button class="btn sa-turn" aria-label="turn left" {...hold(-1)}>⟲</button>
        <button class="btn" aria-label="Pause" onClick={() => pause(true)}>II</button>
        <button class="btn sa-turn" aria-label="turn right" {...hold(1)}>⟳</button>
      </div>
    </>
  );
}

function SnakeArena({ sfx, onEnd }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ unlocked: 0, endless: 0, kind: 'grass', cam: 0, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const save = (p: Partial<Prog>) => setProg((o) => { const n = { ...o, ...p }; disk.set(SAVE, n); return n; });
  const [run, setRun] = useState<{ mode: Game['mode']; level: number; n: number } | null>(null);
  const [kind, setKind] = useState<Kind>(prog.kind);
  const start = (mode: Game['mode'], level: number) => { save({ kind }); setRun((r) => ({ mode, level, n: (r?.n ?? 0) + 1 })); sfx.play('click', 0.5); };
  const done = (g: Game) => {
    if (g.mode === 'endless' && g.score > prog.endless) save({ endless: g.score });
    const won = g.mode === 'adventure' && g.lives > 0 && g.level === LEVELS.length - 1;
    onEnd({ won, score: g.score, text: g.mode === 'endless' ? `Grew to ${g.len} · ${g.score.toLocaleString('en-IN')} points` : won ? 'You found your way out of every garden!' : `Reached ${g.lv.name} (level ${g.level + 1} of ${LEVELS.length})` });
  };
  if (run) return <Play key={run.n} kind={kind} mode={run.mode} level={run.level} sfx={sfx} prog={prog} save={save} onQuit={() => setRun(null)} onDone={done} />;
  return (
    <div class="cg-center"><div class="sa-menu">
      <div class="sa-title">SNAKE ARENA 3D</div>
      <div class="sa-kinds">
        {(Object.keys(SNAKES) as Kind[]).map((k) => (
          <button key={k} class={`sa-kind${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
            <svg width="96" height="34" viewBox="0 0 96 34"><path d="M6 24 C 20 4, 34 4, 46 18 S 72 32, 84 12" fill="none" stroke={SNAKES[k].colors[0]} stroke-width="9" stroke-linecap="round" /><path d="M6 24 C 20 4, 34 4, 46 18 S 72 32, 84 12" fill="none" stroke={SNAKES[k].colors[1]} stroke-width="9" stroke-dasharray="3 9" stroke-linecap="round" /><circle cx="86" cy="11" r="6" fill={SNAKES[k].colors[0]} /><circle cx="88" cy="9" r="1.6" fill="#fff" /></svg>
            <b>{SNAKES[k].name}</b><span>{SNAKES[k].blurb}</span>
          </button>
        ))}
      </div>
      <h3 class="sa-h">Adventure</h3>
      <div class="sa-levels">
        {LEVELS.map((l, i) => (
          <button key={i} class="sa-level" disabled={i > prog.unlocked} onClick={() => start('adventure', i)}>
            <b>{i + 1}</b><span>{l.name}</span><i>{l.theme}</i>
          </button>
        ))}
      </div>
      <div class="row" style={{ justifyContent: 'center', marginTop: '12px', gap: '10px' }}>
        <button class="btn primary" onClick={() => start('adventure', Math.min(prog.unlocked, LEVELS.length - 1))}>Play level {Math.min(prog.unlocked, LEVELS.length - 1) + 1}</button>
        <button class="btn" onClick={() => start('endless', 0)}>Endless meadow{prog.endless ? ` · best ${prog.endless.toLocaleString('en-IN')}` : ''}</button>
      </div>
      <p class="hb-small" style={{ textAlign: 'center', marginTop: '10px' }}>Behind the snake: ← → turn, ↑ ↓ faster and slower. Garden and top views: the arrows point the way to go (drag on a touch screen). C changes the camera.</p>
    </div></div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: SnakeArena,
  rules: `## Goal
Steer your snake around each garden and eat fruit and mushrooms to grow. When the snake is long enough, a friendly bird flies in with the key — eat the key and the gate in the fence swings open. Slip out through the gate to finish the level; the time you have left and your length earn a bonus. There are ${LEVELS.length} gardens, from meadows and woods to the desert and a garden at night, and an endless meadow where you simply grow as long as you can.

## Controls
The snake turns smoothly and can go in any direction. **C** switches between the camera behind the snake, the whole-garden view and the view from above.
* **Behind the snake:** ← and → (or A and D) turn left and right, ↑ speeds up and ↓ slows down. On a touch screen, hold the turn buttons.
* **Garden view and from above:** the arrow keys (or W A S D) point the way you want to go and the snake curls round to head that way; **Shift** is faster, **Ctrl** slower. On a touch screen, put a finger on the garden and drag towards where you want to go.

**Space** or **P** pauses.

## Snakes
**Grass Snake** turns quickly. **Python** is slow and long, and stones and stings hardly bother it. **Cobra** is fast and scores half as much again.

## Watch out
Running straight into a fence, tree, stump, rock, hedge or pond costs a life — brush past one at a shallow angle and you just slide along it. Don't eat the stones — they shrink you. Biting your own tail cuts it off where you bit it. Bees steal fruit (catch the bee and it drops it), and bees and dragonflies sting, slowing you down for a moment. Don't linger in the dark parts of the woods: something lives there. Prizes pop up now and then — a heart for an extra life, a star for points and a clock for more time.`,
};
export default game;
