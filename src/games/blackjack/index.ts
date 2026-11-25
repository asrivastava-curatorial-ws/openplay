import type { TurnGame, Action, Level } from '../../core/types';
import { rng } from '../../core/rng';
import { deck, rank } from '../../kits/cards';
import { badge, C, CW, CH, PCOL, TABLE, type Item } from '../../core/scene';

interface Hand { cards: number[]; bet: number; done: boolean; doubled: boolean; split: boolean }
interface S { seed: number; n: number; shoe: number[]; chips: number[]; start: number; bets: (number | null)[]; hands: Hand[][]; dealer: number[]; phase: 'bet' | 'play' | 'dealer' | 'settle' | 'over'; turn: number; hi: number; result: string[]; round: number; maxRounds: number; out: boolean[]; s17: boolean; cashed: boolean[] }

const cv = (c: number) => Math.min(10, rank(c));
export function total(cs: number[]) {
  let t = 0, aces = 0;
  for (const c of cs) { t += rank(c) === 1 ? 11 : cv(c); if (rank(c) === 1) aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { t, soft: aces > 0 };
}
const isBJ = (h: Hand) => h.cards.length === 2 && total(h.cards).t === 21 && !h.split;
const BETS = [10, 25, 50, 100];

function draw(s: S) {
  if (s.shoe.length < 60) s.shoe = rng(s).shuffle(deck(6));
  return s.shoe.pop()!;
}

/** basic strategy for computer players (dealer stands on soft 17) */
function basic(h: Hand, up: number, canDouble: boolean, canSplit: boolean): 'hit' | 'stand' | 'double' | 'split' {
  const d = rank(up) === 1 ? 11 : cv(up);
  const { t, soft } = total(h.cards);
  if (canSplit && h.cards.length === 2 && cv(h.cards[0]) === cv(h.cards[1])) {
    const r = rank(h.cards[0]) === 1 ? 11 : cv(h.cards[0]);
    if (r === 11 || r === 8) return 'split';
    if ((r === 9 && ![7, 10, 11].includes(d)) || ([2, 3, 7].includes(r) && d <= 7) || (r === 6 && d <= 6) || (r === 4 && (d === 5 || d === 6))) return 'split';
  }
  if (soft && h.cards.length >= 2) {
    if (t >= 19) return 'stand';
    if (t === 18) return d <= 6 && canDouble && d >= 3 ? 'double' : d <= 8 ? 'stand' : 'hit';
    if (canDouble && ((t === 17 && d >= 3 && d <= 6) || (t >= 15 && d >= 4 && d <= 6) || (t >= 13 && d >= 5 && d <= 6))) return 'double';
    return 'hit';
  }
  if (t >= 17) return 'stand';
  if (t >= 13) return d <= 6 ? 'stand' : 'hit';
  if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  if (t === 11) return canDouble ? 'double' : 'hit';
  if (t === 10) return canDouble && d <= 9 ? 'double' : 'hit';
  if (t === 9) return canDouble && d >= 3 && d <= 6 ? 'double' : 'hit';
  return 'hit';
}

function nextHand(s: S) {
  for (let p = s.turn; p < s.n; p++) {
    const hi = p === s.turn ? s.hands[p].findIndex((h) => !h.done) : s.hands[p].findIndex((h) => !h.done);
    if (hi >= 0 && s.bets[p]) { s.turn = p; s.hi = hi; return; }
  }
  s.phase = 'dealer';
}

function acts(s: S, p: number): Action[] {
  if (s.phase === 'bet') {
    const out: Action[] = BETS.filter((b) => b <= s.chips[p]).map((b) => ({ k: 'bet', b, path: ['@b' + b], label: `Bet ${b}` }));
    out.push({ k: 'cash', path: ['@cash'], label: 'Cash out' });
    return out;
  }
  const h = s.hands[p][s.hi];
  const out: Action[] = [{ k: 'hit', path: ['@hit'], label: 'Hit' }, { k: 'stand', path: ['@stand'], label: 'Stand' }];
  if (h.cards.length === 2 && s.chips[p] >= h.bet) out.push({ k: 'double', path: ['@double'], label: 'Double' });
  if (h.cards.length === 2 && cv(h.cards[0]) === cv(h.cards[1]) && s.chips[p] >= h.bet && s.hands[p].length < 4) out.push({ k: 'split', path: ['@split'], label: 'Split' });
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Beat the dealer by getting closer to 21 without going over. Play chips only.

## Play
- Place a bet, then you and the dealer get two cards (one of the dealer's is face down).
- Pictures count 10, Aces 1 or 11. A two-card 21 is **Blackjack** and pays 3 to 2.
- **Hit** to take a card, **Stand** to stop, **Double** to double your bet and take exactly one card, **Split** a pair into two hands.
- The dealer then draws to 17 or more (standing on soft 17 unless the option is changed).
- Win pays 1 to 1; a tie is a push. Cash out whenever you like — finishing above your starting chips counts as a win.`,
  options: [
    { key: 'rounds', label: 'Rounds', type: 'select', default: 20, choices: [{ value: 10, label: '10' }, { value: 20, label: '20' }, { value: 50, label: '50' }, { value: 0, label: 'Until everyone cashes out' }] },
    { key: 's17', label: 'Dealer stands on soft 17', type: 'toggle', default: true },
  ],
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, n: o.players, shoe: [], chips: Array(o.players).fill(1000), start: 1000, bets: Array(o.players).fill(null), hands: [], dealer: [], phase: 'bet', turn: 0, hi: 0, result: [], round: 1, maxRounds: o.options.rounds ?? 20, out: Array(o.players).fill(false), s17: o.options.s17 !== false, cashed: Array(o.players).fill(false) };
      s.shoe = rng(s).shuffle(deck(6));
      return s;
    },
    toAct: (s) => (s.phase === 'bet' ? [...Array(s.n).keys()].filter((p) => s.bets[p] == null && !s.out[p]) : s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => (s.phase === 'bet' ? (s.bets[p] == null && !s.out[p] ? acts(s, p) : []) : s.phase === 'play' && p === s.turn ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'cash') { s.out[p] = true; s.cashed[p] = true; s.bets[p] = 0; }
      else if (a.k === 'bet') { s.bets[p] = a.b; s.chips[p] -= a.b; }
      if (s.phase === 'bet') {
        if (s.out.every(Boolean)) { s.phase = 'over'; return s; }
        if ([...Array(s.n).keys()].every((q) => s.bets[q] != null || s.out[q])) {
          s.hands = [...Array(s.n).keys()].map((q) => (s.bets[q] ? [{ cards: [draw(s), draw(s)], bet: s.bets[q]!, done: false, doubled: false, split: false }] : []));
          s.dealer = [draw(s), draw(s)];
          const dealerBJ = total(s.dealer).t === 21;
          s.hands.forEach((hs) => hs.forEach((h) => { if (isBJ(h) || dealerBJ) h.done = true; }));
          s.phase = 'play'; s.turn = 0; s.hi = 0;
          nextHand(s);
        }
        return s;
      }
      const h = s.hands[p][s.hi];
      if (a.k === 'hit') { h.cards.push(draw(s)); if (total(h.cards).t >= 21) h.done = true; }
      else if (a.k === 'stand') h.done = true;
      else if (a.k === 'double') { s.chips[p] -= h.bet; h.bet *= 2; h.doubled = true; h.cards.push(draw(s)); h.done = true; }
      else if (a.k === 'split') {
        s.chips[p] -= h.bet;
        const c2 = h.cards.pop()!;
        const nh: Hand = { cards: [c2, draw(s)], bet: h.bet, done: false, doubled: false, split: true };
        h.cards.push(draw(s)); h.split = true;
        if (rank(c2) === 1) { h.done = true; nh.done = true; }
        s.hands[p].splice(s.hi + 1, 0, nh);
      }
      if (h.done) nextHand(s);
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'dealer') {
        const live = s.hands.some((hs) => hs.some((h) => total(h.cards).t <= 21 && !isBJ(h)));
        const { t, soft } = total(s.dealer);
        if (live && (t < 17 || (t === 17 && soft && !s.s17))) { s.dealer.push(draw(s)); return s; }
        // settle
        const d = total(s.dealer).t, dBJ = s.dealer.length === 2 && d === 21;
        s.result = s.hands.map((hs, p) => {
          let net = 0;
          for (const h of hs) {
            const t = total(h.cards).t;
            let pay = 0;
            if (isBJ(h) && !dBJ) pay = h.bet * 2.5;
            else if (t > 21) pay = 0;
            else if (dBJ) pay = isBJ(h) ? h.bet : 0;
            else if (d > 21 || t > d) pay = h.bet * 2;
            else if (t === d) pay = h.bet;
            s.chips[p] += Math.floor(pay);
            net += Math.floor(pay) - h.bet;
          }
          return hs.length ? (net > 0 ? `+${net}` : net < 0 ? `${net}` : 'push') : '';
        });
        s.phase = 'settle';
        return s;
      }
      // next round
      s.round++;
      if (s.maxRounds && s.round > s.maxRounds) { s.round = s.maxRounds; s.phase = 'over'; return s; }
      s.bets = s.bets.map((_, p) => (s.out[p] || s.chips[p] < BETS[0] ? 0 : null));
      s.out = s.out.map((o, p) => o || s.chips[p] < BETS[0]);
      s.hands = []; s.dealer = []; s.result = [];
      if (s.out.every(Boolean)) { s.phase = 'over'; return s; }
      s.phase = 'bet';
      return s;
    },
    pause: (s) => (s.phase === 'dealer' ? 750 : 2600),
    view: (s) => ({ ...s, shoe: s.shoe.length, dealer: s.phase === 'play' ? [s.dealer[0], -1] : s.dealer }),
    result: (s) => (s.phase === 'over' ? { winners: [...Array(s.n).keys()].filter((p) => s.chips[p] > s.start), scores: s.chips, text: s.chips.map((c) => `${c} chips`).join(' · ') } : null),
    active: (s) => [...Array(s.n).keys()].filter((p) => !s.out[p] && s.chips[p] + (s.bets[p] || 0) >= BETS[0]),
    finish: (s0) => {
      // stake still on the table goes back to its owner
      const s: S = structuredClone(s0);
      if (s.phase === 'bet') s.bets.forEach((b, p) => (s.chips[p] += b || 0));
      else if (s.phase === 'play' || s.phase === 'dealer') s.hands.forEach((hs, p) => hs.forEach((h) => (s.chips[p] += h.bet)));
      s.phase = 'over';
      return s;
    },
    status: (s, seat) => (s.phase === 'bet' && s.bets[seat] == null ? `You have ${s.chips[seat]} chips — place a bet` : s.phase === 'play' && s.turn === seat ? `Your hand: ${total(s.hands[seat][s.hi].cards).t}` : `Round ${s.round}${s.maxRounds ? '/' + s.maxRounds : ''}`),
    bot: (s, p, level: Level) => {
      if (s.phase === 'bet') { const b = BETS.filter((x) => x <= s.chips[p])[level === 3 ? 1 : 0]; return b ? { k: 'bet', b, path: ['@b' + b], label: `Bet ${b}` } : { k: 'cash', path: ['@cash'], label: 'Cash out' }; }
      const L = acts(s, p);
      const h = s.hands[p][s.hi];
      const move = level === 1 ? (total(h.cards).t < 15 ? 'hit' : 'stand') : basic(h, s.dealer[0], L.some((a) => a.k === 'double'), L.some((a) => a.k === 'split'));
      return L.find((a) => a.k === move) || L.find((a) => a.k === (move === 'double' ? 'hit' : 'stand'))!;
    },
  },
  scene: (v: any, ctx) => {
    const W = ctx.portrait ? 820 : 1240, H = ctx.portrait ? 1240 : 820;
    const items: Item[] = [{ k: 'path', x: W / 2, y: 0, d: `M${-W * 0.42} 120 Q0 ${H * 0.55} ${W * 0.42} 120`, stroke: 'rgba(255,255,255,.25)', sw: 3 }];
    items.push({ k: 'text', x: W / 2, y: H * 0.34, t: 'BLACKJACK PAYS 3 TO 2', size: 20, fill: 'rgba(255,255,255,.4)' });
    v.dealer.forEach((c: number, i: number) => items.push({ k: 'card', id: c < 0 ? 'hole' : 'c' + c, v: c < 0 ? null : c, x: W / 2 - 60 + i * 50, y: 40, z: i, from: { x: W - 140, y: 40 } }));
    if (v.dealer.length && !v.dealer.includes(-1)) items.push({ k: 'text', x: W / 2 + 60 + v.dealer.length * 50, y: 120, t: String(total(v.dealer).t), size: 28, fill: C.gold, anchor: 'start' });
    items.push({ k: 'card', id: 'shoe', v: null, x: W - 140, y: 40, rot: 10 });
    const seatW = W / Math.max(1, v.n);
    for (let p = 0; p < v.n; p++) {
      const cx = seatW * p + seatW / 2;
      const by = H - CH - 120;
      const hs: Hand[] = v.hands[p] || [];
      hs.forEach((h, hi) => {
        const ox = cx - (hs.length - 1) * 70 + hi * 140 - CW / 2;
        h.cards.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: ox + i * 24, y: by - i * 22, s: hs.length > 1 ? 0.85 : 1, z: 10 + i, glow: v.phase === 'play' && v.turn === p && v.hi === hi ? C.accent : undefined, from: { x: W - 140, y: 40 } }));
        items.push({ k: 'text', x: ox + 50, y: by + CH + 26, t: `${total(h.cards).t}${h.bet ? ' · ' + h.bet : ''}`, size: 18, fill: '#fff' });
      });
      items.push(...badge(cx, H - 36, `${ctx.names[p]} · ${v.chips[p]}${v.result[p] ? ' · ' + v.result[p] : ''}`, ctx.acting.includes(p), '', PCOL[p]));
    }
    return { w: W, h: H, bg: TABLE[ctx.settings.table], items };
  },
};
export default game;
