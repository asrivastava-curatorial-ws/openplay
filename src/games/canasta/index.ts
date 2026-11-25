import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, isJoker, isRed, rank, RANKS } from '../../kits/cards';
import { table } from '../../kits/table';
import { C, CW, CH, type Item } from '../../core/scene';

const wild = (c: number) => isJoker(c) || rank(c) === 2;
const red3 = (c: number) => !isJoker(c) && rank(c) === 3 && isRed(c);
const black3 = (c: number) => !isJoker(c) && rank(c) === 3 && !isRed(c);
const val = (c: number) => (isJoker(c) ? 50 : rank(c) === 2 || rank(c) === 1 ? 20 : rank(c) >= 8 ? 10 : 5);
const minFor = (score: number) => (score < 0 ? 15 : score < 1500 ? 50 : score < 3000 ? 90 : 120);
const sortC = (h: number[]) => h.slice().sort((a, b) => (wild(a) ? 100 : rank(a) === 1 ? 14 : rank(a)) - (wild(b) ? 100 : rank(b) === 1 ? 14 : rank(b)));

interface Snap { hand: number[]; melds: Record<number, number[]> }
interface S {
  seed: number; dealer: number; hands: number[][]; stock: number[]; pile: number[]; red3: number[][]; melds: Record<number, number[]>[];
  turn: number; phase: 'draw' | 'meld' | 'hand' | 'over'; snap: Snap | null; turnMeldPts: number; score: number[]; target: number;
  last: number[] | null; outBy: number; msg: string;
}
const team = (p: number) => p % 2;
const melded = (s: S, t: number) => Object.keys(s.melds[t]).length > 0;
const nat = (cs: number[]) => cs.filter((c) => !wild(c)).length;
const isCanasta = (cs: number[]) => cs.length >= 7;
const pileFrozen = (s: S, t: number) => !melded(s, t) || s.pile.some(wild);

function draw(s: S, p: number, n: number) {
  for (let i = 0; i < n && s.stock.length; i++) {
    const c = s.stock.pop()!;
    if (red3(c)) { s.red3[team(p)].push(c); i--; continue; }
    s.hands[p].push(c);
  }
  s.hands[p] = sortC(s.hands[p]);
}

function deal(s: S) {
  const d = rng(s).shuffle(deck(2, 2));
  s.stock = d;
  s.hands = [[], [], [], []];
  s.red3 = [[], []];
  s.melds = [{}, {}];
  for (let p = 0; p < 4; p++) draw(s, p, 11);
  s.pile = [s.stock.pop()!];
  while (red3(s.pile[0])) { s.red3[team(s.dealer)].push(s.pile[0]); s.pile = [s.stock.pop()!]; }
  s.turn = (s.dealer + 1) % 4;
  s.phase = 'draw';
  s.snap = null;
  s.turnMeldPts = 0;
  s.outBy = -1;
}

/** can the player take the discard pile? returns the cards from hand that go with the top card */
function pickupWith(s: S, p: number): number[] | null {
  const t = s.pile[s.pile.length - 1];
  if (t == null || wild(t) || black3(t) || red3(t)) return null;
  const h = s.hands[p];
  const same = h.filter((c) => !wild(c) && rank(c) === rank(t));
  const tm = team(p);
  if (!pileFrozen(s, tm) && s.melds[tm][rank(t)]) return [];
  if (same.length >= 2) {
    if (!melded(s, tm)) {
      // the initial meld must reach the minimum: top card + its pair plus other natural melds in hand
      let pts = val(t) + val(same[0]) + val(same[1]);
      const ranks = new Set(h.filter((c) => !wild(c) && !black3(c) && rank(c) !== rank(t)).map(rank));
      for (const r of ranks) { const cs = h.filter((c) => !wild(c) && rank(c) === r); if (cs.length >= 3) pts += cs.reduce((n, c) => n + val(c), 0); }
      if (pts < minFor(s.score[tm])) return null;
    }
    return same.slice(0, 2);
  }
  if (!pileFrozen(s, tm) && same.length === 1) { const w = h.find(wild); if (w != null) return [same[0], w]; }
  return null;
}

function acts(s: S, p: number): Action[] {
  const out: Action[] = [];
  const tm = team(p);
  if (s.phase === 'draw') {
    out.push({ k: 'draw', path: ['stock'] });
    if (pickupWith(s, p)) out.push({ k: 'pickup', path: ['pile'] });
    return out;
  }
  const h = s.hands[p];
  const hasCanasta = Object.values(s.melds[tm]).some(isCanasta);
  // without a canasta you may not go out, so keep at least two cards (one to hold, one to discard)
  const keep = hasCanasta ? 0 : 2;
  const ranks = new Set(h.filter((c) => !wild(c) && !black3(c)).map(rank));
  for (const r of ranks) {
    const cs = h.filter((c) => !wild(c) && rank(c) === r);
    const existing = s.melds[tm][r];
    if (existing) {
      for (const c of cs) out.push({ k: 'add', c, r, path: ['c' + c, 'm' + r] });
    } else if (cs.length >= 3 || (cs.length === 2 && h.some(wild))) {
      const use = cs.length >= 3 ? cs : [...cs, h.find(wild)!];
      if (h.length - use.length >= keep) for (const c of cs) out.push({ k: 'new', r, cs: use, path: ['c' + c, '@meld' + r], label: `Meld ${RANKS[r]}s` });
    }
  }
  for (const [rs, m] of Object.entries(s.melds[tm])) {
    const r = +rs;
    if (m.filter(wild).length >= 3 || nat(m) <= m.filter(wild).length) continue;
    for (const w of h.filter(wild)) out.push({ k: 'add', c: w, r, path: ['c' + w, 'm' + r] });
  }
  const initialOk = melded(s, tm) && (!s.snap || s.turnMeldPts >= minFor(s.score[tm]) || !Object.keys(s.snap.melds).length);
  const pendingInitial = s.snap && !Object.keys(s.snap.melds).length && Object.keys(s.melds[tm]).length > 0;
  const okToDiscard = !pendingInitial || s.turnMeldPts >= minFor(s.score[tm]);
  if (okToDiscard) {
    for (const c of h) {
      const after = h.filter((x) => x !== c);
      if (after.length === 0 && !Object.values(s.melds[tm]).some(isCanasta)) continue;
      out.push({ k: 'discard', c, path: ['c' + c, 'pile'] });
    }
  }
  if (pendingInitial) out.push({ k: 'reset', path: ['@reset'], label: 'Take back melds' });
  void initialOk;
  const filtered = out.filter((a) => !(a.k === 'add' && h.length - 1 < keep));
  if (!filtered.length) for (const c of h) filtered.push({ k: 'discard', c, path: ['c' + c, 'pile'] });
  return filtered;
}

function endHand(s: S, outBy: number) {
  const pts = [0, 0];
  for (const t of [0, 1]) {
    let v = 0;
    for (const m of Object.values(s.melds[t])) {
      v += m.reduce((n, c) => n + val(c), 0);
      if (isCanasta(m)) v += m.some(wild) ? 300 : 500;
    }
    const r3 = s.red3[t].length * 100 * (s.red3[t].length === 4 ? 2 : 1);
    v += melded(s, t) ? r3 : -r3;
    if (outBy >= 0 && team(outBy) === t) v += 100;
    for (const p of [t, t + 2]) v -= s.hands[p].reduce((n, c) => n + val(c), 0);
    pts[t] = v;
  }
  s.last = pts;
  s.outBy = outBy;
  s.phase = 'hand';
}

function nextTurn(s: S) {
  s.turn = (s.turn + 1) % 4;
  s.phase = 'draw';
  s.snap = null;
  s.turnMeldPts = 0;
  if (!s.stock.length) endHand(s, -1);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
A partnership rummy game with two decks and four jokers. Make melds of the same rank and build **canastas** (melds of seven or more cards).

## Turn
- Draw **two** cards from the stock — or take the **whole discard pile** if you can meld its top card (with two matching naturals, or with one natural and a wild card if the pile isn't frozen).
- Lay down new melds or add to your team's melds, then discard one card.

## Melds
- Three or more cards of the same rank (4 up to Ace). Jokers and 2s are wild; a meld needs at least two natural cards and no more than three wilds.
- Your team's first meld must be worth at least 50 points (15 with a negative score, 90 from 1,500, 120 from 3,000).
- The pile is **frozen** for a team until it has melded, or for everyone while it contains a wild card. A black 3 on top blocks it.

## Scoring
Jokers 50, 2s and Aces 20, K–8 10, 7–4 and black 3s 5. Natural canasta +500, mixed +300, each red 3 +100, going out +100 (you need a canasta to go out). Cards left in hand count against you. First team to the target wins.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 5000, choices: [{ value: 2500, label: '2500 (quick)' }, { value: 5000, label: '5000' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 3, hands: [], stock: [], pile: [], red3: [[], []], melds: [{}, {}], turn: 0, phase: 'draw', snap: null, turnMeldPts: 0, score: [0, 0], target: o.options.target || 5000, last: null, outBy: -1, msg: '' }; deal(s); return s; },
    toAct: (s) => (s.phase === 'draw' || s.phase === 'meld' ? [s.turn] : []),
    legal: (s, p) => (p === s.turn && (s.phase === 'draw' || s.phase === 'meld') ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      const tm = team(p);
      if (a.k === 'draw') { draw(s, p, 2); s.phase = 'meld'; s.snap = { hand: s.hands[p].slice(), melds: structuredClone(s.melds[tm]) }; return s; }
      if (a.k === 'pickup') {
        const withCards = pickupWith(s, p)!;
        const top = s.pile.pop()!;
        const firstMeld = !melded(s, tm);
        s.hands[p] = s.hands[p].filter((c) => !withCards.includes(c));
        const r = rank(top);
        s.melds[tm][r] = [...(s.melds[tm][r] || []), top, ...withCards];
        s.hands[p] = sortC([...s.hands[p], ...s.pile]);
        s.pile = [];
        if (firstMeld) {
          // lay down the other natural melds needed for the minimum
          for (const rr of new Set(s.hands[p].filter((c) => !wild(c) && !black3(c)).map(rank))) {
            const cs = s.hands[p].filter((c) => !wild(c) && rank(c) === rr);
            if (cs.length >= 3 && s.hands[p].length - cs.length >= 1) { s.melds[tm][rr] = [...(s.melds[tm][rr] || []), ...cs]; s.hands[p] = s.hands[p].filter((c) => !cs.includes(c)); }
          }
        }
        s.phase = 'meld';
        s.snap = { hand: s.hands[p].slice(), melds: structuredClone(s.melds[tm]) };
        s.turnMeldPts = 0;
        return s;
      }
      if (a.k === 'new') {
        s.hands[p] = s.hands[p].filter((c) => !a.cs.includes(c));
        s.melds[tm][a.r] = a.cs.slice();
        s.turnMeldPts += a.cs.reduce((n: number, c: number) => n + val(c), 0);
      } else if (a.k === 'add') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        s.melds[tm][a.r].push(a.c);
        s.turnMeldPts += val(a.c);
      } else if (a.k === 'reset') {
        s.hands[p] = s.snap!.hand.slice();
        s.melds[tm] = structuredClone(s.snap!.melds);
        s.turnMeldPts = 0;
      } else if (a.k === 'discard') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        s.pile.push(a.c);
        if (!s.hands[p].length) { endHand(s, p); return s; }
        nextTurn(s);
        return s;
      }
      if (!s.hands[p].length) endHand(s, p);
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      s.score = s.score.map((x, t) => x + s.last![t]);
      if (Math.max(...s.score) >= s.target) { s.phase = 'over'; return s; }
      s.dealer = (s.dealer + 1) % 4;
      deal(s);
      return s;
    },
    pause: () => 4200,
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), stock: s.stock.length, snap: null, pileTop: s.pile.slice(-3), pile: s.pile.length, pendingMin: s.snap && !Object.keys(s.snap.melds).length && Object.keys(s.melds[team(s.turn)]).length > 0 ? minFor(s.score[team(s.turn)]) : 0 }),
    result: (s) => (s.phase === 'over' ? { winners: s.score[0] >= s.score[1] ? [0, 2] : [1, 3], text: `Final score ${s.score[0]} – ${s.score[1]}` } : null),
    status: (s, seat) => (s.turn !== seat ? '' : s.phase === 'draw' ? 'Draw two cards or take the pile' : 'Meld, then discard (tap a card, then the pile)'),
    bot: (s, p, level: Level) => {
      const L = acts(s, p);
      const tm = team(p);
      if (s.phase === 'draw') {
        const pick = L.find((a) => a.k === 'pickup');
        if (pick && (s.pile.length >= 2 || level === 1)) return pick;
        return L[0];
      }
      const hasCanasta = Object.values(s.melds[tm]).some(isCanasta);
      const pendingInitial = s.snap && !Object.keys(s.snap.melds).length;
      if (!melded(s, tm) || pendingInitial) {
        // simulate laying down every possible new meld; only start if the minimum is really reached
        let sim: S = structuredClone(s);
        let first: Action | null = null;
        for (let guard = 0; guard < 12; guard++) {
          const nx = acts(sim, p).find((a) => a.k === 'new' && sim.hands[p].length - a.cs.length >= 2);
          if (!nx) break;
          if (!first) first = nx;
          sim = game.engine.apply(sim, nx, p);
        }
        if (first && sim.turnMeldPts >= minFor(s.score[tm])) return first;
        if (pendingInitial && s.turnMeldPts > 0 && s.turnMeldPts < minFor(s.score[tm])) return L.find((a) => a.k === 'reset')!;
      } else {
        const news = L.filter((a) => a.k === 'new' && s.hands[p].length - a.cs.length >= 1);
        if (news.length) return news[0];
        const adds = L.filter((a) => a.k === 'add' && !wild(a.c) && s.hands[p].length > 1);
        if (adds.length) return adds[0];
        const wildAdds = L.filter((a) => a.k === 'add' && wild(a.c) && (s.melds[tm][a.r]?.length || 0) >= 5 && s.hands[p].length > 1);
        if (wildAdds.length && (level === 3 || !hasCanasta)) return wildAdds[0];
      }
      const discards = L.filter((a) => a.k === 'discard');
      if (!discards.length) return L.find((a) => a.k === 'reset') || L[0];
      if (level === 1) return R.pick(discards);
      const opp = 1 - tm;
      const score = (c: number) => {
        if (black3(c)) return -100;
        if (wild(c)) return 100;
        let v = val(c);
        if (s.melds[opp][rank(c)]) v += 40;
        v += s.hands[p].filter((x) => !wild(x) && rank(x) === rank(c)).length * 12;
        return v;
      };
      return discards.sort((a, b) => score(a.c) - score(b.c))[0];
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat, us = team(me);
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, tags: [0, 1, 2, 3].map((p) => (v.red3[team(p)].length && p < 2 ? `red 3s ${v.red3[team(p)].length}` : '')),
      info: [`Us ${v.score[us]} · Them ${v.score[1 - us]}`, `Need ${minFor(v.score[us])} to open`, v.pendingMin ? `This turn: ${v.turnMeldPts}/${v.pendingMin}` : ''],
    });
    const items: Item[] = t.items;
    const cx = t.g.cx, cy = t.g.cy;
    items.push({ k: 'rect', id: 'stock', x: cx - CW - 20, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
    for (let i = 0; i < Math.min(v.stock, 5); i++) items.push({ k: 'card', id: 'st' + i, v: null, x: cx - CW - 20 - i, y: cy - CH / 2 - i, tgt: 'stock', top: i === Math.min(v.stock, 5) - 1 });
    items.push({ k: 'rect', id: 'pile', x: cx + 20, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
    v.pileTop.forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: cx + 20 + i * 3, y: cy - CH / 2, tgt: 'pile', top: i === v.pileTop.length - 1, rot: wild(c) && i < v.pileTop.length - 1 ? 90 : 0, z: 30 + i }));
    items.push({ k: 'text', x: cx + 20 + CW / 2, y: cy + CH / 2 + 24, t: `pile ${v.pile}${v.pileTop.some(wild) ? ' · frozen' : ''}`, size: 15, fill: C.fg, op: 0.8 });
    // team melds: ours above my hand, theirs at the top
    for (const tm of [us, 1 - us]) {
      const entries = Object.entries(v.melds[tm]).sort((a, b) => +a[0] - +b[0]);
      const y = tm === us ? t.g.handY - CH * 0.55 - 60 : 150;
      let x = 30;
      entries.forEach(([r, cs]: any) => {
        const w = 56 + Math.min(cs.length, 8) * 14;
        items.push({ k: 'rect', id: tm === us ? 'm' + r : 'om' + r, x: x - 4, y: y - 4, w: w + 8, h: CH * 0.5 + 8, r: 6, fill: cs.length >= 7 ? (cs.some(wild) ? 'rgba(210,153,34,.35)' : 'rgba(229,83,75,.35)') : 'rgba(0,0,0,.18)' });
        cs.slice(0, 8).forEach((c: number, j: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: x + j * 14, y, s: 0.5, tgt: tm === us ? 'm' + r : undefined, z: 33 + j }));
        if (cs.length > 8) items.push({ k: 'text', x: x + w - 8, y: y + 76, t: `×${cs.length}`, size: 14, fill: '#fff', anchor: 'end', z: 45 });
        x += w + 16;
      });
    }
    const banner = v.phase === 'hand' && v.last ? `Hand over${v.outBy >= 0 ? ` (${ctx.names[v.outBy]} went out)` : ''}: us ${v.last[us]} · them ${v.last[1 - us]}` : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items, banner };
  },
};
export default game;
