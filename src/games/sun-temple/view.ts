/** Sun Temple drawing: the carved sandstone floor, the channel with the tunnel mouth at its start and the
 *  gilded sun at the sanctum, glossy marbles that roll, the stone chariot wheel that aims and fires,
 *  bursts, combos and the warning glow as the chain nears the end. */
import { COLORS, D, H, R, W, at, danger, type Ball, type Game, type Power, type Track } from './engine';

const TAU = Math.PI * 2;
const hash = (a: number, b: number) => { let h = Math.imul(a + 31, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function floor(T: Track, sc: number) {
  const c = document.createElement('canvas'); c.width = Math.ceil(W * sc); c.height = Math.ceil(H * sc);
  const x = c.getContext('2d')!;
  x.scale(sc, sc);
  const gr = x.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, W * 0.7); gr.addColorStop(0, '#d9a066'); gr.addColorStop(1, '#a86b3c');
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  // flagstones and grain
  x.strokeStyle = 'rgba(80,45,20,.22)'; x.lineWidth = 1.2;
  for (let y = 0; y < H; y += 72) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); for (let k = 0; k < W; k += 110) { const o = (y / 72) % 2 ? 55 : 0; x.beginPath(); x.moveTo(k + o, y); x.lineTo(k + o, y + 72); x.stroke(); } }
  for (let k = 0; k < 2500; k++) { x.fillStyle = hash(k, 1) < 0.5 ? 'rgba(90,50,20,.08)' : 'rgba(255,230,190,.08)'; x.fillRect(hash(k, 2) * W, hash(k, 3) * H, 2, 2); }
  // carved lotus rosettes in the corners and round the wheel
  const rosette = (cx: number, cy: number, r: number) => {
    x.strokeStyle = 'rgba(90,50,20,.3)'; x.lineWidth = 2;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; x.beginPath(); x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.42, r * 0.16, a, 0, TAU); x.stroke(); }
    x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); x.beginPath(); x.arc(cx, cy, r * 0.25, 0, TAU); x.stroke();
  };
  for (const [cx, cy] of [[60, 60], [W - 60, 60], [60, H - 60], [W - 60, H - 60]]) rosette(cx, cy, 44);
  rosette(T.shooter[0], T.shooter[1], 78);
  // the channel
  const path = new Path2D(); T.pts.forEach(([a, b], i) => (i ? path.lineTo(a, b) : path.moveTo(a, b)));
  x.lineCap = 'round'; x.lineJoin = 'round';
  x.strokeStyle = 'rgba(40,20,5,.35)'; x.lineWidth = D + 18; x.save(); x.translate(3, 5); x.stroke(path); x.restore();
  x.strokeStyle = '#8a6239'; x.lineWidth = D + 12; x.stroke(path);
  x.strokeStyle = '#e0b07a'; x.lineWidth = D + 6; x.stroke(path);
  x.strokeStyle = '#5c3d22'; x.lineWidth = D + 2; x.stroke(path);
  x.strokeStyle = '#6e4a2a'; x.lineWidth = D - 6; x.stroke(path);
  return c;
}
/** where the channel comes in over the edge of the floor, and the way it runs there */
function gateAt(T: Track): [number, number, number] {
  const inside = (p: [number, number]) => p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H;
  let i = 0;
  while (i < T.pts.length - 2 && !inside(T.pts[i])) i++;
  const a = T.pts[Math.max(0, i - 1)], b = T.pts[i], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (!i) return [b[0], b[1], ang];
  // the edge itself lies between the last point outside and the first inside
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (inside([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m])) hi = m; else lo = m; }
  return [a[0] + (b[0] - a[0]) * hi, a[1] + (b[1] - a[1]) * hi, ang];
}
/** the carved stone gateway the chain rolls in from under */
function gateway(x: CanvasRenderingContext2D, [gx, gy, ang]: [number, number, number]) {
  const half = D / 2 + 11, len = 40;
  x.save(); x.translate(gx, gy); x.rotate(ang);
  const sh = x.createLinearGradient(len, 0, len + 14, 0); sh.addColorStop(0, 'rgba(25,12,3,.55)'); sh.addColorStop(1, 'rgba(25,12,3,0)');
  x.fillStyle = sh; x.fillRect(len, -half + 6, 14, half * 2 - 12);
  x.fillStyle = 'rgba(40,20,5,.35)'; x.fillRect(-4, -half + 5, len + 8, half * 2);
  x.fillStyle = '#8a6239'; x.fillRect(-8, -half, len + 8, half * 2);
  x.fillStyle = '#b8875a'; x.fillRect(-8, -half + 4, len + 4, half * 2 - 8);
  x.strokeStyle = 'rgba(70,40,15,.6)'; x.lineWidth = 1.5; x.strokeRect(-2, -half + 9, len - 8, half * 2 - 18);
  for (const k of [-1, 1]) { x.fillStyle = '#d4a017'; x.beginPath(); x.arc(len * 0.42, k * (half - 13), 2.6, 0, TAU); x.fill(); }
  x.fillStyle = '#d4a017'; x.beginPath(); x.arc(len * 0.42, 0, 6, 0, TAU); x.fill();
  x.fillStyle = '#8a6239'; x.beginPath(); x.arc(len * 0.42, 0, 3, 0, TAU); x.fill();
  x.restore();
}

export function marble(x: CanvasRenderingContext2D, px: number, py: number, r: number, c: number, roll: number, power: Power = null) {
  const col = COLORS[c] ?? '#888';
  const gr = x.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.08, px, py, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, mix(col, '#ffffff', 0.45)); gr.addColorStop(0.7, col); gr.addColorStop(1, mix(col, '#000000', 0.45));
  x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
  // a painted band that turns as it rolls
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = r * 0.16; x.beginPath(); x.ellipse(px, py, r * 0.78, r * 0.78 * Math.abs(Math.cos(roll)), 0, 0, Math.PI); x.stroke();
  if (power) {
    x.fillStyle = 'rgba(20,10,0,.75)'; x.beginPath(); x.arc(px, py, r * 0.55, 0, TAU); x.fill();
    x.strokeStyle = '#ffe066'; x.fillStyle = '#ffe066'; x.lineWidth = r * 0.12;
    if (power === 'slow') { x.beginPath(); x.moveTo(px - r * 0.25, py - r * 0.3); x.lineTo(px + r * 0.25, py - r * 0.3); x.lineTo(px - r * 0.25, py + r * 0.3); x.lineTo(px + r * 0.25, py + r * 0.3); x.closePath(); x.stroke(); }
    else if (power === 'reverse') { x.beginPath(); x.arc(px, py, r * 0.3, 0.3, TAU - 0.6); x.stroke(); x.beginPath(); x.moveTo(px + r * 0.3, py - r * 0.05); x.lineTo(px + r * 0.42, py - r * 0.28); x.lineTo(px + r * 0.12, py - r * 0.22); x.closePath(); x.fill(); }
    else { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * r * (i % 2 ? 0.25 : 0.42), py + Math.sin(a) * r * (i % 2 ? 0.25 : 0.42)); x.stroke(); } }
  }
}
function mix(a: string, b: string, k: number) { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), f = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k); return `rgb(${f(16)},${f(8)},${f(0)})`; }

/** the stone chariot wheel: eight great spokes and eight small ones */
export function wheel(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, aim: number) {
  x.save(); x.translate(cx, cy);
  x.fillStyle = 'rgba(40,20,5,.35)'; x.beginPath(); x.arc(4, 6, r * 1.02, 0, TAU); x.fill();
  x.rotate(aim);
  x.fillStyle = '#7d5a3a'; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
  x.fillStyle = '#a57a4f'; x.beginPath(); x.arc(0, 0, r * 0.86, 0, TAU); x.fill();
  x.fillStyle = '#5e4027'; x.beginPath(); x.arc(0, 0, r * 0.74, 0, TAU); x.fill();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, big = i % 2 === 0; x.save(); x.rotate(a); x.fillStyle = big ? '#b88c5c' : '#9c7347'; x.fillRect(r * 0.16, -(big ? r * 0.07 : r * 0.035), r * 0.6, big ? r * 0.14 : r * 0.07); if (big) { x.fillStyle = '#d8ad78'; x.beginPath(); x.arc(r * 0.5, 0, r * 0.06, 0, TAU); x.fill(); } x.restore(); }
  x.strokeStyle = '#d8ad78'; x.lineWidth = r * 0.04; x.beginPath(); x.arc(0, 0, r * 0.93, 0, TAU); x.stroke();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; x.fillStyle = '#d8ad78'; x.beginPath(); x.arc(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, r * 0.03, 0, TAU); x.fill(); }
  x.fillStyle = '#c99a66'; x.beginPath(); x.arc(0, 0, r * 0.22, 0, TAU); x.fill();
  // the notch the marble leaves from
  x.fillStyle = '#3d2814'; x.beginPath(); x.moveTo(r * 0.95, -r * 0.22); x.lineTo(r * 1.15, 0); x.lineTo(r * 0.95, r * 0.22); x.closePath(); x.fill();
  x.restore();
}

export class View {
  private bg: HTMLCanvasElement | null = null; private key = ''; private gate: [number, number, number] = [0, 0, 0];
  sc = 1; ox = 0; oy = 0; turned = false;
  draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, t: number) {
    // on a tall screen the temple floor turns a quarter to fill it
    const turned = h > w * 1.1, fw = turned ? H : W, fh = turned ? W : H;
    const sc = Math.min(w / fw, h / fh), ox = (w - fw * sc) / 2, oy = (h - fh * sc) / 2;
    this.sc = sc; this.ox = ox; this.oy = oy; this.turned = turned;
    c.fillStyle = '#2b1a0e'; c.fillRect(0, 0, w, h);
    const key = `${g.track.name}:${sc.toFixed(3)}`;
    if (key !== this.key) { this.key = key; this.bg = floor(g.track, sc); this.gate = gateAt(g.track); }
    c.save(); c.translate(ox, oy);
    if (turned) { c.translate(H * sc, 0); c.rotate(Math.PI / 2); }
    c.drawImage(this.bg!, 0, 0, W * sc, H * sc);
    c.scale(sc, sc);
    // nothing shows beyond the edge of the floor: the chain comes in from under it
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const T = g.track, dz = danger(g);
    // the sanctum at the end of the channel: a gilded sun, glowing red as the chain nears it
    const [hx, hy] = T.pts[T.pts.length - 1];
    if (dz > 0.75) { const k = (dz - 0.75) / 0.25, gl = c.createRadialGradient(hx, hy, 10, hx, hy, 90); gl.addColorStop(0, `rgba(255,60,30,${0.55 * k * (0.7 + 0.3 * Math.sin(t * 10))})`); gl.addColorStop(1, 'rgba(255,60,30,0)'); c.fillStyle = gl; c.beginPath(); c.arc(hx, hy, 90, 0, TAU); c.fill(); }
    c.fillStyle = '#d4a017';
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + t * 0.2; c.beginPath(); c.moveTo(hx + Math.cos(a - 0.09) * 28, hy + Math.sin(a - 0.09) * 28); c.lineTo(hx + Math.cos(a) * (i % 2 ? 40 : 46), hy + Math.sin(a) * (i % 2 ? 40 : 46)); c.lineTo(hx + Math.cos(a + 0.09) * 28, hy + Math.sin(a + 0.09) * 28); c.closePath(); c.fill(); }
    c.fillStyle = '#b8860b'; c.beginPath(); c.arc(hx, hy, 29, 0, TAU); c.fill();
    c.fillStyle = '#140a03'; c.beginPath(); c.arc(hx, hy, 22, 0, TAU); c.fill();
    c.strokeStyle = '#ffd43b'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 25.5, 0, TAU); c.stroke();
    // the aim
    const [sx, sy] = T.shooter;
    if (g.diff < 2 && g.phase === 'play') {
      const hit = rayHit(g);
      c.strokeStyle = mix(COLORS[g.cur] ?? '#fff', '#ffffff', 0.3); c.globalAlpha = 0.5; c.lineWidth = 2; c.setLineDash([6, 8]);
      c.beginPath(); c.moveTo(sx + Math.cos(g.aim) * 46, sy + Math.sin(g.aim) * 46); c.lineTo(hit[0], hit[1]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    // the chain
    for (const b of g.balls) {
      if (b.shown < -R) continue;
      let [x, y] = at(T, b.shown);
      if (b.fly < 1) { const k = b.fly; x = b.fx + (x - b.fx) * k; y = b.fy + (y - b.fy) * k; }
      marble(c, x, y, R, b.c, b.shown / R, b.power);
    }
    gateway(c, this.gate);
    for (const s of g.shots) marble(c, s.x, s.y, R, s.c, t * 8, s.power);
    // the wheel, the marble at its notch and the next at its hub
    wheel(c, sx, sy, 44, g.aim);
    if (g.phase === 'play' || g.phase === 'ready') {
      marble(c, sx + Math.cos(g.aim) * 34, sy + Math.sin(g.aim) * 34, R, g.cur, 0);
      marble(c, sx, sy, R * 0.6, g.next, 0);
    }
    // bursts and points
    for (const b of g.bursts) {
      const k = b.t / 0.5;
      if (b.c < 0) { c.fillStyle = `rgba(255,200,80,${0.7 * (1 - k)})`; c.beginPath(); c.arc(b.x, b.y, 30 + k * 70, 0, TAU); c.fill(); continue; }
      c.strokeStyle = COLORS[b.c]; c.globalAlpha = 1 - k; c.lineWidth = 3 * (1 - k) + 1;
      c.beginPath(); c.arc(b.x, b.y, R + k * 22, 0, TAU); c.stroke();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + b.x; c.fillStyle = COLORS[b.c]; c.beginPath(); c.arc(b.x + Math.cos(a) * (R + k * 30), b.y + Math.sin(a) * (R + k * 30), 3 * (1 - k) + 1, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const label = (text: string, x: number, y: number) => { c.save(); c.translate(x, y); if (turned) c.rotate(-Math.PI / 2); c.strokeText(text, 0, 0); c.fillText(text, 0, 0); c.restore(); };
    for (const p of g.pops) { c.globalAlpha = Math.max(0, 1 - p.t / 1.2); c.font = `900 ${p.text.includes('combo') ? 22 : 18}px 'JetBrains Mono', monospace`; c.lineWidth = 4; c.strokeStyle = 'rgba(40,20,5,.8)'; c.fillStyle = p.text.includes('combo') ? '#ffd43b' : '#fff4e0'; label(p.text, turned ? p.x + 20 + p.t * 30 : p.x, turned ? p.y : p.y - 20 - p.t * 30); }
    c.globalAlpha = 1;
    if (g.phase === 'ready' || g.phase === 'clear' || g.phase === 'lose') {
      const msg = g.phase === 'ready' ? g.track.name : g.phase === 'clear' ? 'The sanctum is safe!' : 'Into the sanctum…';
      c.font = `900 ${turned ? 30 : 38}px 'JetBrains Mono', monospace`; c.lineWidth = 7; c.strokeStyle = 'rgba(40,20,5,.85)'; c.fillStyle = g.phase === 'lose' ? '#ff8787' : '#ffe066'; label(msg, turned ? W * 0.42 : W / 2, turned ? H / 2 : H * 0.42);
    }
    if (g.slow > 0 || g.reverse > 0) { c.font = "800 16px 'JetBrains Mono', monospace"; c.lineWidth = 3; c.strokeStyle = 'rgba(40,20,5,.8)'; c.fillStyle = '#ffe066'; label(g.reverse > 0 ? '⟲ REVERSE' : '⧗ SLOW', turned ? W - 24 : W / 2, turned ? H / 2 : 24); }
    c.restore();
  }
  /** a point on the screen to the temple floor */
  toWorld(px: number, py: number) {
    const lx = (px - this.ox) / this.sc, ly = (py - this.oy) / this.sc;
    return this.turned ? { x: ly, y: H - lx } : { x: lx, y: ly };
  }
}
/** where the aimed shot would first meet the chain (or the edge) */
export function rayHit(g: Game): [number, number] {
  const [sx, sy] = g.track.shooter, dx = Math.cos(g.aim), dy = Math.sin(g.aim);
  let best = 2000;
  for (const b of g.balls as Ball[]) {
    if (b.s <= 0) continue;
    const [x, y] = at(g.track, b.s), px = x - sx, py = y - sy, along = px * dx + py * dy;
    if (along < 0) continue;
    const off = Math.abs(px * dy - py * dx);
    if (off < D * 0.92) { const back = Math.sqrt(Math.max(0, (D * 0.92) ** 2 - off * off)); best = Math.min(best, along - back); }
  }
  return [sx + dx * Math.min(best, 1400), sy + dy * Math.min(best, 1400)];
}
