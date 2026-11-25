/** Rapid Run — whitewater kayaking: slalom through the gates or race down the river. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { RIVERS, fmt, newRace, step, total, type Pad, type Race } from './engine';
import { View } from './view';

const SAVE = 'rapid-run:progress', STEP = 1 / 120;
interface Prog { best: Record<string, number> }
const SND: Record<string, [SfxName, number]> = { stroke: ['whoosh', 0.12], gate: ['chime', 0.45], touch: ['error', 0.45], miss: ['lose', 0.4], rock: ['thud', 0.6], bank: ['thud', 0.4], finish: ['win', 0.6], go: ['whistle', 0.5] };
const KEYS = { left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], fwd: ['ArrowUp', 'w', 'W', ' '], back: ['ArrowDown', 's', 'S'] };
const ord = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

function River({ river, mode, level, seed, sfx, onDone, onQuit }: { river: number; mode: 'slalom' | 'race'; level: number; seed: number; sfx: GameProps['sfx']; onDone(rc: Race): void; onQuit(): void }) {
  const rRef = useRef<Race | null>(null);
  if (!rRef.current) rRef.current = newRace(river, mode, level - 1, seed);
  const rc = rRef.current, me = rc.boats[0];
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const touch = useRef<Pad>({ left: false, right: false, fwd: false, back: false });
  const st = useRef({ acc: 0, reported: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ t: 0, pen: 0, gate: 0, place: 1, count: 3, phase: 'count', speed: 0 });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt;
      const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), t = touch.current;
      const pad: Pad = { left: has(KEYS.left) || t.left, right: has(KEYS.right) || t.right, fwd: has(KEYS.fwd) || t.fwd, back: has(KEYS.back) || t.back };
      while (st.acc >= STEP) { st.acc -= STEP; step(rc, STEP, pad); }
    }
    for (const e of rc.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
    rc.events.length = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    view.draw(ctx, c.width, c.height, rc, now, paused ? 0 : dt);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; const order = [...rc.boats].sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.y - a.y)); setHud({ t: me.done || (rc.phase === 'go' ? rc.t : 0), pen: me.pen, gate: me.gate, place: order.indexOf(me) + 1, count: Math.ceil(3 - rc.t), phase: rc.phase, speed: Math.hypot(me.u, 0) }); }
    if (rc.phase === 'done' && !st.reported) { st.reported = true; setTimeout(() => onDone(rc), 900); }
  });
  const hold = (k: keyof Pad) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const gates = rc.river.gates.length;
  return (
    <>
      <div class="cg-hud tt-hud">
        <span>TIME <b>{fmt(hud.t)}</b></span>
        {mode === 'slalom' ? <><span>PENALTY <b style={{ color: hud.pen ? '#ff7b72' : undefined }}>+{hud.pen}s</b></span><span>GATE <b>{Math.min(gates, hud.gate + 1)}</b>/{gates}</span></> : <span class="tt-pos">{ord(hud.place)}<i>/{rc.boats.length}</i></span>}
      </div>
      <div class="cg-center tt-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas tt-canvas" />
        {hud.phase === 'count' && <div class="tt-big">{hud.count > 0 ? hud.count : 'GO!'}</div>}
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Leave the river</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>← → paddle: each stroke drives you on and turns the bow that way — alternate them to go straight and fast · ↑ or Space paddles on both sides by itself · ↓ back-paddles to slow down or ferry across · P pause</p>
          </div></div>
        )}
      </div>
      <div class="pad tt-pad">
        <div class="tt-group"><button class="btn" {...hold('left')}>◀</button><button class="btn" {...hold('right')}>▶</button></div>
        <button class="btn ghost" onClick={() => setPaused(true)}>II</button>
        <div class="tt-group"><button class="btn" {...hold('back')}>BACK</button><button class="btn primary" {...hold('fwd')}>PADDLE</button></div>
      </div>
    </>
  );
}

function RapidRun({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ best: {}, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'run' | 'done'>('menu');
  const [river, setRiver] = useState(0);
  const [mode, setMode] = useState<'slalom' | 'race'>('slalom');
  const [res, setRes] = useState<Race | null>(null);
  const [run, setRun] = useState(0);
  const key = (i: number, m: string) => `${m}:${i}`;
  const done = (rc: Race) => {
    const me = rc.boats[0], score = total(me), k = key(river, mode);
    const best = prog.best[k];
    if (isFinite(score) && (!best || score < best)) { const p = { best: { ...prog.best, [k]: score } }; setProg(p); disk.set(SAVE, p); }
    setRes(rc); setScreen('done');
    const place = [...rc.boats].sort((a, b) => total(a) - total(b)).indexOf(me) + 1;
    onEnd(mode === 'race' ? { won: place === 1, score: Math.max(0, 5 - place) * 25, text: `${ord(place)} down the ${RIVERS[river].name}.` } : { won: me.missed === 0, score: Math.max(0, Math.round(300 - score)), text: `${fmt(score)} including ${me.pen} s of penalties.` });
  };
  if (screen === 'run') return <River key={run} river={river} mode={mode} level={level} seed={seed + run} sfx={sfx} onDone={done} onQuit={() => setScreen('menu')} />;
  if (screen === 'done' && res) {
    const me = res.boats[0], rank = [...res.boats].sort((a, b) => total(a) - total(b));
    return (
      <div class="cg-center" style={{ overflowY: 'auto' }}><div class="panel center tt-panel">
        <h2>{mode === 'race' ? `You finished ${ord(rank.indexOf(me) + 1)}` : 'Run complete'}</h2>
        <p class="muted">{RIVERS[river].name}</p>
        {mode === 'slalom' ? (
          <table class="tt-table"><tbody>
            <tr><td>Paddling time</td><td>{fmt(me.done)}</td></tr>
            <tr><td>Poles touched</td><td>{me.touched.size} × 2 s</td></tr>
            <tr><td>Gates missed</td><td>{me.missed} × 50 s</td></tr>
            <tr class="you"><td>Total</td><td>{fmt(total(me))}</td></tr>
          </tbody></table>
        ) : (
          <table class="tt-table"><tbody>{rank.map((b, i) => <tr key={b.id} class={b.ai ? '' : 'you'}><td>{i + 1}</td><td><i class="tt-dot" style={{ background: b.color }} />{b.name}</td><td>{fmt(total(b))}</td></tr>)}</tbody></table>
        )}
        {prog.best[key(river, mode)] ? <p class="hb-small">Best on this river: {fmt(prog.best[key(river, mode)])}</p> : null}
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('run'); }}>Again</button>
          <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
        </div>
      </div></div>
    );
  }
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title" style={{ color: '#3fb6c9' }}>RAPID<span>RUN</span></h1>
        <div class="seg tt-modes">{([['slalom', 'Slalom'], ['race', 'Downriver race']] as const).map(([m, l]) => <button key={m} class={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>)}</div>
        <p class="muted">{mode === 'slalom' ? 'Take every gate in order — green ones going downstream, red ones by paddling back up through them from the eddy below. Touching a pole costs 2 seconds, missing a gate 50.' : 'Race three other kayakers to the bottom of the river. Find the fast water and stay off the rocks.'}</p>
        <div class="tt-tracks">
          {RIVERS.map((r, i) => (
            <button key={i} class={`tt-track${river === i ? ' on' : ''}`} onClick={() => setRiver(i)}>
              <svg width="120" height="70" viewBox="0 0 120 70"><path d={Array.from({ length: 31 }, (_, k) => { const y = (k / 30) * r.len; return `${k ? 'L' : 'M'}${(60 + Math.sin(y / 37 + r.seed) * 9 * r.wig * 1.2 + Math.sin(y / 91 + r.seed * 0.7) * 14 * r.wig * 1.2).toFixed(1)} ${((k / 30) * 70).toFixed(1)}`; }).join('')} fill="none" stroke="#3fb6c9" stroke-width={r.width / 3} stroke-linecap="round" /></svg>
              <b>{r.name}</b><span>{r.place}</span>
              {prog.best[key(i, mode)] ? <i>Best {fmt(prog.best[key(i, mode)])}</i> : null}
            </button>
          ))}
        </div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('run'); }}>Launch</button>
        <p class="hb-small">← → paddle on one side (the bow turns that way) — alternate for speed · ↑ or Space paddles both sides for you · ↓ back-paddle · P pause</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: RapidRun,
  rules: `## Goal
Paddle a whitewater kayak down the river as fast as you can.

**Slalom** — take the numbered gates in order. Green gates are taken going **downstream**. Red gates (marked ↑) are taken going **upstream**: paddle past, turn into the calm water (the eddy) below the rock and come back up through them. Touching a pole adds **2 seconds**; missing a gate adds **50**.

**Downriver race** — beat three other kayakers to the finish line.

## Reading the water
The white streaks drift with the current. The water is fastest in the middle and where the river narrows. Behind rocks and along the banks it slows or even turns back upstream — that is an eddy, the place to rest, turn round, or start an upstream gate. Rocks and banks stop you dead.

## Paddling
* **←** / **→** take a stroke on one side: the boat surges on and its bow swings that way. Alternate left and right to run straight and fast; keep pressing one side to turn sharply.
* **↑** or **Space** paddles on both sides for you.
* **↓** back-paddles to slow down, back away from a rock, or ferry across the current.`,
};
export default game;
