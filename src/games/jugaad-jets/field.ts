/** The solid world of a map as a signed-distance field: for any point, how far the nearest wall is
 *  (negative inside it) and which way is out. One structure answers everything the game asks —
 *  robots pushed out of walls, shots marched to where they hit, lines of sight, and the grid the
 *  computer players find their way on. */

export type Pt = [number, number];
export type Poly = Pt[];
/** a thin ledge you can fly up through, stand on and drop off (planks, clotheslines, bridges) */
export interface Plank { x1: number; y1: number; x2: number; y2: number; kind?: 'wood' | 'rope' | 'iron' | 'stone' | 'awning' }

export const CELL = 8;
/** distances are only kept near walls; anything further than this reads as FAR */
export const FAR = 64;

export interface Field { w: number; h: number; nx: number; ny: number; d: Float32Array }

/** add (or carve out) a polygon into a coarse inside/outside map by scanline */
function fill(inside: Uint8Array, nx: number, ny: number, p: Poly, v: 0 | 1) {
  let y0 = Infinity, y1 = -Infinity;
  for (const [, y] of p) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const xs: number[] = [];
  for (let j = Math.max(0, Math.ceil(y0 / CELL)); j < ny && j * CELL <= y1; j++) {
    const y = j * CELL + 1e-3;
    xs.length = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k] / CELL)); i < nx && i * CELL <= xs[k + 1]; i++) inside[j * nx + i] = v;
  }
}

/** solids are added first, then holes are carved out, then late solids go on top (furniture in rooms).
 *  The sides and the floor of the map are solid; the sky is open. */
export function buildField(w: number, h: number, solids: Poly[], holes: Poly[] = [], late: Poly[] = []): Field {
  const nx = Math.ceil(w / CELL) + 1, ny = Math.ceil(h / CELL) + 1, n = nx * ny;
  const inside = new Uint8Array(n);
  for (const p of solids) fill(inside, nx, ny, p, 1);
  for (const p of holes) fill(inside, nx, ny, p, 0);
  for (const p of late) fill(inside, nx, ny, p, 1);
  // exact distances to every edge close by; edges buried inside another solid are left out, so the
  // field stays right where polygons overlap
  const d = new Float32Array(n).fill(FAR);
  const at = (x: number, y: number) => { const i = Math.round(x / CELL), j = Math.round(y / CELL); return i < 0 || j < 0 || i >= nx || j >= ny ? 1 : inside[j * nx + i]; };
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - FAR) / CELL)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + FAR) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - FAR) / CELL)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + FAR) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i * CELL - ax, py = j * CELL - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2)), ex = px - dx * t, ey = py - dy * t, q = Math.sqrt(ex * ex + ey * ey), k = j * nx + i;
      if (q < d[k]) d[k] = q;
    }
  };
  const trace = (p: Poly) => {
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      // cut into short pieces and keep those with air on exactly one side
      const parts = Math.max(1, Math.round(L / 24)), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      let from = -1;
      for (let k = 0; k <= parts; k++) {
        let real = false;
        if (k < parts) {
          const t = ((k + 0.5) / parts) * L, mx = a[0] + ux * t, my = a[1] + uy * t;
          real = at(mx - uy * 7, my + ux * 7) !== at(mx + uy * 7, my - ux * 7);
        }
        if (real && from < 0) from = k;
        if (!real && from >= 0) { edge(a[0] + (ux * L * from) / parts, a[1] + (uy * L * from) / parts, a[0] + (ux * L * k) / parts, a[1] + (uy * L * k) / parts); from = -1; }
      }
    }
  };
  for (const p of solids) trace(p);
  for (const p of holes) trace(p);
  for (const p of late) trace(p);
  for (let k = 0; k < n; k++) if (inside[k]) d[k] = -d[k];
  return { w, h, nx, ny, d };
}

/** signed distance to the nearest wall */
export function dist(f: Field, x: number, y: number): number {
  // outside the map: the sides and the floor are solid, the sky is not
  const edge = Math.min(x, f.w - x, f.h - y);
  if (edge < 0) return edge;
  const fx = x / CELL, fy = Math.max(0, y) / CELL;
  let i = fx | 0, j = fy | 0;
  if (i > f.nx - 2) i = f.nx - 2;
  if (j > f.ny - 2) j = f.ny - 2;
  const u = fx - i, v = fy - j, k = j * f.nx + i, d = f.d;
  const q = (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + f.nx] * (1 - u) + d[k + f.nx + 1] * u) * v;
  return edge < q ? edge : q;
}

/** the way out of the nearest wall (unit vector) */
export function normal(f: Field, x: number, y: number): Pt {
  const e = 3, dx = dist(f, x + e, y) - dist(f, x - e, y), dy = dist(f, x, y + e) - dist(f, x, y - e), L = Math.hypot(dx, dy);
  return L < 1e-6 ? [0, -1] : [dx / L, dy / L];
}

/** march from (x0, y0) towards (x1, y1); returns how far along (0…1) a ball of radius r gets */
export function cast(f: Field, x0: number, y0: number, x1: number, y1: number, r = 0): number {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
  if (L < 1e-6) return 1;
  let t = 0;
  for (let n = 0; n < 200; n++) {
    const q = dist(f, x0 + (dx * t) / L, y0 + (dy * t) / L) - r;
    if (q < 0.6) return Math.min(1, t / L);
    t += Math.max(1.2, q);
    if (t >= L) return 1;
  }
  return t / L;
}
export const clear = (f: Field, x0: number, y0: number, x1: number, y1: number, r = 0) => cast(f, x0, y0, x1, y1, r) >= 1;

// ------------------------------------------------------------------ finding the way
/** a coarse grid of places a robot fits, for the computer players */
export const NAV = 40;
export interface Nav { nx: number; ny: number; open: Uint8Array; /** how high each cell hangs above something to stand on */ hang: Float32Array; g: Float32Array; from: Int32Array; stamp: Int32Array; run: number; heap: Int32Array; key: Float32Array }

export function buildNav(f: Field, planks: Plank[]): Nav {
  const nx = Math.ceil(f.w / NAV), ny = Math.ceil(f.h / NAV), n = nx * ny, open = new Uint8Array(n), hang = new Float32Array(n);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * NAV, y = (j + 0.5) * NAV;
    open[j * nx + i] = y > 20 && dist(f, x, y - 10) > 13 && dist(f, x, y + 10) > 13 ? 1 : 0;
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i + 0.5) * NAV, y = (j + 0.5) * NAV;
    let down = cast(f, x, y, x, f.h, 6) * (f.h - y);
    for (const p of planks) if (x >= p.x1 && x <= p.x2) { const py = p.y1 + ((x - p.x1) / (p.x2 - p.x1 || 1)) * (p.y2 - p.y1); if (py >= y && py - y < down) down = py - y; }
    hang[j * nx + i] = down;
  }
  return { nx, ny, open, hang, g: new Float32Array(n), from: new Int32Array(n), stamp: new Int32Array(n), run: 0, heap: new Int32Array(n * 4), key: new Float32Array(n * 4) };
}

/** the open cell nearest to a point (−1 if there is none within a few cells) */
export function cellOf(nav: Nav, x: number, y: number): number {
  const ci = Math.max(0, Math.min(nav.nx - 1, Math.floor(x / NAV))), cj = Math.max(0, Math.min(nav.ny - 1, Math.floor(y / NAV)));
  if (nav.open[cj * nav.nx + ci]) return cj * nav.nx + ci;
  let best = -1, bd = Infinity;
  for (let R = 1; R <= 4 && best < 0; R++) for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
    if (i < 0 || j < 0 || i >= nav.nx || j >= nav.ny || !nav.open[j * nav.nx + i]) continue;
    const q = Math.hypot((i + 0.5) * NAV - x, (j + 0.5) * NAV - y);
    if (q < bd) { bd = q; best = j * nav.nx + i; }
  }
  return best;
}

const STEP: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 0.8], [0, -1, 1.45], [1, 1, 1.25], [-1, 1, 1.25], [1, -1, 1.9], [-1, -1, 1.9]];

/** A* over the grid: a list of points from start to goal, or null when there is no way. Flying is
 *  possible everywhere, but steam runs out, so cells far above any ledge cost more. */
export function findPath(nav: Nav, x0: number, y0: number, x1: number, y1: number, avoid?: (x: number, y: number) => number): Pt[] | null {
  const s = cellOf(nav, x0, y0), e = cellOf(nav, x1, y1), { nx, ny, open, hang, g, from, stamp, heap, key } = nav;
  if (s < 0 || e < 0) return null;
  if (s === e) return [[x1, y1]];
  const run = ++nav.run, ex = e % nx, ey = (e / nx) | 0;
  let n = 0;
  const h = (c: number) => { const dx = Math.abs((c % nx) - ex), dy = ((c / nx) | 0) - ey, ady = Math.abs(dy); return Math.max(dx, ady) * 0.9 + Math.min(dx, ady) * 0.3 + (dy > 0 ? dy * 0.35 : 0); };
  const push = (c: number, k: number) => {
    if (n >= heap.length) return;
    let i = n++;
    while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; }
    heap[i] = c; key[i] = k;
  };
  const pop = () => {
    const top = heap[0], c = heap[--n], k = key[n];
    let i = 0;
    for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && key[q + 1] < key[q]) q++; if (key[q] >= k) break; heap[i] = heap[q]; key[i] = key[q]; i = q; }
    heap[i] = c; key[i] = k;
    return top;
  };
  g[s] = 0; from[s] = -1; stamp[s] = run;
  push(s, h(s));
  let found = false;
  for (let guard = 0; n > 0 && guard < 20000; guard++) {
    const c = pop();
    if (c === e) { found = true; break; }
    const ci = c % nx, cj = (c / nx) | 0;
    for (const [dx, dy, w] of STEP) {
      const i = ci + dx, j = cj + dy;
      if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
      const q = j * nx + i;
      if (!open[q] || (dx && dy && (!open[cj * nx + i] || !open[j * nx + ci]))) continue;
      let cost = w * (1 + Math.min(1, hang[q] / 700) * 0.7);
      if (avoid) cost += avoid((i + 0.5) * NAV, (j + 0.5) * NAV);
      const ng = g[c] + cost;
      if (stamp[q] === run && g[q] <= ng) continue;
      stamp[q] = run; g[q] = ng; from[q] = c;
      push(q, ng + h(q));
    }
  }
  if (!found) return null;
  const out: Pt[] = [];
  for (let c = e; c >= 0; c = from[c]) out.push([((c % nx) + 0.5) * NAV, (((c / nx) | 0) + 0.5) * NAV]);
  out.reverse();
  out[out.length - 1] = [x1, y1];
  return out;
}
export const pathCost = (nav: Nav, x: number, y: number) => { const c = cellOf(nav, x, y); return c >= 0 && nav.stamp[c] === nav.run ? nav.g[c] : Infinity; };

// ------------------------------------------------------------------ outlines for the artist
/** the outline of everything solid as polylines, solid on the left hand side as you walk along them */
export function contours(f: Field): Pt[][] {
  const { nx, ny, d } = f, seg = new Map<number, Pt[]>(), out: Pt[][] = [];
  const key = (x: number, y: number) => Math.round(x * 4) * 100003 + Math.round(y * 4);
  const lerp = (a: number, b: number) => (Math.abs(a - b) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, a / (a - b))));
  const add = (a: Pt, b: Pt) => { seg.set(key(a[0], a[1]), [a, b]); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i, a = d[k], b = d[k + 1], c = d[k + nx + 1], e = d[k + nx];
    const m = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (e < 0 ? 8 : 0);
    if (m === 0 || m === 15) continue;
    const x = i * CELL, y = j * CELL;
    const T: Pt = [x + lerp(a, b) * CELL, y], Rr: Pt = [x + CELL, y + lerp(b, c) * CELL], B: Pt = [x + lerp(e, c) * CELL, y + CELL], L: Pt = [x, y + lerp(a, e) * CELL];
    switch (m) {
      case 1: add(T, L); break; case 2: add(Rr, T); break; case 3: add(Rr, L); break; case 4: add(B, Rr); break;
      case 5: add(T, Rr); add(B, L); break; case 6: add(B, T); break; case 7: add(B, L); break; case 8: add(L, B); break;
      case 9: add(T, B); break; case 10: add(L, T); add(Rr, B); break; case 11: add(Rr, B); break; case 12: add(L, Rr); break;
      case 13: add(T, Rr); break; case 14: add(L, T); break;
    }
  }
  while (seg.size) {
    const first = seg.values().next().value as Pt[], line: Pt[] = [first[0]];
    let cur: Pt[] | undefined = first, guard = 0;
    while (cur && guard++ < 100000) { seg.delete(key(cur[0][0], cur[0][1])); line.push(cur[1]); cur = seg.get(key(cur[1][0], cur[1][1])); }
    if (line.length > 3) out.push(line);
  }
  return out;
}
