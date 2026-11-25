/** Senapati models, all built in code from boxes, cylinders, cones and lathed domes: the palace with its
 *  onion dome and chhatris, mines, fields with their wells, the treasury, granaries, huts, camps, the
 *  barracks, the akhara, the pavilion; cannons, archer towers, mortars, the sky bow and the fire tower,
 *  walls in six materials, traps, trees and boulders. Static parts are merged into one vertex-coloured
 *  mesh per building; the parts that turn or flicker are kept apart. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { B, type BKind } from './data';

type V3 = [number, number, number];
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, col: string | THREE.Color, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.scale(...scale); geo.rotateX(rot[0]); geo.rotateY(rot[1]); geo.rotateZ(rot[2]); geo.translate(...pos);
    const c = col instanceof THREE.Color ? col : new THREE.Color(col), n = geo.getAttribute('position').count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.deleteAttribute('normal'); geo.computeVertexNormals();
    this.parts.push(geo);
    if (geo !== g) g.dispose();
  }
  box(w: number, h: number, d: number, col: string, pos: V3, rot?: V3) { this.add(new THREE.BoxGeometry(w, h, d), col, pos, rot); }
  cyl(rt: number, rb: number, h: number, col: string, pos: V3, seg = 10, rot?: V3) { this.add(new THREE.CylinderGeometry(rt, rb, h, seg), col, pos, rot); }
  cone(r: number, h: number, col: string, pos: V3, seg = 8, rot?: V3) { this.add(new THREE.ConeGeometry(r, h, seg), col, pos, rot); }
  ball(r: number, col: string, pos: V3, scale?: V3, seg = 8) { this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), col, pos, [0, 0, 0], scale); }
  rock(r: number, col: string, pos: V3, scale?: V3, rot?: V3) { this.add(new THREE.DodecahedronGeometry(r, 0), col, pos, rot, scale); }
  ring(r: number, t: number, col: string, pos: V3, seg = 12) { this.add(new THREE.TorusGeometry(r, t, 4, seg), col, pos, [Math.PI / 2, 0, 0]); }
  /** an onion dome: wide at the shoulder, drawn in to a point */
  dome(r: number, h: number, col: string, pos: V3, seg = 12) {
    const prof = [[1.0, 0], [1.08, 0.12], [1.12, 0.28], [1.05, 0.45], [0.85, 0.62], [0.55, 0.78], [0.28, 0.9], [0.1, 0.97], [0.01, 1.0]];
    this.add(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a * r * 0.92, b * h)), seg), col, pos);
  }
  /** a roof ridge: a triangular prism along x */
  prism(w: number, h: number, d: number, col: string, pos: V3, rot?: V3) {
    const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    this.add(g, col, pos, rot);
  }
  build() { if (!this.parts.length) return new THREE.BufferGeometry(); const g = mergeGeometries(this.parts, false)!; this.parts.forEach((p) => p.dispose()); this.parts = []; g.computeBoundingSphere(); return g; }
}
export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const vcGlow = new THREE.MeshBasicMaterial({ vertexColors: true });

/** colours by level: mud and timber, then sandstone, then marble and gold */
const TIER = (lvl: number) => (lvl <= 2 ? 0 : lvl <= 4 ? 1 : 2);
const WALLC = ['#b98a5e', '#d4a46a', '#ece4d4'], TRIM = ['#7a5232', '#a7633a', '#d4a017'], ROOF = ['#9c5b33', '#b8553a', '#e8c04a'];
const STONE = '#9a9183', DARK = '#3b2a1e', WOOD = '#7a5232', IRON = '#3d4249', BRONZE = '#a67c3d', GOLD = '#e3b341', STRAW = '#d8b35c', CLOTH = '#f2ead7', SAFFRON = '#f08a24';

export interface Model { mesh: THREE.Mesh; turret?: THREE.Object3D; barrel?: THREE.Object3D; glow?: THREE.Mesh; fill?: THREE.Object3D; height: number }

function turretKit(build: (k: Kit) => void, mat = vcMat) { const k = new Kit(); build(k); const m = new THREE.Mesh(k.build(), mat); m.castShadow = true; return m; }

/** one building, centred on its footprint, standing on y = 0 */
export function buildingModel(kind: BKind, lvl: number): Model {
  const k = new Kit(), s = B[kind].size, t = TIER(lvl), wc = WALLC[t], trim = TRIM[t];
  let turret: THREE.Object3D | undefined, barrel: THREE.Object3D | undefined, glow: THREE.Mesh | undefined, fill: THREE.Object3D | undefined, height = 1;
  const plinth = (w: number, h = 0.18, col = STONE) => { k.box(w, h, w, col, [0, h / 2, 0]); };
  switch (kind) {
    case 'palace': {
      plinth(3.7, 0.3, t === 2 ? '#d9d2c4' : STONE);
      k.box(3.3, 0.14, 3.3, trim, [0, 0.37, 0]);
      k.box(2.5, 1.2, 2.5, wc, [0, 1.04, 0]);
      // arched doors on each face, and a band of carving under the roof
      for (const [x, z, r] of [[0, 1.26, 0], [0, -1.26, 0], [1.26, 0, Math.PI / 2], [-1.26, 0, Math.PI / 2]] as const) { k.box(0.6, 0.75, 0.06, DARK, [x, 0.82, z], [0, r, 0]); k.box(0.78, 0.1, 0.08, trim, [x, 1.24, z], [0, r, 0]); }
      k.box(2.7, 0.16, 2.7, trim, [0, 1.72, 0]);
      k.cyl(0.95, 1.0, 0.35, wc, [0, 1.97, 0], 14);
      k.dome(1.0, 1.4, t === 2 ? GOLD : t === 1 ? '#f4efe4' : '#c4743f', [0, 2.14, 0], 14);
      k.cyl(0.04, 0.04, 0.4, GOLD, [0, 3.65, 0], 5); k.ball(0.09, GOLD, [0, 3.88, 0]);
      // chhatris on the roof corners
      if (lvl >= 2) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { for (const [px, pz] of [[0.18, 0.18], [0.18, -0.18], [-0.18, 0.18], [-0.18, -0.18]]) k.box(0.05, 0.35, 0.05, wc, [x * 1.02 + px, 1.97, z * 1.02 + pz]); k.box(0.5, 0.06, 0.5, trim, [x * 1.02, 2.17, z * 1.02]); k.dome(0.24, 0.32, t >= 1 ? '#f4efe4' : '#c4743f', [x * 1.02, 2.2, z * 1.02], 8); }
      // minarets at the plinth corners
      if (lvl >= 4) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { k.cyl(0.14, 0.18, 2.3, wc, [x * 1.62, 1.45, z * 1.62], 8); k.cyl(0.22, 0.22, 0.08, trim, [x * 1.62, 2.2, z * 1.62], 8); k.dome(0.17, 0.3, t === 2 ? GOLD : '#f4efe4', [x * 1.62, 2.6, z * 1.62], 8); }
      // steps at the front
      k.box(1.0, 0.1, 0.4, STONE, [0, 0.05, 1.95]);
      height = 3.9;
      break;
    }
    case 'mine': {
      k.rock(1.05, '#7d6a58', [0.1, 0.45, -0.25], [1.25, 0.75, 1.0], [0.3, 0.5, 0]);
      k.rock(0.6, '#8d7a66', [-0.8, 0.3, 0.5], [1, 0.7, 1], [0, 1, 0.4]);
      k.rock(0.5, '#6f5d4c', [0.9, 0.25, 0.7], [1, 0.6, 1], [0.6, 0.2, 0]);
      // the timbered mouth of the mine
      k.box(0.7, 0.6, 0.12, DARK, [0, 0.42, 0.42]);
      k.box(0.1, 0.75, 0.1, WOOD, [-0.4, 0.38, 0.48]); k.box(0.1, 0.75, 0.1, WOOD, [0.4, 0.38, 0.48]); k.box(0.95, 0.1, 0.12, WOOD, [0, 0.78, 0.48]);
      // rails and a cart of gold
      for (const x of [-0.16, 0.16]) k.box(0.04, 0.04, 1.0, IRON, [x, 0.03, 1.0]);
      k.box(0.5, 0.3, 0.42, WOOD, [0, 0.27, 1.15]);
      for (let i = 0; i < Math.min(6, 2 + lvl); i++) k.ball(0.09, GOLD, [-0.15 + (i % 3) * 0.15, 0.47 + Math.floor(i / 3) * 0.08, 1.1 + (i % 2) * 0.1], undefined, 5);
      if (lvl >= 3) { k.box(0.08, 1.5, 0.08, WOOD, [0.8, 0.75, -0.9]); k.box(0.08, 1.5, 0.08, WOOD, [0.3, 0.75, -0.9]); k.box(0.7, 0.08, 0.08, WOOD, [0.55, 1.5, -0.9]); k.cyl(0.14, 0.14, 0.08, IRON, [0.55, 1.4, -0.9], 10, [Math.PI / 2, 0, 0]); }
      if (lvl >= 5) for (const [x, z] of [[-0.9, -0.7], [1.0, 0.1], [-0.4, -1.0]]) k.add(new THREE.OctahedronGeometry(0.14), GOLD, [x, 0.7, z]);
      height = 1.4;
      break;
    }
    case 'farm': {
      k.box(2.8, 0.1, 2.8, '#7a5a3a', [0, 0.05, 0]);
      for (let i = 0; i < 6; i++) k.box(2.4, 0.16, 0.22, i % 2 ? '#c9a13b' : (lvl >= 4 ? '#7fb342' : '#6fa33a'), [0, 0.16, -1.05 + i * 0.36]);
      // the well
      k.cyl(0.32, 0.36, 0.35, STONE, [0.95, 0.27, 0.95], 10); k.cyl(0.24, 0.24, 0.05, '#3f6e9e', [0.95, 0.43, 0.95], 10);
      k.box(0.06, 0.7, 0.06, WOOD, [0.68, 0.6, 0.95]); k.box(0.06, 0.7, 0.06, WOOD, [1.22, 0.6, 0.95]); k.box(0.62, 0.06, 0.06, WOOD, [0.95, 0.95, 0.95]);
      if (lvl >= 3) { k.cyl(0.45, 0.5, 0.55, WALLC[0], [-0.95, 0.38, 0.95], 10); k.cone(0.65, 0.5, STRAW, [-0.95, 0.9, 0.95], 10); }
      // a scarecrow
      k.box(0.05, 0.8, 0.05, WOOD, [0.2, 0.5, -0.2]); k.box(0.5, 0.05, 0.05, WOOD, [0.2, 0.72, -0.2]); k.ball(0.09, CLOTH, [0.2, 0.95, -0.2]); k.cone(0.14, 0.12, STRAW, [0.2, 1.06, -0.2]);
      height = 1.2;
      break;
    }
    case 'treasury': {
      plinth(2.7, 0.2);
      k.box(2.1, 1.0, 2.1, wc, [0, 0.7, 0]);
      k.box(2.3, 0.12, 2.3, trim, [0, 1.26, 0]);
      k.dome(0.85, 0.8, t === 2 ? GOLD : ROOF[t], [0, 1.32, 0], 12);
      k.ball(0.08, GOLD, [0, 2.18, 0]);
      // the iron-bound door
      k.box(0.7, 0.75, 0.06, '#5a3a22', [0, 0.58, 1.06]); for (let i = 0; i < 3; i++) k.box(0.72, 0.04, 0.07, IRON, [0, 0.35 + i * 0.25, 1.08]);
      for (const x of [-0.85, 0.85]) k.cyl(0.08, 0.08, 1.0, trim, [x, 0.7, 1.06], 6);
      height = 2.2;
      fill = turretKit((q) => { for (let i = 0; i < 5; i++) q.cyl(0.18 - i * 0.025, 0.2 - i * 0.025, 0.08, GOLD, [-0.6, 0.24 + i * 0.08, 1.25], 10); for (let i = 0; i < 4; i++) q.cyl(0.16 - i * 0.025, 0.18 - i * 0.025, 0.08, GOLD, [0.6, 0.24 + i * 0.08, 1.25], 10); });
      break;
    }
    case 'granary': {
      plinth(2.6, 0.15, '#8a7a66');
      const n = lvl >= 5 ? 3 : lvl >= 3 ? 2 : 1, spots: V3[] = n === 1 ? [[0, 0, 0]] : n === 2 ? [[-0.55, 0, 0], [0.55, 0, 0]] : [[-0.6, 0, 0.35], [0.6, 0, 0.35], [0, 0, -0.55]];
      const r = n === 1 ? 0.85 : 0.55;
      for (const [x, , z] of spots) { k.cyl(r, r * 1.05, 1.2, wc, [x, 0.75, z], 12); k.cyl(r * 1.08, r * 1.08, 0.08, trim, [x, 1.38, z], 12); k.cone(r * 1.2, 0.75, STRAW, [x, 1.78, z], 12); k.box(0.25, 0.35, 0.05, DARK, [x, 0.4, z + r * 0.98]); }
      for (let i = 0; i < Math.min(5, lvl + 1); i++) k.ball(0.17, '#c9a46a', [-0.9 + i * 0.36, 0.3, 1.0], [1, 0.8, 0.8], 6);
      height = 2.2;
      break;
    }
    case 'hut': {
      k.cyl(0.62, 0.66, 0.65, WALLC[0], [0, 0.33, 0], 10);
      k.cone(0.9, 0.75, STRAW, [0, 1.02, 0], 10);
      k.box(0.3, 0.45, 0.05, DARK, [0, 0.25, 0.64]);
      k.box(0.06, 0.9, 0.06, WOOD, [0.75, 0.45, 0.3], [0, 0, 0.25]); k.box(0.3, 0.06, 0.06, IRON, [0.85, 0.8, 0.3]);
      height = 1.4;
      break;
    }
    case 'camp': {
      k.cyl(1.85, 1.9, 0.06, '#b8a27a', [0, 0.03, 0], 18);
      const n = Math.min(4, 2 + Math.floor(lvl / 2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.6, x = Math.cos(a) * 1.15, z = Math.sin(a) * 1.15, col = i % 2 ? '#e9e1cf' : '#c0392b';
        k.cone(0.55, 0.8, col, [x, 0.42, z], 4, [0, a, 0]); k.cyl(0.02, 0.02, 0.25, WOOD, [x, 0.9, z], 4); k.box(0.18, 0.1, 0.01, SAFFRON, [x + 0.09, 0.97, z]);
      }
      // the fire pit
      k.ring(0.28, 0.07, STONE, [0, 0.07, 0], 10); k.box(0.3, 0.05, 0.06, WOOD, [0, 0.06, 0], [0, 0.6, 0]); k.box(0.3, 0.05, 0.06, WOOD, [0, 0.06, 0], [0, -0.6, 0]);
      glow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 6), new THREE.MeshBasicMaterial({ color: '#ff8a1c' })); glow.position.set(0, 0.22, 0);
      height = 1.1;
      break;
    }
    case 'barracks': {
      plinth(2.7, 0.15);
      k.box(2.3, 0.85, 1.5, wc, [0, 0.57, -0.2]);
      k.prism(2.5, 0.6, 1.8, t === 2 ? '#c94f3a' : ROOF[t], [0, 1.0, -0.2]);
      k.box(0.5, 0.6, 0.05, DARK, [0, 0.45, 0.56]);
      // a rack of spears and a flag
      k.box(1.2, 0.06, 0.06, WOOD, [0.2, 0.7, 1.0]); for (let i = 0; i < 5; i++) { k.box(0.03, 0.9, 0.03, WOOD, [-0.25 + i * 0.22, 0.6, 1.02]); k.cone(0.04, 0.12, IRON, [-0.25 + i * 0.22, 1.1, 1.02], 4); }
      k.cyl(0.03, 0.03, 1.4, WOOD, [-1.05, 0.85, 0.85], 5); k.box(0.45, 0.28, 0.02, SAFFRON, [-0.82, 1.4, 0.85]);
      height = 1.7;
      break;
    }
    case 'akhara': {
      k.box(2.7, 0.12, 2.7, '#8a7a66', [0, 0.06, 0]);
      k.box(2.2, 0.1, 2.2, '#e0b878', [0, 0.13, 0.15]);
      // the shrine at the back and the peepal tree
      k.box(0.6, 0.55, 0.5, wc, [-0.8, 0.4, -1.0]); k.cone(0.4, 0.7, ROOF[t], [-0.8, 1.02, -1.0], 4); k.box(0.12, 0.05, 0.02, SAFFRON, [-0.8, 1.42, -1.0]);
      k.cyl(0.1, 0.14, 0.9, '#6b4a2b', [0.9, 0.55, -0.9], 6); k.ball(0.6, '#3f8f3a', [0.9, 1.25, -0.9], [1, 0.8, 1], 7); k.ball(0.4, '#4ea648', [0.6, 1.1, -0.6], [1, 0.8, 1], 6);
      // mudgars, the wrestlers' clubs
      for (const x of [-0.2, 0.05]) { k.cyl(0.03, 0.09, 0.45, WOOD, [x, 0.38, -1.1], 6); }
      height = 1.6;
      break;
    }
    case 'pavilion': {
      plinth(2.7, 0.3, '#d9d2c4');
      k.box(2.2, 0.12, 2.2, TRIM[2], [0, 0.36, 0]);
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.cyl(0.07, 0.07, 1.2, '#ece4d4', [x * 0.85, 1.0, z * 0.85], 6);
      k.box(2.0, 0.12, 2.0, TRIM[2], [0, 1.64, 0]);
      k.dome(0.9, 0.9, GOLD, [0, 1.7, 0], 12); k.ball(0.08, GOLD, [0, 2.65, 0]);
      height = 2.7;
      break;
    }
    case 'cannon': {
      k.cyl(1.15, 1.25, 0.45, t === 2 ? '#d9d2c4' : STONE, [0, 0.22, 0], 8);
      k.cyl(1.2, 1.2, 0.06, trim, [0, 0.47, 0], 8);
      const bc = t === 0 ? IRON : t === 1 ? BRONZE : GOLD;
      turret = turretKit((q) => {
        q.box(0.7, 0.26, 0.9, WOOD, [0, 0.65, 0]);
        for (const x of [-0.42, 0.42]) q.cyl(0.24, 0.24, 0.07, '#5a3a22', [x, 0.62, -0.1], 10, [0, 0, Math.PI / 2]);
      });
      barrel = turretKit((q) => { q.cyl(0.13 + lvl * 0.008, 0.2 + lvl * 0.01, 1.3, bc, [0, 0, 0.5], 10, [Math.PI / 2, 0, 0]); q.cyl(0.21, 0.21, 0.1, t === 2 ? '#fff1b8' : bc, [0, 0, 1.13], 10, [Math.PI / 2, 0, 0]); q.ball(0.2, bc, [0, 0, -0.18]); });
      barrel.position.set(0, 0.92, 0); barrel.rotation.x = -0.18; turret.add(barrel);
      height = 1.3;
      break;
    }
    case 'archer': {
      const tc = t === 0 ? '#8a6239' : wc;
      k.box(2.0, 0.2, 2.0, STONE, [0, 0.1, 0]);
      if (t === 0) { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.18, 2.1, 0.18, WOOD, [x * 0.62, 1.15, z * 0.62]); k.box(1.4, 0.08, 0.08, WOOD, [0, 0.9, 0.62], [0, 0, 0.6]); k.box(1.4, 0.08, 0.08, WOOD, [0.62, 0.9, 0], [0, Math.PI / 2, 0.6]); }
      else k.box(1.35, 2.1, 1.35, tc, [0, 1.15, 0]);
      k.box(1.75, 0.16, 1.75, trim, [0, 2.24, 0]);
      for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) { const a = (i * Math.PI) / 2, x = Math.cos(a) * 0.8 - Math.sin(a) * j * 0.55, z = Math.sin(a) * 0.8 + Math.cos(a) * j * 0.55; k.box(0.22, 0.22, 0.22, tc, [x, 2.43, z]); }
      if (lvl >= 3) { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.06, 0.55, 0.06, trim, [x * 0.75, 2.6, z * 0.75]); k.dome(0.9, 0.55, ROOF[t], [0, 2.88, 0], 10); }
      turret = archerFigure(lvl);
      turret.position.y = 2.32;
      height = lvl >= 3 ? 3.5 : 2.8;
      break;
    }
    case 'mortar': {
      k.cyl(1.2, 1.3, 0.35, STONE, [0, 0.17, 0], 12);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.ball(0.26, '#c2a878', [Math.cos(a) * 0.95, 0.48, Math.sin(a) * 0.95], [1.2, 0.6, 0.8], 5); }
      turret = turretKit((q) => { q.cyl(0.42, 0.5, 0.25, WOOD, [0, 0.45, 0], 10); });
      barrel = turretKit((q) => { q.cyl(0.32, 0.4, 0.75, t === 2 ? GOLD : IRON, [0, 0.3, 0], 12); q.cyl(0.36, 0.36, 0.08, t >= 1 ? BRONZE : IRON, [0, 0.66, 0], 12); q.cyl(0.24, 0.24, 0.05, '#111', [0, 0.69, 0], 10); });
      barrel.position.set(0, 0.55, 0); barrel.rotation.x = 0.55; turret.add(barrel);
      height = 1.3;
      break;
    }
    case 'skybow': {
      k.box(2.0, 0.25, 2.0, STONE, [0, 0.12, 0]);
      k.cyl(0.45, 0.65, 2.0, wc, [0, 1.25, 0], 8);
      k.cyl(0.6, 0.6, 0.12, trim, [0, 2.3, 0], 8);
      turret = turretKit((q) => {
        q.box(0.3, 0.3, 1.3, WOOD, [0, 0.2, 0.1]);
        q.add(new THREE.TorusGeometry(0.75, 0.05, 4, 12, Math.PI), t === 2 ? GOLD : WOOD, [0, 0.25, 0.55], [Math.PI / 2, 0, 0]);
        q.box(1.45, 0.02, 0.02, CLOTH, [0, 0.25, 0.55]);
        q.box(0.05, 0.05, 1.1, IRON, [0, 0.38, 0.4]); q.cone(0.07, 0.18, IRON, [0, 0.38, 1.0], 4, [Math.PI / 2, 0, 0]);
      });
      turret.position.y = 2.36;
      height = 3;
      break;
    }
    case 'fire': {
      k.box(2.0, 0.2, 2.0, STONE, [0, 0.1, 0]);
      k.cyl(0.7, 0.9, 2.1, t === 2 ? '#ece4d4' : '#8f6b52', [0, 1.25, 0], 8);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(0.18, 0.25, 0.18, trim, [Math.cos(a) * 0.72, 2.38, Math.sin(a) * 0.72]); }
      k.cyl(0.55, 0.3, 0.35, IRON, [0, 2.45, 0], 10);
      glow = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 7), new THREE.MeshBasicMaterial({ color: '#ff7a18', transparent: true, opacity: 0.9 })); glow.position.set(0, 3.0, 0);
      height = 3.4;
      break;
    }
    case 'bomb': { k.cyl(0.18, 0.2, 0.28, '#4a3324', [0, 0.14, 0], 8); k.cyl(0.2, 0.2, 0.03, IRON, [0, 0.22, 0], 8); k.box(0.02, 0.12, 0.02, '#ddd', [0.05, 0.33, 0]); height = 0.4; break; }
    case 'spikes': { k.box(0.8, 0.04, 0.8, '#6b5a43', [0, 0.02, 0]); for (let i = 0; i < 9; i++) k.cone(0.06, 0.22, '#9aa0a6', [-0.25 + (i % 3) * 0.25, 0.12, -0.25 + Math.floor(i / 3) * 0.25], 4); height = 0.3; break; }
    case 'tree': { k.cyl(0.12, 0.18, 0.8, '#6b4a2b', [0, 0.4, 0], 6); k.ball(0.75, '#3f8f3a', [0, 1.25, 0], [1, 0.85, 1], 7); k.ball(0.5, '#4ea648', [0.35, 1.6, 0.2], [1, 0.9, 1], 6); k.ball(0.45, '#357a32', [-0.3, 1.5, -0.25], [1, 0.9, 1], 6); height = 2; break; }
    case 'rock': { k.rock(0.7, '#8a8780', [0, 0.35, 0], [1.2, 0.75, 1], [0.4, 0.3, 0]); k.rock(0.35, '#77746d', [0.6, 0.18, 0.4], [1, 0.8, 1], [0, 1, 0.5]); height = 0.9; break; }
    case 'wall': break;
  }
  void s;
  const mesh = new THREE.Mesh(k.build(), vcMat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return { mesh, turret, barrel, glow, fill, height };
}

/** the archer on top of a tower: a figure with a bow, turned to aim */
function archerFigure(lvl: number) {
  return turretKit((q) => {
    q.box(0.1, 0.25, 0.1, CLOTH, [-0.07, 0.12, 0]); q.box(0.1, 0.25, 0.1, CLOTH, [0.07, 0.12, 0]);
    q.box(0.26, 0.28, 0.16, lvl >= 3 ? '#1f6f50' : '#2f7d3a', [0, 0.38, 0]);
    q.ball(0.1, '#b9784f', [0, 0.6, 0]); q.ball(0.11, lvl >= 5 ? GOLD : SAFFRON, [0, 0.66, -0.02], [1, 0.7, 1]);
    q.box(0.06, 0.06, 0.28, '#b9784f', [0.12, 0.42, 0.14]);
    q.add(new THREE.TorusGeometry(0.22, 0.02, 3, 10, Math.PI), WOOD, [0.12, 0.42, 0.3], [0, Math.PI / 2, Math.PI / 2]);
  });
}

/** scaffolding round a building that the builders are working on */
export function scaffold(size: number) {
  const k = new Kit(), h = 1.1, e = size / 2 - 0.15;
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.07, h * 1.6, 0.07, '#c49a5c', [x * e, h * 0.8, z * e]);
  for (const y of [0.55, 1.15]) { k.box(size - 0.3, 0.05, 0.05, '#c49a5c', [0, y, e]); k.box(size - 0.3, 0.05, 0.05, '#c49a5c', [0, y, -e]); k.box(0.05, 0.05, size - 0.3, '#c49a5c', [e, y, 0]); k.box(0.05, 0.05, size - 0.3, '#c49a5c', [-e, y, 0]); }
  k.box(size - 0.4, 0.04, 0.4, '#a07a46', [0, 1.17, e - 0.2]);
  const m = new THREE.Mesh(k.build(), vcMat); m.castShadow = true; return m;
}
export function foundation(size: number) { const k = new Kit(); k.box(size - 0.3, 0.12, size - 0.3, '#a99882', [0, 0.06, 0]); for (let i = 0; i < 3; i++) k.box(0.25, 0.25, 0.25, '#b5553a', [-size / 4 + i * 0.3, 0.2, size / 5]); const m = new THREE.Mesh(k.build(), vcMat); m.receiveShadow = true; return m; }
/** what is left of a building after a raid */
export function rubble(size: number, seed: number) {
  const k = new Kit();
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  k.box(size - 0.4, 0.06, size - 0.4, '#4a3b30', [0, 0.03, 0]);
  for (let i = 0; i < 4 + size * 2; i++) k.rock(0.12 + r() * 0.18, r() < 0.5 ? '#6b5d50' : '#57493d', [(r() - 0.5) * (size - 0.8), 0.08, (r() - 0.5) * (size - 0.8)], [1, 0.6, 1], [r(), r(), r()]);
  for (let i = 0; i < size; i++) k.box(0.6, 0.06, 0.08, '#3b2a1e', [(r() - 0.5) * (size - 1), 0.1, (r() - 0.5) * (size - 1)], [0, r() * 3, 0]);
  const m = new THREE.Mesh(k.build(), vcMat); m.receiveShadow = true; return m;
}

/** wall colours, level by level: mud, brick, stone, dark granite, red sandstone, marble with gold */
export const WALL_COL = ['#a8805a', '#a6503a', '#9b978f', '#6b6f78', '#b5533c', '#e6e0d2'];
export const WALL_CAP = ['#8a6644', '#c9775c', '#b9b5ac', '#878b94', '#efe6d6', '#e3b341'];
export const WALL_H = [0.65, 0.75, 0.85, 0.95, 1.05, 1.15];

// ------------------------------------------------------------------ troops
export interface Part { geo: THREE.BufferGeometry; col: string; pivot: V3; at: V3; kind: 'body' | 'legL' | 'legR' | 'armL' | 'armR' | 'weapon' | 'head' | 'trunk' | 'tail' | 'carpet' }
const P = (geo: THREE.BufferGeometry, col: string, kind: Part['kind'], at: V3, pivot: V3 = [0, 0, 0]): Part => ({ geo, col, kind, at, pivot });
const boxG = (w: number, h: number, d: number, dy = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, dy, 0); return g; };
function humanoid(o: { body: string; legs: string; head: string; hat: string; weapon?: THREE.BufferGeometry; wcol?: string; scale?: number; hatTall?: number }): Part[] {
  const hat = new THREE.SphereGeometry(0.11, 7, 5); hat.scale(1, o.hatTall ?? 0.75, 1); hat.translate(0, 0.05, -0.01);
  const parts = [
    P(boxG(0.09, 0.3, 0.09, -0.15), o.legs, 'legL', [-0.06, 0.3, 0]), P(boxG(0.09, 0.3, 0.09, -0.15), o.legs, 'legR', [0.06, 0.3, 0]),
    P(boxG(0.26, 0.3, 0.16, 0.15), o.body, 'body', [0, 0.28, 0]),
    P(new THREE.SphereGeometry(0.1, 7, 5), '#b9784f', 'head', [0, 0.68, 0]), P(hat, o.hat, 'head', [0, 0.68, 0]),
    P(boxG(0.07, 0.27, 0.07, -0.13), o.body, 'armL', [-0.17, 0.56, 0]), P(boxG(0.07, 0.27, 0.07, -0.13), o.body, 'armR', [0.17, 0.56, 0]),
  ];
  if (o.weapon) parts.push(P(o.weapon, o.wcol ?? WOOD, 'weapon', [0.17, 0.56, 0]));
  return parts;
}
const lathi = () => { const g = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5); g.rotateX(Math.PI / 2 - 0.3); g.translate(0, -0.24, 0.18); return g; };
const bow = () => { const g = new THREE.TorusGeometry(0.2, 0.018, 3, 10, Math.PI); g.rotateY(Math.PI / 2); g.translate(0, -0.22, 0.12); return g; };
const dagger = () => { const g = new THREE.BoxGeometry(0.03, 0.03, 0.22); g.translate(0, -0.25, 0.1); return g; };
const keg = () => { const g = new THREE.CylinderGeometry(0.14, 0.14, 0.26, 8); g.rotateZ(Math.PI / 2); g.translate(-0.17, 0.08, 0.02); return g; };
const sword = () => { const g = new THREE.BoxGeometry(0.035, 0.035, 0.5); g.translate(0, -0.25, 0.26); return g; };

export function troopParts(kind: string): Part[] {
  switch (kind) {
    case 'lathait': return humanoid({ body: '#9b2335', legs: '#f2ead7', head: '#b9784f', hat: SAFFRON, weapon: lathi() });
    case 'archer': return humanoid({ body: '#2f7d3a', legs: '#d9cfb8', head: '#b9784f', hat: '#e3d6b0', weapon: bow() });
    case 'chor': return humanoid({ body: '#25262b', legs: '#25262b', head: '#25262b', hat: '#3a3b42', weapon: dagger(), wcol: '#c9ced6' }).concat([P(new THREE.SphereGeometry(0.15, 6, 5), '#8b6a3e', 'body', [0, 0.5, -0.14])]);
    case 'sapper': return humanoid({ body: '#6b4a2b', legs: '#4a3324', head: '#b9784f', hat: '#c0392b', weapon: keg(), wcol: '#5a3a22' });
    case 'hero': {
      const horse: Part[] = [
        P(boxG(0.36, 0.34, 0.9), '#f1ede4', 'body', [0, 0.62, 0]),
        P(boxG(0.18, 0.42, 0.2, 0.2), '#f1ede4', 'head', [0, 0.72, 0.42]), P(boxG(0.16, 0.16, 0.34), '#e8e2d6', 'head', [0, 1.02, 0.58]),
        P(boxG(0.1, 0.48, 0.1, -0.24), '#e8e2d6', 'legL', [-0.12, 0.5, 0.33]), P(boxG(0.1, 0.48, 0.1, -0.24), '#e8e2d6', 'legR', [0.12, 0.5, 0.33]),
        P(boxG(0.1, 0.48, 0.1, -0.24), '#e8e2d6', 'legR', [-0.12, 0.5, -0.33]), P(boxG(0.1, 0.48, 0.1, -0.24), '#e8e2d6', 'legL', [0.12, 0.5, -0.33]),
        P(boxG(0.06, 0.4, 0.06, -0.2), '#cfc6b6', 'tail', [0, 0.74, -0.46]),
        P(boxG(0.42, 0.06, 0.5), '#9b2335', 'body', [0, 0.82, 0]),
      ];
      const rider = humanoid({ body: '#c9a227', legs: '#7a1f2a', head: '#b9784f', hat: '#e3b341', weapon: sword(), wcol: '#e6edf3', hatTall: 1.2 }).map((p) => ({ ...p, at: [p.at[0], p.at[1] + 0.55, p.at[2] - 0.05] as V3 }));
      const cape = P(boxG(0.3, 0.45, 0.03, -0.22), '#c0392b', 'body', [0, 1.38, -0.12]);
      return [...horse, ...rider.filter((p) => p.kind !== 'legL' && p.kind !== 'legR'), cape];
    }
    case 'hathi': {
      const grey = '#8d8c93', dark = '#76757c';
      return [
        P(new THREE.SphereGeometry(0.55, 9, 7).scale(0.85, 0.75, 1.15), grey, 'body', [0, 0.95, 0]),
        P(boxG(0.22, 0.6, 0.22, -0.3), dark, 'legL', [-0.3, 0.62, 0.38]), P(boxG(0.22, 0.6, 0.22, -0.3), dark, 'legR', [0.3, 0.62, 0.38]),
        P(boxG(0.22, 0.6, 0.22, -0.3), dark, 'legR', [-0.3, 0.62, -0.38]), P(boxG(0.22, 0.6, 0.22, -0.3), dark, 'legL', [0.3, 0.62, -0.38]),
        P(new THREE.SphereGeometry(0.36, 8, 6), grey, 'head', [0, 1.15, 0.6]),
        P(boxG(0.36, 0.42, 0.04), dark, 'head', [-0.34, 1.15, 0.5]), P(boxG(0.36, 0.42, 0.04), dark, 'head', [0.34, 1.15, 0.5]),
        P((() => { const g = new THREE.CylinderGeometry(0.06, 0.11, 0.7, 6); g.translate(0, -0.35, 0); return g; })(), grey, 'trunk', [0, 1.02, 0.9]),
        P((() => { const g = new THREE.ConeGeometry(0.04, 0.3, 5); g.rotateX(Math.PI / 2 + 0.6); return g; })(), '#f4efe4', 'head', [-0.15, 0.95, 0.88]),
        P((() => { const g = new THREE.ConeGeometry(0.04, 0.3, 5); g.rotateX(Math.PI / 2 + 0.6); return g; })(), '#f4efe4', 'head', [0.15, 0.95, 0.88]),
        P(boxG(0.7, 0.06, 0.8), '#9b2335', 'body', [0, 1.42, -0.05]), P(boxG(0.5, 0.3, 0.5, 0.15), '#c9a227', 'body', [0, 1.45, -0.1]),
        P(new THREE.ConeGeometry(0.35, 0.3, 4).rotateY(Math.PI / 4), '#c0392b', 'body', [0, 1.95, -0.1]),
        P(new THREE.SphereGeometry(0.09, 6, 5), '#b9784f', 'body', [0, 1.85, -0.1]),
        P(boxG(0.04, 0.3, 0.04, -0.15), dark, 'tail', [0, 1.05, -0.62]),
      ];
    }
    case 'carpet': {
      const rug = new THREE.BoxGeometry(0.9, 0.04, 1.2), border = new THREE.BoxGeometry(0.98, 0.03, 1.28);
      return [
        P(border, '#e3b341', 'carpet', [0, 0, 0]), P(rug, '#9b2335', 'carpet', [0, 0.02, 0]),
        P(boxG(0.5, 0.02, 0.7), '#1f4f8f', 'carpet', [0, 0.045, 0]),
        P(boxG(0.3, 0.26, 0.22, 0.13), '#2b5f9e', 'body', [0, 0.06, -0.1]), P(new THREE.SphereGeometry(0.1, 7, 5), '#b9784f', 'head', [0, 0.43, -0.1]),
        P(new THREE.SphereGeometry(0.12, 7, 5).scale(1, 0.8, 1), '#f2ead7', 'head', [0, 0.5, -0.11]),
        P(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 7), '#7a3a22', 'body', [0.22, 0.15, 0.3]), P(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 7), '#7a3a22', 'body', [-0.22, 0.15, 0.3]),
      ];
    }
  }
  return [];
}
export const TROOP_SCALE: Record<string, number> = { lathait: 1.3, archer: 1.25, chor: 1.2, sapper: 1.25, hero: 1.4, hathi: 1.15, carpet: 1.2 };
