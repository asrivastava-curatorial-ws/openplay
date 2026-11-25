import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { make, rank, suit, SUITS, SUIT_NAMES, isRed } from '../../kits/cards';
import { table } from '../../kits/table';
import { trickBot, winning, type Play, type TrickRules } from '../../kits/tricks';

// ranks used: 9,10,J,Q,K,A (two of each per suit). Order A 10 K Q J 9.
const POW: Record<number, number> = { 1: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
const RULES: TrickRules = { power: (c) => POW[rank(c)] };
const COUNTER = (c: number) => (rank(c) === 1 || rank(c) === 10 || rank(c) === 13 ? 10 : 0);
const sortPin = (h: number[]) => h.slice().sort((a, b) => [3, 2, 0, 1].indexOf(suit(a)) - [3, 2, 0, 1].indexOf(suit(b)) || POW[rank(b)] - POW[rank(a)]);

interface S {
  seed: number; dealer: number; hands: number[][]; phase: 'bid' | 'trump' | 'meld' | 'play' | 'trick' | 'hand' | 'over';
  turn: number; bid: number; bidder: number; out: boolean[]; trump: number; meld: number[]; meldText: string[];
  trick: Play[]; pts: number[]; tricksWon: number[]; score: number[]; target: number; last: number[] | null; winner: number; handNo: number;
}

export function meldOf(h: number[], t: number): { pts: number; parts: string[] } {
  const n = (r: number, su: number) => h.filter((c) => rank(c) === r && suit(c) === su).length;
  let pts = 0;
  const parts: string[] = [];
  const runs = Math.min(n(1, t), n(10, t), n(13, t), n(12, t), n(11, t));
  if (runs === 2) { pts += 1500; parts.push('double run'); } else if (runs === 1) { pts += 150; parts.push('run'); }
  const royal = Math.min(n(13, t), n(12, t)) - runs;
  if (royal > 0) { pts += 40 * royal; parts.push(`${royal}× royal marriage`); }
  for (let su = 0; su < 4; su++) if (su !== t) { const m = Math.min(n(13, su), n(12, su)); if (m) { pts += 20 * m; parts.push(`${m}× marriage ${SUITS[su]}`); } }
  const dix = n(9, t);
  if (dix) { pts += 10 * dix; parts.push(`${dix}× dix`); }
  const around: [number, number, number, string][] = [[1, 100, 1000, 'aces'], [13, 80, 800, 'kings'], [12, 60, 600, 'queens'], [11, 40, 400, 'jacks']];
  for (const [r, one, two, name] of around) {
    const m = Math.min(...[0, 1, 2, 3].map((su) => n(r, su)));
    if (m === 2) { pts += two; parts.push(`double ${name} around`); } else if (m === 1) { pts += one; parts.push(`${name} around`); }
  }
  const pin = Math.min(n(12, 3), n(11, 1));
  if (pin === 2) { pts += 300; parts.push('double pinochle'); } else if (pin === 1) { pts += 40; parts.push('pinochle'); }
  return { pts, parts };
}

function legalPin(hand: number[], trick: Play[], trump: number) {
  if (!trick.length) return hand;
  const led = suit(trick[0].c);
  const w = winning(trick, trump, RULES);
  const fol = hand.filter((c) => suit(c) === led);
  if (fol.length) {
    if (suit(w.c) === led) { const hi = fol.filter((c) => POW[rank(c)] > POW[rank(w.c)]); return hi.length ? hi : fol; }
    return fol;
  }
  const tr = hand.filter((c) => suit(c) === trump);
  if (tr.length) {
    if (suit(w.c) === trump) { const over = tr.filter((c) => POW[rank(c)] > POW[rank(w.c)]); return over.length ? over : tr; }
    return tr;
  }
  return hand;
}

function deal(s: S) {
  const cards: number[] = [];
  for (let su = 0; su < 4; su++) for (const r of [9, 10, 11, 12, 13, 1]) for (let cp = 0; cp < 2; cp++) cards.push(make(su, r, cp));
  rng(s).shuffle(cards);
  s.hands = [0, 1, 2, 3].map((i) => sortPin(cards.slice(i * 12, i * 12 + 12)));
  s.phase = 'bid'; s.turn = (s.dealer + 1) % 4; s.bid = 0; s.bidder = -1; s.out = [false, false, false, false];
  s.trump = -1; s.meld = [0, 0]; s.meldText = ['', '', '', '']; s.trick = []; s.pts = [0, 0]; s.tricksWon = [0, 0];
}

function bestTrump(h: number[]) {
  let best = 0, bv = -1;
  for (let su = 0; su < 4; su++) { const v = meldOf(h, su).pts + h.filter((c) => suit(c) === su).length * 25 + h.filter((c) => suit(c) === su && rank(c) === 1).length * 15; if (v > bv) { bv = v; best = su; } }
  return best;
}
function estimate(h: number[]) {
  const t = bestTrump(h);
  const aces = h.filter((c) => rank(c) === 1).length;
  const tl = h.filter((c) => suit(c) === t).length;
  return meldOf(h, t).pts + aces * 18 + Math.max(0, tl - 3) * 20 + 80;
}

const nextIn = (s: S, p: number) => { let q = (p + 1) % 4; for (let i = 0; i < 4 && s.out[q]; i++) q = (q + 1) % 4; return q; };

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Partnership pinochle with a 48-card deck (two each of 9, 10, J, Q, K, A in every suit). First team to 1,500 points wins.

## Bidding
Starting left of the dealer, bid at least 250 (in steps of 10) or pass for the rest of the auction. The highest bidder names trumps.

## Meld
Each player's combinations score automatically: run (A-10-K-Q-J of trumps) 150, royal marriage 40, marriage 20, dix (9 of trumps) 10, aces around 100, kings 80, queens 60, jacks 40, pinochle (Q♠ + J♦) 40 — doubled sets score much more.

## Play
- Card order is A, 10, K, Q, J, 9. Follow suit and **beat the winning card if you can**. If you can't follow, you must trump (and over-trump) when possible.
- Aces, tens and kings are worth 10 each, and the last trick is worth 10.

## Scoring
A team keeps its meld only if it wins at least one trick. The bidding team must reach its bid with meld + trick points, or it loses the bid.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 1500, choices: [{ value: 1000, label: '1000' }, { value: 1500, label: '1500' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 3, hands: [], phase: 'bid', turn: 0, bid: 0, bidder: -1, out: [], trump: -1, meld: [0, 0], meldText: [], trick: [], pts: [0, 0], tricksWon: [0, 0], score: [0, 0], target: o.options.target || 1500, last: null, winner: -1, handNo: 1 }; deal(s); return s; },
    toAct: (s) => (['bid', 'trump', 'play'].includes(s.phase) ? [s.turn] : []),
    legal: (s, p) => {
      if (p !== s.turn) return [];
      if (s.phase === 'bid') {
        const min = Math.max(250, s.bid + 10);
        const out: Action[] = [];
        for (let b = min; b <= min + 90; b += 10) out.push({ k: 'bid', b, path: ['@b' + b], label: String(b) });
        const forced = s.out.filter((x) => x).length === 3 && s.bidder < 0;
        if (!forced) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
        return out;
      }
      if (s.phase === 'trump') return [0, 1, 2, 3].map((su) => ({ k: 'trump', su, path: ['@t' + su], label: `${SUITS[su]} ${SUIT_NAMES[su]}` }));
      if (s.phase === 'play') return legalPin(s.hands[p], s.trick, s.trump).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'bid') { s.bid = a.b; s.bidder = p; }
      else if (a.k === 'pass') s.out[p] = true;
      if (s.phase === 'bid') {
        const active = [0, 1, 2, 3].filter((i) => !s.out[i]);
        if (active.length === 1 && s.bidder === active[0]) { s.phase = 'trump'; s.turn = s.bidder; }
        else s.turn = nextIn(s, p);
        return s;
      }
      if (a.k === 'trump') {
        s.trump = a.su;
        for (let i = 0; i < 4; i++) { const m = meldOf(s.hands[i], s.trump); s.meld[i % 2] += m.pts; s.meldText[i] = m.parts.join(', ') || 'no meld'; }
        s.phase = 'meld';
        return s;
      }
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.trick.push({ p, c: a.c });
      if (s.trick.length === 4) { s.phase = 'trick'; s.winner = winning(s.trick, s.trump, RULES).p; } else s.turn = (p + 1) % 4;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'meld') { s.phase = 'play'; s.turn = s.bidder; return s; }
      if (s.phase === 'trick') {
        const t = s.winner % 2;
        s.pts[t] += s.trick.reduce((n, x) => n + COUNTER(x.c), 0);
        s.tricksWon[t]++;
        s.turn = s.winner; s.trick = []; s.winner = -1;
        if (s.hands.every((h) => !h.length)) {
          s.pts[t] += 10;
          const bt = s.bidder % 2;
          const res = [0, 0];
          for (const team of [0, 1]) {
            const meld = s.tricksWon[team] > 0 ? s.meld[team] : 0;
            const total = meld + s.pts[team];
            res[team] = team === bt ? (total >= s.bid ? total : -s.bid) : total;
          }
          s.last = res; s.phase = 'hand';
        } else s.phase = 'play';
        return s;
      }
      if (s.phase === 'hand') {
        s.score = s.score.map((x, t) => x + s.last![t]);
        if (Math.max(...s.score) >= s.target) s.phase = 'over';
        else { s.dealer = (s.dealer + 1) % 4; s.handNo++; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 900 : s.phase === 'meld' ? 3800 : 3000),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)) }),
    result: (s) => (s.phase === 'over' ? { winners: s.score[0] > s.score[1] ? [0, 2] : [1, 3], text: `Final score ${s.score[0]} – ${s.score[1]}` } : null),
    status: (s, seat) => (s.turn !== seat ? '' : s.phase === 'bid' ? `Bid at least ${Math.max(250, s.bid + 10)} or pass` : s.phase === 'trump' ? 'Choose trumps' : ''),
    bot: (s, p, level: Level) => {
      if (s.phase === 'bid') {
        const est = estimate(s.hands[p]) + (level === 1 ? R.range(-40, 40) : 0);
        const min = Math.max(250, s.bid + 10);
        const forced = s.out.filter((x) => x).length === 3 && s.bidder < 0;
        const partnerHas = s.bidder === (p + 2) % 4;
        if ((est >= min && !(partnerHas && est < min + 40)) || forced) { const b = forced ? Math.max(min, Math.min(est, min)) : min; return { k: 'bid', b, path: ['@b' + b], label: String(b) }; }
        return { k: 'pass', path: ['@pass'], label: 'Pass' };
      }
      if (s.phase === 'trump') { const su = bestTrump(s.hands[p]); return { k: 'trump', su, path: ['@t' + su], label: `${SUITS[su]} ${SUIT_NAMES[su]}` }; }
      const L = legalPin(s.hands[p], s.trick, s.trump);
      let c = level === 1 && R.chance(0.3) ? R.pick(L) : trickBot({ legal: L, trick: s.trick, me: p, trump: s.trump, players: 4, partners: true, rules: RULES });
      if (level >= 2 && s.trick.length) {
        const w = winning(s.trick, s.trump, RULES);
        const partnerWins = w.p === (p + 2) % 4 && s.trick.length === 3;
        const counters = L.filter((x) => COUNTER(x) && !(suit(x) === s.trump && rank(x) === 1));
        if (partnerWins && counters.length) c = counters.sort((a, b) => POW[rank(b)] - POW[rank(a)])[0];
      }
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat, us = me % 2;
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const tags = [0, 1, 2, 3].map((p) => (v.phase === 'bid' ? (v.out[p] ? 'pass' : v.bidder === p ? String(v.bid) : '') : v.bidder === p ? `bid ${v.bid}` : ''));
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner, dealer: v.dealer,
      info: [`You ${v.score[us]} · Them ${v.score[1 - us]}`, v.trump >= 0 ? `Trumps ${SUITS[v.trump]} · bid ${v.bid}` : v.bid ? `High bid ${v.bid}` : 'Bidding', v.trump >= 0 ? `Meld: you ${v.meld[us]} · them ${v.meld[1 - us]} · tricks ${v.pts[us]}–${v.pts[1 - us]}` : ''],
      dim: v.phase === 'play' && ctx.acting.includes(me) ? (c) => !legalCards.has(c) : undefined,
    });
    if (v.trump >= 0) t.items.push({ k: 'text', x: t.w - 30, y: 50, t: SUITS[v.trump], size: 52, anchor: 'end', fill: isRed(v.trump * 13) ? '#ff7b72' : '#e6edf3', font: 'sans' });
    let banner: string | undefined;
    if (v.phase === 'meld') banner = `Your meld: ${v.meldText[me]}`;
    if (v.phase === 'hand' && v.last) banner = `You ${v.last[us] >= 0 ? '+' : ''}${v.last[us]} · Them ${v.last[1 - us] >= 0 ? '+' : ''}${v.last[1 - us]}`;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
