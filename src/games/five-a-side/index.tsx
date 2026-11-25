/** Five-a-Side — indoor football against the computer or a friend on the same keyboard. Dribble,
 *  pass, shoot (hold for power) and slide-tackle; the ball comes back off the boards. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { clock, newMatch, step, type Match, type Pad } from './engine';
import { KITS, View } from './view';

const SAVE = 'five-a-side:prefs', STEP = 1 / 120;
type Mode = 'cpu' | 'two' | 'watch';
interface Prefs { kit: [number, number]; mins: number; mode: Mode }
const SND: Record<string, [SfxName, number]> = { kick: ['kick', 0.5], pass: ['kick', 0.4], shot: ['kick', 0.8], board: ['thud', 0.4], post: ['bounce', 0.7], goal: ['cheer', 0.9], whistle: ['whistle', 0.6], tackle: ['thud', 0.4], slide: ['whoosh', 0.3], save: ['thud', 0.6], block: ['thud', 0.4], over: ['whistle', 0.7], switch: ['tick', 0.3], foul: ['error', 0.4] };
// one player: arrows or WASD, X/J pass, Z/Space/K shoot. Two players: WASD + F/G and arrows + K/L
const ONE = { up: ['ArrowUp', 'w', 'W'], down: ['ArrowDown', 's', 'S'], left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'], pass: ['x', 'X', 'j', 'J', 'Shift'], shoot: ['z', 'Z', ' ', 'k', 'K'] };
const P1 = { up: ['w', 'W'], down: ['s', 'S'], left: ['a', 'A'], right: ['d', 'D'], pass: ['f', 'F'], shoot: ['g', 'G'] };
const P2 = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], pass: ['k', 'K'], shoot: ['l', 'L'] };

function Kit({ i }: { i: number }) {
  const k = KITS[i];
  return <svg width="26" height="26" viewBox="0 0 26 26"><path d="M8 3 L3 7 L5 12 L8 11 L8 23 L18 23 L18 11 L21 12 L23 7 L18 3 Q13 6 8 3Z" fill={k.shirt} stroke="#0d1117" stroke-width="1" /><rect x="8" y="19" width="10" height="4" fill={k.shorts} /></svg>;
}

function Pitch({ prefs, seed, level, sfx, onEnd, onMenu }: { prefs: Prefs; seed: number; level: number; sfx: GameProps['sfx']; onEnd(m: Match): void; onMenu(): void }) {
  const kits: [typeof KITS[0], typeof KITS[0]] = [KITS[prefs.kit[0]], KITS[prefs.kit[1]]];
  const mRef = useRef<Match | null>(null);
  if (!mRef.current) mRef.current = newMatch(prefs.mins * 60, prefs.mode === 'two' ? [true, true] : prefs.mode === 'watch' ? [false, false] : [true, false], level - 1, seed, [kits[0].name, kits[1].name]);
  const m = mRef.current;
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const st = useRef({ acc: 0, reported: false, stick: null as null | { id: number; x: number; y: number; dx: number; dy: number }, pass: false, shoot: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ score: [0, 0], clock: '00:00', half: 1, phase: m.phase as string, stick: null as null | { x: number; y: number; dx: number; dy: number } });
  const keys = useKeys((k) => { if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p); });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round((el.clientWidth || 300) * dpr); c.height = Math.round((el.clientHeight || 300) * dpr); c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    const blur = () => setPaused(true);
    addEventListener('blur', blur);
    return () => { ro.disconnect(); removeEventListener('blur', blur); };
  }, []);
  const read = (map: typeof ONE, touch: boolean): Pad => {
    const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x));
    let dx = (has(map.right) ? 1 : 0) - (has(map.left) ? 1 : 0), dy = (has(map.down) ? 1 : 0) - (has(map.up) ? 1 : 0);
    if (touch && st.stick) { dx += st.stick.dx; dy += st.stick.dy; }
    const [mx, my] = view.toWorld(dx, dy);
    return { mx, my, pass: has(map.pass) || (touch && st.pass), shoot: has(map.shoot) || (touch && st.shoot) };
  };
  useLoop((dt, now) => {
    const c = ref.current, g = c?.getContext('2d');
    if (!c || !g) return;
    if (!paused) {
      st.acc += dt;
      const pads: [Pad, Pad] = prefs.mode === 'two' ? [read(P1, true), read(P2, false)] : [read(ONE, true), { mx: 0, my: 0, pass: false, shoot: false }];
      while (st.acc >= STEP) { st.acc -= STEP; step(m, STEP, pads); }
    }
    view.draw(g, c.width, c.height, m, kits, now, paused ? 0 : dt);
    for (const e of m.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); if (e === 'goal') view.goal(m.lastGoal, kits); }
    m.events.length = 0;
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud({ score: [...m.score], clock: clock(m), half: m.half, phase: m.phase, stick: st.stick ? { x: st.stick.x, y: st.stick.y, dx: st.stick.dx, dy: st.stick.dy } : null }); }
    if (m.phase === 'over' && !st.reported && m.phaseT > 1.5) { st.reported = true; onEnd(m); }
  });
  // touch: drag on the left half for a joystick; buttons on the right
  const down = (e: PointerEvent) => {
    const el = box.current!, r = el.getBoundingClientRect();
    if (e.clientX - r.left > r.width * 0.55 || st.stick) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    st.stick = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 };
  };
  const move = (e: PointerEvent) => { const s = st.stick; if (!s || s.id !== e.pointerId) return; const r = box.current!.getBoundingClientRect(), dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y, d = Math.hypot(dx, dy), k = d > 8 ? Math.min(1, d / 46) / d : 0; s.dx = dx * k; s.dy = dy * k; };
  const up = (e: PointerEvent) => { if (st.stick?.id === e.pointerId) st.stick = null; };
  const btn = (k: 'pass' | 'shoot') => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); st[k] = true; }, onPointerUp: () => { st[k] = false; }, onPointerCancel: () => { st[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const banner = hud.phase === 'goal' ? 'GOAL!' : hud.phase === 'half' ? 'HALF TIME' : hud.phase === 'over' ? 'FULL TIME' : hud.phase === 'kickoff' ? 'KICK OFF' : '';
  return (
    <>
      <div class="cg-hud fs-hud">
        <span class="fs-team"><Kit i={prefs.kit[0]} /> {kits[0].name}</span>
        <span class="fs-score">{hud.score[0]} – {hud.score[1]}</span>
        <span class="fs-team">{kits[1].name} <Kit i={prefs.kit[1]} /></span>
        <span class="fs-clock">{hud.clock} <i>{hud.half === 1 ? '1st' : '2nd'}</i></span>
      </div>
      <div class="cg-center fs-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={ref} class="cg-canvas fs-canvas" />
        {banner && <div class={`fs-banner${hud.phase === 'goal' ? ' goal' : ''}`}>{banner}</div>}
        {hud.stick && <div class="fs-stick" style={{ left: `${hud.stick.x}px`, top: `${hud.stick.y}px` }}><i style={{ transform: `translate(${hud.stick.dx * 30}px, ${hud.stick.dy * 30}px)` }} /></div>}
        <div class="fs-buttons">
          <button class="btn ghost" aria-label="Pause" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPaused(true)}>II</button>
          <button class="btn fs-pass" aria-label="pass or tackle" {...btn('pass')}>PASS</button>
          <button class="btn primary fs-shoot" aria-label="shoot or switch" {...btn('shoot')}>SHOOT</button>
        </div>
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onMenu}>Leave the match</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>{prefs.mode === 'two' ? 'Left team: WASD, F pass, G shoot. Right team: arrows, K pass, L shoot.' : 'Arrows or WASD run · X or J pass (slide-tackle without the ball) · Z, Space or K shoot — hold for power, aim with up and down; without the ball it switches player · P pause'}</p>
          </div></div>
        )}
      </div>
    </>
  );
}

function FiveASide({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ kit: [0, 1], mins: 3, mode: 'cpu', ...disk.get<Partial<Prefs>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'match' | 'result'>('menu');
  const [res, setRes] = useState<Match | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const pickKit = (side: 0 | 1, i: number) => { const k: [number, number] = [...prefs.kit] as [number, number]; k[side] = i; if (k[0] === k[1]) k[1 - side] = (i + 1) % KITS.length; save({ ...prefs, kit: k }); };
  const finished = (m: Match) => {
    setRes(m); setScreen('result');
    const [a, b] = m.score;
    if (prefs.mode !== 'watch') onEnd(prefs.mode === 'two' ? { won: a !== b, draw: a === b, score: Math.max(a, b), text: a === b ? `A ${a}–${b} draw.` : `${KITS[prefs.kit[a > b ? 0 : 1]].name} win ${Math.max(a, b)}–${Math.min(a, b)}.` } : { won: a > b, draw: a === b, score: a * 100 - b * 50 + 200, text: `${KITS[prefs.kit[0]].name} ${a} – ${b} ${KITS[prefs.kit[1]].name}` });
  };
  if (screen === 'match') return <Pitch key={run} prefs={prefs} seed={seed + run * 7} level={level} sfx={sfx} onEnd={finished} onMenu={() => setScreen('menu')} />;
  if (screen === 'result' && res) {
    const [a, b] = res.score;
    return (
      <div class="cg-center"><div class="panel center fs-panel">
        <h2>Full time</h2>
        <p class="fs-final"><Kit i={prefs.kit[0]} /> {KITS[prefs.kit[0]].name} <b>{a} – {b}</b> {KITS[prefs.kit[1]].name} <Kit i={prefs.kit[1]} /></p>
        <p class="muted">Shots {res.shots[0]} – {res.shots[1]}</p>
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          <button class="btn primary" onClick={() => { setRun((n) => n + 1); setScreen('match'); }}>Play again</button>
          <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
        </div>
      </div></div>
    );
  }
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="fs-menu">
        <h1 class="fs-title">FIVE<span>-A-</span>SIDE</h1>
        <p class="muted">Indoor football, five against five, with boards all round — the ball is always in play.</p>
        <div class="fs-sides">
          {([0, 1] as const).map((side) => (
            <div key={side} class="fs-side">
              <b>{side === 0 ? (prefs.mode === 'watch' ? 'Left team' : 'You') : prefs.mode === 'two' ? 'Player 2' : 'Computer'}</b>
              <div class="fs-kits">{KITS.map((k, i) => <button key={i} class={`fs-kit${prefs.kit[side] === i ? ' on' : ''}`} title={k.name} onClick={() => pickKit(side, i)}><Kit i={i} /></button>)}</div>
              <span>{KITS[prefs.kit[side]].name}</span>
            </div>
          ))}
        </div>
        <div class="field"><label>Match</label><div class="seg">{[['cpu', 'Against the computer'], ['two', 'Two players'], ['watch', 'Watch'] ].map(([v, l]) => <button key={v} class={prefs.mode === v ? 'on' : ''} onClick={() => save({ ...prefs, mode: v as Mode })}>{l}</button>)}</div></div>
        <div class="field"><label>Length of each half</label><div class="seg">{[2, 3, 5].map((n) => <button key={n} class={prefs.mins === n ? 'on' : ''} onClick={() => save({ ...prefs, mins: n })}>{n} min</button>)}</div></div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('match'); }}>Kick off</button>
        <p class="hb-small">Arrows or WASD run · X or J pass (without the ball: slide tackle) · Z, Space or K shoot — hold for power, aim with up and down; without the ball it switches to the nearest player · P pause. On a touch screen drag on the left to run.</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: FiveASide,
  rules: `## Goal
Score more goals than the other side. Each team has a goalkeeper and four outfield players; the boards round the pitch keep the ball in play, so there are no throw-ins or corners.

## Playing
* You control one player at a time — the one with the yellow arrow. When your side has the ball you control whoever has it; when you defend, control jumps to the player nearest the ball (or press **shoot** to switch).
* **Pass** goes to the team-mate in the direction you are pushing. Without the ball, **pass** is a **slide tackle**: hit the ball to win it — hit the man instead and you knock him over.
* **Shoot**: hold to build power (the bar under your player), release to shoot. Push up or down as you let go to aim for a corner. A very hard shot can fly over the bar.
* Stay close to a dribbler to steal the ball. The goalkeepers are run by the computer.
* After a goal the other side kicks off. The match has two halves.

## Controls
One player: arrows or WASD run · X or J pass / tackle · Z, Space or K shoot / switch · P pause. Two players on one keyboard: WASD with F and G, and the arrows with K and L. On a touch screen, drag on the left half to run and use the buttons. In portrait the pitch turns so you attack up the screen.

The computer's team gets sharper with the level in Settings.`,
};
export default game;
