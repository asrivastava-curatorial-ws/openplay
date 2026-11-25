/** Turbo Tracks — drawing: ground textures, the road with kerbs, scenery, the cars, skid marks,
 *  dust and smoke, street lights after dark and a map of the circuit. */
import { CAR_L, CAR_W, type Car, type Deco, type Race, type Track } from './engine';
import type { Theme } from './tracks';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d')! }; };
const rnd = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

function noiseTile(size: number, base: string, flecks: [string, number, number][], seed: number, extra?: (g: Ctx, r: () => number) => void) {
  const o = mk(size, size), g = o.g, r = rnd(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (const [col, n, sz] of flecks) { g.fillStyle = col; for (let i = 0; i < n; i++) { const x = r() * size, y = r() * size, s = sz * (0.5 + r()); g.fillRect(x, y, s, s); if (x + s > size) g.fillRect(x - size, y, s, s); if (y + s > size) g.fillRect(x, y - size, s, s); } }
  extra?.(g, r);
  return o.c;
}
const GROUND: Record<Theme, () => HTMLCanvasElement> = {
  park: () => noiseTile(256, '#3f8f3a', [['#4aa344', 900, 2], ['#357a31', 900, 2], ['#5bb553', 120, 1.5]], 3),
  city: () => noiseTile(256, '#6d7178', [['#63676e', 500, 3], ['#7a7e85', 400, 2]], 5, (g) => { g.strokeStyle = 'rgba(40,42,46,0.35)'; g.lineWidth = 1; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }),
  desert: () => noiseTile(256, '#d9b46f', [['#cda560', 700, 2], ['#e6c486', 500, 2], ['#b88f4e', 80, 2]], 7, (g) => { g.strokeStyle = 'rgba(160,120,60,0.25)'; g.lineWidth = 2; for (let y = 10; y < 256; y += 22) { g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin((x / 256) * TAU * 2 + y) * 4); g.stroke(); } }),
  snow: () => noiseTile(256, '#eef3f8', [['#dde7f0', 700, 3], ['#ffffff', 400, 2], ['#c7d5e3', 120, 2]], 9),
  night: () => noiseTile(256, '#1f242b', [['#262c34', 600, 3], ['#191d23', 600, 2]], 11, (g) => { g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }),
  gp: () => noiseTile(256, '#3e8c38', [['#469a40', 600, 2], ['#367d31', 600, 2]], 13, (g) => { g.fillStyle = 'rgba(255,255,255,0.06)'; for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 32); }),
};
const ASPHALT: Record<Theme, [string, string, string]> = {
  park: ['#4a4d53', '#41444a', '#575b61'], city: ['#3f4248', '#383b40', '#4b4f55'], desert: ['#6e665c', '#655d54', '#7b7368'], snow: ['#6f7782', '#666e78', '#cfd8e2'], night: ['#2b2e34', '#25282d', '#34383f'], gp: ['#45484e', '#3d4045', '#52565c'],
};
const DUST: Record<Theme, string> = { park: '#6b8f3a', city: '#9aa0a8', desert: '#e0c08a', snow: '#ffffff', night: '#555b66', gp: '#6b8f3a' };

export class View {
  tr: Track;
  path: Path2D;
  ground: CanvasPattern;
  asphalt: CanvasPattern;
  parts: { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; s: number }[] = [];
  light?: { c: HTMLCanvasElement; g: Ctx };
  cam = { x: 0, y: 0, z: 1 };
  shake = 0;
  constructor(tr: Track, g: Ctx) {
    this.tr = tr;
    const th = tr.def.theme;
    this.ground = g.createPattern(GROUND[th](), 'repeat')!;
    const [a, b, c] = ASPHALT[th];
    this.asphalt = g.createPattern(noiseTile(128, a, [[b, 500, 2], [c, th === 'snow' ? 160 : 260, 1.5]], 17), 'repeat')!;
    const p = new Path2D();
    tr.pts.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
    p.closePath();
    this.path = p;
  }

  effects(rc: Race) {
    const th = this.tr.def.theme;
    for (const f of rc.fx) {
      if (f.k === 'dust') for (let i = 0; i < 2; i++) this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 50 - Math.cos(f.a) * 30, vy: (Math.random() - 0.5) * 50 - Math.sin(f.a) * 30, t: 0, life: 0.9, c: DUST[th], s: 5 });
      else if (f.k === 'smoke') this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, t: 0, life: 0.8, c: th === 'snow' ? '#ffffff' : '#d0d3d8', s: 6 });
      else if (f.k === 'nitro') this.parts.push({ x: f.x, y: f.y, vx: -Math.cos(f.a) * 120 + (Math.random() - 0.5) * 30, vy: -Math.sin(f.a) * 120 + (Math.random() - 0.5) * 30, t: 0, life: 0.25, c: Math.random() < 0.5 ? '#7cc8ff' : '#ffffff', s: 4 });
      else for (let i = 0; i < 8; i++) this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, t: 0, life: 0.3, c: '#ffd166', s: 2 });
    }
    rc.fx.length = 0;
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }

  draw(g: Ctx, cw: number, ch: number, rc: Race, focus: Car, t: number, dt: number) {
    this.effects(rc);
    const tr = this.tr, th = tr.def.theme;
    // camera: look ahead of the car, zoom out a little at speed
    const sp = Math.hypot(focus.vx, focus.vy), zWant = Math.min(cw / 760, ch / 560) * (1.12 - Math.min(0.22, sp / 2600));
    const c = this.cam;
    if (!c.z || c.z === 1) { c.x = focus.x; c.y = focus.y; c.z = zWant; }
    c.z += (zWant - c.z) * Math.min(1, dt * 2);
    c.x += (focus.x + focus.vx * 0.32 - c.x) * Math.min(1, dt * 4.5);
    c.y += (focus.y + focus.vy * 0.32 - c.y) * Math.min(1, dt * 4.5);
    this.shake = Math.max(0, this.shake - dt);
    const shx = this.shake * (Math.random() - 0.5) * 10, shy = this.shake * (Math.random() - 0.5) * 10;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.setTransform(c.z, 0, 0, c.z, cw / 2 - c.x * c.z + shx, ch / 2 - c.y * c.z + shy);
    const vx0 = c.x - cw / 2 / c.z - 60, vy0 = c.y - ch / 2 / c.z - 60, vx1 = c.x + cw / 2 / c.z + 60, vy1 = c.y + ch / 2 / c.z + 60;
    g.fillStyle = this.ground; g.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
    // things lying on the ground under the road
    for (const d of tr.deco) if ((d.k === 'dune' || d.k === 'pond' || d.k === 'flowers') && d.x > vx0 - d.r && d.x < vx1 + d.r && d.y > vy0 - d.r && d.y < vy1 + d.r) deco(g, d, th, t);
    // the road: kerbs, white edge lines, asphalt and markings
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = th === 'city' || th === 'night' ? '#8a8f97' : '#f2f2f2'; g.lineWidth = tr.w + 16; g.stroke(this.path);
    if (th !== 'city' && th !== 'night') { g.strokeStyle = '#d63a3a'; g.setLineDash([16, 16]); g.stroke(this.path); g.setLineDash([]); }
    g.strokeStyle = '#ececec'; g.lineWidth = tr.w; g.stroke(this.path);
    g.strokeStyle = this.asphalt; g.lineWidth = tr.w - 6; g.stroke(this.path);
    if (th === 'city' || th === 'night' || th === 'desert') { g.strokeStyle = th === 'desert' ? 'rgba(255,220,120,0.65)' : 'rgba(255,255,255,0.55)'; g.lineWidth = 3; g.setLineDash([26, 26]); g.stroke(this.path); g.setLineDash([]); }
    for (const p of tr.ice) { g.fillStyle = 'rgba(190,230,255,0.55)'; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.8, p.x, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(p.x - p.r * 0.5, p.y + i * p.r * 0.3); g.lineTo(p.x + p.r * 0.4, p.y + i * p.r * 0.3 - 6); g.stroke(); } }
    this.startLine(g);
    // skid marks
    g.strokeStyle = th === 'snow' ? 'rgba(70,80,95,0.35)' : 'rgba(20,20,22,0.32)'; g.lineWidth = 3.2; g.lineCap = 'butt';
    g.beginPath(); for (const s of rc.skids) { if (s.x2 < vx0 || s.x2 > vx1 || s.y2 < vy0 || s.y2 > vy1) continue; g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); } g.stroke();
    // cars, then the scenery that stands up above them
    for (const car of rc.cars) drawCar(g, car, t, car === focus);
    for (const d of tr.deco) if (d.k !== 'dune' && d.k !== 'pond' && d.k !== 'flowers' && d.x > vx0 - d.r - 20 && d.x < vx1 + d.r + 20 && d.y > vy0 - d.r - 20 && d.y < vy1 + d.r + 20) deco(g, d, th, t);
    for (const l of tr.lamps) if (l.x > vx0 && l.x < vx1 && l.y > vy0 && l.y < vy1) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(l.x + 3, l.y + 3, 5, 0, TAU); g.fill(); g.fillStyle = '#8b949e'; g.beginPath(); g.arc(l.x, l.y, 4.5, 0, TAU); g.fill(); g.fillStyle = th === 'night' ? '#fff3c4' : '#c9d1d9'; g.beginPath(); g.arc(l.x, l.y, 2.5, 0, TAU); g.fill(); }
    // dust, smoke and sparks
    for (const p of this.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2.5; p.vy *= 1 - dt * 2.5;
      const k = 1 - p.t / p.life; if (k <= 0) continue;
      g.globalAlpha = k * (p.s > 3 ? 0.45 : 1); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s * (p.s > 3 ? 2 - k : 1), 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (th === 'night') this.night(g, rc, cw, ch, vx0, vy0, vx1, vy1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.minimap(g, rc, focus, cw, ch);
  }

  startLine(g: Ctx) {
    const tr = this.tr, p = tr.pts[0], w = tr.w - 6, n = Math.round(w / 9);
    g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.ty, p.tx));
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fafafa'; g.fillRect(-9 + j * 9, -w / 2 + i * (w / n), 9, w / n + 0.5); }
    g.restore();
    // grid slots
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
    for (let slot = 0; slot < 6; slot++) {
      const back = 6 + Math.floor(slot / 2) * 7, q = tr.pts[(tr.pts.length - back) % tr.pts.length], side = slot % 2 ? 1 : -1;
      const x = q.x + q.nx * side * tr.w * 0.22, y = q.y + q.ny * side * tr.w * 0.22;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(q.ty, q.tx)); g.beginPath(); g.moveTo(18, -10); g.lineTo(18, 10); g.moveTo(18, -10); g.lineTo(10, -10); g.moveTo(18, 10); g.lineTo(10, 10); g.stroke(); g.restore();
    }
  }

  night(g: Ctx, rc: Race, cw: number, ch: number, vx0: number, vy0: number, vx1: number, vy1: number) {
    if (!this.light || this.light.c.width !== cw || this.light.c.height !== ch) this.light = mk(cw, ch);
    const L = this.light.g, c = this.cam;
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over'; L.clearRect(0, 0, cw, ch);
    L.fillStyle = 'rgba(4,8,22,0.8)'; L.fillRect(0, 0, cw, ch);
    L.setTransform(c.z, 0, 0, c.z, cw / 2 - c.x * c.z, ch / 2 - c.y * c.z);
    L.globalCompositeOperation = 'destination-out';
    for (const l of this.tr.lamps) if (l.x > vx0 - 150 && l.x < vx1 + 150 && l.y > vy0 - 150 && l.y < vy1 + 150) { const gr = L.createRadialGradient(l.x, l.y, 4, l.x, l.y, 140); gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = gr; L.beginPath(); L.arc(l.x, l.y, 140, 0, TAU); L.fill(); }
    for (const car of rc.cars) {
      const fx = Math.cos(car.a), fy = Math.sin(car.a), x = car.x + fx * 12, y = car.y + fy * 12;
      const gr = L.createRadialGradient(x, y, 6, x, y, 230); gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      L.fillStyle = gr; L.beginPath(); L.moveTo(x, y); L.arc(x, y, 230, car.a - 0.42, car.a + 0.42); L.closePath(); L.fill();
      const gl = L.createRadialGradient(car.x, car.y, 2, car.x, car.y, 40); gl.addColorStop(0, 'rgba(0,0,0,0.6)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = gl; L.beginPath(); L.arc(car.x, car.y, 40, 0, TAU); L.fill();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.light.c, 0, 0); g.restore();
    // a warm glow round the lamps
    g.globalCompositeOperation = 'lighter';
    for (const l of this.tr.lamps) if (l.x > vx0 && l.x < vx1 && l.y > vy0 && l.y < vy1) { const gr = g.createRadialGradient(l.x, l.y, 2, l.x, l.y, 60); gr.addColorStop(0, 'rgba(255,200,120,0.35)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.beginPath(); g.arc(l.x, l.y, 60, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }

  minimap(g: Ctx, rc: Race, focus: Car, cw: number, ch: number) {
    const tr = this.tr, [x0, y0, x1, y1] = tr.box, mw = Math.min(170, cw * 0.28), s = mw / (x1 - x0), mh = (y1 - y0) * s, ox = cw - mw - 10, oy = ch - mh - 10;
    g.fillStyle = 'rgba(13,17,23,0.6)'; g.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
    g.strokeStyle = 'rgba(230,237,243,0.85)'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); tr.pts.forEach((p, i) => { const x = ox + (p.x - x0) * s, y = oy + (p.y - y0) * s; if (i % 3 === 0) { if (i) g.lineTo(x, y); else g.moveTo(x, y); } }); g.closePath(); g.stroke();
    for (const car of rc.cars) { g.fillStyle = car.color; g.beginPath(); g.arc(ox + (car.x - x0) * s, oy + (car.y - y0) * s, car === focus ? 4.5 : 3, 0, TAU); g.fill(); if (car === focus) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } }
  }
}

// ------------------------------------------------------------------ the cars
export function drawCar(g: Ctx, c: Car, t: number, you = false) {
  g.save(); g.translate(c.x, c.y); g.rotate(c.a);
  g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); g.ellipse(2.5, 3.5, CAR_L / 2 + 1, CAR_W / 2 + 1, 0, 0, TAU); g.fill();
  if (c.boost > 0) { const fl = g.createLinearGradient(-14, 0, -30, 0); fl.addColorStop(0, 'rgba(200,240,255,0.95)'); fl.addColorStop(1, 'rgba(60,140,255,0)'); g.fillStyle = fl; g.beginPath(); g.moveTo(-13, -4); g.lineTo(-30 - Math.random() * 8, 0); g.lineTo(-13, 4); g.closePath(); g.fill(); }
  // wheels (the front ones turn)
  g.fillStyle = '#111';
  for (const [x, y, f] of [[8.5, -7.6, 1], [8.5, 7.6, 1], [-8.5, -7.6, 0], [-8.5, 7.6, 0]] as [number, number, number][]) { g.save(); g.translate(x, y); if (f) g.rotate(c.steer * 0.45); g.fillRect(-3.4, -2, 6.8, 4); g.restore(); }
  // body
  const L = CAR_L / 2, W = CAR_W / 2;
  const body = g.createLinearGradient(0, -W, 0, W); body.addColorStop(0, shade(c.color, -0.25)); body.addColorStop(0.45, shade(c.color, 0.25)); body.addColorStop(1, shade(c.color, -0.35));
  g.fillStyle = body;
  g.beginPath(); g.moveTo(L, -W + 3); g.quadraticCurveTo(L, -W, L - 3, -W); g.lineTo(-L + 2, -W); g.quadraticCurveTo(-L, -W, -L, -W + 2); g.lineTo(-L, W - 2); g.quadraticCurveTo(-L, W, -L + 2, W); g.lineTo(L - 3, W); g.quadraticCurveTo(L, W, L, W - 3); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.8; g.stroke();
  // glass and roof
  g.fillStyle = '#16202c'; g.beginPath(); g.moveTo(6.5, -W + 2); g.lineTo(2, -W + 2.5); g.lineTo(2, W - 2.5); g.lineTo(6.5, W - 2); g.closePath(); g.fill();
  g.fillStyle = '#1d2836'; g.fillRect(-9, -W + 2.5, 3, CAR_W - 5);
  g.fillStyle = shade(c.color, 0.1); g.fillRect(-6, -W + 2.5, 8, CAR_W - 5);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-5, -W + 3, 6, 1.6);
  // number on the roof
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-2, 0, 3.4, 0, TAU); g.fill();
  g.fillStyle = '#111'; g.font = "800 5px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(c.id + 1), -2, 0.3);
  // lights
  g.fillStyle = '#fff6c2'; g.fillRect(L - 1.5, -W + 1.5, 1.5, 3); g.fillRect(L - 1.5, W - 4.5, 1.5, 3);
  g.fillStyle = c.braking ? '#ff3b3b' : '#9a1c1c'; g.fillRect(-L, -W + 1.5, 1.4, 3); g.fillRect(-L, W - 4.5, 1.4, 3);
  if (c.braking) { g.fillStyle = 'rgba(255,60,60,0.35)'; g.beginPath(); g.arc(-L - 2, -W + 3, 4, 0, TAU); g.arc(-L - 2, W - 3, 4, 0, TAU); g.fill(); }
  g.restore();
  if (you) { g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.5; g.beginPath(); g.arc(c.x, c.y, 22, 0, TAU); g.stroke(); }
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ------------------------------------------------------------------ scenery
function deco(g: Ctx, d: Deco, th: Theme, t: number) {
  const { x, y, r } = d;
  switch (d.k) {
    case 'tree': case 'bush': {
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + r * 0.3, y + r * 0.35, r, 0, TAU); g.fill();
      const n = d.k === 'tree' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = d.rot + (i * TAU) / n, ox = Math.cos(a) * r * 0.32, oy = Math.sin(a) * r * 0.32, rr = r * (d.k === 'tree' ? 0.72 : 0.9);
        const gr = g.createRadialGradient(x + ox - rr * 0.3, y + oy - rr * 0.3, 1, x + ox, y + oy, rr); gr.addColorStop(0, d.k === 'tree' ? '#5cb85c' : '#4f9a45'); gr.addColorStop(1, d.k === 'tree' ? '#1f5a22' : '#24562a');
        g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, rr, 0, TAU); g.fill();
      }
      break;
    }
    case 'pine': {
      g.fillStyle = 'rgba(40,60,90,0.25)'; g.beginPath(); g.arc(x + r * 0.35, y + r * 0.4, r, 0, TAU); g.fill();
      for (let k = 0; k < 3; k++) { const rr = r * (1 - k * 0.28); g.fillStyle = ['#1f4d2e', '#28603a', '#317346'][k]; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16 + d.rot, q = i % 2 ? rr * 0.62 : rr; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
      if (th === 'snow') { g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(x - r * 0.15, y - r * 0.15, r * 0.35, 0, TAU); g.fill(); }
      break;
    }
    case 'pond': { g.fillStyle = '#2d6f9e'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, d.rot, 0, TAU); g.fill(); g.strokeStyle = '#8fcf6a'; g.lineWidth = 4; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.2, r * 0.3, r * 0.1, d.rot, 0, TAU); g.fill(); break; }
    case 'flowers': for (let i = 0; i < 7; i++) { const a = d.rot + i * 0.9, q = (i / 7) * r; g.fillStyle = ['#ff6b9a', '#ffd166', '#ffffff', '#c084fc'][i % 4]; g.beginPath(); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, 2.2, 0, TAU); g.fill(); } break;
    case 'block': {
      const s = r * 1.4, h = 8 + d.v * 14;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - s / 2 + h * 0.6, y - s / 2 + h * 0.6, s, s);
      g.fillStyle = '#3a3f47'; g.fillRect(x - s / 2, y - s / 2, s, s);
      const roof = ['#8b949e', '#a3754a', '#6f7f99', '#9a8f80', '#7d8b6a'][Math.floor(d.v * 5)];
      g.fillStyle = roof; g.fillRect(x - s / 2 - h * 0.25, y - s / 2 - h * 0.25, s, s);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(x - s / 2 - h * 0.25 + 4, y - s / 2 - h * 0.25 + 4, s - 8, s - 8);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - s * 0.2, y - s * 0.25, s * 0.18, s * 0.14); g.fillRect(x + s * 0.08, y + s * 0.05, s * 0.14, s * 0.14);
      break;
    }
    case 'cactus': {
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(x + 5, y + 6, r * 1.6, r * 0.8, 0.6, 0, TAU); g.fill();
      g.fillStyle = '#3b7d3f'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * r * 1.3, y - r * 0.2, r * 0.45, r * 0.7, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#5aa35e'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, TAU); g.fill();
      break;
    }
    case 'rock': {
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.3, r, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r); gr.addColorStop(0, th === 'snow' ? '#ffffff' : '#b9a58a'); gr.addColorStop(1, th === 'snow' ? '#7d8a99' : '#6b5a46');
      g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 7; i++) { const a = d.rot + (i * TAU) / 7, q = r * (0.8 + ((i * 37) % 5) * 0.06); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill();
      break;
    }
    case 'dune': { const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); gr.addColorStop(0, 'rgba(240,210,150,0.8)'); gr.addColorStop(1, 'rgba(200,160,90,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 1.4, r, d.rot, 0, TAU); g.fill(); break; }
    case 'snowman': { g.fillStyle = 'rgba(60,80,110,0.2)'; g.beginPath(); g.arc(x + 4, y + 4, r, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.beginPath(); g.arc(x - r * 0.5, y - r * 0.5, r * 0.6, 0, TAU); g.fill(); g.fillStyle = '#ff8c1a'; g.fillRect(x - r * 0.5, y - r * 0.55, 3, 1.5); break; }
    case 'crate': {
      g.save(); g.translate(x, y); g.rotate(d.rot);
      const L = r * 1.8, W = r * 0.8;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-L / 2 + 5, -W / 2 + 5, L, W);
      g.fillStyle = ['#b33a3a', '#2f6fb3', '#2f8f5a', '#c07a2a', '#7a4ab3'][Math.floor(d.v * 5)]; g.fillRect(-L / 2, -W / 2, L, W);
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.2; for (let i = -L / 2 + 4; i < L / 2; i += 5) { g.beginPath(); g.moveTo(i, -W / 2); g.lineTo(i, W / 2); g.stroke(); }
      g.restore();
      break;
    }
    case 'tank': { g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x + 6, y + 6, r, 0, TAU); g.fill(); const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); gr.addColorStop(0, '#e6e9ee'); gr.addColorStop(1, '#7d8590'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.6, 0, TAU); g.stroke(); break; }
    case 'bollard': { g.fillStyle = '#e3b341'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, r * 0.4, 0, TAU); g.fill(); break; }
    case 'tyres': { for (const [ox, oy] of [[0, 0], [r * 1.6, 0], [-r * 1.6, 0]]) { const px = x + Math.cos(d.rot) * ox - Math.sin(d.rot) * oy, py = y + Math.sin(d.rot) * ox + Math.cos(d.rot) * oy; g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc(px, py, r * 0.45, 0, TAU); g.fill(); } break; }
    case 'stand': {
      g.save(); g.translate(x, y); g.rotate(d.rot);
      const L = r * 2.6, W = r * 0.75;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-L / 2 + 6, -W / 2 + 6, L, W);
      g.fillStyle = '#c9d1d9'; g.fillRect(-L / 2, -W / 2, L, W);
      for (let row = 0; row < 4; row++) for (let i = 0; i < L / 5 - 1; i++) { g.fillStyle = ['#e5534b', '#58a6ff', '#e3b341', '#3fb950', '#ffffff', '#db61a2'][(i * 7 + row * 3) % 6]; g.fillRect(-L / 2 + 3 + i * 5, -W / 2 + 3 + row * (W - 6) / 4, 3, 3); }
      g.fillStyle = '#8b949e'; g.fillRect(-L / 2, -W / 2 - 4, L, 4);
      g.restore();
      void t;
      break;
    }
  }
}
