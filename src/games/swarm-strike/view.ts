/** Swarm Strike — drawing. The play field is 360 × 480 logical pixels; everything is vector art
 *  drawn in code (gradients, glow and particles), with the backgrounds painted once per stage. */
import { BOSS_NAME, H, W, type BossKind, type Foe, type Game, type ItemKind, type Theme } from './engine';
import { STAGES } from './stages';

type Ctx = CanvasRenderingContext2D;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d')! }; };
const rnd = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const FONT = "'JetBrains Mono', monospace";
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ backgrounds
interface Star { x: number; y: number; s: number; b: number }
interface Rock { x: number; y: number; r: number; sp: number; rot: number; vr: number; pts: number[]; c: string }
interface Bg { tile?: HTMLCanvasElement; stars: Star[][]; rocks: Rock[]; neb?: HTMLCanvasElement; planet?: HTMLCanvasElement }
function blob(g: Ctx, x: number, y: number, r: number, inner: string, outer: string, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = 1;
}
/** draw something at y and again one tile up and down, so the tile repeats without a seam */
const wrap = (th: number, y: number, f: (y: number) => void) => { f(y); f(y - th); f(y + th); };
function makeBg(theme: Theme): Bg {
  const r = rnd(theme.length * 977 + 13), bg: Bg = { stars: [], rocks: [] };
  const layer = (n: number, s: number, b: number) => Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, s, b: b * (0.6 + r() * 0.4) }));
  bg.stars = [layer(70, 1, 0.45), layer(40, 1.5, 0.7), layer(18, 2, 1)];
  if (theme === 'orbit' || theme === 'belt') {
    const n = mk(W, H * 2), g = n.g;
    const cols = theme === 'orbit' ? ['rgba(80,60,200,0.22)', 'rgba(30,140,220,0.18)', 'rgba(160,40,160,0.16)'] : ['rgba(160,90,40,0.18)', 'rgba(120,40,90,0.16)', 'rgba(60,80,160,0.14)'];
    for (let i = 0; i < 14; i++) wrap(H * 2, r() * H * 2, (y) => blob(g, r() * W, y, 60 + r() * 120, cols[i % 3], 'rgba(0,0,0,0)'));
    bg.neb = n.c;
    if (theme === 'orbit') {
      const p = mk(260, 260), q = p.g, R = 110;
      const gr = q.createRadialGradient(95, 95, 10, 130, 130, R); gr.addColorStop(0, '#f4efe2'); gr.addColorStop(0.55, '#aaa293'); gr.addColorStop(1, '#4a453b');
      q.fillStyle = gr; q.beginPath(); q.arc(130, 130, R, 0, TAU); q.fill();
      q.save(); q.beginPath(); q.arc(130, 130, R, 0, TAU); q.clip();
      for (let i = 0; i < 26; i++) { const cx = 30 + r() * 200, cy = 30 + r() * 200, cr = 4 + r() * 16; q.fillStyle = 'rgba(40,36,30,0.35)'; q.beginPath(); q.arc(cx, cy, cr, 0, TAU); q.fill(); q.strokeStyle = 'rgba(255,250,235,0.25)'; q.lineWidth = 1.5; q.beginPath(); q.arc(cx - 1, cy - 1, cr, Math.PI * 0.9, Math.PI * 1.7); q.stroke(); }
      const sh = q.createRadialGradient(60, 60, R * 0.8, 130, 130, R * 1.25); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,10,0.7)'); q.fillStyle = sh; q.fillRect(0, 0, 260, 260);
      q.restore();
      q.strokeStyle = 'rgba(140,180,255,0.25)'; q.lineWidth = 3; q.beginPath(); q.arc(130, 130, R + 2, Math.PI * 0.8, Math.PI * 1.6); q.stroke();
      bg.planet = p.c;
    } else {
      for (let i = 0; i < 22; i++) {
        const rad = 8 + r() * (i < 4 ? 46 : 22), pts: number[] = [], k = 9;
        for (let j = 0; j < k; j++) pts.push(rad * (0.72 + r() * 0.35));
        bg.rocks.push({ x: r() * W, y: r() * H * 1.6, r: rad, sp: 0.4 + (rad / 60) * 1.4, rot: r() * TAU, vr: (r() - 0.5) * 0.6, pts, c: ['#6b5a4a', '#5a5660', '#7a6650', '#4e4a52'][i % 4] });
      }
    }
    return bg;
  }
  // ground stages: a tall tile that repeats
  const th = 720, t = mk(W, th), g = t.g;
  if (theme === 'moon') {
    g.fillStyle = '#3b2f45'; g.fillRect(0, 0, W, th);
    for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * th, rr = 6 + r() * 30, c = r() < 0.5 ? 'rgba(90,70,100,0.5)' : 'rgba(25,18,32,0.45)'; wrap(th, y, (yy) => blob(g, x, yy, rr, c, 'rgba(0,0,0,0)')); }
    for (let i = 0; i < 6; i++) { // glowing goo channels
      const x0 = r() * W, y0 = r() * th, len = 80 + r() * 160, wob = r() * 40;
      wrap(th, y0, (yy) => { g.strokeStyle = 'rgba(80,255,120,0.18)'; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + wob, yy + len / 3, x0 - wob, yy + (len * 2) / 3, x0 + wob / 2, yy + len); g.stroke(); g.strokeStyle = 'rgba(150,255,170,0.55)'; g.lineWidth = 4; g.stroke(); });
    }
    for (let i = 0; i < 22; i++) { // craters
      const x = r() * W, y = r() * th, cr = 10 + r() * 34;
      wrap(th, y, (yy) => {
        g.fillStyle = 'rgba(18,12,24,0.7)'; g.beginPath(); g.ellipse(x, yy, cr, cr * 0.75, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(170,140,190,0.45)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, yy, cr, cr * 0.75, 0, Math.PI * 0.1, Math.PI * 0.95); g.stroke();
        g.strokeStyle = 'rgba(10,5,15,0.6)'; g.beginPath(); g.ellipse(x, yy, cr, cr * 0.75, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      });
    }
    for (let i = 0; i < 12; i++) { // hive mounds with glowing holes
      const x = r() * W, y = r() * th, mr = 12 + r() * 14;
      wrap(th, y, (yy) => { blob(g, x, yy, mr, '#6d4a3a', '#2a1a14'); for (let j = 0; j < 3; j++) blob(g, x + (j - 1) * mr * 0.45, yy + (j % 2) * 4 - 2, mr * 0.18, '#ffd166', 'rgba(255,120,40,0)'); });
    }
  } else if (theme === 'burrow') {
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#2a0a10'); gr.addColorStop(0.5, '#4a1620'); gr.addColorStop(1, '#2a0a10');
    g.fillStyle = gr; g.fillRect(0, 0, W, th);
    for (let i = 0; i < 40; i++) { // veins
      const x0 = 40 + r() * (W - 80), y0 = r() * th, col = `rgba(${Math.round(150 + r() * 80)},30,50,0.35)`, lw = 1 + r() * 2.5, steps = Array.from({ length: 6 }, () => [(r() - 0.5) * 40, 12 + r() * 20]);
      wrap(th, y0, (yy) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, yy); let x = x0, y = yy; for (const [sx, sy] of steps) { x += sx; y += sy; g.lineTo(x, y); } g.stroke(); });
    }
    for (let i = 0; i < 18; i++) { const x = 60 + r() * (W - 120), y = r() * th, rr = 8 + r() * 10; wrap(th, y, (yy) => blob(g, x, yy, rr, 'rgba(255,170,90,0.5)', 'rgba(120,20,30,0)')); }
    for (const side of [0, 1]) { // ribbed walls
      for (let y = -48; y < th + 48; y += 6) {
        const w = 44 + Math.sin((y / th) * TAU * 3 + side) * 16 + Math.sin((y / th) * TAU * 7) * 6;
        const x0 = side ? W - w : 0;
        const wg = g.createLinearGradient(side ? W : 0, 0, side ? W - w : w, 0); wg.addColorStop(0, '#12030a'); wg.addColorStop(0.75, '#6b2433'); wg.addColorStop(1, '#a8444f');
        g.fillStyle = wg; g.fillRect(x0, y, w, 7);
        if (y % 24 === 0) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, y, w, 2); }
      }
    }
  } else {
    g.fillStyle = '#1d0f24'; g.fillRect(0, 0, W, th);
    const hr = 16, hw = hr * Math.sqrt(3);
    for (let row = -1; row * hr * 1.5 < th + hr; row++) for (let col = -1; col * hw < W + hw; col++) {
      const rows = Math.round(th / (hr * 1.5)), cx = col * hw + (Math.abs(row) % 2 ? hw / 2 : 0), cy = row * hr * 1.5, glow = ((Math.sin((((row % rows) + rows) % rows) * 12.9898 + col * 78.233) * 43758.5453) % 1 + 1) % 1;
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g.lineTo(cx + Math.cos(a) * (hr - 1.5), cy + Math.sin(a) * (hr - 1.5)); } g.closePath();
      g.fillStyle = glow < 0.08 ? '#7a4a10' : glow < 0.2 ? '#3d2416' : '#2a1520'; g.fill();
      g.strokeStyle = '#4a2a35'; g.lineWidth = 2; g.stroke();
      if (glow < 0.08) blob(g, cx, cy, hr * 0.8, 'rgba(255,200,80,0.6)', 'rgba(255,140,0,0)');
    }
    for (let i = 0; i < 16; i++) { // eggs
      const x = r() * W, y = r() * th;
      const rot = (r() - 0.5) * 0.8;
      wrap(th, y, (yy) => { const eg = g.createRadialGradient(x - 3, yy - 5, 1, x, yy, 13); eg.addColorStop(0, '#fff6d8'); eg.addColorStop(0.7, '#c9b48a'); eg.addColorStop(1, '#5a4630'); g.fillStyle = eg; g.beginPath(); g.ellipse(x, yy, 8, 12, rot, 0, TAU); g.fill(); });
    }
  }
  bg.tile = t.c;
  return bg;
}

// ------------------------------------------------------------------ pre-drawn glowing bullets
const SPR = new Map<string, HTMLCanvasElement>();
function glowSprite(key: string, r: number, core: string, edge: string) {
  let c = SPR.get(key);
  if (c) return c;
  const s = Math.ceil(r * 4), o = mk(s, s), g = o.g, m = s / 2;
  blob(g, m, m, r * 2, edge.replace('1)', '0.35)'), edge.replace('1)', '0)'));
  const gr = g.createRadialGradient(m, m, 0, m, m, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, core); gr.addColorStop(1, edge);
  g.fillStyle = gr; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill();
  SPR.set(key, o.c); return o.c;
}

// ------------------------------------------------------------------ particles
interface Part { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; s: number; k: 'spark' | 'smoke' | 'ring' | 'flash' | 'chunk' | 'text'; text?: string }
const GOO: Record<string, string[]> = {
  drone: ['#b6ff6a', '#4caf50'], wasp: ['#ffd23f', '#ff9f1c'], beetle: ['#b48cff', '#6e40c9'], spider: ['#ff6b6b', '#8b1a1a'], mantis: ['#7ee787', '#2ea043'],
  carrier: ['#ffe0a3', '#ff9f43'], turret: ['#ff9f43', '#8d5524'], spiderling: ['#ff6b6b'], juggernaut: ['#ffd166', '#c77d2e'], pod: ['#e599f7', '#9c36b5'], ship: ['#9ecbff', '#ffffff', '#ffd166'],
};

export class Renderer {
  bg: Bg;
  theme: Theme;
  parts: Part[] = [];
  shake = 0;
  flash = 0;
  wave = 0;
  waveX = 0;
  waveY = 0;
  constructor(theme: Theme) { this.theme = theme; this.bg = makeBg(theme); }

  burst(x: number, y: number, cols: string[], n: number, sp: number, life = 0.6, s = 2) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.25 + Math.random() * 0.75); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: life * (0.6 + Math.random() * 0.4), c: cols[i % cols.length], s, k: 'spark' }); }
  }
  ring(x: number, y: number, r: number, c: string, life = 0.4) { this.parts.push({ x, y, vx: 0, vy: 0, t: 0, life, c, s: r, k: 'ring' }); }
  flashAt(x: number, y: number, r: number, c = '#fff', life = 0.18) { this.parts.push({ x, y, vx: 0, vy: 0, t: 0, life, c, s: r, k: 'flash' }); }

  effects(g: Game) {
    for (const f of g.fx) {
      const cols = GOO[f.c ?? ''] ?? ['#ffd166', '#ff7b72'];
      switch (f.k) {
        case 'hit': this.burst(f.x, f.y, f.c === 'laser' ? ['#bff6ff', '#58e1ff'] : ['#fff6c2', '#ffd166'], f.c === 'missile' ? 6 : 2, 90, 0.2, 1.5); break;
        case 'boom': this.flashAt(f.x, f.y, 16); this.ring(f.x, f.y, 18, '#ffb35c'); this.burst(f.x, f.y, [...cols, '#ffd166'], 12, 140, 0.5); break;
        case 'big':
          this.flashAt(f.x, f.y, 40, '#fff', 0.25); this.ring(f.x, f.y, 34, '#ffb35c', 0.5); this.ring(f.x, f.y, 52, '#ff7b72', 0.7);
          this.burst(f.x, f.y, [...cols, '#ffd166', '#ff7b72'], 30, 200, 0.8, 2.5);
          for (let i = 0; i < 8; i++) this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, t: 0, life: 1, c: '#5a4a3a', s: 3 + Math.random() * 3, k: 'chunk' });
          this.shake = Math.max(this.shake, 0.25);
          break;
        case 'huge':
          this.wave = 0.01; this.waveX = f.x; this.waveY = f.y;
          for (let i = 0; i < 9; i++) setTimeout(() => { const x = f.x + (Math.random() - 0.5) * 90, y = f.y + (Math.random() - 0.5) * 70; this.flashAt(x, y, 36); this.ring(x, y, 40, '#ffb35c', 0.6); this.burst(x, y, ['#ffd166', '#ff7b72', '#fff'], 26, 220, 0.9, 3); this.shake = 0.5; }, i * 160);
          this.flash = 0.6;
          break;
        case 'bomb': this.wave = 0.01; this.waveX = f.x; this.waveY = f.y; this.flash = 0.5; this.shake = 0.5; break;
        case 'pick': this.ring(f.x, f.y, 16, '#ffffff', 0.3); this.burst(f.x, f.y, ['#ffffff', '#ffe066'], 8, 80, 0.4, 1.5); break;
        case 'text': this.parts.push({ x: f.x, y: f.y, vx: 0, vy: -26, t: 0, life: 1.1, c: f.c ?? '#ffe066', s: 11, k: 'text', text: f.text }); break;
      }
    }
    g.fx.length = 0;
  }

  draw(out: Ctx, cw: number, ch: number, g: Game, t: number, dt: number, hud = true) {
    this.effects(g);
    const s = Math.min(cw / W, ch / H), ox = (cw - W * s) / 2, oy = (ch - H * s) / 2;
    out.setTransform(1, 0, 0, 1, 0, 0);
    const side = out.createLinearGradient(0, 0, cw, 0); side.addColorStop(0, '#05070f'); side.addColorStop(0.5, '#0b1330'); side.addColorStop(1, '#05070f');
    out.fillStyle = side; out.fillRect(0, 0, cw, ch);
    if (ox > 4) { out.fillStyle = 'rgba(88,166,255,0.25)'; out.fillRect(ox - 2, 0, 2, ch); out.fillRect(ox + W * s, 0, 2, ch); }
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake > 0 ? this.shake * 7 : 0;
    out.setTransform(s, 0, 0, s, ox + (Math.random() - 0.5) * sh * s, oy + (Math.random() - 0.5) * sh * s);
    out.save(); out.beginPath(); out.rect(0, 0, W, H); out.clip();
    this.background(out, g, t);
    // ground targets, then pick-ups, then everything that flies
    for (const f of g.foes) if (f.mv === 'ground') this.foe(out, f, t, g);
    for (const it of g.items) item(out, it.k, it.x, it.y, it.t);
    for (const f of g.foes) if (f.mv !== 'ground') this.foe(out, f, t, g);
    this.playerShots(out, g, t);
    this.ship(out, g, t);
    this.enemyFire(out, g, t);
    this.particles(out, dt);
    if (this.wave > 0) {
      this.wave += dt;
      const r = this.wave * 700;
      out.globalCompositeOperation = 'lighter';
      out.strokeStyle = `rgba(160,220,255,${Math.max(0, 0.8 - this.wave)})`; out.lineWidth = 18 * (1 - Math.min(1, this.wave)); out.beginPath(); out.arc(this.waveX, this.waveY, r, 0, TAU); out.stroke();
      out.globalCompositeOperation = 'source-over';
      if (this.wave > 1.1) this.wave = 0;
    }
    if (this.flash > 0) { out.fillStyle = `rgba(255,255,255,${Math.min(0.8, this.flash)})`; out.fillRect(0, 0, W, H); this.flash -= dt * 1.6; }
    if (hud) this.hud(out, g, t);
    out.restore();
  }

  background(g: Ctx, gm: Game, t: number) {
    const th = this.theme, sc = gm.scroll;
    if (th === 'orbit' || th === 'belt') {
      const gr = g.createLinearGradient(0, 0, 0, H);
      if (th === 'orbit') { gr.addColorStop(0, '#02030c'); gr.addColorStop(1, '#0a1030'); } else { gr.addColorStop(0, '#0b0608'); gr.addColorStop(1, '#1c1018'); }
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const nh = H * 2, ny = Math.round(sc * 0.25) % nh;
      if (this.bg.neb) { g.drawImage(this.bg.neb, 0, ny - nh); g.drawImage(this.bg.neb, 0, ny); }
      this.stars(g, sc);
      if (this.bg.planet) { const py = ((sc * 0.12 + 140) % (H + 520)) - 260; g.drawImage(this.bg.planet, W - 190, py); }
      for (const r of this.bg.rocks) {
        const span = H * 1.6 + 120, y = ((r.y + sc * r.sp) % span) - 60, a = r.rot + t * r.vr, n = r.pts.length;
        g.save(); g.translate(r.x, y); g.rotate(a);
        const rg = g.createRadialGradient(-r.r * 0.35, -r.r * 0.35, r.r * 0.1, 0, 0, r.r * 1.1); rg.addColorStop(0, '#c9b59a'); rg.addColorStop(0.5, r.c); rg.addColorStop(1, '#141014');
        g.fillStyle = rg; g.beginPath(); r.pts.forEach((d, i) => { const q = (i / n) * TAU; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); }); g.closePath(); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(r.r * 0.2, r.r * 0.15, r.r * 0.22, 0, TAU); g.fill();
        g.restore();
      }
      return;
    }
    const tile = this.bg.tile!, tH = tile.height, y = Math.round(sc) % tH;
    g.drawImage(tile, 0, y - tH); g.drawImage(tile, 0, y);
    if (th === 'burrow') { g.fillStyle = `rgba(255,60,80,${0.05 + 0.05 * Math.sin(t * 2.4)})`; g.fillRect(0, 0, W, H); }
    if (th === 'nest') { const p = 0.5 + 0.5 * Math.sin(t * 1.6); blob(g, W / 2, H * 0.35, 260, `rgba(255,150,40,${0.08 + p * 0.06})`, 'rgba(255,100,0,0)'); }
    if (th === 'moon') { const vg = g.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(0,0,0,0.35)'); vg.addColorStop(0.3, 'rgba(0,0,0,0)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
  }
  stars(g: Ctx, sc: number) {
    const sp = [0.35, 0.8, 1.6];
    this.bg.stars.forEach((layer, i) => {
      for (const st of layer) { const y = (st.y + sc * sp[i]) % H; g.fillStyle = `rgba(220,230,255,${st.b})`; g.fillRect(st.x, y, st.s, st.s * (i === 2 ? 2.5 : 1)); }
    });
  }

  // ---------------------------------------------------------------- the ship and its guns
  ship(g: Ctx, gm: Game, t: number) {
    const s = gm.ship;
    if (s.dead > 0) return;
    if (s.inv > 0 && s.bombT <= 0 && Math.floor(t * 16) % 2) g.globalAlpha = 0.35;
    // the laser
    if (s.laser > 0) {
      const w = [0, 5, 8, 12][s.subLv] * s.laser, fl = 0.8 + Math.random() * 0.4;
      g.globalCompositeOperation = 'lighter';
      const lg = g.createLinearGradient(s.x - w * 2, 0, s.x + w * 2, 0); lg.addColorStop(0, 'rgba(40,180,255,0)'); lg.addColorStop(0.5, `rgba(80,210,255,${0.55 * fl})`); lg.addColorStop(1, 'rgba(40,180,255,0)');
      g.fillStyle = lg; g.fillRect(s.x - w * 2, 0, w * 4, s.y - 12);
      g.fillStyle = `rgba(230,250,255,${0.9 * fl})`; g.fillRect(s.x - w * 0.3, 0, w * 0.6, s.y - 12);
      blob(g, s.x, s.y - 16, w * 2.2, 'rgba(220,250,255,0.9)', 'rgba(40,180,255,0)');
      g.globalCompositeOperation = 'source-over';
    }
    g.save(); g.translate(s.x, s.y);
    const bank = Math.max(-1, Math.min(1, s.vx / 200));
    // engine flames
    g.globalCompositeOperation = 'lighter';
    for (const sd of [-1, 1]) {
      const len = 10 + Math.random() * 7, fx = sd * 5.5;
      const fg = g.createLinearGradient(0, 10, 0, 10 + len); fg.addColorStop(0, 'rgba(255,240,180,0.95)'); fg.addColorStop(0.4, 'rgba(255,150,40,0.8)'); fg.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = fg; g.beginPath(); g.moveTo(fx - 3, 10); g.lineTo(fx + 3, 10); g.lineTo(fx, 10 + len); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.scale(1 - Math.abs(bank) * 0.22, 1);
    // wings
    const wg = g.createLinearGradient(-16, 0, 16, 0); wg.addColorStop(0, '#1b3a6b'); wg.addColorStop(0.5 + bank * 0.2, '#4f8ff7'); wg.addColorStop(1, '#1b3a6b');
    g.fillStyle = wg; g.beginPath(); g.moveTo(0, -6); g.lineTo(17, 8); g.lineTo(15, 12); g.lineTo(4, 9); g.lineTo(-4, 9); g.lineTo(-15, 12); g.lineTo(-17, 8); g.closePath(); g.fill();
    g.strokeStyle = '#9ecbff'; g.lineWidth = 1; g.beginPath(); g.moveTo(17, 8); g.lineTo(5, 0); g.moveTo(-17, 8); g.lineTo(-5, 0); g.stroke();
    // fuselage
    const hg = g.createLinearGradient(-6, 0, 6, 0); hg.addColorStop(0, '#5b6878'); hg.addColorStop(0.45 - bank * 0.2, '#eef3f8'); hg.addColorStop(1, '#4a5563');
    g.fillStyle = hg; g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(6, -6, 6, 6); g.lineTo(4, 12); g.lineTo(-4, 12); g.lineTo(-6, 6); g.quadraticCurveTo(-6, -6, 0, -18); g.fill();
    // cockpit
    const cg = g.createLinearGradient(0, -12, 0, 0); cg.addColorStop(0, '#d8fbff'); cg.addColorStop(1, '#1d8fd1');
    g.fillStyle = cg; g.beginPath(); g.ellipse(bank * 0.8, -6, 2.6, 5.5, 0, 0, TAU); g.fill();
    // wing-tip lights
    g.fillStyle = Math.floor(t * 3) % 2 ? '#ff5555' : '#661111'; g.fillRect(-17, 7, 2, 2);
    g.fillStyle = Math.floor(t * 3) % 2 ? '#55ff88' : '#115522'; g.fillRect(15, 7, 2, 2);
    g.restore();
    if (s.shield) { const p = 0.55 + 0.2 * Math.sin(t * 6); g.strokeStyle = `rgba(120,200,255,${p})`; g.lineWidth = 2; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = (k * TAU) / 6 + t; g.lineTo(s.x + Math.cos(a) * 24, s.y + Math.sin(a) * 24); } g.stroke(); blob(g, s.x, s.y, 26, 'rgba(80,160,255,0)', 'rgba(80,160,255,0.18)'); }
    if (s.inv > 0 && s.bombT <= 0) { g.globalAlpha = 1; }
    // the hit box shows while moving slowly
    if (s.inv <= 0) { g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x, s.y, 2.2, 0, TAU); g.fill(); g.strokeStyle = '#ff5c8a'; g.lineWidth = 1; g.stroke(); }
    g.globalAlpha = 1;
  }
  playerShots(g: Ctx, gm: Game, t: number) {
    g.globalCompositeOperation = 'lighter';
    for (const sh of gm.shots) {
      if (sh.k === 'main') { g.fillStyle = 'rgba(255,230,120,0.35)'; g.fillRect(sh.x - 2.5, sh.y - 7, 5, 16); g.fillStyle = '#fffbe6'; g.fillRect(sh.x - 1, sh.y - 6, 2, 13); }
      else if (sh.k === 'spread') { g.drawImage(glowSprite('sp', 3, '#ffb35c', 'rgba(255,120,40,1)'), sh.x - 6, sh.y - 6); }
      else {
        const a = Math.atan2(sh.vy, sh.vx);
        if (Math.random() < 0.6) this.parts.push({ x: sh.x - Math.cos(a) * 6, y: sh.y - Math.sin(a) * 6, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, t: 0, life: 0.45, c: 'rgba(200,200,210,0.5)', s: 3, k: 'smoke' });
        g.save(); g.translate(sh.x, sh.y); g.rotate(a);
        g.fillStyle = '#d7f5dc'; g.fillRect(-5, -1.5, 9, 3); g.fillStyle = '#3fb950'; g.fillRect(2, -1.5, 3, 3);
        g.fillStyle = 'rgba(255,170,60,0.9)'; g.fillRect(-9, -1, 4, 2);
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
  enemyFire(g: Ctx, gm: Game, t: number) {
    for (const bm of gm.beams) {
      const len = 700, ex = bm.x + Math.cos(bm.ang) * len, ey = bm.y + Math.sin(bm.ang) * len;
      if (bm.warn > 0) { g.strokeStyle = `rgba(255,80,120,${0.35 + 0.35 * Math.sin(t * 40)})`; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(bm.x, bm.y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]); continue; }
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,60,120,0.45)'; g.lineWidth = bm.w * 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(bm.x, bm.y); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = 'rgba(255,220,240,0.95)'; g.lineWidth = bm.w * 0.5; g.stroke();
      g.globalCompositeOperation = 'source-over';
    }
    g.globalCompositeOperation = 'lighter';
    for (const b of gm.bullets) {
      if (b.k === 'needle') {
        const a = Math.atan2(b.vy, b.vx);
        g.save(); g.translate(b.x, b.y); g.rotate(a);
        g.fillStyle = 'rgba(80,255,200,0.45)'; g.beginPath(); g.ellipse(0, 0, 9, 4, 0, 0, TAU); g.fill();
        g.fillStyle = '#eafff6'; g.beginPath(); g.ellipse(0, 0, 6, 1.8, 0, 0, TAU); g.fill();
        g.restore();
      } else if (b.k === 'web') {
        g.drawImage(glowSprite('web', 6, '#e8e8f0', 'rgba(170,170,200,1)'), b.x - 12, b.y - 12);
        g.strokeStyle = 'rgba(90,90,120,0.8)'; g.lineWidth = 0.8; g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * 0.785 + t; g.moveTo(b.x - Math.cos(a) * 6, b.y - Math.sin(a) * 6); g.lineTo(b.x + Math.cos(a) * 6, b.y + Math.sin(a) * 6); } g.stroke();
      } else if (b.k === 'big') g.drawImage(glowSprite('big', 7, '#ffb35c', 'rgba(255,90,30,1)'), b.x - 14, b.y - 14);
      else g.drawImage(glowSprite('orb', 4, '#ff7aa8', 'rgba(255,40,110,1)'), b.x - 8, b.y - 8);
    }
    g.globalCompositeOperation = 'source-over';
  }
  particles(g: Ctx, dt: number) {
    for (const p of this.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2; p.vy *= 1 - dt * 2;
      const k = 1 - p.t / p.life;
      if (k <= 0) continue;
      switch (p.k) {
        case 'spark': g.globalCompositeOperation = 'lighter'; g.fillStyle = p.c; g.globalAlpha = k; g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); break;
        case 'smoke': g.globalAlpha = k * 0.6; g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s * (2 - k), 0, TAU); g.fill(); break;
        case 'chunk': g.globalAlpha = k; g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); break;
        case 'ring': g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.strokeStyle = p.c; g.lineWidth = 3 * k + 0.5; g.beginPath(); g.arc(p.x, p.y, p.s * (1.2 - k * 0.9), 0, TAU); g.stroke(); break;
        case 'flash': g.globalCompositeOperation = 'lighter'; blob(g, p.x, p.y, p.s * (0.6 + 0.4 * (1 - k)), `rgba(255,255,230,${k})`, 'rgba(255,160,60,0)'); break;
        case 'text': g.globalAlpha = Math.min(1, k * 2); g.font = `800 ${p.s}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(p.text!, p.x + 1, p.y + 1); g.fillStyle = p.c; g.fillText(p.text!, p.x, p.y); break;
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
  }

  // ---------------------------------------------------------------- the swarm
  foe(g: Ctx, f: Foe, t: number, gm: Game) {
    const tt = t + f.id * 0.37;
    g.save(); g.translate(f.x, f.y);
    if (f.k === 'spider' && f.mv === 'hover') { g.strokeStyle = 'rgba(220,220,235,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -f.y - 5); g.lineTo(0, -8); g.stroke(); }
    if (f.k === 'widow') { g.strokeStyle = 'rgba(220,220,235,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -f.y - 5); g.lineTo(0, -30); g.stroke(); }
    if ((f.mv === 'dive' && f.a) || f.mv === 'chase' || f.mv === 'crawl') g.rotate(f.ang - Math.PI / 2);
    if (f.mv === 'sideL' || f.mv === 'sideR') g.rotate(f.mv === 'sideL' ? -0.7 : 0.7);
    switch (f.k) {
      case 'drone': drone(g, tt); break;
      case 'wasp': wasp(g, tt, 1); break;
      case 'beetle': beetle(g, tt, 1, ['#8f6bff', '#3a2470', '#140b26']); break;
      case 'spider': spider(g, tt, 1, false); break;
      case 'spiderling': spider(g, tt, 0.5, false); break;
      case 'mantis': mantis(g, tt, 1); break;
      case 'carrier': carrier(g, tt); break;
      case 'turret': turret(g, tt, Math.atan2(gm.ship.y - f.y, gm.ship.x - f.x)); break;
      case 'pod': pod(g, tt); break;
      case 'juggernaut': beetle(g, tt, 2.15, ['#ffd27a', '#a8641f', '#3a1f08'], true); break;
      case 'queen': wasp(g, tt, 3.6, true); break;
      case 'ironshell': beetle(g, tt, 3.1, ['#8fb3d9', '#2f4a6b', '#0b1420'], true, true); break;
      case 'widow': spider(g, tt, 3.1, true); break;
      case 'empress': mantis(g, tt, 2.8, true); break;
      case 'hivemind': hivemind(g, tt, gm); break;
    }
    // a white flash when hit
    if (f.flash > 0) { g.globalCompositeOperation = 'lighter'; blob(g, 0, 0, f.r * 1.1, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }

  // ---------------------------------------------------------------- heads-up display
  hud(g: Ctx, gm: Game, t: number) {
    const s = gm.ship;
    g.textBaseline = 'top'; g.font = `700 11px ${FONT}`;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, W, 17);
    g.textAlign = 'left'; g.fillStyle = '#8b949e'; g.fillText('SCORE', 6, 3); g.fillStyle = '#ffe066'; g.fillText(String(gm.score).padStart(8, '0'), 46, 3);
    g.textAlign = 'right'; g.fillStyle = '#8b949e'; g.fillText(`STAGE ${gm.stage + 1}`, W - 6, 3);
    // lives and bombs
    for (let i = 0; i < Math.min(6, Math.max(0, s.lives)); i++) miniShip(g, 12 + i * 15, H - 14);
    for (let i = 0; i < Math.min(6, s.bombs); i++) { blob(g, 12 + i * 14, H - 32, 5.5, '#ffd8a8', '#c2410c'); g.fillStyle = '#3b1b06'; g.font = `800 7px ${FONT}`; g.textAlign = 'center'; g.fillText('B', 12 + i * 14, H - 35.5); }
    // power and side weapon
    g.textAlign = 'right'; g.font = `700 10px ${FONT}`; g.fillStyle = '#8b949e'; g.fillText('PWR', W - 64, H - 18);
    for (let i = 0; i < 5; i++) { g.fillStyle = i < s.power ? (s.power === 5 ? '#ff7b72' : '#ffd166') : 'rgba(255,255,255,0.15)'; g.fillRect(W - 58 + i * 10, H - 17, 8, 8); }
    if (s.sub) {
      const col = { S: '#ffb35c', L: '#58e1ff', M: '#7ee787' }[s.sub];
      g.fillStyle = col; g.fillText({ S: 'SPREAD', L: 'LASER', M: 'MISSILE' }[s.sub], W - 34, H - 32);
      for (let i = 0; i < 3; i++) { g.fillStyle = i < s.subLv ? col : 'rgba(255,255,255,0.15)'; g.beginPath(); g.arc(W - 26 + i * 9, H - 27.5, 3, 0, TAU); g.fill(); }
    }
    if (gm.medal > 0) { g.textAlign = 'left'; g.fillStyle = '#ffd33d'; g.font = `700 9px ${FONT}`; g.fillText(`MEDAL ×${gm.medal}`, 6, 20); }
    // the boss's health
    const b = gm.boss;
    if (b && b.hp > 0 && b.phase > 0) {
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(40, 22, W - 80, 14);
      const k = Math.max(0, b.hp / b.max), bg = g.createLinearGradient(42, 0, W - 42, 0); bg.addColorStop(0, '#ff3355'); bg.addColorStop(1, '#ffb347');
      g.fillStyle = bg; g.fillRect(42, 24, (W - 84) * k, 10);
      g.textAlign = 'center'; g.font = `800 8px ${FONT}`; g.fillStyle = '#fff'; g.fillText(BOSS_NAME[b.k as BossKind], W / 2, 25);
    }
    // stage messages
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const st = STAGES[gm.stage];
    if (gm.phase === 'play' && gm.t < 3.5) {
      const a = Math.min(1, (3.5 - gm.t) * 1.5, gm.t * 3);
      g.globalAlpha = a;
      g.font = `800 13px ${FONT}`; g.fillStyle = '#58a6ff'; g.fillText(`STAGE ${gm.stage + 1}`, W / 2, H * 0.36);
      g.font = `800 24px ${FONT}`; g.fillStyle = '#fff'; g.fillText(st.name.toUpperCase(), W / 2, H * 0.36 + 24);
      g.font = `500 11px ${FONT}`; g.fillStyle = '#c9d1d9'; g.fillText(st.where, W / 2, H * 0.36 + 50);
      g.globalAlpha = 1;
    }
    if (gm.phase === 'warning') {
      const on = Math.floor(t * 4) % 2;
      g.fillStyle = 'rgba(200,0,30,0.25)'; g.fillRect(0, H * 0.4 - 30, W, 64);
      g.strokeStyle = '#ff3355'; g.lineWidth = 2; g.strokeRect(-2, H * 0.4 - 30, W + 4, 64);
      if (on) { g.font = `800 30px ${FONT}`; g.fillStyle = '#ff3355'; g.fillText('WARNING', W / 2, H * 0.4 - 4); }
      g.font = `700 11px ${FONT}`; g.fillStyle = '#ffd1d9'; g.fillText(`${BOSS_NAME[STAGE_BOSS[gm.stage]]} APPROACHING`, W / 2, H * 0.4 + 22);
    }
    if (gm.phase === 'clear' && gm.phaseT > 1.2) {
      g.font = `800 26px ${FONT}`; g.fillStyle = '#7ee787'; g.fillText(gm.stage === STAGES.length - 1 ? 'SWARM DESTROYED' : 'STAGE CLEAR', W / 2, H * 0.38);
      g.font = `700 12px ${FONT}`; g.fillStyle = '#e6edf3'; g.fillText(`STAGE BONUS  ${10000 * (gm.stage + 1)}`, W / 2, H * 0.38 + 34);
      g.fillStyle = gm.stageMisses === 0 ? '#ffe066' : '#6e7681'; g.fillText(`NO MISS  ${gm.stageMisses === 0 ? 20000 : 0}`, W / 2, H * 0.38 + 52);
    }
    g.textBaseline = 'alphabetic';
  }
}
const STAGE_BOSS: BossKind[] = ['queen', 'ironshell', 'widow', 'empress', 'hivemind'];

function miniShip(g: Ctx, x: number, y: number) {
  g.fillStyle = '#4f8ff7'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y + 4); g.lineTo(x - 6, y + 4); g.closePath(); g.fill();
  g.fillStyle = '#eef3f8'; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 2, y + 3); g.lineTo(x - 2, y + 3); g.closePath(); g.fill();
}

// ------------------------------------------------------------------ pick-ups
export function item(g: Ctx, k: ItemKind, x: number, y: number, t: number) {
  const pulse = 1 + Math.sin(t * 8) * 0.08;
  g.save(); g.translate(x, y); g.scale(pulse, pulse);
  const orb = (c1: string, c2: string, letter: string) => {
    blob(g, 0, 0, 13, c1.replace(')', ',0.35)').replace('rgb', 'rgba'), 'rgba(0,0,0,0)');
    const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 9); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.fill();
    g.font = `800 10px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#10141a'; g.fillText(letter, 0, 0.5);
  };
  switch (k) {
    case 'P': {
      g.rotate(Math.sin(t * 3) * 0.2);
      const gr = g.createLinearGradient(0, -6, 0, 6); gr.addColorStop(0, '#ffb3b3'); gr.addColorStop(0.5, '#ff3b3b'); gr.addColorStop(1, '#8a0d0d');
      g.fillStyle = gr; g.beginPath(); g.arc(-4.5, 0, 6.5, Math.PI / 2, Math.PI * 1.5); g.arc(4.5, 0, 6.5, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(-7, -4.5, 14, 2);
      g.font = `800 10px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('P', 0, 0.5);
      break;
    }
    case 'S': orb('rgb(255,179,92)', '#9a3412', 'S'); break;
    case 'L': orb('rgb(88,225,255)', '#0b4f6c', 'L'); break;
    case 'M': orb('rgb(126,231,135)', '#14532d', 'M'); break;
    case 'bomb': orb('rgb(255,216,168)', '#c2410c', 'B'); break;
    case 'shield': {
      g.rotate(t);
      g.strokeStyle = '#9ecbff'; g.lineWidth = 2.5; g.fillStyle = 'rgba(80,150,255,0.35)';
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); } g.closePath(); g.fill(); g.stroke();
      break;
    }
    case 'life': miniShip(g, 0, 1); break;
    case 'medal': {
      g.scale(Math.max(0.15, Math.abs(Math.cos(t * 4))), 1);
      const gr = g.createRadialGradient(-2, -2, 1, 0, 0, 8); gr.addColorStop(0, '#fff7c2'); gr.addColorStop(0.6, '#ffd33d'); gr.addColorStop(1, '#9a6a00');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
      g.strokeStyle = '#9a6a00'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.stroke();
      break;
    }
  }
  g.restore();
}

// ------------------------------------------------------------------ insects (drawn facing down the screen)
function wings(g: Ctx, t: number, x: number, y: number, rx: number, ry: number, rate: number, col = 'rgba(200,240,255,0.42)') {
  const f = 0.55 + 0.45 * Math.abs(Math.sin(t * rate));
  g.fillStyle = col; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.7;
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * x, y, rx, ry * f, sd * -0.5, 0, TAU); g.fill(); g.stroke(); }
}
function legs(g: Ctx, t: number, n: number, len: number, y0: number, dy: number, w: number, col: string, rate = 10) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
  for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
    const y = y0 + i * dy, sw = Math.sin(t * rate + i * 1.7 + (sd > 0 ? 0 : Math.PI)) * 0.25;
    const kx = sd * len * 0.6, ky = y + (i - (n - 1) / 2) * len * 0.15 - len * 0.2, ex = sd * len * (1 + sw * 0.3), ey = y + (i - (n - 1) / 2) * len * 0.55 + sw * len * 0.4;
    g.beginPath(); g.moveTo(sd * 2, y); g.lineTo(kx, ky); g.lineTo(ex, ey); g.stroke();
  }
}
function eyes(g: Ctx, x: number, y: number, r: number, col = '#ff3355') {
  for (const sd of [-1, 1]) { blob(g, sd * x, y, r * 2, col.replace('#', '#') + '', 'rgba(0,0,0,0)', 0.35); g.fillStyle = col; g.beginPath(); g.arc(sd * x, y, r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(sd * x - r * 0.4, y - r * 0.5, r * 0.4, r * 0.4); }
}
function drone(g: Ctx, t: number) {
  wings(g, t, 6, -3, 7, 3.6, 30);
  const gr = g.createRadialGradient(-2, -3, 1, 0, 0, 8); gr.addColorStop(0, '#d9ff9e'); gr.addColorStop(0.6, '#5bbf2a'); gr.addColorStop(1, '#1d4d10');
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, -1, 5.5, 7.5, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(20,60,10,0.6)'; g.lineWidth = 1; for (const y of [-4, -1, 2]) { g.beginPath(); g.moveTo(-4.5, y); g.quadraticCurveTo(0, y + 1.5, 4.5, y); g.stroke(); }
  g.fillStyle = '#16380c'; g.beginPath(); g.arc(0, 7, 3.8, 0, TAU); g.fill();
  eyes(g, 2, 8, 1.4);
}
function wasp(g: Ctx, t: number, s: number, queen = false) {
  g.scale(s, s);
  wings(g, t, 7, -4, 10, 3.5, 42, queen ? 'rgba(255,230,180,0.38)' : 'rgba(210,235,255,0.42)');
  if (queen) wings(g, t + 0.3, 9, 2, 8, 3, 42, 'rgba(255,230,180,0.3)');
  legs(g, t, 3, 7, 2, 2.5, 1, '#1a1208', 14);
  // abdomen with stripes, curled forward like it means to sting
  g.save(); g.beginPath(); g.ellipse(0, -6, 5.5, 9, 0, 0, TAU); g.clip();
  const ag = g.createLinearGradient(-5, 0, 5, 0); ag.addColorStop(0, '#b37400'); ag.addColorStop(0.45, '#ffd23f'); ag.addColorStop(1, '#a06000');
  g.fillStyle = ag; g.fillRect(-6, -16, 12, 20);
  g.fillStyle = '#1a1208'; for (const y of [-13, -8.5, -4, 0.5]) g.fillRect(-6, y, 12, 2.2);
  g.restore();
  g.fillStyle = '#1a1208'; g.beginPath(); g.moveTo(-1.2, -14.5); g.lineTo(1.2, -14.5); g.lineTo(0, -19); g.closePath(); g.fill();
  const tg = g.createRadialGradient(-1, 2, 0.5, 0, 3, 4.5); tg.addColorStop(0, '#6b4a1a'); tg.addColorStop(1, '#1a1208');
  g.fillStyle = tg; g.beginPath(); g.ellipse(0, 3.5, 4, 3.6, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffb000'; g.beginPath(); g.ellipse(0, 8.5, 3.8, 3.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#1a1208'; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * 2.4, 8.5, 1.8, 2.6, sd * 0.3, 0, TAU); g.fill(); }
  g.strokeStyle = '#1a1208'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-1.5, 11); g.lineTo(-2.5, 13.5); g.moveTo(1.5, 11); g.lineTo(2.5, 13.5); g.stroke();
  if (queen) {
    g.fillStyle = '#ffd700'; g.beginPath(); g.moveTo(-4, 5.5); for (let i = 0; i <= 4; i++) g.lineTo(-4 + i * 2, i % 2 ? 4.5 : 2.5); g.lineTo(4, 5.5); g.closePath(); g.fill();
    blob(g, 0, -6, 4, 'rgba(255,80,60,0.7)', 'rgba(255,80,60,0)');
  }
}
function beetle(g: Ctx, t: number, s: number, cols: string[], big = false, jaws = false) {
  g.scale(s, s);
  legs(g, t, 3, 11, -4, 5, 1.6, '#1a1020', 8);
  if (jaws) {
    const o = 0.25 + 0.2 * Math.sin(t * 2.5);
    g.fillStyle = '#2a2f38'; g.strokeStyle = '#8fb3d9'; g.lineWidth = 0.6;
    for (const sd of [-1, 1]) { g.save(); g.translate(sd * 4, 13); g.rotate(sd * o); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(sd * 9, 8, sd * 2, 18); g.quadraticCurveTo(sd * 1, 10, sd * -2, 2); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  }
  const sg = g.createRadialGradient(-4, -6, 1, 0, 0, 17); sg.addColorStop(0, cols[0]); sg.addColorStop(0.55, cols[1]); sg.addColorStop(1, cols[2]);
  g.fillStyle = sg; g.beginPath(); g.ellipse(0, -1, 13, 15.5, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -16); g.lineTo(0, 13); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-5, -7, 3, 6, -0.3, 0, TAU); g.fill(); g.beginPath(); g.ellipse(5, -7, 2, 4, 0.3, 0, TAU); g.fill();
  if (big) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8; for (const y of [-8, -2, 4]) { g.beginPath(); g.ellipse(0, y, 12, 3, 0, 0.1, Math.PI - 0.1); g.stroke(); } }
  const hg = g.createRadialGradient(0, 14, 1, 0, 14, 7); hg.addColorStop(0, '#3a2a40'); hg.addColorStop(1, '#0d0810');
  g.fillStyle = hg; g.beginPath(); g.ellipse(0, 14, 6.5, 5, 0, 0, TAU); g.fill();
  if (!jaws) { g.strokeStyle = cols[2]; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 17); g.quadraticCurveTo(0, 22, big ? 0 : 3, big ? 26 : 23); g.stroke(); }
  eyes(g, 3.2, 14.5, big ? 1.5 : 1.2, big ? '#ffcc33' : '#ff3355');
}
function spider(g: Ctx, t: number, s: number, widow: boolean) {
  g.scale(s, s);
  g.strokeStyle = widow ? '#0a0a0f' : '#2a0d0d'; g.lineWidth = widow ? 1.3 : 1.6; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
    const base = -0.9 + i * 0.6, sw = Math.sin(t * 7 + i * 1.3 + (sd > 0 ? 0 : 1.5)) * 0.18, a = base + sw;
    const kx = sd * (9 + Math.cos(a) * 4), ky = 4 + Math.sin(a) * 9 - 6, ex = sd * (16 + i * 0.6), ey = 4 + (i - 1.5) * 8 + sw * 8;
    g.beginPath(); g.moveTo(sd * 3, 5); g.lineTo(kx, ky); g.lineTo(ex, ey); g.stroke();
  }
  const ag = g.createRadialGradient(-3, -7, 1, 0, -3, 11); ag.addColorStop(0, widow ? '#4a4a5a' : '#ff6b6b'); ag.addColorStop(0.5, widow ? '#14141c' : '#a11d1d'); ag.addColorStop(1, widow ? '#000' : '#2a0505');
  g.fillStyle = ag; g.beginPath(); g.ellipse(0, -4, 9, 10.5, 0, 0, TAU); g.fill();
  if (widow) { g.fillStyle = '#e5172f'; g.beginPath(); g.moveTo(-3, -8); g.lineTo(3, -8); g.lineTo(0, -4); g.lineTo(3, 0); g.lineTo(-3, 0); g.lineTo(0, -4); g.closePath(); g.fill(); blob(g, 0, -4, 6, 'rgba(255,40,60,0.45)', 'rgba(255,40,60,0)'); }
  else { g.fillStyle = 'rgba(255,220,120,0.8)'; for (const [x, y] of [[0, -9], [-3, -5], [3, -5], [0, -1]]) { g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); } }
  g.fillStyle = widow ? '#16161e' : '#3a0d0d'; g.beginPath(); g.ellipse(0, 7, 5.5, 5, 0, 0, TAU); g.fill();
  for (const [x, y, r] of [[-2, 9, 1.1], [2, 9, 1.1], [-3.5, 7.5, 0.8], [3.5, 7.5, 0.8]]) { g.fillStyle = '#ff2244'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
}
function mantis(g: Ctx, t: number, s: number, empress = false) {
  g.scale(s, s);
  if (empress) wings(g, t, 8, -6, 11, 5, 3, 'rgba(150,255,170,0.25)');
  legs(g, t, 2, 9, -4, 6, 1.2, '#1f5c2a', 6);
  const bg = g.createLinearGradient(-6, 0, 6, 0); bg.addColorStop(0, '#1a5e2a'); bg.addColorStop(0.5, empress ? '#a7f3a0' : '#56d364'); bg.addColorStop(1, '#1a5e2a');
  g.fillStyle = bg; g.beginPath(); g.ellipse(0, -6, 5, 13, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(10,50,20,0.6)'; g.lineWidth = 0.8; for (const y of [-12, -7, -2]) { g.beginPath(); g.moveTo(-4, y); g.lineTo(4, y); g.stroke(); }
  g.fillStyle = empress ? '#7ee787' : '#3fb950'; g.beginPath(); g.ellipse(0, 6, 3, 6, 0, 0, TAU); g.fill();
  // the scythes
  const sw = Math.sin(t * (empress ? 2.2 : 3)) * 0.35;
  for (const sd of [-1, 1]) {
    g.save(); g.translate(sd * 3, 7); g.rotate(sd * (0.5 + sw));
    g.fillStyle = '#2ea043'; g.fillRect(-1.2, 0, 2.4, 8);
    g.fillStyle = empress ? '#e6ffe9' : '#b4f5bd'; g.beginPath(); g.moveTo(-1, 8); g.quadraticCurveTo(sd * 7, 12, sd * 2, 19); g.quadraticCurveTo(sd * 2.5, 12, -1, 10); g.closePath(); g.fill();
    g.restore();
  }
  g.fillStyle = empress ? '#a7f3a0' : '#56d364'; g.beginPath(); g.moveTo(-6, 11); g.lineTo(6, 11); g.lineTo(0, 18); g.closePath(); g.fill();
  eyes(g, 4.2, 11.5, 1.8, empress ? '#ffd700' : '#ff4d4d');
  if (empress) { g.fillStyle = '#ffd700'; g.beginPath(); g.moveTo(-5, 10); for (let i = 0; i <= 5; i++) g.lineTo(-5 + i * 2, i % 2 ? 9.5 : 6.5); g.lineTo(5, 10); g.closePath(); g.fill(); }
}
function carrier(g: Ctx, t: number) {
  const p = 1 + Math.sin(t * 3) * 0.04;
  g.scale(p, 1 / p);
  for (let i = 0; i < 5; i++) {
    const y = -16 + i * 8, rx = 20 - Math.abs(i - 1.5) * 3;
    const sg = g.createRadialGradient(-4, y - 2, 1, 0, y, rx); sg.addColorStop(0, '#fff8ea'); sg.addColorStop(0.6, '#d9c7a3'); sg.addColorStop(1, '#6b5638');
    g.fillStyle = sg; g.beginPath(); g.ellipse(0, y, rx, 6, 0, 0, TAU); g.fill();
  }
  for (const sd of [-1, 1]) for (const y of [-10, 2]) blob(g, sd * 15, y, 5, 'rgba(255,200,90,1)', 'rgba(255,110,20,0.2)');
  g.fillStyle = '#4a3420'; g.beginPath(); g.ellipse(0, 20, 7, 4, 0, 0, TAU); g.fill();
  g.strokeStyle = '#2a1a0a'; g.lineWidth = 2; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * 3, 22); g.quadraticCurveTo(sd * 7, 26, sd * 2, 29); g.stroke(); }
}
function turret(g: Ctx, t: number, aim: number) {
  const mg = g.createRadialGradient(-3, -4, 1, 0, 0, 15); mg.addColorStop(0, '#a8754f'); mg.addColorStop(0.6, '#5e3a24'); mg.addColorStop(1, '#22130b');
  g.fillStyle = mg; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10, r = 13 + (i % 2) * 2.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.9); } g.closePath(); g.fill();
  g.fillStyle = '#1a0d06'; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill();
  const px = Math.cos(aim) * 2.4, py = Math.sin(aim) * 2.4;
  blob(g, px, py, 5.5, '#ffd166', 'rgba(255,90,40,0.1)');
  g.fillStyle = '#2a0a00'; g.beginPath(); g.ellipse(px, py, 1.4, 3, aim + Math.PI / 2, 0, TAU); g.fill();
  const blink = Math.sin(t * 1.3) > 0.97;
  if (blink) { g.fillStyle = '#5e3a24'; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill(); }
}
function pod(g: Ctx, t: number) {
  const p = 1 + Math.sin(t * 5) * 0.06;
  g.scale(p, p);
  blob(g, 0, 0, 20, 'rgba(220,120,255,0.3)', 'rgba(220,120,255,0)');
  const gr = g.createRadialGradient(-4, -4, 1, 0, 0, 14); gr.addColorStop(0, '#f8c8ff'); gr.addColorStop(0.5, '#b44fd6'); gr.addColorStop(1, '#3d0a52');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
  g.fillStyle = '#fff4c2'; g.beginPath(); g.arc(0, 1, 5, 0, TAU); g.fill();
  g.fillStyle = '#d6336c'; g.beginPath(); g.arc(0, 2, 2.6, 0, TAU); g.fill();
}
function hivemind(g: Ctx, t: number, gm: Game) {
  // tendrils out to the pods
  const me = gm.boss;
  if (me) for (const p of gm.foes) if (p.k === 'pod' && p.hp > 0) { g.strokeStyle = 'rgba(220,120,255,0.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo((p.x - me.x) * 0.5 + Math.sin(t * 3 + p.id) * 14, (p.y - me.y) * 0.5, p.x - me.x, p.y - me.y); g.stroke(); }
  const pulse = 1 + Math.sin(t * 2.2) * 0.05, pods = gm.foes.filter((p) => p.k === 'pod' && p.hp > 0).length;
  g.scale(pulse, pulse);
  blob(g, 0, 0, 80, 'rgba(255,80,180,0.25)', 'rgba(255,80,180,0)');
  const gr = g.createRadialGradient(-12, -14, 4, 0, 0, 52); gr.addColorStop(0, '#ffd6ec'); gr.addColorStop(0.45, '#d6408f'); gr.addColorStop(1, '#3a0626');
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 50, 44, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(80,0,40,0.55)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 12); g.bezierCurveTo(Math.cos(a + 0.4) * 30, Math.sin(a + 0.4) * 26, Math.cos(a - 0.3) * 38, Math.sin(a - 0.3) * 34, Math.cos(a) * 46, Math.sin(a) * 40); g.stroke(); }
  // the eye opens when the pods are gone
  const open = pods === 0 ? 1 : 0.35;
  g.fillStyle = '#fff4d6'; g.beginPath(); g.ellipse(0, 4, 17, 13 * open, 0, 0, TAU); g.fill();
  const look = gm.ship.x > (me?.x ?? 0) ? 3 : -3;
  blob(g, look, 4, 9 * Math.max(0.5, open), '#ff3355', '#5a0010');
  g.fillStyle = '#000'; g.beginPath(); g.ellipse(look, 4, 2.5, 7 * open, 0, 0, TAU); g.fill();
}
