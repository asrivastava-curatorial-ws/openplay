/** Ace Tennis — singles tennis against the computer on hard courts, clay or grass. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { SURF, newGame, scoreText, step, type Game, type Pad, type Surface } from './engine';
import { View } from './view';

const SAVE = 'ace-tennis:prefs', STEP = 1 / 120;
interface Prefs { surf: Surface; length: 'quick' | 'set' | 'match'; watch: boolean }
const LENGTH = { quick: [4, 1, 'A short set to 4 games'], set: [6, 1, 'One set to 6 games'], match: [6, 2, 'Best of three sets'] } as const;
const SND: Record<string, [SfxName, number]> = { hit: ['kick', 0.55], slice: ['pop', 0.45], serve: ['kick', 0.75], bounce: ['tick', 0.35], net: ['thud', 0.5], point: ['chime', 0.35], game: ['coin', 0.5], set: ['win', 0.6], over: ['cheer', 0.7], fault: ['error', 0.5], toss: ['whoosh', 0.15] };
const KEYS = { up: ['ArrowUp', 'w', 'W'], down: ['ArrowDown', 's', 'S'], left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], top: ['z', 'Z', ' ', 'j', 'J'], slice: ['x', 'X', 'k', 'K'] };

function Court({ prefs, level, seed, sfx, onEnd, onMenu }: { prefs: Prefs; level: number; seed: number; sfx: GameProps['sfx']; onEnd(g: Game): void; onMenu(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) { const [gps, sets] = LENGTH[prefs.length]; gRef.current = newGame(prefs.watch ? [false, false] : [true, false], prefs.surf, gps, sets, level - 1, seed); }
  const g = gRef.current;
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, reported: false, hudT: 0, stick: null as null | { id: number; x: number; y: number; dx: number; dy: number }, top: false, slice: false }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ pts: '0 – 0', games: [0, 0], sets: [0, 0], server: 0, second: false, tb: false, stick: null as null | { x: number; y: number; dx: number; dy: number } });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const read = (): Pad => {
    const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x));
    let mx = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0), my = (has(KEYS.up) ? 1 : 0) - (has(KEYS.down) ? 1 : 0);
    if (st.stick) { mx += st.stick.dx; my -= st.stick.dy; }
    return { mx, my, top: has(KEYS.top) || st.top, slice: has(KEYS.slice) || st.slice };
  };
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) { st.acc += dt; const pad = read(); while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, [pad, { mx: 0, my: 0, top: false, slice: false }]); } }
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); if (e === 'point' || e === 'fault') view.call(g.call); }
    g.events.length = 0;
    view.draw(ctx, c.width, c.height, g, now, paused ? 0 : dt);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud({ pts: scoreText(g), games: [...g.games], sets: [...g.sets], server: g.server, second: g.second, tb: g.tiebreak, stick: st.stick ? { ...st.stick } : null }); }
    if (g.phase === 'over' && !st.reported && g.phaseT > 1.5) { st.reported = true; onEnd(g); }
  });
  const down = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); if (e.clientX - r.left > r.width * 0.55 || st.stick) return; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); st.stick = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 }; };
  const move = (e: PointerEvent) => { const s = st.stick; if (!s || s.id !== e.pointerId) return; const r = box.current!.getBoundingClientRect(), dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y, d = Math.hypot(dx, dy), k = d > 8 ? Math.min(1, d / 46) / d : 0; s.dx = dx * k; s.dy = dy * k; };
  const up = (e: PointerEvent) => { if (st.stick?.id === e.pointerId) st.stick = null; };
  const btn = (k: 'top' | 'slice') => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); st[k] = true; }, onPointerUp: () => { st[k] = false; }, onPointerCancel: () => { st[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const names = prefs.watch ? ['Near', 'Far'] : ['You', 'Computer'];
  return (
    <>
      <div class="cg-hud at-hud">
        <table class="at-board"><tbody>
          {[0, 1].map((i) => <tr key={i}><td>{hud.server === i ? '●' : ''}</td><td class="nm">{names[i]}</td>{LENGTH[prefs.length][1] > 1 && <td>{hud.sets[i]}</td>}<td class="gm">{hud.games[i]}</td></tr>)}
        </tbody></table>
        <span class="at-pts">{hud.pts}{hud.tb ? ' (tie-break)' : ''}{hud.second ? ' · 2nd serve' : ''}</span>
      </div>
      <div class="cg-center fs-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={ref} class="cg-canvas fs-canvas" />
        {hud.stick && <div class="fs-stick" style={{ left: `${hud.stick.x}px`, top: `${hud.stick.y}px` }}><i style={{ transform: `translate(${hud.stick.dx * 30}px, ${hud.stick.dy * 30}px)` }} /></div>}
        <div class="fs-buttons">
          <button class="btn ghost" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPaused(true)}>II</button>
          <button class="btn fs-pass" {...btn('slice')}>SLICE</button>
          <button class="btn primary fs-shoot" {...btn('top')}>HIT</button>
        </div>
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onMenu}>Leave the match</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Arrows or WASD run · Z, Space or J hit with topspin (and serve: press to toss, again to hit) · X or K slice · hold left or right as you hit to aim, up for a short ball, down for a deep one (with slice: a drop or a lob) · P pause</p>
          </div></div>
        )}
      </div>
    </>
  );
}

function AceTennis({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ surf: 'hard', length: 'quick', watch: false, ...disk.get<Partial<Prefs>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play' | 'done'>('menu');
  const [res, setRes] = useState<Game | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const finished = (g: Game) => { setRes(g); setScreen('done'); if (!prefs.watch) onEnd({ won: g.winner === 0, score: g.history.reduce((a, [x]) => a + x, 0) * 50 + g.sets[0] * 300, text: `${g.winner === 0 ? 'You win' : 'You lose'} ${g.history.map(([a, b]) => `${a}–${b}`).join(', ')} on ${SURF[prefs.surf].name.toLowerCase()}.` }); };
  if (screen === 'play') return <Court key={run} prefs={prefs} level={level} seed={seed + run} sfx={sfx} onEnd={finished} onMenu={() => setScreen('menu')} />;
  if (screen === 'done' && res) return (
    <div class="cg-center"><div class="panel center">
      <h2 style={{ color: res.winner === 0 ? 'var(--ok)' : undefined }}>{prefs.watch ? 'Game, set and match' : res.winner === 0 ? 'Game, set and match — you!' : 'The computer takes it'}</h2>
      <p style={{ fontSize: '20px' }}>{res.history.map(([a, b]) => `${a}–${b}`).join('  ')}</p>
      <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
        <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play again</button>
        <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
      </div>
    </div></div>
  );
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="fs-menu">
        <h1 class="fs-title" style={{ color: '#d4e157' }}>ACE<span> TENNIS</span></h1>
        <p class="muted">Singles tennis with topspin and slice, deuces and tie-breaks.</p>
        <div class="field"><label>Court</label><div class="seg">{(Object.keys(SURF) as Surface[]).map((v) => <button key={v} class={prefs.surf === v ? 'on' : ''} onClick={() => save({ ...prefs, surf: v })}>{SURF[v].name}</button>)}</div></div>
        <div class="field"><label>Match</label><div class="seg">{(Object.keys(LENGTH) as Prefs['length'][]).map((v) => <button key={v} class={prefs.length === v ? 'on' : ''} onClick={() => save({ ...prefs, length: v })}>{LENGTH[v][2]}</button>)}</div></div>
        <label class="tt-auto"><input type="checkbox" checked={prefs.watch} onChange={(e) => save({ ...prefs, watch: (e.target as HTMLInputElement).checked })} /> Just watch the computer play itself</label>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play</button>
        <p class="hb-small">Arrows or WASD run · Z or Space hit with topspin · X slice · serve: press once to toss, again near the top to hit · hold left or right as you hit to aim; up plays short, down plays deep (with slice: a drop shot or a lob)</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: AceTennis,
  rules: `## Goal
Win points by making the ball bounce twice on the other side, or by making the computer hit it out or into the net. Points go 15, 30, 40, game — at 40–40 (deuce) you need two points in a row. Win the set by six games (or four in a short set) with a two-game lead; at six games all a tie-break decides it.

## Serving
Press **hit** to toss the ball and press again to strike it — best near the top of the toss. The serve must land in the service box diagonally opposite. Miss it and you get a second serve (slower and safer); miss that too and it's a **double fault**. You serve from alternate sides each point, and serve alternate games.

## Shots
* **Hit** plays topspin: it dips and kicks up after the bounce. **Slice** stays low and slows down.
* Hold **left or right** as you hit to aim across the court.
* Hold **up** (towards the net) for a short, angled ball — with slice a **drop shot**. Hold **down** for depth: a flat drive, or with slice a high **lob**.
* Meet the ball a little in front of you at about waist height for a clean shot; a late or stretched contact can fly out.

**Hard courts** bounce true, **clay** is slow with a high bounce, **grass** is quick and low.

## Controls
Arrows or WASD run · Z, Space or J hit · X or K slice · P pause. On a touch screen, drag on the left half to run.`,
};
export default game;
