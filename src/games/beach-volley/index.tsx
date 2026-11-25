/** Beach Volley — two-a-side beach volleyball against the computer or a friend. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { newGame, step, type Game, type Pad } from './engine';
import { View } from './view';

const SAVE = 'beach-volley:prefs', STEP = 1 / 120;
type Mode = 'cpu' | 'two' | 'watch';
interface Prefs { mode: Mode; match: 'quick' | 'set' | 'match' }
const MATCH = { quick: [11, 1], set: [21, 1], match: [21, 3] } as const;
const SND: Record<string, [SfxName, number]> = { bump: ['pop', 0.45], spike: ['kick', 0.9], block: ['thud', 0.7], serve: ['kick', 0.6], net: ['thud', 0.4], point: ['chime', 0.4], set: ['win', 0.5], over: ['whistle', 0.6], shank: ['bounce', 0.4], sand: ['thud', 0.3], jump: ['tick', 0.12] };
const ONE = { left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], jump: ['ArrowUp', 'w', 'W'], hit: ['z', 'Z', ' ', 'j', 'J', 'x', 'X'] };
const P1 = { left: ['a', 'A'], right: ['d', 'D'], jump: ['w', 'W'], hit: ['f', 'F', 'g', 'G'] };
const P2 = { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], hit: ['k', 'K', 'l', 'L'] };

function Beach({ prefs, level, seed, sfx, onEnd, onMenu }: { prefs: Prefs; level: number; seed: number; sfx: GameProps['sfx']; onEnd(g: Game): void; onMenu(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) { const [tg, bo] = MATCH[prefs.match]; gRef.current = newGame(prefs.mode === 'two' ? [true, true] : prefs.mode === 'watch' ? [false, false] : [true, false], tg, bo, level - 1, seed); }
  const g = gRef.current;
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const touch = useRef<Pad>({ left: false, right: false, jump: false, hit: false });
  const st = useRef({ acc: 0, reported: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ score: [0, 0], sets: [0, 0], serveTeam: 0 });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const read = (map: typeof ONE, withTouch: boolean): Pad => {
    const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), t = touch.current;
    return { left: has(map.left) || (withTouch && t.left), right: has(map.right) || (withTouch && t.right), jump: has(map.jump) || (withTouch && t.jump), hit: has(map.hit) || (withTouch && t.hit) };
  };
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt;
      const pads: [Pad, Pad] = prefs.mode === 'two' ? [read(P1, true), read(P2, false)] : [read(ONE, true), read(ONE, false)];
      while (st.acc >= STEP) { st.acc -= STEP; const bx = g.ball.x; step(g, STEP, pads); for (const e of g.events) if (e === 'sand') view.splash(bx); }
    }
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); if (e === 'point') view.call(g.call.startsWith('SET') ? 'SET' : g.call, g.ball.x); if (e === 'land') {} }
    g.events.length = 0;
    view.draw(ctx, c.width, c.height, g, now, paused ? 0 : dt);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud({ score: [...g.score], sets: [...g.sets], serveTeam: g.pl[g.server].team }); }
    if (g.phase === 'over' && !st.reported && g.phaseT > 1.5) { st.reported = true; onEnd(g); }
  });
  const hold = (k: keyof Pad) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const names = prefs.mode === 'two' ? ['Player 1', 'Player 2'] : prefs.mode === 'watch' ? ['Blue', 'Red'] : ['You', 'Computer'];
  return (
    <>
      <div class="cg-hud ss2-hud">
        <span class="ss2-name">{hud.serveTeam === 0 && <i class="ss2-serve" />}{names[0]}</span>
        <span class="ss2-score"><b>{hud.score[0]}</b> – <b>{hud.score[1]}</b></span>
        <span class="ss2-name">{names[1]}{hud.serveTeam === 1 && <i class="ss2-serve" />}</span>
        {MATCH[prefs.match][1] > 1 && <span class="muted">sets {hud.sets[0]}–{hud.sets[1]}</span>}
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
            <p class="hb-small" style={{ marginTop: '12px' }}>{prefs.mode === 'two' ? 'Left: A D move, W jump, F hit. Right: ← → move, ↑ jump, K hit.' : '← → or A D move · ↑ or W jump · Z, X, J or Space hit (hold to power a serve) · P pause'}</p>
          </div></div>
        )}
      </div>
      <div class="pad ss2-pad">
        <div class="ss2-group"><button class="btn" {...hold('left')}>◀</button><button class="btn" {...hold('right')}>▶</button></div>
        <button class="btn ghost" onClick={() => setPaused(true)}>II</button>
        <div class="ss2-group"><button class="btn" {...hold('jump')}>JUMP</button><button class="btn primary" {...hold('hit')}>HIT</button></div>
      </div>
    </>
  );
}

function BeachVolley({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ mode: 'cpu', match: 'quick', ...disk.get<Partial<Prefs>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play' | 'done'>('menu');
  const [res, setRes] = useState<Game | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const finished = (g: Game) => {
    setRes(g); setScreen('done');
    if (prefs.mode !== 'watch') onEnd({ won: prefs.mode === 'two' ? true : g.winner === 0, score: g.sets[0] * 100 + g.score[0], text: prefs.mode === 'two' ? `Player ${g.winner + 1}'s pair wins.` : g.winner === 0 ? 'You win on the sand!' : 'The computer pair wins.' });
  };
  if (screen === 'play') return <Beach key={run} prefs={prefs} level={level} seed={seed + run} sfx={sfx} onEnd={finished} onMenu={() => setScreen('menu')} />;
  if (screen === 'done' && res) return (
    <div class="cg-center"><div class="panel center">
      <h2>{prefs.mode === 'cpu' ? (res.winner === 0 ? 'You win!' : 'You lose') : `${res.winner === 0 ? 'Blue' : 'Red'} pair wins`}</h2>
      <p style={{ fontSize: '20px' }}>{MATCH[prefs.match][1] > 1 ? `Sets ${res.sets[0]} – ${res.sets[1]}` : `${res.score[0]} – ${res.score[1]}`}</p>
      <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
        <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play again</button>
        <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
      </div>
    </div></div>
  );
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="fs-menu">
        <h1 class="fs-title" style={{ color: '#f2cc0c' }}>BEACH<span> VOLLEY</span></h1>
        <p class="muted">Two against two on the sand. Dig, set, spike — and block at the net.</p>
        <div class="field"><label>Opponents</label><div class="seg">{[['cpu', 'Computer'], ['two', 'Two players'], ['watch', 'Watch']].map(([v, l]) => <button key={v} class={prefs.mode === v ? 'on' : ''} onClick={() => save({ ...prefs, mode: v as Mode })}>{l}</button>)}</div></div>
        <div class="field"><label>Match</label><div class="seg">{[['quick', 'One set to 11'], ['set', 'One set to 21'], ['match', 'Best of three']].map(([v, l]) => <button key={v} class={prefs.match === v ? 'on' : ''} onClick={() => save({ ...prefs, match: v as Prefs['match'] })}>{l}</button>)}</div></div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play</button>
        <p class="hb-small">← → move · ↑ jump · Z, X or Space hit. Digs happen by themselves when the ball drops onto your arms; press hit to set it up for your partner, and jump at the net and hit to spike (push towards the net for a deep spike, away for a sharp one). Jump at the net as they spike to block.</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: BeachVolley,
  rules: `## Goal
Ground the ball on the other side of the net. Every rally scores a point; the side that wins the rally serves. A set goes to 21 (11 in a quick game, 15 in a deciding third set) and must be won by two.

## Three touches
Each side may touch the ball three times before it goes back over, and nobody may touch it twice in a row (a block does not count).
1. **Dig** — when the ball drops onto your forearms you pass it up to your partner automatically. A hard spike can glance off your arms.
2. **Set** — press **hit** as the ball comes down over your head to put it up high by the net.
3. **Spike** — jump near the net and press **hit** as the ball reaches you. Push towards the net for a deep spike, away for a short, sharp one.

**Block**: jump at the net just as the other side spikes; your hands may stuff the ball straight back down.

**Serve**: hold **hit** to build power, release to serve. Too little and it finds the net; too much and it sails long.

You always play whichever of your pair should touch the ball next — the yellow arrow shows who. The computer moves your partner.

## Controls
← → or A D move · ↑ or W jump · Z, X, J or Space hit · P pause. Two players: A D W and F on the left, the arrows and K on the right.`,
};
export default game;
