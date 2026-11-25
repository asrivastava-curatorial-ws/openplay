import type { TurnGame, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { combos } from '../../core/util';
import { deck, isJoker, rankHi, sortHand } from '../../kits/cards';
import { category, evalWithJoker, handName } from '../../kits/poker';
import { badge, C, CW, TABLE, type Item } from '../../core/scene';

interface S { seed: number; chips: number; start: number; bet: number; hand: number[]; dealer: number[]; dealerLow: number[]; low: number[]; phase: 'bet' | 'set' | 'show' | 'over'; msg: string; rounds: number }

/** value of the two-card low hand on the same scale as five-card hands (pair beats high cards) */
function lowValue(cs: number[]) {
  const rs = cs.map((c) => (isJoker(c) ? 14 : rankHi(c))).sort((a, b) => b - a);
  const B = 16;
  return rs[0] === rs[1] ? 1 * B ** 5 + rs[0] * B ** 4 : rs[0] * B ** 4 + rs[1] * B ** 3;
}
const highValue = (cs: number[]) => evalWithJoker(cs);
const valid = (seven: number[], low: number[]) => highValue(seven.filter((c) => !low.includes(c))) > lowValue(low);

/** a reasonable "house way": strongest legal low hand that keeps the high hand at least as good as before */
function houseWay(seven: number[]): number[] {
  let best: number[] = [], bv = -Infinity;
  for (const low of combos(seven, 2)) {
    if (!valid(seven, low)) continue;
    const hv = highValue(seven.filter((c) => !low.includes(c)));
    const lv = lowValue(low);
    const lowPair = lv >= 16 ** 5;
    const score = category(hv) * 10 + (lowPair ? 6 + (lv / 16 ** 4 - 16) * 0.2 : (lv / 16 ** 4) * 0.35) + hv / 16 ** 6;
    if (score > bv) { bv = score; best = low; }
  }
  return best.length ? best : seven.slice(0, 2);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Split seven cards into a five-card **high hand** and a two-card **low hand** that both beat the dealer's. Play chips only.

## Rules
- The deck has 52 cards plus a joker, which counts as an Ace or completes a straight or flush.
- Your high hand must outrank your low hand. In the low hand only pairs and high cards count.
- Tap the two cards for your low hand, then **Set hands**.

## Results
Win both hands: you win your bet (minus 5% commission). Win one: push. Lose both — or tie both (ties go to the dealer): you lose your bet.`,
  engine: {
    setup: (o) => ({ seed: o.seed, chips: 1000, start: 1000, bet: 0, hand: [], dealer: [], dealerLow: [], low: [], phase: 'bet', msg: '', rounds: 0 }),
    toAct: (s) => (s.phase === 'bet' || s.phase === 'set' ? [0] : []),
    legal: (s) => {
      if (s.phase === 'bet') {
        const out: Action[] = [10, 25, 50, 100].filter((b) => b <= s.chips).map((b) => ({ k: 'bet', b, path: ['@b' + b], label: `Bet ${b}` }));
        out.push({ k: 'cash', path: ['@cash'], label: 'Cash out' });
        return out;
      }
      if (s.phase === 'set') return combos(s.hand.slice().sort((a, b) => a - b), 2).filter((low) => valid(s.hand, low)).map((low) => ({ k: 'set', low, path: [...low.map((c) => 'c' + c), '@set'], set: true, label: 'Set hands' }));
      return [];
    },
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      if (a.k === 'cash') { s.phase = 'over'; return s; }
      if (a.k === 'bet') {
        const d = rng(s).shuffle(deck(1, 1).slice(0, 53));
        s.bet = a.b; s.chips -= a.b;
        s.hand = sortHand(d.slice(0, 7));
        s.dealer = sortHand(d.slice(7, 14));
        s.low = []; s.dealerLow = [];
        s.phase = 'set'; s.msg = '';
        return s;
      }
      s.low = a.low;
      s.dealerLow = houseWay(s.dealer);
      const ph = highValue(s.hand.filter((c) => !s.low.includes(c))), pl = lowValue(s.low);
      const dh = highValue(s.dealer.filter((c) => !s.dealerLow.includes(c))), dl = lowValue(s.dealerLow);
      const wins = (ph > dh ? 1 : 0) + (pl > dl ? 1 : 0);
      const losses = (ph <= dh ? 1 : 0) + (pl <= dl ? 1 : 0);
      if (wins === 2) { const w = Math.floor(s.bet * 0.95); s.chips += s.bet + w; s.msg = `You win both hands: +${w}`; }
      else if (losses === 2) s.msg = `Dealer wins both: −${s.bet}`;
      else { s.chips += s.bet; s.msg = 'Push — one hand each'; }
      s.rounds++;
      s.phase = 'show';
      return s;
    },
    advance: (s0) => { const s: S = structuredClone(s0); s.phase = s.chips < 10 ? 'over' : 'bet'; return s; },
    pause: () => 4000,
    view: (s) => ({ ...s, dealer: s.phase === 'show' ? s.dealer : s.dealer.map(() => -1) }),
    result: (s) => (s.phase === 'over' ? { winners: s.chips > s.start ? [0] : [], scores: [s.chips], text: `${s.chips} chips after ${s.rounds} rounds` } : null),
    status: (s) => (s.phase === 'set' ? 'Pick two cards for the low hand' : `Chips ${s.chips}`),
    bot: (s) => {
      if (s.phase === 'bet') return { k: 'bet', b: 25, path: ['@b25'], label: 'Bet 25' };
      const low = houseWay(s.hand).slice().sort((a, b) => a - b);
      return { k: 'set', low, path: [...low.map((c) => 'c' + c), '@set'], set: true, label: 'Set hands' };
    },
  },
  scene: (v: any, ctx) => {
    const W = 1100, H = ctx.portrait ? 1100 : 800;
    const items: Item[] = [];
    const row = (cards: number[], low: number[], y: number, prefix: string) => {
      const high = cards.filter((c) => !low.includes(c));
      high.forEach((c, i) => items.push({ k: 'card', id: c < 0 ? prefix + i : 'c' + c, v: c < 0 ? null : c, x: 80 + i * (CW + 14), y, z: i }));
      low.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: W - 300 + i * (CW + 14), y, z: 10 + i }));
      if (low.length && cards.every((c) => c >= 0)) {
        items.push({ k: 'text', x: 80 + 2.5 * (CW + 14), y: y - 16, t: handName(highValue(high)), size: 20, fill: C.gold });
        items.push({ k: 'text', x: W - 300 + CW + 7, y: y - 16, t: lowValue(low) >= 16 ** 5 ? 'Pair' : 'High cards', size: 20, fill: C.gold });
      }
    };
    row(v.dealer, v.phase === 'show' ? v.dealerLow : [], 80, 'dh');
    items.push(...badge(W / 2, 46, 'Dealer', false));
    const mine: number[] = v.hand;
    row(mine, v.phase === 'show' ? v.low : [], 420, 'mh');
    items.push({ k: 'text', x: 80 + 2.5 * (CW + 14), y: 620, t: 'HIGH HAND (5)', size: 18, fill: C.muted });
    items.push({ k: 'text', x: W - 300 + CW + 7, y: 620, t: 'LOW HAND (2)', size: 18, fill: C.muted });
    items.push(...badge(W / 2, 680, `${ctx.names[0]} · ${v.chips} chips${v.bet && v.phase !== 'bet' ? ' · bet ' + v.bet : ''}`, ctx.acting.includes(0)));
    if (v.msg) items.push({ k: 'text', x: W / 2, y: 330, t: v.msg, size: 28, fill: C.fg });
    return { w: W, h: H, bg: TABLE[ctx.settings.table], items };
  },
};
export default game;
