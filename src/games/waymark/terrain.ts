/** Waymark terrain: an orienteering area built from noise and water. Heights on a 5 m grid; streams found
 *  by real flow accumulation; marsh where water gathers on the flat; vegetation by height, wetness and
 *  slope; paths routed across the land with A*; knolls, pits, boulders and cliffs as map features; and
 *  courses set on those features. Everything is deterministic per area. */

export const WORLD = 1600, SEG = 320, N = SEG + 1, CELL = WORLD / SEG; // 5 m
export const VG = 800, VC = WORLD / VG; // vegetation grid, 2 m

/** vegetation / ground classes (ISOM-like) */
export const V = { OPEN: 0, ROUGH: 1, FOREST: 2, SLOW: 3, WALK: 4, FIGHT: 5, MARSH: 6, WATER: 7, PLANT: 8, CULT: 9, ROCKY: 10, BUILT: 11 } as const;
export const V_NAME = ['open land', 'rough open land', 'runnable forest', 'slow forest', 'thick forest', 'impassable thicket', 'marsh', 'water', 'plantation', 'tea garden', 'rocky ground', 'settlement'];
/** running speed (m/s) on each kind of ground */
export const SPEED = [5.4, 4.6, 4.8, 3.6, 2.5, 1.3, 2.2, 0, 4.4, 2.4, 3.2, 4.6];
export const PATH_SPEED = [6.6, 6.2];

export function hash(ix: number, iy: number, s: number) {
  let h = (Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, s: number, oct = 4) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * noise(x, y, s + i * 101); norm += amp; amp *= 0.5; const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6; x = nx + 3.1; y = ny + 1.7; }
  return sum / norm;
}
export const sm = (a: number, b: number, x: number) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { let t = (s = (s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export interface AreaDef {
  id: string; name: string; place: string; blurb: string; seed: number;
  relief: number; base: number; style: 'downs' | 'pines' | 'plateau';
  sky: { top: string; horizon: string; fog: string; fogDensity: number };
}
export const AREAS: AreaDef[] = [
  { id: 'ooty', name: 'Ooty Downs', place: 'Nilgiris, Tamil Nadu', seed: 41, relief: 70, base: 2180, style: 'downs', blurb: 'Rolling grassy downs with dark shola forest folded into every valley, streams, marshes and blocks of eucalyptus.', sky: { top: '#5d8fd0', horizon: '#dfe8ee', fog: '#cfd9df', fogDensity: 0.0035 } },
  { id: 'kasauli', name: 'Kasauli Pines', place: 'Solan hills, Himachal Pradesh', seed: 77, relief: 150, base: 1850, style: 'pines', blurb: 'Steep hillsides under open chir pine, rock outcrops and boulder fields, terraced fields round a hill village.', sky: { top: '#4d86d6', horizon: '#e3edf5', fog: '#d4dee6', fogDensity: 0.003 } },
  { id: 'panchgani', name: 'Panchgani Tableland', place: 'Satara, Maharashtra', seed: 113, relief: 95, base: 1250, style: 'plateau', blurb: 'A flat laterite tableland ringed by cliffs, scrub and boulders on top, thick evergreen forest in the gullies below.', sky: { top: '#5b8bc9', horizon: '#e9e4d8', fog: '#ddd6c6', fogDensity: 0.003 } },
];

export interface Feature { kind: 'knoll' | 'pit' | 'boulder' | 'junction' | 'bend' | 'stream' | 'marsh' | 'cliff' | 'building' | 'clearing' | 'thicket'; x: number; y: number; r: number; h: number }
export interface Line { kind: 'path' | 'track' | 'stream' | 'cliff' | 'wall'; pts: [number, number][] }
export interface Control { x: number; y: number; code: number; desc: string; side: string }
export interface Course { name: string; start: [number, number]; finish: [number, number]; controls: Control[]; length: number; climb: number }
export interface Area {
  def: AreaDef;
  h: Float32Array;            // heights at the 5 m grid points
  veg: Uint8Array;            // vegetation on the 2 m grid
  path: Uint8Array;           // 0 none, 1 path, 2 track on the 2 m grid
  block: Uint8Array;          // 1 = cannot cross (water, cliff, building) on the 2 m grid
  lines: Line[]; features: Feature[]; courses: Course[];
  lake: number;               // water level (or -1e9)
}

// ------------------------------------------------------------------ height
function baseHeight(d: AreaDef, x: number, y: number) {
  const X = x / 1000, Y = y / 1000;
  if (d.style === 'downs') {
    let h = d.relief * (fbm(X * 2.4, Y * 2.4, d.seed, 4) - 0.5) * 2;
    h += 22 * (fbm(X * 7, Y * 7, d.seed + 1, 3) - 0.5);
    h -= 30 * Math.exp(-(((X - 0.95) / 0.22) ** 2 + ((Y - 0.62) / 0.15) ** 2)); // the tarn basin
    return d.base + h;
  }
  if (d.style === 'pines') {
    const ridge = 1 - Math.abs(fbm(X * 1.6, Y * 1.6, d.seed, 4) * 2 - 1);
    let h = d.relief * (ridge * ridge * 1.2 - 0.3) + 0.45 * d.relief * (X * 0.6 - Y * 0.4);
    h += 25 * (fbm(X * 6, Y * 6, d.seed + 1, 3) - 0.5);
    return d.base + h;
  }
  // plateau: a flat top with cliffs down into gullies
  const m = fbm(X * 1.7, Y * 1.7, d.seed, 4), gap = 0.012 + 0.05 * sm(0.55, 0.75, fbm(X * 5, Y * 5, d.seed + 5, 2));
  const top = sm(0.5 - gap, 0.5 + gap, m);
  let h = d.relief * top + 30 * (fbm(X * 3, Y * 3, d.seed + 2, 3) - 0.5) * (1 - top) - 25 * (1 - top) * (1 - m * 1.4);
  h += 6 * (fbm(X * 9, Y * 9, d.seed + 1, 3) - 0.5);
  return d.base + h;
}

export function heightAt(A: Area, x: number, y: number) {
  const gx = clamp(x / CELL, 0, SEG - 1e-6), gy = clamp(y / CELL, 0, SEG - 1e-6);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, H = A.h, k = j * N + i;
  const a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1];
  return fx + fy < 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy);
}
export function slopeAt(A: Area, x: number, y: number) {
  const e = 2.5;
  return Math.hypot(heightAt(A, x + e, y) - heightAt(A, x - e, y), heightAt(A, x, y + e) - heightAt(A, x, y - e)) / (2 * e);
}
const vIdx = (x: number, y: number) => clamp(Math.floor(y / VC), 0, VG - 1) * VG + clamp(Math.floor(x / VC), 0, VG - 1);
export const vegAt = (A: Area, x: number, y: number) => A.veg[vIdx(x, y)];
export const pathAt = (A: Area, x: number, y: number) => A.path[vIdx(x, y)];
export const blockedAt = (A: Area, x: number, y: number) => x < 2 || y < 2 || x > WORLD - 2 || y > WORLD - 2 || A.block[vIdx(x, y)] === 1;

/** how fast you can run here, heading (dx, dy) */
export function speedAt(A: Area, x: number, y: number, dx: number, dy: number) {
  const k = vIdx(x, y);
  if (A.block[k]) return 0;
  const p = A.path[k];
  let v = p ? PATH_SPEED[p - 1] : SPEED[A.veg[k]];
  const dl = Math.hypot(dx, dy) || 1, e = 3;
  const grade = (heightAt(A, x + (dx / dl) * e, y + (dy / dl) * e) - heightAt(A, x - (dx / dl) * e, y - (dy / dl) * e)) / (2 * e);
  if (grade > 0) v *= Math.max(0.28, 1 - 1.9 * grade);
  else v *= grade > -0.18 ? 1 - grade * 0.4 : Math.max(0.45, 1.07 + (grade + 0.18) * 1.4);
  return v;
}

// ------------------------------------------------------------------ building the area
const cache = new Map<string, Area>();
export function area(d: AreaDef): Area {
  const got = cache.get(d.id);
  if (got) return got;
  const R = rng(d.seed * 7919);
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = baseHeight(d, i * CELL, j * CELL);
  const features: Feature[] = [];
  // knolls and pits: small bumps that make good controls
  const bump = (x: number, y: number, r: number, a: number) => {
    const i0 = Math.max(0, Math.floor((x - r * 2) / CELL)), i1 = Math.min(SEG, Math.ceil((x + r * 2) / CELL)), j0 = Math.max(0, Math.floor((y - r * 2) / CELL)), j1 = Math.min(SEG, Math.ceil((y + r * 2) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = ((i * CELL - x) ** 2 + (j * CELL - y) ** 2) / (r * r); h[j * N + i] += a * Math.exp(-q * 1.6); }
  };
  for (let k = 0; k < 46; k++) { const x = 80 + R() * (WORLD - 160), y = 80 + R() * (WORLD - 160), r = 10 + R() * 9; bump(x, y, r, 3 + R() * 2.5); features.push({ kind: 'knoll', x, y, r, h: 0 }); }
  for (let k = 0; k < 22; k++) { const x = 80 + R() * (WORLD - 160), y = 80 + R() * (WORLD - 160), r = 6 + R() * 5; bump(x, y, r, -(2 + R() * 1.5)); features.push({ kind: 'pit', x, y, r, h: 0 }); }

  // drainage: D8 flow on the 5 m grid; where enough water gathers there is a stream
  const order = Array.from({ length: N * N }, (_, k) => k).sort((a, b) => h[b] - h[a]);
  const down = new Int32Array(N * N).fill(-1), acc = new Float32Array(N * N).fill(1);
  for (let j = 1; j < SEG; j++) for (let i = 1; i < SEG; i++) {
    const k = j * N + i; let best = 0, bk = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const q = k + dj * N + di, drop = (h[k] - h[q]) / Math.hypot(di, dj);
      if (drop > best) { best = drop; bk = q; }
    }
    down[k] = bk;
  }
  for (const k of order) if (down[k] >= 0) acc[down[k]] += acc[k];
  const lake = d.style === 'downs' ? (() => { let lo = 1e9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL, y = j * CELL; if (Math.hypot((x - 950) / 220, (y - 620) / 150) < 0.6) lo = Math.min(lo, h[j * N + i]); } return lo + 3.2; })() : -1e9;
  // stream lines: follow every channel cell downhill; the network is cut into polylines at junctions
  const STREAM = d.style === 'plateau' ? 520 : 380, isStream = (k: number) => acc[k] > STREAM;
  const seen = new Uint8Array(N * N), lines: Line[] = [];
  const sources = order.filter((k) => isStream(k));
  for (const s of sources) {
    if (seen[s]) continue;
    const pts: [number, number][] = [];
    let k = s;
    while (k >= 0) {
      pts.push([(k % N) * CELL, Math.floor(k / N) * CELL]);
      if (seen[k] || (h[k] < lake && Math.hypot(((k % N) * CELL - 950) / 220, (Math.floor(k / N) * CELL - 620) / 150) < 1.15)) break;
      seen[k] = 1;
      k = down[k];
    }
    if (pts.length > 3) lines.push({ kind: 'stream', pts });
  }
  // carve the stream beds a little
  for (let k = 0; k < N * N; k++) if (isStream(k)) h[k] -= Math.min(1.6, 0.4 + Math.log10(acc[k] / STREAM + 1) * 1.4);

  // slopes on the grid, for quick look-ups while classifying the ground
  const gsl = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(SEG, i + 1)], c = h[Math.max(0, j - 1) * N + i], e = h[Math.min(SEG, j + 1) * N + i];
    gsl[j * N + i] = Math.hypot((b - a) / (2 * CELL), (e - c) / (2 * CELL));
  }
  const slopeF = (x: number, y: number) => {
    const gx = clamp(x / CELL, 0, SEG - 1e-6), gy = clamp(y / CELL, 0, SEG - 1e-6), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * N + i;
    return (gsl[k] * (1 - fx) + gsl[k + 1] * fx) * (1 - fy) + (gsl[k + N] * (1 - fx) + gsl[k + N + 1] * fx) * fy;
  };
  // vegetation
  const veg = new Uint8Array(VG * VG), path = new Uint8Array(VG * VG), block = new Uint8Array(VG * VG);
  const A: Area = { def: d, h, veg, path, block, lines, features, courses: [], lake };
  let lw = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) lw[k] = Math.log10(acc[k]);
  for (let pass = 0; pass < 3; pass++) {
    const o = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let t = 0, c = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; t += lw[jj * N + ii]; c++; }
      o[j * N + i] = t / c;
    }
    lw = o;
  }
  const wet = (x: number, y: number) => {
    const gx = clamp(x / CELL, 0, SEG - 1e-6), gy = clamp(y / CELL, 0, SEG - 1e-6), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * N + i;
    return Math.pow(10, (lw[k] * (1 - fx) + lw[k + 1] * fx) * (1 - fy) + (lw[k + N] * (1 - fx) + lw[k + N + 1] * fx) * fy) * 2.2;
  };
  // plantation blocks: rotated rectangles
  const plants: { x: number; y: number; w: number; l: number; a: number }[] = [];
  if (d.style !== 'plateau') for (let k = 0; k < (d.style === 'downs' ? 6 : 3); k++) plants.push({ x: 150 + R() * 1300, y: 150 + R() * 1300, w: 70 + R() * 90, l: 120 + R() * 160, a: R() * 3.14 });
  const village = d.style === 'pines' ? { x: 1150 + R() * 200, y: 1150 + R() * 200 } : d.style === 'plateau' ? { x: 300 + R() * 200, y: 1250 + R() * 150 } : { x: 1300, y: 300 };
  for (let j = 0; j < VG; j++) for (let i = 0; i < VG; i++) {
    const x = (i + 0.5) * VC, y = (j + 0.5) * VC, hh = heightAt(A, x, y), sl = slopeF(x, y), w = wet(x, y), k = j * VG + i;
    const n1 = fbm(x / 140, y / 140, d.seed + 11, 3), n2 = fbm(x / 55, y / 55, d.seed + 12, 3);
    let v: number;
    if (hh < lake && Math.hypot((x - 950) / 220, (y - 620) / 150) < 1.15) v = V.WATER;
    else if (w > 60 && sl < 0.06 + (n2 - 0.5) * 0.05) v = V.MARSH;
    else if (d.style === 'downs') {
      // shola in the folds, grass on the tops
      const fold = Math.log10(w + 1) * 0.55 + (n1 - 0.5) * 1.2 + sl * 0.8;
      v = fold > 1.22 ? V.FIGHT : fold > 1.02 ? V.WALK : fold > 0.82 ? V.SLOW : fold > 0.66 ? V.FOREST : n2 > 0.63 ? V.ROUGH : V.OPEN;
    } else if (d.style === 'pines') {
      v = n1 > 0.66 ? V.OPEN : n2 > 0.66 ? V.SLOW : n2 > 0.72 && sl > 0.35 ? V.WALK : sl > 0.62 && n1 < 0.45 ? V.ROCKY : V.FOREST;
      if (w > 90 && n2 > 0.45) v = V.WALK;
    } else {
      const top = hh > d.base + d.relief * 0.82;
      v = top ? (n2 > 0.62 ? V.SLOW : n1 > 0.55 ? V.ROUGH : sl > 0.2 ? V.ROCKY : V.OPEN) : w > 70 ? V.FIGHT : n1 > 0.52 ? V.WALK : V.SLOW;
    }
    for (const p of plants) {
      const dx = x - p.x, dy = y - p.y, u = dx * Math.cos(p.a) + dy * Math.sin(p.a), t = -dx * Math.sin(p.a) + dy * Math.cos(p.a);
      if (Math.abs(u) < p.l / 2 && Math.abs(t) < p.w / 2 && v !== V.WATER && v !== V.MARSH) v = d.style === 'downs' && p === plants[0] ? V.CULT : V.PLANT;
    }
    if (Math.hypot(x - village.x, y - village.y) < 95 + 50 * fbm(x / 40, y / 40, d.seed + 13, 2) && v !== V.WATER) v = d.style === 'pines' ? (sl < 0.4 ? V.ROUGH : v) : V.OPEN;
    veg[k] = v;
    if (v === V.WATER) block[k] = 1;
  }
  // cliffs: very steep ground becomes impassable rock
  const cliffs: [number, number][][] = [];
  for (let j = 0; j < VG; j += 1) for (let i = 0; i < VG; i++) {
    const x = (i + 0.5) * VC, y = (j + 0.5) * VC;
    if (slopeF(x, y) > 1.05) { block[j * VG + i] = 1; veg[j * VG + i] = V.ROCKY; }
  }
  // trace cliff edges as short line segments along the top of each steep run
  for (let j = 2; j < SEG - 2; j++) for (let i = 2; i < SEG - 2; i++) {
    const x = i * CELL, y = j * CELL, s = gsl[j * N + i];
    if (s > 1.05) {
      const gx = heightAt(A, x + 2, y) - heightAt(A, x - 2, y), gy = heightAt(A, x, y + 2) - heightAt(A, x, y - 2), gl = Math.hypot(gx, gy) || 1;
      if (slopeF(x + (gx / gl) * 6, y + (gy / gl) * 6) > 1.05) continue;
      cliffs.push([[x - (gy / gl) * 2.6, y + (gx / gl) * 2.6], [x + (gy / gl) * 2.6, y - (gx / gl) * 2.6]]);
    }
  }
  for (const c of cliffs) lines.push({ kind: 'cliff', pts: c });
  // streams block nothing but slow you: mark wide ones as marshy banks
  // boulders on rocky or steep ground
  for (let k = 0; k < (d.style === 'downs' ? 30 : 80); k++) {
    let x = 0, y = 0, ok = false;
    for (let t = 0; t < 30 && !ok; t++) { x = 40 + R() * (WORLD - 80); y = 40 + R() * (WORLD - 80); const s = slopeAt(A, x, y), v = vegAt(A, x, y); ok = !blockedAt(A, x, y) && v !== V.MARSH && (s > 0.18 || v === V.ROCKY || d.style === 'downs'); }
    if (!ok) continue;
    const r = 0.8 + R() * 1.6;
    features.push({ kind: 'boulder', x, y, r, h: r * 1.3 });
    const i = Math.floor(x / VC), j = Math.floor(y / VC), rr = Math.ceil(r / VC);
    for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) if (di * di + dj * dj <= rr * rr && i + di >= 0 && j + dj >= 0 && i + di < VG && j + dj < VG) block[(j + dj) * VG + i + di] = 1;
  }
  // a few buildings in the village
  for (let k = 0; k < (d.style === 'pines' ? 9 : 4); k++) {
    const x = village.x + (R() - 0.5) * 170, y = village.y + (R() - 0.5) * 170;
    if (blockedAt(A, x, y) || slopeAt(A, x, y) > 0.45) continue;
    const r = 4 + R() * 4;
    features.push({ kind: 'building', x, y, r, h: 4 + R() * 3 });
    for (let dy = -r; dy <= r; dy += VC) for (let dx = -r; dx <= r; dx += VC) { const k2 = vIdx(x + dx, y + dy); block[k2] = 1; veg[k2] = V.BUILT; }
  }

  // paths: A* across the land between pairs of points, preferring gentle ground; tracks are wider
  const PG = 160, PC = WORLD / PG, pcost = new Float32Array(PG * PG);
  for (let j = 0; j < PG; j++) for (let i = 0; i < PG; i++) {
    const x = (i + 0.5) * PC, y = (j + 0.5) * PC, s = slopeF(x, y);
    pcost[j * PG + i] = blockedAt(A, x, y) ? 1e6 : 1 + 30 * s * s + (vegAt(A, x, y) === V.MARSH ? 8 : 0) + (vegAt(A, x, y) === V.FIGHT ? 3 : 0);
  }
  const route = (ax: number, ay: number, bx: number, by: number) => astar(pcost, PG, PG, Math.floor(ax / PC), Math.floor(ay / PC), Math.floor(bx / PC), Math.floor(by / PC), (k) => pcost[k] > 1e5);
  const edge = () => { const s = Math.floor(R() * 4), t = 40 + R() * (WORLD - 80); return s === 0 ? [t, 15] : s === 1 ? [WORLD - 15, t] : s === 2 ? [t, WORLD - 15] : [15, t]; };
  const ends: [number, number][] = [[village.x, village.y]];
  const nPath = d.style === 'downs' ? 13 : 11;
  for (let k = 0; k < nPath; k++) {
    const a = k < 3 ? edge() : ends[Math.floor(R() * ends.length)];
    const b = k < 2 ? edge() : [100 + R() * (WORLD - 200), 100 + R() * (WORLD - 200)];
    const cells = route(a[0], a[1], b[0], b[1]);
    if (!cells || cells.length < 6) continue;
    const pts = smoothLine(cells.map((c) => [((c % PG) + 0.5) * PC, (Math.floor(c / PG) + 0.5) * PC] as [number, number]));
    const kind: Line['kind'] = k < 2 ? 'track' : 'path';
    lines.push({ kind, pts });
    ends.push(pts[Math.floor(pts.length / 2)], pts[pts.length - 1]);
    // stamp onto the 2 m grid
    const w = kind === 'track' ? 2.4 : 1.2;
    for (let q = 0; q < pts.length - 1; q++) {
      const [x0, y0] = pts[q], [x1, y1] = pts[q + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1);
      for (let s2 = 0; s2 <= n; s2++) {
        const x = x0 + ((x1 - x0) * s2) / n, y = y0 + ((y1 - y0) * s2) / n;
        for (let dy = -w; dy <= w; dy += VC) for (let dx = -w; dx <= w; dx += VC) { const k2 = vIdx(x + dx, y + dy); if (!block[k2]) path[k2] = Math.max(path[k2], kind === 'track' ? 2 : 1) as 1 | 2; }
      }
    }
  }
  // stream crossings: where a path meets a stream, the stream is fordable; elsewhere streams just slow
  // path junctions and bends become features
  const pathLines = lines.filter((l) => l.kind === 'path' || l.kind === 'track');
  for (let a = 0; a < pathLines.length; a++) for (let b = a + 1; b < pathLines.length; b++) {
    const hit = crossing(pathLines[a].pts, pathLines[b].pts);
    if (hit) features.push({ kind: 'junction', x: hit[0], y: hit[1], r: 3, h: 0 });
  }
  for (const l of pathLines) for (let q = 2; q < l.pts.length - 2; q += 3) {
    const [ax, ay] = l.pts[q - 2], [bx, by] = l.pts[q], [cx, cy] = l.pts[q + 2];
    const t = Math.abs(Math.atan2(cy - by, cx - bx) - Math.atan2(by - ay, bx - ax));
    if (t > 0.8 && t < 5.4) features.push({ kind: 'bend', x: bx, y: by, r: 3, h: 0 });
  }
  // stream junctions and marsh edges
  for (const l of lines.filter((l) => l.kind === 'stream')) { const [x, y] = l.pts[l.pts.length - 1]; if (!blockedAt(A, x, y)) features.push({ kind: 'stream', x, y, r: 3, h: 0 }); }
  for (let k = 0; k < 400; k++) {
    const x = 40 + R() * (WORLD - 80), y = 40 + R() * (WORLD - 80);
    if (vegAt(A, x, y) === V.MARSH && vegAt(A, x + 8, y) !== V.MARSH && !blockedAt(A, x + 8, y)) features.push({ kind: 'marsh', x: x + 6, y, r: 4, h: 0 });
    if (features.filter((f) => f.kind === 'marsh').length > 14) break;
  }
  // knoll tops sit on whatever ground is there; drop ones that ended in water or under cliffs
  A.features = features.filter((f) => !blockedAt(A, f.x, f.y) || f.kind === 'boulder' || f.kind === 'building');
  for (const f of A.features) f.h = f.h || heightAt(A, f.x, f.y);
  const region = new Int32Array(PG * PG).fill(-1);
  for (let k0 = 0, id = 0; k0 < PG * PG; k0++) {
    if (region[k0] >= 0 || pcost[k0] > 1e5) continue;
    const st = [k0]; region[k0] = id;
    while (st.length) { const k = st.pop()!, x = k % PG, y = Math.floor(k / PG); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, q = ny * PG + nx; if (nx >= 0 && ny >= 0 && nx < PG && ny < PG && region[q] < 0 && pcost[q] < 1e5) { region[q] = id; st.push(q); } } }
    id++;
  }
  const reg = (x: number, y: number) => region[clamp(Math.floor(y / PC), 0, PG - 1) * PG + clamp(Math.floor(x / PC), 0, PG - 1)];
  A.courses = makeCourses(A, R, (ax, ay, bx, by) => reg(ax, ay) >= 0 && reg(ax, ay) === reg(bx, by));
  cache.set(d.id, A);
  return A;
}

function smoothLine(p: [number, number][]) {
  let q = p;
  for (let it = 0; it < 3; it++) q = q.map((v, i) => (i === 0 || i === q.length - 1 ? v : [(q[i - 1][0] + v[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + v[1] * 2 + q[i + 1][1]) / 4] as [number, number]));
  return q;
}
function crossing(a: [number, number][], b: [number, number][]): [number, number] | null {
  for (let i = 0; i < a.length - 1; i += 1) for (let j = 0; j < b.length - 1; j += 1) {
    const [x1, y1] = a[i], [x2, y2] = a[i + 1], [x3, y3] = b[j], [x4, y4] = b[j + 1];
    const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den, u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
    if (t > 0 && t < 1 && u > 0 && u < 1) return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  }
  return null;
}

/** A* on a cost grid (cost = time per cell), 8-connected */
export function astar(cost: Float32Array, W: number, H: number, sx: number, sy: number, tx: number, ty: number, blocked: (k: number) => boolean, minCost = 1) {
  sx = clamp(sx, 0, W - 1); sy = clamp(sy, 0, H - 1); tx = clamp(tx, 0, W - 1); ty = clamp(ty, 0, H - 1);
  const S = sy * W + sx, T = ty * W + tx, g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1);
  const heap: number[] = [], f: number[] = [];
  const push = (k: number, v: number) => { heap.push(k); f.push(v); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[p] <= f[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [f[p], f[i]] = [f[i], f[p]]; i = p; } };
  const pop = () => { const k = heap[0], lk = heap.pop()!, lf = f.pop()!; if (heap.length) { heap[0] = lk; f[0] = lf; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && f[l] < f[m]) m = l; if (r < heap.length && f[r] < f[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [f[m], f[i]] = [f[i], f[m]]; i = m; } } return k; };
  const hh = (k: number) => Math.hypot((k % W) - tx, Math.floor(k / W) - ty) * minCost;
  g[S] = 0; push(S, hh(S));
  const closed = new Uint8Array(W * H);
  while (heap.length) {
    const k = pop();
    if (k === T) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const x = k % W, y = Math.floor(k / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const q = ny * W + nx;
      if (closed[q] || blocked(q)) continue;
      const step = (dx && dy ? Math.SQRT2 : 1) * (cost[k] + cost[q]) / 2, ng = g[k] + step;
      if (ng < g[q]) { g[q] = ng; from[q] = k; push(q, ng + hh(q)); }
    }
  }
  if (from[T] < 0 && S !== T) return null;
  const out: number[] = [];
  for (let k = T; k >= 0; k = from[k]) { out.push(k); if (k === S) break; }
  return out.reverse();
}

// ------------------------------------------------------------------ courses
const SIDES = ['north', 'east', 'south', 'west'];
const DESC: Record<Feature['kind'], string> = { knoll: 'Knoll, top', pit: 'Pit', boulder: 'Boulder', junction: 'Path junction', bend: 'Path bend', stream: 'Stream junction', marsh: 'Marsh, edge', cliff: 'Cliff, foot', building: 'Building, corner', clearing: 'Clearing', thicket: 'Thicket, edge' };
function makeCourses(A: Area, R: () => number, reach: (ax: number, ay: number, bx: number, by: number) => boolean): Course[] {
  const out: Course[] = [];
  const specs: [string, number, number, number][] = [['Short', 5, 150, 330], ['Medium', 8, 170, 380], ['Long', 11, 190, 430]];
  const usable = A.features.filter((f) => f.x > 60 && f.y > 60 && f.x < WORLD - 60 && f.y < WORLD - 60 && f.kind !== 'building');
  // the start is on a path near the middle of the map
  const junctions = usable.filter((f) => f.kind === 'junction' || f.kind === 'bend').sort((a, b) => Math.hypot(a.x - 800, a.y - 800) - Math.hypot(b.x - 800, b.y - 800));
  const st: [number, number] = junctions.length ? [junctions[0].x, junctions[0].y] : [800, 800];
  let code = 31;
  for (const [name, n, lo, hi] of specs) {
    let best: Course | null = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const ctl: Control[] = [];
      let px = st[0], py = st[1], len = 0;
      const used = new Set<Feature>();
      for (let c = 0; c < n; c++) {
        let cand = usable.filter((f) => { const d = Math.hypot(f.x - px, f.y - py); return !used.has(f) && d > lo && d < hi && Math.hypot(f.x - st[0], f.y - st[1]) > 90 && ctl.every((q) => Math.hypot(q.x - f.x, q.y - f.y) > 60); });
        if (!cand.length) break;
        // later controls drift back towards the start so the course finishes nearby
        const toStart = c > n - 3;
        cand.sort((a, b) => (toStart ? Math.hypot(a.x - st[0], a.y - st[1]) - Math.hypot(b.x - st[0], b.y - st[1]) : 0) + (R() - 0.5) * 300);
        cand = cand.slice(0, 6).filter((f) => reach(px, py, f.x, f.y));
        if (!cand.length) break;
        const f = cand[0];
        used.add(f);
        const side = SIDES[Math.floor(R() * 4)], solid = f.kind === 'boulder' || f.kind === 'building';
        const [ux, uy] = side === 'north' ? [0, -1] : side === 'east' ? [1, 0] : side === 'south' ? [0, 1] : [-1, 0];
        let off = solid ? f.r + 2.4 : 0;
        while (solid && off < f.r + 9 && blockedAt(A, f.x + ux * off, f.y + uy * off)) off += 1;
        if (blockedAt(A, f.x + ux * off, f.y + uy * off)) { used.add(f); c--; continue; }
        ctl.push({ x: f.x + ux * off, y: f.y + uy * off, code: 0, desc: DESC[f.kind] + (solid ? `, ${side} side` : ''), side });
        len += Math.hypot(f.x - px, f.y - py); px = f.x; py = f.y;
      }
      if (ctl.length < n) continue;
      len += Math.hypot(px - st[0], py - st[1]);
      const fin = Math.hypot(px - st[0], py - st[1]);
      if (!best || fin < Math.hypot(best.controls[best.controls.length - 1].x - st[0], best.controls[best.controls.length - 1].y - st[1])) best = { name, start: st, finish: [st[0] + 25, st[1] + 10], controls: ctl, length: len, climb: 0 };
      if (fin < 260) break;
    }
    if (!best) continue;
    best.controls.forEach((c) => { c.code = code++; });
    let climb = 0, pz = heightAt(A, st[0], st[1]);
    for (const c of [...best.controls, { x: best.finish[0], y: best.finish[1] }]) { const z = heightAt(A, c.x, c.y); climb += Math.max(0, z - pz); pz = z; }
    best.climb = Math.round(climb / 5) * 5;
    // the finish sits close to the last control if that is far from the start
    const last = best.controls[best.controls.length - 1];
    if (Math.hypot(last.x - st[0], last.y - st[1]) > 300) best.finish = [last.x + 40, last.y + 30];
    for (let t = 0; t < 20 && blockedAt(A, best.finish[0], best.finish[1]); t++) best.finish = [best.finish[0] + 6, best.finish[1] + 4];
    out.push(best);
  }
  return out;
}

// ------------------------------------------------------------------ route finding for the rival runners
export interface Router { cost: Float32Array; W: number; C: number }
export function router(A: Area): Router {
  const C = 4, W = WORLD / C, cost = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) * C, y = (j + 0.5) * C;
    // a direction-free speed: average uphill and downhill
    const v = (speedAt(A, x, y, 1, 0) + speedAt(A, x, y, -1, 0) + speedAt(A, x, y, 0, 1) + speedAt(A, x, y, 0, -1)) / 4;
    cost[j * W + i] = v > 0.05 ? C / v : 1e6;
  }
  return { cost, W, C };
}
/** fastest route between two points: the polyline and its time in seconds */
export function fastest(rt: Router, ax: number, ay: number, bx: number, by: number) {
  const { cost, W, C } = rt;
  // step off anything solid (a control beside a boulder sits right against it)
  const free = (x: number, y: number) => {
    let i = clamp(Math.floor(x / C), 0, W - 1), j = clamp(Math.floor(y / C), 0, W - 1);
    for (let r = 0; r < 6 && cost[j * W + i] > 1e5; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const q = clamp(j + dj, 0, W - 1) * W + clamp(i + di, 0, W - 1); if (cost[q] < 1e5) { i = q % W; j = Math.floor(q / W); r = 9; dj = di = 99; } }
    return [i, j];
  };
  const [si, sj] = free(ax, ay), [ti, tj] = free(bx, by);
  const cells = astar(cost, W, W, si, sj, ti, tj, (k) => cost[k] > 1e5, C / 6.6);
  if (!cells) return { pts: [[ax, ay], [bx, by]] as [number, number][], time: Math.hypot(bx - ax, by - ay) / 2 };
  let time = 0;
  for (let k = 1; k < cells.length; k++) { const a = cells[k - 1], b = cells[k], diag = a % W !== b % W && Math.floor(a / W) !== Math.floor(b / W); time += ((cost[a] + cost[b]) / 2) * (diag ? Math.SQRT2 : 1); }
  return { pts: cells.map((c) => [((c % W) + 0.5) * C, (Math.floor(c / W) + 0.5) * C] as [number, number]), time };
}
