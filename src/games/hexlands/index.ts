import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { HEXES, HEX_VERTS, VERTS, EDGES, VERT_EDGES, VERT_HEXES, NEIGHBOURS, PORTS, hexCenter, edgeMid, SIZE } from './board';

/** resources: 0 wood, 1 brick, 2 sheep, 3 wheat, 4 ore; 5 = desert */
const RES = ['Wood', 'Brick', 'Sheep', 'Wheat', 'Ore'];
const RES_COL = ['#2e7d32', '#c0582f', '#9ccc65', '#e3b341', '#8b949e', '#d8c7a0'];
const RES_SYM = ['W', 'B', 'S', 'H', 'O'];
const COST: Record<string, number[]> = { road: [1, 1, 0, 0, 0], town: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1] };
const PIPS = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1];
type Dev = 'knight' | 'vp' | 'roads' | 'plenty' | 'monopoly';

interface S {
  np: number; res: number[]; num: number[]; robber: number;
  town: number[]; city: boolean[]; road: number[];
  hand: number[][]; devs: Dev[][]; newDevs: Dev[][]; played: number[]; devDeck: Dev[]; devPlayed: boolean;
  turn: number; phase: 'setup1' | 'setup2' | 'roll' | 'robber' | 'steal' | 'main' | 'over';
  setupStep: 'town' | 'road'; lastTown: number; order: number[]; setupIdx: number; freeRoads: number; backTo: 'roll' | 'main';
  longest: number; army: number; dice: number[]; msg: string; seed: number; rounds: number;
}

const canPay = (h: number[], cost: number[]) => cost.every((c, i) => h[i] >= c);
const pay = (h: number[], cost: number[]) => cost.forEach((c, i) => (h[i] -= c));
const townSpotFree = (s: S, v: number) => s.town[v] < 0 && NEIGHBOURS[v].every((w) => s.town[w] < 0);
const touchesMyRoad = (s: S, p: number, v: number) => VERT_EDGES[v].some((e) => s.road[e] === p);
function roadOk(s: S, p: number, e: number) {
  if (s.road[e] >= 0) return false;
  return EDGES[e].some((v) => s.town[v] === p || (s.town[v] < 0 && VERT_EDGES[v].some((f) => f !== e && s.road[f] === p)));
}
function ratio(s: S, p: number, r: number) {
  let best = 4;
  for (const port of PORTS) if (EDGES[port.edge].some((v) => s.town[v] === p)) best = Math.min(best, port.kind === 5 ? 3 : port.kind === r ? 2 : 4);
  return best;
}
function vp(s: S, p: number, hidden = true) {
  let v = 0;
  s.town.forEach((o, i) => { if (o === p) v += s.city[i] ? 2 : 1; });
  if (s.longest === p) v += 2;
  if (s.army === p) v += 2;
  if (hidden) v += [...s.devs[p], ...s.newDevs[p]].filter((d) => d === 'vp').length;
  return v;
}
function roadLength(s: S, p: number) {
  let best = 0;
  const walk = (v: number, used: Set<number>, len: number) => {
    best = Math.max(best, len);
    if (len > 0 && s.town[v] >= 0 && s.town[v] !== p) return; // an enemy town breaks the road
    for (const e of VERT_EDGES[v]) { if (s.road[e] !== p || used.has(e)) continue; used.add(e); walk(EDGES[e][0] === v ? EDGES[e][1] : EDGES[e][0], used, len + 1); used.delete(e); }
  };
  for (let v = 0; v < VERTS.length; v++) if (VERT_EDGES[v].some((e) => s.road[e] === p)) walk(v, new Set(), 0);
  return best;
}
function updateAwards(s: S) {
  for (let p = 0; p < s.np; p++) {
    const L = roadLength(s, p);
    if (L >= 5 && (s.longest < 0 || L > roadLength(s, s.longest))) s.longest = p;
    if (s.played[p] >= 3 && (s.army < 0 || s.played[p] > s.played[s.army])) s.army = p;
  }
}
function checkWin(s: S) { if (vp(s, s.turn) >= 10) { s.phase = 'over'; s.msg = `${['Red', 'Blue', 'Green', 'Yellow'][s.turn]} reaches 10 points!`; } }

function produce(s: S, n: number) {
  HEXES.forEach((_, h) => {
    if (s.num[h] !== n || h === s.robber) return;
    for (const v of HEX_VERTS[h]) if (s.town[v] >= 0) s.hand[s.town[v]][s.res[h]] += s.city[v] ? 2 : 1;
  });
}
/** on a 7, big hands lose half (OpenPlay chooses the most plentiful cards) */
function discardHalf(s: S) {
  for (const h of s.hand) {
    let total = h.reduce((a, b) => a + b, 0);
    if (total <= 7) continue;
    let drop = Math.floor(total / 2);
    while (drop-- > 0) { const i = h.indexOf(Math.max(...h)); h[i]--; total--; }
  }
}
const victims = (s: S, p: number) => [...new Set(HEX_VERTS[s.robber].map((v) => s.town[v]).filter((o) => o >= 0 && o !== p && s.hand[o].some((x) => x > 0)))];

function vertexValue(s: S, v: number, p: number) {
  let val = 0;
  const kinds = new Set<number>();
  for (const h of VERT_HEXES[v]) { if (s.res[h] === 5) continue; val += PIPS[s.num[h]] * (s.res[h] === 4 || s.res[h] === 3 ? 1.15 : 1); kinds.add(s.res[h]); }
  // diversity and what this player lacks
  const have = new Set<number>(); s.town.forEach((o, w) => { if (o === p) VERT_HEXES[w].forEach((h) => have.add(s.res[h])); });
  for (const k of kinds) if (!have.has(k)) val += 1.5;
  if (PORTS.some((pt) => EDGES[pt.edge].includes(v))) val += 1;
  return val + kinds.size * 0.5;
}

function newState(o: { players: number; seed: number }): S {
  const s: S = { np: o.players, res: [], num: [], robber: 0, town: VERTS.map(() => -1), city: VERTS.map(() => false), road: EDGES.map(() => -1), hand: [], devs: [], newDevs: [], played: [], devDeck: [], devPlayed: false, turn: 0, phase: 'setup1', setupStep: 'town', lastTown: -1, order: [], setupIdx: 0, freeRoads: 0, backTo: 'main', longest: -1, army: -1, dice: [], msg: '', seed: o.seed, rounds: 0 };
  const r = rng(s);
  for (let tries = 0; tries < 200; tries++) {
    s.res = r.shuffle([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5]);
    const nums = r.shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    s.num = s.res.map((x) => (x === 5 ? 0 : nums.pop()!));
    // keep 6s and 8s apart
    const hot = s.num.map((n, h) => (n === 6 || n === 8 ? h : -1)).filter((h) => h >= 0);
    const near = (a: number, b: number) => { const [q1, r1] = HEXES[a], [q2, r2] = HEXES[b]; const dq = q1 - q2, dr = r1 - r2; return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 1; };
    if (!hot.some((a) => hot.some((b) => a !== b && near(a, b)))) break;
  }
  s.robber = s.res.indexOf(5);
  s.hand = Array.from({ length: s.np }, () => [0, 0, 0, 0, 0]);
  s.devs = Array.from({ length: s.np }, () => []); s.newDevs = Array.from({ length: s.np }, () => []); s.played = Array(s.np).fill(0);
  s.devDeck = r.shuffle([...Array(14).fill('knight'), ...Array(5).fill('vp'), 'roads', 'roads', 'plenty', 'plenty', 'monopoly', 'monopoly']);
  s.order = [...Array(s.np).keys(), ...[...Array(s.np).keys()].reverse()];
  s.turn = s.order[0];
  return s;
}

function cloneS(s: S): S {
  return { ...s, town: s.town.slice(), city: s.city.slice(), road: s.road.slice(), hand: s.hand.map((h) => h.slice()), devs: s.devs.map((d) => d.slice()), newDevs: s.newDevs.map((d) => d.slice()), played: s.played.slice(), devDeck: s.devDeck.slice(), order: s.order.slice() };
}

function legal(s: S, p: number): Action[] {
  if (s.phase === 'over' || p !== s.turn) return [];
  const out: Action[] = [];
  if (s.phase === 'setup1' || s.phase === 'setup2') {
    if (s.setupStep === 'town') VERTS.forEach((_, v) => { if (townSpotFree(s, v)) out.push({ k: 'town', v, path: ['v' + v] }); });
    else VERT_EDGES[s.lastTown].forEach((e) => { if (s.road[e] < 0) out.push({ k: 'road', e, path: ['e' + e] }); });
    return out;
  }
  if (s.phase === 'roll') {
    out.push({ k: 'roll', path: ['@roll'], label: 'Roll' });
    if (!s.devPlayed && s.devs[p].includes('knight')) out.push({ k: 'knight', path: ['@knight'], label: 'Play knight' });
    return out;
  }
  if (s.phase === 'robber') { HEXES.forEach((_, h) => { if (h !== s.robber) out.push({ k: 'robber', h, path: ['h' + h] }); }); return out; }
  if (s.phase === 'steal') return victims(s, p).map((v) => ({ k: 'steal', v, path: ['@steal' + v], label: `Steal from player ${v + 1}` }));
  // main phase
  const h = s.hand[p], left = (kind: string) => (kind === 'town' ? 5 : kind === 'city' ? 4 : 15) - (kind === 'town' ? s.town.filter((o, i) => o === p && !s.city[i]).length : kind === 'city' ? s.town.filter((o, i) => o === p && s.city[i]).length : s.road.filter((o) => o === p).length);
  if ((s.freeRoads > 0 || canPay(h, COST.road)) && left('road') > 0) EDGES.forEach((_, e) => { if (roadOk(s, p, e)) out.push({ k: 'build', what: 'road', e, path: ['e' + e] }); });
  if (s.freeRoads > 0) { out.push({ k: 'skiproads', path: ['@skiproads'], label: 'Stop building free roads' }); return out; }
  if (canPay(h, COST.town) && left('town') > 0) VERTS.forEach((_, v) => { if (townSpotFree(s, v) && touchesMyRoad(s, p, v)) out.push({ k: 'build', what: 'town', v, path: ['v' + v] }); });
  if (canPay(h, COST.city) && left('city') > 0) VERTS.forEach((_, v) => { if (s.town[v] === p && !s.city[v]) out.push({ k: 'build', what: 'city', v, path: ['v' + v] }); });
  if (canPay(h, COST.dev) && s.devDeck.length) out.push({ k: 'buydev', path: ['@buydev'], label: 'Buy development card' });
  if (!s.devPlayed) {
    const d = s.devs[p];
    if (d.includes('knight')) out.push({ k: 'knight', path: ['@knight'], label: 'Play knight' });
    if (d.includes('roads')) out.push({ k: 'roads', path: ['@roads'], label: 'Road building' });
    if (d.includes('plenty')) for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) out.push({ k: 'plenty', a, b, path: ['@plenty', '@pa' + a, '@pb' + b], label: 'Year of plenty', btn: { '@plenty': 'Year of plenty', ['@pa' + a]: RES[a], ['@pb' + b]: RES[b] } });
    if (d.includes('monopoly')) for (let r = 0; r < 5; r++) out.push({ k: 'monopoly', r, path: ['@monopoly', '@pm' + r], label: 'Monopoly', btn: { '@monopoly': 'Monopoly', ['@pm' + r]: RES[r] } });
  }
  for (let g = 0; g < 5; g++) { const rt = ratio(s, p, g); if (h[g] >= rt) for (let w = 0; w < 5; w++) if (w !== g) out.push({ k: 'trade', g, w, n: rt, path: ['@give' + g, '@get' + w], label: 'Trade', btn: { ['@give' + g]: `Give ${rt} ${RES[g]}`, ['@get' + w]: `Get ${RES[w]}` } }); }
  out.push({ k: 'end', path: ['@end'], label: 'End turn' });
  return out;
}

function apply(s0: S, a: Action, p: number): S {
  const s = cloneS(s0);
  const r = rng(s);
  s.msg = '';
  switch (a.k) {
    case 'town':
      s.town[a.v] = p; s.lastTown = a.v; s.setupStep = 'road';
      if (s.phase === 'setup2') for (const h of VERT_HEXES[a.v]) if (s.res[h] < 5) s.hand[p][s.res[h]]++;
      return s;
    case 'road': {
      s.road[a.e] = p; s.setupStep = 'town';
      s.setupIdx++;
      if (s.setupIdx >= s.order.length) { s.phase = 'roll'; s.turn = 0; return s; }
      s.turn = s.order[s.setupIdx];
      s.phase = s.setupIdx < s.np ? 'setup1' : 'setup2';
      return s;
    }
    case 'roll': {
      const d1 = r.range(1, 6), d2 = r.range(1, 6);
      s.dice = [d1, d2];
      if (d1 + d2 === 7) { discardHalf(s); s.phase = 'robber'; s.msg = 'Seven! Move the robber'; }
      else { produce(s, d1 + d2); s.phase = 'main'; }
      return s;
    }
    case 'knight':
      s.devs[p].splice(s.devs[p].indexOf('knight'), 1); s.played[p]++; s.devPlayed = true; updateAwards(s);
      s.backTo = s.phase === 'roll' ? 'roll' : 'main'; s.phase = 'robber'; checkWin(s);
      return s;
    case 'robber':
      s.robber = a.h;
      s.phase = victims(s, p).length ? 'steal' : s.backTo;
      return s;
    case 'steal': {
      const h = s.hand[a.v], pool: number[] = [];
      h.forEach((n, i) => { for (let k = 0; k < n; k++) pool.push(i); });
      const c = r.pick(pool); h[c]--; s.hand[p][c]++;
      s.phase = s.backTo;
      s.backTo = 'main';
      return s;
    }
    case 'build':
      if (a.what === 'road') { if (s.freeRoads > 0) s.freeRoads--; else pay(s.hand[p], COST.road); s.road[a.e] = p; }
      else if (a.what === 'town') { pay(s.hand[p], COST.town); s.town[a.v] = p; }
      else { pay(s.hand[p], COST.city); s.city[a.v] = true; }
      updateAwards(s); checkWin(s);
      return s;
    case 'skiproads': s.freeRoads = 0; return s;
    case 'buydev': pay(s.hand[p], COST.dev); s.newDevs[p].push(s.devDeck.pop()!); checkWin(s); return s;
    case 'roads': s.devs[p].splice(s.devs[p].indexOf('roads'), 1); s.devPlayed = true; s.freeRoads = 2; return s;
    case 'plenty': s.devs[p].splice(s.devs[p].indexOf('plenty'), 1); s.devPlayed = true; s.hand[p][a.a]++; s.hand[p][a.b]++; return s;
    case 'monopoly': {
      s.devs[p].splice(s.devs[p].indexOf('monopoly'), 1); s.devPlayed = true;
      let got = 0; s.hand.forEach((h, q) => { if (q !== p) { got += h[a.r]; h[a.r] = 0; } });
      s.hand[p][a.r] += got; s.msg = `Monopoly: ${got} ${RES[a.r]}`;
      return s;
    }
    case 'trade': s.hand[p][a.g] -= a.n; s.hand[p][a.w]++; return s;
    case 'end':
      s.devs[p].push(...s.newDevs[p]); s.newDevs[p] = []; s.devPlayed = false; s.freeRoads = 0;
      s.turn = (p + 1) % s.np; s.phase = 'roll';
      if (s.turn === 0) s.rounds++;
      if (s.rounds >= 200) s.phase = 'over';
      return s;
  }
  return s;
}

function botMain(s: S, p: number, level: Level): Action {
  const L = legal(s, p);
  const find = (k: string, f?: (a: Action) => boolean) => L.filter((a) => a.k === k && (!f || f(a)));
  if (s.freeRoads > 0) { const rs = find('build', (a) => a.what === 'road'); return rs.length ? bestRoad(s, p, rs) : find('skiproads')[0]; }
  const cities = find('build', (a) => a.what === 'city');
  if (cities.length) return cities.reduce((x, y) => (vertexValue(s, y.v, p) > vertexValue(s, x.v, p) ? y : x));
  const towns = find('build', (a) => a.what === 'town');
  if (towns.length) return towns.reduce((x, y) => (vertexValue(s, y.v, p) > vertexValue(s, x.v, p) ? y : x));
  // development cards
  if (find('monopoly').length && level > 1) { const total = [0, 1, 2, 3, 4].map((r) => s.hand.reduce((n, h, q) => n + (q === p ? 0 : h[r]), 0)); const r = total.indexOf(Math.max(...total)); if (total[r] >= 3) return find('monopoly', (a) => a.r === r)[0]; }
  const kn = find('knight');
  if (kn.length && HEX_VERTS[s.robber].some((v) => s.town[v] === p)) return kn[0];
  // roads towards a free spot when no spot is buildable
  const spots = VERTS.map((_, v) => v).filter((v) => townSpotFree(s, v) && touchesMyRoad(s, p, v));
  const roads = find('build', (a) => a.what === 'road');
  const townsLeft = 5 - s.town.filter((o, i) => o === p && !s.city[i]).length;
  if (roads.length && !spots.length && townsLeft > 0) return bestRoad(s, p, roads);
  if (find('buydev').length && (level === 3 || R.chance(0.5))) return find('buydev')[0];
  // trade surplus towards the next build
  const target = spots.length ? COST.town : COST.city;
  const missing = target.map((c, i) => Math.max(0, c - s.hand[p][i]));
  const trades = find('trade', (a) => missing[a.w] > 0 && s.hand[p][a.g] - a.n >= target[a.g]);
  if (trades.length && level > 1) return trades[0];
  if (roads.length && R.chance(level === 1 ? 0.5 : 0.25) && townsLeft > 0) return bestRoad(s, p, roads);
  return find('end')[0];
}
function bestRoad(s: S, p: number, rs: Action[]): Action {
  return rs.reduce((x, y) => {
    const val = (a: Action) => Math.max(...EDGES[a.e].map((v) => (townSpotFree(s, v) ? vertexValue(s, v, p) : NEIGHBOURS[v].some((w) => townSpotFree(s, w)) ? Math.max(...NEIGHBOURS[v].filter((w) => townSpotFree(s, w)).map((w) => vertexValue(s, w, p))) * 0.6 : 0)));
    return val(y) > val(x) ? y : x;
  });
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to reach **10 victory points** on your turn.

## Setting up
In turn order each player places a town and a road next to it; then in reverse order a second town and road. The second town collects one of each resource around it.

## A turn
1. **Roll.** Every hex showing the total produces: towns next to it collect 1 resource, cities 2. On a **7**, players with more than 7 cards lose half (OpenPlay picks the most plentiful), and you move the **robber** to a hex — it stops that hex producing — and steal a card from a player there.
2. **Trade** with the bank at 4 : 1, or 3 : 1 / 2 : 1 at a harbour you have built on.
3. **Build:** road (wood + brick), town (wood + brick + sheep + wheat; at least two corners away from any other town and on your road), city upgrade (2 wheat + 3 ore), or a development card (sheep + wheat + ore).

## Points
Town 1 · city 2 · longest road (5+) 2 · largest army (3+ knights) 2 · victory-point cards 1 each.

## Development cards
Knight (move the robber), road building (two free roads), year of plenty (take two resources), monopoly (everyone gives you all of one resource), victory point. One per turn, not on the turn you buy it. Trading between players is not part of this version.`,
  workerBot: true,
  engine: {
    hidden: true,
    setup: (o) => newState(o),
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal,
    apply,
    view: (s, seat) => ({ ...s, devDeck: s.devDeck.map(() => 'vp' as Dev), devs: s.devs.map((d, i) => (i === seat || s.phase === 'over' ? d : d.map(() => 'vp' as Dev))), newDevs: s.newDevs.map((d, i) => (i === seat || s.phase === 'over' ? d : d.map(() => 'vp' as Dev))) }),
    result: (s) => { if (s.phase !== 'over') return null; const v = [...Array(s.np).keys()].map((p) => vp(s, p)), best = Math.max(...v); return { winners: v.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: v, text: s.msg || undefined }; },
    status: (s, seat) => {
      if (s.phase === 'over' || seat !== s.turn) return s.msg;
      if (s.phase === 'setup1' || s.phase === 'setup2') return s.setupStep === 'town' ? 'Place a town on a corner' : 'Place a road next to it';
      if (s.phase === 'roll') return 'Roll the dice';
      if (s.phase === 'robber') return 'Move the robber to another hex';
      if (s.phase === 'steal') return 'Choose a player to steal from';
      return s.freeRoads ? `Build ${s.freeRoads} free road${s.freeRoads > 1 ? 's' : ''}` : 'Trade and build, then end your turn';
    },
    bot: (s, seat, level: Level) => {
      const L = legal(s, seat);
      if (s.phase === 'setup1' || s.phase === 'setup2') {
        if (s.setupStep === 'town') return L.reduce((x, y) => (vertexValue(s, y.v, seat) + (level === 1 ? R.f() * 6 : 0) > vertexValue(s, x.v, seat) ? y : x));
        return bestRoad(s, seat, L);
      }
      if (s.phase === 'roll') return L.find((a) => a.k === 'knight' && HEX_VERTS[s.robber].some((v) => s.town[v] === seat)) || L.find((a) => a.k === 'roll')!;
      if (s.phase === 'robber') {
        const leader = [...Array(s.np).keys()].filter((q) => q !== seat).sort((x, y) => vp(s, y, false) - vp(s, x, false))[0];
        return L.reduce((x, y) => {
          const val = (a: Action) => HEX_VERTS[a.h].reduce((n, v) => n + (s.town[v] === seat ? -10 : s.town[v] === leader ? 4 : s.town[v] >= 0 ? 2 : 0) * PIPS[s.num[a.h]] * (s.city[v] ? 2 : 1), 0);
          return val(y) > val(x) ? y : x;
        });
      }
      if (s.phase === 'steal') return L.reduce((x, y) => (vp(s, y.v, false) > vp(s, x.v, false) ? y : x));
      return botMain(s, seat, level);
    },
  },
  sound: (a) => (a.k === 'roll' ? 'dice' : a.k === 'build' || a.k === 'town' || a.k === 'road' ? 'place' : 'click'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), W = ctx.portrait ? 900 : 1260, H = ctx.portrait ? 1300 : 860;
    const cx = ctx.portrait ? 450 : 430, cy = ctx.portrait ? 430 : 430;
    const items: Item[] = [{ k: 'circle', x: cx, y: cy, r: SIZE * 5.4, fill: '#1f6feb33' }];
    const hexPts = (x: number, y: number, rad: number) => Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 90); return [x + rad * Math.cos(a), y + rad * Math.sin(a)]; }).flat();
    HEXES.forEach((h, i) => {
      const c = hexCenter(h), x = cx + c.x, y = cy + c.y;
      items.push({ k: 'poly', id: 'h' + i, x: 0, y: 0, pts: hexPts(x, y, SIZE - 1.5), fill: RES_COL[v.res[i]], stroke: '#e8dcc0', sw: 3, hl: 'soft' });
      items.push({ k: 'text', x, y: y - 22, t: v.res[i] === 5 ? 'Desert' : RES[v.res[i]], size: 13, fill: '#0d1117', weight: 800, tgt: 'h' + i });
      if (v.num[i]) {
        items.push({ k: 'circle', x, y: y + 6, r: 19, fill: '#f6f1e3', stroke: '#8a7a5a', sw: 1.5, tgt: 'h' + i });
        items.push({ k: 'text', x, y: y + 13, t: String(v.num[i]), size: 19, fill: v.num[i] === 6 || v.num[i] === 8 ? '#b3261e' : '#24292f', weight: 900, tgt: 'h' + i });
        items.push({ k: 'text', x, y: y + 34, t: '•'.repeat(PIPS[v.num[i]]), size: 12, fill: '#24292f', tgt: 'h' + i });
      }
      if (i === v.robber) items.push({ k: 'piece', id: 'robber', x: x + 26, y: y - 18, r: 13, shape: 'pawn', fill: '#30363d', stroke: '#000', z: 6, hl: 'none' });
    });
    PORTS.forEach((pt) => { const m = edgeMid(pt.edge), d = Math.hypot(m.x, m.y), x = cx + m.x * (1 + 30 / d), y = cy + m.y * (1 + 30 / d); items.push({ k: 'circle', x, y, r: 17, fill: pt.kind === 5 ? '#f6f1e3' : RES_COL[pt.kind], stroke: '#0d1117', sw: 1.5 }); items.push({ k: 'text', x, y: y + 5, t: pt.kind === 5 ? '3:1' : '2:1', size: 12, fill: '#0d1117', weight: 800 }); });
    EDGES.forEach(([a, b], e) => {
      const p1 = VERTS[a], p2 = VERTS[b], o = v.road[e];
      items.push({ k: 'line', x: cx + p1.x, y: cy + p1.y, x2: cx + p2.x, y2: cy + p2.y, stroke: o >= 0 ? PCOL[o] : 'transparent', sw: o >= 0 ? 9 : 2, z: 3 });
      items.push({ k: 'circle', id: 'e' + e, x: cx + (p1.x + p2.x) / 2, y: cy + (p1.y + p2.y) / 2, r: 11, fill: 'transparent', hl: 'dot', z: 4 });
    });
    VERTS.forEach((p, i) => {
      const o = v.town[i], x = cx + p.x, y = cy + p.y;
      if (o >= 0) items.push({ k: 'path', x, y, d: v.city[i] ? 'M-15 10V-4L-7 -12L1 -4V-2H15V10Z' : 'M-10 9V-3L0 -12L10 -3V9Z', fill: PCOL[o], stroke: '#0d1117', sw: 2, z: 5, tgt: 'v' + i });
      items.push({ k: 'circle', id: 'v' + i, x, y, r: 12, fill: 'transparent', hl: 'dot', occ: o >= 0, z: 6 });
    });
    if (v.dice.length) v.dice.forEach((d, k) => items.push({ k: 'die', x: cx - SIZE * 4.6 + k * 56, y: cy + SIZE * 4.2, v: d, size: 48 }));
    // panel: my resources and everyone's points
    const px = ctx.portrait ? 30 : 880, py = ctx.portrait ? 900 : 30;
    items.push({ k: 'text', x: px, y: py + 18, t: 'Your resources', size: 15, fill: C.muted, anchor: 'start' });
    v.hand[me].forEach((n, r) => { items.push({ k: 'rect', x: px + r * 70, y: py + 30, w: 62, h: 74, r: 8, fill: RES_COL[r], stroke: '#0d1117' }); items.push({ k: 'text', x: px + r * 70 + 31, y: py + 60, t: RES_SYM[r], size: 18, fill: '#0d1117', weight: 900 }); items.push({ k: 'text', x: px + r * 70 + 31, y: py + 92, t: String(n), size: 22, fill: '#0d1117', weight: 900 }); });
    const myDevs = [...v.devs[me], ...v.newDevs[me]];
    items.push({ k: 'text', x: px, y: py + 130, t: `Cards: ${myDevs.length ? myDevs.join(', ') : 'none'}`, size: 14, fill: C.fg, anchor: 'start' });
    items.push({ k: 'text', x: px, y: py + 156, t: 'Road W B · Town W B S H · City 2H 3O · Card S H O', size: 12, fill: C.muted, anchor: 'start' });
    [...Array(v.np).keys()].forEach((p) => {
      const y = py + 196 + p * 50;
      items.push({ k: 'rect', x: px, y, w: 340, h: 42, r: 10, fill: v.turn === p && v.phase !== 'over' ? PCOL[p] : '#161b22', stroke: PCOL[p], sw: 2 });
      const extra = `${v.hand[p].reduce((a, b) => a + b, 0)} cards · ${v.played[p]} knights${v.longest === p ? ' · longest road' : ''}${v.army === p ? ' · army' : ''}`;
      items.push({ k: 'text', x: px + 12, y: y + 18, t: `${ctx.names[p]} — ${vp(v, p, p === me)} pts`, size: 15, fill: v.turn === p ? '#0d1117' : C.fg, anchor: 'start', weight: 800 });
      items.push({ k: 'text', x: px + 12, y: y + 35, t: extra, size: 11, fill: v.turn === p ? '#0d1117' : C.muted, anchor: 'start' });
    });
    return { w: W, h: H, items };
  },
};
export default game;
