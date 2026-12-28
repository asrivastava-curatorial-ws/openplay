/** Surang — grab the gold, dig holes to trap the watchmen, and climb out before they get you.
 *  Screens, input, sound and the level maker; the rules are in engine.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop, onFit, sharp, LAG } from '../../kits/arcade';
import { blip, hush, run, Tune, type Song } from '../../kits/chip';
import { BOOKS } from './levels';
import { BOTH, H, W, fromText, left, newGame, step, tile, toText, type Game, type Input, type Level } from './engine';
import { Guide, asleep } from './guide';
import { solve } from './solve';
import { View, type Look, type Screen } from './view';

interface Prefs { modern: boolean; screen: Screen; lines: boolean; /** steps a second */ speed: number; pace: number; two: boolean; music: boolean; done: Record<string, number>; last: [string, number]; mine: { name: string; text: string }[] }
const BASE: Prefs = { modern: false, screen: 'colour', lines: true, speed: 46, pace: 1, two: false, music: false, done: {}, last: ['old', 0], mine: [] };
const SONG: Song = { bpm: 118, voices: [{ notes: 'a2 . a2 . e2 . g2 . a2 . a2 . c3 . b2 g2 f2 . f2 . c2 . e2 . g2 . g2 . d2 e2 g2 .', type: 'triangle', vol: 0.16 }, { notes: 'a4 - . c5 b4 . a4 . g4 - . e4 a4 - - . f4 - . a4 g4 . f4 . e4 - g4 . b4 - - .', type: 'square', vol: 0.028 }], drums: 'k.h.s.h.k.hks.hh' };
const SND: Record<string, () => void> = {
  step: () => blip(150 + Math.random() * 30, 0.02, { vol: 0.03 }), dig: () => { hush(0.16, 900, { vol: 0.3, slide: 0.4 }); blip(220, 0.12, { slide: 0.5, vol: 0.05 }); }, fill: () => hush(0.5, 300, { vol: 0.16 }),
  gold: () => run([784, 988, 1319], 0.055, { vol: 0.07 }), item: () => run([523, 784, 1047, 1319], 0.05, { vol: 0.06, type: 'triangle' }), trap: () => run([392, 311, 247], 0.07, { vol: 0.07 }), crush: () => { hush(0.3, 500, { vol: 0.35 }); run([180, 120], 0.09, { vol: 0.08 }); },
  land: () => blip(110, 0.05, { vol: 0.09, type: 'triangle' }), die: () => run([523, 494, 440, 392, 330, 262, 196, 131], 0.075, { vol: 0.09 }), exit: () => run([523, 659, 784, 1047, 784, 1047, 1319], 0.08, { vol: 0.08 }), won: () => run([523, 587, 659, 784, 880, 1047, 1175, 1319, 1568], 0.075, { vol: 0.08 }),
  fuse: () => hush(0.7, 5000, { vol: 0.06, type: 'highpass' }), boom: () => { hush(0.7, 700, { vol: 0.8, slide: 0.15 }); blip(80, 0.5, { type: 'sine', vol: 0.4, slide: 0.4 }); }, glued: () => blip(300, 0.25, { slide: 0.4, vol: 0.06, type: 'sawtooth' }), splat: () => hush(0.12, 600, { vol: 0.3 }), door: () => run([196, 262, 330], 0.08, { vol: 0.07 }), gate: () => run([330, 494, 740, 1109], 0.045, { vol: 0.05, type: 'sine' }),
};
const ALL: Record<string, keyof Input> = { a: 'left', d: 'right', w: 'up', s: 'down', q: 'digL', e: 'digR', arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', z: 'digL', x: 'digR', ',': 'digL', '.': 'digR', ' ': 'use', f: 'use', g: 'glue', c: 'glue', '/': 'use', m: 'glue' };
const LEFT = new Set(['a', 'd', 'w', 's', 'q', 'e', 'f', 'g']);   // with two players: the left half of the keyboard
const load = (): Prefs => { const q = { ...BASE, ...disk.get<Partial<Prefs>>('surang', {}) }; if (!['colour', 'green', 'amber', 'white'].includes(q.screen)) q.screen = 'colour'; if (!Array.isArray(q.mine)) q.mine = []; return q; };
const book = (id: string, p: Prefs): { id: string; name: string; text: string; levels: Level[] } => BOOKS.find((b) => b.id === id) ?? { id: 'mine', name: 'My levels', text: 'Built in the workshop.', levels: p.mine.map((m) => fromText(m.name, m.text)) };

function Mini({ l }: { l: Level }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = ref.current?.getContext('2d'); if (!g) return; g.fillStyle = '#000'; g.fillRect(0, 0, W * 4, H * 4); const col: Record<string, string> = { '#': '#c9532b', '?': '#c9532b', '@': '#8b93a8', '%': '#8b93a8', H: '#ece4d0', '-': '#7a6a4a', D: '#b07a34', O: '#c792ff' }; l.tiles.forEach((t, i) => { const c = col[t], x = (i % W) * 4, y = Math.floor(i / W) * 4; if (!c) return; g.fillStyle = c; if (t === 'H') { g.fillRect(x, y, 1, 4); g.fillRect(x + 3, y, 1, 4); g.fillRect(x, y + 1, 4, 1); } else if (t === '-') g.fillRect(x, y, 4, 1); else g.fillRect(x, y, 4, 3); }); g.fillStyle = '#ffd23f'; for (const i of l.items) if (i.k === 'gold') g.fillRect(i.x * 4 + 1, i.y * 4 + 1, 2, 3); }, [l]);
  return <canvas ref={ref} width={W * 4} height={H * 4} />;
}

interface PlayProps { level: Level; no: number; prefs: Prefs; show?: boolean; attract?: boolean; carry: { lives: number; score: number }; onDone(how: 'won' | 'dead', g: Game): void; onQuit(): void; onShow(): void; onRestart(): void }
function Play({ level, no, prefs, show, attract, carry, onDone, onQuit, onShow, onRestart }: PlayProps) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), view = useMemo(() => new View(), []);
  const g = useMemo(() => newGame(show ? asleep(level) : level, (Math.random() * 1e9) | 0, { ...carry, coop: prefs.two && !show, pace: prefs.pace }), [level]), guide = useMemo(() => (show ? new Guide(level) : null), [level]);
  const keys = useRef(new Set<string>()), taps = useRef(new Set<string>()), touch = useRef<Input>({}), st = useRef({ acc: 0, iris: 0, begun: !!show, end: 0, told: false, was: [] as number[][] }).current;
  const [paused, setPaused] = useState(false), [msg, setMsg] = useState(show || attract ? '' : 'Press any key to begin');
  const look: Look = { modern: prefs.modern, screen: prefs.screen, lines: prefs.lines };
  useEffect(() => {
    if (attract) return;
    const d = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); if (ALL[k] || k === ' ') e.preventDefault(); if (e.repeat) return; if (k === 'escape' || k === 'p') { setPaused((p) => !p); return; } keys.current.add(k); taps.current.add(k); if (!st.begun && ALL[k]) { st.begun = true; setMsg(''); } };
    const u = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase()), b = () => { keys.current.clear(); touch.current = {}; };
    addEventListener('keydown', d); addEventListener('keyup', u); addEventListener('blur', b); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', b); };
  }, []);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = sharp(el.clientWidth, el.clientHeight); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; return onFit(el, fit); }, []);
  const read = (): Input[] => {
    if (guide) return [guide.input(g)];
    const one: Input = { ...touch.current }, two: Input = {};
    for (const k of [...keys.current, ...taps.current]) { const a = ALL[k]; if (a) (g.coop && !LEFT.has(k) ? two : one)[a] = true; }
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    pads.slice(0, 2).forEach((p, n) => { const o = g.coop && n === (pads.length > 1 ? 1 : 0) ? two : one, b = (i: number) => !!p!.buttons[i]?.pressed, a = (i: number) => p!.axes[i] ?? 0; if (a(0) < -0.5 || b(14)) o.left = true; if (a(0) > 0.5 || b(15)) o.right = true; if (a(1) < -0.5 || b(12)) o.up = true; if (a(1) > 0.5 || b(13)) o.down = true; if (b(2) || b(4)) o.digL = true; if (b(1) || b(5)) o.digR = true; if (b(0)) o.use = true; if (b(3)) o.glue = true; if (!st.begun && Object.keys(o).length) { st.begun = true; setMsg(''); } });
    // a bomb or a pot of glue for each press, not for each frame
    for (const o of [one, two]) { const pressed = o === one ? taps.current : taps.current; if (o.use && ![...pressed].some((k) => ALL[k] === 'use') && !touch.current.use && !pads.length) o.use = false; if (o.glue && ![...pressed].some((k) => ALL[k] === 'glue') && !touch.current.glue && !pads.length) o.glue = false; }
    taps.current.clear(); touch.current.use = false; touch.current.glue = false; return [one, two];
  };
  useLoop((dt) => {
    const c = cv.current, q = c?.getContext('2d'); if (!c || !q) return;
    st.iris = Math.min(1, st.iris + dt * 1.5);
    if (!paused && st.begun && st.iris >= 1 && !g.done) {
      st.acc += dt * prefs.speed * (show && !attract ? 1.6 : 1);
      while (st.acc >= 1) { st.acc--; st.was = [...g.heroes, ...g.guards].map((a) => [a.x, a.y]); step(g, read()); if (g.done) break; }
    }
    for (const e of g.ev) { view.event(e); if (!attract) SND[e.k]?.(); if (e.k === 'exit' && !show) { setMsg(g.lv.tiles.includes('^') ? 'The way out is open: climb to the top!' : 'All the gold! Climb to the top!'); setTimeout(() => setMsg((m) => (m.includes('top') ? '' : m)), 2600); } } g.ev.length = 0;
    let iris = st.iris; if (g.done || (show && guide && !guide.ok)) { st.end += dt; iris = Math.max(0, 1 - Math.max(0, st.end - 0.5) * 1.7); if (st.end > 1.2 && !st.told) { st.told = true; onDone(g.done === 'won' ? 'won' : 'dead', g); } }
    // between two steps everybody is drawn on the way from one place to the next, so that nobody jerks
    const all = [...g.heroes, ...g.guards], at = all.map((a) => [a.x, a.y]), f = g.done ? 1 : Math.min(1, st.acc);
    all.forEach((a, i) => { const w = st.was[i]; if (w && Math.abs(a.x - w[0]) + Math.abs(a.y - w[1]) < 8) { a.x = w[0] + (a.x - w[0]) * f; a.y = w[1] + (a.y - w[1]) * f; } });
    view.draw(q, c.width, c.height, g, paused ? 0 : dt, look, { iris, name: level.name, lives: g.lives, no });
    all.forEach((a, i) => { [a.x, a.y] = at[i]; });
  }, [], LAG);
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__sg = { g, st };
  const hold = (k: keyof Input) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; if (!st.begun) { st.begun = true; setMsg(''); } }, onPointerUp: () => { touch.current[k] = false; }, onPointerCancel: () => { touch.current[k] = false; }, onContextMenu: (e: Event) => e.preventDefault() });
  const has = (k: string) => level.items.some((i) => i.k === k);
  return <div class="sg">
    <div class="sg-box" ref={box}><canvas ref={cv} />
      {msg && <div class="sg-msg">{msg}</div>}
      {!attract && <div class="sg-corner"><button aria-label="pause" onClick={() => setPaused(true)}>II</button></div>}
      {paused && <div class="sg-panel"><h2>{level.name}</h2><div class="sg-row"><button class="hot" onClick={() => setPaused(false)}>Go on</button><button onClick={onRestart}>Start again</button>{!show && !level.tiles.includes('%') && <button onClick={onShow}>Show me the way</button>}<button onClick={onQuit}>Leave</button></div>
        <p>Arrows or WASD to run and climb · Z and X, Q and E, or , and . to dig left and right{has('bomb') ? ' · Space sets a bomb' : ''}{has('glue') ? ' · G drops glue' : ''}. On a ladder of light, climb out at the top once all the gold is yours.{prefs.two ? ' Two players: WASD with Q, E, F and G on the left, arrows with , . / and M on the right.' : ''}</p></div>}
    </div>
    {!attract && !show && <div class="sg-pad"><div class="sg-dirs"><span /><button aria-label="up" {...hold('up')}>▲</button><span /><button aria-label="left" {...hold('left')}>◀</button><button aria-label="down" {...hold('down')}>▼</button><button aria-label="right" {...hold('right')}>▶</button></div>
      <div class="sg-acts">{has('bomb') && <button {...hold('use')}>Bomb</button>}{has('glue') && <button {...hold('glue')}>Glue</button>}<button class="dig" aria-label="dig left" {...hold('digL')}>◣</button><button class="dig" aria-label="dig right" {...hold('digR')}>◢</button></div></div>}
  </div>;
}

// ------------------------------------------------------------------ the workshop
const TOOLS: [string, string][] = [['.', 'Empty'], ['#', 'Brick'], ['@', 'Stone'], ['H', 'Ladder'], ['-', 'Rope'], ['$', 'Gold'], ['P', 'Hero'], ['E', 'Watchman'], ['^', 'Way out'], ['?', 'False brick'], ['O', 'Gateway'], ['D', 'Door'], ['k', 'Key'], ['%', 'Cracked'], ['b', 'Bomb'], ['g', 'Glue'], ['c', 'Cloak']];
const BLANK = Array.from({ length: H }, (_, y) => (y === H - 1 ? '#'.repeat(W) : y === H - 2 ? '.P' + '.'.repeat(W - 2) : '.'.repeat(W))).join('\n');
function Maker({ prefs, set, start, onPlay, onQuit }: { prefs: Prefs; set(p: Partial<Prefs>): void; start: number; onPlay(l: Level, i: number): void; onQuit(): void }) {
  const [at, setAt] = useState(start), cur = prefs.mine[at] ?? { name: 'My level', text: BLANK }, [text, setText] = useState(cur.text), [name, setName] = useState(cur.name), [tool, setTool] = useState('#'), [note, setNote] = useState(''), [io, setIo] = useState<string | null>(null);
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), view = useMemo(() => new View(), []), now = useRef(text), down = useRef(false), undo = useRef<string[]>([]); now.current = text;
  const lv = useMemo(() => fromText(name, text), [text, name]), g = useMemo(() => newGame(lv, 1), [lv]);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = sharp(el.clientWidth, el.clientHeight); c.width = Math.max(1, el.clientWidth * q); c.height = Math.max(1, el.clientHeight * q); }; return onFit(el, fit); }, []);
  useLoop((dt) => { const c = cv.current, q = c?.getContext('2d'); if (c && q) view.draw(q, c.width, c.height, g, dt, { modern: prefs.modern, screen: 'colour', lines: false }, { name, lives: 0, no: at + 1, edit: true }); });
  const save = (t = text, n = name) => { const mine = prefs.mine.slice(); mine[Math.min(at, mine.length)] = { name: n.trim() || 'My level', text: t }; set({ mine }); if (at > mine.length - 1) setAt(mine.length - 1); };
  const put = (e: PointerEvent) => {
    const c = cv.current!, r = c.getBoundingClientRect(), [bx, by, k] = view.box, x = Math.floor((((e.clientX - r.left) / r.width) * c.width - bx) / k), y = Math.floor((((e.clientY - r.top) / r.height) * c.height - by) / k); if (x < 0 || y < 0 || x >= W || y >= H) return;
    let t = now.current.split('\n').map((q) => [...q]); const was = t[y][x], put = BOTH[was + tool] ?? tool; if (was === put || BOTH[(was === '&' || was === 'e' ? '-' : 'H') + tool] === was) return; if (tool === 'P') t = t.map((q) => q.map((z) => (z === 'P' ? '.' : z))); t[y][x] = put; const s = t.map((q) => q.join('')).join('\n'); now.current = s; setText(s); setNote('');
  };
  const check = () => { const p = solve(lv); setNote(p.ok ? 'This level can be finished.' : `Not yet: ${p.why}${p.missing?.length ? ' (column ' + p.missing.slice(0, 3).map((c) => `${(c % W) + 1}, row ${Math.floor(c / W) + 1}`).join('; column ') + ')' : ''}.`); return p.ok; };
  return <div class="sg"><div class="sg-tools"><button class="sm" onClick={() => { save(); onQuit(); }}>← Back</button><input class="input" style={{ width: '150px' }} value={name} maxLength={24} onInput={(e: any) => setName(e.currentTarget.value)} />
    <button onClick={() => { const l = undo.current.pop(); if (l) setText(l); }}>Undo</button><button onClick={check}>Check</button><button class="hot" onClick={() => { save(); onPlay(lv, at); }}>Play</button><button onClick={() => { save(); setIo(io === null ? toText(lv) : null); }}>Text</button><button onClick={() => { save(); set({ mine: [...prefs.mine, { name: 'My level', text: BLANK }] }); setAt(prefs.mine.length); setText(BLANK); setName('My level'); }}>New</button></div>
    <div class="sg-box" ref={box} onPointerDown={(e: any) => { down.current = true; undo.current.push(text); e.currentTarget.setPointerCapture?.(e.pointerId); put(e); }} onPointerMove={(e: any) => down.current && put(e)} onPointerUp={() => { down.current = false; }}><canvas ref={cv} />{note && <div class="sg-msg">{note}</div>}</div>
    {io !== null ? <div class="sg-tools"><textarea value={io} onInput={(e: any) => setIo(e.currentTarget.value)} /><button onClick={() => { const s = toText(fromText(name, io)); undo.current.push(text); setText(s); setIo(null); }}>Use this text</button><button onClick={() => navigator.clipboard?.writeText(io).then(() => setNote('Copied.')).catch(() => {})}>Copy</button></div>
      : <div class="sg-tools">{TOOLS.map(([k, n]) => <button key={k} class={tool === k ? 'on' : ''} onClick={() => setTool(k)}>{n}</button>)}</div>}
  </div>;
}

// ------------------------------------------------------------------ everything together
type Scr = { s: 'title' } | { s: 'pick'; b: string } | { s: 'play'; b: string; i: number; n: number; show?: boolean } | { s: 'won'; b: string; i: number; g: Game } | { s: 'over'; b: string; i: number; g: Game } | { s: 'make'; i: number };
function Surang({ onEnd }: GameProps) {
  const [p, setP] = useState(load), [scr, go] = useState<Scr>({ s: 'title' }), carry = useRef({ lives: 5, score: 0 }), tune = useMemo(() => new Tune(), []);
  const set = (q: Partial<Prefs>) => setP((o) => { const n = { ...o, ...q }; disk.set('surang', n); return n; });
  useEffect(() => () => tune.stop(), []); useEffect(() => { tune.vol = 0.5; tune.play(p.music && scr.s === 'play' && !scr.show ? SONG : null); }, [p.music, scr.s]);
  const start = (b: string, i: number, fresh = true) => { if (fresh) carry.current = { lives: 5, score: 0 }; set({ last: [b, i] }); go({ s: 'play', b, i, n: Math.random() }); };
  const demo = useMemo(() => BOOKS[0].levels[Math.floor(Math.random() * 12)], []);
  const opt = <T extends string | number | boolean>(label: string, v: T, of: [T, string][], f: (v: T) => void) => <div class="sg-row sg-opt"><span>{label}</span>{of.map(([a, t]) => <button key={String(a)} class={'sm' + (a === v ? ' on' : '')} onClick={() => f(a)}>{t}</button>)}</div>;
  if (scr.s === 'play') {
    const B = book(scr.b, p), l = B.levels[scr.i]; if (!l) { go({ s: 'title' }); return null; }
    return <Play key={scr.n} level={l} no={scr.i + 1} prefs={p} show={scr.show} carry={carry.current} onQuit={() => go(scr.b === 'mine' ? { s: 'make', i: scr.i } : { s: 'pick', b: scr.b })} onRestart={() => go({ ...scr, show: false, n: Math.random() })} onShow={() => go({ ...scr, show: true, n: Math.random() })}
      onDone={(how, g) => {
        if (scr.show) { go({ ...scr, show: false, n: Math.random() }); return; }
        if (how === 'won') { carry.current = { lives: g.lives + (g.score >= 10000 && carry.current.score < 10000 ? 1 : 0) + 1, score: g.score }; set({ done: { ...p.done, [scr.b + scr.i]: Math.max(p.done[scr.b + scr.i] ?? 0, g.score) } }); if (scr.b !== 'mine') onEnd({ won: true, score: g.score, quiet: true }); go({ s: 'won', b: scr.b, i: scr.i, g }); return; }
        if (g.lives > 0) { carry.current = { lives: g.lives, score: Math.max(0, g.score - (g.lv.items.length - g.items.length) * 100) }; go({ ...scr, n: Math.random() }); return; }
        if (scr.b !== 'mine') onEnd({ won: false, score: g.score, quiet: true }); go({ s: 'over', b: scr.b, i: scr.i, g });
      }} />;
  }
  if (scr.s === 'make') return <Maker prefs={p} set={set} start={scr.i} onQuit={() => go({ s: 'title' })} onPlay={(_, i) => setTimeout(() => start('mine', i), 0)} />;
  const B = scr.s === 'title' ? null : book(scr.b, p);
  return <div class="sg">
    {scr.s === 'title' && <Play level={demo} no={1} prefs={{ ...p, two: false }} show attract carry={{ lives: 5, score: 0 }} onDone={() => go({ s: 'title' })} onQuit={() => {}} onShow={() => {}} onRestart={() => {}} />}
    <div class="sg-panel" style={scr.s === 'title' ? { background: '#000c' } : { background: '#000' }}>
      {scr.s === 'title' && <><h1>SURANG</h1><p>Take all the gold, dig holes to trap the watchmen, and climb out at the top.</p>
        {(p.done[p.last[0] + p.last[1]] !== undefined || p.last[1] > 0) && p.last[0] !== 'mine' && <button class="hot" onClick={() => start(p.last[0], Math.min(p.last[1] + (p.done[p.last[0] + p.last[1]] !== undefined ? 1 : 0), book(p.last[0], p).levels.length - 1))}>Go on where you left off</button>}
        <div class="sg-books">{BOOKS.map((b) => <button key={b.id} onClick={() => go({ s: 'pick', b: b.id })}><i>{b.levels.filter((_, i) => p.done[b.id + i] !== undefined).length}/{b.levels.length}</i><b>{b.name}</b><small>{b.text}</small></button>)}<button onClick={() => go({ s: 'make', i: Math.max(0, p.mine.length - 1) })}><i>{p.mine.length || ''}</i><b>Workshop</b><small>Build your own levels, check that they can be finished, and share them as text.</small></button></div>
        {opt('Look', p.modern, [[false, '1983'], [true, 'Modern']], (modern) => set({ modern }))}
        {!p.modern && opt('Screen', p.screen, [['colour', 'Colour'], ['green', 'Green'], ['amber', 'Amber'], ['white', 'White']], (screen) => set({ screen }))}
        {!p.modern && opt('Lines', p.lines, [[true, 'On'], [false, 'Off']], (lines) => set({ lines }))}
        {opt('Speed', p.speed, [[36, 'Calm'], [46, 'Classic'], [58, 'Fast']], (speed) => set({ speed }))}
        {opt('Watchmen', p.pace, [[0.7, 'Sleepy'], [1, 'Normal'], [1.25, 'Quick']], (pace) => set({ pace }))}
        {opt('Players', p.two, [[false, 'One'], [true, 'Two together']], (two) => set({ two }))}
        {opt('Music', p.music, [[true, 'On'], [false, 'Off']], (music) => set({ music }))}</>}
      {scr.s === 'pick' && <><h2>{B!.name}</h2><p>Every level is open. Start anywhere.</p><div class="sg-grid">{B!.levels.map((l, i) => <button key={i} class={p.done[B!.id + i] !== undefined ? 'done' : ''} onClick={() => start(B!.id, i)}><Mini l={l} />{i + 1}. {l.name}</button>)}</div><button onClick={() => go({ s: 'title' })}>← Back</button></>}
      {scr.s === 'won' && <><h2>{scr.i + 1 < B!.levels.length ? 'Out with the gold!' : scr.b === 'mine' ? 'Your level is beaten!' : `${B!.name} is empty!`}</h2><p>{B!.levels[scr.i].name} · {scr.g.score} points · {Math.floor(scr.g.t / p.speed)} seconds</p><div class="sg-row">{scr.i + 1 < B!.levels.length && <button class="hot" autoFocus onClick={() => start(scr.b, scr.i + 1, false)}>Next: {B!.levels[scr.i + 1].name}</button>}<button onClick={() => start(scr.b, scr.i)}>Play again</button><button onClick={() => go(scr.b === 'mine' ? { s: 'make', i: scr.i } : { s: 'pick', b: scr.b })}>{scr.b === 'mine' ? 'Workshop' : 'Levels'}</button></div></>}
      {scr.s === 'over' && <><h2>The watchmen have you</h2><p>{scr.g.score} points. The level is still there: try again with five new lives.</p><div class="sg-row"><button class="hot" autoFocus onClick={() => start(scr.b, scr.i)}>Try again</button><button onClick={() => go(scr.b === 'mine' ? { s: 'make', i: scr.i } : { s: 'pick', b: scr.b })}>Back</button></div></>}
    </div>
  </div>;
}
void tile; void left;

const game: ComponentGame = {
  kind: 'component', Component: Surang,
  rules: `## Surang
Run and climb through forty tunnels, take all the gold and get out at the top. The watchmen are after you, and you have nothing but a spade.

## How it works
* You cannot jump. Ladders go up and down, and ropes take you across hand over hand. Press down to let go of a rope.
* **Dig** a hole in the brick floor to your left or right. You fall through holes; watchmen fall into them and get stuck.
* You can walk over the head of a trapped watchman. He climbs out after a while, but if the hole closes first he is gone and starts again at the top.
* Holes fill up again after about nine seconds. Do not be inside.
* Some bricks are false: you fall right through. Stone cannot be dug.
* When the last gold is yours, a ladder of light appears. Climb it to the very top.
* A watchman may pick up gold. Trap him and he drops it.

## Two books
**The Old Mine** has thirty levels with the spade alone. **The New Mine** adds gateways (press up), keys and doors, bombs (Space) that break cracked stone, glue (G) that holds a watchman, and a cloak that hides you.

## Controls
* Arrows or WASD: run and climb
* Z or Q: dig left. X or E: dig right
* Space: bomb. G: glue. P: pause
* Two players: WASD with Q, E, F, G against the arrows with , . / M
* Gamepad and touch buttons work too

Stuck? **Pause → Show me the way** plays the level with the watchmen asleep. In the **Workshop** you can build levels, check that they can be finished and share them as text.`,
};
export default game;
