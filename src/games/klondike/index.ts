import type { TurnGame, Action } from '../../core/types';
import { CH, CW, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { deck, isRed, rank, suit, SUITS } from '../../kits/cards';
import { colX, column, felt, fitStep, infoText, slot, widthFor } from '../../kits/solitaire';

interface Pile { d: number[]; u: number[] }
interface S { seed: number; stock: number[]; waste: number[]; f: number[][]; t: Pile[]; draw: number; moves: number; score: number; recycles: number }

const top = <T,>(a: T[]) => a[a.length - 1];

function canFound(card: number, f: number[]) {
  if (!f.length) return rank(card) === 1;
  const t = top(f);
  return suit(t) === suit(card) && rank(card) === rank(t) + 1;
}
function canTab(card: number, p: Pile) {
  if (!p.u.length && !p.d.length) return rank(card) === 13;
  const t = top(p.u);
  return t != null && isRed(t) !== isRed(card) && rank(card) === rank(t) - 1;
}
const won = (s: S) => s.f.every((f) => f.length === 13);

function moves(s: S): Action[] {
  const out: Action[] = [];
  if (s.stock.length || s.waste.length) out.push({ k: 'draw', path: ['stock'] });
  const srcs: { from: string; cards: number[] }[] = [];
  if (s.waste.length) srcs.push({ from: 'w', cards: [top(s.waste)] });
  s.t.forEach((p, i) => p.u.forEach((_, j) => srcs.push({ from: 't' + i, cards: p.u.slice(j) })));
  s.f.forEach((f, i) => f.length && srcs.push({ from: 'f' + i, cards: [top(f)] }));
  for (const src of srcs) {
    const c = src.cards[0];
    if (src.cards.length === 1 && !src.from.startsWith('f')) {
      s.f.forEach((f, i) => { if (canFound(c, f)) out.push({ k: 'mv', from: src.from, n: 1, to: 'f' + i, path: ['c' + c, 'f' + i], auto: true }); });
    }
    s.t.forEach((p, i) => {
      if ('t' + i === src.from) return;
      if (canTab(c, p)) out.push({ k: 'mv', from: src.from, n: src.cards.length, to: 't' + i, path: ['c' + c, 't' + i] });
    });
  }
  if (!s.stock.length && !s.waste.length && s.t.every((p) => !p.d.length) && !won(s)) out.push({ k: 'finish', path: ['@finish'], label: 'Auto-finish' });
  return out;
}

function take(s: S, from: string, n: number): number[] {
  if (from === 'w') return s.waste.splice(s.waste.length - n, n);
  const i = +from.slice(1);
  if (from[0] === 'f') return s.f[i].splice(s.f[i].length - n, n);
  const p = s.t[i];
  const cards = p.u.splice(p.u.length - n, n);
  if (!p.u.length && p.d.length) { p.u.push(p.d.pop()!); s.score += 5; }
  return cards;
}

function doMove(s: S, a: Action) {
  const cards = take(s, a.from, a.n);
  const i = +a.to.slice(1);
  if (a.to[0] === 'f') { s.f[i].push(...cards); s.score += a.from[0] === 'f' ? 0 : 10; }
  else { s.t[i].u.push(...cards); if (a.from === 'w') s.score += 5; if (a.from[0] === 'f') s.score = Math.max(0, s.score - 15); }
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move all 52 cards to the four foundations, building each suit up from Ace to King.

## Play
- In the seven columns, build down in alternating colours (red 6 on black 7).
- Move any face-up card together with the cards on top of it.
- Only a King (or a stack starting with a King) can go into an empty column.
- Tap the stock to turn over 1 or 3 cards. When it is empty, tap it again to reuse the waste pile.
- Drag cards, or tap a card and then tap where it should go. Double-tap sends a card to a foundation.

## Scoring
+10 for each card to a foundation, +5 for turning over a column card, +5 from waste to a column.`,
  options: [{ key: 'draw', label: 'Turn over', type: 'select', default: 1, choices: [{ value: 1, label: '1 card' }, { value: 3, label: '3 cards' }] }],
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, stock: [], waste: [], f: [[], [], [], []], t: [], draw: o.options.draw || 1, moves: 0, score: 0, recycles: 0 };
      const d = rng(s).shuffle(deck());
      for (let i = 0; i < 7; i++) s.t.push({ d: d.splice(0, i), u: d.splice(0, 1) });
      s.stock = d;
      return s;
    },
    toAct: (s) => (won(s) ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      if (a.k === 'draw') {
        if (s.stock.length) {
          const n = Math.min(s.draw, s.stock.length);
          for (let i = 0; i < n; i++) s.waste.push(s.stock.pop()!);
        } else {
          s.stock = s.waste.reverse();
          s.waste = [];
          s.recycles++;
          if (s.draw === 1) s.score = Math.max(0, s.score - 100);
        }
      } else if (a.k === 'mv') doMove(s, a);
      else if (a.k === 'finish') {
        let progress = true;
        while (progress) {
          progress = false;
          for (let i = 0; i < 7; i++) {
            const c = top(s.t[i].u);
            if (c == null) continue;
            const fi = s.f.findIndex((f) => canFound(c, f));
            if (fi >= 0) { doMove(s, { from: 't' + i, n: 1, to: 'f' + fi }); progress = true; }
          }
        }
      }
      return s;
    },
    result: (s) => (won(s) ? { winners: [0], scores: [s.score], text: `${s.moves} moves · score ${s.score}` } : null),
    status: (s) => `Score ${s.score} · ${s.moves} moves`,
    bot: (s) => {
      const L = moves(s);
      const pick = (f: (a: Action) => boolean) => L.find(f);
      return (
        pick((a) => a.k === 'finish') ||
        pick((a) => a.k === 'mv' && a.to[0] === 'f' && a.from[0] !== 'f') ||
        pick((a) => a.k === 'mv' && a.from[0] === 't' && s.t[+a.from.slice(1)].u.length === a.n && s.t[+a.from.slice(1)].d.length > 0) ||
        pick((a) => a.k === 'mv' && a.from === 'w' && a.to[0] === 't') ||
        pick((a) => a.k === 'draw') ||
        pick((a) => a.k === 'mv' && a.from[0] === 't' && a.to[0] === 't' && !(s.t[+a.from.slice(1)].u.length === a.n && !s.t[+a.from.slice(1)].d.length)) ||
        L[0]
      );
    },
  },
  scene: (s, ctx) => {
    const W = widthFor(7);
    const H = ctx.portrait ? 1300 : 800;
    const items: Item[] = [];
    const y0 = 24;
    // stock
    items.push(...slot('stock', colX(0), y0, s.waste.length ? '↻' : ''));
    s.stock.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: null, x: colX(0) - Math.floor(i / 8), y: y0 - Math.floor(i / 8), tgt: 'stock', top: i === s.stock.length - 1 }));
    // waste
    const fanN = s.draw === 3 ? Math.min(3, s.waste.length) : 1;
    s.waste.forEach((c, i) => {
      const fi = i - (s.waste.length - fanN);
      items.push({ k: 'card', id: 'c' + c, v: c, x: colX(1) + (fi > 0 ? fi * 26 : 0), y: y0 });
    });
    // foundations
    s.f.forEach((f, i) => {
      items.push(...slot('f' + i, colX(3 + i), y0, SUITS[[3, 2, 0, 1][i]]));
      f.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(3 + i), y: y0, tgt: 'f' + i, top: j === f.length - 1 }));
    });
    // tableau
    const ty = y0 + CH + 30;
    const maxUp = Math.max(...s.t.map((p) => p.u.length + p.d.length * 0.5));
    const up = fitStep(maxUp + 1, H - ty - 20, 34, 16);
    s.t.forEach((p, i) => {
      items.push(...slot('t' + i, colX(i), ty, 'K'));
      items.push(...column({ key: 't' + i, x: colX(i), y: ty, down: p.d, up: p.u, downStep: Math.min(16, up * 0.55), upStep: up, from: { x: colX(0), y: y0 } }));
    });
    items.push(infoText(W - 22, H - 14, `${s.stock.length} in stock`, 'end'));
    void CW;
    return { w: W, h: H, bg: felt(ctx.settings), items };
  },
};
export default game;
