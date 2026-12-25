/** Jugaad Jets — the arenas painted. A tile of the map is built up like a stage set: back walls and
 *  furniture, then the solid parts with their texture, an ink outline round everything, caps along the
 *  walkable edges, and ledges. Behind it hang a sky and two or three layers that move slower. */
import { cast, dist, type Plank } from './field';
import { type Decor, type ThemeK, type World } from './maps';
import { BRASS, CREAM, FONT, GLASS, IRON, RUBBER, SHOUT, STEEL, WOOD, disc, grow, line, mix, newCanvas, part, parts, path, robot, shade, Sheet, type C } from './art';

type Box = [x0: number, y0: number, x1: number, y1: number];
/** a steady random number for a place on the map */
export const at = (x: number, y: number, k = 0) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const rect = (c: C, x: number, y: number, w: number, h: number, col: string, lw = 0, ink = '#1d1128') => { c.fillStyle = col; c.fillRect(x, y, w, h); if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.strokeRect(x, y, w, h); } };
const poly = (c: C, n: number[], col: string, lw = 0, ink = '#1d1128') => { c.beginPath(); for (let i = 0; i < n.length; i += 2) c.lineTo(n[i], n[i + 1]); c.closePath(); c.fillStyle = col; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.stroke(); } };
const seg = (c: C, n: number[], w: number, col: string) => { c.beginPath(); c.moveTo(n[0], n[1]); for (let i = 2; i < n.length; i += 2) c.lineTo(n[i], n[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
/** an inked bar: a line with an outline */
const bar = (c: C, n: number[], w: number, col: string, ink: string, o = 2.4) => { seg(c, n, w + o * 2, ink); seg(c, n, w, col); };
const glow = (c: C, x: number, y: number, r: number, col: string, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, col.slice(0, 7) + '00'); c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); };
const label = (c: C, t: string, x: number, y: number, size: number, col: string, font = FONT, weight = 800, align: CanvasTextAlign = 'center') => { c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y); };

// ------------------------------------------------------------------ textures
function bricks(c: C, b: Box, w: number, h: number, col: string, lw: number, some = 1) {
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
  for (let y = Math.floor(b[1] / h) * h; y < b[3]; y += h) for (let x = Math.floor(b[0] / w) * w - w; x < b[2]; x += w) { if (some < 1 && at(Math.floor(x / (w * 3)), Math.floor(y / (h * 3)), 5) > some) continue; const o = (Math.round(y / h) & 1) * w * 0.5; c.moveTo(x + o, y + h); c.lineTo(x + o, y); c.lineTo(x + o + w, y); }
  c.stroke();
}
function stones(c: C, b: Box, s: number, light: string, dark: string) {
  for (let y = Math.floor(b[1] / s) * s; y < b[3]; y += s) for (let x = Math.floor(b[0] / (s * 1.7)) * s * 1.7; x < b[2]; x += s * 1.7) { const o = (Math.round(y / s) & 1) * s * 0.85, q = at(x, y); if (q < 0.34) rect(c, x + o + 2, y + 2, s * 1.7 - 4, s - 4, q < 0.17 ? light : dark); }
}
function dots(c: C, b: Box, step: number, col: string, r: (x: number, y: number) => number) {
  c.fillStyle = col; c.beginPath();
  for (let y = Math.floor(b[1] / step) * step; y < b[3] + step; y += step) for (let x = Math.floor(b[0] / step) * step; x < b[2] + step; x += step) { const o = (Math.round(y / step) & 1) * step * 0.5, q = r(x + o, y); if (q > 0.25) { c.moveTo(x + o + q, y); c.arc(x + o, y, q, 0, Math.PI * 2); } }
  c.fill();
}
/** little marks scattered about: cracks, pebbles, leaves */
function strew(c: C, b: Box, step: number, chance: number, f: (x: number, y: number, q: number) => void) {
  for (let y = Math.floor(b[1] / step) * step - step; y < b[3] + step; y += step) for (let x = Math.floor(b[0] / step) * step - step; x < b[2] + step; x += step) if (at(x, y, 3) < chance) f(x + at(x, y, 1) * step, y + at(x, y, 2) * step, at(x, y, 4));
}

// ------------------------------------------------------------------ skies
const rays = (c: C, x: number, y: number, R: number, n: number, col: string, a: number, turn = 0) => { c.save(); c.globalAlpha = a; c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) { const q = turn + (i / n) * Math.PI * 2, e = Math.PI / n / 1.05; c.moveTo(x, y); c.lineTo(x + Math.cos(q - e / 2) * R, y + Math.sin(q - e / 2) * R); c.lineTo(x + Math.cos(q + e / 2) * R, y + Math.sin(q + e / 2) * R); } c.fill(); c.restore(); };
const wash = (c: C, w: number, h: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, 0, 0, h); for (const [p, q] of stops) g.addColorStop(p, q); c.fillStyle = g; c.fillRect(0, 0, w, h); };
function cloud(c: C, x: number, y: number, s: number, col: string, low: string) {
  const b: [number, number, number][] = [[-70, 0, 26], [-38, -16, 34], [4, -28, 42], [48, -12, 34], [80, 2, 24]];
  for (const [k, dy] of [[low, 0], [col, -7]] as [string, number][]) { c.fillStyle = k; c.beginPath(); for (const [bx, by, r] of b) { c.moveTo(x + (bx + r) * s, y + (by + dy) * s); c.arc(x + bx * s, y + (by + dy) * s, r * s, 0, Math.PI * 2); } c.rect(x - 78 * s, y + (dy - 4) * s, 162 * s, 26 * s); c.fill(); }
}
const starsky = (c: C, w: number, h: number, n: number, a: number) => { for (let i = 0; i < n; i++) { const x = at(i, 1) * w, y = at(i, 2) * h, r = 0.8 + at(i, 3) * 2; c.globalAlpha = a * (0.4 + at(i, 4) * 0.6); c.fillStyle = '#fff6d8'; if (i % 9 === 0) { c.save(); c.translate(x, y); c.beginPath(); for (let k = 0; k < 8; k++) { const q = (k * Math.PI) / 4, R = k % 2 ? r * 0.7 : r * 3; c.lineTo(Math.cos(q) * R, Math.sin(q) * R); } c.fill(); c.restore(); } else { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } } c.globalAlpha = 1; };
const ridge = (c: C, w: number, h: number, base: number, amp: number, step: number, seed: number, col: string, sharp = false) => { c.beginPath(); c.moveTo(0, h); let px = 0, py = base + (at(0, seed) - 0.5) * amp; c.lineTo(0, py); for (let x = step; x < w + step * 2; x += step) { const y = base + (at(x / step, seed) - 0.5) * amp; if (sharp) c.lineTo(x, y); else c.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); px = x; py = y; } c.lineTo(w + step, h); c.closePath(); c.fillStyle = col; c.fill(); };

/** a layer behind the arena: f is the share of the camera's movement it makes */
export interface Layer { f: number; draw(c: C, w: number, h: number): void }
interface Theme {
  ink: string; trim: string; cap: number; shadow: number;
  front(i: number): string; back(i: number): string; late: string;
  face(c: C, b: Box): void; wall(c: C, b: Box): void;
  /** painted behind everything that belongs to the map itself */
  behind?(c: C, b: Box): void;
  /** along walkable edges: x, y, slope */
  edge?(c: C, x: number, y: number, q: number): void;
  wood: string; iron: string; cloth: [string, string]; stone: string; pole: string;
  layers: Layer[];
  dust: string; mist?: string;
}

/** a row of old-town houses */
function houses(c: C, w: number, h: number, base: number, amp: number, seed: number, cols: string[], win: string, lit: string) {
  let x = -40;
  for (let i = 0; x < w + 60; i++) {
    const bw = 90 + at(i, seed) * 130, bh = amp * (0.35 + at(i, seed, 1) * 0.65), y = base - bh, col = cols[Math.floor(at(i, seed, 2) * cols.length)];
    rect(c, x, y, bw + 2, h - y, col); rect(c, x - 4, y - 7, bw + 10, 9, shade(col, -0.18)); rect(c, x + bw * 0.72, y, bw * 0.28 + 2, h - y, shade(col, -0.12));
    const k = at(i, seed, 3);
    if (k < 0.22) { c.fillStyle = shade(col, -0.1); c.beginPath(); c.arc(x + bw / 2, y - 6, bw * 0.26, Math.PI, 0); c.fill(); seg(c, [x + bw / 2, y - 6 - bw * 0.26, x + bw / 2, y - 26 - bw * 0.26], 3, shade(col, -0.1)); }
    else if (k < 0.5) { rect(c, x + bw * 0.2, y - 38, 34, 22, shade(col, -0.3)); seg(c, [x + bw * 0.2 + 5, y - 16, x + bw * 0.2 + 5, y], 3, shade(col, -0.3)); seg(c, [x + bw * 0.2 + 29, y - 16, x + bw * 0.2 + 29, y], 3, shade(col, -0.3)); }
    else if (k < 0.75) { const ax = x + bw * 0.6; seg(c, [ax, y, ax, y - 52], 2.4, shade(col, -0.3)); for (let j = 0; j < 4; j++) seg(c, [ax - 16 + j * 2, y - 50 + j * 7, ax + 16 - j * 2, y - 50 + j * 7], 2, shade(col, -0.3)); }
    for (let yy = y + 26; yy < h - 20; yy += 46) for (let xx = x + 14; xx < x + bw - 22; xx += 34) { const q = at(xx, yy, seed); if (q > 0.24) { c.fillStyle = q > 0.76 ? lit : win; c.beginPath(); c.rect(xx, yy, 15, 22); if (at(i, seed, 5) > 0.5) c.arc(xx + 7.5, yy, 7.5, Math.PI, 0); c.fill(); } }
    x += bw + (at(i, seed, 6) < 0.25 ? 16 : 0);
  }
}

const THEMES: Record<ThemeK, Theme> = {
  chhat: {
    ink: '#1d1128', trim: '#fbe7bd', cap: 8, shadow: 0.34, late: '#8a5a3c', dust: '#f7d9a0',
    front: (i) => ['#4a2f58', '#2f9c95', '#f0c46a', '#6676c9', '#e0708f', '#a04a32', '#e0708f', '#353a55', '#2f9c95'][i] ?? '#d9b27c', back: (i) => ['#3a2447', '#1d5f66', '#96602f', '#39427f', '#8b3a5b', '#5c2a20', '#8b3a5b'][i] ?? '#5c4630',
    face(c, b) {
      strew(c, b, 120, 0.4, (x, y, q) => { if (y > 1420) return; c.save(); c.beginPath(); c.ellipse(x, y, 34 + q * 30, 20 + q * 14, q, 0, 7); c.clip(); c.fillStyle = 'rgba(160,74,50,.85)'; c.fillRect(x - 70, y - 50, 140, 100); bricks(c, [x - 70, y - 50, x + 70, y + 50], 20, 9, 'rgba(70,25,25,.55)', 1.6); c.restore(); });
      if (b[3] > 1440) stones(c, [b[0], Math.max(b[1], 1452), b[2], b[3]], 26, 'rgba(255,200,180,.10)', 'rgba(20,0,30,.16)');
      dots(c, b, 11, 'rgba(40,10,50,.10)', (x, y) => 2.6 * at(Math.floor(x / 90), Math.floor(y / 70), 8)); strew(c, b, 90, 0.35, (x, y, q) => seg(c, [x, y, x + 8, y + 14 * q + 6, x + 3, y + 26, x + 12, y + 36], 1.6, 'rgba(30,10,40,.3)'));
    },
    wall(c, b) { for (let x = Math.floor(b[0] / 34) * 34; x < b[2]; x += 34) { rect(c, x, b[1], 12, b[3] - b[1], 'rgba(255,240,200,.055)'); } dots(c, b, 34, 'rgba(255,230,180,.13)', () => 3); },
    wood: '#b9783f', iron: '#7a6f8a', cloth: ['#d7263d', '#fff3d6'], stone: '#d9b27c', pole: '#c7954a',
    layers: [
      { f: 0, draw(c, w, h) { wash(c, w, h, [[0, '#6a2c70'], [0.32, '#d2414e'], [0.62, '#f08a3c'], [1, '#ffd37a']]); rays(c, w * 0.62, h * 0.6, 4200, 22, '#ffe9a8', 0.16, 0.07); disc(c, w * 0.62, h * 0.6, 128, '#fff0b5'); c.globalAlpha = 0.35; disc(c, w * 0.62, h * 0.6, 168, '#ffe08a'); c.globalAlpha = 1; dots(c, [0, h * 0.1, w, h * 0.62], 15, 'rgba(255,214,120,.5)', (x, y) => Math.max(0, 5.4 - Math.hypot(x - w * 0.62, (y - h * 0.6) * 1.2) / 105)); cloud(c, w * 0.2, h * 0.26, 1.2, '#f7a072', '#c65163'); cloud(c, w * 0.86, h * 0.2, 0.9, '#f59a6c', '#b8475f'); cloud(c, w * 0.42, h * 0.13, 0.7, '#d9626a', '#963a63'); for (const [x, y, s, q] of [[0.3, 0.42, 1, '#d62828'], [0.48, 0.3, 0.7, '#2f9c95'], [0.76, 0.36, 0.8, '#fff3d6'], [0.12, 0.5, 0.6, '#f0c46a']] as [number, number, number, string][]) { const X = w * x, Y = h * y; poly(c, [X, Y - 22 * s, X + 17 * s, Y, X, Y + 22 * s, X - 17 * s, Y], q); seg(c, [X, Y + 22 * s, X + 6 * s, Y + 40 * s, X - 4 * s, Y + 54 * s], 1.6, q); seg(c, [X, Y, X - 60 * s, Y + 210 * s], 1, 'rgba(60,20,60,.35)'); } } },
      { f: 0.16, draw(c, w, h) { houses(c, w, h, h * 0.86, h * 0.34, 11, ['#b5476a', '#a83e63', '#c25a6b'], '#8c2f58', '#ffd37a'); } },
      { f: 0.42, draw(c, w, h) { houses(c, w, h, h * 0.98, h * 0.36, 23, ['#7c2f5f', '#6b2a5a', '#8a3862'], '#51204c', '#ffc35c'); c.globalAlpha = 0.5; wash(c, w, h, [[0, '#f08a3c00'], [0.75, '#f08a3c00'], [1, '#f08a3c']]); c.globalAlpha = 1; } },
    ],
  },
  baoli: {
    ink: '#2b1408', trim: '#f8dca0', cap: 9, shadow: 0.4, late: '#b8733a', dust: '#f2d9a4', mist: '#ffe9b8',
    front: (i) => (i < 2 ? '#dc944e' : i === 2 ? '#f2e3c0' : '#e3a25c'), back: (i) => (i < 2 ? '#7f431f' : '#6e3819'),
    face(c, b) { stones(c, b, 42, 'rgba(255,225,160,.22)', 'rgba(110,50,15,.16)'); bricks(c, b, 71.4, 42, 'rgba(95,42,14,.34)', 2.2); strew(c, b, 150, 0.4, (x, y, q) => { c.save(); c.translate(x, y); c.scale(0.8 + q * 0.5, 0.8 + q * 0.5); for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); part(c, 'M0 0q5 -7 0 -14q-5 7 0 14', '#c47a38', { w: 1.2, k: 0, ink: 'rgba(95,42,14,.55)' }); } disc(c, 0, 0, 3.4, '#f2c177'); c.restore(); }); },
    wall(c, b) { bricks(c, b, 54, 30, 'rgba(30,10,0,.26)', 2); stones(c, b, 30, 'rgba(255,190,110,.07)', 'rgba(20,5,0,.13)'); },
    behind(c, b) {
      // the far side of the well: flight upon flight of steps in criss-cross
      const top = 430, x0 = 300, x1 = 2300; if (b[3] < top) return; c.save(); c.beginPath(); c.rect(x0, top, x1 - x0, 1400); c.clip();
      const g = c.createLinearGradient(0, top, 0, 1650); g.addColorStop(0, '#e9b872'); g.addColorStop(0.5, '#c07a40'); g.addColorStop(1, '#5a3a35'); c.fillStyle = g; c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      for (let r = 0; r < 8; r++) { const y = top + 26 + r * 150; if (y > b[3] || y + 150 < b[1]) continue; for (let k = -8; k <= 8; k++) { const cx = 1300 + k * 150 + (r & 1) * 75; if (cx < b[0] - 90 || cx > b[2] + 90) continue; for (let s = 0; s < 8; s++) { const yy = y + s * 17, hw = 8 + s * 8.2; rect(c, cx - hw, yy, hw * 2, 17, s % 2 ? 'rgba(80,30,10,.17)' : 'rgba(255,225,160,.12)'); seg(c, [cx - hw, yy + 17, cx - hw, yy, cx + hw, yy, cx + hw, yy + 17], 1.6, 'rgba(70,28,8,.32)'); } } rect(c, b[0], y + 136, b[2] - b[0], 12, 'rgba(255,228,170,.16)'); seg(c, [b[0], y + 136, b[2], y + 136], 2, 'rgba(70,28,8,.35)'); seg(c, [b[0], y + 148, b[2], y + 148], 2, 'rgba(70,28,8,.35)'); }
      c.restore(); seg(c, [x0, top, x1, top], 5, 'rgba(70,28,8,.5)');
    },
    edge(c, x, y, q) { if (q < 0.16) { c.save(); c.translate(x, y - 1); line(c, `M-5 0q-2 -7 -6 -9M0 0q0 -9 ${q * 30 - 2} -13M5 0q2 -6 6 -8`, 2.2, '#8a9a3c'); c.restore(); } },
    wood: '#a8643a', iron: '#6b5a4a', cloth: ['#b5443a', '#f8dca0'], stone: '#eebf78', pole: '#a87b45',
    layers: [
      { f: 0, draw(c, w, h) { wash(c, w, h, [[0, '#8ed0cf'], [0.4, '#cfe6c6'], [0.75, '#fbe7b0'], [1, '#f5cf87']]); rays(c, w * 0.34, h * 0.2, 4200, 24, '#fffbe0', 0.22); disc(c, w * 0.34, h * 0.2, 74, '#fffdf0'); cloud(c, w * 0.7, h * 0.18, 1.3, '#ffffff', '#cfe0d2'); cloud(c, w * 0.12, h * 0.34, 0.9, '#ffffff', '#cfe0d2'); cloud(c, w * 0.94, h * 0.36, 0.8, '#fffdf0', '#d8e2c4'); } },
      { f: 0.14, draw(c, w, h) { ridge(c, w, h, h * 0.52, 90, 150, 4, '#dcc48a'); ridge(c, w, h, h * 0.6, 70, 110, 9, '#cdae6e'); for (let i = 0; i < 7; i++) { const x = (i + 0.3 + at(i, 5) * 0.4) * (w / 6.5), y = h * 0.58, s = 0.7 + at(i, 6) * 0.5; rect(c, x - 26 * s, y - 30 * s, 52 * s, 60, '#b98f55'); c.fillStyle = '#b98f55'; c.beginPath(); c.arc(x, y - 30 * s, 24 * s, Math.PI, 0); c.fill(); seg(c, [x, y - 54 * s, x, y - 70 * s], 3, '#b98f55'); } } },
      { f: 0.36, draw(c, w, h) { ridge(c, w, h, h * 0.72, 60, 90, 2, '#a9954f'); for (let i = 0; i < 16; i++) { const x = at(i, 71) * w, y = h * 0.7 + at(i, 72) * 26, s = 0.7 + at(i, 73) * 0.7; seg(c, [x, y + 40, x + 4 * s, y - 46 * s], 7 * s, '#6d5a30'); for (let k = 0; k < 7; k++) { const q = -Math.PI * (0.05 + k * 0.15); seg(c, [x + 4 * s, y - 46 * s, x + 4 * s + Math.cos(q) * 30 * s, y - 52 * s + Math.sin(q) * 24 * s, x + 4 * s + Math.cos(q) * 46 * s, y - 40 * s + Math.sin(q) * 20 * s], 6 * s, i % 2 ? '#6f8040' : '#5f7238'); } } } },
    ],
  },
  kabaad: {
    ink: '#0a0d18', trim: '#e58a2b', cap: 7, shadow: 0.5, late: '#7a5a3a', dust: '#c9a26a', mist: '#5b79a8',
    front: (i) => ['#5e4a4c', '#2d6e8c', '#c0533a', '#d9a02c', '#4f8f6a', '#b9473b', '#7a6a9c', '#c98a2c', '#3f8f86', '#8a8f99', '#99a1ab', '#2f3342', '#2f3342'][i] ?? '#5e4a4c', back: (i) => ['#2c2230', '#193c50', '#5c261d', '#5b3d1c', '#26473a', '#4c1f1c', '#38304c', '#6b4416', '#1c4440', '#3b3f4a', '#3f444d'][i] ?? '#2c2230',
    face(c, b) {
      strew(c, b, 62, 0.5, (x, y, q) => { const k = Math.floor(q * 6); c.save(); c.translate(x, y); c.rotate(q * 9); c.globalAlpha = 0.5; if (k === 0) { disc(c, 0, 0, 10, 'rgba(0,0,0,0)', 4, '#8a6a5c'); for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); rect(c, 9, -3, 6, 6, '#8a6a5c'); } } else if (k === 1) seg(c, [-16, 0, 16, 0], 6, '#3f3238'); else if (k === 2) rect(c, -9, -7, 18, 14, '#7a5f5a', 2, '#33262c'); else if (k === 3) line(c, 'M-14 0q4 -8 7 0q4 8 7 0q4 -8 7 0q4 8 7 0', 2.4, '#94786c'); else if (k === 4) disc(c, 0, 0, 7, '#40333a', 2.4, '#8a6a5c'); else poly(c, [-8, 5, 0, -8, 9, 6], '#8a6a5c'); c.restore(); });
      dots(c, b, 9, 'rgba(0,0,0,.14)', (x, y) => 3 * at(Math.floor(x / 110), Math.floor(y / 80), 2));
    },
    wall(c, b) { for (let x = Math.floor(b[0] / 22) * 22; x < b[2]; x += 22) rect(c, x, b[1], 9, b[3] - b[1], 'rgba(255,255,255,.035)'); strew(c, b, 80, 0.4, (x, y, q) => { c.globalAlpha = 0.35; c.fillStyle = '#8a4a2a'; c.beginPath(); c.ellipse(x, y, 16 * q + 6, 26 * q + 8, 0, 0, 7); c.fill(); c.globalAlpha = 1; }); },
    edge(c, x, y, q) { if (q < 0.12) { c.save(); c.translate(x, y); c.rotate(q * 8 - 0.5); line(c, 'M0 2v-13l5 -4', 3, '#a98b6a'); c.restore(); } else if (q > 0.93) { c.save(); c.translate(x, y - 3); disc(c, 0, 0, 5, '#6b5648', 2, '#0a0d18'); c.restore(); } },
    wood: '#a06a3c', iron: '#d98a2b', cloth: ['#3f8f86', '#e9e4d4'], stone: '#8a8f99', pole: '#7d6a52',
    layers: [
      { f: 0, draw(c, w, h) { wash(c, w, h, [[0, '#0b1230'], [0.45, '#1d2b5a'], [0.8, '#4a4a83'], [1, '#93608c']]); starsky(c, w, h * 0.7, 110, 0.9); rays(c, w * 0.72, h * 0.25, 4200, 20, '#ffcf6b', 0.07); c.globalAlpha = 0.22; disc(c, w * 0.72, h * 0.25, 116, '#ffc24d'); c.globalAlpha = 1; disc(c, w * 0.72, h * 0.25, 82, '#ffd98a'); disc(c, w * 0.72 - 24, h * 0.25 - 14, 13, '#f0bd66'); disc(c, w * 0.72 + 26, h * 0.25 + 20, 19, '#f0bd66'); disc(c, w * 0.72 + 14, h * 0.25 - 34, 8, '#f0bd66'); cloud(c, w * 0.22, h * 0.3, 1.1, '#2c3a70', '#212c5a'); cloud(c, w * 0.88, h * 0.36, 1.2, '#36407a', '#28316a'); } },
      { f: 0.13, draw(c, w, h) { for (let i = 0; i < 11; i++) { const x = (i + at(i, 31) * 0.7) * (w / 10), k = at(i, 32), y = h * (0.5 + k * 0.12); if (k > 0.6) { poly(c, [x - 16, h, x - 10, y - 90, x + 10, y - 90, x + 16, h], '#2a2f66'); rect(c, x - 13, y - 84, 26, 10, '#5b3a63'); c.globalAlpha = 0.5; cloud(c, x + 40, y - 122, 0.5, '#3b4180', '#323873'); c.globalAlpha = 1; } else { rect(c, x - 60, y, 130, h - y, '#2a2f66'); poly(c, [x - 60, y, x - 60, y - 30, x - 17, y, x - 17, y - 30, x + 26, y, x + 26, y - 30, x + 70, y], '#2a2f66'); for (let q = 0; q < 5; q++) if (at(i, q, 33) > 0.45) rect(c, x - 48 + q * 24, y + 24, 11, 14, '#ffc24d'); } } } },
      { f: 0.36, draw(c, w, h) { for (let i = 0; i < 9; i++) { const x = (i + at(i, 41) * 0.6) * (w / 8), s = 0.8 + at(i, 42) * 0.7, y = h * 0.88; c.fillStyle = '#1a1d42'; c.beginPath(); c.moveTo(x - 190 * s, h); for (let k = 0; k <= 12; k++) { const q = k / 12; c.lineTo(x + (q - 0.5) * 380 * s, y - Math.sin(q * Math.PI) * 170 * s + at(i, k, 43) * 34); } c.lineTo(x + 190 * s, h); c.fill(); if (i % 3 === 1) { const cx = x + 80; seg(c, [cx, h, cx, y - 260], 13, '#1a1d42'); seg(c, [cx - 90, y - 246, cx + 190, y - 246], 10, '#1a1d42'); seg(c, [cx + 150, y - 246, cx + 150, y - 150], 3, '#1a1d42'); disc(c, cx, y - 268, 5, '#ff5d5d'); } } c.globalAlpha = 0.45; wash(c, w, h, [[0, '#5b79a800'], [0.7, '#5b79a800'], [1, '#5b79a8']]); c.globalAlpha = 1; } },
    ],
  },
  chai: {
    ink: '#12301f', trim: '#6cbf5f', cap: 12, shadow: 0.36, late: '#6b8a7a', dust: '#d9f2c4', mist: '#f2fff0',
    front: (i) => (i === 0 ? '#8a5a35' : '#97663d'), back: () => '#43301f',
    face(c, b) { strew(c, b, 74, 0.55, (x, y, q) => { c.globalAlpha = 0.5; if (q < 0.5) { c.fillStyle = q < 0.25 ? '#6e4526' : '#a87447'; c.beginPath(); c.ellipse(x, y, 13 + q * 16, 8 + q * 9, q * 3, 0, 7); c.fill(); } else line(c, `M${x} ${y}q6 12 ${q * 14 - 8} 26`, 2.6, '#5d3a20'); c.globalAlpha = 1; }); dots(c, b, 10, 'rgba(60,30,10,.16)', (x, y) => 3.2 * at(Math.floor(x / 130), Math.floor(y / 90), 6)); },
    wall(c, b) { strew(c, b, 66, 0.6, (x, y, q) => { c.fillStyle = q < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,220,160,.06)'; c.beginPath(); c.ellipse(x, y, 18 + q * 24, 12 + q * 12, q * 2, 0, 7); c.fill(); }); },
    edge(c, x, y, q) {
      c.save(); c.translate(x, y);
      if (q < 0.34) { const s = 0.8 + q; c.scale(s, s); for (const [k, d] of [['#2f7a45', 0], ['#4ca35a', -4]] as [string, number][]) { c.fillStyle = k; c.beginPath(); for (const [bx, by, r] of [[-14, -4, 10], [0, -9, 13], [14, -4, 10]]) { c.moveTo(bx + r, by + d); c.arc(bx, by + d, r - (d ? 2.5 : 0), 0, 7); } c.fill(); } c.fillStyle = '#a5dd7a'; for (const [bx, by] of [[-12, -13], [-2, -20], [6, -17], [15, -12]]) { c.beginPath(); c.ellipse(bx, by, 2, 4.2, 0.4, 0, 7); c.fill(); } }
      else line(c, `M-6 1q-1 -8 ${-7 + q * 4} -11M0 1q0 -10 ${q * 6 - 2} -15M6 1q1 -7 6 -9`, 2.6, q > 0.7 ? '#4ca35a' : '#2f7a45');
      c.restore();
    },
    wood: '#b07a45', iron: '#b9544a', cloth: ['#d7263d', '#fff3d6'], stone: '#9aa894', pole: '#b89a55',
    layers: [
      { f: 0, draw(c, w, h) { wash(c, w, h, [[0, '#6fc3c9'], [0.4, '#b9e3cf'], [0.72, '#f3f3c6'], [1, '#dff0c0']]); rays(c, w * 0.24, h * 0.3, 4200, 26, '#fffbd6', 0.3); disc(c, w * 0.24, h * 0.3, 70, '#fffef0'); cloud(c, w * 0.55, h * 0.17, 1.2, '#ffffff', '#cfe9df'); cloud(c, w * 0.85, h * 0.29, 0.9, '#ffffff', '#cfe9df'); poly(c, [w * 0.5, h * 0.52, w * 0.62, h * 0.3, w * 0.67, h * 0.36, w * 0.73, h * 0.25, w * 0.86, h * 0.52], '#a9d3cd'); poly(c, [w * 0.62, h * 0.3, w * 0.67, h * 0.36, w * 0.73, h * 0.25, w * 0.77, h * 0.335, w * 0.72, h * 0.33, w * 0.69, h * 0.39, w * 0.64, h * 0.35, w * 0.6, h * 0.345], '#f7fff7'); } },
      { f: 0.12, draw(c, w, h) { ridge(c, w, h, h * 0.52, 120, 190, 3, '#9fd0b0'); c.globalAlpha = 0.75; for (let i = 0; i < 5; i++) cloud(c, (i + 0.4) * (w / 4.6), h * 0.6, 1.2, '#f4fff2', '#e3f6e2'); c.globalAlpha = 1; ridge(c, w, h, h * 0.63, 110, 170, 8, '#7fbd8e'); for (let k = 0; k < 9; k++) { c.beginPath(); for (let x = 0; x < w + 20; x += 20) c.lineTo(x, h * 0.68 + k * 20 + Math.sin(x * 0.006 + 1) * 34 + Math.sin(x * 0.017) * 9); c.lineWidth = 3; c.strokeStyle = 'rgba(60,130,80,.28)'; c.stroke(); } } },
      { f: 0.34, draw(c, w, h) { ridge(c, w, h, h * 0.78, 130, 210, 6, '#5aa270'); for (let k = 0; k < 8; k++) { c.save(); c.setLineDash([15, 6]); c.beginPath(); for (let x = 0; x < w + 20; x += 20) c.lineTo(x, h * 0.84 + k * 19 + Math.sin(x * 0.005 + 2) * 40); c.lineWidth = 9; c.strokeStyle = 'rgba(38,104,66,.4)'; c.stroke(); c.restore(); } for (let i = 0; i < 13; i++) { const x = at(i, 81) * w, y = h * 0.8 + at(i, 82) * 40, s = 0.8 + at(i, 83) * 0.6; seg(c, [x, y + 40, x, y - 70 * s], 6 * s, '#3d6b4d'); for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#3f8a5c' : '#36794f'; c.beginPath(); c.ellipse(x + (k % 2 ? 6 : -6), y - (40 + k * 17) * s, (30 - k * 4) * s, 14 * s, 0, 0, 7); c.fill(); } } c.globalAlpha = 0.6; wash(c, w, h, [[0, '#f2fff000'], [0.72, '#f2fff000'], [1, '#e8fbe4']]); c.globalAlpha = 1; } },
    ],
  },
  junction: {
    ink: '#17172b', trim: '#cfd3e6', cap: 8, shadow: 0.42, late: '#7a5a3a', dust: '#aab6d0', mist: '#8fa6c4',
    front: (i) => ['#4b4c63', '#777b98', '#777b98', '#b9483c', '#b9483c', '#5a6b8c', '#8a4b2f', '#3f7d8c', '#7a5a3a', '#8a6a4a', '#7a5a3a', '#2e6b57', '#8c342c', '#777b98'][i] ?? '#b9483c', back: (i) => ['#33344a', '#3b3d55', '#3b3d55', '#5f3a45', '#40516b', '#33405c', '#4d2a1c', '#2c5560'][i] ?? '#3b3d55',
    face(c, b) { bricks(c, b, 26, 12, 'rgba(20,10,30,.24)', 1.8, 0.62); stones(c, b, 12, 'rgba(255,220,200,.10)', 'rgba(20,0,20,.10)'); strew(c, b, 130, 0.35, (x, y, q) => seg(c, [x, y, x + 6, y + 16, x - 2, y + 30 * q + 18], 1.8, 'rgba(15,10,30,.35)')); },
    wall(c, b) { const h = 1e4; for (let x = Math.floor(b[0] / 28) * 28; x < b[2]; x += 28) seg(c, [x, b[1], x, Math.min(b[3], h)], 1.6, 'rgba(10,10,30,.22)'); dots(c, b, 28, 'rgba(255,230,190,.07)', () => 2.6); },
    wood: '#9c6237', iron: '#5f6f8f', cloth: ['#2f6f8f', '#f2efe2'], stone: '#a9aec6', pole: '#6d7898',
    layers: [
      { f: 0, draw(c, w, h) { wash(c, w, h, [[0, '#2f4663'], [0.4, '#5a7f9c'], [0.75, '#a9c0c4'], [1, '#dcd6bd']]); for (const [x, y, s] of [[0.1, 0.12, 1.9], [0.36, 0.08, 2.1], [0.62, 0.14, 2], [0.9, 0.09, 2.2]]) cloud(c, w * x, h * y, s, '#54718d', '#3d5876'); for (const [x, y, s] of [[0.22, 0.26, 1.3], [0.52, 0.3, 1.1], [0.8, 0.27, 1.4]]) cloud(c, w * x, h * y, s, '#7f9db2', '#66859e'); dots(c, [0, 0, w, h * 0.45], 14, 'rgba(25,40,70,.22)', (_x, y) => Math.max(0, 4.6 - y / 90)); } },
      { f: 0.13, draw(c, w, h) { houses(c, w, h, h * 0.8, h * 0.2, 51, ['#7d95a8', '#738b9f', '#8aa0ae'], '#617a90', '#ffe3a0'); for (let i = 0; i < 9; i++) { const x = (i + 0.4) * (w / 8.6); seg(c, [x, h, x, h * 0.46], 6, '#6a8398'); seg(c, [x - 34, h * 0.49, x + 34, h * 0.49], 4, '#6a8398'); } for (const k of [0, 14]) { c.beginPath(); for (let x = 0; x <= w; x += 12) { const q = ((x / (w / 8.6) - 0.4) % 1 + 1) % 1; c.lineTo(x, h * 0.485 + k + Math.sin(q * Math.PI) * 20); } c.lineWidth = 2; c.strokeStyle = '#6a8398'; c.stroke(); } } },
      { f: 0.36, draw(c, w, h) { for (let i = 0; i < 6; i++) { const x = (i + at(i, 91) * 0.3) * (w / 5.4), y = h * 0.8; rect(c, x, y - 96, 250, h - y + 96, '#47607a'); poly(c, [x - 14, y - 96, x + 125, y - 150, x + 264, y - 96], '#3d546d'); for (let q = 0; q < 5; q++) { c.fillStyle = q % 3 === 1 ? '#ffd98a' : '#35495f'; c.beginPath(); c.rect(x + 18 + q * 47, y - 52, 26, 52); c.arc(x + 31 + q * 47, y - 52, 13, Math.PI, 0); c.fill(); } if (i % 2) { rect(c, x + 276, y - 210, 50, h, '#3d546d'); poly(c, [x + 268, y - 210, x + 301, y - 246, x + 334, y - 210], '#334860'); disc(c, x + 301, y - 180, 15, '#ffeec2', 4, '#334860'); seg(c, [x + 301, y - 180, x + 301, y - 190], 2.4, '#334860'); seg(c, [x + 301, y - 180, x + 308, y - 176], 2.4, '#334860'); } } c.globalAlpha = 0.55; wash(c, w, h, [[0, '#a9c0c400'], [0.62, '#a9c0c400'], [1, '#c4cfc8']]); c.globalAlpha = 1; } },
    ],
  },
  jantar: {
    ink: '#1b1640', trim: '#fff1cf', cap: 8, shadow: 0.42, late: '#8a5fa8', dust: '#ffd9b8', mist: '#8f7fd0',
    front: (i) => ['#4a7a58', '#ea7a55', '#ea7a55', '#f0935f', '#f7d6a4', '#f0935f', '#f7d6a4', '#f7d6a4', '#f0935f', '#f7d6a4', '#f7d6a4'][i] ?? '#ea7a55', back: (i) => ['#2b3350', '#7a3350', '#7a3350', '#6e3a63', '#6e3a63', '#6e3a63', '#6e3a63', '#53407c'][i] ?? '#6e3a63',
    face(c, b) { stones(c, b, 46, 'rgba(255,240,200,.14)', 'rgba(90,20,70,.10)'); bricks(c, b, 78, 46, 'rgba(80,20,70,.2)', 1.8); dots(c, b, 12, 'rgba(80,10,70,.12)', (x, y) => 3 * at(Math.floor(x / 120), Math.floor(y / 90), 7)); },
    wall(c, b) { strew(c, b, 58, 0.5, (x, y, q) => { c.save(); c.translate(x, y); c.globalAlpha = 0.28; c.fillStyle = '#ffd9a0'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 1.5 + q : 3.6 + q * 3; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.restore(); }); },
    edge(c, x, y, q) { if (y > 1360 && y < 1400 && q < 0.4) { c.save(); c.translate(x, y); line(c, 'M-5 1q-1 -7 -5 -9M0 1q0 -9 2 -12M5 1q1 -6 5 -8', 2.4, '#7fc08a'); if (q < 0.1) disc(c, 2, -14, 3.4, q < 0.05 ? '#ffd166' : '#ff8fa3'); c.restore(); } },
    wood: '#b9783f', iron: '#8f84c4', cloth: ['#7a4fb0', '#fff1cf'], stone: '#f7d6a4', pole: '#a98bd0',
    layers: [
      { f: 0, draw(c, w, h) {
        wash(c, w, h, [[0, '#181a4e'], [0.45, '#3f3a8f'], [0.78, '#9a5aa6'], [1, '#f08a7a']]); starsky(c, w, h * 0.8, 150, 1); c.save(); c.translate(w * 0.5, h * 0.42); c.strokeStyle = 'rgba(255,230,180,.2)'; for (const r of [150, 260, 380, 520]) { c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); for (let i = 0; i < 36; i++) { const q = (i / 36) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(q) * r, Math.sin(q) * r); c.lineTo(Math.cos(q) * (r + (i % 3 ? 7 : 15)), Math.sin(q) * (r + (i % 3 ? 7 : 15))); c.stroke(); } } c.restore();
        disc(c, w * 0.2, h * 0.22, 62, '#ffe9b8'); disc(c, w * 0.2 + 26, h * 0.22 - 12, 54, '#2a2a6e'); disc(c, w * 0.5 + 260 * Math.cos(-0.6), h * 0.42 + 260 * Math.sin(-0.6), 19, '#ff9f6b'); c.save(); c.translate(w * 0.5 + 380 * Math.cos(-2.5), h * 0.42 + 380 * Math.sin(-2.5)); disc(c, 0, 0, 24, '#ffd166'); c.scale(1, 0.32); c.beginPath(); c.arc(0, 0, 42, 0, 7); c.lineWidth = 9; c.strokeStyle = '#ffeec2'; c.stroke(); c.restore();
        for (const S of [[[0.72, 0.14], [0.77, 0.2], [0.84, 0.17], [0.88, 0.24], [0.83, 0.29], [0.77, 0.2]], [[0.3, 0.1], [0.34, 0.17], [0.4, 0.14], [0.43, 0.22]], [[0.06, 0.4], [0.1, 0.47], [0.16, 0.45], [0.14, 0.54]]]) { seg(c, S.flatMap(([x, y]) => [x * w, y * h]), 1.6, 'rgba(255,240,200,.4)'); for (const [x, y] of S) disc(c, x * w, y * h, 4.4, '#fff6d8'); }
      } },
      { f: 0.13, draw(c, w, h) { ridge(c, w, h, h * 0.76, 80, 170, 5, '#5b3f8c'); for (let i = 0; i < 6; i++) { const x = (i + 0.35 + at(i, 61) * 0.3) * (w / 5.6), y = h * 0.8, s = 0.8 + at(i, 62) * 0.5, col = '#6d4796'; if (i % 3 === 0) poly(c, [x - 90 * s, y, x + 60 * s, y - 150 * s, x + 74 * s, y - 150 * s, x + 74 * s, y], col); else if (i % 3 === 1) { rect(c, x - 40 * s, y - 80 * s, 80 * s, 90 * s, col); c.fillStyle = col; c.beginPath(); c.arc(x, y - 80 * s, 38 * s, Math.PI, 0); c.fill(); seg(c, [x, y - 118 * s, x, y - 140 * s], 3, col); } else { c.beginPath(); c.arc(x, y - 60 * s, 62 * s, 0, 7); c.lineWidth = 11 * s; c.strokeStyle = col; c.stroke(); } } } },
      { f: 0.36, draw(c, w, h) { ridge(c, w, h, h * 0.9, 40, 120, 7, '#3d2f73'); for (let i = 0; i < 18; i++) { const x = at(i, 95) * w, y = h * 0.9, s = 0.7 + at(i, 96) * 0.8; c.fillStyle = i % 2 ? '#352a68' : '#30265f'; c.beginPath(); c.moveTo(x, y - 170 * s); c.quadraticCurveTo(x + 30 * s, y - 50 * s, x + 17 * s, y + 20); c.lineTo(x - 17 * s, y + 20); c.quadraticCurveTo(x - 30 * s, y - 50 * s, x, y - 170 * s); c.fill(); } c.globalAlpha = 0.4; wash(c, w, h, [[0, '#f08a7a00'], [0.7, '#f08a7a00'], [1, '#f08a7a']]); c.globalAlpha = 1; } },
    ],
  },
};
export const themeOf = (k: ThemeK) => THEMES[k];

// ------------------------------------------------------------------ props
/** wall: behind the solid parts · skin: painted onto them · top: in front */
type Prop = { on: 'wall' | 'skin' | 'top'; draw(c: C, T: Theme, x: number, y: number, a: any[]): void };
const CLOTH = ['#e63946', '#f4a300', '#2a9d8f', '#fff3d6', '#d81e78', '#457bff', '#8ac926', '#ff8c5a'];
const mini = new Sheet(1.5);
const bulbs = (c: C, x: number, y: number, len = 26) => { seg(c, [x, y - 4, x, y + len], 2, '#1d1128'); parts(c, [[`M${x - 5} ${y + len}h10l2 6h-14z`, RUBBER, { w: 1.6 }]]); disc(c, x, y + len + 11, 7, '#fff2b0', 2); };
const PROPS: Record<string, Prop> = {
  hoarding: { on: 'wall', draw(c, T, x, y, [w, h]) {
    for (const q of [-1, 1]) { bar(c, [x + q * w * 0.36, y, x + q * w * 0.36, 1440], 8, '#8a5a6e', T.ink); } for (let yy = y + 40; yy < 1400; yy += 130) { seg(c, [x - w * 0.36, yy, x + w * 0.36, yy + 110], 3, '#6b4258'); seg(c, [x + w * 0.36, yy, x - w * 0.36, yy + 110], 3, '#6b4258'); }
    const X = x - w / 2, Y = y - h - 12; rect(c, X - 6, Y - 6, w + 12, h + 12, WOOD, 4, T.ink); c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip(); rect(c, X, Y, w, h, '#ffcf56'); rays(c, X + w * 0.27, Y + h * 0.58, 400, 18, '#f4772e', 0.75); c.save(); c.translate(X + w * 0.25, Y + h * 0.6); c.scale(1.35, 1.35); robot(c, mini, { look: 6, paint: 0, face: 1, aim: 0, vx: 0, vy: 0, ground: true, walk: 0, go: 0, t: 0, mood: 'glad', held: null, tape: null, hail: true }); c.restore();
    label(c, 'KADAK', X + w * 0.71, Y + h * 0.27, 40, '#7a1020', SHOUT, 400); label(c, 'CHAI', X + w * 0.71, Y + h * 0.53, 46, '#7a1020', SHOUT, 400); label(c, 'भाप से चले, आप से चले', X + w * 0.7, Y + h * 0.83, 13.5, '#3a1040'); c.restore(); c.lineWidth = 3; c.strokeStyle = T.ink; c.strokeRect(X, Y, w, h);
  } },
  tank: { on: 'skin', draw(c, _T, x, y, [rx, ry, col, t]) { c.save(); c.beginPath(); c.ellipse(x, y, rx + 3, ry + 3, 0, 0, 7); c.clip(); rect(c, x - rx - 4, y - ry - 4, 2 * rx + 8, 2 * ry + 8, col); dots(c, [x - rx, y, x + rx, y + ry], 10, 'rgba(0,0,0,.2)', (_x, yy) => ((yy - y) / ry) * 4.6); c.restore(); for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(x, y + i * ry * 0.3, rx * Math.sqrt(Math.max(0, 1 - (i * 0.3) ** 2)) * 0.98, 5, 0, 0, Math.PI); c.lineWidth = 2.6; c.strokeStyle = 'rgba(255,255,255,.16)'; c.stroke(); } label(c, t, x, y + 1, 19, '#f2e6c4'); } },
  chain: { on: 'wall', draw(c, T, x1, y1, [x2, y2]) { const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 12); for (let i = 0; i <= n; i++) { const q = i / n, x = x1 + (x2 - x1) * q, y = y1 + (y2 - y1) * q + Math.sin(q * Math.PI) * 16; disc(c, x, y, 5, 'rgba(0,0,0,0)', 5.4, T.ink); disc(c, x, y, 5, 'rgba(0,0,0,0)', 2.6, i % 2 ? BRASS : '#f0cf7a'); } } },
  tanklegs: { on: 'wall', draw(c, T, x, y, [h]) { for (const q of [-56, -20, 20, 56]) bar(c, [x + q, y - 8, x + q * 1.1, y + h], 5, T.iron, T.ink, 2); seg(c, [x - 56, y + 4, x + 22, y + h], 3, T.ink); seg(c, [x + 56, y + 4, x - 22, y + h], 3, T.ink); } },
  door: { on: 'wall', draw(c, T, x, y) { rect(c, x - 74, y - 118, 148, 118, '#2b1c38', 3, T.ink); rect(c, x - 66, y - 110, 132, 70, '#4f8fa8', 2.4, T.ink); for (let i = 0; i < 7; i++) seg(c, [x - 66, y - 102 + i * 9.5, x + 66, y - 102 + i * 9.5], 1.8, 'rgba(20,20,50,.35)'); rect(c, x - 60, y - 34, 120, 34, '#a8643a', 2.4, T.ink); for (let i = 0; i < 6; i++) { const jx = x - 50 + i * 20; parts(c, [[`M${jx - 7} ${y - 35}v-14q0 -3 3 -3h8q3 0 3 3v14z`, CLOTH[i % 8], { w: 1.8 }]]); } } },
  clothes: { on: 'wall', draw(c, T, x1, y1, [x2, y2, n]) {
    for (let i = 0; i < n; i++) { const q = (i + 0.55) / n, x = x1 + (x2 - x1) * q, y = y1 + (y2 - y1) * q + 4, k = Math.floor(at(x, y) * 4), col = CLOTH[Math.floor(at(x, y, 1) * 8)], w = Math.min(34, ((x2 - x1) / n) * 0.8);
      if (k === 0) part(c, `M${x - w / 2} ${y}h${w}v${w * 1.5}q${-w / 4} 6 ${-w / 2} 0q${-w / 4} -6 ${-w / 2} 0z`, col, { w: 2, ink: T.ink }); else if (k === 1) part(c, `M${x - w * 0.3} ${y}h${w * 0.6}l${w * 0.34} ${w * 0.36}l${-w * 0.24} ${w * 0.22}v${w * 0.7}h${-w * 0.8}v${-w * 0.7}l${-w * 0.24} ${-w * 0.22}z`, col, { w: 2, ink: T.ink });
      else if (k === 2) { part(c, `M${x - w * 0.3} ${y}h${w * 0.6}l2 ${w * 1.2}h${-w * 0.27}l${-w * 0.07} ${-w * 0.8}l${-w * 0.07} ${w * 0.8}h${-w * 0.27}z`, col, { w: 2, ink: T.ink }); } else { part(c, `M${x - w / 2} ${y}h${w}v${w * 2.1}l${-w * 0.25} -7l${-w * 0.25} 7l${-w * 0.25} -7l${-w * 0.25} 7z`, col, { w: 2, ink: T.ink }); seg(c, [x - w / 2 + 2, y + w * 1.6, x + w / 2 - 2, y + w * 1.6], 2.6, '#ffd166'); }
      rect(c, x - w * 0.25 - 1.5, y - 7, 3.4, 9, '#ffd166', 1, T.ink); rect(c, x + w * 0.25 - 1.5, y - 7, 3.4, 9, '#ffd166', 1, T.ink); }
  } },
  antenna: { on: 'wall', draw(c, T, x, y, [h]) { bar(c, [x, y, x, y - h], 3, STEEL, T.ink, 1.6); for (let i = 0; i < 5; i++) bar(c, [x - 26 + i * 3, y - h + 4 + i * 11, x + 26 - i * 3, y - h + 4 + i * 11], 2, STEEL, T.ink, 1.3); } },
  dish: { on: 'wall', draw(c, T, x, y) { bar(c, [x, y, x, y - 26], 4, IRON, T.ink, 1.8); c.save(); c.translate(x, y - 40); c.rotate(-0.6); c.beginPath(); c.ellipse(0, 0, 13, 27, 0, 0, 7); c.fillStyle = '#e9edf2'; c.fill(); c.lineWidth = 2.6; c.strokeStyle = T.ink; c.stroke(); bar(c, [0, 0, 24, 0], 2, IRON, T.ink, 1.4); disc(c, 25, 0, 4, '#d62828', 1.8, T.ink); c.restore(); } },
  pigeon: { on: 'wall', draw(c, T, x, y) { const f = at(x, y) < 0.5 ? -1 : 1; c.save(); c.translate(x, y); c.scale(f, 1); parts(c, [['M-13 -8q6 -9 15 -7q2 -6 7 -5q5 2 3 7q-1 9 -11 9q-9 0 -20 1z', '#8f9bb3', { w: 1.9, ink: T.ink }], ['M-9 -9q7 -3 10 1q-4 5 -10 3z', '#6b7690', { w: 1, k: 0 }]]); line(c, 'M12 -15l5 1.500', 2.2, '#f4a300'); disc(c, 8, -16, 1.4, '#1d1128'); line(c, 'M-1 -4v4M3 -4v4', 1.5, '#d9576b'); c.restore(); } },
  plant: { on: 'wall', draw(c, T, x, y) { for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.14 + i * 0.12); c.save(); c.translate(x, y - 24); c.rotate(a + Math.PI / 2); part(c, 'M0 0q-9 -14 0 -30q9 16 0 30', i % 2 ? '#4ca35a' : '#2f7a45', { w: 1.8, ink: T.ink }); c.restore(); } part(c, `M${x - 14} ${y - 25}h28l-4 25h-20z`, '#c8602f', { w: 2.4, ink: T.ink }); rect(c, x - 16, y - 28, 32, 7, '#de7d49', 2, T.ink); } },
  cot: { on: 'wall', draw(c, T, x, y) { for (const q of [-46, 46]) bar(c, [x + q, y, x + q, y - 32], 5, WOOD, T.ink, 2); rect(c, x - 48, y - 25, 96, 8, '#e8d2a0', 2.2, T.ink); for (let i = 0; i < 12; i++) seg(c, [x - 44 + i * 8, y - 24, x - 40 + i * 8, y - 18], 1.4, 'rgba(90,50,20,.6)'); part(c, `M${x + 14} ${y - 26}q2 -11 14 -11q16 0 16 11z`, '#d81e78', { w: 2, ink: T.ink }); } },
  cooler: { on: 'wall', draw(c, T, x, y) { for (const q of [-20, 20]) bar(c, [x + q, y, x + q, y - 24], 4, IRON, T.ink, 1.6); rect(c, x - 27, y - 74, 54, 52, '#5f9ea0', 2.6, T.ink); disc(c, x, y - 48, 18, '#2c4a5c', 2, T.ink); for (let i = 0; i < 6; i++) seg(c, [x - 17, y - 61 + i * 5, x + 17, y - 61 + i * 5], 1.5, 'rgba(230,250,250,.7)'); } },
  shelf: { on: 'wall', draw(c, T, x, y) { for (const [k, yy] of [[0, y - 64], [1, y - 98]] as [number, number][]) { for (let i = 0; i < 5; i++) { const jx = x - 40 + i * 20, q = at(jx, yy, k); if (q < 0.4) part(c, `M${jx - 7} ${yy}v-15q0 -2 2 -2h10q2 0 2 2v15z`, CLOTH[Math.floor(q * 20) % 8], { w: 1.7, ink: T.ink }); else if (q < 0.7) part(c, `M${jx - 5} ${yy}v-10q0 -5 3 -6v-6h4v6q3 1 3 6v10z`, GLASS, { w: 1.7, ink: T.ink }); else { disc(c, jx, yy - 8, 7.6, STEEL, 1.8, T.ink); } } rect(c, x - 52, yy, 104, 6, WOOD, 2, T.ink); } } },
  tv: { on: 'top', draw(c, T, x, y) { rect(c, x - 28, y - 40, 56, 40, WOOD, 2.6, T.ink); rect(c, x - 23, y - 35, 34, 28, '#bfe6e2', 2.2, T.ink); part(c, `M${x - 17} ${y - 10}q10 -16 14 -7q4 -8 8 7z`, '#2a9d8f', { w: 1.2, k: 0 }); disc(c, x + 19, y - 28, 3.4, BRASS, 1.4); disc(c, x + 19, y - 17, 3.4, BRASS, 1.4); line(c, `M${x - 6} ${y - 40}l-12 -16M${x - 2} ${y - 40}l11 -17`, 1.8, T.ink); glow(c, x - 6, y - 21, 60, '#9ff0ea', 0.3); } },
  calendar: { on: 'wall', draw(c, T, x, y) { rect(c, x - 17, y - 22, 34, 46, CREAM, 2, T.ink); rect(c, x - 17, y - 22, 34, 24, '#f4a300', 1.6, T.ink); disc(c, x, y - 9, 7, '#d62828', 1.4, T.ink); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) rect(c, x - 13 + i * 7, y + 6 + j * 6, 3.6, 3, '#7a4a6a'); } },
  bulb: { on: 'wall', draw(c, _T, x, y) { bulbs(c, x, y); glow(c, x, y + 37, 230, '#ffc765', 0.5); } },
  shopsign: { on: 'top', draw(c, T, x, y, [t]) { c.font = `800 20px ${FONT}`; const w = c.measureText(t).width + 44, Y = y - 52; rect(c, x - w / 2, Y - 18, w, 36, shade(T.cloth[0], -0.1), 3, T.ink); rect(c, x - w / 2 + 5, Y - 13, w - 10, 26, 'rgba(0,0,0,0)', 1.6, '#ffd166'); label(c, t, x, Y + 1.5, 20, '#fff3d6'); for (const q of [-1, 1]) disc(c, x + q * (w / 2 - 12), Y, 2.4, '#ffd166'); } },
  scooter: { on: 'wall', draw(c, T, x, y) { c.save(); c.translate(x, y); disc(c, -26, -11, 11, RUBBER, 2.2, T.ink); disc(c, 28, -11, 11, RUBBER, 2.2, T.ink); disc(c, -26, -11, 4, STEEL); disc(c, 28, -11, 4, STEEL); parts(c, [['M-42 -22q0 -20 22 -20h14l5 18h12l10 -30h8l4 32q-2 6 -8 6l-5 -8h-20q-6 12 -16 10l-10 -6q-8 -4 -16 -2z', '#3fa7a0', { w: 2.6, ink: T.ink }], ['M-32 -44h30q3 0 3 3.500q0 3 -3 3h-30q-4 0 -4 -3.500z', '#7a2d3a', { w: 2, ink: T.ink }], ['M20 -56l-9 -5', IRON, { line: 3, w: 1.6, ink: T.ink }]]); disc(c, 26, -48, 5, '#fff2b0', 1.8, T.ink); c.restore(); } },
  crates: { on: 'wall', draw(c, T, x, y) { for (const [dx, dy, s] of [[-34, 0, 42], [12, 0, 46], [-12, -44, 38]]) { rect(c, x + dx, y + dy - s, s, s, '#b9783f', 2.6, T.ink); seg(c, [x + dx + 4, y + dy - 4, x + dx + s - 4, y + dy - s + 4], 4, '#8a5429'); rect(c, x + dx + 3, y + dy - s + 3, s - 6, s - 6, 'rgba(0,0,0,0)', 1.8, 'rgba(60,25,10,.55)'); } } },
  smoke: { on: 'wall', draw() { /* the engine's lift: the view puffs it */ } },
  // ---- stepwell
  pillars: { on: 'wall', draw(c, T, x, y, [w, h, n]) {
    const x0 = x - w / 2, gap = w / n; rect(c, x0, y - 4, w, h + 4, '#6b3417'); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(20,5,0,.55)'); g.addColorStop(1, 'rgba(255,190,110,.12)'); c.fillStyle = g; c.fillRect(x0, y, w, h);
    for (let i = 0; i < n; i++) { const cx = x0 + (i + 0.5) * gap; c.beginPath(); c.moveTo(x0 + i * gap, y - 2); c.lineTo(x0 + (i + 1) * gap, y - 2); c.lineTo(x0 + (i + 1) * gap, y + 50); c.quadraticCurveTo(cx + gap * 0.3, y + 34, cx, y + 13); c.quadraticCurveTo(cx - gap * 0.3, y + 34, x0 + i * gap, y + 50); c.fillStyle = '#c98645'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = T.ink; c.stroke(); disc(c, cx, y + 6, 4, '#f2c177', 1.6, T.ink); }
    for (let i = 0; i <= n; i++) { const px = x0 + i * gap; rect(c, px - 9, y, 18, h, '#d99750', 2.4, T.ink); rect(c, px - 9, y, 6, h, 'rgba(90,35,10,.24)'); rect(c, px - 14, y + 44, 28, 10, '#eebf78', 2.2, T.ink); rect(c, px - 14, y + h - 13, 28, 13, '#eebf78', 2.2, T.ink); rect(c, px - 11, y + h * 0.5, 22, 7, '#eebf78', 1.8, T.ink); }
  } },
  flag: { on: 'wall', draw(c, T, x, y) { bar(c, [x, y, x, y - 92], 4, BRASS, T.ink, 1.8); part(c, `M${x + 2} ${y - 90}q24 -10 46 4q-16 8 -10 18q-20 -4 -36 4z`, '#f4772e', { w: 2.4, ink: T.ink }); disc(c, x, y - 95, 5, '#ffd166', 1.8, T.ink); } },
  torch: { on: 'wall', draw(c, T, x, y) { glow(c, x, y - 76, 170, '#ffab4a', 0.42); part(c, `M${x - 6} ${y - 62}h12l-3 24h-6z`, IRON, { w: 2.2, ink: T.ink }); bar(c, [x - 12, y - 48, x + 12, y - 48], 3, IRON, T.ink, 1.6); } },
  niche: { on: 'wall', draw(c, T, x, y) { part(c, `M${x - 20} ${y}v-34q2 -20 20 -28q18 8 20 28v34z`, '#3b1c0c', { w: 2.8, ink: T.ink, k: 0 }); glow(c, x, y - 16, 74, '#ffb84d', 0.75); part(c, `M${x - 9} ${y - 9}h18q-2 8 -9 8q-7 0 -9 -8z`, '#c8602f', { w: 1.8, ink: T.ink }); part(c, `M${x} ${y - 21}q6 7 0 12q-6 -5 0 -12z`, '#ffe08a', { w: 1.2, k: 0 }); } },
  tree: { on: 'wall', draw(c, T, x, y, [s]) { c.save(); c.translate(x, y); c.scale(s, s); for (const q of [-52, -30, 34, 58]) seg(c, [q, -120, q + 5, -50, q, -8], 3, '#8a6a3c'); part(c, 'M-24 2q14 -40 8 -90q-4 -30 -30 -46l10 -8q24 14 32 34q8 -26 34 -40l9 9q-28 18 -28 50q-2 50 14 91z', '#8a5a35', { w: 3, ink: T.ink }); for (const [bx, by, r, col] of [[-60, -140, 44, '#4f7a35'], [58, -146, 46, '#4f7a35'], [-26, -178, 50, '#5f8f3c'], [30, -182, 50, '#5f8f3c'], [0, -150, 44, '#6fa045']] as [number, number, number, string][]) { disc(c, bx, by, r, col, 3, T.ink); } for (const [bx, by, r, col] of [[-60, -143, 40, '#4f7a35'], [58, -149, 42, '#4f7a35'], [-26, -181, 46, '#5f8f3c'], [30, -185, 46, '#5f8f3c'], [0, -153, 41, '#6fa045']] as [number, number, number, string][]) disc(c, bx, by, r, col); strew(c, [-100, -230, 100, -100], 18, 0.6, (px, py, q) => { if (Math.hypot(px, (py + 160) * 1.3) < 90) line(c, `M${px - 4} ${py}q4 -5 8 0`, 2, q < 0.5 ? '#3f6329' : '#94c25a'); }); c.restore(); } },
  lotus: { on: 'top', draw(c, T, x, y) { c.save(); c.translate(x, y - 1); c.fillStyle = '#3f8a5c'; c.beginPath(); c.ellipse(-22, 2, 22, 5, 0, 0, 7); c.ellipse(26, 3, 18, 4, 0, 0, 7); c.fill(); for (const q of [-0.9, 0.9, -0.45, 0.45, 0]) { c.save(); c.rotate(q); part(c, 'M0 1q-8 -10 0 -22q8 12 0 22', q ? '#f28fb0' : '#ffc2d4', { w: 1.8, ink: T.ink }); c.restore(); } c.restore(); } },
  steps: { on: 'wall', draw() { /* painted by the far wall */ } },
  // ---- scrapyard
  mast: { on: 'wall', draw(c, T, x, y, [h]) { for (const q of [-30, 30]) bar(c, [x + q, y, x + q, y + h + 40], 8, T.iron, T.ink); for (let yy = y; yy < y + h; yy += 62) { bar(c, [x - 30, yy, x + 30, yy + 62], 4, shade(T.iron, -0.12), T.ink, 2); bar(c, [x + 30, yy, x - 30, yy + 62], 4, shade(T.iron, -0.12), T.ink, 2); } } },
  crane: { on: 'top', draw(c, T, x, y) { rect(c, x + 14, y + 20, 56, 46, '#bfe6e2', 3, T.ink); seg(c, [x + 22, y + 58, x + 56, y + 26], 4, 'rgba(255,255,255,.75)'); label(c, 'No 7', x + 108, y + 66, 26, '#0a0d18', SHOUT, 400); } },
  bus: { on: 'skin', draw(c, T, x, y) { rect(c, x, y, 400, 162, '#d9a02c'); rect(c, x, y, 400, 24, '#c0392b'); rect(c, x, y + 140, 400, 22, '#c0392b'); for (let i = 0; i < 9; i++) disc(c, x + 26 + i * 44, y + 12, 3, '#ffd98a', 1.4, T.ink); label(c, 'KABAAD EXPRESS', x + 200, y + 152, 14, '#fff3d6'); } },
  buswheels: { on: 'top', draw(c, T, x, y) { for (const q of [84, 316]) { disc(c, x + q, y + 166, 27, RUBBER, 3, T.ink); disc(c, x + q, y + 166, 11, STEEL, 2, T.ink); } for (let i = 0; i < 5; i++) rect(c, x + 34 + i * 70, y + 26, 6, 26, '#c0392b', 1.8, T.ink); } },
  cars: { on: 'top', draw(c, T, x, y) { const car = (X: number, Y: number, w: number, col: string) => { part(c, `M${X + 6} ${Y + 70}q-8 -2 -6 -18q2 -14 22 -16q14 -32 40 -34h${w - 118}q22 2 36 32q22 2 20 20q0 14 -8 16z`, col, { w: 3, ink: T.ink, s: [3, -4] }); part(c, `M${X + 40} ${Y + 34}q8 -22 24 -23h${w / 2 - 70}v23z`, '#23324a', { w: 2.2, ink: T.ink, k: 0 }); part(c, `M${X + w / 2 + 4} ${Y + 34}v-23h${w / 2 - 66}q14 2 22 23z`, '#23324a', { w: 2.2, ink: T.ink, k: 0 }); disc(c, X + 9, Y + 50, 5, '#ffe9a8', 1.8, T.ink); for (const q of [46, w - 46]) { c.fillStyle = T.ink; c.beginPath(); c.arc(X + q, Y + 70, 18, Math.PI, 0); c.fill(); } line(c, `M${X + 22} ${Y + 56}h${w - 44}`, 2, 'rgba(255,255,255,.3)'); }; car(x, y, 214, '#7a6a9c'); car(x + 34, y + 70, 200, '#c98a2c'); car(x + 10, y + 140, 220, '#b9473b'); } },
  container: { on: 'skin', draw(c, _T, x, y, [w, h]) { for (let i = 0; i < w / 18; i++) rect(c, x + i * 18, y, 7, h, 'rgba(0,0,0,.14)'); rect(c, x, y, w, 6, 'rgba(255,255,255,.2)'); } },
  containerside: { on: 'wall', draw(c, T, x, y, [w, h, col, t]) { rect(c, x, y, w, h, col); for (let i = 0; i < w / 22; i++) { rect(c, x + i * 22, y, 9, h, 'rgba(0,0,0,.2)'); rect(c, x + i * 22 + 9, y, 2.4, h, 'rgba(255,255,255,.09)'); } label(c, t, x + w / 2, y + h / 2, 40, 'rgba(255,255,255,.2)', SHOUT, 400); void T; } },
  pipe: { on: 'top', draw(c, T, x, y, [w, h]) { for (const q of [0, w - 18]) rect(c, x + q, y - 5, 18, h * 0.16 + 5, '#b5bbc4', 2.6, T.ink); for (const q of [0, w - 18]) rect(c, x + q, y + h - 20, 18, 24, '#b5bbc4', 2.6, T.ink); } },
  tyre: { on: 'top', draw(c, T, x, y, [r, up, kind]) { const top = up as number; if (kind === 'pole') { bar(c, [x - 62, 1036, x - 62, top - 10, x + 6, top - 10], 7, T.iron, T.ink); bar(c, [x - 62, top + 34, x - 22, top - 8], 4, T.iron, T.ink, 2); } for (let yy = top; yy < y - r; yy += 13) { c.beginPath(); c.ellipse(x, yy + 6, ((yy - top) / 13) & 1 ? 2.4 : 4.6, 7.5, 0, 0, 7); c.lineWidth = 3; c.strokeStyle = '#8a94a6'; c.stroke(); } disc(c, x, y, r + 1, '#343848', 3.6, T.ink); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; seg(c, [x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82, x + Math.cos(a + 0.12) * r * 0.98, y + Math.sin(a + 0.12) * r * 0.98], 3.4, '#1c1f2c'); } disc(c, x, y, r * 0.52, '#8a94a6', 3, T.ink); disc(c, x, y, r * 0.18, '#3a4152', 2, T.ink); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; disc(c, x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, 3, '#3a4152'); } } },
  lamp: { on: 'wall', draw(c, T, x, y) { const h = 178, L = (at(x, y) < 0.5 ? -1 : 1) * 46; c.save(); const g = c.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, 'rgba(255,214,120,.5)'); g.addColorStop(1, 'rgba(255,214,120,0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.moveTo(x + L - 10, y - h + 8); c.lineTo(x + L + 10, y - h + 8); c.lineTo(x + L + 92, y + 6); c.lineTo(x + L - 92, y + 6); c.fill(); c.restore(); bar(c, [x, y + 6, x, y - h, x + L, y - h - 4], 6, '#59627a', T.ink); part(c, `M${x + L - 17} ${y - h + 5}q2 -14 17 -14q15 0 17 14z`, '#d98a2b', { w: 2.4, ink: T.ink }); disc(c, x + L, y - h + 7, 6, '#fff2b0', 1.8, T.ink); glow(c, x + L, y - h + 8, 90, '#ffd27a', 0.8); } },
  heap: { on: 'wall', draw(c, T, x, y) { c.save(); c.translate(x, y + 10); bar(c, [-70, 0, -96, -58], 9, '#7f8aa0', T.ink); disc(c, -36, -16, 24, '#a8643a', 3, T.ink); disc(c, -36, -16, 9, T.ink); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; c.save(); c.translate(-36, -16); c.rotate(a); rect(c, 22, -5, 9, 10, '#a8643a', 2.4, T.ink); c.restore(); } rect(c, 4, -46, 52, 48, '#4f8f6a', 3, T.ink); disc(c, 30, -22, 14, '#23324a', 2.4, T.ink); bar(c, [66, 0, 88, -70, 104, -74], 7, '#b9473b', T.ink); c.restore(); } },
  fanpile: { on: 'wall', draw(c, T, x, y) { for (const [dx, dy, r] of [[-22, -20, 20], [22, -18, 18], [2, -52, 19]]) { disc(c, x + dx, y + dy, r, '#dfe7ee', 5, T.ink); for (let i = 0; i < 4; i++) { c.save(); c.translate(x + dx, y + dy); c.rotate(i * 1.57 + dx); part(c, 'M1 -2q6 -9 12 -2q0 7 -10 5z', '#3f8f86', { w: 1.6, ink: T.ink }); c.restore(); } disc(c, x + dx, y + dy, 4, '#d98a2b', 1.6, T.ink); } } },
  washer: { on: 'wall', draw(c, T, x, y) { rect(c, x - 30, y - 62, 60, 62, '#dfe7ee', 3, T.ink); disc(c, x, y - 27, 20, '#7fb0c4', 3, T.ink); disc(c, x, y - 27, 11, '#4c7f96'); rect(c, x - 26, y - 57, 34, 8, '#8a94a6'); disc(c, x + 20, y - 53, 4, '#d62828', 1.4, T.ink); } },
  fridge: { on: 'wall', draw(c, T, x, y) { c.save(); c.translate(x, y); c.rotate(0.07); rect(c, -30, -118, 60, 120, '#c95a4a', 3, T.ink); seg(c, [-30, -78, 30, -78], 2.6, T.ink); rect(c, 14, -106, 6, 18, STEEL, 1.6, T.ink); rect(c, 14, -70, 6, 26, STEEL, 1.6, T.ink); c.restore(); } },
  grate: { on: 'wall', draw(c, T, x, y) { disc(c, x, y - 62, 42, '#1a1520', 5, '#6b5a58'); for (let i = -3; i <= 3; i++) { const h = Math.sqrt(1 - (i / 3.6) ** 2) * 40; bar(c, [x + i * 11, y - 62 - h, x + i * 11, y - 62 + h], 3.4, '#8a7a70', T.ink, 1.5); } } },
  // ---- tea hills
  cable: { on: 'wall', draw(c, T, x1, y1, [x2, y2]) { c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, y1 + 6, x2, y2); c.lineWidth = 5; c.strokeStyle = T.ink; c.stroke(); } },
  pylon: { on: 'wall', draw(c, T, x, y, [h]) { bar(c, [x - 34, y + 20, x - 9, y - h], 6, T.iron, T.ink); bar(c, [x + 34, y + 20, x + 9, y - h], 6, T.iron, T.ink); const n = 5; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, wa = 34 - 25 * a, wb = 34 - 25 * b, ya = y + 20 - (h + 20) * a, yb = y + 20 - (h + 20) * b; bar(c, [x - wa, ya, x + wb, yb], 3.4, T.iron, T.ink, 1.8); bar(c, [x + wa, ya, x - wb, yb], 3.4, T.iron, T.ink, 1.8); } rect(c, x - 34, y - h - 8, 68, 11, T.iron, 2.6, T.ink); disc(c, x, y - h - 3, 13, STEEL, 3, T.ink); disc(c, x, y - h - 3, 4, T.ink); } },
  hut: { on: 'wall', draw(c, T, x, y) { rect(c, x - 52, y - 66, 104, 84, '#f2e2c4', 3, T.ink); rect(c, x - 14, y - 40, 30, 58, '#3f7d8c', 2.4, T.ink); rect(c, x - 44, y - 44, 22, 20, '#ffe08a', 2.2, T.ink); rect(c, x + 24, y - 44, 22, 20, '#ffe08a', 2.2, T.ink); poly(c, [x - 68, y - 62, x - 34, y - 104, x + 34, y - 104, x + 68, y - 62], '#c0533a', 3, T.ink); for (let i = 0; i < 6; i++) seg(c, [x - 50 + i * 20, y - 64, x - 28 + i * 11.5, y - 102], 1.6, 'rgba(60,15,10,.5)'); rect(c, x + 22, y - 122, 13, 24, '#8a5a4a', 2.4, T.ink); } },
  stack: { on: 'wall', draw(c, T, x, y, [w, h]) { part(c, `M${x - w / 2} ${y}q8 ${h * 0.4} -14 ${h}h${w + 28}q-22 ${-h * 0.6} -14 ${-h}z`, '#8fae96', { w: 3, ink: mix(T.ink, '#8fae96', 0.45), s: [5, -4] }); for (let i = 1; i < h / 44; i++) seg(c, [x - w * 0.3, y + i * 44, x + w * 0.1, y + i * 44 - 8], 2.4, 'rgba(18,48,31,.25)'); } },
  pluckers: { on: 'wall', draw(c, T, x, y) { for (const [dx, col] of [[0, '#d81e78'], [38, '#f4a300']] as [number, string][]) { const X = x + dx; part(c, `M${X - 13} ${y}q0 -26 13 -26q13 0 13 26z`, col, { w: 2.2, ink: T.ink }); disc(c, X, y - 32, 8, '#a8643a', 2, T.ink); part(c, `M${X - 10} ${y - 32}q0 -12 10 -12q10 0 10 12q-10 -6 -20 0z`, col, { w: 2, ink: T.ink }); part(c, `M${X - 25} ${y - 26}h15l-2 18h-11z`, '#d9a066', { w: 2, ink: T.ink }); } } },
  shade: { on: 'wall', draw(c, T, x, y, [s]) { c.save(); c.translate(x, y + 8); c.scale(s, s); bar(c, [0, 6, -3, -90, 2, -168], 9, '#b9a88a', T.ink); for (const q of [[-3, -88, -44, -122], [-2, -104, 42, -136]]) bar(c, q, 4, '#b9a88a', T.ink, 2); for (const lay of [0, 1]) for (const [bx, by, r] of [[-46, -128, 30], [44, -142, 32], [-20, -166, 34], [22, -182, 34], [0, -210, 28]]) { if (!lay) disc(c, bx, by, r, '#2f7a45', 5.4, T.ink); else { disc(c, bx, by, r, '#3a8f55'); disc(c, bx + 5, by - 6, r * 0.72, '#57b069'); } } c.restore(); } },
  basket: { on: 'wall', draw(c, T, x, y) { part(c, `M${x - 20} ${y - 26}h40l-7 28h-26z`, '#d9a066', { w: 2.4, ink: T.ink }); for (let i = 0; i < 3; i++) seg(c, [x - 17 + i, y - 18 + i * 7, x + 17 - i, y - 18 + i * 7], 1.6, 'rgba(90,50,20,.5)'); for (let i = 0; i < 7; i++) { c.save(); c.translate(x - 15 + i * 5, y - 27); c.rotate((i - 3) * 0.3); part(c, 'M0 2q-5 -7 0 -14q5 7 0 14', i % 2 ? '#6cbf5f' : '#3a8f55', { w: 1.4, ink: T.ink }); c.restore(); } } },
  mushroom: { on: 'wall', draw(c, T, x, y) { glow(c, x, y - 18, 80, '#8ff0c4', 0.55); for (const [dx, s] of [[0, 1], [22, 0.62], [-18, 0.5]]) { c.save(); c.translate(x + dx, y + 2); c.scale(s, s); part(c, 'M-6 0q2 -16 0 -24h12q-2 8 0 24z', CREAM, { w: 2.2, ink: T.ink }); part(c, 'M-21 -22q2 -21 21 -21q19 0 21 21q-21 7 -42 0z', '#4fd6b8', { w: 2.4, ink: T.ink }); for (const [a, b] of [[-9, -29], [3, -35], [11, -27]]) disc(c, a, b, 2.8, '#e6fff6'); c.restore(); } } },
  signpost: { on: 'wall', draw(c, T, x, y, [t]) { bar(c, [x, y + 6, x, y - 84], 7, WOOD, T.ink); poly(c, [x - 58, y - 84, x + 48, y - 84, x + 66, y - 68, x + 48, y - 52, x - 58, y - 52], '#e8c98a', 2.8, T.ink); label(c, t, x - 2, y - 67, 17, T.ink); } },
  // ---- junction
  tracks: { on: 'top', draw(c, T, x, y, [w]) { for (let i = 0; i < w / 40; i++) { const X = x + i * 40; rect(c, X + 6, y - 2, 26, 9, '#7a5a42', 2, T.ink); } strew(c, [x, y + 8, x + w, y + 24], 14, 0.9, (px, py, q) => disc(c, px, py, 3 + q * 3.4, q < 0.5 ? '#7d8098' : '#62657e', 1.4, T.ink)); rect(c, x, y - 9, w, 6, '#aeb6cc', 2, T.ink); rect(c, x, y - 9, w, 2, '#e9edf7'); } },
  tunnel: { on: 'top', draw(c, T, x, y) { const d = x < 100 ? 1 : -1; part(c, `M${x - d * 30} ${y + 4}v-196q${d * 96} 6 ${d * 96} 96v100z`, '#11111f', { w: 0, k: 0 }); for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i / 6.4) * (Math.PI / 2); c.save(); c.translate(x - d * 30 + d * Math.cos(a) * 100, y - 92 + Math.sin(a) * 100); c.rotate(d > 0 ? a : Math.PI - a); rect(c, -15, -13, 30, 26, i % 2 ? '#a9aec6' : '#8f95b0', 2.4, T.ink); c.restore(); } for (let i = 0; i < 4; i++) rect(c, x + d * 70 - 15, y - 90 + i * 23, 30, 23, i % 2 ? '#8f95b0' : '#a9aec6', 2.4, T.ink); } },
  station: { on: 'skin', draw(c, T, x, y, [w, h]) { rect(c, x, y, w, 14, '#e9dcc0'); for (const yy of [y + 214, y + 220]) rect(c, x, yy, w, 5, '#e9dcc0'); void h; void T; } },
  arches: { on: 'wall', draw(c, T, x, y, [w, h, n]) { for (let i = 0; i < n; i++) { const cx = x + ((i + 0.5) * w) / n, aw = (w / n) * 0.32; part(c, `M${cx - aw} ${y + h}v${-h * 0.5}q0 ${-aw} ${aw} ${-aw}q${aw} 0 ${aw} ${aw}v${h * 0.5}z`, '#8fb7c9', { w: 2.6, ink: T.ink, k: 0 }); seg(c, [cx, y + h, cx, y + h * 0.5 - aw], 2.6, T.ink); seg(c, [cx - aw, y + h * 0.66, cx + aw, y + h * 0.66], 2.6, T.ink); glow(c, cx, y + h * 0.7, 60, '#d9ecf2', 0.2); } } },
  cabin: { on: 'top', draw(c, T, x, y) { poly(c, [x - 56, y - 26, x - 30, y - 62, x + 330, y - 62, x + 356, y - 26], '#33788a', 3.4, T.ink); for (let i = 0; i < 17; i++) seg(c, [x - 40 + i * 23, y - 28, x - 22 + i * 20.6, y - 60], 1.8, 'rgba(10,25,40,.4)'); part(c, `M${x - 56} ${y - 27}h412v10l-8 9l-8 -9l-8 9l-8 -9l-8 9l-8 -9${'l-8 9l-8 -9'.repeat(22)}h-12z`, '#f2efe2', { w: 2.2, ink: T.ink }); label(c, 'CABIN — A', x + 150, y + 21, 20, '#fff3d6'); } },
  clock: { on: 'wall', draw(c, T, x, y) { bar(c, [x, y, x, y + 26], 4, IRON, T.ink, 1.8); disc(c, x, y + 50, 26, '#2c3350', 3, T.ink); disc(c, x, y + 50, 20, '#fff8e6', 2, T.ink); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; seg(c, [x + Math.cos(a) * 15, y + 50 + Math.sin(a) * 15, x + Math.cos(a) * 18, y + 50 + Math.sin(a) * 18], 1.8, T.ink); } seg(c, [x, y + 50, x + 5, y + 41], 3, T.ink); seg(c, [x, y + 50, x + 13, y + 55], 2.2, T.ink); } },
  nameboard: { on: 'wall', draw(c, T, x, y, [t]) { const hang = y < 1100, Y = hang ? y + 32 : y - 96; if (hang) for (const q of [-46, 46]) seg(c, [x + q, y, x + q, Y], 3, T.ink); else for (const q of [-66, 66]) bar(c, [x + q, y, x + q, Y], 6, '#5f6f8f', T.ink); const w = hang ? 150 : 178, h = hang ? 34 : 56; rect(c, x - w / 2, Y, w, h, '#ffd23f', 3, T.ink); label(c, t, x, Y + (hang ? h / 2 + 1 : 20), hang ? 20 : 23, '#17172b'); if (!hang) label(c, 'झुमरी जं.', x, Y + 42, 16, '#17172b'); } },
  signal: { on: 'wall', draw(c, T, x, y) { bar(c, [x, y, x, y - 208], 7, '#e9edf7', T.ink); for (let i = 0; i < 4; i++) rect(c, x - 3.5, y - 200 + i * 52, 7, 22, '#2c3350'); c.save(); c.translate(x, y - 196); c.rotate(0.55); rect(c, -8, -8, 62, 15, '#d62828', 2.6, T.ink); rect(c, 38, -8, 7, 15, '#fff3d6'); c.restore(); disc(c, x - 13, y - 192, 7, '#7ae582', 2, T.ink); } },
  bench: { on: 'wall', draw(c, T, x, y) { for (const q of [-34, 34]) bar(c, [x + q, y, x + q, y - 40], 4, IRON, T.ink, 1.8); for (const q of [18, 32, 41]) rect(c, x - 44, y - q - 3, 88, 6, '#2e8b6f', 2, T.ink); } },
  teastall: { on: 'wall', draw(c, T, x, y) { rect(c, x - 50, y - 52, 100, 52, '#a8643a', 3, T.ink); rect(c, x - 44, y - 40, 88, 26, '#2e6b57', 2, T.ink); label(c, 'चाय ₹10', x, y - 26, 18, '#ffd23f'); for (const q of [-48, 48]) bar(c, [x + q, y - 52, x + q, y - 122], 4, WOOD, T.ink, 1.8); for (let i = 0; i < 6; i++) { c.beginPath(); c.rect(x - 60 + i * 20, y - 132, 20, 20); c.arc(x - 50 + i * 20, y - 112, 10, 0, Math.PI); c.fillStyle = i % 2 ? '#fff3d6' : '#d62828'; c.fill(); c.lineWidth = 2; c.strokeStyle = T.ink; c.stroke(); } part(c, `M${x - 34} ${y - 53}q-3 -20 10 -20h12q13 0 10 20z`, STEEL, { w: 2.2, ink: T.ink }); for (let i = 0; i < 3; i++) part(c, `M${x + 8 + i * 13} ${y - 66}h9l-2 13h-5z`, '#d9843b', { w: 1.6, ink: T.ink }); glow(c, x, y - 92, 110, '#ffc765', 0.45); } },
  trolleycart: { on: 'wall', draw(c, T, x, y) { bar(c, [x - 58, y - 26, x + 48, y - 26], 6, WOOD, T.ink); for (const q of [-34, 26]) { disc(c, x + q, y - 11, 11, RUBBER, 2.4, T.ink); disc(c, x + q, y - 11, 4, STEEL); } for (const [dx, w, h, col] of [[-48, 38, 26, '#c0533a'], [-6, 42, 32, '#2f6f8f'], [-36, 30, 20, '#d9a02c']] as [number, number, number, string][]) { const yy = dx === -36 ? y - 56 : y - 30; rect(c, x + dx, yy - h, w, h, col, 2.4, T.ink); seg(c, [x + dx + w * 0.3, yy - h, x + dx + w * 0.3, yy], 2, 'rgba(20,10,30,.45)'); } } },
  wagon: { on: 'top', draw(c, T, x, y, [w, h]) { for (const q of [52, 112, w - 112, w - 52]) { disc(c, x + q, y + h + 4, 17, '#3c4258', 3, T.ink); disc(c, x + q, y + h + 4, 6, STEEL, 1.6, T.ink); } for (let i = 0; i < 8; i++) rect(c, x + 8 + i * ((w - 22) / 7), y + 3, 6, 12, '#a86a44', 1.6, T.ink); label(c, 'माल · 42 T', x + w / 2, y + h - 8, 13, '#ffd9a0'); } },
  towerlegs: { on: 'wall', draw(c, T, x, y, [h]) { for (const q of [-74, 74]) bar(c, [x + q * 0.8, y - 20, x + q, y + h], 8, T.iron, T.ink); for (let i = 0; i < 3; i++) { const a = y + (i * h) / 3, b = y + ((i + 1) * h) / 3; seg(c, [x - 62, a, x + 68, b], 3.4, T.ink); seg(c, [x + 62, a, x - 68, b], 3.4, T.ink); } bar(c, [x, y, x, y + h], 5, T.iron, T.ink, 2); } },
  railing: { on: 'wall', draw(c, T, x, y, [w]) { for (let i = 0; i <= w / 44; i++) { const X = x + i * 44; bar(c, [X, y, X, y - 36], 3, T.iron, T.ink, 1.5); if (i < w / 44 - 0.5) { seg(c, [X, y - 4, X + 44, y - 32], 1.8, T.ink); seg(c, [X, y - 32, X + 44, y - 4], 1.8, T.ink); } } bar(c, [x, y - 37, x + w, y - 37], 4, T.iron, T.ink, 1.8); } },
  trunks: { on: 'top', draw(c, T, x, y, [w, h]) { rect(c, x, y, w, h * 0.5, '#c0533a', 2.8, T.ink); rect(c, x, y + h * 0.5, w, h * 0.5, '#2f6f8f', 2.8, T.ink); for (const yy of [y, y + h * 0.5]) { for (const q of [0.22, 0.78]) rect(c, x + w * q - 3, yy, 6, h * 0.5, 'rgba(20,10,30,.4)'); disc(c, x + w / 2, yy + h * 0.25, 3.6, BRASS, 1.5, T.ink); } } },
  poles: { on: 'wall', draw(c, T, x, y, [w]) { for (const q of [18, w / 2, w - 18]) { bar(c, [x + q, y, x + q, 1210], 8, '#8593b4', T.ink); rect(c, x + q - 9, 1192, 18, 18, '#8593b4', 2.4, T.ink); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + q, y + 52); c.quadraticCurveTo(x + q + s * 6, y + 14, x + q + s * 42, y + 6); c.lineWidth = 6; c.strokeStyle = T.ink; c.stroke(); c.lineWidth = 2.6; c.strokeStyle = '#8593b4'; c.stroke(); } } } },
  levers: { on: 'wall', draw(c, T, x, y) { rect(c, x - 58, y - 14, 116, 14, IRON, 2.4, T.ink); ['#d62828', '#ffd23f', '#2a9d8f', '#d62828', '#457bff', '#fff3d6'].forEach((q, i) => { const a = -Math.PI / 2 + (at(i, 7) - 0.5) * 0.8, X = x - 46 + i * 18; bar(c, [X, y - 12, X + Math.cos(a) * 46, y - 12 + Math.sin(a) * 46], 3.4, STEEL, T.ink, 1.6); bar(c, [X + Math.cos(a) * 36, y - 12 + Math.sin(a) * 36, X + Math.cos(a) * 50, y - 12 + Math.sin(a) * 50], 6, q, T.ink, 1.8); }); } },
  // ---- the astronomer's garden
  dialmarks: { on: 'top', draw(c, _T, x1, y1, [x2, y2]) { const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, s = x2 > x1 ? 1 : -1; for (let i = 1; i < L / 26; i++) { const d = i * 26, big = i % 5 === 0, h = big ? 26 : 13; seg(c, [x1 + ux * d - uy * 13 * s, y1 + uy * d + ux * 13 * s, x1 + ux * d - uy * (13 + h) * s, y1 + uy * d + ux * (13 + h) * s], big ? 3.4 : 2.2, 'rgba(70,20,70,.6)'); } } },
  ring: { on: 'wall', draw(c, T, x, y, [r]) { bar(c, [x, y + r, x, y + r + 48], 9, BRASS, T.ink); for (const [rx, ry, a] of [[r, r, 0], [r, r * 0.3, 0.42], [r * 0.34, r, 0.2]]) { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.lineWidth = 11; c.strokeStyle = T.ink; c.stroke(); c.lineWidth = 6; c.strokeStyle = BRASS; c.stroke(); } bar(c, [x - r * 0.7, y + r * 0.72, x + r * 0.7, y - r * 0.72], 4, STEEL, T.ink, 1.8); disc(c, x, y, 15, '#ff9f6b', 3, T.ink); } },
  gongframe: { on: 'wall', draw(c, T, x, y1, [y2]) { for (const q of [-22, 22]) seg(c, [x + q, y1, x + q * 0.9, y2 - 38], 3.4, T.ink); } },
  starmap: { on: 'wall', draw(c, T, x, y) { disc(c, x, y, 46, '#2b2d6e', 3.4, T.ink); c.beginPath(); c.arc(x, y, 40, 0, 7); c.lineWidth = 2; c.strokeStyle = BRASS; c.stroke(); const p: number[] = []; for (let i = 0; i < 6; i++) { const a = at(x + i, y) * 6.28, r = 10 + at(x, y + i) * 24; p.push(x + Math.cos(a) * r, y + Math.sin(a) * r); } seg(c, p, 1.4, 'rgba(255,240,200,.6)'); for (let i = 0; i < p.length; i += 2) disc(c, p[i], p[i + 1], 2.8, '#fff6d8'); } },
  globe: { on: 'wall', draw(c, T, x, y, [h]) { part(c, `M${x - 20} ${y + 26}q8 ${h * 0.4} -4 ${h}h48q-12 ${-h * 0.6} -4 ${-h}z`, '#c98ab0', { w: 3, ink: T.ink, s: [5, -4] }); rect(c, x - 34, y + h * 0.5 + 10, 68, 10, '#e8b4c8', 2.6, T.ink); disc(c, x, y - 26, 30, '#3f7fc0', 3.2, T.ink); part(c, `M${x - 16} ${y - 42}q14 -8 18 4q10 4 2 12q-2 12 -12 8q-12 -4 -8 -24z`, '#6cbf5f', { w: 1.6, ink: T.ink, k: 0 }); c.beginPath(); c.arc(x, y - 26, 37, -1.9, 1.3); c.lineWidth = 7; c.strokeStyle = T.ink; c.stroke(); c.lineWidth = 3; c.strokeStyle = BRASS; c.stroke(); } },
  cypress: { on: 'wall', draw(c, T, x, y, [s]) { c.save(); c.translate(x, y + 4); c.scale(s, s); rect(c, -5, -20, 10, 22, '#7a4a35', 2.4, T.ink); part(c, 'M0 -190q38 100 24 170q-24 14 -48 0q-14 -70 24 -170z', '#2f7a5c', { w: 3.2, ink: T.ink, s: [5, -3] }); for (let i = 0; i < 9; i++) line(c, `M${-8 + (i % 3) * 8} ${-140 + i * 13}q3 7 0 14`, 2.2, '#1f5a44'); c.restore(); } },
  telescope: { on: 'wall', draw(c, T, x, y) { for (const q of [-16, 0, 16]) bar(c, [x, y - 34, x + q, y], 3.4, WOOD, T.ink, 1.6); c.save(); c.translate(x, y - 38); c.rotate(-0.62); rect(c, -28, -7, 40, 14, BRASS, 2.6, T.ink); rect(c, 10, -10, 28, 20, shade(BRASS, -0.12), 2.6, T.ink); rect(c, -38, -5, 11, 10, RUBBER, 2.2, T.ink); c.restore(); } },
  fountain: { on: 'wall', draw(c, T, x, y) { part(c, `M${x - 44} ${y - 16}h88q-4 18 -28 18h-32q-24 0 -28 -18z`, '#f7d6a4', { w: 3, ink: T.ink }); for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x, y - 18); c.quadraticCurveTo(x + i * 13, y - 74 + Math.abs(i) * 12, x + i * 17, y - 17); c.lineWidth = 3; c.strokeStyle = 'rgba(200,235,255,.85)'; c.stroke(); } } },
};

// ------------------------------------------------------------------ ledges
function ledge(c: C, T: Theme, p: Plank) {
  const { x1, y1, x2, y2 } = p, k = p.kind ?? 'wood', w = x2 - x1;
  c.save(); c.translate(x1, y1); c.rotate(Math.atan2(y2 - y1, w)); const L = Math.hypot(w, y2 - y1);
  if (k === 'rope') { seg(c, [0, 3, L, 3], 9, T.ink); seg(c, [0, 3, L, 3], 4.4, '#e8d2a0'); for (let x = 8; x < L; x += 15) rect(c, x - 5, -1, 10, 7, T.wood, 1.8, T.ink); }
  else if (k === 'awning') {
    const n = Math.max(3, Math.round(L / 22)), s = L / n;
    for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(i * s, 4); c.lineTo((i + 1) * s, 4); c.lineTo((i + 1) * s, 17); c.arc((i + 0.5) * s, 17, s / 2, 0, Math.PI); c.closePath(); c.fillStyle = T.cloth[i % 2]; c.fill(); c.lineWidth = 2.4; c.strokeStyle = T.ink; c.stroke(); }
    rect(c, -3, 0, L + 6, 8, shade(T.cloth[0], -0.2), 2.6, T.ink);
  } else if (k === 'stone') { rect(c, -2, 0, L + 4, 10, T.stone, 2.8, T.ink); rect(c, 4, 10, L - 8, 6, shade(T.stone, -0.22), 2.6, T.ink); rect(c, 0, 1.5, L, 2.6, shade(T.stone, 0.4)); for (let x = 26; x < L - 8; x += 34) seg(c, [x, 2, x, 9], 1.6, 'rgba(40,15,30,.35)'); }
  else if (k === 'iron') { rect(c, -2, 0, L + 4, 6, T.iron, 2.6, T.ink); rect(c, 0, 12, L, 4, shade(T.iron, -0.2), 2.4, T.ink); for (let x = 0; x < L - 4; x += 20) { seg(c, [x + 2, 13, x + 10, 6, x + 18, 13], 2.4, T.ink); } for (let x = 10; x < L; x += 30) disc(c, x, 3, 1.5, shade(T.iron, 0.5)); }
  else { rect(c, -2, 0, L + 4, 9, T.wood, 2.8, T.ink); rect(c, 0, 1.4, L, 2.4, shade(T.wood, 0.34)); for (let x = 30; x < L - 6; x += 38) seg(c, [x, 1, x + 1, 8], 1.8, 'rgba(40,15,20,.5)'); for (const x of [5, L - 5]) disc(c, x, 4.5, 1.6, T.ink); }
  c.restore();
}
interface Stilt { x: number; y: number; to: number; tilt: number }
const stilts = new Map<string, { poles: Stilt[]; braces: number[][] }>();
/** ledges in mid-air stand on bamboo (or stone) legs; those at a wall get a bracket */
function supports(w: World) {
  let s = stilts.get(w.def.id);
  if (s) return s;
  s = { poles: [], braces: [] };
  for (const p of w.planks) {
    if (p.kind === 'rope' || p.kind === 'awning' || p.x2 - p.x1 < 60 || p.x2 - p.x1 > 420) continue;
    const at0 = dist(w.f, p.x1 - 8, p.y1 + 4) < 6, at1 = dist(w.f, p.x2 + 8, p.y2 + 4) < 6;
    if (at0 && at1) continue;
    if (at0) s.braces.push([p.x1, p.y1 + 44, p.x1 + 44, p.y1 + 10]); else if (at1) s.braces.push([p.x2, p.y2 + 44, p.x2 - 44, p.y2 + 10]);
    else {
      const legs = [p.x1 + 14, p.x2 - 14].map((x) => { const d = cast(w.f, x, p.y1 + 12, x, p.y1 + 960, 0) * 948; let y = d < 945 ? p.y1 + 12 + d : 0; for (const q of w.planks) if (q !== p && q.kind !== 'rope' && x > q.x1 && x < q.x2 && q.y1 > p.y1 + 20 && y && q.y1 < y) y = q.y1; return y; });
      if (legs[0] && legs[1]) { s.poles.push({ x: p.x1 + 14, y: p.y1 + 6, to: legs[0] + 6, tilt: 0 }, { x: p.x2 - 14, y: p.y1 + 6, to: legs[1] + 6, tilt: 0 }); for (let y = p.y1 + 26; y + 70 < Math.min(legs[0], legs[1]); y += 150) s.braces.push([p.x1 + 14, y, p.x2 - 14, Math.min(y + 110, Math.min(legs[0], legs[1]) - 6)]); }
    }
  }
  stilts.set(w.def.id, s);
  return s;
}

// ------------------------------------------------------------------ building one tile
const PAD = 24;
export const TILE = 512;
export function paintTile(w: World, tx: number, ty: number, scale: number): HTMLCanvasElement {
  const { def } = w, T = THEMES[def.id], S = TILE, x0 = tx * S, y0 = ty * S, k = scale, full = Math.ceil((S + PAD * 2) * k);
  const b: Box = [x0 - PAD, y0 - PAD, x0 + S + PAD, y0 + S + PAD];
  const mk = () => { const e = newCanvas(full, full), c = e.getContext('2d')!; c.scale(k, k); c.translate(PAD - x0, PAD - y0); return [e, c] as const; };
  const fillPoly = (c: C, p: number[][]) => { c.beginPath(); for (const q of p) c.lineTo(q[0], q[1]); c.closePath(); c.fill(); };
  const meets = (p: number[][]) => { let a = Infinity, d = Infinity, e = -Infinity, f = -Infinity; for (const [x, y] of p) { a = Math.min(a, x); e = Math.max(e, x); d = Math.min(d, y); f = Math.max(f, y); } return a < b[2] && e > b[0] && d < b[3] && f > b[1]; };
  const props = (c: C, on: Prop['on']) => { for (const d of def.decor) { const P = PROPS[d[0]]; if (!P || P.on !== on) continue; const [, x, y, ...rest] = d as Decor, long = typeof rest[0] === 'number' ? Math.max(260, ...rest.filter((q): q is number => typeof q === 'number')) : 260; if (x > b[2] + long || x < b[0] - long || y > b[3] + 1000 || y < b[1] - 1000) continue; c.save(); P.draw(c, T, x, y, rest); c.restore(); } };

  // 1. what is behind: back walls with their paper, seen through every hole
  const [back, bc] = mk();
  def.solids.forEach((p, i) => { if (!meets(p)) return; bc.fillStyle = T.back(i); fillPoly(bc, p); });
  bc.globalCompositeOperation = 'source-atop'; T.wall(bc, b); bc.globalCompositeOperation = 'source-over';
  // 2. the solid parts
  const [mask, mc] = mk();
  def.solids.forEach((p, i) => { if (!meets(p)) return; mc.fillStyle = T.front(i); fillPoly(mc, p); });
  mc.globalCompositeOperation = 'destination-out'; mc.fillStyle = '#000'; for (const p of def.holes) if (meets(p)) fillPoly(mc, p);
  mc.globalCompositeOperation = 'source-over'; mc.fillStyle = T.late; for (const p of def.late) if (meets(p)) fillPoly(mc, p);
  mc.globalCompositeOperation = 'source-atop'; T.face(mc, b); props(mc, 'skin');
  const flat = (col: string) => { const e = newCanvas(full, full), c = e.getContext('2d')!; c.drawImage(mask, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, full, full); return [e, c] as const; };
  // a lit cap along the top edges, shade along the bottom ones
  const [cap, cc] = flat(T.trim); cc.globalCompositeOperation = 'destination-out'; cc.drawImage(mask, 0, T.cap * k);
  const [low, lc] = flat('#12061f'); lc.globalCompositeOperation = 'destination-out'; lc.drawImage(mask, 0, -9 * k);
  const [rim, rc] = flat(T.ink); rc.globalCompositeOperation = 'destination-out'; rc.drawImage(cap, 0, 2.4 * k); rc.drawImage(mask, 0, (T.cap + 2.4) * k);
  mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalAlpha = 0.3; mc.drawImage(low, 0, 0); mc.globalAlpha = 0.75; mc.drawImage(rim, 0, 0); mc.globalAlpha = 1; mc.drawImage(cap, 0, 0);
  // 3. the solid parts throw a shadow on the back wall
  const [sh] = flat('#0c0418');
  bc.save(); bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalCompositeOperation = 'source-atop'; bc.globalAlpha = T.shadow * 0.55; bc.drawImage(sh, 12 * k, 17 * k); bc.drawImage(sh, 6 * k, 9 * k); bc.restore();

  // put it together
  const [out, oc] = mk(), one = (e: HTMLCanvasElement) => { oc.save(); oc.setTransform(1, 0, 0, 1, 0, 0); oc.drawImage(e, 0, 0); oc.restore(); };
  T.behind?.(oc, b);
  one(back);
  const sup = supports(w), leg = w.planks.some((p) => p.kind === 'stone') ? T.stone : T.pole;
  for (const q of sup.braces) if (q[0] < b[2] + 500 && q[2] > b[0] - 500) bar(oc, q, 3, shade(leg, -0.22), T.ink, 1.7);
  for (const q of sup.poles) if (q.x > b[0] - 20 && q.x < b[2] + 20) { bar(oc, [q.x, q.y, q.x, q.to], 6, leg, T.ink, 2.2); if (leg === T.pole) for (let y = q.y + 34; y < q.to; y += 44) seg(oc, [q.x - 3, y, q.x + 3, y], 2, shade(leg, -0.35)); }
  props(oc, 'wall');
  one(grow(mask, 3.4 * k, T.ink, 12)); one(mask);
  if (T.edge) for (const l of w.lines) for (let i = 0; i + 1 < l.length; i++) { const [ax, ay] = l[i], [bx, by] = l[i + 1]; if (ax < b[0] || ax > b[2] || ay < b[1] || ay > b[3] || Math.abs(bx - ax) < 2 || Math.abs((by - ay) / (bx - ax)) > 0.85) continue; if (dist(w.f, ax, ay - 14) < 6) continue; const gx = Math.floor(ax / 13); if (Math.floor(bx / 13) === gx) continue; T.edge(oc, ax, ay + 2, at(gx, Math.round(ay / 40), 9)); }
  for (const p of w.planks) if (p.x1 < b[2] + 20 && p.x2 > b[0] - 20 && Math.min(p.y1, p.y2) < b[3] + 30 && Math.max(p.y1, p.y2) > b[1] - 30) ledge(oc, T, p);
  props(oc, 'top');
  // trim the margin away
  const e = newCanvas(S * k, S * k); e.getContext('2d')!.drawImage(out, -PAD * k, -PAD * k);
  return e;
}
/** where flames and lamps flicker */
export const lights = (w: World) => w.def.decor.filter((d) => d[0] === 'torch').map((d) => [d[1], d[2] - 68] as [number, number]);
export { path };
