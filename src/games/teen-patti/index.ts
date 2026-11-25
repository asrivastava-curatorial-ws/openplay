/** Teen Patti — three-card Indian poker for play chips. Everyone pays the boot and gets three cards
 *  face down. Play blind (you have not looked) and your chaal costs the current stake; once you see
 *  your cards a chaal costs twice that. Pack to fold, ask the player before you for a side show,
 *  or call for a show when only two are left. Variants: Classic, Muflis (lowest wins) and Joker
 *  (one rank is wild each hand). */
import type { Action, Level, TurnGame } from '../../core/types';
import { R, rng } from '../../core/rng';
import { deck, rankHi, suit } from '../../kits/cards';
import { table } from '../../kits/table';
import { C } from '../../core/scene';
import { youVerbs } from '../../core/util';

export const NAMES = ['High card', 'Pair', 'Colour', 'Sequence', 'Pure sequence', 'Trail'];
type Variant = 'classic' | 'muflis' | 'joker';
interface Pl { stack: number; hole: number[]; seen: boolean; packed: boolean; out: boolean; shown: boolean; contrib: number; blinds: number }
export interface S {
  seed: number; n: number; v: Variant; pl: Pl[]; dealer: number; deck: number[]; turn: number; stake: number; boot: number; potLimit: number; maxStake: number;
  handNo: number; maxHands: number; phase: 'bet' | 'side' | 'show' | 'over'; side: { from: number; to: number } | null; msg: string; win: number[]; joker: number;
}

// ------------------------------------------------------------------ hands
const B = 16;
/** sequence order: A-K-Q is the best run, then A-2-3, then K-Q-J down to 4-3-2 */
function seqKey(r: number[]): number { if (r[0] === 14 && r[1] === 13 && r[2] === 12) return 15; if (r[0] === 14 && r[1] === 3 && r[2] === 2) return 14; return r[0] - r[1] === 1 && r[1] - r[2] === 1 ? r[0] : 0; }
/** strength of three cards in classic Teen Patti (higher is better) */
export function strength(cards: number[]): number {
  const r = cards.map(rankHi).sort((a, b) => b - a), colour = suit(cards[0]) === suit(cards[1]) && suit(cards[1]) === suit(cards[2]), sk = seqKey(r);
  const v = (cat: number, a: number, b = 0, c = 0) => ((cat * B + a) * B + b) * B + c;
  if (r[0] === r[2]) return v(5, r[0]);
  if (sk && colour) return v(4, sk);
  if (sk) return v(3, sk);
  if (colour) return v(2, r[0], r[1], r[2]);
  if (r[0] === r[1] || r[1] === r[2]) { const pr = r[1], k = r[0] === r[1] ? r[2] : r[0]; return v(1, pr, k); }
  return v(0, r[0], r[1], r[2]);
}
export const category = (v: number) => Math.floor(v / (B * B * B));
const ALL = deck();
/** best value with the joker rank wild: try every card in place of each joker */
function bestWith(cards: number[], jokerRank: number): number {
  const wild = cards.filter((c) => rankHi(c) === jokerRank), fixed = cards.filter((c) => rankHi(c) !== jokerRank);
  if (!wild.length) return strength(cards);
  if (wild.length === 3) return strength([ALL[0], ALL[13], ALL[26]]); // three aces
  let best = -1;
  if (wild.length === 1) { for (const x of ALL) if (!fixed.includes(x)) best = Math.max(best, strength([...fixed, x])); }
  else for (const x of ALL) for (const y of ALL) if (x < y && !fixed.includes(x) && !fixed.includes(y)) best = Math.max(best, strength([...fixed, x, y]));
  return best;
}
export function value(s: Pick<S, 'v' | 'joker'>, cards: number[]) {
  if (s.v === 'joker') return bestWith(cards, s.joker);
  return s.v === 'muflis' ? -strength(cards) : strength(cards);
}
export const handName = (s: Pick<S, 'v' | 'joker'>, cards: number[]) => (s.v === 'muflis' ? 'Muflis: ' : '') + NAMES[category(Math.abs(s.v === 'joker' ? bestWith(cards, s.joker) : strength(cards)))];
/** how a hand ranks among every possible three-card hand (0 worst, 1 best) */
let SORTED: number[] | null = null;
function percentile(s: Pick<S, 'v' | 'joker'>, cards: number[]) {
  if (!SORTED) { SORTED = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) SORTED.push(strength([ALL[a], ALL[b], ALL[c]])); SORTED.sort((x, y) => x - y); }
  const raw = s.v === 'joker' ? bestWith(cards, s.joker) : strength(cards);
  let lo = 0, hi = SORTED.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (SORTED[m] < raw) lo = m + 1; else hi = m; }
  const p = lo / SORTED.length;
  // with a wild rank every hand is stronger, so the same value ranks lower among joker hands
  return s.v === 'muflis' ? 1 - p : s.v === 'joker' ? p * p : p;
}

// ------------------------------------------------------------------ table rules
const live = (s: S) => s.pl.map((p, i) => (!p.out && !p.packed ? i : -1)).filter((i) => i >= 0);
export const pot = (s: S) => s.pl.reduce((n, p) => n + p.contrib, 0);
const nextLive = (s: S, i: number) => { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (!s.pl[j].out && !s.pl[j].packed) return j; } return -1; };
const prevLive = (s: S, i: number) => { for (let k = 1; k <= s.n; k++) { const j = (i - k + s.n) % s.n; if (!s.pl[j].out && !s.pl[j].packed) return j; } return -1; };
/** a chaal costs the stake if you are blind, twice the stake once you have seen your cards */
export const chaalCost = (s: S, i: number, raise = false) => (s.pl[i].seen ? 2 : 1) * (raise ? s.stake * 2 : s.stake);
function pay(s: S, i: number, amt: number) { const p = s.pl[i], a = Math.min(amt, p.stack); p.stack -= a; p.contrib += a; }

function startHand(s: S) {
  const r = rng({ seed: s.seed + s.handNo * 7919 });
  s.deck = r.shuffle(deck());
  s.msg = ''; s.win = []; s.side = null; s.stake = s.boot; s.phase = 'bet';
  s.joker = s.v === 'joker' ? rankHi(s.deck[0]) : 0;
  for (const p of s.pl) Object.assign(p, { hole: [], seen: false, packed: p.out, shown: false, contrib: 0, blinds: 0 });
  do s.dealer = (s.dealer + 1) % s.n; while (s.pl[s.dealer].out);
  for (const [i, p] of s.pl.entries()) if (!p.out) { p.hole = [s.deck.pop()!, s.deck.pop()!, s.deck.pop()!]; pay(s, i, s.boot); }
  s.turn = nextLive(s, s.dealer);
}
function settle(s: S, winners: number[], why: string) {
  const total = pot(s), share = Math.floor(total / winners.length);
  s.win = s.pl.map(() => 0);
  winners.forEach((w, k) => { const got = share + (k === 0 ? total - share * winners.length : 0); s.pl[w].stack += got; s.win[w] = got; });
  s.msg = `${winners.map((w) => `P${w + 1}`).join(' & ')} won ${total}${why ? ' · ' + why : ''}`;
  s.phase = 'show';
}
function showAll(s: S, among: number[], why: string) {
  for (const i of among) s.pl[i].shown = true;
  const best = Math.max(...among.map((i) => value(s, s.pl[i].hole)));
  const w = among.filter((i) => value(s, s.pl[i].hole) === best);
  settle(s, w, `${why}${why ? ' — ' : ''}${handName(s, s.pl[w[0]].hole)}`);
}
function afterBet(s: S, i: number) {
  const left = live(s);
  if (left.length === 1) { settle(s, left, 'everyone else packed'); return; }
  if (pot(s) >= s.potLimit) { showAll(s, left, 'pot limit reached'); return; }
  s.turn = nextLive(s, i);
}

function actions(s: S, i: number): Action[] {
  if (s.phase === 'side') return s.side && s.side.to === i ? [{ k: 'acc', path: ['@acc'], label: 'Accept side show' }, { k: 'deny', path: ['@deny'], label: 'Refuse' }] : [];
  if (s.phase !== 'bet' || s.turn !== i) return [];
  const p = s.pl[i], out: Action[] = [{ k: 'pack', path: ['@pack'], label: 'Pack' }];
  if (!p.seen) out.push({ k: 'see', path: ['@see'], label: 'See cards' });
  const c = chaalCost(s, i), cr = chaalCost(s, i, true), left = live(s);
  if (p.stack >= c) out.push({ k: 'chaal', amt: c, path: ['@chaal'], label: `${p.seen ? 'Chaal' : 'Blind'} ${c}` });
  if (p.stack >= cr && s.stake * 2 <= s.maxStake) out.push({ k: 'chaal', amt: cr, raise: true, path: ['@raise'], label: `Raise ${cr}` });
  if (left.length === 2) out.push({ k: 'show', amt: Math.min(c, p.stack), path: ['@show'], label: p.stack >= c ? `Show ${c}` : `Show (all in ${p.stack})` });
  else if (p.seen && p.stack >= c) { const pv = prevLive(s, i); if (pv >= 0 && s.pl[pv].seen) out.push({ k: 'side', amt: c, to: pv, path: ['@side'], label: `Side show ${c}` }); }
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Teen Patti
Three-card poker from India, played here for play chips only.

- Everyone puts the **boot** in the pot and gets three cards face down. Play goes round from the dealer's left.
- **Blind:** you have not looked at your cards. Your chaal costs the current stake. You may *See cards* at any time on your turn.
- **Seen:** once you have looked, a chaal costs twice the stake. A **raise** doubles the stake.
- **Pack** to drop out of the hand.
- **Side show:** a seen player can pay a chaal and ask the player before them (who must also be seen) to compare cards privately. If they accept, the weaker hand packs; on a tie the one who asked packs.
- **Show:** when only two players are left, either may pay a chaal and call for a show. The better hand wins; on a tie the one who asked loses.
- When the pot reaches the **pot limit**, everyone left shows and the best hand wins.

## Hands (best first)
**Trail** (three of a kind, A-A-A best) · **Pure sequence** (a run in one suit) · **Sequence** (a run) · **Colour** (three of a suit) · **Pair** · **High card**. A-K-Q is the best run, then A-2-3, then K-Q-J down to 4-3-2.

## Variants
**Muflis:** the order is turned upside down — the lowest hand wins. **Joker:** one rank, shown in the middle of the table, is wild each hand.

The game ends when one player has all the chips or the hand limit is reached (most chips wins).`,
  options: [
    { key: 'variant', label: 'Variant', type: 'select', default: 'classic', choices: [{ value: 'classic', label: 'Classic' }, { value: 'muflis', label: 'Muflis (lowest wins)' }, { value: 'joker', label: 'Joker' }] },
    { key: 'stack', label: 'Starting chips', type: 'select', default: 1000, choices: [{ value: 500, label: '500' }, { value: 1000, label: '1000' }, { value: 2000, label: '2000' }] },
    { key: 'hands', label: 'Hand limit', type: 'select', default: 20, choices: [{ value: 10, label: '10' }, { value: 20, label: '20' }, { value: 0, label: 'None' }] },
  ],
  sound: (a) => (a.k === 'pack' ? null : a.k === 'see' ? 'flip' : a.k === 'show' || a.k === 'acc' ? 'card' : 'coin'),
  engine: {
    hidden: true,
    setup: (o) => {
      const start = o.options.stack || 1000, boot = Math.max(5, Math.round(start / 100));
      const s: S = {
        seed: o.seed, n: o.players, v: o.options.variant || 'classic', dealer: o.players - 1, deck: [], turn: 0, stake: boot, boot, potLimit: boot * 128, maxStake: boot * 32,
        handNo: 1, maxHands: o.options.hands ?? 20, phase: 'bet', side: null, msg: '', win: [], joker: 0,
        pl: Array.from({ length: o.players }, () => ({ stack: start, hole: [], seen: false, packed: false, out: false, shown: false, contrib: 0, blinds: 0 })),
      };
      startHand(s);
      return s;
    },
    toAct: (s) => (s.phase === 'side' && s.side ? [s.side.to] : s.phase === 'bet' ? [s.turn] : []),
    legal: (s, i) => actions(s, i),
    apply: (s0, a, i) => {
      const s: S = structuredClone(s0), p = s.pl[i];
      if (a.k === 'see') { p.seen = true; s.msg = `P${i + 1} looks at the cards`; return s; }
      if (a.k === 'pack') { p.packed = true; s.msg = `P${i + 1} packs`; afterBet(s, i); return s; }
      if (a.k === 'chaal') { pay(s, i, a.amt); if (a.raise) s.stake *= 2; if (!p.seen) p.blinds++; s.msg = `P${i + 1} ${a.raise ? 'raises' : p.seen ? 'chaal' : 'blind'} ${a.amt}`; afterBet(s, i); return s; }
      if (a.k === 'show') {
        pay(s, i, a.amt);
        const other = live(s).find((j) => j !== i)!, vi = value(s, p.hole), vo = value(s, s.pl[other].hole);
        p.shown = s.pl[other].shown = true;
        settle(s, [vi > vo ? i : other], `show — ${handName(s, (vi > vo ? p : s.pl[other]).hole)}`);
        return s;
      }
      if (a.k === 'side') { pay(s, i, a.amt); s.side = { from: i, to: a.to }; s.phase = 'side'; s.msg = `P${i + 1} asks P${a.to + 1} for a side show`; return s; }
      if (a.k === 'acc' || a.k === 'deny') {
        const { from, to } = s.side!;
        s.side = null; s.phase = 'bet';
        if (a.k === 'acc') {
          const loser = value(s, s.pl[from].hole) > value(s, s.pl[to].hole) ? to : from;
          s.pl[loser].packed = true;
          s.msg = `Side show: P${loser + 1} packs`;
        } else s.msg = `P${to + 1} refuses the side show`;
        afterBet(s, from);
        return s;
      }
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      for (const p of s.pl) if (p.stack < s.boot) p.out = true;
      if (s.pl.filter((p) => !p.out).length <= 1 || (s.maxHands && s.handNo >= s.maxHands)) { s.phase = 'over'; return s; }
      s.handNo++;
      startHand(s);
      return s;
    },
    pause: () => 3200,
    view: (s, seat) => ({ ...s, deck: [], pl: s.pl.map((p, i) => ({ ...p, hole: (i === seat && p.seen) || p.shown ? p.hole : p.hole.map(() => -1) })) }),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const best = Math.max(...s.pl.map((p) => p.stack));
      return { winners: s.pl.map((p, i) => (p.stack === best ? i : -1)).filter((i) => i >= 0), scores: s.pl.map((p) => p.stack) };
    },
    finish: (s0) => ({ ...s0, phase: 'over' as const }),
    status: (s, seat) => {
      if (s.phase === 'side' && s.side?.to === seat) return `P${s.side.from + 1} asks you for a side show`;
      if (s.phase === 'bet' && s.turn === seat) return `Your turn · stake ${s.stake} · pot ${pot(s)}${s.pl[seat].seen ? '' : ' · playing blind'}`;
      return `Hand ${s.handNo}${s.maxHands ? '/' + s.maxHands : ''} · stake ${s.stake} · pot ${pot(s)}`;
    },
    bot: (s, i, level: Level) => {
      const L = actions(s, i), find = (k: string, raise = false) => L.find((a) => a.k === k && !!a.raise === raise), p = s.pl[i];
      const opps = live(s).length - 1, noise = level === 1 ? (R.f() - 0.5) * 0.5 : level === 2 ? (R.f() - 0.5) * 0.15 : 0;
      if (s.phase === 'side') { const st = percentile(s, p.hole) + noise; return st > 0.55 ? find('acc')! : find('deny')!; }
      // blind for a couple of rounds is cheap; then look
      if (!p.seen) {
        const lookNow = p.blinds >= (level === 3 ? 2 : 1) + Math.floor(R.f() * 2) || s.stake >= s.boot * 4 || R.chance(0.25);
        if (lookNow) return find('see')!;
        return find('chaal') || find('show') || find('pack')!;
      }
      const st = Math.pow(percentile(s, p.hole), Math.max(1, opps * 0.8)) + noise;
      const cost = chaalCost(s, i), odds = cost / (pot(s) + cost);
      if (opps === 1 && find('show') && (st > 0.62 || (st > 0.4 && s.stake >= s.boot * 8))) return find('show')!;
      if (st > 0.82 && find('chaal', true) && R.chance(level === 3 ? 0.7 : 0.5)) return find('chaal', true)!;
      if (st > 0.35 && st < 0.6 && find('side') && R.chance(0.35)) return find('side')!;
      if (st > Math.max(0.18, odds + 0.08) || (level === 3 && R.chance(0.08))) return find('chaal') || find('show') || find('pack')!;
      return find('pack')!;
    },
  },
  scene: (vw: any, ctx) => {
    const me = ctx.seat;
    const hands = vw.pl.map((p: Pl) => (p.out ? 0 : p.hole.some((c) => c < 0) ? p.hole.length : p.hole));
    const tags = vw.pl.map((p: Pl) => (p.out ? 'out' : p.packed ? `${p.stack} · packed` : `${p.stack} · ${p.seen ? 'seen' : 'blind'}`));
    const variant = vw.v === 'muflis' ? 'Muflis' : vw.v === 'joker' ? 'Joker' : 'Classic';
    const t = table(ctx, { n: vw.n, viewer: me, hands, tags, dealer: vw.dealer, info: [`Teen Patti · ${variant} · hand ${vw.handNo}`, `Stake ${vw.stake} · pot limit ${vw.potLimit}`, youVerbs(vw.msg.replace(/P(\d)/g, (_: string, d: string) => ctx.names[+d - 1]))] });
    const potV = vw.pl.reduce((n: number, p: Pl) => n + p.contrib, 0);
    t.items.push({ k: 'circle', x: t.g.cx, y: t.g.cy, r: 22, fill: C.gold, stroke: '#7a5b00', sw: 3 });
    t.items.push({ k: 'text', x: t.g.cx, y: t.g.cy + 8, t: String(potV), size: 20, fill: '#3e2a00' });
    t.items.push({ k: 'text', x: t.g.cx, y: t.g.cy + 48, t: `pot · stake ${vw.stake}`, size: 16, fill: '#fff' });
    if (vw.v === 'joker') t.items.push({ k: 'text', x: t.g.cx, y: t.g.cy - 40, t: `Joker: ${['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][vw.joker]}s are wild`, size: 18, fill: C.gold });
    if (me >= 0 && vw.pl[me].hole.every((c: number) => c >= 0) && vw.pl[me].hole.length) t.items.push({ k: 'text', x: t.g.cx, y: t.g.handY - 26, t: handName(vw, vw.pl[me].hole), size: 18, fill: C.gold });
    else if (me >= 0 && !vw.pl[me].out && !vw.pl[me].packed && vw.phase === 'bet') t.items.push({ k: 'text', x: t.g.cx, y: t.g.handY - 26, t: 'Your cards are face down — you are playing blind', size: 16, fill: '#c9d1d9' });
    const banner = vw.phase === 'show' ? youVerbs(vw.msg.replace(/P(\d)/g, (_: string, d: string) => ctx.names[+d - 1])) : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
