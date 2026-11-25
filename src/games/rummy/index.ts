import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { combos } from '../../core/util';
import { deck, isJoker, rank, RANKS, sortHand, suit } from '../../kits/cards';
import { allMelds, bestMelds, indianPoints, meldKind, validDeclaration, type MeldRules } from '../../kits/melds';
import { table } from '../../kits/table';
import { C, CW, CH, type Item } from '../../core/scene';

interface TMeld { cards: number[]; run: boolean; owner: number[] }
interface S {
  seed: number; n: number; variant: 'indian' | 'western'; mode: string; aceHigh: boolean;
  hands: number[][]; stock: number[]; pile: number[]; wildRank: number; cut: number;
  turn: number; phase: 'draw' | 'discard' | 'round' | 'over'; drew: boolean[]; took: number;
  melds: TMeld[]; total: number[]; alive: boolean[]; dropped: boolean[]; deal: number; deals: number;
  roundPts: number[]; winner: number; msg: string; scoreMeld: number[]; reshuffles: number;
}
const top = <T,>(a: T[]) => a[a.length - 1];

const rulesOf = (s: S): MeldRules => (s.variant === 'indian'
  ? { wild: (c) => !isJoker(c) && rank(c) === s.wildRank, distinctSuits: true, aceHigh: true }
  : { aceHigh: s.aceHigh });
const indVal = (s: S) => (c: number) => (isJoker(c) || rank(c) === s.wildRank ? 0 : rank(c) === 1 || rank(c) >= 11 ? 10 : rank(c));
const wesVal = (c: number) => (rank(c) >= 11 ? 10 : rank(c));
const r500Val = (c: number, aceHigh: boolean) => (rank(c) === 1 ? (aceHigh ? 15 : 5) : rank(c) >= 10 ? 10 : 5);

function newDeal(s: S) {
  const r = rng(s);
  const players = [...Array(s.n).keys()].filter((p) => s.alive[p]);
  let d: number[];
  if (s.variant === 'indian') {
    d = r.shuffle(deck(2, 1));
    s.cut = d.pop()!;
    s.wildRank = isJoker(s.cut) ? 1 : rank(s.cut);
  } else { d = r.shuffle(deck()); s.cut = -1; s.wildRank = 0; }
  const k = s.variant === 'indian' ? 13 : s.n === 2 ? 10 : s.n <= 4 ? 7 : 6;
  s.hands = [...Array(s.n)].map(() => []);
  for (const p of players) s.hands[p] = d.splice(0, k);
  s.hands = s.hands.map((h) => sortHand(h));
  s.pile = [d.pop()!];
  s.stock = d;
  s.melds = [];
  s.drew = Array(s.n).fill(false);
  s.dropped = Array(s.n).fill(false);
  s.phase = 'draw';
  s.took = -1;
  s.msg = '';
  s.scoreMeld = Array(s.n).fill(0);
  s.reshuffles = 0;
}

const inPlay = (s: S) => [...Array(s.n).keys()].filter((p) => s.alive[p] && !s.dropped[p]);
function nextP(s: S, p: number) { for (let i = 1; i <= s.n; i++) { const q = (p + i) % s.n; if (s.alive[q] && !s.dropped[q]) return q; } return p; }

/** hand quality for bots: deadwood after best melds, minus credit for near-melds */
function quality(s: S, h: number[]) {
  const rl = rulesOf(s);
  const val = s.variant === 'indian' ? indVal(s) : wesVal;
  const b = bestMelds(h, val, rl);
  let score = b.deadwood;
  if (s.variant === 'indian' && !allMelds(h, rl).some((m) => m.run && m.pure)) score += 25;
  const rest = b.rest;
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
    const a = rest[i], c = rest[j];
    if (isJoker(a) || isJoker(c)) continue;
    if (suit(a) === suit(c) && Math.abs(rank(a) - rank(c)) <= 2 && rank(a) !== rank(c)) score -= 3;
    else if (rank(a) === rank(c) && (s.variant === 'western' || suit(a) !== suit(c))) score -= 2.5;
  }
  return score;
}

function endRound(s: S, winner: number) {
  s.winner = winner;
  const pts = Array(s.n).fill(0);
  if (winner < 0 && s.mode !== 'r500') { s.roundPts = pts; s.phase = 'round'; s.msg = 'The stock ran out — no score this deal'; return; }
  if (s.variant === 'indian') {
    for (const p of [...Array(s.n).keys()]) {
      if (!s.alive[p] || p === winner) continue;
      if (s.dropped[p]) pts[p] = s.drew[p] ? 40 : 20;
      else pts[p] = indianPoints(s.hands[p], rulesOf(s));
    }
    s.roundPts = pts;
    s.total = s.total.map((x, i) => x + pts[i]);
  } else if (s.mode === 'r500') {
    for (let p = 0; p < s.n; p++) pts[p] = s.scoreMeld[p] - s.hands[p].reduce((n, c) => n + r500Val(c, s.aceHigh), 0);
    s.roundPts = pts;
    s.total = s.total.map((x, i) => x + pts[i]);
  } else {
    const won = s.hands.reduce((n, h, i) => (i === winner ? n : n + h.reduce((m, c) => m + wesVal(c), 0)), 0);
    pts[winner] = won;
    s.roundPts = pts;
    s.total = s.total.map((x, i) => x + pts[i]);
  }
  s.phase = 'round';
}

function finished(s: S) {
  if (s.variant === 'indian') {
    if (s.mode === 'points') return true;
    if (s.mode === 'deals') return s.deal >= s.deals;
    return s.alive.filter(Boolean).length <= 1;
  }
  if (s.mode === 'single') return true;
  return Math.max(...s.total) >= (s.mode === 'r500' ? 500 : 100);
}

function acts(s: S, p: number): Action[] {
  const out: Action[] = [];
  if (s.phase === 'draw') {
    out.push({ k: 'draw', from: 'stock', path: ['stock'] });
    if (s.pile.length) out.push({ k: 'draw', from: 'pile', path: ['pile'] });
    if (s.variant === 'indian' && inPlay(s).length > 2) out.push({ k: 'drop', path: ['@drop'], label: s.drew[p] ? 'Drop (40)' : 'Drop (20)' });
    return out;
  }
  const h = s.hands[p];
  if (s.variant === 'indian') {
    // a declaration needs all but one card in melds; check that cheaply first
    const unmatched = bestMelds(h, () => 1, rulesOf(s)).rest;
    const canDeclare = unmatched.length <= 1;
    for (const c of h) {
      out.push({ k: 'discard', c, path: ['c' + c, '@discard'], label: 'Discard' });
      if (canDeclare && (unmatched.length === 0 || unmatched[0] === c) && validDeclaration(h.filter((x) => x !== c), rulesOf(s))) out.push({ k: 'declare', c, path: ['c' + c, '@declare'], label: 'Declare' });
    }
    return out;
  }
  // western: melds from hand, lay-offs onto table melds, discard
  const rl = rulesOf(s);
  for (const m of allMelds(h, rl)) {
    if (m.cards.length > 6 && m.run) continue;
    const cs = m.cards.slice().sort((a, b) => a - b);
    out.push({ k: 'meld', cards: cs, path: [...cs.map((c) => 'c' + c), '@meld'], set: true, label: 'Meld' });
  }
  s.melds.forEach((tm, i) => {
    for (const c of h) {
      const kind = meldKind([...tm.cards, c], rl);
      if (kind && (kind === 'run') === tm.run) out.push({ k: 'layoff', c, m: i, path: ['c' + c, 'm' + i] });
    }
  });
  for (const c of h) if (c !== s.took || h.length === 1) out.push({ k: 'discard', c, path: ['c' + c, '@discard'], label: 'Discard' });
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Two rule sets
Choose **Indian 13-card Rummy** or **Western Rummy** in the options.

## Indian Rummy
- Two decks with jokers; 13 cards each. A card is cut at the start — every card of its rank is a **wild joker**, as are the printed jokers.
- On your turn draw from the closed stock or the open pile, then discard.
- Arrange all 13 cards into sequences (same suit in order) and sets (same rank, different suits). You need **at least two sequences, one of them pure** (no jokers standing in).
- When your cards are complete, choose your last card and press **Declare**.
- Everyone else scores penalty points for unmatched cards (A, K, Q, J = 10; others their value; max 80). Lowest total wins.
- You may **drop** at the start of a turn: 20 points before your first draw, 40 later.
- Modes: Points (one deal), Pool 101 (players over 101 are out; last player standing wins) and Deals (best of three).

## Western Rummy
- One deck; 10 cards each for two players, 7 for three or four, 6 for five or six.
- Draw from the stock or the discard pile; lay down melds of 3+ cards (sets or runs), add single cards to any meld on the table, then discard.
- The first player to get rid of all cards wins the hand and scores the cards left in the other hands (pictures 10, aces 1). First to 100 wins.
- **Rummy 500 scoring:** you score the cards you meld and lose the cards left in your hand; first to 500 wins.`,
  options: [
    { key: 'variant', label: 'Rules', type: 'select', default: 'indian', choices: [{ value: 'indian', label: 'Indian 13-card' }, { value: 'western', label: 'Western' }] },
    { key: 'imode', label: 'Indian mode', type: 'select', default: 'points', choices: [{ value: 'points', label: 'Points (1 deal)' }, { value: 'pool', label: 'Pool 101' }, { value: 'deals', label: 'Deals (best of 3)' }], when: (o) => o.variant === 'indian' },
    { key: 'wmode', label: 'Western scoring', type: 'select', default: 'basic', choices: [{ value: 'single', label: 'Single hand' }, { value: 'basic', label: 'Basic to 100' }, { value: 'r500', label: 'Rummy 500' }], when: (o) => o.variant === 'western' },
    { key: 'aceHigh', label: 'Ace can be high (Q-K-A)', type: 'toggle', default: false, when: (o) => o.variant === 'western' },
  ],
  engine: {
    hidden: true,
    setup: (o) => {
      const variant = o.options.variant === 'western' ? 'western' : 'indian';
      const s: S = {
        seed: o.seed, n: o.players, variant, mode: variant === 'indian' ? o.options.imode || 'points' : o.options.wmode || 'basic', aceHigh: !!o.options.aceHigh,
        hands: [], stock: [], pile: [], wildRank: 0, cut: -1, turn: 0, phase: 'draw', drew: [], took: -1, melds: [], total: Array(o.players).fill(0),
        alive: Array(o.players).fill(true), dropped: [], deal: 1, deals: 3, roundPts: Array(o.players).fill(0), winner: -1, msg: '', scoreMeld: [], reshuffles: 0,
      };
      newDeal(s);
      return s;
    },
    toAct: (s) => (s.phase === 'draw' || s.phase === 'discard' ? [s.turn] : []),
    legal: (s, p) => (p === s.turn && (s.phase === 'draw' || s.phase === 'discard') ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'draw') {
        if (a.from === 'pile') { const c = s.pile.pop()!; s.hands[p].push(c); s.took = c; }
        else {
          if (!s.stock.length) {
            // the stock has been turned over enough: nobody can finish, the deal is void
            if (s.reshuffles >= (s.variant === 'indian' ? 3 : 1) || s.pile.length < 2) { endRound(s, -1); return s; }
            const keep = s.pile.pop()!; s.stock = rng(s).shuffle(s.pile); s.pile = [keep]; s.reshuffles++;
          }
          s.hands[p].push(s.stock.pop()!);
          s.took = -1;
        }
        s.drew[p] = true;
        s.hands[p] = sortHand(s.hands[p]);
        s.phase = 'discard';
        return s;
      }
      if (a.k === 'drop') {
        s.dropped[p] = true;
        s.msg = `Player ${p + 1} dropped`;
        if (inPlay(s).length === 1) endRound(s, inPlay(s)[0]);
        else s.turn = nextP(s, p);
        return s;
      }
      if (a.k === 'meld') {
        s.hands[p] = s.hands[p].filter((c) => !a.cards.includes(c));
        const run = meldKind(a.cards, rulesOf(s)) === 'run';
        s.melds.push({ cards: a.cards, run, owner: a.cards.map(() => p) });
        s.scoreMeld[p] += a.cards.reduce((n: number, c: number) => n + r500Val(c, s.aceHigh), 0);
        if (!s.hands[p].length) endRound(s, p);
        return s;
      }
      if (a.k === 'layoff') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        const m = s.melds[a.m];
        m.cards.push(a.c); m.owner.push(p);
        if (m.run) { const order = m.cards.map((c, i) => ({ c, o: m.owner[i] })).sort((x, y) => rank(x.c) - rank(y.c)); m.cards = order.map((x) => x.c); m.owner = order.map((x) => x.o); }
        s.scoreMeld[p] += r500Val(a.c, s.aceHigh);
        if (!s.hands[p].length) endRound(s, p);
        return s;
      }
      // discard or declare
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.pile.push(a.c);
      if (a.k === 'declare') { s.msg = `Player ${p + 1} declared`; endRound(s, p); return s; }
      if (s.variant === 'western' && !s.hands[p].length) { endRound(s, p); return s; }
      s.phase = 'draw';
      s.turn = nextP(s, p);
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (finished(s)) { s.phase = 'over'; return s; }
      if (s.variant === 'indian' && s.mode === 'pool') s.alive = s.alive.map((a, i) => a && s.total[i] <= 101);
      if (s.alive.filter(Boolean).length <= 1) { s.phase = 'over'; return s; }
      s.deal++;
      newDeal(s);
      s.turn = nextP(s, s.winner >= 0 ? s.winner : s.deal % s.n);
      return s;
    },
    pause: () => 3800,
    view: (s, seat) => {
      const h = s.hands[seat] || [];
      let mine = h;
      if (h.length) {
        // group my hand by its best melds so sequences are easy to see
        const b = bestMelds(h, s.variant === 'indian' ? indVal(s) : wesVal, rulesOf(s));
        mine = [...b.melds.flat(), ...sortHand(b.rest)];
      }
      return { ...s, hands: s.hands.map((x, i) => (i === seat ? mine : s.phase === 'round' || s.phase === 'over' ? x : x.length)), stock: s.stock.length };
    },
    result: (s) => {
      if (s.phase !== 'over') return null;
      if (s.variant === 'indian') {
        if (s.mode === 'pool') { const w = s.alive.map((a, i) => (a ? i : -1)).filter((i) => i >= 0); const best = Math.min(...w.map((i) => s.total[i])); return { winners: w.filter((i) => s.total[i] === best), scores: s.total, text: 'Pool 101 — lowest score wins' }; }
        const lo = Math.min(...s.total);
        return { winners: s.total.map((x, i) => (x === lo ? i : -1)).filter((i) => i >= 0), scores: s.total, text: 'Lowest points wins' };
      }
      const hi = Math.max(...s.total);
      return { winners: s.total.map((x, i) => (x === hi ? i : -1)).filter((i) => i >= 0), scores: s.total };
    },
    status: (s, seat) => {
      if (s.turn !== seat) return '';
      if (s.phase === 'draw') return 'Draw from the stock or the open pile';
      if (s.phase === 'discard') return s.variant === 'indian' ? 'Choose a card to discard (or declare)' : 'Meld, lay off, then discard';
      return '';
    },
    bot: (s, p, level: Level) => {
      const L = acts(s, p);
      if (s.phase === 'draw') {
        const h = s.hands[p];
        if (s.variant === 'indian' && level === 3 && !s.drew[p] && inPlay(s).length > 2 && quality(s, h) > 70) { const d = L.find((a) => a.k === 'drop'); if (d) return d; }
        const pileTop = top(s.pile);
        if (pileTop != null && L.some((a) => a.from === 'pile')) {
          const withTop = [...h, pileTop];
          const with_ = Math.min(...h.map((c) => quality(s, withTop.filter((x) => x !== c))));
          const without = quality(s, h);
          if (with_ < without - (level === 1 ? 0 : 4) || isJoker(pileTop) || (s.variant === 'indian' && rank(pileTop) === s.wildRank)) return L.find((a) => a.from === 'pile')!;
        }
        return L.find((a) => a.from === 'stock')!;
      }
      const dec = L.find((a) => a.k === 'declare');
      if (dec) return dec;
      if (s.variant === 'western') {
        const melds = L.filter((a) => a.k === 'meld');
        if (melds.length && (level > 1 || R.chance(0.6))) {
          const b = bestMelds(s.hands[p], wesVal, rulesOf(s));
          const pick = melds.find((a) => b.melds.some((m) => m.length === a.cards.length && m.every((c) => a.cards.includes(c))));
          if (pick) return pick;
        }
        const lay = L.find((a) => a.k === 'layoff');
        if (lay) return lay;
      }
      const discards = L.filter((a) => a.k === 'discard');
      if (level === 1 && R.chance(0.3)) return R.pick(discards);
      const h = s.hands[p];
      let best = discards[0], bv = Infinity;
      for (const a of discards) {
        if (isJoker(a.c) || (s.variant === 'indian' && rank(a.c) === s.wildRank)) continue;
        const v = quality(s, h.filter((c) => c !== a.c)) + (s.variant === 'indian' ? 0 : 0);
        if (v < bv) { bv = v; best = a; }
      }
      return best;
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat;
    const tags = v.total.map((x: number, i: number) => (!v.alive[i] ? 'out' : v.dropped[i] ? `dropped · ${x}` : String(x)));
    const t = table(ctx, {
      n: v.n, viewer: me, hands: v.hands.map((h: any, i: number) => (i === me ? h : typeof h === 'number' ? h : (h as number[]).length)), tags,
      info: [v.variant === 'indian' ? `Indian Rummy · ${v.mode === 'pool' ? 'Pool 101' : v.mode === 'deals' ? `Deal ${v.deal} of ${v.deals}` : 'Points'}` : `Western Rummy · ${v.mode === 'r500' ? '500' : v.mode === 'basic' ? 'to 100' : 'single hand'}`, v.variant === 'indian' ? `Wild joker: ${RANKS[v.wildRank]}s` : '', v.msg],
    });
    const cx = t.g.cx, cy = t.g.cy - 30;
    const items: Item[] = t.items;
    items.push({ k: 'rect', id: 'stock', x: cx - CW - 24, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
    for (let i = 0; i < Math.min(v.stock, 5); i++) items.push({ k: 'card', id: 'st' + i, v: null, x: cx - CW - 24 - i, y: cy - CH / 2 - i, tgt: 'stock', top: i === Math.min(v.stock, 5) - 1 });
    if (v.variant === 'indian' && v.cut >= 0) items.push({ k: 'card', id: 'cut', v: v.cut, x: cx - CW - 70, y: cy - CH / 2 + 20, rot: -90, s: 0.8, z: -1 });
    items.push({ k: 'rect', id: 'pile', x: cx + 24, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
    v.pile.slice(-3).forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: cx + 24 + i * 4, y: cy - CH / 2, tgt: 'pile', top: i === Math.min(3, v.pile.length) - 1, z: 30 + i }));
    // table melds (western)
    const mY = cy + CH / 2 + 24;
    let mx = 30, my = mY;
    v.melds.forEach((m: TMeld, i: number) => {
      const w = 60 + (m.cards.length - 1) * 26;
      if (mx + w > t.w - 30) { mx = 30; my += CH * 0.62 + 12; }
      items.push({ k: 'rect', id: 'm' + i, x: mx - 6, y: my - 6, w: w + 12, h: CH * 0.6 + 12, r: 8, fill: 'rgba(0,0,0,.15)' });
      m.cards.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: mx + j * 26, y: my, s: 0.6, tgt: 'm' + i, z: 35 + j }));
      mx += w + 24;
    });
    let banner: string | undefined;
    if (v.phase === 'round') banner = v.winner < 0 ? 'Stock ran out — no winner this deal' : `${ctx.names[v.winner]} ${v.variant === 'indian' ? 'declared' : 'went out'} · ` + v.roundPts.map((x: number, i: number) => (v.alive[i] && i !== v.winner ? `${ctx.names[i]} ${x}` : '')).filter(Boolean).join(' · ');
    void C; void combos;
    return { w: t.w, h: t.h, bg: t.bg, items, banner };
  },
};
export default game;
