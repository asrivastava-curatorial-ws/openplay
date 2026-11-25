/** Bhoot Chase drawing: neon double-line walls traced through the wall tiles with rounded corners, laddoos
 *  and flickering diyas, Gappu (who looks where he is going), and the four bhoots — Vetal's horns, Chudail's
 *  hair and backward feet, Brahmarakshas' tilak and sacred thread, Munjya's topknot. */
import { COLS, DX, DY, GHOSTS, ROWS, U, cellAt, frightLook, type Game, type Ghost, type Maze } from './engine';

const TAU = Math.PI * 2;
/** the outline of the walls: segments between the centres of wall tiles that lie on the edge of a wall region */
function outline(m: Maze) {
  const wall = (x: number, y: number) => { if (y < 0 || y >= ROWS) return true; if (x < 0 || x >= COLS) return !m.wrap[y]; return cellAt(m, x, y) === 1; };
  const segs: { x: number; y: number; d: 'h' | 'v' }[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!wall(x, y)) continue;
    if (x + 1 < COLS && wall(x + 1, y) && !(wall(x, y - 1) && wall(x + 1, y - 1) && wall(x, y + 1) && wall(x + 1, y + 1))) segs.push({ x, y, d: 'h' });
    if (y + 1 < ROWS && wall(x, y + 1) && !(wall(x - 1, y) && wall(x - 1, y + 1) && wall(x + 1, y) && wall(x + 1, y + 1))) segs.push({ x, y, d: 'v' });
  }
  // the links at each tile centre: up, left, down, right
  const links = new Map<number, boolean[]>();
  const at = (x: number, y: number) => { const k = y * COLS + x; let l = links.get(k); if (!l) { l = [false, false, false, false]; links.set(k, l); } return l; };
  for (const s of segs) { if (s.d === 'h') { at(s.x, s.y)[3] = true; at(s.x + 1, s.y)[1] = true; } else { at(s.x, s.y)[2] = true; at(s.x, s.y + 1)[0] = true; } }
  return { links, wall };
}

function wallsCanvas(m: Maze, ts: number, edge: string, fill: string, floor: string) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(COLS * ts); c.height = Math.ceil(ROWS * ts);
  const g = c.getContext('2d')!, { links, wall } = outline(m);
  // the bodies of the thick walls
  g.fillStyle = fill;
  for (let y = 0; y < ROWS - 1; y++) for (let x = 0; x < COLS - 1; x++) if (wall(x, y) && wall(x + 1, y) && wall(x, y + 1) && wall(x + 1, y + 1)) g.fillRect((x + 0.5) * ts - 0.5, (y + 0.5) * ts - 0.5, ts + 1, ts + 1);
  const path = new Path2D();
  for (const [k, l] of links) {
    const x = k % COLS, y = (k / COLS) | 0, cx = (x + 0.5) * ts, cy = (y + 0.5) * ts, n = l.filter(Boolean).length;
    const corner = n === 2 && (l[0] || l[2]) && (l[1] || l[3]);
    if (corner) {
      const vy = l[0] ? -1 : 1, hx = l[1] ? -1 : 1, r = ts / 2;
      path.moveTo(cx, cy + vy * r);
      path.arcTo(cx, cy, cx + hx * r, cy, r);
    } else for (let d = 0; d < 4; d++) if (l[d]) { path.moveTo(cx, cy); path.lineTo(cx + DX[d] * ts / 2, cy + DY[d] * ts / 2); }
    if (n === 0) { path.moveTo(cx + ts * 0.2, cy); path.arc(cx, cy, ts * 0.2, 0, TAU); }
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.shadowColor = edge; g.shadowBlur = ts * 0.6;
  g.strokeStyle = edge; g.lineWidth = Math.max(2, ts * 0.34); g.stroke(path);
  g.shadowBlur = 0;
  g.strokeStyle = floor; g.lineWidth = Math.max(0.8, ts * 0.13); g.stroke(path);
  // the door of the house
  g.fillStyle = '#ffb8de';
  g.fillRect(13 * ts, 12 * ts + ts * 0.38, 2 * ts, ts * 0.24);
  return c;
}

export function gappu(g2: CanvasRenderingContext2D, x: number, y: number, r: number, dir: number, open: number, dying = -1) {
  g2.save(); g2.translate(x, y);
  if (dying >= 0) { g2.rotate(dying * 9); const k = Math.max(0, 1 - dying * 0.7); g2.scale(k, k); }
  // the topknot and the tuft of hair
  g2.fillStyle = '#2b1a10';
  g2.beginPath(); g2.ellipse(0, -r * 0.98, r * 0.2, r * 0.16, 0, 0, TAU); g2.fill();
  g2.beginPath(); g2.moveTo(0, -r * 1.08); g2.quadraticCurveTo(r * 0.38, -r * 1.42, r * 0.18, -r * 1.2); g2.lineWidth = r * 0.12; g2.strokeStyle = '#2b1a10'; g2.stroke();
  const gr = g2.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.55, '#ffd23f'); gr.addColorStop(1, '#f08c00');
  g2.fillStyle = gr; g2.beginPath(); g2.arc(0, 0, r, 0, TAU); g2.fill();
  g2.lineWidth = r * 0.06; g2.strokeStyle = 'rgba(120,60,0,.55)'; g2.stroke();
  // tilak and cheeks
  g2.fillStyle = '#e03131'; g2.fillRect(-r * 0.05, -r * 0.82, r * 0.1, r * 0.26);
  g2.fillStyle = 'rgba(255,120,120,.5)'; g2.beginPath(); g2.arc(-r * 0.55, r * 0.18, r * 0.16, 0, TAU); g2.arc(r * 0.55, r * 0.18, r * 0.16, 0, TAU); g2.fill();
  const lx = DX[dir] * r * 0.12, ly = DY[dir] * r * 0.12;
  if (dying >= 0) {
    g2.strokeStyle = '#3a1d00'; g2.lineWidth = r * 0.1;
    for (const s of [-1, 1]) { const ex = s * r * 0.34, ey = -r * 0.22; g2.beginPath(); g2.moveTo(ex - r * 0.12, ey - r * 0.12); g2.lineTo(ex + r * 0.12, ey + r * 0.12); g2.moveTo(ex + r * 0.12, ey - r * 0.12); g2.lineTo(ex - r * 0.12, ey + r * 0.12); g2.stroke(); }
  } else for (const s of [-1, 1]) {
    g2.fillStyle = '#fff'; g2.beginPath(); g2.ellipse(s * r * 0.34 + lx * 0.4, -r * 0.22 + ly * 0.4, r * 0.2, r * 0.24, 0, 0, TAU); g2.fill();
    g2.fillStyle = '#1b1b2f'; g2.beginPath(); g2.arc(s * r * 0.34 + lx, -r * 0.22 + ly, r * 0.11, 0, TAU); g2.fill();
  }
  // the mouth chomps
  const mo = dying >= 0 ? 0.25 : open;
  g2.fillStyle = '#7a1022'; g2.beginPath(); g2.ellipse(lx * 0.5, r * 0.4 + ly * 0.3, r * (0.3 + mo * 0.12), r * (0.05 + mo * 0.3), 0, 0, TAU); g2.fill();
  if (mo > 0.3) { g2.fillStyle = '#ff6b8a'; g2.beginPath(); g2.ellipse(lx * 0.5, r * 0.4 + ly * 0.3 + r * mo * 0.16, r * 0.16, r * 0.09 * mo, 0, 0, TAU); g2.fill(); }
  g2.restore();
}

export function bhoot(g2: CanvasRenderingContext2D, gh: Ghost, x: number, y: number, r: number, t: number, look: 'none' | 'blue' | 'flash') {
  const eyes = gh.mode === 'eyes' || gh.mode === 'enter', col = look === 'blue' ? '#2a3ad0' : look === 'flash' ? '#f2f2ff' : GHOSTS[gh.id].col, id = gh.id;
  g2.save(); g2.translate(x, y + Math.sin(t * 5 + id) * r * 0.05);
  if (!eyes) {
    if (id === 1 && look === 'none') {
      // Chudail's long hair falls behind her
      g2.fillStyle = '#3b1240';
      g2.beginPath(); g2.moveTo(-r * 0.95, -r * 0.3); g2.quadraticCurveTo(-r * 1.25, r * 0.6, -r * 0.8, r * 1.05); g2.lineTo(r * 0.8, r * 1.05); g2.quadraticCurveTo(r * 1.25, r * 0.6, r * 0.95, -r * 0.3); g2.closePath(); g2.fill();
    }
    if (id === 0 && look === 'none') { g2.fillStyle = '#7a0d0d'; for (const s of [-1, 1]) { g2.beginPath(); g2.moveTo(s * r * 0.3, -r * 0.85); g2.lineTo(s * r * 0.62, -r * 1.35); g2.lineTo(s * r * 0.62, -r * 0.62); g2.closePath(); g2.fill(); } }
    if (id === 3 && look === 'none') { g2.fillStyle = '#2b1a10'; g2.beginPath(); g2.ellipse(0, -r * 1.02, r * 0.18, r * 0.24, 0, 0, TAU); g2.fill(); }
    // the sheet, with a hem that ripples
    const gr = g2.createLinearGradient(0, -r, 0, r);
    gr.addColorStop(0, look === 'none' ? lighten(col) : col); gr.addColorStop(1, col);
    g2.fillStyle = gr;
    g2.beginPath(); g2.arc(0, -r * 0.1, r * 0.92, Math.PI, 0);
    const n = 4, w = (r * 1.84) / n, ph = Math.floor(t * 8) % 2;
    g2.lineTo(r * 0.92, r * 0.85);
    for (let i = 0; i < n; i++) { const x0 = r * 0.92 - i * w; g2.quadraticCurveTo(x0 - w * 0.25, r * (ph ? 1.05 : 0.7), x0 - w * 0.5, r * 0.85); g2.quadraticCurveTo(x0 - w * 0.75, r * (ph ? 0.7 : 1.05), x0 - w, r * 0.85); }
    g2.closePath(); g2.fill();
    if (look === 'none') {
      if (id === 2) {
        // the tripundra and the sacred thread
        g2.strokeStyle = '#f8f9fa'; g2.lineWidth = r * 0.07;
        for (let k = 0; k < 3; k++) { g2.beginPath(); g2.moveTo(-r * 0.32, -r * 0.7 + k * r * 0.11); g2.lineTo(r * 0.32, -r * 0.7 + k * r * 0.11); g2.stroke(); }
        g2.fillStyle = '#e03131'; g2.beginPath(); g2.arc(0, -r * 0.59, r * 0.06, 0, TAU); g2.fill();
        g2.strokeStyle = 'rgba(255,255,255,.85)'; g2.lineWidth = r * 0.06; g2.beginPath(); g2.moveTo(-r * 0.6, -r * 0.05); g2.lineTo(r * 0.55, r * 0.75); g2.stroke();
      }
      if (id === 3) { g2.fillStyle = 'rgba(255,255,255,.8)'; g2.fillRect(-r * 0.92, r * 0.35, r * 1.84, r * 0.14); }
      if (id === 1) { g2.fillStyle = '#b5838d'; const back = gh.dir === 3 ? -1 : 1; for (const s of [-1, 1]) { g2.beginPath(); g2.ellipse(s * r * 0.35 + back * r * 0.12, r * 1.02, r * 0.16, r * 0.08, 0, 0, TAU); g2.fill(); } }
    }
  }
  // the eyes
  if (look !== 'none' && !eyes) {
    g2.fillStyle = look === 'flash' ? '#e5534b' : '#ffd8a8';
    for (const s of [-1, 1]) { g2.beginPath(); g2.arc(s * r * 0.3, -r * 0.25, r * 0.12, 0, TAU); g2.fill(); }
    g2.strokeStyle = g2.fillStyle; g2.lineWidth = r * 0.08; g2.beginPath();
    for (let i = 0; i <= 6; i++) { const px = -r * 0.5 + (i * r) / 6, py = r * 0.3 + (i % 2 ? -r * 0.1 : r * 0.06); if (i) g2.lineTo(px, py); else g2.moveTo(px, py); }
    g2.stroke();
  } else {
    const lx = DX[gh.dir] * r * 0.14, ly = DY[gh.dir] * r * 0.14;
    for (const s of [-1, 1]) {
      g2.fillStyle = '#fff'; g2.beginPath(); g2.ellipse(s * r * 0.34 + lx * 0.5, -r * 0.2 + ly * 0.5, r * 0.22, r * 0.28, 0, 0, TAU); g2.fill();
      g2.fillStyle = id === 0 && !eyes ? '#7a0d0d' : '#1c3faa'; g2.beginPath(); g2.arc(s * r * 0.34 + lx, -r * 0.2 + ly, r * 0.12, 0, TAU); g2.fill();
    }
    if (id === 0 && !eyes) { g2.fillStyle = '#fff'; for (const s of [-1, 1]) { g2.beginPath(); g2.moveTo(s * r * 0.18, r * 0.32); g2.lineTo(s * r * 0.1, r * 0.52); g2.lineTo(s * r * 0.02, r * 0.32); g2.closePath(); g2.fill(); } }
  }
  g2.restore();
}
function lighten(hex: string) { const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.min(255, Math.round(v + (255 - v) * 0.35)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

export function treat(g2: CanvasRenderingContext2D, k: number, x: number, y: number, r: number) {
  g2.save(); g2.translate(x, y);
  switch (k) {
    case 0: g2.fillStyle = '#ffb703'; g2.beginPath(); g2.ellipse(0, r * 0.1, r * 0.7, r * 0.85, 0.5, 0, TAU); g2.fill(); g2.fillStyle = '#2f9e44'; g2.beginPath(); g2.ellipse(r * 0.35, -r * 0.8, r * 0.38, r * 0.16, -0.6, 0, TAU); g2.fill(); break;
    case 1: g2.strokeStyle = '#ff8c00'; g2.lineWidth = r * 0.28; g2.beginPath(); for (let a = 0; a < 14; a += 0.2) { const rr = (a / 14) * r * 0.85; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (a) g2.lineTo(px, py); else g2.moveTo(px, py); } g2.stroke(); break;
    case 2: g2.fillStyle = '#e8a33d'; g2.beginPath(); g2.moveTo(0, -r * 0.9); g2.lineTo(r * 0.85, r * 0.7); g2.lineTo(-r * 0.85, r * 0.7); g2.closePath(); g2.fill(); g2.strokeStyle = '#a8641a'; g2.lineWidth = r * 0.1; g2.stroke(); break;
    case 3: g2.fillStyle = '#d4a373'; g2.fillRect(-r * 0.06, r * 0.2, r * 0.12, r * 0.8); g2.fillStyle = '#fde2e4'; g2.beginPath(); g2.moveTo(-r * 0.4, r * 0.3); g2.lineTo(-r * 0.4, -r * 0.5); g2.arc(0, -r * 0.5, r * 0.4, Math.PI, 0); g2.lineTo(r * 0.4, r * 0.3); g2.closePath(); g2.fill(); g2.fillStyle = '#2b8a3e'; g2.fillRect(-r * 0.4, -r * 0.2, r * 0.8, r * 0.1); break;
    case 4: g2.fillStyle = '#f1f3f5'; g2.beginPath(); g2.moveTo(0, -r * 0.8); g2.lineTo(r * 0.8, 0); g2.lineTo(0, r * 0.8); g2.lineTo(-r * 0.8, 0); g2.closePath(); g2.fill(); g2.fillStyle = '#ced4da'; g2.beginPath(); g2.moveTo(0, -r * 0.5); g2.lineTo(r * 0.5, 0); g2.lineTo(0, r * 0.5); g2.lineTo(-r * 0.5, 0); g2.closePath(); g2.fill(); break;
    case 5: g2.fillStyle = '#7f5539'; g2.beginPath(); g2.arc(0, 0, r * 0.8, 0, TAU); g2.fill(); g2.fillStyle = '#3d2817'; for (const [a, b] of [[-0.25, -0.3], [0.25, -0.3], [0, 0.1]]) { g2.beginPath(); g2.arc(a * r, b * r, r * 0.12, 0, TAU); g2.fill(); } break;
    case 6: for (let i = 0; i < 6; i++) { g2.fillStyle = i % 2 ? '#f783ac' : '#faa2c1'; g2.beginPath(); g2.ellipse(Math.cos((i / 6) * TAU) * r * 0.4, Math.sin((i / 6) * TAU) * r * 0.4, r * 0.45, r * 0.2, (i / 6) * TAU, 0, TAU); g2.fill(); } g2.fillStyle = '#ffd43b'; g2.beginPath(); g2.arc(0, 0, r * 0.22, 0, TAU); g2.fill(); break;
    default: g2.fillStyle = '#f2c94c'; g2.beginPath(); g2.moveTo(-r * 0.7, r * 0.6); g2.quadraticCurveTo(-r * 0.6, -r * 0.8, 0, -r * 0.8); g2.quadraticCurveTo(r * 0.6, -r * 0.8, r * 0.7, r * 0.6); g2.closePath(); g2.fill(); g2.fillStyle = '#a07a1c'; g2.beginPath(); g2.arc(0, r * 0.7, r * 0.18, 0, TAU); g2.fill(); break;
  }
  g2.restore();
}

export class View {
  private walls: HTMLCanvasElement | null = null; private wallsFlash: HTMLCanvasElement | null = null; private key = '';
  draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, hi: number, t: number) {
    const ts = Math.min(w / COLS, h / (ROWS + 5)), ox = (w - COLS * ts) / 2, oy = (h - (ROWS + 5) * ts) / 2 + 3 * ts, def = g.maze.def;
    c.fillStyle = def.floor; c.fillRect(0, 0, w, h);
    // a faint glow round the maze
    const vg = c.createRadialGradient(w / 2, h / 2, ts * 4, w / 2, h / 2, Math.max(w, h) * 0.7);
    vg.addColorStop(0, 'rgba(255,255,255,0.04)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
    const key = `${g.mazeIdx}:${ts.toFixed(2)}`;
    if (key !== this.key) { this.key = key; this.walls = wallsCanvas(g.maze, ts, def.edge, hexA(def.wall, 0.35), def.floor); this.wallsFlash = wallsCanvas(g.maze, ts, '#ffffff', 'rgba(255,255,255,0.18)', def.floor); }
    const flash = g.phase === 'clear' && g.phaseT > 0.6 && Math.floor(g.phaseT * 4) % 2 === 0;
    c.drawImage(flash ? this.wallsFlash! : this.walls!, ox, oy, COLS * ts, ROWS * ts);
    const P = (ux: number) => ox + (ux / U) * ts, Q = (uy: number) => oy + (uy / U) * ts;
    // laddoos and diyas
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const v = g.dots[y * COLS + x];
      if (!v) continue;
      const cx = ox + (x + 0.5) * ts, cy = oy + (y + 0.5) * ts;
      if (v === 1) { c.fillStyle = '#f9a03f'; c.beginPath(); c.arc(cx, cy, ts * 0.13, 0, TAU); c.fill(); c.fillStyle = '#ffe0a3'; c.beginPath(); c.arc(cx - ts * 0.04, cy - ts * 0.04, ts * 0.05, 0, TAU); c.fill(); }
      else {
        // a clay diya: the flame always burns, its glow pulses
        const pulse = g.phase !== 'play' ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * 6.3)), fl = 1 + Math.sin(t * 17 + x) * 0.12;
        const glow = c.createRadialGradient(cx, cy - ts * 0.12, 0, cx, cy - ts * 0.12, ts * 0.85);
        glow.addColorStop(0, `rgba(255,190,60,${0.55 * pulse})`); glow.addColorStop(1, 'rgba(255,150,0,0)');
        c.fillStyle = glow; c.beginPath(); c.arc(cx, cy - ts * 0.12, ts * 0.85, 0, TAU); c.fill();
        c.fillStyle = '#c2551b'; c.beginPath(); c.ellipse(cx, cy + ts * 0.1, ts * 0.42, ts * 0.24, 0, 0, Math.PI); c.fill();
        c.fillStyle = '#e8773a'; c.beginPath(); c.ellipse(cx, cy + ts * 0.1, ts * 0.42, ts * 0.08, 0, 0, TAU); c.fill();
        c.fillStyle = '#ffd43b'; c.beginPath(); c.moveTo(cx, cy - ts * 0.48 * fl); c.quadraticCurveTo(cx + ts * 0.2, cy - ts * 0.04, cx, cy + ts * 0.06); c.quadraticCurveTo(cx - ts * 0.2, cy - ts * 0.04, cx, cy - ts * 0.48 * fl); c.fill();
        c.fillStyle = '#fff4c4'; c.beginPath(); c.ellipse(cx, cy - ts * 0.09, ts * 0.05, ts * 0.12, 0, 0, TAU); c.fill();
      }
    }
    if (g.fruit) treat(c, g.fruit.kind, P(14 * U), Q(17 * U + 8), ts * 0.62);
    // the bhoots (hidden while Gappu dies, and the one just eaten while its points show)
    const showGhosts = g.phase !== 'dying' || g.phaseT < 0.5;
    if (g.phase !== 'clear' && g.phase !== 'over' && showGhosts) for (const gh of g.gs) {
      if (g.phase === 'eat' && g.eatAt && gh.mode === 'eyes' && Math.abs(gh.x - g.eatAt.x) < 2 && Math.abs(gh.y - g.eatAt.y) < 2) continue;
      bhoot(c, gh, wrapX(P(gh.x), ox, ts), Q(gh.y), ts * 0.78, t, frightLook(g, gh));
    }
    // Gappu
    if (g.phase !== 'over') {
      const p = g.p, dying = g.phase === 'dying' ? Math.max(0, g.phaseT - 0.5) : -1;
      if (dying < 1.2) gappu(c, wrapX(P(p.x), ox, ts), Q(p.y), ts * 0.78, p.dir, p.moving && g.phase === 'play' ? (Math.sin(p.chomp) + 1) / 2 : 0.35, dying);
    }
    // points
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const pp of g.pops) { c.globalAlpha = Math.max(0, 1 - pp.t / 1.6); c.fillStyle = pp.col; c.font = `800 ${ts * 0.8}px 'JetBrains Mono', monospace`; c.fillText(pp.text, P(pp.x), Q(pp.y) - pp.t * ts * 0.6); }
    c.globalAlpha = 1;
    const mid = ox + COLS * ts / 2;
    if (g.phase === 'ready') { c.fillStyle = '#ffd43b'; c.font = `900 ${ts * 1.05}px 'JetBrains Mono', monospace`; c.fillText('READY!', mid, oy + 17.5 * ts); }
    if (g.phase === 'over') { c.fillStyle = '#ff5a4f'; c.font = `900 ${ts * 1.05}px 'JetBrains Mono', monospace`; c.fillText('GAME  OVER', mid, oy + 17.5 * ts); }
    // the scores above and the lives and treats below
    c.font = `800 ${ts * 0.85}px 'JetBrains Mono', monospace`; c.fillStyle = '#e6edf3';
    c.textAlign = 'left'; c.fillText('SCORE', ox + ts, oy - 2.3 * ts); c.fillStyle = '#ffd43b'; c.fillText(String(g.score), ox + ts, oy - 1.2 * ts);
    c.textAlign = 'center'; c.fillStyle = '#e6edf3'; c.fillText('HIGH', mid, oy - 2.3 * ts); c.fillStyle = '#ffd43b'; c.fillText(String(Math.max(hi, g.score)), mid, oy - 1.2 * ts);
    c.textAlign = 'right'; c.fillStyle = '#e6edf3'; c.fillText(`LEVEL ${g.level}`, ox + (COLS - 1) * ts, oy - 2.3 * ts); c.fillStyle = def.edge; c.fillText(def.name.toUpperCase(), ox + (COLS - 1) * ts, oy - 1.2 * ts);
    const by = oy + (ROWS + 1) * ts;
    for (let i = 0; i < Math.min(6, g.lives - (g.phase === 'ready' || g.phase === 'over' ? 0 : 1)); i++) gappu(c, ox + (1.6 + i * 1.9) * ts, by, ts * 0.62, 1, 0.3);
    // the level counter: a treat for each of the last seven levels
    for (let l = g.level, i = 0; l >= 1 && i < 7; l--, i++) treat(c, treatForLevel(l), ox + (COLS - 1.6 - i * 1.8) * ts, by, ts * 0.55);
  }
}
const treatForLevel = (level: number) => (level === 1 ? 0 : level === 2 ? 1 : level <= 4 ? 2 : level <= 6 ? 3 : level <= 8 ? 4 : level <= 10 ? 5 : level <= 12 ? 6 : 7);
function wrapX(px: number, ox: number, ts: number) { const l = ox - ts * 0.6, r = ox + COLS * ts + ts * 0.6; return px < l ? px + COLS * ts : px > r ? px - COLS * ts : px; }
function hexA(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
