/** Shared pieces for the logic puzzles: daily seeds, difficulty option, Latin-square helpers and a grid scene
 *  with given digits, player entries, pencil notes, cages and conflicts. */
import type { OptionDef, SceneCtx, Action } from '../core/types';
import { C, type Item, type Scene } from '../core/scene';

export const LEVELS = ['easy', 'medium', 'hard', 'expert'] as const;
export type Difficulty = (typeof LEVELS)[number];
export const levelOption = (def: Difficulty = 'medium', labels: Partial<Record<Difficulty, string>> = {}): OptionDef => ({
  key: 'level', label: 'Difficulty', type: 'select', default: def,
  choices: LEVELS.map((v) => ({ value: v, label: labels[v] || v[0].toUpperCase() + v.slice(1) })),
});
export const dailyOption: OptionDef = { key: 'daily', label: "Today's daily puzzle", type: 'toggle', default: false };

export function todayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
/** the same puzzle for everyone on a given day */
export function dailySeed(game: string, d = new Date()) {
  let h = 2166136261;
  for (const ch of game + ':' + todayKey(d)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h | 0;
}
export const pickSeed = (o: { seed: number; options: Record<string, any> }, game: string) => (o.options.daily ? dailySeed(game) : o.seed);

export function shuffleIn<T>(a: T[], f: () => number) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** random Latin square of order n (rows of a cyclic square, permuted) */
export function latin(n: number, f: () => number): number[] {
  const rows = shuffleIn([...Array(n).keys()], f), cols = shuffleIn([...Array(n).keys()], f), syms = shuffleIn([...Array(n).keys()], f);
  const g: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) g.push(syms[(rows[r] + cols[c]) % n] + 1);
  return g;
}

export interface Cage { cells: number[]; label: string }
export interface GridView {
  n: number;
  /** box size for sudoku-style thick lines (0 = none) */
  box: number;
  given: number[];
  vals: number[];
  notes?: number[][];
  sel?: number;
  conflicts?: Set<number>;
  cages?: Cage[];
  /** inequality marks between cells: [a, b, '<' | '>'] meaning value(a) < value(b) */
  ineq?: [number, number, string][];
  solved?: boolean;
  extra?: Item[];
  info?: string[];
  /** symbol to show instead of a number */
  sym?: (v: number) => string;
}

export function gridScene(v: GridView, ctx: SceneCtx): Scene {
  const n = v.n, gap = v.ineq?.length ? 26 : 0;
  const cell = Math.min(n <= 4 ? 120 : 96, Math.floor((ctx.portrait ? 720 : 760) / (n + (gap ? n * 0.3 : 0))));
  const step = cell + gap, B = n * step - gap;
  const ox = 20, oy = 20;
  const W = ctx.portrait ? B + 40 : B + 340, H = ctx.portrait ? B + 260 : Math.max(B + 40, 560);
  const items: Item[] = [{ k: 'rect', x: ox - 6, y: oy - 6, w: B + 12, h: B + 12, r: 10, fill: gap ? 'transparent' : '#161b22', stroke: gap ? undefined : '#8b949e', sw: 3 }];
  const pos = (i: number) => ({ x: ox + (i % n) * step, y: oy + Math.floor(i / n) * step });
  for (let i = 0; i < n * n; i++) {
    const p = pos(i), isGiven = v.given[i] > 0, val = isGiven ? v.given[i] : v.vals[i];
    const same = v.sel !== undefined && v.sel >= 0 && val && (v.given[v.sel] || v.vals[v.sel]) === val;
    items.push({ k: 'rect', id: isGiven ? undefined : 'c' + i, x: p.x + 1, y: p.y + 1, w: cell - 2, h: cell - 2, r: gap ? 8 : 2, fill: v.conflicts?.has(i) ? '#5a1e1e' : same ? '#1f3a5f' : isGiven ? '#21262d' : '#0d1117', stroke: gap ? '#8b949e' : undefined, sw: gap ? 2 : undefined, hl: 'none' });
    if (val) items.push({ k: 'text', x: p.x + cell / 2, y: p.y + cell * 0.66, t: v.sym ? v.sym(val) : String(val), size: cell * 0.5, fill: isGiven ? '#e6edf3' : v.conflicts?.has(i) ? '#ff7b72' : '#58a6ff', weight: isGiven ? 800 : 600, tgt: isGiven ? undefined : 'c' + i });
    else if (v.notes?.[i]?.length) {
      const k = Math.ceil(Math.sqrt(Math.max(n, 4)));
      for (const m of v.notes[i]) items.push({ k: 'text', x: p.x + (((m - 1) % k) + 0.5) * (cell / k), y: p.y + (Math.floor((m - 1) / k) + 0.75) * (cell / k), t: String(m), size: cell / (k + 1.2), fill: '#8b949e', tgt: 'c' + i });
    }
  }
  if (!gap) {
    for (let k = 1; k < n; k++) {
      const thick = v.box && k % v.box === 0;
      items.push({ k: 'line', x: ox + k * cell, y: oy, x2: ox + k * cell, y2: oy + B, stroke: thick ? '#c9d1d9' : '#30363d', sw: thick ? 3 : 1 });
      items.push({ k: 'line', x: ox, y: oy + k * cell, x2: ox + B, y2: oy + k * cell, stroke: thick ? '#c9d1d9' : '#30363d', sw: thick ? 3 : 1 });
    }
  }
  // cages: dashed outlines inset inside the cage border, joined across cells and around inner corners
  for (const cg of v.cages || []) {
    const set = new Set(cg.cells), d = 5, line = (x: number, y: number, x2: number, y2: number) => items.push({ k: 'line', x, y, x2, y2, stroke: '#d29922', sw: 1.6, dash: '4 3' });
    for (const i of cg.cells) {
      const p = pos(i), r = Math.floor(i / n), c = i % n, X = p.x, Y = p.y, E = cell;
      const has = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < n && cc < n && set.has(rr * n + cc);
      // end of an edge: inset if the cage stops, the cell border if it runs on, past it at an inner corner
      const end = (along: boolean, diag: boolean, inner: number, border: number, past: number) => (along ? (diag ? past : border) : inner);
      if (!has(r - 1, c)) line(end(has(r, c - 1), has(r - 1, c - 1), X + d, X, X - d), Y + d, end(has(r, c + 1), has(r - 1, c + 1), X + E - d, X + E, X + E + d), Y + d);
      if (!has(r + 1, c)) line(end(has(r, c - 1), has(r + 1, c - 1), X + d, X, X - d), Y + E - d, end(has(r, c + 1), has(r + 1, c + 1), X + E - d, X + E, X + E + d), Y + E - d);
      if (!has(r, c - 1)) line(X + d, end(has(r - 1, c), has(r - 1, c - 1), Y + d, Y, Y - d), X + d, end(has(r + 1, c), has(r + 1, c - 1), Y + E - d, Y + E, Y + E + d));
      if (!has(r, c + 1)) line(X + E - d, end(has(r - 1, c), has(r - 1, c + 1), Y + d, Y, Y - d), X + E - d, end(has(r + 1, c), has(r + 1, c + 1), Y + E - d, Y + E, Y + E + d));
    }
    const first = Math.min(...cg.cells), p = pos(first);
    items.push({ k: 'text', x: p.x + 8, y: p.y + 20, t: cg.label, size: Math.max(12, cell * 0.2), fill: '#d29922', anchor: 'start', weight: 800 });
  }
  for (const [a, b, sign] of v.ineq || []) {
    const pa = pos(a), pb = pos(b), horiz = Math.abs(a - b) === 1;
    const x = horiz ? Math.max(pa.x, pb.x) - gap / 2 : pa.x + cell / 2, y = horiz ? pa.y + cell / 2 : Math.max(pa.y, pb.y) - gap / 2;
    // chevron pointing at the smaller number (drawn as a path so no font is needed for ∧ ∨)
    const lt = (sign === '<') === (a < b), u = lt ? -1 : 1, d = horiz ? `M${-5 * u} -9L${5 * u} 0L${-5 * u} 9` : `M-9 ${-5 * u}L0 ${5 * u}L9 ${-5 * u}`;
    items.push({ k: 'path', x, y, d, stroke: '#d29922', sw: 3.5 });
  }
  if (v.extra) items.push(...v.extra);
  const px = ctx.portrait ? 30 : B + 70, py = ctx.portrait ? B + 70 : 40;
  (v.info || []).forEach((t, k) => items.push({ k: 'text', x: px, y: py + k * 30, t, size: 18, fill: k === 0 ? C.fg : C.muted, anchor: 'start', weight: k === 0 ? 800 : 500 }));
  return { w: W, h: H, items, banner: v.solved ? 'Solved!' : undefined };
}

/** cell actions for a number-entry puzzle: enter, erase, toggle notes */
export function entryActions(n: number, cells: number[], notes: boolean, max = n): Action[] {
  const out: Action[] = [];
  for (const i of cells) {
    for (let v = 1; v <= max; v++) out.push({ k: notes ? 'note' : 'set', i, v, path: ['c' + i, '@n' + v], label: String(v), btn: { ['@n' + v]: notes ? `✎${v}` : String(v) } });
    out.push({ k: 'set', i, v: 0, path: ['c' + i, '@erase'], label: 'Erase' });
  }
  out.push({ k: 'notes', path: ['@notes'], label: notes ? 'Notes: on' : 'Notes: off' });
  return out;
}

export const fmtMs = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
