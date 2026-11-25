/** One poker engine for Texas Hold'em, Omaha, Five Card Draw and Seven Card Stud. Play chips only. */
import type { TurnGame, Action, Level, OptionDef } from '../core/types';
import { rng, R } from '../core/rng';
import { combos } from '../core/util';
import { deck, rankHi, sortHand, suit } from './cards';
import { category, evalHand, evalOmaha, equity, handName } from './poker';
import { table } from './table';
import { C, CW, CH } from '../core/scene';

export type Variant = 'holdem' | 'omaha' | 'draw' | 'stud';
interface Pl { stack: number; hole: number[]; up: boolean[]; folded: boolean; allIn: boolean; bet: number; contrib: number; acted: boolean; out: boolean; drawn: boolean; shown: boolean }
interface S {
  seed: number; v: Variant; n: number; pl: Pl[]; dealer: number; board: number[]; deck: number[]; street: number;
  phase: 'bet' | 'draw' | 'show' | 'over'; turn: number; cur: number; minRaise: number; raises: number;
  bb: number; ante: number; limit: 'nl' | 'pl' | 'fl'; handNo: number; maxHands: number; start: number; msg: string; win: number[];
  /** five card draw: discarded cards, reshuffled if the deck runs out */
  muck?: number[];
}

const holeCount = (v: Variant) => (v === 'holdem' ? 2 : v === 'omaha' ? 4 : v === 'draw' ? 5 : 3);
const lastStreet = (v: Variant) => (v === 'draw' ? 1 : v === 'stud' ? 4 : 3);
const pot = (s: S) => s.pl.reduce((n, p) => n + p.contrib, 0);
const live = (s: S) => s.pl.map((p, i) => (!p.out && !p.folded ? i : -1)).filter((i) => i >= 0);
const canAct = (s: S, i: number) => !s.pl[i].out && !s.pl[i].folded && !s.pl[i].allIn;
const betUnit = (s: S) => (s.v === 'stud' && s.street >= 2 ? s.bb * 2 : s.bb);

function value(s: S, i: number) {
  const p = s.pl[i];
  if (s.v === 'omaha') return evalOmaha(p.hole, s.board);
  return evalHand([...p.hole, ...s.board]);
}

function put(s: S, i: number, amt: number) {
  const p = s.pl[i];
  const a = Math.min(amt, p.stack);
  p.stack -= a; p.bet += a; p.contrib += a;
  if (p.stack === 0) p.allIn = true;
}

function nextFrom(s: S, i: number, pred: (j: number) => boolean) {
  for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (pred(j)) return j; }
  return -1;
}

/** stud: best visible hand acts first (lowest card brings in on third street) */
function studFirst(s: S, lowest: boolean) {
  let best = -1, bv = lowest ? Infinity : -Infinity;
  for (const i of live(s)) {
    const ups = s.pl[i].hole.filter((_, k) => s.pl[i].up[k]);
    const v = lowest ? rankHi(ups[ups.length - 1]) * 4 + suit(ups[ups.length - 1]) : evalHand(ups.length >= 5 ? ups : ups) + 0;
    if (lowest ? v < bv : v > bv) { bv = v; best = i; }
  }
  return best;
}

function startHand(s: S) {
  const r = rng(s);
  s.deck = r.shuffle(deck()); s.muck = [];
  s.board = [];
  s.street = 0;
  s.msg = '';
  s.win = [];
  for (const p of s.pl) Object.assign(p, { hole: [], up: [], folded: p.out, allIn: false, bet: 0, contrib: 0, acted: false, drawn: false, shown: false });
  const seats = s.pl.map((p, i) => (!p.out ? i : -1)).filter((i) => i >= 0);
  s.dealer = nextFrom(s, s.dealer, (j) => !s.pl[j].out);
  for (const i of seats) {
    for (let k = 0; k < holeCount(s.v); k++) { s.pl[i].hole.push(s.deck.pop()!); s.pl[i].up.push(s.v === 'stud' && k === 2); }
    if (s.v === 'draw') s.pl[i].hole = sortHand(s.pl[i].hole);
  }
  s.cur = 0; s.raises = 0; s.minRaise = s.bb;
  if (s.v === 'stud') {
    for (const i of seats) put(s, i, s.ante);
    for (const p of s.pl) p.bet = 0;
    const bring = studFirst(s, true);
    put(s, bring, Math.floor(s.bb / 2));
    s.cur = s.pl[bring].bet;
    s.turn = nextFrom(s, bring, (j) => canAct(s, j));
  } else {
    const heads = seats.length === 2;
    const sb = heads ? s.dealer : nextFrom(s, s.dealer, (j) => !s.pl[j].out);
    const bbSeat = nextFrom(s, sb, (j) => !s.pl[j].out);
    if (s.ante) for (const i of seats) { put(s, i, s.ante); s.pl[i].bet = 0; }
    put(s, sb, Math.floor(s.bb / 2));
    put(s, bbSeat, s.bb);
    s.cur = s.bb;
    s.turn = nextFrom(s, bbSeat, (j) => canAct(s, j));
  }
  s.phase = 'bet';
  if (s.turn < 0 || live(s).filter((i) => canAct(s, i)).length === 0) runOut(s);
}

function roundDone(s: S) {
  const actors = live(s).filter((i) => canAct(s, i));
  if (live(s).length <= 1) return true;
  if (!actors.length) return true;
  if (actors.length === 1 && s.pl[actors[0]].bet >= s.cur && live(s).length > 1) return s.pl[actors[0]].acted || s.cur === 0 || live(s).every((i) => s.pl[i].allIn || i === actors[0]);
  return actors.every((i) => s.pl[i].acted && s.pl[i].bet === s.cur);
}

function nextStreet(s: S) {
  for (const p of s.pl) { p.bet = 0; p.acted = false; }
  s.cur = 0; s.raises = 0; s.minRaise = s.bb;
  s.street++;
  if (s.v === 'holdem' || s.v === 'omaha') {
    const k = s.street === 1 ? 3 : 1;
    s.deck.pop();
    for (let i = 0; i < k; i++) s.board.push(s.deck.pop()!);
  } else if (s.v === 'stud') {
    for (const i of live(s)) { s.pl[i].hole.push(s.deck.pop()!); s.pl[i].up.push(s.street < 4); }
  } else if (s.v === 'draw' && s.street === 1) {
    s.phase = 'draw';
    s.turn = nextFrom(s, s.dealer, (j) => !s.pl[j].out && !s.pl[j].folded);
    return;
  }
  s.phase = 'bet';
  s.turn = s.v === 'stud' ? studFirst(s, false) : nextFrom(s, s.dealer, (j) => canAct(s, j));
  if (s.turn >= 0 && !canAct(s, s.turn)) s.turn = nextFrom(s, s.turn, (j) => canAct(s, j));
  if (live(s).filter((i) => canAct(s, i)).length <= 1) runOut(s);
}

/** nobody (or one player) can still bet: deal the rest and show down */
function runOut(s: S) {
  while (s.street < lastStreet(s.v)) {
    for (const p of s.pl) { p.bet = 0; p.acted = false; }
    s.street++;
    if (s.v === 'holdem' || s.v === 'omaha') { const k = s.street === 1 ? 3 : 1; s.deck.pop(); for (let i = 0; i < k; i++) s.board.push(s.deck.pop()!); }
    else if (s.v === 'stud') for (const i of live(s)) { s.pl[i].hole.push(s.deck.pop()!); s.pl[i].up.push(s.street < 4); }
  }
  showdown(s);
}

function showdown(s: S) {
  const contenders = live(s);
  const levels = [...new Set(s.pl.map((p) => p.contrib).filter((c) => c > 0))].sort((a, b) => a - b);
  let prev = 0;
  const won = new Array(s.n).fill(0);
  let bestText = '';
  for (const lv of levels) {
    const amount = s.pl.reduce((n, p) => n + Math.max(0, Math.min(p.contrib, lv) - prev), 0);
    const elig = contenders.filter((i) => s.pl[i].contrib >= lv);
    prev = lv;
    if (!elig.length || !amount) continue;
    let best = -1, who: number[] = [];
    for (const i of elig) { const v = contenders.length > 1 ? value(s, i) : 0; if (v > best) { best = v; who = [i]; } else if (v === best) who.push(i); }
    const share = Math.floor(amount / who.length);
    who.forEach((i, k) => (won[i] += share + (k === 0 ? amount - share * who.length : 0)));
    if (contenders.length > 1 && !bestText) bestText = handName(best);
  }
  won.forEach((w, i) => (s.pl[i].stack += w));
  for (const i of contenders) s.pl[i].shown = contenders.length > 1;
  s.win = won;
  const winners = won.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0);
  s.msg = winners.map((i) => `P${i + 1} +${won[i]}`).join(', ') + (bestText && contenders.length > 1 ? ` · ${bestText}` : '');
  s.phase = 'show';
}

function afterAction(s: S, i: number) {
  if (live(s).length === 1) { showdown(s); return; }
  if (roundDone(s)) {
    if (s.street >= lastStreet(s.v)) showdown(s);
    else nextStreet(s);
    return;
  }
  s.turn = nextFrom(s, i, (j) => canAct(s, j) && (!s.pl[j].acted || s.pl[j].bet < s.cur));
  if (s.turn < 0) { if (s.street >= lastStreet(s.v)) showdown(s); else nextStreet(s); }
}

function betActions(s: S, i: number): Action[] {
  const p = s.pl[i];
  const out: Action[] = [];
  const toCall = Math.max(0, s.cur - p.bet);
  if (toCall > 0) out.push({ k: 'fold', path: ['@fold'], label: 'Fold' });
  out.push(toCall === 0 ? { k: 'check', path: ['@check'], label: 'Check' } : { k: 'call', path: ['@call'], label: `Call ${Math.min(toCall, p.stack)}` });
  if (p.stack > toCall) {
    const potAfter = pot(s) + toCall;
    const verb = s.cur === 0 ? 'Bet' : 'Raise to';
    const tos = new Set<number>();
    if (s.limit === 'fl') { if (s.raises < 4) tos.add(s.cur + betUnit(s)); }
    else {
      const min = s.cur + Math.max(s.minRaise, s.bb);
      const maxTo = s.limit === 'pl' ? s.cur + potAfter : p.bet + p.stack;
      tos.add(min);
      tos.add(s.cur + Math.round(potAfter / 2));
      tos.add(s.cur + potAfter);
      tos.add(maxTo);
      for (const t of [...tos]) if (t < min || t > maxTo) tos.delete(t);
    }
    for (const to of [...tos].sort((a, b) => a - b)) {
      const allIn = to - p.bet >= p.stack;
      const amt = Math.min(to, p.bet + p.stack);
      out.push({ k: 'raise', to: amt, path: ['@r' + amt], label: allIn ? `All-in ${p.bet + p.stack}` : `${verb} ${amt}` });
    }
  }
  return out;
}

function drawActions(s: S, i: number): Action[] {
  const h = s.pl[i].hole.slice().sort((a, b) => a - b);
  const maxN = h.some((c) => rankHi(c) === 14) ? 4 : 3;
  const out: Action[] = [{ k: 'swap', cs: [], path: ['@stand'], label: 'Stand pat' }];
  for (let n = 1; n <= maxN; n++) for (const cs of combos(h, n)) out.push({ k: 'swap', cs, path: [...cs.map((c) => 'c' + c), '@swap'], set: true, label: `Draw ${n}` });
  return out;
}

function botEquity(s: S, i: number, trials: number) {
  const p = s.pl[i];
  const opps = live(s).length - 1;
  if (s.v === 'holdem' || s.v === 'omaha') return equity(p.hole, s.board, opps, [], trials, s.v === 'omaha');
  // draw / stud: sample the unknown cards
  const visible = new Set<number>([...p.hole]);
  s.pl.forEach((q, j) => { if (j !== i) q.hole.forEach((c, k) => q.up[k] && visible.add(c)); });
  const pool = deck().filter((c) => !visible.has(c));
  const total = s.v === 'draw' ? 5 : 7;
  let win = 0;
  for (let t = 0; t < trials; t++) {
    const d = R.shuffle(pool.slice());
    let k = 0;
    const mine = evalHand([...p.hole, ...d.slice(k, k + total - p.hole.length)]); k += total - p.hole.length;
    let best = true;
    for (const j of live(s)) {
      if (j === i) continue;
      const ups = s.v === 'stud' ? s.pl[j].hole.filter((_, x) => s.pl[j].up[x]) : [];
      const need = total - ups.length;
      const v = evalHand([...ups, ...d.slice(k, k + need)]); k += need;
      if (v > mine) { best = false; break; }
    }
    if (best) win++;
  }
  return win / trials;
}

function botDraw(s: S, i: number): Action {
  const h = s.pl[i].hole;
  const cat = category(evalHand(h));
  const byRank = new Map<number, number[]>();
  h.forEach((c) => byRank.set(rankHi(c), [...(byRank.get(rankHi(c)) || []), c]));
  let keep: number[];
  if (cat >= 4) keep = h; // straight or better: stand pat
  else if (cat >= 1) keep = [...byRank.values()].filter((g) => g.length >= 2).flat();
  else {
    const flushSuit = [0, 1, 2, 3].find((su) => h.filter((c) => suit(c) === su).length === 4);
    const hi = h.slice().sort((a, b) => rankHi(b) - rankHi(a));
    keep = flushSuit != null ? h.filter((c) => suit(c) === flushSuit) : hi.slice(0, rankHi(hi[0]) === 14 ? 1 : 2);
  }
  const maxN = h.some((c) => rankHi(c) === 14) ? 4 : 3;
  let cs = h.filter((c) => !keep.includes(c));
  if (cs.length > maxN) cs = cs.sort((a, b) => rankHi(a) - rankHi(b)).slice(0, maxN);
  cs.sort((a, b) => a - b);
  return cs.length ? { k: 'swap', cs, path: [...cs.map((c) => 'c' + c), '@swap'], set: true, label: `Draw ${cs.length}` } : { k: 'swap', cs: [], path: ['@stand'], label: 'Stand pat' };
}

const RULES: Record<Variant, string> = {
  holdem: `## Texas Hold'em (no limit)
- Everyone gets two private cards. Five shared cards come in three stages: the flop (3), the turn (1) and the river (1).
- Betting happens before the flop and after each stage. You may fold, check, call, bet or raise — any amount up to all your chips.
- At the showdown the best five-card hand made from your two cards and the board wins the pot.`,
  omaha: `## Omaha (pot limit)
- Like Hold'em, but you get **four** private cards and must use **exactly two** of them with exactly three board cards.
- A raise can be at most the size of the pot.`,
  draw: `## Five Card Draw
- Everyone gets five private cards. After a round of betting, each player may throw away up to three cards (four if keeping an Ace) and draw replacements.
- A second betting round follows, then the best hand wins.`,
  stud: `## Seven Card Stud (fixed limit)
- No shared cards. You get two cards face down and one face up; the lowest up-card must open the betting (the bring-in).
- Three more cards come face up, one at a time, then a final card face down, with betting after each.
- The best showing hand bets first on later streets. Make your best five-card hand from your seven cards.`,
};
const HANDS = `
## Hand ranking (highest first)
Straight flush · Four of a kind · Full house · Flush · Straight · Three of a kind · Two pair · Pair · High card.

## Chips
Everyone starts with the same stack of play chips. Players with no chips are out. The game ends when one player has all the chips or the hand limit is reached (most chips wins). No real money is involved.`;

export function makePoker(v: Variant): TurnGame<S> {
  const options: OptionDef[] = [
    { key: 'stack', label: 'Starting chips', type: 'select', default: 1000, choices: [{ value: 500, label: '500' }, { value: 1000, label: '1000' }, { value: 2000, label: '2000' }] },
    { key: 'hands', label: 'Hand limit', type: 'select', default: 30, choices: [{ value: 15, label: '15' }, { value: 30, label: '30' }, { value: 0, label: 'None' }] },
  ];
  return {
    kind: 'turn',
    rules: RULES[v] + HANDS,
    options,
    sound: (a) => (a.k === 'fold' ? null : a.k === 'raise' || a.k === 'call' ? 'coin' : 'card'),
    engine: {
      hidden: true,
      setup: (o) => {
        const start = o.options.stack || 1000;
        const s: S = {
          seed: o.seed, v, n: o.players, dealer: o.players - 1, board: [], deck: [], street: 0, phase: 'bet', turn: 0, cur: 0, minRaise: 20, raises: 0,
          bb: v === 'stud' ? 20 : 20, ante: v === 'stud' ? 4 : 0, limit: v === 'omaha' ? 'pl' : v === 'stud' ? 'fl' : 'nl', handNo: 1, maxHands: o.options.hands ?? 30, start, msg: '', win: [],
          pl: Array.from({ length: o.players }, () => ({ stack: start, hole: [], up: [], folded: false, allIn: false, bet: 0, contrib: 0, acted: false, out: false, drawn: false, shown: false })),
        };
        startHand(s);
        return s;
      },
      toAct: (s) => (s.phase === 'bet' && s.turn >= 0 ? [s.turn] : s.phase === 'draw' ? [s.turn] : []),
      legal: (s, i) => (i !== s.turn ? [] : s.phase === 'bet' ? betActions(s, i) : s.phase === 'draw' ? drawActions(s, i) : []),
      apply: (s0, a, i) => {
        const s: S = structuredClone(s0);
        const p = s.pl[i];
        if (a.k === 'swap') {
          p.hole = p.hole.filter((c) => !a.cs.includes(c));
          for (let k = 0; k < a.cs.length; k++) {
            if (!s.deck.length) { s.deck = rng(s).shuffle(s.muck || []); s.muck = []; }
            p.hole.push(s.deck.pop()!);
          }
          s.muck = [...(s.muck || []), ...a.cs];
          p.hole = sortHand(p.hole);
          p.drawn = true;
          s.msg = `P${i + 1} draws ${a.cs.length}`;
          const nx = nextFrom(s, i, (j) => !s.pl[j].out && !s.pl[j].folded && !s.pl[j].drawn);
          if (nx < 0) { s.phase = 'bet'; s.turn = nextFrom(s, s.dealer, (j) => canAct(s, j)); if (s.turn < 0 || live(s).filter((x) => canAct(s, x)).length <= 1) runOut(s); }
          else s.turn = nx;
          return s;
        }
        if (a.k === 'fold') p.folded = true;
        else if (a.k === 'call') put(s, i, s.cur - p.bet);
        else if (a.k === 'raise') {
          const add = a.to - p.bet;
          const raiseBy = a.to - s.cur;
          put(s, i, add);
          if (raiseBy >= s.minRaise) s.minRaise = raiseBy;
          if (a.to > s.cur) { s.cur = a.to; s.raises++; for (const [j, q] of s.pl.entries()) if (j !== i && !q.folded && !q.allIn) q.acted = false; }
        }
        p.acted = true;
        afterAction(s, i);
        return s;
      },
      advance: (s0) => {
        const s: S = structuredClone(s0);
        for (const p of s.pl) if (p.stack <= 0) p.out = true;
        const left = s.pl.filter((p) => !p.out).length;
        if (left <= 1 || (s.maxHands && s.handNo >= s.maxHands)) { s.phase = 'over'; return s; }
        s.handNo++;
        startHand(s);
        return s;
      },
      pause: () => 3400,
      view: (s, seat) => ({
        ...s, deck: [], muck: [],
        pl: s.pl.map((p, i) => ({ ...p, hole: i === seat || p.shown ? p.hole : s.v === 'stud' ? p.hole.map((c, k) => (p.up[k] ? c : -1)) : p.hole.map(() => -1) })),
      }),
      result: (s) => {
        if (s.phase !== 'over') return null;
        const best = Math.max(...s.pl.map((p) => p.stack));
        return { winners: s.pl.map((p, i) => (p.stack === best ? i : -1)).filter((i) => i >= 0), scores: s.pl.map((p) => p.stack) };
      },
      active: (s) => s.pl.map((p, i) => (!p.out && (p.stack > 0 || (p.contrib > 0 && !p.folded && s.phase !== 'show')) ? i : -1)).filter((i) => i >= 0),
      finish: (s0) => ({ ...s0, phase: 'over' as const }),
      status: (s, seat) => {
        if (s.phase === 'draw' && s.turn === seat) return 'Choose cards to replace, then Draw';
        if (s.phase === 'bet' && s.turn === seat) { const toCall = s.cur - s.pl[seat].bet; return toCall > 0 ? `${toCall} to call · pot ${pot(s)}` : `Pot ${pot(s)}`; }
        return `Hand ${s.handNo}${s.maxHands ? '/' + s.maxHands : ''} · pot ${pot(s)}`;
      },
      bot: (s, i, level: Level) => {
        if (s.phase === 'draw') return botDraw(s, i);
        const L = betActions(s, i);
        const p = s.pl[i];
        const toCall = s.cur - p.bet;
        const eq = botEquity(s, i, level === 3 ? 220 : 120) + (level === 1 ? (R.f() - 0.5) * 0.4 : 0);
        const potNow = pot(s);
        const odds = toCall / Math.max(1, potNow + toCall);
        const opps = Math.max(1, live(s).length - 1);
        const strong = eq > 0.5 + 0.08 * Math.min(opps, 4) - 0.1;
        const raises = L.filter((a) => a.k === 'raise');
        const find = (k: string) => L.find((a) => a.k === k);
        if (toCall > 0 && eq < odds - 0.04 && !(level === 3 && R.chance(0.06))) return find('fold') || find('check')!;
        if (raises.length && (strong || (level === 3 && toCall === 0 && R.chance(0.12)))) {
          const pick = eq > 0.8 ? raises[raises.length - 1] : eq > 0.65 && raises.length > 2 ? raises[2] : raises[Math.min(1, raises.length - 1)];
          if (pick.to - p.bet <= p.stack * (eq > 0.7 ? 1 : 0.35) || eq > 0.85) return pick;
        }
        return find('check') || find('call') || L[0];
      },
    },
    scene: (vw: any, ctx) => {
      const me = ctx.seat;
      const hands = vw.pl.map((p: Pl, i: number) => (p.out ? 0 : i === me ? p.hole : p.shown || vw.v === 'stud' ? p.hole : p.hole.length));
      const tags = vw.pl.map((p: Pl) => (p.out ? 'out' : p.folded ? `${p.stack} · fold` : `${p.stack}${p.bet ? ` · bet ${p.bet}` : ''}${p.allIn ? ' · all-in' : ''}`));
      const t = table(ctx, { n: vw.n, viewer: me, hands, tags, dealer: vw.dealer, info: [`${vw.v === 'holdem' ? "Texas Hold'em" : vw.v === 'omaha' ? 'Omaha PL' : vw.v === 'draw' ? 'Five Card Draw' : 'Seven Card Stud'} · hand ${vw.handNo}`, `Pot ${vw.pl.reduce((n: number, p: Pl) => n + p.contrib, 0)}`, vw.msg] });
      vw.board.forEach((c: number, i: number) => t.items.push({ k: 'card', id: 'c' + c, v: c, x: t.g.cx - (5 * (CW + 10)) / 2 + i * (CW + 10), y: t.g.cy - CH / 2, z: 40, from: { x: t.g.cx, y: 40 } }));
      const potV = vw.pl.reduce((n: number, p: Pl) => n + p.contrib, 0);
      t.items.push({ k: 'circle', x: t.g.cx, y: t.g.cy + CH / 2 + 34, r: 16, fill: C.gold, stroke: '#7a5b00', sw: 3 });
      t.items.push({ k: 'text', x: t.g.cx + 28, y: t.g.cy + CH / 2 + 41, t: String(potV), size: 22, anchor: 'start', fill: '#fff' });
      if (vw.phase === 'show' && me >= 0 && vw.pl[me].shown) t.items.push({ k: 'text', x: t.g.cx, y: t.g.handY - 60, t: handName(vw.v === 'omaha' ? evalOmaha(vw.pl[me].hole, vw.board) : evalHand([...vw.pl[me].hole, ...vw.board])), size: 20, fill: C.gold });
      const banner = vw.phase === 'show' ? vw.msg.replace(/P(\d)/g, (_: string, d: string) => ctx.names[+d - 1]) : undefined;
      return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
    },
  };
}
