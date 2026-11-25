/** Senapati — villages for the computer: the palace in the middle with its stores and strongest defences
 *  round it, walled in (with a dividing wall or two when there are walls to spare), mines, fields, camps
 *  and the other defences outside. Also the bandit camps of the campaign, the armies the bandits bring
 *  when they raid you, and how they land them. */
import { B, EDGE, MAP, T, type BKind, type TKind } from './data';
import { canLand, deploy, deployHero, drum, type Battle, type VB } from './battle';

function rng(seed: number) { let s = (Math.imul(seed + 0x9e37, 2654435761) | 1) >>> 0; return () => { let t = (s = (s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const maxLevel = (k: BKind, p: number) => { let l = 0; B[k].pal.forEach((need, i) => { if (need <= p) l = i + 1; }); return l; };

export interface Gen { p: number; seed: number; fill?: number; loot: { gold: number; grain: number }; drop?: number }
export function genVillage(g: Gen): VB[] {
  const r = rng(g.seed), fill = g.fill ?? 1, p = g.p;
  const occ = new Uint8Array(MAP * MAP); // 1 building, 2 wall, 3 trap or decor
  const out: VB[] = [];
  let id = 1;
  const lvl = (k: BKind) => { const m = Math.max(1, maxLevel(k, p)); return Math.max(1, m - Math.floor(r() * ((g.drop ?? 1) + 1))); };
  const free = (x: number, y: number, s: number, gap: number) => {
    if (x - gap < EDGE || y - gap < EDGE || x + s + gap > MAP - EDGE || y + s + gap > MAP - EDGE) return false;
    for (let yy = y - gap; yy < y + s + gap; yy++) for (let xx = x - gap; xx < x + s + gap; xx++) if (occ[yy * MAP + xx]) return false;
    return true;
  };
  // one kind of wall all round, with the odd older stretch
  const wl = lvl('wall'), wallLvl = () => (r() < 0.06 ? Math.max(1, wl - 1) : wl);
  const put = (k: BKind, x: number, y: number, v = 1) => { const s = B[k].size; for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) occ[yy * MAP + xx] = v; const b: VB = { id: id++, kind: k, lvl: k === 'palace' ? p : lvl(k), x, y }; out.push(b); return b; };

  // what this village has
  const want: BKind[] = [];
  for (const k of ['mine', 'farm', 'treasury', 'granary', 'camp', 'barracks', 'akhara', 'pavilion', 'cannon', 'archer', 'mortar', 'skybow', 'fire'] as BKind[]) {
    const n = B[k].count[p - 1], keep = Math.max(n && ['mine', 'farm', 'treasury', 'granary', 'camp', 'barracks', 'cannon'].includes(k) ? 1 : 0, Math.round(n * fill));
    for (let i = 0; i < keep; i++) want.push(k);
  }
  const huts = 2 + Math.floor(r() * Math.min(3, p / 2 + 0.5));
  // the core: the palace with the stores and the strongest defences, packed round the middle
  const coreOrder: BKind[] = ['mortar', 'fire', 'skybow', 'treasury', 'granary', 'cannon', 'archer', 'cannon', 'archer', 'treasury', 'granary', 'fire', 'mortar', 'skybow', 'archer'];
  const pool = want.slice(), core: BKind[] = [];
  const walls = Math.round(B.wall.count[p - 1] * fill);
  const coreN = walls < 20 ? 0 : walls < 40 ? 1 : walls < 60 ? 3 : walls < 90 ? 5 : 7;
  for (const k of coreOrder) { if (core.length >= coreN) break; const i = pool.indexOf(k); if (i >= 0) { core.push(k); pool.splice(i, 1); } }
  const cx = 18 + Math.floor(r() * 3) - 1, cy = 18 + Math.floor(r() * 3) - 1;
  put('palace', cx, cy);
  const near = (k: BKind, ox: number, oy: number, gap: number, maxR = 14) => {
    const s = B[k].size;
    for (let rad = 0; rad < maxR; rad++) {
      const cand: [number, number][] = [];
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === rad) cand.push([ox + dx, oy + dy]);
      for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
      for (const [x, y] of cand) if (free(x, y, s, gap)) return [x, y] as const;
    }
    return null;
  };
  const placed: VB[] = [];
  for (const k of core) { const at = near(k, cx + 2 - Math.floor(B[k].size / 2), cy + 2 - Math.floor(B[k].size / 2), 1); if (at) placed.push(put(k, at[0], at[1])); else pool.push(k); }
  // the wall round the core
  let used = 0;
  if (walls >= 20) {
    let x0 = Math.min(...out.map((b) => b.x)), y0 = Math.min(...out.map((b) => b.y)), x1 = Math.max(...out.map((b) => b.x + B[b.kind].size)) - 1, y1 = Math.max(...out.map((b) => b.y + B[b.kind].size)) - 1;
    const margin = walls < 28 ? 0 : 1;
    x0 -= margin + 1; y0 -= margin + 1; x1 += margin + 1; y1 += margin + 1;
    const ring: [number, number][] = [];
    for (let x = x0; x <= x1; x++) ring.push([x, y0], [x, y1]);
    for (let y = y0 + 1; y < y1; y++) ring.push([x0, y], [x1, y]);
    // leave a gap or two if there aren't walls enough to go all the way round
    let gaps = Math.max(0, ring.length - walls);
    for (const [x, y] of ring) {
      if (gaps > 0 && ((x === x0 || x === x1) && y === Math.floor((y0 + y1) / 2))) { gaps--; continue; }
      if (used >= walls || occ[y * MAP + x]) continue;
      if (x < EDGE || y < EDGE || x >= MAP - EDGE || y >= MAP - EDGE) continue;
      occ[y * MAP + x] = 2; out.push({ id: id++, kind: 'wall', lvl: wallLvl(), x, y }); used++;
    }
    // walls to spare divide the inside into two, then four
    const spare = walls - used;
    const line = (vertical: boolean) => {
      const mid = vertical ? Math.floor((x0 + x1) / 2) : Math.floor((y0 + y1) / 2);
      for (const off of [0, 1, -1, 2, -2]) {
        const c = mid + off, cells: [number, number][] = [];
        let ok = true;
        for (let k = (vertical ? y0 : x0) + 1; k < (vertical ? y1 : x1); k++) { const [x, y] = vertical ? [c, k] : [k, c]; if (occ[y * MAP + x] === 1) { ok = false; break; } if (!occ[y * MAP + x]) cells.push([x, y]); }
        if (ok && cells.length && cells.length <= walls - used) { for (const [x, y] of cells) { occ[y * MAP + x] = 2; out.push({ id: id++, kind: 'wall', lvl: wallLvl(), x, y }); used++; } return true; }
      }
      return false;
    };
    if (spare >= y1 - y0) line(r() < 0.5);
    if (walls - used >= x1 - x0) line(true) || line(false);
  }
  // everything else round about: defences near the wall, the rest further out
  const order = pool.sort((a, b) => (B[b].cat === 'defence' ? 1 : 0) - (B[a].cat === 'defence' ? 1 : 0));
  for (const k of [...order, ...Array<BKind>(huts).fill('hut')]) {
    const s = B[k].size, isDef = B[k].cat === 'defence';
    let best: [number, number] | null = null, bs = -Infinity;
    for (let tries = 0; tries < 90; tries++) {
      const x = EDGE + Math.floor(r() * (MAP - 2 * EDGE - s + 1)), y = EDGE + Math.floor(r() * (MAP - 2 * EDGE - s + 1));
      if (!free(x, y, s, 1)) continue;
      const d = Math.hypot(x + s / 2 - (cx + 2), y + s / 2 - (cy + 2));
      const sc = isDef ? -Math.abs(d - 9) : k === 'camp' || k === 'hut' ? d * 0.6 + r() * 4 : -Math.abs(d - 11) + r() * 3;
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    if (!best) for (let tries = 0; tries < 400 && !best; tries++) { const x = EDGE + Math.floor(r() * (MAP - 2 * EDGE - s + 1)), y = EDGE + Math.floor(r() * (MAP - 2 * EDGE - s + 1)); if (free(x, y, s, 0)) best = [x, y]; }
    if (best) put(k, best[0], best[1]);
  }
  // spare walls make short fences in front of the outer defences
  let rest = walls - used;
  for (const d of out.filter((b) => B[b.kind].cat === 'defence' && !placed.includes(b))) {
    if (rest < 3) break;
    const s = B[d.kind].size, ddx = d.x + s / 2 - (cx + 2), ddy = d.y + s / 2 - (cy + 2), horiz = Math.abs(ddy) > Math.abs(ddx);
    const cells: [number, number][] = [];
    for (let k = -1; k <= s; k++) cells.push(horiz ? [d.x + k, ddy > 0 ? d.y + s + 1 : d.y - 2] : [ddx > 0 ? d.x + s + 1 : d.x - 2, d.y + k]);
    for (const [x, y] of cells) { if (rest <= 0) break; if (x < EDGE || y < EDGE || x >= MAP - EDGE || y >= MAP - EDGE || occ[y * MAP + x]) continue; occ[y * MAP + x] = 2; out.push({ id: id++, kind: 'wall', lvl: wallLvl(), x, y }); rest--; }
  }
  // hidden traps in the gaps near the palace and the defences
  for (const k of ['bomb', 'spikes'] as BKind[]) {
    const n = Math.round(B[k].count[p - 1] * fill);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 60; tries++) {
        const anchor = out[Math.floor(r() * out.length)], s = B[anchor.kind].size, x = anchor.x - 1 + Math.floor(r() * (s + 2)), y = anchor.y - 1 + Math.floor(r() * (s + 2));
        if (x < EDGE || y < EDGE || x >= MAP - EDGE || y >= MAP - EDGE || occ[y * MAP + x]) continue;
        occ[y * MAP + x] = 3; out.push({ id: id++, kind: k, lvl: lvl(k), x, y }); break;
      }
    }
  }
  // a few trees and boulders
  for (let i = 0, n = 4 + Math.floor(r() * 5); i < n; i++) {
    const k: BKind = r() < 0.7 ? 'tree' : 'rock';
    for (let tries = 0; tries < 30; tries++) { const x = EDGE + Math.floor(r() * (MAP - 2 * EDGE - 1)), y = EDGE + Math.floor(r() * (MAP - 2 * EDGE - 1)); if (free(x, y, 2, 1)) { put(k, x, y, 3); break; } }
  }
  shareLoot(out, g.loot);
  return out;
}
/** the loot: a fifth in the palace, most in the stores, the rest lying in the mines and fields */
export function shareLoot(out: VB[], loot: { gold: number; grain: number }) {
  for (const res of ['gold', 'grain'] as const) {
    const store = res === 'gold' ? 'treasury' : 'granary', coll = res === 'gold' ? 'mine' : 'farm';
    const ws = out.filter((b) => b.kind === store), wc = out.filter((b) => b.kind === coll), pal = out.find((b) => b.kind === 'palace');
    const parts: [VB[], number][] = [[pal ? [pal] : [], 0.2], [ws, 0.6], [wc, 0.2]];
    const tot = parts.reduce((a, [l, f]) => a + (l.length ? f : 0), 0) || 1;
    for (const [list, f] of parts) for (const b of list) { b.loot = b.loot ?? { gold: 0, grain: 0 }; b.loot[res] = Math.floor((loot[res] * f) / tot / list.length); }
  }
}

/** the bandit camps of the campaign, weakest first */
const CAMP_NAMES = ['Neem Chowki', 'Sukha Kuan', 'Lal Tibba', 'Patthar Ghat', 'Kala Bagh', 'Ret Mahal', 'Bhoot Bangla', 'Dhool Nagar', 'Sher Garhi', 'Kanta Pul',
  'Ullu Tila', 'Jangli Tola', 'Nag Bhavan', 'Kaala Paani', 'Sona Ghati', 'Garud Kot', 'Andhi Gufa', 'Toofan Pur', 'Lohagarh', 'Agni Kund',
  'Chhaya Durg', 'Vajra Garh', 'Kaal Bhairav', 'Rakt Pahar', 'Dakshin Dwar'];
export interface Camp { name: string; p: number; fill: number; seed: number; loot: { gold: number; grain: number }; drop: number }
export const CAMPS: Camp[] = CAMP_NAMES.map((name, i) => {
  const p = Math.min(6, 1 + Math.floor(i / 4.2)), stage = (i % 4.2) / 4.2;
  return { name, p, fill: 0.55 + stage * 0.45, seed: 1300 + i * 37, drop: i < 4 ? 2 : 1, loot: { gold: Math.round((300 + i * i * 260) / 50) * 50, grain: Math.round((300 + i * i * 260) / 50) * 50 } };
});
export const campLayout = (i: number) => genVillage({ p: CAMPS[i].p, seed: CAMPS[i].seed, fill: CAMPS[i].fill, loot: CAMPS[i].loot, drop: CAMPS[i].drop });

/** a village to raid, about as strong as yours */
export const RAID_LOOT = [600, 2500, 7000, 18000, 40000, 80000];
export function raidVillage(myPalace: number, seed: number) {
  const r = rng(seed * 7 + 3), p = Math.max(1, Math.min(6, myPalace + (r() < 0.25 ? -1 : r() < 0.85 ? 0 : 1)));
  const k = 0.5 + r() * 1.1, base = RAID_LOOT[p - 1];
  const loot = { gold: Math.round((base * k * (0.7 + r() * 0.6)) / 10) * 10, grain: Math.round((base * k * (0.7 + r() * 0.6)) / 10) * 10 };
  const names = ['Thakur', 'Rana', 'Chaudhary', 'Raja', 'Sardar', 'Nawab', 'Rani', 'Begum', 'Mukhiya', 'Zamindar'], places = ['pur', 'garh', 'nagar', 'abad', 'kot', 'ganj', 'wadi', 'khera'];
  const name = `${names[Math.floor(r() * names.length)]} of ${['Bhim', 'Chand', 'Devi', 'Hari', 'Jai', 'Kesar', 'Moti', 'Ram', 'Sona', 'Uday'][Math.floor(r() * 10)]}${places[Math.floor(r() * places.length)]}`;
  return { name, p, layout: genVillage({ p, seed: seed * 13 + 1, fill: 0.7 + r() * 0.3, loot, drop: 1 }), loot };
}
export const searchCost = (p: number) => [10, 50, 150, 400, 800, 1500][p - 1];

/** the army the bandits bring when they come for your village */
export function banditArmy(p: number, seed: number): Partial<Record<TKind, number>> {
  const r = rng(seed), k = 0.85 + r() * 0.3;
  const base: Partial<Record<TKind, number>>[] = [
    { lathait: 12 }, { lathait: 16, archer: 8 }, { lathait: 16, archer: 14, chor: 6, sapper: 2 }, { hathi: 2, sapper: 4, archer: 20, lathait: 14 },
    { hathi: 4, sapper: 6, archer: 24, lathait: 10, carpet: 2 }, { hathi: 6, sapper: 8, archer: 28, lathait: 10, carpet: 4 },
  ];
  const out: Partial<Record<TKind, number>> = {};
  for (const [t, n] of Object.entries(base[p - 1])) out[t as TKind] = Math.max(1, Math.round(n! * k));
  return out;
}
/** a bandit chief's plan of attack: pick a side, elephants first, sappers at the wall, the rest behind */
export function banditPlan(bt: Battle, seed: number): { t: number; kind: TKind | 'hero' | 'drum'; x: number; y: number }[] {
  const r = rng(seed + 5), side = Math.floor(r() * 4), plan: { t: number; kind: TKind | 'hero' | 'drum'; x: number; y: number }[] = [];
  // a landing spot along the side, as far in as the red zone allows
  const spot = (along: number) => {
    const a = Math.max(1, Math.min(MAP - 2, along));
    for (let d = 0.5; d < MAP / 2; d += 0.5) {
      const [x, y] = side === 0 ? [d, a] : side === 1 ? [MAP - d, a] : side === 2 ? [a, d] : [a, MAP - d];
      if (!canLand(bt, x, y)) { const back = d - 1; const [bx, by] = side === 0 ? [back, a] : side === 1 ? [MAP - back, a] : side === 2 ? [a, back] : [a, MAP - back]; return [Math.max(0.3, Math.min(MAP - 0.3, bx)), Math.max(0.3, Math.min(MAP - 0.3, by))]; }
    }
    return side === 0 ? [0.5, a] : side === 1 ? [MAP - 0.5, a] : side === 2 ? [a, 0.5] : [a, MAP - 0.5];
  };
  const mid = 14 + r() * 12;
  let t = 1;
  const army = { ...bt.army };
  const drop = (kind: TKind, n: number, spread: number, gap: number) => { for (let i = 0; i < n; i++) { const [x, y] = spot(mid + (i - (n - 1) / 2) * spread); plan.push({ t, kind, x, y }); t += gap; } };
  drop('hathi', army.hathi, 1.6, 0.25); if (army.hathi) t += 2.5;
  drop('carpet', army.carpet, 2, 0.3);
  drop('sapper', army.sapper, 0.6, 0.35); if (army.sapper) t += 1;
  if (bt.hero) { const [x, y] = spot(mid); plan.push({ t, kind: 'hero', x, y }); t += 0.5; }
  drop('archer', army.archer, 0.3, 0.1);
  drop('lathait', army.lathait, 0.3, 0.1);
  drop('chor', army.chor, 0.8, 0.1);
  if (bt.hero) plan.push({ t: t + 8, kind: 'drum', x: 0, y: 0 });
  return plan.sort((a, b) => a.t - b.t);
}
/** carry out the plan as the battle clock passes */
export function runPlan(bt: Battle, plan: ReturnType<typeof banditPlan>, done: { k: number }) {
  while (done.k < plan.length && plan[done.k].t <= bt.t) {
    const s = plan[done.k++];
    if (s.kind === 'hero') deployHero(bt, s.x, s.y);
    else if (s.kind === 'drum') drum(bt);
    else deploy(bt, s.kind, s.x, s.y);
  }
}
export const housingOf = (a: Partial<Record<TKind, number>>) => Object.entries(a).reduce((s, [k, n]) => s + T[k as TKind].house * (n ?? 0), 0);
