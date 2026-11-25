/** Shuttle Smash — singles badminton against the computer or a friend on one keyboard. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { newGame, step, type Game, type Pad } from './engine';
import { View } from './view';

const SAVE = 'shuttle-smash:prefs', STEP = 1 / 120;
type Mode = 'cpu' | 'two' | 'watch';
interface Prefs { mode: Mode; match: 'quick' | 'game' | 'match' }
const MATCH = { quick: [11, 1], game: [21, 1], match: [21, 3] } as const;
const SND: Record<string, [SfxName, number]> = { hit: ['pop', 0.5], smash: ['kick', 0.8], soft: ['tick', 0.6], net: ['thud', 0.4], point: ['chime', 0.4], game: ['win', 0.5], over: ['whistle', 0.5], swish: ['whoosh', 0.12], jump: ['tick', 0.1] };
const ONE = { left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], jump: ['ArrowUp', 'w', 'W'], power: ['z', 'Z', ' ', 'j', 'J'], touch: ['x', 'X', 'k', 'K'] };
const P1 = { left: ['a', 'A'], right: ['d', 'D'], jump: ['w', 'W'], power: ['f', 'F'], touch: ['g', 'G'] };
const P2 = { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], power: ['k', 'K'], touch: ['l', 'L'] };

function Court({ prefs, level, seed, sfx, onEnd, onMenu }: { prefs: Prefs; level: number; seed: number; sfx: GameProps['sfx']; onEnd(g: Game): void; onMenu(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) { const [tg, bo] = MATCH[prefs.match]; gRef.current = newGame(prefs.mode === 'two' ? [true, true] : prefs.mode === 'watch' ? [false, false] : [true, false], tg, bo, level - 1, seed); }
  const g = gRef.current;
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const touch = useRef<Pad>({ left: false, right: false, jump: false, power: false, touch: false });
  const st = useRef({ acc: 0, reported: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ score: [0, 0], games: [0, 0], server: 0 });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const read = (map: typeof ONE, withTouch: boolean): Pad => {
    const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), t = touch.current;
    return { left: has(map.left) || (withTouch && t.left), right: has(map.right) || (withTouch && t.right), jump: has(map.jump) || (withTouch && t.jump), power: has(map.power) || (withTouch && t.power), touch: has(map.touch) || (withTouch && t.touch) };
  };
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt;
      const pads: [Pad, Pad] = prefs.mode === 'two' ? [read(P1, true), read(P2, false)] : [read(ONE, true), read(ONE, false)];
      while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, pads); }
    }
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); if (e === 'point') view.call(g.call.startsWith('GAME') ? 'GAME' : g.call, g.s.x); }
    g.events.length = 0;
    view.draw(ctx, c.width, c.height, g, now, paused ? 0 : dt);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud({ score: [...g.score], games: [...g.games], server: g.server }); }
    if (g.phase === 'over' && !st.reported && g.phaseT > 1.5) { st.reported = true; onEnd(g); }
  });
  const hold = (k: keyof Pad) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const names = prefs.mode === 'two' ? ['Player 1', 'Player 2'] : prefs.mode === 'watch' ? ['Blue', 'Red'] : ['You', 'Computer'];
  return (
    <>
      <div class="cg-hud ss2-hud">
        <span class="ss2-name">{hud.server === 0 && <i class="ss2-serve" />}{names[0]}</span>
        <span class="ss2-score"><b>{hud.score[0]}</b> – <b>{hud.score[1]}</b></span>
        <span class="ss2-name">{names[1]}{hud.server === 1 && <i class="ss2-serve" />}</span>
        {MATCH[prefs.match][1] > 1 && <span class="muted">games {hud.games[0]}–{hud.games[1]}</span>}
      </div>
      <div class="cg-center ss2-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas ss2-canvas" />
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onMenu}>Leave the match</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>{prefs.mode === 'two' ? 'Left: A D move, W jump, F power, G touch. Right: ← → move, ↑ jump, K power, L touch.' : '← → or A D move · ↑ or W jump · Z, Space or J power shot · X or K touch shot · P pause'}</p>
          </div></div>
        )}
      </div>
      <div class="pad ss2-pad">
        <div class="ss2-group"><button class="btn" {...hold('left')}>◀</button><button class="btn" {...hold('right')}>▶</button></div>
        <button class="btn ghost" onClick={() => setPaused(true)}>II</button>
        <div class="ss2-group"><button class="btn" {...hold('jump')}>JUMP</button><button class="btn" {...hold('touch')}>TOUCH</button><button class="btn primary" {...hold('power')}>POWER</button></div>
      </div>
    </>
  );
}

function ShuttleSmash({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ mode: 'cpu', match: 'game', ...disk.get<Partial<Prefs>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play' | 'done'>('menu');
  const [res, setRes] = useState<Game | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const finished = (g: Game) => {
    setRes(g); setScreen('done');
    if (prefs.mode !== 'watch') onEnd({ won: prefs.mode === 'two' ? true : g.winner === 0, score: g.games[0] * 100 + g.score[0], text: prefs.mode === 'two' ? `Player ${g.winner + 1} wins.` : g.winner === 0 ? 'You win the match!' : 'The computer wins this time.' });
  };
  if (screen === 'play') return <Court key={run} prefs={prefs} level={level} seed={seed + run} sfx={sfx} onEnd={finished} onMenu={() => setScreen('menu')} />;
  if (screen === 'done' && res) return (
    <div class="cg-center"><div class="panel center">
      <h2>{prefs.mode === 'cpu' ? (res.winner === 0 ? 'You win!' : 'You lose') : `${res.winner === 0 ? 'Left' : 'Right'} player wins`}</h2>
      <p style={{ fontSize: '20px' }}>{MATCH[prefs.match][1] > 1 ? `Games ${res.games[0]} – ${res.games[1]}` : `${res.score[0]} – ${res.score[1]}`}</p>
      <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
        <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play again</button>
        <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
      </div>
    </div></div>
  );
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="fs-menu">
        <h1 class="fs-title" style={{ color: '#58a6ff' }}>SHUTTLE<span> SMASH</span></h1>
        <p class="muted">Singles badminton. Meet the shuttle high to smash, chest-high to drive, low to lift or play a net shot.</p>
        <div class="field"><label>Opponent</label><div class="seg">{[['cpu', 'Computer'], ['two', 'Two players'], ['watch', 'Watch']].map(([v, l]) => <button key={v} class={prefs.mode === v ? 'on' : ''} onClick={() => save({ ...prefs, mode: v as Mode })}>{l}</button>)}</div></div>
        <div class="field"><label>Match</label><div class="seg">{[['quick', 'One game to 11'], ['game', 'One game to 21'], ['match', 'Best of three']].map(([v, l]) => <button key={v} class={prefs.match === v ? 'on' : ''} onClick={() => save({ ...prefs, match: v as Prefs['match'] })}>{l}</button>)}</div></div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play</button>
        <p class="hb-small">← → or A D move · ↑ or W jump · Z, Space or J power (smash, clear, drive, lift) · X or K touch (drop, block, net shot) · hold towards the net for a steeper smash or shorter drop</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: ShuttleSmash,
  rules: `## Goal
Win rallies: make the shuttle land in your opponent's half, or make them hit it out or into the net. Every rally scores a point and the winner of the rally serves next. A game goes to 21 points (11 in a quick game) and you must win by two — at 29–29 the next point wins.

## Shots
Which shot you play depends on where you meet the shuttle and which button you press:
* **High** (above your head): **power** smashes — jump for an even steeper, faster one — or, if you hold away from the net, plays a deep clear. **Touch** plays a drop shot that falls just over the net.
* **Chest high**: **power** drives it flat and fast; **touch** blocks it short.
* **Low**: **power** lifts it high to the back; **touch** plays a tight net shot.
* Serve with **power** for a high, deep serve or **touch** for a short one — a short serve must pass the short service line.

The shuttle slows down very quickly after it is hit and then drops steeply, so move to where it will come down. A clean contact goes where you aim; a stretched one can fly long.

## Controls
← → or A D move · ↑ or W jump · Z, Space or J power · X or K touch · P pause. Two players: left uses A D W with F and G, right uses the arrows with K and L.`,
};
export default game;
