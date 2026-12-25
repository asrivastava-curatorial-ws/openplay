/** Kalpurza — build a machine from odds and ends, press Start and watch. Screens, dragging and sound; the
 *  physics are in engine.ts, the puzzles in levels.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run, Tune, type Song } from '../../kits/chip';
import { ALL_GOALS, COLOURS, H, KINDS, PARTS, STEP, W, build, def, fits, fromText, settle, size, step, toText, type Goal, type Kind, type Level, type Machine, type Part } from './engine';
import { LEVELS } from './levels';
import { View, type Ghost } from './view';

interface Mine { text: string }
interface Save { done: Record<number, number>; last: number; mine: Mine[]; music: boolean }
const load = (): Save => { const q = { done: {}, last: 0, mine: [], music: false, ...disk.get<Partial<Save>>('kalpurza', {}) }; if (!Array.isArray(q.mine)) q.mine = []; q.mine = q.mine.filter((m) => m && fromText(m.text)); return q; };
const SONG: Song = { bpm: 132, voices: [{ notes: 'c3 . e3 g3 . e3 f3 . a3 c4 . a3 g3 . b3 d4 . b3 c3 . e3 g3 e3 d3', type: 'triangle', vol: 0.13 }, { notes: 'e5 - g5 e5 c5 . f5 - a5 g5 f5 . d5 - f5 d5 b4 . c5 - - . . .', type: 'square', vol: 0.03 }], drums: 'k.hs.hk.hs.hk.hs.hk.hs.h' };
const CHAPTERS = [['The verandah', 'One new thing at a time.'], ['The workshop', 'Two or three things together.'], ['The rooftop', 'Long chains, late at night.']];
const GOAL: Record<Goal['k'], string> = { in: 'In the basket', ring: 'Bells rung', lamp: 'Lamps on', pop: 'Balloons popped', boom: 'Bombs gone off', break: 'Pots broken' };
const TRACE: Partial<Record<Kind, string>> = { ball: '#ff5d5d', gend: '#ffb03b', loha: '#dfe8f2', hang: '#dfe8f2', balloon: '#ff8dbb', rocket: '#d9a6ff', hen: '#fff3e0', crate: '#e0ad6b' };
const SND: Record<string, () => void> = {
  knock: () => { hush(0.05, 900, { vol: 0.16 }); blip(170 + Math.random() * 50, 0.05, { type: 'triangle', vol: 0.12, slide: 0.7 }); }, clang: () => { blip(620, 0.12, { type: 'triangle', vol: 0.09 }); blip(1490, 0.08, { type: 'sine', vol: 0.05 }); hush(0.04, 1800, { vol: 0.1 }); }, boing: () => blip(210, 0.14, { type: 'sine', slide: 1.7, vol: 0.14 }),
  spring: () => { blip(180, 0.2, { type: 'sine', slide: 2.6, vol: 0.2 }); blip(360, 0.2, { type: 'triangle', slide: 2.6, vol: 0.06, at: 0.02 }); }, ring: () => { for (const [f, v, d] of [[1318, 0.16, 1.4], [2637, 0.07, 0.9], [3520, 0.035, 0.5], [1976, 0.04, 0.8]]) blip(f, d, { type: 'sine', vol: v }); }, click: () => { hush(0.03, 2500, { vol: 0.25 }); run([660, 990], 0.05, { vol: 0.07 }); },
  fizz: () => hush(0.9, 5200, { vol: 0.09, type: 'highpass' }), whoosh: () => hush(1.1, 1100, { vol: 0.24, slide: 2.6 }), boom: () => { hush(0.8, 700, { vol: 0.8, slide: 0.15 }); blip(78, 0.55, { type: 'sine', vol: 0.45, slide: 0.4 }); }, pop: () => { hush(0.07, 2600, { vol: 0.5 }); blip(900, 0.05, { slide: 0.3, vol: 0.1 }); },
  smash: () => { hush(0.28, 2300, { vol: 0.35, slide: 0.5 }); run([1400, 1100, 1650, 900], 0.035, { vol: 0.05, type: 'triangle' }); }, spark: () => hush(0.18, 6000, { vol: 0.2, type: 'highpass' }), snap: () => { hush(0.05, 1500, { vol: 0.3 }); blip(120, 0.1, { vol: 0.1, slide: 0.6 }); }, cluck: () => [0, 0.12, 0.24, 0.42].forEach((at, i) => blip(i === 3 ? 880 : 620, i === 3 ? 0.2 : 0.06, { type: 'sawtooth', slide: i === 3 ? 0.7 : 1.3, vol: 0.06, at })),
  won: () => run([523, 659, 784, 1047, 784, 1047, 1319], 0.09, { vol: 0.09 }), take: () => blip(520, 0.04, { type: 'triangle', vol: 0.08 }), set: () => { blip(260, 0.05, { type: 'triangle', vol: 0.12 }); hush(0.03, 900, { vol: 0.1 }); }, no: () => blip(140, 0.14, { type: 'sawtooth', vol: 0.05 }),
};
const near = (a: Part, b: Part) => a.k === b.k && Math.hypot(a.x - b.x, a.y - b.y) < 0.35 && (a.a - b.a) % 360 === 0;
const area = (p: Part): [number, number, number] => (p.k === 'taraju' ? [4.6, 3.6, 0.25] : p.k === 'curve' ? [2, 2, 0] : [...size(p), 0]);

function Icon({ p, w = 64, h = 46 }: { p: Part; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { new View().icon(ref.current!, p); }, [p.k, p.c, p.a]); return <canvas ref={ref} width={w * 2} height={h * 2} style={{ width: w + 'px', height: h + 'px' }} />;
}
/** a small picture of a level; painted a little later so that the list opens at once */
function Thumb({ l, theme, wait }: { l: Level; theme: number; wait: number }) {
  const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { const t = setTimeout(() => { const cv = ref.current, c = cv?.getContext('2d'); if (!cv || !c) return; const v = new View(); v.fit(cv.width, cv.height); v.draw(c, cv.width, cv.height, 0, { parts: l.parts, M: null, theme, sel: null, ghosts: [], fixed: 0 }); }, 30 + wait * 25); return () => clearTimeout(t); }, [l]); return <canvas ref={ref} width={312} height={185} />;
}

interface BenchProps { level: Level; title: string; theme: number; maker?: boolean; next?: () => void; onSolved?(used: number): void; onSave?(l: Level): void; onTry?(l: Level): void; onQuit(): void; music: boolean; setMusic(v: boolean): void }
interface Drag { p: Part; tray: boolean; ox: number; oy: number; home: Part | null; ok: boolean; seen: boolean; sx: number; sy: number; touch: boolean }
function Bench({ level, title, theme, maker, next, onSolved, onSave, onTry, onQuit, music, setMusic }: BenchProps) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), fly = useRef<HTMLDivElement>(null), view = useMemo(() => new View(), []), [, tick] = useState(0), draw = () => tick((n) => n + 1);
  const S = useRef({ parts: (maker ? level.parts.concat(level.plan) : []).map((p) => ({ ...p })) as Part[], given: new Set<Part>(), sel: null as Part | null, drag: null as Drag | null, arm: null as Kind | null, M: null as Machine | null, acc: 0, n: 0, speed: 1, hint: 0, quiet: 0, shown: false, told: false, won: 0, zoom: 1, px: W / 2, py: H / 2, pan: null as null | { x: number; y: number; px: number; py: number; moved: boolean }, tip: '', tipT: 0, got: '', io: null as string | null, undo: [] as string[], show: 0, last: {} as Record<string, number> }).current;
  useMemo(() => { if (maker) S.parts.slice(level.parts.length).forEach((p) => S.given.add(p)); }, []);
  const fixed = maker ? [] : level.parts, all = () => [...fixed, ...S.parts], left = (k: Kind) => (maker ? 99 : (level.tray[k] ?? 0) - S.parts.filter((p) => p.k === k).length), tip = (t: string, sec = 4) => { S.tip = t; S.tipT = sec; draw(); };
  const dpr = () => Math.min(2, devicePixelRatio || 1), at = (e: { clientX: number; clientY: number }): [number, number] => { const r = cv.current!.getBoundingClientRect(); return view.world((e.clientX - r.left) * (cv.current!.width / r.width), (e.clientY - r.top) * (cv.current!.height / r.height)); };
  const keep = () => { S.undo.push(JSON.stringify(S.parts.map((p) => [p, S.given.has(p)]))); if (S.undo.length > 60) S.undo.shift(); }, undo = () => { const u = S.undo.pop(); if (!u) return; S.given.clear(); S.parts = (JSON.parse(u) as [Part, boolean][]).map(([p, g]) => { if (g) S.given.add(p); return p; }); S.sel = null; draw(); };
  const spawn = (k: Kind): Part => { const plan = level.plan.filter((p) => p.k === k), i = S.parts.filter((p) => p.k === k).length; return { k, x: 0, y: 0, a: 0, c: maker ? (k === 'button' || k === 'lamp' ? 1 : 0) : plan[i]?.c ?? plan[0]?.c ?? 0, ...(k === 'wall' ? { w: 3, h: 0.3 } : {}) }; };
  const stop = () => { S.M = null; S.won = 0; S.quiet = 0; view.bits.length = 0; view.flash = 0; draw(); };
  const start = () => { if (S.M) { stop(); return; } S.sel = null; S.arm = null; S.drag = null; S.tip = ''; view.trail = []; S.acc = 0; S.n = 0; S.quiet = 0; S.told = false; S.won = 0; S.got = ''; S.zoom = 1; S.last = {}; S.M = build(all().map((p) => ({ ...p })), maker ? ALL_GOALS : level.goals, fixed.length); draw(); };
  const drop = (p: Part) => { S.parts = S.parts.filter((q) => q !== p); S.given.delete(p); if (S.sel === p) S.sel = null; SND.take(); draw(); };
  const change = (q: Partial<Part>) => { const p = S.sel; if (!p || S.M) return; const n = { ...p, ...q }; if (!fits(n, all().filter((o) => o !== p))) { SND.no(); tip('No room for that here.', 2); return; } keep(); S.parts = S.parts.map((o) => (o === p ? n : o)); if (S.given.delete(p)) S.given.add(n); S.sel = n; SND.set(); draw(); };
  const turn = (d: number) => { const p = S.sel; if (!p) return; const t = p.k === 'wall' ? 90 : def(p.k).turn; if (t) change({ a: (p.a + d * t + 360) % 360 }); };
  const colour = () => { const p = S.sel; if (!p) return; const need = p.k === 'button' || p.k === 'lamp'; change({ c: need ? (p.c % 3) + 1 : (p.c + 1) % 4 }); };
  /** puts a part down at a place, or as near to it as there is room */
  const place = (p: Part, x: number, y: number): Part | null => { const rest = all().filter((q) => q !== p); for (const [dx, dy] of [[0, 0], [0, 0.2], [0.2, 0], [-0.2, 0], [0, -0.2], [0.4, 0], [-0.4, 0], [0, 0.4]]) { const q = settle({ ...p, x: x + dx, y: y + dy }, rest); if (fits(q, rest)) return q; } return null; };
  const showMe = () => { stop(); S.parts = []; S.sel = null; S.shown = true; S.show = 0.01; S.hint = 0; draw(); };
  // ---- dragging
  const move = (e: PointerEvent) => {
    const d = S.drag, el = cv.current; if (!d || !el) return; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.seen = true; const r = el.getBoundingClientRect(), lift = d.touch && d.tray ? 46 : 0, [x, y] = at({ clientX: e.clientX, clientY: e.clientY - lift }), inside = e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY - lift > r.top - 8 && e.clientY - lift < r.bottom + 8;
    if (fly.current) { fly.current.style.transform = `translate(${e.clientX}px,${e.clientY - lift}px)`; fly.current.style.opacity = inside || !d.seen ? '0' : '1'; } const rest = all().filter((q) => q !== d.home), q = settle({ ...d.p, x: x - d.ox, y: y - d.oy }, rest); d.p = q; d.ok = inside && fits(q, rest); if (d.home && !inside) d.ok = false;
  };
  const up = (e: PointerEvent) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); const d = S.drag; S.drag = null; if (!d) return; const r = cv.current!.getBoundingClientRect(), out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    if (d.tray) { if (!d.seen) { S.arm = S.arm === d.p.k ? null : d.p.k; if (S.arm) tip(`${def(d.p.k).name}: ${def(d.p.k).text} Now tap the place for it.`, 6); draw(); return; } const q = out && !d.ok ? null : d.ok ? d.p : place(d.p, d.p.x, d.p.y); if (q) { keep(); S.parts.push(q); S.sel = q; if (!maker) tip(`${def(q.k).name}: ${def(q.k).text}`); SND.set(); } else if (!out) { SND.no(); tip('No room there.', 2); } draw(); return; }
    if (!d.seen) { S.sel = d.home; tip(`${def(d.p.k).name}: ${def(d.p.k).text}`); draw(); return; } const home = d.home!; if (out) { keep(); drop(home); return; } const q = d.ok ? d.p : place(d.p, d.p.x, d.p.y); if (q) { keep(); S.parts = S.parts.map((o) => (o === home ? q : o)); if (S.given.delete(home)) S.given.add(q); S.sel = q; SND.set(); } else SND.no(); draw();
  };
  const cancel = () => { S.drag = null; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); draw(); };
  const grab = (e: PointerEvent, p: Part, tray: boolean, ox = 0, oy = 0) => { S.drag = { p: { ...p }, tray, ox, oy, home: tray ? null : p, ok: !tray, seen: false, sx: e.clientX, sy: e.clientY, touch: e.pointerType === 'touch' }; addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); SND.take(); draw(); };
  const hit = (list: Part[], x: number, y: number, m: number) => { for (let i = list.length - 1; i >= 0; i--) { const p = list[i], [w, h, dy] = area(p), a = (p.a * Math.PI) / 180, k = ['belt', 'hen', 'taraju'].includes(p.k) ? 0 : a, dx = x - p.x, ey = y - p.y - dy, u = dx * Math.cos(k) + ey * Math.sin(k), v = -dx * Math.sin(k) + ey * Math.cos(k); if (Math.abs(u) < w / 2 + m && Math.abs(v) < h / 2 + m) return p; } return null; };
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.kz-pop,.kz-tool')) return; if (S.M) return; const [x, y] = at(e), m = e.pointerType === 'touch' ? 0.4 : 0.12;
    if (S.arm) { const k = S.arm; if (left(k) > 0) { const q = place({ ...spawn(k), x, y }, x, y); if (q) { keep(); S.parts.push(q); S.sel = q; SND.set(); if (left(k) <= 0 || !maker) S.arm = null; } else { SND.no(); tip('No room there.', 2); } } else S.arm = null; draw(); return; }
    const p = hit(S.parts, x, y, m); if (p) { S.sel = p; grab(e, p, false, x - p.x, y - p.y); return; } S.sel = null; const f = hit(fixed.filter((q) => q.k !== 'wall'), x, y, 0.1); if (f) tip(`${def(f.k).name}: ${def(f.k).text} This one stays where it is.`);
    S.pan = { x: e.clientX, y: e.clientY, px: S.px, py: S.py, moved: false }; draw();
  };
  const slide = (e: PointerEvent) => { const p = S.pan; if (!p || S.zoom <= 1) return; const k = cv.current!.width / cv.current!.getBoundingClientRect().width / view.S, half = cv.current!.width / view.S / 2, hv = cv.current!.height / view.S / 2; S.px = Math.max(half, Math.min(W - half, p.px - (e.clientX - p.x) * k)); S.py = Math.max(Math.min(hv, H / 2) - 0.8, Math.min(Math.max(H - hv, H / 2), p.py + (e.clientY - p.y) * k)); };
  useEffect(() => () => cancel(), []);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { c.width = Math.max(1, Math.round(el.clientWidth * dpr())); c.height = Math.max(1, Math.round(el.clientHeight * dpr())); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; const q = e.key.toLowerCase(), p = S.sel, d: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] };
      if (q === ' ' || (q === 'enter' && !(e.target as HTMLElement)?.closest?.('button'))) { e.preventDefault(); start(); } else if (q === 'escape') { if (S.M) stop(); else if (S.arm || S.sel) { S.arm = null; S.sel = null; draw(); } else return; e.preventDefault(); } else if ((e.ctrlKey || e.metaKey) && q === 'z') { e.preventDefault(); if (!S.M) undo(); } else if (p && !S.M) { if (d[q]) { e.preventDefault(); const s = e.shiftKey ? 1 : 0.1; change({ x: +(p.x + d[q][0] * s).toFixed(3), y: +(p.y + d[q][1] * s).toFixed(3) }); } else if (q === 'r' || q === '.' || q === ',') turn(q === ',' || e.shiftKey ? 1 : -1); else if (q === 'c' && def(p.k).power) colour(); else if (q === 'delete' || q === 'backspace') { e.preventDefault(); keep(); drop(p); } } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  useLoop((dt) => {
    const el = cv.current, c = el?.getContext('2d'); if (!el || !c) return; view.fit(el.width, el.height, S.zoom, S.px, S.py);
    if (S.show > 0) { S.show += dt; const n = Math.floor((S.show - 0.25) / 0.4); while (S.parts.length < Math.min(n, level.plan.length)) { S.parts.push({ ...level.plan[S.parts.length] }); SND.set(); draw(); } if (n > level.plan.length + 0) { S.show = 0; start(); S.shown = true; } }
    if (S.tipT > 0 && (S.tipT -= dt) <= 0) { S.tip = ''; draw(); }
    const M = S.M; if (M) {
      S.acc = Math.min(0.2, S.acc + Math.min(dt, 0.1) * S.speed); let fast = 0; while (S.acc >= STEP) { S.acc -= STEP; step(M); if (++S.n % 4 === 0) for (const T of M.things) if (T.body && !T.gone && TRACE[T.p.k] && T.body.isAwake() && view.trail.length < 5000) { const v = T.body.getLinearVelocity(); if (v.x * v.x + v.y * v.y > 0.05) { const q = T.body.getPosition(); view.trail.push([q.x, q.y, TRACE[T.p.k]!]); } } }
      for (const e of M.ev) { view.event(e); const n = performance.now(); if (n - (S.last[e.k] ?? 0) > (e.k === 'ring' ? 200 : 60)) { S.last[e.k] = n; SND[e.k]?.(); } } M.ev.length = 0;
      for (const T of M.things) for (const b of T.body && !T.gone ? [T.body, ...T.extra] : []) if (b.getType() === 'dynamic') { const v = b.getLinearVelocity(); fast = Math.max(fast, Math.abs(v.x) + Math.abs(v.y), T.lit > 0 || (T.p.k === 'hang' && T.joint && T.hit > 0) ? 9 : 0); } S.quiet = fast < 0.12 ? S.quiet + dt * S.speed : 0;
      if (S.quiet > 1.6 && !S.told && !M.won) { S.told = true; tip(maker ? 'Everything has stopped.' : 'Everything has stopped. Press Stop, move something and try again.', 8); }
      if (M.won && !maker) { if (!S.won) { if (!S.shown) onSolved?.(S.parts.length); SND.won(); } const was = S.won; S.won += dt; if (was <= 1.1 && S.won > 1.1) { S.told = true; S.tip = ''; draw(); } }
      const g = M.got.join(); if (g !== S.got) { S.got = g; draw(); }
    }
    const gh: Ghost[] = []; if (!M) { if (S.hint) { const miss = level.plan.filter((p) => !S.parts.some((q) => near(p, q))); for (const p of miss.slice(0, S.hint)) gh.push({ p, k: 'hint' }); } if (S.drag && S.drag.seen) gh.push({ p: S.drag.p, k: S.drag.ok ? 'move' : 'bad' }); }
    const hide = S.drag?.seen ? S.drag.home : null; view.draw(c, el.width, el.height, dt, { parts: hide ? all().filter((p) => p !== hide) : all(), M, theme, sel: hide ? null : S.sel, ghosts: gh.filter((g) => g.k !== 'bad' || (g.p.x > 0 && g.p.x < W && g.p.y > -0.5 && g.p.y < H)), fixed: fixed.length });
    if (maker && !M) for (const p of S.given) { const [w, h, dy] = area(p); c.fillStyle = '#ffd166'; c.font = `700 ${Math.round(view.S * 0.5)}px sans-serif`; c.textAlign = 'center'; c.fillText('★', view.X(p.x + w / 2), view.Y(p.y + dy + h / 2)); }
  });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__kz = { S, view, start, draw, level, px: (x: number, y: number) => { const r = cv.current!.getBoundingClientRect(), k = r.width / cv.current!.width; return [r.left + view.X(x) * k, r.top + view.Y(y) * k]; } };
  // ---- the picture around the board
  const M = S.M, sel = S.sel, rect = sel && !M && !S.drag?.seen && cv.current ? (() => { const k = cv.current!.clientWidth / cv.current!.width, [w, h, dy] = area(sel), a = (sel.a * Math.PI) / 180, hh = Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h, top = view.Y(sel.y + dy + hh / 2) * k, low = view.Y(sel.y + dy - hh / 2) * k; return { x: view.X(sel.x) * k, top, low }; })() : null, kinds = maker ? [...KINDS, 'wall' as Kind] : (Object.keys(level.tray) as Kind[]);
  const made = (): Level => ({ ...level, name: level.name, goals: M ? ALL_GOALS.map((g, i) => ({ k: g.k, n: M.got[i] })).filter((g) => g.n > 0) : level.goals, parts: S.parts.filter((p) => !S.given.has(p)), plan: S.parts.filter((p) => S.given.has(p) && p.k !== 'wall') });
  const save = (l: Level) => onSave?.(l), solved = !maker && !!M?.won && S.won > 1.1, spare = kinds.reduce((n, k) => n + Math.max(0, left(k)), 0);
  return <div class={'kz kz-t' + theme}>
    <div class="kz-name"><button class="sm" aria-label="back" onClick={() => { if (maker) save(made()); onQuit(); }}>☰</button>{maker ? <input value={level.name} maxLength={28} aria-label="name" onInput={(e: any) => { level.name = e.currentTarget.value; }} /> : <b>{title}</b>}</div>
    <div class="kz-goals">{maker ? <p>{M ? '' : 'Drag anything onto the board. Start it, and what it manages becomes the goal of your puzzle.'}{M && ALL_GOALS.map((g, i) => M.got[i] > 0 && <span key={g.k} class="ok">{GOAL[g.k]}: {M.got[i]}</span>)}</p> : <><p>{level.hint}</p>{level.goals.map((g, i) => { const n = Math.min(g.n, M?.got[i] ?? 0); return <span key={g.k} class={n >= g.n ? 'ok' : ''}>{GOAL[g.k]} <b>{n}/{g.n}</b></span>; })}</>}</div>
    <div class={'kz-tray' + (M ? ' off' : '')}>{kinds.map((k) => { const n = left(k); return <button key={k} class={(S.arm === k ? 'on ' : '') + (n <= 0 ? 'none' : '')} title={def(k).text} disabled={!!M} onPointerDown={(e: any) => { if (S.M || n <= 0 || (e.button ?? 0) > 0) return; S.sel = null; grab(e, spawn(k), true); }} onKeyDown={(e: any) => { if (e.key === 'Enter' && n > 0 && !S.M) { e.preventDefault(); e.stopPropagation(); const q = place(spawn(k), W / 2, H / 2); if (q) { keep(); S.parts.push(q); S.sel = q; draw(); } } }}><Icon p={k === 'wall' ? { k, x: 0, y: 0, a: 0, c: 0, w: 1.6, h: 0.3 } : { ...spawn(k) }} /><small>{k === 'wall' ? 'Shelf' : def(k).name}</small>{!maker && <i>{n}</i>}</button>; })}</div>
    <div class="kz-ctl"><button class={'go ' + (M ? 'stop' : 'hot')} onClick={start}>{M ? '■ Stop' : '▶ Start'}</button><button class={S.speed > 1 ? 'on' : ''} onClick={() => { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 0.4 : 1; draw(); }}>{S.speed === 0.4 ? 'Slow' : `×${S.speed}`}</button>
      {!maker && <><button disabled={!!M} onClick={() => { S.hint++; const m = level.plan.filter((p) => !S.parts.some((q) => near(p, q))).length; tip(m ? 'One place where a part could go.' : 'All parts are where they work. Press Start.', 5); }}>Hint</button><button onClick={showMe}>Show me</button></>}
      {maker && <><button disabled={!!M || !S.undo.length} onClick={undo}>Undo</button><button onClick={() => { const l = made(); save(l); S.io = toText(l); draw(); }}>Share</button><button disabled={!S.given.size} title="Mark parts with the star first" onClick={() => { const l = made(); if (!l.goals.length) { tip('Start the machine first: what it manages becomes the goal.', 5); return; } save(l); onTry?.(l); }}>Play it</button></>}
      <button class="kz-zoom" onClick={() => { S.zoom = S.zoom > 1 ? 1 : 1.9; if (S.sel) { S.px = S.sel.x; S.py = S.sel.y; } draw(); }}>{S.zoom > 1 ? 'Whole' : 'Closer'}</button><button class={music ? 'on' : ''} aria-label="music" onClick={() => setMusic(!music)}>♪</button></div>
    <div class="kz-box" ref={box} onPointerDown={(e: any) => down(e)} onPointerMove={(e: any) => slide(e)} onPointerUp={() => { S.pan = null; }} onPointerCancel={() => { S.pan = null; }}><canvas ref={cv} />
      {S.tip && <div class="kz-tip">{S.tip}</div>}
      {rect && sel && <div class="kz-tool" style={{ left: `clamp(112px, ${rect.x}px, calc(100% - 112px))`, top: rect.top > 62 ? rect.top - 56 + 'px' : rect.low + 12 + 'px' }}>{(def(sel.k).turn > 0 || sel.k === 'wall') && <><button aria-label="turn left" onClick={() => turn(1)}>↺</button>{def(sel.k).turn < 90 && <button aria-label="turn right" onClick={() => turn(-1)}>↻</button>}</>}{def(sel.k).power && <button aria-label="colour" onClick={colour}><i style={{ background: COLOURS[sel.c] || '#fff6d8' }} /></button>}
        {sel.k === 'wall' && <><button aria-label="shorter" onClick={() => change({ w: Math.max(0.5, (sel.w ?? 3) - 0.5) })}>−</button><button aria-label="longer" onClick={() => change({ w: Math.min(20, (sel.w ?? 3) + 0.5) })}>+</button><button aria-label="thickness" onClick={() => change({ h: (sel.h ?? 0.3) >= 2 ? 0.3 : (sel.h ?? 0.3) < 0.5 ? 1 : 2 })}>▤</button></>}{maker && sel.k !== 'wall' && <button class={S.given.has(sel) ? 'on' : ''} title="The player has to place this one" aria-label="for the player" onClick={() => { keep(); if (!S.given.delete(sel)) { S.given.add(sel); tip('Marked: whoever plays your puzzle has to find the place for this part.', 5); } draw(); }}>★</button>}<button aria-label="take away" onClick={() => { keep(); drop(sel); }}>✕</button></div>}
      {solved && <div class="kz-pop"><h2>{S.shown ? 'That is one way' : 'It works!'}</h2><p>{S.shown ? 'Now build it yourself, or find another way.' : `${M!.t.toFixed(1)} seconds${spare > 0 ? `, and ${spare === 1 ? 'one part' : spare + ' parts'} left over` : ''}.`}</p><div class="kz-row">{S.shown ? <button class="hot" onClick={() => { stop(); S.parts = []; S.shown = false; draw(); }}>My turn</button> : next && <button class="hot" onClick={next}>Next puzzle</button>}<button onClick={stop}>Back to the board</button><button onClick={onQuit}>All puzzles</button></div></div>}
      {S.io !== null && <div class="kz-pop"><h2>Share this machine</h2><p>Copy this line and send it. The other player adds it under “Free building”.</p><textarea readOnly value={S.io} onFocus={(e: any) => e.currentTarget.select()} /><div class="kz-row"><button class="hot" onClick={() => { navigator.clipboard?.writeText(S.io ?? '').then(() => { S.io = null; tip('Copied.', 2); }, () => tip('Select the text and copy it.', 4)); }}>Copy</button><button onClick={() => { S.io = null; draw(); }}>Close</button></div></div>}
    </div>
    <div class="kz-fly" ref={fly} style={{ display: S.drag?.tray ? 'block' : 'none' }}>{S.drag?.tray && <Icon p={{ ...S.drag.p, x: 0, y: 0 }} w={76} h={56} />}</div>
  </div>;
}

type Scr = { s: 'list' } | { s: 'play'; i: number; n: number } | { s: 'make'; i: number; n: number } | { s: 'try'; i: number; n: number };
const FIRST = 'Kalpurza: My machine |  | plank 5 9 345; ball 4 11 | ';
function Kalpurza({ onEnd }: GameProps) {
  const [sv, setSv] = useState(load), [scr, go] = useState<Scr>({ s: 'list' }), [io, setIo] = useState<string | null>(null), [bad, setBad] = useState(''), [gone, setGone] = useState(-1), tune = useMemo(() => new Tune(), []);
  const set = (q: Partial<Save>) => setSv((o) => { const n = { ...o, ...q }; disk.set('kalpurza', n); return n; });
  useEffect(() => () => tune.stop(), []); useEffect(() => { tune.vol = 0.5; tune.play(sv.music && scr.s !== 'list' ? SONG : null); }, [sv.music, scr.s]);
  const play = (i: number) => { set({ last: i }); go({ s: 'play', i, n: Math.random() }); }, common = { music: sv.music, setMusic: (music: boolean) => set({ music }), onQuit: () => go({ s: 'list' }) }, mine = useMemo(() => sv.mine.map((m) => fromText(m.text)!), [sv.mine]);
  if (scr.s === 'play') { const l = LEVELS[scr.i]; return <Bench key={scr.n} {...common} level={l} title={`${scr.i + 1}. ${l.name}`} theme={Math.floor(scr.i / 10)} next={scr.i + 1 < LEVELS.length ? () => play(scr.i + 1) : undefined} onSolved={(used) => { const first = sv.done[scr.i] === undefined; set({ done: { ...sv.done, [scr.i]: Math.min(sv.done[scr.i] ?? 99, used) } }); if (first) onEnd({ won: true, score: Object.keys(sv.done).length + 1, quiet: true }); }} />; }
  if (scr.s === 'make' || scr.s === 'try') { const l = fromText(sv.mine[scr.i]?.text ?? FIRST)!; if (scr.s === 'try') return <Bench key={scr.n} {...common} level={l} title={l.name} theme={1} onQuit={() => go({ s: 'make', i: scr.i, n: Math.random() })} />; return <Bench key={scr.n} {...common} maker level={l} title={l.name} theme={1} onSave={(q) => { const m = sv.mine.slice(); m[Math.min(scr.i, m.length)] = { text: toText({ ...q, name: q.name.trim() || 'My machine' }) }; set({ mine: m }); }} onTry={() => go({ s: 'try', i: scr.i, n: Math.random() })} />; }
  const n = Object.keys(sv.done).length, nextUp = LEVELS.findIndex((_, i) => sv.done[i] === undefined);
  return <div class="kz-list">
    <header><h1>Kalpurza</h1><p>Odds and ends, and a job to do. Put the missing parts in place, press Start, and watch one thing lead to another.</p><div class="kz-row"><button class="hot" onClick={() => play(nextUp < 0 ? sv.last : nextUp)}>{n ? 'Go on' : 'Start'}: {LEVELS[nextUp < 0 ? sv.last : nextUp].name}</button><button onClick={() => { go({ s: 'make', i: sv.mine.length, n: Math.random() }); }}>Free building</button></div><small>{n} of {LEVELS.length} solved</small></header>
    {CHAPTERS.map(([name, text], ch) => <section key={name}><h2>{name} <small>{text}</small></h2><div class="kz-grid">{LEVELS.slice(ch * 10, ch * 10 + 10).map((l, j) => { const i = ch * 10 + j; return <button key={i} class={sv.done[i] !== undefined ? 'done' : ''} onClick={() => play(i)}><Thumb l={l} theme={ch} wait={i} /><span>{i + 1}. {l.name}</span></button>; })}</div></section>)}
    <section><h2>Free building <small>Every part there is, and as many as you like. Make machines, or puzzles for others.</small></h2><div class="kz-grid">{mine.map((l, i) => <div key={i + l.name} class="kz-mine"><button onClick={() => go({ s: 'make', i, n: Math.random() })}><Thumb l={{ ...l, parts: [...l.parts, ...l.plan] }} theme={1} wait={30 + i} /><span>{l.name}</span></button><div class="kz-row">{l.plan.length > 0 && l.goals.length > 0 && <button class="sm" onClick={() => go({ s: 'try', i, n: Math.random() })}>Play</button>}<button class={'sm' + (gone === i ? ' hot' : '')} onClick={() => { if (gone !== i) { setGone(i); return; } setGone(-1); set({ mine: sv.mine.filter((_, k) => k !== i) }); }}>{gone === i ? 'Really delete?' : 'Delete'}</button></div></div>)}</div>
      <div class="kz-row"><button onClick={() => go({ s: 'make', i: sv.mine.length, n: Math.random() })}>New machine</button><button onClick={() => { setIo(io === null ? '' : null); setBad(''); }}>Add from text</button></div>{io !== null && <div class="kz-io"><textarea placeholder="Kalpurza: …" value={io} onInput={(e: any) => setIo(e.currentTarget.value)} /><button class="hot" onClick={() => { const l = fromText(io); if (!l) { setBad('This is not a Kalpurza machine. The line starts with “Kalpurza:”.'); return; } set({ mine: [...sv.mine, { text: toText(l) }] }); setIo(null); setBad(''); }}>Add</button><small>{bad}</small></div>}</section>
  </div>;
}

const game: ComponentGame = {
  kind: 'component', Component: Kalpurza,
  rules: `## Kalpurza

Every puzzle is a machine with something missing. Drag the parts from the tray onto the board, press **Start**, and watch. If it does not work, press **Stop**, change something and try again: the dots show where everything went last time.

**Building**
- Drag a part from the tray, or tap it and then tap its place. Parts set themselves down on floors and shelves.
- Tap a part of yours to turn it, change its colour or take it away. Parts that were there from the start stay where they are.
- **Hint** shows one place where a part could go. **Show me** builds one solution. Yours may be quite different.

**Good to know**
- A switch turns on everything of its own colour: belts, fans and lamps.
- Flames burn ropes and light fuses. A flint gives a flame for a moment when it is hit.
- The charpai throws up whatever lands on it. A heavy ball on one side of a seesaw or balance throws up what is on the other side.
- A bomb goes off when its fuse is lit or when it is hit hard. One bang can set off the next.
- Fans blow light things furthest. A rubber ball rides on the wind of a fan that points up.
- Magnets pull iron. Hens run from bells and bangs, straight ahead.

**Keys**

| Key | What it does |
|---|---|
| Space | Start and stop |
| Arrow keys | Move the chosen part a little (with Shift: a lot) |
| R, or , and . | Turn it |
| C | Change its colour |
| Delete | Take it away |
| Ctrl + Z | Undo |

**Free building** has every part, as many as you like. What your machine manages becomes the goal of your puzzle; mark the parts that others must find with the star, and share the puzzle as a line of text.`,
};
export default game;
