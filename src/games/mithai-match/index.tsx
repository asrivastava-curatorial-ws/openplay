import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { local, roundRect, text, useCanvas, useLoop } from '../../kits/arcade';

const N = 8, CELL = 60, OX = 12, OY = 110, W = OX * 2 + N * CELL, H = OY + N * CELL + 70;
const NAMES = ['Laddoo', 'Jalebi', 'Barfi', 'Gulab jamun', 'Rasgulla', 'Peda'];
type Special = '' | 'row' | 'col' | 'wrap' | 'rainbow';
interface Sweet { t: number; sp: Special; id: number; dy: number; dx: number; pop: number }

function drawSweet(g: CanvasRenderingContext2D, t: number, x: number, y: number, s: number, sp: Special) {
  const r = s * 0.36;
  g.save(); g.translate(x, y);
  if (sp === 'rainbow') {
    // a silver-leaf thali ball with every colour
    const cols = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#4493f8', '#a371f7'];
    cols.forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, (k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2); g.fill(); });
    g.fillStyle = '#f5f5f5'; g.beginPath(); g.arc(0, 0, r * 0.4, 0, 7); g.fill();
    g.restore(); return;
  }
  if (t === 0) { // laddoo: orange ball with grainy dots
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r); gr.addColorStop(0, '#ffcf70'); gr.addColorStop(1, '#e8890c');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(160,80,0,.45)'; for (let k = 0; k < 14; k++) { const a = k * 2.4, d = (k % 5) / 5 * r * 0.85; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.6, 0, 7); g.fill(); }
  } else if (t === 1) { // jalebi: orange spiral
    g.strokeStyle = '#ff8c1a'; g.lineWidth = r * 0.28; g.lineCap = 'round'; g.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) { const d = (a / (Math.PI * 5)) * r * 0.95; const px = Math.cos(a) * d, py = Math.sin(a) * d; if (a === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.stroke(); g.strokeStyle = 'rgba(255,230,150,.6)'; g.lineWidth = 1.5; g.stroke();
  } else if (t === 2) { // barfi: green diamond with silver leaf
    g.rotate(Math.PI / 4); g.fillStyle = '#7cc47a'; roundRect(g, -r * 0.78, -r * 0.78, r * 1.56, r * 1.56, 4); g.fill();
    g.fillStyle = '#e8eef2'; roundRect(g, -r * 0.5, -r * 0.5, r, r, 2); g.fill();
  } else if (t === 3) { // gulab jamun: dark brown ball with syrup shine
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r); gr.addColorStop(0, '#b0603a'); gr.addColorStop(1, '#4a1d0c');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.4, r * 0.25, r * 0.12, -0.6, 0, 7); g.fill();
  } else if (t === 4) { // rasgulla: white spongy ball
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d7d2c3');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(150,140,120,.35)'; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(Math.cos(k * 2.1) * r * 0.55, Math.sin(k * 2.1) * r * 0.55, 1.4, 0, 7); g.fill(); }
  } else { // peda: flat disc with a saffron thumbprint
    g.fillStyle = '#f2d59b'; g.beginPath(); g.ellipse(0, 2, r, r * 0.8, 0, 0, 7); g.fill();
    g.fillStyle = '#e0b46a'; g.beginPath(); g.ellipse(0, 2, r * 0.45, r * 0.35, 0, 0, 7); g.fill();
    g.fillStyle = '#e8590c'; g.beginPath(); g.arc(0, 2, 2.5, 0, 7); g.fill();
  }
  if (sp === 'row' || sp === 'col') { g.strokeStyle = '#ffffffcc'; g.lineWidth = 3; for (const o of [-6, 6]) { g.beginPath(); if (sp === 'row') { g.moveTo(-r, o); g.lineTo(r, o); } else { g.moveTo(o, -r); g.lineTo(o, r); } g.stroke(); } }
  if (sp === 'wrap') { g.strokeStyle = '#e3b341'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r + 4, 0, 7); g.stroke(); }
  g.restore();
}

function MithaiMatch({ seed, sfx, onEnd }: GameProps) {
  const { ref, cv } = useCanvas(W, H);
  const f = useRef(rng({ seed }).f).current;
  let uid = useRef(1);
  const fresh = (t = Math.floor(f() * 6)): Sweet => ({ t, sp: '', id: uid.current++, dy: 0, dx: 0, pop: 0 });
  const s = useRef({ b: [] as (Sweet | null)[], level: 1, score: 0, moves: 20, target: 1500, sel: -1, busy: false, chain: 0, idle: 0, hint: [] as number[], msg: '', msgT: 0, over: false, drag: null as null | { i: number; x: number; y: number } }).current;
  const [, setT] = useState(0);
  const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < N && c < N ? s.b[r * N + c] : null);
  const runs = () => {
    // matched cells and where specials appear
    const hit = new Set<number>(), make: { i: number; sp: Special; t: number }[] = [];
    const lines: number[][] = [];
    for (const horiz of [true, false]) for (let a = 0; a < N; a++) {
      let start = 0;
      for (let k = 1; k <= N; k++) {
        const cur = k < N ? (horiz ? at(a, k) : at(k, a)) : null, prev = horiz ? at(a, k - 1) : at(k - 1, a);
        if (cur && prev && cur.t === prev.t && cur.sp !== 'rainbow' && prev.sp !== 'rainbow') continue;
        if (k - start >= 3) lines.push(Array.from({ length: k - start }, (_, j) => (horiz ? a * N + start + j : (start + j) * N + a)));
        start = k;
      }
    }
    for (const l of lines) l.forEach((i) => hit.add(i));
    // L/T shapes: a cell in both a horizontal and a vertical run
    const count = new Map<number, number>();
    for (const l of lines) for (const i of l) count.set(i, (count.get(i) || 0) + 1);
    for (const [i, n] of count) if (n > 1) make.push({ i, sp: 'wrap', t: s.b[i]!.t });
    for (const l of lines) {
      if (l.some((i) => (count.get(i) || 0) > 1)) continue;
      const horiz = l[1] - l[0] === 1;
      if (l.length >= 5) make.push({ i: l[2], sp: 'rainbow', t: s.b[l[2]]!.t });
      else if (l.length === 4) make.push({ i: l[1], sp: horiz ? 'col' : 'row', t: s.b[l[1]]!.t });
    }
    return { hit, make };
  };
  const findMove = (): number[] => {
    for (let i = 0; i < N * N; i++) for (const j of [i + 1, i + N]) {
      if (j >= N * N || (j === i + 1 && j % N === 0)) continue;
      const a = s.b[i], b = s.b[j];
      if (!a || !b) continue;
      if (a.sp === 'rainbow' || b.sp === 'rainbow') return [i, j];
      s.b[i] = b; s.b[j] = a; const m = runs().hit.size > 0; s.b[i] = a; s.b[j] = b;
      if (m) return [i, j];
    }
    return [];
  };
  const fillBoard = () => { do { s.b = Array.from({ length: N * N }, () => fresh()); while (runs().hit.size) for (const i of runs().hit) s.b[i] = fresh(); } while (!findMove().length); };
  useEffect(() => { fillBoard(); setT(1); }, []);

  const blast = (cells: Set<number>) => {
    // specials caught in a match set off their own effects
    const q = [...cells];
    for (let k = 0; k < q.length; k++) {
      const i = q[k], sw = s.b[i];
      if (!sw) continue;
      const r = Math.floor(i / N), c = i % N, add: number[] = [];
      if (sw.sp === 'row') for (let x = 0; x < N; x++) add.push(r * N + x);
      if (sw.sp === 'col') for (let y = 0; y < N; y++) add.push(y * N + c);
      if (sw.sp === 'wrap') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(r + dy, c + dx)) add.push((r + dy) * N + c + dx);
      for (const j of add) if (!cells.has(j)) { cells.add(j); q.push(j); }
    }
    return cells;
  };
  const resolve = () => {
    const { hit, make } = runs();
    if (!hit.size) {
      s.busy = false; s.chain = 0;
      if (!findMove().length) { s.msg = 'No moves — shuffling'; s.msgT = 1.2; fillBoard(); }
      if (s.score >= s.target) { s.level++; s.score += s.moves * 50; s.msg = `Level ${s.level}!`; s.msgT = 1.6; s.target = Math.round(s.target + 1200 + s.level * 400); s.moves = 20 + Math.min(10, s.level); sfx.play('win', 0.6); }
      else if (s.moves <= 0 && !s.over) { s.over = true; setTimeout(() => onEnd({ score: s.score, text: `Score ${s.score} · reached level ${s.level}` }), 1000); sfx.play('lose'); }
      setT((x) => x + 1);
      return;
    }
    s.chain++;
    const cells = blast(hit);
    const keep = new Map(make.map((m) => [m.i, m]));
    for (const i of cells) { if (keep.has(i)) continue; if (s.b[i]) s.b[i]!.pop = 1; }
    s.score += cells.size * 20 * s.chain;
    sfx.play(s.chain > 1 ? 'chime' : 'pop', 0.5);
    setTimeout(() => {
      for (const i of cells) { const m = keep.get(i); s.b[i] = m ? { ...fresh(m.t), sp: m.sp } : null; }
      // gravity
      for (let c = 0; c < N; c++) {
        let write = N - 1;
        for (let r = N - 1; r >= 0; r--) { const sw = s.b[r * N + c]; if (sw) { if (write !== r) { s.b[write * N + c] = sw; s.b[r * N + c] = null; sw.dy -= (write - r) * CELL; } write--; } }
        for (let r = write; r >= 0; r--) { const sw = fresh(); sw.dy = -(write + 1) * CELL - 20; s.b[r * N + c] = sw; }
      }
      setTimeout(resolve, 260);
    }, 180);
  };
  const trySwap = (i: number, j: number) => {
    if (s.busy || s.over || j < 0 || j >= N * N) return;
    if (Math.abs(i - j) === 1 && Math.floor(i / N) !== Math.floor(j / N)) return;
    const a = s.b[i]!, b = s.b[j]!;
    s.hint = []; s.idle = 0;
    // a rainbow sweet clears every sweet of the other's kind
    if (a.sp === 'rainbow' || b.sp === 'rainbow') {
      const kind = a.sp === 'rainbow' ? b.t : a.t, cells = new Set<number>([i, j]);
      s.b.forEach((x, k) => { if (x && x.t === kind) cells.add(k); });
      s.moves--; s.busy = true; s.chain = 1;
      for (const k of blast(cells)) if (s.b[k]) s.b[k]!.pop = 1;
      s.score += cells.size * 30; sfx.play('boom', 0.5);
      setTimeout(() => { for (const k of cells) s.b[k] = null; for (let c = 0; c < N; c++) { let write = N - 1; for (let r = N - 1; r >= 0; r--) { const sw = s.b[r * N + c]; if (sw) { if (write !== r) { s.b[write * N + c] = sw; s.b[r * N + c] = null; sw.dy -= (write - r) * CELL; } write--; } } for (let r = write; r >= 0; r--) { const sw = fresh(); sw.dy = -(write + 1) * CELL - 20; s.b[r * N + c] = sw; } } setTimeout(resolve, 260); }, 220);
      return;
    }
    s.b[i] = b; s.b[j] = a;
    const dx = (j % N) - (i % N), dy = Math.floor(j / N) - Math.floor(i / N);
    a.dx -= dx * CELL; a.dy -= dy * CELL; b.dx += dx * CELL; b.dy += dy * CELL;
    s.busy = true; sfx.play('whoosh', 0.3);
    setTimeout(() => {
      if (runs().hit.size) { s.moves--; resolve(); }
      else { s.b[i] = a; s.b[j] = b; a.dx += dx * CELL; a.dy += dy * CELL; b.dx -= dx * CELL; b.dy -= dy * CELL; sfx.play('error', 0.3); setTimeout(() => (s.busy = false), 160); }
    }, 170);
  };
  useEffect(() => {
    const el = ref.current!;
    const cell = (e: PointerEvent) => { const p = local(e, el, W, H), c = Math.floor((p.x - OX) / CELL), r = Math.floor((p.y - OY) / CELL); return r >= 0 && c >= 0 && r < N && c < N ? r * N + c : -1; };
    const dn = (e: PointerEvent) => { const i = cell(e); if (i < 0) return; const p = local(e, el, W, H); s.drag = { i, x: p.x, y: p.y }; };
    const mv = (e: PointerEvent) => {
      if (!s.drag) return;
      const p = local(e, el, W, H), dx = p.x - s.drag.x, dy = p.y - s.drag.y;
      if (Math.hypot(dx, dy) < CELL * 0.4) return;
      const i = s.drag.i; s.drag = null; s.sel = -1;
      trySwap(i, Math.abs(dx) > Math.abs(dy) ? i + Math.sign(dx) : i + Math.sign(dy) * N);
    };
    const up = (e: PointerEvent) => {
      if (!s.drag) return;
      const i = s.drag.i; s.drag = null;
      if (s.sel < 0) { s.sel = i; return; }
      const j = s.sel; s.sel = -1;
      if ([1, N].includes(Math.abs(i - j))) trySwap(j, i); else s.sel = i;
      void e;
    };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    return () => { el.removeEventListener('pointerdown', dn); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
  }, []);

  useLoop((dt) => {
    const c = cv.current;
    if (!c || !s.b.length) return;
    for (const sw of s.b) if (sw) { sw.dx *= Math.pow(0.0005, dt); sw.dy = sw.dy < 0 ? Math.min(0, sw.dy + 1100 * dt) : sw.dy * Math.pow(0.0005, dt); if (Math.abs(sw.dx) < 0.5) sw.dx = 0; if (sw.pop) sw.pop = Math.min(2, sw.pop + dt * 6); }
    if (!s.busy && !s.over) { s.idle += dt; if (s.idle > 6 && !s.hint.length) s.hint = findMove(); }
    if (s.msgT > 0) s.msgT -= dt;
    const g = c.g;
    g.fillStyle = '#0d1117'; g.fillRect(0, 0, W, H);
    text(g, `LEVEL ${s.level}`, OX, 30, 16, '#8b949e'); text(g, `MOVES ${s.moves}`, W - OX, 30, 16, '#e3b341', 'right');
    text(g, `${s.score}`, W / 2, 34, 26, '#e6edf3', 'center');
    g.fillStyle = '#21262d'; roundRect(g, OX, 52, W - 2 * OX, 14, 7); g.fill();
    g.fillStyle = '#3fb950'; roundRect(g, OX, 52, (W - 2 * OX) * Math.min(1, s.score / s.target), 14, 7); g.fill();
    text(g, `target ${s.target}`, W / 2, 90, 13, '#8b949e', 'center');
    g.fillStyle = '#2a1f14'; roundRect(g, OX - 6, OY - 6, N * CELL + 12, N * CELL + 12, 12); g.fill();
    for (let i = 0; i < N * N; i++) { const r = Math.floor(i / N), cc = i % N; g.fillStyle = (r + cc) % 2 ? '#3a2a1a' : '#33261a'; g.fillRect(OX + cc * CELL, OY + r * CELL, CELL, CELL); }
    g.save(); g.beginPath(); g.rect(OX, OY, N * CELL, N * CELL); g.clip();
    s.b.forEach((sw, i) => {
      if (!sw) return;
      const x = OX + (i % N) * CELL + CELL / 2 + sw.dx, y = OY + Math.floor(i / N) * CELL + CELL / 2 + sw.dy;
      if (i === s.sel) { g.fillStyle = 'rgba(227,179,65,.3)'; roundRect(g, x - CELL / 2 + 3, y - CELL / 2 + 3, CELL - 6, CELL - 6, 10); g.fill(); }
      if (s.hint.includes(i)) { g.strokeStyle = `rgba(255,255,255,${0.4 + 0.3 * Math.sin(performance.now() / 150)})`; g.lineWidth = 3; roundRect(g, x - CELL / 2 + 4, y - CELL / 2 + 4, CELL - 8, CELL - 8, 10); g.stroke(); }
      g.globalAlpha = sw.pop ? Math.max(0, 1 - sw.pop) : 1;
      drawSweet(g, sw.t, x, y, CELL * (sw.pop ? 1 + sw.pop * 0.4 : 1), sw.sp);
      g.globalAlpha = 1;
    });
    g.restore();
    text(g, NAMES.join(' · '), W / 2, H - 40, 11, '#6e7681', 'center');
    if (s.msgT > 0) text(g, s.msg, W / 2, OY + (N * CELL) / 2, 30, '#e3b341', 'center');
    if (s.over) { g.fillStyle = 'rgba(1,4,9,.6)'; g.fillRect(0, 0, W, H); text(g, 'OUT OF MOVES', W / 2, H / 2, 30, '#e6edf3', 'center'); }
  });
  return <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%' }} /></div>;
}

const game: ComponentGame = {
  kind: 'component',
  Component: MithaiMatch,
  rules: `## Goal
Swap neighbouring sweets to line up three or more of a kind. Reach the target score before you run out of moves to go up a level.

## Specials
- **Four in a line** makes a striped sweet that clears its whole row or column.
- **L or T shapes** make a wrapped sweet that bursts the 3×3 around it.
- **Five in a line** makes a thali sweet: swap it with any sweet to clear every sweet of that kind.

Drag a sweet towards its neighbour, or tap one and then the other. If you stop for a while, a possible move glows.

The sweets: laddoo, jalebi, barfi, gulab jamun, rasgulla and peda.`,
};
export default game;
