/** Tilism — an enchanted fort, one lamp of oil, and a rope-walker who wants to go home. Screens, input and
 *  sound; the moves are in engine.ts, the figures in body.ts, the fort in levels.ts and view.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run, Tune, type Song } from '../../kits/chip';
import { DT, Plan, SKILL, alive, col, newWorld, step, type Input, type World } from './engine';
import { LEVELS } from './levels';
import { LOOKS, Ribbon, draw as figure } from './body';
import { View } from './view';

interface Arrival { oil: number; max: number }
interface Save { at: number; arr: Record<number, Arrival>; best: Record<number, number>; patient: boolean; foes: 0 | 1 | 2; music: boolean; told: boolean; home: number }
const load = (): Save => { const q = { at: 0, arr: {}, best: {}, patient: false, foes: 1, music: true, told: false, home: 0, ...disk.get<Partial<Save>>('tilism', {}) } as Save; q.at = Math.max(0, Math.min(LEVELS.length - 1, q.at | 0)); return q; };
const DRONE: Song = { bpm: 56, voices: [{ notes: 'g2 - c3 - c3 - c2 - - - g2 - c3 - c3 - c2 - - -', type: 'triangle', vol: 0.07 }, { notes: '. . . . . . . . . . . . . . g4 - g#4 - e4 - . . . . . . . . . . . . f4 - e4 - c#4 - c4 -', type: 'sine', vol: 0.035 }] };
const SND: Record<string, () => void> = {
  foot: () => hush(0.035, 520 + Math.random() * 180, { vol: 0.1 }), land: () => hush(0.07, 380, { vol: 0.2 }), thud: () => { hush(0.14, 240, { vol: 0.5 }); blip(82, 0.14, { type: 'sine', slide: 0.6, vol: 0.3 }); }, skid: () => hush(0.22, 1500, { vol: 0.09, slide: 0.5 }), jump: () => hush(0.12, 900, { vol: 0.06, slide: 1.8 }), grab: () => { hush(0.05, 1200, { vol: 0.15 }); blip(170, 0.05, { type: 'triangle', vol: 0.08 }); }, climb: () => hush(0.3, 700, { vol: 0.07, slide: 1.4 }), bump: () => { hush(0.08, 420, { vol: 0.3 }); }, knock: () => { hush(0.08, 600, { vol: 0.3 }); blip(140, 0.07, { type: 'triangle', vol: 0.1 }); },
  creak: () => [0, 0.09, 0.2, 0.28].forEach((at) => hush(0.05, 800 + Math.random() * 500, { vol: 0.13, at })), crack: () => { hush(0.16, 900, { vol: 0.3, slide: 0.5 }); }, crash: () => { hush(0.45, 420, { vol: 0.6, slide: 0.3 }); blip(70, 0.3, { type: 'sine', slide: 0.5, vol: 0.3 }); }, gate: () => { for (let i = 0; i < 7; i++) blip(300 + i * 22, 0.03, { type: 'square', vol: 0.035, at: i * 0.065 }); hush(0.45, 1700, { vol: 0.08 }); }, closing: () => { for (let i = 0; i < 12; i++) blip(250 - i * 5, 0.025, { type: 'square', vol: 0.02, at: i * 0.24 }); }, shut: () => { hush(0.12, 700, { vol: 0.35 }); run([190, 143], 0.03, { type: 'triangle', vol: 0.13 }); },
  door: () => { hush(1.2, 260, { vol: 0.4 }); run([131, 165, 196, 262], 0.16, { type: 'triangle', vol: 0.08 }); }, spikes: () => { hush(0.12, 5200, { vol: 0.16, slide: 1.5, type: 'highpass' }); blip(1900, 0.1, { type: 'triangle', slide: 1.4, vol: 0.05 }); }, blade: () => { hush(0.09, 3600, { vol: 0.13, type: 'highpass' }); blip(2300, 0.08, { type: 'triangle', slide: 0.6, vol: 0.05 }); }, draw: () => { hush(0.22, 4200, { vol: 0.12, slide: 1.6, type: 'highpass' }); blip(1500, 0.25, { type: 'sine', slide: 1.5, vol: 0.05 }); }, swing: () => hush(0.12, 1500, { vol: 0.16, slide: 2 }), clang: () => { for (const [f, v] of [[1760, 0.12], [2637, 0.08], [3951, 0.05]]) blip(f * (0.97 + Math.random() * 0.06), 0.28, { type: 'triangle', vol: v }); hush(0.05, 5000, { vol: 0.2 }); },
  hurt: () => { hush(0.1, 700, { vol: 0.35 }); blip(220, 0.16, { type: 'sawtooth', slide: 0.5, vol: 0.09 }); }, crumble: () => { hush(0.7, 900, { vol: 0.35, slide: 0.25 }); run([330, 262, 208, 165], 0.09, { type: 'triangle', vol: 0.09 }); }, alert: () => run([208, 196], 0.14, { type: 'triangle', vol: 0.12 }), drank: () => { [0, 0.1, 0.2].forEach((at, i) => blip(320 + i * 40, 0.06, { type: 'sine', slide: 1.5, vol: 0.12, at })); run([523, 659, 784], 0.1, { type: 'sine', vol: 0.09, at: 0.35 }); }, arm: () => run([262, 277, 330, 392, 415, 523], 0.13, { type: 'triangle', vol: 0.14 }), died: () => run([392, 330, 277, 262, 196], 0.24, { type: 'triangle', vol: 0.14 }), exit: () => run([262, 330, 392, 523, 415, 523, 659], 0.15, { type: 'triangle', vol: 0.12 }),
};
const KEYS: Record<string, keyof Input> = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd', shift: 'a', ' ': 'a', enter: 'a', x: 'a', j: 'a' };
const WHY: Record<string, string> = { spikes: 'Careful steps are safe between spikes. Running is not.', blades: 'The blades open for a moment after every snap.', fall: 'One storey is easy, two hurt, three are too many.', deep: 'There was no floor.', sword: 'Parry with ▲, and strike right after.', stone: 'Loose stones fall on whoever is below.', poison: 'Green bubbles are never a good sign.', dark: 'The lamp has gone out.' };
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const Flames = ({ n, max, foe }: { n: number; max: number; foe?: boolean }) => <span class={'ti-fl' + (foe ? ' foe' : '')} aria-label={`${n} of ${max} lives`}>{Array.from({ length: max }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>;

interface PlayProps { no: number; sv: Save; from: Arrival; show?: boolean; onQuit(): void; onAgain(oil: number): void; onShow(): void; onWon(w: World): void; onDark(): void; set(q: Partial<Save>): void }
function Play({ no, sv, from, show, onQuit, onAgain, onShow, onWon, onDark, set }: PlayProps) {
  const lv = LEVELS[no], box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), view = useMemo(() => new View(), []), g = useMemo(() => { const w = newWorld(lv, { max: from.max, sword: no > 1, oil: from.oil, seed: (Math.random() * 1e9) | 0, empty: !!show }); for (const f of w.foes) { if (sv.foes === 0) { f.hp = f.max = Math.max(1, f.max - 1); } else if (sv.foes === 2) { f.hp = f.max = f.max + 1; } } return w; }, []), plan = useMemo(() => (show ? new Plan(lv.plan) : null), []);
  const keys = useRef(new Set<string>()), touch = useRef<Input>({}), fresh = useRef(new Set<keyof Input>()), S = useRef({ acc: 0, end: 0, name: 3.2, told: false, note: '', hud: '' }).current, [paused, setPaused] = useState(false), [, upd] = useState(0), [pad, setPad] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches), live = useRef(paused); live.current = paused;
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); if (k === 'escape' || k === 'p') { e.preventDefault(); setPaused((p) => !p); return; } const a = KEYS[k]; if (!a) return; if (live.current && (k === 'enter' || k === ' ')) return; e.preventDefault(); if (!e.repeat) { keys.current.add(k); fresh.current.add(a); } }, u = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase()), b = () => { keys.current.clear(); touch.current = {}; }, t = (e: PointerEvent) => { if (e.pointerType === 'touch') setPad(true); };
    addEventListener('keydown', d); addEventListener('keyup', u); addEventListener('blur', b); addEventListener('pointerdown', t); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', b); removeEventListener('pointerdown', t); };
  }, []);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  const read = (): Input => {
    if (plan) return plan.input(g); const i: Input = { ...touch.current }; for (const k of keys.current) if (KEYS[k]) i[KEYS[k]] = true; for (const k of fresh.current) i[k] = true; fresh.current.clear();
    const p = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q && q.connected) : null; if (p) { const b = (n: number) => !!p.buttons[n]?.pressed, a = (n: number) => p.axes[n] ?? 0; if (a(0) < -0.45 || b(14)) i.l = true; if (a(0) > 0.45 || b(15)) i.r = true; if (a(1) < -0.6 || b(12) || b(0)) i.u = true; if (a(1) > 0.6 || b(13)) i.d = true; if (b(1) || b(2) || b(5) || b(7)) i.a = true; } return i;
  };
  useLoop((dt) => {
    const c = cv.current, q = c?.getContext('2d'); if (!c || !q) return; const go = !paused && !S.told; if (go) { S.acc = Math.min(0.1, S.acc + dt * (show ? 1.25 : 1)); while (S.acc >= DT) { S.acc -= DT; if (sv.patient) g.oil = Math.max(g.oil, 3600); step(g, read()); if (g.done) break; } }
    for (const e of g.ev) { view.event(e, g); if (Math.abs(e.x - g.me.x) < 420) SND[e.k]?.(); } g.ev.length = 0; view.draw(q, c.width, c.height, g, paused ? 0 : dt);
    if (S.name > 0 && go) { S.name -= dt; if (S.name <= 0) upd((n) => n + 1); } if (g.done || (plan && (plan.stuck || plan.over) && g.me.act === 'idle')) { S.end += dt; if (S.end > (g.done === 'won' ? 0.1 : 0.7) && !S.told) { S.told = true; if (g.done === 'won' && !show) onWon(g); else if (show) onAgain(from.oil); else if (g.me.why === 'dark') onDark(); else upd((n) => n + 1); } }
    const me = g.me, note = lv.notes?.find(([x, r]) => r === me.row && Math.abs(x - col(me.x)) < 3 && alive(me))?.[2] ?? '', foe = g.foes.find((f) => f.seen && alive(f) && f.row === me.row && Math.abs(f.x - me.x) < 260), hud = [me.hp, me.max, Math.floor(g.oil), foe?.hp, foe?.max, note, me.act === 'dead'].join(); if (hud !== S.hud) { S.hud = hud; S.note = note; upd((n) => n + 1); }
  });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__ti = { g, view, S };
  const hold = (k: keyof Input) => ({ onPointerDown: (e: any) => { e.preventDefault(); try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* the finger is gone already */ } touch.current[k] = true; fresh.current.add(k); }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onLostPointerCapture: () => { touch.current[k] = false; }, onContextMenu: (e: any) => e.preventDefault() }), foe = g.foes.find((f) => f.seen && alive(f) && f.row === g.me.row && Math.abs(f.x - g.me.x) < 260), dead = g.done === 'dead' && S.told && !show;
  return <div class={'ti' + (pad ? ' pad' : '')}>
    <div class="ti-box" ref={box}><canvas ref={cv} />
      <div class="ti-hud"><Flames n={g.me.hp} max={g.me.max} />{!sv.patient && <span class={'ti-oil' + (g.oil < 300 ? ' low' : '')}>{time(g.oil)}</span>}<span class="ti-sp" />{foe && <Flames n={foe.hp} max={foe.max} foe />}<button aria-label="pause" onClick={() => setPaused(true)}>II</button></div>
      {S.name > 0 && !show && <div class="ti-name"><b>{lv.name}</b><span>{lv.hint}</span></div>}{show && <div class="ti-note">A way through, without the sentries</div>}{!show && S.note && S.name <= 0 && !dead && <div class="ti-note">{S.note}</div>}
      {dead && <div class="ti-pop"><h2>{g.me.why === 'dark' ? 'Darkness' : 'The fort keeps her'}</h2><p>{WHY[g.me.why] ?? ''}</p><div class="ti-row"><button class="hot" autoFocus onClick={() => onAgain(g.oil)}>Try again</button><button onClick={onShow}>Show me the way</button><button onClick={onQuit}>Leave</button></div></div>}
      {paused && !dead && <div class="ti-pop"><h2>{lv.name}</h2><div class="ti-row"><button class="hot" autoFocus onClick={() => setPaused(false)}>Go on</button><button onClick={() => onAgain(g.oil)}>Start this room again</button>{!show && <button onClick={onShow}>Show me the way</button>}<button class={sv.music ? 'on' : ''} onClick={() => set({ music: !sv.music })}>Music</button><button onClick={onQuit}>Leave</button></div><p>◀ ▶ run · ▲ jump, climb, parry · ▼ crouch, climb down<br />Shift or Space (●): with ◀ ▶ a careful step; alone take, drink, strike</p></div>}
    </div>
    <div class="ti-pad"><div><button aria-label="left" {...hold('l')}>◀</button><button aria-label="right" {...hold('r')}>▶</button></div><div><button aria-label="down" {...hold('d')}>▼</button><button aria-label="act" class="act" {...hold('a')}>●</button><button aria-label="up" {...hold('u')}>▲</button></div></div>
  </div>;
}

/** the title and the ending share a moving picture */
function Scene({ dawn }: { dawn?: boolean }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), S = useMemo(() => { const i = [2, 5, 8][Math.floor(Math.random() * 3)], g = newWorld(LEVELS[i], { empty: true, sword: true, quiet: false }); return { g, plan: new Plan(LEVELS[i].plan), v: new View(), t: 0, rib: { sash: new Ribbon(9, 3.4), hair: new Ribbon(8, 2.6) }, acc: 0 }; }, []);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  useLoop((dt) => {
    const el = cv.current, c = el?.getContext('2d'); if (!el || !c) return; const W = el.width, H = el.height; S.t += dt;
    if (!dawn) { S.acc = Math.min(0.1, S.acc + dt); while (S.acc >= DT) { S.acc -= DT; step(S.g, S.plan.input(S.g)); } for (const e of S.g.ev) S.v.event(e, S.g); S.g.ev.length = 0; if (S.g.done || S.plan.stuck) { S.g = newWorld(S.g.lv, { empty: true, sword: true }); S.plan = new Plan(S.g.lv.plan); S.v.level(S.g); } S.v.draw(c, W, H, S.g, dt); return; }
    const u = Math.min(1, S.t / 9), k = H / 100, g = c.createLinearGradient(0, 0, 0, H * 0.8); g.addColorStop(0, `rgb(${30 + u * 70},${40 + u * 100},${98 + u * 90})`); g.addColorStop(0.6, `rgb(${130 + u * 110},${84 + u * 90},${120 + u * 10})`); g.addColorStop(1, `rgb(${200 + u * 55},${120 + u * 90},${90 + u * 40})`); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = g; c.fillRect(0, 0, W, H); c.setTransform(k, 0, 0, k, 0, 0); const w = W / k, sx = w * 0.7, sy = 76 - u * 22, h = c.createRadialGradient(sx, sy, 1, sx, sy, 60); h.addColorStop(0, 'rgba(255,246,200,.95)'); h.addColorStop(0.2, 'rgba(255,214,130,.5)'); h.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = h; c.fillRect(0, 0, w, 100); c.beginPath(); c.arc(sx, sy, 7, 0, 7); c.fillStyle = '#fff6d0'; c.fill();
    c.globalAlpha = Math.max(0, 0.85 - u * 0.95); c.fillStyle = '#3b2b55'; for (const [x, a, b] of [[0.42, 10, 30], [0.47, 22, 20], [0.55, 10, 36], [0.61, 14, 24], [0.67, 8, 31]]) { const X = w * x; c.fillRect(X, 74 - b, a, b); c.beginPath(); c.arc(X + a / 2, 74 - b, a * 0.5, Math.PI, 0); c.fill(); c.fillRect(X + a / 2 - 0.3, 74 - b - a * 0.5 - 5, 0.6, 5); } c.globalAlpha = 1; for (const [y, a, q, f] of [[72, 5, `rgb(${90 + u * 40},${70 + u * 50},${100})`, 0.03], [78, 4, `rgb(${70 + u * 20},${62 + u * 44},${76})`, 0.05]] as [number, number, string, number][]) { c.fillStyle = q; c.beginPath(); c.moveTo(0, 100); for (let x = 0; x <= w + 4; x += 4) c.lineTo(x, y - Math.sin(x * f + y) * a - Math.sin(x * f * 2.3) * a * 0.4); c.lineTo(w, 100); c.fill(); } c.fillStyle = `rgb(${34 + u * 16},${32 + u * 26},${44})`; c.beginPath(); c.moveTo(0, 100); c.lineTo(0, 84); c.quadraticCurveTo(w * 0.24, 78, w * 0.5, 88); c.lineTo(w * 0.7, 100); c.fill();
    c.save(); c.translate(w * 0.22, 81.5); c.scale(0.62, 0.62); const a = { ...S.g.me, x: 0, y: 0, act: 'idle' as const, dir: 1 as const, t: S.t, hp: 3 }; c.save(); figure(c, a, { ...S.g, t: S.t }, LOOKS[0], S.rib, dt); for (const r of [S.rib.sash, S.rib.hair]) for (let i = 1; i < r.n; i++) r.q[i].x -= (0.12 + 0.05 * Math.sin(S.t * 3 + i)) * (r === S.rib.sash ? 1 : 0.5); c.restore(); c.restore();
  });
  return <div class="ti-scene" ref={box}><canvas ref={cv} /></div>;
}

type Scr = { s: 'title' } | { s: 'story' } | { s: 'play'; i: number; n: number; from: Arrival; show?: boolean } | { s: 'dark' } | { s: 'end'; oil: number };
function Tilism({ onEnd }: GameProps) {
  const [sv, setSv] = useState(load), [scr, go] = useState<Scr>({ s: 'title' }), tune = useMemo(() => new Tune(), []), set = (q: Partial<Save>) => setSv((o) => { const n = { ...o, ...q }; disk.set('tilism', n); return n; });
  useEffect(() => () => tune.stop(), []); useEffect(() => { tune.vol = 0.8; tune.play(sv.music && (scr.s === 'play' || scr.s === 'story') ? DRONE : null); }, [sv.music, scr.s]);
  const arrive = (i: number): Arrival => sv.arr[i] ?? { oil: 3600, max: 3 }, start = (i: number, from = arrive(i), show = false) => go({ s: 'play', i, n: Math.random(), from, show }), begin = () => { if (!sv.told) { set({ told: true }); go({ s: 'story' }); } else start(sv.at); };
  if (scr.s === 'play') return <Play key={scr.n} no={scr.i} sv={sv} from={scr.from} show={scr.show} set={set} onQuit={() => go({ s: 'title' })} onShow={() => start(scr.i, scr.from, true)} onAgain={(oil) => start(scr.i, { oil: sv.patient ? 3600 : oil, max: scr.from.max })} onDark={() => go({ s: 'dark' })}
    onWon={(w) => { const j = scr.i + 1, best = { ...sv.best, [scr.i]: Math.min(sv.best[scr.i] ?? 1e9, w.t) }, here: Arrival = { oil: w.oil, max: w.me.max }; if (j >= LEVELS.length) { set({ best, home: Math.max(sv.home, sv.patient ? 1 : Math.round(w.oil)) }); onEnd({ won: true, score: Math.round(w.oil), quiet: true }); go({ s: 'end', oil: w.oil }); return; } const old = sv.arr[j]; set({ best, at: j, arr: { ...sv.arr, [j]: old && old.oil > here.oil ? { oil: old.oil, max: Math.max(old.max, here.max) } : here } }); start(j, here); }} />;
  const reached = Math.max(sv.at, ...Object.keys(sv.arr).map(Number), 0);
  return <div class="ti"><Scene key={scr.s === 'end' ? 'e' : 't'} dawn={scr.s === 'end'} /><div class={'ti-menu ' + scr.s}>
    {scr.s === 'title' && <><h1>Tilism</h1><p>An enchanted fort. One lamp of oil. One way out, at the very top.</p><div class="ti-row"><button class="hot" autoFocus onClick={begin}>{reached ? `Go on: ${sv.at + 1}. ${LEVELS[sv.at].name}` : 'Enter'}</button></div>
      <div class="ti-rooms">{LEVELS.map((l, i) => <button key={i} disabled={i > reached} class={sv.best[i] !== undefined ? 'done' : ''} onClick={() => { set({ at: i }); start(i); }}><b>{i + 1}. {i > reached ? '…' : l.name}</b>{sv.best[i] !== undefined && <small>{time(sv.best[i])}</small>}</button>)}</div>
      <div class="ti-set"><span>Lamp</span><button class={'sm' + (!sv.patient ? ' on' : '')} onClick={() => set({ patient: false })}>burns for an hour</button><button class={'sm' + (sv.patient ? ' on' : '')} onClick={() => set({ patient: true })}>never goes out</button></div><div class="ti-set"><span>Sentries</span>{(['sleepy', 'awake', 'sharp'] as const).map((n, i) => <button key={n} class={'sm' + (sv.foes === i ? ' on' : '')} onClick={() => set({ foes: i as 0 | 1 | 2 })}>{n}</button>)}</div><div class="ti-set"><span>Music</span><button class={'sm' + (sv.music ? ' on' : '')} onClick={() => set({ music: !sv.music })}>{sv.music ? 'on' : 'off'}</button>{sv.home > 0 && <em>She made it home{sv.home > 1 ? `, with ${time(sv.home)} left in the lamp` : ''}.</em>}</div></>}
    {scr.s === 'story' && <><h2>The night of the fort</h2><p>Once in a hundred years a fort stands where yesterday there was only grass. Whoever sleeps nearby wakes up inside it.</p><p>Zoya walks the high rope in a travelling circus. This evening she lay down behind the wagons with nothing but the little oil lamp from her rope.</p><p>There is oil for one hour. When the lamp goes out, the fort leaves, with everyone in it. The way out is at the very top, and somebody up there has never let anyone through.</p><div class="ti-row"><button class="hot" autoFocus onClick={() => start(0, { oil: 3600, max: 3 })}>Wake up</button></div></>}
    {scr.s === 'dark' && <><h2>The lamp is out</h2><p>Somewhere a door closes that will not open again for a hundred years. Unless you try again.</p><div class="ti-row"><button class="hot" autoFocus onClick={() => start(0, { oil: 3600, max: 3 })}>From the beginning</button><button onClick={() => go({ s: 'title' })}>Choose a room</button></div></>}
    {scr.s === 'end' && <><h2>Morning</h2><p>Behind her the fort folds itself up like a letter and is gone. There is grass, and dew on it, and somewhere the smell of tea from the circus wagons.</p><p>{sv.patient ? 'She blows out the lamp.' : `She blows out the lamp. There was oil left for ${time(scr.oil)}.`} Nobody will believe her, so she decides to put it into the show.</p><div class="ti-row"><button class="hot" autoFocus onClick={() => go({ s: 'title' })}>The end</button></div></>}
  </div></div>;
}
void SKILL;

const game: ComponentGame = {
  kind: 'component', Component: Tilism,
  rules: `## Tilism

Find the way out of the fort, room by room, before the oil in your lamp has burned. Zoya has weight: she needs a step to stop, and a run-up for the long leap. Look before you leap, and use careful steps near edges and spikes.

| | Keys | Touch |
|---|---|---|
| Run | Left, Right (or A, D) | ◀ ▶ |
| Careful step | hold Shift or Space, with Left or Right | ● with ◀ ▶ |
| Jump forward | Up together with Left or Right | ▲ with ◀ ▶ |
| Long leap | Up while running | ▲ while running |
| Reach a ledge, pull up | Up | ▲ |
| Climb down an edge, let go | Down | ▼ |
| Crouch, slide | Down | ▼ |
| Take, drink | Shift or Space, standing still | ● |
| Fight: strike / parry | Shift or Space / Up | ● / ▲ |
| Go through an open door | Up | ▲ |

A game controller works, too.

**Good to know**

- She catches a ledge by herself when she falls past it. Hold Down if you do not want that.
- A fall of one storey is harmless, two cost a life, three are deadly. Climb down and let go to save a storey.
- A plate opens every gate that has the same jewel. Some gates close again after a while. A stone that falls on a plate keeps it down for good.
- Cracked floors fall soon after you step on them. You can also knock them down from below.
- Spikes hurt only those who run or fall into them.
- Some floors can only be seen in the light of the lamp.
- Red draughts heal, golden ones give a life more, oil makes the lamp last three minutes longer. Leave the green ones.
- In a fight, a parry at the right moment leaves the sentry open for your blow.

You can start again from every room you have reached, with the oil you had when you got there. **Show me the way** in the pause menu lets Zoya walk through a room by herself.`,
};
export default game;
