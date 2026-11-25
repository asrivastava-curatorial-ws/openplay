/** Five-a-Side — drawing: the arena with its boards, the turf and markings, the goals and nets,
 *  the players running, sliding and falling, and the ball with its shadow. In portrait the pitch is
 *  turned so that you attack up the screen. */
import { GB, GOAL, GT, PH, PW, type Match, type Pl } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export interface Kit { shirt: string; shorts: string; keeper: string; name: string }
export const KITS: Kit[] = [
  { name: 'Blue', shirt: '#2f6fda', shorts: '#f0f3f6', keeper: '#e3b341' },
  { name: 'Red', shirt: '#d93a3a', shorts: '#1f2328', keeper: '#3fb950' },
  { name: 'Green', shirt: '#2da44e', shorts: '#f0f3f6', keeper: '#bc4c00' },
  { name: 'Yellow', shirt: '#f2cc0c', shorts: '#0b3d91', keeper: '#8250df' },
  { name: 'Purple', shirt: '#8250df', shorts: '#f0f3f6', keeper: '#e3b341' },
  { name: 'Orange', shirt: '#f0883e', shorts: '#0d1117', keeper: '#58a6ff' },
];
const ADS = ['OPENPLAY', 'GPL-3.0', 'FOSS', 'TAURI', 'PREACT', 'FIVE-A-SIDE'];

export class View {
  portrait = false;
  s = 1;
  ox = 0;
  oy = 0;
  shake = 0;
  confetti: { x: number; y: number; vx: number; vy: number; c: string; t: number; r: number }[] = [];
  ripple = 0;
  rippleX = 0;
  /** world → screen */
  fit(cw: number, ch: number) {
    const M = 60;
    this.portrait = ch > cw * 1.15;
    const ww = this.portrait ? PH : PW, wh = this.portrait ? PW : PH;
    this.s = Math.min(cw / (ww + M), ch / (wh + M));
    this.ox = (cw - ww * this.s) / 2; this.oy = (ch - wh * this.s) / 2;
  }
  /** a direction on the screen to a direction on the pitch */
  toWorld(dx: number, dy: number): [number, number] { return this.portrait ? [-dy, dx] : [dx, dy]; }
  goal(team: number, kits: [Kit, Kit]) {
    const c = kits[team].shirt;
    for (let i = 0; i < 90; i++) this.confetti.push({ x: team === 0 ? PW - 40 : 40, y: PH / 2 + (Math.random() - 0.5) * 120, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, c: i % 3 ? c : '#ffffff', t: 1.6 + Math.random(), r: Math.random() * TAU });
    this.ripple = 1; this.rippleX = team === 0 ? PW : 0; this.shake = 0.35;
  }

  draw(g: Ctx, cw: number, ch: number, m: Match, kits: [Kit, Kit], t: number, dt: number) {
    this.fit(cw, ch);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#15191f'; g.fillRect(0, 0, cw, ch);
    this.shake = Math.max(0, this.shake - dt);
    const sx = (Math.random() - 0.5) * this.shake * 10, sy = (Math.random() - 0.5) * this.shake * 10;
    // place the pitch: landscape as it is, portrait turned so team 0 attacks upwards
    if (this.portrait) g.setTransform(0, -this.s, this.s, 0, this.ox + sx, this.oy + PW * this.s + sy);
    else g.setTransform(this.s, 0, 0, this.s, this.ox + sx, this.oy + sy);
    this.pitch(g);
    // goals behind the players near them, nets drawn over the ball once it is in
    this.goalFrame(g, 0, t); this.goalFrame(g, PW, t);
    const order = [...m.pl].sort((a, b) => (this.portrait ? b.x - a.x : a.y - b.y));
    const b = m.ball;
    // the ball's shadow, then players and the ball in depth order
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(b.x + b.z * 0.35, b.y + b.z * 0.55, 4.2, 3, 0, 0, TAU); g.fill();
    let ballDone = false;
    for (const p of order) {
      if (!ballDone && (this.portrait ? b.x > p.x : b.y < p.y)) { this.ball(g, m); ballDone = true; }
      this.player(g, p, m, kits, t);
    }
    if (!ballDone) this.ball(g, m);
    this.nets(g, m, t, dt);
    // markers for the players people control
    for (const team of [0, 1]) if (m.humans[team] && m.phase !== 'over') {
      const p = m.pl[m.ctrl[team]], col = team === 0 ? '#ffe066' : '#7ee787';
      g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.ellipse(p.x, p.y + 2, 12, 9, 0, 0, TAU); g.stroke();
      this.upright(g, p.x, p.y, (q) => { q.fillStyle = col; q.beginPath(); q.moveTo(-5, -26); q.lineTo(5, -26); q.lineTo(0, -19); q.closePath(); q.fill(); });
      const c = m.charge[team];
      if (c > 0) this.upright(g, p.x, p.y, (q) => { q.fillStyle = 'rgba(0,0,0,0.6)'; q.fillRect(-12, 14, 24, 5); q.fillStyle = c > 0.8 ? '#ff7b72' : '#ffe066'; q.fillRect(-11, 15, 22 * c, 3); });
    }
    // confetti after a goal
    for (const c of this.confetti) { c.t -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 1 - dt * 1.5; c.vy *= 1 - dt * 1.5; c.r += dt * 8; g.fillStyle = c.c; g.save(); g.translate(c.x, c.y); g.rotate(c.r); g.fillRect(-2, -1, 4, 2); g.restore(); }
    this.confetti = this.confetti.filter((c) => c.t > 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** draw something the right way up on screen at a pitch position */
  upright(g: Ctx, x: number, y: number, f: (g: Ctx) => void) {
    g.save(); g.translate(x, y); if (this.portrait) g.rotate(Math.PI / 2); f(g); g.restore();
  }

  pitch(g: Ctx) {
    // the boards round the pitch, with adverts
    g.fillStyle = '#0d1117'; g.fillRect(-34, -30, PW + 68, PH + 60);
    const board = (x: number, y: number, w: number, h: number, i: number, vertical: boolean) => {
      g.fillStyle = i % 2 ? '#1f6feb' : '#f0f3f6'; g.fillRect(x, y, w, h);
      g.save(); g.translate(x + w / 2, y + h / 2); if (vertical) g.rotate(Math.PI / 2);
      g.fillStyle = i % 2 ? '#ffffff' : '#1f6feb'; g.font = "800 9px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ADS[i % ADS.length], 0, 0.5); g.restore();
    };
    const n = 8, bw = PW / n;
    for (let i = 0; i < n; i++) { board(i * bw, -16, bw, 14, i, false); board(i * bw, PH + 2, bw, 14, i + 3, false); }
    for (const [x, sd] of [[-16, 0], [PW + 2, 1]] as [number, number][]) { board(x, 0, 14, GT - 4, sd * 2, true); board(x, GB + 4, 14, PH - GB - 4, sd * 2 + 1, true); }
    // turf with mowing stripes
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2f8a3a' : '#349640'; g.fillRect((i * PW) / 16, 0, PW / 16 + 0.5, PH); }
    const vg = g.createRadialGradient(PW / 2, PH / 2, 60, PW / 2, PH / 2, PW * 0.7); vg.addColorStop(0, 'rgba(255,255,255,0.06)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)'); g.fillStyle = vg; g.fillRect(0, 0, PW, PH);
    // markings
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
    g.strokeRect(1, 1, PW - 2, PH - 2);
    g.beginPath(); g.moveTo(PW / 2, 0); g.lineTo(PW / 2, PH); g.stroke();
    g.beginPath(); g.arc(PW / 2, PH / 2, 48, 0, TAU); g.stroke();
    g.fillStyle = '#fff';
    for (const [x, r] of [[PW / 2, 3]] as [number, number][]) { g.beginPath(); g.arc(x, PH / 2, r, 0, TAU); g.fill(); }
    for (const [gx, d] of [[0, 1], [PW, -1]] as [number, number][]) {
      // the futsal penalty area: quarter circles from each post joined by a straight line
      g.beginPath(); g.arc(gx, GT + 12, 92, d > 0 ? -Math.PI / 2 : Math.PI, d > 0 ? 0 : -Math.PI / 2); g.stroke();
      g.beginPath(); g.moveTo(gx + d * 92, GT + 12); g.lineTo(gx + d * 92, GB - 12); g.stroke();
      g.beginPath(); g.arc(gx, GB - 12, 92, d > 0 ? 0 : Math.PI / 2, d > 0 ? Math.PI / 2 : Math.PI); g.stroke();
      for (const off of [62, 104]) { g.beginPath(); g.arc(gx + d * off, PH / 2, 2.4, 0, TAU); g.fill(); }
    }
  }
  goalFrame(g: Ctx, gx: number, t: number) {
    const d = gx === 0 ? -1 : 1, depth = 22;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(gx + (d < 0 ? -depth : 0), GT, depth, GOAL);
    void t;
  }
  nets(g: Ctx, m: Match, t: number, dt: number) {
    this.ripple = Math.max(0, this.ripple - dt * 0.8);
    for (const gx of [0, PW]) {
      const d = gx === 0 ? -1 : 1, depth = 22, rip = this.rippleX === gx ? this.ripple : 0;
      g.strokeStyle = 'rgba(235,240,245,0.55)'; g.lineWidth = 0.8;
      g.beginPath();
      for (let i = 0; i <= 10; i++) { const y = GT + (i * GOAL) / 10; const bulge = rip * Math.sin(t * 20 + i) * 4; g.moveTo(gx, y); g.lineTo(gx + d * (depth + bulge), y); }
      for (let k = 0; k <= 4; k++) { const x = gx + d * (k * depth) / 4; g.moveTo(x, GT); g.lineTo(x, GB); }
      g.stroke();
      // the frame: posts and bar seen from above
      g.fillStyle = '#ffffff'; g.fillRect(gx - 2, GT - 3, 4, 4); g.fillRect(gx - 2, GB - 1, 4, 4);
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(gx, GT); g.lineTo(gx, GB); g.stroke();
      g.strokeStyle = '#c9d1d9'; g.lineWidth = 2; g.beginPath(); g.moveTo(gx, GT); g.lineTo(gx + d * depth, GT + 3); g.lineTo(gx + d * depth, GB - 3); g.lineTo(gx, GB); g.stroke();
    }
    void m;
  }

  ball(g: Ctx, m: Match) {
    const b = m.ball, r = 4.2 * (1 + b.z / 70);
    g.save(); g.translate(b.x, b.y - b.z * 0.25);
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.35, 0.5, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c8ccd2');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.fillStyle = '#1f2328';
    for (let i = 0; i < 3; i++) { const a = b.spin + (i * TAU) / 3; g.beginPath(); g.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.28, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.6; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    g.restore();
  }

  player(g: Ctx, p: Pl, m: Match, kits: [Kit, Kit], t: number) {
    const kit = kits[p.team], shirt = p.role === 0 ? kit.keeper : kit.shirt, sp = Math.hypot(p.vx, p.vy);
    const ang = Math.atan2(p.fy, p.fx);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(p.x + 2, p.y + 3, 9, 6, 0, 0, TAU); g.fill();
    g.save(); g.translate(p.x, p.y); g.rotate(ang);
    if (p.down > 0) {
      // flat on the turf
      g.rotate(Math.PI / 2);
      g.fillStyle = '#222'; g.fillRect(-12, -3, 6, 6);
      g.fillStyle = kit.shorts; g.fillRect(-7, -4, 5, 8);
      g.fillStyle = shirt; g.fillRect(-2, -5, 9, 10);
      g.fillStyle = '#e0b48a'; g.beginPath(); g.arc(10, 0, 4, 0, TAU); g.fill();
    } else if (p.slide > 0) {
      g.fillStyle = '#e0b48a'; g.fillRect(4, -4, 10, 2.4); g.fillRect(2, 2, 8, 2.4);
      g.fillStyle = '#111'; g.fillRect(13, -4.5, 3, 3.4);
      g.fillStyle = kit.shorts; g.fillRect(-2, -5, 7, 10);
      g.fillStyle = shirt; g.beginPath(); g.ellipse(-6, 0, 6, 6.5, 0, 0, TAU); g.fill();
      g.fillStyle = '#e0b48a'; g.beginPath(); g.arc(-12, 0, 4, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 3; i++) g.fillRect(-18 - i * 5, -3 + i * 2, 4, 1.5);
    } else {
      // legs swing forwards and back as he runs
      const ph = Math.sin(t * 15 + p.id), stride = Math.min(1, sp / 90) * 5;
      g.fillStyle = '#e0b48a';
      g.fillRect(-1 + ph * stride, -4.5, 6, 2.6); g.fillRect(-1 - ph * stride, 1.9, 6, 2.6);
      g.fillStyle = '#111'; g.fillRect(4 + ph * stride, -4.8, 2.6, 3.2); g.fillRect(4 - ph * stride, 1.6, 2.6, 3.2);
      g.fillStyle = kit.shorts; g.beginPath(); g.ellipse(0, 0, 4, 5.4, 0, 0, TAU); g.fill();
      // arms
      g.fillStyle = p.role === 0 ? '#f0f3f6' : '#e0b48a';
      g.beginPath(); g.arc(-ph * 2.2, -7.4, 2.2, 0, TAU); g.arc(ph * 2.2, 7.4, 2.2, 0, TAU); g.fill();
      // shirt (shoulders) and head
      const sg = g.createLinearGradient(0, -7, 0, 7); sg.addColorStop(0, shade(shirt, 0.2)); sg.addColorStop(1, shade(shirt, -0.25));
      g.fillStyle = sg; g.beginPath(); g.ellipse(-1, 0, 5, 7.6, 0, 0, TAU); g.fill();
      g.fillStyle = '#e0b48a'; g.beginPath(); g.arc(0.5, 0, 3.6, 0, TAU); g.fill();
      g.fillStyle = ['#2b1d14', '#5a3b22', '#111111', '#d9b25f'][p.id % 4]; g.beginPath(); g.arc(-0.6, 0, 3.6, Math.PI * 0.55, Math.PI * 1.45); g.fill();
    }
    g.restore();
    // the shirt number of the player you control
    if (m.humans[p.team] && m.ctrl[p.team] === p.id && p.down <= 0) this.upright(g, p.x, p.y, (q) => { q.font = "800 8px 'JetBrains Mono', monospace"; q.textAlign = 'center'; q.fillStyle = '#000'; q.fillText(String(p.num), 0.6, -12.4); q.fillStyle = '#fff'; q.fillText(String(p.num), 0, -13); });
  }
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
