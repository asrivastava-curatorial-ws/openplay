import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { local, text, useCanvas, useKeys, useLoop } from '../../kits/arcade';

const W = 480, H = 720, R = 20, COLS = 11, ROWH = R * Math.sqrt(3), OX = (W - COLS * 2 * R) / 2, DANGER = 550, SX = W / 2, SY = 660;
const COL = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#4493f8', '#a371f7'];
const LEVEL: Record<string, { colours: number; rows: number; every: number }> = { easy: { colours: 4, rows: 5, every: 7 }, medium: { colours: 5, rows: 6, every: 6 }, hard: { colours: 6, rows: 7, every: 5 }, expert: { colours: 6, rows: 8, every: 4 } };

function BubbleBurst({ seed, sfx, onEnd, options }: GameProps) {
  const L = LEVEL[options.level] || LEVEL.medium;
  const { ref, cv } = useCanvas(W, H);
  const f = useRef(rng({ seed }).f).current;
  // grid[r][c] = colour index or -1; `par` flips when a row is pushed in from the top
  const s = useRef({ grid: [] as number[][], par: 0, cur: 0, next: 0, ang: -Math.PI / 2, fly: null as null | { x: number; y: number; vx: number; vy: number; c: number }, misses: 0, score: 0, board: 1, pops: [] as { x: number; y: number; c: number; t: number; vy: number }[], over: false, combo: 0, msg: '', msgT: 0 }).current;
  const [, setT] = useState(0);
  const width = (r: number) => ((r + s.par) % 2 ? COLS - 1 : COLS);
  const pos = (r: number, c: number) => ({ x: OX + R + c * 2 * R + ((r + s.par) % 2 ? R : 0), y: R + 4 + r * ROWH });
  const present = () => { const set = new Set<number>(); for (const row of s.grid) for (const v of row) if (v >= 0) set.add(v); return [...set]; };
  const pick = () => { const p = present(); return p.length ? p[Math.floor(f() * p.length)] : Math.floor(f() * L.colours); };
  const newRow = (r: number) => Array.from({ length: width(r) }, (_, c) => (c > 0 && f() < 0.45 ? -2 : Math.floor(f() * L.colours))).map((v, c, a) => (v === -2 ? a[c - 1] : v));
  const fill = (rows: number) => { s.grid = []; for (let r = 0; r < 16; r++) s.grid.push(r < rows ? newRow(r) : Array(width(r)).fill(-1)); };
  useEffect(() => { fill(L.rows); s.cur = pick(); s.next = pick(); }, []);

  const nbrs = (r: number, c: number) => {
    const odd = (r + s.par) % 2, d = odd ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    return d.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => rr >= 0 && rr < s.grid.length && cc >= 0 && cc < width(rr));
  };
  const shoot = () => { if (s.fly || s.over) return; s.fly = { x: SX, y: SY, vx: Math.cos(s.ang) * 15, vy: Math.sin(s.ang) * 15, c: s.cur }; s.cur = s.next; s.next = pick(); sfx.play('whoosh', 0.3); };
  const swap = () => { if (!s.fly) { [s.cur, s.next] = [s.next, s.cur]; sfx.play('click', 0.3); } };
  const keys = useKeys((k) => { if (k === ' ' || k === 'ArrowUp') shoot(); if (k === 'x' || k === 'X' || k === 'Shift') swap(); });
  useEffect(() => {
    const el = ref.current!;
    const aim = (e: PointerEvent) => { const p = local(e, el, W, H); s.ang = Math.max(-Math.PI + 0.12, Math.min(-0.12, Math.atan2(Math.min(p.y, SY - 10) - SY, p.x - SX))); };
    const up = (e: PointerEvent) => { const p = local(e, el, W, H); if (Math.hypot(p.x - (SX + 80), p.y - (SY + 18)) < 30) { swap(); return; } aim(e); shoot(); };
    el.addEventListener('pointermove', aim); el.addEventListener('pointerdown', aim); el.addEventListener('pointerup', up);
    return () => { el.removeEventListener('pointermove', aim); el.removeEventListener('pointerdown', aim); el.removeEventListener('pointerup', up); };
  }, []);

  const settle = (x: number, y: number, c: number) => {
    // the empty cell nearest to where the bubble stopped
    let best: [number, number] | null = null, bd = Infinity;
    for (let r = 0; r < s.grid.length; r++) for (let cc = 0; cc < width(r); cc++) {
      if (s.grid[r][cc] !== -1) continue;
      const p = pos(r, cc), d = Math.hypot(p.x - x, p.y - y);
      if (d < bd && (r === 0 || nbrs(r, cc).some(([a, b]) => s.grid[a][b] >= 0))) { bd = d; best = [r, cc]; }
    }
    if (!best) return;
    const [r0, c0] = best;
    s.grid[r0][c0] = c;
    // pop the group of three or more
    const group = [[r0, c0]], seen = new Set([r0 * 100 + c0]);
    for (let k = 0; k < group.length; k++) for (const [a, b] of nbrs(group[k][0], group[k][1])) if (!seen.has(a * 100 + b) && s.grid[a][b] === c) { seen.add(a * 100 + b); group.push([a, b]); }
    if (group.length >= 3) {
      s.combo++;
      for (const [a, b] of group) { const p = pos(a, b); s.pops.push({ ...p, c, t: 0.35, vy: 0 }); s.grid[a][b] = -1; }
      s.score += group.length * 10 * s.combo;
      // drop everything no longer hanging from the top
      const hang = new Set<number>(), q: number[][] = [];
      for (let cc = 0; cc < width(0); cc++) if (s.grid[0][cc] >= 0) { hang.add(cc); q.push([0, cc]); }
      for (let k = 0; k < q.length; k++) for (const [a, b] of nbrs(q[k][0], q[k][1])) if (s.grid[a][b] >= 0 && !hang.has(a * 100 + b)) { hang.add(a * 100 + b); q.push([a, b]); }
      let dropped = 0;
      for (let a = 0; a < s.grid.length; a++) for (let b = 0; b < width(a); b++) if (s.grid[a][b] >= 0 && !hang.has(a * 100 + b)) { const p = pos(a, b); s.pops.push({ ...p, c: s.grid[a][b], t: 1.2, vy: -2 }); s.grid[a][b] = -1; dropped++; }
      s.score += dropped * 20 * s.combo;
      sfx.play(dropped ? 'chime' : 'pop', 0.5);
      if (dropped >= 4) { s.msg = `${dropped} dropped!`; s.msgT = 1.2; }
    } else {
      s.combo = 0; s.misses++;
      sfx.play('thud', 0.3);
      if (s.misses >= L.every) {
        // a new row comes in from the top
        s.misses = 0; s.par ^= 1; s.grid.pop(); s.grid.unshift(newRow(0));
        for (let a = 1; a < s.grid.length; a++) s.grid[a] = Array.from({ length: width(a) }, (_, b) => s.grid[a][b] ?? -1);
        sfx.play('thud', 0.6);
      }
    }
    if (!present().length) {
      s.board++; s.score += 1000; s.msg = 'Board cleared!'; s.msgT = 1.6; sfx.play('win', 0.6);
      fill(Math.min(9, L.rows + s.board - 1)); s.cur = pick(); s.next = pick();
    }
    for (let a = 0; a < s.grid.length; a++) for (let b = 0; b < width(a); b++) if (s.grid[a][b] >= 0 && pos(a, b).y + R > DANGER) {
      s.over = true; sfx.play('lose');
      setTimeout(() => onEnd({ score: s.score, text: `Score ${s.score} · ${s.board - 1} board${s.board === 2 ? '' : 's'} cleared` }), 1200);
      setT((x) => x + 1); return;
    }
  };

  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    const k = keys.current;
    if (k.has('ArrowLeft')) s.ang = Math.max(-Math.PI + 0.12, s.ang - 2 * dt);
    if (k.has('ArrowRight')) s.ang = Math.min(-0.12, s.ang + 2 * dt);
    const b = s.fly;
    if (b) {
      for (let st = 0; st < 4 && s.fly; st++) {
        b.x += (b.vx * dt * 60) / 4; b.y += (b.vy * dt * 60) / 4;
        if (b.x < OX + R) { b.x = OX + R; b.vx = Math.abs(b.vx); sfx.play('tick', 0.2); }
        if (b.x > W - OX - R) { b.x = W - OX - R; b.vx = -Math.abs(b.vx); sfx.play('tick', 0.2); }
        let stop = b.y < R + 4;
        for (let r = 0; r < s.grid.length && !stop; r++) for (let cc = 0; cc < width(r); cc++) if (s.grid[r][cc] >= 0) { const p = pos(r, cc); if (Math.hypot(p.x - b.x, p.y - b.y) < 2 * R * 0.86) { stop = true; break; } }
        if (stop) { s.fly = null; settle(b.x, b.y, b.c); }
      }
    }
    for (const p of s.pops) { p.t -= dt; if (p.vy) { p.vy += 0.5; p.y += p.vy; } }
    s.pops = s.pops.filter((p) => p.t > 0);
    if (s.msgT > 0) s.msgT -= dt;
    draw(c.g);
  });

  const ball = (g: CanvasRenderingContext2D, x: number, y: number, c: number, r = R - 1) => {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.25, COL[c]); gr.addColorStop(1, COL[c] + 'aa');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.stroke();
  };
  const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#0d1117'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#161b22'; g.fillRect(OX, 0, W - 2 * OX, H);
    g.strokeStyle = 'rgba(248,81,73,.45)'; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(OX, DANGER); g.lineTo(W - OX, DANGER); g.stroke(); g.setLineDash([]);
    for (let r = 0; r < s.grid.length; r++) for (let cc = 0; cc < width(r); cc++) if (s.grid[r][cc] >= 0) { const p = pos(r, cc); ball(g, p.x, p.y, s.grid[r][cc]); }
    for (const p of s.pops) { g.globalAlpha = Math.min(1, p.t * 3); ball(g, p.x, p.y, p.c, p.vy ? R - 1 : (R - 1) * (1 + (0.35 - p.t) * 2)); } g.globalAlpha = 1;
    // aim guide with one bounce
    if (!s.over) {
      g.strokeStyle = 'rgba(230,237,243,.35)'; g.setLineDash([4, 8]); g.lineWidth = 2; g.beginPath();
      let x = SX, y = SY, vx = Math.cos(s.ang), vy = Math.sin(s.ang); g.moveTo(x, y);
      for (let k = 0; k < 2; k++) { const tw = vx < 0 ? (OX + R - x) / vx : (W - OX - R - x) / vx, tt = Math.min(tw, (R + 4 - y) / vy, 520); x += vx * tt; y += vy * tt; g.lineTo(x, y); vx = -vx; if (tt !== tw) break; }
      g.stroke(); g.setLineDash([]);
    }
    if (s.fly) ball(g, s.fly.x, s.fly.y, s.fly.c);
    g.fillStyle = '#30363d'; g.beginPath(); g.arc(SX, SY, 30, 0, 7); g.fill();
    if (!s.fly) ball(g, SX, SY, s.cur);
    ball(g, SX + 80, SY + 18, s.next, R - 6); text(g, 'next', SX + 80, SY + 50, 12, '#8b949e', 'center');
    text(g, `SCORE ${s.score}`, OX + 6, H - 36, 15, '#e6edf3');
    text(g, `${L.every - s.misses} shot${L.every - s.misses === 1 ? '' : 's'} to next row`, OX + 6, H - 16, 12, '#8b949e');
    if (s.msgT > 0) text(g, s.msg, W / 2, H / 2, 26, '#e3b341', 'center');
    if (s.over) { g.fillStyle = 'rgba(1,4,9,.6)'; g.fillRect(0, 0, W, H); text(g, 'GAME OVER', W / 2, H / 2, 32, '#e6edf3', 'center'); }
  };
  return <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%' }} /></div>;
}

const game: ComponentGame = {
  kind: 'component',
  Component: BubbleBurst,
  options: [{ key: 'level', label: 'Difficulty', type: 'select', default: 'medium', choices: [{ value: 'easy', label: 'Easy (4 colours)' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'expert', label: 'Expert' }] }],
  rules: `## Goal
Clear the bubbles before they reach the red line.

## How to play
Aim with the mouse or your finger and release to shoot (or ← → and **Space**). Bubbles bounce off the side walls. Join three or more of the same colour to pop them — bubbles left hanging fall for extra points.

Tap the small *next* bubble (or press **X**) to swap. Every few shots without a pop, a new row slides in from the top.`,
};
export default game;
