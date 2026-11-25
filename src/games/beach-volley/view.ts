/** Beach Volley — the beach from the side: sky, sea and palms, the sand court with its rope lines,
 *  the net, four players who pass, set, spike and block, and the ball. */
import { HALF, NET, type Game, type Pl } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const TEAMS = [{ top: '#2f6fda', shorts: '#e3b341', skin: ['#e0b48a', '#c68b5e'] }, { top: '#e5534b', shorts: '#0d1117', skin: ['#a8693f', '#e8c09a'] }];

export class View {
  s = 40; ox = 0; floor = 0; rot = 0;
  sand: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  calls: { text: string; x: number; t: number }[] = [];
  X(x: number) { return this.ox + x * this.s; }
  Y(y: number) { return this.floor - y * this.s; }
  splash(x: number, n = 14) { for (let i = 0; i < n; i++) this.sand.push({ x, y: 0.02, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2.5, t: 0.6 }); }
  call(text: string, x: number) { this.calls.push({ text, x, t: 1.5 }); }

  draw(g: Ctx, cw: number, ch: number, m: Game, t: number, dt: number) {
    this.s = Math.min(cw / 19.5, ch / 8.2); this.ox = cw / 2; this.floor = Math.min(ch - 0.8 * this.s, ch / 2 + 3.2 * this.s);
    const s = this.s, horizon = this.floor - 1.6 * s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // sky, sun and clouds
    const sky = g.createLinearGradient(0, 0, 0, horizon); sky.addColorStop(0, '#3a8ad8'); sky.addColorStop(1, '#bfe3ff');
    g.fillStyle = sky; g.fillRect(0, 0, cw, horizon + 1);
    const sun = g.createRadialGradient(cw * 0.82, horizon * 0.25, 4, cw * 0.82, horizon * 0.25, 2.2 * s); sun.addColorStop(0, 'rgba(255,250,220,1)'); sun.addColorStop(0.25, 'rgba(255,240,180,0.9)'); sun.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = sun; g.fillRect(0, 0, cw, horizon);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i++) { const cx = ((i * 0.31 + t * 0.004) % 1.2) * cw * 1.1 - 0.1 * cw, cy = horizon * (0.18 + (i % 2) * 0.16); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx + k * 0.5 * s, cy + (k % 2) * 0.12 * s, (0.45 + (k % 3) * 0.12) * s, 0, TAU); g.fill(); } }
    // the sea
    const sea = g.createLinearGradient(0, horizon, 0, this.floor - 0.6 * s); sea.addColorStop(0, '#1d6fa3'); sea.addColorStop(1, '#3fb6c9');
    g.fillStyle = sea; g.fillRect(0, horizon, cw, 1.1 * s);
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) { const x = ((i * 0.137 + t * 0.01 * (i % 3 + 1)) % 1) * cw, y = horizon + (0.15 + (i % 5) * 0.18) * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.3 * s, y); g.stroke(); }
    // palms at the back of the beach
    for (const px of [0.06, 0.2, 0.86, 0.95]) this.palm(g, px * cw, this.floor - 0.55 * s, s * (px > 0.5 ? 1.1 : 0.95), t);
    // sand
    const sand = g.createLinearGradient(0, this.floor - 0.7 * s, 0, ch); sand.addColorStop(0, '#f1d79a'); sand.addColorStop(1, '#d9b46f');
    g.fillStyle = sand; g.fillRect(0, this.floor - 0.7 * s, cw, ch);
    g.fillStyle = 'rgba(160,120,60,0.18)'; for (let i = 0; i < 60; i++) { const x = ((i * 0.6180339) % 1) * cw, y = this.floor - 0.6 * s + ((i * 0.37) % 1) * (ch - this.floor + 0.6 * s); g.fillRect(x, y, 3, 2); }
    // the court ropes in perspective
    const back = this.floor - 0.4 * s, front = this.floor + 0.4 * s;
    g.strokeStyle = '#2f6fda'; g.lineWidth = Math.max(2, 0.06 * s);
    g.beginPath(); g.moveTo(this.X(-HALF) + 0.3 * s, back); g.lineTo(this.X(HALF) - 0.3 * s, back); g.lineTo(this.X(HALF) + 0.3 * s, front); g.lineTo(this.X(-HALF) - 0.3 * s, front); g.closePath(); g.stroke();
    // shadows
    g.fillStyle = 'rgba(80,50,10,0.25)';
    for (const p of m.pl) { g.beginPath(); g.ellipse(this.X(p.x), this.floor + 0.04 * s, (0.36 - Math.min(0.15, p.y * 0.1)) * s, 0.09 * s, 0, 0, TAU); g.fill(); }
    const b = m.ball;
    g.beginPath(); g.ellipse(this.X(b.x), this.floor + 0.04 * s, (0.16 - Math.min(0.1, b.y * 0.01)) * s, 0.05 * s, 0, 0, TAU); g.fill();
    // back post, players, net, front post
    g.fillStyle = '#e6edf3'; g.fillRect(this.X(0) - 0.05 * s, back - (NET + 0.3) * s, 0.1 * s, (NET + 0.3) * s);
    const order = [...m.pl].sort((a, c) => a.id - c.id);
    for (const p of order) this.player(g, p, m, t);
    this.net(g, back, front);
    // the ball
    this.rot += b.spin * dt * 0.3 + b.vx * dt * 0.8;
    this.ball(g, b.x, b.y, this.rot);
    // markers for the players people control, and the serve meter
    for (const team of [0, 1] as const) if (m.humans[team] && m.phase !== 'over') {
      const p = m.pl[m.ctrl[team]], x = this.X(p.x), y = this.Y(p.y + 2.25);
      g.fillStyle = team === 0 ? '#ffe066' : '#7ee787'; g.beginPath(); g.moveTo(x - 0.15 * s, y - 0.25 * s); g.lineTo(x + 0.15 * s, y - 0.25 * s); g.lineTo(x, y - 0.05 * s); g.closePath(); g.fill();
      if (m.phase === 'serve' && m.server === p.id) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 0.6 * s, y - 0.55 * s, 1.2 * s, 0.18 * s); g.fillStyle = m.charge > 0.85 ? '#ff7b72' : '#7ee787'; g.fillRect(x - 0.58 * s, y - 0.53 * s, 1.16 * s * m.charge, 0.14 * s); }
    }
    // sand thrown up
    g.fillStyle = '#e8c98a';
    for (const q of this.sand) { q.t -= dt; q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y = Math.max(0, q.y + q.vy * dt); g.fillRect(this.X(q.x), this.Y(q.y), 3, 3); }
    this.sand = this.sand.filter((q) => q.t > 0);
    for (const c of this.calls) { c.t -= dt; g.globalAlpha = Math.min(1, c.t * 2); g.font = `900 ${Math.round(0.55 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(c.text, this.X(c.x) + 2, this.Y(1.6 + (1.5 - c.t) * 0.4) + 2); g.fillStyle = c.text === 'IN' ? '#ffffff' : '#ff7b72'; g.fillText(c.text, this.X(c.x), this.Y(1.6 + (1.5 - c.t) * 0.4)); g.globalAlpha = 1; }
    this.calls = this.calls.filter((c) => c.t > 0);
  }
  palm(g: Ctx, x: number, y: number, s: number, t: number) {
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 0.18 * s; g.lineCap = 'round';
    const top = [x + 0.5 * s, y - 3.4 * s];
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 0.1 * s, y - 2 * s, top[0], top[1]); g.stroke();
    g.fillStyle = '#2e8b3a';
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.55 + Math.sin(t * 1.2 + i) * 0.04;
      g.save(); g.translate(top[0], top[1]); g.rotate(a);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0.8 * s, -0.35 * s, 1.6 * s, 0.25 * s); g.quadraticCurveTo(0.8 * s, 0.05 * s, 0, 0); g.fill();
      g.restore();
    }
  }
  net(g: Ctx, back: number, front: number) {
    const s = this.s, x = this.X(0), top = NET * s, hgt = 1.0 * s;
    g.fillStyle = 'rgba(15,20,25,0.25)'; g.beginPath(); g.moveTo(x - 0.24 * s, back - top); g.lineTo(x + 0.24 * s, front - top); g.lineTo(x + 0.24 * s, front - top + hgt); g.lineTo(x - 0.24 * s, back - top + hgt); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(20,25,30,0.55)'; g.lineWidth = 1;
    for (let k = 0; k <= 6; k++) { const dy = (k / 6) * hgt; g.beginPath(); g.moveTo(x - 0.24 * s, back - top + dy); g.lineTo(x + 0.24 * s, front - top + dy); g.stroke(); }
    for (let k = 0; k <= 6; k++) { const u = k / 6; g.beginPath(); g.moveTo(x - 0.24 * s + u * 0.48 * s, back - top + u * (front - back)); g.lineTo(x - 0.24 * s + u * 0.48 * s, back - top + u * (front - back) + hgt); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(3, 0.08 * s); g.beginPath(); g.moveTo(x - 0.24 * s, back - top); g.lineTo(x + 0.24 * s, front - top); g.stroke();
    // antenna and the front post
    for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#ffffff' : '#e5534b'; g.fillRect(x + 0.05 * s, front - top - (k + 1) * 0.16 * s, 0.05 * s, 0.16 * s); }
    g.fillStyle = '#e6edf3'; g.fillRect(x + 0.06 * s, front - top, 0.1 * s, top);
  }
  ball(g: Ctx, x: number, y: number, spin: number) {
    const s = this.s, r = 0.17 * s, X = this.X(x), Y = this.Y(y);
    g.save(); g.translate(X, Y); g.rotate(spin);
    g.fillStyle = '#f7f3e8'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
    g.fillStyle = '#f2cc0c'; g.beginPath(); g.ellipse(-r * 0.6, 0, r * 0.5, r * 1.2, 0, 0, TAU); g.fill();
    g.fillStyle = '#2f6fda'; g.beginPath(); g.ellipse(r * 0.6, 0, r * 0.5, r * 1.2, 0, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    g.restore();
  }
  player(g: Ctx, p: Pl, m: Game, t: number) {
    const s = this.s, x = this.X(p.x), y0 = this.Y(p.y), face = p.team === 0 ? 1 : -1, kit = TEAMS[p.team], skin = kit.skin[p.id % 2];
    const L = (dx: number, dy: number): [number, number] => [x + dx * s * face, y0 - dy * s];
    const run = Math.abs(p.vx) > 0.5 && p.y === 0, air = p.y > 0.03, ph = run ? Math.sin(t * 12 + p.id) : 0;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const hip = L(0, 0.92), sh = L(0.03, 1.42), head = L(0.05, 1.66);
    // legs (bent in a ready stance)
    const ready = !run && !air ? 0.12 : 0;
    for (const sd of [1, -1]) {
      const fx = air ? sd * 0.12 : sd * 0.2 * ph + sd * 0.12, knee = L(fx * 0.5 + 0.1 + ready, 0.48 - ready * 0.3), foot = L(fx, 0);
      g.strokeStyle = skin; g.lineWidth = 0.12 * s; g.beginPath(); g.moveTo(...hip); g.lineTo(...knee); g.lineTo(...foot); g.stroke();
    }
    g.fillStyle = kit.shorts; g.beginPath(); g.moveTo(...L(-0.15, 1.0)); g.lineTo(...L(0.17, 1.0)); g.lineTo(...L(0.2, 0.76)); g.lineTo(...L(-0.18, 0.76)); g.closePath(); g.fill();
    g.strokeStyle = kit.top; g.lineWidth = 0.32 * s; g.beginPath(); g.moveTo(...L(0, 1.02)); g.lineTo(...sh); g.stroke();
    // arms by action
    const act = p.act > 0 ? p.kind : '', k = p.act > 0 ? 1 - p.act / 0.3 : 0;
    let hands: [number, number][];
    if (act === 'set') hands = [[0.12, 2.0], [0.02, 2.02]];
    else if (act === 'block' || (air && Math.abs(p.x) < 1.6 && act !== 'spike')) hands = [[0.12, 2.25], [0.0, 2.25]];
    else if (act === 'spike') { const a = -0.9 + k * 2.6; hands = [[0.05 + Math.sin(a) * 0.65, 1.42 + Math.cos(a) * 0.65], [0.35, 1.2]]; }
    else if (act === 'pass' || act === 'serve') hands = [[0.5, 0.95 + k * 0.2], [0.48, 0.92 + k * 0.2]];
    else hands = [[0.4, 1.0 + (m.ball.y > 2 ? 0.25 : 0)], [0.36, 0.98]];
    g.strokeStyle = skin; g.lineWidth = 0.09 * s;
    for (const [hx, hy] of hands) { const hand = L(hx, hy), elbow = L((hx + 0.03) / 2 + 0.05, (hy + 1.42) / 2 - 0.05); g.beginPath(); g.moveTo(...sh); g.lineTo(...elbow); g.lineTo(...hand); g.stroke(); }
    // head with sunglasses and cap
    g.fillStyle = skin; g.beginPath(); g.arc(head[0], head[1], 0.13 * s, 0, TAU); g.fill();
    g.fillStyle = '#111'; g.fillRect(head[0] + face * 0.02 * s - (face < 0 ? 0.11 * s : 0), head[1] - 0.04 * s, 0.11 * s, 0.05 * s);
    g.fillStyle = p.id % 2 ? kit.top : '#f0f3f6'; g.beginPath(); g.arc(head[0], head[1] - 0.04 * s, 0.135 * s, Math.PI, TAU); g.fill();
    g.fillRect(head[0] + (face > 0 ? 0 : -0.2 * s), head[1] - 0.05 * s, 0.2 * s, 0.035 * s);
  }
}
