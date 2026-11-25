/** A builder for low-poly models made of boxes, cylinders, cones, spheres and lathes, each part given a
 *  colour through its vertices, all merged into one geometry: one mesh, one material, one draw call. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];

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
  box(w: number, h: number, d: number, col: string | THREE.Color, pos: V3, rot?: V3) { this.add(new THREE.BoxGeometry(w, h, d), col, pos, rot); }
  cyl(rt: number, rb: number, h: number, col: string | THREE.Color, pos: V3, seg = 10, rot?: V3) { this.add(new THREE.CylinderGeometry(rt, rb, h, seg), col, pos, rot); }
  cone(r: number, h: number, col: string | THREE.Color, pos: V3, seg = 8, rot?: V3) { this.add(new THREE.ConeGeometry(r, h, seg), col, pos, rot); }
  ball(r: number, col: string | THREE.Color, pos: V3, scale?: V3, seg = 8) { this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), col, pos, [0, 0, 0], scale); }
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
  /** a flat quad facing +z, w × h, centred on pos */
  plane(w: number, h: number, col: string | THREE.Color, pos: V3, rot?: V3) { this.add(new THREE.PlaneGeometry(w, h), col, pos, rot); }
  /** a lathe from a profile of [radius, height] pairs */
  lathe(prof: [number, number][], col: string | THREE.Color, pos: V3, seg = 12, rot?: V3, scale?: V3) { this.add(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg), col, pos, rot, scale); }
  /** a box with its edges cut off, for car bodies and the like */
  chamfer(w: number, h: number, d: number, c: number, col: string | THREE.Color, pos: V3, rot?: V3) {
    const s = new THREE.Shape(), hw = w / 2, hh = h / 2;
    s.moveTo(-hw + c, -hh); s.lineTo(hw - c, -hh); s.lineTo(hw, -hh + c); s.lineTo(hw, hh - c); s.lineTo(hw - c, hh); s.lineTo(-hw + c, hh); s.lineTo(-hw, hh - c); s.lineTo(-hw, -hh + c); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    this.add(g, col, pos, rot);
  }
  get empty() { return this.parts.length === 0; }
  build() { if (!this.parts.length) return new THREE.BufferGeometry(); const g = mergeGeometries(this.parts, false)!; this.parts.forEach((p) => p.dispose()); this.parts = []; g.computeBoundingSphere(); return g; }
}
