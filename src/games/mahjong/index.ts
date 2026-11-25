import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { ensureTileDefs, tileSvg, mjName } from '../../kits/mjtiles';
import { counts, shanten, faan, faanPoints, acceptance, isHonor, type Exposed } from '../../kits/hkmahjong';

/** tile ids 0..143: kind = id < 136 ? id >> 2 : 34 + (id - 136) */
const kindOf = (t: number) => (t < 136 ? t >> 2 : 34 + (t - 136));
interface Meld { kind: 'chow' | 'pung' | 'kong'; k: number; tiles: number[]; concealed?: boolean }
type Claim = { kind: 'win' | 'pung' | 'kong' | 'chow' | 'pass'; k?: number };
interface S {
  wall: number[]; hands: number[][]; melds: Meld[][]; flowers: number[][]; river: number[][];
  turn: number; dealer: number; played: number; maxHands: number; rotations: number; minFaan: number;
  phase: 'draw' | 'discard' | 'claim' | 'between' | 'over'; drawn: number; last: { t: number; from: number } | null;
  claims: (Claim | null)[]; options: Claim[][]; scores: number[]; afterKong: boolean; msg: string; win: { p: number; lines: string[]; total: number } | null; seed: number;
}

const sortHand = (h: number[]) => h.sort((a, b) => kindOf(a) - kindOf(b) || a - b);
const seatWind = (s: S, p: number) => (p - s.dealer + 4) % 4;
const roundWind = (s: S) => Math.floor(s.rotations / 4) % 4;
const exposedOf = (s: S, p: number): Exposed[] => s.melds[p].map((m) => ({ kind: m.kind, k: m.k, concealed: m.concealed }));
const handCounts = (s: S, p: number, extra = -1) => counts([...s.hands[p], ...(extra >= 0 ? [extra] : [])].map(kindOf));

function winFaan(s: S, p: number, extra: number, self: boolean) {
  const c = handCounts(s, p, extra);
  if (shanten(c, s.melds[p].length) !== -1) return null;
  return faan(c, exposedOf(s, p), { selfDrawn: self, seatWind: seatWind(s, p), roundWind: roundWind(s), flowers: s.flowers[p], seat: seatWind(s, p), lastTile: s.wall.length === 0, afterKong: self && s.afterKong, robbedKong: false });
}

function drawTile(s: S, p: number, fromBack = false) {
  for (;;) {
    if (!s.wall.length) return false;
    const t = fromBack ? s.wall.shift()! : s.wall.pop()!;
    if (t >= 136) { s.flowers[p].push(kindOf(t)); fromBack = true; continue; }
    s.hands[p].push(t); s.drawn = t;
    return true;
  }
}

function deal(s: S) {
  const r = rng(s);
  s.wall = r.shuffle(Array.from({ length: 144 }, (_, i) => i));
  s.hands = [[], [], [], []]; s.melds = [[], [], [], []]; s.flowers = [[], [], [], []]; s.river = [[], [], [], []];
  for (let k = 0; k < 13; k++) for (let p = 0; p < 4; p++) s.hands[p].push(s.wall.pop()!);
  for (let p = 0; p < 4; p++) {
    for (let guard = 0; guard < 20; guard++) {
      const f = s.hands[p].findIndex((t) => t >= 136);
      if (f < 0) break;
      s.flowers[p].push(kindOf(s.hands[p][f])); s.hands[p].splice(f, 1);
      let t = s.wall.shift()!;
      while (t >= 136) { s.flowers[p].push(kindOf(t)); t = s.wall.shift()!; }
      s.hands[p].push(t);
    }
    sortHand(s.hands[p]);
  }
  s.turn = s.dealer; s.phase = 'draw'; s.drawn = -1; s.last = null; s.claims = [null, null, null, null]; s.options = [[], [], [], []]; s.afterKong = false; s.win = null; s.msg = '';
}

function selfActions(s: S, p: number): Action[] {
  const out: Action[] = [];
  const h = s.hands[p];
  const f = s.drawn >= 0 ? winFaan(s, p, -1, true) : null;
  if (f && f.total >= s.minFaan) out.push({ k: 'zimo', path: ['@win'], label: `Mahjong! (${f.total} faan)` });
  const c = counts(h.map(kindOf));
  for (let k = 0; k < 34; k++) {
    if (c[k] === 4 && s.wall.length) out.push({ k: 'ankong', kind: k, path: ['@kong' + k], label: `Kong ${mjName(k)}` });
    if (c[k] >= 1 && s.wall.length && s.melds[p].some((m) => m.kind === 'pung' && m.k === k)) out.push({ k: 'addkong', kind: k, path: ['@kong' + k], label: `Kong ${mjName(k)}` });
  }
  const seen = new Set<number>();
  for (const t of h) { const k = kindOf(t); if (seen.has(k) && t !== s.drawn) continue; seen.add(k); out.push({ k: 'discard', t, path: ['t' + t] }); }
  return out;
}

function claimOptions(s: S, p: number, t: number): Claim[] {
  const k = kindOf(t), c = handCounts(s, p), out: Claim[] = [];
  const w = winFaan(s, p, t, false);
  if (w && w.total >= s.minFaan) out.push({ kind: 'win' });
  if (c[k] >= 2) out.push({ kind: 'pung' });
  if (c[k] >= 3 && s.wall.length) out.push({ kind: 'kong' });
  if (p === (s.last!.from + 1) % 4 && k < 27) {
    const n = k % 9;
    for (const start of [k - 2, k - 1, k]) {
      if (start < k - n || start % 9 > 6) continue;
      if ([start, start + 1, start + 2].every((x) => x === k || c[x] > 0)) out.push({ kind: 'chow', k: start });
    }
  }
  if (out.length) out.push({ kind: 'pass' });
  return out;
}

function settleWin(s: S, p: number, total: number, lines: string[], from: number) {
  const pts = faanPoints(total);
  if (from < 0) { for (let q = 0; q < 4; q++) if (q !== p) { s.scores[q] -= pts; s.scores[p] += pts; } }
  else { s.scores[from] -= pts * 2; s.scores[p] += pts * 2; }
  s.win = { p, lines, total };
  s.msg = from < 0 ? 'Self-drawn win!' : 'Mahjong!';
  endHand(s, p);
}
function endHand(s: S, winner: number) {
  s.played++;
  if (winner !== s.dealer) { s.dealer = (s.dealer + 1) % 4; s.rotations++; }
  s.phase = s.played >= s.maxHands ? 'over' : 'between';
}

function resolveClaims(s: S) {
  const from = s.last!.from, t = s.last!.t, decided = s.claims.slice();
  const order = [1, 2, 3].map((d) => (from + d) % 4);
  const winner = order.find((p) => decided[p]?.kind === 'win');
  if (winner !== undefined) {
    const f = winFaan(s, winner, t, false)!;
    s.hands[winner].push(t); s.river[from].pop();
    settleWin(s, winner, f.total, f.lines.map((l) => `${l.name} ${l.faan}`), from);
    return;
  }
  const pk = order.find((p) => decided[p]?.kind === 'pung' || decided[p]?.kind === 'kong');
  const ch = order.find((p) => decided[p]?.kind === 'chow');
  const who = pk ?? ch;
  s.claims = [null, null, null, null]; s.options = [[], [], [], []];
  if (who === undefined) { s.turn = (from + 1) % 4; s.phase = 'draw'; return; }
  const cl = decided[who]!;
  const k = kindOf(t);
  s.river[from].pop();
  const take = (kinds: number[]) => kinds.map((x) => { const i = s.hands[who].findIndex((y) => kindOf(y) === x); return s.hands[who].splice(i, 1)[0]; });
  if (cl.kind === 'chow') { const need = [cl.k!, cl.k! + 1, cl.k! + 2]; need.splice(need.indexOf(k), 1); s.melds[who].push({ kind: 'chow', k: cl.k!, tiles: [...take(need), t].sort((a, b) => kindOf(a) - kindOf(b)) }); }
  else if (cl.kind === 'pung') s.melds[who].push({ kind: 'pung', k, tiles: [...take([k, k]), t] });
  else s.melds[who].push({ kind: 'kong', k, tiles: [...take([k, k, k]), t] });
  s.turn = who; s.drawn = -1; s.afterKong = false;
  if (cl.kind === 'kong') { if (!drawTile(s, who, true)) { s.msg = 'Wall exhausted'; endHand(s, -1); return; } s.afterKong = true; }
  s.phase = 'discard';
  s.msg = `${['', 'Chow', 'Pung', 'Kong'][cl.kind === 'chow' ? 1 : cl.kind === 'pung' ? 2 : 3]}!`;
}

function bestDiscard(s: S, p: number, level: Level): number {
  const h = s.hands[p], seen = counts(s.river.flat().map(kindOf).concat(s.melds.flat().flatMap((m) => m.tiles.map(kindOf))));
  const c = counts(h.map(kindOf)), m = s.melds[p].length;
  const opts: { t: number; v: number }[] = [];
  const done = new Set<number>();
  for (const t of h) {
    const k = kindOf(t);
    if (done.has(k)) continue;
    done.add(k);
    c[k]--;
    const sh = shanten(c, m), acc = level === 1 ? 0 : acceptance(c, m, seen);
    c[k]++;
    let v = -sh * 100 + acc * 2;
    if (isHonor(k) && c[k] === 1) v += 3; // lone honours go first
    if (seen[k] >= 2) v += 2; // safer
    opts.push({ t, v });
  }
  opts.sort((a, b) => b.v - a.v);
  return level === 1 ? R.pick(opts.slice(0, 3)).t : opts[0].t;
}

function botClaim(s: S, p: number, level: Level): Claim {
  const opts = s.options[p];
  if (opts.some((o) => o.kind === 'win')) return { kind: 'win' };
  const t = s.last!.t, k = kindOf(t), m = s.melds[p].length;
  const now = shanten(handCounts(s, p), m);
  const after = (rm: number[]) => {
    const c = handCounts(s, p);
    rm.forEach((x) => c[x]--);
    let best = 9;
    for (let x = 0; x < 34; x++) if (c[x] > 0) { c[x]--; best = Math.min(best, shanten(c, m + 1)); c[x]++; }
    return best;
  };
  for (const o of opts) {
    if (o.kind === 'pung' || o.kind === 'kong') {
      const sh = after(o.kind === 'pung' ? [k, k] : [k, k, k]);
      const valuable = k >= 31 || k === 27 + seatWind(s, p) || k === 27 + roundWind(s);
      if (sh < now || (valuable && sh <= now)) return o;
    }
  }
  if (level > 1) for (const o of opts) if (o.kind === 'chow') { const need = [o.k!, o.k! + 1, o.k! + 2]; need.splice(need.indexOf(k), 1); if (after(need) < now && (level === 3 || now >= 2)) return o; }
  return { kind: 'pass' };
}

const claimAction = (c: Claim): Action => ({ k: 'claim', claim: c, path: [c.kind === 'chow' ? '@chow' + c.k : '@' + c.kind], label: c.kind === 'win' ? 'Mahjong!' : c.kind === 'chow' ? `Chow ${c.k! % 9 + 1}-${c.k! % 9 + 3}` : c.kind[0].toUpperCase() + c.kind.slice(1) });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Hong Kong mahjong
Four players race to complete a hand of **four sets and a pair** (14 tiles). A set is a **chow** (three in a row of one suit), a **pung** (three alike) or a **kong** (four alike).

## A turn
Draw a tile, then discard one. Flowers and seasons are put aside at once and replaced.
- Any player may take a discard to make a **pung** or **kong**, or to win. Only the next player may take it for a **chow**. A win beats a pung, which beats a chow.
- With four alike in your hand you may declare a concealed kong; you may add a drawn tile to one of your exposed pungs. A kong always draws a replacement tile.

## Winning and faan
Call **Mahjong!** when your hand is complete and worth at least the minimum faan. Examples: self-drawn 1, concealed hand 1, all chows 1, no flowers 1, own flower/season 1 each, dragon pung 1, seat or prevailing wind pung 1, all pungs 3, mixed one suit 3, small three dragons 5, pure one suit 7, great three dragons 8, all honours 10, thirteen orphans and great four winds 13 (limit).

Points double with each faan (up to the limit). A discard win is paid double by the discarder; a self-drawn win is paid by everyone. The dealer keeps the deal after winning.`,
  options: [
    { key: 'hands', label: 'Hands', type: 'select', default: 4, choices: [{ value: 4, label: '4 (quick)' }, { value: 8, label: '8' }, { value: 16, label: '16 (full game)' }] },
    { key: 'min', label: 'Minimum faan', type: 'select', default: 1, choices: [{ value: 0, label: '0 (chicken hands)' }, { value: 1, label: '1' }, { value: 3, label: '3 (traditional)' }] },
  ],
  workerBot: true,
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { wall: [], hands: [], melds: [], flowers: [], river: [], turn: 0, dealer: 0, played: 0, maxHands: o.options.hands || 4, rotations: 0, minFaan: o.options.min ?? 1, phase: 'draw', drawn: -1, last: null, claims: [], options: [], scores: [0, 0, 0, 0], afterKong: false, msg: '', win: null, seed: o.seed }; deal(s); return s; },
    toAct: (s) => (s.phase === 'discard' ? [s.turn] : s.phase === 'claim' ? [0, 1, 2, 3].filter((p) => s.options[p].length && !s.claims[p]) : []),
    legal: (s, seat) => {
      if (s.phase === 'discard') return seat === s.turn ? selfActions(s, seat) : [];
      if (s.phase === 'claim') return s.options[seat].length && !s.claims[seat] ? s.options[seat].map(claimAction) : [];
      return [];
    },
    apply: (s0, a, seat) => {
      const s: S = structuredClone(s0);
      if (a.k === 'claim') {
        s.claims[seat] = a.claim;
        if ([0, 1, 2, 3].every((p) => !s.options[p].length || s.claims[p])) resolveClaims(s);
        return s;
      }
      if (a.k === 'zimo') { const f = winFaan(s, seat, -1, true)!; settleWin(s, seat, f.total, f.lines.map((l) => `${l.name} ${l.faan}`), -1); return s; }
      if (a.k === 'ankong' || a.k === 'addkong') {
        const k = a.kind;
        if (a.k === 'ankong') { const tiles = s.hands[seat].filter((t) => kindOf(t) === k); s.hands[seat] = s.hands[seat].filter((t) => kindOf(t) !== k); s.melds[seat].push({ kind: 'kong', k, tiles, concealed: true }); }
        else { const i = s.hands[seat].findIndex((t) => kindOf(t) === k); const t = s.hands[seat].splice(i, 1)[0]; const m = s.melds[seat].find((x) => x.kind === 'pung' && x.k === k)!; m.kind = 'kong'; m.tiles.push(t); }
        if (!drawTile(s, seat, true)) { s.msg = 'Wall exhausted'; endHand(s, -1); return s; }
        s.afterKong = true; sortHand(s.hands[seat]);
        return s;
      }
      // discard
      s.hands[seat].splice(s.hands[seat].indexOf(a.t), 1); sortHand(s.hands[seat]);
      s.river[seat].push(a.t); s.last = { t: a.t, from: seat }; s.drawn = -1; s.afterKong = false; s.msg = '';
      s.options = [0, 1, 2, 3].map((p) => (p === seat ? [] : claimOptions(s, p, a.t)));
      s.claims = [null, null, null, null];
      if (s.options.some((o) => o.length)) s.phase = 'claim';
      else { s.turn = (seat + 1) % 4; s.phase = 'draw'; }
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'between') { s.msg = ''; deal(s); return s; }
      if (!drawTile(s, s.turn)) { s.msg = 'Draw — the wall is exhausted'; endHand(s, s.dealer); return s; }
      s.phase = 'discard';
      return s;
    },
    pause: (s) => (s.phase === 'between' ? 6000 : 450),
    timeout: (s) => (s.phase === 'claim' ? 8000 : null),
    expire: (s0) => { const s: S = structuredClone(s0); [0, 1, 2, 3].forEach((p) => { if (s.options[p].length && !s.claims[p]) s.claims[p] = { kind: 'pass' }; }); resolveClaims(s); return s; },
    view: (s, seat) => ({ ...s, wall: s.wall.map(() => -1), hands: s.hands.map((h, i) => (i === seat || s.phase === 'between' || s.phase === 'over' ? h : h.map(() => -1))), options: s.options.map((o, i) => (i === seat ? o : [])) }),
    result: (s) => { if (s.phase !== 'over') return null; const best = Math.max(...s.scores); return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores }; },
    status: (s, seat) => {
      if (s.phase === 'between') return s.win ? `${s.msg} ${s.win.total} faan` : s.msg;
      if (s.phase === 'claim') return s.options[seat]?.length && !s.claims[seat] ? `Claim the ${mjName(kindOf(s.last!.t))}?` : 'Waiting for claims';
      return seat === s.turn && s.phase === 'discard' ? (s.msg ? s.msg + ' — discard a tile' : 'Discard a tile') : s.msg;
    },
    bot: (s, seat, level: Level) => {
      if (s.phase === 'claim') return claimAction(botClaim(s, seat, level));
      const L = selfActions(s, seat);
      const win = L.find((a) => a.k === 'zimo');
      if (win) return win;
      const kong = L.find((a) => a.k === 'ankong' || a.k === 'addkong');
      if (kong && level > 1) { const c = handCounts(s, seat); c[kong.kind] -= kong.k === 'ankong' ? 4 : 1; if (shanten(c, s.melds[seat].length + (kong.k === 'ankong' ? 1 : 0)) <= shanten(handCounts(s, seat), s.melds[seat].length)) return kong; }
      const t = bestDiscard(s, seat, level);
      return L.find((a) => a.k === 'discard' && kindOf(a.t) === kindOf(t))!;
    },
  },
  sound: (a) => (a.k === 'claim' && a.claim.kind !== 'pass' ? 'chime' : a.k === 'zimo' ? 'win' : 'place'),
  seatLabels: () => ['East (dealer)', 'South', 'West', 'North'],
  scene: (v: S, ctx) => {
    ensureTileDefs();
    const me = Math.max(0, ctx.seat), W = 1280, H = ctx.portrait ? 1280 : 880;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: '#1d4d34' }];
    const tile = (t: number, x: number, y: number, sc: number, id?: string, dim = false) => items.push({ k: 'svg', id, x, y, w: 60 * sc, h: 80 * sc, html: `<g transform="scale(${sc})">${tileSvg(t < 0 ? null : `mj-${kindOf(t)}`, { depth: 4, dim })}</g>`, hl: id ? undefined : 'none' } as Item);
    const rel = (p: number) => (p - me + 4) % 4;
    // rivers in the middle
    for (let p = 0; p < 4; p++) {
      const r = rel(p), riv = v.river[p];
      riv.forEach((t, i) => {
        const col = i % 8, row = Math.floor(i / 8), sc = 0.5;
        const base = [{ x: 440, y: 540 }, { x: 900, y: 250 }, { x: 440, y: 160 }, { x: 260, y: 250 }][r];
        const x = r === 0 || r === 2 ? base.x + col * 31 : base.x + row * 33, y = r === 0 || r === 2 ? base.y + row * 42 : base.y + col * 42;
        tile(t, x, y, sc, undefined, false);
        if (v.last && v.last.t === t && i === riv.length - 1) items.push({ k: 'rect', x: x - 3, y: y - 3, w: 36, h: 46, r: 5, stroke: C.gold, sw: 3 });
      });
    }
    // other players: concealed tiles, melds and flowers
    for (let p = 0; p < 4; p++) {
      const r = rel(p);
      if (r === 0) continue;
      const pos = [null, { x: 1120, y: 120 }, { x: 330, y: 30 }, { x: 40, y: 120 }][r]!;
      const sc = 0.42;
      v.hands[p].forEach((t, i) => tile(t, r === 2 ? pos.x + i * 26 : pos.x, r === 2 ? pos.y : pos.y + i * 36, sc));
      let off = v.hands[p].length;
      v.melds[p].forEach((m) => { m.tiles.forEach((t) => { tile(m.concealed ? -1 : t, r === 2 ? pos.x + off * 26 + 10 : pos.x + 30, r === 2 ? pos.y : pos.y + (off - v.hands[p].length) * 36, sc); off++; }); off += 0.3; });
      const label = { x: r === 2 ? pos.x : pos.x + (r === 1 ? -20 : 0), y: r === 2 ? pos.y + 60 : pos.y - 20 };
      items.push({ k: 'text', x: label.x, y: label.y, t: `${ctx.names[p]} · ${'東南西北'[seatWind(v, p)]} · ${v.scores[p]}${v.flowers[p].length ? ' · ✿' + v.flowers[p].length : ''}`, size: 15, fill: v.turn === p && v.phase !== 'between' ? PCOL[p] : '#e6edf3', anchor: 'start', font: 'mono', weight: 700 });
    }
    // my hand
    const hand = v.hands[me], sc = 0.95, hy = H - 112;
    const plain = hand.filter((t) => t !== v.drawn), ordered = v.drawn >= 0 && hand.includes(v.drawn) ? [...plain, v.drawn] : hand;
    const hx = 40;
    ordered.forEach((t, i) => tile(t, hx + i * 60 + (t === v.drawn && v.turn === me ? 18 : 0), hy, sc, 't' + t));
    let mx = hx + ordered.length * 60 + 50;
    v.melds[me].forEach((m) => { m.tiles.forEach((t) => { tile(m.concealed ? -1 : t, mx, hy + 16, 0.7); mx += 44; }); mx += 12; });
    v.flowers[me].forEach((f, i) => tile(136 + f - 34, 40 + i * 32, hy - 64, 0.5));
    items.push({ k: 'text', x: W - 40, y: hy - 30, t: `${ctx.names[me]} · ${'東南西北'[seatWind(v, me)]} wind · ${v.scores[me]} pts`, size: 17, fill: v.turn === me ? PCOL[me] : C.fg, anchor: 'end', weight: 800, font: 'mono' });
    items.push({ k: 'text', x: W / 2, y: 470, t: `${'東南西北'[roundWind(v)]} round · hand ${v.played + 1}/${v.maxHands} · wall ${v.wall.length}`, size: 16, fill: '#cfe7d6', font: 'mono' });
    if (v.phase === 'between' && v.win) v.win.lines.forEach((l, i) => items.push({ k: 'text', x: W / 2, y: 330 + i * 24, t: l, size: 18, fill: C.gold, weight: 700, z: 20 }));
    return { w: W, h: H, items, banner: v.phase === 'between' ? (v.win ? `${ctx.names[v.win.p]}: ${v.msg} ${v.win.total} faan` : v.msg) : undefined };
  },
};
export default game;
