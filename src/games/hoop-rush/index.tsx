/** Hoop Rush — two-on-two basketball against the computer or a friend. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { clockText, newGame, step, type Game, type Pad } from './engine';
import { TEAMS, View } from './view';

const SAVE = 'hoop-rush:prefs', STEP = 1 / 120;
type Mode = 'cpu' | 'two' | 'watch';
interface Prefs { mode: Mode; format: 'q2' | 'q3' | 't21' }
const FORMAT = { q2: [120, 0, 'Four 2-minute quarters'], q3: [180, 0, 'Four 3-minute quarters'], t21: [0, 21, 'First to 21'] } as const;
const SND: Record<string, [SfxName, number]> = { dribble: ['thud', 0.18], shot: ['whoosh', 0.35], dunk: ['boom', 0.6], rim: ['bounce', 0.6], board: ['thud', 0.5], score: ['cheer', 0.55], pass: ['whoosh', 0.25], steal: ['pop', 0.5], block: ['thud', 0.7], rebound: ['tick', 0.3], buzzer: ['siren', 0.4], over: ['whistle', 0.6], jump: ['tick', 0.1], bounce: ['thud', 0.25] };
const ONE = { left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], jump: ['ArrowUp', 'w', 'W'], shoot: ['z', 'Z', ' ', 'j', 'J'], pass: ['x', 'X', 'k', 'K'] };
const P1 = { left: ['a', 'A'], right: ['d', 'D'], jump: ['w', 'W'], shoot: ['f', 'F'], pass: ['g', 'G'] };
const P2 = { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], shoot: ['k', 'K'], pass: ['l', 'L'] };

function Arena({ prefs, level, seed, sfx, onEnd, onMenu }: { prefs: Prefs; level: number; seed: number; sfx: GameProps['sfx']; onEnd(g: Game): void; onMenu(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) { const [ql, tg] = FORMAT[prefs.format]; gRef.current = newGame(prefs.mode === 'two' ? [true, true] : prefs.mode === 'watch' ? [false, false] : [true, false], ql || 120, tg, level - 1, seed); }
  const g = gRef.current;
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const touch = useRef<Pad>({ left: false, right: false, jump: false, shoot: false, pass: false });
  const st = useRef({ acc: 0, reported: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ score: [0, 0], clock: '', quarter: 1, shot: 24 });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const read = (map: typeof ONE, withTouch: boolean): Pad => {
    const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), t = touch.current;
    return { left: has(map.left) || (withTouch && t.left), right: has(map.right) || (withTouch && t.right), jump: has(map.jump) || (withTouch && t.jump), shoot: has(map.shoot) || (withTouch && t.shoot), pass: has(map.pass) || (withTouch && t.pass) };
  };
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) { st.acc += dt; const pads: [Pad, Pad] = prefs.mode === 'two' ? [read(P1, true), read(P2, false)] : [read(ONE, true), read(ONE, false)]; while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, pads); } }
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); if (e === 'score') { view.call(g.call); view.swish(g.ball.x > 0 ? 0 : 1); } if (e === 'buzzer' && g.call) view.call(g.call); }
    g.events.length = 0;
    view.draw(ctx, c.width, c.height, g, now, paused ? 0 : dt);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud({ score: [...g.score], clock: clockText(g), quarter: g.quarter, shot: Math.ceil(g.shot) }); }
    if (g.phase === 'over' && !st.reported && g.phaseT > 1.2) { st.reported = true; onEnd(g); }
  });
  const hold = (k: keyof Pad) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const timed = !FORMAT[prefs.format][1];
  return (
    <>
      <div class="cg-hud hr-hud">
        <span class="hr-team" style={{ color: TEAMS[0].jersey }}>{prefs.mode === 'cpu' ? 'YOU' : TEAMS[0].name.toUpperCase()}</span>
        <span class="hr-score">{hud.score[0]}<i>:</i>{hud.score[1]}</span>
        <span class="hr-team" style={{ color: TEAMS[1].jersey }}>{prefs.mode === 'cpu' ? 'CPU' : TEAMS[1].name.toUpperCase()}</span>
        {timed ? <span class="hr-clock">Q{Math.min(4, hud.quarter)}{hud.quarter > 4 ? ' OT' : ''} {hud.clock}</span> : <span class="hr-clock">first to {FORMAT[prefs.format][1]}</span>}
        <span class={`hr-shot${hud.shot <= 5 ? ' low' : ''}`}>{hud.shot}</span>
      </div>
      <div class="cg-center ss2-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas ss2-canvas" />
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onMenu}>Leave the game</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>{prefs.mode === 'two' ? 'Left team: A D move, W jump, F shoot/steal, G pass/switch. Right team: ← → move, ↑ jump, K shoot/steal, L pass/switch.' : '← → or A D move · ↑ or W jump (block, or dunk near the rim) · hold Z / Space and let go in the green to shoot; on defence it steals · X passes; on defence it switches player · P pause'}</p>
          </div></div>
        )}
      </div>
      <div class="pad ss2-pad">
        <div class="ss2-group"><button class="btn" {...hold('left')}>◀</button><button class="btn" {...hold('right')}>▶</button></div>
        <button class="btn ghost" onClick={() => setPaused(true)}>II</button>
        <div class="ss2-group"><button class="btn" {...hold('jump')}>JUMP</button><button class="btn" {...hold('pass')}>PASS</button><button class="btn primary" {...hold('shoot')}>SHOOT</button></div>
      </div>
    </>
  );
}

function HoopRush({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ mode: 'cpu', format: 'q2', ...disk.get<Partial<Prefs>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play' | 'done'>('menu');
  const [res, setRes] = useState<Game | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const finished = (g: Game) => { setRes(g); setScreen('done'); if (prefs.mode !== 'watch') onEnd({ won: prefs.mode === 'two' ? true : g.winner === 0, score: g.score[0], text: `${g.score[0]} – ${g.score[1]}` }); };
  if (screen === 'play') return <Arena key={run} prefs={prefs} level={level} seed={seed + run} sfx={sfx} onEnd={finished} onMenu={() => setScreen('menu')} />;
  if (screen === 'done' && res) return (
    <div class="cg-center"><div class="panel center">
      <h2>{prefs.mode === 'cpu' ? (res.winner === 0 ? 'You win!' : 'The computer wins') : `${TEAMS[res.winner as 0 | 1].name} wins`}</h2>
      <p style={{ fontSize: '24px', fontWeight: 800 }}>{res.score[0]} – {res.score[1]}</p>
      <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
        <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Play again</button>
        <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
      </div>
    </div></div>
  );
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="fs-menu">
        <h1 class="fs-title" style={{ color: '#f0883e' }}>HOOP<span> RUSH</span></h1>
        <p class="muted">Two-on-two basketball: drive, shoot from deep, dunk, block and steal.</p>
        <div class="field"><label>Opponents</label><div class="seg">{[['cpu', 'Computer'], ['two', 'Two players'], ['watch', 'Watch']].map(([v, l]) => <button key={v} class={prefs.mode === v ? 'on' : ''} onClick={() => save({ ...prefs, mode: v as Mode })}>{l}</button>)}</div></div>
        <div class="field"><label>Game</label><div class="seg">{(Object.keys(FORMAT) as Prefs['format'][]).map((v) => <button key={v} class={prefs.format === v ? 'on' : ''} onClick={() => save({ ...prefs, format: v })}>{FORMAT[v][2]}</button>)}</div></div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Tip off</button>
        <p class="hb-small">← → move · ↑ jump · hold Z or Space to rise into a shot and let go when the meter is in the green — jump near the rim to dunk · X pass · on defence Z steals, ↑ blocks and X switches player</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: HoopRush,
  rules: `## Goal
Score more points than the other pair. A basket is worth **two**, or **three** from beyond the arc. You attack the basket on the right.

## Offence
* **Shoot**: hold the shoot button — your player gathers and the meter fills. Let go when it is in the **green** for the best chance. Shots taken with a defender in your face, or from far out, miss more often. A shot is real physics: it can hit the rim, bounce off the board or drop clean through.
* **Dunk**: jump close to the rim and shoot. A defender who goes up with you can stuff it.
* **Pass** to your team-mate; a defender in the way can steal it.
* You must shoot within 24 seconds (the shot clock top right).

## Defence
* **Steal**: press shoot right next to the man with the ball.
* **Block**: jump as he shoots.
* **Switch**: press pass to control your other player. You can't walk through an opponent — stand in his way.
* Grab rebounds off the rim and the board.

## Controls
← → or A D move · ↑ or W jump · Z, Space or J shoot / steal · X or K pass / switch · P pause. Two players on one keyboard: A D W with F and G, and the arrows with K and L.`,
};
export default game;
