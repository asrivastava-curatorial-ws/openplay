/** Cover Drive in 3D: a stadium with a striped outfield, the square and a worn pitch with its creases,
 *  the 30-yard circle, the rope and the advertising boards, a full crowd, sight screens and light towers
 *  (by day, or at night under the floodlights); the two sides in their colours, umpires, stumps that
 *  break, the ball with its shadow and trail; the broadcast camera behind the bowler, a high camera that
 *  follows the ball once it is hit, and a slow wide shot between overs. */
import * as THREE from 'three';
import { BALL_R, CREASE, HALF, boundary, humanBowls, strikerIdx, type Dir, type Match } from './engine';
import { sharp } from '../../kits/arcade';

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function hash(a: number, b: number) { let h = Math.imul(a + 7, 0x9e3779b1) ^ Math.imul(b + 13, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function grassTexture() {
  const S = 1024, c = canvas(S, S), g = c.getContext('2d')!;
  for (let k = 0; k < 20; k++) { g.fillStyle = k % 2 ? '#3d8c38' : '#49a042'; g.fillRect((k * S) / 20, 0, S / 20 + 1, S); }
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (hash(i, 3) - 0.5) * 16; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.6; }
  g.putImageData(img, 0, 0);
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function pitchTexture() {
  const W = 128, H = 1024, c = canvas(W, H), g = c.getContext('2d')!, mpx = H / 22;
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#b29c66'); gr.addColorStop(0.5, '#cbb682'); gr.addColorStop(1, '#b29c66');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${90 + hash(k, 1) * 40},${80 + hash(k, 2) * 30},50,${0.08 + hash(k, 3) * 0.12})`; g.fillRect(hash(k, 4) * W, hash(k, 5) * H, 1 + hash(k, 6) * 3, 1 + hash(k, 7) * 3); }
  // the footmarks and the rough where the bowlers land, worn at both ends
  for (const end of [-1, 1]) for (let k = 0; k < 260; k++) { const y = H / 2 + end * (CREASE - 0.2 - hash(k, 8) * 2.4) * mpx, x = W / 2 + (hash(k, 9) - 0.5) * 60; g.fillStyle = `rgba(120,96,60,${0.15 + hash(k, 10) * 0.2})`; g.beginPath(); g.ellipse(x, y, 2 + hash(k, 11) * 4, 1.5 + hash(k, 12) * 3, 0, 0, 7); g.fill(); }
  g.fillStyle = '#f6f6f2';
  const px = (x: number) => W / 2 + (x / 3.05) * W, py = (z: number) => H / 2 - z * mpx;
  for (const e of [-1, 1]) {
    g.fillRect(0, py(e * CREASE) - 1.5, W, 3);                                    // popping crease
    g.fillRect(px(-1.32), py(e * HALF) - 1.2, px(1.32) - px(-1.32), 2.4);            // bowling crease
    for (const s of [-1.32, 1.32]) g.fillRect(px(s) - 1.2, Math.min(py(e * CREASE), py(e * (HALF + 1.2))), 2.4, Math.abs(py(e * CREASE) - py(e * (HALF + 1.2)))); // return creases
    for (const s of [-0.89, 0.89]) g.fillRect(px(s) - 0.8, py(e * CREASE) - (e > 0 ? 0 : 24), 1.6, 24); // wide guides
  }
  return tex(c);
}
function crowdTexture() {
  const W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d')!;
  g.fillStyle = '#1c2430'; g.fillRect(0, 0, W, H);
  const cols = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#58a6ff', '#bc8cff', '#f6f8fa', '#ffa198', '#1f6feb', '#ff7b72', '#d2a8ff', '#ffd33d'];
  for (let row = 0; row < 32; row++) for (let k = 0; k < 160; k++) {
    if (hash(row, k) < 0.1) continue;
    g.fillStyle = cols[Math.floor(hash(k, row + 99) * cols.length)];
    const x = k * 6.4 + (row % 2) * 3 + hash(k, row) * 1.5, y = row * 8 + 2;
    g.fillRect(x, y, 3.6, 4.4); g.fillStyle = '#c79a76'; g.fillRect(x + 0.8, y - 2, 2, 2);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)'; for (let row = 0; row < 32; row++) g.fillRect(0, row * 8 + 7, W, 1);
  // the aisles
  g.fillStyle = '#5b6470'; for (let k = 0; k < 6; k++) g.fillRect(k * (W / 6), 0, 5, H);
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(10, 1); return t;
}
function boardTexture() {
  const W = 2048, H = 64, c = canvas(W, H), g = c.getContext('2d')!;
  const ads = [['OPENPLAY', '#1f6feb', '#ffffff'], ['FREE · OFFLINE', '#2ea043', '#ffffff'], ['PLAY FAIR', '#d29922', '#0d1117'], ['GPL-3.0', '#8957e5', '#ffffff'], ['CHAI BREAK', '#da3633', '#ffffff'], ['FOUR!', '#f0883e', '#0d1117'], ['SIXER', '#1a7f37', '#ffffff'], ['COVER DRIVE', '#0969da', '#ffffff']];
  ads.forEach(([txt, bg, fg], k) => {
    const x = (k * W) / ads.length, w = W / ads.length;
    g.fillStyle = bg; g.fillRect(x, 0, w, H); g.fillStyle = fg; g.font = "800 36px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x + w / 2, H / 2 + 2);
  });
  // seen from inside the ground: flip it so the words read the right way round
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(-4, 1); return t;
}
function glowTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d')!, gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.25, 'rgba(255,250,225,0.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); return tex(c);
}

// ------------------------------------------------------------------ people
interface Body { root: THREE.Group; hips: THREE.Group; spine: THREE.Group; armL: THREE.Group; armR: THREE.Group; foreL: THREE.Group; foreR: THREE.Group; legL: THREE.Group; legR: THREE.Group; kneeL: THREE.Group; kneeR: THREE.Group; bat: THREE.Group | null }
const mats = new Map<string, THREE.MeshLambertMaterial>();
const M = (c: string) => { let m = mats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); mats.set(c, m); } return m; };
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
const THIGH = 0.44, SHIN = 0.45, UPPER = 0.3, FORE = 0.3;
const SKIN = ['#8d5a3b', '#a57650', '#b98461', '#7a4b30', '#c49372', '#9b6a48'];
/** a figure facing -z (its right is +x): limbs hang along -y from their joints */
function body(shirt: string, trousers: string, opts: { pads?: boolean; helmet?: string; bat?: boolean; gloves?: boolean; cap?: string; coat?: boolean; skin?: number } = {}): Body {
  const root = new THREE.Group(), hips = new THREE.Group(), spine = new THREE.Group();
  const skin = M(SKIN[(opts.skin ?? 1) % SKIN.length]), top = M(opts.coat ? '#f4f1ea' : shirt);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y: number, shadow = true) => { const x = new THREE.Mesh(g, m); x.position.y = y; x.castShadow = shadow; return x; };
  spine.add(mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.62, 10), top, 0.33));
  spine.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), skin, 0.68, false));
  spine.add(mesh(new THREE.SphereGeometry(0.115, 12, 10), skin, 0.79));
  if (opts.helmet) {
    spine.add(mesh(new THREE.SphereGeometry(0.135, 12, 10, 0, Math.PI * 2, 0, 1.75), M(opts.helmet), 0.81, false));
    const peak = mesh(new THREE.BoxGeometry(0.22, 0.02, 0.09), M(opts.helmet), 0.85, false); peak.position.z = -0.15; spine.add(peak);
    const grill = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 4, 12, Math.PI), M('#9aa1a9')); grill.position.set(0, 0.76, -0.09); grill.rotation.set(0.3, 0, Math.PI); spine.add(grill);
  } else if (opts.cap) {
    spine.add(mesh(new THREE.SphereGeometry(0.122, 12, 8, 0, Math.PI * 2, 0, 1.5), M(opts.cap), 0.82, false));
    const brim = mesh(new THREE.BoxGeometry(0.2, 0.012, 0.11), M(opts.cap), 0.84, false); brim.position.z = -0.14; spine.add(brim);
  }
  const sleeve = opts.coat ? M('#f4f1ea') : top;
  const arm = (side: number) => {
    const g = new THREE.Group(), fore = new THREE.Group(), hand = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.055, 0.047, UPPER, 8), sleeve, -UPPER / 2));
    fore.position.y = -UPPER; fore.add(mesh(new THREE.CylinderGeometry(0.045, 0.038, FORE - 0.02, 8), skin, -(FORE - 0.02) / 2)); g.add(fore);
    hand.position.y = -FORE; fore.add(hand);
    hand.add(opts.gloves ? mesh(new THREE.BoxGeometry(0.1, 0.11, 0.1), M('#f2f2ee'), -0.03) : mesh(new THREE.SphereGeometry(0.045, 8, 6), skin, -0.02));
    g.position.set(side * 0.25, 0.58, 0);
    return { g, fore, hand };
  };
  const L = arm(-1), R = arm(1); spine.add(L.g, R.g);
  const limb = (len: number, r: number, m: THREE.Material) => { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), m, -len / 2)); return g; };
  const legL = limb(THIGH, 0.08, M(trousers)), legR = limb(THIGH, 0.08, M(trousers));
  const kneeL = limb(SHIN, 0.065, M(trousers)), kneeR = limb(SHIN, 0.065, M(trousers));
  kneeL.position.y = -THIGH; kneeR.position.y = -THIGH; legL.add(kneeL); legR.add(kneeR);
  for (const k of [kneeL, kneeR]) {
    const shoe = mesh(new THREE.BoxGeometry(0.1, 0.07, 0.26), M('#f2f2f2'), -SHIN - 0.01); shoe.position.z = -0.05; k.add(shoe);
    if (opts.pads) { const pad = mesh(new THREE.BoxGeometry(0.17, 0.58, 0.11), M('#f4f4f0'), -0.2); pad.position.z = -0.07; k.add(pad); }
  }
  legL.position.set(-0.1, 0, 0); legR.position.set(0.1, 0, 0);
  hips.add(legL, legR, spine); hips.position.y = THIGH + SHIN + 0.035;
  root.add(hips);
  let bat: THREE.Group | null = null;
  if (opts.bat) {
    // gripped at the bottom of the handle by the right hand; the left hand sits just above it
    bat = new THREE.Group();
    bat.add(mesh(new THREE.BoxGeometry(0.108, 0.66, 0.045), M('#e8d3a0'), -0.39));
    bat.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.26, 6), M('#202020'), 0.07, false));
    R.hand.add(bat);
  }
  return { root, hips, spine, armL: L.g, armR: R.g, foreL: L.fore, foreR: R.fore, legL, legR, kneeL, kneeR, bat };
}
interface Pose { lean?: number; crouch?: number; run?: number; phase?: number; armL?: number; armR?: number; armRz?: number; armLz?: number; elbow?: number; turn?: number; dive?: number; strideL?: number; strideR?: number }
function pose(b: Body, p: Pose) {
  const run = p.run ?? 0, ph = p.phase ?? 0, cr = p.crouch ?? 0, sw = Math.sin(ph) * (0.12 + 0.62 * run), sl = p.strideL ?? 0, sr = p.strideR ?? 0;
  // thighs forward (+x), knees bend back (-x); the hips sit as high as the straighter leg allows
  const tl = sw + cr * 0.7, tr = -sw + cr * 0.7;
  const kl = -(cr * 1.25 + Math.max(0, -Math.cos(ph)) * run * 1.2), kr = -(cr * 1.25 + Math.max(0, Math.cos(ph)) * run * 1.2);
  b.legL.rotation.set(tl, 0, sl); b.legR.rotation.set(tr, 0, sr); b.kneeL.rotation.x = kl; b.kneeR.rotation.x = kr;
  const hy = Math.max(Math.cos(sl) * (THIGH * Math.cos(tl) + SHIN * Math.cos(tl + kl)), Math.cos(sr) * (THIGH * Math.cos(tr) + SHIN * Math.cos(tr + kr)));
  b.hips.position.y = hy + 0.035 + Math.abs(Math.cos(ph)) * 0.035 * run;
  b.spine.rotation.set(-(p.lean ?? 0) - cr * 0.3 - run * 0.18, p.turn ?? 0, 0);
  b.armL.rotation.set(p.armL ?? -sw * 1.1, 0, p.armLz ?? -0.08); b.armR.rotation.set(p.armR ?? sw * 1.1, 0, p.armRz ?? 0.08);
  const el = p.elbow ?? 0.15 + run * 0.9;
  b.foreL.rotation.set(el, 0, 0); b.foreR.rotation.set(el, 0, 0);
  if (b.bat) b.bat.rotation.set(0, 0, 0);
  b.root.rotation.z = p.dive ?? 0;
}

// ------------------------------------------------------------------ the batter's arms, by inverse kinematics
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
/** point a limb hanging along -y from its joint along d (in its parent's frame) */
function aim(g: THREE.Object3D, d: THREE.Vector3) {
  const L = d.length() || 1;
  g.rotation.set(Math.atan2(-d.z / L, -d.y / L), 0, Math.asin(Math.max(-1, Math.min(1, d.x / L))));
}
/** bend the arm at the elbow so the hand reaches t (spine frame); the elbow leans towards `pole` */
function reach(arm: THREE.Group, fore: THREE.Group, t: THREE.Vector3, pole: THREE.Vector3) {
  const sx = arm.position.x, sy = arm.position.y, sz = arm.position.z;
  const dir = _a.set(t.x - sx, t.y - sy, t.z - sz);
  let d = dir.length();
  dir.divideScalar(d || 1);
  d = Math.max(0.1, Math.min(UPPER + FORE - 0.003, d));
  const al = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d))));
  const p = _b.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const up = _c.copy(dir).multiplyScalar(Math.cos(al)).addScaledVector(p, Math.sin(al));
  aim(arm, up);
  const f = _b.set(t.x - sx - up.x * UPPER, t.y - sy - up.y * UPPER, t.z - sz - up.z * UPPER);
  _q.setFromEuler(arm.rotation).invert(); f.applyQuaternion(_q);
  aim(fore, f);
}
type Key = readonly [number, number, number, number, number, number]; // right hand (spine frame), bat direction
const K = {
  stance: [0.04, 0.06, -0.26, 0.22, -0.97, 0.06], lift: [0.2, 0.38, -0.2, 0.45, 0.82, 0.36], leave: [0.12, 0.62, 0.02, 0.25, 0.92, 0.3],
  back: [0.1, 0.22, -0.3, 0.88, 0.25, 0.4], block: [-0.05, 0.08, -0.3, -0.3, -0.93, -0.18],
  drive: [-0.06, 0.1, -0.3, -0.2, -0.97, -0.12], thru: [-0.2, 0.32, -0.32, -0.85, 0.35, -0.35], high: [-0.15, 0.74, -0.16, 0.42, 0.55, 0.72],
  cutUp: [0.15, 0.5, -0.3, 0.5, 0.55, -0.65], cut: [-0.02, 0.32, -0.46, 0.1, -0.42, -0.9], cutEnd: [-0.2, 0.42, -0.32, -0.75, 0.15, -0.62],
  lateUp: [0.15, 0.45, -0.3, 0.6, 0.5, -0.6], late: [0.06, 0.25, -0.4, 0.55, -0.45, -0.7], lateEnd: [0.0, 0.35, -0.36, 0.3, -0.2, -0.93],
  pullBack: [0.15, 0.45, -0.3, 0.9, 0.3, 0.2], pullFront: [0.05, 0.45, -0.42, 0.15, 0.2, -0.97], pull: [0.0, 0.42, -0.38, -0.92, 0.1, -0.36],
  pullUp: [-0.15, 0.55, -0.1, -0.55, 0.45, 0.7], pullEnd: [-0.05, 0.55, 0.05, 0.35, 0.25, 0.9],
  glance: [0.02, 0.1, -0.26, 0.22, -0.9, 0.38], glanceEnd: [0.08, 0.2, -0.14, 0.45, -0.7, 0.55],
} as const;
type Seq = readonly (readonly [number, Key])[];
// the bat meets the ball at SWING (0.06 s) after the press
const DRIVE: Seq = [[0, K.lift], [0.03, K.back], [0.06, K.drive], [0.15, K.thru], [0.35, K.high]];
const SHOTS: Record<Dir, { seq: Seq; turn: number; front: boolean }> = {
  straight: { seq: DRIVE, turn: 0.05, front: true }, cover: { seq: DRIVE, turn: -0.5, front: true }, midwicket: { seq: DRIVE, turn: 0.5, front: true }, on: { seq: DRIVE, turn: 0.3, front: true },
  block: { seq: [[0, K.lift], [0.03, K.back], [0.06, K.block]], turn: 0, front: true },
  point: { seq: [[0, K.lift], [0.03, K.cutUp], [0.06, K.cut], [0.19, K.cutEnd]], turn: -0.25, front: false },
  third: { seq: [[0, K.lift], [0.03, K.lateUp], [0.06, K.late], [0.2, K.lateEnd]], turn: -0.08, front: false },
  square: { seq: [[0, K.lift], [0.025, K.pullBack], [0.045, K.pullFront], [0.06, K.pull], [0.18, K.pullUp], [0.34, K.pullEnd]], turn: 0.75, front: false },
  fine: { seq: [[0, K.lift], [0.03, K.back], [0.06, K.glance], [0.22, K.glanceEnd]], turn: 0.25, front: false },
};
const POLE_R = new THREE.Vector3(0.6, -0.6, 0.35), POLE_L = new THREE.Vector3(-0.7, -0.35, -0.1);
function mixKey(a: Key, b: Key, f: number, out: number[]) { const s = f * f * (3 - 2 * f); for (let i = 0; i < 6; i++) out[i] = a[i] + (b[i] - a[i]) * s; return out; }
function sample(seq: Seq, t: number, out: number[]) {
  if (t <= seq[0][0]) return mixKey(seq[0][1], seq[0][1], 0, out);
  for (let i = 1; i < seq.length; i++) if (t < seq[i][0]) return mixKey(seq[i - 1][1], seq[i][1], (t - seq[i - 1][0]) / (seq[i][0] - seq[i - 1][0]), out);
  return mixKey(seq[seq.length - 1][1], seq[seq.length - 1][1], 0, out);
}
const _k = [0, 0, 0, 0, 0, 0];
/** both hands on the handle at key k; the bat pointing along it */
function grip(b: Body, k: number[]) {
  const B = _t.set(k[3], k[4], k[5]).normalize();
  const hr = new THREE.Vector3(k[0], k[1], k[2]), hl = hr.clone().addScaledVector(B, -0.11);
  reach(b.armR, b.foreR, hr, POLE_R);
  reach(b.armL, b.foreL, hl, POLE_L);
  if (b.bat) {
    _q.setFromEuler(b.armR.rotation); _q2.setFromEuler(b.foreR.rotation);
    _q.multiply(_q2).invert();
    aim(b.bat, _b.copy(B).applyQuaternion(_q));
  }
}

function disposeTree(o: THREE.Object3D) { o.traverse((x) => { const mm = x as THREE.Mesh; if (mm.geometry) mm.geometry.dispose(); }); }

/** the 30-yard circle: two semicircles round the stumps joined by straight lines */
function ringPoints(n: number) {
  const R = 27.43, L = 2 * HALF, per = 2 * Math.PI * R + 2 * L, out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    let s = (k / n) * per;
    if (s < Math.PI * R) { const a = s / R; out.push([R * Math.cos(a), HALF + R * Math.sin(a)]); continue; }
    s -= Math.PI * R;
    if (s < L) { out.push([-R, HALF - s]); continue; }
    s -= L;
    if (s < Math.PI * R) { const a = Math.PI + s / R; out.push([R * Math.cos(a), -HALF + R * Math.sin(a)]); continue; }
    s -= Math.PI * R;
    out.push([R, -HALF + s]);
  }
  return out;
}

export interface SceneOpts { night: boolean; assist: boolean }
export class Stadium {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(15, 1, 0.1, 1500);
  private bat: Body[] = []; private field: Body[] = []; private umps: Body[] = [];
  private ball: THREE.Mesh; private ballShadow: THREE.Mesh; private trail: THREE.Line; private trailPts: THREE.Vector3[] = [];
  private stumps: THREE.Group[] = []; private broken = [0, 0];
  private marker: THREE.Mesh; private pitchMark: THREE.Mesh;
  private camPos = new THREE.Vector3(0, 30, 80); private camLook = new THREE.Vector3(0, 0, 0); private hitDir = new THREE.Vector3(0, 0, 1);
  private built = -1; private sunDir: THREE.Vector3; private opts: SceneOpts;
  constructor(opts: SceneOpts) {
    this.opts = opts;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = opts.night ? 1.15 : 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.scene, night = opts.night;
    // sky
    const sc = canvas(4, 256), sg = sc.getContext('2d')!, gr = sg.createLinearGradient(0, 0, 0, 256);
    if (night) { gr.addColorStop(0, '#040814'); gr.addColorStop(0.55, '#0b1630'); gr.addColorStop(1, '#2b3a5c'); } else { gr.addColorStop(0, '#3d6fb8'); gr.addColorStop(0.6, '#a9c6e6'); gr.addColorStop(1, '#e8eef2'); }
    sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.MeshBasicMaterial({ map: tex(sc), side: THREE.BackSide, fog: false })));
    s.fog = new THREE.Fog(night ? '#0c1424' : '#d9e4ee', 280, 950);
    s.add(new THREE.HemisphereLight(night ? '#9fb6d9' : '#eaf2ff', night ? '#1d2a18' : '#3d5a30', night ? 0.75 : 1.15));
    const sun = new THREE.DirectionalLight(night ? '#f4f7ff' : '#fff4e0', night ? 2.3 : 2.2);
    sun.position.set(night ? -12 : -40, night ? 90 : 70, night ? 18 : 30); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 220 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);
    this.sunDir = sun.position.clone().normalize();
    if (night) for (const [x, z] of [[60, -60], [-60, 60], [60, 60]]) { const l = new THREE.DirectionalLight('#eef2ff', 0.55); l.position.set(x, 70, z); s.add(l); }
    // the outfield, the square and the pitch
    const gt = grassTexture(); gt.repeat.set(1.4, 1.4);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 96), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    const square = new THREE.Mesh(new THREE.PlaneGeometry(22, 30), new THREE.MeshStandardMaterial({ color: '#5aa84c', roughness: 0.9, transparent: true, opacity: 0.35, depthWrite: false })); square.rotation.x = -Math.PI / 2; square.position.y = 0.005; square.receiveShadow = true; s.add(square);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 22), new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.85 })); pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.01; pitch.receiveShadow = true; s.add(pitch);
    // the 30-yard circle in white discs
    const dg = new THREE.CircleGeometry(0.22, 10), dm = new THREE.MeshBasicMaterial({ color: '#eef0ea' });
    const ring = ringPoints(110), dots = new THREE.InstancedMesh(dg, dm, ring.length), o = new THREE.Object3D();
    ring.forEach(([x, z], k) => { o.position.set(x, 0.012, z); o.rotation.set(-Math.PI / 2, 0, 0); o.updateMatrix(); dots.setMatrixAt(k, o.matrix); });
    s.add(dots);
    // the rope, the boards, the stands, the sight screens and the light towers
    const pts: THREE.Vector3[] = []; for (let k = 0; k < 160; k++) { const a = (k / 160) * Math.PI * 2, r = boundary(a); pts.push(new THREE.Vector3(Math.sin(a) * r, 0.08, Math.cos(a) * r)); }
    s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, 0.09, 6, true), M('#f2f2f2')));
    const boards = new THREE.Mesh(new THREE.CylinderGeometry(70.5, 70.5, 1.1, 128, 1, true), new THREE.MeshBasicMaterial({ map: boardTexture(), side: THREE.DoubleSide })); boards.position.y = 0.55; s.add(boards);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(112, 75, 30, 96, 1, true), new THREE.MeshLambertMaterial({ map: crowdTexture(), side: THREE.BackSide })); stand.position.y = 16; s.add(stand);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(75, 75, 1.2, 96, 1, true), new THREE.MeshLambertMaterial({ color: '#2d333b', side: THREE.BackSide })); wall.position.y = 0.6; s.add(wall);
    const roof = new THREE.Mesh(new THREE.RingGeometry(100, 118, 96), new THREE.MeshLambertMaterial({ color: night ? '#59616b' : '#d9dde3', side: THREE.DoubleSide })); roof.rotation.x = -Math.PI / 2; roof.position.y = 33; s.add(roof);
    for (const e of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(23, 9.6), M('#6e7681')); frame.position.set(0, 5.3, e * 72.6); frame.lookAt(0, 5.3, 0); s.add(frame);
      const ss = new THREE.Mesh(new THREE.PlaneGeometry(22, 9), new THREE.MeshLambertMaterial({ color: night ? '#1c2330' : '#f4f4f2', emissive: new THREE.Color(night ? '#0b0f16' : '#2a2a2a') })); ss.position.set(0, 5.3, e * 72.5); ss.lookAt(0, 5.3, 0); s.add(ss);
    }
    const glow = glowTexture();
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.sin(a) * 118, z = Math.cos(a) * 118;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.3, 72, 8), M('#8b949e')); pole.position.set(x, 36, z); s.add(pole);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(13, 8, 1.2), new THREE.MeshBasicMaterial({ color: night ? '#ffffff' : '#e8e4d0' })); bank.position.set(x * 0.985, 74, z * 0.985); bank.lookAt(0, 0, 0); s.add(bank);
      if (night) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#fffbe8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.position.set(x * 0.975, 74, z * 0.975); sp.scale.set(46, 46, 1); s.add(sp); }
    }
    // stumps
    for (const e of [-1, 1]) {
      const g = new THREE.Group();
      for (const x of [-0.08, 0, 0.08]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.71, 8), M('#f2e7c9')); st.position.set(x, 0.355, 0); st.castShadow = true; g.add(st); }
      for (const x of [-0.04, 0.04]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), M('#e8d9b0')); bl.position.set(x, 0.72, 0); g.add(bl); }
      g.position.set(0, 0, e * HALF); s.add(g); this.stumps.push(g);
    }
    // the ball (white, as for coloured clothing), its shadow and trail; the bowler's target; where the ball will pitch
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.7, 14, 10), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color(night ? '#666666' : '#3a3a3a'), roughness: 0.4 })); s.add(this.ball);
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.38, depthWrite: false })); this.ballShadow.rotation.x = -Math.PI / 2; s.add(this.ballShadow);
    this.trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 })); s.add(this.trail);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.2, 28), new THREE.MeshBasicMaterial({ color: '#ffd33d', transparent: true, opacity: 0.95, depthWrite: false })); this.marker.rotation.x = -Math.PI / 2; s.add(this.marker);
    this.pitchMark = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), new THREE.MeshBasicMaterial({ color: '#79c0ff', transparent: true, opacity: 0.55, depthWrite: false })); this.pitchMark.rotation.x = -Math.PI / 2; s.add(this.pitchMark);
    this.umps = [body('#f4f1ea', '#20242a', { coat: true, cap: '#20242a' }), body('#f4f1ea', '#20242a', { coat: true, cap: '#20242a' })];
    for (const u of this.umps) s.add(u.root);
  }

  private build(m: Match) {
    const bt = m.teams[m.inn[m.cur]?.team ?? 0], fl = m.teams[1 - (m.inn[m.cur]?.team ?? 0)];
    for (const b of [...this.bat, ...this.field]) { this.scene.remove(b.root); disposeTree(b.root); }
    this.bat = [0, 1].map((k) => body(bt.kit[0], shade(bt.kit[0], 0.75), { pads: true, helmet: bt.kit[1], bat: true, gloves: true, skin: k * 3 + m.cur }));
    this.field = m.fielders.map((f, k) => body(fl.kit[0], shade(fl.kit[0], 0.75), f.role === 'keeper' ? { pads: true, gloves: true, helmet: fl.kit[1], skin: k + 2 } : { cap: fl.kit[1], skin: k * 5 + 1 }));
    for (const b of [...this.bat, ...this.field]) this.scene.add(b.root);
    this.built = m.cur * 100 + m.fielders.length;
  }

  resize(w: number, h: number) { this.renderer.setPixelRatio(sharp(w, h, window.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }
  stumpsHit(end: number) { const k = end < 0 ? 0 : 1; if (!this.broken[k]) this.broken[k] = 1; }
  /** where a point on the screen (normalised -1..1) meets the ground */
  ground(nx: number, ny: number) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const o = r.ray.origin, d = r.ray.direction; if (d.y >= -1e-4) return null;
    const t = -o.y / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  snap() { this.snapNext = true; }
  private snapNext = true;

  /** a fixed camera [x, y, z, lookX, lookY, lookZ, fov] used to inspect the players */
  debugCam: number[] | null = null;
  update(m: Match, t: number, dt: number) {
    this.updateWorld(m, t, dt);
    const c = this.debugCam;
    if (c) { this.camera.position.set(c[0], c[1], c[2]); this.camera.lookAt(c[3], c[4], c[5]); this.camera.fov = c[6]; this.camera.updateProjectionMatrix(); }
  }
  private updateWorld(m: Match, t: number, dt: number) {
    if (!m.inn.length) { this.wide(t, dt, true); return; }
    if (this.built !== m.cur * 100 + m.fielders.length) this.build(m);
    const b = m.ball, ph = m.phase;
    // the ball, its shadow and its trail
    const showBall = ph === 'setup' || ph === 'runup' || ph === 'flight' || ph === 'play' || ph === 'dead';
    this.ball.visible = showBall;
    this.ball.position.set(b.x, Math.max(BALL_R, b.y), b.z);
    const sd = this.sunDir, hgt = Math.max(0, b.y - BALL_R);
    this.ballShadow.position.set(b.x - (sd.x / sd.y) * hgt, 0.016, b.z - (sd.z / sd.y) * hgt); this.ballShadow.visible = showBall && b.held < 0;
    if ((ph === 'flight' || ph === 'play') && b.held < 0) { this.trailPts.push(this.ball.position.clone()); if (this.trailPts.length > 26) this.trailPts.shift(); } else if (ph !== 'dead') this.trailPts.length = 0;
    this.trail.geometry.setFromPoints(this.trailPts.length > 1 ? this.trailPts : [new THREE.Vector3(), new THREE.Vector3()]);
    this.trail.visible = this.trailPts.length > 1;
    // the bowler's target, and (on the easy level) where the ball will pitch
    this.marker.visible = humanBowls(m) && ph === 'setup';
    this.marker.position.set(m.aim.x, 0.022, -HALF + m.aim.len);
    const pitchAt = m.del ? m.del.samples.find((q) => !q.air) : null;
    this.pitchMark.visible = this.opts.assist && ph === 'flight' && !!pitchAt && !b.pitched && !b.hit;
    if (pitchAt) this.pitchMark.position.set(pitchAt.x, 0.02, pitchAt.z);
    // stumps: the bails fly and a stump is knocked back
    this.stumps.forEach((g, k) => {
      const bl1 = g.children[3], bl2 = g.children[4], mid = g.children[1];
      if (this.broken[k] > 0) {
        this.broken[k] = Math.min(3, this.broken[k] + dt);
        const f = Math.min(1, (this.broken[k] - 1) * 2.5), dirZ = k ? 1 : -1;
        bl1.position.set(-0.04 - f * 0.35, 0.72 + Math.sin(f * Math.PI) * 0.35 - f * 0.7, dirZ * f * 0.7); bl1.rotation.z = f * 5;
        bl2.position.set(0.04 + f * 0.45, 0.72 + Math.sin(f * Math.PI) * 0.4 - f * 0.7, dirZ * f * 0.9); bl2.rotation.x = f * 6;
        mid.rotation.x = dirZ * -f * 0.3;
      }
      if (ph === 'setup' && this.broken[k]) { this.broken[k] = 0; bl1.position.set(-0.04, 0.72, 0); bl2.position.set(0.04, 0.72, 0); bl1.rotation.set(0, 0, 0); bl2.rotation.set(0, 0, 0); mid.rotation.x = 0; }
    });
    // the batsmen
    const sIdx = strikerIdx(m);
    m.runners.forEach((r, k) => {
      const bd = this.bat[k];
      if (!bd) return;
      bd.root.position.set(r.x, 0, r.z);
      const running = Math.abs(r.dest - r.z) > 0.08 && (ph === 'play' || ph === 'dead');
      if (running) { bd.root.rotation.y = r.dest > r.z ? Math.PI : 0; pose(bd, { run: 1, phase: r.anim, armR: 0.5, armRz: 0.1 }); return; }
      const sh = m.shot, swing = sh ? m.t - sh.at : -1;
      const shotPose = !!sh && m.facer === r.who && (ph === 'flight' || ((ph === 'play' || ph === 'dead') && swing < 1.8));
      if ((r.who === sIdx && (ph === 'setup' || ph === 'runup' || ph === 'flight')) || shotPose || (r.who === sIdx && ph === 'dead' && !sh)) {
        // side-on in his stance with the left shoulder to the bowler; the backlift as the bowler bounds in; the shot
        bd.root.rotation.y = Math.PI / 2 + 0.22;
        if (shotPose && sh) {
          const S = SHOTS[sh.dir], k = Math.min(1, swing / 0.06);
          sample(S.seq, swing, _k);
          pose(bd, S.front ? { crouch: 0.3 + k * 0.08, lean: 0.18 + k * 0.25, strideL: -0.34 * k, turn: S.turn * Math.min(1, swing / 0.3) } : { crouch: 0.28 - k * 0.1, lean: 0.12 - k * 0.06, strideR: 0.2 * k, turn: S.turn * Math.min(1, swing / 0.3) });
          grip(bd, _k);
        } else {
          const lift = ph === 'runup' ? Math.max(0, (m.phaseT - 0.9) / 0.6) : ph === 'flight' ? 1 : 0;
          // no shot: lift the bat high out of the way as the ball goes by
          const leave = ph === 'flight' && !sh && m.del ? Math.max(0, Math.min(1, (m.phaseT - (m.del.tArrive - 0.32)) / 0.18)) : ph === 'dead' && !m.shot ? 1 : 0;
          pose(bd, { crouch: 0.28 - leave * 0.1, lean: 0.15 });
          mixKey(K.stance, K.lift, lift, _k);
          if (leave > 0) { const tmp = _k.slice(); mixKey(tmp as unknown as Key, K.leave, leave, _k); }
          grip(bd, _k);
        }
        return;
      }
      bd.root.rotation.y = r.z < 0 ? Math.PI : 0;
      pose(bd, { crouch: ph === 'runup' || ph === 'flight' ? 0.1 : 0, armR: 0.35, lean: ph === 'runup' || ph === 'flight' ? 0.15 : 0 });
    });
    // fielders
    m.fielders.forEach((f, k) => {
      const bd = this.field[k];
      if (!bd) return;
      bd.root.position.set(f.x, 0, f.z);
      const moving = f.v > 0.4 && ph === 'play';
      bd.root.rotation.y = moving ? Math.atan2(-(f.tx - f.x), -(f.tz - f.z)) : Math.atan2(-(b.x - f.x), -(b.z - f.z));
      if (f.role === 'bowler' && (ph === 'runup' || (ph === 'flight' && m.phaseT < 0.6))) {
        // the run-up, the gather and the delivery stride, then the follow-through
        bd.root.rotation.y = 0;
        if (ph === 'runup') {
          const k2 = m.phaseT / 1.5, gather = Math.max(0, (k2 - 0.78) / 0.22);
          bd.root.position.set(-0.6 + k2 * 0.25, 0, HALF + 1.5 + (1 - k2) * 14);
          pose(bd, { run: gather > 0 ? 0.5 : 1, phase: t * 9.5, armR: gather > 0 ? -gather * Math.PI : undefined, armL: gather > 0 ? 2.7 : undefined, lean: 0.1 - gather * 0.25 });
        } else {
          const k2 = m.phaseT / 0.6;
          bd.root.position.set(-0.35 + (f.x + 0.35) * k2, 0, HALF + 1.5 + (f.z - HALF - 1.5) * k2);
          pose(bd, { run: 0.6, phase: t * 9, armR: -Math.PI - Math.min(1, k2 * 1.6) * 0.75 * Math.PI, armL: 2.7 - k2 * 3.2, lean: 0.45 });
        }
        return;
      }
      const ready = ph === 'runup' || ph === 'flight';
      if (f.role === 'keeper' && !moving) pose(bd, { crouch: ready ? 1.05 : 0.2, armR: ready ? 1.1 : 0.2, armL: ready ? 1.1 : 0.2, lean: 0.3 });
      else if (moving) pose(bd, { run: Math.min(1, f.v / 5.5), phase: f.anim, dive: f.dive > 0 ? 1.2 : 0 });
      else if (b.held === f.id && ph === 'play') pose(bd, { armR: -2.6 + Math.min(1, f.throwT / 0.45) * 3.2, armL: 0.6, lean: 0.1 });
      else pose(bd, { crouch: ready ? 0.35 : 0.04, lean: ready ? 0.25 : 0.05, armR: ready ? 0.35 : 0.05, armL: ready ? 0.35 : 0.05, dive: f.dive > 0 ? 1.2 : 0 });
    });
    // umpires: behind the bowler's stumps, and at square leg
    this.umps[0].root.position.set(0.35, 0, HALF + 2.7); this.umps[0].root.rotation.y = 0; pose(this.umps[0], { crouch: ph === 'flight' ? 0.22 : 0.04, lean: 0.25 });
    this.umps[1].root.position.set(21, 0, -HALF + 1); this.umps[1].root.rotation.y = Math.PI / 2; pose(this.umps[1], {});
    if (ph === 'over' || ph === 'break' || ph === 'toss') { this.wide(t, dt); return; }
    // the cameras: broadcast down the pitch from behind the bowler; a high camera with the ball once it is hit
    const hitView = (ph === 'play' && m.phaseT > 0.15) || (ph === 'dead' && !!m.contact?.ok && m.phaseT < 1.3);
    let pos: THREE.Vector3, look: THREE.Vector3, fov: number;
    if (!hitView) {
      const aspect = this.camera.aspect;
      // in a tall window, tip the camera down so the pitch fills the frame rather than the sky
      const tall = aspect < 0.8;
      pos = new THREE.Vector3(0, tall ? 8.4 : 7.2, HALF + 31); look = new THREE.Vector3(0, tall ? -2.2 : 0.25, tall ? -HALF + 4 : -HALF + 0.5); fov = tall ? 18 : 12;
    } else {
      if (b.hit && b.thrownTo === 0 && b.held < 0) {
        const dx = b.x, dz = b.z + HALF, d = Math.hypot(dx, dz);
        if (d > 4) this.hitDir.set(dx / d, 0, dz / d); else if (m.contact) { const v = Math.hypot(m.contact.vx, m.contact.vz) || 1; this.hitDir.set(m.contact.vx / v, 0, m.contact.vz / v); }
      }
      const d = Math.hypot(b.x, b.z + HALF);
      look = new THREE.Vector3(b.x * 0.8, 0.5, (b.z + HALF) * 0.8 - HALF);
      pos = new THREE.Vector3(look.x - this.hitDir.x * (21 + d * 0.1), 15 + d * 0.19, look.z - this.hitDir.z * (21 + d * 0.1)); fov = 46;
    }
    this.aim(pos, look, fov, dt, hitView ? 2.4 : 4);
  }
  /** a slow wide shot of the ground */
  private wide(t: number, dt: number, still = false) {
    const a = 0.6 + t * 0.06;
    this.aim(new THREE.Vector3(Math.sin(a) * 84, still ? 34 : 30, Math.cos(a) * 84), new THREE.Vector3(0, 0, 0), 46, dt, 1.5);
  }
  private aim(pos: THREE.Vector3, look: THREE.Vector3, fov: number, dt: number, rate: number) {
    const k = this.snapNext ? 1 : Math.min(1, dt * rate);
    this.snapNext = false;
    this.camPos.lerp(pos, k); this.camLook.lerp(look, Math.min(1, k * 1.4));
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    this.camera.fov += (fov - this.camera.fov) * k; this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse((o) => { const mm = o as THREE.Mesh; if (mm.geometry) mm.geometry.dispose(); const ma = mm.material as THREE.Material | THREE.Material[] | undefined; if (ma) (Array.isArray(ma) ? ma : [ma]).forEach((x) => { for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose(); if (![...mats.values()].includes(x as THREE.MeshLambertMaterial)) x.dispose(); }); });
    this.renderer.dispose();
  }
}
