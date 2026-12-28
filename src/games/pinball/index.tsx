/** Pinball: Nebula Patrol — a space-cadet style table: pick missions on the mission targets, accept
 *  them on the launch ramp and work your way up from Cadet to Fleet Admiral. Keyboard as on the old
 *  table (Z and / flippers, Space plunger, X . ↑ to bump the table, F2 new game, F3 pause), touch the
 *  left or right half of the table to flip on phones, and the classic typed codes still work. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { CODES, RANKS, TH, TW, code, drag, newGame, nudge, status, step, type Game } from './engine';
import { draw } from './view';
import { Clock, LAG, sharp } from '../../kits/arcade';

const BEST = 'pinball:best';
type Hud = { score: number; ball: number; extra: number; rank: number; status: string; msgs: string[]; fuel: boolean[]; mult: number; lane: boolean; over: boolean; debug: boolean };
const SOUND: Record<string, [SfxName, number]> = {
  bumper: ['pop', 0.5], sling: ['bounce', 0.35], flip: ['tick', 0.25], launch: ['whoosh', 0.6], target: ['click', 0.5], drop: ['thud', 0.5], roll: ['tick', 0.35],
  hole: ['thud', 0.6], eject: ['whoosh', 0.3], ramp: ['whoosh', 0.45], rampDone: ['chime', 0.35], orbit: ['whoosh', 0.55], hyper: ['chime', 0.7], mission: ['win', 0.7],
  rank: ['chime', 0.7], accept: ['chime', 0.6], abort: ['error', 0.6], fuel: ['tick', 0.4], tilt: ['error', 0.8], nudge: ['thud', 0.25], drain: ['lose', 0.5], saved: ['chime', 0.5],
  extra: ['coin', 0.7], jackpot: ['coin', 0.8], multi: ['siren', 0.5], mult: ['coin', 0.5], bank: ['chime', 0.5], over: ['lose', 0.7], well: ['whoosh', 0.5],
};
const inLane = (g: Game) => g.balls.some((b) => b.x > 362 && b.y > 600 && Math.abs(b.vy) < 5);
const hudOf = (g: Game): Hud => ({ score: g.score, ball: g.ball, extra: g.extra, rank: g.rank, status: status(g), msgs: g.msgs.slice(), fuel: g.fuel.slice(), mult: g.mult, lane: inLane(g), over: g.over, debug: g.debug });

function Pinball({ sfx, onEnd, newGame: fresh }: GameProps) {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ g: newGame(), keys: { left: false, right: false, plunge: false }, touch: new Map<number, 'left' | 'right' | 'plunge' | 'drag'>(), buf: '', ended: false, paused: false, last: [0, 0, 0] as [number, number, number] }).current;
  const [hud, setHud] = useState<Hud>(() => hudOf(st.g));
  const [best, setBest] = useState(() => disk.get(BEST, 0));
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<{ text: string; until: number } | null>(null);
  const restart = () => { st.g = newGame(); st.ended = false; st.buf = ''; setHud(hudOf(st.g)); setToast(null); };
  const pause = (p: boolean) => { st.paused = p; setPaused(p); };
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } restart(); }, [fresh]);

  // keyboard: flippers on Z / Left Shift and / / Right Shift (arrows work too), plunger on Space
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.code, g = st.g;
      // typed codes: a key that continues one of the old codes does not also flip, bump or plunge
      let typing = false;
      if (e.key.length === 1 && !e.repeat) {
        const nb = (st.buf + e.key.toLowerCase()).slice(-12);
        st.buf = nb;
        const done = CODES.find((c) => nb.endsWith(c));
        typing = !!done || CODES.some((c) => { for (let n = Math.min(c.length - 1, nb.length); n >= 2; n--) if (nb.endsWith(c.slice(0, n))) return true; return false; });
        if (done) { const msg = code(g, done); st.buf = ''; setToast({ text: msg, until: performance.now() + 2600 }); sfx.play('chime', 0.6); }
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'F2', 'F3'].includes(k)) e.preventDefault();
      if (k === 'F2') { restart(); return; }
      if (k === 'F3' || k === 'KeyP' || k === 'Escape') { if (!e.repeat) pause(!st.paused); return; }
      if (typing || st.paused) return;
      if (k === 'KeyZ' || k === 'ShiftLeft' || k === 'ArrowLeft') st.keys.left = true;
      else if (k === 'Slash' || k === 'ShiftRight' || k === 'ArrowRight') st.keys.right = true;
      else if (k === 'Space' || k === 'ArrowDown' || k === 'Enter') st.keys.plunge = true;
      else if (!e.repeat && k === 'KeyX') nudge(g, 1, 0);
      else if (!e.repeat && k === 'Period') nudge(g, -1, 0);
      else if (!e.repeat && k === 'ArrowUp') nudge(g, 0, -1);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.code;
      if (k === 'KeyZ' || k === 'ShiftLeft' || k === 'ArrowLeft') st.keys.left = false;
      else if (k === 'Slash' || k === 'ShiftRight' || k === 'ArrowRight') st.keys.right = false;
      else if (k === 'Space' || k === 'ArrowDown' || k === 'Enter') st.keys.plunge = false;
    };
    const blur = () => { st.keys.left = st.keys.right = st.keys.plunge = false; };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }, []);

  // the frame loop
  useEffect(() => {
    let raf = 0, hudT = 0, alive = true; const clock = new Clock(LAG);
    const frame = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const dt = clock.next(now);
      const c = ref.current, g = st.g;
      if (!c || document.hidden) return;
      const held = [...st.touch.values()];
      const inp = { left: st.keys.left || held.includes('left'), right: st.keys.right || held.includes('right'), plunge: st.keys.plunge || held.includes('plunge') };
      if (!st.paused && !g.over) { const n = Math.ceil(dt / (1 / 60) - 1e-6); for (let k = 0; k < n; k++) step(g, dt / n, inp); }
      for (const e of g.events) { const s = SOUND[e]; if (s) sfx.play(s[0], s[1]); }
      if (g.events.some((e) => e === 'mission' || e === 'rank' || e === 'multi' || e === 'hyper' || e === 'abort' || e === 'saved' || e === 'extra')) setToast({ text: g.msgs[g.msgs.length - 1], until: performance.now() + 2800 });
      g.events.length = 0;
      // keep the backing store sharp at whatever size the table is shown
      const dpr = sharp(c.clientWidth, c.clientHeight, 2.5), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
      const ctx = c.getContext('2d');
      if (ctx) { ctx.setTransform(c.width / TW, 0, 0, c.height / TH, 0, 0); draw(ctx, g, now / 1000); }
      hudT -= dt;
      if (hudT <= 0) { hudT = 0.1; setHud(hudOf(g)); }
      if (g.over && !st.ended) {
        st.ended = true;
        const was = disk.get(BEST, 0);
        if (g.score > was) { disk.set(BEST, g.score); setBest(g.score); }
        onEnd({ score: g.score, text: `Final rank: ${RANKS[g.rank]} · ${g.missionsDone} mission${g.missionsDone === 1 ? '' : 's'} completed${g.score > was ? ' · new high score!' : ''}` });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => { if (toast) { const id = setTimeout(() => setToast(null), Math.max(0, toast.until - performance.now())); return () => clearTimeout(id); } }, [toast]);

  // touch and mouse: left half flips left, right half flips right; the shooter lane pulls the plunger
  const pos = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * TW, ((e.clientY - r.top) / r.height) * TH] as const; };
  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    const [x, y] = pos(e), g = st.g;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (g.debug && g.balls.some((b) => Math.hypot(b.x - x, b.y - y) < 32)) { st.touch.set(e.pointerId, 'drag'); st.last = [x, y, performance.now()]; drag(g, x, y, 0, 0); return; }
    st.touch.set(e.pointerId, inLane(g) && x > 300 && y > 520 ? 'plunge' : x < TW / 2 ? 'left' : 'right');
  };
  const onMove = (e: PointerEvent) => {
    if (st.touch.get(e.pointerId) !== 'drag') return;
    const [x, y] = pos(e), now = performance.now(), dt = Math.max(0.008, (now - st.last[2]) / 1000);
    const vx = Math.max(-2000, Math.min(2000, (x - st.last[0]) / dt)), vy = Math.max(-2000, Math.min(2000, (y - st.last[1]) / dt));
    drag(st.g, x, y, vx, vy); st.last = [x, y, now];
  };
  const onUp = (e: PointerEvent) => { st.touch.delete(e.pointerId); };
  const launchBtn = {
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); st.touch.set(e.pointerId, 'plunge'); },
    onPointerUp: (e: PointerEvent) => { e.stopPropagation(); st.touch.delete(e.pointerId); },
    onPointerCancel: (e: PointerEvent) => st.touch.delete(e.pointerId),
  };

  return (
    <div class="pb-wrap">
      <aside class="pb-side">
        <div class="pb-lcd pb-scorebox">
          <div class="pb-score">{hud.score.toLocaleString('en-IN')}</div>
          <div class="pb-row"><span>Ball <b>{hud.ball}</b>{hud.extra > 0 && <> +{hud.extra}</>}</span><span>×{hud.mult}</span><span class="pb-rank">{RANKS[hud.rank]}</span></div>
        </div>
        <div class="pb-lcd pb-mission">
          <div class="pb-status">{hud.status}</div>
          <ul class="pb-msgs">{hud.msgs.slice(-3).map((m, i) => <li key={i + m}>{m}</li>)}</ul>
        </div>
        <div class="pb-lcd pb-fuel"><span>Fuel</span>{hud.fuel.map((f, i) => <i key={i} class={f ? 'on' : ''}>{'FUEL'[i]}</i>)}</div>
        <div class="pb-small pb-best">High score {Math.max(best, hud.score).toLocaleString('en-IN')}</div>
        <div class="pb-small pb-keys">
          <b>Z</b> / <b>L-Shift</b> left flipper · <b>/</b> / <b>R-Shift</b> right flipper · hold <b>Space</b> to pull the plunger · <b>X</b> <b>.</b> <b>↑</b> bump the table · <b>F2</b> new game · <b>F3</b> pause
          {hud.debug && <div style={{ color: '#7ee787' }}>Hidden test: drag the ball with the mouse.</div>}
        </div>
        <button class="btn ghost pb-pause" onClick={() => pause(true)}>Pause</button>
      </aside>
      <div class="pb-stage" ref={box}>
        <div class="pb-table" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()}>
          <canvas ref={ref} />
          {hud.lane && !paused && <button class="pb-launch" {...launchBtn}>Hold to launch</button>}
          {toast && <div class="pb-toast">{toast.text}</div>}
        </div>
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <p class="muted">{status(st.g)}</p>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => pause(false)}>Resume</button>
              <button class="btn ghost" onClick={() => { restart(); pause(false); }}>New game</button>
            </div>
          </div></div>
        )}
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Pinball,
  rules: `A space-cadet pinball table. You start as a Cadet; complete missions to be promoted, all the way to Fleet Admiral.

Missions: hit one of the three yellow mission targets on the right to choose a mission (top, middle or bottom; light all three for a special one), then shoot the launch ramp to accept it. The panel shows what the mission needs. Each rank group has its own missions, and Admirals can take on the Maelstrom multiball.

Fuel drains while you play — one F-U-E-L light every 20 seconds. Rolling over a lit-out fuel lane relights it and the launch ramp refuels you completely. Run out of fuel and the current mission is aborted.

Shots: the left flipper's tip feeds the launch ramp, the right flipper's tip goes up the hyperspace chute. Four hyperspace shots raise the centre post and light an extra ball in the outlanes. Knock down all three drop targets to open the black hole (and switch on the gravity well); the two wormholes swap your ball from one to the other. The three re-entry lanes at the top upgrade the attack bumpers and raise the field multiplier — the flipper buttons move their lights. Every three missions lights an extra ball at the black hole. A ball that drains in the first seconds after launch is re-deployed.

Controls: Z or Left Shift — left flipper; / or Right Shift — right flipper (the arrow keys also work); hold Space to pull the plunger and let go to launch; X, . and ↑ bump the table (too many bumps and it tilts); F2 new game; F3 or P pause. On a touch screen, touch the left or right half of the table to flip and hold the launch button to plunge.

The old typed codes work too: hidden test, 1max, bmax, gmax, rmax, hmax and omax.`,
};
export default game;
