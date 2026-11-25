/** Ace Tennis — a broadcast-style view from behind your baseline: the stadium, the court in
 *  perspective with its lines and net, both players with their swings, and the ball and its shadow. */
import { HL, HW, NET, SVC, type Game, type Pl, type Surface } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2, DW = 5.485;
const COL: Record<Surface, { court: string; out: string; line: string }> = { hard: { court: '#2f5f9e', out: '#3f7d55', line: '#f4f6f8' }, clay: { court: '#c8643c', out: '#b8582f', line: '#f7f2ea' }, grass: { court: '#4f9a45', out: '#4a8f41', line: '#f7faf5' } };
export const KITS = [{ shirt: '#f0f3f6', shorts: '#1f2328', skin: '#e0b48a', band: '#e5534b' }, { shirt: '#ffd33d', shorts: '#0b3d91', skin: '#c68b5e', band: '#2f6fda' }];

export class View {
  cam = { x: 0, y: -HL - 9.5, z: 6.4 };
  f = [0, 0, 0]; u = [0, 0, 0]; F = 500; cx = 0; cy = 0;
  calls: { text: string; t: number }[] = [];
  crowd: { x: number; y: number; c: string; p: number }[] = [];
  constructor() { let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 260; i++) this.crowd.push({ x: rnd(), y: rnd(), c: ['#e5534b', '#58a6ff', '#e3b341', '#f0f3f6', '#3fb950', '#db61a2', '#8b949e'][Math.floor(rnd() * 7)], p: rnd() * TAU }); }
  call(text: string) { this.calls.push({ text, t: 1.5 }); }
  /** world → screen; returns [x, y, pixels per metre] */
  P(x: number, y: number, z: number): [number, number, number] {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const zc = dy * this.f[1] + dz * this.f[2], yc = dy * this.u[1] + dz * this.u[2];
    const k = this.F / Math.max(0.5, zc);
    return [this.cx + dx * k, this.cy - yc * k, k];
  }
  setup(cw: number, ch: number) {
    const ty = 1.6, fy = ty - this.cam.y, fz = -this.cam.z, l = Math.hypot(fy, fz);
    this.f = [0, fy / l, fz / l]; this.u = [0, -this.f[2], this.f[1]];
    this.cx = cw / 2; this.cy = ch / 2; this.F = 1;
    const near = this.P(DW + 0.6, -HL, 0), far = this.P(0, HL + 1.5, 0);
    const Fw = (cw * (ch > cw * 1.2 ? 0.64 : 0.47)) / ((near[0] - this.cx) || 1), Fh = (ch * 0.84) / ((near[1] - far[1]) || 1);
    this.F = Math.min(Fw, Fh);
    const n2 = this.P(0, -HL - 1.2, 0), f2 = this.P(0, HL + 2.5, 2);
    this.cy += ch / 2 - (n2[1] + f2[1]) / 2;
  }
  quad(g: Ctx, pts: [number, number, number][], fill: string) {
    g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y, z], i) => { const p = this.P(x, y, z); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
  }
  line(g: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, col: string) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
    this.quad(g, [[x1 + nx, y1 + ny, 0], [x2 + nx, y2 + ny, 0], [x2 - nx, y2 - ny, 0], [x1 - nx, y1 - ny, 0]], col);
  }

  draw(g: Ctx, cw: number, ch: number, m: Game, t: number, dt: number) {
    this.setup(cw, ch);
    const c = COL[m.surf];
    g.setTransform(1, 0, 0, 1, 0, 0);
    // the stadium behind the far end
    const wallBase = this.P(0, HL + 6.5, 0)[1], wallTop = this.P(0, HL + 6.5, 1.3)[1];
    const sky = g.createLinearGradient(0, 0, 0, wallTop); sky.addColorStop(0, '#0d1b2e'); sky.addColorStop(1, '#22324a');
    g.fillStyle = sky; g.fillRect(0, 0, cw, wallBase + 2);
    const standH = Math.max(20, wallTop * 0.95);
    for (const q of this.crowd) { const x = q.x * cw, y = wallTop - 4 - q.y * standH * 0.9; const s = 2 + (1 - q.y) * 3; g.fillStyle = q.c; g.fillRect(x - s / 2, y + Math.sin(t * 2 + q.p) * (m.phase === 'point' ? 2 : 0.4), s, s * 1.3); g.fillStyle = '#d9a47a'; g.fillRect(x - s / 3, y - s * 0.6, s * 0.66, s * 0.6); }
    g.fillStyle = '#123524'; g.fillRect(0, wallTop, cw, wallBase - wallTop + 1);
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `800 ${Math.max(9, (wallBase - wallTop) * 0.5)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('OPENPLAY  ·  ACE TENNIS  ·  OPENPLAY', cw / 2, (wallBase + wallTop) / 2);
    // the ground, the court and its lines
    this.quad(g, [[-60, -HL - 9, 0], [60, -HL - 9, 0], [60, HL + 6.5, 0], [-60, HL + 6.5, 0]], c.out);
    this.quad(g, [[-DW, -HL, 0], [DW, -HL, 0], [DW, HL, 0], [-DW, HL, 0]], c.court);
    if (m.surf === 'grass') for (let i = 0; i < 12; i++) if (i % 2) this.quad(g, [[-DW, -HL + i * (HL / 6), 0], [DW, -HL + i * (HL / 6), 0], [DW, -HL + (i + 1) * (HL / 6), 0], [-DW, -HL + (i + 1) * (HL / 6), 0]], 'rgba(255,255,255,0.06)');
    const w = 0.06, L = c.line;
    for (const sy of [-1, 1]) { this.line(g, -DW, sy * HL, DW, sy * HL, w * 1.4, L); this.line(g, -HW, sy * SVC, HW, sy * SVC, w, L); this.line(g, 0, sy * (HL - 0.15), 0, sy * HL, w, L); }
    for (const sx of [-1, 1]) { this.line(g, sx * DW, -HL, sx * DW, HL, w, L); this.line(g, sx * HW, -HL, sx * HW, HL, w, L); }
    this.line(g, 0, -SVC, 0, SVC, w, L);
    // the far player and the ball if they are beyond the net, then the net, then the near side
    const b = m.b, shadow = this.P(b.x, b.y, 0);
    const drawBall = () => {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(shadow[0], shadow[1], Math.max(2, 0.05 * shadow[2]), Math.max(1, 0.02 * shadow[2]), 0, 0, TAU); g.fill();
      if (b.trail.length > 2 && b.live) { g.strokeStyle = 'rgba(230,255,120,0.35)'; g.lineWidth = Math.max(1.5, 0.04 * shadow[2]); g.beginPath(); b.trail.forEach(([x, y, z], i) => { const p = this.P(x, y, z); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }
      const p = this.P(b.x, b.y, b.z), r = Math.max(2.6, 0.045 * p[2]);
      const gr = g.createRadialGradient(p[0] - r * 0.3, p[1] - r * 0.3, 0.5, p[0], p[1], r); gr.addColorStop(0, '#f6ffb0'); gr.addColorStop(1, '#b8d22a');
      g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fill();
    };
    const far = m.p.find((p) => p.y > 0)!, near = m.p.find((p) => p.y < 0)!;
    if (b.y > 0) drawBall();
    this.player(g, far, m, t, false);
    this.net(g);
    if (b.y <= 0) drawBall();
    this.player(g, near, m, t, true);
    // calls
    for (const q of this.calls) {
      q.t -= dt; g.globalAlpha = Math.min(1, q.t * 2);
      g.font = `900 ${Math.round(Math.min(cw, ch) * 0.075)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#000'; g.fillText(q.text, cw / 2 + 3, ch * 0.42 + 3); g.fillStyle = q.text === 'FAULT' || q.text === 'OUT' || q.text === 'NET' || q.text === 'DOUBLE FAULT' ? '#ff7b72' : '#ffe066'; g.fillText(q.text, cw / 2, ch * 0.42);
      g.globalAlpha = 1;
    }
    this.calls = this.calls.filter((q) => q.t > 0);
  }
  net(g: Ctx) {
    const pl = 6.4;
    // the mesh, the tape and the posts
    g.fillStyle = 'rgba(15,20,25,0.45)'; g.beginPath(); [[-pl, 0], [pl, 0], [pl, 1.07], [0, NET], [-pl, 1.07]].forEach(([x, z], i) => { const p = this.P(x, 0, z); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(230,235,240,0.25)'; g.lineWidth = 1;
    for (let i = -16; i <= 16; i++) { const x = (i / 16) * pl, top = 1.07 - (1.07 - NET) * (1 - Math.abs(x) / pl), a = this.P(x, 0, 0), b2 = this.P(x, 0, top); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b2[0], b2[1]); g.stroke(); }
    for (let k = 1; k < 6; k++) { const z = (k / 6) * NET, a = this.P(-pl, 0, z), b2 = this.P(pl, 0, z); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b2[0], b2[1]); g.stroke(); }
    const a = this.P(-pl, 0, 1.07), mid = this.P(0, 0, NET), b2 = this.P(pl, 0, 1.07);
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, 0.07 * mid[2]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(mid[0], mid[1]); g.lineTo(b2[0], b2[1]); g.stroke();
    for (const x of [-pl, pl]) { const p0 = this.P(x, 0, 0), p1 = this.P(x, 0, 1.1); g.strokeStyle = '#30363d'; g.lineWidth = Math.max(2, 0.1 * p0[2]); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); }
  }
  player(g: Ctx, p: Pl, m: Game, t: number, back: boolean) {
    const [x, y, k] = this.P(p.x, p.y, 0), kit = KITS[p.end], H = 1.85 * k;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x, y, 0.45 * k, 0.15 * k, 0, 0, TAU); g.fill();
    const run = Math.hypot(p.vx, p.vy) > 0.6, ph = run ? Math.sin(t * 12 + p.end) : 0;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs
    for (const sd of [-1, 1]) { g.strokeStyle = kit.skin; g.lineWidth = 0.13 * k; g.beginPath(); g.moveTo(x + sd * 0.1 * k, y - H * 0.5); g.lineTo(x + sd * (0.14 + ph * 0.1 * sd) * k, y - 0.04 * k); g.stroke(); g.fillStyle = '#f0f3f6'; g.fillRect(x + sd * (0.14 + ph * 0.1 * sd) * k - 0.08 * k, y - 0.07 * k, 0.16 * k, 0.08 * k); }
    g.fillStyle = kit.shorts; g.fillRect(x - 0.19 * k, y - H * 0.56, 0.38 * k, 0.24 * k);
    g.fillStyle = kit.shirt; g.beginPath(); g.moveTo(x - 0.22 * k, y - H * 0.53); g.lineTo(x + 0.22 * k, y - H * 0.53); g.lineTo(x + 0.25 * k, y - H * 0.78); g.lineTo(x - 0.25 * k, y - H * 0.78); g.closePath(); g.fill();
    // the racket arm: ready, swinging forehand / backhand, or serving
    const serving = m.phase === 'toss' && m.server === p.end;
    const sw = p.swing > 0 ? 1 - p.swing / 0.32 : 0, side = p.side * (back ? 1 : -1);
    const sh: [number, number] = [x + side * 0.22 * k, y - H * 0.77];
    let hand: [number, number];
    if (serving && m.b.vz !== 0) hand = [sh[0] + side * 0.1 * k, sh[1] - 0.55 * k];
    else if (p.swing > 0 && m.b.z > 1.7 && !back) hand = [sh[0] + side * (0.4 - sw * 0.6) * k, sh[1] - (0.6 - sw * 0.5) * k];
    else if (p.swing > 0) { const a = -1.6 + sw * 3.0; hand = [sh[0] + side * Math.cos(a) * 0.55 * k, sh[1] + Math.sin(a) * 0.25 * k + 0.12 * k]; }
    else hand = [sh[0] + side * 0.3 * k, sh[1] + 0.25 * k];
    g.strokeStyle = kit.skin; g.lineWidth = 0.09 * k; g.beginPath(); g.moveTo(...sh); g.lineTo(...hand); g.stroke();
    const ang = Math.atan2(hand[1] - sh[1], hand[0] - sh[0]), rh: [number, number] = [hand[0] + Math.cos(ang) * 0.5 * k, hand[1] + Math.sin(ang) * 0.5 * k];
    g.strokeStyle = '#30363d'; g.lineWidth = 0.035 * k; g.beginPath(); g.moveTo(...hand); g.lineTo(...rh); g.stroke();
    g.save(); g.translate(...rh); g.rotate(ang); g.fillStyle = 'rgba(255,255,255,0.2)'; g.strokeStyle = kit.band; g.lineWidth = 0.035 * k; g.beginPath(); g.ellipse(0.1 * k, 0, 0.15 * k, 0.11 * k, 0, 0, TAU); g.fill(); g.stroke(); g.restore();
    // the other arm (it throws the toss)
    const toss: [number, number] = serving ? [x - side * 0.2 * k, y - H - 0.3 * k] : [x - side * 0.32 * k, y - H * 0.6];
    g.strokeStyle = kit.skin; g.lineWidth = 0.09 * k; g.beginPath(); g.moveTo(x - side * 0.22 * k, y - H * 0.77); g.lineTo(...toss); g.stroke();
    // head
    g.fillStyle = kit.skin; g.beginPath(); g.arc(x, y - H * 0.88, 0.13 * k, 0, TAU); g.fill();
    g.fillStyle = back ? '#2b1d14' : '#2b1d14'; g.beginPath(); g.arc(x, y - H * 0.9, 0.135 * k, back ? 0 : Math.PI, back ? TAU : TAU); g.fill();
    g.fillStyle = kit.band; g.fillRect(x - 0.13 * k, y - H * 0.92, 0.26 * k, 0.04 * k);
  }
}
