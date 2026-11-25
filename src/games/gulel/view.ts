/** Gulel drawing: a sky and scenery for each place (mango trees, a village, temple ruins), the ground, the
 *  gulel and its rubber, bamboo, clay pots, stone and firecracker boxes that crack as they weaken, the
 *  grey-necked house crows and their Raja, the shots, sparks and the dotted line of the aim. */
import { AMMO, MAX_PULL, SLING, preview, type Ammo, type Game, type Piece } from './engine';

const TAU = Math.PI * 2;
const hash = (a: number, b: number) => { let h = Math.imul(a + 31, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const SKY = [
  { top: '#7cc4f2', mid: '#bfe3f7', low: '#fff3c4', sun: '#fff7d1', hill: '#7ba05b', hill2: '#5f8a45', grass: '#6aa84f', soil: '#8a5a33' },
  { top: '#6aaee0', mid: '#f4c98b', low: '#f7a35c', sun: '#ffe8a3', hill: '#b88a52', hill2: '#9c6f3e', grass: '#8ab34f', soil: '#93603a' },
  { top: '#2b2d6e', mid: '#9b5a8a', low: '#f39c5a', sun: '#ffd8a8', hill: '#5a3e5e', hill2: '#3f2b45', grass: '#5c8a43', soil: '#6b4630' },
];

export class View {
  cam = { x: 14, y: 6, s: 30 }; private first = true;
  /** world to screen */
  sx = (x: number, w: number) => w / 2 + (x - this.cam.x) * this.cam.s;
  sy = (y: number, h: number) => h / 2 - (y - this.cam.y) * this.cam.s;
  /** screen to world */
  wx = (px: number, w: number) => (px - w / 2) / this.cam.s + this.cam.x;
  wy = (py: number, h: number) => -(py - h / 2) / this.cam.s + this.cam.y;

  private aimCamera(g: Game, w: number, h: number) {
    let maxX = SLING.x + 6, maxY = 5;
    for (const p of g.pieces) if (!p.dead && p.kind !== 'shot') { const q = p.body.getPosition(); maxX = Math.max(maxX, q.x + 2); maxY = Math.max(maxY, q.y + 2.5); }
    let x0 = -1.5, x1 = maxX + 1.5;
    // follow a shot in the air, but not off past the fort once it has landed and rolls on
    if (g.phase === 'fly' && g.current && !g.current.dead) { const q = g.current.body.getPosition(); x1 = Math.min(Math.max(x1, q.x + 3), maxX + 6); maxY = Math.min(Math.max(maxY, q.y + 2), 16); }
    // the level opens with a look at the fort, then the camera draws back to the gulel
    if (g.phase === 'settle') x0 = Math.max(x0, maxX - 13);
    const s = Math.min(w / (x1 - x0), (h * 0.92) / (maxY + 1.5), 80);
    return { x: (x0 + x1) / 2, y: h / s / 2 - 1.2 - Math.max(0, (h / s - (maxY + 1.5)) * 0.18), s };
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, t: number, dt: number, aimAt: { x: number; y: number } | null) {
    const want = this.aimCamera(g, w, h), k = this.first ? 1 : Math.min(1, dt * 2.2);
    this.first = false;
    this.cam.x += (want.x - this.cam.x) * k; this.cam.y += (want.y - this.cam.y) * k; this.cam.s += (want.s - this.cam.s) * k;
    const S = this.cam.s, P = SKY[g.def.place];
    const X = (x: number) => this.sx(x, w), Y = (y: number) => this.sy(y, h);
    // the sky, the sun and the clouds
    const sky = c.createLinearGradient(0, 0, 0, Y(0)); sky.addColorStop(0, P.top); sky.addColorStop(0.65, P.mid); sky.addColorStop(1, P.low);
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const sunX = w * 0.78 - (this.cam.x * S) * 0.05, sunY = Y(0) * (g.def.place === 2 ? 0.78 : 0.28);
    const sg = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, S * 3.2); sg.addColorStop(0, P.sun); sg.addColorStop(0.25, P.sun); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(sunX, sunY, S * 3.2, 0, TAU); c.fill();
    for (let i = 0; i < 6; i++) {
      const cx = ((hash(i, 1) * 90 - this.cam.x * 0.2 + t * 0.3) % 90 + 90) % 90 - 20, cy = 9 + hash(i, 2) * 5;
      c.fillStyle = g.def.place === 2 ? 'rgba(255,220,230,.35)' : 'rgba(255,255,255,.8)';
      for (const [dx, dy, r] of [[0, 0, 1], [1, 0.3, 0.8], [-1, 0.2, 0.7], [0.4, 0.6, 0.7]]) { c.beginPath(); c.arc(w / 2 + (cx + dx - this.cam.x * 0.2) * S * 0.6, Y(cy + dy) * 0.9 + h * 0.05, r * S * 0.9, 0, TAU); c.fill(); }
    }
    // far hills and the scenery of the place, moving slower than the ground
    const par = (x: number, f: number) => w / 2 + (x - this.cam.x * f) * S;
    c.fillStyle = P.hill; c.beginPath(); c.moveTo(0, Y(0));
    for (let px = 0; px <= w; px += 8) { const wxp = (px - w / 2) / S + this.cam.x * 0.35; c.lineTo(px, Y(0) - S * (2.2 + Math.sin(wxp * 0.18) * 1.2 + Math.sin(wxp * 0.07 + 1) * 1.6)); }
    c.lineTo(w, Y(0)); c.closePath(); c.fill();
    c.fillStyle = P.hill2; c.beginPath(); c.moveTo(0, Y(0));
    for (let px = 0; px <= w; px += 8) { const wxp = (px - w / 2) / S + this.cam.x * 0.55; c.lineTo(px, Y(0) - S * (0.8 + Math.sin(wxp * 0.3 + 2) * 0.5 + Math.sin(wxp * 0.11) * 0.6)); }
    c.lineTo(w, Y(0)); c.closePath(); c.fill();
    for (let i = -2; i < 14; i++) {
      const bx = i * 6 + 2, px = par(bx, 0.7);
      if (px < -S * 4 || px > w + S * 4) continue;
      if (g.def.place === 0) tree(c, px, Y(0) + S * 0.1, S * (0.85 + hash(i, 5) * 0.4));
      else if (g.def.place === 1) { if (i % 2) hut(c, px, Y(0) + S * 0.05, S * 0.8); else tree(c, px, Y(0) + S * 0.1, S * 0.7); }
      else if (i % 3 === 0) gopuram(c, px, Y(0) + S * 0.05, S * 0.9); else pillarRuin(c, px, Y(0) + S * 0.05, S * 0.8, i);
    }
    // the ground
    c.fillStyle = P.soil; c.fillRect(0, Y(0), w, h - Y(0));
    c.fillStyle = P.grass; c.fillRect(0, Y(0) - S * 0.06, w, S * 0.32);
    c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 60; i++) { const gx = ((i * 1.7 - this.cam.x) % 100 + 100) % 100; c.fillRect(X(gx + Math.floor(this.cam.x / 100) * 100), Y(0) + S * 0.32 + hash(i, 9) * S * 0.6, S * 0.12, S * 0.06); }
    // the trails of the last shots
    c.fillStyle = 'rgba(255,255,255,.55)';
    for (const tr of [g.trail, ...g.trails]) for (let i = 0; i < tr.length; i += 4) { c.beginPath(); c.arc(X(tr[i][0]), Y(tr[i][1]), Math.max(1.5, S * 0.05), 0, TAU); c.fill(); }
    // the gulel: the back band, the fork, the pouch and the shot, the front band
    const loaded = g.phase === 'aim' && g.next < g.shots.length ? g.shots[g.next] : null;
    const pull = g.pull, pl = pull ? Math.min(MAX_PULL, Math.hypot(pull.x, pull.y)) / (Math.hypot(pull.x, pull.y) || 1) : 0;
    const pouch = pull ? { x: SLING.x + pull.x * pl, y: SLING.y + pull.y * pl } : { x: SLING.x, y: SLING.y };
    const tipL = { x: SLING.x - 0.26, y: 2.42 }, tipR = { x: SLING.x + 0.26, y: 2.42 };
    c.strokeStyle = '#3d2210'; c.lineWidth = Math.max(2, S * 0.09); c.lineCap = 'round';
    if (loaded || pull) { c.beginPath(); c.moveTo(X(tipR.x), Y(tipR.y)); c.lineTo(X(pouch.x), Y(pouch.y)); c.stroke(); }
    c.strokeStyle = '#7f5539'; c.lineWidth = S * 0.2;
    c.beginPath(); c.moveTo(X(SLING.x), Y(0)); c.lineTo(X(SLING.x), Y(1.7)); c.lineTo(X(tipL.x), Y(tipL.y)); c.moveTo(X(SLING.x), Y(1.7)); c.lineTo(X(tipR.x), Y(tipR.y)); c.stroke();
    c.strokeStyle = '#a47148'; c.lineWidth = S * 0.07; c.beginPath(); c.moveTo(X(SLING.x - 0.05), Y(0.2)); c.lineTo(X(SLING.x - 0.05), Y(1.6)); c.stroke();
    if (loaded || pull) { c.fillStyle = '#5c3a1a'; c.beginPath(); c.ellipse(X(pouch.x) - S * 0.06, Y(pouch.y), S * 0.14, S * 0.27, 0, 0, TAU); c.fill(); }
    if (loaded) shot(c, loaded, X(pouch.x), Y(pouch.y), AMMO[loaded].r * S, 0, t);
    c.strokeStyle = '#3d2210'; c.lineWidth = Math.max(2, S * 0.09);
    if (loaded || pull) { c.beginPath(); c.moveTo(X(tipL.x), Y(tipL.y)); c.lineTo(X(pouch.x), Y(pouch.y)); c.stroke(); }
    // the shots still to come, waiting by the gulel
    for (let i = g.next + (loaded ? 1 : 0), n = 0; i < g.shots.length; i++, n++) { const a = g.shots[i]; shot(c, a, X(SLING.x - 0.9 - n * 0.62), Y(AMMO[a].r), AMMO[a].r * S, 0, t); }
    // the aim: a dotted line along the way the shot will go
    if (pull && g.phase === 'aim') {
      const pts = preview(pull, g.diff === 0 ? 70 : g.diff >= 2 ? 14 : 30);
      pts.forEach(([px, py], i) => { c.fillStyle = `rgba(255,255,255,${0.95 - i / (pts.length + 4)})`; c.beginPath(); c.arc(X(px), Y(py), Math.max(1.6, S * 0.07), 0, TAU); c.fill(); });
    }
    void aimAt;
    // the forts and the crows
    for (const p of g.pieces) if (!p.dead && p.kind !== 'shot') piece(c, p, X, Y, S, t);
    for (const p of g.pieces) if (!p.dead && p.kind === 'shot') { const q = p.body.getPosition(), v = p.body.getLinearVelocity(); shot(c, p.ammo ?? 'stone', X(q.x), Y(q.y), p.r * S, p.ammo === 'dart' ? Math.atan2(-v.y, v.x) : -p.body.getAngle(), t, p.used); }
    for (const f of g.flashes) { const k = f.t / 0.5; c.fillStyle = `rgba(255,${200 - k * 100},80,${0.75 * (1 - k)})`; c.beginPath(); c.arc(X(f.x), Y(f.y), f.r * S * (0.4 + k * 0.6), 0, TAU); c.fill(); }
    for (const s of g.sparks) { c.globalAlpha = Math.max(0, 1 - s.t / s.life); c.fillStyle = s.col; c.fillRect(X(s.x) - s.s * S / 2, Y(s.y) - s.s * S / 2, s.s * S, s.s * S); }
    c.globalAlpha = 1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of g.pops) { c.globalAlpha = Math.max(0, 1 - p.t / 1.4); c.font = `900 ${Math.max(12, S * 0.5)}px 'JetBrains Mono', monospace`; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(p.text, X(p.x), Y(p.y + p.t * 0.8)); c.fillStyle = p.text.startsWith('+') ? '#ffe066' : '#fff'; c.fillText(p.text, X(p.x), Y(p.y + p.t * 0.8)); }
    c.globalAlpha = 1;
  }
}

function tree(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = '#6b4423'; c.fillRect(x - s * 0.18, y - s * 2.4, s * 0.36, s * 2.4);
  for (const [dx, dy, r, col] of [[0, -3.2, 1.5, '#3f7a35'], [-1, -2.7, 1.1, '#356b2c'], [1.05, -2.8, 1.1, '#4a8a3c'], [0.3, -3.9, 1.0, '#4f9440']] as const) { c.fillStyle = col; c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); c.fill(); }
  c.fillStyle = '#ffb703'; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(x + (hash(i, Math.round(x)) - 0.5) * s * 2.2, y - s * (2.6 + hash(Math.round(x), i) * 1.2), s * 0.16, s * 0.22, 0.4, 0, TAU); c.fill(); }
}
function hut(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = '#c68b59'; c.fillRect(x - s * 1.3, y - s * 1.6, s * 2.6, s * 1.6);
  c.fillStyle = '#e6c08f'; c.fillRect(x - s * 1.3, y - s * 1.6, s * 2.6, s * 0.2);
  c.fillStyle = '#8b5e34'; c.beginPath(); c.moveTo(x - s * 1.6, y - s * 1.55); c.lineTo(x, y - s * 2.7); c.lineTo(x + s * 1.6, y - s * 1.55); c.closePath(); c.fill();
  c.fillStyle = '#5c3a1a'; c.fillRect(x - s * 0.3, y - s * 1.0, s * 0.6, s * 1.0);
  c.fillStyle = '#f8f9fa'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x - s * 0.9 + i * s * 0.6, y - s * 0.4, s * 0.06, 0, TAU); c.fill(); }
}
function gopuram(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = 'rgba(90,60,80,.75)';
  for (let i = 0; i < 6; i++) { const w = s * (3 - i * 0.4), hh = s * 0.7; c.fillRect(x - w / 2, y - (i + 1) * hh, w, hh); c.fillStyle = i % 2 ? 'rgba(90,60,80,.75)' : 'rgba(110,75,95,.75)'; }
  c.beginPath(); c.arc(x, y - s * 4.3, s * 0.5, Math.PI, 0); c.fill();
}
function pillarRuin(c: CanvasRenderingContext2D, x: number, y: number, s: number, i: number) {
  c.fillStyle = 'rgba(100,72,92,.7)'; const hh = s * (1.5 + hash(i, 3) * 1.8);
  c.fillRect(x - s * 0.35, y - hh, s * 0.7, hh); c.fillRect(x - s * 0.5, y - hh - s * 0.2, s * 1.0, s * 0.2);
}

function piece(c: CanvasRenderingContext2D, p: Piece, X: (x: number) => number, Y: (y: number) => number, S: number, t: number) {
  const q = p.body.getPosition(), a = p.body.getAngle(), dmg = p.max === Infinity ? 0 : 1 - p.hp / p.max;
  c.save(); c.translate(X(q.x), Y(q.y)); c.rotate(-a);
  if (p.kind === 'crow' || p.kind === 'raja') { crow(c, p.r * S, p.kind === 'raja', dmg, t + p.id); c.restore(); return; }
  const w = p.w * S, h = p.h * S;
  switch (p.kind) {
    case 'bamboo': {
      const along = p.w > p.h, L = along ? w : h;
      const gr = along ? c.createLinearGradient(0, -h / 2, 0, h / 2) : c.createLinearGradient(-w / 2, 0, w / 2, 0);
      gr.addColorStop(0, '#e9d98a'); gr.addColorStop(0.5, '#c9b458'); gr.addColorStop(1, '#94832f');
      c.fillStyle = gr; c.fillRect(-w / 2, -h / 2, w, h);
      c.strokeStyle = '#6f6223'; c.lineWidth = Math.max(1, S * 0.04);
      const nodes = Math.max(1, Math.round(L / (S * 0.45)));
      for (let i = 1; i < nodes; i++) { const o = -L / 2 + (i * L) / nodes; c.beginPath(); if (along) { c.moveTo(o, -h / 2); c.lineTo(o, h / 2); } else { c.moveTo(-w / 2, o); c.lineTo(w / 2, o); } c.stroke(); }
      c.strokeRect(-w / 2, -h / 2, w, h);
      break;
    }
    case 'clay': {
      if (Math.abs(p.w - 0.48) > 0.05 || Math.abs(p.h - 0.58) > 0.05) {
        // clay bricks for posts and beams
        c.fillStyle = '#b5491a'; c.fillRect(-w / 2, -h / 2, w, h);
        c.strokeStyle = 'rgba(255,190,140,.45)'; c.lineWidth = Math.max(1, S * 0.025);
        const along = p.w > p.h, L = along ? w : h, n = Math.max(1, Math.round(L / (S * 0.3)));
        for (let i = 1; i < n; i++) { const o = -L / 2 + (i * L) / n; c.beginPath(); if (along) { c.moveTo(o, -h / 2); c.lineTo(o, h / 2); } else { c.moveTo(-w / 2, o); c.lineTo(w / 2, o); } c.stroke(); }
        c.strokeStyle = '#7a2e0e'; c.strokeRect(-w / 2, -h / 2, w, h);
        break;
      }
      // a matka: round belly, narrow neck
      c.fillStyle = '#c2551b'; c.beginPath(); c.ellipse(0, h * 0.08, w / 2, h * 0.4, 0, 0, TAU); c.fill();
      c.fillRect(-w * 0.28, -h / 2, w * 0.56, h * 0.25); c.fillStyle = '#e8773a'; c.fillRect(-w * 0.34, -h / 2, w * 0.68, h * 0.07);
      c.strokeStyle = '#f2a65a'; c.lineWidth = Math.max(1, S * 0.03); c.beginPath(); c.ellipse(0, h * 0.04, w * 0.42, h * 0.1, 0, 0, Math.PI); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(-w * 0.18, -h * 0.02, w * 0.08, h * 0.16, 0, 0, TAU); c.fill();
      break;
    }
    case 'stone': {
      c.fillStyle = '#8d8478'; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = '#a69d90'; c.fillRect(-w / 2, -h / 2, w, Math.max(1, S * 0.06)); c.fillStyle = '#6f675c'; c.fillRect(-w / 2, h / 2 - Math.max(1, S * 0.06), w, Math.max(1, S * 0.06));
      for (let i = 0; i < 6; i++) { c.fillStyle = hash(p.id, i) < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.12)'; c.beginPath(); c.arc((hash(i, p.id) - 0.5) * w * 0.8, (hash(p.id + 9, i) - 0.5) * h * 0.8, S * 0.05, 0, TAU); c.fill(); }
      c.strokeStyle = '#5b544b'; c.lineWidth = Math.max(1, S * 0.03); c.strokeRect(-w / 2, -h / 2, w, h);
      break;
    }
    case 'cracker': {
      c.fillStyle = '#d00000'; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = '#ffd43b'; c.fillRect(-w / 2, -h * 0.12, w, h * 0.24);
      c.fillStyle = '#d00000'; c.beginPath(); for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + (i * TAU * 2) / 5; c.lineTo(Math.cos(an) * w * 0.16, Math.sin(an) * w * 0.16); } c.closePath(); c.fill();
      c.strokeStyle = '#3d2210'; c.lineWidth = Math.max(1, S * 0.04); c.beginPath(); c.moveTo(0, -h / 2); c.quadraticCurveTo(w * 0.15, -h * 0.75, w * 0.05, -h * 0.85); c.stroke();
      c.fillStyle = `rgba(255,200,60,${0.6 + 0.4 * Math.sin(t * 20)})`; c.beginPath(); c.arc(w * 0.05, -h * 0.86, S * 0.05, 0, TAU); c.fill();
      break;
    }
    case 'earth': {
      c.fillStyle = '#9a6b45'; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = '#6aa84f'; c.fillRect(-w / 2, -h / 2, w, Math.max(2, S * 0.16));
      c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 10; i++) c.fillRect((hash(p.id, i) - 0.5) * w * 0.9, (hash(i, p.id) - 0.3) * h * 0.8, S * 0.18, S * 0.08);
      break;
    }
  }
  // cracks as it weakens
  if (dmg > 0.33 && p.kind !== 'earth') {
    c.strokeStyle = 'rgba(30,20,10,.6)'; c.lineWidth = Math.max(1, S * 0.025); c.beginPath();
    const n = dmg > 0.66 ? 3 : 1;
    for (let i = 0; i < n; i++) { const x0 = (hash(p.id, i + 20) - 0.5) * w * 0.7, y0 = (hash(i + 20, p.id) - 0.5) * h * 0.7; c.moveTo(x0, y0); c.lineTo(x0 + w * 0.15, y0 + h * 0.1); c.lineTo(x0 + w * 0.05, y0 + h * 0.25); }
    c.stroke();
  }
  c.restore();
}

function crow(c: CanvasRenderingContext2D, r: number, raja: boolean, dmg: number, t: number) {
  // the house crow: black with a grey neck, looking back at the gulel
  c.fillStyle = '#16161a'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.fillStyle = '#6c757d'; c.beginPath(); c.arc(-r * 0.15, -r * 0.1, r * 0.72, Math.PI * 0.75, Math.PI * 1.6); c.lineTo(-r * 0.15, -r * 0.1); c.closePath(); c.fill();
  c.fillStyle = '#16161a'; c.beginPath(); c.arc(-r * 0.3, -r * 0.35, r * 0.48, 0, TAU); c.fill();
  c.strokeStyle = '#343a40'; c.lineWidth = Math.max(1, r * 0.08); c.beginPath(); c.arc(r * 0.25, r * 0.15, r * 0.55, -0.4, 1.4); c.stroke();
  c.fillStyle = '#495057'; c.beginPath(); c.moveTo(-r * 0.7, -r * 0.42); c.lineTo(-r * 1.25, -r * 0.3); c.lineTo(-r * 0.72, -r * 0.18); c.closePath(); c.fill();
  c.fillStyle = '#f8f9fa'; c.beginPath(); c.arc(-r * 0.42, -r * 0.48, r * 0.17, 0, TAU); c.fill();
  if (dmg > 0.5) { c.strokeStyle = '#16161a'; c.lineWidth = Math.max(1, r * 0.06); c.beginPath(); for (let a = 0; a < 10; a += 0.6) { const rr = r * 0.012 * a; c.lineTo(-r * 0.42 + Math.cos(a + t * 5) * rr, -r * 0.48 + Math.sin(a + t * 5) * rr); } c.stroke(); }
  else { c.fillStyle = '#16161a'; c.beginPath(); c.arc(-r * 0.47, -r * 0.47, r * 0.08, 0, TAU); c.fill(); }
  c.strokeStyle = '#212529'; c.lineWidth = Math.max(1, r * 0.08); c.beginPath(); c.moveTo(r * 0.1, r * 0.95); c.lineTo(r * 0.05, r * 1.15); c.moveTo(r * 0.35, r * 0.9); c.lineTo(r * 0.38, r * 1.12); c.stroke();
  if (raja) {
    c.fillStyle = '#ffd43b'; c.beginPath(); c.moveTo(-r * 0.75, -r * 0.75); c.lineTo(-r * 0.65, -r * 1.2); c.lineTo(-r * 0.45, -r * 0.92); c.lineTo(-r * 0.3, -r * 1.3); c.lineTo(-r * 0.15, -r * 0.92); c.lineTo(r * 0.05, -r * 1.2); c.lineTo(r * 0.12, -r * 0.75); c.closePath(); c.fill();
    c.fillStyle = '#e03131'; c.beginPath(); c.arc(-r * 0.3, -r * 0.88, r * 0.07, 0, TAU); c.fill();
  }
}

export function shot(c: CanvasRenderingContext2D, a: Ammo, x: number, y: number, r: number, rot: number, t: number, used = false) {
  c.save(); c.translate(x, y); c.rotate(rot);
  switch (a) {
    case 'stone': case 'split': { const gr = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r); gr.addColorStop(0, a === 'split' ? '#a5c8e4' : '#c9a27e'); gr.addColorStop(1, a === 'split' ? '#3d6a8a' : '#6f4e37'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.stroke(); break; }
    case 'dart': { c.fillStyle = '#ffd43b'; c.beginPath(); c.moveTo(r * 1.4, 0); c.lineTo(-r * 1.1, -r * 0.8); c.lineTo(-r * 0.6, 0); c.lineTo(-r * 1.1, r * 0.8); c.closePath(); c.fill(); c.strokeStyle = '#b08900'; c.lineWidth = 1; c.stroke(); if (used) { c.fillStyle = 'rgba(255,240,180,.6)'; c.beginPath(); c.moveTo(-r * 0.6, 0); c.lineTo(-r * 2.6, -r * 0.5); c.lineTo(-r * 2.6, r * 0.5); c.closePath(); c.fill(); } break; }
    case 'iron': { const gr = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.05, 0, 0, r); gr.addColorStop(0, '#dee2e6'); gr.addColorStop(0.4, '#6c757d'); gr.addColorStop(1, '#212529'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); break; }
    case 'coconut': {
      c.fillStyle = '#7f5539'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
      c.strokeStyle = '#5c3a1a'; c.lineWidth = Math.max(1, r * 0.08); for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(0, 0, r * 0.75, i * 1.2, i * 1.2 + 0.6); c.stroke(); }
      c.fillStyle = '#3d2817'; for (const [dx, dy] of [[-0.25, -0.2], [0.2, -0.25], [0, 0.15]]) { c.beginPath(); c.arc(dx * r, dy * r, r * 0.11, 0, TAU); c.fill(); }
      c.strokeStyle = '#212529'; c.lineWidth = Math.max(1, r * 0.1); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.3, -r * 1.4); c.stroke();
      c.fillStyle = `rgba(255,180,60,${0.6 + 0.4 * Math.sin(t * 22)})`; c.beginPath(); c.arc(r * 0.32, -r * 1.45, r * 0.16, 0, TAU); c.fill();
      break;
    }
  }
  c.restore();
}
