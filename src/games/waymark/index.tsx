/** Waymark — orienteering in a 3D forest. Read the map, choose your route, find the kites in order. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { AREAS, WORLD, area, type Area, type Course } from './terrain';
import { drawBase, drawCourse, PURPLE } from './mapdraw';
import { fmt, newRun, results, step, type Input, type Run } from './engine';
import type { CamMode, Forest } from './scene';

const SAVE = 'waymark:progress', STEP = 1 / 120;
interface Prog { best: Record<string, number>; cam: CamMode }
const SND: Record<string, [SfxName, number]> = { punch: ['chime', 0.55], wrong: ['error', 0.4], finish: ['win', 0.6], go: ['whistle', 0.5] };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
type Res = ReturnType<typeof results>;

interface View { cx: number; cy: number; zoom: number; rot: number }
function paintMap(c: HTMLCanvasElement, base: HTMLCanvasElement, course: Course, view: View, punched: number, me: { x: number; y: number; yaw: number } | null, tracks: { pts: [number, number][]; col: string; dash?: boolean; w?: number }[] = []) {
  const g = c.getContext('2d');
  if (!g) return;
  const W = c.width, H = c.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, W, H);
  g.translate(W / 2, H / 2); g.rotate(view.rot); g.scale(view.zoom, view.zoom); g.translate(-view.cx, -view.cy);
  g.imageSmoothingEnabled = true;
  g.drawImage(base, 0, 0, WORLD, WORLD);
  drawCourse(g, course, 1, punched);
  for (const t of tracks) {
    if (t.pts.length < 2) continue;
    g.strokeStyle = t.col; g.lineWidth = (t.w ?? 2.4) / view.zoom; g.lineJoin = 'round'; g.setLineDash(t.dash ? [6 / view.zoom, 4 / view.zoom] : []);
    g.beginPath(); t.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  g.setLineDash([]);
  if (me) {
    g.save(); g.translate(me.x, me.y); g.rotate(me.yaw); g.scale(1 / view.zoom, 1 / view.zoom);
    g.fillStyle = '#e5534b'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, 7); g.lineTo(-3, 0); g.lineTo(-7, -7); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}

function RunView({ ai, ci, level, seed, sfx, prog, setProg, onDone, onQuit }: { ai: number; ci: number; level: number; seed: number; sfx: GameProps['sfx']; prog: Prog; setProg(p: Prog): void; onDone(r: Run): void; onQuit(): void }) {
  const rRef = useRef<Run | null>(null);
  if (!rRef.current) rRef.current = newRun(ai, ci, level - 1, seed);
  const r = rRef.current, c = r.course, easy = level === 1, hard = level >= 3;
  const box = useRef<HTMLDivElement>(null), miniRef = useRef<HTMLCanvasElement>(null), fullRef = useRef<HTMLCanvasElement>(null), stickRef = useRef<HTMLDivElement>(null);
  const world = useRef<Forest | null>(null), base = useRef<HTMLCanvasElement | null>(null);
  const [noGL, setNoGL] = useState(false);
  const [load, setLoad] = useState(0);
  const [paused, setPaused] = useState(false);
  const [full, setFull] = useState(false);
  const [cam, setCam] = useState<CamMode>(prog.cam || 'chase');
  const [hud, setHud] = useState({ t: 0, next: 0, msg: '', ready: 3, state: 'ready', yaw: 0 });
  const st = useRef({ acc: 0, hudT: 0, look: 0, drag: null as null | { x: number; y: number; yaw: number }, stick: null as null | { id: number; x: number; y: number; dx: number; dy: number }, view: { cx: 0, cy: 0, zoom: 1.4, rot: 0 } as View, pan: null as null | { x: number; y: number; cx: number; cy: number }, done: false, stepT: 0 }).current;
  const keys = useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p);
    else if (k === 'm' || k === 'M' || k === 'Tab') setFull((f) => { if (!f) centre(); return !f; });
    else if (k === 'c' || k === 'C') setCam((m) => { const n: CamMode = m === 'chase' ? 'eyes' : 'chase'; setProg({ ...prog, cam: n }); return n; });
    else if (k === '+' || k === '=') st.view.zoom = clamp(st.view.zoom * 1.25, 0.4, 4);
    else if (k === '-') st.view.zoom = clamp(st.view.zoom / 1.25, 0.4, 4);
  });
  /** show the leg you are on: from the last control to the next */
  const centre = () => {
    const pts: [number, number][] = [c.start, ...c.controls.map((q) => [q.x, q.y] as [number, number]), c.finish];
    const a = pts[Math.min(r.next, pts.length - 1)], b = pts[Math.min(r.next + 1, pts.length - 1)], el = box.current;
    st.view.cx = (a[0] + b[0]) / 2; st.view.cy = (a[1] + b[1]) / 2; st.view.rot = 0;
    const span = Math.max(160, Math.hypot(b[0] - a[0], b[1] - a[1]) + 140);
    st.view.zoom = clamp(Math.min(el?.clientWidth || 600, el?.clientHeight || 600) / span, 0.45, 3);
  };

  useEffect(() => {
    let w: Forest | null = null, ro: ResizeObserver | null = null, gone = false;
    base.current = drawBase(r.A, 1);
    import('./scene').then(({ Forest }) => {
      if (gone) return;
      try { w = new Forest(r.A, c); } catch { setNoGL(true); return; }
      world.current = w;
      const el = box.current!;
      el.prepend(w.renderer.domElement); w.renderer.domElement.className = 'ud-gl';
      const fit = () => { w!.resize(el.clientWidth || 300, el.clientHeight || 300); if (fullRef.current) { fullRef.current.width = el.clientWidth; fullRef.current.height = el.clientHeight; } };
      ro = new ResizeObserver(fit); ro.observe(el); fit();
    }).catch(() => setNoGL(true));
    if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__wm = { r, step: (sec: number, inp: Input = { fwd: 0, turn: 0, walk: false }) => { for (let k = 0; k < sec * 120; k++) step(r, STEP, inp); r.events.length = 0; } };
    return () => { gone = true; ro?.disconnect(); if (w) { w.renderer.domElement.remove(); w.dispose(); } world.current = null; };
  }, []);

  useLoop((dt) => {
    const w = world.current;
    if (!w) return;
    if (!w.ready) { setLoad(w.work(40)); return; }
    if (!paused && !st.done) {
      const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)), s = st.stick;
      let fwd = (has(['ArrowUp', 'w', 'W']) ? 1 : 0) - (has(['ArrowDown', 's', 'S']) ? 1 : 0), turn = (has(['ArrowRight', 'd', 'D']) ? 1 : 0) - (has(['ArrowLeft', 'a', 'A']) ? 1 : 0);
      if (s) { fwd = clamp(-s.dy / 55, -1, 1); turn = clamp(s.dx / 70, -1, 1); if (fwd > 0.2) fwd = Math.max(fwd, 0.85); }
      const inp: Input = { fwd, turn, walk: has(['Shift']) };
      st.acc += dt;
      while (st.acc >= STEP) { st.acc -= STEP; step(r, STEP, inp); }
      for (const e of r.events) {
        if (e === 'step') { sfx.play('tick', 0.035); continue; }
        const snd = SND[e]; if (snd) sfx.play(snd[0], snd[1]);
      }
      r.events.length = 0;
      if (r.state === 'done' && !st.done) { st.done = true; setTimeout(() => onDone(r), 1500); }
    }
    if (st.drag) { /* yaw follows the drag */ } else st.look *= Math.max(0, 1 - dt * 2);
    w.update(r.x, r.y, r.yaw, Math.abs(r.v), r.phase, cam, st.look, dt);
    w.render();
    const heading = { rot: -Math.PI / 2 - r.yaw };
    if (miniRef.current && base.current && !hard) {
      const pts: [number, number][] = [c.start, ...c.controls.map((q) => [q.x, q.y] as [number, number]), c.finish];
      const a = pts[Math.min(r.next, pts.length - 1)], b = pts[Math.min(r.next + 1, pts.length - 1)];
      const cx = easy ? r.x : (a[0] + b[0]) / 2, cy = easy ? r.y : (a[1] + b[1]) / 2;
      paintMap(miniRef.current, base.current, c, { cx, cy, zoom: 0.95, rot: heading.rot }, r.next, easy ? { x: r.x, y: r.y, yaw: r.yaw } : null);
    }
    if (full && fullRef.current && base.current) paintMap(fullRef.current, base.current, c, st.view, r.next, easy ? { x: r.x, y: r.y, yaw: r.yaw } : null, easy ? [{ pts: r.track, col: 'rgba(229,83,75,.7)', w: 2 }] : []);
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; const m = r.msgs[r.msgs.length - 1]; setHud({ t: r.t, next: r.next, msg: m && r.t - m.t < 3.5 ? m.text : '', ready: Math.ceil(r.readyT), state: r.state, yaw: r.yaw }); }
  });

  const drag = {
    onPointerDown: (e: PointerEvent) => {
      const el = box.current!, rect = el.getBoundingClientRect();
      if ((e.target as HTMLElement).closest('button, .wm-mini, .wm-desc')) return;
      if (full) { st.pan = { x: e.clientX, y: e.clientY, cx: st.view.cx, cy: st.view.cy }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); return; }
      if (e.pointerType !== 'mouse' && e.clientX - rect.left < rect.width * 0.5) { st.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; if (stickRef.current) { stickRef.current.style.display = 'block'; stickRef.current.style.left = `${e.clientX - rect.left}px`; stickRef.current.style.top = `${e.clientY - rect.top}px`; } }
      else st.drag = { x: e.clientX, y: e.clientY, yaw: r.yaw };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      if (st.pan) { st.view.cx = st.pan.cx - (e.clientX - st.pan.x) / st.view.zoom; st.view.cy = st.pan.cy - (e.clientY - st.pan.y) / st.view.zoom; return; }
      if (st.stick && e.pointerId === st.stick.id) { st.stick.dx = clamp(e.clientX - st.stick.x, -70, 70); st.stick.dy = clamp(e.clientY - st.stick.y, -70, 70); return; }
      if (st.drag) { r.yaw = st.drag.yaw + (e.clientX - st.drag.x) * 0.006; }
    },
    onPointerUp: (e: PointerEvent) => { st.pan = null; st.drag = null; if (st.stick && e.pointerId === st.stick.id) { st.stick = null; if (stickRef.current) stickRef.current.style.display = 'none'; } },
    onPointerCancel: () => { st.pan = null; st.drag = null; st.stick = null; if (stickRef.current) stickRef.current.style.display = 'none'; },
    onWheel: (e: WheelEvent) => { if (!full) return; e.preventDefault(); st.view.zoom = clamp(st.view.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.4, 4); },
  };
  const q = c.controls[Math.min(hud.next, c.controls.length - 1)], toFinish = hud.next >= c.controls.length;
  return (
    <>
      <div class="cg-hud tt-hud wm-hud">
        <span>TIME <b>{fmt(hud.t)}</b></span>
        <span>{toFinish ? <b>→ FINISH</b> : <>→ <b>{hud.next + 1}</b>/{c.controls.length} <i class="wm-code">{q.code}</i></>}</span>
        <span class="wm-hdesc">{toFinish ? 'Follow the tapes to the finish' : q.desc}</span>
      </div>
      <div class="cg-center ud-stage" ref={box} {...drag}>
        <div class="wm-stick" ref={stickRef} />
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics unavailable</h2><p class="muted">Waymark needs WebGL, which this device or browser does not offer.</p><button class="btn primary" onClick={onQuit}>Back</button></div></div>}
        {!noGL && load < 1 && <div class="ud-load"><b>{AREAS[ai].name}</b><span>Laying out the forest…</span><div class="ud-bar"><i style={{ width: `${Math.round(load * 100)}%` }} /></div></div>}
        {load >= 1 && (
          <>
            <div class="wm-compass" title="Compass">
              <svg width="76" height="76" viewBox="-38 -38 76 76">
                <circle r="35" fill="rgba(13,17,23,.6)" stroke="#30363d" />
                <g transform={`rotate(${((-Math.PI / 2 - hud.yaw) * 180) / Math.PI})`}>
                  {['N', 'E', 'S', 'W'].map((d, i) => <text key={d} x={Math.sin((i * Math.PI) / 2) * 25} y={-Math.cos((i * Math.PI) / 2) * 25 + 4} text-anchor="middle" font-size="11" font-weight="700" fill={d === 'N' ? '#ff7b72' : '#c9d1d9'} transform={`rotate(${i * 90} ${Math.sin((i * Math.PI) / 2) * 25} ${-Math.cos((i * Math.PI) / 2) * 25})`}>{d}</text>)}
                  <path d="M0 -17 L5 0 L-5 0Z" fill="#ff7b72" /><path d="M0 17 L5 0 L-5 0Z" fill="#c9d1d9" />
                </g>
                <path d="M0 -36 L4 -30 L-4 -30Z" fill="#ffd33d" />
              </svg>
            </div>
            {!hard && <canvas class="wm-mini" ref={miniRef} width={260} height={260} onClick={() => { centre(); setFull(true); }} />}
            {full && (
              <div class="wm-full">
                <canvas ref={fullRef} width={box.current?.clientWidth || 800} height={box.current?.clientHeight || 600} />
                <div class="wm-mapbar">
                  <button class="btn" onClick={() => { st.view.zoom = clamp(st.view.zoom * 1.25, 0.4, 4); }}>+</button>
                  <button class="btn" onClick={() => { st.view.zoom = clamp(st.view.zoom / 1.25, 0.4, 4); }}>−</button>
                  <button class="btn" onClick={centre}>Leg</button>
                  <button class="btn primary" onClick={() => setFull(false)}>Run</button>
                </div>
                <table class="wm-desc"><tbody>
                  <tr><th colSpan={3}>{c.name} · {(c.length / 1000).toFixed(1)} km · {c.climb} m</th></tr>
                  {c.controls.map((o, i) => <tr key={o.code} class={i < hud.next ? 'done' : i === hud.next ? 'now' : ''}><td>{i + 1}</td><td>{o.code}</td><td>{o.desc}</td></tr>)}
                </tbody></table>
              </div>
            )}
            {hud.msg && <div class="tt-banner ud-msg">{hud.msg}</div>}
            {hud.state === 'ready' && <div class="tt-big">{hud.ready}</div>}
          </>
        )}
        {paused && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Retire</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>↑ run · ↓ step back · ← → turn (or drag) · Shift walk · M or Tab map (drag, wheel to zoom) · C camera · P pause. Run up to a kite to punch it.</p>
          </div></div>
        )}
      </div>
      <div class="pad tt-pad wm-pad">
        <button class="btn" onClick={() => setPaused(true)}>II</button>
        <button class="btn" onClick={() => setCam((m) => (m === 'chase' ? 'eyes' : 'chase'))}>CAM</button>
        <button class="btn primary" onClick={() => setFull((f) => { if (!f) centre(); return !f; })}>MAP</button>
      </div>
    </>
  );
}

function RouteMap({ A, r, res, show }: { A: Area; r: Run; res: Res; show: 'both' | 'mine' | 'best' }) {
  const ref = useRef<HTMLCanvasElement>(null), baseRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    if (!baseRef.current) baseRef.current = drawBase(A, 1);
    const base = baseRef.current, c = r.course, xs = [c.start[0], c.finish[0], ...c.controls.map((q) => q.x)], ys = [c.start[1], c.finish[1], ...c.controls.map((q) => q.y)];
    const x0 = Math.min(...xs) - 60, x1 = Math.max(...xs) + 60, y0 = Math.min(...ys) - 60, y1 = Math.max(...ys) + 60;
    const zoom = Math.min(cv.width / (x1 - x0), cv.height / (y1 - y0));
    const tracks: { pts: [number, number][]; col: string; dash?: boolean; w?: number }[] = [];
    if (show !== 'mine') for (const b of res.best) tracks.push({ pts: b.pts, col: '#1f6feb', dash: true, w: 2 });
    if (show !== 'best') tracks.push({ pts: r.track, col: '#e5534b', w: 2.6 });
    paintMap(cv, base, c, { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, zoom, rot: 0 }, 0, null, tracks);
  }, [show]);
  return <canvas ref={ref} class="wm-route" width={560} height={560} />;
}

function Waymark({ sfx, onEnd, level, seed }: GameProps) {
  const [prog, setProgS] = useState<Prog>(() => ({ best: {}, cam: 'chase', ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const setProg = (p: Prog) => { setProgS(p); disk.set(SAVE, p); };
  const [screen, setScreen] = useState<'menu' | 'run' | 'calc' | 'done'>('menu');
  const [ai, setAi] = useState(0);
  const [ci, setCi] = useState(0);
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<{ r: Run; x: Res } | null>(null);
  const [show, setShow] = useState<'both' | 'mine' | 'best'>('both');
  const [courses, setCourses] = useState<Course[] | null>(null);
  useEffect(() => { setCourses(null); const t = setTimeout(() => setCourses(area(AREAS[ai]).courses), 30); return () => clearTimeout(t); }, [ai]);
  const key = `${ai}:${ci}`;
  const done = (r: Run) => {
    setScreen('calc');
    setTimeout(() => {
      const x = results(r), me = r.t, field = [...x.rivals.map((v) => v.total), me].sort((a, b) => a - b), place = field.indexOf(me) + 1;
      const old = prog.best[key];
      if (!old || me < old) setProg({ ...prog, best: { ...prog.best, [key]: me } });
      onEnd({ won: place === 1, score: Math.max(0, Math.round(1000 * Math.min(1, (x.par * 1.1) / me))), text: `${fmt(me)} on the ${r.course.name.toLowerCase()} course — ${place}${place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'} of ${field.length}.` });
      setRes({ r, x }); setScreen('done');
    }, 60);
  };
  const go = () => { setRun((n) => n + 1); setScreen('run'); };
  if (screen === 'run') return <RunView key={run} ai={ai} ci={ci} level={level} seed={seed + run} sfx={sfx} prog={prog} setProg={setProg} onDone={done} onQuit={() => setScreen('menu')} />;
  if (screen === 'calc') return <div class="cg-center"><div class="panel center"><h2>Finished</h2><p class="muted">Downloading your SI card…</p></div></div>;
  if (screen === 'done' && res) {
    const { r, x } = res, me = r.t;
    const field = [...x.rivals.map((v) => ({ name: v.name, club: v.club, total: v.total, you: false })), { name: 'You', club: '', total: me, you: true }].sort((a, b) => a.total - b.total);
    const bestLeg = x.mine.map((_, k) => Math.min(...x.rivals.map((v) => v.legs[k])));
    return (
      <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}><div class="wm-results">
        <div class="panel tt-panel">
          <h2>{fmt(me)}</h2>
          <p class="muted">{AREAS[r.ai].name} · {r.course.name} · {(r.course.length / 1000).toFixed(1)} km · ran {(r.dist / 1000).toFixed(2)} km</p>
          <table class="tt-table"><tbody>{field.map((f, i) => <tr key={f.name} class={f.you ? 'you' : ''}><td>{i + 1}</td><td>{f.name}{f.club && <i class="wm-club"> {f.club}</i>}</td><td>{fmt(f.total)}</td><td class="muted">{i ? `+${fmt(f.total - field[0].total)}` : ''}</td></tr>)}</tbody></table>
          <h3 class="wm-h3">Splits</h3>
          <table class="tt-table wm-splits"><thead><tr><th>Leg</th><th>You</th><th>Best</th><th>Fastest route</th></tr></thead><tbody>
            {x.mine.map((t, k) => <tr key={k}><td>{k < r.course.controls.length ? `${k + 1} (${r.course.controls[k].code})` : 'F'}</td><td style={{ color: t <= bestLeg[k] ? '#3fb950' : t > bestLeg[k] * 1.5 ? '#ff7b72' : undefined }}>{fmt(t)}</td><td>{fmt(bestLeg[k])}</td><td>{fmt(x.best[k].time)}</td></tr>)}
          </tbody></table>
          {prog.best[key] ? <p class="hb-small">Your best on this course: {fmt(prog.best[key])}</p> : null}
          <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
            <button class="btn primary" onClick={go}>Run again</button>
            <button class="btn ghost" onClick={() => setScreen('menu')}>Menu</button>
          </div>
        </div>
        <div class="panel wm-routes">
          <div class="seg">{(['both', 'mine', 'best'] as const).map((s) => <button key={s} class={show === s ? 'on' : ''} onClick={() => setShow(s)}>{s === 'both' ? 'Both' : s === 'mine' ? 'Your route' : 'Fastest'}</button>)}</div>
          <RouteMap A={r.A} r={r} res={x} show={show} />
          <p class="hb-small"><b style={{ color: '#e5534b' }}>—</b> your GPS track · <b style={{ color: '#1f6feb' }}>- -</b> the fastest route on each leg</p>
        </div>
      </div></div>
    );
  }
  const d = AREAS[ai];
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title" style={{ color: '#ff7b1c' }}>WAY<span>MARK</span></h1>
        <div class="tt-tracks">
          {AREAS.map((a, i) => (
            <button key={a.id} class={`tt-track${ai === i ? ' on' : ''}`} onClick={() => { setAi(i); setCi(0); }}>
              <svg width="120" height="70" viewBox="0 0 120 70">
                <rect width="120" height="70" fill={a.style === 'downs' ? '#ffba35' : '#ffffff'} />
                {a.style !== 'pines' && <path d={a.style === 'downs' ? 'M0 40 Q30 20 50 38 T120 30 V70 H0Z' : 'M0 50 Q40 40 60 52 T120 46 V70 H0Z'} fill="#8bff74" />}
                {[10, 20, 30, 40].map((r) => <ellipse key={r} cx={a.style === 'plateau' ? 60 : 44} cy={a.style === 'plateau' ? 24 : 34} rx={r * 1.3} ry={r * 0.7} fill="none" stroke="#c55a11" stroke-width={r === 30 ? 1.3 : 0.7} />)}
                <path d="M6 64 Q40 50 70 58 T118 44" stroke="#111" stroke-width="1.2" stroke-dasharray="4 2" fill="none" />
                <circle cx="86" cy="22" r="7" fill="none" stroke={PURPLE} stroke-width="1.6" /><path d="M20 20 L28 34 L12 34Z" fill="none" stroke={PURPLE} stroke-width="1.6" />
              </svg>
              <b>{a.name}</b><span>{a.place}</span>
            </button>
          ))}
        </div>
        <p class="muted">{d.blurb}</p>
        <div class="seg tt-modes">{courses ? courses.map((c, i) => <button key={c.name} class={ci === i ? 'on' : ''} onClick={() => setCi(i)}>{c.name} · {(c.length / 1000).toFixed(1)} km · {c.controls.length} controls</button>) : <button disabled>Surveying the area…</button>}</div>
        {prog.best[key] ? <p class="hb-small">Your best: {fmt(prog.best[key])}</p> : null}
        <button class="btn primary big" disabled={!courses} onClick={go}>Start</button>
        <p class="hb-small">Visit the controls in order: the map shows them as purple circles, the kites hang at the feature named in the description. White is runnable forest, greens get thicker, yellow is open, brown lines are 5 m contours, black dashes are paths. {level === 1 ? 'On this level your position is on the map.' : level === 2 ? 'Your position is not on the map — the corner map turns with you like a map held to the compass.' : 'No corner map and no position: open the map with M.'}</p>
      </div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Waymark,
  rules: `## Goal
Orienteering: run a course of **controls** in order, as fast as you can, using only the **map** and the **compass**. Each control is an orange-and-white kite hung at a feature — a boulder, a knoll, a path junction, a stream junction, the edge of a marsh. Run up to the kite to punch it. Then make for the **finish** (the double circle).

## The map
* **White** — forest you can run through. **Light, mid and dark green** — slower, slow and very slow undergrowth. **Yellow** — open land; **pale yellow** — rough open land.
* **Brown lines** — contours every 5 m (thicker every 25 m); **brown dots** knolls, **V** pits.
* **Blue** — streams, the lake and marsh (blue dashes). **Black** — paths (dashed), tracks (solid), cliffs, boulders (dots), buildings and rocky ground. Blue lines run to magnetic north.
* **Purple** — your course: the start triangle, numbered control circles, the finish. The list beside the full map gives each control's code and what it is on.

## Running
* **↑** run (speed depends on the ground: paths are fastest, thickets and marsh slowest; climbing slows you, gentle downhill speeds you up) · **↓** step back · **← →** turn, or drag on the view · **Shift** walk.
* **M** or **Tab** — open the full map (drag to pan, wheel or + − to zoom, **Leg** shows the leg you are on). **C** — camera.
* On a phone, drag on the left half of the view to run and steer.

## Levels
* **Easy** — your position and track appear on the map.
* **Normal** — no position; the corner map turns as you turn, like a map held to the compass.
* **Hard** — no corner map, only the full map and the compass.

After the finish you get your splits against six other runners and your route drawn over the map next to the fastest route on each leg.`,
};
export default game;
