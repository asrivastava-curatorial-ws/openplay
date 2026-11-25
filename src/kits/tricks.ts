/** Shared helpers for trick-taking games. */
import { rankHi, suit } from './cards';

export interface Play { p: number; c: number }
export const partner = (p: number) => (p + 2) % 4;
export const teamOf = (p: number) => p % 2;

export interface TrickRules {
  suitOf?: (c: number) => number;
  power?: (c: number) => number;
}
const dSuit = (c: number) => suit(c);
const dPow = (c: number) => rankHi(c);

/** does card c beat card w in a trick where `led` was led and `trump` is trumps (-1 = none) */
export function beats(c: number, w: number, led: number, trump: number, r: TrickRules = {}) {
  const S = r.suitOf || dSuit, P = r.power || dPow;
  const sc = S(c), sw = S(w);
  if (sc === sw) return P(c) > P(w);
  if (sc === trump) return true;
  return false;
}

export function winning(trick: Play[], trump: number, r: TrickRules = {}): Play {
  const S = r.suitOf || dSuit;
  const led = S(trick[0].c);
  let w = trick[0];
  for (const t of trick.slice(1)) if (beats(t.c, w.c, led, trump, r)) w = t;
  return w;
}

export function follow(hand: number[], trick: Play[], r: TrickRules = {}): number[] {
  if (!trick.length) return hand;
  const S = r.suitOf || dSuit;
  const led = S(trick[0].c);
  const f = hand.filter((c) => S(c) === led);
  return f.length ? f : hand;
}

/** generic card-play heuristic: win cheaply, help partner, discard low */
export function trickBot(o: { legal: number[]; trick: Play[]; me: number; trump: number; players: number; partners: boolean; wantWin?: boolean; rules?: TrickRules }): number {
  const S = o.rules?.suitOf || dSuit, P = o.rules?.power || dPow;
  const L = o.legal;
  const want = o.wantWin !== false;
  const val = (c: number) => P(c) + (S(c) === o.trump ? 100 : 0);
  const low = (a: number[]) => a.slice().sort((x, y) => val(x) - val(y))[0];
  const high = (a: number[]) => a.slice().sort((x, y) => val(y) - val(x))[0];
  if (!o.trick.length) {
    if (!want) return low(L);
    const nonTrump = L.filter((c) => S(c) !== o.trump);
    const pool = nonTrump.length ? nonTrump : L;
    const aces = pool.filter((c) => P(c) >= 14 || (o.rules?.power && P(c) === Math.max(...pool.filter((d) => S(d) === S(c)).map(P))));
    if (aces.length && Math.random() < 0.8) return high(aces);
    // low card from the longest side suit
    const bySuit = new Map<number, number[]>();
    pool.forEach((c) => bySuit.set(S(c), [...(bySuit.get(S(c)) || []), c]));
    const longest = [...bySuit.values()].sort((a, b) => b.length - a.length)[0];
    return low(longest);
  }
  const w = winning(o.trick, o.trump, o.rules);
  const led = S(o.trick[0].c);
  const partnerWins = o.partners && w.p === partner(o.me);
  const last = o.trick.length === o.players - 1;
  const winners = L.filter((c) => beats(c, w.c, led, o.trump, o.rules));
  if (!want) {
    const losers = L.filter((c) => !winners.includes(c));
    return losers.length ? high(losers) : low(L);
  }
  if (partnerWins && (last || val(w.c) >= 113 || P(w.c) >= 13)) {
    const nonWin = L.filter((c) => !winners.includes(c));
    return low(nonWin.length ? nonWin : L);
  }
  if (winners.length) {
    if (!last && S(winners[0]) === led) {
      // second/third hand: win with a high card only when worthwhile
      const top = high(winners);
      return o.trick.length >= 1 ? (P(top) >= 13 ? top : low(winners)) : low(winners);
    }
    return low(winners);
  }
  return low(L);
}

/** rough count of tricks a 13-card hand should take with `trump` as trumps */
export function estimateTricks(hand: number[], trump: number) {
  let t = 0;
  for (let su = 0; su < 4; su++) {
    const cs = hand.filter((c) => suit(c) === su).map(rankHi).sort((a, b) => b - a);
    const len = cs.length;
    if (cs.includes(14)) t += 1;
    if (cs.includes(13)) t += len >= 2 ? (cs.includes(14) ? 0.9 : 0.6) : 0.2;
    if (cs.includes(12)) t += len >= 3 ? 0.35 : 0.1;
    if (su === trump) { t += Math.max(0, len - 3) * 0.9; }
    else if (trump >= 0) {
      const tl = hand.filter((c) => suit(c) === trump).length;
      if (len === 0 && tl >= 2) t += 0.9;
      else if (len === 1 && tl >= 3) t += 0.5;
    }
  }
  return t;
}
