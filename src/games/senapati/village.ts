/** Senapati — your village: what stands where, what it holds, what the builders are working on, the troops
 *  in training and in the camps. Everything runs on the clock, so mines keep digging and builders keep
 *  building while the game is closed. */
import { B, EDGE, HERO, HUT_COST, MAP, T, TROOPS, levels, type BKind, type Res, type TKind } from './data';
import type { VB } from './battle';

export interface Bld { id: number; kind: BKind; lvl: number; x: number; y: number; up?: { to: number; start: number; end: number }; since?: number; stock?: number }
export interface Train { kind: TKind; end: number; len: number }
export interface Village {
  v: 1; seed: number; nextId: number; gold: number; grain: number; bld: Bld[];
  army: Record<TKind, number>; queue: Train[]; tl: Record<TKind, number>; research: { kind: TKind; start: number; end: number } | null;
  hero: { lvl: number; hp: number; at: number; up?: { start: number; end: number } };
  /** stars won on each bandit camp, and how much of its loot is still there */
  camp: { stars: number[]; left: { gold: number; grain: number }[] };
  raids: number; wins: number; log: Defence[]; nextAttack: number; created: number; searches: number; tips?: boolean;
}
export interface Defence { at: number; who: string; stars: number; pct: number; gold: number; grain: number; seed: number; army: Partial<Record<TKind, number>>; layout: VB[]; seen: boolean }

const noTroops = (): Record<TKind, number> => ({ lathait: 0, archer: 0, chor: 0, hathi: 0, sapper: 0, carpet: 0 });
export const palaceLevel = (v: Village) => v.bld.find((b) => b.kind === 'palace')?.lvl || 1;
export const countOf = (v: Village, k: BKind) => v.bld.filter((b) => b.kind === k).length;
export const allowed = (v: Village, k: BKind) => B[k].count[palaceLevel(v) - 1] ?? 0;
export const builders = (v: Village) => v.bld.filter((b) => b.kind === 'hut' && b.lvl > 0).length;
export const busy = (v: Village) => v.bld.filter((b) => b.up && b.kind !== 'wall').length;
export function capOf(v: Village, r: Res) {
  let c = 0;
  for (const b of v.bld) {
    const lv = b.lvl; if (lv < 1) continue;
    if (b.kind === 'palace') c += B.palace.cap![lv - 1];
    if ((r === 'gold' && b.kind === 'treasury') || (r === 'grain' && b.kind === 'granary')) c += B[b.kind].cap![lv - 1];
  }
  return c;
}
export const housing = (v: Village) => v.bld.reduce((a, b) => a + (b.kind === 'camp' && b.lvl > 0 ? B.camp.house![b.lvl - 1] : 0), 0);
export const armySize = (v: Village) => TROOPS.reduce((a, k) => a + v.army[k] * T[k].house, 0);
export const queuedSize = (v: Village) => v.queue.reduce((a, q) => a + T[q.kind].house, 0);
export const barracksLevel = (v: Village) => Math.max(0, ...v.bld.filter((b) => b.kind === 'barracks').map((b) => b.lvl));
export const akharaLevel = (v: Village) => Math.max(0, ...v.bld.filter((b) => b.kind === 'akhara').map((b) => b.lvl));
export const hasPavilion = (v: Village) => v.bld.some((b) => b.kind === 'pavilion' && b.lvl > 0);
const speedUp = (v: Village) => Math.max(1, v.bld.filter((b) => b.kind === 'barracks' && b.lvl > 0).length);

/** what a mine or a field has dug or grown and not yet been collected */
export function stockOf(b: Bld, now: number) {
  const D = B[b.kind];
  if (!D.rate || b.lvl < 1) return 0;
  if (b.up) return b.stock ?? 0;
  const lv = b.lvl - 1;
  return Math.min(D.hold![lv], (b.stock ?? 0) + (D.rate[lv] * Math.max(0, now - (b.since ?? now))) / 1000);
}
export const resOf = (k: BKind): Res | null => (k === 'mine' || k === 'treasury' ? 'gold' : k === 'farm' || k === 'granary' ? 'grain' : null);

export function newVillage(seed: number, now = Date.now()): Village {
  const v: Village = {
    v: 1, seed, nextId: 1, gold: 750, grain: 750, bld: [], army: { ...noTroops(), lathait: 10 }, queue: [], tl: { lathait: 1, archer: 1, chor: 1, hathi: 1, sapper: 1, carpet: 1 }, research: null,
    hero: { lvl: 1, hp: HERO.hp[0], at: now }, camp: { stars: [], left: [] }, raids: 0, wins: 0, log: [], nextAttack: now + 25 * 60000, created: now, searches: 0,
  };
  const add = (kind: BKind, lvl: number, x: number, y: number) => { const b: Bld = { id: v.nextId++, kind, lvl, x, y }; if (B[kind].rate) { b.since = now; b.stock = 0; } v.bld.push(b); return b; };
  add('palace', 1, 18, 18); add('hut', 1, 13, 14); add('hut', 1, 25, 14);
  add('mine', 1, 13, 23); add('farm', 1, 24, 23); add('treasury', 1, 18, 13); add('granary', 1, 18, 24);
  add('camp', 1, 9, 17); add('barracks', 1, 27, 18); add('cannon', 1, 22, 13);
  // trees and boulders to clear
  let s = seed >>> 0 || 7;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 40 && v.bld.filter((b) => B[b.kind].cat === 'obstacle').length < 14; k++) {
    const kind: BKind = r() < 0.7 ? 'tree' : 'rock', x = EDGE + Math.floor(r() * (MAP - 2 * EDGE - 1)), y = EDGE + Math.floor(r() * (MAP - 2 * EDGE - 1));
    if (canPlace(v, kind, x, y)) add(kind, 1, x, y);
  }
  return v;
}

/** room for a building of this kind with its corner at x, y */
export function canPlace(v: Village, k: BKind, x: number, y: number, ignore = -1) {
  const s = B[k].size;
  if (x < EDGE || y < EDGE || x + s > MAP - EDGE || y + s > MAP - EDGE) return false;
  for (const b of v.bld) {
    if (b.id === ignore) continue;
    const t = B[b.kind].size;
    if (x < b.x + t && b.x < x + s && y < b.y + t && b.y < y + s) return false;
  }
  return true;
}
/** the nearest free spot to x, y (searching outwards) */
export function freeSpot(v: Village, k: BKind, x: number, y: number) {
  for (let r = 0; r < MAP; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    if (canPlace(v, k, x + dx, y + dy)) return { x: x + dx, y: y + dy };
  }
  return null;
}

export type Why = '' | 'gold' | 'grain' | 'builder' | 'palace' | 'max' | 'space' | 'busy' | 'room' | 'locked';
export const WHY: Record<Why, string> = { '': '', gold: 'Not enough gold', grain: 'Not enough grain', builder: 'All builders are busy', palace: 'Upgrade the palace first', max: 'Already at the top level', space: 'Not enough room in the camps', busy: 'Already busy', room: 'No room there', locked: 'Not open yet' };
const pay = (v: Village, r: Res, n: number): Why => { if (v[r] < n) return r; v[r] -= n; return ''; };

export function buildCost(v: Village, k: BKind) { return k === 'hut' ? HUT_COST[Math.min(HUT_COST.length - 1, countOf(v, 'hut'))] : B[k].cost[0]; }
export function canBuild(v: Village, k: BKind): Why {
  const D = B[k];
  if (countOf(v, k) >= allowed(v, k) || (k === 'hut' && countOf(v, 'hut') >= HUT_COST.length)) return palaceLevel(v) < 6 && D.count[5] > countOf(v, k) ? 'palace' : 'max';
  if (D.pal[0] > palaceLevel(v)) return 'palace';
  if (D.time[0] > 0 && busy(v) >= builders(v) && k !== 'hut') return 'builder';
  if (v[D.res] < buildCost(v, k)) return D.res;
  return '';
}
export function place(v: Village, k: BKind, x: number, y: number, now: number): Why {
  const why = canBuild(v, k);
  if (why) return why;
  if (!canPlace(v, k, x, y)) return 'room';
  pay(v, B[k].res, buildCost(v, k));
  const D = B[k], b: Bld = { id: v.nextId++, kind: k, lvl: 0, x, y };
  if (D.time[0] > 0 && k !== 'hut') b.up = { to: 1, start: now, end: now + D.time[0] * 1000 };
  else b.lvl = 1;
  if (D.rate) { b.since = now; b.stock = 0; }
  v.bld.push(b);
  return '';
}
export function moveTo(v: Village, id: number, x: number, y: number) {
  const b = v.bld.find((q) => q.id === id);
  if (!b || B[b.kind].cat === 'obstacle' || !canPlace(v, b.kind, x, y, id)) return false;
  b.x = x; b.y = y;
  return true;
}
export function upgradeCost(b: Bld) { return B[b.kind].cost[b.lvl] ?? 0; }
export function canUpgrade(v: Village, b: Bld): Why {
  const D = B[b.kind];
  if (b.up) return 'busy';
  if (D.cat === 'obstacle' || b.kind === 'hut' || b.lvl >= levels(b.kind)) return 'max';
  if (D.pal[b.lvl] > palaceLevel(v)) return 'palace';
  if (D.time[b.lvl] > 0 && busy(v) >= builders(v)) return 'builder';
  if (v[D.res] < upgradeCost(b)) return D.res;
  return '';
}
export function upgrade(v: Village, id: number, now: number): Why {
  const b = v.bld.find((q) => q.id === id);
  if (!b) return 'locked';
  const why = canUpgrade(v, b);
  if (why) return why;
  const D = B[b.kind], cost = upgradeCost(b), secs = D.time[b.lvl];
  pay(v, D.res, cost);
  if (D.rate) { b.stock = stockOf(b, now); b.since = now; }
  if (secs > 0) b.up = { to: b.lvl + 1, start: now, end: now + secs * 1000 };
  else b.lvl++;
  return '';
}
/** an obstacle is cleared by a builder */
export function clear(v: Village, id: number, now: number): Why {
  const b = v.bld.find((q) => q.id === id);
  if (!b || B[b.kind].cat !== 'obstacle' || b.up) return 'locked';
  if (busy(v) >= builders(v)) return 'builder';
  if (v.gold < B[b.kind].cost[0]) return 'gold';
  v.gold -= B[b.kind].cost[0];
  b.up = { to: -1, start: now, end: now + B[b.kind].time[0] * 1000 };
  return '';
}
export function collect(v: Village, id: number, now: number) {
  const b = v.bld.find((q) => q.id === id), r = b && resOf(b.kind);
  if (!b || !r || !B[b.kind].rate) return 0;
  const have = stockOf(b, now), room = Math.max(0, capOf(v, r) - v[r]), got = Math.floor(Math.min(have, room));
  v[r] += got; b.stock = have - got; b.since = now;
  return got;
}

// ------------------------------------------------------------------ army
export function canTrain(v: Village, k: TKind): Why {
  if (T[k].barracks > barracksLevel(v)) return 'locked';
  if (armySize(v) + queuedSize(v) + T[k].house > housing(v)) return 'space';
  if (v.grain < T[k].cost[v.tl[k] - 1]) return 'grain';
  return '';
}
export function train(v: Village, k: TKind, now: number): Why {
  const why = canTrain(v, k);
  if (why) return why;
  v.grain -= T[k].cost[v.tl[k] - 1];
  const len = (T[k].time * 1000) / speedUp(v), last = v.queue[v.queue.length - 1];
  v.queue.push({ kind: k, len, end: Math.max(now, last ? last.end : now) + len });
  return '';
}
export function untrain(v: Village, i: number, now: number) {
  const q = v.queue[i];
  if (!q) return;
  v.grain = Math.min(capOf(v, 'grain'), v.grain + T[q.kind].cost[v.tl[q.kind] - 1]);
  v.queue.splice(i, 1);
  // the rest of the queue moves up
  let t = now;
  for (const r of v.queue) { const start = Math.max(t, r.end - r.len <= now ? r.end - r.len : t); r.end = start + r.len; t = r.end; }
}
export function canResearch(v: Village, k: TKind): Why {
  if (akharaLevel(v) < 1) return 'locked';
  if (v.research) return 'busy';
  if (T[k].barracks > barracksLevel(v)) return 'locked';
  const lv = v.tl[k];
  if (lv >= 5) return 'max';
  if (lv >= akharaLevel(v) + 1) return 'palace';
  if (v.grain < T[k].research[lv]) return 'grain';
  return '';
}
export function research(v: Village, k: TKind, now: number): Why {
  const why = canResearch(v, k);
  if (why) return why;
  v.grain -= T[k].research[v.tl[k]];
  v.research = { kind: k, start: now, end: now + T[k].researchTime[v.tl[k]] * 1000 };
  return '';
}
/** the Senapati's wounds heal with time */
export function heroHp(v: Village, now: number) { const max = HERO.hp[v.hero.lvl - 1]; return Math.min(max, v.hero.hp + ((max / HERO.recover) * Math.max(0, now - v.hero.at)) / 1000); }
export function canHeroUp(v: Village): Why {
  if (!hasPavilion(v)) return 'locked';
  if (v.hero.up) return 'busy';
  if (v.hero.lvl >= HERO.hp.length) return 'max';
  if (v.hero.lvl >= HERO.maxBy[palaceLevel(v) - 1]) return 'palace';
  if (v.grain < HERO.cost[v.hero.lvl]) return 'grain';
  return '';
}
export function heroUp(v: Village, now: number): Why {
  const why = canHeroUp(v);
  if (why) return why;
  v.grain -= HERO.cost[v.hero.lvl];
  v.hero.up = { start: now, end: now + HERO.time[v.hero.lvl] * 1000 };
  return '';
}

/** bring everything up to the time now: finished buildings, troops out of training, research done */
export function tick(v: Village, now: number): string[] {
  const done: string[] = [];
  for (const b of [...v.bld]) {
    if (!b.up || b.up.end > now) continue;
    if (b.up.to === -1) { v.bld = v.bld.filter((q) => q !== b); done.push(`cleared:${b.kind}`); continue; }
    b.lvl = b.up.to; b.up = undefined;
    if (B[b.kind].rate) b.since = now;
    done.push(`built:${b.kind}:${b.lvl}`);
  }
  while (v.queue.length && v.queue[0].end <= now) {
    const q = v.queue[0];
    if (armySize(v) + T[q.kind].house > housing(v)) break;
    v.queue.shift(); v.army[q.kind]++;
    done.push('trained:' + q.kind);
  }
  if (v.research && v.research.end <= now) { v.tl[v.research.kind]++; done.push(`research:${v.research.kind}:${v.tl[v.research.kind]}`); v.research = null; }
  if (v.hero.up && v.hero.up.end <= now) { v.hero.lvl++; v.hero.hp = HERO.hp[v.hero.lvl - 1]; v.hero.at = now; v.hero.up = undefined; done.push('hero:' + v.hero.lvl); }
  // storages can't hold more than they hold
  v.gold = Math.min(v.gold, Math.max(capOf(v, 'gold'), 0)); v.grain = Math.min(v.grain, Math.max(capOf(v, 'grain'), 0));
  return done;
}

/** the village as raiders see it: finished buildings, with the loot they could carry off */
export function layoutOf(v: Village, now: number): VB[] {
  const gCap = capOf(v, 'gold') || 1, rCap = capOf(v, 'grain') || 1;
  return v.bld.filter((b) => b.lvl > 0).map((b) => {
    const D = B[b.kind], lv = b.lvl - 1, out: VB = { id: b.id, kind: b.kind, lvl: b.lvl, x: b.x, y: b.y };
    // a fifth of what is stored, half of what lies uncollected
    if (b.kind === 'palace') out.loot = { gold: (v.gold * 0.2 * D.cap![lv]) / gCap, grain: (v.grain * 0.2 * D.cap![lv]) / rCap };
    else if (b.kind === 'treasury') out.loot = { gold: (v.gold * 0.2 * D.cap![lv]) / gCap, grain: 0 };
    else if (b.kind === 'granary') out.loot = { gold: 0, grain: (v.grain * 0.2 * D.cap![lv]) / rCap };
    else if (b.kind === 'mine') out.loot = { gold: stockOf(b, now) * 0.5, grain: 0 };
    else if (b.kind === 'farm') out.loot = { gold: 0, grain: stockOf(b, now) * 0.5 };
    return out;
  });
}
/** after a raid: the loot comes home (as far as the stores have room), the troops that went are gone */
export function applyRaid(v: Village, r: { gold: number; grain: number; used: Record<TKind, number>; heroHp: number; stars: number }, heroWent: boolean, now: number) {
  v.gold = Math.min(capOf(v, 'gold'), v.gold + r.gold); v.grain = Math.min(capOf(v, 'grain'), v.grain + r.grain);
  for (const k of TROOPS) v.army[k] = Math.max(0, v.army[k] - r.used[k]);
  if (heroWent) { v.hero.hp = r.heroHp; v.hero.at = now; }
  v.raids++; if (r.stars > 0) v.wins++;
}
/** after the bandits raided us: what they carried off, store by store */
export function applyDefence(v: Village, taken: { id: number; gold: number; grain: number }[], now: number) {
  for (const t of taken) {
    const b = v.bld.find((q) => q.id === t.id);
    if (!b) continue;
    if (B[b.kind].rate) { b.stock = Math.max(0, stockOf(b, now) - t.gold - t.grain); b.since = now; }
    else { v.gold = Math.max(0, v.gold - t.gold); v.grain = Math.max(0, v.grain - t.grain); }
  }
}
export function toJSON(v: Village) { return JSON.parse(JSON.stringify(v)) as Village; }
