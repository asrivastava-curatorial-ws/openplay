/** Operation Bichhu models, all built in code: Indian shop-houses with shutters, signboards, balconies,
 *  sunshades and water tanks; cars, vans, autos, trucks and scooters; stalls, handcarts, crates and
 *  sacks; poles and their tangle of wires, bunting, laundry, trees, the clock tower and the mandi gate;
 *  and the people, a jointed rig whose arms reach for the gun with a two-bone IK. Static things are
 *  merged into a few vertex-coloured meshes per patch of the map; signs come from one canvas atlas. */
import * as THREE from 'three';
import { Kit, type V3 } from '../../kits/kit3d';
import type { Obj, Sky } from './world';
import { FH, RAIL } from './world';
import type { Kind } from './game';

const hash = (a: number, b: number) => { let h = Math.imul(a + 7, 0x9e3779b1) ^ Math.imul(b + 13, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = <T,>(a: T[], v: number, salt = 0) => a[Math.floor(hash(v, salt) * a.length) % a.length];
const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

export const FACADE = ['#f1c27d', '#e8a87c', '#d5e1a3', '#a8d5ba', '#f7d6a0', '#c9e4de', '#f4b6c2', '#e6cba8', '#b5d0e6', '#f0e2b6', '#dcb8a6', '#c8c2e0', '#efe6d0', '#9fc9c0'];
const SIGN_BG = ['#b71c1c', '#0d47a1', '#1b5e20', '#e65100', '#4a148c', '#006064', '#880e4f', '#263238', '#f9a825', '#3e2723'];
const GOODS = ['#ffb300', '#e53935', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#f5f5f5', '#6d4c41', '#d81b60', '#26c6da', '#1e88e5'];
const GLASS = '#22313f', DARK = '#2b2622', WOOD = '#8a5a34', IRON = '#3d4249', STEEL = '#9aa2a8', TYRE = '#1b1b1b', CREAM = '#f3ead6';

// ---------------------------------------------------------------- the sign atlas
export class Atlas {
  c = document.createElement('canvas'); g: CanvasRenderingContext2D; tex: THREE.CanvasTexture;
  private x = 0; private y = 0; private row = 0; private cache = new Map<string, [number, number, number, number]>();
  constructor(public size = 2048) {
    this.c.width = this.c.height = size; this.g = this.c.getContext('2d')!;
    this.g.fillStyle = '#ffffff'; this.g.fillRect(0, 0, 8, 8);
    this.x = 8; this.row = 8;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
  }
  cell(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void) {
    const hit = this.cache.get(key); if (hit) return hit;
    if (this.x + w > this.size) { this.x = 0; this.y += this.row + 2; this.row = 0; }
    const x = this.x, y = this.y; this.x += w + 2; this.row = Math.max(this.row, h);
    this.g.save(); this.g.beginPath(); this.g.rect(x, y, w, h); this.g.clip(); draw(this.g, x, y, w, h); this.g.restore();
    const uv: [number, number, number, number] = [x / this.size, 1 - (y + h) / this.size, (x + w) / this.size, 1 - y / this.size];
    this.cache.set(key, uv); this.tex.needsUpdate = true;
    return uv;
  }
  /** a painted shop sign */
  sign(text: string, bg: string, fg = '#fff8e1', border = '#ffd54f') {
    return this.cell(`s:${text}:${bg}`, 512, 96, (g, x, y, w, h) => {
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, shade(bg, 1.25)); gr.addColorStop(1, shade(bg, 0.8));
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(x + 7, y + 7, w - 14, h - 14);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.font = "800 50px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, x + w / 2 + 3, y + h / 2 + 4, w - 40);
      g.fillStyle = fg; g.fillText(text, x + w / 2, y + h / 2 + 1, w - 40);
    });
  }
  /** a route sign: a yellow board with an arrow */
  arrow(text: string, dir: 'l' | 'r') {
    return this.cell(`a:${text}:${dir}`, 256, 320, (g, x, y, w, h) => {
      g.fillStyle = '#ffd43b'; g.fillRect(x, y, w, h); g.strokeStyle = '#1b1b1b'; g.lineWidth = 12; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
      g.fillStyle = '#1b1b1b'; g.beginPath(); const cx = x + w / 2, cy = y + 120, s = dir === 'l' ? -1 : 1;
      g.moveTo(cx + s * 90, cy); g.lineTo(cx + s * 10, cy - 70); g.lineTo(cx + s * 10, cy - 30); g.lineTo(cx - s * 85, cy - 30); g.lineTo(cx - s * 85, cy + 30); g.lineTo(cx + s * 10, cy + 30); g.lineTo(cx + s * 10, cy + 70); g.closePath(); g.fill();
      g.font = "800 40px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
      const words = text.split(' '); words.forEach((wd, i) => g.fillText(wd, cx, y + 232 + i * 44 - (words.length - 1) * 22, w - 30));
    });
  }
  /** a clock face showing ten past ten */
  clock() {
    return this.cell('clock', 128, 128, (g, x, y) => {
      const cx = x + 64, cy = y + 64; g.fillStyle = '#5d4037'; g.fillRect(x, y, 128, 128);
      g.fillStyle = '#fbf6e9'; g.beginPath(); g.arc(cx, cy, 58, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#3e2723'; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#3e2723'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(cx + Math.sin(a) * 48 - 2.5, cy - Math.cos(a) * 48 - 2.5, 5, 5); }
      g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(-1.05) * 30, cy - Math.cos(-1.05) * 30); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(1.05) * 44, cy - Math.cos(1.05) * 44); g.stroke();
    });
  }
  /** a picture for a gun crate */
  icon(item: string) {
    return this.cell('i:' + item, 128, 128, (g, x, y) => {
      g.fillStyle = item === 'life' ? '#2ea043' : '#1f2937'; g.fillRect(x, y, 128, 128);
      g.strokeStyle = '#ffd43b'; g.lineWidth = 8; g.strokeRect(x + 6, y + 6, 116, 116);
      g.fillStyle = item === 'life' ? '#ffffff' : '#ffd43b';
      if (item === 'life') { g.fillRect(x + 50, y + 24, 28, 80); g.fillRect(x + 24, y + 50, 80, 28); return; }
      g.save(); g.translate(x + 64, y + 64);
      if (item === 'auto') { g.fillRect(-46, -16, 86, 18); g.fillRect(-8, 2, 16, 34); g.fillRect(14, 2, 10, 22); g.fillRect(40, -12, 8, 10); }
      else if (item === 'shotgun') { g.fillRect(-56, -12, 100, 12); g.fillRect(-56, 0, 30, 10); g.fillRect(-30, 0, 52, 8); g.beginPath(); g.moveTo(40, -12); g.lineTo(56, -4); g.lineTo(56, 10); g.lineTo(36, 4); g.fill(); }
      else { g.fillRect(-40, -18, 74, 20); g.fillRect(-40, 2, 22, 34); g.beginPath(); g.arc(4, 8, 12, 0, Math.PI * 2); g.fill(); }
      g.restore();
      g.font = "800 22px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.fillText(item === 'auto' ? 'SMG' : item === 'shotgun' ? 'SHOTGUN' : 'MAGNUM', x + 64, y + 112);
    });
  }
}

/** the kits a model draws into: solid (lit), glow (self-lit) and text (the atlas) */
export interface M { s: Kit; g: Kit; t: Kit; atlas: Atlas; night: boolean }
/** a textured quad from the atlas, facing +z (or rotated), into the text kit */
function quad(m: M, uv: [number, number, number, number], w: number, h: number, pos: V3, rotY = 0, rotX = 0) {
  const p = new THREE.PlaneGeometry(w, h), a = p.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
  m.t.add(p, '#ffffff', pos, [rotX, rotY, 0]);
}

// ---------------------------------------------------------------- buildings
function house(m: M, o: Obj) {
  const [w, H, d] = o.s, hw = w / 2, hd = d / 2, op = o.o, floors: number = op.floors, v = o.v;
  const col = o.c || pick(FACADE, v, 1), trim = shade(col, 0.72), ground = shade(col, 0.9);
  const r: number = op.recess, ow: number = op.openW, ox: number = op.openX ?? 0, shop = !!op.shop;
  // the upper storeys, and a darker band at every floor
  m.s.box(w, H - FH, d, col, [0, FH + (H - FH) / 2, 0]);
  for (let f = 1; f <= floors; f++) m.s.box(w + 0.08, 0.16, 0.12, trim, [0, f * FH - 0.04, hd + 0.04]);
  // the ground floor round its opening
  m.s.box(w, FH, d - r, ground, [0, FH / 2, -r / 2]);
  const lx = ox - ow / 2, rx = ox + ow / 2;
  if (lx > -hw + 0.01) m.s.box(lx + hw, FH, r, ground, [(-hw + lx) / 2, FH / 2, hd - r / 2]);
  if (rx < hw - 0.01) m.s.box(hw - rx, FH, r, ground, [(rx + hw) / 2, FH / 2, hd - r / 2]);
  m.s.box(w + 0.04, 0.35, 0.12, trim, [0, 0.17, hd + 0.02]);
  if (shop) {
    // inside the shop: dark walls, shelves of goods, a strip light, the shutter rolled up
    m.s.box(ow, FH - 0.35, 0.05, '#3a2e26', [ox, (FH - 0.35) / 2, hd - r + 0.03]);
    m.s.box(ow, 0.05, r, '#2e2620', [ox, FH - 0.36, hd - r / 2]);
    for (const sx of [-1, 1]) m.s.box(0.05, FH - 0.4, r, '#3b3028', [ox + sx * (ow / 2 - 0.03), (FH - 0.4) / 2, hd - r / 2]);
    if (op.glass) {
      // a jeweller's: glass cases and gold
      for (const sx of [-1, 1]) { m.s.box(ow / 2 - 1.1, 0.9, 0.6, '#5d4037', [ox + sx * (ow / 4 + 0.55), 0.45, hd - r + 0.5]); for (let i = 0; i < 6; i++) m.g.ball(0.05, i % 2 ? '#ffd54f' : '#ffe082', [ox + sx * (0.9 + i * 0.5), 0.95, hd - r + 0.5], [1.4, 0.5, 1], 6); }
      m.s.box(ow, 0.12, 0.2, '#c9a227', [ox, FH - 0.5, hd - 0.08]);
    } else {
      for (let s = 0; s < 3; s++) { m.s.box(ow - 0.2, 0.05, 0.42, WOOD, [ox, 0.7 + s * 0.68, hd - r + 0.25]); for (let k = 0; k < Math.floor(ow / 0.45); k++) m.s.box(0.32, 0.36 + hash(v, k + s * 31) * 0.14, 0.3, pick(GOODS, v, k * 7 + s), [ox - ow / 2 + 0.4 + k * 0.45, 0.92 + s * 0.68, hd - r + 0.25]); }
      for (let k = 0; k < 3; k++) m.s.box(0.6, 0.85, 0.5, pick(GOODS, v, 90 + k), [ox + (k - 1) * (ow / 3.2), 0.43, hd - r + 0.32]);
    }
    m.g.box(ow * 0.6, 0.04, 0.08, m.night ? '#fff6d5' : '#e8e4d8', [ox, FH - 0.42, hd - r / 2]);
    m.s.box(ow + 0.1, 0.32, 0.3, '#8b9096', [ox, FH - 0.2, hd - 0.15]);
    // the signboard over the shop
    if (op.sign) { const bg = pick(SIGN_BG, v, 3); m.s.box(w - 0.3, 0.9, 0.12, shade(bg, 0.5), [0, FH + 0.42, hd + 0.08]); quad(m, m.atlas.sign(op.sign, bg), w - 0.5, 0.78, [0, FH + 0.42, hd + 0.145]); }
    else m.s.box(w - 0.4, 0.5, 0.1, trim, [0, FH + 0.25, hd + 0.06]);
  } else {
    // a house: a wooden door in its niche, steps, barred windows either side
    m.s.box(ow - 0.1, 2.2, 0.08, '#6d3f22', [ox, 1.1, hd - r + 0.05]);
    m.s.box(ow - 0.3, 0.06, 0.1, '#c9a227', [ox, 1.25, hd - r + 0.1]);
    m.s.box(ow + 0.4, 0.14, 0.5, trim, [ox, 0.07, hd + 0.25]);
    for (const sx of [-1, 1]) { const wx = ox + sx * Math.min(hw - 1, ow / 2 + 1.3); if (Math.abs(wx) < hw - 0.6) windowAt(m, wx, 1.5, hd, trim, v + 77 + sx, !op.plain, !!op.plain); }
  }
  // the upper floors: windows with sunshades, grilles, now and then an AC box; balconies where asked
  const balc: { floor: number; x: number; w: number }[] = op.balc ?? [];
  const n = Math.max(1, Math.round(w / 2.7));
  for (let f = 1; f < floors; f++) {
    for (let i = 0; i < n; i++) {
      const wx = -hw + (i + 0.5) * (w / n);
      if (balc.some((b) => b.floor === f && Math.abs(b.x - wx) < b.w / 2 + 0.6)) continue;
      windowAt(m, wx, f * FH + 1.5, hd, trim, v * 13 + f * 7 + i, false, !!op.plain);
      if (!op.plain && hash(v, f * 11 + i) < 0.18) { m.s.box(0.82, 0.52, 0.42, '#e9e6df', [wx + 0.15, f * FH + 0.45, hd + 0.21]); m.s.box(0.46, 0.46, 0.02, '#5b6066', [wx + 0.15, f * FH + 0.45, hd + 0.43]); }
    }
    for (const b of balc.filter((q) => q.floor === f)) balcony(m, b.x, f * FH, b.w, hd, trim, v + f, !!op.plain);
  }
  // the roof: parapet, and a water tank, a dish or a stair hut
  if (!op.noParapet) {
    const t = 0.18;
    m.s.box(w, RAIL, t, col, [0, H + RAIL / 2, hd - t / 2]); m.s.box(w, RAIL, t, col, [0, H + RAIL / 2, -hd + t / 2]);
    m.s.box(t, RAIL, d, col, [-hw + t / 2, H + RAIL / 2, 0]); m.s.box(t, RAIL, d, col, [hw - t / 2, H + RAIL / 2, 0]);
    m.s.box(w + 0.06, 0.08, 0.24, trim, [0, H + RAIL - 0.04, hd - 0.1]);
  }
  m.s.box(w - 0.4, 0.05, d - 0.4, '#8e8a83', [0, H + 0.025, 0]);
  const extra = hash(v, 5);
  if (!op.noTank && (op.tank === undefined ? extra < 0.45 : true)) waterTank(m, (hash(v, 6) - 0.5) * (w - 2.5), H, -hd + 1.6 + hash(v, 8) * (d - 4));
  if (op.plain) { m.s.cyl(0.06, 0.06, 4, '#d0d4d8', [0, H + 2, -1], 6); m.s.box(2.4, 0.08, 0.08, '#d0d4d8', [0, H + 3.4, -1]); m.g.ball(0.12, m.night ? '#ff5252' : '#e53935', [0, H + 4.05, -1], undefined, 6); }
  else if (extra > 0.75) { m.s.box(2.2, 2.3, 2.4, col, [hw - 1.5, H + 1.15, -hd + 1.6]); m.s.box(0.9, 1.9, 0.06, '#6d3f22', [hw - 1.5, H + 0.95, -hd + 2.81]); }
  if (!op.plain && hash(v, 9) < 0.35) { m.s.cyl(0.03, 0.03, 1.2, IRON, [-hw + 0.8, H + 0.6, -hd + 0.8], 5); m.s.cyl(0.42, 0.05, 0.12, '#dfe3e6', [-hw + 0.8, H + 1.2, -hd + 0.8], 12, [0.9, 0.4, 0]); }
  // the back, if anyone looks: windows and a drain pipe
  if (op.back) for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const wx = -hw + (i + 0.5) * (w / n); m.s.box(0.9, 1.1, 0.06, GLASS, [wx, f * FH + 1.6, -hd - 0.03]); m.s.box(1.1, 0.06, 0.3, trim, [wx, f * FH + 2.25, -hd - 0.15]); }
  if (op.back) m.s.cyl(0.06, 0.06, H, '#7d8a8a', [hw - 0.4, H / 2, -hd - 0.1], 6);
}
function windowAt(m: M, x: number, y: number, hd: number, trim: string, v: number, bars: boolean, plain = false) {
  const lit = m.night && hash(v, 3) < 0.55;
  if (plain) { (lit ? m.g : m.s).box(1.1, 0.9, 0.04, lit ? '#ffe7b0' : GLASS, [x, y, hd + 0.01]); m.s.box(1.26, 0.07, 0.08, '#c9ced3', [x, y + 0.48, hd + 0.04]); m.s.box(1.26, 0.07, 0.08, '#c9ced3', [x, y - 0.48, hd + 0.04]); return; }
  (lit ? m.g : m.s).box(1.0, 1.25, 0.04, lit ? pick(['#ffd88a', '#ffe7b0', '#cfe8ff', '#ffcf7a'], v, 4) : GLASS, [x, y, hd + 0.01]);
  m.s.box(1.16, 0.08, 0.1, CREAM, [x, y + 0.66, hd + 0.04]); m.s.box(1.16, 0.08, 0.1, CREAM, [x, y - 0.66, hd + 0.04]);
  m.s.box(0.08, 1.4, 0.1, CREAM, [x - 0.58, y, hd + 0.04]); m.s.box(0.08, 1.4, 0.1, CREAM, [x + 0.58, y, hd + 0.04]);
  m.s.box(1.5, 0.06, 0.5, trim, [x, y + 0.86, hd + 0.25]);
  const grille = bars || hash(v, 1) < 0.5;
  if (grille) for (let i = 0; i < 6; i++) m.s.box(0.025, 1.25, 0.025, IRON, [x - 0.45 + i * 0.18, y, hd + 0.1]);
  if (!grille && hash(v, 2) < 0.5) { const c = pick(['#2e7d32', '#1565c0', '#8d6e63', '#c62828', '#00838f'], v, 5); m.s.box(0.48, 1.25, 0.04, c, [x - 0.78, y, hd + 0.18], [0, 0.5, 0]); m.s.box(0.48, 1.25, 0.04, c, [x + 0.78, y, hd + 0.18], [0, -0.5, 0]); }
  if (!bars && hash(v, 6) < 0.2) { m.s.box(0.7, 0.22, 0.3, '#8d4b2a', [x, y - 0.8, hd + 0.2]); m.s.ball(0.2, '#2e7d32', [x - 0.15, y - 0.55, hd + 0.2], [1.2, 0.8, 1]); m.g.ball(0.05, '#ff4f81', [x + 0.1, y - 0.5, hd + 0.3]); }
}
function balcony(m: M, x: number, y: number, w: number, hd: number, trim: string, v: number, plain = false) {
  m.s.box(w, 0.18, 1.12, trim, [x, y - 0.09, hd + 0.56]);
  m.s.box(1.0, 2.1, 0.05, '#4e342e', [x, y + 1.05, hd + 0.02]);
  const c = pick([IRON, '#2e5e4e', '#5b3a29', '#2f4f6f'], v, 2);
  m.s.box(w, 0.07, 0.07, c, [x, y + RAIL - 0.03, hd + 1.06]);
  m.s.box(0.06, 0.06, 1.1, c, [x - w / 2 + 0.03, y + RAIL - 0.03, hd + 0.55]); m.s.box(0.06, 0.06, 1.1, c, [x + w / 2 - 0.03, y + RAIL - 0.03, hd + 0.55]);
  for (let i = 0; i <= Math.round(w / 0.14); i++) m.s.box(0.025, RAIL - 0.06, 0.025, c, [x - w / 2 + 0.03 + i * ((w - 0.06) / Math.round(w / 0.14)), y + (RAIL - 0.06) / 2, hd + 1.06]);
  for (const sx of [-1, 1]) for (let i = 1; i < 7; i++) m.s.box(0.025, RAIL - 0.06, 0.025, c, [x + sx * (w / 2 - 0.03), y + (RAIL - 0.06) / 2, hd + i * 0.15]);
  if (!plain && hash(v, 4) < 0.6) m.s.box(w * 0.6, 0.7, 0.02, pick(GOODS, v, 6), [x + (hash(v, 7) - 0.5) * 0.6, y + RAIL - 0.4, hd + 1.1]);
}
function waterTank(m: M, x: number, y: number, z: number) {
  m.s.box(1.3, 0.35, 1.3, '#9e9e9e', [x, y + 0.175, z]);
  m.s.cyl(0.62, 0.66, 1.25, '#222426', [x, y + 0.98, z], 14); m.s.cyl(0.25, 0.3, 0.12, '#2f3236', [x, y + 1.66, z], 10);
  for (const h of [0.6, 1.0, 1.4]) m.s.cyl(0.67, 0.67, 0.05, '#2c2f33', [x, y + h, z], 14);
}

function shed(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, op = o.o, col = o.c || '#9aa3a8';
  const r = op.recess ?? 0.3, ow = op.openW ?? 4, ox = op.openX ?? 0, dh = op.doorH ?? 4;
  m.s.box(w, h, d - r, col, [0, h / 2, -r / 2]);
  const lx = ox - ow / 2, rx = ox + ow / 2;
  m.s.box(lx + hw, h, r, col, [(-hw + lx) / 2, h / 2, hd - r / 2]); m.s.box(hw - rx, h, r, col, [(rx + hw) / 2, h / 2, hd - r / 2]);
  m.s.box(ow, h - dh, r, col, [ox, dh + (h - dh) / 2, hd - r / 2]);
  m.s.box(ow, dh, 0.05, '#1d1a17', [ox, dh / 2, hd - r + 0.03]);
  if (r > 1) { m.s.box(0.05, dh, r, '#2a2520', [lx + 0.03, dh / 2, hd - r / 2]); m.s.box(0.05, dh, r, '#2a2520', [rx - 0.03, dh / 2, hd - r / 2]); m.s.box(ow, 0.05, r, '#24201c', [ox, dh - 0.03, hd - r / 2]); for (let i = 0; i < 4; i++) m.s.box(0.9, 0.9, 0.9, i % 2 ? '#a1887f' : '#8d6e63', [ox - ow / 2 + 1 + i * 1.6, 0.45, hd - r + 0.8]); }
  // corrugated sheets: ribs on the front, a ridged roof, a band of rust
  for (let x = -hw + 0.25; x < hw; x += 0.5) if (x < lx - 0.1 || x > rx + 0.1) m.s.box(0.06, h - 0.2, 0.05, shade(col, 0.86), [x, h / 2, hd + 0.02]); else m.s.box(0.06, h - dh - 0.2, 0.05, shade(col, 0.86), [x, dh + (h - dh) / 2, hd + 0.02]);
  m.s.box(w + 0.4, 0.25, d + 0.4, shade(col, 0.7), [0, h + 0.12, 0]);
  m.s.prism(w + 0.4, 1.2, d + 0.4, shade(col, 0.8), [0, h + 0.25, 0]);
  m.s.box(w, 0.4, 0.06, '#8d5a3b', [0, 0.2, hd + 0.03]);
  m.s.box(w, 0.12, 0.3, '#5f6366', [0, dh + 0.06, hd + 0.15]);
  if (op.sign) { const bg = '#1b5e20'; m.s.box(Math.min(w - 2, 12), 1.1, 0.14, shade(bg, 0.5), [ox, dh + 0.9, hd + 0.08]); quad(m, m.atlas.sign(op.sign, bg), Math.min(w - 2, 12) - 0.2, 0.95, [ox, dh + 0.9, hd + 0.16]); }
}
function wall(m: M, o: Obj) { const [w, h, d] = o.s, c = o.c || '#c9b79c'; m.s.box(w, h, d, c, [0, h / 2, 0]); m.s.box(w + 0.1, 0.12, d + 0.12, shade(c, 0.75), [0, h + 0.06, 0]); m.s.box(w + 0.02, 0.3, d + 0.02, shade(c, 0.8), [0, 0.15, 0]); }
function gate(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, p = o.o.pillar ?? 1.2, c = o.c || '#c47a4a', t = shade(c, 0.75);
  for (const sx of [-1, 1]) { const x = sx * (hw - p / 2); m.s.box(p, h, d, c, [x, h / 2, 0]); m.s.box(p + 0.25, 0.4, d + 0.25, t, [x, 0.2, 0]); m.s.box(p + 0.2, 0.3, d + 0.2, t, [x, h - 1.75, 0]); m.s.dome(p * 0.4, 1.2, '#e0b13a', [x, h + RAIL, 0], 10); }
  m.s.box(w - 2 * p, 1.6, d, c, [0, h - 0.8, 0]);
  // a pointed arch under the beam
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, x = Math.cos(a) * (hw - p - 0.2), y = h - 1.6 - Math.sin(a) * 1.0; m.s.box(0.7, 0.35, d + 0.05, t, [x, y, 0], [0, 0, a - Math.PI / 2]); }
  m.s.box(w, RAIL, 0.3, c, [0, h + RAIL / 2, hd - 0.15]); m.s.box(w, 0.25, 0.3, c, [0, h + 0.12, -hd + 0.15]);
  for (let x = -hw + 0.4; x < hw; x += 0.8) m.s.box(0.4, 0.4, 0.32, c, [x, h + RAIL + 0.2, hd - 0.15]);
  quad(m, m.atlas.sign('GRAIN MANDI', '#5d2a12', '#ffe082', '#ffe082'), w - 2 * p - 0.6, 0.85, [0, h - 0.8, hd + 0.02]);
}
function clock(m: M, o: Obj) {
  const [w, h] = o.s, hw = w / 2, c = o.c || '#d9c6a0', t = shade(c, 0.72), g = h - 3.6, e = 0.6;
  m.s.box(w + 0.6, 0.6, w + 0.6, t, [0, 0.3, 0]);
  m.s.box(w, g, w, c, [0, g / 2, 0]);
  for (let y = 2.4; y < g; y += 2.4) m.s.box(w + 0.1, 0.14, w + 0.1, t, [0, y, 0]);
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const [sx, sz] = [Math.sin(r), Math.cos(r)]; for (const y of [3.4, 6.2]) m.s.box(0.7, 1.3, 0.06, '#3a2e26', [sx * (hw + 0.01), y, sz * (hw + 0.01)], [0, r, 0]); }
  m.s.box(w + 2 * e, 0.2, w + 2 * e, t, [0, g - 0.1, 0]);
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const [sx, sz] = [Math.sin(r), Math.cos(r)]; m.s.box(w + 2 * e, 0.07, 0.07, IRON, [sx * (hw + e - 0.04), g + RAIL, sz * (hw + e - 0.04)], [0, r, 0]); for (let i = 0; i <= 14; i++) { const a = -hw - e + 0.05 + i * ((w + 2 * e - 0.1) / 14); m.s.box(0.035, RAIL, 0.035, IRON, [sx * (hw + e - 0.04) + Math.cos(r) * a, g + RAIL / 2, sz * (hw + e - 0.04) - Math.sin(r) * a], [0, r, 0]); } }
  m.s.box(w - 0.6, h - 0.6 - g, w - 0.6, c, [0, g + (h - 0.6 - g) / 2, 0]);
  const uv = m.atlas.clock();
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) quad(m, uv, 1.8, 1.8, [Math.sin(r) * (hw - 0.29), g + 1.6, Math.cos(r) * (hw - 0.29)], r);
  m.s.box(w - 0.2, 0.2, w - 0.2, t, [0, h - 0.6, 0]);
  m.s.dome(hw - 0.1, 1.6, '#c9a227', [0, h - 0.5, 0], 14); m.s.cyl(0.04, 0.04, 0.5, '#c9a227', [0, h + 1.3, 0], 5);
}

// ---------------------------------------------------------------- vehicles
function wheels(m: M, xs: number[], zs: number[], r: number, wd = 0.22) { for (const x of xs) for (const z of zs) { m.s.cyl(r, r, wd, TYRE, [x, r, z], 12, [0, 0, Math.PI / 2]); m.s.cyl(r * 0.55, r * 0.55, wd + 0.02, '#b0b5ba', [x, r, z], 8, [0, 0, Math.PI / 2]); } }
function car(m: M, o: Obj) {
  const c = o.c || pick(['#c0392b', '#3d5a80', '#f2f2f2', '#2d6a4f', '#6c757d', '#1d3557', '#e9c46a'], o.v, 2), dk = shade(c, 0.7);
  m.s.add(new THREE.BoxGeometry(1.8, 0.74, 4.3), c, [0, 0.62, 0]);
  m.s.box(1.84, 0.06, 4.34, dk, [0, 0.97, 0]); m.s.box(1.82, 0.1, 4.32, shade(c, 0.85), [0, 0.3, 0]);
  m.s.box(1.62, 0.42, 1.9, c, [0, 1.2, -0.17]);
  m.s.box(1.64, 0.3, 1.6, GLASS, [0, 1.21, -0.17]);
  m.s.box(1.5, 0.4, 0.06, GLASS, [0, 1.17, 0.84], [-0.62, 0, 0]); m.s.box(1.5, 0.38, 0.06, GLASS, [0, 1.17, -1.17], [0.62, 0, 0]);
  m.s.box(1.6, 0.05, 1.8, dk, [0, 1.43, -0.17]);
  m.s.box(1.84, 0.18, 0.14, '#9aa0a6', [0, 0.36, 2.16]); m.s.box(1.84, 0.18, 0.14, '#9aa0a6', [0, 0.36, -2.16]);
  m.g.box(0.34, 0.13, 0.04, '#fff6d0', [-0.6, 0.78, 2.16]); m.g.box(0.34, 0.13, 0.04, '#fff6d0', [0.6, 0.78, 2.16]);
  m.g.box(0.3, 0.13, 0.04, '#e53935', [-0.65, 0.8, -2.16]); m.g.box(0.3, 0.13, 0.04, '#e53935', [0.65, 0.8, -2.16]);
  m.s.box(0.6, 0.2, 0.03, '#111', [0, 0.62, 2.16]); m.s.box(0.5, 0.12, 0.03, '#f5f5f5', [0, 0.36, 2.24]);
  for (const sx of [-1, 1]) { m.s.box(0.02, 0.5, 0.02, dk, [sx * 0.905, 0.62, 0.3]); m.s.box(0.03, 0.04, 0.16, '#cfd3d6', [sx * 0.91, 0.8, 0.0]); m.s.box(0.08, 0.1, 0.14, dk, [sx * 0.92, 1.05, 0.72]); }
  wheels(m, [-0.83, 0.83], [-1.35, 1.35], 0.33);
}
function van(m: M, o: Obj) {
  const c = o.c || '#f2f2f2', dk = shade(c, 0.75);
  m.s.chamfer(2.0, 1.85, 4.8, 0.16, c, [0, 1.17, 0]);
  m.s.box(2.02, 0.5, 3.0, GLASS, [0, 1.62, -0.55]); m.s.box(1.8, 0.62, 0.06, GLASS, [0, 1.55, 2.38], [-0.25, 0, 0]);
  m.s.box(2.04, 0.08, 4.0, dk, [0, 0.9, 0]); m.s.box(0.03, 1.2, 0.03, dk, [1.01, 1.0, 0.4]);
  m.s.box(2.02, 0.2, 0.14, '#9aa0a6', [0, 0.38, 2.4]); m.s.box(2.02, 0.2, 0.14, '#9aa0a6', [0, 0.38, -2.4]);
  m.g.box(0.36, 0.16, 0.04, '#fff6d0', [-0.68, 0.8, 2.41]); m.g.box(0.36, 0.16, 0.04, '#fff6d0', [0.68, 0.8, 2.41]); m.g.box(0.2, 0.3, 0.04, '#e53935', [-0.85, 0.9, -2.41]); m.g.box(0.2, 0.3, 0.04, '#e53935', [0.85, 0.9, -2.41]);
  wheels(m, [-0.92, 0.92], [-1.55, 1.55], 0.36);
}
function auto(m: M, o: Obj) {
  const c = o.c || '#2e7d32', y = '#f9c80e';
  m.s.box(1.3, 0.45, 1.5, c, [0, 0.55, -0.5]);
  m.s.box(0.8, 0.75, 0.6, c, [0, 0.72, 0.95]); m.s.box(0.72, 0.45, 0.05, GLASS, [0, 1.25, 0.88], [-0.2, 0, 0]);
  m.s.box(1.32, 0.9, 1.9, '#1d1d1d', [0, 1.3, -0.25]); m.s.box(1.36, 0.08, 1.98, y, [0, 1.78, -0.25]);
  m.s.box(1.2, 0.12, 1.2, '#7a1f1f', [0, 0.85, -0.8]); m.s.box(1.2, 0.5, 0.15, '#7a1f1f', [0, 1.1, -1.35]);
  m.s.box(1.3, 0.25, 0.05, y, [0, 0.6, -1.26]);
  m.s.cyl(0.02, 0.02, 0.6, IRON, [0, 1.0, 0.7], 5, [0, 0, Math.PI / 2]);
  m.g.box(0.18, 0.12, 0.04, '#fff6d0', [0, 0.95, 1.26]);
  wheels(m, [-0.6, 0.6], [-0.9], 0.24, 0.14); wheels(m, [0], [1.0], 0.24, 0.14);
}
function truck(m: M, o: Obj) {
  const c = o.c || '#1f6feb', [w, , d] = o.s, hd = d / 2, hw = w / 2;
  // the cab, painted, with a decorated visor
  m.s.box(w, 1.7, 2.1, c, [0, 1.6, hd - 1.05]); m.s.box(w - 0.1, 0.9, 1.9, c, [0, 2.75, hd - 1.15]);
  m.s.box(w - 0.3, 0.7, 0.06, GLASS, [0, 2.75, hd - 0.18], [-0.08, 0, 0]);
  m.s.box(w + 0.06, 0.28, 0.4, '#f4a300', [0, 3.27, hd - 0.2]); for (let i = 0; i < 7; i++) m.g.ball(0.05, i % 2 ? '#e53935' : '#43a047', [-hw + 0.3 + i * 0.3, 3.3, hd + 0.02]);
  m.s.box(0.9, 0.7, 0.05, GLASS, [hw + 0.01, 2.75, hd - 1.0], [0, Math.PI / 2, 0]); m.s.box(0.9, 0.7, 0.05, GLASS, [-hw - 0.01, 2.75, hd - 1.0], [0, Math.PI / 2, 0]);
  m.s.box(w + 0.1, 0.25, 0.2, '#9aa0a6', [0, 0.65, hd]); m.g.box(0.3, 0.18, 0.04, '#fff6d0', [-0.8, 1.0, hd + 0.01]); m.g.box(0.3, 0.18, 0.04, '#fff6d0', [0.8, 1.0, hd + 0.01]);
  // the bed with wooden boards and a load of sacks
  const bl = d - 2.3, bz = -hd + bl / 2;
  m.s.box(w, 0.25, bl, '#3e2c1c', [0, 1.12, bz]); m.s.box(w - 0.4, 0.5, d - 0.6, IRON, [0, 0.65, -0.1]);
  for (const sx of [-1, 1]) { m.s.box(0.1, 0.85, bl, '#c25b1a', [sx * (hw - 0.05), 1.67, bz]); for (let i = 0; i < 6; i++) m.s.box(0.12, 0.12, 0.06, '#ffd54f', [sx * (hw - 0.03), 1.67, bz - bl / 2 + 0.6 + i * (bl - 1.2) / 5]); }
  m.s.box(w, 0.85, 0.1, '#c25b1a', [0, 1.67, -hd + 0.05]);
  quad(m, m.atlas.sign('HORN OK PLEASE', '#f4a300', '#7a1f1f', '#7a1f1f'), w - 0.3, 0.42, [0, 1.65, -hd - 0.01], Math.PI);
  if (o.o.load === 'sacks') for (let i = 0; i < 8; i++) m.s.ball(0.42, '#c2a36b', [-0.55 + (i % 2) * 1.1, 1.55 + Math.floor(i / 4) * 0.4, bz - bl / 2 + 1.0 + (Math.floor(i / 2) % 2) * 1.6 + (i > 3 ? 0.8 : 0)], [1.2, 0.65, 1.5], 7);
  wheels(m, [-hw + 0.2, hw - 0.2], [hd - 1.3, -hd + 1.4, -hd + 2.5], 0.48, 0.32);
}
function scooter(m: M, o: Obj) {
  const c = pick(['#d62828', '#1d3557', '#2a9d8f', '#e9c46a', '#f1faee'], o.v, 1);
  m.s.box(0.36, 0.38, 1.0, c, [0, 0.52, -0.1]); m.s.box(0.32, 0.12, 0.6, '#1b1b1b', [0, 0.78, -0.25]);
  m.s.box(0.34, 0.7, 0.14, c, [0, 0.72, 0.5], [-0.25, 0, 0]); m.s.cyl(0.02, 0.02, 0.62, IRON, [0, 1.08, 0.58], 5, [0, 0, Math.PI / 2]);
  wheels(m, [0], [-0.6, 0.62], 0.22, 0.1);
}

// ---------------------------------------------------------------- stalls, carts, stacks
function stall(m: M, o: Obj) {
  const [w, , d] = o.s, hw = w / 2, hd = d / 2, gk: string = o.o.goods ?? 'veg';
  const tarp = pick(['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f'], o.v, 2);
  m.s.box(w, 0.85, d, '#7a4b2a', [0, 0.425, 0]); m.s.box(w + 0.06, 0.06, d + 0.06, '#5d3a20', [0, 0.85, 0]);
  for (let i = 0; i < 5; i++) m.s.box(0.04, 0.8, 0.02, '#5d3a20', [-hw + 0.3 + i * (w - 0.6) / 4, 0.42, hd + 0.01]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.s.box(0.07, 2.5, 0.07, '#5d4037', [sx * (hw - 0.05), 1.25, sz * (hd - 0.05)]);
  m.s.box(w + 0.5, 0.05, d + 0.7, tarp, [0, 2.48, 0.12], [-0.12, 0, 0]);
  for (let i = 0; i < 7; i++) m.s.box((w + 0.5) / 7, 0.2, 0.03, i % 2 ? tarp : '#fff3e0', [-hw - 0.25 + (i + 0.5) * (w + 0.5) / 7, 2.3, hd + 0.45]);
  const top = 0.88, item = (c: string, x: number, z: number, r = 0.12) => m.s.ball(r, c, [x, top + r * 0.7, z], [1, 0.8, 1], 6);
  if (gk === 'veg' || gk === 'fruit') {
    const cols = gk === 'veg' ? ['#43a047', '#e53935', '#fb8c00', '#7cb342', '#6d4c41'] : ['#fdd835', '#e53935', '#ff9800', '#8bc34a', '#ad1457'];
    for (let p = 0; p < 4; p++) { const c = cols[p % cols.length], px = -hw + 0.4 + p * (w - 0.8) / 3; for (let i = 0; i < 7; i++) item(c, px + (hash(o.v, p * 9 + i) - 0.5) * 0.4, (hash(o.v, p * 9 + i + 50) - 0.5) * (d - 0.4), 0.09 + (i === 0 ? 0.04 : 0)); m.s.cone(0.26, 0.2, c, [px, top + 0.1, 0], 7); }
  } else if (gk === 'chai') {
    m.s.cyl(0.18, 0.2, 0.32, STEEL, [-0.6, top + 0.16, 0], 10); m.s.cyl(0.24, 0.24, 0.12, '#1b1b1b', [-0.6, top + 0.06, 0], 10);
    for (let i = 0; i < 8; i++) m.s.cyl(0.035, 0.03, 0.09, '#f5e6c8', [0.1 + (i % 4) * 0.13, top + 0.05, -0.15 + Math.floor(i / 4) * 0.2], 6);
    m.s.box(0.5, 0.25, 0.3, '#f9c80e', [0.85, top + 0.13, 0]);
    if (o.o.sign) { m.s.box(1.2, 0.5, 0.06, '#3e2723', [0, 2.05, hd + 0.1]); quad(m, m.atlas.sign(o.o.sign, '#c62828'), 1.1, 0.42, [0, 2.05, hd + 0.135]); }
  } else if (gk === 'toys') {
    for (let i = 0; i < 12; i++) m.s.box(0.2, 0.14 + hash(o.v, i) * 0.2, 0.2, pick(GOODS, o.v, i), [-hw + 0.3 + (i % 6) * (w - 0.6) / 5, top + 0.12, -0.25 + Math.floor(i / 6) * 0.5]);
    for (let i = 0; i < 5; i++) m.g.ball(0.13, pick(['#ff4081', '#40c4ff', '#ffeb3b', '#69f0ae', '#ff6e40'], o.v, i + 20), [-hw + 0.4 + i * 0.45, 2.0, hd - 0.1]);
  } else if (gk === 'flowers') {
    for (let i = 0; i < 6; i++) { m.s.cyl(0.16, 0.16, 0.08, i % 2 ? '#ff9800' : '#ffd600', [-hw + 0.35 + i * (w - 0.7) / 5, top + 0.06, 0], 10); }
    for (let i = 0; i < 6; i++) m.s.box(0.06, 0.9, 0.06, i % 2 ? '#ff9800' : '#ffd600', [-hw + 0.35 + i * (w - 0.7) / 5, 1.85, hd - 0.05]);
  }
}
function cart(m: M, o: Obj) {
  const [w, , d] = o.s, hw = w / 2, hd = d / 2, load: string = o.o.load ?? 'fruit';
  m.s.box(w, 0.08, d, '#8a5a34', [0, 0.78, 0]); m.s.box(w, 0.2, 0.05, '#6d4426', [0, 0.9, hd]); m.s.box(w, 0.2, 0.05, '#6d4426', [0, 0.9, -hd]);
  m.s.box(0.05, 0.2, d, '#6d4426', [-hw, 0.9, 0]); m.s.box(0.05, 0.2, d, '#6d4426', [hw, 0.9, 0]);
  for (const sx of [-1, 1]) { m.s.cyl(0.38, 0.38, 0.05, '#2b2b2b', [sx * (hw + 0.06), 0.38, 0.15], 16, [0, 0, Math.PI / 2]); for (let i = 0; i < 4; i++) m.s.box(0.02, 0.72, 0.02, '#9e9e9e', [sx * (hw + 0.06), 0.38, 0.15], [i * Math.PI / 4, 0, 0]); }
  m.s.box(0.05, 0.05, 0.8, '#6d4426', [-hw + 0.1, 0.8, -hd - 0.4]); m.s.box(0.05, 0.05, 0.8, '#6d4426', [hw - 0.1, 0.8, -hd - 0.4]);
  m.s.box(0.05, 0.7, 0.05, '#6d4426', [0, 0.42, hd - 0.15]);
  if (load === 'fruit') for (let p = 0; p < 3; p++) { const c = ['#fdd835', '#e53935', '#ff9800'][p], pz = -hd + 0.4 + p * (d - 0.8) / 2; for (let i = 0; i < 9; i++) m.s.ball(0.1, c, [(hash(o.v, p * 11 + i) - 0.5) * (w - 0.3), 0.92 + (i % 3) * 0.06, pz + (hash(o.v, i + 40) - 0.5) * 0.5], [1, 0.85, 1], 6); }
  if (load === 'sacks') for (let i = 0; i < 4; i++) m.s.ball(0.32, '#c2a36b', [(i % 2 - 0.5) * 0.5, 1.0, -0.5 + Math.floor(i / 2) * 0.9], [1.1, 0.55, 1.4], 7);
}
function crates(m: M, o: Obj) {
  const [w, h, d] = o.s, n = Math.max(1, Math.round(w / 0.75)), rows = Math.max(1, Math.round(h / 0.55)), cw = w / n, ch = h / rows;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * cw, y = (r + 0.5) * ch, c = hash(o.v, r * 5 + i) < 0.5 ? '#a47148' : '#b5835a';
    m.s.box(cw - 0.03, ch - 0.03, d - 0.02, c, [x, y, 0]);
    for (const z of [d / 2, -d / 2]) { m.s.box(cw - 0.06, 0.05, 0.02, shade(c, 0.7), [x, y + ch * 0.2, z]); m.s.box(cw - 0.06, 0.05, 0.02, shade(c, 0.7), [x, y - ch * 0.2, z]); m.s.box(0.05, ch - 0.06, 0.02, shade(c, 0.7), [x, y, z], [0, 0, 0.6]); }
  }
}
function sacks(m: M, o: Obj) {
  const [w, h, d] = o.s, n = Math.max(1, Math.round(w / 0.8)), rows = Math.max(1, Math.round(h / 0.38));
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) for (let k = 0; k < Math.max(1, Math.round(d / 0.7)); k++) {
    const x = -w / 2 + (i + 0.5 + (r % 2) * 0.5) * (w / n), z = -d / 2 + (k + 0.5) * (d / Math.max(1, Math.round(d / 0.7)));
    m.s.ball(0.4, hash(o.v, r * 9 + i + k * 3) < 0.5 ? '#c2a36b' : '#b39058', [x, 0.2 + r * (h / rows), z], [1.05, 0.48, 0.9], 7);
  }
}

// ---------------------------------------------------------------- street furniture
function pole(m: M, o: Obj) { const h = o.s[1]; m.s.cyl(0.09, 0.15, h, '#9e9a92', [0, h / 2, 0], 6); m.s.box(1.6, 0.1, 0.1, '#7d7a74', [0, h - 0.6, 0]); for (const x of [-0.7, -0.25, 0.25, 0.7]) m.s.cyl(0.04, 0.05, 0.14, '#e8e2d0', [x, h - 0.48, 0], 5); if (hash(o.v, 2) < 0.35) { m.s.box(0.6, 0.8, 0.5, '#6e7378', [0, h - 1.8, 0.35]); m.s.cyl(0.05, 0.05, 0.3, '#5b6066', [0.15, h - 1.25, 0.35], 5); } if (hash(o.v, 3) < 0.5) { m.s.box(0.24, 0.12, 0.6, '#5f6368', [0, h - 1.2, 0.4]); m.g.box(0.2, 0.04, 0.4, m.night ? '#fff1c1' : '#f2efe6', [0, h - 1.27, 0.5]); } }
function wires(m: M, o: Obj) {
  const [w, h, d] = o.s, z0 = -d / 2;
  const span = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number, col = '#141414') => {
    const n = 6; let px = ax, py = ay, pz = az;
    for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t - Math.sin(Math.PI * t) * sag; const l = Math.hypot(x - px, y - py, z - pz); const g = new THREE.CylinderGeometry(0.012, 0.012, l, 3); const mid: V3 = [(x + px) / 2, (y + py) / 2, (z + pz) / 2]; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x - px, y - py, z - pz).normalize()); const e = new THREE.Euler().setFromQuaternion(q); m.s.add(g, col, mid, [e.x, e.y, e.z]); px = x; py = y; pz = z; }
  };
  for (const side of [-1, 1]) for (let z = z0; z < d / 2 - 7; z += 7) for (const [dy, dx] of [[0, -0.7], [0.0, 0.25], [0.15, 0.7]] as const) span(side * w / 2 + dx, h + dy, z, side * w / 2 + dx, h + dy, z + 7, 0.35 + hash(Math.round(z), dx * 10) * 0.25);
  for (let z = z0 + 3.5; z < d / 2; z += 9 + hash(Math.round(z), 3) * 8) span(-w / 2, h - 0.2, z, w / 2, h - 0.4, z + 2, 0.6);
}
function bunting(m: M, o: Obj) {
  const [w, h] = o.s, n = 26;
  m.s.box(w, 0.02, 0.02, '#4e342e', [0, h, 0]);
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n, sag = -0.45 * (1 - (2 * x / w) ** 2); m.s.cone(0.18, 0.38, GOODS[(i + o.v) % GOODS.length], [x, h + sag - 0.2, 0], 3, [Math.PI, 0, 0]); }
}
function laundry(m: M, o: Obj) {
  const [w, h] = o.s;
  m.s.box(w, 0.015, 0.015, '#ddd', [0, h, 0]);
  for (let i = 0; i < 7; i++) { const x = -w / 2 + 0.4 + i * (w - 0.8) / 6, c = pick(['#e53935', '#1e88e5', '#fdd835', '#43a047', '#ffffff', '#8e24aa', '#fb8c00'], o.v, i), long = hash(o.v, i + 9) < 0.3; m.s.box(long ? 0.5 : 0.55, long ? 1.4 : 0.6, 0.02, c, [x, h - (long ? 0.7 : 0.32), 0]); }
}
function tree(m: M, o: Obj) {
  const h = o.s[1];
  m.s.cyl(0.18, 0.28, h * 0.5, '#6b4a2b', [0, h * 0.25, 0], 7); m.s.cyl(0.6, 0.6, 0.4, '#a1887f', [0, 0.2, 0], 10);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, r = i === 0 ? 0 : 1.1; m.s.ball(1.4 - (i ? 0.3 : 0), pick(['#2f7a35', '#3f8f3a', '#357a32', '#4e9a43'], o.v, i), [Math.cos(a) * r, h * 0.62 + (i ? 0 : 0.7), Math.sin(a) * r], [1, 0.8, 1], 7); }
}
function acunit(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h, d, '#e3e1db', [0, h / 2, 0]); m.s.cyl(0.36, 0.36, 0.03, '#4a4f55', [w / 2 + 0.01, h / 2, 0], 14, [0, 0, Math.PI / 2]); m.s.box(w + 0.1, 0.08, d + 0.1, '#9e9e9e', [0, 0.04, 0]); }
function ladder(m: M, o: Obj) { const h = o.s[1]; for (const x of [-0.25, 0.25]) m.s.box(0.05, h, 0.05, IRON, [x, h / 2, 0]); for (let y = 0.3; y < h; y += 0.32) m.s.box(0.5, 0.03, 0.03, IRON, [0, y, 0]); }
function stairs(m: M, o: Obj) {
  const [w, h, d] = o.s, flights = 3, fh = h / flights;
  for (let f = 0; f < flights; f++) { const dir = f % 2 ? 1 : -1; for (let i = 0; i < 10; i++) { const t = i / 10; m.s.box(w, 0.05, 0.28, IRON, [0, f * fh + t * fh, dir * (d / 2 - 0.3 - t * (d - 0.6))]); } m.s.box(w, 0.06, 0.9, IRON, [0, (f + 1) * fh, -dir * (d / 2 - 0.45)]); m.s.box(0.04, 0.9, d, IRON, [w / 2, f * fh + fh / 2 + 0.45, 0], [Math.atan2(fh, d) * dir, 0, 0]); }
}
function sign(m: M, o: Obj) { const h = o.s[1]; m.s.cyl(0.05, 0.05, h, '#6b6b6b', [0, h / 2, 0], 6); m.s.box(1.36, 1.7, 0.06, '#1b1b1b', [0, h - 0.4, 0.02]); quad(m, m.atlas.arrow(o.o.text ?? '', o.o.arrow ?? 'l'), 1.28, 1.6, [0, h - 0.4, 0.06]); }
function tank(m: M, o: Obj) { const [w, h] = o.s; m.s.cyl(w / 2 - 0.05, w / 2, h - 0.1, '#222426', [0, h / 2, 0], 14); m.s.cyl(0.25, 0.3, 0.12, '#2f3236', [0, h, 0], 10); for (const y of [0.4, 0.8, 1.2]) if (y < h) m.s.cyl(w / 2 + 0.02, w / 2 + 0.02, 0.05, '#2c2f33', [0, y, 0], 14); }


// ---------------------------------------------------------------- the docks
function container(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, c = o.c || '#b03a2e', dk = shade(c, 0.75), lt = shade(c, 1.12);
  m.s.box(w - 0.04, h - 0.04, d - 0.04, c, [0, h / 2, 0]);
  for (let z = -hd + 0.25; z < hd - 0.1; z += 0.3) for (const sx of [-1, 1]) m.s.box(0.05, h - 0.3, 0.14, z % 0.6 < 0.3 ? dk : lt, [sx * (hw - 0.005), h / 2, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.09, h - 0.09]) m.s.box(0.2, 0.18, 0.2, '#2b2b2b', [sx * (hw - 0.08), y, sz * (hd - 0.08)]);
  m.s.box(w, 0.12, d, dk, [0, h - 0.06, 0]); m.s.box(w, 0.14, d, dk, [0, 0.07, 0]);
  // the doors, with their locking bars
  m.s.box(w - 0.2, h - 0.35, 0.04, dk, [0, h / 2, hd + 0.01]); m.s.box(0.03, h - 0.4, 0.05, '#222', [0, h / 2, hd + 0.03]);
  for (const x of [-0.75, -0.35, 0.35, 0.75]) m.s.box(0.035, h - 0.5, 0.05, '#7a7a7a', [x, h / 2, hd + 0.05]);
  if (o.o.text) { const uv = m.atlas.sign(o.o.text, c, '#f4f4f4', 'rgba(0,0,0,0)'); for (const sx of [-1, 1]) quad(m, uv, Math.min(d - 1.2, 4.2), 0.8, [sx * (hw + 0.08), h * 0.62, 0], sx * Math.PI / 2); }
}
function crane(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, c = o.c || '#e8a317', l = 0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.s.box(l, h, l, c, [sx * (hw - l / 2), h / 2, sz * (hd - l / 2)]); m.s.box(1.2, 0.8, 2.2, '#3d4249', [sx * (hw - l / 2), 0.4, sz * (hd - l / 2)]); }
  for (const sx of [-1, 1]) { m.s.box(l, 1.2, d, c, [sx * (hw - l / 2), h * 0.45, 0]); for (let i = 0; i < 4; i++) m.s.box(0.15, h * 0.4, 0.15, c, [sx * (hw - l / 2), h * 0.66, -hd + 1.2 + i * (d - 2.4) / 3], [0.5 * (i % 2 ? 1 : -1), 0, 0]); }
  m.s.box(w, 1.6, l + 0.4, c, [0, h - 0.8, hd - 0.5]); m.s.box(w, 1.6, l + 0.4, c, [0, h - 0.8, -hd + 0.5]);
  // the boom reaching out over the water, the trolley and the cab
  m.s.box(2.4, 1.6, d + 34, c, [0, h + 0.4, 12]); m.s.box(2.6, 0.2, d + 34, shade(c, 0.7), [0, h - 0.45, 12]);
  m.s.box(2.2, 3.2, 3.2, '#d9dde0', [0, h + 2.4, -hd + 1]); m.s.box(2.25, 1.0, 3.25, GLASS, [0, h + 2.9, -hd + 1]);
  m.s.box(1.8, 1.4, 2.2, '#2b2f33', [0, h - 1.2, 14]); for (const x of [-0.4, 0.4]) m.s.box(0.04, 9, 0.04, '#222', [x, h - 6.3, 14]);
  m.s.box(2.6, 0.6, 6.2, '#3d4249', [0, h - 11.1, 14]);
  for (let z = -hd; z < hd + 28; z += 3) m.s.box(2.5, 0.12, 0.12, '#222', [0, h + 1.25, z]);
  for (let i = 0; i < 6; i++) m.s.box(w, 0.3, 0.3, i % 2 ? '#1b1b1b' : c, [0, 2.4 + i * 0.3, -hd + 0.3]);
  m.g.box(0.5, 0.25, 0.3, m.night ? '#fff3c4' : '#f3f0e8', [0, h - 1.6, hd + 0.2]);
}
function ship(m: M, o: Obj) {
  const [w, H, d] = o.s, hw = w / 2, hd = d / 2, deck = o.o.deck ?? H, c = o.c || '#24364d', bow = 9;
  // the hull, its pointed bow, the red bottom, the white line, the deck
  m.s.box(w, deck, d - bow, c, [0, deck / 2, -bow / 2]);
  const sh = new THREE.Shape(); sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.quadraticCurveTo(hw * 0.6, bow * 0.7, 0, bow); sh.quadraticCurveTo(-hw * 0.6, bow * 0.7, -hw, 0);
  const bg = new THREE.ExtrudeGeometry(sh, { depth: deck, bevelEnabled: false, curveSegments: 6 }); bg.rotateX(-Math.PI / 2); bg.translate(0, 0, hd - bow);
  m.s.add(bg, c, [0, 0, 0]);
  m.s.box(w + 0.04, 1.6, d - bow, '#7a1f1f', [0, 0.8, -bow / 2]); m.s.box(w + 0.04, 0.3, d - bow, '#f2f2f2', [0, deck - 0.5, -bow / 2]);
  m.s.box(w - 0.3, 0.06, d - bow - 0.3, '#7d4a3a', [0, deck + 0.03, -bow / 2]);
  const sh2 = new THREE.Shape(); sh2.moveTo(-hw + 0.2, 0); sh2.lineTo(hw - 0.2, 0); sh2.quadraticCurveTo(hw * 0.55, bow * 0.65, 0, bow - 0.4); sh2.quadraticCurveTo(-hw * 0.55, bow * 0.65, -hw + 0.2, 0);
  const dg = new THREE.ShapeGeometry(sh2, 6); dg.rotateX(-Math.PI / 2); dg.translate(0, deck + 0.03, hd - bow); m.s.add(dg, '#7d4a3a', [0, 0, 0]);
  // railings along both sides and round the stern
  for (const sx of [-1, 1]) { m.s.box(0.06, 0.06, d - bow, '#e8e8e8', [sx * (hw - 0.1), deck + RAIL, -bow / 2]); m.s.box(0.04, 0.04, d - bow, '#e8e8e8', [sx * (hw - 0.1), deck + 0.55, -bow / 2]); for (let z = -hd; z < hd - bow; z += 1.5) m.s.box(0.05, RAIL, 0.05, '#e8e8e8', [sx * (hw - 0.1), deck + RAIL / 2, z]); }
  m.s.box(w, 0.06, 0.06, '#e8e8e8', [0, deck + RAIL, -hd + 0.1]);
  // a mast, ventilators, the name on the bow
  m.s.cyl(0.18, 0.22, 10, '#e8e8e8', [0, deck + 5, hd - bow - 2], 8); m.s.box(4, 0.15, 0.15, '#e8e8e8', [0, deck + 8, hd - bow - 2]);
  for (const [x, z] of [[-4, 6], [4, 6], [-4, -14], [4, -14]]) { m.s.cyl(0.25, 0.25, 1.4, '#e8e8e8', [x, deck + 0.7, z], 8); m.s.cyl(0.35, 0.3, 0.4, '#e8e8e8', [x, deck + 1.5, z + 0.1], 8, [0.6, 0, 0]); }
  if (o.o.name) { const uv = m.atlas.sign(o.o.name, c, '#ffffff', 'rgba(0,0,0,0)'); for (const sx of [-1, 1]) quad(m, uv, 7, 1.2, [sx * (hw + 0.05), deck - 1.6, hd - bow - 4], sx * Math.PI / 2); }
  for (const z of [-hd + 3, hd - bow - 1]) m.s.cyl(0.07, 0.07, 9, '#c8b48a', [hw + 3, deck - 2, z], 5, [0, 0, 1.15]);
}
function hatch(m: M, o: Obj) { const [w, h, d] = o.s, c = o.c || '#2d5a3d'; m.s.box(w, h, d, c, [0, h / 2, 0]); for (let x = -w / 2 + 0.5; x < w / 2; x += 1) m.s.box(0.12, 0.12, d + 0.02, shade(c, 0.75), [x, h + 0.02, 0]); m.s.box(w + 0.1, 0.2, d + 0.1, shade(c, 0.7), [0, 0.1, 0]); }
function lifeboat(m: M, o: Obj) { const [w, h, d] = o.s, c = o.c || '#f39c12'; m.s.ball(1, c, [0, h * 0.45, 0], [w / 2, h * 0.5, d / 2], 10); m.s.box(w * 0.8, 0.5, d * 0.7, '#f4f4f4', [0, h * 0.85, 0]); for (const z of [-d / 2 + 0.6, d / 2 - 0.6]) { m.s.box(0.12, 2.4, 0.12, '#e8e8e8', [w / 2 + 0.3, 0, z]); m.s.box(0.8, 0.1, 0.1, '#e8e8e8', [w / 2, 1.2, z]); } }
function booth(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, c = o.c || '#e8e2cf';
  m.s.box(w, 1.0, d, c, [0, 0.5, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.s.box(0.14, h - 1, 0.14, c, [sx * (hw - 0.07), 1 + (h - 1) / 2, sz * (hd - 0.07)]);
  m.s.box(w - 0.1, h - 1.3, d - 0.1, GLASS, [0, 1 + (h - 1.3) / 2, 0]); m.s.box(w + 0.5, 0.18, d + 0.5, '#c0392b', [0, h, 0]);
  quad(m, m.atlas.sign('SECURITY', '#1d3557'), w - 0.2, 0.3, [0, h - 0.25, hd + 0.01]);
  for (let i = 0; i < 5; i++) m.s.box(w / 5, 0.25, d + 0.02, i % 2 ? '#f4f4f4' : '#c0392b', [-hw + (i + 0.5) * w / 5, 0.125, 0]);
}
function boom(m: M, o: Obj) { const [w] = o.s; m.s.box(0.4, 1.1, 0.4, '#5d6d7e', [-w / 2, 0.55, 0]); for (let i = 0; i < 8; i++) m.s.box(0.12, w / 8, 0.12, i % 2 ? '#f4f4f4' : '#c0392b', [-w / 2 + 0.1, 1.1 + (i + 0.5) * (w / 8), 0], [0, 0, -0.12]); }
function fence(m: M, o: Obj) { const [w, h] = o.s; for (let x = -w / 2; x <= w / 2; x += 3) m.s.box(0.08, h, 0.08, '#7f8c8d', [x, h / 2, 0]); for (const y of [0.15, h * 0.5, h - 0.05]) m.s.box(w, 0.04, 0.04, '#95a5a6', [0, y, 0]); for (let x = -w / 2; x < w / 2; x += 0.3) m.s.box(0.015, h - 0.2, 0.015, '#9aa6a8', [x, h / 2, 0], [0, 0, 0.35]); m.s.box(w, 0.03, 0.03, '#555', [0, h + 0.25, 0.1]); }
function forklift(m: M, o: Obj) {
  const c = o.c || '#f1c40f';
  m.s.box(1.15, 0.75, 1.7, c, [0, 0.65, -0.2]); m.s.box(1.15, 0.6, 0.45, '#3d4249', [0, 0.7, -1.0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.s.box(0.07, 1.3, 0.07, '#2b2b2b', [sx * 0.5, 1.6, -0.6 + sz * 0.5]);
  m.s.box(1.15, 0.07, 1.15, '#2b2b2b', [0, 2.25, -0.6]); m.s.box(0.45, 0.35, 0.45, '#1b1b1b', [0, 1.2, -0.45]);
  for (const sx of [-1, 1]) m.s.box(0.1, 2.2, 0.12, '#3d4249', [sx * 0.42, 1.1, 0.72]);
  m.s.box(0.9, 0.12, 0.12, '#3d4249', [0, 0.7, 0.8]); for (const sx of [-1, 1]) m.s.box(0.12, 0.05, 1.0, '#555', [sx * 0.3, 0.3, 1.3]);
  wheels(m, [-0.55, 0.55], [-0.8, 0.45], 0.28, 0.2);
}
function bollard(m: M) { m.s.lathe([[0.22, 0], [0.18, 0.1], [0.15, 0.45], [0.26, 0.55], [0.24, 0.65], [0, 0.7]], '#1d1d1d', [0, 0, 0], 10); }
function gangway(m: M, o: Obj) {
  const [w, h, d] = o.s, ang = Math.atan2(h, d), len = Math.hypot(h, d);
  m.s.box(w, 0.08, len, '#7f8c8d', [0, h / 2, 0], [-ang, 0, 0]);
  for (let i = 0; i < 14; i++) { const t = (i + 0.5) / 14; m.s.box(w, 0.05, 0.06, '#5d6d7e', [0, t * h + 0.06, -d / 2 + t * d]); }
  for (const sx of [-1, 1]) { m.s.box(0.05, 0.05, len, '#d0d3d4', [sx * w / 2, h / 2 + 1, 0], [-ang, 0, 0]); for (let i = 0; i <= 6; i++) { const t = i / 6; m.s.box(0.05, 1, 0.05, '#d0d3d4', [sx * w / 2, t * h + 0.5, -d / 2 + t * d]); } }
}
function quayedge(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h, d, '#8c8a85', [0, h / 2, 0]); m.s.box(w, 0.12, 0.3, '#f1c40f', [0, h + 0.06, -d / 2 + 0.15]); for (let x = -w / 2 + 2; x < w / 2; x += 5) m.s.add(new THREE.TorusGeometry(0.42, 0.18, 6, 12), '#1b1b1b', [x, h - 0.7, d / 2 + 0.15]); }
function lamp2(m: M, o: Obj) { const h = o.s[1]; m.s.cyl(0.12, 0.2, h, '#7f8c8d', [0, h / 2, 0], 6); m.s.box(2.4, 0.15, 0.15, '#7f8c8d', [0, h, 0]); for (const x of [-0.9, 0, 0.9]) { m.s.box(0.6, 0.35, 0.35, '#3d4249', [x, h - 0.1, 0.2]); m.g.box(0.5, 0.06, 0.3, m.night ? '#fff6d8' : '#ffe9bf', [x, h - 0.3, 0.22]); } }
function hall(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, c = o.c || '#7f8c95', t = 0.3, op = o.o, open: Record<string, [number, number][]> = op.open ?? {}, dh = op.doorH ?? 5;
  const inner = '#9aa3a8';
  const wall = (side: string, a0: number, a1: number, mk: (a: number, b: number, y0: number, y1: number) => void) => {
    let cur = a0;
    for (const [g0, g1] of [...(open[side] ?? [])].sort((p, q) => p[0] - q[0])) { if (g0 > cur) mk(cur, g0, 0, h); mk(g0, g1, dh, h); cur = g1; }
    if (cur < a1) mk(cur, a1, 0, h);
  };
  wall('f', -hw, hw, (a, b, y0, y1) => { m.s.box(b - a, y1 - y0, t, c, [(a + b) / 2, (y0 + y1) / 2, hd + t / 2]); for (let x = a + 0.25; x < b; x += 0.5) m.s.box(0.06, y1 - y0 - 0.2, 0.05, shade(c, 0.85), [x, (y0 + y1) / 2, hd + t + 0.02]); });
  wall('b', -hw, hw, (a, b, y0, y1) => m.s.box(b - a, y1 - y0, t, c, [(a + b) / 2, (y0 + y1) / 2, -hd - t / 2]));
  wall('l', -hd, hd, (a, b, y0, y1) => m.s.box(t, y1 - y0, b - a, c, [-hw - t / 2, (y0 + y1) / 2, (a + b) / 2]));
  wall('r', -hd, hd, (a, b, y0, y1) => m.s.box(t, y1 - y0, b - a, c, [hw + t / 2, (y0 + y1) / 2, (a + b) / 2]));
  // inside: a paler lining low down, high windows, the roof on its trusses, and skylights
  for (const sz of [-1, 1]) { m.s.box(w, 1.2, 0.04, inner, [0, 0.6, sz * (hd - 0.02)]); for (let x = -hw + 2; x < hw - 1; x += 4) (m.night ? m.g : m.s).box(2.4, 0.9, 0.05, m.night ? '#41506b' : '#cfe2ea', [x, h - 1.6, sz * (hd - 0.03)]); }
  m.s.box(w + 2 * t, t, d + 2 * t, shade(c, 0.7), [0, h + t / 2, 0]);
  m.s.prism(w + 2 * t, 1.6, d + 2 * t + 0.6, shade(c, 0.8), [0, h + t, 0]);
  for (let x = -hw + 3; x < hw; x += 4) { m.s.box(0.18, 0.3, d, '#4a5459', [x, h - 0.2, 0]); m.s.box(0.12, 0.12, d * 0.55, '#4a5459', [x, h - 0.8, 0]); for (const sz of [-1, 1]) m.s.box(0.1, 1.0, 0.1, '#4a5459', [x, h - 0.6, sz * d * 0.26], [0.7 * sz, 0, 0]); }
  for (let x = -hw + 5; x < hw - 2; x += 8) m.g.box(3, 0.05, 1.6, m.night ? '#2a3348' : '#f4f8fa', [x, h - 0.02, 0]);
  if (op.sign) { const f = (open.f ?? [[0, 0]])[0], cx = (f[0] + f[1]) / 2; quad(m, m.atlas.sign(op.sign, '#1d3557'), 6, 0.9, [cx, dh + 0.9, hd + t + 0.05]); }
}
function rack(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.s.box(0.1, h, 0.1, '#2e6da4', [sx * (hw - 0.05), h / 2, sz * (hd - 0.05)]);
  for (let x = -hw + 2; x < hw - 1; x += 2) for (const sz of [-1, 1]) m.s.box(0.1, h, 0.1, '#2e6da4', [x, h / 2, sz * (hd - 0.05)]);
  for (let y = 0.15; y < h; y += 1.35) { m.s.box(w, 0.1, d, '#e67e22', [0, y, 0]); if (y + 1.2 < h) for (let x = -hw + 0.6; x < hw - 0.4; x += 1.1) { const k = hash(o.v, Math.round(x * 10 + y * 7)); if (k < 0.8) m.s.box(0.9, 0.7 + k * 0.35, d - 0.2, k < 0.4 ? '#a47148' : k < 0.6 ? '#c2a36b' : '#7d8a8f', [x, y + 0.05 + (0.7 + k * 0.35) / 2, 0]); } }
}
function catwalk(m: M, o: Obj) {
  const [w, , d] = o.s, hw = w / 2, hd = d / 2, y = o.o.at ?? 4;
  const fancy = !!o.o.glass, rail = fancy ? '#c0c7ce' : '#f1c40f';
  m.s.box(w, fancy ? 0.3 : 0.1, d, fancy ? '#e7e0d3' : '#4a5459', [0, y - (fancy ? 0.15 : 0.05), 0]);
  m.s.box(w, 0.06, 0.06, rail, [0, y + RAIL, hd - 0.04]); m.s.box(w, 0.05, 0.05, rail, [0, y + 0.5, hd - 0.04]);
  if (fancy) m.s.box(w, RAIL - 0.1, 0.02, '#6f8796', [0, y + (RAIL - 0.1) / 2, hd - 0.04]);
  for (let x = -hw; x <= hw; x += 1.3) { m.s.box(0.05, RAIL, 0.05, rail, [x, y + RAIL / 2, hd - 0.04]); }
  if (fancy) { for (let x = -hw + 2; x < hw; x += 6) m.s.cyl(0.15, 0.15, y, '#e7e0d3', [x, y / 2, hd - 0.4], 10); return; }
  for (let x = -hw + 1; x < hw; x += 4) m.s.box(0.08, 0.9, 0.08, '#4a5459', [x, y - 0.5, -hd + 0.3], [0.8, 0, 0]);
  for (let i = 0; i < Math.round(y / 0.32); i++) m.s.box(0.5, 0.03, 0.03, '#4a5459', [hw - 0.4, 0.3 + i * 0.32, hd + 0.2]);
  for (const x of [hw - 0.65, hw - 0.15]) m.s.box(0.05, y + 1, 0.05, '#4a5459', [x, (y + 1) / 2, hd + 0.2]);
}
function hanging(m: M, o: Obj) { const [w, h, d] = o.s; for (let x = -w / 2 + 3; x < w / 2; x += 6) for (let z = -d / 2 + 3; z < d / 2; z += 6) { m.s.box(0.02, 1.6, 0.02, '#222', [x, h - 0.8, z]); m.s.cone(0.4, 0.3, '#2c3e50', [x, h - 1.75, z], 10, [Math.PI, 0, 0]); m.g.ball(0.16, '#fff4d6', [x, h - 1.95, z], undefined, 6); } }


// ---------------------------------------------------------------- the tower
function tower(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, L = o.o.lobby as { x: number; z0: number; h: number }, F = o.o.office as { y: number; h: number }, corr = o.o.corridor as [number, number] | undefined;
  const glass = '#1b2838', frame = '#7f8c99', t = 0.3;
  // the solid parts: around the lobby, up to the office floor, and above it
  m.s.box(hw - L.x - t, L.h + t, d, glass, [-(hw + L.x + t) / 2, (L.h + t) / 2, 0]);
  if (corr) { const e = (hw + L.x + t) / 2, ew = hw - L.x - t; m.s.box(ew, L.h + t, corr[0] + hd, glass, [e, (L.h + t) / 2, (corr[0] - hd) / 2]); m.s.box(ew, L.h + t, hd - corr[1], glass, [e, (L.h + t) / 2, (corr[1] + hd) / 2]); m.s.box(ew, L.h + t - 2.6, corr[1] - corr[0], glass, [e, 2.6 + (L.h + t - 2.6) / 2, (corr[0] + corr[1]) / 2]); m.s.box(0.05, 2.6, corr[1] - corr[0] - 0.4, '#5d6d7e', [L.x + t + 0.03, 1.3, (corr[0] + corr[1]) / 2]); }
  else m.s.box(hw - L.x - t, L.h + t, d, glass, [(hw + L.x + t) / 2, (L.h + t) / 2, 0]);
  m.s.box(2 * (L.x + t), L.h + t, L.z0 - t + hd, glass, [0, (L.h + t) / 2, (L.z0 - t - hd) / 2]);
  m.s.box(2 * L.x, t, hd - L.z0, '#d8d4cc', [0, L.h + t / 2, (L.z0 + hd) / 2]);
  m.s.box(w, F.y - L.h - t, d, glass, [0, (F.y + L.h + t) / 2, 0]);
  m.s.box(w, h - F.y - F.h, d, glass, [0, (h + F.y + F.h) / 2, 0]);
  // the lobby inside: pale walls, a lit ceiling
  m.s.box(0.05, L.h, hd - L.z0, '#e4dccf', [-L.x + 0.03, L.h / 2, (L.z0 + hd) / 2]); m.s.box(0.05, L.h, hd - L.z0, '#e4dccf', [L.x - 0.03, L.h / 2, (L.z0 + hd) / 2]);
  for (let x = -L.x + 3; x < L.x - 1; x += 5) for (let z = L.z0 + 3; z < hd - 1; z += 5) m.g.box(2.6, 0.04, 0.5, '#fff6e0', [x, L.h - 0.03, z]);
  // the curtain wall: mullions, floor bands, and windows lit here and there
  const floors = Math.floor(h / 3.6);
  for (const [sx, sz, len, rot] of [[0, 1, w, 0], [0, -1, w, Math.PI], [1, 0, d, Math.PI / 2], [-1, 0, d, -Math.PI / 2]] as const) {
    const n = Math.round(len / 2.5), off = (sx ? hw : hd) + 0.06;
    for (let i = 0; i <= n; i++) { const a = -len / 2 + i * (len / n); m.s.box(0.12, h - L.h - t, 0.16, frame, [sx * off + (sz ? a : 0), L.h + t + (h - L.h - t) / 2, sz * off + (sx ? a * -sx : 0)], [0, rot, 0]); }
    for (let f = 1; f <= floors; f++) { const y = L.h + t + f * 3.6; if (y > h - 1) break; m.s.box(len + 0.2, 0.22, 0.2, frame, [sx * off, y, sz * off], [0, rot, 0]); }
    if (m.night) for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const y = L.h + t + 1.8 + f * 3.6, k = hash(o.v * 7 + f, i * 13 + (sx + 2) * 101 + (sz + 2) * 31);
      if (y > h - 2 || (y > F.y - 1 && y < F.y + F.h + 1) || k > 0.42) continue;
      const a = -len / 2 + (i + 0.5) * (len / n);
      m.g.box(len / n - 0.3, 2.6, 0.04, k < 0.15 ? '#cfe8ff' : k < 0.3 ? '#ffe2a8' : '#9ec3e6', [sx * (off - 0.03) + (sz ? a : 0), y, sz * (off - 0.03) + (sx ? a * -sx : 0)], [0, rot, 0]);
    }
    // the office floor from outside: dark glass that the people inside can see through
    const pg = new THREE.PlaneGeometry(len, F.h + t); m.s.add(pg, '#24364a', [sx * (off - 0.02), F.y + (F.h + t) / 2, sz * (off - 0.02)], [0, rot, 0]);
  }
  // the lobby front: tall glass in frames, a band over the doors
  for (const x of [-14, -9.2, -4.4, -2.1, 2.1, 4.4, 9.2, 14]) m.s.box(0.2, L.h, 0.25, '#9aa5b1', [x, L.h / 2, hd]);
  m.s.box(2 * L.x + 0.4, 0.5, 0.3, '#9aa5b1', [0, L.h - 0.25, hd]);
  // the crown: a lit band, the name, and a red light for the aircraft
  // the crown: screen walls round the roof edge (open to the sky inside), a lit band outside, the name
  const cr = 3.2, ct = 0.25, band = m.night ? '#58a6ff' : '#9fb8d0';
  for (const [sx, sz, len, rot] of [[0, 1, w, 0], [0, -1, w, Math.PI], [1, 0, d, Math.PI / 2], [-1, 0, d, -Math.PI / 2]] as const) {
    const off = (sx ? hw : hd) - ct / 2;
    m.s.box(len, RAIL, ct, glass, [sx * off, h + RAIL / 2, sz * off], [0, rot, 0]);
    for (let y = h + RAIL + 0.35; y < h + RAIL + cr - 0.5; y += 0.55) m.s.box(len, 0.16, ct, '#2c3e50', [sx * off, y, sz * off], [0, rot, 0]);
    for (let a = -len / 2; a <= len / 2 + 0.01; a += 4) m.s.box(0.2, cr, ct + 0.04, '#2c3e50', [sx * off + (sz ? a : 0), h + RAIL + cr / 2, sz * off + (sx ? -a * sx : 0)], [0, rot, 0]);
    m.g.box(len, 0.25, 0.05, band, [sx * (off + ct / 2 + 0.03), h + RAIL + cr - 0.4, sz * (off + ct / 2 + 0.03)], [0, rot, 0]);
  }
  if (o.o.name) quad(m, m.atlas.sign(o.o.name, '#0d1117', '#ffd166', '#ffd166'), 22, 2.2, [0, h + RAIL + 1.5, hd + 0.04]);
  // the office floor's ceiling lights
  for (let x = -hw + 4; x < hw - 2; x += 6) for (let z = -hd + 4; z < hd - 2; z += 5) if (Math.abs(x) > 5 || Math.abs(z) > 5) m.g.box(2.4, 0.04, 0.6, '#f4f8ff', [x, F.y + F.h - 0.03, z]);
  m.s.cyl(0.08, 0.12, 8, '#9aa5b1', [hw - 1, h + 8, -hd + 1], 6); m.g.ball(0.28, '#ff3b30', [hw - 1, h + 12.2, -hd + 1]);
}
function canopy(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, c = o.c || '#2c3e50', tt = 0.35;
  m.s.box(w, tt, d, c, [0, h - tt / 2, 0]); m.g.box(w - 1, 0.03, d - 1, m.night ? '#fff1d0' : '#f4f1ea', [0, h - tt - 0.02, 0]);
  m.s.box(w, RAIL, 0.25, c, [0, h + RAIL / 2, hd - 0.125]); m.s.box(0.25, RAIL, d, c, [-hw + 0.125, h + RAIL / 2, 0]); m.s.box(0.25, RAIL, d, c, [hw - 0.125, h + RAIL / 2, 0]);
  for (const sx of [-1, 1]) m.s.box(0.6, h, 0.6, '#95a5a6', [sx * (hw - 0.3), h / 2, hd - 0.3]);
  m.s.box(w + 0.1, 0.12, 0.3, '#d4a017', [0, h + RAIL - 0.06, hd - 0.12]);
}
function fountain(m: M, o: Obj) {
  const [w, h] = o.s, r = w / 2;
  m.s.cyl(r, r + 0.1, 0.85, '#bfb6a8', [0, 0.425, 0], 24); m.s.cyl(r - 0.25, r - 0.25, 0.05, '#bfb6a8', [0, 0.86, 0], 24);
  (m.night ? m.g : m.s).cyl(r - 0.3, r - 0.3, 0.04, m.night ? '#2f7fb5' : '#4f8fb8', [0, 0.72, 0], 24);
  m.s.cyl(0.5, 0.7, h - 1, '#d5cdbf', [0, (h - 1) / 2 + 0.7, 0], 12); m.s.lathe([[0.3, 0], [1.6, 0.25], [1.7, 0.4], [0.3, 0.3]], '#d5cdbf', [0, 1.9, 0], 16); m.s.lathe([[0.2, 0], [0.9, 0.2], [1.0, 0.32], [0.2, 0.25]], '#d5cdbf', [0, h - 0.6, 0], 14);
  (m.night ? m.g : m.s).cone(0.18, 0.9, '#cfe9f5', [0, h + 0.1, 0], 8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; m.g.ball(0.08, m.night ? '#9fd3ff' : '#e8f4fb', [Math.cos(a) * (r - 0.4), 0.78, Math.sin(a) * (r - 0.4)], undefined, 5); }
}
function planter(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h * 0.75, d, '#b5ab9c', [0, h * 0.375, 0]); m.s.box(w + 0.1, 0.08, d + 0.1, '#9e9484', [0, h * 0.75, 0]); for (let i = 0; i < Math.round(w / 0.7); i++) m.s.ball(0.42, pick(['#2e7d32', '#388e3c', '#1b5e20'], o.v, i), [-w / 2 + 0.4 + i * 0.7, h * 0.85, 0], [1, 0.75, 1], 7); for (let i = 0; i < 5; i++) m.s.ball(0.07, pick(['#e91e63', '#ffeb3b', '#ff5722'], o.v, i + 9), [-w / 2 + 0.6 + i * (w - 1.2) / 4, h * 1.05, 0.3], undefined, 5); }
function lamp(m: M, o: Obj) { const h = o.s[1]; m.s.cyl(0.07, 0.11, h, '#2c3e50', [0, h / 2, 0], 8); m.s.box(0.08, 0.08, 1.2, '#2c3e50', [0, h - 0.1, 0.5]); m.s.box(0.4, 0.14, 0.6, '#2c3e50', [0, h - 0.18, 1.05]); m.g.box(0.34, 0.03, 0.5, m.night ? '#fff2cc' : '#efece2', [0, h - 0.26, 1.05]); }
function flag(m: M, o: Obj) { const h = o.s[1]; m.s.cyl(0.05, 0.07, h, '#bdc3c7', [0, h / 2, 0], 8); m.s.box(0.02, 1.4, 2.2, pick(['#8b0000', '#1d3557', '#0d1117'], o.v, 1), [0, h - 0.9, 1.15]); m.s.box(0.03, 0.5, 0.5, '#ffd166', [0, h - 0.9, 1.15], [Math.PI / 4, 0, 0]); }
function counter(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h - 0.06, d, o.c || '#5d4037', [0, (h - 0.06) / 2, 0]); m.s.box(w + 0.1, 0.06, d + 0.1, '#ece6dc', [0, h - 0.03, 0]); m.s.box(w * 0.5, 0.36, 0.03, '#c9a227', [0, h * 0.55, d / 2 + 0.01]); for (const x of [-1.4, 1.4]) { m.s.box(0.5, 0.32, 0.04, '#111', [x, h + 0.2, -0.2], [-0.2, 0, 0]); m.g.box(0.44, 0.26, 0.01, m.night ? '#3d6fa8' : '#567', [x, h + 0.2, -0.17], [-0.2, 0, 0]); } }
function pillar(m: M, o: Obj) { const [w, h] = o.s, r = w / 2; m.s.cyl(r, r, h, '#e7e0d3', [0, h / 2, 0], 16); m.s.cyl(r + 0.12, r + 0.12, 0.3, '#c9bfae', [0, 0.15, 0], 16); m.s.cyl(r + 0.12, r + 0.04, 0.35, '#c9bfae', [0, h - 0.18, 0], 16); m.s.cyl(r + 0.02, r + 0.02, 0.05, '#c9a227', [0, 1.2, 0], 16); }
function lifts(m: M, o: Obj) {
  const [w, h, d] = o.s, hw = w / 2, hd = d / 2, doors = o.o.doors as number[], dw = 2, r = 1.2, c = o.c || '#c9b79c';
  let cur = -hw;
  for (const x of [...doors].sort((a, b) => a - b)) {
    m.s.box(x - dw / 2 - cur, h, d, c, [(cur + x - dw / 2) / 2, h / 2, 0]);
    m.s.box(dw, h - 2.6, d, c, [x, 2.6 + (h - 2.6) / 2, 0]);
    m.s.box(dw, 2.6, d - r, '#1c1f23', [x, 1.3, -r / 2]);
    for (const sx of [-1, 1]) m.s.box(0.55, 2.55, 0.05, '#b8bec4', [x + sx * 0.74, 1.28, hd - r + 0.15]);
    m.s.box(dw + 0.2, 0.12, 0.08, '#c9a227', [x, 2.66, hd + 0.03]); m.g.box(0.5, 0.18, 0.02, '#ff9f43', [x, 2.95, hd + 0.05]);
    cur = x + dw / 2;
  }
  m.s.box(hw - cur, h, d, c, [(cur + hw) / 2, h / 2, 0]);
  for (let x = -hw + 0.7; x < hw; x += 1.4) m.s.box(0.04, h, 0.03, shade(c, 0.85), [x, h / 2, hd + 0.01]);
  quad(m, m.atlas.sign('BICHHU GROUP', '#0d1117', '#ffd166', '#c9a227'), 7, 1.2, [0, h - 0.9, hd + 0.04]);
}
function sofa(m: M, o: Obj) { const [w, , d] = o.s, c = o.c || '#7b241c'; m.s.box(w, 0.42, d, c, [0, 0.21, 0]); m.s.box(w, 0.5, 0.22, c, [0, 0.62, -d / 2 + 0.11]); for (const sx of [-1, 1]) m.s.box(0.2, 0.62, d, c, [sx * (w / 2 - 0.1), 0.31, 0]); for (let i = 0; i < 3; i++) m.s.box(w / 3 - 0.08, 0.12, d - 0.3, shade(c, 1.15), [-w / 3 + i * (w / 3), 0.47, 0.08]); }
function plant(m: M, o: Obj) { const h = o.s[1]; m.s.lathe([[0.18, 0], [0.3, 0.05], [0.32, 0.5], [0.28, 0.55]], '#5d4037', [0, 0, 0], 12); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; m.s.box(0.12, 0.04, h * 0.55, '#2e7d32', [Math.cos(a) * h * 0.2, h * 0.75 - (i % 2) * 0.15, Math.sin(a) * h * 0.2], [0.6 * (i % 2 ? 1 : -1), -a, 0]); } m.s.cyl(0.04, 0.05, h * 0.6, '#6d4c41', [0, h * 0.4, 0], 5); }
function officedesk(m: M, o: Obj) {
  const [w, , d] = o.s, hw = w / 2, hd = d / 2;
  m.s.box(w, 0.05, d, '#d7ccc8', [0, 0.75, 0]); for (const sx of [-1, 1]) m.s.box(0.05, 0.75, d - 0.1, '#9e9e9e', [sx * (hw - 0.05), 0.375, 0]);
  m.s.box(w, RAIL - 0.78, 0.05, '#5c6b7a', [0, 0.78 + (RAIL - 0.78) / 2, -hd + 0.03]);
  m.s.box(0.62, 0.38, 0.04, '#111', [-0.5, 1.0, -hd + 0.4]); (m.night ? m.g : m.s).box(0.56, 0.32, 0.01, m.night ? '#4a90d9' : '#2c3e50', [-0.5, 1.0, -hd + 0.43]);
  m.s.box(0.62, 0.38, 0.04, '#111', [0.5, 1.0, -hd + 0.4]); (m.night ? m.g : m.s).box(0.56, 0.32, 0.01, m.night ? '#6fb3ff' : '#2c3e50', [0.5, 1.0, -hd + 0.43]);
  m.s.box(0.45, 0.02, 0.15, '#333', [0, 0.785, 0.1]);
  m.s.box(0.5, 0.08, 0.5, '#263238', [0.3, 0.48, hd + 0.35]); m.s.box(0.48, 0.5, 0.06, '#263238', [0.3, 0.78, hd + 0.6]); m.s.cyl(0.03, 0.03, 0.4, '#555', [0.3, 0.24, hd + 0.35], 5);
}
function partition(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h, d, '#5c6b7a', [0, h / 2, 0]); m.s.box(w + 0.04, 0.05, d + 0.04, '#aab7b8', [0, h, 0]); }
function cabinet(m: M, o: Obj) { const [w, h, d] = o.s; m.s.box(w, h, d, '#95a5a6', [0, h / 2, 0]); for (let y = 0.35; y < h; y += 0.45) m.s.box(w - 0.1, 0.02, 0.02, '#7f8c8d', [0, y, d / 2 + 0.01]); }
function cooler(m: M, o: Obj) { const h = o.s[1]; m.s.box(0.36, h - 0.45, 0.36, '#ecf0f1', [0, (h - 0.45) / 2, 0]); m.s.cyl(0.15, 0.15, 0.42, '#5dade2', [0, h - 0.24, 0], 10); }
function firestairs(m: M, o: Obj) {
  const [w, h, d] = o.s, hd = d / 2, rise = 3.6, n = Math.floor(h / rise), c = '#3d4249';
  for (let i = 0; i < n; i++) {
    const y0 = i * rise, dir = i % 2 ? -1 : 1, len = Math.hypot(rise, d - 3), ang = Math.atan2(rise, d - 3);
    m.s.box(w - 0.4, 0.08, 1.4, c, [0, y0 + rise, dir * (hd - 0.7)]);
    m.s.box(1.2, 0.06, len, c, [0, y0 + rise / 2 + 0.05, 0], [dir * -ang, 0, 0]);
    m.s.box(0.05, 0.05, len, c, [0.6, y0 + rise / 2 + 1.0, 0], [dir * -ang, 0, 0]);
    m.s.box(0.05, 0.05, w - 0.4, c, [-0.1, y0 + rise + 1.0, dir * (hd - 0.05)], [0, Math.PI / 2, 0]);
  }
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) m.s.box(0.1, h, 0.1, c, [sx * (w / 2 - 0.2), h / 2, sz * (hd - 0.1)]);
}
function heli(m: M, o: Obj) {
  const c = o.c || '#111';
  m.s.ball(1, c, [0, 1.5, 0.2], [1.2, 1.05, 2.4], 12); m.s.ball(1, '#1f3b57', [0, 1.75, 1.3], [1.0, 0.75, 1.3], 10);
  m.s.cyl(0.18, 0.42, 6, c, [0, 1.75, -4.4], 8, [Math.PI / 2, 0, 0]); m.s.box(0.08, 1.4, 0.9, c, [0, 2.2, -7.2], [-0.3, 0, 0]); m.s.box(1.4, 0.06, 0.5, c, [0, 1.9, -6.8]);
  for (const sx of [-1, 1]) { m.s.cyl(0.05, 0.05, 3.6, '#333', [sx * 1.0, 0.25, 0.2], 6, [Math.PI / 2, 0, 0]); m.s.box(0.05, 0.55, 0.05, '#333', [sx * 0.85, 0.5, -0.8]); m.s.box(0.05, 0.55, 0.05, '#333', [sx * 0.85, 0.5, 1.2]); }
  m.s.cyl(0.12, 0.15, 0.5, '#333', [0, 2.7, 0.1], 8); m.s.box(0.12, 0.12, 0.6, '#c9a227', [0, 1.4, 2.5]);
  m.g.ball(0.07, '#ff3b30', [-1.3, 1.5, 0.2], undefined, 5); m.g.ball(0.07, '#2ecc71', [1.3, 1.5, 0.2], undefined, 5);
}
function mast(m: M, o: Obj) { const h = o.s[1]; for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [0, 0.25]]) m.s.box(0.05, h, 0.05, '#9aa5b1', [x, h / 2, z]); for (let y = 0.6; y < h; y += 0.6) m.s.box(0.55, 0.03, 0.03, '#9aa5b1', [0, y, -0.25]); m.g.ball(0.18, '#ff3b30', [0, h + 0.1, 0]); }

const MODELS: Record<string, (m: M, o: Obj) => void> = { house, shed, wall, gate, clock, car, van, auto, truck, scooter, stall, cart, crates, sacks, pole, wires, bunting, laundry, tree, acunit, ladder, stairs, sign, tank, jeep: car, container, crane, ship, hatch, lifeboat, booth, boom, fence, forklift, bollard, gangway, quayedge, lamp2, hall, rack, catwalk, hanging, tower, canopy, fountain, planter, lamp, flag, counter, pillar, lifts, sofa, plant, officedesk, partition, cabinet, cooler, firestairs, heli, mast };

/** lay one object into the kits, in world space */
export function addObj(m: M, o: Obj) {
  const f = MODELS[o.k]; if (!f) return false;
  const sub: M = { s: new Kit(), g: new Kit(), t: new Kit(), atlas: m.atlas, night: m.night };
  f(sub, o);
  const mat = new THREE.Matrix4().makeRotationY(o.r).setPosition(o.p[0], o.p[1], o.p[2]);
  for (const k of ['s', 'g', 't'] as const) { if (sub[k].empty) continue; const g = sub[k].build(); g.applyMatrix4(mat); m[k].parts.push(g); }
  return true;
}

// ---------------------------------------------------------------- ground textures
function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, seed: number, cols: string[]) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(hash(i, seed) * w, hash(i, seed + 1) * h, 1 + hash(i, seed + 2) * 2.5, 1 + hash(i, seed + 3) * 2.5); } }
export const GROUND: Record<string, () => THREE.Texture> = {
  road: () => tex(256, 512, (g) => { g.fillStyle = '#4a4a4c'; g.fillRect(0, 0, 256, 512); speckle(g, 256, 512, 9000, 1, ['rgba(255,255,255,.06)', 'rgba(0,0,0,.12)', 'rgba(120,110,90,.15)']); for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(20,20,20,.18)'; g.beginPath(); g.ellipse(hash(i, 4) * 256, hash(i, 5) * 512, 20 + hash(i, 6) * 40, 10 + hash(i, 7) * 30, 0, 0, 7); g.fill(); } g.fillStyle = '#e8e2c8'; for (let y = 0; y < 512; y += 128) g.fillRect(124, y + 20, 8, 70); g.fillStyle = 'rgba(232,226,200,.8)'; g.fillRect(6, 0, 5, 512); g.fillRect(245, 0, 5, 512); }),
  pave: () => tex(256, 256, (g) => { g.fillStyle = '#b8ab95'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const s = 150 + Math.floor(hash(x + y * 8, 2) * 40); g.fillStyle = `rgb(${s + 20},${s + 8},${s - 12})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } speckle(g, 256, 256, 2000, 9, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.08)']); }),
  stone: () => tex(512, 512, (g) => { g.fillStyle = '#9b8f7c'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) { const s = 140 + Math.floor(hash(x + y * 10, 5) * 45), ox = (y % 2) * 26; g.fillStyle = `rgb(${s + 16},${s + 6},${s - 14})`; g.fillRect(x * 52 + ox - 26 + 2, y * 32 + 2, 48, 28); } speckle(g, 512, 512, 5000, 3, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.06)']); }),
  yard: () => tex(256, 256, (g) => { g.fillStyle = '#a49d92'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 6000, 7, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.07)', 'rgba(110,90,60,.1)']); g.strokeStyle = 'rgba(60,55,50,.35)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }),
  water: () => tex(512, 512, (g) => { g.fillStyle = '#1e4d5c'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { const x = hash(i, 3) * 512, y = hash(i, 4) * 512, l = 8 + hash(i, 5) * 30; g.strokeStyle = hash(i, 6) < 0.5 ? 'rgba(120,190,200,.25)' : 'rgba(10,30,40,.3)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke(); } }),
  marble: () => tex(512, 512, (g) => { g.fillStyle = '#ddd6c9'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e8e2d6' : '#cfc6b6'; g.fillRect(x * 128 + 1, y * 128 + 1, 126, 126); } for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(120,110,95,.18)'; g.lineWidth = 1; g.beginPath(); const x = hash(i, 1) * 512, y = hash(i, 2) * 512; g.moveTo(x, y); g.bezierCurveTo(x + 30, y + 20, x + 50, y - 10, x + 90, y + 15); g.stroke(); } }),
  carpet: () => tex(256, 256, (g) => { g.fillStyle = '#4a5866'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 8000, 13, ['rgba(0,0,0,.1)', 'rgba(255,255,255,.06)']); g.strokeStyle = 'rgba(0,0,0,.15)'; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }),
  roofdeck: () => tex(256, 256, (g) => { g.fillStyle = '#6f7378'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const s2 = 100 + Math.floor(hash(x + y * 4, 3) * 20); g.fillStyle = `rgb(${s2},${s2 + 4},${s2 + 9})`; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); } speckle(g, 256, 256, 3000, 17, ['rgba(0,0,0,.1)']); }),
  helipad: () => tex(512, 512, (g) => { g.fillStyle = '#6f7378'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#2b2f33'; g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ffd43b'; g.lineWidth = 16; g.beginPath(); g.arc(256, 256, 210, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#f4f4f4'; g.fillRect(170, 130, 44, 252); g.fillRect(298, 130, 44, 252); g.fillRect(170, 234, 172, 44); }, false),
  dirt: () => tex(256, 256, (g) => { g.fillStyle = '#a08b6c'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 8000, 11, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.06)', 'rgba(90,70,40,.12)']); }),
};
export const GROUND_SCALE: Record<string, number> = { road: 8, pave: 4, stone: 8, yard: 8, dirt: 12, water: 24, marble: 8, carpet: 4, roofdeck: 6, helipad: 1000 };

// ---------------------------------------------------------------- the sky
export const SKIES: Record<Sky, { top: string; mid: string; low: string; fog: string; sun: string; sunI: number; hemi: [string, string, number]; sunDir: V3; near: number; far: number }> = {
  day: { top: '#3d7fc4', mid: '#8fbde6', low: '#e4eef2', fog: '#dce6ea', sun: '#fff1d6', sunI: 2.1, hemi: ['#d6e9ff', '#8a7a62', 1.15], sunDir: [-0.55, 0.78, 0.32], near: 70, far: 260 },
  dusk: { top: '#2b2f6b', mid: '#c0567a', low: '#ffb067', fog: '#e89a6c', sun: '#ffb070', sunI: 1.9, hemi: ['#ffc9a8', '#5c4a5a', 0.95], sunDir: [-0.8, 0.28, -0.2], near: 60, far: 230 },
  night: { top: '#050914', mid: '#0f1d3a', low: '#2a3558', fog: '#141c33', sun: '#9fb6ff', sunI: 0.75, hemi: ['#5b72b8', '#1d1a24', 0.9], sunDir: [0.4, 0.75, 0.3], near: 40, far: 170 },
};
export function skyTexture(s: Sky) {
  const k = SKIES[s];
  return tex(8, 512, (g) => { const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, k.top); gr.addColorStop(0.42, k.mid); gr.addColorStop(0.5, k.low); gr.addColorStop(1, k.low); g.fillStyle = gr; g.fillRect(0, 0, 8, 512); }, false);
}

// ---------------------------------------------------------------- breakable things and crates of guns
export function propModel(k: string, item: string | undefined, atlas: Atlas): THREE.Object3D {
  const kit = new Kit(), glow = new Kit(), grp = new THREE.Group();
  if (k === 'gas') { kit.cyl(0.16, 0.16, 0.5, '#c62828', [0, 0.32, 0], 12); kit.lathe([[0.16, 0], [0.12, 0.06], [0.05, 0.1], [0, 0.1]], '#c62828', [0, 0.57, 0], 12); kit.cyl(0.1, 0.1, 0.07, '#b71c1c', [0, 0.04, 0], 10); kit.cyl(0.03, 0.03, 0.08, '#cfd8dc', [0, 0.69, 0], 6); kit.box(0.2, 0.06, 0.02, '#ffffff', [0, 0.36, 0.16]); kit.ring(0.13, 0.015, '#8e0000', [0, 0.62, 0], 12); }
  else if (k === 'drum') { kit.cyl(0.3, 0.3, 0.9, '#c0392b', [0, 0.45, 0], 14); for (const y of [0.05, 0.3, 0.6, 0.85]) kit.cyl(0.31, 0.31, 0.04, '#922b21', [0, y, 0], 14); kit.box(0.3, 0.26, 0.02, '#f1c40f', [0, 0.5, 0.3]); kit.box(0.08, 0.08, 0.03, '#1b1b1b', [0, 0.5, 0.312], [0, 0, Math.PI / 4]); }
  else if (k === 'pot') { kit.box(0.5, 0.25, 0.5, '#7a5a3a', [0, 0.125, 0]); for (const [x, y, z, s] of [[-0.1, 0.25, 0, 1], [0.12, 0.25, 0.05, 0.9], [0, 0.5, 0, 0.85]] as const) kit.lathe([[0.04, 0], [0.13, 0.03], [0.16, 0.1], [0.14, 0.18], [0.07, 0.24], [0.08, 0.27]], '#b5532c', [x, y, z], 12, undefined, [s, s, s]); }
  else if (k === 'pickup') {
    kit.box(0.56, 0.4, 0.56, '#a47148', [0, 0.2, 0]); for (const y of [0.04, 0.36]) kit.box(0.6, 0.06, 0.6, '#7a5232', [0, y, 0]);
    const uv = atlas.icon(item ?? 'auto'), m: M = { s: kit, g: glow, t: new Kit(), atlas, night: false };
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) quad(m, uv, 0.42, 0.42, [Math.sin(r) * 0.285, 0.2, Math.cos(r) * 0.285], r);
    quad(m, uv, 0.42, 0.42, [0, 0.405, 0], 0, -Math.PI / 2);
    const t = new THREE.Mesh(m.t.build(), new THREE.MeshBasicMaterial({ map: atlas.tex })); grp.add(t);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 28), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; ring.name = 'ring'; grp.add(ring);
  }
  if (!kit.empty) { const mesh = new THREE.Mesh(kit.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); mesh.castShadow = true; grp.add(mesh); }
  if (!glow.empty) grp.add(new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return grp;
}

// ---------------------------------------------------------------- people
export interface Look { skin: string; hair: string; shirt: string; pants: string; shoe: string; jacket?: string; vest?: string; cap?: string; band?: string; shades?: boolean; tache?: boolean; beard?: boolean; sari?: string; bun?: boolean; chain?: boolean; gun: 'pistol' | 'long' | 'rifle' | 'none' | 'lmg'; bag?: string; kurta?: boolean; scale: number }
const SKIN = ['#c68642', '#8d5524', '#e0ac69', '#a0662f', '#b5793f', '#7a4a26'], HAIR = ['#1b1209', '#2b1d14', '#3a2a1c', '#111111'];
export function lookFor(k: Kind, v: number, name?: string, stage = 0): Look {
  const skin = pick(SKIN, v, 1), hair = pick(HAIR, v, 2);
  if (k === 'boss') {
    if (name === 'Moti Seth') return { skin: '#b5793f', hair: '#1b1209', shirt: '#f5f5f5', pants: '#f0f0f0', shoe: '#5d4037', jacket: '#ecebe4', shades: true, tache: true, chain: true, gun: 'lmg', scale: 1.14 };
    if (name === 'Captain Lobo') return { skin: '#a0662f', hair: '#3a2a1c', shirt: '#1d3557', pants: '#22223b', shoe: '#111', jacket: '#14213d', cap: '#f5f5f5', beard: true, gun: 'lmg', scale: 1.14 };
    return { skin: '#c68642', hair: '#111', shirt: '#7a0000', pants: '#111', shoe: '#111', jacket: '#151515', shades: true, beard: true, chain: true, gun: 'lmg', scale: 1.14 };
  }
  if (k === 'civ') {
    if (stage === 1 && hash(v, 3) < 0.7) return { skin, hair, shirt: pick(['#e67e22', '#2e86c1', '#16a085'], v, 21), pants: pick(['#e67e22', '#2e86c1', '#16a085'], v, 21), shoe: '#3e2723', cap: pick(['#f1c40f', '#ecf0f1', '#e67e22'], v, 22), tache: hash(v, 23) < 0.5, gun: 'none', scale: 0.98 };
    if (stage === 2 && hash(v, 3) < 0.75) return hash(v, 24) < 0.45
      ? { skin, hair, shirt: pick(['#f8f9fa', '#d6eaf8', '#fdebd0'], v, 25), pants: pick(['#1c2833', '#212f3d', '#4a235a'], v, 26), shoe: '#111', bun: true, sari: pick(['#1c2833', '#7b241c', '#154360'], v, 27), gun: 'none', scale: 0.94 }
      : { skin, hair, shirt: pick(['#f8f9fa', '#d6eaf8', '#fcf3cf'], v, 28), pants: pick(['#1c2833', '#212f3d', '#2c3e50'], v, 29), shoe: '#111', jacket: hash(v, 30) < 0.5 ? pick(['#1c2833', '#2c3e50', '#4d5656'], v, 31) : undefined, tache: hash(v, 32) < 0.4, gun: 'none', scale: 0.97 };
    if (hash(v, 3) < 0.4) return { skin, hair, shirt: pick(['#e91e63', '#ff9800', '#9c27b0', '#00bcd4', '#ffeb3b', '#4caf50'], v, 4), pants: '#000', shoe: '#5d4037', sari: pick(['#e91e63', '#ff9800', '#9c27b0', '#00bcd4', '#f44336', '#3f51b5', '#ffc107'], v, 5), bun: true, gun: 'none', scale: 0.94 };
    if (hash(v, 3) < 0.65) return { skin, hair, shirt: '#f4f1e8', pants: '#f4f1e8', shoe: '#6d4c41', kurta: true, tache: hash(v, 6) < 0.5, gun: 'none', scale: 0.97 };
    return { skin, hair, shirt: pick(['#90caf9', '#fff59d', '#ffffff', '#a5d6a7', '#ffcc80', '#ce93d8'], v, 7), pants: pick(['#37474f', '#5d4037', '#283593', '#424242'], v, 8), shoe: '#3e2723', tache: hash(v, 9) < 0.4, gun: 'none', scale: 0.97 };
  }
  const shirt = pick(['#8b1e1e', '#1e1e1e', '#4a2c6b', '#5b3a29', '#2f4f2f', '#7a5c00', '#a0522d', '#2c3e50', '#6b1f3a'], v, 10);
  const base: Look = { skin, hair, shirt, pants: pick(['#1f2a44', '#2b2b2b', '#3e3e3e', '#26323a', '#4b3b2b'], v, 11), shoe: '#141414', shades: hash(v, 12) < 0.35, tache: hash(v, 13) < 0.6, gun: 'pistol', scale: 1 };
  if (k === 'heavy') return { ...base, jacket: pick(['#1a1a1a', '#3b2416', '#2b2b2b'], v, 14), beard: true, gun: 'long', scale: 1.12 };
  if (k === 'sniper') return { ...base, shirt: '#55613b', pants: '#3b4228', cap: '#3b4228', gun: 'rifle' };
  if (k === 'bomber') return { ...base, vest: '#6d5a3a', band: '#d62828', bag: '#7a6a4a', gun: 'none' };
  if (hash(v, 15) < 0.3) base.jacket = pick(['#222', '#3b2416', '#14213d', '#4a4a4a'], v, 16);
  if (hash(v, 17) < 0.25) base.band = pick(['#d62828', '#1d3557', '#111'], v, 18);
  else if (hash(v, 17) < 0.45) base.cap = pick(['#111', '#8b1e1e', '#2c3e50'], v, 19);
  if (hash(v, 20) < 0.25) base.chain = true;
  return base;
}

export interface Rig { root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; arm: THREE.Group[]; fore: THREE.Group[]; leg: THREE.Group[]; shin: THREE.Group[]; gun: THREE.Object3D | null; muzzle: THREE.Object3D | null; mat: THREE.MeshLambertMaterial; look: Look }
export const HIP = 0.92, TORSO = 0.04, NECK = 0.52, SHOULDER: V3 = [0.205, 0.45, 0], UPPER = 0.29, LOWER = 0.29;
const geoCache = new Map<string, THREE.BufferGeometry>();
function part(key: string, build: (k: Kit) => void) { let g = geoCache.get(key); if (!g) { const k = new Kit(); build(k); g = k.build(); geoCache.set(key, g); } return g; }

/** a jointed figure: hips → torso → head and arms (with forearms), hips → legs (with shins) */
export function person(look: Look): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const L = look, key = JSON.stringify(L);
  const mk = (name: string, build: (k: Kit) => void) => { const m = new THREE.Mesh(part(key + name, build), mat); m.castShadow = true; return m; };
  const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = HIP; root.add(hips); root.scale.setScalar(L.scale);
  const top = L.sari ? L.shirt : L.kurta ? L.shirt : L.shirt;
  hips.add(mk('pelvis', (k) => {
    k.box(0.34, 0.2, 0.22, L.kurta ? L.shirt : L.pants, [0, 0, 0]);
    if (L.sari) k.cone(0.36, 0.95, L.sari, [0, -0.38, 0], 12);
    if (L.kurta) k.cyl(0.21, 0.27, 0.42, L.shirt, [0, -0.12, 0], 10);
    k.box(0.35, 0.05, 0.23, L.sari ? L.sari : '#3e2723', [0, 0.09, 0]);
  }));
  const torso = new THREE.Group(); torso.position.y = TORSO; hips.add(torso);
  torso.add(mk('torso', (k) => {
    k.add(new THREE.CylinderGeometry(0.205, 0.175, 0.5, 10), top, [0, 0.26, 0], [0, 0, 0], [1, 1, 0.64]);
    k.ball(0.09, top, [0.2, 0.44, 0], [1, 0.9, 0.9], 7); k.ball(0.09, top, [-0.2, 0.44, 0], [1, 0.9, 0.9], 7);
    k.cyl(0.05, 0.055, 0.1, L.skin, [0, 0.54, 0], 7);
    if (L.sari) { k.add(new THREE.BoxGeometry(0.1, 0.62, 0.04), L.sari, [0.02, 0.25, 0.13], [0, 0, 0.55]); k.add(new THREE.BoxGeometry(0.1, 0.62, 0.04), L.sari, [0.02, 0.25, -0.13], [0, 0, 0.55]); }
    if (L.jacket) { k.add(new THREE.CylinderGeometry(0.218, 0.19, 0.48, 10, 1, true), L.jacket, [0, 0.25, -0.005], [0, 0, 0], [1, 1, 0.66]); k.box(0.07, 0.45, 0.02, top, [0, 0.27, 0.13]); k.box(0.1, 0.12, 0.03, L.jacket, [-0.07, 0.42, 0.12], [0, 0, 0.4]); k.box(0.1, 0.12, 0.03, L.jacket, [0.07, 0.42, 0.12], [0, 0, -0.4]); }
    if (L.vest) { k.add(new THREE.CylinderGeometry(0.215, 0.19, 0.38, 10, 1, true), L.vest, [0, 0.25, 0], [0, 0, 0], [1, 1, 0.67]); for (let i = 0; i < 3; i++) k.cyl(0.035, 0.035, 0.14, '#3a3a3a', [-0.08 + i * 0.08, 0.2, 0.135], 6); }
    if (L.bag) k.box(0.24, 0.26, 0.12, L.bag, [0.17, 0.0, -0.1], [0, 0, 0.1]);
    if (L.chain) k.add(new THREE.TorusGeometry(0.075, 0.012, 4, 14), '#e3b341', [0, 0.46, 0.08], [1.25, 0, 0]);
    if (!L.sari && !L.kurta && !L.jacket) { k.box(0.02, 0.36, 0.015, shade(top, 0.75), [0, 0.28, 0.133]); k.box(0.14, 0.05, 0.03, shade(top, 0.8), [-0.05, 0.48, 0.115], [0, 0, 0.5]); k.box(0.14, 0.05, 0.03, shade(top, 0.8), [0.05, 0.48, 0.115], [0, 0, -0.5]); }
  }));
  const head = new THREE.Group(); head.position.y = NECK; torso.add(head);
  head.add(mk('head', (k) => {
    k.ball(0.115, L.skin, [0, 0.14, 0.005], [0.93, 1.1, 1.0], 10);
    k.ball(0.03, L.skin, [0, 0.12, 0.115], [0.8, 1, 0.8], 5);
    k.ball(0.022, L.skin, [0.11, 0.14, 0], [0.6, 1, 1], 5); k.ball(0.022, L.skin, [-0.11, 0.14, 0], [0.6, 1, 1], 5);
    if (L.shades) k.box(0.19, 0.045, 0.03, '#0a0a0a', [0, 0.16, 0.108]);
    else { k.box(0.03, 0.02, 0.01, '#1a1a1a', [0.04, 0.165, 0.11]); k.box(0.03, 0.02, 0.01, '#1a1a1a', [-0.04, 0.165, 0.11]); k.box(0.05, 0.012, 0.01, shade(L.hair, 1.2), [0.04, 0.19, 0.108]); k.box(0.05, 0.012, 0.01, shade(L.hair, 1.2), [-0.04, 0.19, 0.108]); }
    if (L.tache) k.box(0.085, 0.022, 0.02, L.hair, [0, 0.085, 0.112]);
    if (L.beard) k.ball(0.1, L.hair, [0, 0.07, 0.04], [0.95, 0.65, 0.85], 8);
    k.box(0.05, 0.012, 0.01, '#6a2c2c', [0, 0.06, 0.112]);
    if (L.cap) { k.ball(0.122, L.cap, [0, 0.19, -0.005], [1, 0.62, 1.04], 10); k.box(0.17, 0.02, 0.1, L.cap, [0, 0.2, 0.12]); }
    else { k.add(new THREE.SphereGeometry(0.124, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), L.hair, [0, 0.16, -0.012]); if (L.bun) k.ball(0.065, L.hair, [0, 0.17, -0.12], undefined, 7); }
    if (L.band) k.add(new THREE.TorusGeometry(0.117, 0.018, 4, 16), L.band, [0, 0.215, 0], [Math.PI / 2 + 0.1, 0, 0]);
  }));
  const arm: THREE.Group[] = [], fore: THREE.Group[] = [], leg: THREE.Group[] = [], shin: THREE.Group[] = [];
  const sleeve = L.jacket ?? (L.kurta || L.sari ? L.shirt : L.shirt);
  for (const s of [1, -1]) {
    const a = new THREE.Group(); a.position.set(s * SHOULDER[0], SHOULDER[1], SHOULDER[2]); torso.add(a); arm.push(a);
    a.add(mk('upper' + s, (k) => { k.cyl(0.058, 0.05, UPPER, sleeve, [0, -UPPER / 2, 0], 7); k.ball(0.05, L.sari ? L.skin : sleeve, [0, -UPPER, 0], undefined, 6); }));
    const f = new THREE.Group(); f.position.y = -UPPER; a.add(f); fore.push(f);
    f.add(mk('lower' + s, (k) => { const short = !L.jacket && !L.kurta && hashStr(key) % 3 === 0; k.cyl(0.048, 0.04, LOWER - 0.06, short ? L.skin : sleeve, [0, -(LOWER - 0.06) / 2, 0], 7); k.ball(0.048, L.skin, [0, -LOWER + 0.02, 0.005], [0.85, 1.15, 0.7], 6); }));
    const l = new THREE.Group(); l.position.set(s * 0.095, -0.05, 0); hips.add(l); leg.push(l);
    l.add(mk('thigh' + s, (k) => { if (!L.sari) k.cyl(0.08, 0.066, 0.43, L.kurta ? L.pants : L.pants, [0, -0.215, 0], 7); }));
    const sh = new THREE.Group(); sh.position.y = -0.43; l.add(sh); shin.push(sh);
    sh.add(mk('shin' + s, (k) => { if (!L.sari) k.cyl(0.062, 0.05, 0.41, L.pants, [0, -0.205, 0], 7); else k.cyl(0.04, 0.04, 0.3, L.skin, [0, -0.28, 0], 6); k.box(0.11, 0.075, 0.25, L.shoe, [0, -0.44, 0.05]); }));
  }
  // the gun, held in the first (right-hand, +x) hand, pointing down the forearm
  let gun: THREE.Object3D | null = null, muzzle: THREE.Object3D | null = null;
  if (L.gun !== 'none') {
    const g = mk('gun', (k) => {
      if (L.gun === 'pistol') { k.box(0.036, 0.2, 0.05, '#1c1c1c', [0, -0.36, 0.035]); k.box(0.032, 0.06, 0.11, '#2a2a2a', [0, -0.3, -0.02], [0.3, 0, 0]); }
      else if (L.gun === 'long') { k.box(0.05, 0.62, 0.06, '#1c1c1c', [0, -0.48, 0.04]); k.cyl(0.018, 0.018, 0.35, '#111', [0, -0.75, 0.075], 6); k.box(0.05, 0.3, 0.09, '#5d3a20', [0, -0.12, 0.0]); k.box(0.045, 0.12, 0.06, '#5d3a20', [0, -0.55, 0.0]); }
      else if (L.gun === 'rifle') { k.box(0.045, 0.8, 0.06, '#3b2a1a', [0, -0.5, 0.03]); k.cyl(0.015, 0.015, 0.4, '#111', [0, -0.98, 0.05], 6); k.cyl(0.025, 0.025, 0.24, '#111', [0, -0.5, 0.1], 8); }
      else { k.box(0.07, 0.7, 0.09, '#232323', [0, -0.52, 0.04]); k.cyl(0.022, 0.022, 0.36, '#111', [0, -0.95, 0.06], 6); k.box(0.05, 0.12, 0.2, '#111', [0, -0.5, -0.08]); k.box(0.06, 0.28, 0.1, '#232323', [0, -0.1, 0.0]); }
    });
    g.position.set(0, 0, 0); fore[0].add(g); gun = g;
    const mz = new THREE.Object3D(); mz.position.set(0, L.gun === 'pistol' ? -0.48 : L.gun === 'rifle' ? -1.2 : -1.12, L.gun === 'pistol' ? 0.04 : 0.06); fore[0].add(mz); muzzle = mz;
  }
  return { root, hips, torso, head, arm, fore, leg, shin, gun, muzzle, mat, look: L };
}
function hashStr(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _inv = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
/** two-bone IK: point arm i (shoulder at its group position) so the hand lands on target (torso space) */
export function reach(r: Rig, i: number, target: V3, pole: V3) {
  const a = r.arm[i], f = r.fore[i];
  _d.set(target[0] - a.position.x, target[1] - a.position.y, target[2] - a.position.z);
  const dist = Math.min(UPPER + LOWER - 0.002, Math.max(0.08, _d.length()));
  _d.normalize();
  const alpha = Math.acos(Math.min(1, Math.max(-1, (UPPER * UPPER + dist * dist - LOWER * LOWER) / (2 * UPPER * dist))));
  const bend = Math.PI - Math.acos(Math.min(1, Math.max(-1, (UPPER * UPPER + LOWER * LOWER - dist * dist) / (2 * UPPER * LOWER))));
  _p.set(pole[0], pole[1], pole[2]);
  _n.crossVectors(_d, _p); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0); _n.normalize();
  _u.copy(_d).applyAxisAngle(_n, alpha);
  a.quaternion.setFromUnitVectors(DOWN, _u);
  // the elbow bends about the same axis, seen from inside the upper arm
  _inv.copy(a.quaternion).invert(); const ax = _n.clone().applyQuaternion(_inv);
  f.quaternion.setFromAxisAngle(ax, -bend);
  void _q;
}
