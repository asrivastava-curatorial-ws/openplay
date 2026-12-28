/** Gem Ruins — a treasure-hunting puzzle adventure across three worlds (the jungle temples of Angkor
 *  Wat, the castle dungeons of Bavaria and the ice caves of Siberia): dig, push rocks, dodge falling
 *  stones, snakes, spiders, knights, fire and icicles, find red gems in hidden chests, and save your
 *  progress at checkpoints. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { swipe, useKeys, useLoop, onFit, sharp, LAG } from '../../kits/arcade';
import { ROUND, load, step, type Dir, type Level, type St, type WorldId } from './engine';
import { LEVELS, WORLDS } from './levels';
import { Renderer, preview } from './view';

const TICK = 0.14, SPEEDS: [number, string][] = [[0.18, 'Calm'], [TICK, 'Normal'], [0.115, 'Quick']], SAVE = 'gem-ruins:progress';
interface Prog { done: Record<number, { reds: number; best: number }>; world: WorldId; /** seconds for one step */ tick?: number }
interface Result { level: number; time: number; reds: number; redTotal: number; gems: number; lives: number }
const redsIn = (l: Level) => l.rows.join('').split('').filter((c) => c === '$' || c === 'C').length;
const KEYS: Record<string, Dir> = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', a: 'L', d: 'R', w: 'U', s: 'D', A: 'L', D: 'R', W: 'U', S: 'D' };

function Gem({ red, size = 14 }: { red?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" style={{ verticalAlign: '-2px' }}>
      <path d="M2 6 L5 2 H11 L14 6 L8 15 Z" fill={red ? '#ff4d4d' : '#39b8ff'} stroke={red ? '#6b0f1a' : '#0b3d91'} stroke-width="1" />
      <path d="M5 2 L6.5 6 H9.5 L11 2" fill={red ? '#ffb3b3' : '#9be7ff'} />
    </svg>
  );
}

function Play({ index, tick, sfx, onWin, onMap }: { index: number; tick: number; sfx: GameProps['sfx']; onWin(r: Result): void; onMap(): void }) {
  const level = LEVELS[index], world = level.world;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const r = useRef(new Renderer(world)).current;
  const st = useRef({ cur: load(level), prev: load(level), save: load(level), t: 0, queue: [] as Dir[], touch: null as Dir | null, dyingT: 0, ticks: 0, won: false, paused: false, idle: true, saved: new Set<number>() }).current;
  const [hud, setHud] = useState({ gems: 0, need: level.need, reds: 0, keys: 0, mallet: false, lives: 3 });
  const [toast, setToast] = useState<{ text: string; until: number } | null>(level.hint ? { text: level.hint, until: performance.now() + 6000 } : null);
  const [paused, setPaused] = useState(false);
  const [out, setOut] = useState(false);
  st.paused = paused || out;
  const redTotal = redsIn(level);
  const restartLevel = () => { const s = load(level); st.cur = s; st.prev = s; st.save = s; st.dyingT = 0; st.ticks = 0; st.saved.clear(); r.reset(); setOut(false); setPaused(false); };
  const fromCheckpoint = (lives: number) => { const s = { ...st.save, lives, anim: [], ev: [], dead: '' }; st.cur = s; st.prev = s; st.dyingT = 0; r.parts = []; };
  const keys = useKeys((k) => {
    if (KEYS[k]) { st.queue.push(KEYS[k]); if (st.queue.length > 2) st.queue.shift(); }
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p);
    if ((k === 'r' || k === 'R') && !st.cur.dead && !st.won) { st.cur = { ...st.cur, dead: 'You started again from the checkpoint', ev: ['die'] }; }
  });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = sharp(el.clientWidth, el.clientHeight), w = el.clientWidth || 300, h = el.clientHeight || 300; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const off2 = onFit(el, fit);
    const off = swipe(c, (d) => { if (d !== 'tap') st.queue.push(({ left: 'L', right: 'R', up: 'U', down: 'D' } as const)[d]); }, 18);
    return () => { off2(); off(); };
  }, []);
  const tickOnce = () => {
    const held = Object.keys(KEYS).find((k) => keys.current.has(k));
    const d: Dir = st.queue.shift() ?? (held ? KEYS[held] : st.touch) ?? '.';
    st.prev = st.cur; st.cur = step(st.cur, d); st.ticks++; st.idle = d === '.';
    const s = st.cur, W = s.w;
    for (const e of s.ev) {
      switch (e) {
        case 'dig': r.burst(s.px + 0.5, s.py + 0.5, world === 'angkor' ? '#4caf50' : world === 'bavaria' ? '#8d6e63' : '#ffffff', 10, 3, 5); break;
        case 'gem': sfx.play('coin', 0.5); r.burst(s.px + 0.5, s.py + 0.5, '#9be7ff', 14, 3.5, 2); r.pop(s.px, s.py, s.gems >= s.need && st.prev.gems < s.need ? 'Exit open!' : `${s.gems}/${s.need}`, '#9be7ff'); break;
        case 'red': sfx.play('chime', 0.6); r.burst(s.px + 0.5, s.py + 0.5, '#ff6b6b', 20, 4, 2); r.pop(s.px, s.py, 'Red gem!', '#ff8b8b'); break;
        case 'chest': sfx.play('chime', 0.6); r.pop(s.px, s.py - 0.4, 'Red gem!', '#ff8b8b'); r.burst(s.px + 0.5 + s.face, s.py + 0.5, '#ffd166', 18, 4, 3); break;
        case 'life': sfx.play('win', 0.5); r.pop(s.px, s.py - 0.4, 'Extra life!', '#ff7b72'); break;
        case 'key': sfx.play('coin', 0.4); break;
        case 'door': sfx.play('move', 0.6); break;
        case 'smash': sfx.play('capture', 0.6); r.burst(s.px + 0.5 + s.face, s.py + 0.5, '#9e9e9e', 18, 4, 7, 4); break;
        case 'push': sfx.play('thud', 0.25); break;
        case 'splash': sfx.play('pop', 0.5); break;
        case 'squash': sfx.play('boom', 0.4); break;
        case 'crack': sfx.play('tick', 0.5); break;
        case 'shatter': sfx.play('flip', 0.6); break;
        case 'thud': sfx.play('thud', 0.35); break;
        case 'checkpoint': {
          const i = s.py * W + s.px;
          if (!st.saved.has(i)) { st.saved.add(i); r.lit.add(i); st.save = { ...s, anim: [], ev: [] }; sfx.play('chime', 0.5); r.pop(s.px, s.py - 0.3, 'Checkpoint', '#ffd166'); }
          break;
        }
        case 'die': sfx.play('boom', 0.6); r.burst(s.px + 0.5, s.py + 0.5, '#ff7b72', 24, 4, 4); break;
        case 'win': sfx.play('win', 0.7); break;
      }
    }
    // dust where falling things landed, shards where icicles broke
    for (let i = 0; i < s.obj.length; i++) if (st.prev.fall[i] && !s.fall[i] && ROUND(s.obj[i])) r.burst((i % W) + 0.5, Math.floor(i / W) + 0.9, '#bdbdbd', 6, 1.6, 2, 2.5);
    for (const [, to, what] of s.anim) if (what === 'x') r.burst((to % W) + 0.5, Math.floor(to / W) + 0.8, '#e3f4ff', 14, 3, 6, 3);
    for (const [, to] of s.anim) if (s.floor[to] === 'b' && st.prev.floor[to] !== 'b') r.burst((to % W) + 0.5, Math.floor(to / W) + 0.5, '#b3e5fc', 16, 3, 5, 3);
    if (s.won) {
      st.won = true;
      setTimeout(() => onWin({ level: index, time: st.ticks * tick, reds: s.reds, redTotal, gems: s.gems, lives: s.lives }), 900);
    }
  };
  let hudT = 0;
  useLoop((dt, now) => {
    const c = ref.current;
    if (!c) return;
    const s = st.cur;
    if (!st.paused && !st.won) {
      if (s.dead) {
        st.dyingT += dt;
        if (st.dyingT > 1.1) {
          const lives = s.lives - 1;
          if (lives <= 0) { setOut(true); st.dyingT = 0; } else { fromCheckpoint(lives); setToast({ text: `${s.dead} ${lives} ${lives === 1 ? 'life' : 'lives'} left.`, until: performance.now() + 2600 }); }
        }
      } else {
        // when nothing is moving, the first step does not wait for the next tick
        st.t += dt; if (st.idle && st.queue.length && !s.anim.length) st.t = Math.max(st.t, tick);
        while (st.t >= tick) { st.t -= tick; tickOnce(); if (st.cur.dead || st.cur.won) { st.t = 0; break; } }
      }
    }
    const g = c.getContext('2d')!, dpr = c.width / (c.clientWidth || 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    r.draw(g, c.width, c.height, st.cur, st.prev, s.dead || st.won ? 1 : Math.min(1, st.t / tick), now, dt, dpr);
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.12; const q = st.cur; setHud({ gems: q.gems, need: q.need, reds: q.reds, keys: q.keys, mallet: q.mallet, lives: q.lives - (q.dead ? 1 : 0) }); if (toast && performance.now() > toast.until) setToast(null); }
  }, [], LAG);
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__gr = st;
  const hold = (d: Dir) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); st.touch = d; st.queue.push(d); },
    onPointerUp: () => { if (st.touch === d) st.touch = null; },
    onPointerLeave: () => { if (st.touch === d) st.touch = null; },
    onPointerCancel: () => { if (st.touch === d) st.touch = null; },
  });
  return (
    <>
      <div class="cg-hud gr-hud">
        <span class="gr-name">{WORLDS.find((w) => w.id === world)!.name} · {level.name}</span>
        <span><Gem /> <b style={{ color: hud.gems >= hud.need ? 'var(--ok)' : undefined }}>{hud.gems}</b>/{hud.need}</span>
        {redTotal > 0 && <span><Gem red /> {hud.reds}/{redTotal}</span>}
        {hud.keys > 0 && <span style={{ color: '#f2c94c' }}><svg width="18" height="12" viewBox="0 0 18 12" style={{ verticalAlign: '-1px' }}><circle cx="4.5" cy="6" r="3.2" fill="none" stroke="#f2c94c" stroke-width="2" /><path d="M8 6 H17 M14.5 6 V9.5 M11.5 6 V8.5" stroke="#f2c94c" stroke-width="2" /></svg> ×{hud.keys}</span>}
        {hud.mallet && <span title="Mallet"><svg width="16" height="16" viewBox="0 0 16 16" style={{ verticalAlign: '-3px' }}><rect x="7" y="6" width="2.4" height="9" rx="1" fill="#8d6e63" /><rect x="2.5" y="1.5" width="11" height="5" rx="1.5" fill="#bcaaa4" stroke="#4e342e" /></svg></span>}
        <span style={{ color: '#ff7b72' }}>{'♥'.repeat(Math.max(0, Math.min(8, hud.lives)))}</span>
      </div>
      <div class="cg-center" style={{ padding: 0, position: 'relative' }} ref={box}>
        <canvas ref={ref} class="cg-canvas" style={{ width: '100%', height: '100%' }} />
        {toast && <div class="gr-toast">{toast.text}</div>}
        {paused && !out && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn" onClick={() => { setPaused(false); if (!st.cur.dead) st.cur = { ...st.cur, dead: 'You started again from the checkpoint', ev: ['die'] }; }}>Back to checkpoint</button>
              <button class="btn ghost" onClick={onMap}>Map</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>Arrows or WASD (hold to keep walking) · swipe on touch screens · R back to the last checkpoint (costs a life) · P pause</p>
          </div></div>
        )}
        {out && (
          <div class="overlay"><div class="panel center">
            <h2>Out of lives</h2>
            <p class="muted">The ruins win this time. Start the level again from the beginning?</p>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={restartLevel}>Try again</button>
              <button class="btn ghost" onClick={onMap}>Map</button>
            </div>
          </div></div>
        )}
      </div>
      <div class="pad">
        <button class="btn" aria-label="left" {...hold('L')}>◀</button>
        <button class="btn" aria-label="up" {...hold('U')}>▲</button>
        <button class="btn" aria-label="down" {...hold('D')}>▼</button>
        <button class="btn" aria-label="right" {...hold('R')}>▶</button>
        <button class="btn" aria-label="Pause" onClick={() => setPaused(true)}>II</button>
      </div>
    </>
  );
}

function WorldCard({ w, sel, open, done, reds, onPick }: { w: (typeof WORLDS)[0]; sel: boolean; open: boolean; done: number; reds: [number, number]; onPick(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current; if (c) preview(c, load(LEVELS.find((l) => l.world === w.id)!), w.id); }, []);
  const total = LEVELS.filter((l) => l.world === w.id).length;
  return (
    <button class={`gr-world${sel ? ' on' : ''}`} disabled={!open} onClick={onPick}>
      <canvas ref={ref} width={320} height={150} />
      <b>{w.name}</b><span>{w.place}</span>
      <i>{open ? `${done}/${total} cleared · ` : 'Locked · '}<Gem red size={11} /> {reds[0]}/{reds[1]}</i>
    </button>
  );
}

function GemRuins({ sfx, onEnd }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ done: {}, world: 'angkor', ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'map' | 'play' | 'done'>('map');
  const [index, setIndex] = useState(0);
  const [res, setRes] = useState<Result | null>(null);
  const [run, setRun] = useState(0);
  const save = (p: Prog) => { setProg(p); disk.set(SAVE, p); };
  const inWorld = (w: WorldId) => LEVELS.map((l, i) => [l, i] as const).filter(([l]) => l.world === w);
  const doneIn = (w: WorldId) => inWorld(w).filter(([, i]) => prog.done[i]).length;
  const worldOpen = (w: WorldId) => w === 'angkor' || (w === 'bavaria' ? doneIn('angkor') >= 4 : doneIn('bavaria') >= 4);
  const levelOpen = (i: number) => { const l = LEVELS[i], list = inWorld(l.world), k = list.findIndex(([, j]) => j === i); return worldOpen(l.world) && (k === 0 || !!prog.done[list[k - 1][1]] || !!prog.done[i]); };
  const start = (i: number) => { setIndex(i); setRun((n) => n + 1); setScreen('play'); sfx.play('click', 0.5); };
  const win = (r: Result) => {
    const was = prog.done[r.level];
    const n: Prog = { ...prog, done: { ...prog.done, [r.level]: { reds: Math.max(was?.reds || 0, r.reds), best: Math.min(was?.best || Infinity, r.time) } } };
    save(n); setRes(r); setScreen('done');
    if (r.level === LEVELS.length - 1) { const reds = Object.values(n.done).reduce((a, b) => a + b.reds, 0); onEnd({ won: true, score: reds * 100 + Object.keys(n.done).length * 50, text: 'You escaped with the treasures of all three worlds!' }); }
  };
  if (screen === 'play') return <Play key={run} index={index} tick={prog.tick ?? TICK} sfx={sfx} onWin={win} onMap={() => setScreen('map')} />;
  const w = prog.world;
  if (screen === 'done' && res) {
    const next = res.level + 1 < LEVELS.length && levelOpen(res.level + 1) ? res.level + 1 : -1;
    return (
      <div class="cg-center"><div class="panel center gr-panel">
        <h2 style={{ color: 'var(--ok)' }}>{LEVELS[res.level].name} cleared!</h2>
        <p class="muted">{WORLDS.find((x) => x.id === LEVELS[res.level].world)!.name} · {Math.floor(res.time / 60)}:{String(Math.round(res.time % 60)).padStart(2, '0')}</p>
        <p style={{ fontSize: '18px', margin: '10px 0' }}><Gem size={18} /> {res.gems} &nbsp; <Gem red size={18} /> {res.reds}/{res.redTotal}</p>
        {res.redTotal > res.reds && <p class="hb-small">There {res.redTotal - res.reds === 1 ? 'is still a red gem' : `are still ${res.redTotal - res.reds} red gems`} hidden somewhere in this level.</p>}
        {next >= 0 && LEVELS[next].world !== LEVELS[res.level].world && <p style={{ color: '#e3b341' }}>A new world is open: {WORLDS.find((x) => x.id === LEVELS[next].world)!.name}!</p>}
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          {next >= 0 && <button class="btn primary" onClick={() => { if (LEVELS[next].world !== w) save({ ...prog, world: LEVELS[next].world }); start(next); }}>Next level</button>}
          <button class="btn" onClick={() => start(res.level)}>Play again</button>
          <button class="btn ghost" onClick={() => setScreen('map')}>Map</button>
        </div>
      </div></div>
    );
  }
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="gr-map">
        <div class="gr-title">GEM RUINS</div>
        <div class="gr-worlds">
          {WORLDS.map((x) => {
            const list = inWorld(x.id), reds = list.reduce((a, [, i]) => a + (prog.done[i]?.reds || 0), 0), redT = list.reduce((a, [l]) => a + redsIn(l), 0);
            return <WorldCard key={x.id} w={x} sel={x.id === w} open={worldOpen(x.id)} done={doneIn(x.id)} reds={[reds, redT]} onPick={() => save({ ...prog, world: x.id })} />;
          })}
        </div>
        <p class="muted" style={{ textAlign: 'center' }}>{WORLDS.find((x) => x.id === w)!.blurb}{!worldOpen('siberia') ? ' Clear four levels in a world to open the next.' : ''}</p>
        <div class="gr-levels">
          {inWorld(w).map(([l, i], k) => {
            const open = levelOpen(i), d = prog.done[i], rt = redsIn(l);
            return (
              <button key={i} class={`gr-level${d ? ' done' : ''}`} disabled={!open} onClick={() => start(i)}>
                <b>{d ? '✓' : k + 1}</b><span>{open ? l.name : 'Locked'}</span>
                {rt > 0 && <i>{Array.from({ length: rt }, (_, j) => <Gem key={j} red size={10} />).map((gem, j) => <span key={j} style={{ opacity: j < (d?.reds || 0) ? 1 : 0.25 }}>{gem}</span>)}</i>}
              </button>
            );
          })}
        </div>
        <div class="row" style={{ justifyContent: 'center', marginTop: '14px' }}><span class="muted">Speed</span>{SPEEDS.map(([s, n]) => <button key={n} class={`btn sm${(prog.tick ?? TICK) === s ? ' primary' : ''}`} onClick={() => save({ ...prog, tick: s })}>{n}</button>)}</div>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: GemRuins,
  rules: `## Goal
Collect enough blue gems to open the exit, then walk out. Each world has eight levels; clear four to open the next world.

## The worlds
**Angkor Wat** — jungle temples with leaves to cut, rolling stones, snakes, water and spike traps.
**Bavaria** — castle dungeons with spiders, armoured knights, fire vents, cracked walls and portcullis gates.
**Siberia** — ice caves with slippery ice, falling icicles and freezing water.

## How things work
* Walk into leaves, rubble or snow to clear them.
* Rocks and gems fall when nothing holds them up, and roll off other rocks. A falling one crushes you — a resting one does not. Drop a rock on a creature and it turns into a gem.
* Push a rock sideways if there is room behind it. Push or drop a rock into water to make a stepping stone.
* Keys open doors (one key, one door). A mallet breaks cracked walls. A rock or you on a plate holds every gate open.
* On ice you slide until something stops you. Icicles drop when you walk underneath.
* Stand on a checkpoint to save your progress. When you lose a life you start again from the last one.
* Chests hide red gems — and sometimes an extra life.

## Controls
Arrow keys or WASD (hold to keep walking), swipes or the buttons. **R** goes back to the last checkpoint (it costs a life), **P** pauses.`,
};
export default game;
