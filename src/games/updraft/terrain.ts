/** Updraft terrain — three Indian flying sites rebuilt as 16 km height fields with land cover.
 *  The drawn mesh and the physics share one triangle grid, so a landing touches the ground you see. */

export const WORLD = 16000, SEG = 384, N = SEG + 1, CELL = WORLD / SEG;

export const L = {
  WATER: 0, FOREST: 1, PINE: 2, FIELD: 3, PADDY: 4, TEA: 5, MEADOW: 6, SCRUB: 7, ROCK: 8, SNOW: 9,
  VILLAGE: 10, GROVE: 11, VINES: 12, LZ: 13, DRY: 14, BASALT: 15, GRANITE: 16, GRAVEL: 17, ALPINE: 18, LAUNCH: 19,
} as const;
export const TREES: ReadonlySet<number> = new Set<number>([L.FOREST, L.PINE, L.GROVE]);
export const LAND_NAME = ['water', 'forest', 'pine forest', 'fields', 'paddy', 'tea garden', 'meadow', 'scrub', 'rock', 'snow', 'village', 'grove', 'vineyard', 'landing field', 'grass', 'basalt', 'granite', 'gravel', 'alpine meadow', 'launch'];

// ------------------------------------------------------------------ noise
export function hash(ix: number, iy: number, s: number) {
  let h = (Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fractal noise, 0..1 (mostly 0.25..0.75); each octave is rotated so the grid never shows */
export function fbm(x: number, y: number, s: number, oct = 5) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise(x, y, s + i * 101); norm += amp; amp *= 0.5;
    const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6; x = nx + 3.1; y = ny + 1.7;
  }
  return sum / norm;
}
/** sharp crests: 1 on the ridge lines, falling away into gullies */
export function ridged(x: number, y: number, s: number, oct = 4) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise(x, y, s + i * 131) * 2 - 1);
    sum += amp * n * n; norm += amp; amp *= 0.5;
    const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6; x = nx + 5.3; y = ny + 2.9;
  }
  return sum / norm;
}
export const sm = (a: number, b: number, x: number) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ sites
export interface Village { x: number; y: number; r: number; name: string; roof: string[] }
export interface TaskDef { name: string; tps: [number, number, number, string][] }
type RGB = [number, number, number];
export interface SiteDef {
  id: 'bir' | 'kamshet' | 'nandi'; name: string; place: string; blurb: string;
  /** direction the wind comes from (degrees, 0 = north, 90 = east) and its speed in m/s */
  windFrom: number; wind: number;
  base: number; lift: [number, number]; radius: [number, number]; count: number;
  launch: [number, number]; lz: [number, number]; launchName: string; lzName: string;
  tasks: TaskDef[];
  villages: Village[];
  roads: { w: number; col: string; pts: [number, number][] }[];
  sky: { top: string; horizon: string; haze: string; sun: string };
  fields: RGB[];
  record: number;
  raw(x: number, y: number): number;
  land(x: number, y: number, h: number, sl: number): number;
}

function inVillage(vs: Village[], x: number, y: number, sl: number) {
  if (sl > 0.42) return null;
  for (const v of vs) {
    const dx = x - v.x, dy = y - v.y, rr = v.r * 1.25;
    if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
    const d = Math.hypot(dx, dy);
    if (d < v.r * 1.25 && d < v.r * (0.62 + 0.55 * noise(x / 90, y / 90, 61))) return v;
  }
  return null;
}

const birRiver = (X: number) => 12.35 + 0.34 * Math.sin(X / 1.7 + 1.3) + 0.14 * Math.sin(X / 0.6);
const BIR_V: Village[] = [
  { x: 7650, y: 10500, r: 520, name: 'Bir', roof: ['#6e7480', '#8b8f96', '#a33a2c', '#d9d4c7'] },
  { x: 6150, y: 11300, r: 360, name: 'Chowgan', roof: ['#6e7480', '#a33a2c', '#d9d4c7'] },
  { x: 9050, y: 11000, r: 420, name: 'Tibetan Colony', roof: ['#b0302a', '#d6a21e', '#d9d4c7', '#3d6fb0'] },
  { x: 4900, y: 10550, r: 330, name: 'Gunehar', roof: ['#6e7480', '#8b8f96', '#a33a2c'] },
  { x: 3200, y: 11850, r: 360, name: 'Sansal', roof: ['#6e7480', '#a33a2c', '#d9d4c7'] },
  { x: 12600, y: 12000, r: 560, name: 'Baijnath', roof: ['#6e7480', '#a33a2c', '#d9d4c7', '#3d6fb0'] },
  { x: 10700, y: 9700, r: 250, name: 'Kandi', roof: ['#6e7480', '#8b8f96'] },
  { x: 1500, y: 10300, r: 300, name: 'Bara Bhangal road', roof: ['#6e7480', '#a33a2c'] },
];
const kamLake = (X: number, Y: number) => {
  if (X < 9.8 || X > 14.4 || Y < 3.2 || Y > 12.2) return 0;
  const q = ((X - 12.1) / 1.55) ** 2 + ((Y - 7.7) / 3.5) ** 2 + 0.9 * (fbm(X / 1.1, Y / 1.1, 55, 3) - 0.5);
  return sm(1, 0.72, q);
};
const KAM_WATER = 606;
const KAM_V: Village[] = [
  { x: 2600, y: 6400, r: 520, name: 'Kamshet', roof: ['#a8462e', '#b8573a', '#c9c3b5', '#7d8590'] },
  { x: 5050, y: 7300, r: 260, name: 'Shelar', roof: ['#a8462e', '#c9c3b5'] },
  { x: 4300, y: 10800, r: 300, name: 'Kambre', roof: ['#a8462e', '#b8573a', '#c9c3b5'] },
  { x: 9400, y: 3000, r: 280, name: 'Pawna Nagar', roof: ['#a8462e', '#c9c3b5', '#3d6fb0'] },
  { x: 2100, y: 13400, r: 360, name: 'Nane', roof: ['#a8462e', '#b8573a', '#c9c3b5'] },
  { x: 14300, y: 12700, r: 330, name: 'Thakursai', roof: ['#a8462e', '#c9c3b5'] },
];
const NANDI_HILLS: [number, number, number, number][] = [[6.2, 6.3, 600, 1.05], [3.7, 9.8, 520, 0.8], [9.5, 9.3, 430, 0.75], [10.0, 3.5, 380, 0.72], [2.6, 3.3, 240, 0.55], [12.8, 12.6, 280, 0.62], [13.4, 6.6, 200, 0.5]];
const NANDI_TANKS: [number, number, number, number][] = [[2.9, 6.6, 0.75, 0.36], [7.9, 12.3, 0.9, 0.45], [12.0, 9.2, 0.55, 0.42], [5.6, 13.9, 0.6, 0.35], [13.0, 2.6, 0.5, 0.32], [1.4, 12.2, 0.45, 0.3]];
const nandiTank = (X: number, Y: number) => {
  let best = 0;
  for (const [cx, cy, rx, ry] of NANDI_TANKS) {
    const q = ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2;
    if (q > 2.2) continue;
    best = Math.max(best, sm(1, 0.78, q + 0.7 * (fbm(X / 0.5, Y / 0.5, 75, 3) - 0.5)));
  }
  return best;
};
const NANDI_V: Village[] = [
  { x: 3500, y: 7600, r: 380, name: 'Karahalli', roof: ['#b85c3c', '#c9c3b5', '#8b8f96', '#d8d2c4'] },
  { x: 8200, y: 7100, r: 330, name: 'Sultanpet', roof: ['#b85c3c', '#c9c3b5', '#d8d2c4'] },
  { x: 6400, y: 11300, r: 450, name: 'Muddenahalli', roof: ['#b85c3c', '#c9c3b5', '#8b8f96', '#d8d2c4'] },
  { x: 11300, y: 4800, r: 380, name: 'Nandi village', roof: ['#b85c3c', '#c9c3b5', '#d8d2c4'] },
  { x: 13400, y: 10200, r: 600, name: 'Chikkaballapur', roof: ['#b85c3c', '#c9c3b5', '#8b8f96', '#d8d2c4', '#3d6fb0'] },
  { x: 1700, y: 1700, r: 300, name: 'Kanive', roof: ['#b85c3c', '#c9c3b5'] },
  { x: 9700, y: 14200, r: 360, name: 'Devanahalli road', roof: ['#b85c3c', '#c9c3b5', '#8b8f96'] },
];

export const SITES: SiteDef[] = [
  {
    id: 'kamshet', name: 'Kamshet', place: 'Sahyadri ghats, Maharashtra', launchName: 'Shelar ridge', lzName: 'Shelar fields',
    blurb: 'A long west-facing basalt ridge in a steady sea breeze: soar the ridge, hop to the outcrops and cross the valley to the lake.',
    windFrom: 268, wind: 6.2, base: 1520, lift: [2.5, 3.7], radius: [120, 190], count: 26, record: 9,
    launch: [6550, 7150], lz: [4700, 7500],
    tasks: [
      { name: 'Ridge run', tps: [[6000, 3900, 400, 'North bowl'], [5700, 10800, 400, 'Tower gap'], [4700, 7500, 300, 'Shelar fields']] },
      { name: 'Lake run', tps: [[6000, 3700, 400, 'North bowl'], [10600, 4300, 500, 'Pawna dam'], [11800, 11000, 500, 'South shore'], [14300, 12700, 400, 'Thakursai']] },
    ],
    villages: KAM_V,
    roads: [
      { w: 9, col: '#77736b', pts: [[0, 6900], [2600, 6400], [5000, 5900], [8200, 3400], [9400, 3000], [16000, 2100]] },
      { w: 5, col: '#b39a73', pts: [[2600, 6400], [3700, 7000], [5050, 7300], [5400, 8800], [4300, 10800], [2100, 13400]] },
      { w: 5, col: '#b39a73', pts: [[9400, 3000], [10200, 6000], [10050, 9200], [11000, 12800], [14300, 12700]] },
    ],
    sky: { top: '#3f78c4', horizon: '#cfe0ef', haze: '#c7d6e3', sun: '#fff4dc' },
    fields: [[104, 140, 58], [128, 150, 66], [176, 160, 92], [150, 118, 74], [96, 128, 62], [186, 172, 112], [118, 152, 80]],
    raw(x, y) {
      const X = x / 1000, Y = y / 1000;
      let h = 614 + 16 * fbm(X / 1.8, Y / 1.8, 51, 3);
      const xe = 6.3 + 0.45 * Math.sin(Y / 1.9 + 0.5) + 0.25 * Math.sin(Y / 0.75 + 1) + 0.6 * (fbm(Y / 1.3, 2.5, 58, 3) - 0.5);
      const d = X - xe, wid = 0.9 + 0.9 * fbm(Y / 1.7, 5.5, 59, 3);
      const ragged = 1.6 * (fbm(X / 0.8, Y / 0.8, 63, 3) - 0.5);
      const along = sm(1.9, 3.3, Y + ragged) * sm(12.9, 11.2, Y + ragged);
      const spurs = Math.pow(ridged(X / 1.5, Y / 1.15, 60, 3), 1.8);
      const ridge = sm(-0.36, 0.05, d) * Math.max(sm(wid + 1.1, wid, d), sm(wid + 3.4, wid + 0.2, d) * spurs * 0.85) * along;
      const mesa = sm(0.585, 0.63, fbm(X / 2.7, Y / 2.7, 52, 4)) * (1 - along * sm(-2.2, -0.6, d) * sm(1.5, 0.2, d));
      const tower = sm(1.05, 0.15, Math.hypot(X - 3.5, Y - 13.0));
      let H = Math.max(ridge * 300 * (0.88 + 0.24 * fbm(X / 1.1, Y / 1.1, 53, 3)), mesa * 235, tower * 230);
      H += (H > 40 ? 18 : 6) * (fbm(X / 0.42, Y / 0.42, 54, 3) - 0.5);
      h += H;
      const lk = kamLake(X, Y);
      if (lk > 0) h = h * (1 - lk) + KAM_WATER * lk;
      return h;
    },
    land(x, y, h, sl) {
      const X = x / 1000, Y = y / 1000;
      if (kamLake(X, Y) > 0.97 && h < KAM_WATER + 1.5) return L.WATER;
      if (inVillage(this.villages, x, y, sl)) return L.VILLAGE;
      const n = fbm(X / 0.7, Y / 0.7, 56, 3);
      if (sl > 0.6) return L.BASALT;
      if (sl > 0.3) return n > 0.56 ? L.SCRUB : L.DRY;
      if (h > 700) return n > 0.68 ? L.SCRUB : L.DRY;
      if (n > 0.7) return L.FOREST;
      return fbm(X / 1.6, Y / 1.6, 57, 3) > 0.5 ? L.PADDY : L.FIELD;
    },
  },
  {
    id: 'nandi', name: 'Nandi Hills', place: 'Chikkaballapur, Karnataka', launchName: 'Nandi west face', lzName: 'Karahalli field',
    blurb: 'Granite domes rising from the hot Deccan plateau: strong, punchy thermals off the boulders and red-earth fields.',
    windFrom: 262, wind: 3.4, base: 2350, lift: [3.2, 5.1], radius: [130, 210], count: 30, record: 12,
    launch: [5250, 6300], lz: [4150, 6900],
    tasks: [
      { name: 'Skandagiri hop', tps: [[3700, 9800, 500, 'Skandagiri'], [7900, 12300, 500, 'Muddenahalli tank'], [13400, 10200, 450, 'Chikkaballapur']] },
      { name: 'Plateau triangle', tps: [[10000, 3500, 600, 'Channagiri'], [13400, 10200, 600, 'Chikkaballapur'], [6400, 11300, 600, 'Muddenahalli'], [4150, 6900, 400, 'Karahalli field']] },
    ],
    villages: NANDI_V,
    roads: [
      { w: 11, col: '#6f6d6a', pts: [[11600, 0], [11800, 4000], [12200, 8000], [12900, 10200], [13400, 16000]] },
      { w: 5, col: '#a8714f', pts: [[3500, 7600], [4600, 7000], [5300, 6600], [5250, 6050], [5700, 5800], [5600, 5450], [6000, 5600]] },
      { w: 5, col: '#a8714f', pts: [[0, 8200], [3500, 7600], [6400, 11300], [9700, 14200], [10600, 16000]] },
      { w: 5, col: '#a8714f', pts: [[3500, 7600], [8200, 7100], [11300, 4800], [11800, 4000]] },
    ],
    sky: { top: '#3c74c2', horizon: '#d8e3ec', haze: '#d3dbe2', sun: '#fff1d6' },
    fields: [[150, 92, 62], [168, 108, 72], [122, 140, 64], [176, 152, 96], [138, 82, 58], [104, 128, 60], [182, 128, 88]],
    raw(x, y) {
      const X = x / 1000, Y = y / 1000;
      let h = 882 + 32 * fbm(X / 2.6, Y / 2.6, 71, 4) + 8 * fbm(X / 0.6, Y / 0.6, 72, 3);
      for (const [cx, cy, A, R] of NANDI_HILLS) {
        const dx = X - cx, dy = Y - cy, q0 = Math.hypot(dx, dy) / R;
        if (q0 > 3.2) continue;
        const q = q0 * (0.86 + 0.28 * fbm(X / 0.8 + cx, Y / 0.8, 73, 3));
        h += A / (1 + q ** 4) * (0.86 + 0.14 * ridged(X / 0.33, Y / 0.33, 74, 3));
      }
      const tk = nandiTank(X, Y);
      if (tk > 0) h = h * (1 - tk) + (h - 6) * tk;
      return h;
    },
    land(x, y, h, sl) {
      const X = x / 1000, Y = y / 1000;
      if (nandiTank(X, Y) > 0.9) return L.WATER;
      if (inVillage(this.villages, x, y, sl)) return L.VILLAGE;
      const n = fbm(X / 0.6, Y / 0.6, 76, 3);
      if (h > 1430) return n > 0.42 ? L.FOREST : L.SCRUB;
      if (sl > 0.5) return n > 0.62 ? L.SCRUB : L.GRANITE;
      if (sl > 0.2 || h > 1040) return n > 0.5 ? L.SCRUB : n > 0.36 ? L.GRANITE : L.DRY;
      if (fbm(X / 0.55, Y / 0.55, 77, 3) > 0.665) return L.GROVE;
      if (X > 3.5 && X < 9 && Y > 9.5 && Y < 15 && n > 0.55) return L.VINES;
      return n > 0.72 ? L.SCRUB : L.FIELD;
    },
  },
  {
    id: 'bir', name: 'Bir Billing', place: 'Kangra valley, Himachal Pradesh', launchName: 'Billing', lzName: 'Chowgan landing',
    blurb: 'Launch at 2200 m below the snows of the Dhauladhar: huge thermals off the spurs, a high cloudbase and long valley crossings.',
    windFrom: 200, wind: 2.6, base: 3600, lift: [3.8, 6.2], radius: [150, 240], count: 32, record: 14,
    launch: [7300, 5250], lz: [6650, 11050],
    tasks: [
      { name: 'Valley loop', tps: [[4300, 7600, 500, 'Gunehar spur'], [9800, 8200, 500, 'Kandi spur'], [6650, 11050, 400, 'Chowgan landing']] },
      { name: 'Baijnath and back', tps: [[12500, 6800, 600, 'Dhauladhar east'], [12600, 12000, 600, 'Baijnath'], [3200, 8800, 600, 'Bara Bhangal spur'], [6650, 11050, 400, 'Chowgan landing']] },
    ],
    villages: BIR_V,
    roads: [
      { w: 10, col: '#6f6d6a', pts: [[0, 12900], [3200, 11850], [6150, 11300], [7650, 10500], [9050, 11000], [12600, 12000], [16000, 12500]] },
      { w: 5, col: '#9c8a6c', pts: [[7650, 10500], [7900, 9600], [7400, 8900], [7900, 8200], [7300, 7500], [7700, 6800], [7200, 6300], [7300, 5950]] },
      { w: 5, col: '#9c8a6c', pts: [[4900, 10550], [6150, 11300]] },
    ],
    sky: { top: '#2f6cc0', horizon: '#cfe2f2', haze: '#c5d7e8', sun: '#fff8e6' },
    fields: [[122, 150, 66], [150, 160, 74], [180, 168, 96], [140, 116, 78], [106, 138, 60], [168, 176, 110], [196, 182, 112]],
    raw(x, y) {
      const X = x / 1000, Y = y / 1000;
      const wx = X + 1.5 * (fbm(X / 3.4, Y / 3.4, 3, 3) - 0.5), wy = Y + 1.0 * (fbm(X / 3.4 + 9, Y / 3.4, 4, 3) - 0.5);
      const foot = 9.6 + 1.0 * Math.sin(X / 2.3 + 0.8) + 0.45 * Math.sin(X / 0.95 + 2) + 1.4 * (fbm(X / 1.6, 0.5, 37, 3) - 0.5);
      const t = clamp((foot - wy) / (foot - 1.1), 0, 1);
      const spur = ridged(wx / 2.0 + wy * 0.1, wy / 4.6, 31, 3);
      const fine = ridged(wx / 0.62, wy / 0.9, 36, 3);
      const bulk = fbm(wx / 2.4, wy / 2.4, 32, 4);
      let h = 1340 + 150 * (fbm(X / 1.2, Y / 1.2, 33, 4) - 0.5);
      h += Math.pow(t, 1.05) * (2700 + 1000 * bulk) * (0.36 + 0.5 * spur + 0.14 * fine);
      h += Math.pow(t, 3) * 600 * ridged(wx / 0.8, wy / 0.8, 34, 3);
      h += sm(12.6, 15.6, Y) * 340 * (0.35 + 0.65 * fbm(X / 1.5, Y / 1.5, 35, 4));
      const d = (Y - birRiver(X)) / 0.16;
      h -= 26 * Math.exp(-d * d);
      return h;
    },
    land(x, y, h, sl) {
      const X = x / 1000, Y = y / 1000;
      const dr = Math.abs(Y - birRiver(X));
      if (dr < 0.017 + 0.008 * noise(X * 18, Y * 18, 81)) return L.WATER;
      if (dr < 0.055 && h < 1500) return L.GRAVEL;
      if (inVillage(this.villages, x, y, sl)) return L.VILLAGE;
      const n = fbm(X / 0.8, Y / 0.8, 82, 3);
      const snow = 3900 + 500 * (n - 0.5) - 260 * sl;
      if (h > snow && sl < 1.25) return L.SNOW;
      if (sl > 1.05 || h > 4400) return L.ROCK;
      if (h > 3450) return n > 0.42 ? L.ALPINE : L.ROCK;
      if (h > 1520 && h < 1850 && sl < 0.36 && n < 0.5 + (1850 - h) / 900) return L.FIELD;
      if (h > 1600 + 160 * n) return sl > 0.95 ? L.ROCK : n > 0.64 && h < 3300 ? L.MEADOW : sl > 0.62 && h < 2600 ? L.FOREST : L.PINE;
      if (sl < 0.33 && Math.hypot(X - 7.6, Y - 10.3) < 3.1 && fbm(X / 0.55, Y / 0.55, 83, 3) > 0.53) return L.TEA;
      if (sl > 0.42) return n > 0.47 ? L.FOREST : L.SCRUB;
      return n > 0.7 ? L.FOREST : L.FIELD;
    },
  },
];

// ------------------------------------------------------------------ the built terrain
export interface Terrain {
  site: SiteDef;
  h: Float32Array; gx: Float32Array; gy: Float32Array;   // heights and slopes at the grid points
  hs: Float32Array; sx: Float32Array; sy: Float32Array;  // the same, smoothed over ~250 m (ridge lift)
  launch: { x: number; y: number; z: number; hd: number };
  lz: { x: number; y: number; z: number };
}
const built = new Map<string, Terrain>();

function blur(src: Float32Array, r: number) {
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N), w = 2 * r + 1;
  for (let j = 0; j < N; j++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[j * N + clamp(k, 0, N - 1)];
    for (let i = 0; i < N; i++) {
      tmp[j * N + i] = acc / w;
      acc += src[j * N + clamp(i + r + 1, 0, N - 1)] - src[j * N + clamp(i - r, 0, N - 1)];
    }
  }
  for (let i = 0; i < N; i++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[clamp(k, 0, N - 1) * N + i];
    for (let j = 0; j < N; j++) {
      out[j * N + i] = acc / w;
      acc += tmp[clamp(j + r + 1, 0, N - 1) * N + i] - tmp[clamp(j - r, 0, N - 1) * N + i];
    }
  }
  return out;
}
function grads(h: Float32Array) {
  const gx = new Float32Array(N * N), gy = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(N - 1, i + 1)];
    const c = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i];
    gx[j * N + i] = (b - a) / ((Math.min(N - 1, i + 1) - Math.max(0, i - 1)) * CELL);
    gy[j * N + i] = (d - c) / ((Math.min(N - 1, j + 1) - Math.max(0, j - 1)) * CELL);
  }
  return [gx, gy];
}

export function terrain(site: SiteDef): Terrain {
  const got = built.get(site.id);
  if (got) return got;
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = site.raw(i * CELL, j * CELL);
  // flatten the landing field
  const [lx, ly] = site.lz, hl = site.raw(lx, ly);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = Math.hypot(i * CELL - lx, j * CELL - ly);
    if (d < 330) { const w = sm(330, 150, d); h[j * N + i] += (hl - h[j * N + i]) * w; }
  }
  const [gx, gy] = grads(h);
  const hs = blur(blur(h, 3), 3), [sx, sy] = grads(hs);
  const T: Terrain = { site, h, gx, gy, hs, sx, sy, launch: { x: 0, y: 0, z: 0, hd: 0 }, lz: { x: lx, y: ly, z: hl } };
  // launch: walk from the nominal spot towards the wind until the hill drops away in front, then
  // pick the best take-off along that edge — high, with a steep slope falling away into the wind
  const up = (site.windFrom * Math.PI) / 180, ux = Math.sin(up), uy = -Math.cos(up); // towards where the wind comes from
  let ex = site.launch[0], ey = site.launch[1];
  for (let d = 0; d < 1600; d += 15) {
    const x = site.launch[0] + ux * d, y = site.launch[1] + uy * d;
    if (height(T, x, y) - height(T, x + ux * 110, y + uy * 110) > 35) { ex = x; ey = y; break; }
  }
  let best = -1e9, bx = ex, by = ey;
  for (let dy = -240; dy <= 240; dy += 15) for (let dx = -240; dx <= 240; dx += 15) {
    const x = ex + dx, y = ey + dy, z = height(T, x, y);
    const drop = z - height(T, x + ux * 100, y + uy * 100), drop2 = z - height(T, x + ux * 260, y + uy * 260), back = height(T, x - ux * 40, y - uy * 40) - z;
    const sc = Math.min(70, drop) * 2 + Math.min(150, drop2) + z * 0.15 - Math.hypot(dx, dy) * 0.15 - Math.max(0, back - 8) * 3;
    if (sc > best) { best = sc; bx = x; by = y; }
  }
  T.launch = { x: bx, y: by, z: height(T, bx, by), hd: Math.atan2(uy, ux) };
  built.set(site.id, T);
  return T;
}

/** ground height, interpolated on exactly the triangles the mesh draws */
export function height(T: Terrain, x: number, y: number) {
  const gx = clamp(x / CELL, 0, SEG - 1e-6), gy = clamp(y / CELL, 0, SEG - 1e-6);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, H = T.h, k = j * N + i;
  const a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1];
  return fx + fy < 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy);
}
function bil(A: Float32Array, x: number, y: number) {
  const gx = clamp(x / CELL, 0, SEG - 1e-6), gy = clamp(y / CELL, 0, SEG - 1e-6);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * N + i;
  return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + N] * (1 - fx) + A[k + N + 1] * fx) * fy;
}
export const slopeAt = (T: Terrain, x: number, y: number) => Math.hypot(bil(T.gx, x, y), bil(T.gy, x, y));
export const smooth = (T: Terrain, x: number, y: number) => bil(T.hs, x, y);
export const smoothGrad = (T: Terrain, x: number, y: number): [number, number] => [bil(T.sx, x, y), bil(T.sy, x, y)];

export function landAt(T: Terrain, x: number, y: number, h = height(T, x, y), sl = slopeAt(T, x, y)) {
  const dx = x - T.lz.x, dy = y - T.lz.y;
  if (dx < 160 && dx > -160 && dy < 160 && dy > -160 && Math.hypot(dx, dy) < 135 + 25 * noise(x / 60, y / 60, 62)) return L.LZ;
  const ex = x - T.launch.x, ey = y - T.launch.y;
  if (ex * ex + ey * ey < 3025) return L.LAUNCH;
  return T.site.land(x, y, h, sl);
}

// ------------------------------------------------------------------ the texture painter
const COL: RGB[] = [];
COL[L.WATER] = [38, 92, 122]; COL[L.FOREST] = [52, 86, 42]; COL[L.PINE] = [34, 64, 40]; COL[L.PADDY] = [104, 152, 70];
COL[L.TEA] = [70, 132, 52]; COL[L.MEADOW] = [118, 146, 76]; COL[L.SCRUB] = [118, 116, 70]; COL[L.ROCK] = [124, 120, 114];
COL[L.SNOW] = [236, 242, 248]; COL[L.VILLAGE] = [150, 136, 116]; COL[L.GROVE] = [62, 98, 62]; COL[L.VINES] = [92, 124, 58];
COL[L.LZ] = [112, 160, 76]; COL[L.DRY] = [178, 150, 96]; COL[L.BASALT] = [78, 72, 70]; COL[L.GRANITE] = [160, 146, 136];
COL[L.GRAVEL] = [176, 170, 160]; COL[L.ALPINE] = [126, 138, 86]; COL[L.LAUNCH] = [104, 140, 70];

function field(T: Terrain, x: number, y: number): [RGB, number] {
  const reg = Math.floor(noise(x / 2300, y / 2300, 93) * 7), a = reg * 0.55 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
  let u = (x * ca + y * sa) / 112;
  const v = (-x * sa + y * ca) / 68, row = Math.floor(v);
  u += hash(row, reg, 94) * 3;
  const col = Math.floor(u), k = hash(col, row, 95 + reg), pal = T.site.fields;
  const edge = u - col < 0.09 || v - row < 0.13 ? 0.82 : 1;
  return [pal[Math.floor(k * pal.length)], edge];
}

/** colour one texel: rgb into out[i..i+2], roughness (0..255) into rough[i] */
export function paint(T: Terrain, x: number, y: number, out: Uint8ClampedArray, i: number, rough: Uint8ClampedArray) {
  const h = height(T, x, y), sl = slopeAt(T, x, y), code = landAt(T, x, y, h, sl);
  const n1 = noise(x / 23, y / 23, 91), n2 = noise(x / 160, y / 160, 92);
  let c: RGB, k = 0.88 + 0.18 * n1 + 0.1 * (n2 - 0.5), r = 250;
  switch (code) {
    case L.FIELD: {
      const [fc, e] = field(T, x, y); c = fc; k *= e;
      if (sl > 0.1) k *= (h / 7) % 1 < 0.45 ? 0.86 : 1.04;
      break;
    }
    case L.PADDY: { const [fc, e] = field(T, x * 0.6, y * 0.6); c = [COL[L.PADDY][0] * 0.7 + fc[0] * 0.3, COL[L.PADDY][1] * 0.8 + fc[1] * 0.2, COL[L.PADDY][2] * 0.8 + fc[2] * 0.2]; k *= e; break; }
    case L.WATER: {
      const depth = T.site.id === 'bir' ? 0.5 : clamp((height(T, x + 40, y) + height(T, x - 40, y) + height(T, x, y + 40) + height(T, x, y - 40)) / 4 - h + 3, 0, 8) / 8;
      c = [COL[L.WATER][0] * (1.25 - depth * 0.35), COL[L.WATER][1] * (1.2 - depth * 0.3), COL[L.WATER][2] * (1.1 - depth * 0.15)];
      k = 0.95 + 0.08 * n1; r = 40; break;
    }
    case L.SNOW: c = COL[L.SNOW]; k = 0.94 + 0.06 * n1; r = 150; break;
    case L.ROCK: case L.BASALT: case L.GRANITE: { c = COL[code]; k *= 0.92 + 0.25 * noise(x / 9, y / 9, 96); if (code === L.BASALT) k *= 0.85 + 0.3 * ((h / 38) % 1 < 0.3 ? 1 : 0.5); break; }
    case L.VILLAGE: { c = COL[L.VILLAGE]; const m = hash(Math.floor(x / 14), Math.floor(y / 14), 97); if (m < 0.45) c = [176, 160, 142]; k *= 0.9 + 0.2 * m; break; }
    case L.LZ: { c = COL[L.LZ]; k = 0.95 + 0.07 * ((Math.floor((x - T.lz.x) / 18) & 1) ? 1 : 0) + 0.04 * n1; break; }
    case L.MEADOW: case L.ALPINE: { c = COL[code]; k *= 0.92 + 0.2 * n2; break; }
    default: c = COL[code];
  }
  if (code === L.FOREST || code === L.PINE || code === L.GROVE) k *= 0.78 + 0.32 * noise(x / 11, y / 11, 98);
  // ridges catch light, gullies sit in shade (the mesh is coarser than the land, so bake a little relief)
  const curv = h - smooth(T, x, y);
  k *= 1 + clamp(curv / 160, -0.22, 0.14);
  out[i] = c[0] * k; out[i + 1] = c[1] * k; out[i + 2] = c[2] * k; out[i + 3] = 255;
  rough[i] = r; rough[i + 1] = r; rough[i + 2] = r; rough[i + 3] = 255;
}
