import type { TurnGame, Action } from '../../core/types';
import { CH, CW, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { deck, rank } from '../../kits/cards';
import { felt, infoText, slot } from '../../kits/solitaire';

interface S { seed: number; pyr: (number | null)[]; stock: number[]; waste: number[]; gone: number[]; passes: number; maxPasses: number; moves: number }
const ROW = (i: number) => Math.floor((Math.sqrt(8 * i + 1) - 1) / 2); // index -> row
const START = (r: number) => (r * (r + 1)) / 2;
const top = <T,>(a: T[]) => a[a.length - 1];

function free(s: S, i: number) {
  if (s.pyr[i] == null) return false;
  const r = ROW(i);
  if (r === 6) return true;
  const k = i - START(r);
  const a = START(r + 1) + k;
  return s.pyr[a] == null && s.pyr[a + 1] == null;
}

function moves(s: S): Action[] {
  const out: Action[] = [];
  const avail: { c: number; where: string }[] = [];
  s.pyr.forEach((c, i) => { if (c != null && free(s, i)) avail.push({ c, where: 'p' + i }); });
  if (s.waste.length) avail.push({ c: top(s.waste), where: 'w' });
  for (const a of avail) if (rank(a.c) === 13) out.push({ k: 'rm', cards: [a.c], path: ['c' + a.c] });
  for (let i = 0; i < avail.length; i++) for (let j = i + 1; j < avail.length; j++) {
    if (rank(avail[i].c) + rank(avail[j].c) === 13) {
      const pair = [avail[i].c, avail[j].c].sort((x, y) => x - y);
      out.push({ k: 'rm', cards: pair, path: pair.map((c) => 'c' + c), set: true });
    }
  }
  if (s.stock.length) out.push({ k: 'draw', path: ['stock'] });
  else if (s.waste.length && s.passes < s.maxPasses) out.push({ k: 'recycle', path: ['stock'] });
  return out;
}

const cleared = (s: S) => s.pyr.every((c) => c == null);

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Clear the pyramid by removing pairs of cards that add up to 13.

## Play
- Ace = 1, Jack = 11, Queen = 12, King = 13. Kings are removed on their own.
- A pyramid card can be used only when no cards overlap it from the row below.
- Tap the stock to turn a card onto the waste pile; the top waste card can be paired too.
- Tap two cards to remove them. You may go through the stock again (see options).`,
  options: [{ key: 'passes', label: 'Extra passes through the stock', type: 'select', default: 2, choices: [{ value: 0, label: 'None' }, { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 99, label: 'Unlimited' }] }],
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, pyr: [], stock: [], waste: [], gone: [], passes: 0, maxPasses: o.options.passes ?? 2, moves: 0 };
      const d = rng(s).shuffle(deck());
      s.pyr = d.splice(0, 28);
      s.stock = d;
      return s;
    },
    toAct: (s) => (cleared(s) || !moves(s).length ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      if (a.k === 'draw') s.waste.push(s.stock.pop()!);
      else if (a.k === 'recycle') { s.stock = s.waste.reverse(); s.waste = []; s.passes++; }
      else for (const c of a.cards) {
        const i = s.pyr.indexOf(c);
        if (i >= 0) s.pyr[i] = null;
        else s.waste.pop();
        s.gone.push(c);
      }
      return s;
    },
    result: (s) => (cleared(s) ? { winners: [0], text: `Cleared in ${s.moves} moves` } : !moves(s).length ? { winners: [], text: `${s.pyr.filter((c) => c != null).length} cards left in the pyramid.` } : null),
    status: (s) => `${s.pyr.filter((c) => c != null).length} cards left · stock ${s.stock.length}`,
    bot: (s) => {
      const L = moves(s);
      const pyrCount = (a: Action) => (a.cards || []).filter((c: number) => s.pyr.includes(c)).length;
      return L.filter((a) => a.k === 'rm').sort((a, b) => pyrCount(b) - pyrCount(a))[0] || L[0];
    },
  },
  scene: (s, ctx) => {
    const W = 920, H = ctx.portrait ? 1100 : 760;
    const items: Item[] = [];
    const dx = 0.62 * CW + 52, dy = 0.42 * CH;
    for (let i = 0; i < 28; i++) {
      const r = ROW(i), k = i - START(r);
      const x = W / 2 - CW / 2 + (k - r / 2) * dx, y = 20 + r * dy;
      const c = s.pyr[i];
      if (c != null) items.push({ k: 'card', id: 'c' + c, v: c, x, y, z: r, dim: !free(s, i) });
    }
    const by = 20 + 6 * dy + CH + 40;
    items.push(...slot('stock', 60, by, s.passes < s.maxPasses && s.waste.length ? '↻' : ''));
    s.stock.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: null, x: 60 - Math.floor(i / 8), y: by - Math.floor(i / 8), tgt: 'stock', top: i === s.stock.length - 1 }));
    s.waste.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: 190, y: by, z: 2 + i }));
    s.gone.slice(-1).forEach((c) => items.push({ k: 'card', id: 'c' + c, v: c, x: W - 160, y: by, op: 0.5 }));
    items.push(infoText(W - 110, by + CH + 26, `${s.gone.length} removed`, 'middle'));
    return { w: W, h: Math.max(H, by + CH + 50), bg: felt(ctx.settings), items };
  },
};
export default game;
