import type { TurnGame, Action, Level } from '../../core/types';
import { C, type Item } from '../../core/scene';
import { R } from '../../core/rng';

interface S { b: number[]; turn: number; n: number; size: number; need: number; seed: number }
const LINES = new Map<string, number[][]>();
function lines(size: number, need: number) {
  const k = size + ':' + need;
  if (LINES.has(k)) return LINES.get(k)!;
  const out: number[][] = [];
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) for (const [dr, dc] of dirs) {
    const l: number[] = [];
    for (let i = 0; i < need; i++) {
      const rr = r + dr * i, cc = c + dc * i;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) break;
      l.push(rr * size + cc);
    }
    if (l.length === need) out.push(l);
  }
  LINES.set(k, out);
  return out;
}
function winner(s: S): { p: number; line: number[] } | null {
  for (const l of lines(s.size, s.need)) {
    const v = s.b[l[0]];
    if (v && l.every((i) => s.b[i] === v)) return { p: v - 1, line: l };
  }
  return null;
}
function score(s: S, me: number, depth: number, alpha: number, beta: number, turn: number): number {
  const w = winner(s);
  if (w) return w.p === me ? 100 - (s.n) : s.n - 100;
  if (s.n === s.b.length || depth === 0) return 0;
  let best = turn === me ? -1e9 : 1e9;
  for (let i = 0; i < s.b.length; i++) {
    if (s.b[i]) continue;
    s.b[i] = turn + 1; s.n++;
    const v = score(s, me, depth - 1, alpha, beta, 1 - turn);
    s.b[i] = 0; s.n--;
    if (turn === me) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (beta <= alpha) break;
  }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Get your marks in a row — across, down or diagonally.

## Play
- Players take turns placing X and O on empty squares.
- On the 3×3 board you need 3 in a row; on 4×4 you need 4; on 5×5 you need 4.
- If the board fills up with no line, the game is a draw.`,
  options: [{ key: 'size', label: 'Board', type: 'select', default: 3, choices: [{ value: 3, label: '3×3' }, { value: 4, label: '4×4' }, { value: 5, label: '5×5' }] }],
  engine: {
    setup: (o) => ({ b: Array(o.options.size * o.options.size).fill(0), turn: 0, n: 0, size: o.options.size || 3, need: o.options.size === 3 ? 3 : 4, seed: o.seed }),
    toAct: (s) => (winner(s) || s.n === s.b.length ? [] : [s.turn]),
    legal: (s) => s.b.map((v, i) => (v ? null : { i, path: ['c' + i] })).filter(Boolean) as Action[],
    apply: (s, a) => {
      const b = s.b.slice();
      b[a.i] = s.turn + 1;
      return { ...s, b, turn: 1 - s.turn, n: s.n + 1 };
    },
    result: (s) => {
      const w = winner(s);
      if (w) return { winners: [w.p] };
      if (s.n === s.b.length) return { winners: [], draw: true };
      return null;
    },
    bot: (s, seat, level: Level) => {
      const L = s.b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      const mk = (i: number) => ({ i, path: ['c' + i] });
      if (level === 1 && R.chance(0.7)) return mk(R.pick(L));
      for (const p of [seat, 1 - seat]) for (const i of L) {
        const t = { ...s, b: s.b.slice() };
        t.b[i] = p + 1;
        if (winner(t)) return mk(i);
      }
      if (level === 1) return mk(R.pick(L));
      const depth = s.size === 3 ? 9 : level === 3 ? 4 : 2;
      const work = { ...s, b: s.b.slice() };
      let best = -1e9, choice: number[] = [];
      for (const i of L) {
        work.b[i] = seat + 1; work.n++;
        const v = score(work, seat, depth, -1e9, 1e9, 1 - seat);
        work.b[i] = 0; work.n--;
        if (v > best) { best = v; choice = [i]; } else if (v === best) choice.push(i);
      }
      if (level === 2 && s.size === 3 && R.chance(0.25)) return mk(R.pick(L));
      return mk(R.pick(choice));
    },
  },
  scene: (s, ctx) => {
    const N = s.size, W = 600, cell = W / N, pad = 20;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: W + pad * 2, h: W + pad * 2, r: 18, fill: '#161b22', stroke: C.line }];
    const w = winner(s);
    for (let i = 0; i < N * N; i++) {
      const x = pad + (i % N) * cell, y = pad + Math.floor(i / N) * cell;
      items.push({ k: 'rect', id: 'c' + i, x: x + 6, y: y + 6, w: cell - 12, h: cell - 12, r: 10, fill: w && w.line.includes(i) ? '#23863655' : '#0d1117' });
      const v = s.b[i];
      const m = cell * 0.28, cx = x + cell / 2, cy = y + cell / 2;
      if (v === 1) items.push({ k: 'path', x: cx, y: cy, d: `M${-m} ${-m}L${m} ${m}M${m} ${-m}L${-m} ${m}`, stroke: '#58a6ff', sw: cell * 0.09 });
      if (v === 2) items.push({ k: 'circle', x: cx, y: cy, r: m, stroke: '#f0883e', sw: cell * 0.09 });
    }
    void ctx;
    return { w: W + pad * 2, h: W + pad * 2, items };
  },
};
export default game;
