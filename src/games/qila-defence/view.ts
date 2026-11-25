/** Qila Defence drawing: the land of each map (sandstone hills, a river with its bridges, red earth),
 *  the road, trees and rocks, the fort at the end of the road; towers that turn to their targets,
 *  invaders on the march, arrows, cannonballs, rockets and lightning. */
import { COLS, ENEMIES, ROWS, TOWERS, dirAt, rangeOf, type Enemy, type Game, type MapDef, type Tower, type TowerKind } from './engine';

const TAU = Math.PI * 2;
/** a rounded rectangle path, built from arcs so that older canvas engines draw it too */
function rr(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
const hash = (a: number, b: number) => { let h = Math.imul(a + 31, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const LAND = {
  desert: { base: '#d6b16f', dark: '#c49a58', light: '#e6c98f', road: '#b98a52', roadEdge: '#8f6538', rut: '#a2774a', tree: '#6a8a3a' },
  river: { base: '#74a956', dark: '#5f9445', light: '#8cc06a', road: '#c4a272', roadEdge: '#8b6d43', rut: '#ab8a5c', tree: '#2f6b2f' },
  plateau: { base: '#b9673f', dark: '#a2552f', light: '#cd7f56', road: '#d9b382', roadEdge: '#9a6b3e', rut: '#c29c6c', tree: '#4f7a33' },
};

export function background(g: Game, def: MapDef, ts: number) {
  const c = document.createElement('canvas'); c.width = Math.ceil(COLS * ts); c.height = Math.ceil(ROWS * ts);
  const x = c.getContext('2d')!, L = LAND[def.theme], W = c.width, H = c.height;
  x.fillStyle = L.base; x.fillRect(0, 0, W, H);
  // patches and grain
  for (let k = 0; k < 260; k++) { const px = hash(k, 1) * W, py = hash(k, 2) * H, r = ts * (0.4 + hash(k, 3) * 1.6); x.fillStyle = hash(k, 4) < 0.5 ? L.dark : L.light; x.globalAlpha = 0.18 + hash(k, 5) * 0.18; x.beginPath(); x.ellipse(px, py, r, r * (0.5 + hash(k, 6) * 0.5), hash(k, 7) * 3, 0, TAU); x.fill(); }
  x.globalAlpha = 1;
  for (let k = 0; k < 1400; k++) { x.fillStyle = hash(k, 9) < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.08)'; x.fillRect(hash(k, 10) * W, hash(k, 11) * H, 1.5, 1.5); }
  // the river
  for (const [wx, wy, ww, wh] of def.water) {
    const gr = x.createLinearGradient(wx * ts, 0, (wx + ww) * ts, 0); gr.addColorStop(0, '#2c6e9e'); gr.addColorStop(0.5, '#3f8fc4'); gr.addColorStop(1, '#2c6e9e');
    x.fillStyle = '#c9b48a'; x.fillRect(wx * ts - ts * 0.18, wy * ts, ww * ts + ts * 0.36, wh * ts);
    x.fillStyle = gr; x.fillRect(wx * ts, wy * ts, ww * ts, wh * ts);
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1.2;
    for (let k = 0; k < 40; k++) { const px = (wx + hash(k, 21) * ww) * ts, py = (wy + hash(k, 22) * wh) * ts; x.beginPath(); x.moveTo(px - ts * 0.2, py); x.quadraticCurveTo(px, py - ts * 0.08, px + ts * 0.2, py); x.stroke(); }
  }
  // the roads: a worn edge, the surface, two ruts
  for (const p of def.paths) {
    const pts = p.map(([a, b]) => [(a + 0.5) * ts, (b + 0.5) * ts] as const);
    const line = (w: number, col: string) => { x.strokeStyle = col; x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
    line(ts * 0.98, L.roadEdge); line(ts * 0.82, L.road);
  }
  for (const p of def.paths) for (const off of [-0.2, 0.2]) {
    x.strokeStyle = L.rut; x.lineWidth = ts * 0.05; x.beginPath();
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], vx = Math.sign(bx - ax), vy = Math.sign(by - ay), nx = -vy * off, ny = vx * off;
      x.moveTo((ax + 0.5 + nx) * ts, (ay + 0.5 + ny) * ts); x.lineTo((bx + 0.5 + nx) * ts, (by + 0.5 + ny) * ts);
    }
    x.stroke();
  }
  // bridges where the road crosses water
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (!g.pathTiles[ty * COLS + tx] || !def.water.some(([wx, wy, ww, wh]) => tx >= wx && tx < wx + ww && ty >= wy && ty < wy + wh)) continue;
    x.fillStyle = '#8b5a2b'; x.fillRect(tx * ts, ty * ts + ts * 0.08, ts, ts * 0.84);
    x.strokeStyle = '#5c3a1a'; x.lineWidth = 1.5;
    for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo(tx * ts + (k * ts) / 5, ty * ts + ts * 0.08); x.lineTo(tx * ts + (k * ts) / 5, ty * ts + ts * 0.92); x.stroke(); }
    x.fillStyle = '#6b4423'; x.fillRect(tx * ts, ty * ts + ts * 0.04, ts, ts * 0.08); x.fillRect(tx * ts, ty * ts + ts * 0.88, ts, ts * 0.08);
  }
  // trees, cacti and rocks
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = g.decor[ty * COLS + tx], cx = (tx + 0.5) * ts, cy = (ty + 0.5) * ts;
    if (d === 1) {
      x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(cx + ts * 0.08, cy + ts * 0.18, ts * 0.38, ts * 0.22, 0, 0, TAU); x.fill();
      if (def.theme === 'desert') { x.fillStyle = '#4f7a33'; x.fillRect(cx - ts * 0.07, cy - ts * 0.35, ts * 0.14, ts * 0.55); x.fillRect(cx - ts * 0.26, cy - ts * 0.16, ts * 0.1, ts * 0.22); x.fillRect(cx + ts * 0.16, cy - ts * 0.24, ts * 0.1, ts * 0.22); x.fillRect(cx - ts * 0.26, cy, ts * 0.2, ts * 0.07); x.fillRect(cx + ts * 0.06, cy - ts * 0.08, ts * 0.2, ts * 0.07); }
      else for (const [a, b, r] of [[-0.12, 0.02, 0.28], [0.14, -0.04, 0.26], [0, -0.18, 0.27]]) { x.fillStyle = L.tree; x.beginPath(); x.arc(cx + a * ts, cy + b * ts, r * ts, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(cx + a * ts - ts * 0.06, cy + b * ts - ts * 0.07, r * ts * 0.5, 0, TAU); x.fill(); }
    } else if (d === 2) {
      x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(cx + ts * 0.06, cy + ts * 0.14, ts * 0.32, ts * 0.16, 0, 0, TAU); x.fill();
      x.fillStyle = '#8d8478'; x.beginPath(); x.ellipse(cx, cy, ts * 0.3, ts * 0.22, 0.3, 0, TAU); x.fill(); x.fillStyle = '#a9a093'; x.beginPath(); x.ellipse(cx - ts * 0.06, cy - ts * 0.06, ts * 0.16, ts * 0.1, 0.3, 0, TAU); x.fill();
    }
  }
  // entry markers
  for (const p of def.paths) { const [a, b] = p[0], ex = Math.max(0, a + 0.5) * ts, ey = (b + 0.5) * ts; x.fillStyle = 'rgba(160,20,20,.7)'; x.beginPath(); x.moveTo(ex + ts * 0.3, ey); x.lineTo(ex - ts * 0.05, ey - ts * 0.24); x.lineTo(ex - ts * 0.05, ey + ts * 0.24); x.closePath(); x.fill(); }
  fort(x, def, ts);
  return c;
}
function fort(x: CanvasRenderingContext2D, def: MapDef, ts: number) {
  const end = def.paths[0][def.paths[0].length - 1], gy = (end[1] + 0.5) * ts, fx = (COLS - 1.75) * ts;
  x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(fx + ts * 0.15, gy - 2.3 * ts + ts * 0.15, ts * 1.9, ts * 4.6);
  // the walls and two bastions, sandstone with crenellations
  x.fillStyle = '#c98b4e'; x.fillRect(fx, gy - 2.3 * ts, ts * 1.75, ts * 4.6);
  x.fillStyle = '#e0a868'; x.fillRect(fx, gy - 2.3 * ts, ts * 0.3, ts * 4.6);
  for (let k = 0; k < 9; k++) { x.fillStyle = '#b5773e'; x.fillRect(fx - ts * 0.1, gy - 2.3 * ts + k * ts * 0.52, ts * 0.2, ts * 0.3); }
  for (const s of [-1, 1]) {
    const by = gy + s * 1.55 * ts;
    x.fillStyle = '#b5773e'; x.beginPath(); x.arc(fx + ts * 0.25, by, ts * 0.62, 0, TAU); x.fill();
    x.fillStyle = '#d89a5a'; x.beginPath(); x.arc(fx + ts * 0.25, by, ts * 0.48, 0, TAU); x.fill();
    x.fillStyle = '#8a5a2b'; x.beginPath(); x.arc(fx + ts * 0.25, by, ts * 0.2, 0, TAU); x.fill();
  }
  // the gate over the road
  x.fillStyle = '#6b3d1c'; x.fillRect(fx - ts * 0.05, gy - ts * 0.45, ts * 0.5, ts * 0.9);
  x.fillStyle = '#3d2210'; for (let k = 0; k < 4; k++) x.fillRect(fx + ts * 0.02, gy - ts * 0.4 + k * ts * 0.22, ts * 0.36, ts * 0.05);
  x.fillStyle = '#ffd43b'; for (const s of [-1, 1]) { x.beginPath(); x.arc(fx + ts * 0.2, gy + s * ts * 0.25, ts * 0.04, 0, TAU); x.fill(); }
}

function enemySprite(x: CanvasRenderingContext2D, e: Enemy, ts: number, t: number, g?: Game, upright = 0) {
  const S = ENEMIES[e.kind], r = S.size * ts, walk = Math.sin(e.t * 10) * 0.08;
  x.save(); x.translate(e.x * ts, e.y * ts);
  const [fx, fy] = g ? dirAt(g, e.path, e.d) : [1, 0], beast = e.kind === 'horse' || e.kind === 'elephant' || e.kind === 'ram' || e.kind === 'hawk';
  // people stay upright on screen and face the way they walk; beasts turn with the road
  if (beast) x.rotate(Math.atan2(fy, fx)); else { x.rotate(upright); const sx = upright ? (fy || fx) : fx; if (sx < 0) x.scale(-1, 1); }
  if (S.flying) { x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(ts * 0.25, ts * 0.45, r * 0.9, r * 0.4, 0, 0, TAU); x.fill(); x.translate(0, -ts * 0.15); }
  else { x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(ts * 0.05, r * 0.6, r * 0.95, r * 0.4, 0, 0, TAU); x.fill(); }
  const hit = e.hit > 0;
  switch (e.kind) {
    case 'sipahi': case 'runner': case 'shield': {
      const body = e.kind === 'sipahi' ? '#9b2226' : e.kind === 'runner' ? '#bb8a52' : '#264653';
      x.fillStyle = hit ? '#fff' : body; x.beginPath(); x.ellipse(0, walk * ts * 0.3, r * 0.7, r * 0.85, 0, 0, TAU); x.fill();
      x.fillStyle = '#a57650'; x.beginPath(); x.arc(0, -r * 0.55, r * 0.42, 0, TAU); x.fill();
      x.fillStyle = e.kind === 'runner' ? '#f8f9fa' : '#ee9b00'; x.beginPath(); x.arc(0, -r * 0.68, r * 0.4, Math.PI, 0); x.fill();
      if (e.kind === 'sipahi') { x.strokeStyle = '#6c584c'; x.lineWidth = ts * 0.04; x.beginPath(); x.moveTo(r * 0.7, r * 0.6); x.lineTo(r * 0.9, -r * 1.3); x.stroke(); x.fillStyle = '#ced4da'; x.beginPath(); x.moveTo(r * 0.9, -r * 1.55); x.lineTo(r * 0.98, -r * 1.25); x.lineTo(r * 0.82, -r * 1.25); x.closePath(); x.fill(); }
      if (e.kind === 'shield') { x.fillStyle = '#c9a227'; x.beginPath(); x.arc(r * 0.45, r * 0.05, r * 0.6, 0, TAU); x.fill(); x.fillStyle = '#8d6e1d'; x.beginPath(); x.arc(r * 0.45, r * 0.05, r * 0.18, 0, TAU); x.fill(); }
      break;
    }
    case 'horse': {
      x.fillStyle = hit ? '#fff' : '#7f5539'; x.beginPath(); x.ellipse(0, 0, r * 1.1, r * 0.55, 0, 0, TAU); x.fill();
      x.beginPath(); x.ellipse(r * 1.05, -r * 0.35 + walk * ts * 0.2, r * 0.38, r * 0.25, -0.5, 0, TAU); x.fill();
      x.fillStyle = '#3d2817'; for (const s of [-0.7, -0.3, 0.3, 0.7]) x.fillRect(s * r - r * 0.06, r * 0.4, r * 0.12, r * 0.45 + Math.sin(e.t * 14 + s * 5) * r * 0.12);
      x.fillStyle = '#9b2226'; x.beginPath(); x.ellipse(-r * 0.1, -r * 0.55, r * 0.35, r * 0.45, 0, 0, TAU); x.fill();
      x.fillStyle = '#ee9b00'; x.beginPath(); x.arc(-r * 0.1, -r * 1.0, r * 0.25, 0, TAU); x.fill();
      break;
    }
    case 'elephant': {
      x.fillStyle = hit ? '#fff' : '#868e96'; x.beginPath(); x.ellipse(0, 0, r * 1.05, r * 0.75, 0, 0, TAU); x.fill();
      x.beginPath(); x.ellipse(r * 0.95, -r * 0.2, r * 0.45, r * 0.42, 0, 0, TAU); x.fill();
      x.fillStyle = '#6c757d'; x.beginPath(); x.ellipse(r * 0.7, -r * 0.2, r * 0.3, r * 0.48, 0.2, 0, TAU); x.fill();
      x.strokeStyle = hit ? '#fff' : '#868e96'; x.lineWidth = r * 0.22; x.lineCap = 'round'; x.beginPath(); x.moveTo(r * 1.3, -r * 0.05); x.quadraticCurveTo(r * 1.6, r * 0.3 + walk * ts, r * 1.35, r * 0.65); x.stroke();
      x.fillStyle = '#f8f9fa'; x.beginPath(); x.moveTo(r * 1.25, r * 0.08); x.lineTo(r * 1.55, r * 0.25); x.lineTo(r * 1.25, r * 0.22); x.closePath(); x.fill();
      x.fillStyle = '#ae2012'; x.fillRect(-r * 0.7, -r * 0.62, r * 1.2, r * 0.9);
      x.fillStyle = '#ee9b00'; x.fillRect(-r * 0.7, -r * 0.62, r * 1.2, r * 0.12); x.fillRect(-r * 0.7, r * 0.16, r * 1.2, r * 0.12);
      x.fillStyle = '#ffd43b'; x.beginPath(); x.arc(-r * 0.1, -r * 0.18, r * 0.28, 0, TAU); x.fill();
      break;
    }
    case 'hawk': {
      const flap = Math.sin(t * 14 + e.id) * 0.6;
      x.fillStyle = hit ? '#fff' : '#6f4518';
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(-r * 0.1, 0); x.quadraticCurveTo(-r * 0.3, s * r * (1.2 + flap * 0.4), -r * 0.9, s * r * (1.4 + flap)); x.quadraticCurveTo(-r * 0.2, s * r * 0.5, r * 0.3, 0); x.closePath(); x.fill(); }
      x.beginPath(); x.ellipse(0, 0, r * 0.7, r * 0.32, 0, 0, TAU); x.fill();
      x.fillStyle = '#ffd43b'; x.beginPath(); x.moveTo(r * 0.68, -r * 0.08); x.lineTo(r * 0.95, 0); x.lineTo(r * 0.68, r * 0.08); x.closePath(); x.fill();
      x.fillStyle = '#9b2226'; x.beginPath(); x.arc(-r * 0.05, -r * 0.08, r * 0.2, 0, TAU); x.fill();
      break;
    }
    case 'ram': {
      x.fillStyle = '#3d2817'; for (const [a, b] of [[-0.6, -0.65], [0.6, -0.65], [-0.6, 0.65], [0.6, 0.65]]) { x.beginPath(); x.arc(a * r, b * r, r * 0.22, 0, TAU); x.fill(); }
      x.fillStyle = hit ? '#fff' : '#8b5a2b'; x.fillRect(-r * 0.85, -r * 0.6, r * 1.7, r * 1.2);
      x.strokeStyle = '#5c3a1a'; x.lineWidth = r * 0.08; x.strokeRect(-r * 0.85, -r * 0.6, r * 1.7, r * 1.2);
      x.beginPath(); x.moveTo(-r * 0.85, -r * 0.6); x.lineTo(r * 0.85, r * 0.6); x.moveTo(-r * 0.85, r * 0.6); x.lineTo(r * 0.85, -r * 0.6); x.stroke();
      x.fillStyle = '#495057'; x.fillRect(r * 0.6, -r * 0.18, r * 0.75, r * 0.36);
      x.fillStyle = '#adb5bd'; x.beginPath(); x.arc(r * 1.35, 0, r * 0.26, 0, TAU); x.fill();
      break;
    }
  }
  if (e.slow > 0) { x.fillStyle = 'rgba(200,200,200,.35)'; x.beginPath(); x.arc(0, 0, r * 1.1, 0, TAU); x.fill(); }
  x.restore();
  if (e.hp < e.max) {
    const w = Math.max(ts * 0.5, r * 1.8), k = Math.max(0, e.hp / e.max), bx = e.x * ts - w / 2, by = e.y * ts - r - ts * (S.flying ? 0.42 : 0.26);
    x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(bx - 1, by - 1, w + 2, ts * 0.09 + 2);
    x.fillStyle = k > 0.5 ? '#40c057' : k > 0.25 ? '#fab005' : '#fa5252'; x.fillRect(bx, by, w * k, ts * 0.09);
  }
}

export function towerSprite(x: CanvasRenderingContext2D, kind: TowerKind, level: number, aim: number, flash: number, cx: number, cy: number, ts: number, t: number) {
  const s = ts * 0.44;
  x.save(); x.translate(cx, cy);
  // the stone base
  x.fillStyle = 'rgba(0,0,0,.28)'; rr(x, -s + ts * 0.06, -s + ts * 0.08, s * 2, s * 2, s * 0.35); x.fill();
  x.fillStyle = '#9c8f80'; rr(x, -s, -s, s * 2, s * 2, s * 0.35); x.fill();
  x.fillStyle = '#b5a998'; rr(x, -s * 0.84, -s * 0.84, s * 1.68, s * 1.68, s * 0.28); x.fill();
  x.fillStyle = TOWERS[kind].col; x.beginPath(); x.arc(0, 0, s * 0.62, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5; x.stroke();
  for (let k = 0; k <= level; k++) { x.fillStyle = '#ffd43b'; x.beginPath(); x.arc(-s * 0.62 + k * s * 0.36, s * 0.72, s * 0.11, 0, TAU); x.fill(); x.strokeStyle = '#8f6d00'; x.lineWidth = 1; x.stroke(); }
  x.rotate(aim);
  switch (kind) {
    case 'archer': {
      x.fillStyle = '#7f5539'; x.beginPath(); x.arc(0, 0, s * 0.42, 0, TAU); x.fill();
      x.strokeStyle = '#3d2817'; x.lineWidth = s * 0.1; x.beginPath(); x.arc(s * 0.15, 0, s * 0.55, -1.1, 1.1); x.stroke();
      x.strokeStyle = '#f1f3f5'; x.lineWidth = 1; x.beginPath(); x.moveTo(s * 0.15 + Math.cos(-1.1) * s * 0.55, Math.sin(-1.1) * s * 0.55); x.lineTo(flash > 0 ? s * 0.25 : -s * 0.1, 0); x.lineTo(s * 0.15 + Math.cos(1.1) * s * 0.55, Math.sin(1.1) * s * 0.55); x.stroke();
      x.fillStyle = '#ee9b00'; x.beginPath(); x.arc(-s * 0.08, 0, s * 0.22, 0, TAU); x.fill();
      break;
    }
    case 'cannon': {
      x.fillStyle = '#5c4033'; x.fillRect(-s * 0.45, -s * 0.38, s * 0.7, s * 0.76);
      x.fillStyle = '#343a40'; x.fillRect(-s * 0.2, -s * 0.19, s * (1.15 - (flash > 0 ? 0.15 : 0)), s * 0.38);
      x.fillStyle = '#c9a227'; x.fillRect(s * 0.75 - (flash > 0 ? s * 0.15 : 0), -s * 0.23, s * 0.14, s * 0.46);
      if (flash > 0) { x.fillStyle = 'rgba(255,200,80,.85)'; x.beginPath(); x.arc(s * 1.05, 0, s * 0.3 * (flash / 0.12), 0, TAU); x.fill(); }
      break;
    }
    case 'smoke': {
      x.rotate(-aim);
      x.fillStyle = '#9c6644'; x.beginPath(); x.ellipse(0, s * 0.05, s * 0.5, s * 0.42, 0, 0, TAU); x.fill();
      x.fillStyle = '#6f4518'; x.beginPath(); x.ellipse(0, -s * 0.22, s * 0.28, s * 0.1, 0, 0, TAU); x.fill();
      for (let k = 0; k < 3; k++) { const ph = (t * 0.6 + k / 3) % 1; x.fillStyle = `rgba(230,230,225,${0.5 * (1 - ph)})`; x.beginPath(); x.arc(Math.sin(k * 2 + t) * s * 0.2, -s * 0.3 - ph * s * 0.9, s * (0.18 + ph * 0.35), 0, TAU); x.fill(); }
      break;
    }
    case 'rocket': {
      for (const o of [-0.26, 0, 0.26]) { x.fillStyle = '#c9a66b'; x.fillRect(-s * 0.4, o * s - s * 0.1, s * 1.1, s * 0.2); x.fillStyle = flash > 0 && o === 0 ? '#495057' : '#d00000'; x.beginPath(); x.moveTo(s * 0.7, o * s - s * 0.1); x.lineTo(s * 0.95, o * s); x.lineTo(s * 0.7, o * s + s * 0.1); x.closePath(); x.fill(); }
      x.strokeStyle = '#5c3a1a'; x.lineWidth = 2; x.beginPath(); x.moveTo(-s * 0.1, -s * 0.45); x.lineTo(-s * 0.1, s * 0.45); x.stroke();
      break;
    }
    case 'vajra': {
      x.rotate(-aim);
      x.fillStyle = '#b87333'; x.beginPath(); x.moveTo(0, -s * 0.75); x.lineTo(s * 0.3, 0); x.lineTo(0, s * 0.3); x.lineTo(-s * 0.3, 0); x.closePath(); x.fill();
      const pulse = 0.7 + 0.3 * Math.sin(t * 6) + (flash > 0 ? 0.6 : 0);
      const gr = x.createRadialGradient(0, -s * 0.2, 0, 0, -s * 0.2, s * 0.6 * pulse); gr.addColorStop(0, 'rgba(220,240,255,1)'); gr.addColorStop(0.4, 'rgba(77,171,247,.8)'); gr.addColorStop(1, 'rgba(77,171,247,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(0, -s * 0.2, s * 0.6 * pulse, 0, TAU); x.fill();
      break;
    }
  }
  x.restore();
}

export class View {
  private bg: HTMLCanvasElement | null = null; private key = '';
  ts = 1; ox = 0; oy = 0;
  portrait = false;
  draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, t: number, ui: { sel: Tower | null; hover: [number, number] | null; place: TowerKind | null; bar?: number }) {
    // on a tall screen the map turns a quarter so that it fills it; the tower bar keeps its own strip
    const bar = ui.bar ?? 0, portrait = h > w * 1.15;
    const ts = portrait ? Math.min(w / ROWS, (h - bar) / COLS) : Math.min(w / COLS, (h - bar) / ROWS);
    const mw = (portrait ? ROWS : COLS) * ts, mh = (portrait ? COLS : ROWS) * ts, ox = (w - mw) / 2, oy = Math.max(0, (h - bar - mh) / 2);
    this.ts = ts; this.ox = ox; this.oy = oy; this.portrait = portrait; this.mw = mw;
    c.fillStyle = '#0d1117'; c.fillRect(0, 0, w, h);
    const key = `${g.map}:${ts.toFixed(2)}`;
    if (key !== this.key) { this.key = key; this.bg = background(g, g.def, ts); }
    c.save(); c.translate(ox, oy);
    if (portrait) { c.translate(mw, 0); c.rotate(Math.PI / 2); }
    const up = portrait ? -Math.PI / 2 : 0;
    c.drawImage(this.bg!, 0, 0, COLS * ts, ROWS * ts);
    // the flag over the fort
    const end = g.def.paths[0][g.def.paths[0].length - 1], fy = (end[1] - 1.55) * ts + ts * 0.5, fx = (COLS - 1.5) * ts;
    c.strokeStyle = '#3d2817'; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy - ts * 1.1); c.stroke();
    c.fillStyle = '#ff7f11'; c.beginPath(); c.moveTo(fx, fy - ts * 1.1); for (let k = 0; k <= 6; k++) c.lineTo(fx + (k / 6) * ts * 0.7, fy - ts * 1.1 + Math.sin(t * 5 + k) * ts * 0.05 + (k / 6) * ts * 0.18); c.lineTo(fx, fy - ts * 0.72); c.closePath(); c.fill();
    // a grid of the open ground while placing a tower
    if (ui.place) {
      c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g.build[y * COLS + x] && !g.towers.some((q) => q.tx === x && q.ty === y)) c.strokeRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
    }
    // the range of the chosen or planned tower
    const ring = (cx: number, cy: number, r: number, ok: boolean) => { c.fillStyle = ok ? 'rgba(255,255,255,.12)' : 'rgba(250,82,82,.16)'; c.strokeStyle = ok ? 'rgba(255,255,255,.55)' : 'rgba(250,82,82,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); c.stroke(); };
    if (ui.sel) ring((ui.sel.tx + 0.5) * ts, (ui.sel.ty + 0.5) * ts, rangeOf(ui.sel) * ts, true);
    if (ui.place && ui.hover) { const [hx, hy] = ui.hover, ok = hx >= 0 && hy >= 0 && hx < COLS && hy < ROWS && g.build[hy * COLS + hx] === 1 && !g.towers.some((q) => q.tx === hx && q.ty === hy); ring((hx + 0.5) * ts, (hy + 0.5) * ts, TOWERS[ui.place].range[0] * ts, ok); if (ok) { c.globalAlpha = 0.6; towerSprite(c, ui.place, 0, -Math.PI / 2, 0, (hx + 0.5) * ts, (hy + 0.5) * ts, ts, t); c.globalAlpha = 1; } }
    // smoke clouds round the pots
    for (const tw of g.towers) if (tw.kind === 'smoke') {
      const R = rangeOf(tw) * ts, cx = (tw.tx + 0.5) * ts, cy = (tw.ty + 0.5) * ts;
      const gr = c.createRadialGradient(cx, cy, R * 0.2, cx, cy, R); gr.addColorStop(0, 'rgba(225,225,220,.22)'); gr.addColorStop(1, 'rgba(225,225,220,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
      for (let k = 0; k < 7; k++) { const a = t * 0.3 + k * 0.9, rr = R * (0.35 + 0.5 * ((k * 0.37 + t * 0.1) % 1)); c.fillStyle = 'rgba(235,235,230,.12)'; c.beginPath(); c.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, R * 0.22, 0, TAU); c.fill(); }
    }
    for (const tw of g.towers) towerSprite(c, tw.kind, tw.level, tw.aim, tw.flash, (tw.tx + 0.5) * ts, (tw.ty + 0.5) * ts, ts, t);
    if (ui.sel) { c.strokeStyle = '#ffd43b'; c.lineWidth = 2.5; c.strokeRect(ui.sel.tx * ts + 1, ui.sel.ty * ts + 1, ts - 2, ts - 2); }
    // ground troops first, flyers above
    for (const e of g.enemies) if (!ENEMIES[e.kind].flying) enemySprite(c, e, ts, t, g, up);
    for (const e of g.enemies) if (ENEMIES[e.kind].flying) enemySprite(c, e, ts, t, g, up);
    for (const s of g.shots) {
      if (s.kind === 'arrow') { const a = Math.atan2(s.ty - s.y, s.tx - s.x); c.strokeStyle = '#3d2817'; c.lineWidth = 2; c.beginPath(); c.moveTo((s.x - Math.cos(a) * 0.3) * ts, (s.y - Math.sin(a) * 0.3) * ts); c.lineTo(s.x * ts, s.y * ts); c.stroke(); }
      else if (s.kind === 'ball') {
        const k = Math.min(1, s.t / s.T), hgt = Math.sin(k * Math.PI) * 0.9;
        c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(s.x * ts, s.y * ts, ts * 0.08, 0, TAU); c.fill();
        c.fillStyle = '#212529'; c.beginPath(); c.arc(s.x * ts, (s.y - hgt) * ts, ts * (0.1 + hgt * 0.05), 0, TAU); c.fill();
      } else {
        const a = Math.atan2(s.vy, s.vx);
        c.save(); c.translate(s.x * ts, s.y * ts); c.rotate(a);
        c.fillStyle = 'rgba(230,230,230,.5)'; for (let k = 1; k < 5; k++) { c.beginPath(); c.arc(-k * ts * 0.12, Math.sin(t * 30 + k) * 1.5, ts * 0.05 * k * 0.6, 0, TAU); c.fill(); }
        c.fillStyle = '#ffa94d'; c.beginPath(); c.moveTo(-ts * 0.1, -ts * 0.05); c.lineTo(-ts * 0.24, 0); c.lineTo(-ts * 0.1, ts * 0.05); c.closePath(); c.fill();
        c.fillStyle = '#c9a66b'; c.fillRect(-ts * 0.1, -ts * 0.04, ts * 0.24, ts * 0.08); c.fillStyle = '#d00000'; c.beginPath(); c.moveTo(ts * 0.14, -ts * 0.05); c.lineTo(ts * 0.22, 0); c.lineTo(ts * 0.14, ts * 0.05); c.closePath(); c.fill();
        c.restore();
      }
    }
    for (const f of g.fx) {
      if (f.kind === 'boom') { const k = f.t / 0.6, r = (f.r ?? 0.8) * ts * (0.4 + k * 0.8); c.fillStyle = `rgba(255,${180 - k * 120},60,${0.7 * (1 - k)})`; c.beginPath(); c.arc(f.x * ts, f.y * ts, r, 0, TAU); c.fill(); c.fillStyle = `rgba(90,90,90,${0.35 * (1 - k)})`; c.beginPath(); c.arc(f.x * ts, f.y * ts - k * ts * 0.4, r * 0.7, 0, TAU); c.fill(); }
      else if (f.kind === 'bolt' && f.pts) {
        c.strokeStyle = `rgba(200,235,255,${1 - f.t / 0.18})`; c.lineWidth = 3; c.shadowColor = '#4dabf7'; c.shadowBlur = 12; c.beginPath();
        for (let i = 0; i < f.pts.length - 1; i++) { const [ax, ay] = f.pts[i], [bx, by] = f.pts[i + 1]; c.moveTo(ax * ts, ay * ts); for (let k = 1; k <= 5; k++) { const q = k / 5, jx = k < 5 ? (hash(i * 7 + k, Math.floor(f.t * 60)) - 0.5) * ts * 0.3 : 0, jy = k < 5 ? (hash(k, i * 3 + Math.floor(f.t * 60)) - 0.5) * ts * 0.3 : 0; c.lineTo((ax + (bx - ax) * q) * ts + jx, (ay + (by - ay) * q) * ts + jy); } }
        c.stroke(); c.shadowBlur = 0;
      } else if (f.kind === 'coin' && f.text) { c.globalAlpha = 1 - f.t / 1.1; c.fillStyle = '#ffd43b'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 3; c.font = `800 ${ts * (f.text.length > 6 ? 0.42 : 0.36)}px 'JetBrains Mono', monospace`; c.textAlign = 'center'; c.strokeText(f.text, f.x * ts, (f.y - f.t * 0.6) * ts); c.fillText(f.text, f.x * ts, (f.y - f.t * 0.6) * ts); c.globalAlpha = 1; }
      else if (f.kind === 'leak') { c.fillStyle = `rgba(250,82,82,${0.5 * (1 - f.t / 0.6)})`; c.fillRect((COLS - 2) * ts, 0, ts * 2, ROWS * ts); }
    }
    c.restore();
  }
  mw = 0;
  /** the tile under a point on the screen */
  tileAt(px: number, py: number): [number, number] {
    if (this.portrait) return [Math.floor((py - this.oy) / this.ts), Math.floor((this.ox + this.mw - px) / this.ts)];
    return [Math.floor((px - this.ox) / this.ts), Math.floor((py - this.oy) / this.ts)];
  }
}
export { enemySprite };
