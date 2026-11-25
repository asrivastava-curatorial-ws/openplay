/** Senapati — the numbers: buildings, defences, walls, traps and troops, level by level, and how many of
 *  each the palace allows. Time is in seconds, production per second. */

export type Res = 'gold' | 'grain';
export type BKind =
  | 'palace' | 'mine' | 'farm' | 'treasury' | 'granary' | 'hut' | 'camp' | 'barracks' | 'akhara' | 'pavilion'
  | 'cannon' | 'archer' | 'mortar' | 'skybow' | 'fire' | 'wall' | 'bomb' | 'spikes' | 'tree' | 'rock';
export type BCat = 'core' | 'resource' | 'army' | 'defence' | 'wall' | 'trap' | 'obstacle';
export type TKind = 'lathait' | 'archer' | 'chor' | 'hathi' | 'sapper' | 'carpet';

export interface BDef {
  name: string; size: number; cat: BCat; res: Res; blurb: string;
  hp: number[]; cost: number[]; time: number[]; pal: number[];
  /** how many the palace allows, by palace level 1..6 */
  count: number[];
  rate?: number[]; hold?: number[]; cap?: number[]; house?: number[];
  /** defences and traps */
  dmg?: number[]; every?: number; range?: number; minRange?: number; splash?: number; air?: boolean; ground?: boolean; trigger?: number;
}

const L6 = [1, 1, 2, 3, 4, 5], D6 = [1, 2, 3, 4, 5, 6], T6 = [10, 30, 60, 120, 240, 420];
const scale = (base: number, k = [1, 2.5, 6, 15, 35, 80]) => k.map((m) => Math.round((base * m) / 10) * 10);

export const B: Record<BKind, BDef> = {
  palace: { name: 'Palace', size: 4, cat: 'core', res: 'gold', blurb: 'The heart of the village. Upgrading it lets you build more, and higher.', hp: [900, 2700, 3300, 4050, 4950, 6000], cost: [0, 1000, 4000, 15000, 50000, 120000], time: [0, 60, 150, 300, 480, 720], pal: [1, 1, 2, 3, 4, 5], count: [1, 1, 1, 1, 1, 1], cap: [1000, 2500, 5000, 10000, 20000, 40000] },
  mine: { name: 'Gold mine', size: 3, cat: 'resource', res: 'grain', blurb: 'Digs gold. Tap it to collect what it has dug.', hp: [450, 530, 600, 720, 840, 980], cost: scale(150), time: T6, pal: L6, count: [1, 2, 3, 4, 5, 6], rate: [1, 1.6, 2.4, 3.4, 4.6, 6], hold: [500, 1000, 1800, 3000, 4500, 6500] },
  farm: { name: 'Grain field', size: 3, cat: 'resource', res: 'gold', blurb: 'A well and a field of wheat. Tap it to bring in the harvest.', hp: [450, 530, 600, 720, 840, 980], cost: scale(150), time: T6, pal: L6, count: [1, 2, 3, 4, 5, 6], rate: [1, 1.6, 2.4, 3.4, 4.6, 6], hold: [500, 1000, 1800, 3000, 4500, 6500] },
  treasury: { name: 'Treasury', size: 3, cat: 'resource', res: 'grain', blurb: 'Keeps your gold. Raiders take a share of what is inside.', hp: [600, 900, 1200, 1500, 1950, 2550], cost: scale(300), time: T6, pal: L6, count: [1, 1, 2, 2, 2, 3], cap: [1500, 4000, 10000, 25000, 50000, 100000] },
  granary: { name: 'Granary', size: 3, cat: 'resource', res: 'gold', blurb: 'Keeps your grain. Raiders take a share of what is inside.', hp: [600, 900, 1200, 1500, 1950, 2550], cost: scale(300), time: T6, pal: L6, count: [1, 1, 2, 2, 2, 3], cap: [1500, 4000, 10000, 25000, 50000, 100000] },
  hut: { name: "Builder's hut", size: 2, cat: 'core', res: 'gold', blurb: 'Each builder works on one building at a time.', hp: [380], cost: [0], time: [0], pal: [1], count: [5, 5, 5, 5, 5, 5] },
  camp: { name: 'Army camp', size: 4, cat: 'army', res: 'grain', blurb: 'Where your trained troops wait. More room, a bigger army.', hp: [380, 450, 530, 600, 680, 750], cost: [250, 2500, 10000, 25000, 50000, 100000], time: [10, 60, 120, 240, 360, 480], pal: [1, 2, 3, 4, 5, 6], count: [1, 1, 2, 2, 3, 3], house: [20, 30, 40, 50, 60, 70] },
  barracks: { name: 'Barracks', size: 3, cat: 'army', res: 'grain', blurb: 'Trains troops. Each level opens a new kind of soldier.', hp: [450, 530, 600, 680, 750, 830], cost: [200, 1000, 2500, 6000, 15000, 30000], time: [10, 30, 60, 120, 240, 360], pal: [1, 1, 2, 3, 4, 5], count: [1, 1, 2, 2, 3, 3] },
  akhara: { name: 'Akhara', size: 3, cat: 'army', res: 'grain', blurb: 'The training ground: makes each kind of troop stronger, one at a time.', hp: [750, 830, 900, 980], cost: [5000, 15000, 40000, 90000], time: [60, 180, 300, 480], pal: [3, 4, 5, 6], count: [0, 0, 1, 1, 1, 1] },
  pavilion: { name: "Senapati's pavilion", size: 3, cat: 'army', res: 'grain', blurb: 'Home of the Senapati, the general who rides with your army.', hp: [900], cost: [10000], time: [120], pal: [4], count: [0, 0, 0, 1, 1, 1] },
  cannon: { name: 'Cannon', size: 3, cat: 'defence', res: 'gold', blurb: 'Fires heavy shot at troops on the ground.', hp: [630, 710, 780, 860, 930, 1020], cost: [250, 1000, 4000, 16000, 50000, 100000], time: T6, pal: D6, count: [1, 2, 2, 2, 3, 3], dmg: [12, 18, 28, 40, 52, 66], every: 0.8, range: 9, ground: true },
  archer: { name: 'Archer tower', size: 3, cat: 'defence', res: 'gold', blurb: 'Archers shoot at troops on the ground and in the air.', hp: [570, 630, 690, 750, 810, 870], cost: [1000, 2000, 5000, 20000, 60000, 110000], time: T6, pal: [2, 2, 3, 4, 5, 6], count: [0, 1, 1, 2, 3, 3], dmg: [16, 24, 36, 48, 60, 72], every: 1, range: 10, ground: true, air: true },
  mortar: { name: 'Mortar', size: 3, cat: 'defence', res: 'gold', blurb: 'Lobs exploding shells over walls onto groups of troops. Cannot hit close by.', hp: [600, 680, 750, 830], cost: [8000, 32000, 90000, 140000], time: [60, 180, 300, 480], pal: [3, 4, 5, 6], count: [0, 0, 1, 1, 1, 2], dmg: [44, 56, 68, 80], every: 5, range: 11, minRange: 4, splash: 1.5, ground: true },
  skybow: { name: 'Sky bow', size: 3, cat: 'defence', res: 'gold', blurb: 'A great crossbow that shoots only at flying carpets.', hp: [1200, 1280, 1350], cost: [22500, 90000, 160000], time: [120, 300, 480], pal: [4, 5, 6], count: [0, 0, 0, 1, 1, 2], dmg: [160, 220, 280], every: 1, range: 10, air: true },
  fire: { name: 'Fire tower', size: 3, cat: 'defence', res: 'gold', blurb: 'Hurls fire that burns everything around where it lands.', hp: [930, 990, 1050], cost: [100000, 150000, 200000], time: [300, 420, 540], pal: [5, 5, 6], count: [0, 0, 0, 0, 1, 2], dmg: [24, 30, 38], every: 1.3, range: 7, splash: 1, ground: true, air: true },
  wall: { name: 'Wall', size: 1, cat: 'wall', res: 'gold', blurb: 'Keeps troops out until they break through.', hp: [300, 500, 700, 900, 1400, 2000], cost: [50, 1000, 5000, 10000, 20000, 40000], time: [0, 0, 0, 0, 0, 0], pal: [2, 2, 3, 4, 5, 6], count: [0, 25, 50, 75, 100, 125] },
  bomb: { name: 'Hidden bomb', size: 1, cat: 'trap', res: 'gold', blurb: 'Buried powder that blows up under troops on the ground.', hp: [1, 1, 1, 1], cost: [400, 1000, 10000, 50000], time: [0, 30, 120, 240], pal: [3, 3, 4, 5], count: [0, 0, 2, 2, 4, 4], dmg: [20, 24, 29, 35], splash: 3, trigger: 1.5, ground: true },
  spikes: { name: 'Spike pit', size: 1, cat: 'trap', res: 'gold', blurb: 'A covered pit of spikes for troops on the ground.', hp: [1, 1, 1], cost: [2000, 20000, 60000], time: [0, 120, 240], pal: [4, 5, 6], count: [0, 0, 0, 1, 2, 3], dmg: [80, 110, 140], splash: 1, trigger: 0.8, ground: true },
  tree: { name: 'Tree', size: 2, cat: 'obstacle', res: 'gold', blurb: 'Clear it to make room.', hp: [1], cost: [100], time: [5], pal: [1], count: [0, 0, 0, 0, 0, 0] },
  rock: { name: 'Boulder', size: 2, cat: 'obstacle', res: 'gold', blurb: 'Clear it to make room.', hp: [1], cost: [200], time: [8], pal: [1], count: [0, 0, 0, 0, 0, 0] },
};
/** the price of the second, third, fourth and fifth builder's huts */
export const HUT_COST = [0, 0, 1500, 6000, 20000];
export const MAX_PALACE = 6;
export const levels = (k: BKind) => B[k].hp.length;
export const isTarget = (k: BKind) => B[k].cat !== 'wall' && B[k].cat !== 'trap' && B[k].cat !== 'obstacle';

export interface TDef {
  name: string; blurb: string; house: number; time: number; barracks: number;
  cost: number[]; hp: number[]; dmg: number[]; every: number; range: number; speed: number;
  prefer: 'any' | 'resource' | 'defence' | 'wall'; air?: boolean; splash?: number; wallMul?: number; resMul?: number; suicide?: boolean;
  research: number[]; researchTime: number[];
}
const grow = (b: number, k = [1, 1.2, 1.44, 1.72, 2.05]) => k.map((m) => Math.round(b * m * 10) / 10);
export const T: Record<TKind, TDef> = {
  lathait: { name: 'Lathait', blurb: 'Tough fighters with iron-tipped staffs. They charge the nearest building.', house: 1, time: 4, barracks: 1, cost: [25, 40, 60, 90, 130], hp: grow(45), dmg: grow(8), every: 1, range: 0.6, speed: 2.0, prefer: 'any', research: [0, 5000, 20000, 60000, 120000], researchTime: [0, 60, 180, 300, 420] },
  archer: { name: 'Archer', blurb: 'Fragile, but they shoot over walls from a distance.', house: 1, time: 5, barracks: 2, cost: [50, 80, 120, 170, 240], hp: grow(22), dmg: grow(7), every: 1, range: 3.5, speed: 2.4, prefer: 'any', research: [0, 10000, 30000, 70000, 130000], researchTime: [0, 90, 200, 320, 440] },
  chor: { name: 'Chor', blurb: 'Quick thieves who go straight for mines, fields and stores — and steal double.', house: 1, time: 5, barracks: 3, cost: [40, 60, 90, 130, 180], hp: grow(25), dmg: grow(11), every: 1, range: 0.6, speed: 3.2, prefer: 'resource', resMul: 2, research: [0, 15000, 40000, 80000, 140000], researchTime: [0, 120, 240, 360, 480] },
  hathi: { name: 'War elephant', blurb: 'Slow and huge. Goes for the defences and soaks up their fire.', house: 5, time: 12, barracks: 4, cost: [250, 380, 540, 750, 1000], hp: grow(320), dmg: grow(24), every: 2, range: 1.1, speed: 1.15, prefer: 'defence', research: [0, 25000, 60000, 110000, 170000], researchTime: [0, 150, 300, 420, 540] },
  sapper: { name: 'Sapper', blurb: 'Carries a powder keg to the first wall in the way and blows it open.', house: 2, time: 8, barracks: 5, cost: [100, 150, 220, 320, 440], hp: grow(20), dmg: grow(12), every: 1, range: 0.5, speed: 2.5, prefer: 'wall', splash: 1.3, wallMul: 40, suicide: true, research: [0, 30000, 70000, 120000, 180000], researchTime: [0, 150, 300, 420, 540] },
  carpet: { name: 'Flying carpet', blurb: 'Drifts over walls and drops pots of powder on the defences.', house: 5, time: 16, barracks: 6, cost: [400, 560, 760, 1000, 1300], hp: grow(150), dmg: grow(26), every: 3, range: 0.6, speed: 1.3, prefer: 'defence', air: true, splash: 1.2, research: [0, 40000, 90000, 140000, 200000], researchTime: [0, 180, 360, 480, 600] },
};
export const TROOPS: TKind[] = ['lathait', 'archer', 'chor', 'hathi', 'sapper', 'carpet'];

/** the Senapati himself: rides into battle once, and beats the war drum to rally the troops round him */
export const HERO = {
  name: 'Senapati', hp: [700, 760, 820, 890, 960, 1040, 1120, 1210, 1300, 1400], dmg: [55, 59, 63, 68, 73, 78, 84, 90, 97, 105], every: 1, range: 0.8, speed: 2.1,
  cost: [0, 4000, 7000, 11000, 16000, 23000, 32000, 44000, 60000, 80000], time: [0, 60, 90, 120, 180, 240, 300, 360, 420, 480],
  /** the highest level by palace level */
  maxBy: [0, 0, 0, 4, 7, 10],
  drum: { secs: 6, radius: 4, boost: 0.5, heal: 25 },
  /** seconds to recover from full wounds */
  recover: 90,
};

/** the map: 40×40 tiles, the outer two rings are open ground where troops land */
export const MAP = 40, EDGE = 2;
export const BATTLE_SECS = 180, SCOUT_SECS = 30;
