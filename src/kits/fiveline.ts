/** Shared engine for five-in-a-row games on a Go board: Gomoku and Ninuki (with pair captures).
 *  The computer player scores every 5-cell window and searches the most promising points. */
import { R } from '../core/rng';
import { think } from './search';

export interface FiveState {
  n: number; b: number[]; turn: number; last: number; moves: number; seed: number;
  /** stones captured by each player (Ninuki) */
  caps: number[];
  winner: number | null; line: number[] | null; draw: boolean;
  rule: 'free' | 'exact'; capture: boolean; capWin: number; tournament: boolean;
  lastCap: number[];
}

const WINDOWS = new Map<number, { all: number[][]; of: number[][] }>();
export function windows(n: number) {
  if (WINDOWS.has(n)) return WINDOWS.get(n)!;
  const all: number[][] = [];
  const of: number[][] = Array.from({ length: n * n }, () => []);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const w: number[] = [];
    for (let k = 0; k < 5; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || cc < 0 || rr >= n || cc >= n) break; w.push(rr * n + cc); }
    if (w.length === 5) { const id = all.length; all.push(w); w.forEach((i) => of[i].push(id)); }
  }
  const v = { all, of };
  WINDOWS.set(n, v);
  return v;
}

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** the run of `me` through cell i along each direction; returns the longest line (cells) */
function runs(b: number[], n: number, i: number) {
  const me = b[i], r0 = Math.floor(i / n), c0 = i % n, out: number[][] = [];
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const s of [1, -1]) {
      let r = r0 + dr * s, c = c0 + dc * s;
      while (r >= 0 && c >= 0 && r < n && c < n && b[r * n + c] === me) { cells.push(r * n + c); r += dr * s; c += dc * s; }
    }
    out.push(cells);
  }
  return out;
}

export function newFive(o: { n: number; seed: number; rule?: 'free' | 'exact'; capture?: boolean; capWin?: number; tournament?: boolean }): FiveState {
  return { n: o.n, b: Array(o.n * o.n).fill(0), turn: 0, last: -1, moves: 0, seed: o.seed, caps: [0, 0], winner: null, line: null, draw: false, rule: o.rule || 'free', capture: !!o.capture, capWin: o.capWin || 10, tournament: !!o.tournament, lastCap: [] };
}

export function legalPoints(s: FiveState): number[] {
  if (s.winner !== null || s.draw) return [];
  const c = Math.floor(s.n / 2) * s.n + Math.floor(s.n / 2);
  if (s.capture && s.moves === 0) return [c];
  const out: number[] = [];
  for (let i = 0; i < s.b.length; i++) {
    if (s.b[i]) continue;
    // Pente tournament rule: first player's second stone at least 3 points from the centre
    if (s.tournament && s.moves === 2) {
      const r = Math.floor(i / s.n) - Math.floor(s.n / 2), q = (i % s.n) - Math.floor(s.n / 2);
      if (Math.max(Math.abs(r), Math.abs(q)) < 3) continue;
    }
    out.push(i);
  }
  return out;
}

export function playFive(s0: FiveState, i: number): FiveState {
  const s: FiveState = { ...s0, b: s0.b.slice(), caps: s0.caps.slice(), lastCap: [] };
  const me = s.turn + 1, op = 3 - me, n = s.n;
  s.b[i] = me; s.last = i; s.moves++;
  if (s.capture) {
    const r0 = Math.floor(i / n), c0 = i % n;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1], [-1, 1]]) {
      const p = (k: number) => { const r = r0 + dr * k, c = c0 + dc * k; return r >= 0 && c >= 0 && r < n && c < n ? r * n + c : -1; };
      const a = p(1), b2 = p(2), d = p(3);
      if (a >= 0 && b2 >= 0 && d >= 0 && s.b[a] === op && s.b[b2] === op && s.b[d] === me) {
        s.b[a] = 0; s.b[b2] = 0; s.caps[s.turn] += 2; s.lastCap.push(a, b2);
      }
    }
    if (s.caps[s.turn] >= s.capWin) { s.winner = s.turn; s.line = null; return s; }
  }
  for (const cells of runs(s.b, n, i)) {
    if (cells.length === 5 || (cells.length > 5 && s.rule === 'free')) { s.winner = s.turn; s.line = cells; return s; }
  }
  if (s.b.every((x) => x)) { s.draw = true; return s; }
  s.turn = 1 - s.turn;
  return s;
}

const WT = [0, 2, 24, 320, 6000, 1_000_000];

function evalBoard(s: FiveState, me: number) {
  const { all } = windows(s.n);
  const op = 3 - me;
  let v = 0;
  for (const w of all) {
    let a = 0, b = 0;
    for (const i of w) { const x = s.b[i]; if (x === me) a++; else if (x === op) b++; }
    if (a && b) continue;
    if (a) v += WT[a];
    else if (b) v -= WT[b] * 1.15;
  }
  if (s.capture) v += (s.caps[me - 1] - s.caps[op - 1]) * 220 + (s.caps[me - 1] >= s.capWin - 2 ? 1500 : 0) - (s.caps[op - 1] >= s.capWin - 2 ? 1800 : 0);
  return v;
}

/** how good it is for `me` to play at i: own threats created + opponent threats blocked */
function pointValue(s: FiveState, i: number, me: number) {
  const { all, of } = windows(s.n);
  const op = 3 - me;
  let att = 0, def = 0;
  for (const id of of[i]) {
    let a = 0, b = 0;
    for (const j of all[id]) { const x = s.b[j]; if (x === me) a++; else if (x === op) b++; }
    if (!b) att += WT[a + 1] - WT[a];
    if (!a) def += WT[b + 1] - WT[b];
  }
  return att + def * 0.9;
}

function candidates(s: FiveState, k: number): number[] {
  const L = legalPoints(s);
  if (L.length <= 1 || s.moves === 0) return L.length ? [L.includes(Math.floor(s.b.length / 2)) ? Math.floor(s.b.length / 2) : L[0]] : [];
  const n = s.n, near = new Set<number>();
  for (let i = 0; i < s.b.length; i++) {
    if (!s.b[i]) continue;
    const r0 = Math.floor(i / n), c0 = i % n;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const r = r0 + dr, c = c0 + dc;
      if (r >= 0 && c >= 0 && r < n && c < n && !s.b[r * n + c]) near.add(r * n + c);
    }
  }
  const legal = new Set(L);
  let pts = [...near].filter((i) => legal.has(i));
  if (!pts.length) pts = L;
  const me = s.turn + 1;
  return pts.map((i) => ({ i, v: pointValue(s, i, me) })).sort((a, b) => b.v - a.v).slice(0, k).map((x) => x.i);
}

function nega(s: FiveState, depth: number, alpha: number, beta: number, end: number, ctr: { n: number; stop: boolean }): number {
  if (s.winner !== null) return s.winner === s.turn ? 1e7 : -1e7 - depth;
  if (s.draw) return 0;
  if (depth === 0) return evalBoard(s, s.turn + 1);
  if ((++ctr.n & 127) === 0 && performance.now() > end) ctr.stop = true;
  if (ctr.stop) return 0;
  let best = -Infinity;
  for (const i of candidates(s, depth >= 3 ? 8 : 6)) {
    const t = playFive(s, i);
    const v = t.winner !== null ? 1e7 + depth : -nega(t, depth - 1, -beta, -alpha, end, ctr);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta || ctr.stop) break;
  }
  return best === -Infinity ? evalBoard(s, s.turn + 1) : best;
}

export function botFive(s: FiveState, level: number): number {
  const cand = candidates(s, level === 1 ? 6 : 12);
  if (cand.length <= 1) return cand[0];
  const me = s.turn + 1;
  // immediate win, or block an immediate loss
  for (const i of cand) if (playFive(s, i).winner !== null) return i;
  if (level === 1) return R.chance(0.5) ? R.pick(cand.slice(0, 4)) : cand[0];
  const depth = level === 2 ? 2 : 4;
  const end = performance.now() + think(level === 2 ? 500 : 1800);
  const ctr = { n: 0, stop: false };
  let best = cand[0], bv = -Infinity;
  for (const i of cand) {
    const t = playFive(s, i);
    const v = -nega(t, depth - 1, -Infinity, -bv, end, ctr);
    if (ctr.stop) break;
    if (v > bv) { bv = v; best = i; }
  }
  void me;
  return best;
}

// ---------------------------------------------------------------- shared scene
import type { SceneCtx } from '../core/types';
import type { Item, Scene } from '../core/scene';
import { layout, lines, goStars, players, note } from './board';

export function fiveScene(s: FiveState, ctx: SceneCtx): Scene {
  const gap = s.n >= 19 ? 34 : s.n >= 15 ? 42 : 52;
  const g = lines({ rows: s.n, cols: s.n, gap, x: 0, y: 0, stars: goStars(s.n), occ: (i) => !!s.b[i], hl: 'none' });
  const L = layout(ctx, g.w, g.h);
  const items: Item[] = g.items.map((it) => ({ ...it, x: it.x + L.bx, y: it.y + L.by, ...(it.k === 'line' ? { x2: (it as any).x2 + L.bx, y2: (it as any).y2 + L.by } : {}) } as Item));
  s.b.forEach((v, i) => {
    if (!v) return;
    const p = g.at(i);
    items.push({ k: 'piece', id: 'st' + i, x: p.x + L.bx, y: p.y + L.by, r: gap * 0.46, shape: 'stone', fill: v === 1 ? 'black' : 'white', tgt: 'p' + i, hl: 'none', z: 3 });
  });
  if (s.last >= 0 && s.b[s.last]) { const p = g.at(s.last); items.push({ k: 'circle', x: p.x + L.bx, y: p.y + L.by, r: gap * 0.14, fill: s.b[s.last] === 1 ? '#f0f0f0' : '#222', z: 4 }); }
  for (const i of s.line || []) { const p = g.at(i); items.push({ k: 'circle', x: p.x + L.bx, y: p.y + L.by, r: gap * 0.2, fill: '#e5534b', z: 5 }); }
  const over = s.winner !== null || s.draw;
  items.push(...players(L, [0, 1].map((p) => ({
    name: ctx.names[p], active: !over && s.turn === p, extra: s.capture ? `${s.caps[p] / 2} pairs` : undefined, col: p ? '#e6edf3' : '#8b949e',
    swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: p ? '#f4f4f0' : '#1d1d1f', stroke: '#888', sw: 2, z: 52 } as Item,
  }))));
  if (!L.portrait) items.push(note(L, 0, `Move ${s.moves + 1}`));
  return { w: L.W, h: L.H, items };
}
