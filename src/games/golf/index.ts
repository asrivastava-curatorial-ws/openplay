import type { TurnGame, Action } from '../../core/types';
import { CH, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { deck, rank } from '../../kits/cards';
import { colX, felt, infoText, slot, widthFor } from '../../kits/solitaire';

interface S { seed: number; t: number[][]; stock: number[]; waste: number[]; wrap: boolean; kingStop: boolean; moves: number }
const top = <T,>(a: T[]) => a[a.length - 1];

function fits(c: number, on: number, wrap: boolean, kingStop: boolean) {
  const a = rank(c), b = rank(on);
  if (kingStop && b === 13) return false;
  if (Math.abs(a - b) === 1) return true;
  return wrap && ((a === 1 && b === 13) || (a === 13 && b === 1));
}

function moves(s: S): Action[] {
  const out: Action[] = [];
  const w = top(s.waste);
  s.t.forEach((col, i) => { const c = top(col); if (c != null && w != null && fits(c, w, s.wrap, s.kingStop)) out.push({ k: 'play', col: i, path: ['c' + c] }); });
  if (s.stock.length) out.push({ k: 'draw', path: ['stock'] });
  return out;
}
const left = (s: S) => s.t.reduce((n, c) => n + c.length, 0);

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move all 35 cards from the seven columns onto the waste pile.

## Play
- You may move the bottom card of any column onto the waste if it is one rank higher or lower (suits don't matter).
- When stuck, tap the stock to turn a new waste card.
- Classic rule: nothing may be played on a King. Options let you allow it and wrap Ace–King.

## Score
Like golf, lower is better: your score is the number of cards left in the columns.`,
  options: [
    { key: 'wrap', label: 'Ace and King connect', type: 'toggle', default: false },
    { key: 'kingStop', label: 'Nothing goes on a King', type: 'toggle', default: true },
  ],
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, t: [], stock: [], waste: [], wrap: !!o.options.wrap, kingStop: o.options.kingStop !== false, moves: 0 };
      const d = rng(s).shuffle(deck());
      for (let i = 0; i < 7; i++) s.t.push(d.splice(0, 5));
      s.waste = [d.pop()!];
      s.stock = d;
      return s;
    },
    toAct: (s) => (left(s) === 0 || !moves(s).length ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      if (a.k === 'draw') s.waste.push(s.stock.pop()!);
      else s.waste.push(s.t[a.col].pop()!);
      return s;
    },
    result: (s) => (left(s) === 0 ? { winners: [0], scores: [0], low: true, text: 'All columns cleared!' } : !moves(s).length ? { winners: [], scores: [left(s)], low: true, text: `Score ${left(s)} (cards left)` } : null),
    status: (s) => `${left(s)} cards left · stock ${s.stock.length}`,
    bot: (s) => {
      const L = moves(s);
      const plays = L.filter((a) => a.k === 'play');
      if (!plays.length) return L[0];
      // prefer the column that keeps another move available afterwards
      const score = (a: Action) => {
        const c = top(s.t[a.col]);
        const t = structuredClone(s);
        t.waste.push(t.t[a.col].pop()!);
        return moves(t).filter((m) => m.k === 'play').length * 10 + s.t[a.col].length - (rank(c) === 13 ? 5 : 0);
      };
      return plays.sort((a, b) => score(b) - score(a))[0];
    },
  },
  scene: (s, ctx) => {
    const W = widthFor(7), H = ctx.portrait ? 1100 : 760;
    const items: Item[] = [];
    const step = ctx.portrait ? 60 : 44;
    s.t.forEach((col, i) => col.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(i), y: 24 + j * step, z: j })));
    const by = 24 + 4 * step + CH + 50;
    items.push(...slot('stock', colX(1), by));
    s.stock.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: null, x: colX(1) - Math.floor(i / 6), y: by - Math.floor(i / 6), tgt: 'stock', top: i === s.stock.length - 1 }));
    s.waste.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(3) + Math.min(i, 30) * 4, y: by, z: 2 + i }));
    items.push(infoText(colX(1) + 50, by + CH + 28, `${s.stock.length} left`, 'middle'));
    return { w: W, h: Math.max(H, by + CH + 50), bg: felt(ctx.settings), items };
  },
};
export default game;
