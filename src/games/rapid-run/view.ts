/** Rapid Run — the river from above: banks and trees, water whose streaks follow the current (so you
 *  can read the eddies), rocks with their foam, slalom gates on their wire, and the kayaks. */
import { centre, flow, half, type Boat, type Race } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export class View {
  s = 20; camY = -999; camX = 0; cw = 0; ch = 0;
  streaks: { x: number; y: number; t: number }[] = [];
  drops: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  X(x: number) { return this.cw / 2 + (x - this.camX) * this.s; }
  Y(y: number) { return this.ch * 0.34 + (y - this.camY) * this.s; }

  effects(rc: Race) {
    for (const f of rc.fx) { const n = f.k === 'bump' ? 10 : 6; for (let i = 0; i < n; i++) this.drops.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, t: 0.5 }); }
    rc.fx.length = 0;
  }
  draw(g: Ctx, cw: number, ch: number, rc: Race, t: number, dt: number) {
    this.effects(rc);
    this.cw = cw; this.ch = ch; this.s = Math.max(9, Math.min(cw, ch * 1.2) / 32);
    const me = rc.boats[0], d = rc.river.def, s = this.s;
    if (this.camY < -900) { this.camY = me.y; this.camX = me.x; }
    this.camY += (me.y - this.camY) * Math.min(1, dt * 3 || 1); this.camX += (me.x - this.camX) * Math.min(1, dt * 2 || 1);
    const y0 = this.camY - (ch * 0.34) / s - 2, y1 = this.camY + (ch * 0.66) / s + 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const fr = (v: number) => v - Math.floor(v);
    // the land
    g.fillStyle = '#3f7d3a'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = 'rgba(30,70,30,0.35)';
    for (let y = Math.floor(y0 / 6) * 6; y < y1; y += 6) for (let k = -7; k <= 7; k++) { const h1 = fr(Math.sin(y * 12.9898 + k * 78.233) * 43758.5453), h2 = fr(h1 * 91.7 + k); const x = Math.round(this.camX / 7) * 7 + k * 7 + h1 * 5, yy = y + h2 * 5; g.beginPath(); g.arc(this.X(x), this.Y(yy), s * (0.8 + h2 * 1.6), 0, TAU); g.fill(); }
    // the banks: a strip of sand and stones, then the water
    const edge = (side: number, extra: number) => { const pts: [number, number][] = []; for (let y = y0; y <= y1; y += 0.8) pts.push([this.X(centre(d, y) + side * (half(d, y) + extra)), this.Y(y)]); return pts; };
    const poly = (a: [number, number][], b: [number, number][], fill: string | CanvasGradient) => { g.fillStyle = fill; g.beginPath(); a.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = b.length - 1; i >= 0; i--) g.lineTo(b[i][0], b[i][1]); g.closePath(); g.fill(); };
    poly(edge(-1, 2.6), edge(1, 2.6), '#b9a27a');
    poly(edge(-1, 0.9), edge(1, 0.9), '#8c7a5c');
    const water = g.createLinearGradient(0, 0, cw, 0); water.addColorStop(0, '#2e7f8f'); water.addColorStop(0.5, '#1d5f73'); water.addColorStop(1, '#2e7f8f');
    poly(edge(-1, 0), edge(1, 0), water);
    // stones along the bank
    g.fillStyle = '#6e6658';
    for (let y = Math.floor(y0); y < y1; y += 1.3) for (const side of [-1, 1]) { const off = half(d, y) + 0.6 + fr(y * 7.3 + side) * 1.2; g.beginPath(); g.arc(this.X(centre(d, y) + side * off), this.Y(y), s * (0.25 + fr(y * 3.1 + side) * 0.3), 0, TAU); g.fill(); }
    // streaks that drift with the current — the way to read the water
    while (this.streaks.length < 170) this.streaks.push({ x: centre(d, y0) + (Math.random() - 0.5) * 2 * half(d, y0), y: y0 + Math.random() * (y1 - y0), t: Math.random() * 2 });
    g.lineCap = 'round';
    for (const q of this.streaks) {
      const [fx, fy] = flow(rc.river, q.x, q.y), sp = Math.hypot(fx, fy);
      q.x += fx * dt; q.y += fy * dt; q.t += dt;
      const c = centre(d, q.y), h = half(d, q.y);
      if (q.y < y0 - 1 || q.y > y1 + 1 || Math.abs(q.x - c) > h || q.t > 3) { const ny = y0 + Math.random() * (y1 - y0); q.y = ny; q.x = centre(d, ny) + (Math.random() - 0.5) * 2 * half(d, ny) * 0.95; q.t = 0; continue; }
      g.strokeStyle = `rgba(255,255,255,${Math.min(0.55, 0.12 + sp * 0.1) * Math.min(1, q.t * 2, (3 - q.t) * 2)})`; g.lineWidth = Math.max(1, s * 0.08);
      g.beginPath(); g.moveTo(this.X(q.x), this.Y(q.y)); g.lineTo(this.X(q.x - fx * 0.35), this.Y(q.y - fy * 0.35)); g.stroke();
    }
    // rocks with foam
    for (const k of rc.river.rocks) {
      if (k.y < y0 - 3 || k.y > y1 + 3) continue;
      const x = this.X(k.x), y = this.Y(k.y), r = k.r * s;
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(x, y - r * 0.15, r * 1.45 + Math.sin(t * 5 + k.x) * 1.5, r * 1.3, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(x, y + r * 1.6, r * 0.7, r * 1.6, 0, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, '#b0a898'); gr.addColorStop(1, '#4f4a42');
      g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = r * (0.85 + ((i * 37 + k.x * 10) % 5) * 0.04); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill();
    }
    // the gates
    if (rc.mode === 'slalom') rc.river.gates.forEach((gt, i) => {
      if (gt.y < y0 - 2 || gt.y > y1 + 2) return;
      const c = centre(d, gt.y), h = half(d, gt.y), y = this.Y(gt.y), next = i === me.gate, done = i < me.gate;
      g.strokeStyle = 'rgba(20,20,20,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.X(c - h - 2), y - 2); g.lineTo(this.X(c + h + 2), y - 2); g.stroke();
      for (const px of [gt.x1, gt.x2]) {
        const x = this.X(px);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + 3, y + 3, s * 0.22, 0, TAU); g.fill();
        for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#ffffff' : gt.up ? '#e5534b' : '#2da44e'; g.beginPath(); g.arc(x, y, s * 0.24 * (1 - k * 0.2), 0, TAU); g.fill(); }
        g.globalAlpha = done ? 0.35 : 1;
      }
      g.globalAlpha = 1;
      if (next) { g.strokeStyle = gt.up ? 'rgba(255,123,114,0.9)' : 'rgba(126,231,135,0.9)'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(this.X(gt.x1), y); g.lineTo(this.X(gt.x2), y); g.stroke(); g.setLineDash([]); }
      g.fillStyle = done ? 'rgba(255,255,255,0.4)' : '#fff'; g.font = `800 ${Math.round(s * 0.8)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${gt.n}${gt.up ? '↑' : ''}`, this.X((gt.x1 + gt.x2) / 2), y - s * 1.1);
    });
    // the finish banner
    if (d.len > y0 && d.len < y1) { const c = centre(d, d.len), h = half(d, d.len), y = this.Y(d.len); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#111' : '#fafafa'; g.fillRect(this.X(c - h - 1) + ((this.X(c + h + 1) - this.X(c - h - 1)) * i) / 24, y - s * 0.3, (this.X(c + h + 1) - this.X(c - h - 1)) / 24 + 1, s * 0.6); } }
    // the boats
    for (const b of rc.boats) this.boat(g, b, t);
    for (const q of this.drops) { q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; g.fillStyle = `rgba(255,255,255,${Math.max(0, q.t * 1.6)})`; g.beginPath(); g.arc(this.X(q.x), this.Y(q.y), s * 0.12, 0, TAU); g.fill(); }
    this.drops = this.drops.filter((q) => q.t > 0);
    // trees overhang the banks
    for (const tr of rc.river.trees) {
      if (tr.y < y0 - 5 || tr.y > y1 + 5) continue;
      const x = this.X(tr.x), y = this.Y(tr.y), r = tr.r * s;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + r * 0.3, y + r * 0.3, r, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); gr.addColorStop(0, tr.v < 0.3 ? '#7cc36b' : '#5aa553'); gr.addColorStop(1, '#1e4d22');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  }
  boat(g: Ctx, b: Boat, t: number) {
    const s = this.s, x = this.X(b.x), y = this.Y(b.y);
    g.save(); g.translate(x, y); g.rotate(-b.a); // a = 0 points down the screen
    const L = 1.75 * s, W = 0.34 * s;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(2, 3, W * 1.1, L, 0, 0, TAU); g.fill();
    const hg = g.createLinearGradient(-W, 0, W, 0); hg.addColorStop(0, shade(b.color, -0.3)); hg.addColorStop(0.5, shade(b.color, 0.25)); hg.addColorStop(1, shade(b.color, -0.3));
    g.fillStyle = hg; g.beginPath(); g.moveTo(0, L); g.quadraticCurveTo(W * 1.4, 0, 0, -L); g.quadraticCurveTo(-W * 1.4, 0, 0, L); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#1b1f24'; g.beginPath(); g.ellipse(0, -0.05 * s, W * 0.62, W * 1.05, 0, 0, TAU); g.fill();
    // the paddle: the blade on the stroking side dips into the water
    const k = b.stroke > 0 ? Math.sin((1 - b.stroke / 0.42) * Math.PI) : 0, side = -b.side; // drawn in boat space: x is the boat's left
    const swing = (b.stroke > 0 ? (1 - b.stroke / 0.42) - 0.5 : 0) * 0.9 * side;
    g.save(); g.rotate(swing);
    g.strokeStyle = '#30363d'; g.lineWidth = Math.max(1.5, s * 0.07); g.beginPath(); g.moveTo(-1.15 * s, 0); g.lineTo(1.15 * s, 0); g.stroke();
    for (const sd of [-1, 1]) { const wet = sd === side && k > 0.2; g.fillStyle = wet ? '#0d3b46' : '#e3b341'; g.beginPath(); g.ellipse(sd * 1.15 * s, 0, s * 0.12, s * 0.3, 0, 0, TAU); g.fill(); if (wet) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(sd * 1.15 * s, s * 0.25, s * 0.18 * k, 0, TAU); g.fill(); } }
    g.restore();
    // the paddler: buoyancy vest and helmet
    g.fillStyle = '#f0883e'; g.beginPath(); g.ellipse(0, 0, W * 0.9, W * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = b.ai ? '#f0f3f6' : '#ffd33d'; g.beginPath(); g.arc(0, 0.06 * s, W * 0.5, 0, TAU); g.fill();
    g.restore();
    void t;
  }
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
