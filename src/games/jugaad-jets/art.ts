/** Jugaad Jets — the drawing kit. Robots, launchers, tapes, gadgets and creatures, all drawn from
 *  scratch as vector parts in the manner of old matchbox labels: flat inks, one hard shadow, thick
 *  outlines and a cream edge like a cut-out sticker. Parts are written as short SVG paths in world
 *  units (a robot is about 60 tall, feet at y = 26, facing right) and cached as sprites. */
import { LAUNCHERS, PAINTS, type CreatureK, type GadgetK, type Item, type LauncherK, type TapeK } from './data';

export type C = CanvasRenderingContext2D;
export const INK = '#1d1128', CREAM = '#fff3d6', STEEL = '#c3ced8', IRON = '#6f7787', BRASS = '#e2a72e', WOOD = '#a8643a', RUBBER = '#3b3148', GLASS = '#bfe6e2';
export const FONT = '"Baloo 2", "Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif', SHOUT = 'Modak, "Baloo 2", "Noto Sans Devanagari", Impact, sans-serif';

/** lighter (k > 0) or darker (k < 0) */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255) | 0x1000000).toString(16).slice(1);
}
export const mix = (a: string, b: string, t: number): string => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), f = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return '#' + ((f(16) << 16) | (f(8) << 8) | f(0) | 0x1000000).toString(16).slice(1);
};

// ------------------------------------------------------------------ parts
/** w: outline width (0: none) · s: which way the light side is pushed · k: how dark the shadow is · line: only stroke it, this wide */
export interface PartO { w?: number; s?: [number, number]; k?: number; line?: number; ink?: string; a?: number }
export type Part = [d: string, fill: string, o?: PartO];
const paths = new Map<string, Path2D>();
export const path = (d: string) => { let p = paths.get(d); if (!p) { p = new Path2D(d); if (paths.size < 1500) paths.set(d, p); } return p; };

export function part(c: C, d: string, fill: string, o: PartO = {}) {
  const p = path(d), w = o.w ?? 2.6, ink = o.ink ?? INK;
  if (o.a !== undefined) c.globalAlpha = o.a;
  c.lineJoin = c.lineCap = 'round';
  if (o.line) {
    if (w) { c.lineWidth = o.line + w * 2; c.strokeStyle = ink; c.stroke(p); }
    c.lineWidth = o.line; c.strokeStyle = fill; c.stroke(p);
  } else {
    const k = o.k ?? 0.26, [dx, dy] = o.s ?? [2.2, -2.8];
    if (k > 0 && fill[0] === '#') { c.save(); c.clip(p); c.fillStyle = shade(fill, -k); c.fill(p); c.translate(dx, dy); c.fillStyle = fill; c.fill(p); c.restore(); }
    else { c.fillStyle = fill; c.fill(p); }
    if (w) { c.lineWidth = w; c.strokeStyle = ink; c.stroke(p); }
  }
  c.globalAlpha = 1;
}
export const parts = (c: C, list: Part[]) => { for (const [d, f, o] of list) part(c, d, f, o); };
/** a plain ink line */
export const line = (c: C, d: string, w = 2, col = INK) => { c.lineJoin = c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(path(d)); };
export const disc = (c: C, x: number, y: number, r: number, fill: string, w = 0, ink = INK) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); if (w) { c.lineWidth = w; c.strokeStyle = ink; c.stroke(); } };
const box = (x: number, y: number, w: number, h: number, r = 3) => `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z`;

// ------------------------------------------------------------------ sprites
type Maker = (w: number, h: number) => HTMLCanvasElement;
let maker: Maker = (w, h) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e; };
export const setCanvasMaker = (m: Maker) => { maker = m; };
export const newCanvas = (w: number, h: number) => maker(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));

export interface Sprite { img: HTMLCanvasElement; x: number; y: number; w: number; h: number }
/** a tinted silhouette grown by r, for outlines and sticker edges */
export function grow(img: HTMLCanvasElement, r: number, col: string, n = 16): HTMLCanvasElement {
  const t = newCanvas(img.width, img.height), a = t.getContext('2d')!, o = newCanvas(img.width, img.height), b = o.getContext('2d')!;
  a.drawImage(img, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = col; a.fillRect(0, 0, t.width, t.height);
  for (let i = 0; i < n; i++) b.drawImage(t, Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r);
  b.drawImage(t, 0, 0);
  return o;
}
export class Sheet {
  private all = new Map<string, Sprite>();
  constructor(public scale: number) {}
  /** a drawing inside the box x0…x1, y0…y1 (world units), made once */
  get(key: string, b: [number, number, number, number], draw: (c: C) => void): Sprite {
    let s = this.all.get(key);
    if (!s) {
      const k = this.scale, img = newCanvas((b[2] - b[0]) * k, (b[3] - b[1]) * k), c = img.getContext('2d')!;
      c.scale(k, k); c.translate(-b[0], -b[1]); draw(c);
      s = { img, x: b[0], y: b[1], w: img.width / k, h: img.height / k };
      this.all.set(key, s);
    }
    return s;
  }
  /** the same drawing as a flat edge of colour, r units wider all round */
  edge(key: string, b: [number, number, number, number], draw: (c: C) => void, r: number, col: string): Sprite {
    const id = `${key}|${r}|${col}`;
    let s = this.all.get(id);
    if (!s) { const o = this.get(key, b, draw); s = { ...o, img: grow(o.img, r * this.scale, col) }; this.all.set(id, s); }
    return s;
  }
  clear() { this.all.clear(); }
}
export const put = (c: C, s: Sprite) => c.drawImage(s.img, s.x, s.y, s.w, s.h);

// ------------------------------------------------------------------ robots
export interface Eyes { x: number; y: number; dx: number; r: number }
interface Body {
  /** everything that stands still */
  draw(c: C, a: string, b: string): void;
  /** what turns, bobs, flickers or sways; t seconds, go 0…1 how hard the jets push */
  live?(c: C, a: string, b: string, t: number, go: number): void;
  /** drawn behind the still part */
  back?(c: C, a: string, b: string, t: number, go: number): void;
  eyes: Eyes; mouth: string;
}
const BODIES: Body[] = [
  { // Seeti, the pressure cooker
    draw(c, a, b) {
      parts(c, [
        ['M-15 -18L-36 -23q-5 0 -5 4q0 4 5 4.500L-15 -10z', RUBBER], ['M19 -15h9q4 0 4 3.500q0 3.500 -4 3.500h-9z', RUBBER],
        ['M-21 -13h42v15q0 13 -12 13h-18q-12 0 -12 -13z', a], ['M-20 -14q2 -13 20 -13q18 0 20 13z', '#dfe7ee'],
        [box(-23, -17, 46, 6, 2.8), STEEL, { k: 0.2 }],
      ]);
      line(c, 'M-11 -20q4 -4 11 -4', 2, '#ffffff'); c.save(); c.clip(path('M-21 -13h42v15q0 13 -12 13h-18q-12 0 -12 -13z')); part(c, 'M-22 6.500h44v4h-44z', b, { w: 1.4, k: 0 }); c.restore();
      line(c, 'M-16 -6v9', 2.4, shade(a, 0.45));
    },
    live(c, _a, b, t, go) { const y = go > 0.1 ? -3 - Math.abs(Math.sin(t * 34)) * 3.500 : 0; c.save(); c.translate(Math.sin(t * 41) * go, y); parts(c, [['M-1.500 -26h3v-4h-3z', IRON, { w: 1.6 }], ['M-6 -29.500h12v-4q0 -4 -4 -4h-4q-4 0 -4 4z', b, { w: 2.2 }], ['M-2.500 -37.500h5v-3h-5z', RUBBER, { w: 1.8 }]]); c.restore(); },
    eyes: { x: 4.5, y: -17.5, dx: 11, r: 7 }, mouth: '',
  },
  { // Dabbu, the tiffin box
    draw(c, a, b) {
      parts(c, [
        ['M-12 -28q0 -11 12 -11q12 0 12 11', STEEL, { line: 3, w: 2.2 }],
        [box(-19, 2, 38, 13.500, 5), shade(a, -0.1)], [box(-19, -11, 38, 13, 4), a], ['M-15 -26q3 -5 15 -5q12 0 15 5z', shade(a, 0.28)], [box(-19, -26, 38, 14, 4.500), a],
        ['M-22 -21h4.500v31h-4.500z', STEEL, { w: 2.2 }], ['M17.500 -21h4.500v31h-4.500z', STEEL, { w: 2.2 }],
        [box(-13, -7.500, 12, 7, 1.500), b, { w: 1.6, k: 0.15 }],
      ]);
      line(c, 'M-10.500 -4h7', 1.4); line(c, 'M-13 -22.500h8', 2.2, shade(a, 0.5)); line(c, 'M-20 -14v.1M20 -14v.1M-20 -1v.1M20 -1v.1', 3);
      parts(c, [['M3 -12.500h12v3.800h-12z', CREAM, { w: 1.6, k: 0 }]]); line(c, 'M7 -12.500v3.800M11 -12.500v3.800', 1.2);
    },
    eyes: { x: 4, y: -20.5, dx: 10.4, r: 6.4 }, mouth: '',
  },
  { // Pankhuri, the table fan
    back(c, a) { parts(c, [['M-14 -24q-13 0 -13 9q0 9 13 9h12v-18z', a], ['M-25 -18.500h9M-26 -15h10M-25 -11.500h9', INK, { line: 1.4, w: 0 }]]); disc(c, 3, -14, 19.5, '#fdf6e3'); },
    draw(c, a, b) {
      parts(c, [['M-17 15q1 -8 10 -9.500h14q9 1.500 10 9.500z', a], [box(-8, 9.500, 7, 3.500, 1.500), b, { w: 1.3, k: 0 }]]);
      c.globalAlpha = 0.55; for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; line(c, `M${(3 + Math.cos(q) * 8).toFixed(1)} ${(-14 + Math.sin(q) * 8).toFixed(1)}L${(3 + Math.cos(q + 0.35) * 19).toFixed(1)} ${(-14 + Math.sin(q + 0.35) * 19).toFixed(1)}`, 1, '#6c7a89'); } c.globalAlpha = 1;
      c.beginPath(); c.arc(3, -14, 19.5, 0, Math.PI * 2); c.lineWidth = 7.4; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3; c.strokeStyle = a; c.stroke();
      c.beginPath(); c.arc(3, -14, 19.5, -2.4, -1.2); c.lineWidth = 1.6; c.strokeStyle = shade(a, 0.55); c.stroke();
      disc(c, 8, -15, 10, a, 2.2);
    },
    live(c, _a, b, t, go) { c.save(); c.translate(3, -14); c.rotate(t * (7 + go * 26)); for (let i = 0; i < 3; i++) { c.rotate((Math.PI * 2) / 3); part(c, 'M2 -3q9 -9 15 -3q2 9 -13 8z', b, { w: 1.8, k: 0.12 }); } c.restore(); },
    eyes: { x: 3, y: -17.5, dx: 10.8, r: 6.6 }, mouth: '',
  },
  { // Laltu, the hurricane lantern
    back(c) { parts(c, [['M-14 -27q14 -22 28 0', STEEL, { line: 2.2, w: 1.8 }], ['M-18 8q-10 -22 8 -37M18 8q10 -22 -8 -37', IRON, { line: 3, w: 2 }]]); part(c, 'M-11 2q-10 -9 -6 -19q2 -6 7 -7h20q5 1 7 7q4 10 -6 19z', '#ffd977', { k: 0.12 }); },
    draw(c, a, b) {
      parts(c, [['M-20 15q0 -10 7 -11.500h26q7 1.500 7 11.500z', a], [box(-13, 0, 26, 5, 2), BRASS], ['M-13 -23h26l-4 -7h-18z', a], [box(-6, -35, 12, 5.500, 1.500), STEEL], ['M-10 -35h20l-5 -5h-10z', b]]);
      line(c, 'M-12.500 -15q0 -3.500 2.500 -5', 3, '#ffffff'); line(c, 'M-13 9.500h9', 2.2, shade(a, 0.5)); disc(c, 14, 9.500, 2.6, BRASS, 1.6);
    },
    live(c, _a, _b, t, go) { const h = 12 + Math.sin(t * 13) * 1.6 + go * 5, s = Math.sin(t * 9) * 1.6; c.fillStyle = '#ff8c1a'; c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(-14 + s, -7, -7 + s, -h - 2); c.quadraticCurveTo(-1 + s, -7, -3, 0); c.fill(); c.fillStyle = '#fff6cf'; c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(-10, -5, -6.5 + s * 0.5, -h * 0.6); c.quadraticCurveTo(-3, -4, -4, 0); c.fill(); },
    eyes: { x: 2.5, y: -15, dx: 11, r: 6.6 }, mouth: '',
  },
  { // Rani, the transistor radio
    back(c, _a, b, t, go) { const s = Math.sin(t * 3) * 2 + go * -5; part(c, `M-16 -22Q-20 -36 ${-27 + s} -46`, STEEL, { line: 1.8, w: 1.7 }); disc(c, -27 + s, -46, 3.2, b, 1.8); },
    draw(c, a, b) {
      parts(c, [['M-15 -23v-6q0 -3 3 -3h24q3 0 3 3v6', RUBBER, { line: 3.4, w: 2 }], [box(21, -13, 5, 9, 2), BRASS, { w: 2 }], [box(-22, -24, 44, 39, 7), a], [box(-18, -20, 36, 19, 3), b, { w: 2, k: 0.14 }], [box(-17, 2.500, 34, 8, 2), CREAM, { w: 2, k: 0.1 }]]);
      c.fillStyle = INK; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(-14.5 + i * 3.4, -16.5 + j * 4, 1.05, 0, 7); c.fill(); }
      line(c, 'M-13 8v-3M-8 8v-2M-3 8v-3M2 8v-2M7 8v-3M12 8v-2', 1.2);
    },
    live(c, _a, _b, t) { const x = -2 + Math.sin(t * 1.3) * 11; line(c, `M${x.toFixed(1)} 3.500v6`, 2, '#d62828'); },
    eyes: { x: 3.5, y: -15, dx: 11, r: 6.8 }, mouth: '',
  },
  { // Matku, the clay water pot
    draw(c, a, b) {
      parts(c, [['M-10 -19q-14 4 -14 19q0 16 24 16q24 0 24 -16q0 -15 -14 -19z', a], ['M-11 -18v-6h22v6q-11 3 -22 0z', shade(a, -0.12)], ['M-9 -28q0 -8 9 -8q9 0 9 8z', STEEL], [box(-15, -29, 30, 6.500, 3), shade(a, 0.16)]]);
      disc(c, 0, -37, 3, b, 2);
      c.save(); c.clip(path('M-10 -19q-14 4 -14 19q0 16 24 16q24 0 24 -16q0 -15 -14 -19z')); line(c, 'M-25 5l4.500 -4 4.500 4 4.500 -4 4.500 4 4.500 -4 4.500 4 4.500 -4 4.500 4 4.500 -4 4.500 4 4.500 -4', 2.4, b); line(c, 'M-25 10.500q25 5 50 0', 1.8, b); c.restore();
      line(c, 'M-18.500 -4q1 -7 6 -10', 2.6, shade(a, 0.42));
    },
    eyes: { x: 3, y: -13.5, dx: 11, r: 6.8 }, mouth: '',
  },
  { // Ketli, the chai kettle
    back(c) { parts(c, [['M-15 -10q-8 -31 14 -31q21 0 14 29', WOOD, { line: 4.4, w: 2.2 }]]); c.setLineDash([2, 3.4]); line(c, 'M-15 -10q-8 -31 14 -31q21 0 14 29', 4.4, shade(WOOD, -0.3)); c.setLineDash([]); },
    draw(c, a, b) {
      parts(c, [['M14 5q11 0 14 -15l-3 -3l12 -4l1 5l-3 1q-2 25 -21 27z', a], ['M-22 14q-4 -20 8 -29h26q12 9 8 29z', a], [box(-24, 11, 46, 5, 2.400), b, { w: 2.2 }], ['M-15 -14q1 -9 14 -9q13 0 14 9z', b]]);
      disc(c, -1, -25, 3.4, RUBBER, 2); line(c, 'M-16 4q-1 -9 4 -14', 2.8, shade(a, 0.5));
    },
    live(c, _a, _b, t, go) { c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 2; i++) { const q = (t * (1.1 + go) + i * 0.5) % 1; c.globalAlpha = (1 - q) * 0.8; c.beginPath(); c.arc(38 + q * 7 + Math.sin(t * 5 + i) * 1.5, -17 - q * 13, 1.6 + q * 3.4, 0, 7); c.fill(); } c.globalAlpha = 1; },
    eyes: { x: -2, y: -12.5, dx: 11, r: 6.8 }, mouth: '',
  },
  { // Silai, the sewing machine
    back(c, a, b, t, go) { c.save(); c.translate(-20, -17); disc(c, 0, 0, 9, shade(a, -0.1), 2.6); disc(c, 0, 0, 5, b, 1.6); c.rotate(t * (2 + go * 20)); part(c, 'M3 -1.500h8v3h-8z', STEEL, { w: 1.6 }); c.restore(); },
    draw(c, a, b) {
      parts(c, [['M-10 -28v-9h9v9z', b, { w: 2 }], ['M-12 -37h13v-2.500h-13z', WOOD, { w: 1.8 }], ['M-6 -13h20v20h-20z', '#40304c', { w: 0, k: 0 }], ['M17.500 -3v11', STEEL, { line: 1.8, w: 1.6 }], ['M-18 7v-24q0 -12 12 -12h18q12 0 12 11v14q0 3 -3 3h-7q-3 0 -3 -3v-6h-13q-4 0 -4 4v13z', a], [box(-24, 6, 48, 10, 3), WOOD]]);
      line(c, 'M-13 2q3 -9 0 -17', 1.8, b); line(c, 'M-13.500 -7l-2 -3M-12 -10l3 -2', 1.6, b); line(c, 'M-20 11h12M-2 11h6', 1.6, shade(WOOD, -0.35)); disc(c, 4, 1.500, 4, BRASS, 1.6); line(c, 'M4 -1v5M1.500 1.500h5', 1.3);
    },
    eyes: { x: 4.5, y: -20, dx: 11, r: 6.6 }, mouth: '',
  },
];

export type Mood = 'calm' | 'cross' | 'ouch' | 'glad';
function eyes(c: C, e: Eyes, lx: number, ly: number, mood: Mood, blink: boolean, lid: string) {
  for (const i of [0, 1]) {
    const x = e.x + i * e.dx, r = e.r - (i ? 0.3 : 0);
    disc(c, x, e.y, r, '#ffffff', 2.4);
    if (mood === 'ouch') { line(c, `M${x - 2.6} ${e.y - 2.4}l5 2.400l-5 2.400`, 2); continue; }
    if (blink) { line(c, `M${x - r + 1.6} ${e.y}h${2 * r - 3.2}`, 2); continue; }
    disc(c, x + lx * r * 0.36, e.y + ly * r * 0.36, r * 0.47, INK); disc(c, x + lx * r * 0.36 - 0.9, e.y + ly * r * 0.36 - 1.1, r * 0.16, '#ffffff');
    if (mood === 'cross') { c.save(); c.beginPath(); c.arc(x, e.y, r - 0.9, 0, 7); c.clip(); c.fillStyle = lid; c.beginPath(); c.moveTo(x - r, e.y - r); c.lineTo(x + r, e.y - r); if (i) c.lineTo(x + r, e.y - r * 0.55); else c.lineTo(x + r, e.y - r * 0.12); c.lineTo(x - r, e.y - (i ? r * 0.12 : r * 0.55)); c.fill(); c.restore(); line(c, i ? `M${x - r + 0.6} ${e.y - r * 0.12}L${x + r - 0.8} ${e.y - r * 0.55}` : `M${x - r + 0.8} ${e.y - r * 0.55}L${x + r - 0.6} ${e.y - r * 0.12}`, 1.8); }
    if (mood === 'glad') { c.save(); c.beginPath(); c.arc(x, e.y, r - 0.9, 0, 7); c.clip(); c.fillStyle = lid; c.fillRect(x - r, e.y + r * 0.25, 2 * r, r); c.restore(); line(c, `M${x - r + 1} ${e.y + r * 0.55}q${r - 1} ${-r * 0.7} ${2 * r - 2} 0`, 1.6); }
  }
}

/** the boiler on the back with its two nozzles */
const PACK: Part[] = [['M-20 -9h-5', IRON, { line: 4, w: 2 }], ['M-35 4h12l4 9h-20z', RUBBER], ['M-36 -10q0 -8 7 -8h2q7 0 7 8v14q0 3 -3 3h-10q-3 0 -3 -3z', '#8c96a5'], ['M-36 -4h16v4h-16z', BRASS, { w: 1.6 }]];
const BOX: [number, number, number, number] = [-46, -54, 46, 24];

export interface Pose {
  look: number; paint: number;
  /** which way it faces and where it aims (radians, world) */
  face: 1 | -1; aim: number;
  vx: number; vy: number; ground: boolean; walk: number;
  /** 0…1 jets, seconds for the moving bits */
  go: number; t: number;
  mood: Mood; blink?: boolean;
  held: LauncherK | null; tape: TapeK | null; spin?: number;
  /** 0…1 through a swing of the bat, or −1 */
  bat?: number;
  /** 0…1 kickback, reloading */
  kick?: number; load?: number;
  /** squash (landing) and lean */
  squash?: number;
  /** a pot of tea in the hand, a wave: for the menus */
  hail?: boolean;
}
interface Joint { x: number; y: number; bend: number; foot: number }
function legs(p: Pose): [Joint, Joint] {
  const k = p.face, out: Joint[] = [];
  for (const i of [0, 1]) {
    const hip = i ? 7 : -7, ph = (p.walk / 21) * Math.PI + i * Math.PI;
    if (p.ground) {
      const run = Math.min(1, Math.abs(p.vx) / 90), dir = Math.sign(p.vx * k) || 1, sw = Math.cos(ph) * 11 * run * dir, up = Math.max(0, Math.sin(ph)) * 8 * run;
      out.push({ x: hip * (1 - run * 0.55) + sw, y: 19.5 - up, bend: dir * (3 + up * 0.5), foot: run * Math.sin(ph) * -0.5 * dir });
    } else {
      // dangling: trail behind the movement
      const vx = Math.max(-1, Math.min(1, (p.vx * k) / 330)), vy = Math.max(-1, Math.min(1, p.vy / 420));
      out.push({ x: hip - vx * 9 - (i ? 0 : 2), y: 17.5 - Math.max(0, vy) * 5 + Math.max(0, -vy) * 2.5 + Math.sin(p.t * 7 + i * 2) * 1.1 - (i ? 2 : 0), bend: 5, foot: 0.35 + vy * -0.25 - vx * 0.3 });
    }
  }
  return out as [Joint, Joint];
}
const limb = (c: C, x0: number, y0: number, x1: number, y1: number, bend: number, col: string, w: number, edge: string | null) => {
  const mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2;
  c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1);
  if (edge) { c.lineWidth = w + 8.6; c.strokeStyle = edge; c.stroke(); return; }
  c.lineWidth = w + 4.6; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke();
  c.setLineDash([1.5, 2.6]); c.lineCap = 'butt'; c.lineWidth = w; c.strokeStyle = shade(col, -0.3); c.stroke(); c.setLineDash([]);
};
const BOOT = 'M-7 -5h9q1 4 6 4.500q5 .5 5 7h-20z';
const boot = (c: C, j: Joint, col: string, edge: string | null) => { c.save(); c.translate(j.x, j.y); c.rotate(j.foot); if (edge) part(c, BOOT, edge, { line: 6.4, w: 0 }); else { part(c, BOOT, col, { w: 2.4 }); part(c, 'M-7.500 4h21v2.800h-21z', INK, { w: 0, k: 0 }); } c.restore(); };
const glove = (c: C, x: number, y: number, col: string, edge: string | null) => { if (edge) disc(c, x, y, 8.2, edge); else { disc(c, x, y, 5.1, col, 2.4); } };
export const BAT: Part[] = [['M-3 -2.300h15v4.600h-15z', '#3a86b8', { w: 2.2 }], ['M12 -3h6l4 -2.500h28q5 0 5 5.500q0 5.500 -5 5.500h-28l-4 -2.500h-6z', '#f0cd8f', { w: 2.6 }]];

/** a whole robot around its middle; edge: the colour of its sticker edge */
export function robot(c: C, sh: Sheet, p: Pose, edge = CREAM) {
  const B = BODIES[p.look % BODIES.length], paint = PAINTS[p.paint % PAINTS.length], { a, b } = paint, hand = mix(b, CREAM, 0.35), k = p.face;
  const aim = k > 0 ? p.aim : Math.PI - p.aim, lean = p.ground ? Math.max(-0.1, Math.min(0.12, (p.vx * k) / 2400)) : Math.max(-0.3, Math.min(0.34, (p.vx * k) / 1100)), sq = p.squash || 0, bob = p.ground && Math.abs(p.vx) > 40 ? -Math.abs(Math.sin((p.walk / 21) * Math.PI)) * 2.2 : p.ground ? Math.sin(p.t * 3.2) * 0.7 : 0;
  const key = `r${p.look % BODIES.length}/${p.paint % PAINTS.length}`, still = (q: C) => { parts(q, PACK); B.draw(q, a, b); }, J = legs(p), L = p.held ? LAUNCHERS[p.held] : null;
  const live = B.live || B.back;
  // where the hands are
  const kick = (p.kick || 0) * 6, sx = -1, sy = 2, ca = Math.cos(aim), sa = Math.sin(aim), g1x = sx + ca * (4 - kick), g1y = sy + sa * (4 - kick), fore = L ? Math.min(20, L.len * 0.48) : 10, load = p.load || 0;
  const g2x = sx + ca * (fore - kick - load * 9) - sa * (3 + load * 5), g2y = sy + sa * (fore - kick - load * 9) + ca * (3 + load * 5);
  c.save(); c.scale(k, 1);
  if (sq) { c.translate(0, 26); c.scale(1 + sq * 0.5, 1 - sq); c.translate(0, -26); }
  const swing = p.bat !== undefined && p.bat >= 0, ba = aim - 2.1 + 3.1 * (1 - Math.pow(1 - Math.max(0, p.bat ?? 0), 2.2));
  const body = (e: string | null) => {
    c.save(); c.translate(0, 14 + bob); c.rotate(lean); c.translate(0, -14);
    if (e) { put(c, sh.edge(key, BOX, live ? (q) => { still(q); } : still, 4.2, e)); if (B.back) put(c, sh.edge(key + 'b', BOX, (q) => B.back!(q, a, b, 0.4, 0), 4.2, e)); }
    else {
      B.back?.(c, a, b, p.t, p.go);
      if (B === BODIES[2]) B.live!(c, a, b, p.t, p.go);
      if (B === BODIES[3]) B.live!(c, a, b, p.t, p.go);
      put(c, sh.get(key, BOX, still));
      if (B.live && B !== BODIES[2] && B !== BODIES[3]) B.live(c, a, b, p.t, p.go);
      if (B.mouth) line(c, B.mouth, 2.1);
      eyes(c, B.eyes, Math.cos(aim), Math.sin(aim), p.mood, !!p.blink, mix(a, INK, 0.25));
    }
    c.restore();
  };
  const gun = (e: string | null) => {
    if (swing || !p.held) return;
    c.save(); c.translate(sx, sy + bob); c.rotate(aim - load * 0.5); c.translate(-kick, 0);
    const id = `l${p.held}/${p.tape || ''}`, dr = (q: C) => launcher(q, p.held!, p.tape);
    if (e) put(c, sh.edge(id, GUN, dr, 4, e)); else { put(c, sh.get(id, GUN, dr)); launcherLive(c, p.held, p.t, p.spin || 0); }
    c.restore();
  };
  const bat = (e: string | null) => { if (!swing) return; c.save(); c.translate(sx + Math.cos(ba) * 9, sy + bob + Math.sin(ba) * 9); c.rotate(ba); if (e) part(c, 'M-3 0h58', e, { line: 18, w: 0 }); else parts(c, BAT); c.restore(); };
  // the sticker edge goes under everything, then the robot from back to front
  for (const e of [edge, null]) {
    if (!swing) limb(c, 7, 1 + bob, g2x, g2y + bob, 0, '#9aa5b3', 3.8, e); // far arm
    if (!swing) glove(c, g2x, g2y + bob, hand, e);
    limb(c, 6, 11, J[1].x, J[1].y - 4, J[1].bend, '#8792a2', 4.4, e); boot(c, J[1], shade(b, -0.18), e);
    body(e);
    limb(c, -7, 11, J[0].x, J[0].y - 4, J[0].bend, '#aab5c2', 4.4, e); boot(c, J[0], b, e);
    gun(e); bat(e);
    const hx = swing ? sx + Math.cos(ba) * 9 : p.hail ? -23 + Math.sin(p.t * 9) * 4 : g1x, hy = swing ? sy + Math.sin(ba) * 9 : p.hail ? -31 : g1y + 3;
    limb(c, -9, 0 + bob, hx, hy + bob, -3, '#b9c4d0', 3.8, e); glove(c, hx, hy + bob, hand, e);
  }
  c.restore();
}

// ------------------------------------------------------------------ launchers (grip at 0,0 · muzzle at len,0)
const GUN: [number, number, number, number] = [-28, -30, 72, 24];
const stripes = (c: C, d: string, cols: string[], x0: number, step: number, slant = 4) => { c.save(); c.clip(path(d)); cols.forEach((q, i) => { c.fillStyle = q; c.beginPath(); c.moveTo(x0 + i * step, -20); c.lineTo(x0 + (i + 1) * step, -20); c.lineTo(x0 + (i + 1) * step - slant, 20); c.lineTo(x0 + i * step - slant, 20); c.fill(); }); c.restore(); };
const GUNS: Record<LauncherK, (c: C) => void> = {
  goti(c) {
    parts(c, [['M-6 -1h9l-2 13q-4 2 -8 0z', WOOD], [box(-7, -6, 25, 8.500, 3), '#2a9d8f'], [box(16, -4.600, 10, 5.600, 1.500), BRASS, { w: 2.2 }], ['M-2 -6q0 -9 8 -9q8 0 8 9z', '#d8f3ef', { k: 0 }]]);
    disc(c, 3, -8.500, 2.6, '#e63946', 1.2); disc(c, 9, -8.500, 2.6, '#f4d35e', 1.2); disc(c, 6, -12, 2.4, '#3a86ff', 1.2); line(c, 'M-3 -3.600h12', 1.7, '#9ff0e4');
  },
  nutbolt(c) {
    parts(c, [['M-5 1h9l-1 11h-9z', RUBBER], ['M-13 -5q0 -4 4 -4h22v11h-22q-4 0 -4 -4z', '#e07a1f'], ['M-4 -9l-4 -11h18l-4 11z', STEEL], [box(12, -6, 8, 7.500, 1.500), IRON], [box(19, -4.600, 15, 4.800, 1.500), STEEL, { w: 2.2 }]]);
    for (const [x, y] of [[-3, -20], [2, -22], [7, -20]]) part(c, `M${x - 3} ${y}l1.500 -2.600h3l1.500 2.600l-1.500 2.600h-3z`, BRASS, { w: 1.4 });
    line(c, 'M-9 -5.500h16', 1.8, '#ffc078'); disc(c, 6, -2, 2, INK);
  },
  soda(c) {
    parts(c, [['M-17 -6h12v11h-8l-7 6h-3z', WOOD], ['M-6 -8h17q6 0 8 3h9v7h-9q-2 3 -8 3h-17z', '#7fd1c7', { a: 0.95 }], [box(27, -6.800, 9, 9.600, 1.800), '#3a86b8', { w: 2.4 }], ['M-1 3h8l-1 9h-7z', RUBBER]]);
    line(c, 'M-1 -5h10', 2.2, '#f2fffd'); disc(c, 16, -1.500, 3, '#ffffff', 1.4); c.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, r] of [[2, -1, 1.2], [6, 0.6, 0.9], [9, -2.4, 1.3]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  },
  stapler(c) {
    parts(c, [['M-12 1h48q4 0 4 3v2h-52z', STEEL], ['M-14 -9q0 -4 5 -4h30q14 2 18 8q1 4 -3 4h-46q-4 0 -4 -4z', '#c8553d'], ['M-4 5h9l-1 8h-8z', RUBBER], ['M-10 -1h40v2.600h-40z', '#e9eef2', { w: 1.5, k: 0 }]]);
    line(c, 'M-7 -9h22', 2, '#ff9a80'); disc(c, -8, -4, 2.2, STEEL, 1.6); line(c, 'M36 1v3', 2.2);
  },
  pichkari(c) {
    parts(c, [['M-20 0h12', STEEL, { line: 2.6, w: 2 }], ['M-22 -6v12', WOOD, { line: 3.6, w: 2 }], ['M-1 3h8l-2 10h-7z', RUBBER], [box(-9, -5.200, 50, 10.400, 2.500), BRASS], ['M41 -3h8l8 1v4l-8 1h-8z', shade(BRASS, -0.15), { w: 2.2 }], [box(-4, -4.400, 5, 8.800, 1), '#d62976', { w: 1.5 }], [box(29, -4.400, 5, 8.800, 1), '#d62976', { w: 1.5 }], ['M4 -8h20v-5h-20z', RUBBER, { w: 2 }], ['M22 -14.500h5v8h-5z', '#8ecae6', { w: 1.8 }], ['M8 -8v3M19 -8v3', IRON, { line: 2, w: 1.2 }]]);
    line(c, 'M4 -2.200h22', 2, '#fff0b8');
  },
  rocket(c) {
    part(c, 'M-4 6h9l-1 8h-8z', RUBBER); const tube = box(-17, -9, 58, 17, 2.5);
    part(c, tube, '#f2b134'); stripes(c, tube, ['#d62828', '#f2b134', '#d62828', '#f2b134'], 14, 6); part(c, tube, 'rgba(0,0,0,0)', { k: 0 }); line(c, 'M-13 5h50', 2.4, 'rgba(60,20,20,.3)');
    parts(c, [[box(38, -10, 6, 19, 1.500), RUBBER, { w: 2.2 }], [box(-20, -10, 6, 19, 1.500), RUBBER, { w: 2.2 }]]);
    part(c, 'M0 -6.500l1.900 3.900l4.300 .5l-3.200 2.900l.9 4.200l-3.900 -2.100l-3.900 2.100l.9 -4.200l-3.200 -2.900l4.300 -.5z', '#fff3d6', { w: 1.5, k: 0 });
  },
  chakri(c) {
    parts(c, [['M-14 -3h20v8h-11l-7 6h-4z', WOOD], ['M4 -4h22v7h-22z', '#9b5de5'], ['M22 -12q5 5 4 11q1 7 -4 13', '#f1c453', { line: 3, w: 2 }], ['M-1 4h7l-1 8h-6z', RUBBER], ['M26 -2.500h8v4h-8z', STEEL, { w: 2 }]]);
    line(c, 'M23 -11L3 -5M23 11L3 3', 1.4, CREAM); disc(c, 11, -8, 7.6, '#ffcf56', 2.2); line(c, 'M11 -8q2 -3 -1 -4q-5 0 -4 5q2 5 7 3q5 -3 2 -8', 1.8, '#d62828');
  },
  bijli(c) {
    parts(c, [['M-4 2h9l-1 10h-8z', RUBBER], [box(-13, -6, 20, 9.500, 3), '#35506b'], [box(6, -3.600, 18, 5.800, 1), '#c46a2b', { w: 2.2 }]]);
    line(c, 'M9 -4.600v7.600M12.500 -4.600v7.600M16 -4.600v7.600M19.500 -4.600v7.600', 1.9, '#ffb36b');
    parts(c, [['M23 -6q0 -4 4 -4h2v18h-2q-4 0 -4 -4z', '#e8f7f5', { w: 2.2 }], ['M29 -8l9 3M29 6l9 -3', STEEL, { line: 2.4, w: 1.6 }]]); disc(c, 38, -5, 2.2, '#4cc9f0', 1.4); disc(c, 38, 3, 2.2, '#4cc9f0', 1.4);
    part(c, 'M-5 -6l5 0l-3 4h4l-7 6l2 -5h-4z', '#ffe45e', { w: 1.2, k: 0 });
  },
  mirchi(c) {
    parts(c, [['M-20 -9q-3 9 0 17l6 -3v-11z', WOOD], ['M-14 -8l3 -2.500l3 2.500l3 -2.500l3 2.500v14l-3 2.500l-3 -2.500l-3 2.500l-3 -2.500z', '#c1121f'], ['M-2 -6h12q4 0 5 2h7v5h-7q-1 2 -5 2h-12z', '#e5e9ec'], ['M22 -4l10 -6h4v17h-4l-10 -6z', '#c1121f'], ['M0 3h8l-1 9h-7z', RUBBER]]);
    line(c, 'M-11 -6v10M-5 -6v10', 1.4, '#7a0c14'); part(c, 'M4 -4.500q5 -1 7 3q-4 2 -7 -3z', '#d62828', { w: 1.1, k: 0 }); line(c, 'M4 -4.500l-1.500 -1.500', 1.4, '#588157');
  },
  charkha(c) {
    parts(c, [['M-18 -4h14v10h-9l-5 4h-3z', WOOD], ['M-4 2h9l-1 11h-8z', RUBBER], [box(10, -7.500, 34, 4.400, 1.500), STEEL, { w: 2 }], [box(10, 0.800, 34, 4.400, 1.500), IRON, { w: 2 }], [box(8, -3.600, 38, 5, 1.500), '#dbe3ea', { w: 2 }], [box(24, -9, 5, 15.500, 1.500), BRASS, { w: 2 }], [box(38, -9, 5, 15.500, 1.500), BRASS, { w: 2 }], [box(-8, -8, 19, 13, 3), '#588157']]);
  },
};
export function launcher(c: C, k: LauncherK, tape: TapeK | null) {
  if (tape === 'twin') { c.save(); c.translate(3, -7.5); c.globalAlpha = 1; GUNS[k](c); c.restore(); }
  GUNS[k](c);
  if (tape) taped(c, tape, LAUNCHERS[k].len);
}
/** parts that move: the spinning wheel, the glow between the prongs */
function launcherLive(c: C, k: LauncherK, t: number, spin: number) {
  if (k === 'charkha') { c.save(); c.translate(0, 2); disc(c, 0, 0, 10.5, 'rgba(0,0,0,0)', 5.6); disc(c, 0, 0, 10.5, 'rgba(0,0,0,0)', 2.4, '#f0cd8f'); c.rotate(t * 2 + spin * t * 16); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 4); line(c, 'M-10 0h20', 1.7, '#7a4a2b'); } disc(c, 0, 0, 3.4, '#d62828', 1.8); c.restore(); }
  if (k === 'bijli' && Math.sin(t * 23) > 0.3) line(c, `M38 -5q${2 + Math.sin(t * 60) * 3} 4 0 8`, 1.8, '#d9fbff');
}
/** what each tape looks like once it is on: a wrap of brown tape and the thing itself */
function taped(c: C, k: TapeK, len: number) {
  const x = Math.min(len * 0.55, 24);
  if (k !== 'twin') part(c, `M${x - 4} -8.500h7v14h-7z`, '#d9a066', { w: 1.6, a: 0.96 });
  if (k === 'spring') part(c, `M${x - 8} -10l3 -4l3 4l3 -4l3 4l3 -4l3 4`, '#e9eef2', { line: 2, w: 1.6 });
  else if (k === 'magnet') { part(c, `M${x - 6} -9v-5q0 -6 6 -6q6 0 6 6v5`, '#d62828', { line: 4, w: 2 }); part(c, `M${x - 6} -9v-1.500M${x + 6} -9v-1.500`, '#f1faee', { line: 4, w: 0 }); }
  else if (k === 'phataka') { parts(c, [[box(x - 8, -17, 15, 7.500, 1.500), '#e63946', { w: 1.9 }], [`M${x + 7} -13q5 -1 5 -6`, BRASS, { line: 1.6, w: 1.2 }]]); line(c, `M${x - 4} -17v7.500M${x} -17v7.500M${x + 4} -17v7.500`, 1.3, '#ffd166'); disc(c, x + 12, -20, 2.2, '#ffb703', 1.2); }
  else if (k === 'kulfi') parts(c, [[`M${x - 1.200} -9v-4h2.400v4z`, WOOD, { w: 1.4 }], [`M${x - 5} -13v-9q0 -5 5 -5q5 0 5 5v9z`, '#caf0f8', { w: 2 }], [`M${x - 5} -19q2.500 3 5 0q2.500 3 5 0v-3q0 -5 -5 -5q-5 0 -5 5z`, '#8ed6e8', { w: 0, k: 0 }]]);
  else if (k === 'lens') { disc(c, x - 5, -13, 4.6, 'rgba(202,240,248,.9)', 2); disc(c, x + 6, -13, 4.6, 'rgba(202,240,248,.9)', 2); line(c, `M${x - 0.6} -13h1.600M${x - 7} -15l3 3M${x + 4} -15l3 3`, 1.4); }
  else if (k === 'hopper') parts(c, [[box(x - 9, -24, 17, 14, 3), '#e9c46a', { w: 2.2 }], [box(x - 10, -27, 19, 4.500, 1.500), '#c9d6df', { w: 1.9 }]]);
  else if (k === 'twin') part(c, `M${x - 5} -15.500h8v21h-8z`, '#aeb7bf', { w: 1.6, a: 0.96 });
}

// ------------------------------------------------------------------ gadgets, crates
export function gadget(c: C, k: GadgetK, lit = true) {
  if (k === 'sutli') { disc(c, 0, 0, 8, '#8a5a34', 2.4); line(c, 'M-6 -3q6 -4 12 0M-7 1q7 -4 14 0M-5.500 4.500q5.500 -3 11 0', 1.5, '#d9a066'); line(c, 'M-3 -7q-4 6 0 14M3 -7q4 6 0 14', 1.2, '#5d3a1f'); part(c, 'M2 -7q1 -5 5 -5', '#f1faee', { line: 1.8, w: 1.3 }); if (lit) disc(c, 8, -12, 2.6, '#ffb703', 1.2); }
  else if (k === 'anaar') { parts(c, [['M-9 8q0 -3 3 -4l5 -14h2l5 14q3 1 3 4z', '#e76f51', { w: 2.4 }], ['M-6 3h12l1 3h-14z', '#ffd166', { w: 1.3, k: 0 }], ['M-3.500 -4h7l1 3h-9z', '#2a9d8f', { w: 1.3, k: 0 }]]); disc(c, 0, -11, 2, '#fff3b0', 1.2); }
  else { parts(c, [['M-7 -5q-4 3 -4 7q0 7 11 7q11 0 11 -7q0 -4 -4 -7z', '#a4512b', { w: 2.4 }], [box(-7, -9, 14, 4.500, 1.800), '#c8703f', { w: 2 }]]); line(c, 'M-8 2l3 -2 3 2 3 -2 3 2 3 -2 2 1', 1.5, CREAM); }
}
export function tapeRoll(c: C, k: TapeK) {
  disc(c, 0, 0, 13, '#d9a066', 2.6); c.beginPath(); c.arc(0, 0, 10.5, -2.5, -0.9); c.lineWidth = 2; c.strokeStyle = '#f7d9ae'; c.stroke(); disc(c, 0, 0, 7.6, CREAM, 2); part(c, 'M9 9l9 3l-2 5l-10 -4z', '#d9a066', { w: 2 });
  c.save(); c.scale(0.72, 0.72); c.translate(0, 17); taped(c, k, 0); c.restore();
}
export function item(c: C, it: Item) {
  if (it.t === 'launcher') { c.save(); c.rotate(-0.16); c.translate(-LAUNCHERS[it.k].len * 0.36, 0); launcher(c, it.k, it.tape); launcherLive(c, it.k, 0, 0); c.restore(); }
  else if (it.t === 'tape') tapeRoll(c, it.k);
  else if (it.t === 'gadget') { c.save(); c.scale(1.1, 1.1); c.translate(-6, 0); gadget(c, it.k, false); c.translate(12, 3); gadget(c, it.k, false); c.restore(); }
  else if (it.t === 'oil') { parts(c, [['M-3 -9l13 -9', IRON, { line: 3, w: 2 }], ['M-11 11q0 -15 6 -17h8q6 2 6 17z', '#e63946'], [box(-6, -10, 9, 5, 1.500), BRASS, { w: 2 }], ['M-10 -2q-7 2 -3 9', IRON, { line: 2.6, w: 1.8 }]]); part(c, 'M-1 0v3h-3v3.500h3v3h3.500v-3h3v-3.500h-3v-3z', '#ffffff', { w: 1.2, k: 0 }); }
  else if (it.t === 'steam') { parts(c, [['M-8 11v-13q0 -5 4 -7v-5h8v5q4 2 4 7v13z', '#4cc9f0'], [box(-5, -17, 10, 4, 1.500), WOOD, { w: 2 }], ['M-8 0h16v7h-16z', CREAM, { w: 1.5, k: 0 }]]); line(c, 'M-4 3.500q2 -3 4 0q2 3 4 0', 1.6, '#2463b4'); }
  else { parts(c, [['M11 3l12 5', RUBBER, { line: 4, w: 2 }]]); disc(c, 0, 0, 13, '#4b4e5a', 2.6); disc(c, 0, 0, 8.5, '#6b7080'); c.beginPath(); c.arc(0, 0, 10.4, -2.6, -1.1); c.lineWidth = 2; c.strokeStyle = '#aab0bf'; c.stroke(); }
}
export const parachute = (c: C, col: string) => { line(c, `M-26 ${-50}L0 -8M26 -50L0 -8M0 -54L0 -8`, 1.5); part(c, `M-34 -48q4 -30 34 -30q30 0 34 30q-8 -7 -17 -1q-8 -7 -17 0q-9 -6 -17 0q-9 -6 -17 1z`, col, { s: [3, -4] }); line(c, `M-17 -49q2 -24 17 -29M17 -49q-2 -24 -17 -29`, 1.6); };

// ------------------------------------------------------------------ the golden kite
export function kite(c: C, t: number) {
  const s = Math.sin(t * 2.4) * 0.14; c.save(); c.rotate(s);
  part(c, `M0 26q${8 + Math.sin(t * 5) * 7} 14 ${Math.sin(t * 4) * 8} 26q${-8 + Math.sin(t * 5 + 1) * 6} 12 ${Math.sin(t * 4 + 1) * 9} 24`, '#d62828', { line: 3, w: 1.6 });
  parts(c, [['M0 -30L23 -2L0 26L-23 -2z', '#ffc62e', { w: 3 }], ['M0 -30L23 -2L0 -2z', '#ff9f1c', { w: 0, k: 0 }], ['M-23 -2L0 26V-2z', '#ff9f1c', { w: 0, k: 0 }], ['M-6 26h12l-6 -9z', '#d62828', { w: 2 }]]);
  line(c, 'M0 -30L23 -2L0 26L-23 -2zM0 -30V26M-23 -2q23 -13 46 0', 2); disc(c, 0, -5, 5, CREAM, 1.8); disc(c, 0, -5, 2, '#d62828'); c.restore();
}

// ------------------------------------------------------------------ creatures
export function creature(c: C, k: CreatureK, t: number, face: number, share: number) {
  c.save(); c.scale(face, 1);
  if (k === 'machhar') {
    const f = Math.sin(t * 60) * 0.5;
    for (const s of [-1, 1]) { c.save(); c.translate(-1, -6); c.rotate(-0.9 * s - 0.6 + f * s); part(c, 'M0 0q14 -8 24 -2q-6 8 -24 2z', '#e8f7ff', { w: 1.6, a: 0.8, k: 0 }); c.restore(); }
    parts(c, [['M-6 6l-4 8M0 7l-1 8M5 6l3 7', INK, { line: 1.8, w: 0 }], ['M9 0l15 5', STEEL, { line: 1.8, w: 1.5 }], ['M-15 -2q0 -7 12 -7q13 0 13 8q0 8 -13 8q-12 0 -12 -9z', '#6a994e', { w: 2.4 }]]); line(c, 'M-6 -7v13M-1 -8v14', 1.6, '#386641');
    c.save(); c.translate(-14, -2); c.scale(Math.cos(t * 7), 1); part(c, 'M0 0h-5M-5 0q-6 -7 -8 0q2 7 8 0', BRASS, { line: 2.2, w: 1.4 }); c.restore();
    disc(c, 7, -4, 4.6, '#ffffff', 2); disc(c, 8.4, -3.6, 2, '#d62828');
  } else if (k === 'chuha') {
    parts(c, [['M-13 4q-10 2 -12 -6', '#e07a7a', { line: 2, w: 1.6 }], [box(-9, -20, 13, 9, 1.500), '#e63946', { w: 2 }]]); line(c, 'M-5 -20v9M-1 -20v9', 1.4, '#ffd166'); part(c, `M4 -16q6 -1 6 ${-6 - Math.sin(t * 20)}`, BRASS, { line: 1.6, w: 1.1 }); disc(c, 10, -23, 2.6 + Math.sin(t * 30), '#ffb703', 1.2);
    parts(c, [['M-14 9q-2 -19 14 -19q14 1 18 13q-3 7 -12 6z', '#9aa7b5', { w: 2.6 }]]); disc(c, 3, -9, 4.4, '#e07a7a', 2); disc(c, 9, -2, 2.8, '#ffffff', 1.5); disc(c, 10, -2, 1.3, INK); disc(c, 18, 4, 2.2, '#e07a7a', 1.3); line(c, 'M12 5l7 3M12 6l5 6', 1.1);
    const w = t * 18; for (const x of [-8, 5]) { disc(c, x, 10, 4.6, RUBBER, 1.8); line(c, `M${x + Math.cos(w) * 3} ${10 + Math.sin(w) * 3}L${x - Math.cos(w) * 3} ${10 - Math.sin(w) * 3}`, 1.4, '#c9d6df'); }
  } else if (k === 'kauwa') {
    const f = Math.sin(t * 9); c.save(); c.translate(-2, -4); c.rotate(-0.4 + f * 0.7); part(c, 'M0 0q-10 -22 -30 -24q2 7 6 9q-6 0 -8 2q6 6 12 7q-5 2 -5 4q12 8 25 2z', '#343a46', { w: 2.4 }); c.restore();
    parts(c, [['M-14 4l-13 6l3 -8z', '#343a46', { w: 2.2 }], ['M-18 2q2 -14 18 -14q17 1 17 13q-2 12 -18 11q-14 -1 -17 -10z', '#3f4654', { w: 2.6 }], ['M16 -4l16 5l-15 5z', BRASS, { w: 2.2 }]]); line(c, 'M-9 -7q6 5 16 3M-12 1q8 5 20 3', 1.4, '#7b8496'); for (const [x, y] of [[-8, -4], [0, 2], [-10, 5]]) disc(c, x, y, 1.1, '#aab4c4'); disc(c, 9, -5, 4.8, '#ffe45e', 2); disc(c, 10.4, -4.6, 2, INK);
  } else {
    const bob = Math.sin(t * 1.4) * 3, cols = ['#d62828', '#f4a300', '#0f8b8d', '#d81e78', '#5a8f29'];
    c.translate(0, bob);
    for (let i = 0; i < 5; i++) { const x = -44 + i * 21, y = -118 - Math.abs(i - 2) * -9 + Math.sin(t * 1.7 + i) * 4; line(c, `M${x} ${y + 20}Q${x * 0.7} -70 ${x * 0.5} -52`, 1.6); parts(c, [[`M${x} ${y + 24}q-19 -14 -19 -27a19 21 0 0 1 38 0q0 13 -19 27z`, cols[i], { w: 2.8, s: [4, -5] }]]); line(c, `M${x + 5} ${y - 14}q7 3 7 11`, 3, '#ffffff'); }
    const st = Math.sin(t * 2.6) * 3;
    parts(c, [['M-66 8q-16 10 -9 30', IRON, { line: 4, w: 2.4 }], [`M-52 28h24v${30 + st}q5 1 5 9h-33q0 -8 4 -9z`, '#7b8798'], [`M8 28h24v${30 - st}q5 1 5 9h-33q0 -8 4 -9z`, '#7b8798'], ['M-72 8q-4 -58 44 -62q46 -4 62 30q8 34 -10 58h-86q-10 -8 -10 -26z', '#93a0b2', { w: 3.6, s: [5, -7] }], [`M-38 30h26v${32 - st}q5 1 6 10h-36q0 -9 4 -10z`, '#93a0b2'], [`M22 30h25v${32 + st}q5 1 6 10h-35q0 -9 4 -10z`, '#93a0b2']]);
    for (const [x, y] of [[-31, 70 - st], [-23, 70 - st], [-15, 70 - st], [30, 70 + st], [38, 70 + st], [46, 70 + st]]) disc(c, x, y, 2.6, CREAM, 1.3);
    for (const [x, y] of [[-60, -10], [-52, 18], [-30, -38], [-20, 28], [8, 30]]) disc(c, x, y, 2.4, '#c9d3df', 1.5);
    parts(c, [['M-44 -48q14 -8 38 -4l4 30q-20 12 -46 2z', '#d7263d', { w: 3 }], ['M-44 -26q20 10 46 2', '#ffd166', { line: 3.4, w: 1.6 }]]); for (let i = 0; i < 6; i++) disc(c, -42 + i * 8.6, -20 + Math.sin((i / 5) * Math.PI) * 5, 2.6, '#ffd166', 1.4);
    parts(c, [['M30 -40q34 -10 48 16q6 24 -10 34q-24 10 -40 -4q-14 -26 2 -46z', '#a3b0c2', { w: 3.4, s: [4, -6] }], ['M68 -4q22 2 22 -10l14 -5q6 28 -18 34q-20 4 -28 -8z', '#93a0b2', { w: 3.2 }], ['M88 -16l18 -7l3 9l-17 7z', RUBBER, { w: 2.8 }], ['M58 8q12 14 26 10q-10 -4 -14 -14z', CREAM, { w: 2.6 }]]);
    const e = Math.sin(t * 2) * 0.12; c.save(); c.translate(34, -26); c.rotate(e); part(c, 'M0 -10q-30 -10 -32 14q0 26 20 28q20 -4 18 -30z', '#8492a6', { w: 3.2, s: [4, -5] }); line(c, 'M-22 6q4 -14 14 -12', 2, '#5f6b7c'); c.restore();
    disc(c, 60, -18, 7.4, '#ffe45e', 2.8); disc(c, 62.4, -17, 3, '#d62828'); line(c, 'M50 -28l17 5', 3.4);
    // its strength, as a ring of lamps on the head
    for (let i = 0; i < 6; i++) disc(c, 38 + i * 7, -46 + Math.abs(i - 2.5) * 1.6, 2.6, i / 6 < share ? '#7ae582' : '#4a2b36', 1.4);
  }
  c.restore();
}

/** just the body and face, for score chips and menus: about 48 across around 0,0 */
export function face(c: C, look: number, paint: number, mood: Mood = 'calm') {
  const B = BODIES[look % BODIES.length], { a, b } = PAINTS[paint % PAINTS.length];
  c.save(); c.translate(0, 10); B.back?.(c, a, b, 0.4, 0); if (B === BODIES[2] || B === BODIES[3]) B.live!(c, a, b, 0.4, 0); B.draw(c, a, b); if (B.live && B !== BODIES[2] && B !== BODIES[3]) B.live(c, a, b, 0.4, 0); eyes(c, B.eyes, 0.6, 0.1, mood, false, mix(a, INK, 0.25)); c.restore();
}

// ------------------------------------------------------------------ things in flight (pointing right)
export function shotArt(c: C, k: LauncherK | 'bolt') {
  if (k === 'goti') { disc(c, 0, 0, 5.4, '#e63946', 2); line(c, 'M-3 2q3 -6 6 -2', 1.8, '#ffe08a'); disc(c, 1.6, -1.8, 1.2, '#ffffff'); }
  else if (k === 'nutbolt') part(c, 'M-5 0l2.500 -4.400h5l2.500 4.400l-2.500 4.400h-5z', '#ffc62e', { w: 1.8 });
  else if (k === 'soda') { part(c, 'M-3 -5.500h4q3 2 3 5.500q0 3.500 -3 5.500h-4l1.600 -2l-1.600 -1.800l1.600 -1.700l-1.600 -1.700l1.600 -1.800z', '#8fd4ff', { w: 1.7 }); }
  else if (k === 'stapler') part(c, 'M-7 -4h14v8h-14', '#eef3f7', { line: 2.6, w: 1.6 });
  else if (k === 'pichkari') { parts(c, [['M-16 -2.600h22l10 2.600l-10 2.600h-22z', '#ff4fa3', { w: 1.8, k: 0.15 }]]); line(c, 'M-10 -.6h16', 1.4, '#ffd9ec'); }
  else if (k === 'rocket') { parts(c, [['M-30 3h26', WOOD, { line: 2, w: 1.5 }], [box(-10, -5.5, 20, 11, 1.5), '#d62828', { w: 2.2 }], ['M10 -7l11 7l-11 7z', '#ffcf56', { w: 2.2 }]]); line(c, 'M-4 -5.500v11M3 -5.500v11', 2, '#fff3d6'); }
  else if (k === 'chakri') { disc(c, 0, 0, 10, '#ffcf56', 2.4); for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 2); part(c, 'M2 -1q7 -2 7 -7q-7 0 -7 7z', '#d81e78', { w: 1.2, k: 0 }); c.restore(); } disc(c, 0, 0, 2.6, CREAM, 1.4); }
  else if (k === 'charkha') { part(c, 'M-8 -2.600h11l5 2.600l-5 2.600h-11z', '#d9f99d', { w: 1.6, k: 0.15 }); }
  else disc(c, 0, 0, 7, '#525a6b', 2.2);
}

/** a scarecrow of oil tins with a target painted on, for the workshop */
export function dummy(c: C) {
  parts(c, [['M0 28v-22', WOOD, { line: 5, w: 2.2 }], ['M-13 28h26', WOOD, { line: 5, w: 2.2 }], ['M-28 -8h56', WOOD, { line: 4, w: 2.2 }], [box(-17, -18, 34, 30, 4), '#d9a02c'], [box(-13, -40, 26, 23, 4), '#c3ced8'], ['M-17 -40h34l-6 -5h-22z', RUBBER, { w: 2.2 }]]);
  disc(c, 0, -3, 11, CREAM, 2); disc(c, 0, -3, 7.4, '#d62828'); disc(c, 0, -3, 3.4, CREAM); line(c, 'M-7 -32l5 5M-2 -32l-5 5M3 -32l5 5M8 -32l-5 5M-6 -22q6 -4 12 0', 2.2);
}
