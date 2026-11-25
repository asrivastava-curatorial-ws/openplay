/** Mithai Match — a match-three saga with Indian sweets: 24 levels with goals (score, jelly, dry fruit
 *  to bring down, orders), blockers (icing, locks, chocolate), specials and special combinations. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { roundRect, text, useCanvas, useLoop } from '../../kits/arcade';
import { LEVELS, N, NAMES, hint, jellyLeft, newLevel, playable, starsOf, swap, tick, type Game, type Sp } from './engine';

const CELL = 54, OX = 12, OY = 118, W = OX * 2 + N * CELL, H = OY + N * CELL + 26;
const SAVE = 'mithai-match:progress';
type Prog = { stars: number[]; best: number[] };
const SOUND: Record<string, [SfxName, number]> = {
  swap: ['whoosh', 0.3], pop: ['pop', 0.45], cascade: ['chime', 0.45], make: ['coin', 0.4], stripe: ['whoosh', 0.45], wrap: ['boom', 0.4], bomb: ['boom', 0.55], combo: ['siren', 0.35],
  jelly: ['tick', 0.3], ice: ['click', 0.4], choco: ['thud', 0.4], chocoGrow: ['thud', 0.3], unlock: ['click', 0.5], ing: ['win', 0.5], shuffle: ['whoosh', 0.5], mela: ['coin', 0.5], won: ['win', 0.7], lost: ['lose', 0.6], goal: ['chime', 0.6],
};

function drawSweet(g: CanvasRenderingContext2D, t: number, x: number, y: number, s: number, sp: Sp, ing = 0, now = 0) {
  const r = s * 0.36;
  g.save(); g.translate(x, y);
  if (t < 0) {
    if (ing === 0) { // kaju: a curved cashew
      g.fillStyle = '#f1d9a8'; g.strokeStyle = '#c9a66b'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, -r * 0.1, r * 0.85, Math.PI * 0.15, Math.PI * 0.85, true); g.arc(0, -r * 0.25, r * 0.35, Math.PI * 0.85, Math.PI * 0.15); g.closePath(); g.fill(); g.stroke();
    } else { // badam: an almond
      g.rotate(0.5); const gr = g.createLinearGradient(-r, 0, r, 0); gr.addColorStop(0, '#b5733f'); gr.addColorStop(1, '#7a4421');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.85, 0, 0, r); g.quadraticCurveTo(-r * 0.85, 0, 0, -r); g.fill();
      g.strokeStyle = 'rgba(60,30,10,.5)'; g.lineWidth = 1; for (const k of [-0.25, 0.25]) { g.beginPath(); g.moveTo(r * k, -r * 0.6); g.quadraticCurveTo(r * k * 1.5, 0, r * k, r * 0.6); g.stroke(); }
    }
    g.restore(); return;
  }
  if (sp === 'bomb') {
    // a silver thali heaped with every sweet colour
    const cols = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#4493f8', '#a371f7'];
    g.rotate(now * 1.5);
    cols.forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, (k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2); g.fill(); });
    g.strokeStyle = '#eceff1'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
    g.fillStyle = '#f5f5f5'; g.beginPath(); g.arc(0, 0, r * 0.4, 0, 7); g.fill();
    g.restore(); return;
  }
  if (t === 0) { const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r); gr.addColorStop(0, '#ffcf70'); gr.addColorStop(1, '#e8890c'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = 'rgba(160,80,0,.45)'; for (let k = 0; k < 14; k++) { const a = k * 2.4, d = ((k % 5) / 5) * r * 0.85; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.6, 0, 7); g.fill(); } }
  else if (t === 1) { g.strokeStyle = '#ff8c1a'; g.lineWidth = r * 0.28; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < Math.PI * 5; a += 0.2) { const d = (a / (Math.PI * 5)) * r * 0.95, px = Math.cos(a) * d, py = Math.sin(a) * d; if (a === 0) g.moveTo(px, py); else g.lineTo(px, py); } g.stroke(); g.strokeStyle = 'rgba(255,230,150,.6)'; g.lineWidth = 1.5; g.stroke(); }
  else if (t === 2) { g.rotate(Math.PI / 4); g.fillStyle = '#7cc47a'; roundRect(g, -r * 0.78, -r * 0.78, r * 1.56, r * 1.56, 4); g.fill(); g.fillStyle = '#e8eef2'; roundRect(g, -r * 0.5, -r * 0.5, r, r, 2); g.fill(); g.rotate(-Math.PI / 4); }
  else if (t === 3) { const gr = g.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r); gr.addColorStop(0, '#b0603a'); gr.addColorStop(1, '#4a1d0c'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.4, r * 0.25, r * 0.12, -0.6, 0, 7); g.fill(); }
  else if (t === 4) { const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d7d2c3'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = 'rgba(150,140,120,.35)'; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(Math.cos(k * 2.1) * r * 0.55, Math.sin(k * 2.1) * r * 0.55, 1.4, 0, 7); g.fill(); } }
  else { g.fillStyle = '#f2d59b'; g.beginPath(); g.ellipse(0, 2, r, r * 0.8, 0, 0, 7); g.fill(); g.fillStyle = '#e0b46a'; g.beginPath(); g.ellipse(0, 2, r * 0.45, r * 0.35, 0, 0, 7); g.fill(); g.fillStyle = '#e8590c'; g.beginPath(); g.arc(0, 2, 2.5, 0, 7); g.fill(); }
  if (sp === 'row' || sp === 'col') { g.strokeStyle = '#ffffffdd'; g.lineWidth = 3; for (const o of [-6, 0, 6]) { g.beginPath(); if (sp === 'row') { g.moveTo(-r, o); g.lineTo(r, o); } else { g.moveTo(o, -r); g.lineTo(o, r); } g.stroke(); } }
  if (sp === 'wrap') { g.strokeStyle = '#ffd54f'; g.lineWidth = 3.5; g.setLineDash([5, 3]); g.lineDashOffset = -now * 20; roundRect(g, -r - 5, -r - 5, r * 2 + 10, r * 2 + 10, 8); g.stroke(); g.setLineDash([]); }
  g.restore();
}
const cx = (i: number) => OX + (i % N) * CELL + CELL / 2, cy = (i: number) => OY + Math.floor(i / N) * CELL + CELL / 2;

function Play({ level, sfx, onDone, onMap }: { level: number; sfx: GameProps['sfx']; onDone(g: Game): void; onMap(): void }) {
  const { ref, cv } = useCanvas(W, H);
  const st = useRef({
    g: newLevel(level, (Date.now() & 0xffff) + level), vis: new Map<number, { x: number; y: number }>(), fx: [] as { k: 'pop' | 'row' | 'col' | 'wrap' | 'bomb'; x: number; y: number; t: number; s?: { t: number; sp: Sp; ing: number } }[],
    wait: 0, idle: 0, hint: [] as number[], praise: '', praiseT: 0, sel: -1, drag: null as null | { i: number; x: number; y: number }, done: false,
  }).current;
  const [, setT] = useState(0);
  const cellAt = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; const c = Math.floor((x - OX) / CELL), rr = Math.floor((y - OY) / CELL); return { i: c >= 0 && rr >= 0 && c < N && rr < N ? rr * N + c : -1, x, y }; };
  const attempt = (i: number, j: number) => {
    const g = st.g;
    if (j < 0 || j >= N * N || (Math.abs(i - j) === 1 && Math.floor(i / N) !== Math.floor(j / N))) return;
    st.hint = []; st.idle = 0;
    const a = g.b[i], b = g.b[j];
    if (swap(g, i, j)) { st.wait = 0.16; return; }
    // a refused swap bumps the two sweets towards each other and back
    if (a && b && g.phase === 'idle') { const va = st.vis.get(a.id), vb = st.vis.get(b.id); if (va && vb) { va.x += (cx(j) - cx(i)) * 0.45; va.y += (cy(j) - cy(i)) * 0.45; vb.x += (cx(i) - cx(j)) * 0.45; vb.y += (cy(i) - cy(j)) * 0.45; } sfx.play('error', 0.3); }
  };
  useEffect(() => {
    const el = ref.current!;
    const dn = (e: PointerEvent) => { const p = cellAt(e); if (p.i >= 0) st.drag = { i: p.i, x: p.x, y: p.y }; };
    const mv = (e: PointerEvent) => {
      if (!st.drag) return;
      const p = cellAt(e), dx = p.x - st.drag.x, dy = p.y - st.drag.y;
      if (Math.hypot(dx, dy) < CELL * 0.4) return;
      const i = st.drag.i; st.drag = null; st.sel = -1;
      attempt(i, Math.abs(dx) > Math.abs(dy) ? i + Math.sign(dx) : i + Math.sign(dy) * N);
    };
    const up = () => {
      if (!st.drag) return;
      const i = st.drag.i; st.drag = null;
      if (st.sel < 0 || st.sel === i) { st.sel = st.sel === i ? -1 : i; return; }
      const j = st.sel; st.sel = -1;
      if ([1, N].includes(Math.abs(i - j))) attempt(j, i); else st.sel = i;
    };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    return () => { el.removeEventListener('pointerdown', dn); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
  }, []);
  useLoop((dt, now) => {
    const c = cv.current, g = st.g;
    if (!c) return;
    // advance the cascade a wave at a time
    if (g.phase === 'clear' || g.phase === 'fall') { st.wait -= dt; if (st.wait <= 0) { tick(g); st.wait = g.phase === 'clear' ? 0.17 : 0.24; } }
    for (const p of g.pops) st.fx.push({ k: 'pop', x: cx(p.i), y: cy(p.i), t: 0.32, s: { t: p.s.t, sp: p.s.sp, ing: p.s.ing } });
    for (const b of g.beams) st.fx.push({ k: b.sp as 'row', x: cx(b.i), y: cy(b.i), t: 0.4 });
    g.pops = []; g.beams = [];
    for (const e of new Set(g.events)) { const s = SOUND[e]; if (s) sfx.play(s[0], s[1]); }
    if (g.events.includes('praise')) { st.praise = g.praise; st.praiseT = 1.3; }
    g.events.length = 0;
    if (g.phase === 'idle') { st.idle += dt; if (st.idle > 5 && !st.hint.length) st.hint = hint(g); }
    if ((g.phase === 'won' || g.phase === 'lost') && !st.done) { st.done = true; setTimeout(() => { onDone(g); setT((x) => x + 1); }, 900); }
    st.praiseT -= dt;
    draw(c.g, g, now, dt);
  });
  const draw = (g2: CanvasRenderingContext2D, g: Game, now: number, dt: number) => {
    g2.fillStyle = '#0d1117'; g2.fillRect(0, 0, W, H);
    // header: level, moves, score bar with star marks, goal
    text(g2, `LEVEL ${g.level + 1}`, OX, 24, 14, '#8b949e');
    text(g2, `${g.moves}`, W - OX - 4, 34, 30, g.moves <= 3 ? '#ff7b72' : '#e3b341', 'right', 800); text(g2, 'MOVES', W - OX - 4, 48, 10, '#8b949e', 'right');
    text(g2, g.score.toLocaleString('en-IN'), W / 2, 30, 22, '#e6edf3', 'center', 800);
    const bx = OX, bw = W - 2 * OX - 70, top = g.lv.stars[2] * 1.05;
    g2.fillStyle = '#21262d'; roundRect(g2, bx, 56, bw, 10, 5); g2.fill();
    g2.fillStyle = '#d29922'; roundRect(g2, bx, 56, bw * Math.min(1, g.score / top), 10, 5); g2.fill();
    g.lv.stars.forEach((s, k) => text(g2, '★', bx + (bw * s) / top, 70, 16, g.score >= s ? '#ffd54f' : '#484f58', 'center'));
    drawGoal(g2, g, now);
    // board
    g2.fillStyle = '#2a1f14'; roundRect(g2, OX - 6, OY - 6, N * CELL + 12, N * CELL + 12, 12); g2.fill();
    for (let i = 0; i < N * N; i++) {
      if (!playable(g, i)) { g2.fillStyle = '#0d1117'; g2.fillRect(OX + (i % N) * CELL, OY + Math.floor(i / N) * CELL, CELL, CELL); continue; }
      const x = OX + (i % N) * CELL, y = OY + Math.floor(i / N) * CELL, cell = g.cells[i];
      g2.fillStyle = (Math.floor(i / N) + i) % 2 ? '#3a2a1a' : '#33261a'; g2.fillRect(x, y, CELL, CELL);
      if (cell.jelly) { g2.fillStyle = cell.jelly > 1 ? 'rgba(236,72,153,.55)' : 'rgba(244,114,182,.32)'; roundRect(g2, x + 3, y + 3, CELL - 6, CELL - 6, 9); g2.fill(); if (cell.jelly > 1) { g2.strokeStyle = 'rgba(255,190,220,.7)'; g2.lineWidth = 2; g2.stroke(); } }
    }
    if (g.lv.goal.k === 'ing') for (let c = 0; c < N; c++) { let r = N - 1; while (r >= 0 && !playable(g, r * N + c)) r--; if (r >= 0) text(g2, '▼', OX + c * CELL + CELL / 2, OY + (r + 1) * CELL + 14, 12, '#3fb950', 'center'); }
    g2.save(); g2.beginPath(); g2.rect(OX, OY, N * CELL, N * CELL); g2.clip();
    const alive = new Set<number>();
    g.b.forEach((sw, i) => {
      if (!sw) return;
      alive.add(sw.id);
      let v = st.vis.get(sw.id);
      if (!v) { v = { x: cx(i), y: cy(i) - CELL * 1.2 }; st.vis.set(sw.id, v); }
      const tx = cx(i), ty = cy(i), sp = 900 * dt;
      v.x += Math.max(-sp, Math.min(sp, tx - v.x)); v.y += Math.max(-sp, Math.min(sp, ty - v.y));
      if (i === st.sel) { g2.fillStyle = 'rgba(227,179,65,.35)'; roundRect(g2, tx - CELL / 2 + 3, ty - CELL / 2 + 3, CELL - 6, CELL - 6, 10); g2.fill(); }
      if (st.hint.includes(i)) { g2.strokeStyle = `rgba(255,255,255,${0.35 + 0.3 * Math.sin(now * 7)})`; g2.lineWidth = 3; roundRect(g2, tx - CELL / 2 + 4, ty - CELL / 2 + 4, CELL - 8, CELL - 8, 10); g2.stroke(); }
      const bob = st.hint.includes(i) ? Math.sin(now * 9) * 2 : 0;
      drawSweet(g2, sw.t, v.x, v.y + bob, CELL, sw.sp, sw.ing, now);
      if (sw.locked) { g2.strokeStyle = '#2d333b'; g2.lineWidth = 5; for (const [a, b] of [[-1, -1], [1, -1]]) { g2.beginPath(); g2.moveTo(v.x + a * CELL * 0.4, v.y + b * CELL * 0.4); g2.lineTo(v.x - a * CELL * 0.4, v.y - b * CELL * 0.4); g2.stroke(); } g2.strokeStyle = '#768390'; g2.lineWidth = 2; g2.setLineDash([4, 3]); for (const [a, b] of [[-1, -1], [1, -1]]) { g2.beginPath(); g2.moveTo(v.x + a * CELL * 0.4, v.y + b * CELL * 0.4); g2.lineTo(v.x - a * CELL * 0.4, v.y - b * CELL * 0.4); g2.stroke(); } g2.setLineDash([]); }
    });
    for (const id of st.vis.keys()) if (!alive.has(id)) st.vis.delete(id);
    // blockers
    g.cells.forEach((cell, i) => {
      const x = OX + (i % N) * CELL, y = OY + Math.floor(i / N) * CELL;
      if (cell.ice) { const gr = g2.createLinearGradient(x, y, x, y + CELL); gr.addColorStop(0, '#f8fdff'); gr.addColorStop(1, cell.ice > 1 ? '#9fd2ee' : '#cfe9f7'); g2.fillStyle = gr; roundRect(g2, x + 2, y + 2, CELL - 4, CELL - 4, 8); g2.fill(); g2.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 4; k++) g2.fillRect(x + 8 + k * 10, y + 8 + (k % 2) * 6, 6, 3); if (cell.ice > 1) { g2.strokeStyle = '#6cb6e0'; g2.lineWidth = 2; roundRect(g2, x + 6, y + 6, CELL - 12, CELL - 12, 6); g2.stroke(); } }
      if (cell.choco) { g2.fillStyle = '#5d3a1f'; roundRect(g2, x + 2, y + 2, CELL - 4, CELL - 4, 8); g2.fill(); g2.fillStyle = '#7b4f2c'; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { roundRect(g2, x + 7 + a * 21, y + 7 + b * 21, 18, 18, 4); g2.fill(); } g2.fillStyle = 'rgba(255,255,255,.15)'; g2.fillRect(x + 8, y + 8, 16, 3); }
    });
    // effects: pops, stripe beams, wrapped blasts, thali rays
    st.fx = st.fx.filter((f) => (f.t -= dt) > 0);
    for (const f of st.fx) {
      const a = Math.max(0, f.t / 0.4);
      if (f.k === 'pop' && f.s) { g2.globalAlpha = Math.min(1, f.t / 0.32); drawSweet(g2, f.s.t, f.x, f.y, CELL * (1 + (0.32 - f.t) * 1.5), f.s.sp, f.s.ing, now); g2.globalAlpha = 1; }
      else if (f.k === 'row' || f.k === 'col') { g2.fillStyle = `rgba(255,245,200,${a * 0.75})`; if (f.k === 'row') g2.fillRect(OX, f.y - 8, N * CELL, 16); else g2.fillRect(f.x - 8, OY, 16, N * CELL); }
      else if (f.k === 'wrap') { g2.strokeStyle = `rgba(255,213,79,${a})`; g2.lineWidth = 6; g2.beginPath(); g2.arc(f.x, f.y, CELL * (2 - a * 1.2), 0, 7); g2.stroke(); }
      else if (f.k === 'bomb') { g2.strokeStyle = `rgba(255,255,255,${a * 0.8})`; g2.lineWidth = 3; for (let k = 0; k < 12; k++) { const an = (k / 12) * Math.PI * 2 + now; g2.beginPath(); g2.moveTo(f.x, f.y); g2.lineTo(f.x + Math.cos(an) * CELL * 4 * (1 - a * 0.5), f.y + Math.sin(an) * CELL * 4 * (1 - a * 0.5)); g2.stroke(); } }
    }
    g2.restore();
    if (st.praiseT > 0) { g2.globalAlpha = Math.min(1, st.praiseT * 2); const sz = 34 + (1.3 - st.praiseT) * 10; text(g2, st.praise, W / 2 + 2, OY + (N * CELL) / 2 + 2, sz, '#5d2e00', 'center', 800); text(g2, st.praise, W / 2, OY + (N * CELL) / 2, sz, '#ffd54f', 'center', 800); g2.globalAlpha = 1; }
  };
  const drawGoal = (g2: CanvasRenderingContext2D, g: Game, now: number) => {
    const gl = g.lv.goal, y = 96;
    if (gl.k === 'score') { text(g2, `Score ${g.lv.stars[0].toLocaleString('en-IN')} to win`, W / 2, y + 5, 14, '#c9d1d9', 'center', 700); return; }
    if (gl.k === 'jelly') { g2.fillStyle = 'rgba(244,114,182,.6)'; roundRect(g2, W / 2 - 62, y - 10, 22, 22, 5); g2.fill(); const n = jellyLeft(g); text(g2, n ? `${n} jelly left` : 'All jelly cleared ✓', W / 2 - 32, y + 6, 14, n ? '#f9a8d4' : '#7ee787', 'left', 700); return; }
    if (gl.k === 'ing') { drawSweet(g2, -1, W / 2 - 52, y, 34, '', 0); drawSweet(g2, -1, W / 2 - 30, y, 34, '', 1); text(g2, g.ingLeft > 0 ? `${g.ingLeft} to bring down` : 'All down ✓', W / 2 - 12, y + 6, 14, g.ingLeft > 0 ? '#f1d9a8' : '#7ee787', 'left', 700); return; }
    const w = 86, x0 = W / 2 - (g.order.length * w) / 2;
    g.order.forEach((o, k) => {
      const x = x0 + k * w + 16;
      drawSweet(g2, o.t ?? 0, x, y, 34, o.sp ?? '', 0, now);
      const done = o.got >= o.n;
      text(g2, done ? '✓' : `${Math.max(0, o.n - o.got)}`, x + 22, y + 6, 15, done ? '#7ee787' : '#e6edf3', 'left', 800);
    });
  };
  return (
    <>
      <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%', touchAction: 'none' }} /></div>
      <div class="pad"><button class="btn ghost" onClick={onMap}>Levels</button></div>
    </>
  );
}

function MithaiMatch({ sfx, onEnd }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ stars: [], best: [], ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'map' | 'play' | 'result'>('map');
  const [level, setLevel] = useState(() => Math.min(LEVELS.length - 1, (disk.get<Partial<Prog>>(SAVE, {}).stars ?? []).filter((s) => s > 0).length));
  const [res, setRes] = useState<{ won: boolean; stars: number; score: number; level: number } | null>(null);
  const [run, setRun] = useState(0);
  const open = (i: number) => i === 0 || (prog.stars[i - 1] ?? 0) > 0;
  const start = (i: number) => { setLevel(i); setRun((n) => n + 1); setScreen('play'); sfx.play('click', 0.5); };
  const done = (g: Game) => {
    const won = g.phase === 'won', stars = won ? Math.max(1, starsOf(g)) : 0;
    if (won) {
      const n: Prog = { stars: [...prog.stars], best: [...prog.best] };
      n.stars[g.level] = Math.max(n.stars[g.level] ?? 0, stars); n.best[g.level] = Math.max(n.best[g.level] ?? 0, g.score);
      setProg(n); disk.set(SAVE, n);
      if (g.level === LEVELS.length - 1) onEnd({ won: true, score: n.best.reduce((a, b) => a + (b || 0), 0), text: `All ${LEVELS.length} levels done with ${n.stars.reduce((a, b) => a + (b || 0), 0)} stars!` });
    }
    setRes({ won, stars, score: g.score, level: g.level }); setScreen('result');
  };
  if (screen === 'play') return <Play key={run} level={level} sfx={sfx} onDone={done} onMap={() => setScreen('map')} />;
  if (screen === 'result' && res) {
    const next = res.level + 1 < LEVELS.length && res.won;
    return (
      <div class="cg-center"><div class="panel center mm-result">
        <h2 style={{ color: res.won ? 'var(--ok)' : '#ff7b72' }}>{res.won ? `Level ${res.level + 1} complete!` : 'Out of moves'}</h2>
        <div class="mm-stars">{[0, 1, 2].map((k) => <span key={k} class={k < res.stars ? 'on' : ''}>★</span>)}</div>
        <p style={{ fontSize: '20px', margin: '6px 0 12px' }}>{res.score.toLocaleString('en-IN')}</p>
        {!res.won && <p class="muted">{goalText(res.level)}</p>}
        <div class="row" style={{ justifyContent: 'center', gap: '8px', marginTop: '10px' }}>
          {next && <button class="btn primary" onClick={() => start(res.level + 1)}>Next level</button>}
          <button class={`btn${next ? '' : ' primary'}`} onClick={() => start(res.level)}>{res.won ? 'Play again' : 'Try again'}</button>
          <button class="btn ghost" onClick={() => setScreen('map')}>Levels</button>
        </div>
      </div></div>
    );
  }
  const total = prog.stars.reduce((a, b) => a + (b || 0), 0);
  return (
    <div class="cg-center"><div class="mm-map">
      <div class="mm-title">MITHAI MATCH</div>
      <p class="muted" style={{ textAlign: 'center', margin: '-6px 0 12px' }}>★ {total} / {LEVELS.length * 3}</p>
      <div class="mm-levels">
        {LEVELS.map((l, i) => (
          <button key={i} class={`mm-level${i === level ? ' on' : ''}`} disabled={!open(i)} onClick={() => start(i)}>
            <b>{i + 1}</b>
            <span class="mm-goal">{l.goal.k === 'score' ? 'Score' : l.goal.k === 'jelly' ? 'Jelly' : l.goal.k === 'ing' ? 'Dry fruit' : 'Order'}</span>
            <i>{[0, 1, 2].map((k) => <em key={k} class={k < (prog.stars[i] ?? 0) ? 'on' : ''}>★</em>)}</i>
          </button>
        ))}
      </div>
    </div></div>
  );
}
function goalText(level: number) {
  const g = LEVELS[level].goal;
  return g.k === 'score' ? `Reach ${LEVELS[level].stars[0].toLocaleString('en-IN')} points.` : g.k === 'jelly' ? 'Clear every jelly square.' : g.k === 'ing' ? 'Bring all the cashews and almonds down to the bottom.' : 'Fill the order of sweets.';
}

const game: ComponentGame = {
  kind: 'component',
  Component: MithaiMatch,
  rules: `## Goal
Swap two neighbouring sweets to line up three or more of a kind. Each level has a goal to meet before the moves run out: reach a score, clear every **jelly** square (match on top of it — pink squares, darker ones need two), bring the **cashews and almonds** down and out of the bottom, or fill an **order** of sweets. Finish with moves to spare and they become a *Mithai Mela* of exploding stripes. Score more for up to three stars; a star on a level opens the next.

## Specials
- **Four in a line** makes a striped sweet that clears a whole row or column.
- **An L or T** makes a wrapped sweet that blasts the 3×3 around it.
- **Five in a line** makes a thali — swap it with a sweet to clear every sweet of that kind.

## Combinations
Swap two specials together: striped + striped clears a row and a column; striped + wrapped clears three rows and three columns; wrapped + wrapped blasts a 5×5 square; a thali with a striped or wrapped sweet turns every sweet of that colour into one and sets them all off; two thalis clear the whole board.

## Blockers
**Icing** breaks when sweets are cleared next to it (thick icing takes two). **Locked** sweets can't be moved; match them to break the lock. **Chocolate** spreads by one square every move in which none of it is eaten.

Drag a sweet towards its neighbour, or tap one and then the other. Wait a moment and a possible move glows. The sweets: ${NAMES.join(', ')}.`,
};
export default game;
