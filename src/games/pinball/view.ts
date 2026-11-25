/** Pinball: Nebula Patrol drawing — a space-themed playfield painted once into an offscreen canvas
 *  (nebula, stars, a spiral galaxy, a ringed planet, chrome rails and decals), then the lights,
 *  bumpers, targets, the ramp, flippers, the plunger and chrome balls drawn every frame. */
import { BUMPERS, CIRCS, DROPS, HOLES, LANES_X, MTARGETS, PLUNGE_Y, POST, R, RAMP, RANKS, SEGS, SENSORS, TH, TW, WELL, blackOpen, selected, type Flipper, type Game } from './engine';

type G = CanvasRenderingContext2D;
const font = (px: number, w = 800) => `${w} ${px}px 'JetBrains Mono', monospace`;
const SC = 2;
let art: HTMLCanvasElement | null = null;
const LANE_POS = ['lane0', 'lane1', 'lane2', 'lane3'].map((id) => SENSORS.find((s) => s.id === id)!.c);
const BUMP_COL = [['#ff80ab', '#880e4f', '#ff4081'], ['#ffcc80', '#e65100', '#ff9100'], ['#b9f6ca', '#1b5e20', '#00e676'], ['#84ffff', '#006064', '#18ffff']];

function paintArt() {
  const c = document.createElement('canvas'); c.width = TW * SC; c.height = TH * SC;
  const g = c.getContext('2d')!; g.scale(SC, SC);
  // deep space
  const bg = g.createLinearGradient(0, 0, 0, TH); bg.addColorStop(0, '#0b0f2e'); bg.addColorStop(0.5, '#120a2a'); bg.addColorStop(1, '#050712');
  g.fillStyle = bg; g.fillRect(0, 0, TW, TH);
  const neb = (x: number, y: number, r: number, col: string) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  neb(110, 200, 190, 'rgba(120,60,200,.35)'); neb(300, 330, 170, 'rgba(40,120,220,.3)'); neb(185, 520, 160, 'rgba(220,60,140,.22)'); neb(80, 600, 120, 'rgba(60,200,200,.15)');
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 420; k++) { const x = rnd() * TW, y = rnd() * TH, r = rnd() < 0.08 ? 1.4 : 0.7; g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  // the gravity-well galaxy
  g.save(); g.translate(WELL[0], WELL[1]);
  for (let k = 0; k < 260; k++) { const a = k * 0.17, r = 6 + k * 0.32; g.fillStyle = `rgba(${180 + (k % 60)},${150 + (k % 90)},255,${0.5 - k / 600})`; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r * 0.62, 1.2, 0, 7); g.fill(); }
  g.restore();
  // a ringed planet low on the table
  g.save(); g.translate(185, 640);
  const pl = g.createRadialGradient(-20, -24, 6, 0, 0, 62); pl.addColorStop(0, '#7fd3ff'); pl.addColorStop(0.55, '#2a6fc9'); pl.addColorStop(1, '#0a1d4a');
  g.globalAlpha = 0.55; g.fillStyle = pl; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.fill();
  g.strokeStyle = 'rgba(200,180,255,.5)'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 4, 96, 18, -0.12, 0, 7); g.stroke();
  g.globalAlpha = 1; g.restore();
  // the shooter lane floor
  g.fillStyle = '#1b2240'; g.fillRect(362, 268, 28, TH - 268);
  // decals
  const label = (t: string, x: number, y: number, rot = 0, size = 11, col = 'rgba(160,200,255,.75)') => { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = col; g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
  label('HYPERSPACE', 24, 470, -Math.PI / 2, 9, 'rgba(120,255,220,.8)');
  label('LAUNCH', 300, 296, 0, 9, 'rgba(255,200,120,.85)');
  label('RE-ENTRY', 194, 60, 0, 8, 'rgba(255,230,150,.75)');
  label('ATTACK', 160, 276, 0, 9, 'rgba(255,120,150,.85)');
  label('WORMHOLE', 86, 343, 0, 7); label('WORMHOLE', 292, 343, 0, 7);
  label('BLACK HOLE', 185, 356, 0, 7, 'rgba(210,160,255,.85)');
  label('MISSION', 330, 398, -Math.PI / 2, 8, 'rgba(255,235,130,.85)');
  label('NEBULA PATROL', 185, 778, 0, 9, 'rgba(255,220,140,.5)');
  RANKS.forEach((r, i) => label(r.toUpperCase(), 113 + (i % 3) * 78, 432 + Math.floor(i / 3) * 15, 0, 6, 'rgba(180,190,220,.55)'));
  // rails: every wall as a chrome strip
  for (const sg of SEGS) {
    if (sg.tag && (sg.tag.startsWith('drop') || sg.tag.startsWith('mt') || sg.tag === 'sling' || sg.tag === 'gate')) continue;
    const w = sg.r * 2 + 2;
    g.lineCap = 'round';
    g.strokeStyle = '#2b3350'; g.lineWidth = w + 2; g.beginPath(); g.moveTo(...sg.a); g.lineTo(...sg.b); g.stroke();
    g.strokeStyle = '#aeb9d6'; g.lineWidth = w; g.beginPath(); g.moveTo(...sg.a); g.lineTo(...sg.b); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, w * 0.3); g.beginPath(); g.moveTo(sg.a[0] - 0.6, sg.a[1] - 0.6); g.lineTo(sg.b[0] - 0.6, sg.b[1] - 0.6); g.stroke();
  }
  for (const c0 of CIRCS) if (!c0.tag && !c0.on) { g.fillStyle = '#e8edf7'; g.beginPath(); g.arc(c0.c[0], c0.c[1], c0.r + 1, 0, 7); g.fill(); g.fillStyle = '#c62828'; g.beginPath(); g.arc(c0.c[0], c0.c[1], c0.r - 1.5, 0, 7); g.fill(); }
  // holes
  for (const p of Object.values(HOLES)) { const gr = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], 15); gr.addColorStop(0, '#000'); gr.addColorStop(0.7, '#05030d'); gr.addColorStop(1, 'rgba(90,60,160,.6)'); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], 14, 0, 7); g.fill(); }
  // the post socket
  g.fillStyle = '#0d1024'; g.beginPath(); g.arc(POST[0], POST[1], 6, 0, 7); g.fill();
  art = c;
  return c;
}

function insert(g: G, x: number, y: number, r: number, col: string, lit: boolean, t: number, shape: 'dot' | 'arrow' = 'dot', rot = 0, fast = false) {
  g.save(); g.translate(x, y); g.rotate(rot);
  if (lit) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 2.6); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.55 + 0.35 * Math.sin(t * (fast ? 16 : 7)); g.fillStyle = gr; g.fillRect(-r * 3, -r * 3, r * 6, r * 6); g.globalAlpha = 1; }
  g.fillStyle = lit ? col : 'rgba(255,255,255,.12)';
  g.beginPath();
  if (shape === 'arrow') { g.moveTo(0, -r * 1.3); g.lineTo(r, r * 0.6); g.lineTo(0, r * 0.1); g.lineTo(-r, r * 0.6); g.closePath(); }
  else g.arc(0, 0, r, 0, 7);
  g.fill();
  g.restore();
}
const tag = (g: G, s: string, x: number, y: number, col: string, size = 7) => { g.fillStyle = col; g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };

function flipper(g: G, f: Flipper) {
  const tx = f.p[0] + Math.cos(f.a) * f.len, ty = f.p[1] + Math.sin(f.a) * f.len;
  const nx = -Math.sin(f.a), ny = Math.cos(f.a);
  const path = () => { g.beginPath(); g.moveTo(f.p[0] + nx * f.r1, f.p[1] + ny * f.r1); g.lineTo(tx + nx * f.r2, ty + ny * f.r2); g.arc(tx, ty, f.r2, f.a + Math.PI / 2, f.a - Math.PI / 2, true); g.lineTo(f.p[0] - nx * f.r1, f.p[1] - ny * f.r1); g.arc(f.p[0], f.p[1], f.r1, f.a - Math.PI / 2, f.a + Math.PI / 2, true); g.closePath(); };
  g.save(); g.translate(3, 4); g.fillStyle = 'rgba(0,0,0,.45)'; path(); g.fill(); g.restore();
  const gr = g.createLinearGradient(f.p[0] - nx * 10, f.p[1] - ny * 10, f.p[0] + nx * 10, f.p[1] + ny * 10); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c7cfe0');
  g.fillStyle = gr; path(); g.fill();
  g.strokeStyle = '#d32f2f'; g.lineWidth = 3; path(); g.stroke();
  g.fillStyle = '#1565c0'; g.beginPath(); g.arc(f.p[0], f.p[1], 4, 0, 7); g.fill();
}

export function draw(g: G, gm: Game, t: number) {
  g.drawImage(art ?? paintArt(), 0, 0, TW, TH);
  const m = gm.mission, want = m?.what, pick = !m && gm.sel >= 0;
  // re-entry lanes, F-U-E-L lanes, multiplier, rank lights
  LANES_X.forEach((x, i) => insert(g, x, 98, 6, '#ffd54f', gm.re[i] || want === 're', t, 'arrow', Math.PI, !gm.re[i]));
  LANE_POS.forEach(([x, y], i) => {
    insert(g, x, y + 22, 7, '#ffb347', gm.fuel[i] || want === 'lanes', t, 'dot', 0, !gm.fuel[i]);
    tag(g, 'FUEL'[i], x, y + 22, gm.fuel[i] ? '#3e2723' : 'rgba(255,200,140,.55)', 8);
    if (gm.outExtra && (i === 0 || i === 3)) tag(g, 'EXTRA', x, y + 40, `rgba(255,235,59,${0.6 + 0.4 * Math.sin(t * 10)})`, 6);
  });
  ['2×', '3×', '4×', '5×'].forEach((x, i) => { insert(g, 145 + i * 27, 560, 8, '#4fc3f7', gm.mult >= i + 2, t); tag(g, x, 145 + i * 27, 560, gm.mult >= i + 2 ? '#01579b' : 'rgba(180,220,255,.45)'); });
  RANKS.forEach((_, i) => insert(g, 113 + (i % 3) * 78 - 36, 432 + Math.floor(i / 3) * 15, 3.5, '#ffd54f', gm.rank >= i, t));
  // shot arrows: the ramp (accept / refuel / mission), the hyperspace chute and its four levels
  const lowFuel = gm.fuel.filter(Boolean).length <= 1;
  insert(g, 300, 276, 8, '#ffb74d', pick || want === 'ramp' || lowFuel, t, 'arrow', 0, pick);
  if (pick) tag(g, 'ACCEPT', 300, 312, `rgba(255,214,120,${0.6 + 0.4 * Math.sin(t * 12)})`, 7);
  insert(g, 36, 324, 7, '#64ffda', want === 'orbit', t, 'arrow', -0.3);
  for (let i = 0; i < 4; i++) insert(g, 24, 404 - i * 17, 5, '#64ffda', gm.hyper > i, t);
  // mission targets and their lights
  MTARGETS.forEach(([x, y], i) => {
    insert(g, 336, y, 5, '#ffeb3b', gm.mLit[i] || want === 'target', t, 'dot', 0, want === 'target');
    const fl = gm.tFlash[i] > 0;
    g.fillStyle = fl ? '#ffffff' : '#fbc02d'; g.fillRect(x - 3, y - 13, 6, 26);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - 3, y - 13, 2, 26);
  });
  if (pick) { const s = selected(gm)!; tag(g, s.name.toUpperCase(), 300, 326, 'rgba(255,235,150,.9)', 6); }
  // kickout holes swirl when they are open
  for (const [id, p] of Object.entries(HOLES)) {
    const black = id === 'black', open = !black || blackOpen(gm), hot = black ? want === 'black' || want === 'jackpot' || gm.extraLit : want === 'worm';
    if (!open) continue;
    g.save(); g.translate(p[0], p[1]); g.rotate(t * (black ? -3 : 2.4));
    g.strokeStyle = black ? 'rgba(224,64,251,.85)' : 'rgba(80,220,255,.8)'; g.lineWidth = hot ? 3 : 2;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, hot ? 13 : 11, (k * Math.PI * 2) / 3, (k * Math.PI * 2) / 3 + 1.2); g.stroke(); }
    g.restore();
  }
  insert(g, 185, 370, 6, '#e040fb', blackOpen(gm) || want === 'black' || want === 'jackpot', t, 'arrow', Math.PI, want === 'jackpot');
  if (gm.extraLit) tag(g, 'EXTRA BALL', 185, 307, '#ffeb3b', 8);
  if (m === null && gm.sel < 0 && gm.mLit.every((x) => !x)) tag(g, 'SELECT A MISSION', 336, 466, `rgba(255,235,59,${0.4 + 0.3 * Math.sin(t * 4)})`, 5);
  insert(g, 185, 716, 5, '#69f0ae', gm.save > 0, t, 'dot', 0, gm.save > 0 && gm.save < 2); tag(g, 'RE-DEPLOY', 185, 704, gm.save > 0 ? '#b9f6ca' : 'rgba(180,255,210,.35)', 6);
  // gravity well
  if (gm.well > 0) {
    g.save(); g.translate(WELL[0], WELL[1]); g.rotate(t * 2);
    for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(180,140,255,${0.6 - k * 0.12})`; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 30 + k * 18, (30 + k * 18) * 0.62, k, 0, 5); g.stroke(); }
    g.restore();
  }
  // drop targets
  DROPS.forEach((x, i) => {
    if (gm.drops[i]) {
      const gr = g.createLinearGradient(0, 380, 0, 392); gr.addColorStop(0, want === 'drop' || want === 'target' ? '#ffccbc' : '#ff8a65'); gr.addColorStop(1, '#bf360c');
      g.fillStyle = gr; g.fillRect(x - 11, 381, 22, 10); tag(g, String(i + 1), x, 386.5, '#fff3e0');
    } else { g.fillStyle = 'rgba(80,40,30,.8)'; g.fillRect(x - 11, 388, 22, 3); }
  });
  // slingshot rubbers and gates
  for (const sg of SEGS) if (sg.tag === 'sling') { g.strokeStyle = '#fafafa'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...sg.a); g.lineTo(...sg.b); g.stroke(); g.strokeStyle = 'rgba(255,82,82,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(...sg.a); g.lineTo(...sg.b); g.stroke(); }
  for (const sg of SEGS) if (sg.tag === 'gate') { g.strokeStyle = '#cfd8dc'; g.lineWidth = 3; g.beginPath(); g.moveTo(...sg.a); g.lineTo(...sg.b); g.stroke(); }
  // bumpers, coloured by their upgrade level
  const [hi, lo, ring] = BUMP_COL[gm.bumpLv];
  BUMPERS.forEach((c, i) => {
    const fl = gm.bumpFlash[i] > 0, pulse = want === 'bumper' ? 0.5 + 0.5 * Math.sin(t * 9 + i) : 0;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(c[0] + 3, c[1] + 4, 22, 0, 7); g.fill();
    g.fillStyle = '#263238'; g.beginPath(); g.arc(c[0], c[1], 22, 0, 7); g.fill();
    g.strokeStyle = fl ? '#ffffff' : ring; g.lineWidth = 4 + pulse * 2; g.beginPath(); g.arc(c[0], c[1], 19, 0, 7); g.stroke();
    const gr = g.createRadialGradient(c[0] - 5, c[1] - 6, 2, c[0], c[1], 16); gr.addColorStop(0, fl ? '#ffffff' : hi); gr.addColorStop(1, fl ? ring : lo);
    g.fillStyle = gr; g.beginPath(); g.arc(c[0], c[1], 15, 0, 7); g.fill();
    g.fillStyle = fl ? '#fff' : '#ffd54f'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 3 : 7.5; g.lineTo(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); } g.closePath(); g.fill();
    if (fl) { g.shadowColor = ring; g.shadowBlur = 24; g.strokeStyle = hi; g.lineWidth = 3; g.beginPath(); g.arc(c[0], c[1], 24, 0, 7); g.stroke(); g.shadowBlur = 0; }
  });
  // the centre post
  if (gm.post > 0) {
    const blink = gm.post < 3 && Math.sin(t * 20) < 0;
    if (!blink) { g.shadowColor = '#64ffda'; g.shadowBlur = 14; g.fillStyle = '#e0f7fa'; g.beginPath(); g.arc(POST[0], POST[1], 6, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#00897b'; g.beginPath(); g.arc(POST[0], POST[1], 3, 0, 7); g.fill(); }
  }
  // balls under the ramp, then the ramp, then balls on it
  const ball = (b: Game['balls'][0]) => {
    if (Math.hypot(b.vx, b.vy) > 700) b.trail.forEach(([x, y], k) => { g.fillStyle = `rgba(160,200,255,${(k / b.trail.length) * 0.25})`; g.beginPath(); g.arc(x, y, R * (k / b.trail.length), 0, 7); g.fill(); });
    const lift = b.ramp >= 0 ? 5 : 0;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(b.x + 3 + lift, b.y + 4 + lift, R, 0, 7); g.fill();
    const gr = g.createRadialGradient(b.x - 3, b.y - 4, 1, b.x, b.y, R); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#dfe6f0'); gr.addColorStop(0.75, '#8d99ad'); gr.addColorStop(1, '#3d475a');
    g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, R, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,120,200,.35)'; g.beginPath(); g.arc(b.x + 3, b.y + 4, R * 0.35, 0, 7); g.fill();
  };
  for (const b of gm.balls) if (b.ramp < 0 && !b.hole) ball(b);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const tube = () => { g.beginPath(); g.moveTo(...RAMP[0]); for (const p of RAMP.slice(1)) g.lineTo(...p); };
  g.strokeStyle = 'rgba(255,183,77,.16)'; g.lineWidth = 26; tube(); g.stroke();
  g.strokeStyle = 'rgba(255,220,160,.55)'; g.lineWidth = 2;
  for (const off of [-11, 11]) { g.save(); g.translate(off, 0); tube(); g.stroke(); g.restore(); }
  g.restore();
  for (const b of gm.balls) if (b.ramp >= 0) ball(b);
  for (const b of gm.balls) if (b.hole) { g.globalAlpha = 0.6; ball(b); g.globalAlpha = 1; }
  // flippers and plunger
  for (const f of gm.flip) flipper(g, f);
  const py = PLUNGE_Y + gm.plunger * 28;
  g.strokeStyle = '#90a4ae'; g.lineWidth = 2; g.beginPath(); for (let k = 0; k <= 10; k++) { const y = py + 4 + (k * (TH - py - 8)) / 10; g.lineTo(376 + (k % 2 ? 6 : -6), y); } g.stroke();
  const pg = g.createLinearGradient(364, 0, 388, 0); pg.addColorStop(0, '#b0bec5'); pg.addColorStop(0.5, '#eceff1'); pg.addColorStop(1, '#78909c');
  g.fillStyle = pg; g.fillRect(365, py - 1, 22, 6);
  if (gm.debug) for (const b of gm.balls) { g.strokeStyle = '#76ff03'; g.lineWidth = 1; g.strokeRect(b.x - R - 3, b.y - R - 3, R * 2 + 6, R * 2 + 6); tag(g, `${b.x.toFixed(0)},${b.y.toFixed(0)}`, b.x, b.y - R - 9, '#76ff03', 7); }
  if (gm.red) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ff5a5a'; g.fillRect(0, 0, TW, TH); g.restore(); }
  if (gm.tilted) { g.fillStyle = 'rgba(255,0,0,.85)'; g.font = font(40); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TILT', 185, 520); }
}
