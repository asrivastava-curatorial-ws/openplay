/** Updraft — paragliding in 3D over three Indian flying sites: race the field round a competition task,
 *  fly cross-country as far as the sky allows, or try to land on the spot. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { beep, type SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { SITES, WORLD, height } from './terrain';
import { aglOf, finish, fmtTime, groundSpeed, newGame, ranking, spotScore, step, type Ctl, type Game, type Mode } from './engine';
import type { CamMode, World } from './scene';

const SAVE = 'updraft:progress', STEP = 1 / 120;
interface Prog { best: Record<string, number>; cam: CamMode; vario: boolean }
const SND: Record<string, [SfxName, number]> = { launch: ['whoosh', 0.35], tp: ['chime', 0.5], goal: ['win', 0.6], land: ['thud', 0.5], crash: ['hurt', 0.5], stall: ['error', 0.5], cloud: ['whoosh', 0.2], go: ['whistle', 0.45] };
const MODES: [Mode, string, string][] = [
  ['race', 'Race', 'Fly the competition task against five other pilots: tag each turnpoint cylinder in order and reach goal first.'],
  ['xc', 'Cross-country', 'No task — launch and fly as far as you can from take-off. Distance is measured in a straight line to where you land.'],
  ['spot', 'Spot landing', 'Start high over the landing field and put your feet down as close to the centre of the target as you can.'],
];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const keyOf = (mode: Mode, si: number, task: number) => (mode === 'race' ? `race:${si}:${task}` : `${mode}:${si}`);

interface Hud { alt: number; agl: number; vz: number; gs: number; clock: number; tp: number; dTP: number; brg: number; ld: number; phase: string; state: string; ready: number; msg: string; base: number; ears: boolean; stall: boolean; dist: number; wind: number; windTo: number }

function Flight({ si, mode, task, level, seed, sfx, prog, setProg, onDone, onQuit }: { si: number; mode: Mode; task: number; level: number; seed: number; sfx: GameProps['sfx']; prog: Prog; setProg(p: Prog): void; onDone(g: Game): void; onQuit(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(si, mode, task, level - 1, seed);
  const g = gRef.current, me = g.pilots[0];
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__ud = { g, snap: () => world.current?.snap(), step: (sec: number, c: Ctl = { turn: 0, brake: 0, bar: 0, ears: false }, launch = false) => { for (let k = 0; k < sec * 120; k++) step(g, STEP, c, launch && k === 0); g.events.length = 0; } };
  const box = useRef<HTMLDivElement>(null), mapRef = useRef<HTMLCanvasElement>(null), tagsRef = useRef<HTMLDivElement>(null), fogRef = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [noGL, setNoGL] = useState(false);
  const [load, setLoad] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [cam, setCam] = useState<CamMode>(prog.cam || 'chase');
  const [vario, setVario] = useState(prog.vario !== false);
  const [hud, setHud] = useState<Hud | null>(null);
  const touch = useRef({ left: false, right: false, brake: false, bar: false });
  const st = useRef({ acc: 0, hudT: 0, vt: 0, brakeT: 0, barT: 0, ears: false, launch: false, done: false, yaw: 0, pitch: 0, drag: null as null | { x: number; y: number; yaw: number; pitch: number }, mapBase: null as HTMLCanvasElement | null, ready: false }).current;
  const keys = useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p);
    else if (k === 'c' || k === 'C') setCam((c) => { const n: CamMode = c === 'chase' ? 'far' : c === 'far' ? 'pilot' : 'chase'; setProg({ ...prog, cam: n }); return n; });
    else if (k === 'm' || k === 'M') setShowMap((v) => !v);
    else if (k === 'v' || k === 'V') setVario((v) => { setProg({ ...prog, vario: !v }); return !v; });
    else if (k === 'b' || k === 'B') st.ears = !st.ears;
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') st.launch = true;
  });

  useEffect(() => {
    let w: World | null = null, ro: ResizeObserver | null = null, gone = false;
    import('./scene').then(({ World }) => {
      if (gone) return;
      try { w = new World(g, level - 1); } catch { setNoGL(true); return; }
      world.current = w;
      const el = box.current!;
      el.prepend(w.renderer.domElement);
      w.renderer.domElement.className = 'ud-gl';
      const fit = () => w!.resize(el.clientWidth || 300, el.clientHeight || 300);
      ro = new ResizeObserver(fit); ro.observe(el); fit();
    }).catch(() => setNoGL(true));
    return () => { gone = true; ro?.disconnect(); if (w) { w.renderer.domElement.remove(); w.dispose(); } world.current = null; };
  }, []);

  useLoop((dt, now) => {
    const w = world.current;
    if (!w) return;
    if (!w.ready) { setLoad(w.work(45)); if (w.ready) setLoad(1); return; }
    if (!st.ready) { st.ready = true; st.mapBase = mapBase(w.mapCanvas()!); }
    if (!paused && !st.done) {
      const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), t = touch.current;
      const L = has(['ArrowLeft', 'a', 'A']) || t.left, R = has(['ArrowRight', 'd', 'D']) || t.right;
      const brk = has(['ArrowDown', 's', 'S']) || t.brake, bar = has(['ArrowUp', 'w', 'W']) || t.bar;
      st.brakeT = brk ? st.brakeT + dt : 0; st.barT = bar ? st.barT + dt : 0;
      const ctl: Ctl = { turn: (R ? 1 : 0) - (L ? 1 : 0), brake: brk ? Math.min(1, 0.4 + st.brakeT * 0.55) : 0, bar: bar && me.state === 'fly' ? Math.min(1, 0.45 + st.barT * 0.6) : 0, ears: st.ears };
      st.acc += dt;
      let launchNow = st.launch && me.state === 'wait' && g.phase === 'fly';
      st.launch = false;
      while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, ctl, launchNow); launchNow = false; }
      for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
      g.events.length = 0;
      // the vario: beeps rise in pitch and quicken with the climb, a low drone warns of strong sink
      st.vt -= dt;
      if (vario && me.state === 'fly' && st.vt <= 0) {
        const v = me.vz;
        if (v > 0.15) { const per = clamp(0.55 - v * 0.085, 0.13, 0.55); st.vt = per; beep(600 + v * 130, per * 0.42, 0.06); }
        else if (v < -2.4) { st.vt = 0.95; beep(330 + v * 16, 0.62, 0.045); }
        else st.vt = 0.12;
      }
      if (g.phase === 'done' && !st.done) { st.done = true; setTimeout(() => onDone(g), 1800); }
    }
    w.look(st.yaw, st.pitch);
    if (!st.drag) { st.yaw *= Math.max(0, 1 - dt * 1.2); st.pitch *= Math.max(0, 1 - dt * 1.2); }
    w.update(g, now, paused ? 0 : dt, cam);
    w.render();
    // name tags follow the wings every frame
    const tg = tagsRef.current, el = box.current;
    if (tg && el) {
      const list = w.tags(el.clientWidth, el.clientHeight);
      while (tg.children.length < list.length) tg.appendChild(document.createElement('div'));
      for (let i = 0; i < tg.children.length; i++) {
        const d = tg.children[i] as HTMLDivElement, t = list[i];
        if (!t) { d.style.display = 'none'; continue; }
        d.style.display = ''; d.className = 'ud-tag';
        d.style.transform = `translate(${t.x.toFixed(0)}px, ${t.y.toFixed(0)}px)`; d.style.opacity = String(clamp(1.4 - t.far / 3000, 0.35, 1));
        const txt = `${t.name} ${t.dz >= 0 ? '+' : ''}${t.dz}`;
        if (d.textContent !== txt) { d.textContent = txt; d.style.borderColor = t.col; }
      }
    }
    if (fogRef.current) fogRef.current.style.opacity = String(clamp((me.z - g.base + 30) / 60, 0, 0.92));
    if (showMap && mapRef.current && st.mapBase) drawMap(mapRef.current, st.mapBase, g);
    st.hudT -= dt;
    if (st.hudT <= 0) {
      st.hudT = 0.1;
      const tp = g.mode === 'race' && me.tp < g.tps.length ? g.tps[me.tp] : null, tx = tp ? tp.x : g.target.x, ty = tp ? tp.y : g.target.y;
      const dTP = Math.max(0, Math.hypot(tx - me.x, ty - me.y) - (tp ? tp.r : 0)), brg = Math.atan2(ty - me.y, tx - me.x) - me.hd;
      const tz = height(g.T, tx, ty), ld = me.z - tz > 5 ? dTP / (me.z - tz) : 99;
      const m = g.msgs[g.msgs.length - 1];
      setHud({
        alt: me.z, agl: aglOf(g, me), vz: me.vz, gs: groundSpeed(g, me) * 3.6, clock: g.clock, tp: me.tp, dTP, brg, ld, phase: g.phase, state: me.state, ready: Math.ceil(g.readyT),
        msg: m && g.t - m.t < 3.2 ? m.text : '', base: g.base, ears: me.ears, stall: me.stalled > 0 || (me.stallT > 0.4 && me.state === 'fly'),
        dist: mode === 'xc' ? Math.hypot(me.x - g.start.x, me.y - g.start.y) : me.dist, wind: g.wind.speed * 3.6, windTo: Math.atan2(g.wind.y, g.wind.x),
      });
    }
  });

  const hold = (k: 'left' | 'right' | 'brake' | 'bar') => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; if (k === 'bar') st.launch = true; }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const drag = {
    onPointerDown: (e: PointerEvent) => { if ((e.target as HTMLElement).closest('button, .ud-map')) return; st.drag = { x: e.clientX, y: e.clientY, yaw: st.yaw, pitch: st.pitch }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); },
    onPointerMove: (e: PointerEvent) => { if (!st.drag) return; st.yaw = st.drag.yaw - (e.clientX - st.drag.x) * 0.008; st.pitch = clamp(st.drag.pitch + (e.clientY - st.drag.y) * 0.004, -0.6, 0.8); },
    onPointerUp: () => { st.drag = null; }, onPointerCancel: () => { st.drag = null; },
  };
  const h = hud, vcol = !h ? '' : h.vz > 2 ? '#3fb950' : h.vz > 0.3 ? '#a5d65a' : h.vz > -1.5 ? '#c9d1d9' : h.vz > -2.5 ? '#f0883e' : '#ff7b72';
  return (
    <>
      <div class="cg-hud ud-hud">
        <span>ALT <b>{h ? Math.round(h.alt) : '—'}</b><i>m</i></span>
        <span>AGL <b>{h ? Math.round(h.agl) : '—'}</b></span>
        <span class="ud-vz" style={{ color: vcol }}>{h ? (h.vz >= 0 ? '+' : '') + h.vz.toFixed(1) : '0.0'}<i>m/s</i></span>
        <span>GS <b>{h ? Math.round(h.gs) : 0}</b><i>km/h</i></span>
        <span>{mode === 'race' ? <>TIME <b>{h ? fmtTime(h.clock) : '0:00:00'}</b></> : mode === 'xc' ? <>DIST <b>{h ? (h.dist / 1000).toFixed(1) : '0.0'}</b><i>km</i></> : <>TARGET <b>{h ? Math.round(h.dTP) : 0}</b><i>m</i></>}</span>
      </div>
      <div class="cg-center ud-stage" ref={box} {...drag}>
        <div class="ud-fog" ref={fogRef} />
        <div class="ud-tags" ref={tagsRef} />
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics unavailable</h2><p class="muted">Updraft needs WebGL, which this device or browser does not offer.</p><button class="btn primary" onClick={onQuit}>Back</button></div></div>}
        {!noGL && load < 1 && <div class="ud-load"><b>{SITES[si].name}</b><span>Mapping the valley…</span><div class="ud-bar"><i style={{ width: `${Math.round(load * 100)}%` }} /></div></div>}
        {h && load >= 1 && (
          <>
            <div class="ud-wind" title="Wind">
              <svg width="46" height="46" viewBox="-23 -23 46 46"><circle r="21" fill="rgba(13,17,23,.55)" stroke="#30363d" /><g transform={`rotate(${((h.windTo - g.pilots[0].hd) * 180) / Math.PI})`}><path d="M0 -15 L6 2 L1.5 0 L1.5 14 L-1.5 14 L-1.5 0 L-6 2Z" fill="#79c0ff" /></g></svg>
              <span>{Math.round(h.wind)} km/h</span>
            </div>
            {mode !== 'xc' && h.state !== 'landed' && (
              <div class="ud-nav">
                <svg width="54" height="54" viewBox="-27 -27 54 54"><circle r="25" fill="rgba(13,17,23,.55)" stroke="#30363d" /><g transform={`rotate(${(h.brg * 180) / Math.PI})`}><path d="M0 -20 L9 6 L0 1 L-9 6Z" fill="#ffd33d" /></g></svg>
                <div>
                  <b>{mode === 'race' ? (h.tp < g.tps.length ? (h.tp === g.tps.length - 1 ? 'GOAL' : `TP ${h.tp + 1}`) : 'Land!') : 'Target'}</b>
                  <span>{mode === 'race' && h.tp < g.tps.length ? g.tps[h.tp].name : g.site.lzName}</span>
                  <span>{(h.dTP / 1000).toFixed(h.dTP < 1000 ? 2 : 1)} km · glide {h.ld > 40 ? '—' : h.ld.toFixed(1)}</span>
                </div>
              </div>
            )}
            <div class="ud-vario"><i style={{ height: `${clamp(Math.abs(h.vz) / 5, 0, 1) * 50}%`, bottom: h.vz >= 0 ? '50%' : undefined, top: h.vz < 0 ? '50%' : undefined, background: vcol }} /><em>{`+5`}</em><em style={{ top: '48%' }}>0</em><em style={{ bottom: 0 }}>-5</em></div>
            <div class="ud-base">BASE {Math.round(h.base)} m{h.ears ? ' · BIG EARS' : ''}</div>
            {h.stall && <div class="ud-warn">STALL — release brakes</div>}
            {h.msg && <div class="tt-banner ud-msg">{h.msg}</div>}
            {h.phase === 'ready' && <div class="tt-big">{h.ready}</div>}
            {h.state === 'wait' && h.phase === 'fly' && <div class="ud-tip">Press <b>↑</b> or <b>Space</b> to run and launch</div>}
          </>
        )}
        {showMap && <canvas class="ud-map" ref={mapRef} width={360} height={360} onClick={() => setShowMap(false)} />}
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px', flexWrap: 'wrap' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              {me.state === 'fly' && <button class="btn" onClick={() => { me.state = 'landed'; me.land = { kind: 'field', hard: false, vz: 0, gs: 0, spot: 999, x: me.x, y: me.y, t: g.clock }; if (mode === 'xc') me.dist = Math.hypot(me.x - g.start.x, me.y - g.start.y); g.phase = 'done'; setPaused(false); }}>End the flight here</button>}
              <button class="btn ghost" onClick={onQuit}>Leave</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>← → turn · ↓ brakes (hold longer for more; flare just before touching down) · ↑ speed bar · B big ears (sink fast) · C camera · drag to look around · M map · V vario sound · P pause</p>
          </div></div>
        )}
      </div>
      <div class="pad tt-pad ud-pad">
        <div class="tt-group"><button class="btn" {...hold('left')}>◀</button><button class="btn" {...hold('right')}>▶</button></div>
        <div class="tt-group"><button class="btn ghost" onClick={() => setPaused(true)}>II</button><button class="btn ghost" onClick={() => setCam((c) => (c === 'chase' ? 'far' : c === 'far' ? 'pilot' : 'chase'))}>CAM</button><button class="btn ghost" onClick={() => { st.ears = !st.ears; }}>EARS</button></div>
        <div class="tt-group"><button class="btn" {...hold('brake')}>BRAKE</button><button class="btn primary" {...hold('bar')}>{me.state === 'wait' ? 'LAUNCH' : 'BAR'}</button></div>
      </div>
    </>
  );
}

function mapBase(src: HTMLCanvasElement) {
  const c = document.createElement('canvas'); c.width = c.height = 360;
  const g = c.getContext('2d');
  if (g) g.drawImage(src, 0, 0, 360, 360);
  return c;
}
function drawMap(c: HTMLCanvasElement, base: HTMLCanvasElement, g: Game) {
  const x = c.getContext('2d');
  if (!x) return;
  const k = 360 / WORLD;
  x.drawImage(base, 0, 0);
  x.fillStyle = 'rgba(13,17,23,.18)'; x.fillRect(0, 0, 360, 360);
  for (const th of g.thermals) if (th.cloud > 0.05) { x.fillStyle = `rgba(255,255,255,${0.25 + th.cloud * 0.5})`; x.beginPath(); x.arc(th.x * k, th.y * k, 4 + th.cloud * 6, 0, 7); x.fill(); }
  if (g.tps.length) {
    x.strokeStyle = 'rgba(255,211,61,.85)'; x.lineWidth = 1.6; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(g.T.launch.x * k, g.T.launch.y * k);
    for (const tp of g.tps) x.lineTo(tp.x * k, tp.y * k);
    x.stroke(); x.setLineDash([]);
    g.tps.forEach((tp, i) => { x.strokeStyle = i < g.pilots[0].tp ? '#3fb950' : i === g.pilots[0].tp ? '#ffd33d' : '#c9d1d9'; x.lineWidth = 2; x.beginPath(); x.arc(tp.x * k, tp.y * k, Math.max(3, tp.r * k), 0, 7); x.stroke(); });
  }
  x.fillStyle = '#ffd33d'; x.fillRect(g.target.x * k - 2, g.target.y * k - 2, 4, 4);
  for (const p of [...g.pilots].reverse()) {
    if (p.state === 'wait' && p.ai) continue;
    x.save(); x.translate(p.x * k, p.y * k); x.rotate(p.hd);
    x.fillStyle = p.ai ? p.wing[0] : '#ffffff'; x.strokeStyle = '#0d1117'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(p.ai ? 5 : 8, 0); x.lineTo(p.ai ? -4 : -6, p.ai ? 3.5 : 5); x.lineTo(p.ai ? -4 : -6, p.ai ? -3.5 : -5); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
}

function Updraft({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ best: {}, cam: 'chase', vario: true, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const setProg = (p: Prog) => { setProgS(p); disk.set(SAVE, p); };
  const [screen, setScreen] = useState<'menu' | 'fly' | 'wait' | 'done'>('menu');
  const [si, setSi] = useState(2);
  const [mode, setMode] = useState<Mode>('race');
  const [task, setTask] = useState(0);
  const [res, setRes] = useState<Game | null>(null);
  const [run, setRun] = useState(0);
  const done = (g: Game) => {
    setScreen('wait');
    setTimeout(() => {
      if (g.mode !== 'spot') finish(g);
      const me = g.pilots[0], key = keyOf(g.mode, g.si, g.task), old = prog.best[key];
      if (g.mode === 'race') {
        const r = ranking(g), place = r.indexOf(me) + 1, winner = r[0];
        if (me.goal && (!old || me.goal < old)) setProg({ ...prog, best: { ...prog.best, [key]: me.goal } });
        const score = me.goal ? Math.round(1000 * Math.min(1, (winner.goal || me.goal) / me.goal)) : Math.round(600 * (me.dist / g.taskLen));
        onEnd({ won: place === 1, score, text: me.goal ? `Goal in ${fmtTime(me.goal)} — ${place}${place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'} of ${r.length}.` : `Landed out after ${(me.dist / 1000).toFixed(1)} km of the ${(g.taskLen / 1000).toFixed(1)} km task.` });
      } else if (g.mode === 'xc') {
        const km = me.dist / 1000;
        if (!old || km > old) setProg({ ...prog, best: { ...prog.best, [key]: km } });
        onEnd({ won: km >= g.site.record, score: Math.round(km * 100), text: `${km.toFixed(1)} km cross-country from ${g.site.launchName}.` });
      } else {
        const pts = spotScore(me.land);
        if (!old || pts > old) setProg({ ...prog, best: { ...prog.best, [key]: pts } });
        onEnd({ won: pts >= 80, score: pts, text: me.land?.kind === 'lz' ? `${me.land.spot.toFixed(1)} m from the centre — ${pts} points.` : 'Missed the landing field.' });
      }
      setRes(g); setScreen('done');
    }, 60);
  };
  const go = () => { setRun((n) => n + 1); setScreen('fly'); };
  if (screen === 'fly') return <Flight key={run} si={si} mode={mode} task={task} level={level} seed={seed + run} sfx={sfx} prog={prog} setProg={setProg} onDone={done} onQuit={() => setScreen('menu')} />;
  if (screen === 'wait') return <div class="cg-center"><div class="panel center"><h2>Down safely</h2><p class="muted">Waiting for the rest of the field to land…</p></div></div>;
  if (screen === 'done' && res) {
    const me = res.pilots[0], l = me.land, key = keyOf(res.mode, res.si, res.task);
    return (
      <div class="cg-center" style={{ overflowY: 'auto' }}><div class="panel center tt-panel">
        {res.mode === 'race' ? (() => {
          const r = ranking(res), place = r.indexOf(me) + 1;
          return (<>
            <h2>{me.goal ? (place === 1 ? 'Task winner!' : `Goal — ${place}${place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'}`) : 'Landed out'}</h2>
            <p class="muted">{res.site.tasks[res.task].name} · {(res.taskLen / 1000).toFixed(1)} km · {res.site.name}</p>
            <table class="tt-table"><tbody>{r.map((p, i) => <tr key={p.id} class={p.ai ? '' : 'you'}><td>{i + 1}</td><td><i class="tt-dot" style={{ background: p.wing[0] }} />{p.name}</td><td>{p.goal ? fmtTime(p.goal) : `${(p.dist / 1000).toFixed(1)} km`}</td></tr>)}</tbody></table>
          </>);
        })() : res.mode === 'xc' ? (<>
          <h2>{(me.dist / 1000).toFixed(1)} km</h2>
          <p class="muted">Cross-country from {res.site.launchName}</p>
          <table class="tt-table"><tbody>
            <tr><td>Time in the air</td><td>{fmtTime(me.airT)}</td></tr>
            <tr><td>Highest point</td><td>{Math.round(me.maxZ)} m</td></tr>
            <tr><td>Best climb</td><td>{me.bestClimb.toFixed(1)} m/s</td></tr>
            <tr><td>Landed</td><td>{l ? (l.kind === 'lz' ? 'on the landing field' : l.kind === 'edge' ? 'off the map' : `in ${l.kind === 'trees' ? 'the trees' : l.kind === 'water' ? 'the water' : l.kind === 'village' ? 'a village' : l.kind === 'slope' ? 'on a slope' : 'a field'}`) : '—'}</td></tr>
          </tbody></table>
        </>) : (<>
          <h2>{l?.kind === 'lz' ? `${l.spot.toFixed(1)} m` : 'Missed the field'}</h2>
          <p class="muted">Spot landing at {res.site.lzName}</p>
          <table class="tt-table"><tbody>
            <tr><td>Touchdown speed</td><td>{l ? `${Math.round(l.gs * 3.6)} km/h, ${Math.abs(l.vz).toFixed(1)} m/s down` : '—'}</td></tr>
            <tr><td>Landing</td><td>{l ? (l.hard ? 'hard — flare earlier' : 'smooth') : '—'}</td></tr>
            <tr class="you"><td>Points</td><td>{spotScore(l)}</td></tr>
          </tbody></table>
        </>)}
        {prog.best[key] ? <p class="hb-small">Best here: {res.mode === 'race' ? fmtTime(prog.best[key]) : res.mode === 'xc' ? `${prog.best[key].toFixed(1)} km` : `${prog.best[key]} points`}</p> : null}
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          <button class="btn primary" onClick={go}>Fly again</button>
          <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
        </div>
      </div></div>
    );
  }
  const site = SITES[si];
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title" style={{ color: '#79c0ff' }}>UP<span>DRAFT</span></h1>
        <div class="tt-tracks">
          {SITES.map((s, i) => (
            <button key={s.id} class={`tt-track${si === i ? ' on' : ''}`} onClick={() => { setSi(i); setTask(0); }}>
              <svg width="120" height="70" viewBox="0 0 120 70">
                <rect width="120" height="70" fill={s.sky.top} opacity=".35" />
                <path d={s.id === 'bir' ? 'M0 60 L14 34 L24 42 L40 14 L52 30 L66 8 L80 28 L94 16 L108 36 L120 26 L120 70 L0 70Z' : s.id === 'kamshet' ? 'M0 58 L18 56 L26 34 L66 32 L72 40 L92 38 L98 54 L120 56 L120 70 L0 70Z' : 'M0 60 L20 58 Q34 30 48 30 Q62 30 70 56 L84 56 Q92 42 102 42 Q110 44 114 58 L120 60 L120 70 L0 70Z'} fill={s.id === 'bir' ? '#3d5a40' : s.id === 'kamshet' ? '#8a7a52' : '#7d6650'} />
                {s.id === 'bir' && <path d="M40 14 L46 22 L36 22Z M66 8 L72 18 L60 18Z M94 16 L99 24 L89 24Z" fill="#f0f6fc" />}
                <circle cx="96" cy="14" r="6" fill="#ffffff" opacity=".9" /><circle cx="104" cy="16" r="5" fill="#ffffff" opacity=".9" />
                <path d="M30 22 Q36 18 42 22" stroke={'#f0883e'} stroke-width="2.4" fill="none" />
              </svg>
              <b>{s.name}</b><span>{s.place}</span>
              <i>Base {s.base} m · wind {Math.round(s.wind * 3.6)} km/h</i>
            </button>
          ))}
        </div>
        <p class="muted">{site.blurb}</p>
        <div class="seg tt-modes">{MODES.map(([m, l]) => <button key={m} class={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>)}</div>
        <p class="hb-small">{MODES.find((m) => m[0] === mode)![2]}</p>
        {mode === 'race' && (
          <div class="seg tt-modes">{site.tasks.map((t, i) => {
            let d = 0, px = site.launch[0], py = site.launch[1];
            for (const [x, y, r] of t.tps) { d += Math.max(0, Math.hypot(x - px, y - py) - r); px = x; py = y; }
            return <button key={t.name} class={task === i ? 'on' : ''} onClick={() => setTask(i)}>{t.name} · {(d / 1000).toFixed(0)} km</button>;
          })}</div>
        )}
        {prog.best[keyOf(mode, si, task)] ? <p class="hb-small">Your best: {mode === 'race' ? fmtTime(prog.best[keyOf(mode, si, task)]) : mode === 'xc' ? `${prog.best[keyOf(mode, si, task)].toFixed(1)} km` : `${prog.best[keyOf(mode, si, task)]} points`}</p> : null}
        <button class="btn primary big" onClick={go}>Fly</button>
        <p class="hb-small">← → turn · ↓ brakes · ↑ speed bar · B big ears · C camera · M map · V vario · P pause. Find lift under growing clouds, circling eagles and other gliders; the vario beeps faster the harder you climb.</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Updraft,
  rules: `## Goal
Fly a paraglider over three real Indian flying sites — **Kamshet** in the Sahyadri, **Nandi Hills** near Bengaluru and **Bir Billing** below the Dhauladhar — rebuilt as 16 km valleys.

* **Race** — a competition task. Tag each turnpoint cylinder in order (just fly inside it) and reach goal. Five other pilots fly the same task; the fastest to goal wins, and pilots who land out are ranked by distance.
* **Cross-country** — no task: fly as far from take-off as you can.
* **Spot landing** — start high over the landing field and touch down as close to the centre of the target as possible.

## Flying the wing
* **← / →** — turn. The wing banks; the steeper the bank the faster you sink.
* **↓** — brakes. A little slows you to minimum sink; holding them longer slows you more until the wing **stalls** (let go to recover). Just before your feet touch, **flare**: a firm pull turns your speed into a soft landing.
* **↑** — speed bar: faster through sink and into wind, but you sink faster too.
* **B** — big ears: fold the tips to come down quickly, for instance to stay out of cloud.
* **C** camera (chase, far, pilot's eye) · drag to look around · **M** map · **V** vario sound · **P** pause.

## Finding lift
**Thermals** are columns of rising warm air. They rise off sunny slopes, rocks, villages and dry fields, drift with the wind and grow a **cumulus cloud** at cloudbase. A fat, growing cloud usually means a working thermal; a ragged one is dying. **Eagles** circling and **other gliders** circling show you lift too. When the vario beeps, turn and circle in the strongest part, then glide on to the next one. Thermals end at **cloudbase** — don't fly into the cloud.

Wind blowing up a hillside gives **ridge lift** along the face (Kamshet's ridge is made for it); behind a ridge the air sinks. On the easy level dust swirling in the thermals and a coloured climb trail behind your wing show the lift; on the hardest there are no hints and the air is rougher.`,
};
export default game;
