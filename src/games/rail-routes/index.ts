import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { CITIES, ROUTES, TICKET_PAIRS, cityId } from './map';

const TRAIN_COL = ['#db61a2', '#f6f1e3', '#4493f8', '#e3b341', '#f0883e', '#30363d', '#e5534b', '#3fb950', '#8b949e'];
const TRAIN_NAME = ['Pink', 'White', 'Blue', 'Yellow', 'Orange', 'Black', 'Red', 'Green', 'Grey'];
const LOCO = 8;
const POINTS = [0, 1, 2, 4, 7, 10, 15];

interface Ticket { a: number; b: number; pts: number }
/** cards are colour indices 0..7, 8 = locomotive (wild) */
interface S {
  np: number; deck: number[]; discard: number[]; face: number[]; hands: number[][]; tickets: Ticket[]; tdeck: number[];
  mine: number[][]; pending: number[][]; claimed: number[]; trains: number[]; scores: number[];
  turn: number; phase: 'keep' | 'turn' | 'draw2' | 'over'; drew: number; final: number; keepMin: number; seed: number; msg: string; last: number;
  /** tickets offered to each player and not yet chosen */
  offer: number[][];
}

/** shortest route length between cities (used to value tickets) */
function shortest(a: number, b: number, cost: (r: number) => number): { d: number; path: number[] } {
  const n = CITIES.length, dist = Array(n).fill(Infinity), prev: number[] = Array(n).fill(-1), done = Array(n).fill(false);
  dist[a] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === b) break;
    done[u] = true;
    ROUTES.forEach((r, ri) => {
      const v = r.a === u ? r.b : r.b === u ? r.a : -1;
      if (v < 0) return;
      const c = cost(ri);
      if (c === Infinity) return;
      if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = ri; }
    });
  }
  const path: number[] = [];
  for (let v = b; v !== a && prev[v] >= 0; ) { path.push(prev[v]); const r = ROUTES[prev[v]]; v = r.a === v ? r.b : r.a; }
  return { d: dist[b], path };
}
const TICKETS: Ticket[] = TICKET_PAIRS.map(([a, b]) => { const ia = cityId(a), ib = cityId(b); return { a: ia, b: ib, pts: Math.max(4, Math.round(shortest(ia, ib, (r) => ROUTES[r].len).d * 0.9)) }; });

function connected(s: S, p: number, a: number, b: number) {
  const mine = new Set(s.mine[p]), seen = new Set([a]), q = [a];
  while (q.length) { const u = q.pop()!; if (u === b) return true; ROUTES.forEach((r, ri) => { if (!mine.has(ri)) return; const v = r.a === u ? r.b : r.b === u ? r.a : -1; if (v >= 0 && !seen.has(v)) { seen.add(v); q.push(v); } }); }
  return false;
}
function longestPath(s: S, p: number) {
  const mine = s.mine[p];
  let best = 0;
  const walk = (city: number, used: Set<number>, len: number) => {
    best = Math.max(best, len);
    for (const ri of mine) { if (used.has(ri)) continue; const r = ROUTES[ri]; const v = r.a === city ? r.b : r.b === city ? r.a : -1; if (v < 0) continue; used.add(ri); walk(v, used, len + r.len); used.delete(ri); }
  };
  for (let c = 0; c < CITIES.length; c++) walk(c, new Set(), 0);
  return best;
}

function refillFace(s: S, r: ReturnType<typeof rng>) {
  const draw = () => { if (!s.deck.length) { s.deck = r.shuffle(s.discard); s.discard = []; } return s.deck.pop(); };
  for (let guard = 0; guard < 5; guard++) {
    while (s.face.length < 5) { const c = draw(); if (c === undefined) break; s.face.push(c); }
    if (s.face.filter((c) => c === LOCO).length < 3 || s.deck.length + s.discard.length < 5) return;
    s.discard.push(...s.face); s.face = [];
  }
}
function drawCard(s: S, r: ReturnType<typeof rng>) { if (!s.deck.length) { s.deck = r.shuffle(s.discard); s.discard = []; } return s.deck.pop(); }

/** ways to pay for a route: [colour used, number of locomotives] */
function payments(s: S, p: number, ri: number): [number, number][] {
  const r = ROUTES[ri], h = s.hands[p], locos = h.filter((c) => c === LOCO).length, out: [number, number][] = [];
  const cols = r.color === 8 ? [0, 1, 2, 3, 4, 5, 6, 7] : [r.color];
  for (const c of cols) { const have = h.filter((x) => x === c).length; if (have + locos >= r.len && have > 0) out.push([c, Math.max(0, r.len - have)]); }
  if (locos >= r.len) out.push([LOCO, r.len]);
  return out;
}
function claimable(s: S, p: number, ri: number) {
  const r = ROUTES[ri];
  if (s.claimed[ri] >= 0 || s.trains[p] < r.len) return false;
  if (r.twin >= 0 && (s.claimed[r.twin] === p || (s.np <= 3 && s.claimed[r.twin] >= 0))) return false;
  return payments(s, p, ri).length > 0;
}

function endTurn(s: S) {
  // when someone is down to two trains, everyone (that player included) gets one last turn
  if (s.final < 0 && s.trains[s.turn] <= 2) s.final = s.np;
  else if (s.final > 0) s.final--;
  if (s.final === 0) { finish(s); return; }
  s.turn = (s.turn + 1) % s.np;
  s.drew = 0;
  s.phase = 'turn';
}
function finish(s: S) {
  for (let p = 0; p < s.np; p++) for (const t of s.pending[p]) { const tk = s.tickets[t]; s.scores[p] += connected(s, p, tk.a, tk.b) ? tk.pts : -tk.pts; }
  const lp = [...Array(s.np).keys()].map((p) => longestPath(s, p)), best = Math.max(...lp);
  lp.forEach((x, p) => { if (x === best && best > 0) s.scores[p] += 10; });
  s.msg = `Longest route: ${best}`;
  s.phase = 'over';
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Build railway routes across India and connect the cities on your destination tickets.

## A turn — do one of these
- **Draw two train cards**, from the five face-up cards or the deck. A face-up locomotive (wild) counts as both draws.
- **Claim a route** between two neighbouring cities by playing cards of its colour equal to its length (any one colour for grey routes; locomotives count as any colour). Place your trains on it.
- **Draw destination tickets:** take three and keep at least one.

## Scoring
Routes score 1, 2, 4, 7, 10 or 15 points for lengths 1–6. At the end, each completed ticket adds its points and each unfinished one subtracts them. The longest continuous railway earns 10 points.

The game ends when someone has two or fewer trains left: everyone, including that player, then takes one last turn. In two- or three-player games only one track of a double route can be used.`,
  workerBot: true,
  engine: {
    hidden: true,
    setup: (o) => {
      const np = o.players;
      const s: S = { np, deck: [], discard: [], face: [], hands: [], tickets: TICKETS, tdeck: [], mine: Array.from({ length: np }, () => []), pending: Array.from({ length: np }, () => []), claimed: ROUTES.map(() => -1), trains: Array(np).fill(np === 2 ? 40 : 45), scores: Array(np).fill(0), turn: 0, phase: 'keep', drew: 0, final: -1, keepMin: 2, seed: o.seed, msg: '', last: -1, offer: [] };
      const r = rng(s);
      const cards: number[] = [];
      for (let c = 0; c < 8; c++) for (let k = 0; k < 12; k++) cards.push(c);
      for (let k = 0; k < 14; k++) cards.push(LOCO);
      s.deck = r.shuffle(cards);
      s.hands = Array.from({ length: np }, () => s.deck.splice(-4).sort((a, b) => a - b));
      refillFace(s, r);
      s.tdeck = r.shuffle(TICKETS.map((_, i) => i));
      s.offer = Array.from({ length: np }, () => s.tdeck.splice(-3));
      return s;
    },
    toAct: (s) => (s.phase === 'over' ? [] : s.phase === 'keep' && s.keepMin === 2 ? [...Array(s.np).keys()].filter((p) => s.offer[p].length) : [s.turn]),
    legal: (s, seat) => {
      const offer = s.offer;
      if (s.phase === 'keep') {
        const o = offer[seat];
        if (!o.length) return [];
        const out: Action[] = [];
        for (let m = 1; m < 1 << o.length; m++) {
          const keep = o.filter((_, i) => m & (1 << i));
          if (keep.length >= Math.min(s.keepMin, o.length)) out.push({ k: 'keep', keep, path: [...keep.map((t) => 'tk' + t), '@keep'], set: true, label: 'Keep tickets' });
        }
        return out;
      }
      if (seat !== s.turn || s.phase === 'over') return [];
      const out: Action[] = [];
      s.face.forEach((c, i) => { if (s.phase === 'draw2' && c === LOCO) return; out.push({ k: 'face', i, path: ['fu' + i] }); });
      if (s.deck.length || s.discard.length) out.push({ k: 'deck', path: ['deck'] });
      if (s.phase === 'turn') {
        ROUTES.forEach((_, ri) => {
          if (!claimable(s, seat, ri)) return;
          const pays = payments(s, seat, ri);
          pays.forEach(([c, l]) => out.push({ k: 'claim', ri, c, l, path: pays.length > 1 ? ['rt' + ri, '@pay' + c + '_' + l] : ['rt' + ri], label: c === LOCO ? `${l} locomotives` : `${TRAIN_NAME[c]}${l ? ` + ${l} loco` : ''}`, btn: { ['@pay' + c + '_' + l]: c === LOCO ? `${l} locomotives` : `${TRAIN_NAME[c]}${l ? ` + ${l} loco` : ''}` } }));
        });
        if (s.tdeck.length) out.push({ k: 'tickets', path: ['@tickets'], label: 'Draw tickets' });
      }
      if (!out.length) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, offer: s0.offer.map((o) => o.slice()), deck: s0.deck.slice(), discard: s0.discard.slice(), face: s0.face.slice(), hands: s0.hands.map((h) => h.slice()), mine: s0.mine.map((m) => m.slice()), pending: s0.pending.map((m) => m.slice()), claimed: s0.claimed.slice(), trains: s0.trains.slice(), scores: s0.scores.slice(), tdeck: s0.tdeck.slice() };
      const r = rng(s);
      if (a.k === 'keep') {
        const offer = s.offer;
        s.pending[seat].push(...a.keep);
        s.tdeck.unshift(...offer[seat].filter((t) => !a.keep.includes(t)));
        offer[seat] = [];
        if (s.keepMin === 2) { if (offer.every((o) => !o.length)) { s.phase = 'turn'; s.keepMin = 1; } }
        else endTurn(s);
        return s;
      }
      if (a.k === 'face' || a.k === 'deck') {
        const card = a.k === 'face' ? s.face.splice(a.i, 1)[0] : drawCard(s, r);
        if (card !== undefined) { s.hands[seat].push(card); s.hands[seat].sort((x, y) => x - y); }
        refillFace(s, r);
        const wildFirst = a.k === 'face' && card === LOCO && s.phase === 'turn';
        if (wildFirst || s.phase === 'draw2' || (!s.deck.length && !s.discard.length && !s.face.length)) endTurn(s);
        else s.phase = 'draw2';
        return s;
      }
      if (a.k === 'claim') {
        const rt = ROUTES[a.ri];
        let need = rt.len - a.l;
        const h = s.hands[seat];
        for (let k = h.length - 1; k >= 0 && need > 0; k--) if (h[k] === a.c && a.c !== LOCO) { s.discard.push(h.splice(k, 1)[0]); need--; }
        let locos = a.c === LOCO ? rt.len : a.l;
        for (let k = h.length - 1; k >= 0 && locos > 0; k--) if (h[k] === LOCO) { s.discard.push(h.splice(k, 1)[0]); locos--; }
        s.claimed[a.ri] = seat; s.mine[seat].push(a.ri); s.trains[seat] -= rt.len; s.scores[seat] += POINTS[rt.len]; s.last = a.ri;
        s.msg = `${CITIES[rt.a][0]}–${CITIES[rt.b][0]} claimed`;
        endTurn(s);
        return s;
      }
      if (a.k === 'pass') { endTurn(s); return s; }
      // tickets
      s.offer[seat] = s.tdeck.splice(-3);
      s.phase = 'keep';
      return s;
    },
    view: (s, seat) => ({ ...s, deck: [], tdeck: [], hands: s.hands.map((h, i) => (i === seat ? h : h.map(() => -1))), pending: s.pending.map((t, i) => (i === seat || s.phase === 'over' ? t : t.map(() => -1))), offer: s.offer.map((o, i) => (i === seat ? o : [])) }),
    result: (s) => { if (s.phase !== 'over') return null; const best = Math.max(...s.scores); return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores, text: s.msg }; },
    status: (s, seat) => (s.phase === 'over' ? '' : s.phase === 'keep' ? (s.offer[seat]?.length ? `Keep at least ${Math.min(s.keepMin, s.offer[seat].length)} ticket${s.keepMin > 1 ? 's' : ''}` : 'Waiting for the other players') : seat !== s.turn ? s.msg : s.phase === 'draw2' ? 'Draw one more card' : 'Draw cards, claim a route or take tickets'),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      if (s.phase === 'keep') {
        const offer = s.offer[seat];
        const val = (t: number) => { const tk = s.tickets[t]; const sp = shortest(tk.a, tk.b, (ri) => (s.claimed[ri] === seat ? 0 : s.claimed[ri] >= 0 ? Infinity : ROUTES[ri].len)); return sp.d === Infinity ? -99 : tk.pts / Math.max(1, sp.d) - (sp.d > s.trains[seat] ? 5 : 0); };
        const sorted = offer.slice().sort((x, y) => val(y) - val(x));
        const keep = sorted.slice(0, Math.max(Math.min(s.keepMin, offer.length), sorted.filter((t) => val(t) > 0.9).length)).sort((x, y) => offer.indexOf(x) - offer.indexOf(y));
        return L.find((a) => JSON.stringify(a.keep) === JSON.stringify(keep)) || L[0];
      }
      // which routes do my open tickets still need?
      const cost = (ri: number) => (s.claimed[ri] === seat ? 0 : s.claimed[ri] >= 0 ? Infinity : ROUTES[ri].len + (ROUTES[ri].twin >= 0 && s.claimed[ROUTES[ri].twin] === seat ? 99 : 0));
      const need = new Map<number, number>();
      for (const t of s.pending[seat]) { const tk = s.tickets[t]; if (connected(s, seat, tk.a, tk.b)) continue; const sp = shortest(tk.a, tk.b, cost); if (sp.d < Infinity) for (const ri of sp.path) if (s.claimed[ri] < 0) need.set(ri, (need.get(ri) || 0) + 1); }
      if (s.phase === 'turn') {
        const claims = L.filter((a) => a.k === 'claim');
        const useful = claims.filter((a) => need.has(a.ri)).sort((x, y) => ROUTES[y.ri].len - ROUTES[x.ri].len);
        if (useful.length) return useful[0];
        if (!need.size) {
          if (s.trains[seat] > 18 && s.tdeck.length && level > 1 && R.chance(0.6)) return L.find((a) => a.k === 'tickets')!;
          const big = claims.sort((x, y) => ROUTES[y.ri].len - ROUTES[x.ri].len)[0];
          if (big && (ROUTES[big.ri].len >= 3 || s.final >= 0 || s.trains[seat] < 10)) return big;
        }
        if (level === 1 && claims.length && R.chance(0.3)) return R.pick(claims);
      }
      // draw: a face-up card in a colour I need, a locomotive, or the deck
      const wanted = new Set<number>();
      for (const ri of need.keys()) wanted.add(ROUTES[ri].color === 8 ? -1 : ROUTES[ri].color);
      const faces = L.filter((a) => a.k === 'face');
      const pick = faces.find((a) => wanted.has(s.face[a.i])) || (s.phase === 'turn' ? faces.find((a) => s.face[a.i] === LOCO) : undefined);
      return pick || L.find((a) => a.k === 'deck') || faces[0] || L[0];
    },
  },
  sound: (a) => (a.k === 'claim' ? 'chime' : a.k === 'keep' ? 'click' : 'card'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), W = ctx.portrait ? 900 : 1300, H = ctx.portrait ? 1400 : 900;
    const mapW = ctx.portrait ? 880 : 860, mapH = ctx.portrait ? 960 : 880;
    const X = (lon: number) => 20 + ((lon - 69.5) / 25.5) * (mapW - 40), Y = (lat: number) => 20 + ((35 - lat) / 27.5) * (mapH - 40);
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: mapW, h: mapH, r: 14, fill: '#e9dfc7' }];
    ROUTES.forEach((rt, ri) => {
      const [, ax, ay] = CITIES[rt.a], [, bx, by] = CITIES[rt.b];
      let x1 = X(ax), y1 = Y(ay), x2 = X(bx), y2 = Y(by);
      const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
      const off = rt.twin >= 0 ? (ri < rt.twin ? -7 : 7) : 0;
      x1 += -uy * off; y1 += ux * off; x2 += -uy * off; y2 += ux * off;
      const gap = 16, segLen = (d - gap * 2) / rt.len, ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const owner = v.claimed[ri];
      for (let k = 0; k < rt.len; k++) {
        const cx = x1 + ux * (gap + segLen * (k + 0.5)), cy = y1 + uy * (gap + segLen * (k + 0.5));
        items.push({ k: 'rect', id: k === 0 ? 'rt' + ri : undefined, tgt: 'rt' + ri, top: true, x: cx - segLen / 2 + 1.5, y: cy - 5.5, w: segLen - 3, h: 11, r: 2, rot: ang, fill: owner >= 0 ? PCOL[owner] : TRAIN_COL[rt.color], stroke: ri === v.last ? '#fff' : '#3b2f1d', sw: ri === v.last ? 2.5 : 1.2, hl: 'soft' } as Item);
      }
    });
    CITIES.forEach(([name, lon, lat]) => {
      items.push({ k: 'circle', x: X(lon), y: Y(lat), r: 8, fill: '#b3261e', stroke: '#fff', sw: 2.5, z: 4 });
      items.push({ k: 'text', x: X(lon), y: Y(lat) - 12, t: name, size: 13, fill: '#3b2412', stroke: '#e9dfc7', weight: 800, z: 5 });
    });
    // side panel: face-up cards, deck, hand, tickets
    const px = ctx.portrait ? 20 : mapW + 24, py = ctx.portrait ? mapH + 20 : 10;
    const card = (x: number, y: number, c: number, id?: string) => {
      items.push({ k: 'rect', id, x, y, w: 70, h: 46, r: 8, fill: c === LOCO ? '#5a2a82' : TRAIN_COL[c], stroke: '#0008', sw: 2, hl: 'soft' });
      items.push({ k: 'text', x: x + 35, y: y + 30, t: c === LOCO ? 'LOCO' : TRAIN_NAME[c], size: 12, fill: c === 1 ? '#24292f' : '#fff', weight: 800, tgt: id });
    };
    items.push({ k: 'text', x: px, y: py + 16, t: 'Face-up cards', size: 14, fill: C.muted, anchor: 'start' });
    v.face.forEach((c, i) => card(px + i * 76, py + 26, c, 'fu' + i));
    items.push({ k: 'rect', id: 'deck', x: px + 5 * 76, y: py + 26, w: 70, h: 46, r: 8, fill: '#21262d', stroke: C.line, hl: 'soft' });
    items.push({ k: 'text', x: px + 5 * 76 + 35, y: py + 54, t: 'Deck', size: 13, fill: C.fg, tgt: 'deck' });
    const counts = Array(9).fill(0); v.hands[me].forEach((c) => c >= 0 && counts[c]++);
    items.push({ k: 'text', x: px, y: py + 104, t: `Your cards · ${v.trains[me]} trains left`, size: 14, fill: C.muted, anchor: 'start' });
    counts.forEach((n, c) => { if (!n) return; const k = counts.slice(0, c).filter(Boolean).length; card(px + (k % 5) * 76, py + 114 + Math.floor(k / 5) * 54, c); items.push({ k: 'text', x: px + (k % 5) * 76 + 62, y: py + 124 + Math.floor(k / 5) * 54, t: '×' + n, size: 13, fill: '#fff', weight: 800 }); });
    const offer = v.offer[me] || [];
    const tlist = offer.length ? offer : v.pending[me];
    items.push({ k: 'text', x: px, y: py + 244, t: offer.length ? 'Choose tickets to keep' : 'Your tickets', size: 14, fill: offer.length ? C.gold : C.muted, anchor: 'start' });
    tlist.forEach((t, k) => {
      if (t < 0) return;
      const tk = v.tickets[t], done = !offer.length && connected(v, me, tk.a, tk.b);
      items.push({ k: 'rect', id: offer.length ? 'tk' + t : undefined, x: px, y: py + 254 + k * 34, w: 330, h: 30, r: 6, fill: done ? '#23863655' : '#161b22', stroke: C.line, hl: 'soft' });
      items.push({ k: 'text', x: px + 10, y: py + 274 + k * 34, t: `${CITIES[tk.a][0]} – ${CITIES[tk.b][0]}  ${tk.pts}${done ? ' ✓' : ''}`, size: 13, fill: C.fg, anchor: 'start', tgt: offer.length ? 'tk' + t : undefined });
    });
    const sy = ctx.portrait ? py + 260 : 680;
    v.scores.forEach((sc, p) => items.push({ k: 'text', x: ctx.portrait ? px + 400 : px, y: sy + p * 26, t: `${ctx.names[p]} · ${sc} pts · ${v.trains[p]} trains · ${v.hands[p].length} cards`, size: 14, fill: p === v.turn && v.phase !== 'over' ? PCOL[p] : C.fg, anchor: 'start', weight: 700 }));
    return { w: W, h: H, items };
  },
};
export default game;
