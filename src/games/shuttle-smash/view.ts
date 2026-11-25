/** Shuttle Smash — the side view: a sports hall with a crowd, the court and net, two players who
 *  run, jump and swing, and the shuttle with its feathers turned into the flight. */
import { HALF, NET, type Game, type Player } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const KITS = [{ shirt: '#2f6fda', shorts: '#0d1117', skin: '#e0b48a', hair: '#2b1d14' }, { shirt: '#e5534b', shorts: '#f0f3f6', skin: '#c68b5e', hair: '#111111' }];

export class View {
  s = 40; ox = 0; floor = 0;
  crowd: { x: number; y: number; c: string; b: number }[] = [];
  calls: { text: string; x: number; y: number; t: number }[] = [];
  constructor() {
    let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 70; i++) this.crowd.push({ x: (i + rnd() * 0.6) / 70, y: row, c: ['#e5534b', '#58a6ff', '#e3b341', '#3fb950', '#f0f3f6', '#db61a2', '#8b949e', '#f0883e'][Math.floor(rnd() * 8)], b: rnd() * TAU });
  }
  call(text: string, x: number) { this.calls.push({ text, x, y: 0.4, t: 1.4 }); }
  X(x: number) { return this.ox + x * this.s; }
  Y(y: number) { return this.floor - y * this.s; }

  draw(g: Ctx, cw: number, ch: number, m: Game, t: number, dt: number) {
    this.s = Math.min(cw / 16.2, ch / 7.6); this.ox = cw / 2; this.floor = Math.min(ch - 0.7 * this.s, ch / 2 + 2.9 * this.s);
    const s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // the hall: wall, crowd stand, banners and lights
    const wall = g.createLinearGradient(0, 0, 0, this.floor); wall.addColorStop(0, '#0b1020'); wall.addColorStop(1, '#1b2338');
    g.fillStyle = wall; g.fillRect(0, 0, cw, ch);
    const standTop = this.floor - 6.4 * s, rowH = 0.42 * s;
    for (const c of this.crowd) {
      const x = c.x * cw, y = standTop + c.y * rowH + Math.sin(t * 3 + c.b) * (m.phase === 'point' ? 3 : 0.6);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 0.1 * s, y + 0.05 * s, 0.2 * s, 0.3 * s);
      g.fillStyle = c.c; g.fillRect(x - 0.09 * s, y + 0.1 * s, 0.18 * s, 0.24 * s);
      g.fillStyle = '#d9a47a'; g.beginPath(); g.arc(x, y + 0.04 * s, 0.07 * s, 0, TAU); g.fill();
    }
    g.fillStyle = '#10182b'; g.fillRect(0, standTop + 5 * rowH, cw, this.floor - standTop - 5 * rowH - 0.5 * s);
    const ads = ['OPENPLAY', 'SMASH!', 'FOSS', 'GPL-3.0'];
    const bw = cw / 4;
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#1f6feb' : '#f0f3f6'; g.fillRect(i * bw, this.floor - 0.95 * s, bw, 0.5 * s); g.fillStyle = i % 2 ? '#fff' : '#1f6feb'; g.font = `800 ${Math.round(0.28 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ads[i], i * bw + bw / 2, this.floor - 0.7 * s); }
    for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5) * cw, gr = g.createRadialGradient(x, 0, 2, x, 0, 2.6 * s); gr.addColorStop(0, 'rgba(255,250,230,0.35)'); gr.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = gr; g.fillRect(x - 2.6 * s, 0, 5.2 * s, 2.6 * s); }
    // the floor: wood round a green court seen slightly from above
    const back = this.floor - 0.42 * s, front = this.floor + 0.42 * s;
    g.fillStyle = '#9c6b45'; g.fillRect(0, back - 0.1 * s, cw, ch - back);
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < cw; x += 0.9 * s) g.fillRect(x, back - 0.1 * s, 1, ch);
    g.fillStyle = '#2f7d4a'; g.beginPath(); g.moveTo(this.X(-HALF) + 0.25 * s, back); g.lineTo(this.X(HALF) - 0.25 * s, back); g.lineTo(this.X(HALF) + 0.25 * s, front); g.lineTo(this.X(-HALF) - 0.25 * s, front); g.closePath(); g.fill();
    g.strokeStyle = '#f0f3f6'; g.lineWidth = Math.max(1.5, 0.05 * s); g.stroke();
    for (const x of [-1.98, 1.98, 0]) { g.beginPath(); g.moveTo(this.X(x) + (x === 0 ? 0 : -Math.sign(x) * 0.06 * s), back); g.lineTo(this.X(x) + (x === 0 ? 0 : Math.sign(x) * 0.06 * s), front); g.stroke(); }
    // shadows
    const sh = m.s;
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (const p of m.p) { g.beginPath(); g.ellipse(this.X(p.x), this.floor + 0.04 * s, (0.38 - Math.min(0.15, p.y * 0.2)) * s, 0.09 * s, 0, 0, TAU); g.fill(); }
    if (sh.live || m.phase === 'serve') { g.beginPath(); g.ellipse(this.X(sh.x), this.floor + 0.04 * s, 0.09 * s, 0.03 * s, 0, 0, TAU); g.fill(); }
    // the back post, the players, the net and the front post
    this.post(g, back);
    for (const [i, p] of m.p.entries()) this.player(g, p, KITS[i], m, t);
    this.net(g, back, front);
    // the shuttle and its trail
    if (sh.trail.length > 2 && Math.hypot(sh.vx, sh.vy) > 12) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.05 * s; g.beginPath(); sh.trail.forEach(([x, y], k) => (k ? g.lineTo(this.X(x), this.Y(y)) : g.moveTo(this.X(x), this.Y(y)))); g.stroke(); }
    this.shuttle(g, sh.x, sh.y, sh.live ? Math.atan2(-sh.vy, sh.vx) : -Math.PI / 2);
    // line calls
    for (const c of this.calls) { c.t -= dt; c.y += dt * 0.4; g.globalAlpha = Math.min(1, c.t * 2); g.font = `900 ${Math.round(0.5 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(c.text, this.X(c.x) + 2, this.Y(c.y + 1.2) + 2); g.fillStyle = c.text === 'IN' ? '#7ee787' : '#ff7b72'; g.fillText(c.text, this.X(c.x), this.Y(c.y + 1.2)); g.globalAlpha = 1; }
    this.calls = this.calls.filter((c) => c.t > 0);
  }
  post(g: Ctx, y: number) { const s = this.s; g.fillStyle = '#c9d1d9'; g.fillRect(this.X(0) - 0.035 * s, y - NET * s, 0.07 * s, NET * s); }
  net(g: Ctx, back: number, front: number) {
    const s = this.s, x = this.X(0), top = NET * s;
    g.fillStyle = 'rgba(20,24,30,0.35)'; g.beginPath(); g.moveTo(x - 0.06 * s, back - top); g.lineTo(x + 0.06 * s, front - top); g.lineTo(x + 0.06 * s, front - top + 0.76 * s); g.lineTo(x - 0.06 * s, back - top + 0.76 * s); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(230,235,240,0.5)'; g.lineWidth = 1;
    for (let k = 0; k <= 8; k++) { const u = k / 8; g.beginPath(); g.moveTo(x - 0.06 * s + u * 0.12 * s, back - top + u * (front - back)); g.lineTo(x - 0.06 * s + u * 0.12 * s, back - top + u * (front - back) + 0.76 * s); g.stroke(); }
    for (let k = 0; k <= 5; k++) { const dy = (k / 5) * 0.76 * s; g.beginPath(); g.moveTo(x - 0.06 * s, back - top + dy); g.lineTo(x + 0.06 * s, front - top + dy); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, 0.06 * s); g.beginPath(); g.moveTo(x - 0.06 * s, back - top); g.lineTo(x + 0.06 * s, front - top); g.stroke();
    g.fillStyle = '#e6edf3'; g.fillRect(x + 0.04 * s, front - top, 0.08 * s, top);
  }
  shuttle(g: Ctx, x: number, y: number, a: number) {
    const s = this.s, k = Math.max(0.16, 0.13) * s;
    g.save(); g.translate(this.X(x), this.Y(y)); g.rotate(a);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = 'rgba(120,130,140,0.9)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -k * 0.35); g.lineTo(-k * 1.6, -k * 0.85); g.lineTo(-k * 1.6, k * 0.85); g.lineTo(0, k * 0.35); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); for (let i = -2; i <= 2; i++) { g.moveTo(0, i * k * 0.12); g.lineTo(-k * 1.6, i * k * 0.4); } g.stroke();
    g.fillStyle = '#f5f0e6'; g.beginPath(); g.arc(k * 0.15, 0, k * 0.42, 0, TAU); g.fill(); g.strokeStyle = '#b09060'; g.stroke();
    g.restore();
  }
  player(g: Ctx, p: Player, kit: typeof KITS[0], m: Game, t: number) {
    const s = this.s, x = this.X(p.x), y0 = this.Y(p.y), face = -p.side, run = Math.abs(p.vx) > 0.5 && p.y === 0, air = p.y > 0.02;
    const L = (dx: number, dy: number): [number, number] => [x + dx * s * face, y0 - dy * s];
    const hip = L(0, 0.95), sh = L(0.04, 1.45), head = L(0.06, 1.68);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs
    const ph = run ? Math.sin(t * 13 + p.side) : 0;
    const legs: [number, number][] = air ? [[0.18, 0.55], [-0.12, 0.45]] : [[0.18 * ph, 0], [-0.18 * ph, 0]];
    for (const [i, [fx, fy]] of legs.entries()) {
      const foot = L(fx, fy), knee = L((fx + 0) / 2 + 0.08, 0.5 + (air ? 0.2 : 0) + Math.abs(fx) * 0.15);
      g.strokeStyle = kit.skin; g.lineWidth = 0.11 * s; g.beginPath(); g.moveTo(...hip); g.lineTo(...knee); g.lineTo(...foot); g.stroke();
      g.fillStyle = i ? '#d0d7de' : '#f0f3f6'; g.beginPath(); g.ellipse(foot[0] + face * 0.05 * s, foot[1] + 0.02 * s, 0.11 * s, 0.05 * s, 0, 0, TAU); g.fill();
    }
    g.fillStyle = kit.shorts; g.beginPath(); g.moveTo(...L(-0.14, 1.0)); g.lineTo(...L(0.16, 1.0)); g.lineTo(...L(0.2, 0.72)); g.lineTo(...L(-0.18, 0.72)); g.closePath(); g.fill();
    // body
    g.strokeStyle = kit.shirt; g.lineWidth = 0.3 * s; g.beginPath(); g.moveTo(...L(0, 1.0)); g.lineTo(...sh); g.stroke();
    // the free arm, then the racket arm and its swing
    g.strokeStyle = kit.skin; g.lineWidth = 0.09 * s; g.beginPath(); g.moveTo(...sh); g.lineTo(...L(0.22, 1.18 + (air ? 0.3 : 0))); g.stroke();
    const sw = p.swing > 0 ? 1 - p.swing / 0.28 : 0;
    let a: number; // angle of the racket arm from straight up, towards the net positive
    if (p.swing > 0) a = p.kind === 'over' ? -1.3 + sw * 2.7 : p.kind === 'mid' ? -2.0 + sw * 3.0 : -2.5 - sw * 2.2;
    else a = m.s.live && m.s.last !== p.side && m.s.y > 1.6 ? -0.6 : 0.9 + Math.sin(t * 2) * 0.05;
    const ex = Math.sin(a) * 0.62, ey = Math.cos(a) * 0.62, hand = L(0.04 + ex, 1.45 + ey);
    g.beginPath(); g.moveTo(...sh); g.lineTo(...hand); g.stroke();
    const rx = Math.sin(a) * 0.62, ry = Math.cos(a) * 0.62, head2 = L(0.04 + ex + rx, 1.45 + ey + ry);
    g.strokeStyle = '#30363d'; g.lineWidth = 0.035 * s; g.beginPath(); g.moveTo(...hand); g.lineTo(...head2); g.stroke();
    g.save(); g.translate(...head2); g.rotate(Math.atan2(head2[1] - hand[1], head2[0] - hand[0]));
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.strokeStyle = '#e3b341'; g.lineWidth = 0.035 * s; g.beginPath(); g.ellipse(0.1 * s, 0, 0.14 * s, 0.1 * s, 0, 0, TAU); g.fill(); g.stroke();
    g.restore();
    // head
    g.fillStyle = kit.skin; g.beginPath(); g.arc(head[0], head[1], 0.13 * s, 0, TAU); g.fill();
    g.fillStyle = kit.hair; g.beginPath(); g.arc(head[0] - face * 0.02 * s, head[1] - 0.03 * s, 0.13 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(head[0] + face * 0.07 * s, head[1] - 0.01 * s, 0.018 * s, 0, TAU); g.fill();
  }
}
