import type { TurnGame, Action } from '../../core/types';
import { C } from '../../core/scene';
import type { Item } from '../../core/scene';
import { layout, note } from '../../kits/board';
import { fmtMs } from '../../kits/puzzle';

interface Board { cells: { x: number; y: number }[]; jumps: [number, number, number][]; start: number; centre: number; w: number; h: number; shape: 'round' | 'tri' }
interface S { b: string; pid: number[]; moves: number; start: number; end: number; last: number }

function cross(european: boolean): Board {
  const at: number[] = Array(49).fill(-1), cells: { x: number; y: number }[] = [];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
    if ((r >= 2 && r <= 4) || (c >= 2 && c <= 4) || (european && (r === 1 || r === 5) && (c === 1 || c === 5))) { at[r * 7 + c] = cells.length; cells.push({ x: 60 + c * 80, y: 60 + r * 80 }); }
  }
  const jumps: [number, number, number][] = [];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const r2 = r + 2 * dr, c2 = c + 2 * dc;
    if (r2 < 0 || c2 < 0 || r2 > 6 || c2 > 6) continue;
    const f = at[r * 7 + c], o = at[(r + dr) * 7 + c + dc], t = at[r2 * 7 + c2];
    if (f >= 0 && o >= 0 && t >= 0) jumps.push([f, o, t]);
  }
  // with the centre empty a single last peg is impossible on the European board, so start one hole above it
  return { cells, jumps, start: european ? at[2 * 7 + 3] : at[3 * 7 + 3], centre: at[3 * 7 + 3], w: 600, h: 600, shape: 'round' };
}
function triangle(): Board {
  const at = (r: number, c: number) => (r * (r + 1)) / 2 + c, cells: { x: number; y: number }[] = [], jumps: [number, number, number][] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++) cells.push({ x: 300 + (c - r / 2) * 110, y: 90 + r * 96 });
  for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++) for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) {
    const r2 = r + 2 * dr, c2 = c + 2 * dc;
    if (r2 < 0 || r2 > 4 || c2 < 0 || c2 > r2) continue;
    jumps.push([at(r, c), at(r + dr, c + dc), at(r2, c2)]);
  }
  return { cells, jumps, start: 0, centre: -1, w: 600, h: 540, shape: 'tri' };
}
const BOARDS: Record<string, Board> = { english: cross(false), european: cross(true), triangle: triangle() };
const NAMES: Record<string, string> = { english: 'English board (33 holes)', european: 'European board (37 holes)', triangle: 'Triangle (15 holes)' };

const pegsLeft = (s: S) => s.pid.filter((p) => p >= 0).length;
function legal(s: S): Action[] {
  const B = BOARDS[s.b], out: Action[] = [];
  for (const [f, o, t] of B.jumps) if (s.pid[f] >= 0 && s.pid[o] >= 0 && s.pid[t] < 0) out.push({ k: 'jump', f, o, t, path: ['h' + f, 'h' + t] });
  return out;
}

// ---- computer helper: depth-first search for a finish with one peg, remembering dead positions ----
const P2 = Array.from({ length: 40 }, (_, k) => 2 ** k);
const plans = new Map<string, number>();
/** jumps to a one-peg finish, or — if none turns up within the budget — to the fewest pegs seen */
function plan(b: string, pegs: boolean[]): number[] | null {
  const B = BOARDS[b], failed = new Set<number>(), path: number[] = [];
  let nodes = 0, left = pegs.filter(Boolean).length, key = 0, bestLeft = Infinity, best: number[] | null = null;
  pegs.forEach((p, i) => { if (p) key += P2[i]; });
  // on the English board aim for the classic finish in the centre hole
  const centre = b === 'english' ? B.centre : -1;
  const rec = (): boolean => {
    if (left === 1 && (centre < 0 || pegs[centre])) return true;
    if (++nodes > 250000) throw 0;
    if (failed.has(key)) return false;
    let moved = false;
    for (let j = 0; j < B.jumps.length; j++) {
      const [f, o, t] = B.jumps[j];
      if (!pegs[f] || !pegs[o] || pegs[t]) continue;
      moved = true;
      pegs[f] = pegs[o] = false; pegs[t] = true; key += P2[t] - P2[f] - P2[o]; left--; path.push(j);
      if (rec()) return true;
      pegs[f] = pegs[o] = true; pegs[t] = false; key -= P2[t] - P2[f] - P2[o]; left++; path.pop();
    }
    if (!moved && left < bestLeft) { bestLeft = left; best = path.slice(); }
    if (left === 1 && bestLeft > 1) { bestLeft = 1; best = path.slice(); }
    failed.add(key);
    return false;
  };
  try { if (rec()) return path; } catch { /* budget used up */ }
  return best;
}
/** when no one-peg finish is found quickly: keep pegs together and moves available */
function greedy(s: S, acts: Action[]) {
  const B = BOARDS[s.b];
  let best = acts[0], bv = -Infinity;
  for (const a of acts) {
    const peg = s.pid.map((p) => p >= 0);
    peg[a.f] = peg[a.o] = false; peg[a.t] = true;
    let mob = 0; const touched = new Set<number>();
    for (const [f, o, t] of B.jumps) if (peg[f] && peg[o] && !peg[t]) { mob++; touched.add(f); }
    const lonely = peg.filter((p, i) => p && !B.jumps.some(([f, o]) => f === i && peg[o])).length;
    const v = mob - 2 * lonely + touched.size * 0.5;
    if (v > bv) { bv = v; best = a; }
  }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Remove pegs by jumping until only one is left — on the English board, try to finish in the centre hole.

## How to play
Tap a peg, then an empty hole two places away in a straight line. The peg jumps over its neighbour, which is taken off the board.

The game ends when no jump is possible. Fewer pegs left is better: **1** is perfect, **2** excellent, **3** very good.

The triangle board also allows diagonal jumps. On the European board the hole above the centre starts empty, because from the centre a single last peg is impossible.`,
  options: [{ key: 'board', label: 'Board', type: 'select', default: 'english', choices: Object.keys(BOARDS).map((v) => ({ value: v, label: NAMES[v] })) }],
  workerBot: true,
  engine: {
    setup: (o) => { const b = BOARDS[o.options.board] ? o.options.board : 'english', B = BOARDS[b]; return { b, pid: B.cells.map((_, i) => (i === B.start ? -1 : i)), moves: 0, start: Date.now(), end: 0, last: -1 }; },
    toAct: (s) => (legal(s).length ? [0] : []),
    legal: (s) => legal(s),
    apply: (s0, a) => {
      const s: S = { ...s0, pid: s0.pid.slice(), moves: s0.moves + 1, last: a.t };
      s.pid[a.t] = s.pid[a.f]; s.pid[a.f] = -1; s.pid[a.o] = -1;
      if (!legal(s).length) s.end = Date.now();
      return s;
    },
    result: (s) => {
      if (legal(s).length) return null;
      const k = pegsLeft(s), B = BOARDS[s.b], centre = k === 1 && B.centre >= 0 && s.pid[B.centre] >= 0;
      const word = k === 1 ? (centre ? 'Perfect — one peg, in the centre!' : 'Perfect — one peg left!') : k === 2 ? 'Excellent — 2 pegs left.' : k === 3 ? 'Very good — 3 pegs left.' : k <= 5 ? `Good — ${k} pegs left.` : `${k} pegs left. Try to keep the pegs together.`;
      return { winners: k === 1 ? [0] : [], scores: [k], low: true, time: s.end - s.start, text: `${word} · ${fmtMs(s.end - s.start)}` };
    },
    status: (s) => `${pegsLeft(s)} pegs left`,
    bot: (s) => {
      const acts = legal(s), key = s.b + ':' + s.pid.map((p) => (p >= 0 ? 1 : 0)).join('');
      let j = plans.get(key);
      if (j === undefined) {
        if (plans.size > 20000) plans.clear();
        const p = plan(s.b, s.pid.map((x) => x >= 0));
        if (p) {
          // remember the whole line so later hints are instant
          const peg = s.pid.map((x) => x >= 0), B = BOARDS[s.b];
          for (const step of p) { plans.set(s.b + ':' + peg.map((x) => (x ? 1 : 0)).join(''), step); const [f, o, t] = B.jumps[step]; peg[f] = peg[o] = false; peg[t] = true; }
          j = p[0];
        }
      }
      if (j !== undefined) { const [f, o, t] = BOARDS[s.b].jumps[j]; const a = acts.find((x) => x.f === f && x.o === o && x.t === t); if (a) return a; }
      return greedy(s, acts);
    },
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const B = BOARDS[s.b], L = layout(ctx, B.w, B.h), ox = L.bx, oy = L.by;
    const items: Item[] = [];
    if (B.shape === 'round') items.push({ k: 'circle', x: ox + 300, y: oy + 300, r: 296, fill: '#5c3d24', stroke: '#3e2a17', sw: 6 }, { k: 'circle', x: ox + 300, y: oy + 300, r: 270, fill: 'none', stroke: '#7a5232', sw: 3 });
    else items.push({ k: 'poly', x: ox, y: oy, pts: [300, 10, 590, 520, 10, 520], fill: '#5c3d24', stroke: '#3e2a17', sw: 6 });
    B.cells.forEach((p, i) => {
      items.push({ k: 'circle', id: 'h' + i, x: ox + p.x, y: oy + p.y, r: 15, fill: '#2a1a0d', stroke: i === s.last ? C.gold : '#1a0f07', sw: i === s.last ? 4 : 2, hl: 'dot' });
      const id = s.pid[i];
      if (id >= 0) items.push({ k: 'piece', id: 'g' + id, x: ox + p.x, y: oy + p.y, r: 27, fill: '#4493f8', stroke: '#0d2a52', shape: 'marble', tgt: 'h' + i, top: true, z: 3 });
    });
    items.push(note(L, 0, `Pegs left: ${pegsLeft(s)}`, { fill: C.fg, size: 20 }), note(L, 1, NAMES[s.b]), note(L, 2, 'Tap a peg, then a hole'));
    return { w: L.W, h: L.H, items, banner: !legal(s).length ? (pegsLeft(s) === 1 ? 'One peg left!' : 'No more jumps') : undefined };
  },
};
export default game;
