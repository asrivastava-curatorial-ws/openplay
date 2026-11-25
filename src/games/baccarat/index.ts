import type { TurnGame, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank } from '../../kits/cards';
import { badge, C, CW, PCOL, TABLE, type Item } from '../../core/scene';

interface S { seed: number; n: number; shoe: number[]; chips: number[]; start: number; bets: ({ side: string; amt: number } | null)[]; out: boolean[]; player: number[]; banker: number[]; phase: 'bet' | 'deal' | 'settle' | 'over'; msg: string; nets: number[]; history: string[]; round: number; maxRounds: number }
const val = (c: number) => (rank(c) >= 10 ? 0 : rank(c));
const tot = (cs: number[]) => cs.reduce((n, c) => n + val(c), 0) % 10;
const AMOUNTS = [10, 25, 50, 100];
const SIDE: Record<string, string> = { P: 'Player', B: 'Banker', T: 'Tie' };

function draw(s: S) { if (s.shoe.length < 20) s.shoe = rng(s).shuffle(deck(8)); return s.shoe.pop()!; }

/** standard Punto Banco drawing rules */
function playCoup(s: S) {
  s.player = [draw(s), draw(s)];
  s.banker = [draw(s), draw(s)];
  const p = tot(s.player), b = tot(s.banker);
  if (p >= 8 || b >= 8) return;
  let p3 = -1;
  if (p <= 5) { const c = draw(s); s.player.push(c); p3 = val(c); }
  const bt = tot(s.banker);
  const bankerDraws = p3 < 0 ? bt <= 5 : bt <= 2 || (bt === 3 && p3 !== 8) || (bt === 4 && p3 >= 2 && p3 <= 7) || (bt === 5 && p3 >= 4 && p3 <= 7) || (bt === 6 && (p3 === 6 || p3 === 7));
  if (bankerDraws) s.banker.push(draw(s));
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Bet on which hand — **Player** or **Banker** — will finish closer to 9, or on a **Tie**. Play chips only.

## Card values
Aces 1, 2–9 face value, tens and pictures 0. Only the last digit of the total counts (7 + 8 = 5).

## Drawing
The cards are drawn automatically by the fixed rules: a natural 8 or 9 stops everything; the Player draws on 0–5; the Banker's draw depends on its total and the Player's third card.

## Pay-outs
Player 1 to 1 · Banker 0.95 to 1 (5% commission) · Tie 8 to 1 (Player and Banker bets are returned on a tie). Cash out any time.`,
  options: [{ key: 'rounds', label: 'Rounds', type: 'select', default: 20, choices: [{ value: 10, label: '10' }, { value: 20, label: '20' }, { value: 50, label: '50' }, { value: 0, label: 'Until everyone cashes out' }] }],
  engine: {
    setup: (o) => { const s: S = { seed: o.seed, n: o.players, shoe: [], chips: Array(o.players).fill(1000), start: 1000, bets: Array(o.players).fill(null), out: Array(o.players).fill(false), player: [], banker: [], phase: 'bet', msg: '', nets: [], history: [], round: 1, maxRounds: o.options.rounds ?? 20 }; s.shoe = rng(s).shuffle(deck(8)); return s; },
    toAct: (s) => (s.phase === 'bet' ? [...Array(s.n).keys()].filter((p) => !s.bets[p] && !s.out[p]) : []),
    legal: (s, p) => {
      if (s.phase !== 'bet' || s.bets[p] || s.out[p]) return [];
      const out: Action[] = [];
      for (const side of ['P', 'B', 'T']) for (const amt of AMOUNTS) if (amt <= s.chips[p]) out.push({ k: 'bet', side, amt, path: ['@' + side, '@' + amt], label: `Bet ${amt}`, btn: { ['@' + side]: SIDE[side] } });
      out.push({ k: 'cash', path: ['@cash'], label: 'Cash out' });
      return out;
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'cash') { s.out[p] = true; s.bets[p] = null; }
      else { s.bets[p] = { side: a.side, amt: a.amt }; s.chips[p] -= a.amt; }
      if (s.out.every(Boolean)) { s.phase = 'over'; return s; }
      if ([...Array(s.n).keys()].every((q) => s.bets[q] || s.out[q])) s.phase = 'deal';
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'deal') {
        playCoup(s);
        const p = tot(s.player), b = tot(s.banker);
        const win = p > b ? 'P' : b > p ? 'B' : 'T';
        s.history = [...s.history.slice(-29), win];
        s.nets = s.bets.map((bt, i) => {
          if (!bt) return 0;
          let pay = 0;
          if (win === 'T') pay = bt.side === 'T' ? bt.amt * 9 : bt.amt;
          else if (bt.side === win) pay = win === 'B' ? Math.floor(bt.amt * 1.95) : bt.amt * 2;
          s.chips[i] += pay;
          return pay - bt.amt;
        });
        s.msg = `${SIDE[win]}${win === 'T' ? '' : ' wins'} ${p}–${b}`;
        s.phase = 'settle';
        return s;
      }
      s.bets = s.bets.map(() => null);
      s.out = s.out.map((o, i) => o || s.chips[i] < AMOUNTS[0]);
      if (s.maxRounds && s.round >= s.maxRounds) { s.phase = 'over'; return s; }
      s.round++;
      s.player = []; s.banker = []; s.nets = [];
      s.phase = s.out.every(Boolean) ? 'over' : 'bet';
      return s;
    },
    pause: (s) => (s.phase === 'deal' ? 400 : 3000),
    view: (s) => ({ ...s, shoe: s.shoe.length }),
    result: (s) => (s.phase === 'over' ? { winners: [...Array(s.n).keys()].filter((p) => s.chips[p] > s.start), scores: s.chips, text: s.chips.map((c) => `${c} chips`).join(' · ') } : null),
    active: (s) => [...Array(s.n).keys()].filter((p) => !s.out[p] && s.chips[p] + (s.bets[p]?.amt || 0) >= AMOUNTS[0]),
    finish: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'bet' || s.phase === 'deal') s.bets.forEach((b, p) => (s.chips[p] += b?.amt || 0));
      s.phase = 'over';
      return s;
    },
    status: (s, seat) => (s.phase === 'bet' && !s.bets[seat] && !s.out[seat] ? 'Choose Player, Banker or Tie, then the amount' : s.msg || `Coup ${s.round}${s.maxRounds ? '/' + s.maxRounds : ''}`),
    bot: (s, p) => {
      const L = game.engine.legal(s, p);
      const side = R.chance(0.55) ? 'B' : 'P';
      return L.find((a) => a.side === side && a.amt === 25) || L.find((a) => a.side === side) || L[L.length - 1];
    },
  },
  sound: (a) => (a.k === 'bet' ? 'coin' : 'click'),
  scene: (v: any, ctx) => {
    const W = ctx.portrait ? 820 : 1240, H = ctx.portrait ? 1100 : 820;
    const items: Item[] = [];
    const cy = 200;
    const lane = (label: string, cs: number[], x: number, col: string) => {
      items.push({ k: 'rect', x: x - 170, y: cy - 100, w: 340, h: 260, r: 20, fill: 'rgba(0,0,0,.18)', stroke: col, sw: 3 });
      items.push({ k: 'text', x, y: cy - 70, t: label, size: 24, fill: col });
      cs.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: x - 110 + i * 60, y: cy - 40, rot: i === 2 ? 90 : 0, z: i, from: { x: W / 2, y: -150 } }));
      if (cs.length) items.push({ k: 'text', x, y: cy + 140, t: String(tot(cs)), size: 40, fill: '#fff' });
    };
    lane('PLAYER', v.player, W / 2 - 220, '#58a6ff');
    lane('BANKER', v.banker, W / 2 + 220, '#f85149');
    if (v.msg && v.phase === 'settle') items.push({ k: 'text', x: W / 2, y: cy + 210, t: v.msg, size: 30, fill: C.gold });
    // bead road
    v.history.forEach((h: string, i: number) => items.push({ k: 'circle', x: 40 + (i % 15) * 30, y: H - 200 + Math.floor(i / 15) * 30, r: 12, fill: h === 'P' ? '#1f6feb' : h === 'B' ? '#da3633' : '#2ea043' }));
    const seatW = W / v.n;
    for (let p = 0; p < v.n; p++) {
      const b = v.bets[p];
      const net = v.nets[p];
      items.push(...badge(seatW * p + seatW / 2, H - 40, `${ctx.names[p]} · ${v.chips[p]}${b ? ` · ${SIDE[b.side]} ${b.amt}` : ''}${net ? ` · ${net > 0 ? '+' : ''}${net}` : ''}`, ctx.acting.includes(p), '', PCOL[p]));
    }
    void CW;
    return { w: W, h: H, bg: TABLE[ctx.settings.table], items };
  },
};
export default game;
