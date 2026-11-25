/** Bazaar Dash scenery and characters, all built in code: shop-houses with striped awnings, signboards,
 *  balconies and shutters, bunting and lanterns over the street, handcarts, cows, auto-rickshaws,
 *  hurdles and washing lines, coins and power-ups, the runner and the shopkeeper who chases him.
 *  Static pieces are merged into a few vertex-coloured meshes so the street stays cheap to draw. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LANE = 2.3, SEG_L = 24;
type V3 = [number, number, number];

/** collects coloured primitives and merges them into one geometry */
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  private add(g: THREE.BufferGeometry, col: string | THREE.Color, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.scale(...scale); geo.rotateX(rot[0]); geo.rotateY(rot[1]); geo.rotateZ(rot[2]); geo.translate(...pos);
    const c = col instanceof THREE.Color ? col : new THREE.Color(col), n = geo.getAttribute('position').count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.parts.push(geo);
    if (geo !== g) g.dispose();
  }
  box(w: number, h: number, d: number, col: string | THREE.Color, pos: V3, rot?: V3) { this.add(new THREE.BoxGeometry(w, h, d), col, pos, rot); }
  cyl(rt: number, rb: number, h: number, col: string | THREE.Color, pos: V3, rot?: V3, seg = 10) { this.add(new THREE.CylinderGeometry(rt, rb, h, seg), col, pos, rot); }
  sphere(r: number, col: string | THREE.Color, pos: V3, scale?: V3, seg = 10) { this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), col, pos, [0, 0, 0], scale); }
  cone(r: number, h: number, col: string | THREE.Color, pos: V3, rot?: V3, seg = 8, scale?: V3) { this.add(new THREE.ConeGeometry(r, h, seg), col, pos, rot, scale); }
  build() { const g = mergeGeometries(this.parts, false)!; this.parts.forEach((p) => p.dispose()); this.parts = []; g.computeBoundingSphere(); return g; }
}

export const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

function rnd(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ------------------------------------------------------------------ textures
export function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#2b1d4e'); gr.addColorStop(0.35, '#a8476b'); gr.addColorStop(0.62, '#f2885b'); gr.addColorStop(0.8, '#ffc27a'); gr.addColorStop(1, '#ffe0a8');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function streetTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8a7559'; g.fillRect(0, 0, 256, 256);
  const f = rnd(7);
  for (let row = 0; row < 8; row++) for (let col = 0; col < 6; col++) {
    const x = col * 44 + (row % 2) * 22 - 10, y = row * 32, w = 40, h = 29, shade = 120 + Math.floor(f() * 50);
    g.fillStyle = `rgb(${shade + 18},${shade},${shade - 22})`;
    g.beginPath(); g.roundRect(x + 2, y + 2, w, h, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 6, y + 5, w - 12, 4);
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + 4, y + h - 3, w - 6, 3);
  }
  for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(40,25,10,${0.05 + f() * 0.1})`; g.fillRect(f() * 256, f() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SIGNS = ['CHAI', 'MITHAI', 'SAREES', 'SPICES', 'BANGLES', 'PAAN', 'KULFI', 'CHAAT', 'LASSI', 'BOOKS', 'TAILOR', 'JEWELS', 'TOYS', 'SHOES', 'FRUITS', 'RADIO'];
const SIGN_COL = ['#c62828', '#1565c0', '#2e7d32', '#f9a825', '#6a1b9a', '#00838f', '#ad1457', '#ef6c00'];
let signTex: THREE.CanvasTexture | null = null;
export function signAtlas() {
  if (signTex) return signTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  SIGNS.forEach((s, i) => {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 128, col = SIGN_COL[i % SIGN_COL.length];
    g.fillStyle = col; g.fillRect(x, y + 32, 128, 64);
    g.strokeStyle = '#ffe082'; g.lineWidth = 4; g.strokeRect(x + 4, y + 36, 120, 56);
    g.fillStyle = '#fff8e1'; g.font = "800 30px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, x + 64, y + 66, 112);
  });
  signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  return signTex;
}
export const signMat = () => new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.6 });

// ------------------------------------------------------------------ street segments
const FACADE = ['#f4b6a0', '#f7d58b', '#9fd8cf', '#e8a0bf', '#f2c48d', '#b8d58f', '#d7b8e8', '#f0e1b5', '#e59a7a', '#8fc7e8'];
const AWN = [['#c62828', '#fff3e0'], ['#2e7d32', '#ffeb3b'], ['#1565c0', '#ffffff'], ['#ef6c00', '#fff8e1'], ['#6a1b9a', '#f8bbd0'], ['#00838f', '#e0f7fa']];
const GOODS = ['#ffb300', '#e53935', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#ffffff', '#6d4c41', '#d81b60', '#26c6da'];

/** one street segment (SEG_L long, z from 0 to −SEG_L): returns [solid, glowing, signs] meshes */
export function segment(seed: number): THREE.Group {
  const f = rnd(seed * 7919 + 13), base = new Kit(), glow = new Kit(), signs: THREE.BufferGeometry[] = [], grp = new THREE.Group();
  const pick = <T,>(a: T[]) => a[Math.floor(f() * a.length)];
  for (const side of [-1, 1]) {
    for (let b = 0; b < 3; b++) {
      const z0 = -b * 8 - 4, floors = 2 + Math.floor(f() * 3), fh = 2.6, H = 0.4 + floors * fh, col = new THREE.Color(pick(FACADE)), dark = col.clone().multiplyScalar(0.78);
      const fx = side * 6.05; // front face
      const out = (d: number) => fx - side * d; // a point d in front of the facade, towards the street
      // body, a darker plinth and a cornice
      base.box(4, H, 7.8, col, [side * 8.05, H / 2, z0]);
      base.box(0.1, 0.5, 7.8, dark, [out(0.05), 0.25, z0]);
      base.box(0.5, 0.25, 8.1, dark, [out(0.2), H, z0]);
      for (let m = 0; m < 6; m++) base.box(0.35, 0.45, 0.6, col, [fx + side * 0.15, H + 0.35, z0 - 3.3 + m * 1.32]);
      if (f() < 0.35) { base.cyl(0.7, 0.7, 1.4, '#37474f', [side * 8.5, H + 0.9, z0 + 1.5]); base.cyl(0.75, 0.75, 0.12, '#263238', [side * 8.5, H + 1.65, z0 + 1.5]); }
      // the shop on the ground floor
      base.box(0.06, 2.2, 5.6, '#3b2416', [out(0.03), 1.35, z0]);
      for (let s = 0; s < 2; s++) base.box(0.5, 0.06, 5.2, '#6d4c41', [out(0.28), 0.9 + s * 0.75, z0]);
      for (let k = 0; k < 9; k++) base.box(0.32, 0.3, 0.42, pick(GOODS), [out(0.25), 1.08 + (k % 2) * 0.75, z0 - 2.3 + k * 0.58]);
      // the striped awning, tilted out over the pavement
      const [a1, a2] = pick(AWN), stripes = 8, tilt = 0.42;
      for (let s = 0; s < stripes; s++) {
        const zz = z0 - 3 + (s + 0.5) * (6 / stripes);
        base.box(1.7, 0.06, 6 / stripes, s % 2 ? a1 : a2, [out(0.8), 2.92, zz], [0, 0, side * tilt]);
        base.box(0.05, 0.28, 6 / stripes, s % 2 ? a2 : a1, [out(1.58), 2.45, zz]); // scalloped edge
      }
      // signboard above the awning
      const si = Math.floor(f() * SIGNS.length), sw = 3.6, sh = 0.9;
      const plane = new THREE.PlaneGeometry(sw, sh);
      const u0 = (si % 4) / 4, v1 = 1 - Math.floor(si / 4) / 4;
      const uv = plane.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) { uv.setXY(i, u0 + uv.getX(i) * 0.25, v1 - 0.25 + 0.0625 + uv.getY(i) * 0.125); }
      plane.rotateY(-side * Math.PI / 2); plane.translate(out(0.1), 3.75, z0); signs.push(plane);
      base.box(0.12, sh + 0.16, sw + 0.16, '#3e2723', [out(0.03), 3.75, z0]);
      // upper floors: windows with shutters, some balconies, a few potted plants
      for (let fl = 1; fl < floors; fl++) {
        const y = 0.4 + fl * fh + 1.2;
        const balcony = f() < 0.4;
        for (let w = 0; w < 3; w++) {
          const wz = z0 - 2.6 + w * 2.6;
          base.box(0.08, 1.35, 0.95, '#23303b', [out(0.02), y, wz]);
          base.box(0.1, 1.5, 0.12, '#f5f5f5', [out(0.05), y, wz - 0.53]); base.box(0.1, 1.5, 0.12, '#f5f5f5', [out(0.05), y, wz + 0.53]);
          base.box(0.1, 0.12, 1.15, '#f5f5f5', [out(0.05), y + 0.74, wz]); base.box(0.25, 0.1, 1.2, dark, [out(0.12), y - 0.78, wz]);
          const sh2 = pick(['#2e7d32', '#1565c0', '#8d6e63', '#c62828', '#00838f']);
          if (!balcony) { base.box(0.06, 1.35, 0.45, sh2, [out(0.2), y, wz - 0.75], [0, -side * 0.6, 0]); base.box(0.06, 1.35, 0.45, sh2, [out(0.2), y, wz + 0.75], [0, side * 0.6, 0]); }
          if (!balcony && f() < 0.25) { base.box(0.35, 0.3, 0.6, '#8d4b2a', [out(0.25), y - 0.62, wz]); base.sphere(0.32, '#2e7d32', [out(0.28), y - 0.3, wz], [1, 0.8, 1.6]); glow.sphere(0.07, '#ff4f81', [out(0.45), y - 0.2, wz + 0.2]); }
        }
        if (balcony) {
          base.box(1.1, 0.15, 7.2, dark, [out(0.55), y - 0.85, z0]);
          base.box(0.06, 0.08, 7.2, '#37474f', [out(1.05), y - 0.05, z0]);
          for (let r = 0; r < 19; r++) base.box(0.04, 0.75, 0.04, '#37474f', [out(1.05), y - 0.42, z0 - 3.5 + r * 0.39]);
          if (f() < 0.6) { const cl = pick(GOODS); base.box(0.02, 1.0, 1.3, cl, [out(1.09), y - 0.6, z0 + (f() - 0.5) * 4]); }
        }
      }
      // lanterns hanging under the awning edge
      for (let l = 0; l < 2; l++) { const lz = z0 - 1.8 + l * 3.6; base.box(0.02, 0.4, 0.02, '#3e2723', [out(1.5), 2.2, lz]); glow.sphere(0.2, pick(['#ffcc66', '#ff8a65', '#ffe082']), [out(1.5), 1.9, lz], [1, 1.25, 1]); }
    }
    // pavement kerb and a stall or two along it
    base.box(2.2, 0.22, SEG_L, '#b3a089', [side * 4.95, 0.11, -SEG_L / 2]);
    base.box(0.18, 0.26, SEG_L, '#7d6b55', [side * 3.86, 0.13, -SEG_L / 2]);
    if (f() < 0.7) {
      const sz = -4 - f() * 16, sx = side * 4.9;
      base.box(1.3, 0.8, 1.9, '#8d6e63', [sx, 0.62, sz]);
      for (let h = 0; h < 4; h++) base.cone(0.32, 0.45, pick(['#f9a825', '#c62828', '#558b2f', '#6d4c41', '#e65100']), [sx - 0.25 + (h % 2) * 0.5, 1.24, sz - 0.6 + Math.floor(h / 2) * 1.2], undefined, 10);
      base.box(0.06, 1.8, 0.06, '#5d4037', [sx + side * 0.55, 1.6, sz - 0.85]); base.box(0.06, 1.8, 0.06, '#5d4037', [sx + side * 0.55, 1.6, sz + 0.85]);
      base.box(1.6, 0.05, 2.2, pick(AWN)[0], [sx, 2.5, sz], [0, 0, side * 0.12]);
    }
  }
  // shoppers on the pavement
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    if (f() < 0.35) continue;
    const px = side * (4.5 + f() * 1.1), pz = -2 - k * 7.5 - f() * 4, cl = pick(GOODS), skin = pick(['#c68642', '#8d5524', '#e0ac69', '#a0662f']), tall = 0.85 + f() * 0.3;
    base.cyl(0.24, 0.3, 1.1 * tall, cl, [px, 0.22 + 0.55 * tall + 0.05, pz]);
    base.cyl(0.18, 0.2, 0.55 * tall, pick(['#3e2723', '#263238', '#f5f5f5', '#5d4037']), [px, 0.22 + 0.28 * tall, pz]);
    base.sphere(0.19, skin, [px, 0.22 + 1.32 * tall, pz]);
    base.sphere(0.2, pick(['#212121', '#3e2723', '#4e342e']), [px, 0.22 + 1.4 * tall, pz + 0.03], [1, 0.7, 1]);
    if (f() < 0.4) base.box(0.5, 0.07, 0.62, pick(GOODS), [px, 0.22 + 1.05 * tall, pz], [0.3, 0, 0.5]);
  }
  // bunting across the street, and now and then a lit gateway
  for (const bz of [-2 - f() * 4, -14 - f() * 6]) {
    const y = 6.7 + f() * 0.6, n = 22;
    base.box(12.1, 0.03, 0.03, '#5d4037', [0, y, bz]);
    for (let k = 0; k < n; k++) { const x = -5.8 + (k + 0.5) * (11.6 / n), sag = -0.5 * (1 - ((x / 5.8) ** 2)); base.cone(0.22, 0.45, GOODS[(k + Math.floor(bz)) % GOODS.length], [x, y + sag - 0.25, bz], [Math.PI, 0, 0], 3, [1, 1, 0.15]); }
  }
  if (seed % 3 === 0) {
    const gz = -SEG_L / 2;
    for (const s of [-1, 1]) { base.box(0.5, 7.4, 0.5, '#c0a16b', [s * 4.6, 3.7, gz]); base.cone(0.4, 0.8, '#e0b13a', [s * 4.6, 7.8, gz]); }
    base.box(9.7, 0.7, 0.5, '#c0a16b', [0, 7.2, gz]);
    for (let k = 0; k < 14; k++) glow.sphere(0.13, k % 2 ? '#ffd54f' : '#ff7043', [-4.2 + k * 0.65, 6.75, gz + 0.3]);
    for (let k = 0; k < 9; k++) glow.sphere(0.16, '#ffb74d', [-3.6 + k * 0.9, 6.4 - Math.sin((k / 8) * Math.PI) * 0.6, gz + 0.2]);
  }
  const m1 = new THREE.Mesh(base.build(), vcMat); m1.castShadow = false; m1.receiveShadow = true;
  const m2 = new THREE.Mesh(glow.build(), glowMat);
  const m3 = new THREE.Mesh(mergeGeometries(signs, false)!, signMat());
  signs.forEach((s) => s.dispose());
  grp.add(m1, m2, m3);
  return grp;
}

// ------------------------------------------------------------------ obstacles, coins, power-ups
export type ObKind = 'hurdle' | 'crates' | 'line' | 'banner' | 'cart' | 'cow' | 'auto';
/** what each obstacle asks of you: jump over, slide under, or get out of the lane */
export const NEED: Record<ObKind, 'jump' | 'slide' | 'dodge'> = { hurdle: 'jump', crates: 'jump', line: 'slide', banner: 'slide', cart: 'dodge', cow: 'dodge', auto: 'dodge' };
export const DEPTH: Record<ObKind, number> = { hurdle: 0.5, crates: 1.2, line: 0.4, banner: 0.4, cart: 2.6, cow: 2.4, auto: 3 };
const obCache = new Map<ObKind, THREE.BufferGeometry[]>();
export function obstacle(k: ObKind, variant: number): THREE.Object3D {
  let list = obCache.get(k);
  if (!list) {
    list = [];
    for (let v = 0; v < 3; v++) {
      const b = new Kit(), f = rnd(v * 31 + k.length * 7);
      switch (k) {
        case 'hurdle':
          for (const x of [-1, 1]) { b.box(0.16, 1.05, 0.16, '#6d4c41', [x, 0.52, 0]); b.box(0.36, 0.08, 0.5, '#4e342e', [x, 0.04, 0]); }
          for (const y of [0.55, 0.95]) for (let s = 0; s < 8; s++) b.cyl(0.07, 0.07, 0.26, s % 2 ? '#d84315' : '#fff3e0', [-0.9 + s * 0.26, y, 0], [0, 0, Math.PI / 2], 8);
          break;
        case 'crates':
          for (let i = 0; i < 3; i++) { const x = -0.6 + i * 0.6, h = 0.55 + (i % 2) * 0.3; b.box(0.58, h, 0.9, ['#a1887f', '#8d6e63', '#bcaaa4'][(i + v) % 3], [x, h / 2, 0]); b.box(0.6, 0.06, 0.92, '#5d4037', [x, h - 0.03, 0]); }
          for (let i = 0; i < 5; i++) b.sphere(0.16, GOODS[(i + v * 3) % GOODS.length], [-0.8 + i * 0.4, 0.98, -0.1 + (i % 2) * 0.2]);
          break;
        case 'line':
          for (const x of [-1.15, 1.15]) b.box(0.1, 3.3, 0.1, '#5d4037', [x, 1.65, 0]);
          b.box(2.4, 0.03, 0.03, '#efebe9', [0, 3.05, 0]);
          for (let i = 0; i < 3; i++) { const x = -0.75 + i * 0.75; b.box(0.66, 1.25, 0.04, GOODS[(i * 3 + v) % GOODS.length], [x, 2.4, 0]); b.box(0.66, 0.12, 0.05, '#ffd54f', [x, 1.82, 0]); }
          break;
        case 'banner':
          for (const x of [-1.15, 1.15]) b.box(0.12, 3.2, 0.12, '#455a64', [x, 1.6, 0]);
          b.box(2.4, 1.0, 0.08, ['#c62828', '#1565c0', '#6a1b9a'][v], [0, 2.5, 0]);
          b.box(2.2, 0.12, 0.1, '#ffd54f', [0, 2.05, 0]); b.box(2.2, 0.12, 0.1, '#ffd54f', [0, 2.95, 0]);
          for (let i = 0; i < 4; i++) b.sphere(0.12, '#fff3e0', [-0.75 + i * 0.5, 2.5, 0.06], [1, 1, 0.4]);
          break;
        case 'cart': {
          const wood = ['#8d5a2b', '#7b4a24', '#a0693a'][v];
          b.box(1.9, 0.18, 2.5, wood, [0, 0.95, 0]); b.box(1.9, 0.5, 0.08, wood, [0, 1.25, 1.22]); b.box(1.9, 0.5, 0.08, wood, [0, 1.25, -1.22]); b.box(0.08, 0.5, 2.5, wood, [0.93, 1.25, 0]); b.box(0.08, 0.5, 2.5, wood, [-0.93, 1.25, 0]);
          for (const z of [-0.7, 0.7]) for (const x of [-1.02, 1.02]) { b.cyl(0.48, 0.48, 0.1, '#3e2723', [x, 0.48, z], [0, 0, Math.PI / 2], 16); b.cyl(0.12, 0.12, 0.14, '#bcaaa4', [x, 0.48, z], [0, 0, Math.PI / 2], 8); }
          const fruit = ['#ffb300', '#e53935', '#7cb342'][v];
          for (let i = 0; i < 18; i++) b.sphere(0.2, i % 4 === 0 ? '#ffee58' : fruit, [-0.7 + (i % 4) * 0.47, 1.45 + Math.floor(i / 12) * 0.25, -0.9 + Math.floor((i % 12) / 4) * 0.9]);
          for (const x of [-0.85, 0.85]) for (const z of [-1.1, 1.1]) b.box(0.06, 1.3, 0.06, '#5d4037', [x, 1.9, z]);
          const [c1, c2] = AWN[(v * 2 + 1) % AWN.length];
          for (let s = 0; s < 6; s++) b.box(2.2, 0.06, 0.48, s % 2 ? c1 : c2, [0, 2.6 - Math.abs(s - 2.5) * 0.06, -1.2 + s * 0.48]);
          b.box(0.1, 0.1, 1.6, '#4e342e', [0, 0.9, 1.9]); b.box(0.9, 0.08, 0.08, '#4e342e', [0, 0.9, 2.65]);
          break;
        }
        case 'cow': {
          const body = v === 2 ? '#d7ccc8' : '#f5f0e6', patch = v === 1 ? '#5d4037' : '#8d6e63';
          b.sphere(0.75, body, [0, 1.35, 0], [0.95, 0.85, 1.55], 14);
          b.sphere(0.32, patch, [0.55, 1.5, 0.3], [0.5, 1, 1.2]); b.sphere(0.28, patch, [-0.5, 1.25, -0.5], [0.5, 1, 1]);
          for (const z of [-0.75, 0.75]) for (const x of [-0.38, 0.38]) { b.cyl(0.13, 0.11, 1.0, body, [x, 0.5, z]); b.cyl(0.13, 0.13, 0.12, '#3e2723', [x, 0.06, z]); }
          b.sphere(0.34, body, [0, 1.75, 1.25], [0.9, 0.95, 1.2]); b.sphere(0.22, '#e8b4a8', [0, 1.6, 1.62], [1.1, 0.8, 0.8]);
          for (const x of [-1, 1]) { b.cone(0.07, 0.45, '#cfa76a', [x * 0.22, 2.12, 1.15], [0, 0, -x * 0.5]); b.sphere(0.12, body, [x * 0.36, 1.85, 1.15], [1.4, 0.5, 0.8]); }
          b.cyl(0.04, 0.02, 0.8, body, [0, 1.25, -1.2], [0.4, 0, 0]);
          b.box(0.06, 0.06, 0.06, '#000', [0.15, 1.85, 1.55]); b.box(0.06, 0.06, 0.06, '#000', [-0.15, 1.85, 1.55]);
          for (let i = 0; i < 7; i++) b.sphere(0.09, i % 2 ? '#ff9800' : '#ffc107', [Math.sin(i / 2.2 - 1.4) * 0.32, 1.55 - Math.cos(i / 2.2 - 1.4) * 0.15, 1.05]);
          break;
        }
        case 'auto': {
          const body = ['#f9c80e', '#43a047', '#29b6f6'][v];
          b.box(1.5, 0.9, 2.6, body, [0, 0.85, 0]);
          b.box(1.56, 0.12, 2.7, '#263238', [0, 0.42, 0]);
          b.box(1.6, 0.14, 2.9, '#212121', [0, 2.2, -0.1]);
          b.sphere(1.0, '#212121', [0, 1.95, -0.35], [0.82, 0.32, 1.35]);
          for (const x of [-0.74, 0.74]) b.box(0.08, 1.1, 0.08, '#37474f', [x, 1.75, 1.0]);
          b.box(1.2, 0.7, 0.05, '#9ec5e8', [0, 1.75, 1.18]);
          b.box(1.52, 0.5, 0.06, body, [0, 1.15, 1.3]);
          for (const p of [[-0.7, -0.8], [0.7, -0.8], [0, 1.1]] as const) b.cyl(0.32, 0.32, 0.22, '#212121', [p[0], 0.32, p[1]], [0, 0, Math.PI / 2], 14);
          b.box(0.9, 0.5, 0.05, '#212121', [0, 1.1, -1.3]);
          break;
        }
      }
      list.push(b.build());
    }
    obCache.set(k, list);
  }
  const m = new THREE.Mesh(list[variant % list.length], vcMat);
  m.castShadow = true;
  if (k === 'auto') { const g = new THREE.Group(); g.add(m); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff8e1' })); lamp.position.set(0, 1.05, 1.36); g.add(lamp); return g; }
  return m;
}

export function coinMesh(max: number) {
  const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 22);
  geo.rotateX(Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffd54f', metalness: 0.25, roughness: 0.3, emissive: new THREE.Color('#ffb300'), emissiveIntensity: 0.55 }), max);
  m.count = 0; m.frustumCulled = false; m.castShadow = true;
  return m;
}

export type PowerK = 'magnet' | 'kite' | 'shoes' | 'double';
export const POWER_INFO: Record<PowerK, { name: string; secs: number; col: string }> = {
  magnet: { name: 'Coin magnet', secs: 10, col: '#e53935' }, kite: { name: 'Kite ride', secs: 7, col: '#8e24aa' }, shoes: { name: 'Spring shoes', secs: 10, col: '#43a047' }, double: { name: 'Double score', secs: 15, col: '#1e88e5' },
};
export function powerMesh(k: PowerK) {
  const b = new Kit();
  if (k === 'magnet') { for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; b.box(0.16, 0.16, 0.16, '#e53935', [Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.1, 0]); } b.box(0.2, 0.3, 0.2, '#eceff1', [-0.4, 0.35, 0]); b.box(0.2, 0.3, 0.2, '#eceff1', [0.4, 0.35, 0]); }
  if (k === 'kite') { b.box(0.8, 0.8, 0.04, '#8e24aa', [0, 0, 0], [0, 0, Math.PI / 4]); b.box(0.4, 0.4, 0.05, '#ffeb3b', [0, 0, 0.01], [0, 0, Math.PI / 4]); b.box(0.04, 0.6, 0.04, '#f5f5f5', [0, -0.8, 0]); for (let i = 0; i < 3; i++) b.box(0.14, 0.08, 0.04, i % 2 ? '#e53935' : '#ffeb3b', [0.05 * (i % 2 ? 1 : -1), -0.6 - i * 0.18, 0]); }
  if (k === 'shoes') { b.box(0.5, 0.25, 0.8, '#43a047', [0, 0, 0]); b.box(0.52, 0.08, 0.85, '#ffffff', [0, -0.15, 0]); b.box(0.3, 0.3, 0.3, '#43a047', [0, 0.2, -0.25]); for (let i = 0; i < 4; i++) b.cyl(0.05, 0.05, 0.2, '#ffeb3b', [0, -0.35 - i * 0.08, 0], [0, 0, Math.PI / 2], 6); }
  if (k === 'double') { b.box(0.8, 0.8, 0.12, '#1e88e5', [0, 0, 0]); b.box(0.12, 0.4, 0.14, '#ffffff', [-0.15, 0.05, 0.01], [0, 0, 0.7]); b.box(0.12, 0.4, 0.14, '#ffffff', [-0.15, 0.05, 0.01], [0, 0, -0.7]); b.box(0.1, 0.35, 0.14, '#ffeb3b', [0.22, 0.05, 0.01]); }
  const m = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(POWER_INFO[k].col), emissiveIntensity: 0.35 }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color: POWER_INFO[k].col, transparent: true, opacity: 0.7 }));
  const g = new THREE.Group(); g.add(m, halo); return g;
}

// ------------------------------------------------------------------ people
export interface Rig { root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; arm: [THREE.Group, THREE.Group]; fore: [THREE.Group, THREE.Group]; leg: [THREE.Group, THREE.Group]; shin: [THREE.Group, THREE.Group]; extra: THREE.Object3D[] }
function limb(r: number, len: number, mat: THREE.Material) { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.translate(0, -len / 2 - r * 0.5, 0); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; }
const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });

export interface Look { kurta: string; vest: string; pants: string; shoe: string; hair: string; band: string; skin: string }
export const RUNNER_LOOK: Look = { kurta: '#1e88e5', vest: '#ffb300', pants: '#f5f5f5', shoe: '#e53935', hair: '#2b1d14', band: '#e53935', skin: '#c68642' };
export function runner(look: Look = RUNNER_LOOK): Rig {
  const skin = std(look.skin), kurta = std(look.kurta), vest = std(look.vest), pants = std(look.pants), shoe = std(look.shoe), hair = std(look.hair), bandM = std(look.band);
  const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 1.02; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.55, 4, 12), kurta); body.position.y = 0.42; body.scale.set(1, 1, 0.75); body.castShadow = true; torso.add(body);
  const kurtaHem = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.35, 14), kurta); kurtaHem.position.y = 0.0; kurtaHem.scale.z = 0.8; torso.add(kurtaHem);
  const vestM = new THREE.Mesh(new THREE.CapsuleGeometry(0.345, 0.38, 4, 12, 1), vest); vestM.position.set(0, 0.5, 0); vestM.scale.set(1.02, 0.9, 0.78); torso.add(vestM);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), bandM); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.95; torso.add(scarf);
  const head = new THREE.Group(); head.position.y = 1.2; torso.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), skin); face.castShadow = true; head.add(face);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.285, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hair); hairM.rotation.x = -0.25; head.add(hairM);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 8, 20), bandM); band.rotation.x = Math.PI / 2 - 0.25; band.position.y = 0.06; head.add(band);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.35), bandM); tail.position.set(0.05, 0.05, 0.33); tail.rotation.x = -0.3; head.add(tail);
  for (const x of [-0.1, 0.1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), std('#111')); e.position.set(x, 0.03, -0.24); head.add(e); }
  const arm: THREE.Group[] = [], fore: THREE.Group[] = [], leg: THREE.Group[] = [], shin: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.43, 0.82, 0); torso.add(a); a.add(limb(0.1, 0.32, kurta)); arm.push(a);
    const fo = new THREE.Group(); fo.position.y = -0.45; a.add(fo); fo.add(limb(0.085, 0.28, skin)); fore.push(fo);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), skin); hand.position.y = -0.42; fo.add(hand);
    const l = new THREE.Group(); l.position.set(s * 0.17, -0.05, 0); hips.add(l); l.add(limb(0.13, 0.36, pants)); leg.push(l);
    const sh = new THREE.Group(); sh.position.y = -0.52; l.add(sh); sh.add(limb(0.11, 0.3, pants)); shin.push(sh);
    const sneaker = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.38), shoe); sneaker.position.set(0, -0.46, -0.06); sneaker.castShadow = true; sh.add(sneaker);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.05, 0.4), std('#ffffff')); sole.position.set(0, -0.53, -0.06); sh.add(sole);
  }
  return { root, hips, torso, head, arm: arm as [THREE.Group, THREE.Group], fore: fore as [THREE.Group, THREE.Group], leg: leg as [THREE.Group, THREE.Group], shin: shin as [THREE.Group, THREE.Group], extra: [tail] };
}

/** the shopkeeper who chases you: bigger, slower to start, and armed with a ladle */
export function chaser(): Rig {
  const r = runner({ kurta: '#f5f5f5', vest: '#8d6e63', pants: '#e0e0e0', shoe: '#5d4037', hair: '#cfd8dc', band: '#ff9800', skin: '#b5793f' });
  r.root.scale.setScalar(1.15);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), std('#f5f5f5')); belly.position.set(0, 0.32, -0.12); belly.scale.set(1, 0.9, 0.9); r.torso.add(belly);
  const tache = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.06), std('#eceff1')); tache.position.set(0, -0.08, -0.25); r.head.add(tache);
  const turban = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.11, 10, 20), std('#ff9800')); turban.rotation.x = Math.PI / 2; turban.position.y = 0.16; r.head.add(turban);
  const ladle = new THREE.Group(); const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), std('#8d6e63')); stick.position.y = -0.3; ladle.add(stick);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std('#b0bec5', { metalness: 0.7, roughness: 0.3 })); bowl.position.y = -0.78; ladle.add(bowl);
  ladle.position.y = -0.42; r.fore[1].add(ladle);
  return r;
}

/** run, jump, slide and stumble poses; phase runs 0…2π per stride */
export function pose(r: Rig, phase: number, o: { air?: number; slide?: number; stumble?: number; caught?: number }) {
  const s = Math.sin(phase), c = Math.cos(phase);
  r.leg[0].rotation.x = s * 0.95; r.leg[1].rotation.x = -s * 0.95;
  r.shin[0].rotation.x = -(Math.max(0, -Math.sin(phase + 0.6)) * 1.4 + 0.15); r.shin[1].rotation.x = -(Math.max(0, Math.sin(phase + 0.6)) * 1.4 + 0.15);
  r.arm[0].rotation.x = -s * 0.9; r.arm[1].rotation.x = s * 0.9; r.fore[0].rotation.x = 1.1; r.fore[1].rotation.x = 1.1;
  r.arm[0].rotation.z = 0.12; r.arm[1].rotation.z = -0.12;
  r.hips.position.y = 1.02 + Math.abs(c) * 0.08; r.torso.rotation.x = -0.18; r.hips.rotation.x = 0; r.root.rotation.z = 0;
  for (const e of r.extra) e.rotation.x = -0.3 + Math.sin(phase * 2) * 0.25;
  if (o.air) { r.leg[0].rotation.x = 1.1; r.leg[1].rotation.x = -0.3; r.shin[0].rotation.x = -1.6; r.shin[1].rotation.x = -1.0; r.arm[0].rotation.x = 2.5; r.arm[1].rotation.x = 2.2; r.fore[0].rotation.x = 0.3; r.fore[1].rotation.x = 0.3; r.torso.rotation.x = -0.05; }
  if (o.slide) { r.hips.position.y = 0.5; r.hips.rotation.x = 1.15; r.torso.rotation.x = -0.25; r.leg[0].rotation.x = 0.25; r.leg[1].rotation.x = 0.1; r.shin[0].rotation.x = -0.2; r.shin[1].rotation.x = -0.35; r.arm[0].rotation.x = 0.4; r.arm[1].rotation.x = 0.7; r.fore[0].rotation.x = 0.4; r.fore[1].rotation.x = 0.4; }
  if (o.stumble) { r.root.rotation.z = Math.sin(o.stumble * 30) * 0.18 * o.stumble; r.torso.rotation.x = -0.45; }
  if (o.caught) { r.hips.rotation.x = -Math.min(1.4, o.caught * 3); r.hips.position.y = Math.max(0.35, 1.02 - o.caught * 1.5); }
}
