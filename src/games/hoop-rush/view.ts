/** Hoop Rush — the arena from the side: a crowd, the hardwood with its painted keys and arcs, the
 *  two baskets, four players who dribble, shoot, dunk and block, and the ball. The camera follows
 *  the play along the court. */
import { BOARD, HALF, HOOP, RIM, RIM_R, THREE, type Game, type Pl } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const TEAMS = [{ jersey: '#2f6fda', trim: '#ffffff', name: 'Blue' }, { jersey: '#e5534b', trim: '#ffd33d', name: 'Red' }];
const SKIN = ['#e0b48a', '#8d5524', '#c68b5e', '#5a3a22'];

export class View {
  s = 40; cam = 0; floor = 0; cw = 0;
  calls: { text: string; t: number }[] = [];
  net = [0, 0];
  crowd: { x: number; y: number; c: string; p: number }[] = [];
  constructor() { let r = 5; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 600; i++) this.crowd.push({ x: rnd() * 34 - 17, y: rnd(), c: ['#e5534b', '#58a6ff', '#e3b341', '#f0f3f6', '#3fb950', '#db61a2', '#8b949e', '#f0883e'][Math.floor(rnd() * 8)], p: rnd() * TAU }); }
  X(x: number) { return this.cw / 2 + (x - this.cam) * this.s; }
  Y(y: number) { return this.floor - y * this.s; }
  call(text: string) { this.calls.push({ text, t: 1.4 }); }
  swish(team: number) { this.net[team] = 0.6; }

  draw(g: Ctx, cw: number, ch: number, m: Game, t: number, dt: number) {
    this.cw = cw;
    this.s = Math.min(ch / 6.4, cw / (ch > cw * 1.2 ? 10 : 17));
    this.floor = Math.min(ch - 0.6 * this.s, ch / 2 + 3.0 * this.s);
    const view = cw / this.s, b = m.ball;
    const want = Math.max(-HALF + view / 2 - 0.5, Math.min(HALF - view / 2 + 0.5, b.x + (b.vx || 0) * 0.15));
    this.cam = view >= HALF * 2 + 1 ? 0 : this.cam + (want - this.cam) * Math.min(1, dt * 3.5 || 1);
    const s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // the arena: dark stands with the crowd, a band of adverts, and the floor
    const wall = g.createLinearGradient(0, 0, 0, this.floor); wall.addColorStop(0, '#0a0d14'); wall.addColorStop(1, '#1a2030');
    g.fillStyle = wall; g.fillRect(0, 0, cw, ch);
    const standTop = this.floor - 5.6 * s;
    for (const q of this.crowd) {
      const x = this.X(q.x * 1 + this.cam * 0.4) , y = standTop + q.y * 3.4 * s;
      if (x < -10 || x > cw + 10) continue;
      const k = 0.5 + q.y * 0.5, jump = m.phase === 'score' ? Math.abs(Math.sin(t * 9 + q.p)) * 0.15 * s : 0;
      g.globalAlpha = 0.45 + q.y * 0.25; g.fillStyle = q.c; g.fillRect(x - 0.1 * s * k, y - jump + 0.07 * s, 0.2 * s * k, 0.26 * s * k);
      g.fillStyle = '#b98a66'; g.beginPath(); g.arc(x, y - jump, 0.075 * s * k, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    g.fillStyle = '#10131c'; g.fillRect(0, this.floor - 1.3 * s, cw, 0.8 * s);
    for (let i = -4; i <= 4; i++) { const x = this.X(i * 3.6 + this.cam * 0.2), w = 3.4 * s; g.fillStyle = i % 2 ? '#1f6feb' : '#e3b341'; g.fillRect(x - w / 2, this.floor - 1.08 * s, w, 0.45 * s); g.fillStyle = '#0d1117'; g.font = `800 ${Math.round(0.26 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i % 2 ? 'HOOP RUSH' : 'OPENPLAY', x, this.floor - 0.85 * s); }
    // the hardwood in perspective with the painted keys and the arcs
    const back = this.floor - 0.55 * s, front = this.floor + 0.55 * s;
    g.fillStyle = '#c8935a'; g.fillRect(0, back, cw, ch - back);
    g.strokeStyle = 'rgba(120,70,30,0.25)'; g.lineWidth = 1; for (let k = 0; k < 8; k++) { const y = back + (k / 8) * (front - back + 0.6 * s); g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.5, 0.05 * s);
    const L = this.X(-HALF), R = this.X(HALF);
    g.beginPath(); g.moveTo(L + 0.3 * s, back); g.lineTo(R - 0.3 * s, back); g.lineTo(R + 0.3 * s, front); g.lineTo(L - 0.3 * s, front); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(this.X(0), back); g.lineTo(this.X(0), front); g.stroke();
    for (const hx of [HOOP, -HOOP]) {
      const sd = Math.sign(hx), keyX = hx - sd * 5.8;
      g.fillStyle = sd > 0 ? 'rgba(47,111,218,0.35)' : 'rgba(229,83,75,0.35)';
      g.beginPath(); g.moveTo(this.X(keyX), back + 0.05 * s); g.lineTo(this.X(sd * HALF), back + 0.05 * s); g.lineTo(this.X(sd * HALF), front - 0.05 * s); g.lineTo(this.X(keyX), front - 0.05 * s); g.closePath(); g.fill(); g.stroke();
      // the three-point line meets the floor band where it is furthest from the hoop
      g.beginPath(); g.ellipse(this.X(hx), this.floor, THREE * s, 0.5 * s, 0, sd > 0 ? Math.PI / 2 : -Math.PI / 2, sd > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
    }
    // shadows
    g.fillStyle = 'rgba(40,20,5,0.3)';
    for (const p of m.pl) { g.beginPath(); g.ellipse(this.X(p.x), this.floor + 0.05 * s, (0.4 - Math.min(0.15, p.y * 0.1)) * s, 0.1 * s, 0, 0, TAU); g.fill(); }
    g.beginPath(); g.ellipse(this.X(b.x), this.floor + 0.05 * s, Math.max(3, (0.16 - b.y * 0.01) * s), 0.05 * s, 0, 0, TAU); g.fill();
    // baskets (stanchion and board behind the play, the rim and net in front)
    for (const hx of [HOOP, -HOOP]) this.stand(g, hx);
    for (const p of [...m.pl].sort((a, c) => a.id - c.id)) this.player(g, p, m, t);
    this.ball(g, b.x, b.y, t, b.spin);
    for (const [i, hx] of [HOOP, -HOOP].entries()) { this.net[i] = Math.max(0, this.net[i] - dt); this.rim(g, hx, this.net[i], t); }
    // the player you control
    for (const team of [0, 1] as const) if (m.humans[team] && m.phase !== 'over') {
      const p = m.pl[m.ctrl[team]], x = this.X(p.x), y = this.Y(p.y + 2.35);
      g.fillStyle = team === 0 ? '#ffe066' : '#7ee787'; g.beginPath(); g.moveTo(x - 0.14 * s, y - 0.25 * s); g.lineTo(x + 0.14 * s, y - 0.25 * s); g.lineTo(x, y - 0.06 * s); g.closePath(); g.fill();
      if (p.charge > 0 && m.ball.holder === p.id) { const w = 1.0 * s, k = Math.min(1.15, p.charge) / 1.15; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - w / 2, y - 0.5 * s, w, 0.16 * s); g.fillStyle = Math.abs(p.charge - 0.82) < 0.08 ? '#7ee787' : p.charge > 0.9 ? '#ff7b72' : '#ffe066'; g.fillRect(x - w / 2, y - 0.5 * s, w * k, 0.16 * s); g.fillStyle = '#fff'; g.fillRect(x - w / 2 + w * (0.82 / 1.15) - 1, y - 0.54 * s, 2, 0.24 * s); }
    }
    for (const c of this.calls) { c.t -= dt; g.globalAlpha = Math.min(1, c.t * 2); g.font = `900 ${Math.round(0.75 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(c.text, cw / 2 + 3, this.floor - 4.2 * s + 3); g.fillStyle = '#ffe066'; g.fillText(c.text, cw / 2, this.floor - 4.2 * s); g.globalAlpha = 1; }
    this.calls = this.calls.filter((c) => c.t > 0);
  }
  stand(g: Ctx, hx: number) {
    const s = this.s, sd = Math.sign(hx), base = this.X(sd * (HALF + 0.6));
    g.fillStyle = '#30363d'; g.fillRect(base - 0.3 * s, this.Y(0.9), 0.6 * s, 0.9 * s);
    g.strokeStyle = '#8b949e'; g.lineWidth = 0.14 * s; g.beginPath(); g.moveTo(base, this.Y(0.9)); g.lineTo(base, this.Y(3.6)); g.lineTo(this.X(sd * (BOARD + 0.05)), this.Y(3.6)); g.stroke();
    // the board, seen nearly edge-on with its square
    const bx = this.X(sd * BOARD);
    g.fillStyle = 'rgba(220,235,255,0.35)'; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(bx - sd * 0.1 * s, this.Y(4.0)); g.lineTo(bx + sd * 0.1 * s, this.Y(4.05)); g.lineTo(bx + sd * 0.1 * s, this.Y(2.85)); g.lineTo(bx - sd * 0.1 * s, this.Y(2.9)); g.closePath(); g.fill(); g.stroke();
  }
  rim(g: Ctx, hx: number, swish: number, t: number) {
    const s = this.s, sd = Math.sign(hx), x0 = this.X(hx - RIM_R), x1 = this.X(hx + RIM_R), y = this.Y(RIM);
    // the net hangs below the rim and jumps when the ball drops through
    const sway = swish > 0 ? Math.sin(t * 40) * 0.06 * s * swish : 0;
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.2;
    for (let i = 0; i <= 4; i++) { const u = i / 4, xa = x0 + (x1 - x0) * u, xb = x0 + (x1 - x0) * (0.2 + u * 0.6) + sway; g.beginPath(); g.moveTo(xa, y); g.lineTo(xb, y + (0.42 + swish * 0.2) * s); g.stroke(); }
    for (let k = 1; k <= 3; k++) { const yy = y + (k / 3) * 0.4 * s, w = (x1 - x0) * (1 - k * 0.12); g.beginPath(); g.moveTo((x0 + x1) / 2 - w / 2 + sway * (k / 3), yy); g.lineTo((x0 + x1) / 2 + w / 2 + sway * (k / 3), yy); g.stroke(); }
    g.strokeStyle = '#f0883e'; g.lineWidth = Math.max(2.5, 0.05 * s); g.beginPath(); g.ellipse((x0 + x1) / 2, y, (x1 - x0) / 2, 0.06 * s, 0, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(x1 + (sd > 0 ? 0 : -(x1 - x0)), y); g.lineTo(this.X(sd * BOARD), y); g.stroke();
  }
  ball(g: Ctx, x: number, y: number, t: number, spin: number) {
    const s = this.s, r = 0.15 * s, X = this.X(x), Y = this.Y(y);
    const gr = g.createRadialGradient(X - r * 0.35, Y - r * 0.35, 1, X, Y, r); gr.addColorStop(0, '#ffb066'); gr.addColorStop(1, '#c25a12');
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill();
    g.save(); g.translate(X, Y); g.rotate(t * spin * 0.5);
    g.strokeStyle = 'rgba(30,15,5,0.75)'; g.lineWidth = Math.max(1, 0.02 * s);
    g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
    g.beginPath(); g.arc(-r * 1.2, 0, r * 0.95, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(r * 1.2, 0, r * 0.95, Math.PI - 0.9, Math.PI + 0.9); g.stroke();
    g.restore();
  }
  player(g: Ctx, p: Pl, m: Game, t: number) {
    const s = this.s, x = this.X(p.x), y0 = this.Y(p.y), face = p.face, kit = TEAMS[p.team], skin = SKIN[p.id];
    const L = (dx: number, dy: number): [number, number] => [x + dx * s * face, y0 - dy * s];
    const run = Math.abs(p.vx) > 0.6 && p.y === 0, air = p.y > 0.05, ph = run ? Math.sin(t * 12 + p.id) : 0;
    const has = m.ball.holder === p.id;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const hip = L(0, 1.0), sh = L(0.03, 1.62), head = L(0.05, 1.86);
    for (const sd of [1, -1]) {
      const fx = air ? sd * 0.1 : sd * (0.22 * ph + 0.1), knee = L(fx * 0.5 + 0.12, air ? 0.62 : 0.52), foot = L(fx, air ? 0.12 : 0);
      g.strokeStyle = skin; g.lineWidth = 0.12 * s; g.beginPath(); g.moveTo(...hip); g.lineTo(...knee); g.lineTo(...foot); g.stroke();
      g.fillStyle = '#f0f3f6'; g.beginPath(); g.ellipse(foot[0] + face * 0.06 * s, foot[1], 0.13 * s, 0.06 * s, 0, 0, TAU); g.fill();
    }
    g.fillStyle = kit.jersey; g.beginPath(); g.moveTo(...L(-0.2, 1.08)); g.lineTo(...L(0.22, 1.08)); g.lineTo(...L(0.24, 0.72)); g.lineTo(...L(-0.22, 0.72)); g.closePath(); g.fill();
    g.strokeStyle = kit.jersey; g.lineWidth = 0.36 * s; g.beginPath(); g.moveTo(...L(0, 1.1)); g.lineTo(...sh); g.stroke();
    g.fillStyle = kit.trim; g.font = `800 ${Math.round(0.2 * s)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.num), ...L(0.01, 1.35));
    // arms: dribbling, shooting with both hands up, blocking, or ready
    let hands: [number, number][];
    if (p.act === 'shoot' || p.act === 'dunk' || (has && air)) hands = [[0.18, 2.45], [0.05, 2.4]];
    else if (p.act === 'block' || (air && !has)) hands = [[0.15, 2.5], [-0.05, 2.45]];
    else if (p.act === 'steal') hands = [[0.65, 1.05], [0.2, 1.2]];
    else if (p.act === 'pass') hands = [[0.6, 1.4], [0.55, 1.35]];
    else if (has) { const bx = (m.ball.x - p.x) * face, by = m.ball.y; hands = [[bx, Math.max(0.9, by + 0.12)], [-0.15, 1.15]]; }
    else hands = [[0.35, 1.25], [-0.25, 1.2]];
    g.strokeStyle = skin; g.lineWidth = 0.1 * s;
    for (const [hx, hy] of hands) { const hand = L(hx, hy), elbow = L((hx + 0.03) / 2 + 0.06, (hy + 1.62) / 2 - 0.08); g.beginPath(); g.moveTo(...sh); g.lineTo(...elbow); g.lineTo(...hand); g.stroke(); }
    g.fillStyle = skin; g.beginPath(); g.arc(head[0], head[1], 0.14 * s, 0, TAU); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(head[0] - face * 0.02 * s, head[1] - 0.04 * s, 0.14 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    g.fillStyle = kit.trim; g.fillRect(head[0] - 0.14 * s, head[1] - 0.07 * s, 0.28 * s, 0.04 * s);
  }
}
