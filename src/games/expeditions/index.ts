import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

/** card id: colour * 12 + k; k 0..2 are wager cards, 3..11 are values 2..10 */
interface S { nc: number; deck: number[]; hands: number[][]; exp: number[][][]; discard: number[][]; turn: number; phase: 'play' | 'draw' | 'between' | 'over'; justDiscarded: number; rounds: number; round: number; totals: number[]; roundScores: number[][]; seed: number; msg: string }

const COLS = ['#e3b341', '#4493f8', '#f6f1e3', '#3fb950', '#e5534b', '#bc8cff'];
const NAMES = ['Desert', 'Ocean', 'Glacier', 'Jungle', 'Volcano', 'Ruins'];
const colorOf = (c: number) => Math.floor(c / 12), valOf = (c: number) => (c % 12 < 3 ? 0 : (c % 12) - 1);

function score(cards: number[]) {
  if (!cards.length) return 0;
  const w = cards.filter((c) => valOf(c) === 0).length, sum = cards.reduce((a, c) => a + valOf(c), 0);
  return (sum - 20) * (w + 1) + (cards.length >= 8 ? 20 : 0);
}
const canPlay = (s: S, p: number, c: number) => { const e = s.exp[p][colorOf(c)]; return !e.length || valOf(c) >= valOf(e[e.length - 1]) && !(valOf(c) === 0 && valOf(e[e.length - 1]) > 0); };

function deal(s: S) {
  const r = rng(s);
  s.deck = r.shuffle(Array.from({ length: s.nc * 12 }, (_, i) => i));
  s.hands = [s.deck.splice(-8), s.deck.splice(-8)].map((h) => h.sort((a, b) => a - b));
  s.exp = [0, 1].map(() => Array.from({ length: s.nc }, () => []));
  s.discard = Array.from({ length: s.nc }, () => []);
  s.phase = 'play'; s.justDiscarded = -1;
}

function finishRound(s: S) {
  const sc = [0, 1].map((p) => s.exp[p].reduce((a, e) => a + score(e), 0));
  s.roundScores = [...s.roundScores, sc];
  s.totals = s.totals.map((t, p) => t + sc[p]);
  s.msg = `Round ${s.round}: ${sc[0]} – ${sc[1]}`;
  s.phase = s.round >= s.rounds ? 'over' : 'between';
}

/** rough value of a card in hand for the computer: can it still be part of a good expedition? */
function playValue(s: S, p: number, c: number) {
  const col = colorOf(c), e = s.exp[p][col], v = valOf(c);
  const mine = s.hands[p].filter((x) => colorOf(x) === col && valOf(x) >= v);
  const potential = mine.reduce((a, x) => a + valOf(x), 0) + e.reduce((a, x) => a + valOf(x), 0);
  if (!canPlay(s, p, c)) return -99;
  if (!e.length && potential < 20 - s.deck.length / 6) return -30 + potential;
  const gap = e.length ? v - valOf(e[e.length - 1]) : v - 2;
  return 10 - gap * 2.2 + (v === 0 ? (potential >= 25 ? 8 : -12) : 0);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Lead profitable expeditions. Each expedition you start costs 20 points, so only start the ones you can make worthwhile.

## A turn
1. **Play** a card onto your expedition of that colour — each card must be higher than the last one there — or **discard** it face up onto that colour's discard pile.
2. **Draw** a card from the deck, or the top card of any discard pile (not the one you just discarded).

**Wager cards** (marked ×) may only be played before any number in that expedition; each one multiplies its result.

## Scoring
For each started expedition: (sum of its numbers − 20) × (1 + number of wagers). An expedition of 8 or more cards earns 20 bonus points. The round ends when the last card is drawn from the deck.`,
  options: [
    { key: 'rounds', label: 'Rounds', type: 'select', default: 3, choices: [{ value: 1, label: '1' }, { value: 3, label: '3' }] },
    { key: 'colors', label: 'Expeditions', type: 'select', default: 5, choices: [{ value: 5, label: '5 colours' }, { value: 6, label: '6 colours (longer)' }] },
  ],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { nc: o.options.colors || 5, deck: [], hands: [], exp: [], discard: [], turn: 0, phase: 'play', justDiscarded: -1, rounds: o.options.rounds || 3, round: 1, totals: [0, 0], roundScores: [], seed: o.seed, msg: '' }; deal(s); return s; },
    toAct: (s) => (s.phase === 'play' || s.phase === 'draw' ? [s.turn] : []),
    legal: (s, seat) => {
      if (seat !== s.turn) return [];
      const out: Action[] = [];
      if (s.phase === 'play') for (const c of s.hands[seat]) {
        if (canPlay(s, seat, c)) out.push({ k: 'play', c, path: ['h' + c, 'exp' + colorOf(c)] });
        out.push({ k: 'disc', c, path: ['h' + c, 'disc' + colorOf(c)] });
      }
      if (s.phase === 'draw') {
        if (s.deck.length) out.push({ k: 'deck', path: ['deck'] });
        s.discard.forEach((d, col) => { if (d.length && col !== s.justDiscarded) out.push({ k: 'pile', col, path: ['disc' + col] }); });
      }
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, hands: s0.hands.map((h) => h.slice()), exp: s0.exp.map((e) => e.map((x) => x.slice())), discard: s0.discard.map((d) => d.slice()), deck: s0.deck.slice() };
      if (a.k === 'play' || a.k === 'disc') {
        s.hands[seat].splice(s.hands[seat].indexOf(a.c), 1);
        if (a.k === 'play') { s.exp[seat][colorOf(a.c)].push(a.c); s.justDiscarded = -1; }
        else { s.discard[colorOf(a.c)].push(a.c); s.justDiscarded = colorOf(a.c); }
        s.phase = 'draw';
        return s;
      }
      const card = a.k === 'deck' ? s.deck.pop()! : s.discard[a.col].pop()!;
      s.hands[seat].push(card); s.hands[seat].sort((x, y) => x - y);
      s.turn = 1 - seat; s.phase = 'play';
      if (!s.deck.length) finishRound(s);
      return s;
    },
    advance: (s0) => { const s: S = { ...s0 }; s.round++; s.turn = (s.round - 1) % 2; deal(s); s.msg = ''; return s; },
    pause: () => 4000,
    view: (s, seat) => ({ ...s, deck: s.deck.map(() => -1), hands: s.hands.map((h, i) => (i === seat || s.phase === 'over' ? h : h.map(() => -1))) }),
    result: (s) => (s.phase === 'over' ? { winners: s.totals[0] > s.totals[1] ? [0] : s.totals[1] > s.totals[0] ? [1] : [], draw: s.totals[0] === s.totals[1], scores: s.totals } : null),
    status: (s, seat) => (seat !== s.turn ? s.msg : s.phase === 'play' ? 'Play a card to an expedition or discard one' : s.phase === 'draw' ? 'Draw from the deck or a discard pile' : s.msg),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      if (s.phase === 'draw') {
        // take a useful discard, else the deck (take from discards to slow the end when ahead)
        const piles = L.filter((a) => a.k === 'pile');
        for (const a of piles) { const c = s.discard[a.col][s.discard[a.col].length - 1]; if (s.exp[seat][a.col].length && canPlay(s, seat, c) && valOf(c) - valOf(s.exp[seat][a.col][s.exp[seat][a.col].length - 1]) <= 2) return a; }
        return L.find((a) => a.k === 'deck') || L[0];
      }
      if (level === 1 && R.chance(0.3)) return R.pick(L);
      const plays = L.filter((a) => a.k === 'play').map((a) => ({ a, v: playValue(s, seat, a.c) }));
      plays.sort((x, y) => y.v - x.v);
      if (plays.length && plays[0].v > (level === 3 ? 2 : 0)) return plays[0].a;
      // discard the least useful card, never something the opponent wants
      const disc = L.filter((a) => a.k === 'disc').map((a) => {
        const opp = s.exp[1 - seat][colorOf(a.c)];
        const helps = opp.length && canPlay(s, 1 - seat, a.c) ? 8 + valOf(a.c) : 0;
        return { a, v: playValue(s, seat, a.c) + helps };
      }).sort((x, y) => x.v - y.v);
      return disc[0].a;
    },
  },
  sound: (a) => (a.k === 'play' ? 'card' : 'deal'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), op = 1 - me, cw = 74, ch = 104, gap = 8;
    const W = Math.max(1000, v.nc * (cw + 40) + 300), H = 1060;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: '#1d2b24' }];
    const card = (c: number, x: number, y: number, id?: string, extra: any = {}) => {
      if (c < 0) { items.push({ k: 'rect', id, x, y, w: cw, h: ch, r: 8, fill: '#3b4a42', stroke: '#22302a', sw: 2, ...extra }); return; }
      const col = colorOf(c), val = valOf(c);
      items.push({ k: 'rect', id, x, y, w: cw, h: ch, r: 8, fill: COLS[col], stroke: '#0008', sw: 2, ...extra });
      items.push({ k: 'text', x: x + cw / 2, y: y + ch / 2 + 14, t: val ? String(val) : '×', size: 38, fill: col === 2 ? '#24292f' : '#0d1117', weight: 900, tgt: id });
      items.push({ k: 'text', x: x + 10, y: y + 20, t: val ? String(val) : '×', size: 15, fill: col === 2 ? '#24292f' : '#0d1117', anchor: 'start', tgt: id });
    };
    const colX = (col: number) => 150 + col * (cw + 40);
    // opponent's expeditions (top), discard piles (middle), mine (bottom)
    for (let col = 0; col < v.nc; col++) {
      const x = colX(col);
      v.exp[op][col].forEach((c, k) => card(c, x, 300 - k * 22 - ch, undefined));
      items.push({ k: 'rect', id: 'disc' + col, x: x - 6, y: 330, w: cw + 12, h: ch + 12, r: 10, fill: COLS[col] + '33', stroke: COLS[col], sw: 2, hl: 'soft' });
      const d = v.discard[col];
      if (d.length) card(d[d.length - 1], x, 336, undefined, { tgt: 'disc' + col });
      items.push({ k: 'text', x: x + cw / 2, y: 470, t: NAMES[col], size: 14, fill: C.muted });
      items.push({ k: 'rect', id: 'exp' + col, x: x - 6, y: 486, w: cw + 12, h: 300, r: 10, fill: 'rgba(255,255,255,0.03)', stroke: 'rgba(255,255,255,0.1)', hl: 'soft' });
      v.exp[me][col].forEach((c, k) => card(c, x, 494 + k * 22, undefined, { tgt: 'exp' + col }));
      const sc = score(v.exp[me][col]), sc2 = score(v.exp[op][col]);
      if (v.exp[me][col].length) items.push({ k: 'text', x: x + cw / 2, y: 806, t: (sc > 0 ? '+' : '') + sc, size: 16, fill: sc >= 0 ? C.green : C.red });
      if (v.exp[op][col].length) items.push({ k: 'text', x: x + cw / 2, y: 26, t: (sc2 > 0 ? '+' : '') + sc2, size: 14, fill: sc2 >= 0 ? C.green : C.red });
    }
    // deck
    items.push({ k: 'rect', id: 'deck', x: 30, y: 336, w: cw, h: ch, r: 8, fill: '#3b4a42', stroke: '#22302a', sw: 2, hl: 'soft' });
    items.push({ k: 'text', x: 30 + cw / 2, y: 336 + ch / 2 + 8, t: String(v.deck.length), size: 22, fill: C.fg, tgt: 'deck' });
    // my hand
    const hx = Math.max(20, (W - v.hands[me].length * (cw + gap)) / 2);
    v.hands[me].forEach((c, k) => card(c, hx + k * (cw + gap), 880, c >= 0 ? 'h' + c : undefined, { hl: 'soft' }));
    items.push({ k: 'text', x: 30, y: 60, t: `${ctx.names[op]} · ${v.totals[op]}`, size: 18, fill: PCOL[op], anchor: 'start', weight: 800 });
    items.push({ k: 'text', x: 30, y: 860, t: `${ctx.names[me]} · ${v.totals[me]}`, size: 18, fill: PCOL[me], anchor: 'start', weight: 800 });
    items.push({ k: 'text', x: W - 30, y: 60, t: `Round ${v.round}/${v.rounds}`, size: 16, fill: C.muted, anchor: 'end' });
    return { w: W, h: H, items, banner: v.phase === 'between' ? v.msg : undefined };
  },
};
export default game;
