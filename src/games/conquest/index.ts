import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

// ---------------------------------------------------------------- the world map (a stylised one)
const T: [string, number, number, number][] = [ // name, x, y, continent
  ['Yukon', 110, 120, 0], ['Prairies', 210, 165, 0], ['Great Lakes', 310, 160, 0], ['Atlantic Coast', 345, 245, 0], ['Pacific Coast', 150, 245, 0], ['Gulf', 255, 315, 0],
  ['Andes', 270, 470, 1], ['Amazonia', 365, 425, 1], ['Pampas', 320, 590, 1],
  ['Britannia', 515, 140, 2], ['Nordic', 610, 85, 2], ['Gaul', 540, 220, 2], ['Iberia', 495, 290, 2], ['Alpine', 615, 225, 2], ['Slavia', 700, 155, 2], ['Balkans', 670, 290, 2],
  ['Maghreb', 555, 370, 3], ['Nile', 680, 370, 3], ['Sahel', 575, 465, 3], ['Congo', 650, 530, 3], ['Horn', 750, 465, 3], ['Cape', 665, 645, 3],
  ['Persia', 785, 300, 4], ['Steppe', 830, 170, 4], ['Siberia', 960, 105, 4], ['Indus', 850, 360, 4], ['Ganga', 925, 335, 4], ['Deccan', 885, 450, 4], ['Han', 1020, 245, 4], ['Nippon', 1120, 210, 4], ['Siam', 1010, 385, 4],
  ['Java', 1045, 500, 5], ['Outback', 1075, 615, 5], ['Coral', 1155, 560, 5], ['Aotearoa', 1165, 695, 5],
];
const CONT = [['Northland', 5], ['Southland', 2], ['Europa', 5], ['Africa', 3], ['Asia', 7], ['Oceania', 2]] as const;
const EDGES = [
  [0, 1], [0, 4], [0, 24], [1, 2], [1, 4], [1, 5], [2, 3], [2, 5], [3, 5], [3, 9], [4, 5], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8], [7, 18],
  [9, 10], [9, 11], [10, 14], [11, 12], [11, 13], [12, 16], [13, 14], [13, 15], [14, 15], [14, 23], [15, 17], [15, 22],
  [16, 17], [16, 18], [17, 18], [17, 20], [17, 22], [18, 19], [19, 20], [19, 21], [20, 21],
  [22, 23], [22, 25], [23, 24], [23, 28], [24, 28], [24, 29], [25, 26], [25, 27], [26, 27], [26, 28], [26, 30], [28, 29], [28, 30], [30, 31],
  [31, 32], [31, 33], [32, 33], [33, 34], [32, 34],
];
const N = T.length;
const ADJ: number[][] = Array.from({ length: N }, () => []);
for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }
const SETS = [4, 6, 8, 10, 12, 15];

interface S {
  np: number; own: number[]; arm: number[]; turn: number; phase: 'reinforce' | 'attack' | 'occupy' | 'fortify' | 'over';
  left: number; aim: [number, number] | null; dice: [number[], number[]] | null; conquered: boolean; cards: number[][]; deck: number[]; trades: number;
  alive: boolean[]; goal: number; seed: number; msg: string; occ: [number, number, number] | null; rounds: number;
}

const territoriesOf = (s: S, p: number) => s.own.reduce((n, o) => n + (o === p ? 1 : 0), 0);
function bonus(s: S, p: number) {
  let b = Math.max(3, Math.floor(territoriesOf(s, p) / 3));
  CONT.forEach(([, v], c) => { if (T.every((t, i) => t[3] !== c || s.own[i] === p)) b += v; });
  return b;
}
const setValue = (k: number) => (k < SETS.length ? SETS[k] : 15 + (k - SETS.length + 1) * 5);
/** card types: 0 infantry, 1 cavalry, 2 artillery, 3 wild */
function findSet(cards: number[]): number[] | null {
  for (let a = 0; a < cards.length; a++) for (let b = a + 1; b < cards.length; b++) for (let c = b + 1; c < cards.length; c++) {
    const t = [cards[a], cards[b], cards[c]], w = t.filter((x) => x === 3).length, r = t.filter((x) => x !== 3);
    if (w || new Set(r).size === 1 || new Set(r).size === 3) return [a, b, c];
  }
  return null;
}

function nextPlayer(s: S) { for (let k = 1; k <= s.np; k++) { const p = (s.turn + k) % s.np; if (s.alive[p]) return p; } return s.turn; }
function startTurn(s: S) {
  s.phase = 'reinforce'; s.left = bonus(s, s.turn); s.conquered = false; s.aim = null; s.dice = null; s.occ = null;
  s.msg = `${s.left} new armies`;
}
const won = (s: S) => s.alive.filter(Boolean).length === 1 || s.own.filter((o) => o === s.turn).length >= Math.ceil(N * s.goal);

function battle(s: S, r: ReturnType<typeof rng>) {
  const [a, d] = s.aim!;
  const na = Math.min(3, s.arm[a] - 1), nd = Math.min(2, s.arm[d]);
  const da = Array.from({ length: na }, () => r.range(1, 6)).sort((x, y) => y - x), dd = Array.from({ length: nd }, () => r.range(1, 6)).sort((x, y) => y - x);
  for (let k = 0; k < Math.min(na, nd); k++) { if (da[k] > dd[k]) s.arm[d]--; else s.arm[a]--; }
  s.dice = [da, dd];
  if (s.arm[d] === 0) {
    const loser = s.own[d];
    s.own[d] = s.turn; s.conquered = true;
    s.occ = [a, d, na];
    s.phase = 'occupy';
    if (!s.own.includes(loser)) { s.alive[loser] = false; s.cards[s.turn].push(...s.cards[loser]); s.cards[loser] = []; s.msg = `Player ${loser + 1} has been eliminated!`; }
    s.aim = null;
    if (won(s)) s.phase = 'over';
  } else if (s.arm[a] < 2) s.aim = null;
}

function botReinforceTarget(s: S, p: number): number {
  let best = -1, bv = -Infinity;
  for (let i = 0; i < N; i++) {
    if (s.own[i] !== p) continue;
    const foes = ADJ[i].filter((j) => s.own[j] !== p);
    if (!foes.length) continue;
    const threat = foes.reduce((a, j) => a + s.arm[j], 0);
    const weak = Math.min(...foes.map((j) => s.arm[j]));
    const cont = T[i][3], contOwned = T.filter((t, k) => t[3] === cont && s.own[k] === p).length / T.filter((t) => t[3] === cont).length;
    const v = contOwned * 10 + (threat - s.arm[i]) * 0.6 - weak * 0.8 + (s.arm[i] > 8 ? -2 : 0);
    if (v > bv) { bv = v; best = i; }
  }
  return best >= 0 ? best : s.own.indexOf(p);
}
function botAttack(s: S, p: number, level: Level): [number, number] | null {
  let best: [number, number] | null = null, bv = level === 3 ? 1.2 : 1.6;
  for (let a = 0; a < N; a++) {
    if (s.own[a] !== p || s.arm[a] < 3) continue;
    for (const d of ADJ[a]) {
      if (s.own[d] === p) continue;
      const cont = T[d][3], rest = T.filter((t, k) => t[3] === cont && s.own[k] !== p).length;
      const ratio = (s.arm[a] - 1) / s.arm[d] + (rest <= 2 ? 0.4 : 0) + (level === 1 ? R.f() : 0);
      if (ratio > bv) { bv = ratio; best = [a, d]; }
    }
  }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Conquer the world — or, in a quick game, hold 70% of it.

## A turn
1. **Reinforce.** Receive armies: your territories ÷ 3 (at least 3), plus a bonus for every continent you hold completely. Trade in a set of three cards (three of a kind or one of each; wild cards count as anything) for more armies — 4, 6, 8, 10, 12, 15 and then 5 more each time. With five or more cards you must trade. Tap your territories to place armies one at a time, or **Auto** to place the rest.
2. **Attack** (optional). Tap one of your territories with at least two armies, then a neighbouring enemy territory. The attacker rolls up to three dice, the defender up to two; the highest dice are compared in pairs and each loss removes one army (ties favour the defender). **Blitz** keeps rolling until one side runs out.
3. **Fortify** (optional). Move armies once from one of your territories to another connected through your own territories.

Conquering at least one territory in a turn earns a card. Knock a player out to take their cards.`,
  options: [{ key: 'goal', label: 'Victory', type: 'select', default: 1, choices: [{ value: 1, label: 'World domination' }, { value: 0.7, label: 'Quick: hold 70%' }] }],
  workerBot: true,
  engine: {
    setup: (o) => {
      const np = o.players;
      const s: S = { np, own: [], arm: Array(N).fill(1), turn: 0, phase: 'reinforce', left: 0, aim: null, dice: null, conquered: false, cards: Array.from({ length: np }, () => []), deck: [], trades: 0, alive: Array(np).fill(true), goal: o.options.goal || 1, seed: o.seed, msg: '', occ: null, rounds: 0 };
      const r = rng(s);
      const order = r.shuffle([...Array(N).keys()]);
      s.own = Array(N).fill(0);
      order.forEach((t, k) => (s.own[t] = k % np));
      const start = { 2: 30, 3: 28, 4: 25, 5: 22, 6: 20 }[np] || 25;
      for (let p = 0; p < np; p++) { let left = start - territoriesOf(s, p); const mine = s.own.map((x, i) => (x === p ? i : -1)).filter((i) => i >= 0); while (left-- > 0) s.arm[r.pick(mine)]++; }
      s.deck = r.shuffle([...Array(14).fill(0), ...Array(14).fill(1), ...Array(14).fill(2), 3, 3]);
      startTurn(s);
      return s;
    },
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal: (s, seat) => {
      if (s.phase === 'over' || seat !== s.turn) return [];
      const out: Action[] = [];
      const mine = (i: number) => s.own[i] === seat;
      if (s.phase === 'reinforce') {
        const set = findSet(s.cards[seat]);
        if (set) out.push({ k: 'trade', path: ['@trade'], label: `Trade cards (+${setValue(s.trades)})` });
        if (s.cards[seat].length < 5) {
          for (let i = 0; i < N; i++) if (mine(i)) out.push({ k: 'put', t: i, path: ['t' + i] });
          out.push({ k: 'auto', path: ['@auto'], label: 'Auto' });
        }
        return out;
      }
      if (s.phase === 'occupy') {
        const [a, , min] = s.occ!, max = s.arm[a] - 1, opts = [...new Set([min, Math.ceil((min + max) / 2), max])].filter((n) => n >= Math.min(min, max) && n <= max && n >= 1);
        if (!opts.length) opts.push(Math.max(1, max));
        return opts.map((n) => ({ k: 'occupy', n, path: ['@m' + n], label: `Move ${n}` }));
      }
      if (s.phase === 'attack') {
        if (s.aim) return [{ k: 'roll', path: ['@roll'], label: 'Attack' }, { k: 'blitz', path: ['@blitz'], label: 'Blitz' }, { k: 'stop', path: ['@stop'], label: 'Stop' }];
        for (let a = 0; a < N; a++) if (mine(a) && s.arm[a] > 1) for (const d of ADJ[a]) if (!mine(d)) out.push({ k: 'aim', a, d, path: ['t' + a, 't' + d] });
        out.push({ k: 'endattack', path: ['@endattack'], label: 'Done attacking' });
        return out;
      }
      // fortify
      for (let a = 0; a < N; a++) {
        if (!mine(a) || s.arm[a] < 2) continue;
        const seen = new Set([a]), q = [a];
        while (q.length) { const x = q.pop()!; for (const y of ADJ[x]) if (mine(y) && !seen.has(y)) { seen.add(y); q.push(y); } }
        seen.delete(a);
        for (const b of seen) for (const n of [...new Set([1, Math.ceil((s.arm[a] - 1) / 2), s.arm[a] - 1])]) out.push({ k: 'fort', a, b, n, path: ['t' + a, 't' + b, '@f' + n], label: `Move ${n}`, btn: { ['@f' + n]: `Move ${n}` } });
      }
      out.push({ k: 'end', path: ['@end'], label: 'End turn' });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, own: s0.own.slice(), arm: s0.arm.slice(), cards: s0.cards.map((c) => c.slice()), deck: s0.deck.slice(), alive: s0.alive.slice() };
      const r = rng(s);
      if (a.k === 'trade') { const set = findSet(s.cards[seat])!; s.cards[seat] = s.cards[seat].filter((_, i) => !set.includes(i)); s.left += setValue(s.trades); s.trades++; s.msg = 'Cards traded'; return s; }
      if (a.k === 'put' || a.k === 'auto') {
        if (a.k === 'put') { s.arm[a.t]++; s.left--; }
        else while (s.left > 0) { s.arm[botReinforceTarget(s, seat)]++; s.left--; }
        if (s.left <= 0) { s.phase = 'attack'; s.msg = ''; }
        return s;
      }
      if (a.k === 'aim') { s.aim = [a.a, a.d]; s.dice = null; return s; }
      if (a.k === 'stop') { s.aim = null; return s; }
      if (a.k === 'roll') { battle(s, r); return s; }
      if (a.k === 'blitz') { while (s.aim && s.phase === 'attack') battle(s, r); return s; }
      if (a.k === 'occupy') { const [x, y] = s.occ!; s.arm[x] -= a.n; s.arm[y] = a.n; s.occ = null; s.phase = won(s) ? 'over' : 'attack'; return s; }
      if (a.k === 'endattack') { s.phase = 'fortify'; s.aim = null; s.dice = null; return s; }
      if (a.k === 'fort') { s.arm[a.a] -= a.n; s.arm[a.b] += a.n; }
      // end of turn
      if (s.conquered && s.deck.length) s.cards[seat].push(s.deck.pop()!);
      s.turn = nextPlayer(s);
      if (s.turn <= seat) s.rounds++;
      if (s.rounds >= 150) { s.phase = 'over'; return s; }
      startTurn(s);
      return s;
    },
    result: (s) => {
      if (s.phase !== 'over') return null;
      const t = [...Array(s.np).keys()].map((p) => territoriesOf(s, p)), best = Math.max(...t);
      return { winners: t.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: t, text: won(s) ? undefined : 'Round limit reached' };
    },
    status: (s, seat) => (s.phase === 'over' || seat !== s.turn ? s.msg : s.phase === 'reinforce' ? (s.cards[seat].length >= 5 ? 'You hold five cards — trade a set' : `Place ${s.left} armies`) : s.phase === 'attack' ? (s.aim ? `${T[s.aim[0]][0]} attacks ${T[s.aim[1]][0]}` : 'Choose an attack, or press Done') : s.phase === 'occupy' ? 'Move armies into the conquered territory' : 'Fortify once, or end your turn'),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      if (s.phase === 'reinforce') return L.find((a) => a.k === 'trade') || L.find((a) => a.k === 'auto')!;
      if (s.phase === 'occupy') return L[L.length - 1];
      if (s.phase === 'attack') {
        if (s.aim) return L.find((a) => a.k === 'blitz')!;
        const t = botAttack(s, seat, level);
        return t ? L.find((a) => a.k === 'aim' && a.a === t[0] && a.d === t[1])! : L.find((a) => a.k === 'endattack')!;
      }
      // fortify: move the biggest interior stack to the most threatened border
      let from = -1, fv = 1;
      for (let i = 0; i < N; i++) if (s.own[i] === seat && ADJ[i].every((j) => s.own[j] === seat) && s.arm[i] - 1 > fv) { fv = s.arm[i] - 1; from = i; }
      if (from >= 0) {
        const opts = L.filter((a) => a.k === 'fort' && a.a === from && a.n === s.arm[from] - 1);
        const best = opts.sort((x, y) => ADJ[y.b].filter((j) => s.own[j] !== seat).reduce((n, j) => n + s.arm[j], 0) - ADJ[x.b].filter((j) => s.own[j] !== seat).reduce((n, j) => n + s.arm[j], 0))[0];
        if (best) return best;
      }
      return L.find((a) => a.k === 'end')!;
    },
  },
  sound: (a) => (a.k === 'roll' || a.k === 'blitz' ? 'dice' : a.k === 'put' ? 'tick' : 'click'),
  scene: (s, ctx) => {
    const W = 1240, H = ctx.portrait ? 1100 : 800;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: W, h: 760, r: 16, fill: '#16324a' }];
    const CC = ['#3b5f3a', '#5f6b2f', '#3a4f6b', '#6b4f2f', '#6b3a3a', '#2f5f5f'];
    // continents as soft islands behind the territories
    CONT.forEach(([name, b], c) => {
      const pts = T.filter((t) => t[3] === c);
      const xs = pts.map((t) => t[1]), ys = pts.map((t) => t[2]);
      items.push({ k: 'rect', x: Math.min(...xs) - 60, y: Math.min(...ys) - 50, w: Math.max(...xs) - Math.min(...xs) + 120, h: Math.max(...ys) - Math.min(...ys) + 100, r: 50, fill: CC[c], op: 0.55 });
      items.push({ k: 'text', x: Math.min(...xs) - 50, y: Math.min(...ys) - 30, t: `${name} +${b}`, size: 14, fill: '#e6edf3', anchor: 'start', weight: 800 });
    });
    for (const [a, b] of EDGES) {
      const [, x1, y1] = T[a], [, x2, y2] = T[b];
      if (Math.abs(x1 - x2) > 600) { items.push({ k: 'line', x: x1, y: y1, x2: x1 - 60, y2: y1 - 30, stroke: '#9fb7c9', sw: 2, dash: '4 6' }); items.push({ k: 'line', x: x2, y: y2, x2: x2 + 60, y2: y2 - 30, stroke: '#9fb7c9', sw: 2, dash: '4 6' }); continue; }
      items.push({ k: 'line', x: x1, y: y1, x2, y2, stroke: '#9fb7c9', sw: 2, dash: a < 9 !== b < 9 || T[a][3] !== T[b][3] ? '4 6' : undefined });
    }
    T.forEach(([name, x, y], i) => {
      const o = s.own[i], aimed = s.aim && s.aim.includes(i);
      items.push({ k: 'circle', id: 't' + i, x, y, r: 26, fill: PCOL[o], stroke: aimed ? '#fff' : '#0d1117', sw: aimed ? 4 : 2, hl: 'soft' });
      items.push({ k: 'text', x, y: y + 7, t: String(s.arm[i]), size: 20, fill: '#0d1117', weight: 900, tgt: 't' + i });
      items.push({ k: 'text', x, y: y + 44, t: name, size: 12, fill: '#e6edf3', stroke: '#16324a', weight: 700 });
    });
    if (s.dice) s.dice.forEach((ds, side) => ds.forEach((v, k) => items.push({ k: 'die', x: 40 + k * 52 + side * 190, y: 690, v, size: 44, fill: side ? '#fbfbf8' : '#e5534b', pip: side ? '#1f2328' : '#fff' })));
    // players
    const py = ctx.portrait ? 790 : 780;
    [...Array(s.np).keys()].forEach((p) => {
      const x = ctx.portrait ? 30 + (p % 3) * 400 : 440 + p * 132;
      items.push({ k: 'rect', x, y: py - 26, w: 126, h: 40, r: 10, fill: s.turn === p && s.phase !== 'over' ? PCOL[p] : '#161b22', stroke: PCOL[p], sw: 2, op: s.alive[p] ? 1 : 0.4 });
      items.push({ k: 'text', x: x + 63, y: py - 8, t: ctx.names[p].slice(0, 10), size: 13, fill: s.turn === p ? '#0d1117' : C.fg, weight: 800 });
      items.push({ k: 'text', x: x + 63, y: py + 9, t: `${territoriesOf(s, p)} · +${bonus(s, p)} · ${s.cards[p].length} cards`, size: 11, fill: s.turn === p ? '#0d1117' : C.muted });
    });
    return { w: W, h: H, items };
  },
};
export default game;
