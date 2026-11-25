import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, rankHi, sortHand, suit, SUITS } from '../../kits/cards';
import { table } from '../../kits/table';
import { follow, trickBot, winning, type Play } from '../../kits/tricks';
import { C, type Item } from '../../core/scene';

// seats: 0 South, 1 West, 2 North, 3 East. Partnerships N-S (0,2) and E-W (1,3).
const SEAT = ['S', 'W', 'N', 'E'];
const STRAIN = ['C', 'D', 'H', 'S', 'N'];
const STRAIN_SYM = ['♣', '♦', '♥', '♠', 'NT'];
interface Contract { level: number; strain: number; dbl: number; declarer: number }
interface S {
  seed: number; dealer: number; dealNo: number; deals: number; hands: number[][];
  phase: 'auction' | 'play' | 'trick' | 'done' | 'over';
  calls: { p: number; b: string }[]; turn: number; contract: Contract | null; dummy: number; shown: boolean;
  trick: Play[]; won: number[]; score: number[]; vul: boolean[]; last: { text: string; pts: number[] } | null; winner: number; log: string[];
}

const bidIdx = (b: string) => (+b[0] - 1) * 5 + STRAIN.indexOf(b[1]);
const label = (b: string) => (b === 'P' ? 'Pass' : b === 'X' ? 'Double' : b === 'XX' ? 'Redouble' : b[0] + STRAIN_SYM[STRAIN.indexOf(b[1])]);
const lastBid = (s: S) => [...s.calls].reverse().find((c) => c.b !== 'P' && c.b !== 'X' && c.b !== 'XX');
const lastNonPass = (s: S) => [...s.calls].reverse().find((c) => c.b !== 'P');
const side = (p: number) => p % 2;

function vulFor(dealNo: number, dealer: number) {
  if (dealNo % 4 === 1) return [false, false];
  if (dealNo % 4 === 0) return [true, true];
  const v = [false, false];
  v[side(dealer)] = true;
  return v;
}

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [0, 1, 2, 3].map((i) => sortHand(d.slice(i * 13, i * 13 + 13)));
  s.phase = 'auction';
  s.calls = [];
  s.turn = s.dealer;
  s.contract = null;
  s.dummy = -1;
  s.shown = false;
  s.trick = [];
  s.won = [0, 0, 0, 0];
  s.vul = vulFor(s.dealNo, s.dealer);
}

function calls(s: S, p: number): string[] {
  const out = ['P'];
  const lb = lastBid(s);
  const start = lb ? bidIdx(lb.b) + 1 : 0;
  for (let i = start; i < 35; i++) out.push(`${Math.floor(i / 5) + 1}${STRAIN[i % 5]}`);
  const ln = lastNonPass(s);
  if (ln && side(ln.p) !== side(p)) {
    if (ln.b !== 'X' && ln.b !== 'XX') out.push('X');
    if (ln.b === 'X') out.push('XX');
  }
  return out;
}

function auctionOver(s: S) {
  const n = s.calls.length;
  if (n >= 4 && s.calls.every((c) => c.b === 'P')) return 'passout';
  if (n >= 4 && lastBid(s) && s.calls.slice(-3).every((c) => c.b === 'P')) return 'done';
  return null;
}

function finishAuction(s: S) {
  const lb = lastBid(s)!;
  const strain = STRAIN.indexOf(lb.b[1]);
  const ln = lastNonPass(s)!;
  const dbl = ln.b === 'XX' ? 2 : ln.b === 'X' ? 1 : 0;
  const declarer = s.calls.find((c) => side(c.p) === side(lb.p) && c.b.length === 2 && c.b[1] === lb.b[1])!.p;
  s.contract = { level: +lb.b[0], strain, dbl, declarer };
  s.dummy = (declarer + 2) % 4;
  s.phase = 'play';
  s.turn = (declarer + 1) % 4;
}

const trumpOf = (s: S) => (s.contract && s.contract.strain < 4 ? s.contract.strain : -1);

function scoreDeal(s: S): { text: string; pts: number[] } {
  const k = s.contract!;
  const ds = side(k.declarer);
  const tricks = s.won[ds] + s.won[ds + 2];
  const need = 6 + k.level;
  const vul = s.vul[ds];
  const mult = k.dbl === 2 ? 4 : k.dbl === 1 ? 2 : 1;
  const pts = [0, 0];
  const name = `${k.level}${STRAIN_SYM[k.strain]}${k.dbl === 2 ? 'XX' : k.dbl ? 'X' : ''} by ${SEAT[k.declarer]}`;
  if (tricks >= need) {
    const per = k.strain < 2 ? 20 : 30;
    let cp = k.strain === 4 ? 40 + 30 * (k.level - 1) : per * k.level;
    cp *= mult;
    let total = cp + (cp >= 100 ? (vul ? 500 : 300) : 50);
    if (k.level === 6) total += vul ? 750 : 500;
    if (k.level === 7) total += vul ? 1500 : 1000;
    if (k.dbl) total += k.dbl === 2 ? 100 : 50;
    const over = tricks - need;
    total += over * (k.dbl === 0 ? (k.strain === 4 ? 30 : per) : (vul ? 200 : 100) * (k.dbl === 2 ? 2 : 1));
    pts[ds] = total;
    return { text: `${name} made${over ? ` +${over}` : ''}: ${total}`, pts };
  }
  const down = need - tricks;
  let pen = 0;
  if (!k.dbl) pen = down * (vul ? 100 : 50);
  else {
    for (let i = 1; i <= down; i++) pen += vul ? (i === 1 ? 200 : 300) : i === 1 ? 100 : i <= 3 ? 200 : 300;
    if (k.dbl === 2) pen *= 2;
  }
  pts[1 - ds] = pen;
  return { text: `${name} down ${down}: ${pen} to defenders`, pts };
}

// ---------- computer bidding (simplified natural system) ----------
const hcpOf = (h: number[]) => h.reduce((n, c) => n + Math.max(0, rankHi(c) - 10), 0);
const lens = (h: number[]) => [0, 1, 2, 3].map((su) => h.filter((c) => suit(c) === su).length);
/** 4-3-3-3, 4-4-3-2 or 5-3-3-2 */
const balanced = (L: number[]) => { const s = L.slice().sort((a, b) => a - b); return s[0] >= 2 && s[1] >= 3; };

function partnerShown(s: S, p: number) {
  const pa = (p + 2) % 4;
  let min = 0;
  const suits = new Set<number>();
  let nt = false;
  s.calls.forEach((c, i) => {
    if (c.p !== pa || c.b.length !== 2) return;
    const st = STRAIN.indexOf(c.b[1]);
    const before = s.calls.slice(0, i);
    const opened = !before.some((x) => x.b.length === 2);
    if (opened) min = c.b === '1N' ? 15 : c.b === '2N' ? 20 : c.b === '2C' ? 22 : +c.b[0] >= 2 && st < 4 ? 6 : 12;
    else min = Math.max(min + 3, before.some((x) => x.p === p && x.b.length === 2) ? 6 : 8);
    if (st < 4) suits.add(st); else nt = true;
  });
  const passedOpening = s.calls.some((c) => c.p === pa && c.b === 'P') && min === 0;
  return { min: passedOpening ? 0 : min, suits, nt, bid: min > 0 };
}

function botCall(s: S, p: number, level: Level): string {
  const h = s.hands[p];
  const hcp = hcpOf(h), L = lens(h);
  const pts = hcp + L.reduce((n, l) => n + Math.max(0, l - 4), 0);
  const legal = calls(s, p);
  const can = (b: string) => legal.includes(b);
  const anyBid = s.calls.some((c) => c.b.length === 2);
  const ours = s.calls.some((c) => side(c.p) === side(p) && c.b.length === 2);
  const lb = lastBid(s);
  const pick = (b: string) => (can(b) ? b : 'P');
  if (level === 1 && R.chance(0.15)) return 'P';
  // opening
  if (!anyBid) {
    if (hcp >= 22) return pick('2C');
    if (balanced(L) && hcp >= 15 && hcp <= 17) return pick('1N');
    if (balanced(L) && hcp >= 20 && hcp <= 21) return pick('2N');
    if (pts >= 12 + (level === 1 ? 1 : 0)) {
      const major = L[3] >= 5 || L[2] >= 5 ? (L[3] >= L[2] ? 3 : 2) : -1;
      const st = major >= 0 ? major : L[1] > L[0] ? 1 : 0;
      return pick('1' + STRAIN[st]);
    }
    const six = [1, 2, 3].find((su) => L[su] >= 6 && hcp >= 6 && hcp <= 10);
    if (six != null) return pick('2' + STRAIN[six]);
    return 'P';
  }
  if (!ours) {
    // overcall / double
    if (lb && hcp >= 8) {
      const five = [3, 2, 1, 0].find((su) => L[su] >= 5 && h.filter((c) => suit(c) === su && rankHi(c) >= 12).length >= 1);
      const lvlNeeded = (su: number) => (bidIdx(lb.b) < bidIdx('1' + STRAIN[su]) ? 1 : bidIdx(lb.b) < bidIdx('2' + STRAIN[su]) ? 2 : 3);
      if (five != null && (lvlNeeded(five) === 1 || (lvlNeeded(five) === 2 && hcp >= 11))) return pick(lvlNeeded(five) + STRAIN[five]);
      if (balanced(L) && hcp >= 15 && hcp <= 18 && can('1N') && +lb.b[0] === 1) return '1N';
      if (hcp >= 13 && L[STRAIN.indexOf(lb.b[1])] <= 2 && can('X') && +lb.b[0] <= 2) return 'X';
    }
    return 'P';
  }
  // our side is bidding: aim for the right strain and level from combined strength
  const pa = partnerShown(s, p);
  const combined = pts + pa.min + 2;
  let strain = -1;
  for (const su of [3, 2]) if (pa.suits.has(su) && L[su] >= 3) strain = su;
  if (strain < 0) for (const su of [3, 2]) if (L[su] >= 5 && (pa.suits.has(su) || !pa.bid)) strain = su;
  if (strain < 0) for (const su of [1, 0]) if (pa.suits.has(su) && L[su] >= 4) strain = su;
  if (strain < 0) { const six = [3, 2, 1, 0].find((su) => L[su] >= 6); if (six != null) strain = six; }
  if (strain < 0) strain = balanced(L) || pa.nt ? 4 : L.indexOf(Math.max(...L));
  const major = strain === 2 || strain === 3;
  let target = 0;
  if (strain === 4) target = combined >= 37 ? 7 : combined >= 33 ? 6 : combined >= 25 ? 3 : combined >= 23 ? 2 : 1;
  else if (major) target = combined >= 37 ? 7 : combined >= 33 ? 6 : combined >= 26 ? 4 : combined >= 23 ? 3 : 2;
  else target = combined >= 37 ? 7 : combined >= 33 ? 6 : combined >= 29 ? 5 : combined >= 26 ? 3 : 2;
  if (!major && strain < 4 && combined >= 26 && combined < 29 && balanced(L)) { strain = 4; target = 3; }
  if (pa.min === 0 && pts < 10) target = Math.min(target, 1);
  for (let lv = 1; lv <= target; lv++) {
    const b = `${lv}${STRAIN[strain]}`;
    if (can(b)) return b;
  }
  // opponents outbid us — double if we clearly hold the balance of strength
  const ln = lastNonPass(s);
  if (ln && side(ln.p) !== side(p) && can('X') && combined >= 24 && hcp >= 12 && level >= 2 && +(lb?.b[0] || 0) >= 3) return 'X';
  return 'P';
}

// ---------- computer card play ----------
function botPlay(s: S, seat: number, level: Level): number {
  const L = follow(s.hands[seat], s.trick);
  if (level === 1 && R.chance(0.3)) return R.pick(L);
  const trump = trumpOf(s);
  const k = s.contract!;
  const declSide = side(k.declarer);
  if (!s.trick.length) {
    const opening = s.won.every((w) => w === 0) && s.hands[seat].length === 13;
    if (opening) {
      const partnerSuit = [...s.calls].filter((c) => c.p === (seat + 2) % 4 && c.b.length === 2 && c.b[1] !== 'N').map((c) => STRAIN.indexOf(c.b[1])).pop();
      if (partnerSuit != null) { const cs = L.filter((c) => suit(c) === partnerSuit).sort((a, b) => rankHi(b) - rankHi(a)); if (cs.length) return cs.length <= 2 ? cs[0] : cs[cs.length - 1]; }
      for (let su = 0; su < 4; su++) {
        const cs = L.filter((c) => suit(c) === su).map(rankHi).sort((a, b) => b - a);
        if (cs.length >= 3 && cs[0] - cs[1] === 1 && cs[0] >= 12 && su !== trump) return L.find((c) => suit(c) === su && rankHi(c) === cs[0])!;
      }
      const bySuit = [0, 1, 2, 3].filter((su) => su !== trump).map((su) => L.filter((c) => suit(c) === su)).filter((a) => a.length).sort((a, b) => b.length - a.length);
      if (bySuit.length) { const a = bySuit[0].slice().sort((x, y) => rankHi(y) - rankHi(x)); return a[Math.min(3, a.length - 1)]; }
    }
    // declarer draws trumps while opponents may still hold them
    if (side(seat) === declSide && trump >= 0) {
      const mine = s.hands[k.declarer].concat(s.hands[s.dummy]).filter((c) => suit(c) === trump).length;
      const outThere = 13 - mine - countPlayed(s, trump);
      const myTrumps = L.filter((c) => suit(c) === trump).sort((a, b) => rankHi(b) - rankHi(a));
      if (outThere > 0 && myTrumps.length && mine >= 7) return myTrumps[0];
    }
  }
  return trickBot({ legal: L, trick: s.trick, me: seat, trump, players: 4, partners: true });
}
/** cards of a suit already played (public knowledge: everything no longer in a hand) */
function countPlayed(s: S, su: number) {
  return 13 - s.hands.flat().filter((c) => suit(c) === su).length;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Contract bridge for two partnerships (you sit South, opposite North). Bid for the number of tricks your side will win, then try to make that contract.

## Auction
- Starting with the dealer, players bid a level (1–7) and a strain (♣ ♦ ♥ ♠ or NT). A bid of 4♥ promises 6 + 4 = 10 tricks with hearts as trumps.
- Each bid must be higher than the last. You may also Pass, Double an opponent's bid, or Redouble their double.
- Three passes in a row end the auction. The first player of the winning side to name the final strain is **declarer**.

## Play
- The player left of declarer leads; then declarer's partner (the **dummy**) lays their hand face up and declarer plays both hands.
- Follow suit if you can. The highest trump, or the highest card of the suit led, wins.

## Scoring (Chicago)
Four deals with changing vulnerability. Making a contract scores trick points plus game (300/500), part-score (50) or slam bonuses; failing gives the defenders penalty points. Highest total after four (or eight) deals wins.`,
  options: [{ key: 'deals', label: 'Deals', type: 'select', default: 4, choices: [{ value: 4, label: '4 (one Chicago)' }, { value: 8, label: '8' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 0, dealNo: 1, deals: o.options.deals || 4, hands: [], phase: 'auction', calls: [], turn: 0, contract: null, dummy: -1, shown: false, trick: [], won: [], score: [0, 0], vul: [false, false], last: null, winner: -1, log: [] }; deal(s); return s; },
    toAct: (s) => (s.phase === 'auction' ? [s.turn] : s.phase === 'play' ? [s.turn === s.dummy ? s.contract!.declarer : s.turn] : []),
    legal: (s, p) => {
      if (s.phase === 'auction' && p === s.turn) return calls(s, p).map((b) => ({ k: 'call', b, path: ['@' + b], label: label(b) }));
      if (s.phase === 'play') {
        const actor = s.turn === s.dummy ? s.contract!.declarer : s.turn;
        if (p !== actor) return [];
        return follow(s.hands[s.turn], s.trick).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      }
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'call') {
        s.calls.push({ p, b: a.b });
        s.turn = (p + 1) % 4;
        const end = auctionOver(s);
        if (end === 'passout') { s.last = { text: 'Passed out', pts: [0, 0] }; s.phase = 'done'; }
        else if (end === 'done') finishAuction(s);
        return s;
      }
      const who = s.turn;
      s.hands[who] = s.hands[who].filter((c) => c !== a.c);
      s.trick.push({ p: who, c: a.c });
      s.shown = true;
      if (s.trick.length === 4) { s.phase = 'trick'; s.winner = winning(s.trick, trumpOf(s)).p; } else s.turn = (who + 1) % 4;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        s.won[s.winner]++; s.turn = s.winner; s.trick = []; s.winner = -1;
        if (s.hands.every((h) => !h.length)) { s.last = scoreDeal(s); s.phase = 'done'; } else s.phase = 'play';
      } else if (s.phase === 'done') {
        s.score = s.score.map((x, t) => x + s.last!.pts[t]);
        s.log.push(s.last!.text);
        if (s.dealNo >= s.deals) s.phase = 'over';
        else { s.dealNo++; s.dealer = (s.dealer + 1) % 4; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 900 : 3600),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat || (i === s.dummy && s.shown) || (s.contract && i === s.dummy && seat === s.contract.declarer && s.shown) ? h : h.length)) }),
    result: (s) => (s.phase === 'over' ? { winners: s.score[0] >= s.score[1] ? [0, 2] : [1, 3], draw: s.score[0] === s.score[1], text: `N-S ${s.score[0]} · E-W ${s.score[1]}` } : null),
    status: (s, seat) => {
      if (s.phase === 'auction') return s.turn === seat ? 'Your call' : '';
      if (s.phase === 'play' && s.turn === s.dummy && s.contract!.declarer === seat) return "Play from dummy's hand";
      return '';
    },
    bot: (s, p, level) => {
      if (s.phase === 'auction') { const b = botCall(s, p, level); return { k: 'call', b, path: ['@' + b], label: label(b) }; }
      const c = botPlay(s, s.turn, level);
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat;
    const us = side(me);
    const k: Contract | null = v.contract;
    const tags = [0, 1, 2, 3].map((p) => SEAT[p] + (k ? (p === k.declarer ? ' · declarer' : p === v.dummy ? ' · dummy' : '') + ` · ${v.won[p]}` : '') + (v.vul[side(p)] ? ' · vul' : ''));
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const dummyLegal = v.phase === 'play' && v.turn === v.dummy;
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner, dealer: v.dealer,
      info: [`Deal ${v.dealNo}/${v.deals} · N-S ${v.score[0]} · E-W ${v.score[1]}`, k ? `Contract ${k.level}${STRAIN_SYM[k.strain]}${k.dbl === 2 ? ' XX' : k.dbl ? ' X' : ''} by ${SEAT[k.declarer]} · needs ${6 + k.level}` : 'Auction', k ? `Tricks: declarer ${v.won[side(k.declarer)] + v.won[side(k.declarer) + 2]} · defence ${v.won[1 - side(k.declarer)] + v.won[3 - side(k.declarer)]}` : ''],
      dim: v.phase === 'play' && ctx.legal.length && !dummyLegal ? (c) => !legalCards.has(c) : undefined,
    });
    // auction record, top-right
    if (v.calls.length && (v.phase === 'auction' || v.phase === 'done' || ctx.portrait === false)) {
      const items: Item[] = [];
      const x0 = t.w - 290, y0 = 30;
      ['W', 'N', 'E', 'S'].forEach((n, i) => items.push({ k: 'text', x: x0 + i * 68, y: y0, t: n, size: 16, fill: C.muted, z: 70 }));
      const col = (p: number) => [3, 0, 1, 2][p];
      let row = 0, colPrev = -1;
      v.calls.slice(-16).forEach((c: any) => {
        const cc = col(c.p);
        if (cc <= colPrev) row++;
        colPrev = cc;
        items.push({ k: 'text', x: x0 + cc * 68, y: y0 + 24 + row * 22, t: label(c.b).replace('Double', 'X').replace('Redouble', 'XX'), size: 16, fill: c.b === 'P' ? C.muted : '#fff', z: 70 });
      });
      items.unshift({ k: 'rect', x: x0 - 40, y: y0 - 22, w: 300, h: 34 + (row + 1) * 22, r: 10, fill: 'rgba(13,17,23,.55)', z: 69 });
      t.items.push(...items);
    }
    const banner = v.phase === 'done' && v.last ? v.last.text : undefined;
    void rank;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
