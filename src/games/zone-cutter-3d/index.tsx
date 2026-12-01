/** Zone Cutter 3D — a 3D territory-cutting game in the spirit of the classic flying Xonix remakes:
 *  five kinds of game, 40 Classic levels, 30 Challenges, eight 3D worlds in a glass-walled room,
 *  seven kinds of monster (sea balls, land cubes, diving drones), bonuses that help or hinder, four
 *  cameras and a time limit on every level. The outer rim is always safe. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { engineLoop, type LoopSound } from '../../core/audio';
import { swipe } from '../../kits/arcade';
import { BONUS_INFO, GW, LAND, newGame, pct, steer, step, type Game, type Mode } from './engine';
import { CHALLENGES, CLASSIC_LEVELS, FREE_DEFAULT, MON_INFO, MON_ORDER, THEMES, classicDef, type FreeOpts, type LevelDef, type MonK } from './levels';
import { View, type CamMode } from './view';

type Screen = 'menu' | 'challenges' | 'free' | 'play' | 'over';
interface Progress { done: number[]; reached: number; best: Record<string, number> }
interface Hud { level: string; world: string; pct: number; goal: number; time: number; clock: number; lives: number; score: number; fx: Game['fx']; mode: Mode }
const MODES: { id: Mode; name: string; blurb: string }[] = [
  { id: 'classic', name: 'Classic', blurb: `${CLASSIC_LEVELS} levels across eight worlds. Three lives and a clock on every level.` },
  { id: 'challenge', name: 'Challenges', blurb: '30 hand-made boards with walls, islands and nasty monster mixes.' },
  { id: 'trial', name: 'Time Trial', blurb: 'Three minutes on one clock. Clearing a level adds 40 seconds; getting caught costs 10.' },
  { id: 'survival', name: 'Survival', blurb: 'One life, no clock. Every wave brings more monsters.' },
  { id: 'free', name: 'Free play', blurb: 'Pick the monsters, the speed and the world. No pressure.' },
];
const CAMS: { id: CamMode; name: string }[] = [{ id: 'overview', name: 'Overview' }, { id: 'chase', name: 'Chase' }, { id: 'side', name: 'Side' }, { id: 'top', name: 'Top' }];
const DIRS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };
const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}` : '∞');
const monList = (d: LevelDef) => MON_ORDER.filter((k) => d.mons[k]).map((k) => `${d.mons[k]} ${MON_INFO[k].name.toLowerCase()}${(d.mons[k] || 0) > 1 ? 's' : ''}`).join(', ');

function ZoneCutter({ seed, sfx, onEnd }: GameProps) {
  const mount = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const game = useRef<Game | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [hud, setHud] = useState<Hud | null>(null);
  const [msg, setMsg] = useState<{ text: string; sub?: string; until: number; bad?: boolean } | null>(null);
  const [intro, setIntro] = useState<{ k: MonK; until: number }[] | null>(null);
  /** monsters you have met before (kept between games): each new one gets an introduction card */
  const seenMons = useRef(new Set<MonK>(disk.get<MonK[]>('zone-cutter:met', [])));
  const [paused, setPaused] = useState(false);
  const [cam, setCam] = useState<CamMode>(() => disk.get<CamMode>('zone-cutter:cam', 'overview'));
  const [prog, setProg] = useState<Progress>(() => ({ done: [], reached: 1, best: {}, ...disk.get<Partial<Progress>>('zone-cutter:progress', {}) }));
  const [free, setFree] = useState<FreeOpts>(() => ({ ...FREE_DEFAULT, ...disk.get<Partial<FreeOpts>>('zone-cutter:free', {}) }));
  const [startAt, setStartAt] = useState(1);
  const [last, setLast] = useState<{ mode: Mode; level: number; g: Game } | null>(null);
  const [noGL, setNoGL] = useState(false);
  const st = useRef({ screen, paused, cam, last: null as null | { mode: Mode; level: number } });
  st.current.screen = screen; st.current.paused = paused; st.current.cam = cam;
  const runs = useRef(0);
  /** on tall screens the field is turned a quarter: screen up is then grid −x */
  const toGrid = (d: [number, number]): [number, number] => (view.current?.rot ? [d[1], -d[0]] : d);
  const saveProg = (f: (p: Progress) => Progress) => setProg((p) => { const n = f(p); disk.set('zone-cutter:progress', n); return n; });

  const demo = () => {
    const g = newGame('free', { seed: seed ^ 0x5a5a, free: { mons: { ball: 4, fast: 1, eater: 1, big: 1 }, speed: 0.75, goal: 2, timer: false, theme: Math.floor(Math.random() * THEMES.length) } });
    g.state = 'play'; g.events.length = 0; g.nextBonus = 1;
    game.current = g;
  };
  const start = (mode: Mode, level = 1) => {
    runs.current++;
    const g = newGame(mode, { seed: (seed + runs.current * 7919) >>> 0, level, free: mode === 'free' ? free : undefined });
    game.current = g; st.current.last = { mode, level };
    setPaused(false); setScreen('play'); setMsg(null); setIntro(null);
    view.current?.snapCamera();
    sfx.play('click', 0.5);
  };

  useEffect(() => {
    const el = mount.current!;
    let v: View;
    try { v = new View(el); } catch { setNoGL(true); return; }
    view.current = v;
    demo();
    const ro = new ResizeObserver(() => v.resize()); ro.observe(el); v.resize();
    let hum: LoopSound | null = null;
    const held: string[] = [];
    const steerNow = () => { const g = game.current; if (!g || st.current.screen !== 'play') return; const k = held[held.length - 1]; steer(g, k ? toGrid(DIRS[k]) : [0, 0], false); };
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (st.current.screen !== 'play') return;
      if (DIRS[e.key]) { e.preventDefault(); if (!held.includes(e.key)) held.push(e.key); if (!st.current.paused) steerNow(); return; }
      if (e.key === 'c' || e.key === 'C') { const i = CAMS.findIndex((c) => c.id === st.current.cam); const n = CAMS[(i + 1) % CAMS.length].id; setCam(n); disk.set('zone-cutter:cam', n); }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused((p) => !p);
    };
    const ku = (e: KeyboardEvent) => { const i = held.indexOf(e.key); if (i >= 0) { held.splice(i, 1); steerNow(); } };
    const blur = () => { held.length = 0; if (st.current.screen === 'play') setPaused(true); };
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
    const offSwipe = swipe(v.renderer.domElement, (d) => {
      const g = game.current;
      if (!g || st.current.screen !== 'play' || st.current.paused) return;
      steer(g, d === 'tap' ? [0, 0] : toGrid(({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const)[d] as [number, number]), true);
    }, 16);
    let raf = 0, lastT = performance.now(), hudT = 0;
    const loop = (nowMs: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (nowMs - lastT) / 1000), now = nowMs / 1000;
      lastT = nowMs;
      if (document.hidden) return;
      const g = game.current;
      if (!g) return;
      const playing = st.current.screen === 'play';
      if (!(playing && st.current.paused)) step(g, dt);
      if (playing) {
        // one bad effect must never stop the game: report it and carry on
        for (const e of g.events) try {
          switch (e.k) {
            case 'start': {
              setMsg({ text: `${g.def.name} · ${THEMES[g.def.theme].name}`, sub: `Claim ${Math.round(g.def.goal * 100)}% · ${monList(g.def)}`, until: now + 2.4 }); sfx.play('chime', 0.5);
              // a card for every kind of monster you have not met yet in this game
              const fresh = MON_ORDER.filter((k) => (g.def.mons[k] || 0) > 0 && !seenMons.current.has(k));
              for (const k of fresh) seenMons.current.add(k);
              if (fresh.length) { disk.set('zone-cutter:met', [...seenMons.current]); setIntro(fresh.slice(0, 3).map((k) => ({ k, until: now + 5.5 }))); }
              break;
            }
            case 'drop': sfx.play('whoosh', 0.4); break;
            case 'land': sfx.play('thud', 0.6); v.burst(e.x, 1.1, e.y, '#e3b341', 18, 3); break;
            case 'lock': sfx.play('zap', 0.35); break;
            case 'slam': sfx.play('boom', 0.35); v.burst(e.x, 0.8, e.y, '#ff7b72', 26, 4); break;
            case 'cut': sfx.play('tick', 0.25); break;
            case 'claim': sfx.play(e.n > 120 ? 'chime' : 'place', 0.55); v.burst(e.x, 1.2, e.y, THEMES[g.def.theme].trail, Math.min(80, 16 + e.n / 6), 5); break;
            case 'die': sfx.play('boom', 0.7); v.burst(e.x, 1, e.y, '#ff7b72', 70, 8); setMsg({ text: e.why === 'Time is up' ? 'Time is up!' : 'Caught!', sub: e.why === 'Time is up' ? 'You lose a life' : e.why, until: now + 1.6, bad: true }); break;
            case 'bonus': sfx.play(e.good ? 'coin' : 'error', 0.6); v.burst(e.x, 1.2, e.y, e.good ? '#e3b341' : '#a371f7', 30, 4); setMsg({ text: e.text, until: now + 1.4, bad: !e.good }); break;
            case 'eat': sfx.play('pop', 0.3); v.burst(e.x, 0.9, e.y, MON_INFO.eater.col, 12, 3); break;
            case 'clear': sfx.play('win', 0.6); setMsg({ text: 'Zone claimed!', sub: `${Math.round(pct(g) * 100)}% · bonus ${e.bonus.toLocaleString('en-IN')}`, until: now + 2.8 }); break;
            case 'life': sfx.play('chime', 0.6); setMsg({ text: 'Extra life!', until: now + 1.4 }); break;
            case 'warn': sfx.play('error', 0.5); setMsg({ text: '15 seconds left!', until: now + 1.4, bad: true }); break;
            case 'spawn': sfx.play('pop', 0.15); break;
            case 'over': finish(g); break;
          }
        } catch (err) { console.error('zone cutter effect', e.k, err); }
        if (!hum) hum = engineLoop();
        const moving = (g.dir[0] || g.dir[1]) && g.state === 'play' && !st.current.paused;
        hum.set(moving ? (g.fx.speed > 0 ? 0.75 : 0.5) : 0.18, g.state === 'play' && !st.current.paused ? 0.5 : 0);
      } else if (hum) { hum.stop(); hum = null; }
      g.events.length = 0;
      v.mode = playing ? st.current.cam : 'orbit';
      v.sync(g, dt, now); v.render();
      hudT -= dt;
      if (playing && hudT <= 0) {
        hudT = 0.1;
        setHud({ level: g.def.name, world: THEMES[g.def.theme].name, pct: pct(g), goal: g.def.goal, time: g.time, clock: g.clock, lives: g.lives, score: g.score, fx: { ...g.fx }, mode: g.mode });
        setMsg((m) => (m && m.until < now ? null : m));
        setIntro((c) => (c && c[0].until < now ? null : c));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); offSwipe(); hum?.stop(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); v.dispose(); view.current = null; };
  }, []);

  const finish = (g: Game) => {
    const mode = g.mode, level = g.level, won = g.result === 'won';
    sfx.play(won ? 'win' : 'lose', 0.6);
    saveProg((p) => {
      const n = { ...p, best: { ...p.best } };
      if (g.score > (n.best[mode] || 0)) n.best[mode] = g.score;
      if (mode === 'challenge' && won && !n.done.includes(level)) n.done = [...n.done, level].sort((a, b) => a - b);
      if (mode === 'classic') n.reached = Math.max(n.reached, Math.min(CLASSIC_LEVELS, won ? CLASSIC_LEVELS : level));
      return n;
    });
    const text = mode === 'challenge' ? `Challenge ${level} · ${g.def.name}${won ? ' complete' : ''}` : mode === 'classic' ? (won ? `All ${CLASSIC_LEVELS} levels cleared!` : `Reached level ${level}`) : mode === 'trial' ? `${g.cleared} level${g.cleared === 1 ? '' : 's'} cleared in Time Trial` : mode === 'survival' ? `Survived ${g.cleared} wave${g.cleared === 1 ? '' : 's'}` : `Free play · ${g.cleared} cleared`;
    setLast({ mode, level, g });
    setScreen('over');
    onEnd({ won: mode === 'challenge' || mode === 'classic' ? won : undefined, score: g.score, text });
    setTimeout(() => { if (st.current.screen !== 'play') demo(); }, 2500);
  };
  const toMenu = () => { setScreen('menu'); setPaused(false); setMsg(null); demo(); };
  const setCamera = (c: CamMode) => { setCam(c); disk.set('zone-cutter:cam', c); };
  const setFreeOpt = (o: Partial<FreeOpts>) => setFree((f) => { const n = { ...f, ...o }; disk.set('zone-cutter:free', n); return n; });
  const dpad = (d: [number, number]) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); const g = game.current; if (g && !paused) steer(g, toGrid(d), true); },
    onPointerUp: () => { const g = game.current; if (g && g.grid[g.py * GW + g.px] === LAND) steer(g, [0, 0], true); },
  });

  try {
    if (localStorage.getItem('openplay:e2e')) (window as any).__zc = {
      g: () => game.current, start, cam: setCamera, pause: setPaused,
      step: (sec: number, d?: [number, number]) => { const g = game.current; if (!g) return; for (let k = 0; k < sec * 60; k++) { if (d) steer(g, d, false); step(g, 1 / 60); } },
    };
  } catch { /* storage may be off */ }
  const unlocked = (i: number) => i <= Math.max(3, (prog.done.length ? Math.max(...prog.done) : 0) + 2);
  let panel = null;
  if (screen === 'menu') {
    panel = (
      <div class="panel zc-panel center">
        <div class="zc-logo">ZONE CUTTER <span>3D</span></div>
        <p class="muted">Fly your cutter out over the sea and claim it as land — before the monsters touch your trail.</p>
        <div class="zc-modes">
          {MODES.map((m) => (
            <button key={m.id} class="zc-mode" onClick={() => (m.id === 'challenge' ? setScreen('challenges') : m.id === 'free' ? setScreen('free') : start(m.id, m.id === 'classic' ? startAt : 1))}>
              <b>{m.name}</b><span>{m.blurb}</span>{prog.best[m.id] ? <i>best {prog.best[m.id].toLocaleString('en-IN')}</i> : null}
            </button>
          ))}
        </div>
        {prog.reached > 1 && (
          <div class="field" style={{ justifyContent: 'center' }}>
            <label style={{ minWidth: 0 }}>Classic starts at</label>
            <select value={startAt} onChange={(e) => setStartAt(+e.currentTarget.value)}>{Array.from({ length: prog.reached }, (_, i) => <option key={i} value={i + 1}>Level {i + 1} · {THEMES[classicDef(i + 1).theme].name}</option>)}</select>
          </div>
        )}
        <div class="field" style={{ justifyContent: 'center' }}><label style={{ minWidth: 0 }}>Camera</label><div class="seg">{CAMS.map((c) => <button key={c.id} class={cam === c.id ? 'on' : ''} onClick={() => setCamera(c.id)}>{c.name}</button>)}</div></div>
      </div>
    );
  } else if (screen === 'challenges') {
    panel = (
      <div class="panel zc-panel">
        <h2>Challenges</h2>
        <p class="hb-small">{prog.done.length} of {CHALLENGES.length} complete. Finish one to open the next ones.</p>
        <div class="zc-grid">
          {CHALLENGES.map((c, i) => {
            const n = i + 1, ok = unlocked(n), done = prog.done.includes(n);
            return (
              <button key={n} class={`zc-ch${done ? ' done' : ''}`} disabled={!ok} title={`${c.name}: ${monList(c)}`} onClick={() => start('challenge', n)}>
                <b>{done ? '✓' : n}</b><span>{ok ? c.name : 'Locked'}</span>
              </button>
            );
          })}
        </div>
        <div class="row" style={{ marginTop: '12px' }}><button class="btn ghost" onClick={() => setScreen('menu')}>Back</button></div>
      </div>
    );
  } else if (screen === 'free') {
    panel = (
      <div class="panel zc-panel">
        <h2>Free play</h2>
        <div class="zc-mons">
          {MON_ORDER.map((k: MonK) => (
            <div key={k} class="zc-mon">
              <span class="hb-dot" style={{ background: MON_INFO[k].col }} />
              <span style={{ flex: 1 }}><b>{MON_INFO[k].name}</b><br /><span class="hb-small">{MON_INFO[k].blurb}</span></span>
              <button class="btn icon" disabled={!(free.mons[k] || 0)} onClick={() => setFreeOpt({ mons: { ...free.mons, [k]: Math.max(0, (free.mons[k] || 0) - 1) } })}>−</button>
              <b style={{ width: '18px', textAlign: 'center' }}>{free.mons[k] || 0}</b>
              <button class="btn icon" disabled={(free.mons[k] || 0) >= 6} onClick={() => setFreeOpt({ mons: { ...free.mons, [k]: (free.mons[k] || 0) + 1 } })}>+</button>
            </div>
          ))}
        </div>
        <div class="field"><label>Speed</label><div class="seg">{[[0.7, 'Slow'], [1, 'Normal'], [1.3, 'Fast']].map(([v, n]) => <button key={n} class={free.speed === v ? 'on' : ''} onClick={() => setFreeOpt({ speed: v as number })}>{n}</button>)}</div></div>
        <div class="field"><label>Claim</label><div class="seg">{[0.6, 0.75, 0.9].map((v) => <button key={v} class={free.goal === v ? 'on' : ''} onClick={() => setFreeOpt({ goal: v })}>{Math.round(v * 100)}%</button>)}</div></div>
        <div class="field"><label>Clock</label><div class="seg"><button class={!free.timer ? 'on' : ''} onClick={() => setFreeOpt({ timer: false })}>Off</button><button class={free.timer ? 'on' : ''} onClick={() => setFreeOpt({ timer: true })}>On</button></div></div>
        <div class="field"><label>World</label><select value={free.theme} onChange={(e) => setFreeOpt({ theme: +e.currentTarget.value })}><option value={-1}>A new one each level</option>{THEMES.map((t, i) => <option key={i} value={i}>{t.name}</option>)}</select></div>
        <div class="row" style={{ marginTop: '12px' }}>
          <button class="btn primary big" disabled={!MON_ORDER.some((k) => (free.mons[k] || 0) > 0 && !MON_INFO[k].land && !MON_INFO[k].air)} onClick={() => start('free')}>Fly</button>
          <button class="btn ghost" onClick={() => setScreen('menu')}>Back</button>
        </div>
        {!MON_ORDER.some((k) => (free.mons[k] || 0) > 0 && !MON_INFO[k].land && !MON_INFO[k].air) && <p class="hb-small">Add at least one sea monster — otherwise the first cut claims everything.</p>}
      </div>
    );
  } else if (screen === 'over' && last) {
    const g = last.g, won = g.result === 'won';
    panel = (
      <div class="panel zc-panel center">
        <h2 style={{ color: won ? 'var(--ok)' : undefined }}>{won ? (last.mode === 'challenge' ? 'Challenge complete!' : `All ${CLASSIC_LEVELS} levels cleared!`) : g.result === 'time' ? 'Time is up' : 'Game over'}</h2>
        <p class="muted">{last.mode === 'challenge' ? `${last.level}. ${g.def.name}` : `${MODES.find((m) => m.id === last.mode)!.name} · ${g.def.name} · ${g.cleared} cleared`}</p>
        <p style={{ fontSize: '28px', fontWeight: 800, margin: '8px 0' }}>{g.score.toLocaleString('en-IN')}</p>
        <p class="hb-small">Best {(prog.best[last.mode] || 0).toLocaleString('en-IN')}</p>
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          {last.mode === 'challenge' && won && last.level < CHALLENGES.length && <button class="btn primary" onClick={() => start('challenge', last.level + 1)}>Next challenge</button>}
          <button class={`btn${last.mode === 'challenge' && won ? '' : ' primary'}`} onClick={() => start(last.mode, last.mode === 'challenge' ? last.level : last.mode === 'classic' ? startAt : 1)}>{last.mode === 'challenge' && !won ? 'Try again' : 'Play again'}</button>
          <button class="btn ghost" onClick={toMenu}>Menu</button>
        </div>
      </div>
    );
  }

  const h = hud;
  return (
    <>
      {screen === 'play' && h && (
        <div class="cg-hud zc-hud">
          <span>{h.level}</span>
          <span class="zc-bar" title="Claimed"><i style={{ width: `${Math.min(100, (h.pct / Math.max(0.01, h.goal)) * 100)}%` }} /><em>{Math.round(h.pct * 100)}% / {Math.round(h.goal * 100)}%</em></span>
          <span style={{ color: (h.mode === 'trial' ? h.clock : h.time) < 15 ? '#f85149' : undefined }}>⏱ <b>{clock(h.mode === 'trial' ? h.clock : h.time)}</b></span>
          {h.mode !== 'trial' && <span><b style={{ color: '#f85149' }}>{'♥'.repeat(Math.min(6, Math.max(0, h.lives)))}</b>{h.lives > 6 ? ` ×${h.lives}` : ''}</span>}
          <span>Score <b>{h.score.toLocaleString('en-IN')}</b></span>
          {(Object.keys(h.fx) as (keyof Game['fx'])[]).filter((k) => h.fx[k] > 0).map((k) => <span key={k} class="zc-fx" style={{ borderColor: k === 'fast' ? '#a371f7' : BONUS_INFO[k as 'slow'].col }}>{k === 'fast' ? 'Monsters fast' : BONUS_INFO[k as 'slow'].name} {Math.ceil(h.fx[k])}s</span>)}
        </div>
      )}
      <div class="cg-center" style={{ padding: 0, position: 'relative' }}>
        <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics are off</h2><p class="muted">Zone Cutter 3D needs WebGL, which this device or browser has turned off.</p></div></div>}
        {msg && screen === 'play' && <div class={`zc-msg${msg.bad ? ' bad' : ''}`}><b>{msg.text}</b>{msg.sub && <span>{msg.sub}</span>}</div>}
        {intro && screen === 'play' && !paused && (
          <div class="zc-intro" onClick={() => setIntro(null)}>
            {intro.map(({ k }) => (
              <div key={k}><span class="hb-dot" style={{ background: MON_INFO[k].col }} /><span><i>New</i> <b>{MON_INFO[k].name}</b> — {MON_INFO[k].blurb}.{MON_INFO[k].land ? ' It drops in once you have claimed some land; the rim stays safe.' : MON_INFO[k].air ? ' Watch for the red ring and keep moving.' : ''}</span></div>
            ))}
          </div>
        )}
        {panel && <div class="overlay" style={{ background: 'rgba(1,4,9,.35)' }}>{panel}</div>}
        {paused && screen === 'play' && (
          <div class="overlay">
            <div class="panel zc-panel center">
              <h2>Paused</h2>
              <div class="field" style={{ justifyContent: 'center' }}><label style={{ minWidth: 0 }}>Camera</label><div class="seg">{CAMS.map((c) => <button key={c.id} class={cam === c.id ? 'on' : ''} onClick={() => setCamera(c.id)}>{c.name}</button>)}</div></div>
              <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
                <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
                <button class="btn ghost" onClick={toMenu}>Quit to menu</button>
              </div>
              <p class="hb-small" style={{ marginTop: '12px' }}>Arrows or WASD fly (hold them to glide along the land) · swipe on touch screens · C camera (overview, chase, side, top) · P pause · the outer rim is always safe</p>
            </div>
          </div>
        )}
      </div>
      {screen === 'play' && (
        <div class="pad">
          <button class="btn" aria-label="left" {...dpad([-1, 0])}>◀</button>
          <button class="btn" aria-label="up" {...dpad([0, -1])}>▲</button>
          <button class="btn" aria-label="down" {...dpad([0, 1])}>▼</button>
          <button class="btn" aria-label="right" {...dpad([1, 0])}>▶</button>
          <button class="btn" onClick={() => { const i = CAMS.findIndex((c) => c.id === cam); setCamera(CAMS[(i + 1) % CAMS.length].id); }}>Cam</button>
          <button class="btn" aria-label="Pause" onClick={() => setPaused(true)}>II</button>
        </div>
      )}
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: ZoneCutter,
  rules: `## Goal
Claim the target share of the field — usually 75% — before the level clock runs out.

## How to play
The field sits in a glass-walled room. Your cutter hovers over the land freely. Fly out over the sea and it leaves a glowing light fence; out there you cannot stop and cannot turn straight back. Reach land again and the fence closes: every part of the sea with no sea monster in it becomes land.

**The outer rim is always safe.** Nothing can touch you on it, so it is the place to catch your breath.

## Monsters
A new kind of monster turns up every level or two; a card tells you what it does.
* **Sea balls**, **fast balls** and **big balls** bounce around the sea. If one touches your trail — or you, out at sea — you lose a life.
* **Eaters** bounce around the sea too, and bite chunks out of your land.
* **Crawler cubes** drop in once you have claimed some land, then roll across it, edge over edge. **Hunter cubes** roll towards you. Neither can climb onto the rim.
* **Hornet drones** fly over everything. Every few seconds one marks where you are with a red ring and dives on it: keep moving. A dive on your trail breaks it too.

## Bonuses
Bonus icons float above the sea for a few seconds. Fly over one, or claim the sea it floats over: extra life, extra time, bonus points, slow monsters, freeze, speed up — or a **?** surprise, which might help or hinder.

## Kinds of game
**Classic** (${CLASSIC_LEVELS} levels in eight worlds), **Challenges** (30 hand-made boards), **Time Trial** (one three-minute clock), **Survival** (one life, waves of monsters) and **Free play** (set it up your way).

## Controls
Arrow keys or WASD; hold a key to glide along the land. Swipe on touch screens (tap to stop on land) or use the buttons. **C** changes the camera (overview, chase, side, top-down); **P** pauses.`,
};
export default game;
