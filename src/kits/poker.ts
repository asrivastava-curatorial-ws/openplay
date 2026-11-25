/** Poker hand evaluation (5–7 cards) and quick Monte-Carlo equity for computer players. */
import { rankHi, suit, isJoker } from './cards';
import { combos } from '../core/util';

export const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Five aces'];
const B = 16;
const pack = (cat: number, ks: number[]) => ks.slice(0, 5).reduce((v, k, i) => v + k * Math.pow(B, 4 - i), cat * Math.pow(B, 5));
export const category = (v: number) => Math.floor(v / Math.pow(B, 5));

function straightTop(mask: number) {
  // bits 2..14, ace also counts as 1
  const m = mask | (mask & (1 << 14) ? 2 : 0);
  for (let top = 14; top >= 5; top--) {
    const need = 0b11111 << (top - 4);
    if ((m & need) === need) return top;
  }
  return 0;
}

/** strength of the best 5-card hand within 5–7 cards (higher is better) */
export function evalHand(cards: number[]): number {
  const cnt = new Array(15).fill(0);
  const bySuit: number[][] = [[], [], [], []];
  let mask = 0;
  for (const c of cards) { const r = rankHi(c); cnt[r]++; bySuit[suit(c)].push(r); mask |= 1 << r; }
  for (const sc of bySuit) if (sc.length >= 5) {
    let m = 0;
    sc.forEach((r) => (m |= 1 << r));
    const sf = straightTop(m);
    if (sf) return pack(8, [sf]);
  }
  const groups: [number, number][] = [];
  for (let r = 14; r >= 2; r--) if (cnt[r]) groups.push([cnt[r], r]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const ranksDesc = groups.map((g) => g[1]);
  if (groups[0][0] === 4) return pack(7, [groups[0][1], Math.max(...ranksDesc.filter((r) => r !== groups[0][1]))]);
  if (groups[0][0] === 3 && groups.length > 1 && groups[1][0] >= 2) return pack(6, [groups[0][1], groups[1][1]]);
  const fl = bySuit.find((sc) => sc.length >= 5);
  if (fl) return pack(5, fl.slice().sort((a, b) => b - a));
  const st = straightTop(mask);
  if (st) return pack(4, [st]);
  if (groups[0][0] === 3) return pack(3, [groups[0][1], ...ranksDesc.filter((r) => r !== groups[0][1])]);
  if (groups[0][0] === 2 && groups[1] && groups[1][0] === 2) { const kick = ranksDesc.filter((r) => r !== groups[0][1] && r !== groups[1][1]); return pack(2, [groups[0][1], groups[1][1], kick[0]]); }
  if (groups[0][0] === 2) return pack(1, [groups[0][1], ...ranksDesc.filter((r) => r !== groups[0][1])]);
  return pack(0, ranksDesc);
}

/** Omaha: exactly two hole cards and three from the board */
export function evalOmaha(hole: number[], board: number[]): number {
  let best = -1;
  if (board.length < 3) return evalHand([...hole, ...board]);
  for (const h of combos(hole, 2)) for (const b of combos(board, 3)) best = Math.max(best, evalHand([...h, ...b]));
  return best;
}

/** with a joker: try it as every card and keep the best (Pai Gow allows it as an Ace or to complete straights/flushes) */
export function evalWithJoker(cards: number[]): number {
  const j = cards.findIndex(isJoker);
  if (j < 0) return evalHand(cards);
  const rest = cards.filter((_, i) => i !== j);
  let best = -1;
  for (let f = 0; f < 52; f++) {
    if (rest.includes(f)) continue;
    const v = evalHand([...rest, f]);
    const cat = category(v);
    // joker counts only as an ace unless it completes a straight or flush
    if (cat !== 4 && cat !== 5 && cat !== 8 && rankHi(f) !== 14) continue;
    best = Math.max(best, v);
  }
  return best;
}

export const handName = (v: number) => CATS[category(v)];

/** probability of winning a showdown against `opps` random hands */
export function equity(hole: number[], board: number[], opps: number, known: number[], trials = 160, omaha = false): number {
  const used = new Set([...hole, ...board, ...known]);
  const deck: number[] = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  let win = 0;
  const holeN = omaha ? 4 : hole.length === 2 ? 2 : hole.length;
  for (let t = 0; t < trials; t++) {
    // partial shuffle
    const need = (5 - board.length) + opps * holeN;
    for (let i = 0; i < need && i < deck.length; i++) { const j = i + Math.floor(Math.random() * (deck.length - i)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    let k = 0;
    const b = board.concat(deck.slice(k, k + 5 - board.length)); k += 5 - board.length;
    const mine = omaha ? evalOmaha(hole, b) : evalHand([...hole, ...b]);
    let best = true, tie = false;
    for (let o = 0; o < opps; o++) {
      const oh = deck.slice(k, k + holeN); k += holeN;
      const v = omaha ? evalOmaha(oh, b) : evalHand([...oh, ...b]);
      if (v > mine) { best = false; break; }
      if (v === mine) tie = true;
    }
    if (best) win += tie ? 0.5 : 1;
  }
  return win / trials;
}
