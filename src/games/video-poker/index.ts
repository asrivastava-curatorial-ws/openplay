import type { TurnGame, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { deck, rank, rankHi, suit } from '../../kits/cards';
import { category, evalHand } from '../../kits/poker';
import { C, CW, CH, type Item } from '../../core/scene';

interface S { seed: number; game: 'job' | 'deuces'; credits: number; start: number; bet: number; hand: number[]; held: boolean[]; deck: number[]; phase: 'bet' | 'hold' | 'over'; last: { name: string; win: number } | null; hands: number }

const JOB: [string, number][] = [['Royal flush', 250], ['Straight flush', 50], ['Four of a kind', 25], ['Full house', 9], ['Flush', 6], ['Straight', 4], ['Three of a kind', 3], ['Two pair', 2], ['Jacks or better', 1]];
const DW: [string, number][] = [['Natural royal', 250], ['Four deuces', 200], ['Wild royal', 25], ['Five of a kind', 15], ['Straight flush', 9], ['Four of a kind', 5], ['Full house', 3], ['Flush', 2], ['Straight', 2], ['Three of a kind', 1]];

function jacksOrBetter(h: number[]): string | null {
  const v = evalHand(h), cat = category(v);
  const ranks = h.map(rankHi);
  const flush = h.every((c) => suit(c) === suit(h[0]));
  if (cat === 8) return ranks.includes(14) && ranks.includes(13) && flush ? 'Royal flush' : 'Straight flush';
  if (cat === 7) return 'Four of a kind';
  if (cat === 6) return 'Full house';
  if (cat === 5) return 'Flush';
  if (cat === 4) return 'Straight';
  if (cat === 3) return 'Three of a kind';
  if (cat === 2) return 'Two pair';
  if (cat === 1) { const pair = ranks.find((r, i) => ranks.indexOf(r) !== i)!; return pair >= 11 ? 'Jacks or better' : null; }
  return null;
}

function deucesWild(h: number[]): string | null {
  const d = h.filter((c) => rank(c) === 2).length;
  const nat = h.filter((c) => rank(c) !== 2);
  const rs = nat.map(rankHi);
  const flush = nat.every((c) => suit(c) === suit(nat[0] ?? 0));
  const counts = new Map<number, number>();
  rs.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const maxC = Math.max(0, ...counts.values());
  const distinct = counts.size === nat.length;
  const fitsStraight = () => {
    if (!distinct) return false;
    if (!rs.length) return true;
    for (const set of [rs, rs.map((r) => (r === 14 ? 1 : r))]) { const lo = Math.min(...set), hi = Math.max(...set); if (hi - lo <= 4) return true; }
    return false;
  };
  const royalRanks = rs.every((r) => r >= 10);
  if (d === 0 && flush && royalRanks && distinct && rs.length === 5) return 'Natural royal';
  if (d === 4) return 'Four deuces';
  if (d > 0 && flush && royalRanks && distinct) return 'Wild royal';
  if (maxC + d >= 5) return 'Five of a kind';
  if (flush && fitsStraight()) return 'Straight flush';
  if (maxC + d >= 4) return 'Four of a kind';
  const pairs = [...counts.values()].filter((c) => c === 2).length;
  if ((d === 0 && maxC === 3 && pairs === 1) || (d === 1 && pairs === 2)) return 'Full house';
  if (flush) return 'Flush';
  if (fitsStraight()) return 'Straight';
  if (maxC + d >= 3) return 'Three of a kind';
  return null;
}

const table = (s: S) => (s.game === 'job' ? JOB : DW);
function payout(s: S, h: number[]) {
  const name = s.game === 'job' ? jacksOrBetter(h) : deucesWild(h);
  if (!name) return { name: 'No win', win: 0 };
  const per = table(s).find((x) => x[0] === name)![1];
  const royal = name === 'Royal flush' || name === 'Natural royal';
  return { name, win: royal && s.bet === 5 ? 4000 : per * s.bet };
}

/** simple strategy used for hints */
function strategy(s: S): boolean[] {
  const h = s.hand;
  const made = s.game === 'job' ? jacksOrBetter(h) : deucesWild(h);
  if (made && !['Jacks or better', 'Two pair', 'Three of a kind'].includes(made)) return h.map(() => true);
  const rs = h.map(rankHi);
  const cnt = new Map<number, number>();
  rs.forEach((r) => cnt.set(r, (cnt.get(r) || 0) + 1));
  if (s.game === 'deuces') return h.map((c) => rank(c) === 2 || (cnt.get(rankHi(c)) || 0) >= 2);
  if ([...cnt.values()].some((c) => c >= 2)) return h.map((c) => (cnt.get(rankHi(c)) || 0) >= 2);
  const bySuit = [0, 1, 2, 3].map((su) => h.filter((c) => suit(c) === su));
  const four = bySuit.find((g) => g.length === 4);
  if (four) return h.map((c) => four.includes(c));
  const sorted = [...new Set(rs)].sort((a, b) => a - b);
  for (let i = 0; i + 3 < sorted.length; i++) if (sorted[i + 3] - sorted[i] === 3) { const keep = sorted.slice(i, i + 4); return h.map((c) => keep.includes(rankHi(c))); }
  const high = h.filter((c) => rankHi(c) >= 11);
  return h.map((c) => high.slice(0, 2).includes(c));
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Make the best poker hand you can from one draw. Play credits only.

## Play
- Choose your bet (1–5 credits) to deal five cards.
- Tap cards to **hold** them, then **Draw** to replace the others.
- Winning hands pay according to the table. A royal flush with 5 credits bet pays 4000.

## Games
- **Jacks or Better:** a pair of Jacks or higher is the smallest win.
- **Deuces Wild:** every 2 is wild; three of a kind is the smallest win.`,
  options: [{ key: 'game', label: 'Machine', type: 'select', default: 'job', choices: [{ value: 'job', label: 'Jacks or Better' }, { value: 'deuces', label: 'Deuces Wild' }] }],
  sound: (a) => (a.k === 'hold' ? 'tick' : a.k === 'bet' ? 'deal' : 'card'),
  engine: {
    setup: (o) => ({ seed: o.seed, game: o.options.game === 'deuces' ? 'deuces' : 'job', credits: 200, start: 200, bet: 5, hand: [], held: [], deck: [], phase: 'bet', last: null, hands: 0 }),
    toAct: (s) => (s.phase === 'over' ? [] : [0]),
    legal: (s) => {
      if (s.phase === 'bet') {
        const out: Action[] = [1, 2, 3, 4, 5].filter((b) => b <= s.credits).map((b) => ({ k: 'bet', b, path: ['@b' + b], label: `Bet ${b}` }));
        out.push({ k: 'cash', path: ['@cash'], label: 'Cash out' });
        return out;
      }
      return [...s.hand.map((c, i) => ({ k: 'hold', i, path: ['c' + c] })), { k: 'draw', path: ['@draw'], label: 'Draw' }];
    },
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      if (a.k === 'cash') { s.phase = 'over'; return s; }
      if (a.k === 'bet') {
        s.bet = a.b; s.credits -= a.b;
        s.deck = rng(s).shuffle(deck());
        s.hand = s.deck.splice(0, 5);
        s.held = [false, false, false, false, false];
        s.phase = 'hold'; s.last = null;
        return s;
      }
      if (a.k === 'hold') { s.held[a.i] = !s.held[a.i]; return s; }
      s.hand = s.hand.map((c, i) => (s.held[i] ? c : s.deck.shift()!));
      s.last = payout(s, s.hand);
      s.credits += s.last.win;
      s.hands++;
      s.phase = s.credits <= 0 ? 'over' : 'bet';
      return s;
    },
    view: (s) => ({ ...s, deck: [] }),
    result: (s) => (s.phase === 'over' ? { winners: s.credits > s.start ? [0] : [], scores: [s.credits], text: `${s.credits} credits after ${s.hands} hands` } : null),
    status: (s) => `Credits ${s.credits}` + (s.phase === 'hold' ? ' · tap cards to hold' : ''),
    bot: (s) => {
      if (s.phase === 'bet') return { k: 'bet', b: Math.min(5, s.credits), path: ['@b' + Math.min(5, s.credits)], label: `Bet ${Math.min(5, s.credits)}` };
      const want = strategy(s);
      const i = s.held.findIndex((h, k) => h !== want[k]);
      return i >= 0 ? { k: 'hold', i, path: ['c' + s.hand[i]] } : { k: 'draw', path: ['@draw'], label: 'Draw' };
    },
  },
  scene: (s, ctx) => {
    const W = 1000, H = ctx.portrait ? 1100 : 760;
    const items: Item[] = [{ k: 'rect', x: 20, y: 20, w: W - 40, h: 300, r: 14, fill: '#0d1d4a', stroke: '#d29922', sw: 3 }];
    table(s).forEach(([name, pay], i) => {
      const y = 50 + i * (270 / table(s).length);
      const hit = s.last && s.last.name === name;
      items.push({ k: 'text', x: 50, y, t: name.toUpperCase(), size: 18, anchor: 'start', fill: hit ? '#fff' : '#f2cc60' });
      for (let b = 1; b <= 5; b++) {
        const v = (name === 'Royal flush' || name === 'Natural royal') && b === 5 ? 4000 : pay * b;
        items.push({ k: 'text', x: 470 + b * 95, y, t: String(v), size: 18, anchor: 'end', fill: b === s.bet ? '#fff' : '#f2cc60', weight: b === s.bet ? 800 : 600 });
      }
    });
    const cy = 360;
    s.hand.forEach((c, i) => {
      const x = W / 2 - 2.5 * (CW + 30) + i * (CW + 30) + 15;
      items.push({ k: 'card', id: 'c' + c, v: c, x, y: cy, s: 1.0, glow: s.held[i] ? C.gold : undefined, hl: 'soft' });
      if (s.held[i]) items.push({ k: 'text', x: x + CW / 2, y: cy - 14, t: 'HELD', size: 20, fill: C.gold });
    });
    if (!s.hand.length) for (let i = 0; i < 5; i++) items.push({ k: 'card', id: 'back' + i, v: null, x: W / 2 - 2.5 * (CW + 30) + i * (CW + 30) + 15, y: cy });
    items.push({ k: 'text', x: W / 2, y: cy + CH + 50, t: s.last ? (s.last.win ? `${s.last.name} — win ${s.last.win}` : 'No win') : s.phase === 'bet' ? 'Choose a bet to deal' : '', size: 26, fill: s.last && s.last.win ? C.gold : C.fg });
    items.push({ k: 'text', x: W - 40, y: H - 30, t: `CREDITS ${s.credits}`, size: 24, anchor: 'end', fill: '#ff7b72' });
    return { w: W, h: H, bg: '#0a1230', items };
  },
};
export default game;
