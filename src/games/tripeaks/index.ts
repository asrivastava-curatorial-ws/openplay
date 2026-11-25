import type { TurnGame, Action } from '../../core/types';
import { CH, CW, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { deck, rank } from '../../kits/cards';
import { felt, infoText, slot } from '../../kits/solitaire';

interface S { seed: number; peaks: (number | null)[]; stock: number[]; waste: number[]; streak: number; score: number; moves: number }
const top = <T,>(a: T[]) => a[a.length - 1];

// 28 positions: row0 = 3 peaks (0-2), row1 = 6 (3-8), row2 = 9 (9-17), row3 = 10 (18-27)
const COVER: number[][] = (() => {
  const c: number[][] = Array.from({ length: 28 }, () => []);
  for (let k = 0; k < 3; k++) c[k] = [3 + 2 * k, 4 + 2 * k];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) c[3 + 2 * k + j] = [9 + 3 * k + j, 10 + 3 * k + j];
  for (let i = 0; i < 9; i++) c[9 + i] = [18 + i, 19 + i];
  return c;
})();
function pos(i: number): [number, number] {
  if (i < 3) return [3 * i + 1.5, 0];
  if (i < 9) { const k = Math.floor((i - 3) / 2), j = (i - 3) % 2; return [3 * k + 1 + j, 1]; }
  if (i < 18) return [i - 9 + 0.5, 2];
  return [i - 18, 3];
}
const open = (s: S, i: number) => s.peaks[i] != null && COVER[i].every((j) => s.peaks[j] == null);
const adj = (a: number, b: number) => { const d = Math.abs(rank(a) - rank(b)); return d === 1 || d === 12; };

function moves(s: S): Action[] {
  const out: Action[] = [];
  const w = top(s.waste);
  s.peaks.forEach((c, i) => { if (c != null && open(s, i) && adj(c, w)) out.push({ k: 'play', i, path: ['c' + c] }); });
  if (s.stock.length) out.push({ k: 'draw', path: ['stock'] });
  return out;
}
const left = (s: S) => s.peaks.filter((c) => c != null).length;

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Clear all three peaks by moving cards onto the waste pile.

## Play
- An uncovered card can go on the waste if it is one rank higher or lower. Ace and King connect.
- Long runs without touching the stock build a streak bonus.
- When stuck, tap the stock for a new waste card.

## Score
Each card scores 10 × your current streak. Clearing a peak adds 250, all three add 1000.`,
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, peaks: [], stock: [], waste: [], streak: 0, score: 0, moves: 0 };
      const d = rng(s).shuffle(deck());
      s.peaks = d.splice(0, 28);
      s.waste = [d.pop()!];
      s.stock = d;
      return s;
    },
    toAct: (s) => (left(s) === 0 || !moves(s).length ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      if (a.k === 'draw') { s.waste.push(s.stock.pop()!); s.streak = 0; s.score = Math.max(0, s.score - 5); }
      else {
        s.waste.push(s.peaks[a.i]!);
        s.peaks[a.i] = null;
        s.streak++;
        s.score += 10 * s.streak;
        if (a.i < 3) s.score += 250;
        if (left(s) === 0) s.score += 1000;
      }
      return s;
    },
    result: (s) => (left(s) === 0 ? { winners: [0], scores: [s.score], text: `Score ${s.score}` } : !moves(s).length ? { winners: [], scores: [s.score], text: `Score ${s.score} · ${left(s)} cards left` } : null),
    status: (s) => `Score ${s.score} · streak ${s.streak} · stock ${s.stock.length}`,
    bot: (s) => {
      const L = moves(s);
      const plays = L.filter((a) => a.k === 'play');
      if (!plays.length) return L[0];
      const chain = (st: S, depth: number): number => {
        if (!depth) return 0;
        let best = 0;
        for (const m of moves(st)) if (m.k === 'play') {
          const t = structuredClone(st);
          t.waste.push(t.peaks[m.i]!); t.peaks[m.i] = null;
          best = Math.max(best, 1 + chain(t, depth - 1));
        }
        return best;
      };
      return plays.map((a) => { const t = structuredClone(s); t.waste.push(t.peaks[a.i]!); t.peaks[a.i] = null; return { a, v: chain(t, 4) + (a.i < 9 ? 0.5 : 0) }; }).sort((x, y) => y.v - x.v)[0].a;
    },
  },
  scene: (s, ctx) => {
    const W = 1160, H = ctx.portrait ? 900 : 760;
    const items: Item[] = [];
    const ux = (W - 40 - CW) / 9, uy = CH * 0.52;
    s.peaks.forEach((c, i) => {
      if (c == null) return;
      const [px, py] = pos(i);
      const o = open(s, i);
      items.push({ k: 'card', id: 'c' + c, v: o ? c : null, x: 20 + px * ux, y: 20 + py * uy, z: py });
    });
    const by = 20 + 3 * uy + CH + 50;
    items.push(...slot('stock', W / 2 - 240, by));
    s.stock.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: null, x: W / 2 - 240 - Math.floor(i / 6), y: by - Math.floor(i / 6), tgt: 'stock', top: i === s.stock.length - 1 }));
    s.waste.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: W / 2 + 40, y: by, z: 2 + i }));
    items.push(infoText(W / 2 + 200, by + CH / 2, `Streak ${s.streak}`, 'start'));
    return { w: W, h: Math.max(H, by + CH + 40), bg: felt(ctx.settings), items };
  },
};
export default game;
