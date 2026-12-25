/** Jugaad Jets — smoke, sparks, bangs and comic words. Only for the eye: nothing here changes the
 *  match, so it may use ordinary random numbers and may be thinned out on a slow computer. */
import { dist, normal } from './field';
import type { World } from './maps';
import { CREAM, FONT, INK, SHOUT, Sheet, disc, line, part, put, shade, type C } from './art';

type Kind = 'puff' | 'spark' | 'bit' | 'ring' | 'burst' | 'star' | 'drop' | 'mote';
interface Bit { k: Kind; x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; grow: number; g: number; drag: number; rot: number; vr: number; col: string; n: number; hop?: boolean }
interface Word { x: number; y: number; t: number; s: string; col: string; rot: number; size: number }
interface Num { id: number; x: number; y: number; t: number; v: number; head: boolean }

const R = Math.random, pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
export const WORDS = {
  boom: ['DHADAAM!', 'धड़ाम!', 'DHOOM!', 'धूम!'], crack: ['PHATAAK!', 'फटाक!'], bat: ['THAK!', 'ठक!', 'KHATAK!'], six: ['SIXER!', 'छक्का!'], ouch: ['TANN!', 'टन्न!', 'KHAD-KHAD!'], zap: ['BZZZT!'], splash: ['CHHAPAAK!', 'छपाक!'], gong: ['TONNNG!', 'टन्नन!'], ko: ['PHUSSS…', 'फुस्स…', 'TIKDE-TIKDE!', 'KABAAD!'],
};
/** little pieces a robot breaks into */
const BITS: ((c: C, col: string) => void)[] = [
  (c, col) => { for (let i = 0; i < 6; i++) { c.save(); c.rotate((i * Math.PI) / 3); part(c, 'M4 -2.500h5v5h-5z', col, { w: 1.6, k: 0 }); c.restore(); } disc(c, 0, 0, 6, col, 2); disc(c, 0, 0, 2.3, INK); },
  (c) => line(c, 'M-8 0q2 -7 4 0q2 7 4 0q2 -7 4 0q2 7 4 0', 3, '#d5dde6'),
  (c, col) => part(c, 'M-8 -5l13 -2l3 9l-11 5z', col, { w: 2.2 }),
  (c) => part(c, 'M-3 -4h6v9h-6zM-5 -7h10v4h-10z', '#aab5c2', { w: 1.8 }),
  (c, col) => part(c, 'M-7 6q-2 -13 8 -13q8 1 6 12q-7 4 -14 1z', shade(col, -0.2), { w: 2.2 }),
];

export class Fx {
  bits: Bit[] = []; words: Word[] = []; nums: Num[] = [];
  shake = 0; red = 0;
  /** 0.3 … 1: how many particles to make */
  rich = 1;
  constructor(private sh: Sheet) {}
  setSheet(s: Sheet) { this.sh = s; }
  clear() { this.bits = []; this.words = []; this.nums = []; this.shake = this.red = 0; }
  private add(k: Kind, x: number, y: number, o: Partial<Bit>) {
    if (this.bits.length > 520 * this.rich + 60) this.bits.shift();
    this.bits.push({ k, x, y, vx: 0, vy: 0, t: 0, life: 0.5, r: 8, grow: 0, g: 0, drag: 0, rot: R() * 6.28, vr: 0, col: '#ffffff', n: Math.floor(R() * 3), ...o });
  }
  private many(n: number) { const q = n * this.rich; return Math.floor(q) + (R() < q % 1 ? 1 : 0); }

  // ------------------------------------------------------------ recipes
  steam(x: number, y: number, vx: number, vy: number, r = 6, col = '#ffffff') { if (R() < 0.35 + this.rich * 0.65) this.add('puff', x + (R() - 0.5) * 5, y, { vx: vx + (R() - 0.5) * 50, vy: vy + (R() - 0.5) * 30, r, grow: 17, life: 0.34 + R() * 0.24, drag: 4, col, vr: (R() - 0.5) * 4 }); }
  puffs(x: number, y: number, n: number, col: string, r: number, speed: number, life = 0.7, up = 0) { for (let i = this.many(n); i > 0; i--) { const a = R() * 6.28, v = speed * (0.3 + R() * 0.8); this.add('puff', x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: r * (0.6 + R() * 0.6), grow: r * 0.9, life: life * (0.6 + R() * 0.6), drag: 3.2, col, vr: (R() - 0.5) * 3 }); } }
  sparks(x: number, y: number, n: number, col: string, speed: number, a0 = 0, wide = 6.28, g = 500) { for (let i = this.many(n); i > 0; i--) { const a = a0 + (R() - 0.5) * wide, v = speed * (0.35 + R() * 0.9); this.add('spark', x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.16 + R() * 0.3, g, drag: 2, r: 1.4 + R() * 1.6, col: R() < 0.4 ? '#fff6d0' : col }); } }
  scrap(x: number, y: number, n: number, cols: string[], speed: number, vx = 0, vy = 0) { for (let i = this.many(n); i > 0; i--) { const a = R() * 6.28, v = speed * (0.4 + R() * 0.8); this.add('bit', x, y, { vx: Math.cos(a) * v + vx * 0.4, vy: Math.sin(a) * v - 160 + vy * 0.3, life: 1.1 + R() * 1.1, g: 900, drag: 0.4, r: 0.75 + R() * 0.45, vr: (R() - 0.5) * 22, col: pick(cols), n: Math.floor(R() * BITS.length), hop: true }); } }
  drops(x: number, y: number, n: number, col: string, speed: number) { for (let i = this.many(n); i > 0; i--) { const a = -Math.PI / 2 + (R() - 0.5) * 1.9, v = speed * (0.4 + R() * 0.8); this.add('drop', x + (R() - 0.5) * 24, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45 + R() * 0.35, g: 900, r: 1.8 + R() * 2.4, col }); } }
  ring(x: number, y: number, r: number, col: string, life = 0.35, w = 5) { this.add('ring', x, y, { r, life, col, n: w }); }
  star(x: number, y: number, r: number, col: string, life = 0.1) { this.add('star', x, y, { r, life, col }); }
  word(x: number, y: number, s: string, col: string, size = 1) { this.words = this.words.filter((w) => Math.hypot(w.x - x, w.y - y) > 60 || w.t > 0.4); if (this.words.length > 7) this.words.shift(); this.words.push({ x, y, t: 0, s, col, rot: (R() - 0.5) * 0.4, size }); }
  say(kind: keyof typeof WORDS, x: number, y: number, col: string, size = 1, chance = 1) { if (R() < chance) this.word(x, y, pick(WORDS[kind]), col, size); }
  num(id: number, x: number, y: number, v: number, head: boolean) { const o = this.nums.find((n) => n.id === id && n.t < 0.32); if (o) { o.v += v; o.t = Math.min(o.t, 0.08); o.head = o.head || head; o.x = x; } else this.nums.push({ id, x, y: y - 34, t: 0, v, head }); }
  boom(x: number, y: number, r: number, hot = '#ff8c1a') {
    this.add('burst', x, y, { r: r * 1.02, life: 0.3, col: hot, rot: R() * 6.28, n: Math.floor(R() * 1000) }); this.ring(x, y, r * 1.35, CREAM, 0.34, 7);
    this.puffs(x, y, 9 + r / 9, '#59506b', r * 0.24, r * 2.1, 0.95, 30); this.puffs(x, y, 6, '#ffb347', r * 0.2, r * 1.6, 0.4); this.sparks(x, y, 12 + r / 6, '#ffb703', r * 6);
  }

  // ------------------------------------------------------------ time
  step(dt: number, w: World | null) {
    this.shake = Math.max(0, this.shake - dt * (2.6 + this.shake * 5)); this.red = Math.max(0, this.red - dt * 2.4);
    const keep: Bit[] = [];
    for (const b of this.bits) {
      b.t += dt; if (b.t >= b.life) continue;
      const k = Math.exp(-b.drag * dt); b.vx *= k; b.vy = b.vy * k + b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; if (b.k === 'puff') b.r += b.grow * dt;
      if (b.hop && w && dist(w.f, b.x, b.y) < 4) { const [nx, ny] = normal(w.f, b.x, b.y), v = b.vx * nx + b.vy * ny; if (v < 0) { b.vx = (b.vx - 1.5 * v * nx) * 0.7; b.vy = (b.vy - 1.5 * v * ny) * 0.7; b.vr *= 0.6; } b.x += nx * 2; b.y += ny * 2; }
      keep.push(b);
    }
    this.bits = keep;
    for (const q of this.words) q.t += dt; this.words = this.words.filter((q) => q.t < 0.85);
    for (const q of this.nums) { q.t += dt; q.y -= 34 * dt; } this.nums = this.nums.filter((q) => q.t < 0.75);
  }

  // ------------------------------------------------------------ drawing
  private puffSprite(col: string, n: number) {
    return this.sh.get(`puff${col}${n}`, [-22, -22, 22, 22], (c) => {
      const a = 5 + n, light = col === '#ffffff', edge = light ? 'rgba(60,60,100,.34)' : shade(col, -0.5), blob = (r: number, dx: number, dy: number, f: string) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < a; i++) { const q = (i / a) * 6.283 + n; c.moveTo(dx, dy); c.arc(dx + Math.cos(q) * r * 0.52, dy + Math.sin(q) * r * 0.52, r * 0.55, 0, 6.283); } c.arc(dx, dy, r * 0.6, 0, 6.283); c.fill(); };
      blob(19, 0, 0, edge); blob(16.6, 0, 0, light ? '#cfd8ea' : shade(col, -0.2)); blob(13.4, 1.6, -2.6, col);
    });
  }
  /** behind: puffs under the robots; otherwise everything else */
  draw(c: C, behind: boolean, x0: number, y0: number, x1: number, y1: number) {
    for (const b of this.bits) {
      if (behind !== (b.k === 'puff' && b.col === '#ffffff')) continue;
      const m = b.r * 2 + 20; if (b.x < x0 - m || b.x > x1 + m || b.y < y0 - m || b.y > y1 + m) continue;
      const q = b.t / b.life;
      if (b.k === 'puff') { const s = this.puffSprite(b.col, b.n), k = b.r / 19; c.save(); c.globalAlpha = q < 0.6 ? 0.95 : (1 - q) / 0.4; c.translate(b.x, b.y); c.rotate(b.rot * 0.3); const z = k * (q > 0.6 ? 1 - (q - 0.6) * 0.7 : 1); c.scale(z, z); put(c, s); c.restore(); }
      else if (b.k === 'spark') { const L = 0.034; c.lineCap = 'round'; c.globalAlpha = 1 - q * q; c.strokeStyle = b.col; c.lineWidth = b.r * (1.6 - q); c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * L, b.y - b.vy * L); c.stroke(); c.globalAlpha = 1; }
      else if (b.k === 'bit') { const s = this.sh.get(`bit${b.n}${b.col}`, [-14, -14, 14, 14], (d) => BITS[b.n](d, b.col)); c.save(); c.globalAlpha = q > 0.8 ? (1 - q) * 5 : 1; c.translate(b.x, b.y); c.rotate(b.rot); c.scale(b.r, b.r); put(c, s); c.restore(); }
      else if (b.k === 'drop') { c.fillStyle = b.col; c.globalAlpha = 1 - q * 0.6; c.beginPath(); c.arc(b.x, b.y, b.r * (1 - q * 0.5), 0, 6.283); c.fill(); c.globalAlpha = 1; }
      else if (b.k === 'ring') { const e = 1 - (1 - q) ** 3; c.globalAlpha = (1 - q) * 0.9; c.strokeStyle = b.col; c.lineWidth = b.n * (1 - q) + 0.6; c.beginPath(); c.arc(b.x, b.y, b.r * e, 0, 6.283); c.stroke(); c.globalAlpha = 1; }
      else if (b.k === 'star') { c.save(); c.translate(b.x, b.y); c.rotate(b.rot); const z = b.r * (1 - q * 0.6); c.fillStyle = b.col; c.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = i % 2 ? z * 0.42 : z; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(); c.restore(); }
      else if (b.k === 'burst') this.burst(c, b, q);
    }
  }
  /** the big bang: a jagged star in four inks that tears open from the middle */
  private burst(c: C, b: Bit, q: number) {
    const open = q < 0.28 ? 0.55 + 0.45 * Math.sin((q / 0.28) * 1.57) : 1, fade = q < 0.55 ? 1 : 1 - (q - 0.55) / 0.45, n = 15;
    c.save(); c.translate(b.x, b.y); c.rotate(b.rot); c.globalAlpha = fade;
    const layers: [number, string][] = [[1.07, INK], [1, '#d62828'], [0.82, b.col], [0.6, '#ffd43b'], [0.36, '#fffbe6']], hole = q > 0.42 ? (q - 0.42) / 0.58 : 0;
    for (const [k, col] of layers) {
      if (hole > k * 0.95) continue;
      c.fillStyle = col; c.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.283, j = Math.sin(b.n * 7.3 + i * 12.99) * 0.5 + 0.5, r = b.r * k * open * (i % 2 ? 0.6 + j * 0.1 : 0.84 + j * 0.24); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath();
      if (hole > 0.02) { c.moveTo(b.r * hole, 0); c.arc(0, 0, b.r * hole, 0, 6.283, true); }
      c.fill('evenodd');
    }
    c.restore();
  }
  drawWords(c: C) {
    for (const w of this.words) {
      const pop = w.t < 0.1 ? 0.4 + (w.t / 0.1) * 0.85 : w.t < 0.18 ? 1.25 - ((w.t - 0.1) / 0.08) * 0.25 : 1, s = this.sh.get(`w${w.s}${w.col}`, [-150, -40, 150, 40], (d) => shout(d, w.s, 42, w.col));
      c.save(); c.globalAlpha = w.t > 0.62 ? 1 - (w.t - 0.62) / 0.23 : 1; c.translate(w.x, w.y - w.t * 26); c.rotate(w.rot); c.scale(w.size * pop, w.size * pop); put(c, s); c.restore();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const n of this.nums) { const z = n.t < 0.08 ? 1.35 : 1; c.globalAlpha = n.t > 0.5 ? 1 - (n.t - 0.5) / 0.25 : 1; c.font = `800 ${(n.head ? 25 : 19) * z}px ${FONT}`; c.lineWidth = 5.5; c.strokeStyle = INK; const t = String(Math.max(1, Math.round(n.v))); c.strokeText(t, n.x, n.y); c.fillStyle = n.head ? '#ffd43b' : '#ffffff'; c.fillText(t, n.x, n.y); }
    c.globalAlpha = 1;
  }
}
/** a word in fat letters with a thick ink edge */
export function shout(c: C, s: string, size: number, col: string, edge = INK, align: CanvasTextAlign = 'center') {
  c.font = `400 ${size}px ${SHOUT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = size * 0.34; c.strokeStyle = edge; c.strokeText(s, 0, size * 0.05); c.lineWidth = size * 0.12; c.strokeStyle = CREAM; c.strokeText(s, 0, 0); c.fillStyle = col; c.fillText(s, 0, 0);
}
