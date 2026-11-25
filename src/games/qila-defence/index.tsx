/** Qila Defence — build towers along the roads and hold the fort through fifteen waves. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { ENEMIES, MAPS, TOWERS, TOWER_KINDS, WAVES, build, canBuild, newGame, rangeOf, sell, sellValue, stars, startWave, step, towerAt, upgrade, upgradeCost, type Aim, type EnemyKind, type Game, type Tower, type TowerKind } from './engine';
import { View, background, enemySprite, towerSprite } from './view';

const SAVE = 'qila-defence:progress', STEP = 1 / 60;
interface Prog { stars: number[]; speed: number }
const SND: Record<string, [SfxName, number]> = { arrow: ['tick', 0.12], cannon: ['thud', 0.35], boom: ['boom', 0.22], rocket: ['whoosh', 0.25], zap: ['zap', 0.25], kill: ['pop', 0.18], bigkill: ['boom', 0.5], leak: ['hurt', 0.5], wave: ['siren', 0.25], clear: ['chime', 0.45], build: ['place', 0.5], upgrade: ['power', 0.45], sell: ['coin', 0.4] };
const AIMS: [Aim, string][] = [['first', 'First'], ['strong', 'Strongest'], ['close', 'Closest'], ['last', 'Last']];

function useFit(box: { current: HTMLDivElement | null }, ref: { current: HTMLCanvasElement | null }) {
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 600, h = el.clientHeight || 400; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
}
function Icon({ draw, size = 40 }: { draw(x: CanvasRenderingContext2D, s: number): void; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const x = ref.current?.getContext('2d'); if (x) { x.clearRect(0, 0, size * 2, size * 2); x.save(); x.scale(2, 2); draw(x, size); x.restore(); } });
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: `${size}px`, height: `${size}px` }} />;
}
const towerIcon = (k: TowerKind, level = 0) => (x: CanvasRenderingContext2D, s: number) => towerSprite(x, k, level, -Math.PI / 4, 0, s / 2, s / 2, s * 1.05, 0.5);
const enemyIcon = (k: EnemyKind) => (x: CanvasRenderingContext2D, s: number) => { const S = ENEMIES[k], u = s / (S.size * 2.6 + 0.5); enemySprite(x, { id: 1, kind: k, path: 0, d: 0, x: s / 2 / u, y: (s / 2 + (S.flying ? u * 0.12 : 0)) / u, hp: 1, max: 1, slow: 0, burn: 0, alive: true, t: 0, hit: 0 }, u, 0.3); };

function Play({ map, diff, seed, sfx, prog, setProg, onDone, onQuit }: { map: number; diff: number; seed: number; sfx: GameProps['sfx']; prog: Prog; setProg(p: Prog): void; onDone(g: Game): void; onQuit(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(map, diff, seed);
  const g = gRef.current;
  try { if (localStorage.getItem('openplay:e2e') && (window as any).__qd?.g !== g) (window as any).__qd = { g, build: (k: TowerKind, x: number, y: number) => build(g, k, x, y), upgrade: (x: number, y: number) => { const t = towerAt(g, x, y); if (t) upgrade(g, t); }, wave: () => startWave(g), step: (sec: number) => { for (let k = 0; k < sec * 60; k++) step(g, STEP); g.events.length = 0; } }; } catch { /* storage may be off */ }
  const view = useRef(new View()).current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<TowerKind | null>(null);
  const [selId, setSelId] = useState<number | null>(null);
  const [speed, setSpeed] = useState(prog.speed || 1);
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);
  const st = useRef({ acc: 0, hover: null as [number, number] | null, hudT: 0, done: false, hp: '' }).current;
  const sel = selId != null ? g.towers.find((t) => t.id === selId) ?? null : null;
  const refresh = () => setTick((n) => n + 1);
  const setSpd = (v: number) => { setSpeed(v); setProg({ ...prog, speed: v }); };
  const choose = (k: TowerKind) => { setSelId(null); setPlace((p) => (p === k ? null : k)); };
  useKeys((k) => {
    if (k === 'Escape') { if (place || sel) { setPlace(null); setSelId(null); } else setPaused((v) => !v); }
    else if (k === 'p' || k === 'P') setPaused((v) => !v);
    else if (k >= '1' && k <= '5') choose(TOWER_KINDS[+k - 1]);
    else if (k === ' ' || k === 'n' || k === 'N') { if (startWave(g)) refresh(); }
    else if (k === 'f' || k === 'F') setSpd(speed >= 3 ? 1 : speed + 1);
    else if ((k === 'u' || k === 'U') && sel) { upgrade(g, sel); refresh(); }
    else if ((k === 's' || k === 'S') && sel) { sell(g, sel); setSelId(null); }
  });
  useFit(box, ref);
  useLoop((dt, now) => {
    const c = ref.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    if (!paused) {
      st.acc += dt * speed;
      let n = 0;
      while (st.acc >= STEP && n++ < 12) { st.acc -= STEP; step(g, STEP); }
      const seen = new Set<string>();
      for (const e of g.events) { if (seen.has(e)) continue; seen.add(e); const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
      g.events.length = 0;
      if ((g.phase === 'won' || g.phase === 'lost') && !st.done) { st.done = true; setTimeout(() => onDone(g), 900); }
    }
    const dpr = c.width / Math.max(1, c.clientWidth);
    view.draw(ctx, c.width, c.height, g, now, { sel, hover: st.hover, place, bar: 86 * dpr });
    st.hudT -= dt;
    const sig = `${g.gold}|${g.lives}|${g.wave}|${g.phase}|${g.queue.length > 0}`;
    if (st.hudT <= 0 && sig !== st.hp) { st.hudT = 0.12; st.hp = sig; refresh(); }
  });
  const tileOf = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), dpr = ref.current!.width / r.width; return view.tileAt((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr); };
  const click = (e: PointerEvent) => {
    const [tx, ty] = tileOf(e);
    const tw = towerAt(g, tx, ty);
    if (tw) { setSelId(tw.id); setPlace(null); return; }
    if (place) { if (build(g, place, tx, ty)) { if (g.gold < TOWERS[place].cost[0]) setPlace(null); refresh(); } else sfx.play('error', 0.3); return; }
    setSelId(null);
  };
  const next = WAVES[Math.min(WAVES.length - 1, g.wave)], over = g.phase === 'won' || g.phase === 'lost';
  const S = sel ? TOWERS[sel.kind] : null;
  return (
    <>
      <div class="cg-hud qd-hud">
        <span class="qd-gold" title="Gold">◉ {g.gold}</span>
        <span class="qd-lives" title="The fort's walls">♜ {g.lives}</span>
        <span class="qd-wave">Wave {g.wave}/{WAVES.length}</span>
        {!over && g.wave < WAVES.length && (
          <span class="qd-next" title="The next wave">{[...new Set(next.map(([k]) => k))].map((k) => <Icon key={k} size={22} draw={enemyIcon(k)} />)}</span>
        )}
        <span style={{ flex: 1 }} />
        {!over && g.wave < WAVES.length && <button class={'btn ' + (g.phase === 'build' ? 'primary' : 'ghost')} onClick={() => { startWave(g); refresh(); }}>{g.phase === 'build' ? (g.wave ? 'Next wave' : 'Start') : `Call early (+${10 + g.wave * 2})`}</button>}
        <button class="btn ghost" onClick={() => setSpd(speed >= 3 ? 1 : speed + 1)} title="Game speed (F)">{speed}×</button>
        <button class="btn ghost" onClick={() => setPaused(true)} aria-label="Pause">II</button>
      </div>
      <div class="cg-center qd-stage" ref={box}
        onPointerMove={(e) => { st.hover = tileOf(e as PointerEvent); }} onPointerLeave={() => { st.hover = null; }} onPointerDown={(e) => { st.hover = tileOf(e as PointerEvent); click(e as PointerEvent); }}>
        <canvas ref={ref} class="qd-canvas" />
        {sel && S && (
          <div class="qd-panel" onPointerDown={(e) => e.stopPropagation()}>
            <div class="qd-ptitle"><Icon size={34} draw={towerIcon(sel.kind, sel.level)} /><div><b>{S.name}</b> <i>level {sel.level + 1}</i><br /><span class="hb-small">{S.desc}</span></div></div>
            <table class="tt-table qd-stats"><tbody>
              <tr><td>Damage</td><td>{S.dmg[sel.level]}{sel.kind === 'smoke' ? '/s' : ''}{sel.level < 2 ? <i> → {S.dmg[sel.level + 1]}</i> : null}</td></tr>
              <tr><td>Range</td><td>{rangeOf(sel).toFixed(1)}{sel.level < 2 ? <i> → {S.range[sel.level + 1].toFixed(1)}</i> : null}</td></tr>
              {sel.kind === 'smoke' ? <tr><td>Slow</td><td>{Math.round(S.slow![sel.level] * 100)}%{sel.level < 2 ? <i> → {Math.round(S.slow![sel.level + 1] * 100)}%</i> : null}</td></tr> : <tr><td>Shots</td><td>{S.rate[sel.level].toFixed(1)}/s{sel.level < 2 ? <i> → {S.rate[sel.level + 1].toFixed(1)}</i> : null}</td></tr>}
              {S.chain && <tr><td>Chain</td><td>{S.chain[sel.level]} foes</td></tr>}
            </tbody></table>
            {sel.kind !== 'smoke' && <div class="seg qd-aim">{AIMS.map(([a, l]) => <button key={a} class={sel.mode === a ? 'on' : ''} onClick={() => { sel.mode = a; refresh(); }}>{l}</button>)}</div>}
            <div class="row qd-acts">
              {upgradeCost(sel) > 0 && <button class="btn primary" disabled={g.gold < upgradeCost(sel)} onClick={() => { upgrade(g, sel); refresh(); }}>Upgrade ◉{upgradeCost(sel)}</button>}
              <button class="btn" onClick={() => { sell(g, sel); setSelId(null); }}>Sell ◉{sellValue(sel)}</button>
              <button class="btn ghost" onClick={() => setSelId(null)}>✕</button>
            </div>
          </div>
        )}
        <div class="qd-bar" onPointerDown={(e) => e.stopPropagation()}>
          {TOWER_KINDS.map((k, i) => (
            <button key={k} class={'qd-tb' + (place === k ? ' on' : '')} disabled={g.gold < TOWERS[k].cost[0] || over} title={`${TOWERS[k].name} — ${TOWERS[k].desc} (${i + 1})`} onClick={() => choose(k)}>
              <Icon size={34} draw={towerIcon(k)} /><span>{TOWERS[k].name}</span><b>◉{TOWERS[k].cost[0]}</b>
            </button>
          ))}
        </div>
        {g.wave === 0 && g.phase === 'build' && !place && <div class="qd-tip">Choose a tower below and put it beside the road, then press <b>Start</b>.</div>}
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}><button class="btn primary" onClick={() => setPaused(false)}>Resume</button><button class="btn ghost" onClick={onQuit}>Leave</button></div>
            <p class="hb-small" style={{ marginTop: '12px' }}>1–5 choose a tower · click the open ground to build · click a tower to upgrade (U) or sell (S) it · Space next wave · F speed · Esc cancel</p>
          </div></div>
        )}
        {over && (
          <div class="overlay"><div class="panel center">
            <h2 style={{ color: g.phase === 'won' ? 'var(--ok)' : undefined }}>{g.phase === 'won' ? 'The fort holds!' : 'The fort has fallen'}</h2>
            {g.phase === 'won' ? <p class="qd-stars">{'★'.repeat(stars(g))}<i>{'★'.repeat(3 - stars(g))}</i></p> : <p>They broke through in wave {g.wave}.</p>}
            <p class="muted">{g.kills} invaders stopped · walls {g.lives}/{g.maxLives}</p>
            <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={onQuit}>Maps</button></div>
          </div></div>
        )}
      </div>
    </>
  );
}

function MapCard({ i, on, best, onPick }: { i: number; on: boolean; best: number; onPick(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current, x = c?.getContext('2d'); if (!c || !x) return; const g = newGame(i, 1, 1); x.drawImage(background(g, MAPS[i], 16), 0, 0, c.width, c.height); }, [i]);
  return (
    <button class={'tt-track qd-map' + (on ? ' on' : '')} onClick={onPick}>
      <canvas ref={ref} width={320} height={192} />
      <b>{MAPS[i].name}</b><span>{MAPS[i].blurb}</span>
      <i>{best ? '★'.repeat(best) + '☆'.repeat(3 - best) : MAPS[i].paths.length > 1 ? 'two roads' : '☆☆☆'}</i>
    </button>
  );
}

function QilaDefence({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ stars: [0, 0, 0], speed: 1, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [map, setMap] = useState(0);
  const [run, setRun] = useState(0);
  const setProg = (p: Prog) => { setProgS(p); disk.set(SAVE, p); };
  const done = (g: Game) => {
    const s = stars(g), best = [...prog.stars]; best[g.map] = Math.max(best[g.map] ?? 0, s);
    setProg({ ...prog, stars: best });
    onEnd({ won: g.phase === 'won', score: g.kills * 10 + g.lives * 100 + (g.phase === 'won' ? 1000 * s : 0), text: g.phase === 'won' ? `${MAPS[g.map].name} held with ${g.lives} of ${g.maxLives} walls standing — ${'★'.repeat(s)}` : `${MAPS[g.map].name} fell in wave ${g.wave}.` });
  };
  if (screen === 'play') return <Play key={run} map={map} diff={level - 1} seed={seed + run * 17} sfx={sfx} prog={prog} setProg={setProg} onDone={done} onQuit={() => setScreen('menu')} />;
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title qd-title">QILA<span>DEFENCE</span></h1>
        <p class="muted">Invaders march on the fort. Build towers beside the roads and hold out through fifteen waves.</p>
        <div class="tt-tracks">{MAPS.map((_, i) => <MapCard key={i} i={i} on={map === i} best={prog.stars[i] ?? 0} onPick={() => setMap(i)} />)}</div>
        <button class="btn primary big" onClick={() => { setRun((n) => n + 1); setScreen('play'); }}>Defend {MAPS[map].name}</button>
        <div class="qd-roster">
          {TOWER_KINDS.map((k) => <div key={k} class="qd-ros"><Icon size={36} draw={towerIcon(k, 2)} /><b>{TOWERS[k].name}</b><span>{TOWERS[k].desc}</span></div>)}
        </div>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: QilaDefence,
  rules: `## Goal
Invaders march along the roads to the fort's gate. Stop them with towers built on the open ground beside the road. Every invader who reaches the gate knocks down part of the wall — a war elephant three parts, a siege ram five. Hold out through all **fifteen waves** and the fort is saved. Win with nine-tenths of the walls standing for three stars.

## Towers
* **Archers** — quick and cheap, hit one target; the best answer to hawk riders in the air.
* **Cannon** — slow, heavy shots that burst on the ground and hurt everyone near. Can't hit flyers.
* **Smoke pot** — a cloud that slows everyone marching through and wears them down. Doesn't touch flyers.
* **Rockets** — Mysore rockets: the longest reach and the biggest single hits, air or ground.
* **Vajra** — lightning that leaps from foe to foe, and goes straight through armour.

Each tower can be upgraded twice. Sell a tower to get back most of what you spent. Choose what each tower aims for: the first in line, the strongest, the closest or the last.

## The invaders
Sipahis on foot, quick runners, **shield-bearers** whose armour turns arrows, fast horsemen, **war elephants** with heavy armour, **hawk riders** who fly over the smoke and the cannon, and **siege rams** — the toughest of all.

## Gold
You earn gold for each invader stopped and for each wave held. **Call the next wave early** for a bonus.

## Maps
Amber Pass winds through the hills; at Ganga Ford they cross the river twice; on the Deccan Plateau two roads meet before the gate.

## Controls
Click a tower in the bar (or press 1–5), then click the ground to build. Click a tower to upgrade (U) or sell (S) it. Space starts the next wave, F changes the speed, Esc cancels, P pauses.`,
};
export default game;
