import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { roundRect, swipe, text, useCanvas, useKeys, useLoop } from '../../kits/arcade';

const COLS = 10, ROWS = 22, VIS = 20, CELL = 30;
const SHAPES: Record<string, [number, number][]> = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
const TYPES = 'IOTSZJL';
const COLOR: Record<string, string> = { I: '#58a6ff', O: '#d29922', T: '#db61a2', S: '#3fb950', Z: '#f85149', J: '#a371f7', L: '#39c5cf' };
const BOX: Record<string, number> = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 };
// SRS kicks (x right, y up) for rotation from state a to b, keyed "ab"
const K_JLSTZ: Record<string, number[][]> = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const K_I: Record<string, number[][]> = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

function cells(t: string, rot: number): [number, number][] {
  let c = SHAPES[t];
  const n = BOX[t];
  for (let i = 0; i < rot; i++) c = c.map(([x, y]) => [n - 1 - y, x] as [number, number]);
  return c;
}

interface Piece { t: string; r: number; x: number; y: number }

function Blockfall({ seed, sfx, onEnd, options }: GameProps) {
  const W = 470, H = 640;
  const { ref, cv } = useCanvas(W, H);
  const [hud, setHud] = useState({ paused: false });
  const st = useRef<any>(null);
  if (!st.current) {
    const r = rng({ seed });
    st.current = {
      r, board: Array.from({ length: ROWS }, () => Array(COLS).fill('')), bag: [] as string[], queue: [] as string[],
      cur: null as Piece | null, hold: '', canHold: true, score: 0, lines: 0, level: options.start || 1, grav: 0, lock: 0, resets: 0,
      clearing: [] as number[], clearT: 0, over: false, paused: false, das: { dir: 0, t: 0 }, soft: false, flash: 0,
    };
  }
  const s = st.current;

  const nextType = () => {
    if (!s.bag.length) s.bag = s.r.shuffle(TYPES.split(''));
    return s.bag.pop()!;
  };
  const fits = (p: Piece) => cells(p.t, p.r).every(([cx, cy]) => {
    const x = p.x + cx, y = p.y + cy;
    return x >= 0 && x < COLS && y < ROWS && (y < 0 || !s.board[y][x]);
  });
  const spawn = () => {
    while (s.queue.length < 4) s.queue.push(nextType());
    const t = s.queue.shift()!;
    const p: Piece = { t, r: 0, x: t === 'O' ? 3 : 3, y: t === 'I' ? 0 : 0 };
    s.cur = p;
    s.canHold = true;
    s.lock = 0; s.resets = 0; s.grav = 0;
    if (!fits(p)) { s.over = true; sfx.play('lose'); setTimeout(() => onEnd({ score: s.score, text: `${s.lines} lines · level ${s.level}` }), 600); }
  };
  if (!s.cur && !s.over) spawn();

  const move = (dx: number, dy: number) => {
    if (!s.cur) return false;
    const p = { ...s.cur, x: s.cur.x + dx, y: s.cur.y + dy };
    if (fits(p)) { s.cur = p; if (dx && s.lock > 0 && s.resets < 15) { s.lock = 0; s.resets++; } return true; }
    return false;
  };
  const rotate = (dir: 1 | -1) => {
    if (!s.cur || s.cur.t === 'O') return;
    const from = s.cur.r, to = (from + dir + 4) % 4;
    const kicks = (s.cur.t === 'I' ? K_I : K_JLSTZ)['' + from + to];
    for (const [kx, ky] of kicks) {
      const p = { ...s.cur, r: to, x: s.cur.x + kx, y: s.cur.y - ky };
      if (fits(p)) { s.cur = p; if (s.lock > 0 && s.resets < 15) { s.lock = 0; s.resets++; } sfx.play('tick', 0.5); return; }
    }
  };
  const ghostY = () => { if (!s.cur) return 0; let y = s.cur.y; while (fits({ ...s.cur, y: y + 1 })) y++; return y; };
  const lockPiece = () => {
    const p = s.cur!;
    for (const [cx, cy] of cells(p.t, p.r)) { if (p.y + cy < 0) { s.over = true; } else s.board[p.y + cy][p.x + cx] = p.t; }
    s.cur = null;
    sfx.play('thud', 0.6);
    const full = s.board.map((row: string[], i: number) => (row.every(Boolean) ? i : -1)).filter((i: number) => i >= 0);
    if (full.length) { s.clearing = full; s.clearT = 0.22; sfx.play(full.length === 4 ? 'chime' : 'pop'); }
    else if (s.over) { sfx.play('lose'); setTimeout(() => onEnd({ score: s.score }), 600); }
    else spawn();
  };
  const hardDrop = () => {
    if (!s.cur) return;
    const gy = ghostY();
    s.score += (gy - s.cur.y) * 2;
    s.cur.y = gy;
    lockPiece();
  };
  const hold = () => {
    if (!s.cur || !s.canHold) return;
    const t = s.cur.t;
    if (s.hold) { s.cur = { t: s.hold, r: 0, x: 3, y: 0 }; } else { s.cur = null; spawn(); }
    s.hold = t;
    s.canHold = false;
    sfx.play('whoosh', 0.4);
  };
  const togglePause = () => { s.paused = !s.paused; setHud({ paused: s.paused }); };

  const keys = useKeys((k) => {
    if (s.over) return;
    if (k === 'p' || k === 'P' || k === 'Escape') return togglePause();
    if (s.paused || s.clearing.length) return;
    if (k === 'ArrowLeft') { move(-1, 0); s.das = { dir: -1, t: -0.17 }; }
    else if (k === 'ArrowRight') { move(1, 0); s.das = { dir: 1, t: -0.17 }; }
    else if (k === 'ArrowUp' || k === 'x' || k === 'X') rotate(1);
    else if (k === 'z' || k === 'Z' || k === 'Control') rotate(-1);
    else if (k === ' ') hardDrop();
    else if (k === 'c' || k === 'C' || k === 'Shift') hold();
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return swipe(el, (d) => {
      if (s.over || s.paused) return;
      if (d === 'tap') rotate(1);
      else if (d === 'left') move(-1, 0);
      else if (d === 'right') move(1, 0);
      else if (d === 'down') hardDrop();
      else if (d === 'up') hold();
    });
  }, []);

  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    if (!s.over && !s.paused) {
      if (s.clearing.length) {
        s.clearT -= dt;
        if (s.clearT <= 0) {
          const n = s.clearing.length;
          s.board = s.board.filter((_: any, i: number) => !s.clearing.includes(i));
          while (s.board.length < ROWS) s.board.unshift(Array(COLS).fill(''));
          s.lines += n;
          s.score += [0, 100, 300, 500, 800][n] * s.level;
          s.level = Math.max(s.level, (options.start || 1) + Math.floor(s.lines / 10));
          s.clearing = [];
          if (s.over) onEnd({ score: s.score }); else spawn();
        }
      } else if (s.cur) {
        const k = keys.current;
        const dir = k.has('ArrowLeft') ? -1 : k.has('ArrowRight') ? 1 : 0;
        if (dir && dir === s.das.dir) { s.das.t += dt; while (s.das.t > 0.05) { s.das.t -= 0.05; move(dir, 0); } }
        const g = Math.pow(0.8 - (s.level - 1) * 0.007, s.level - 1);
        const soft = k.has('ArrowDown') || s.soft;
        s.grav += dt;
        const interval = soft ? Math.min(g, 0.035) : g;
        while (s.grav >= interval) {
          s.grav -= interval;
          if (move(0, 1)) { if (soft) s.score += 1; }
          else break;
        }
        if (!fits({ ...s.cur, y: s.cur.y + 1 })) { s.lock += dt; if (s.lock > 0.5) lockPiece(); }
        else s.lock = 0;
      }
    }
    draw(c.g);
  });

  const block = (g: CanvasRenderingContext2D, x: number, y: number, col: string, alpha = 1, size = CELL) => {
    g.globalAlpha = alpha;
    g.fillStyle = col;
    roundRect(g, x + 1, y + 1, size - 2, size - 2, size * 0.22);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)';
    roundRect(g, x + 4, y + 4, size - 8, (size - 8) * 0.4, size * 0.15);
    g.fill();
    g.globalAlpha = 1;
  };
  const mini = (g: CanvasRenderingContext2D, t: string, x: number, y: number) => {
    const sz = 18;
    const cs = cells(t, 0);
    const minX = Math.min(...cs.map((c) => c[0])), maxX = Math.max(...cs.map((c) => c[0]));
    const minY = Math.min(...cs.map((c) => c[1])), maxY = Math.max(...cs.map((c) => c[1]));
    const ox = x - ((maxX - minX + 1) * sz) / 2, oy = y - ((maxY - minY + 1) * sz) / 2;
    for (const [cx, cy] of cs) block(g, ox + (cx - minX) * sz, oy + (cy - minY) * sz, COLOR[t], 1, sz);
  };
  const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#0d1117';
    g.fillRect(0, 0, W, H);
    const bx = 12, by = 20;
    g.fillStyle = '#161b22';
    roundRect(g, bx - 4, by - 4, COLS * CELL + 8, VIS * CELL + 8, 10);
    g.fill();
    g.fillStyle = '#30363d';
    for (let r = 0; r < VIS; r++) for (let c = 0; c < COLS; c++) g.fillRect(bx + c * CELL + CELL / 2 - 1, by + r * CELL + CELL / 2 - 1, 2, 2);
    for (let r = 2; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const t = s.board[r][c];
      if (!t) continue;
      const flash = s.clearing.includes(r);
      block(g, bx + c * CELL, by + (r - 2) * CELL, flash ? '#ffffff' : COLOR[t]);
    }
    if (s.cur && !s.clearing.length) {
      const gy = ghostY();
      for (const [cx, cy] of cells(s.cur.t, s.cur.r)) if (gy + cy >= 2) block(g, bx + (s.cur.x + cx) * CELL, by + (gy + cy - 2) * CELL, COLOR[s.cur.t], 0.22);
      for (const [cx, cy] of cells(s.cur.t, s.cur.r)) if (s.cur.y + cy >= 2) block(g, bx + (s.cur.x + cx) * CELL, by + (s.cur.y + cy - 2) * CELL, COLOR[s.cur.t]);
    }
    const px = 336;
    text(g, 'NEXT', px, 34, 15, '#8b949e');
    s.queue.slice(0, 3).forEach((t: string, i: number) => mini(g, t, px + 56, 80 + i * 66));
    text(g, 'HOLD', px, 300, 15, '#8b949e');
    if (s.hold) { g.globalAlpha = s.canHold ? 1 : 0.4; mini(g, s.hold, px + 56, 346); g.globalAlpha = 1; }
    text(g, 'SCORE', px, 420, 15, '#8b949e');
    text(g, String(s.score), px, 446, 22, '#e6edf3');
    text(g, 'LINES', px, 490, 15, '#8b949e');
    text(g, String(s.lines), px, 516, 22, '#e6edf3');
    text(g, 'LEVEL', px, 560, 15, '#8b949e');
    text(g, String(s.level), px, 586, 22, '#3fb950');
    if (s.paused) {
      g.fillStyle = 'rgba(1,4,9,.7)';
      g.fillRect(bx, by, COLS * CELL, VIS * CELL);
      text(g, 'PAUSED', bx + (COLS * CELL) / 2, by + 280, 30, '#e6edf3', 'center');
    }
  };

  const btn = (label: string, f: () => void, aria: string) => (
    <button class="btn" aria-label={aria} onPointerDown={(e) => { e.preventDefault(); if (!s.over && !s.paused) f(); }}>{label}</button>
  );
  return (
    <>
      <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ width: `${W}px`, aspectRatio: `${W}/${H}` }} /></div>
      <div class="pad">
        {btn('◀', () => move(-1, 0), 'Left')}
        {btn('⟳', () => rotate(1), 'Rotate')}
        {btn('▶', () => move(1, 0), 'Right')}
        <button class="btn" aria-label="Soft drop" onPointerDown={(e) => { e.preventDefault(); s.soft = true; }} onPointerUp={() => (s.soft = false)} onPointerLeave={() => (s.soft = false)}>▼</button>
        {btn('⤓', hardDrop, 'Hard drop')}
        {btn('Hold', hold, 'Hold')}
        <button class="btn" onClick={togglePause}>{hud.paused ? 'Resume' : 'Pause'}</button>
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Blockfall,
  options: [{ key: 'start', label: 'Starting level', type: 'select', default: 1, choices: [1, 3, 5, 8, 10, 15].map((v) => ({ value: v, label: String(v) })) }],
  rules: `## Goal
Steer the falling blocks so they form complete rows. Full rows vanish and score points. The game ends when the stack reaches the top.

## Controls
- **Keyboard:** ← → move, ↑ or X rotate, Z rotate back, ↓ soft drop, Space hard drop, C hold, P pause.
- **Touch:** tap to rotate, swipe left/right to move, swipe down to drop, swipe up to hold — or use the buttons.

## Scoring
1 row 100 · 2 rows 300 · 3 rows 500 · 4 rows 800, multiplied by the level. The level rises every 10 rows and the blocks fall faster.`,
};
export default game;
