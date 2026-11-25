import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

// ---------------------------------------------------------------- tile set
type Edge = 'F' | 'R' | 'C';
interface Seg { t: 'C' | 'R' | 'M'; e: number[] }
interface TileType { edges: string; segs: Seg[]; shield?: boolean; n: number }
const T = (edges: string, segs: Seg[], n: number, shield = false): TileType => ({ edges, segs, n, shield });
const c = (...e: number[]): Seg => ({ t: 'C', e }), r = (...e: number[]): Seg => ({ t: 'R', e }), M: Seg = { t: 'M', e: [] };
/** edges are N E S W */
const TYPES: TileType[] = [
  T('FFRF', [M, r(2)], 2), T('FFFF', [M], 4), T('CCCC', [c(0, 1, 2, 3)], 1, true), T('CRFR', [c(0), r(1, 3)], 4),
  T('CFFF', [c(0)], 5), T('FCFC', [c(1, 3)], 2, true), T('CFCF', [c(0, 2)], 1), T('FCFC', [c(1), c(3)], 3),
  T('CCFF', [c(0), c(1)], 2), T('CRRF', [c(0), r(1, 2)], 3), T('CFRR', [c(0), r(2, 3)], 3), T('CRRR', [c(0), r(1), r(2), r(3)], 3),
  T('CFFC', [c(0, 3)], 2, true), T('CFFC', [c(0, 3)], 3), T('CRRC', [c(0, 3), r(1, 2)], 2, true), T('CRRC', [c(0, 3), r(1, 2)], 3),
  T('CCFC', [c(0, 1, 3)], 1, true), T('CCFC', [c(0, 1, 3)], 3), T('CCRC', [c(0, 1, 3), r(2)], 2, true), T('CCRC', [c(0, 1, 3), r(2)], 1),
  T('RFRF', [r(0, 2)], 8), T('FFRR', [r(2, 3)], 9), T('FRRR', [r(1), r(2), r(3)], 4), T('RRRR', [r(0), r(1), r(2), r(3)], 1),
];
const START_TYPE = 3;
const edgeOf = (t: number, rot: number, e: number) => TYPES[t].edges[(e - rot + 4) % 4] as Edge;
const segEdges = (t: number, rot: number, s: number) => TYPES[t].segs[s].e.map((e) => (e + rot) % 4);
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const K = (x: number, y: number) => `${x}_${y}`;
const P = (k: string) => k.split('_').map(Number) as [number, number];

// ---------------------------------------------------------------- state
interface Placed { t: number; rot: number }
interface Group { type: 'C' | 'R' | 'M'; tiles: string[]; open: number; shields: number; meeples: number[]; done: boolean; home: string }
interface S {
  np: number; deck: number[]; cur: number; rot: number; board: Record<string, Placed>; owner: Record<string, number>; groups: Record<number, Group>; nextG: number;
  meeplesLeft: number[]; turn: number; phase: 'place' | 'meeple' | 'over'; scores: number[]; last: string; seed: number; msg: string; placedAt: Record<string, number[]>;
  /** followers on the board: tile, segment, owner */
  meeples: { k: string; si: number; p: number }[];
}

function fits(s: S, k: string, t: number, rot: number) {
  if (s.board[k]) return false;
  const [x, y] = P(k);
  let touch = false;
  for (let e = 0; e < 4; e++) {
    const nk = K(x + DX[e], y + DY[e]), nb = s.board[nk];
    if (!nb) continue;
    touch = true;
    if (edgeOf(t, rot, e) !== edgeOf(nb.t, nb.rot, (e + 2) % 4)) return false;
  }
  return touch;
}
function spots(s: S, t: number, rot: number): string[] {
  const cand = new Set<string>();
  for (const k of Object.keys(s.board)) { const [x, y] = P(k); for (let e = 0; e < 4; e++) cand.add(K(x + DX[e], y + DY[e])); }
  return [...cand].filter((k) => fits(s, k, t, rot));
}
const anySpot = (s: S, t: number) => [0, 1, 2, 3].some((rot) => spots(s, t, rot).length > 0);

function cloneS(s: S): S {
  const groups: Record<number, Group> = {};
  for (const [g, v] of Object.entries(s.groups)) groups[+g] = { ...v, tiles: v.tiles.slice(), meeples: v.meeples.slice() };
  return { ...s, deck: s.deck.slice(), board: { ...s.board }, owner: { ...s.owner }, groups, meeplesLeft: s.meeplesLeft.slice(), scores: s.scores.slice(), placedAt: { ...s.placedAt }, meeples: s.meeples.slice() };
}
const find = (s: S, g: number): number => { let x = g; while ((s.groups[x] as any).merged !== undefined) x = (s.groups[x] as any).merged; return x; };

/** puts a tile on the board and joins its pieces to the neighbouring features */
function lay(s: S, k: string, t: number, rot: number) {
  s.board[k] = { t, rot };
  const [x, y] = P(k), ids: number[] = [];
  TYPES[t].segs.forEach((sg, si) => {
    const id = s.nextG++;
    s.groups[id] = { type: sg.t, tiles: [k], open: sg.t === 'M' ? 8 : sg.e.length, shields: sg.t === 'C' && TYPES[t].shield ? 1 : 0, meeples: [], done: false, home: k };
    s.owner[k + ':' + si] = id;
    ids.push(id);
  });
  s.placedAt[k] = ids;
  TYPES[t].segs.forEach((sg, si) => {
    if (sg.t === 'M') return;
    for (const e of segEdges(t, rot, si)) {
      const nk = K(x + DX[e], y + DY[e]), nb = s.board[nk];
      if (!nb) continue;
      const opp = (e + 2) % 4;
      const nsi = TYPES[nb.t].segs.findIndex((q, qi) => q.t !== 'M' && segEdges(nb.t, nb.rot, qi).includes(opp));
      if (nsi < 0) continue;
      const a = find(s, s.owner[k + ':' + si]), b = find(s, s.owner[nk + ':' + nsi]);
      if (a === b) { s.groups[a].open -= 2; continue; }
      const A = s.groups[a], B = s.groups[b];
      A.open += B.open - 2; A.shields += B.shields; A.meeples.push(...B.meeples);
      for (const tk of B.tiles) if (!A.tiles.includes(tk)) A.tiles.push(tk);
      (s.groups[b] as any).merged = a;
      B.meeples = [];
    }
  });
  // monasteries: count neighbours
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const nk = K(x + dx, y + dy), nb = s.board[nk];
    if (!nb) continue;
    TYPES[nb.t].segs.forEach((sg, si) => {
      if (sg.t !== 'M') return;
      const g = s.groups[find(s, s.owner[nk + ':' + si])];
      let n = 0;
      const [mx, my] = P(nk);
      for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) if ((ax || ay) && s.board[K(mx + ax, my + ay)]) n++;
      g.open = 8 - n;
      g.tiles = [nk, ...Array(n).fill(nk)];
    });
  }
}

function value(g: Group, final: boolean) {
  if (g.type === 'R') return new Set(g.tiles).size;
  if (g.type === 'C') return final ? new Set(g.tiles).size + g.shields : (new Set(g.tiles).size + g.shields) * 2;
  return 9 - g.open;
}
function settle(s: S, final: boolean) {
  for (const [gid, g] of Object.entries(s.groups)) {
    if ((g as any).merged !== undefined || g.done || !g.meeples.length) continue;
    if (!final && g.open > 0) continue;
    const cnt = s.scores.map((_, p) => g.meeples.filter((m) => m === p).length), best = Math.max(...cnt);
    const pts = value(g, final && g.open > 0);
    cnt.forEach((n, p) => { if (n === best && n > 0) s.scores[p] += pts; });
    g.meeples.forEach((m) => s.meeplesLeft[m]++);
    g.meeples = []; g.done = g.open <= 0;
    s.meeples = s.meeples.filter((m) => find(s, s.owner[m.k + ':' + m.si]) !== +gid);
  }
}

function drawNext(s: S) {
  while (s.deck.length) {
    const t = s.deck.pop()!;
    if (anySpot(s, t)) { s.cur = t; s.rot = 0; s.phase = 'place'; return; }
  }
  settle(s, true);
  s.phase = 'over';
}

// meeple spots on a placed tile
function freeSegs(s: S, k: string): number[] {
  const t = s.board[k].t;
  return TYPES[t].segs.map((_, si) => si).filter((si) => { const g = s.groups[find(s, s.owner[k + ':' + si])]; return !g.meeples.length && !g.done; });
}

function botChoice(s: S, level: Level) {
  let best: { k: string; rot: number; v: number } | null = null;
  for (let rot = 0; rot < 4; rot++) for (const k of spots(s, s.cur, rot)) {
    const t = cloneS(s); lay(t, k, s.cur, rot);
    let v = 0;
    // reward completing / extending features where I have meeples, punish helping others
    for (const id of t.placedAt[k]) {
      const g = t.groups[find(t, id)];
      const mine = g.meeples.filter((m) => m === s.turn).length, theirs = g.meeples.length - mine;
      const size = new Set(g.tiles).size;
      if (mine && mine >= theirs) v += (g.open === 0 ? value(g, false) * 1.5 : size * 0.8);
      if (theirs > mine) v -= g.open === 0 ? value(g, false) : size * 0.5;
      if (!g.meeples.length && s.meeplesLeft[s.turn] > 0) v += g.type === 'M' ? 3 : g.type === 'C' ? size * 0.9 : size * 0.4;
    }
    v += level === 1 ? R.f() * 10 : level === 2 ? R.f() * 1.5 : 0;
    if (!best || v > best.v) best = { k, rot, v };
  }
  return best!;
}

const act = {
  place: (k: string, rot: number): Action => ({ k: 'place', at: k, rot, path: ['g' + k] }),
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Build a kingdom of roads, cities and monasteries — and score them with your followers.

## A turn
1. **Place the drawn tile** next to the tiles already down so that every edge matches: city to city, road to road, field to field. Tap **Rotate** to turn it; the highlighted squares show where it fits.
2. **Place a follower (optional)** on a road, city or monastery of that tile — only if no follower already claims the road or city it joins.

## Scoring
- A **road** is complete when both ends stop (at a junction, town or monastery): 1 point per tile.
- A **city** is complete when it is closed by walls: 2 points per tile and per shield.
- A **monastery** is complete when surrounded by 8 tiles: 9 points.
- The player with the most followers on a completed feature scores it (ties all score); followers then return to their owners.
- At the end, unfinished roads and cities score 1 per tile (and shield), monasteries 1 plus 1 per neighbouring tile. Fields and farmers are not used.`,
  workerBot: true,
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { np: o.players, deck: [], cur: -1, rot: 0, board: {}, owner: {}, groups: {}, nextG: 1, meeplesLeft: Array(o.players).fill(7), turn: 0, phase: 'place', scores: Array(o.players).fill(0), last: '', seed: o.seed, msg: '', placedAt: {}, meeples: [] };
      const deck: number[] = [];
      TYPES.forEach((tt, i) => { for (let k = 0; k < tt.n - (i === START_TYPE ? 1 : 0); k++) deck.push(i); });
      s.deck = rng(s).shuffle(deck);
      lay(s, K(0, 0), START_TYPE, 0);
      drawNext(s);
      return s;
    },
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal: (s, seat) => {
      if (s.phase === 'over' || seat !== s.turn) return [];
      if (s.phase === 'place') {
        const out: Action[] = spots(s, s.cur, s.rot).map((k) => act.place(k, s.rot));
        out.push({ k: 'rot', to: (s.rot + 1) % 4, path: ['@rotate'], label: 'Rotate ↻' });
        for (let x = 0; x < 4; x++) out.push({ k: 'rot', to: x, path: ['rot' + x] });
        return out;
      }
      const out: Action[] = [{ k: 'skip', path: ['@skip'], label: 'No follower' }];
      if (s.meeplesLeft[seat] > 0) freeSegs(s, s.last).forEach((si) => out.push({ k: 'meeple', si, path: ['m' + si] }));
      return out;
    },
    apply: (s0, a, seat) => {
      const s = cloneS(s0);
      if (a.k === 'rot') { s.rot = a.to; return s; }
      if (a.k === 'place') { lay(s, a.at, s.cur, a.rot); s.last = a.at; s.phase = 'meeple'; return s; }
      if (a.k === 'meeple') { const g = s.groups[find(s, s.owner[s.last + ':' + a.si])]; g.meeples.push(seat); s.meeplesLeft[seat]--; s.meeples.push({ k: s.last, si: a.si, p: seat }); }
      settle(s, false);
      s.turn = (s.turn + 1) % s.np;
      drawNext(s);
      return s;
    },
    view: (s) => ({ ...s, deck: s.deck.map(() => -1) }),
    result: (s) => { if (s.phase !== 'over') return null; const best = Math.max(...s.scores); return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores }; },
    status: (s, seat) => (s.phase === 'over' || seat !== s.turn ? '' : s.phase === 'place' ? 'Place the tile (rotate to see more spots)' : 'Place a follower — or none'),
    bot: (s, seat, level: Level) => {
      if (s.phase === 'place') { const b = botChoice(s, level); return b.rot !== s.rot ? { k: 'rot', to: b.rot, path: ['rot' + b.rot] } : act.place(b.k, b.rot); }
      // follower: claim the most valuable free feature on the new tile
      if (s.meeplesLeft[seat] > (level === 3 ? 1 : 0)) {
        let best = -1, bv = 2.5;
        for (const si of freeSegs(s, s.last)) {
          const g = s.groups[find(s, s.owner[s.last + ':' + si])];
          const size = new Set(g.tiles).size, v = g.type === 'M' ? 4 + (8 - g.open) * 0.5 : g.type === 'C' ? size * 2 + g.shields * 2 - g.open * 0.4 : size - g.open * 0.2;
          if (v > bv) { bv = v; best = si; }
        }
        if (best >= 0) return { k: 'meeple', si: best, path: ['m' + best] };
      }
      return { k: 'skip', path: ['@skip'], label: 'No follower' };
    },
  },
  sound: (a) => (a.k === 'place' ? 'place' : a.k === 'meeple' ? 'pop' : 'click'),
  scene: (v: S, ctx) => {
    const keys = Object.keys(v.board), targets = ctx.legal.filter((a) => a.k === 'place').map((a) => a.at as string);
    const all = [...keys, ...targets];
    const xs = all.map((k) => P(k)[0]), ys = all.map((k) => P(k)[1]);
    const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
    const W = ctx.portrait ? 820 : 1240, H = ctx.portrait ? 1150 : 820, area = ctx.portrait ? { w: 800, h: 820 } : { w: 900, h: 800 };
    const T0 = Math.min(96, area.w / (x1 - x0 + 1), area.h / (y1 - y0 + 1));
    const ox = (area.w - (x1 - x0 + 1) * T0) / 2 + 10, oy = (area.h - (y1 - y0 + 1) * T0) / 2 + 10;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: area.w + 20, h: area.h + 20, r: 12, fill: '#1e2a1e' }];
    const at = (k: string) => { const [x, y] = P(k); return { x: ox + (x - x0) * T0, y: oy + (y - y0) * T0 }; };
    for (const k of targets) { const p = at(k); items.push({ k: 'rect', id: 'g' + k, x: p.x + 2, y: p.y + 2, w: T0 - 4, h: T0 - 4, r: 6, fill: 'rgba(255,255,255,0.06)', stroke: 'rgba(255,255,255,0.25)', dash: '5 4', hl: 'soft' }); }
    for (const k of keys) {
      const p = at(k), b = v.board[k];
      items.push({ k: 'svg', x: p.x, y: p.y, w: T0, h: T0, html: tileArt(b.t, b.rot, T0, k === v.last) });
    }
    drawMeeples(v, items, at, T0);
    // meeple choice on the new tile
    if (v.phase === 'meeple' && ctx.legal.some((a) => a.k === 'meeple')) {
      const p = at(v.last), b = v.board[v.last];
      ctx.legal.filter((a) => a.k === 'meeple').forEach((a) => { const q = segSpot(b.t, b.rot, a.si); items.push({ k: 'circle', id: 'm' + a.si, x: p.x + q[0] * T0, y: p.y + q[1] * T0, r: T0 * 0.13, fill: PCOL[v.turn] + 'aa', stroke: '#fff', sw: 2, hl: 'soft', z: 9 }); });
    }
    // current tile and scores
    const px = ctx.portrait ? 30 : area.w + 50, py = ctx.portrait ? area.h + 40 : 30;
    if (v.phase === 'place' && v.cur >= 0) {
      items.push({ k: 'text', x: px, y: py + 16, t: 'Tile to place', size: 16, fill: C.muted, anchor: 'start' });
      items.push({ k: 'svg', x: px, y: py + 30, w: 120, h: 120, html: tileArt(v.cur, v.rot, 120, false) });
    }
    items.push({ k: 'text', x: px, y: py + 180, t: `${v.deck.length} tiles left`, size: 15, fill: C.muted, anchor: 'start' });
    v.scores.forEach((sc, p) => {
      const y = py + 220 + p * 46;
      items.push({ k: 'rect', x: px, y: y - 22, w: 250, h: 36, r: 18, fill: v.turn === p && v.phase !== 'over' ? PCOL[p] : '#161b22', stroke: C.line });
      items.push({ k: 'text', x: px + 16, y: y + 3, t: `${ctx.names[p]} · ${sc} · ${'●'.repeat(v.meeplesLeft[p])}`, size: 15, fill: v.turn === p && v.phase !== 'over' ? '#0d1117' : C.fg, anchor: 'start', weight: 700, font: 'mono' });
    });
    return { w: W, h: H, items };
  },
};

// ---------------------------------------------------------------- drawing
function segSpot(t: number, rot: number, si: number): [number, number] {
  const sg = TYPES[t].segs[si];
  if (sg.t === 'M') return [0.5, 0.5];
  const es = segEdges(t, rot, si);
  const mid: [number, number][] = [[0.5, 0.12], [0.88, 0.5], [0.5, 0.88], [0.12, 0.5]];
  if (sg.t === 'R') { if (es.length === 1) { const m = mid[es[0]]; return [(m[0] + 0.5) / 2 + (m[0] - 0.5) * 0.1, (m[1] + 0.5) / 2 + (m[1] - 0.5) * 0.1]; } return es.length === 2 && (es[0] + 2) % 4 === es[1] ? [0.5 + (es[0] % 2 ? 0 : 0.12), 0.5 + (es[0] % 2 ? 0.12 : 0)] : [0.5, 0.5]; }
  if (es.length === 4) return [0.5, 0.5];
  const xs = es.map((e) => mid[e][0]), ys = es.map((e) => mid[e][1]);
  return [xs.reduce((a, b) => a + b, 0) / xs.length * 0.7 + 0.15, ys.reduce((a, b) => a + b, 0) / ys.length * 0.7 + 0.15];
}

const ART = new Map<string, string>();
function tileArt(t: number, rot: number, size: number, hi: boolean): string {
  const key = t + ':' + rot + ':' + size + ':' + hi;
  if (ART.has(key)) return ART.get(key)!;
  const tt = TYPES[t];
  let g = `<rect width="100" height="100" fill="#7fb24f"/>`;
  // cities
  tt.segs.forEach((sg) => {
    if (sg.t !== 'C') return;
    const e = sg.e;
    let d = '';
    if (e.length === 4) d = 'M0 0H100V100H0Z';
    else if (e.length === 3) { const miss = [0, 1, 2, 3].find((x) => !e.includes(x))!; d = rotPath('M0 0H100V100Q50 55 0 100Z', miss === 2 ? 0 : miss === 3 ? 1 : miss === 0 ? 2 : 3); }
    else if (e.length === 2 && (e[0] + 2) % 4 === e[1]) d = rotPath('M0 0H100Q60 50 100 100H0Q40 50 0 0Z', e[0] === 0 ? 0 : 1);
    else if (e.length === 2) { const a = e.includes(0) && e.includes(3) ? 0 : e.includes(0) && e.includes(1) ? 1 : e.includes(1) && e.includes(2) ? 2 : 3; d = rotPath('M0 0H100Q35 35 0 100Z', a); }
    else d = rotPath('M0 0H100Q50 38 0 0Z', e[0]);
    g += `<path d="${d}" fill="#c98a4b" stroke="#6b4421" stroke-width="3"/>`;
  });
  if (tt.shield) g += `<path d="M14 14h14v8q0 8 -7 11q-7 -3 -7 -11Z" fill="#1f6feb" stroke="#fff" stroke-width="1.5"/>`;
  // roads
  const mids = [[50, 0], [100, 50], [50, 100], [0, 50]];
  tt.segs.forEach((sg) => {
    if (sg.t !== 'R') return;
    if (sg.e.length === 2) { const [a, b] = sg.e.map((x) => mids[x]); g += `<path d="M${a[0]} ${a[1]}Q50 50 ${b[0]} ${b[1]}" stroke="#f3ead2" stroke-width="9" fill="none"/><path d="M${a[0]} ${a[1]}Q50 50 ${b[0]} ${b[1]}" stroke="#a8956a" stroke-width="1.5" stroke-dasharray="5 5" fill="none"/>`; }
    else { const a = mids[sg.e[0]]; g += `<path d="M${a[0]} ${a[1]}L50 50" stroke="#f3ead2" stroke-width="9"/>`; }
  });
  if (tt.segs.filter((sg) => sg.t === 'R').length >= 3) g += `<rect x="40" y="40" width="20" height="20" fill="#8c5a33" stroke="#4a2c12" stroke-width="2"/>`;
  if (tt.segs.some((sg) => sg.t === 'M')) g += `<rect x="36" y="38" width="28" height="24" fill="#efe6d2" stroke="#6b5a3a" stroke-width="2"/><path d="M32 40L50 24L68 40Z" fill="#b3261e" stroke="#6b1a12" stroke-width="2"/><rect x="47" y="48" width="6" height="14" fill="#6b5a3a"/>`;
  const out = `<g transform="scale(${size / 100}) rotate(${rot * 90} 50 50)">${g}<rect width="100" height="100" fill="none" stroke="${hi ? '#ffd33d' : '#2f4a22'}" stroke-width="${hi ? 5 : 1.5}"/></g>`;
  ART.set(key, out);
  return out;
}
function rotPath(d: string, quarter: number) { return quarter ? `${d}" transform="rotate(${quarter * 90} 50 50)` : d; }

function drawMeeples(v: S, items: Item[], at: (k: string) => { x: number; y: number }, T0: number) {
  for (const m of v.meeples) {
    const p = at(m.k), b = v.board[m.k], q = segSpot(b.t, b.rot, m.si), sc = T0 / 96;
    items.push({ k: 'path', x: p.x + q[0] * T0, y: p.y + q[1] * T0, s: sc, d: 'M-9 10L-9 2L-14 0L-11 -6L-4 -4L-5 -10A5 5 0 1 1 5 -10L4 -4L11 -6L14 0L9 2L9 10L3 10L0 4L-3 10Z', fill: PCOL[m.p], stroke: '#000', sw: 1.5, z: 8 });
  }
}
export default game;
