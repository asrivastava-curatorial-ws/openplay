/** Hong Kong mahjong hand logic: tile kinds 0..33 (3 suits × 9, 4 winds, 3 dragons), 34..41 flowers/seasons.
 *  Shanten (tiles away from ready), winning decompositions and a compact faan table. */

export const isHonor = (k: number) => k >= 27 && k < 34;
export const isTerminal = (k: number) => k < 27 && (k % 9 === 0 || k % 9 === 8);
export const suitOf = (k: number) => (k < 27 ? Math.floor(k / 9) : 3);
export const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export function counts(kinds: number[]): number[] {
  const c = Array(34).fill(0);
  for (const k of kinds) if (k < 34) c[k]++;
  return c;
}

const SUIT_MEMO = new Map<string, number[][]>();
/** every useful (sets, partial sets, has-pair) combination one suit can make */
function suitOptions(c: number[], honors: boolean): number[][] {
  const key = (honors ? 'h' : 'n') + c.join('');
  const hit = SUIT_MEMO.get(key);
  if (hit) return hit;
  const found = new Set<string>(), cc = c.slice();
  const rec = (i: number, m: number, t: number, p: number) => {
    while (i < cc.length && !cc[i]) i++;
    if (i >= cc.length) { found.add(m + ',' + t + ',' + p); return; }
    if (cc[i] >= 3) { cc[i] -= 3; rec(i, m + 1, t, p); cc[i] += 3; }
    if (!honors && i <= 6 && cc[i + 1] && cc[i + 2]) { cc[i]--; cc[i + 1]--; cc[i + 2]--; rec(i, m + 1, t, p); cc[i]++; cc[i + 1]++; cc[i + 2]++; }
    if (cc[i] >= 2) { cc[i] -= 2; if (!p) rec(i, m, t, 1); rec(i, m, t + 1, p); cc[i] += 2; }
    if (!honors && i <= 7 && cc[i + 1]) { cc[i]--; cc[i + 1]--; rec(i, m, t + 1, p); cc[i]++; cc[i + 1]++; }
    if (!honors && i <= 6 && cc[i + 2]) { cc[i]--; cc[i + 2]--; rec(i, m, t + 1, p); cc[i]++; cc[i + 2]++; }
    cc[i]--; rec(i + (cc[i] ? 0 : 1), m, t, p); cc[i]++;
  };
  rec(0, 0, 0, 0);
  // keep only combinations not dominated by another
  const all = [...found].map((x) => x.split(',').map(Number));
  const out = all.filter((a) => !all.some((b) => b !== a && b[0] >= a[0] && b[0] + b[1] >= a[0] + a[1] && b[2] >= a[2] && (b[0] > a[0] || b[0] + b[1] > a[0] + a[1] || b[2] > a[2])));
  SUIT_MEMO.set(key, out);
  return out;
}

/** standard-hand shanten for the concealed tiles `c` with `melds` sets already exposed (−1 = complete hand) */
export function shanten(c: number[], melds: number): number {
  let states = new Map<string, number[]>([[`${melds},0,0`, [melds, 0, 0]]]);
  for (let g = 0; g < 4; g++) {
    const opts = suitOptions(g < 3 ? c.slice(g * 9, g * 9 + 9) : c.slice(27, 34), g === 3);
    const next = new Map<string, number[]>();
    for (const [m, t, p] of states.values()) for (const [m2, t2, p2] of opts) {
      if (p && p2) continue;
      const nm = m + m2, nt = t + t2, np = p | p2, k = `${Math.min(nm, 4)},${Math.min(nt, 8)},${np}`;
      if (!next.has(k)) next.set(k, [Math.min(nm, 4), Math.min(nt, 8), np]);
    }
    states = next;
  }
  let best = 8;
  for (const [m, t, p] of states.values()) best = Math.min(best, 8 - 2 * m - Math.min(t, 4 - m) - p);
  if (melds === 0) {
    const have = ORPHANS.filter((k) => c[k] > 0).length, pair = ORPHANS.some((k) => c[k] >= 2) ? 1 : 0;
    best = Math.min(best, 13 - have - pair);
  }
  return best;
}

export interface Decomp { sets: { kind: 'chow' | 'pung'; k: number }[]; pair: number }
/** all ways the concealed tiles form (4 − exposed) sets + a pair */
export function decompositions(c: number[], need: number): Decomp[] {
  const out: Decomp[] = [];
  for (let p = 0; p < 34; p++) {
    if (c[p] < 2) continue;
    const cc = c.slice(); cc[p] -= 2;
    const sets: Decomp['sets'] = [];
    const rec = (i: number) => {
      while (i < 34 && !cc[i]) i++;
      if (i >= 34) { if (sets.length === need) out.push({ sets: sets.slice(), pair: p }); return; }
      if (sets.length >= need) return;
      if (cc[i] >= 3) { cc[i] -= 3; sets.push({ kind: 'pung', k: i }); rec(i); sets.pop(); cc[i] += 3; }
      if (i < 27 && i % 9 <= 6 && cc[i + 1] && cc[i + 2]) { cc[i]--; cc[i + 1]--; cc[i + 2]--; sets.push({ kind: 'chow', k: i }); rec(i); sets.pop(); cc[i]++; cc[i + 1]++; cc[i + 2]++; }
    };
    rec(0);
  }
  return out;
}
export const isOrphans = (c: number[]) => ORPHANS.every((k) => c[k] >= 1) && ORPHANS.some((k) => c[k] === 2) && c.reduce((a, b) => a + b, 0) === 14;

export interface Exposed { kind: 'chow' | 'pung' | 'kong'; k: number; concealed?: boolean }
export interface WinCtx { selfDrawn: boolean; seatWind: number; roundWind: number; flowers: number[]; seat: number; lastTile: boolean; afterKong: boolean; robbedKong: boolean }
export interface FaanLine { name: string; faan: number }

/** best faan for a complete hand: concealed counts `c` (14 − 3 × exposed tiles), exposed melds */
export function faan(c: number[], exposed: Exposed[], w: WinCtx): { total: number; lines: FaanLine[] } | null {
  const lines: FaanLine[] = [];
  const add = (name: string, f: number) => lines.push({ name, faan: f });
  const LIMIT = 13;
  const concealedHand = exposed.every((e) => e.concealed);
  const extras = () => {
    if (w.selfDrawn) add('Self-drawn', 1);
    if (concealedHand && !w.selfDrawn) add('Concealed hand', 1);
    if (w.lastTile) add('Last tile', 1);
    if (w.afterKong) add('Win after a kong', 1);
    if (w.robbedKong) add('Robbing a kong', 1);
    const own = w.flowers.filter((f) => (f - 34) % 4 === w.seat).length;
    if (!w.flowers.length) add('No flowers', 1);
    else if (own) add('Own flowers', own);
    if ([34, 35, 36, 37].every((f) => w.flowers.includes(f))) add('All flowers', 2);
    if ([38, 39, 40, 41].every((f) => w.flowers.includes(f))) add('All seasons', 2);
  };
  if (!exposed.length && isOrphans(c)) { add('Thirteen orphans', LIMIT); return { total: LIMIT, lines }; }
  const ds = decompositions(c, 4 - exposed.length);
  if (!ds.length) return null;
  let best: { total: number; lines: FaanLine[] } | null = null;
  for (const d of ds) {
    lines.length = 0;
    const sets = [...exposed.map((e) => ({ kind: e.kind === 'chow' ? 'chow' : 'pung', k: e.k })), ...d.sets];
    const kinds = [...sets.flatMap((s) => (s.kind === 'chow' ? [s.k, s.k + 1, s.k + 2] : [s.k])), d.pair];
    const suits = new Set(kinds.filter((k) => k < 27).map(suitOf)), honors = kinds.some(isHonor);
    const pungs = sets.filter((s) => s.kind === 'pung');
    const dragons = pungs.filter((s) => s.k >= 31).length, winds = pungs.filter((s) => s.k >= 27 && s.k < 31).length;
    if (kinds.every(isHonor)) add('All honours', 10);
    else if (suits.size === 1 && !honors) add('Pure one suit', 7);
    else if (suits.size === 1 && honors) add('Mixed one suit', 3);
    if (pungs.length === 4) add('All pungs', 3);
    else if (sets.every((s) => s.kind === 'chow') && !isHonor(d.pair) ? true : false) add('All chows', 1);
    if (dragons === 3) add('Great three dragons', 8);
    else if (dragons === 2 && d.pair >= 31) add('Small three dragons', 5);
    else for (const s of pungs) if (s.k >= 31) add(['Red', 'Green', 'White'][s.k - 31] + ' dragon', 1);
    if (winds === 4) add('Great four winds', LIMIT);
    else if (winds === 3 && d.pair >= 27 && d.pair < 31) add('Small four winds', 6);
    for (const s of pungs) { if (s.k === 27 + w.seatWind) add('Seat wind', 1); if (s.k === 27 + w.roundWind) add('Prevailing wind', 1); }
    extras();
    const total = Math.min(LIMIT, lines.reduce((a, l) => a + l.faan, 0));
    if (!best || total > best.total) best = { total, lines: lines.slice() };
  }
  return best;
}

/** points paid for a given faan */
export const faanPoints = (f: number) => [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 128, 128, 192][Math.min(13, Math.max(0, f))];

/** number of tile kinds that would improve the shanten (used to rank discards) */
export function acceptance(c: number[], melds: number, seen: number[]): number {
  const base = shanten(c, melds);
  let n = 0;
  for (let k = 0; k < 34; k++) {
    if (c[k] >= 4) continue;
    c[k]++;
    if (shanten(c, melds) < base) n += Math.max(0, 4 - c[k] + 1 - seen[k]);
    c[k]--;
  }
  return n;
}
