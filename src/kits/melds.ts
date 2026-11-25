/** Meld finding for rummy-style games: sets (same rank) and runs (same suit in sequence), with optional wild cards.
 *  Searches are exact (bitmask DP) for hands up to ~15 cards. */
import { rank, suit, isJoker } from './cards';

export interface MeldRules {
  wild?: (c: number) => boolean;
  /** A can follow K (Q-K-A) */
  aceHigh?: boolean;
  /** sets need different suits (needed with two decks) */
  distinctSuits?: boolean;
  maxSet?: number;
  minLen?: number;
}

export interface Meld { mask: number; run: boolean; pure: boolean; cards: number[] }

const natRank = (c: number) => rank(c);

/** all melds that can be formed from `hand` (indices into hand as bitmasks) */
export function allMelds(hand: number[], r: MeldRules = {}): Meld[] {
  const n = hand.length;
  const wild = (i: number) => !!r.wild?.(hand[i]) || isJoker(hand[i]);
  const minLen = r.minLen ?? 3, maxSet = r.maxSet ?? 4;
  const wilds = [...Array(n).keys()].filter(wild);
  const out: Meld[] = [];
  const seen = new Set<number>();
  const push = (idx: number[], run: boolean, pure: boolean) => {
    let m = 0;
    for (const i of idx) m |= 1 << i;
    if (seen.has(m * 4 + (run ? 2 : 0) + (pure ? 1 : 0))) return;
    seen.add(m * 4 + (run ? 2 : 0) + (pure ? 1 : 0));
    out.push({ mask: m, run, pure, cards: idx.map((i) => hand[i]) });
  };
  // runs: per suit, every window of ranks, each slot a natural (any copy) or a wild
  for (let su = 0; su < 4; su++) {
    const bySlot = new Map<number, number[]>();
    hand.forEach((c, i) => {
      if (isJoker(c) || suit(c) !== su) return;
      const rk = natRank(c);
      bySlot.set(rk, [...(bySlot.get(rk) || []), i]);
      if (rk === 1 && r.aceHigh) bySlot.set(14, [...(bySlot.get(14) || []), i]);
    });
    const top = r.aceHigh ? 14 : 13;
    for (let start = 1; start <= top - minLen + 1; start++) {
      // longer runs are covered by two shorter ones, so 7 is enough for searching
      for (let len = minLen; start + len - 1 <= top && len <= 7; len++) {
        // depth-first over slots choosing a natural or a wild
        // a wild-rank card placed at its own rank is a natural, so such a run stays pure
        const rec = (k: number, chosen: number[], usedW: number, naturals: number) => {
          if (k === len) { if (naturals >= 1) push(chosen, true, usedW === 0); return; }
          const rk = start + k;
          const nat = (bySlot.get(rk) || []).filter((i) => !chosen.includes(i));
          for (const i of nat.slice(0, 2)) rec(k + 1, [...chosen, i], usedW, naturals + 1);
          if (usedW < 2) for (const w of wilds) if (!chosen.includes(w)) rec(k + 1, [...chosen, w], usedW + 1, naturals);
        };
        rec(0, [], 0, 0);
      }
    }
  }
  // sets
  for (let rk = 1; rk <= 13; rk++) {
    const nat = [...Array(n).keys()].filter((i) => !isJoker(hand[i]) && natRank(hand[i]) === rk);
    const combos: number[][] = [];
    const rec = (start: number, cur: number[], suits: Set<number>) => {
      if (cur.length >= 1) combos.push(cur.slice());
      for (let k = start; k < nat.length; k++) {
        const su = suit(hand[nat[k]]);
        if (r.distinctSuits && suits.has(su)) continue;
        if (cur.length >= maxSet) break;
        cur.push(nat[k]); const ns = new Set(suits); ns.add(su);
        rec(k + 1, cur, ns);
        cur.pop();
      }
    };
    rec(0, [], new Set());
    for (const cmb of combos) {
      if (cmb.length >= minLen && cmb.length <= maxSet) push(cmb, false, true);
      const free = wilds.filter((w) => !cmb.includes(w));
      const pickW = (start: number, cur: number[]) => {
        if (cur.length && cmb.length + cur.length >= minLen) push([...cmb, ...cur], false, false);
        if (cmb.length + cur.length >= maxSet) return;
        for (let k = start; k < free.length; k++) pickW(k + 1, [...cur, free[k]]);
      };
      pickW(0, []);
    }
  }
  return out;
}

/** minimum deadwood value, choosing disjoint melds */
export function bestMelds(hand: number[], value: (c: number) => number, r: MeldRules = {}, filter?: (m: Meld) => boolean) {
  const melds = allMelds(hand, r).filter((m) => !filter || filter(m));
  const n = hand.length;
  const full = (1 << n) - 1;
  const memo = new Map<number, { dw: number; pick: number[] }>();
  const byLow: Meld[][] = Array.from({ length: n }, () => []);
  melds.forEach((m) => { for (let i = 0; i < n; i++) if (m.mask & (1 << i)) { byLow[i].push(m); break; } });
  const solve = (left: number): { dw: number; pick: number[] } => {
    if (!left) return { dw: 0, pick: [] };
    const hit = memo.get(left);
    if (hit) return hit;
    let i = 0;
    while (!(left & (1 << i))) i++;
    const rest = solve(left & ~(1 << i));
    let best = { dw: rest.dw + value(hand[i]), pick: rest.pick };
    for (const m of melds) {
      if (!(m.mask & (1 << i)) || (m.mask & left) !== m.mask) continue;
      const sub = solve(left & ~m.mask);
      if (sub.dw < best.dw) best = { dw: sub.dw, pick: [m.mask, ...sub.pick] };
    }
    memo.set(left, best);
    return best;
  };
  const res = solve(full);
  const used = res.pick.reduce((a, b) => a | b, 0);
  return {
    deadwood: res.dw,
    melds: res.pick.map((mask) => hand.filter((_, i) => mask & (1 << i))),
    rest: hand.filter((_, i) => !(used & (1 << i))),
  };
}

/** Indian rummy: can these cards be split entirely into melds with ≥2 runs, ≥1 pure run? */
export function validDeclaration(hand: number[], r: MeldRules): number[][] | null {
  const melds = allMelds(hand, r);
  const n = hand.length;
  const full = (1 << n) - 1;
  const fail = new Set<string>();
  const rec = (left: number, runs: number, pure: boolean, chosen: Meld[]): Meld[] | null => {
    if (!left) return runs >= 2 && pure ? chosen : null;
    const key = left + ':' + Math.min(runs, 2) + ':' + pure;
    if (fail.has(key)) return null;
    let i = 0;
    while (!(left & (1 << i))) i++;
    for (const m of melds) {
      if (!(m.mask & (1 << i)) || (m.mask & left) !== m.mask) continue;
      const got = rec(left & ~m.mask, runs + (m.run ? 1 : 0), pure || (m.run && m.pure), [...chosen, m]);
      if (got) return got;
    }
    fail.add(key);
    return null;
  };
  const got = rec(full, 0, false, []);
  return got ? got.map((m) => m.cards) : null;
}

/** Indian rummy penalty points for a losing hand (A K Q J = 10, number cards face value, jokers 0, max 80) */
export function indianPoints(hand: number[], r: MeldRules) {
  const val = (c: number) => (isJoker(c) || r.wild?.(c) ? 0 : rank(c) === 1 || rank(c) >= 11 ? 10 : rank(c));
  const all = hand.reduce((n, c) => n + val(c), 0);
  let best = all;
  const melds = allMelds(hand, r);
  if (melds.some((m) => m.run && m.pure)) {
    // with a pure run: runs count; sets count only when there is a second run
    const runsOnly = bestMelds(hand, val, r, (m) => m.run);
    best = Math.min(best, runsOnly.deadwood);
    const withSets = bestMelds(hand, val, r);
    const runsUsed = withSets.melds.filter((cs) => melds.find((m) => m.cards.length === cs.length && m.run && m.cards.every((c) => cs.includes(c)))).length;
    if (runsUsed >= 2) best = Math.min(best, withSets.deadwood);
  }
  return Math.min(80, best);
}

/** direct check of a complete group of cards (used for lay-offs onto table melds of any length) */
export function meldKind(cards: number[], r: MeldRules = {}): 'run' | 'set' | null {
  const minLen = r.minLen ?? 3, maxSet = r.maxSet ?? 4;
  if (cards.length < minLen) return null;
  const isW = (c: number) => isJoker(c) || !!r.wild?.(c);
  const nat = cards.filter((c) => !isW(c));
  const wild = cards.length - nat.length;
  if (!nat.length) return null;
  // set
  if (cards.length <= maxSet && nat.every((c) => rank(c) === rank(nat[0]))) {
    if (!r.distinctSuits || new Set(nat.map(suit)).size === nat.length) return 'set';
  }
  // run: same suit, distinct ranks, gaps filled by wilds
  if (nat.every((c) => suit(c) === suit(nat[0]))) {
    for (const hiAce of r.aceHigh ? [false, true] : [false]) {
      const rs = nat.map((c) => (hiAce && rank(c) === 1 ? 14 : rank(c))).sort((a, b) => a - b);
      if (new Set(rs).size !== rs.length) continue;
      const gaps = rs[rs.length - 1] - rs[0] + 1 - rs.length;
      if (gaps <= wild && rs[rs.length - 1] - rs[0] + 1 <= (hiAce ? 14 : 13)) return 'run';
    }
  }
  return null;
}
