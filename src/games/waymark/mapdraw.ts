/** The orienteering map, drawn the way ISOM maps are: white runnable forest, yellow open land, greens for
 *  thicker vegetation, blue water and marsh, brown contours every 5 m, black paths, cliffs, boulders and
 *  buildings, magnetic-north lines, and the course in purple on top. */
import { CELL, N, SEG, V, VC, VG, WORLD, type Area, type Course } from './terrain';

export const PURPLE = '#c8379a';
const FILL: string[] = [];
FILL[V.OPEN] = '#ffba35'; FILL[V.ROUGH] = '#ffde9c'; FILL[V.FOREST] = '#ffffff'; FILL[V.SLOW] = '#c5ffb9'; FILL[V.WALK] = '#8bff74'; FILL[V.FIGHT] = '#3dd917';
FILL[V.MARSH] = '#ffffff'; FILL[V.WATER] = '#73d4ff'; FILL[V.PLANT] = '#ffffff'; FILL[V.CULT] = '#ffde9c'; FILL[V.ROCKY] = '#ffffff'; FILL[V.BUILT] = '#9a9a9a';
const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const FILL_RGB = FILL.map(rgb);

/** the base map (without the course) at `s` pixels per metre */
export function drawBase(A: Area, s = 1): HTMLCanvasElement {
  const W = Math.round(WORLD * s), c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(W, W), d = img.data;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / s, y = (j + 0.5) / s, k = Math.min(VG - 1, Math.floor(y / VC)) * VG + Math.min(VG - 1, Math.floor(x / VC)), v = A.veg[k];
    let col = FILL_RGB[v];
    if (v === V.MARSH && j % 4 === 0 && (i + (j >> 2) * 3) % 9 < 6) col = [0, 140, 230];
    if (v === V.PLANT && i % 5 === 0 && j % 5 === 0) col = [60, 200, 40];
    if (v === V.CULT && (i + j) % 6 < 2) col = [120, 200, 80];
    if (v === V.ROCKY && ((i * 7 + j * 13) % 23 === 0)) col = [30, 30, 30];
    const o = (j * W + i) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.scale(s, s);
  // the edge of the lake
  if (A.lake > -1e8) {
    g.strokeStyle = '#111'; g.lineWidth = 1.1;
    contour(A, A.lake, (pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); g.lineTo(pts[2], pts[3]); g.stroke(); });
  }
  // contours: 5 m, every fifth thicker
  let lo = 1e9, hi = -1e9;
  for (const v of A.h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  g.strokeStyle = '#c55a11'; g.lineCap = 'round';
  for (let lv = Math.ceil(lo / 5) * 5; lv < hi; lv += 5) {
    g.lineWidth = lv % 25 === 0 ? 1.15 : 0.6;
    g.beginPath();
    contour(A, lv, (p) => { g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); });
    g.stroke();
  }
  // knolls and pits
  for (const f of A.features) {
    if (f.kind === 'knoll') { g.fillStyle = '#c55a11'; g.beginPath(); g.ellipse(f.x, f.y, 2.6, 2.1, 0, 0, 7); g.fill(); }
    if (f.kind === 'pit') { g.strokeStyle = '#c55a11'; g.lineWidth = 1; g.beginPath(); g.moveTo(f.x - 2.6, f.y - 2); g.lineTo(f.x, f.y + 2.2); g.lineTo(f.x + 2.6, f.y - 2); g.stroke(); }
  }
  // water
  g.strokeStyle = '#0a8fe0'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const l of A.lines) if (l.kind === 'stream') { g.lineWidth = 1.2; poly(g, l.pts); }
  // paths and tracks
  g.strokeStyle = '#111';
  for (const l of A.lines) {
    if (l.kind === 'track') { g.setLineDash([]); g.lineWidth = 1.5; poly(g, l.pts); }
    if (l.kind === 'path') { g.setLineDash([6, 2.4]); g.lineWidth = 1.05; poly(g, l.pts); }
  }
  g.setLineDash([]);
  // cliffs, boulders, buildings
  g.strokeStyle = '#111'; g.lineWidth = 1.6; g.beginPath();
  for (const l of A.lines) if (l.kind === 'cliff') { g.moveTo(l.pts[0][0], l.pts[0][1]); g.lineTo(l.pts[1][0], l.pts[1][1]); }
  g.stroke();
  for (const f of A.features) {
    if (f.kind === 'boulder') { g.fillStyle = '#111'; g.beginPath(); g.arc(f.x, f.y, f.r > 1.8 ? 2.4 : 1.7, 0, 7); g.fill(); }
    if (f.kind === 'building') { g.fillStyle = '#222'; g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  }
  // magnetic north lines
  g.strokeStyle = 'rgba(10,120,220,0.7)'; g.lineWidth = 0.7;
  for (let x = 120; x < WORLD; x += 250) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD); g.stroke(); }
  return c;
}
function poly(g: CanvasRenderingContext2D, pts: [number, number][]) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
/** marching squares on the 5 m grid */
function contour(A: Area, lv: number, seg: (p: number[]) => void) {
  const H = A.h;
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
    const a = H[j * N + i] - lv, b = H[j * N + i + 1] - lv, c = H[(j + 1) * N + i + 1] - lv, d = H[(j + 1) * N + i] - lv;
    const idx = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const x = i * CELL, y = j * CELL;
    const top = [x + (a / (a - b)) * CELL, y], right = [x + CELL, y + (b / (b - c)) * CELL], bot = [x + (d / (d - c)) * CELL, y + CELL], left = [x, y + (a / (a - d)) * CELL];
    const L = (p: number[], q: number[]) => seg([p[0], p[1], q[0], q[1]]);
    switch (idx) {
      case 1: case 14: L(left, bot); break;
      case 2: case 13: L(bot, right); break;
      case 3: case 12: L(left, right); break;
      case 4: case 11: L(top, right); break;
      case 5: L(left, top); L(bot, right); break;
      case 6: case 9: L(top, bot); break;
      case 7: case 8: L(left, top); break;
      case 10: L(top, right); L(left, bot); break;
    }
  }
}

export const RING = 24;
/** the course overprint: start triangle, numbered circles joined by lines, double finish circle */
export function drawCourse(g: CanvasRenderingContext2D, c: Course, s: number, punched: number) {
  g.save(); g.scale(s, s);
  g.strokeStyle = PURPLE; g.fillStyle = PURPLE; g.lineWidth = 1.6; g.lineJoin = 'round';
  const pts: [number, number][] = [c.start, ...c.controls.map((q) => [q.x, q.y] as [number, number]), c.finish];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], d = Math.hypot(bx - ax, by - ay);
    if (d < RING * 2.2) continue;
    const ra = k === 0 ? RING * 0.9 : RING + 2, rb = k === pts.length - 2 ? RING * 0.85 : RING + 2;
    g.globalAlpha = k < punched ? 0.35 : 1;
    g.beginPath(); g.moveTo(ax + ((bx - ax) / d) * ra, ay + ((by - ay) / d) * ra); g.lineTo(bx - ((bx - ax) / d) * rb, by - ((by - ay) / d) * rb); g.stroke();
  }
  g.globalAlpha = 1;
  // start triangle pointing at the first control
  const [sx, sy] = c.start, a = Math.atan2(c.controls[0].y - sy, c.controls[0].x - sx), T = RING * 0.95;
  g.beginPath(); for (let k = 0; k < 3; k++) { const t = a + (k * Math.PI * 2) / 3; g.lineTo(sx + Math.cos(t) * T, sy + Math.sin(t) * T); } g.closePath(); g.stroke();
  g.font = "700 22px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
  c.controls.forEach((q, k) => {
    g.globalAlpha = k < punched ? 0.4 : 1;
    g.lineWidth = k === punched ? 2.6 : 1.6;
    g.beginPath(); g.arc(q.x, q.y, RING, 0, 7); g.stroke();
    // number on the side away from the neighbours
    const prev = pts[k], next = pts[k + 2], vx = (q.x - prev[0]) / (Math.hypot(q.x - prev[0], q.y - prev[1]) || 1) + (q.x - next[0]) / (Math.hypot(q.x - next[0], q.y - next[1]) || 1), vy = (q.y - prev[1]) / (Math.hypot(q.x - prev[0], q.y - prev[1]) || 1) + (q.y - next[1]) / (Math.hypot(q.x - next[0], q.y - next[1]) || 1);
    const vl = Math.hypot(vx, vy) || 1;
    g.fillText(String(k + 1), q.x + (vx / vl) * RING * 1.7, q.y + (vy / vl) * RING * 1.7);
  });
  g.globalAlpha = 1; g.lineWidth = 1.6;
  const [fx, fy] = c.finish;
  g.beginPath(); g.arc(fx, fy, RING * 0.62, 0, 7); g.stroke(); g.beginPath(); g.arc(fx, fy, RING * 0.88, 0, 7); g.stroke();
  g.restore();
}
