import type { TurnGame, Action } from '../../core/types';
import { CH, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { make, rank, suit } from '../../kits/cards';
import { colX, column, felt, fitStep, infoText, slot, widthFor } from '../../kits/solitaire';

interface Pile { d: number[]; u: number[] }
interface S { seed: number; t: Pile[]; stock: number[]; done: number[]; moves: number; score: number; suits: number }
const top = <T,>(a: T[]) => a[a.length - 1];

/** index in pile.u where the movable same-suit descending run starts */
function runStart(p: Pile) {
  let i = p.u.length - 1;
  while (i > 0 && suit(p.u[i - 1]) === suit(p.u[i]) && rank(p.u[i - 1]) === rank(p.u[i]) + 1) i--;
  return i;
}

function moves(s: S): Action[] {
  const out: Action[] = [];
  if (s.stock.length && s.t.every((p) => p.u.length || p.d.length)) out.push({ k: 'deal', path: ['stock'] });
  s.t.forEach((p, i) => {
    if (!p.u.length) return;
    for (let j = runStart(p); j < p.u.length; j++) {
      const c = p.u[j], n = p.u.length - j;
      s.t.forEach((q, k) => {
        if (k === i) return;
        const t = top(q.u);
        if (t == null ? !q.d.length : rank(t) === rank(c) + 1) {
          if (t == null && j === 0 && !p.d.length) return; // pointless whole-column shuffle
          out.push({ k: 'mv', from: i, n, to: k, path: ['c' + c, 't' + k] });
        }
      });
    }
  });
  return out;
}

function settle(s: S) {
  for (const p of s.t) {
    if (p.u.length >= 13) {
      const run = p.u.slice(-13);
      const ok = run.every((c, i) => suit(c) === suit(run[0]) && rank(c) === 13 - i);
      if (ok) { p.u.splice(-13); s.done.push(run[12]); s.score += 100; }
    }
    if (!p.u.length && p.d.length) p.u.push(p.d.pop()!);
  }
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Build eight complete runs from King down to Ace in one suit. Each finished run is cleared away.

## Play
- Move a card onto any card one rank higher, whatever its suit.
- Several cards can move together only when they form a run in one suit.
- Any card or suit-run can go into an empty column.
- Tap the stock to deal one new card onto every column (all columns must have at least one card).

## Levels
Play with 1 suit (easiest), 2 suits, or all 4 suits (hardest).`,
  options: [{ key: 'suits', label: 'Suits', type: 'select', default: 1, choices: [{ value: 1, label: '1 suit' }, { value: 2, label: '2 suits' }, { value: 4, label: '4 suits' }] }],
  engine: {
    setup: (o) => {
      const suits = o.options.suits || 1;
      const cards: number[] = [];
      for (let copy = 0; copy < 8; copy++) {
        const su = suits === 1 ? 3 : suits === 2 ? (copy % 2 ? 2 : 3) : copy % 4;
        for (let r = 1; r <= 13; r++) cards.push(make(su, r, copy));
      }
      const s: S = { seed: o.seed, t: [], stock: [], done: [], moves: 0, score: 500, suits };
      rng(s).shuffle(cards);
      for (let i = 0; i < 10; i++) {
        const n = i < 4 ? 6 : 5;
        const col = cards.splice(0, n);
        s.t.push({ d: col.slice(0, -1), u: col.slice(-1) });
      }
      s.stock = cards;
      return s;
    },
    toAct: (s) => (s.done.length === 8 ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      s.score = Math.max(0, s.score - 1);
      if (a.k === 'deal') for (const p of s.t) p.u.push(s.stock.pop()!);
      else s.t[a.to].u.push(...s.t[a.from].u.splice(s.t[a.from].u.length - a.n, a.n));
      settle(s);
      return s;
    },
    result: (s) => {
      if (s.done.length === 8) return { winners: [0], scores: [s.score], text: `Score ${s.score} in ${s.moves} moves` };
      if (!moves(s).length) return { winners: [], scores: [s.score], text: 'No more moves.' };
      return null;
    },
    status: (s) => `Score ${s.score} · ${s.done.length}/8 runs · ${s.stock.length / 10} deals left`,
    bot: (s) => {
      const L = moves(s);
      const val = (a: Action) => {
        if (a.k === 'deal') return -5;
        const p = s.t[a.from], q = s.t[a.to];
        const c = p.u[p.u.length - a.n];
        let v = 0;
        const t = top(q.u);
        if (t != null && suit(t) === suit(c)) v += 30;
        if (a.n === p.u.length && p.d.length) v += 25;
        if (t == null) v -= 15;
        if (a.n < p.u.length && suit(p.u[p.u.length - a.n - 1]) === suit(c) && rank(p.u[p.u.length - a.n - 1]) === rank(c) + 1) v -= 40;
        return v + a.n;
      };
      return L.slice().sort((x, y) => val(y) - val(x))[0];
    },
  },
  scene: (s, ctx) => {
    const W = widthFor(10), H = ctx.portrait ? 1500 : 820;
    const items: Item[] = [];
    const ty = 24;
    const longest = Math.max(...s.t.map((p) => p.u.length + p.d.length * 0.45));
    const up = fitStep(longest + 1, H - ty - CH - 60, 34, 12);
    s.t.forEach((p, i) => {
      items.push(...slot('t' + i, colX(i), ty));
      items.push(...column({ key: 't' + i, x: colX(i), y: ty, down: p.d, up: p.u, downStep: Math.min(14, up * 0.5), upStep: up, from: { x: colX(9), y: H - CH - 22 } }));
    });
    const by = H - CH - 22;
    s.done.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(0) + i * 26, y: by, z: 1 }));
    items.push(...slot('stock', colX(9), by));
    for (let i = 0; i < s.stock.length / 10; i++) items.push({ k: 'card', id: 'stk' + i, v: null, x: colX(9) - i * 18, y: by, tgt: 'stock', top: i === s.stock.length / 10 - 1, z: 2 + i });
    items.push(infoText(W / 2, by + CH / 2, `${s.done.length} of 8 runs`, 'middle'));
    return { w: W, h: H, bg: felt(ctx.settings), items };
  },
};
export default game;
