/** Waymark in 3D: the forest floor painted from the map, a tree and undergrowth for every patch of green,
 *  grass on the open land, reeds in the marsh, boulders, cliffs, streams and the tarn, buildings, the
 *  orange-and-white control kites on their stands, and the runner. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL, N, SEG, V, WORLD, hash, heightAt, noise, pathAt, vegAt, type Area, type Course } from './terrain';
import { sharp } from '../../kits/arcade';

const OX = WORLD / 2, TEX = 1600;
export type CamMode = 'chase' | 'eyes';
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x - OX, z, y - OX);
const SUN = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tint(g: THREE.BufferGeometry, col: string) {
  const geo = g.index ? g.toNonIndexed() : g, c = new THREE.Color(col), n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv');
  return geo;
}
function detailTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d')!, img = g.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    let v = 0, amp = 0.5, f = 8;
    for (let o = 0; o < 4; o++) { const ix = Math.floor((i / S) * f), iy = Math.floor((j / S) * f), fx = (i / S) * f - ix, fy = (j / S) * f - iy, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), hh = (a: number, b: number) => hash(((a % f) + f) % f, ((b % f) + f) % f, 300 + o); const a = hh(ix, iy), b = hh(ix + 1, iy), cc = hh(ix, iy + 1), d = hh(ix + 1, iy + 1); v += amp * (a + (b - a) * u + (cc - a) * w + (a - b - cc + d) * u * w); amp *= 0.5; f *= 2; }
    const k = (j * S + i) * 4, val = 128 + (v / 0.94 - 0.5) * 120 + (hash(i, j, 9) - 0.5) * 40;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = val; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const GROUND: [number, number, number][] = [];
GROUND[V.OPEN] = [128, 150, 70]; GROUND[V.ROUGH] = [150, 148, 84]; GROUND[V.FOREST] = [92, 84, 52]; GROUND[V.SLOW] = [78, 88, 46]; GROUND[V.WALK] = [64, 82, 40];
GROUND[V.FIGHT] = [50, 70, 34]; GROUND[V.MARSH] = [92, 110, 70]; GROUND[V.WATER] = [52, 86, 96]; GROUND[V.PLANT] = [120, 102, 70]; GROUND[V.CULT] = [80, 110, 50]; GROUND[V.ROCKY] = [120, 116, 106]; GROUND[V.BUILT] = [130, 120, 104];

/** the orange-and-white control kite */
function kiteTexture() {
  const c = canvas(64, 64), g = c.getContext('2d')!;
  g.fillStyle = '#f6f8fa'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#ff6a00'; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 64); g.lineTo(0, 64); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function plateTexture(text: string) {
  const c = canvas(64, 32), g = c.getContext('2d')!;
  g.fillStyle = '#f6f8fa'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#111'; g.font = "800 24px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 32, 17);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

interface Runner { root: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; shinL: THREE.Group; shinR: THREE.Group; torso: THREE.Group }
function makeRunner(): Runner {
  const m = (c: string) => new THREE.MeshLambertMaterial({ color: c });
  const root = new THREE.Group(), torso = new THREE.Group();
  const shirt = m('#ff7b1c'), shorts = m('#1f3a6b'), skin = m('#b98a63'), shoe = m('#f0f0f0');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.62, 10), shirt); body.position.y = 1.22;
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.2, 10), shorts); hips.position.y = 0.92;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), skin); head.position.y = 1.66;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, 1.4), m('#1f6feb')); cap.position.y = 1.68;
  torso.add(body, hips, head, cap);
  const limb = (len: number, r: number, mat: THREE.Material) => { const g = new THREE.Group(); const me = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), mat); me.position.y = -len / 2; g.add(me); return g; };
  const legL = limb(0.42, 0.075, shorts), legR = limb(0.42, 0.075, shorts), shinL = limb(0.44, 0.06, skin), shinR = limb(0.44, 0.06, skin);
  shinL.position.y = -0.42; shinR.position.y = -0.42; legL.add(shinL); legR.add(shinR);
  for (const sh of [shinL, shinR]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), shoe); f.position.set(0, -0.46, -0.05); sh.add(f); }
  legL.position.set(-0.09, 0.88, 0); legR.position.set(0.09, 0.88, 0);
  const armL = limb(0.55, 0.05, skin), armR = limb(0.55, 0.05, skin); armL.position.set(-0.24, 1.48, 0); armR.position.set(0.24, 1.48, 0);
  // the map in the left hand
  const map = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.24), m('#f8f4e6')); map.position.set(0, -0.56, -0.08); map.rotation.x = -1.1; armL.add(map);
  root.add(torso, legL, legR, armL, armR);
  return { root, legL, legR, armL, armR, shinL, shinR, torso };
}

export class Forest {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(66, 1, 0.1, 3000);
  private ground = canvas(TEX, TEX); private groundTex: THREE.CanvasTexture; private job: { row: number; img: ImageData } | null;
  private inst: Record<'tree' | 'tree2' | 'bush' | 'tuft' | 'rock' | 'tea', THREE.InstancedMesh>;
  private placedAt = { x: -1e9, y: -1e9 };
  private runner = makeRunner(); private camYaw = 0; private camInit = false;
  private kites: THREE.Group[] = [];
  ready = false;
  constructor(private A: Area, private course: Course) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const d = A.def;
    this.scene.fog = new THREE.FogExp2(d.sky.fog, d.sky.fogDensity);
    // sky
    const sc = canvas(4, 256), sg = sc.getContext('2d')!, gr = sg.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, d.sky.top); gr.addColorStop(0.55, d.sky.horizon); gr.addColorStop(1, d.sky.fog);
    sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
    const skyT = new THREE.CanvasTexture(sc); skyT.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2800, 24, 12), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; sky.name = 'sky'; this.scene.add(sky);
    this.scene.add(new THREE.HemisphereLight('#e6efff', '#4a4430', 1.1));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.1); sun.position.copy(SUN).multiplyScalar(500); this.scene.add(sun, sun.target);
    // ground
    this.groundTex = new THREE.CanvasTexture(this.ground); this.groundTex.colorSpace = THREE.SRGBColorSpace; this.groundTex.anisotropy = 8;
    const gg = this.ground.getContext('2d')!;
    gg.fillStyle = '#5c6a3a'; gg.fillRect(0, 0, TEX, TEX);
    this.job = { row: 0, img: gg.createImageData(TEX, TEX) };
    const mat = new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 1, metalness: 0 });
    const detail = detailTexture();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: detail };
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWP;\nuniform sampler2D uDetail;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float det = texture2D(uDetail, vWP.xz / 9.0).r * 2.0 * texture2D(uDetail, vWP.xz / 1.7).r * 2.0;
        diffuseColor.rgb *= mix(1.0, det, 0.45);`);
    };
    const geo = this.terrainGeometry(), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; this.scene.add(mesh);
    // the tarn and the streams
    if (A.lake > -1e8) {
      const lake = new THREE.Mesh(new THREE.CircleGeometry(340, 48), new THREE.MeshStandardMaterial({ color: '#3d6f86', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9 }));
      lake.rotation.x = -Math.PI / 2; lake.scale.set(1, 0.7, 1); lake.position.copy(v3(950, 620, A.lake - 0.15)); this.scene.add(lake);
    }
    const sp: THREE.BufferGeometry[] = [];
    for (const l of A.lines) if (l.kind === 'stream') {
      const pos: number[] = [];
      for (let k = 0; k < l.pts.length - 1; k++) {
        const [ax, ay] = l.pts[k], [bx, by] = l.pts[k + 1], dl = Math.hypot(bx - ax, by - ay) || 1, sx = (-(by - ay) / dl) * 0.8, sy = ((bx - ax) / dl) * 0.8;
        const za = heightAt(A, ax, ay) + 0.12, zb = heightAt(A, bx, by) + 0.12;
        pos.push(ax + sx - OX, za, ay + sy - OX, ax - sx - OX, za, ay - sy - OX, bx + sx - OX, zb, by + sy - OX, ax - sx - OX, za, ay - sy - OX, bx - sx - OX, zb, by - sy - OX, bx + sx - OX, zb, by + sy - OX);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); sp.push(g);
    }
    if (sp.length) this.scene.add(new THREE.Mesh(mergeGeometries(sp)!, new THREE.MeshStandardMaterial({ color: '#4c7f93', roughness: 0.15, metalness: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
    // boulders, buildings
    const rocks = A.features.filter((f) => f.kind === 'boulder'), bld = A.features.filter((f) => f.kind === 'building');
    const rg = new THREE.DodecahedronGeometry(1, 0), rm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.9, flatShading: true }), Math.max(1, rocks.length));
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    rocks.forEach((f, k) => { e.set(hash(k, 1, 5), hash(k, 2, 5) * 6, 0); q.setFromEuler(e); mm.compose(v3(f.x, f.y, heightAt(A, f.x, f.y) + f.r * 0.35), q, s.set(f.r, f.r * 0.8, f.r * 1.1)); rm.setMatrixAt(k, mm); });
    rm.count = rocks.length; this.scene.add(rm);
    for (const f of bld) {
      const z = heightAt(A, f.x, f.y), b = new THREE.Mesh(new THREE.BoxGeometry(f.r * 2, f.h, f.r * 1.6), new THREE.MeshLambertMaterial({ color: '#e5dccb' }));
      b.position.copy(v3(f.x, f.y, z + f.h / 2 - 0.4));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(f.r * 1.55, 2.2, 4), new THREE.MeshLambertMaterial({ color: A.def.style === 'pines' ? '#6e7480' : '#a8462e' })); roof.rotation.y = Math.PI / 4; roof.position.copy(v3(f.x, f.y, z + f.h + 0.7)); roof.scale.set(1, 1, 0.8);
      this.scene.add(b, roof);
    }
    // vegetation, placed around the runner
    // anything right in front of the lens is dropped, so a trunk beside the camera never blacks out the view
    const nearCut = (m: THREE.Material) => { m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vWP2;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp2 = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp2 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\nvWP2 = wp2.xyz;'); sh.fragmentShader = 'varying vec3 vWP2;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (distance(vWP2, cameraPosition) < 2.2) discard;'); }; return m; };
    const leaf = nearCut(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const blob = (x: number, y: number, z: number, r: number, ry: number) => { const b = new THREE.IcosahedronGeometry(r, 1); b.scale(1, ry / r, 1); b.translate(x, y, z); return b; };
    const style = A.def.style;
    let crown: THREE.BufferGeometry, trunk: THREE.CylinderGeometry;
    if (style === 'pines') {
      const c1 = new THREE.ConeGeometry(0.85, 0.3, 7); c1.translate(0, 0.72, 0);
      const c2 = new THREE.ConeGeometry(0.62, 0.26, 7); c2.translate(0, 0.86, 0);
      const c3 = new THREE.ConeGeometry(0.4, 0.2, 7); c3.translate(0, 0.98, 0);
      crown = mergeGeometries([c1, c2, c3])!; trunk = new THREE.CylinderGeometry(0.025, 0.045, 0.82, 6); trunk.translate(0, 0.41, 0);
    } else if (style === 'plateau') {
      crown = mergeGeometries([blob(0, 0.66, 0, 1, 0.3), blob(0.45, 0.72, 0.2, 0.6, 0.24), blob(-0.4, 0.74, -0.25, 0.55, 0.22)])!; trunk = new THREE.CylinderGeometry(0.05, 0.08, 0.66, 6); trunk.translate(0, 0.33, 0);
    } else {
      crown = mergeGeometries([blob(0, 0.68, 0, 0.8, 0.28), blob(0.5, 0.62, 0.25, 0.55, 0.22), blob(-0.45, 0.66, -0.3, 0.6, 0.24), blob(0.1, 0.84, -0.1, 0.55, 0.18)])!; trunk = new THREE.CylinderGeometry(0.035, 0.06, 0.66, 6); trunk.translate(0, 0.33, 0);
    }
    const tree = mergeGeometries([tint(crown, '#ffffff'), tint(trunk, style === 'pines' ? '#6b4f36' : '#5b4532')])!;
    const eucC = mergeGeometries([blob(0, 0.82, 0, 0.42, 0.14), blob(0.22, 0.74, 0.1, 0.3, 0.1), blob(-0.2, 0.9, -0.12, 0.28, 0.08)])!;
    const eucT = new THREE.CylinderGeometry(0.018, 0.032, 0.86, 6); eucT.translate(0, 0.43, 0);
    const tree2 = mergeGeometries([tint(eucC, '#ffffff'), tint(eucT, '#d8cdbd')])!;
    const bush = new THREE.IcosahedronGeometry(1, 1); bush.scale(1, 0.7, 1); bush.translate(0, 0.5, 0);
    const tuft = (() => { const parts: THREE.BufferGeometry[] = []; for (let k = 0; k < 5; k++) { const b = new THREE.ConeGeometry(0.05, 1, 3); b.translate(0, 0.5, 0); b.rotateZ((k - 2) * 0.22); b.rotateY(k * 1.3); parts.push(b); } return mergeGeometries(parts)!; })();
    const rock = new THREE.DodecahedronGeometry(1, 0);
    const tea = new THREE.BoxGeometry(1, 1, 1); tea.translate(0, 0.5, 0);
    const mk = (g: THREE.BufferGeometry, n: number, m: THREE.Material = leaf) => { const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; };
    this.inst = { tree: mk(tree, 6000), tree2: mk(tree2, 2500), bush: mk(bush, 9000, nearCut(new THREE.MeshLambertMaterial({ color: '#ffffff' }))), tuft: mk(tuft, 7000, new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide })), rock: mk(rock, 1500, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true })), tea: mk(tea, 4000, new THREE.MeshLambertMaterial({ color: '#ffffff' })) };
    this.controls(course);
    this.scene.add(this.runner.root);
  }

  private terrainGeometry() {
    const A = this.A, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; pos[k * 3] = i * CELL - OX; pos[k * 3 + 1] = A.h[k]; pos[k * 3 + 2] = j * CELL - OX; uv[k * 2] = i / SEG; uv[k * 2 + 1] = 1 - j / SEG; }
    const idx = new Uint32Array(SEG * SEG * 6); let n = 0;
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
    return geo;
  }

  private controls(c: Course) {
    const A = this.A, kt = kiteTexture();
    const kiteGeo = (() => { const g = new THREE.CylinderGeometry(0.21, 0.21, 0.3, 3, 1, false); return g; })();
    const kiteMat = new THREE.MeshLambertMaterial({ map: kt });
    const pole = new THREE.CylinderGeometry(0.015, 0.015, 1.1, 5);
    const place = (x: number, y: number, code: string | null, big = false) => {
      const g = new THREE.Group(), z = heightAt(A, x, y);
      const k = new THREE.Mesh(kiteGeo, kiteMat); k.position.y = big ? 1.9 : 0.95; if (big) k.scale.set(2, 2, 2);
      g.add(k);
      if (code) {
        const st = new THREE.Mesh(pole, new THREE.MeshLambertMaterial({ color: '#c9d1d9' })); st.position.set(0.32, 0.55, 0); g.add(st);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.06), new THREE.MeshLambertMaterial({ color: '#e5534b' })); box.position.set(0.32, 0.85, 0.04); g.add(box);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: plateTexture(code) })); plate.position.set(0.32, 1.02, 0.035); g.add(plate);
        const back = plate.clone(); back.rotation.y = Math.PI; back.position.z = -0.005; g.add(back);
      } else {
        for (const sx of [-0.9, 0.9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 5), new THREE.MeshLambertMaterial({ color: '#c9d1d9' })); p.position.set(sx, 1.3, 0); g.add(p); }
      }
      g.position.copy(v3(x, y, z));
      g.rotation.y = hash(Math.round(x), Math.round(y), 3) * 6;
      this.scene.add(g); this.kites.push(g);
    };
    place(c.start[0] + 4, c.start[1] - 3, null, true);
    for (const q of c.controls) place(q.x, q.y, String(q.code));
    place(c.finish[0], c.finish[1], null, true);
    // finish tapes
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.08), new THREE.MeshBasicMaterial({ color: '#ff3b30', side: THREE.DoubleSide }));
    tape.position.copy(v3(c.finish[0], c.finish[1], heightAt(A, c.finish[0], c.finish[1]) + 1)); this.scene.add(tape);
  }

  /** paint more of the ground texture; returns progress 0..1 */
  work(ms: number) {
    const j = this.job;
    if (!j) return 1;
    const A = this.A, t0 = performance.now(), px = WORLD / TEX, d = j.img.data;
    while (j.row < TEX && performance.now() - t0 < ms) {
      const y = (j.row + 0.5) * px;
      for (let i = 0; i < TEX; i++) {
        const x = (i + 0.5) * px, v = vegAt(A, x, y), p = pathAt(A, x, y), o = (j.row * TEX + i) * 4;
        let c = GROUND[v];
        const n1 = noise(x / 11, y / 11, 71), n2 = hash(i, j.row, 72);
        let k = 0.86 + 0.22 * n1 + 0.1 * (n2 - 0.5);
        if (p) { c = p === 2 ? [150, 128, 96] : [138, 116, 84]; k = 0.92 + 0.14 * n2; }
        else if (v === V.MARSH && noise(x / 3, y / 3, 73) > 0.62) c = [60, 86, 90];
        else if (v === V.OPEN || v === V.ROUGH) k *= 0.9 + 0.2 * noise(x / 40, y / 40, 74);
        d[o] = c[0] * k; d[o + 1] = c[1] * k; d[o + 2] = c[2] * k; d[o + 3] = 255;
      }
      j.row++;
    }
    if (j.row < TEX) return j.row / TEX;
    this.ground.getContext('2d')!.putImageData(j.img, 0, 0); this.groundTex.needsUpdate = true; this.job = null; this.ready = true;
    return 1;
  }

  private place(cx: number, cy: number) {
    const A = this.A, R = 165, C = 2.5, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const n: Record<string, number> = { tree: 0, tree2: 0, bush: 0, tuft: 0, rock: 0, tea: 0 };
    const style = this.A.def.style;
    const put = (kind: keyof Forest['inst'], x: number, y: number, sx: number, sy: number, sz: number, rot: number, r: number, g: number, b: number) => {
      const im = this.inst[kind];
      if (n[kind] >= im.instanceMatrix.count) return;
      e.set(0, rot, 0); q.setFromEuler(e);
      m.compose(p.copy(v3(x, y, heightAt(A, x, y) - 0.05)), q, s.set(sx, sy, sz));
      im.setMatrixAt(n[kind], m); im.setColorAt(n[kind], col.setRGB(r, g, b)); n[kind]++;
    };
    const i0 = Math.floor((cx - R) / C), i1 = Math.floor((cx + R) / C), j0 = Math.floor((cy - R) / C), j1 = Math.floor((cy + R) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.2 + hash(i, j, 21) * 0.6) * C, y = (j + 0.2 + hash(j, i, 22) * 0.6) * C, dd = Math.hypot(x - cx, y - cy);
      if (dd > R || x < 0 || y < 0 || x > WORLD || y > WORLD) continue;
      if (pathAt(A, x, y)) continue;
      const v = vegAt(A, x, y), h1 = hash(i, j, 23), h2 = hash(i, j, 24), h3 = hash(i, j, 25), far = dd / R, fade = far > 0.85 ? 1 - (far - 0.85) / 0.15 : 1;
      const dens = v === V.FOREST ? [0.16, 0.03, 0.12] : v === V.SLOW ? [0.16, 0.25, 0.1] : v === V.WALK ? [0.18, 0.55, 0.05] : v === V.FIGHT ? [0.2, 0.92, 0] : v === V.PLANT ? [0.34, 0.02, 0.06] : v === V.OPEN ? [0.004, 0.01, 0.34] : v === V.ROUGH ? [0.01, 0.06, 0.6] : v === V.MARSH ? [0, 0.01, 0.75] : v === V.ROCKY ? [0.02, 0.05, 0.05] : [0, 0, 0];
      if (h1 < dens[0]) {
        const big = 0.75 + h3 * 0.5;
        if (v === V.PLANT && style !== 'plateau') put('tree2', x, y, 7 * big * fade, 24 * big * fade, 7 * big * fade, h2 * 6, 0.3 + h2 * 0.1, 0.4 + h3 * 0.08, 0.26);
        else if (style === 'pines') put('tree', x, y, 6 * big * fade, 22 * big * fade, 6 * big * fade, h2 * 6, 0.16 + h2 * 0.06, 0.3 + h3 * 0.08, 0.17);
        else if (style === 'plateau') put('tree', x, y, 4 * big * fade, 7.5 * big * fade, 4 * big * fade, h2 * 6, 0.24 + h2 * 0.08, 0.32 + h3 * 0.1, 0.14);
        else put('tree', x, y, 6.5 * big * fade, 15 * big * fade, 6.5 * big * fade, h2 * 6, 0.12 + h2 * 0.06, 0.24 + h3 * 0.08, 0.12);
      }
      if (h2 < dens[1]) { const b = (0.6 + h3 * 0.9) * (v === V.FIGHT ? 1.5 : 1) * fade; put('bush', x + (h3 - 0.5), y + (h1 - 0.5), b * 1.1, b * 1.2, b, h1 * 6, 0.2 + h3 * 0.08, 0.32 + h1 * 0.1, 0.12); }
      if (h3 < dens[2]) { const t = (v === V.ROUGH || v === V.MARSH ? 0.9 : 0.45) * (0.7 + h1 * 0.6) * fade; put('tuft', x + (h2 - 0.5) * 1.6, y + (h1 - 0.5) * 1.6, t, t, t, h2 * 6, v === V.MARSH ? 0.38 : 0.5 + h1 * 0.1, v === V.MARSH ? 0.5 : 0.52 + h2 * 0.1, 0.24); }
      if (v === V.ROCKY && h1 > 0.7) { const r = (0.3 + h2 * 0.8) * fade; put('rock', x, y, r, r * 0.7, r * 0.9, h3 * 6, 0.55 + h2 * 0.1, 0.54 + h2 * 0.1, 0.5 + h2 * 0.1); }
      if (v === V.CULT && j % 1 === 0 && i % 2 === 0 && h1 < 0.9) put('tea', x, y, 1.3 * fade, 1.0 * fade, 1.1 * fade, 0, 0.16 + h2 * 0.05, 0.36 + h3 * 0.06, 0.12);
    }
    for (const [k, im] of Object.entries(this.inst)) { im.count = n[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    this.placedAt = { x: cx, y: cy };
  }

  resize(w: number, h: number) { this.renderer.setPixelRatio(sharp(w, h, window.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.fov = w < h ? 78 : 66; this.camera.updateProjectionMatrix(); }
  update(x: number, y: number, yaw: number, speed: number, phase: number, mode: CamMode, look: number, dt: number) {
    const A = this.A, z = heightAt(A, x, y);
    if (Math.hypot(x - this.placedAt.x, y - this.placedAt.y) > 28) this.place(x, y);
    if (!this.camInit) { this.camYaw = yaw; this.camInit = true; }
    let dy = yaw - this.camYaw; dy -= Math.PI * 2 * Math.floor((dy + Math.PI) / (Math.PI * 2));
    this.camYaw += dy * Math.min(1, dt * (mode === 'eyes' ? 14 : 6));
    const r = this.runner, run = Math.min(1, speed / 5);
    r.root.position.copy(v3(x, y, z));
    r.root.rotation.y = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    const sw = Math.sin(phase) * (0.25 + 0.6 * run);
    r.legL.rotation.x = sw; r.legR.rotation.x = -sw; r.shinL.rotation.x = -Math.max(0, -Math.cos(phase)) * 1.1 * run - 0.1; r.shinR.rotation.x = -Math.max(0, Math.cos(phase)) * 1.1 * run - 0.1;
    r.armL.rotation.x = -0.9 - sw * 0.25; r.armR.rotation.x = sw * 0.9 - 0.2 * run;
    r.torso.position.y = Math.abs(Math.cos(phase)) * 0.05 * run; r.torso.rotation.x = -0.12 * run;
    r.root.visible = mode === 'chase';
    const cam = this.camera, cy0 = this.camYaw + look, fx = Math.cos(cy0), fy = Math.sin(cy0), bob = Math.abs(Math.sin(phase)) * 0.05 * run;
    if (mode === 'eyes') {
      cam.position.copy(v3(x, y, z + 1.62 + bob));
      cam.lookAt(v3(x + fx * 10, y + fy * 10, z + 1.62 + bob - 1.2));
    } else {
      const bx = x - fx * 3.6, by = y - fy * 3.6, bz = Math.max(heightAt(A, bx, by) + 1, z + 2.15);
      cam.position.copy(v3(bx, by, bz));
      cam.lookAt(v3(x + fx * 5, y + fy * 5, z + 1.25));
    }
    this.scene.getObjectByName('sky')!.position.copy(cam.position);
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose(); x.dispose(); }); });
    this.renderer.dispose();
  }
}
