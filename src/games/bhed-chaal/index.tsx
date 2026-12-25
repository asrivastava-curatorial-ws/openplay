/** Bhed Chaal — where one goes, all go. Screens, orders and sound; the rules are in engine.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run, Tune, type Song } from '../../kits/chip';
import { JOB, JOBS, Plan, TICK, give, newGame, step, surrender, type Game, type Job } from './engine';
import { LEVELS, PLACES } from './levels';
import { View, jobPic } from './view';

interface Save { done: Record<number, number>; music: boolean }
const load = (): Save => { const q = { done: {}, music: true, ...disk.get<Partial<Save>>('bhed-chaal', {}) }; return q; };
const baa = (p = 1) => { for (let i = 0; i < 5; i++) blip((330 - i * 12) * p, 0.075, { type: 'sawtooth', vol: 0.028, at: i * 0.065, slide: 0.94 }); };
const SND: Record<string, (r?: number) => void> = {
  baa: () => baa(0.9 + Math.random() * 0.35), job: () => { blip(700, 0.05, { vol: 0.05 }); blip(1050, 0.06, { vol: 0.05, at: 0.05 }); }, home: () => run([784, 1047, 1319], 0.05, { type: 'triangle', vol: 0.12 }), splat: () => { hush(0.16, 400, { vol: 0.4 }); blip(180, 0.16, { type: 'sine', vol: 0.2, slide: 0.4 }); }, water: () => hush(0.4, 1400, { vol: 0.2, slide: 0.3 }), thorn: () => baa(1.7), far: () => blip(700, 0.6, { type: 'sine', vol: 0.07, slide: 0.2 }),
  brick: (n = 0) => blip(n > 8 ? 520 : 300 + n * 14, 0.05, { type: 'triangle', vol: n > 8 ? 0.18 : 0.12 }), dig: () => hush(0.05, 700, { vol: 0.12 }), clink: () => run([1800, 2300], 0.03, { type: 'sine', vol: 0.09 }), bang: () => { hush(0.5, 600, { vol: 0.6, slide: 0.2 }); blip(110, 0.4, { type: 'sine', vol: 0.35, slide: 0.4 }); }, puffoff: () => blip(500, 0.1, { type: 'sine', vol: 0.05, slide: 2 }),
};
const SONGS: Song[] = [
  { bpm: 104, voices: [{ notes: 'c3 . g3 . c3 . g3 . f3 . c4 . f3 . c4 . g3 . d4 . g3 . d4 . c3 . g3 . e3 g3 c4 .', type: 'triangle', vol: 0.13 }, { notes: 'e5 . g5 . c5 - - . a5 . g5 f5 a5 - . . b4 . d5 . g5 - f5 . e5 . d5 . c5 - - .', type: 'square', vol: 0.022 }], drums: 'k.h.s.h.' },
  { bpm: 96, voices: [{ notes: 'd3 . . a3 . . d3 . . bb3 . . a3 . f3 .', type: 'triangle', vol: 0.14 }, { notes: 'd5 - eb5 f#5 - eb5 d5 - c5 bb4 - a4 bb4 - - . a4 - bb4 c5 d5 - . eb5 d5 - c5 bb4 a4 - - .', type: 'square', vol: 0.02 }], drums: 'k..hs.k.k.h.s.hh' },
  { bpm: 100, voices: [{ notes: 'g3 . d4 . b3 . d4 . e3 . b3 . g3 . b3 . c3 . g3 . e3 . g3 . d3 . a3 . f#3 . a3 .', type: 'triangle', vol: 0.12 }, { notes: 'b5 . . d6 . . g5 . . a5 b5 . g5 . . . e5 . . g5 . . c6 . b5 . a5 . d5 . . .', type: 'sine', vol: 0.05 }], drums: 'h...h...' },
  { bpm: 88, voices: [{ notes: 'a2 . e3 . a3 . e3 . f2 . c3 . f3 . c3 . c3 . g3 . c4 . g3 . g2 . d3 . g3 . e3 .', type: 'triangle', vol: 0.14 }, { notes: 'c5 - . e5 - . a4 - - . . c5 a4 - . . g4 - . c5 - . e5 - d5 - - . b4 - - .', type: 'square', vol: 0.02 }], drums: 'k...h...' },
];
function Pic({ j }: { j: Job }) { const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { const c = ref.current?.getContext('2d'); if (c) { c.clearRect(0, 0, 24, 24); jobPic(c, j); } }, [j]); return <canvas ref={ref} width={24} height={24} />; }

function Play({ no, show, music, onDone, onQuit, onAgain, onShow }: { no: number; show: boolean; music: boolean; onDone(g: Game): void; onQuit(): void; onAgain(): void; onShow(): void }) {
  const lv = LEVELS[no], g = useMemo(() => newGame(lv), []), plan = useMemo(() => (show ? new Plan(lv.plan) : null), []), view = useMemo(() => { const v = new View(); v.open(g); return v; }, []), box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), mp = useRef<HTMLCanvasElement>(null), tune = useMemo(() => new Tune(), []);
  const first = JOBS.find((j) => lv.jobs[j]) ?? null, [job, setJob] = useState<Job | null>(first), [paused, setPaused] = useState(false), [fast, setFast] = useState(show ? 2 : 1), [intro, setIntro] = useState(!show), [sure, setSure] = useState(false), [, tick] = useState(0);
  const S = useRef({ acc: 0, mx: -99, my: -99, over: false, drag: null as null | { x: number; y: number; cx: number; cy: number; far: boolean }, hud: 0, told: false, end: 0 }).current, st = useRef({ job, paused, fast, intro }); st.current = { job, paused, fast, intro }; const keys = useRef(new Set<string>());
  useEffect(() => { tune.vol = 0.4; tune.play(music && !intro ? SONGS[lv.theme] : null); }, [music, intro]); useEffect(() => () => tune.stop(), []);
  useEffect(() => { const el = box.current!, c = cv.current!; let once = false; const fit = () => { const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 640, h = el.clientHeight || 320; c.width = Math.max(1, Math.round(w * q)); c.height = Math.max(1, Math.round(h * q)); view.size(w, h); if (!once) { once = true; view.look(lv.in[0][0] - w / view.k / 3, 0); } }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  useEffect(() => { const d = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; const own = JOBS.filter((j) => lv.jobs[j]); keys.current.add(e.key); if (e.key >= '1' && e.key <= '8') { const j = own[+e.key - 1]; if (j) setJob(j); } else if (e.key === ' ' || e.key === 'p') { e.preventDefault(); if (!e.repeat) { if (st.current.intro) setIntro(false); else setPaused((p) => !p); } } else if (e.key === 'f') setFast((f) => (f === 1 ? 3 : 1)); else if (e.key.startsWith('Arrow')) e.preventDefault(); }, u = (e: KeyboardEvent) => keys.current.delete(e.key); addEventListener('keydown', d); addEventListener('keyup', u); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); }; }, []);
  useLoop((dt) => {
    const c = cv.current, q = c?.getContext('2d'); if (!c || !q) return; const z = st.current, live = !z.paused && !z.intro && !g.done;
    if (live) { S.acc = Math.min(8, S.acc + dt * TICK * z.fast); while (S.acc >= 1 && !g.done) { S.acc--; plan?.step(g); step(g); } }
    for (const e of g.ev) { view.event(e, g); if (z.fast < 6) SND[e.k]?.(e.r); } g.ev.length = 0; const K = keys.current, v = (K.has('ArrowRight') || K.has('d') ? 1 : 0) - (K.has('ArrowLeft') || K.has('a') ? 1 : 0); if (v) view.look(view.cam.x + v * dt * 260, view.cam.y); const y = (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0); if (y) view.look(view.cam.x, view.cam.y + y * dt * 200);
    if (show && live && g.sheep.length) { const s = g.sheep.find((x) => !['gone', 'saved', 'stop'].includes(x.do)); if (s) view.look(view.cam.x + (s.x - view.w / view.k / 2 - view.cam.x) * Math.min(1, dt * 2), view.cam.y); }
    view.draw(q, c.width, c.height, live ? S.acc : 1, z.paused || z.intro ? 0 : dt, { job: z.job, mx: S.mx, my: S.my, over: S.over && !show });
    if ((S.hud -= dt) <= 0) { S.hud = 0.15; tick((n) => n + 1); const m = mp.current?.getContext('2d'); if (m) view.map(m, mp.current!.width, mp.current!.height); }
    if (g.done && !S.told) { S.end += dt; if (S.end > 0.9) { S.told = true; onDone(g); } }
  });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__bh = { g, view };
  const pos = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as [number, number]; }, order = (x: number, y: number) => { const j = st.current.job; if (!j || show) return; const [wx, wy] = view.toWorld(x, y), s = view.pick(g, wx, wy, j); if (s && give(g, s, j)) tick((n) => n + 1); else if (s) blip(160, 0.08, { vol: 0.06 }); };
  const go = (e: PointerEvent) => { const el = mp.current!, r = el.getBoundingClientRect(); view.look(((e.clientX - r.left) / r.width) * g.w - view.w / view.k / 2, ((e.clientY - r.top) / r.height) * g.h - view.h / view.k / 2); };
  const left = lv.secs - Math.floor(g.t / TICK), need = Math.max(0, lv.need - g.saved);
  return <div class="bh"><div class="bh-box" ref={box} onPointerDown={(e: any) => { if ((e.target as HTMLElement).closest('.bh-over')) return; const [x, y] = pos(e); S.drag = { x, y, cx: view.cam.x, cy: view.cam.y, far: false }; S.mx = x; S.my = y; S.over = true; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={(e: any) => { const [x, y] = pos(e); S.mx = x; S.my = y; S.over = true; if (S.drag) { if (Math.hypot(x - S.drag.x, y - S.drag.y) > 9) S.drag.far = true; if (S.drag.far) view.look(S.drag.cx - (x - S.drag.x) / view.k, S.drag.cy - (y - S.drag.y) / view.k); } }} onPointerUp={(e: any) => { if (S.drag && !S.drag.far) order(S.drag.x, S.drag.y); S.drag = null; if (e.pointerType !== 'mouse') S.over = false; }} onPointerLeave={() => { S.over = false; }}>
      <canvas ref={cv} /><div class="bh-top"><span>{no + 1}. {lv.name}{show ? ' (being shown)' : ''}</span><span class={need ? '' : 'ok'}>Home {g.saved} of {lv.need}</span><span>Out {g.sheep.length - g.saved - g.lost} · Lost {g.lost}</span><span>{Math.max(0, Math.floor(left / 60))}:{String(Math.max(0, left % 60)).padStart(2, '0')}</span></div>
      {intro && <div class="bh-over"><h2>{no + 1}. {lv.name}</h2><p>{lv.hint}</p><p>{lv.n} sheep. Bring at least <b>{lv.need}</b> home.</p><button class="hot" autoFocus onClick={() => setIntro(false)}>Open the door</button></div>}
      {paused && <div class="bh-over" style={{ background: '#10131c88', justifyContent: 'flex-end' }}><p>Paused. You can look around and give orders.</p><div class="bh-row"><button class="hot" onClick={() => setPaused(false)}>Go on</button><button onClick={onAgain}>Start again</button><button onClick={onShow}>Show me</button><button onClick={onQuit}>Leave</button></div></div>}</div>
    <div class="bh-bar">{JOBS.filter((j) => lv.jobs[j]).map((j, i) => <button key={j} class={'job' + (job === j ? ' on' : '')} title={`${JOB[j].name}: ${JOB[j].text} (${i + 1})`} disabled={!g.left[j]} onClick={() => setJob(j)}><Pic j={j} /><b>{g.left[j] ?? 0}</b><small>{JOB[j].name}</small></button>)}
      <canvas ref={mp} class="bh-map" width={Math.round((108 * lv.w) / lv.h)} height={108} onPointerDown={(e: any) => { e.currentTarget.setPointerCapture?.(e.pointerId); go(e); }} onPointerMove={(e: any) => e.buttons && go(e)} />
      <div class="ctl">{!show && <><button aria-label="slower door" title="They come slower" onClick={() => { g.every = Math.min(90, g.every + 8); tick((n) => n + 1); }}>−</button><button aria-label="faster door" title="They come faster" onClick={() => { g.every = Math.max(8, g.every - 8); g.next = Math.min(g.next, g.every); tick((n) => n + 1); }}>+</button></>}<button onClick={() => (intro ? setIntro(false) : setPaused(!paused))}>{paused ? 'Go' : 'II'}</button><button class={fast > 1 ? 'on' : ''} onClick={() => setFast(fast === 1 ? 3 : fast === 3 ? 8 : 1)}>▶▶{fast > 1 ? ` ×${fast}` : ''}</button>{show ? <button onClick={onAgain}>I'll try</button> : <button onClick={() => { if (sure) surrender(g); else { setSure(true); setTimeout(() => setSure(false), 2500); } }}>{sure ? 'Sure?' : 'Give up'}</button>}</div></div>
  </div>;
}

function Bhed({ onEnd }: GameProps) {
  const [sv, setSv] = useState(load), [scr, go] = useState<{ s: 'title' } | { s: 'play'; i: number; n: number; show?: boolean } | { s: 'end'; i: number; g: Game }>({ s: 'title' }), set = (q: Partial<Save>) => setSv((o) => { const n = { ...o, ...q }; disk.set('bhed-chaal', n); return n; });
  const start = (i: number, show = false) => go({ s: 'play', i, n: Math.random(), show }), next = LEVELS.findIndex((_, i) => sv.done[i] === undefined);
  if (scr.s === 'play') return <Play key={scr.n} no={scr.i} show={!!scr.show} music={sv.music} onQuit={() => go({ s: 'title' })} onAgain={() => start(scr.i)} onShow={() => start(scr.i, true)} onDone={(g) => { if (scr.show) { start(scr.i); return; } const won = g.saved >= g.lv.need; if (won) { set({ done: { ...sv.done, [scr.i]: Math.max(sv.done[scr.i] ?? 0, g.saved) } }); run([523, 659, 784, 1047], 0.12, { type: 'triangle', vol: 0.15 }); } else run([392, 330, 262], 0.18, { type: 'triangle', vol: 0.14 }); onEnd({ won, score: g.saved, quiet: true }); go({ s: 'end', i: scr.i, g }); }} />;
  return <div class="bh"><div class="bh-over" style={{ background: 'linear-gradient(#1d3a5e, #10131c 60%)' }}>
    {scr.s === 'title' && <><h1>Bhed Chaal</h1><p>Sheep follow the one in front, off a cliff if need be. Give a few of them a job, and bring the herd home.</p><div class="bh-row">{next >= 0 && <button class="hot" onClick={() => start(next)}>{next ? `Go on: ${LEVELS[next].name}` : 'Begin'}</button>}<button class={sv.music ? 'on' : ''} onClick={() => set({ music: !sv.music })}>Music {sv.music ? 'on' : 'off'}</button></div>
      {PLACES.map((name, k) => <div class="bh-set" key={name}><h3>{name}</h3><div class="bh-row">{LEVELS.map((l, i) => l.theme === k && <button key={i} class={sv.done[i] !== undefined ? 'done' : ''} onClick={() => start(i)}>{i + 1}. {l.name}<small>{sv.done[i] !== undefined ? `${sv.done[i]} of ${l.n} home` : `${l.need} of ${l.n}`}</small></button>)}</div></div>)}</>}
    {scr.s === 'end' && (() => { const { g, i } = scr, won = g.saved >= g.lv.need, all = g.saved === g.lv.n; return <><h2>{all ? 'The whole herd is home!' : won ? 'Home for the night' : g.saved ? 'Not enough sheep' : 'Nobody came home'}</h2><p>{g.saved} of {g.lv.n} home, {g.lv.need} needed · {g.used} orders given · {Math.floor(g.t / TICK)} seconds</p>{!won && <p>{g.lv.hint}</p>}<div class="bh-row">{won && i + 1 < LEVELS.length && <button class="hot" autoFocus onClick={() => start(i + 1)}>Next: {LEVELS[i + 1].name}</button>}<button class={won ? '' : 'hot'} onClick={() => start(i)}>Try again</button>{!won && <button onClick={() => start(i, true)}>Show me</button>}<button onClick={() => go({ s: 'title' })}>All levels</button></div></>; })()}
    {scr.s === 'title' && <div class="bh-jobs">{JOBS.map((j) => <span key={j}><Pic j={j} /><span style={{ display: 'block' }}><b>{JOB[j].name}</b> {JOB[j].text}</span></span>)}</div>}
  </div></div>;
}

const game: ComponentGame = {
  kind: 'component', Component: Bhed,
  rules: `## Bhed Chaal
Sheep come out of a crate and walk. They turn round at walls and walk off cliffs. Give some of them a job so that enough of the herd reaches the red barn.

## Giving orders
Choose a job, then tap a sheep. Each level gives you only a few of each. You can give orders while the game is paused.

## The jobs
* **Climber** goes up walls, **Umbrella** lands softly. Both last for good
* **Constable** stands still and turns the others round
* **Mason** lays twelve steps upwards, then shrugs. Ask again for more
* **Tunneller** digs straight ahead, **Miner** slantwise down, **Well-digger** straight down
* **Puffer** swells up for three seconds and bursts a hole. He only loses his wool

## Good to know
* A fall of more than about seven sheep is too far
* Stone cannot be dug or burst
* Others wait politely behind a sheep at work
* A constable stays where he is, so the level ends without him

## Controls
Drag to look around, or use the arrow keys or the small map · 1 to 8 choose a job · Space pauses · F goes faster · − and + change how quickly they come

Stuck? **Pause → Show me** plays a solution.`,
};
export default game;
