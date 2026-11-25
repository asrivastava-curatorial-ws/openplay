import type { TurnGame, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, make, rank, sortHand } from '../../kits/cards';
import { table } from '../../kits/table';
import { C, CW, CH, relSeat, type Item } from '../../core/scene';

const MAID = make(3, 12); // the Queen of Spades stays unmatched (Queen of Clubs removed)
interface S { seed: number; n: number; hands: number[][]; out: number[]; turn: number; from: number; lastPair: number[]; loser: number }

function discardPairs(h: number[]) {
  const byRank = new Map<number, number[]>();
  h.forEach((c) => byRank.set(rank(c), [...(byRank.get(rank(c)) || []), c]));
  const keep: number[] = [], gone: number[] = [];
  for (const cs of byRank.values()) {
    const pairs = Math.floor(cs.length / 2) * 2;
    gone.push(...cs.slice(0, pairs));
    keep.push(...cs.slice(pairs));
  }
  return { keep, gone };
}
const active = (s: S) => [...Array(s.n).keys()].filter((p) => s.hands[p].length);
function nextActive(s: S, p: number) { for (let i = 1; i <= s.n; i++) { const q = (p + i) % s.n; if (s.hands[q].length) return q; } return p; }

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Don't be left holding the Old Maid — the unmatched Queen of Spades.

## Play
- One queen is taken out, all other cards are dealt, and everyone throws away their pairs.
- On your turn, pick a face-down card from the next player's hand. If it makes a pair, the pair is thrown away.
- Players who run out of cards are safe. The last player holding the Old Maid loses.`,
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, n: o.players, hands: [], out: [], turn: 0, from: 1, lastPair: [], loser: -1 };
      const d = rng(s).shuffle(deck(1, 0, (c) => c !== make(0, 12)));
      s.hands = Array.from({ length: s.n }, () => []);
      d.forEach((c, i) => s.hands[i % s.n].push(c));
      s.hands = s.hands.map((h) => sortHand(discardPairs(h).keep));
      s.turn = 0;
      if (!s.hands[0].length) s.turn = nextActive(s, 0);
      s.from = nextActive(s, s.turn);
      return s;
    },
    toAct: (s) => (active(s).length > 1 ? [s.turn] : []),
    legal: (s, p) => (p === s.turn && active(s).length > 1 ? s.hands[s.from].map((_, i) => ({ k: 'pick', i, path: [`h${s.from}_${i}`] })) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      const c = s.hands[s.from].splice(a.i, 1)[0];
      const { keep, gone } = discardPairs([...s.hands[p], c]);
      s.hands[p] = sortHand(keep);
      s.lastPair = gone;
      // the giver re-shuffles so positions can't be tracked
      rng(s).shuffle(s.hands[s.from]);
      if (active(s).length <= 1) { s.loser = active(s)[0] ?? -1; return s; }
      s.turn = s.hands[p].length ? nextActive(s, p) : nextActive(s, p);
      s.from = nextActive(s, s.turn);
      return s;
    },
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)) }),
    result: (s) => (active(s).length <= 1 ? { winners: [...Array(s.n).keys()].filter((p) => p !== s.loser), text: `${s.loser >= 0 ? 'The Old Maid stayed with player ' + (s.loser + 1) : ''}` } : null),
    status: (s, seat) => (s.turn === seat ? 'Pick a card from the highlighted hand' : ''),
    bot: (s) => { const i = R.int(s.hands[s.from].length); return { k: "pick", i, path: [`h${s.from}_${i}`] }; },
  },
  scene: (v: any, ctx) => {
    const t = table(ctx, { n: v.n, viewer: ctx.seat, hands: v.hands.map((h: any, i: number) => (i === v.from && i !== ctx.seat ? 0 : h)), tags: v.hands.map((h: any) => (typeof h === 'number' ? (h ? '' : 'safe') : h.length ? '' : 'safe')), info: ['Old Maid', 'Avoid the Q♠'] });
    // the hand being picked from is fanned out large in the middle
    if (v.from !== ctx.seat && typeof v.hands[v.from] === 'number') {
      const cnt = v.hands[v.from];
      const items: Item[] = [];
      const w = Math.min(t.w - 120, cnt * 70);
      for (let i = 0; i < cnt; i++) items.push({ k: 'card', id: `h${v.from}_${i}`, v: null, x: t.g.cx - w / 2 + (cnt > 1 ? (i * (w - CW)) / (cnt - 1) : (w - CW) / 2), y: t.g.cy - CH / 2 - 20, z: 20 + i });
      items.push({ k: 'text', x: t.g.cx, y: t.g.cy + CH / 2 + 10, t: `${ctx.names[v.from]}'s cards`, size: 18, fill: C.fg });
      t.items.push(...items);
    }
    v.lastPair.slice(-2).forEach((c: number, i: number) => t.items.push({ k: 'card', id: 'c' + c, v: c, x: 30 + i * 40, y: t.h - CH - 30 - (ctx.portrait ? 200 : 0), s: 0.7, op: 0.9 }));
    void relSeat; void CW;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items };
  },
};
export default game;
