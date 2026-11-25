import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { roundRect, swipe, text, useKeys, useLoop } from '../../kits/arcade';
import { load, step, type Dir, type St } from './engine';
import { LEVELS } from './levels';

const T = 36, TICK = 0.14;

function tile(g: CanvasRenderingContext2D, ch: string, x: number, y: number, open: boolean, t: number) {
  const X = x * T, Y = y * T;
  if (ch === '#') { g.fillStyle = '#8a6a3f'; g.fillRect(X, Y, T, T); g.fillStyle = '#a3814f'; g.fillRect(X + 1, Y + 1, T / 2 - 2, T / 2 - 2); g.fillRect(X + T / 2 + 1, Y + 1, T / 2 - 2, T / 2 - 2); g.fillRect(X + T / 4 + 1, Y + T / 2 + 1, T / 2 - 2, T / 2 - 2); g.fillRect(X - T / 4 + 1, Y + T / 2 + 1, T / 2 - 2, T / 2 - 2); g.fillRect(X + (3 * T) / 4 + 1, Y + T / 2 + 1, T / 4 - 2, T / 2 - 2); return; }
  g.fillStyle = '#1b1510'; g.fillRect(X, Y, T, T);
  if (ch === '.') { g.fillStyle = '#5a3d22'; g.fillRect(X, Y, T, T); g.fillStyle = '#6e4b2a'; for (let k = 0; k < 5; k++) g.fillRect(X + ((k * 13 + y * 7) % (T - 4)), Y + ((k * 17 + x * 5) % (T - 4)), 3, 3); }
  if (ch === 'O') { const gr = g.createRadialGradient(X + T * 0.38, Y + T * 0.35, 2, X + T / 2, Y + T / 2, T * 0.46); gr.addColorStop(0, '#b0b6bd'); gr.addColorStop(1, '#4b5158'); g.fillStyle = gr; g.beginPath(); g.arc(X + T / 2, Y + T / 2, T * 0.44, 0, 7); g.fill(); }
  if (ch === '*') {
    g.fillStyle = '#39c5cf'; g.beginPath(); g.moveTo(X + T / 2, Y + 4); g.lineTo(X + T - 6, Y + T * 0.42); g.lineTo(X + T / 2, Y + T - 4); g.lineTo(X + 6, Y + T * 0.42); g.closePath(); g.fill();
    g.fillStyle = '#b6f3f7'; g.beginPath(); g.moveTo(X + T / 2, Y + 4); g.lineTo(X + T * 0.62, Y + T * 0.42); g.lineTo(X + T * 0.38, Y + T * 0.42); g.closePath(); g.fill();
    if (Math.sin(t * 3 + x * 2 + y) > 0.85) { g.fillStyle = '#fff'; g.fillRect(X + T * 0.62, Y + 8, 3, 3); }
  }
  if (ch === 'K') { g.strokeStyle = '#e3b341'; g.lineWidth = 4; g.beginPath(); g.arc(X + T * 0.35, Y + T / 2, 6, 0, 7); g.moveTo(X + T * 0.48, Y + T / 2); g.lineTo(X + T - 6, Y + T / 2); g.moveTo(X + T - 10, Y + T / 2); g.lineTo(X + T - 10, Y + T / 2 + 6); g.stroke(); }
  if (ch === 'D') { g.fillStyle = '#6d4c41'; roundRect(g, X + 3, Y + 2, T - 6, T - 2, 6); g.fill(); g.fillStyle = '#e3b341'; g.beginPath(); g.arc(X + T / 2, Y + T / 2, 4, 0, 7); g.fill(); g.fillRect(X + T / 2 - 1.5, Y + T / 2, 3, 7); }
  if (ch === '^') { g.fillStyle = '#c9d1d9'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(X + 3 + k * 10, Y + T - 3); g.lineTo(X + 8 + k * 10, Y + 10); g.lineTo(X + 13 + k * 10, Y + T - 3); g.fill(); } }
  if (ch === 'E') { g.fillStyle = open ? '#3fb950' : '#30363d'; roundRect(g, X + 4, Y + 3, T - 8, T - 3, 12); g.fill(); g.fillStyle = open ? `rgba(180,255,190,${0.4 + 0.3 * Math.sin(t * 4)})` : '#161b22'; roundRect(g, X + 9, Y + 9, T - 18, T - 9, 8); g.fill(); }
}

function GemRuins({ options, sfx, onEnd }: GameProps) {
  const [lv, setLv] = useState(Math.max(0, Math.min(LEVELS.length - 1, (+options.start || 1) - 1)));
  const s = useRef<St>(load(LEVELS[lv]));
  const hist = useRef<St[]>([]);
  const ref = useRef<HTMLCanvasElement>(null);
  const tick = useRef({ t: 0, want: null as Dir | null, held: null as Dir | null, deadT: 0, total: 0, t0: Date.now() });
  const [, setT] = useState(0);
  const W = s.current.w * T, H = s.current.h * T;
  useEffect(() => { s.current = load(LEVELS[lv]); hist.current = []; tick.current.deadT = 0; setT((x) => x + 1); }, [lv]);
  useEffect(() => {
    const el = ref.current!, dpr = Math.min(2.5, devicePixelRatio || 1);
    el.width = W * dpr; el.height = H * dpr; el.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    return swipe(el, (d) => { if (d !== 'tap') tick.current.want = ({ left: 'L', right: 'R', up: 'U', down: 'D' } as const)[d]; }, 20);
  }, [W, H]);
  const map: Record<string, Dir> = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', a: 'L', d: 'R', w: 'U', s: 'D' };
  const undo = () => { const p = hist.current.pop(); if (p) { s.current = p; tick.current.deadT = 0; sfx.play('click', 0.3); } };
  const restart = () => { s.current = load(LEVELS[lv]); hist.current = []; tick.current.deadT = 0; };
  const keys = useKeys((k) => { if (map[k]) tick.current.want = map[k]; if (k === 'u' || k === 'U' || k === 'Backspace') undo(); if (k === 'r' || k === 'R') restart(); });
  useLoop((dt, now) => {
    const k = tick.current, c = ref.current;
    if (!c) return;
    const held = Object.keys(map).find((x) => keys.current.has(x));
    k.held = held ? map[held] : k.held && k.held === k.want ? k.held : null;
    k.t += dt;
    const cur = s.current;
    if (cur.dead) { k.deadT += dt; if (k.deadT > 1.1) restart(); }
    else if (!cur.won && k.t >= TICK) {
      k.t = 0;
      const d: Dir = k.want || (held ? map[held] : '.');
      k.want = null;
      const before = cur, next = step(cur, d);
      if (d !== '.') hist.current.push(before);
      if (hist.current.length > 400) hist.current.shift();
      if (next.gems > before.gems) sfx.play('coin', 0.5);
      if (next.keys > before.keys) sfx.play('chime', 0.5);
      if (next.dead) sfx.play('boom', 0.6);
      if (next.g.some((ch, i) => ch !== before.g[i] && (ch === 'O' || ch === '*') && next.fall[i] && !next.fall[i + next.w] && next.g[i + next.w] !== ' ')) sfx.play('thud', 0.4);
      s.current = next;
      if (next.won) {
        k.total += next.moves; sfx.play('win');
        if (lv + 1 < LEVELS.length) setTimeout(() => setLv(lv + 1), 900);
        else setTimeout(() => onEnd({ won: true, score: k.total, lowIsBetter: true, time: Date.now() - k.t0, text: `All ${LEVELS.length} ruins explored in ${k.total} moves` }), 900);
      }
    }
    const g = c.getContext('2d')!, st = s.current;
    for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) tile(g, st.g[y * st.w + x], x, y, st.gems >= st.need, now);
    for (const b of st.bugs) { const X = b.x * T, Y = b.y * T; g.fillStyle = '#b6462a'; g.beginPath(); g.ellipse(X + T / 2, Y + T * 0.62, T * 0.32, T * 0.2, 0, 0, 7); g.fill(); g.strokeStyle = '#b6462a'; g.lineWidth = 3; g.beginPath(); g.moveTo(X + T / 2 - b.dx * 10, Y + T * 0.6); g.quadraticCurveTo(X + T / 2 - b.dx * 18, Y + 4, X + T / 2 - b.dx * 6, Y + 8); g.stroke(); for (let k2 = -1; k2 <= 1; k2++) { g.beginPath(); g.moveTo(X + T / 2 + k2 * 7, Y + T * 0.7); g.lineTo(X + T / 2 + k2 * 9, Y + T - 3); g.stroke(); } }
    // the explorer
    const X = st.px * T, Y = st.py * T;
    g.globalAlpha = st.dead ? 0.4 + 0.4 * Math.sin(now * 20) : 1;
    g.fillStyle = '#f0c27b'; g.beginPath(); g.arc(X + T / 2, Y + T * 0.36, 6, 0, 7); g.fill();
    g.fillStyle = '#8d5524'; g.fillRect(X + T / 2 - 11, Y + T * 0.2, 22, 4); g.fillRect(X + T / 2 - 6, Y + T * 0.08, 12, 7);
    g.fillStyle = '#2f81f7'; roundRect(g, X + T / 2 - 7, Y + T * 0.5, 14, 11, 3); g.fill();
    g.fillStyle = '#5d4037'; g.fillRect(X + T / 2 - 6, Y + T * 0.8, 4, 6); g.fillRect(X + T / 2 + 2, Y + T * 0.8, 4, 6);
    g.globalAlpha = 1;
    if (st.won) { g.fillStyle = 'rgba(1,4,9,.55)'; g.fillRect(0, 0, W, H); text(g, lv + 1 < LEVELS.length ? 'Ruin explored!' : 'All ruins explored!', W / 2, H / 2, 26, '#e3b341', 'center'); }
    if (st.dead) text(g, 'Ouch!', W / 2, H / 2, 26, '#ff7b72', 'center');
  });
  const st = s.current, L = LEVELS[lv];
  const btn = (d: Dir, label: string) => <button class="btn" onPointerDown={(e) => { e.preventDefault(); tick.current.want = d; tick.current.held = d; }} onPointerUp={() => (tick.current.held = null)}>{label}</button>;
  return (
    <>
      <div class="cg-hud"><span>Ruin <b>{lv + 1}/{LEVELS.length}</b> {L.name}</span><span>Gems <b>{st.gems}/{st.need}</b></span>{st.keys > 0 && <span>Keys <b>{st.keys}</b></span>}<button class="btn" onClick={undo}>↶ Undo</button><button class="btn" onClick={restart}>Restart</button></div>
      <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, width: `min(100%, ${W * 1.6}px)` }} /></div>
      <div class="pad">{btn('L', '◀')}{btn('U', '▲')}{btn('D', '▼')}{btn('R', '▶')}</div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: GemRuins,
  options: [{ key: 'start', label: 'Start at ruin', type: 'select', default: 1, choices: LEVELS.map((l, i) => ({ value: i + 1, label: `${i + 1}. ${l.name}` })) }],
  rules: `## Goal
Dig through each ruin, gather enough gems to open the green exit, and walk out.

## How it works
- Move with the arrow keys, WASD, swipes or the buttons. You dig through earth as you go.
- **Rocks and gems fall** when nothing is under them, and roll off other rocks and gems. A falling one will crush you — but standing still under a resting rock is safe.
- Push a rock sideways if the space behind it is empty.
- **Keys** open **doors**. **Spikes** and **scorpions** hurt — drop a rock on a scorpion and it turns into a gem.

**Undo** (U) takes back moves; **Restart** (R) resets the ruin. Every ruin can be solved.`,
};
export default game;
