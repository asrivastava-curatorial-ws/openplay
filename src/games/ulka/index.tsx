/** Ulka — break the rocks before they break you: as in 1979, or with everything thirty years later. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk, settings } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run, Tune, type Song } from '../../kits/chip';
import { newGame, pilot, step, type Game, type Input } from './engine';
import { View, type Look } from './view';

interface Prefs { modern: boolean; ink: string; co: boolean; music: boolean; best: Record<string, { n: string; s: number }[]> }
const BASE: Prefs = { modern: true, ink: '#ffffff', co: false, music: true, best: {} };
const SONG: Song = { bpm: 126, voices: [{ notes: 'a1 . a2 a1 . a1 a2 . f1 . f2 f1 . f1 f2 . d1 . d2 d1 . d1 d2 . e1 . e2 e1 . e1 g1 g#1', type: 'sawtooth', vol: 0.07, len: 0.7 }, { notes: 'a3 c4 e4 a4 . e4 c4 . f3 a3 c4 f4 . c4 a3 . d3 f3 a3 d4 . a3 f3 . e3 g#3 b3 e4 . b3 g#3 .', type: 'triangle', vol: 0.05 }], drums: 'k.h.s.hhk.h.s.hh' };
const SND: Record<string, (n?: number, c?: string) => void> = {
  fire: () => blip(880, 0.09, { type: 'square', vol: 0.035, slide: 0.35 }), crack: (n = 0, c) => { hush(0.18 + n * 0.16, 1500 - n * 480, { vol: 0.3 + n * 0.12, slide: 0.25 }); if (c === 'ice') run([1800, 2400, 2100], 0.03, { type: 'sine', vol: 0.05 }); }, clang: () => blip(1250, 0.12, { type: 'triangle', vol: 0.1, slide: 0.8 }), die: () => { hush(0.9, 900, { vol: 0.7, slide: 0.12 }); blip(300, 0.8, { type: 'sawtooth', vol: 0.12, slide: 0.12 }); },
  warp: () => blip(200, 0.25, { type: 'sine', vol: 0.12, slide: 5 }), kite: (n) => run(n ? [1200, 900, 1200, 900, 1200, 900] : [600, 450, 600, 450, 600, 450], 0.08, { vol: 0.045 }), spit: () => blip(420, 0.12, { type: 'sawtooth', vol: 0.05, slide: 0.5 }), power: () => run([523, 784, 1047, 1568], 0.05, { type: 'triangle', vol: 0.12 }), life: () => run([784, 988, 1175, 1568, 1175, 1568], 0.07, { vol: 0.07 }), shield: () => blip(700, 0.4, { type: 'sine', vol: 0.16, slide: 0.4 }), burst: () => { hush(0.6, 500, { vol: 0.6, slide: 0.2 }); }, boom: () => { hush(1.2, 700, { vol: 0.9, slide: 0.08 }); blip(90, 0.9, { type: 'sine', vol: 0.4, slide: 0.4 }); }, wave: () => run([262, 330, 392, 523], 0.08, { type: 'triangle', vol: 0.1 }), boss: () => run([110, 104, 98, 92, 87], 0.22, { type: 'sawtooth', vol: 0.12 }),
};
const load = (): Prefs => { const q = { ...BASE, ...disk.get<Partial<Prefs>>('ulka', {}) }; if (!q.best || typeof q.best !== 'object') q.best = {}; return q; };
const KEYS: Record<string, [number, keyof Input]> = { a: [0, 'left'], d: [0, 'right'], w: [0, 'thrust'], s: [0, 'hyper'], ' ': [0, 'fire'], f: [0, 'fire'], arrowleft: [1, 'left'], arrowright: [1, 'right'], arrowup: [1, 'thrust'], arrowdown: [1, 'hyper'], enter: [1, 'fire'], control: [1, 'fire'], '/': [1, 'fire'], x: [0, 'fire'], shift: [0, 'hyper'] };

function Ulka({ onEnd }: GameProps) {
  const [p, setP] = useState(load), [scr, setScr] = useState<'title' | 'play' | 'over'>('title'), [paused, setPaused] = useState(false), [last, setLast] = useState<{ g: Game; rank: number } | null>(null);
  const set = (q: Partial<Prefs>) => setP((o) => { const n = { ...o, ...q }; disk.set('ulka', n); return n; });
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), view = useMemo(() => new View(), []), g = useRef<Game>(newGame(7, { modern: p.modern })), keys = useRef(new Set<string>()), /** pressed since the last step, so that no short tap is lost */ taps = useRef(new Set<string>()), touch = useRef<Input>({}), knob = useRef<HTMLElement>(null), tune = useMemo(() => new Tune(), []), S = useRef({ acc: 0, beat: 0, lo: false }).current;
  useEffect(() => () => tune.stop(), []); useEffect(() => { tune.vol = 0.45; tune.play(p.music && p.modern && scr === 'play' && !paused ? SONG : null); }, [p.music, p.modern, scr, paused]);
  const start = () => { g.current = newGame((Math.random() * 1e9) | 0, { modern: p.modern, co: p.co }); touch.current = {}; taps.current.clear(); setPaused(false); setScr('play'); };
  const live = useRef({ scr, paused }); live.current = { scr, paused };
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; const k = e.key.toLowerCase(); if (live.current.scr !== 'play') return; if (KEYS[k]) e.preventDefault(); if ((k === 'p' || k === 'escape') && !e.repeat) setPaused((q) => !q); keys.current.add(k); if (!e.repeat) taps.current.add(k); };
    const u = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase()), b = () => { keys.current.clear(); touch.current = {}; }; addEventListener('keydown', d); addEventListener('keyup', u); addEventListener('blur', b); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', b); };
  }, []);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  const read = (): Input[] => {
    const o: Input[] = [{ ...touch.current }, {}]; for (const k of [...keys.current, ...taps.current]) { const a = KEYS[k]; if (a) (o[p.co ? a[0] : 0] as any)[a[1]] = true; } for (const k of ['fire', 'hyper'] as const) if (taps.current.has('@' + k)) o[0][k] = true; taps.current.clear();
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter((q) => q && q.connected) : []; pads.slice(0, 2).forEach((q, n) => { const i = o[p.co ? (pads.length > 1 ? n : 1) : 0], x = q!.axes[0] ?? 0, y = q!.axes[1] ?? 0, b = (k: number) => !!q!.buttons[k]?.pressed; if (Math.hypot(x, y) > 0.35) i.to = Math.atan2(y, x); if (b(14)) i.left = true; if (b(15)) i.right = true; if (b(7) || b(12) || b(1)) i.thrust = true; if (b(0) || b(5)) i.fire = true; if (b(2) || b(3)) i.hyper = true; }); return o;
  };
  const look: Look = { modern: p.modern, ink: p.ink };
  useLoop((dt) => {
    const c = cv.current, q = c?.getContext('2d'); if (!c || !q) return; const G = g.current, play = scr === 'play';
    if (!paused) { S.acc = Math.min(0.1, S.acc + dt); while (S.acc >= 1 / 60) { S.acc -= 1 / 60; step(G, play ? read() : [pilot(G, 0), pilot(G, 1)]); } }
    for (const e of G.ev) { view.event(e, look); if (play) SND[e.k]?.(e.n, e.c); } G.ev.length = 0;
    // the old game had two notes, faster and faster
    if (play && !paused && (!p.modern || !p.music) && !G.over && G.rocks.length) { S.beat -= dt; if (S.beat <= 0) { S.beat = 0.28 + Math.min(0.75, G.rocks.reduce((n, r) => n + r.s + 1, 0) * 0.035); S.lo = !S.lo; blip(S.lo ? 55 : 62, 0.11, { type: 'triangle', vol: 0.32 }); } }
    view.draw(q, c.width, c.height, G, paused ? 0 : dt, look, play);
    if (G.done && !play) g.current = newGame((Math.random() * 1e9) | 0, { modern: p.modern });
    if (G.done && play) { const s = Math.max(...G.ships.map((x) => x.score)), k = `${p.modern ? 'new' : 'old'}${p.co ? 2 : 1}`, total = p.co ? G.ships.reduce((n, x) => n + x.score, 0) : s, me = { n: settings.get().name.trim().slice(0, 10) || 'You', s: total }, list = [...(p.best[k] ?? []), me].sort((a, b) => b.s - a.s).slice(0, 5), rank = list.indexOf(me); set({ best: { ...p.best, [k]: list } }); onEnd({ score: total, won: rank === 0 && total > 0, quiet: true }); setLast({ g: G, rank }); setScr('over'); g.current = newGame((Math.random() * 1e9) | 0, { modern: p.modern }); }
  });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__uk = g;
  const stick = (e: PointerEvent, on: boolean) => { const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y), m = r.width / 2; if (!on || d < 10) { delete touch.current.to; touch.current.thrust = false; } else { touch.current.to = Math.atan2(y, x); touch.current.thrust = d > m * 0.62; } if (knob.current) knob.current.style.transform = on ? `translate(${(x / Math.max(1, d / Math.min(d, m))).toFixed(0)}px, ${(y / Math.max(1, d / Math.min(d, m))).toFixed(0)}px)` : ''; };
  const hold = (k: 'fire' | 'hyper') => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; taps.current.add('@' + k); }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const best = p.best[`${p.modern ? 'new' : 'old'}${p.co ? 2 : 1}`] ?? [];
  const opt = <T extends string | boolean>(l: string, v: T, of: [T, string][], f: (v: T) => void) => <div class="uk-row"><span>{l}</span>{of.map(([a, t]) => <button key={String(a)} class={'sm' + (a === v ? ' on' : '')} onClick={() => f(a)}>{t}</button>)}</div>;
  return <div class="uk" ref={box}><canvas ref={cv} />
    {scr === 'play' && <><div class="uk-pad"><div class="uk-stick" onPointerDown={(e: any) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); stick(e, true); }} onPointerMove={(e: any) => (e.buttons || e.pointerType === 'touch') && stick(e, true)} onPointerUp={(e: any) => stick(e, false)} onPointerCancel={(e: any) => stick(e, false)}><i ref={knob as any} /></div><button class="fire" aria-label="fire" {...hold('fire')}>FIRE</button><button class="warp" aria-label="jump away" {...hold('hyper')}>JUMP</button></div><button class="uk-ii" aria-label="pause" onClick={() => setPaused(true)}>II</button></>}
    {scr === 'title' && <div class="uk-menu"><h1>ULKA</h1><p>Turn, push and drift. Break the big rocks into small ones and the small ones into dust.</p><button class="hot" onClick={start}>Play</button>
      {opt('Style', p.modern, [[false, '1979'], [true, 'Modern']], (modern) => { set({ modern }); g.current = newGame(5, { modern }); })}{!p.modern && opt('Screen', p.ink, [['#ffffff', 'White'], ['#6dff8f', 'Green'], ['#ffb84a', 'Amber'], ['#8fe9ff', 'Blue']], (ink) => set({ ink }))}{opt('Pilots', p.co, [[false, 'One'], [true, 'Two together']], (co) => set({ co }))}{p.modern && opt('Music', p.music, [[true, 'On'], [false, 'Off']], (music) => set({ music }))}
      {best.length > 0 && <div class="uk-best">{best.map((b, i) => <span key={i}>{i + 1}. {b.n} <b>{b.s}</b></span>)}</div>}</div>}
    {scr === 'play' && paused && <div class="uk-menu"><h2>Paused</h2><p>{p.co ? 'Left pilot: A D turn, W push, F or Space fire, S jump. Right pilot: arrows, Enter or / fires.' : 'Arrows or A D W: turn and push · Space fires · S or down jumps to another place.'}</p><div class="uk-row"><button class="hot" onClick={() => setPaused(false)}>Go on</button><button onClick={() => setScr('title')}>Leave</button></div></div>}
    {scr === 'over' && last && <div class="uk-menu"><h2>{last.rank === 0 ? 'A new record!' : last.rank > 0 ? `Number ${last.rank + 1} on the list` : 'Dust to dust'}</h2><p>{last.g.ships.map((s, i) => `${last.g.co ? `Pilot ${i + 1}: ` : ''}${s.score} points, ${s.fired ? Math.round((s.hit / s.fired) * 100) : 0}% of shots hit`).join(' · ')}<br />You got to wave {last.g.wave}.</p><div class="uk-best">{best.map((b, i) => <span key={i}>{i + 1}. {b.n} <b>{b.s}</b></span>)}</div><div class="uk-row"><button class="hot" autoFocus onClick={start}>Again</button><button onClick={() => setScr('title')}>Title</button></div></div>}
  </div>;
}

const game: ComponentGame = {
  kind: 'component', Component: Ulka,
  rules: `## Ulka
A small ship in a field of rocks. What leaves the screen on one side comes back on the other: rocks, shots and you.

## Flying
* Turn left and right, and push. There is no brake: turn round and push the other way.
* Big rocks break into middling ones, those into small ones, and small ones into dust.
* **Jump** takes you somewhere else at once. Usually somewhere better.
* Kites fly past and shoot. The small ones aim well and are worth 1000 points.

## Two styles
**1979:** thin lines, stone rocks, four shots at a time, press for every shot.

**Modern:** hold to fire. **Ice** breaks in three and is quick, **metal** needs more hits, **embers** blow up and take their neighbours along. Rocks and kites drop help: Triple, Rapid, Ray, Shield, Slow, Blast and a spare ship. Every fifth wave brings **Rahu** behind his armour.

## Points
Big rock 20, middling 50, small 100 (more for ice, embers and metal) · big kite 200, small kite 1000 · Rahu 5000. A new ship at 10,000 and then every 15,000 points.

## Controls
* Arrows or A, D, W: turn and push. Space: fire. S or down: jump. P: pause
* Two pilots: A D W S with F or Space against the arrows with Enter or /
* Touch: push the stick where you want to go. Gamepads work too.`,
};
export default game;
