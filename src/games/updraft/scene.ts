/** Updraft in 3D: the valley as one textured mesh with near-ground detail and moving cloud shadows, a
 *  hazy apron to the horizon, instanced forests and villages, cumulus built from soft billboards,
 *  eagles and dust in the thermals, the gliders themselves, turnpoint cylinders, wind socks, prayer
 *  flags and the landing target. Everything is generated in code. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL, L, N, SEG, WORLD, hash, height, landAt, noise, paint, type Terrain } from './terrain';
import { core, type Game, type Pilot } from './engine';
import { sharp } from '../../kits/arcade';

const OX = WORLD / 2, ROUGH = 512;
export type CamMode = 'chase' | 'far' | 'pilot';
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x - OX, z, y - OX);
// afternoon sun from the south-west
const SUN = new THREE.Vector3(-0.707 * Math.cos(0.9), Math.sin(0.9), 0.707 * Math.cos(0.9)).normalize();

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tileNoise(x: number, y: number, p: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p, s);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function detailTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d')!, img = g.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    let v = 0, amp = 0.5, f = 8;
    for (let o = 0; o < 4; o++) { v += amp * tileNoise((i / S) * f, (j / S) * f, f, 300 + o); amp *= 0.5; f *= 2; }
    const k = (j * S + i) * 4, val = 128 + (v / 0.94 - 0.5) * 110 + (hash(i, j, 9) - 0.5) * 26;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = val; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function puffTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d')!;
  for (let k = 0; k < 26; k++) {
    const a = hash(k, 1, 41) * 6.283, r = Math.sqrt(hash(k, 2, 41)) * 30, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, rad = 22 + hash(k, 3, 41) * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); return t;
}
function gradientAlpha() {
  const c = canvas(4, 128), g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#333'); gr.addColorStop(0.9, '#bbb'); gr.addColorStop(1, '#fff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}
function labelSprite(text: string, col: string) {
  const c = canvas(512, 96), g = c.getContext('2d')!;
  g.font = "700 46px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(500, g.measureText(text).width + 40);
  g.fillStyle = 'rgba(13,17,23,0.72)'; g.fillRect(256 - w / 2, 8, w, 80);
  g.fillStyle = col; g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false }));
  s.scale.set(160, 30, 1); return s;
}

/** colour a geometry with one flat vertex colour */
function tint(g: THREE.BufferGeometry, col: string) {
  const geo = g.index ? g.toNonIndexed() : g, c = new THREE.Color(col), n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv');
  return geo;
}

// ------------------------------------------------------------------ the glider
interface GliderView { root: THREE.Group; wing: THREE.Group; body: THREE.Group; side: number }
function wingTexture(c1: string, c2: string) {
  const c = canvas(512, 64), g = c.getContext('2d')!, cells = 44;
  for (let k = 0; k < cells; k++) {
    const u = k / cells, tip = Math.abs(u - 0.5) > 0.36, stripe = Math.abs(Math.abs(u - 0.5) - 0.2) < 0.03;
    g.fillStyle = tip || stripe ? c2 : c1; g.fillRect((k * 512) / cells, 0, 512 / cells + 1, 64);
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect((k * 512) / cells, 0, 1.4, 64);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect((k * 512) / cells + 3, 0, 512 / cells - 6, 64);
  }
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.4, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const ARC = 6.8, THETA = 0.76;
function canopyGeometry(top: boolean) {
  const SS = 30, CC = 7, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= SS; i++) {
    const s = (i / SS) * 2 - 1, th = s * THETA, ch = 2.8 * Math.sqrt(1 - 0.7 * s * s), nx = Math.sin(th), ny = Math.cos(th);
    for (let j = 0; j <= CC; j++) {
      const c = j / CC, z = -0.42 * ch + c * ch, t = top ? 0.15 * ch * Math.sin(Math.PI * Math.pow(c, 0.65)) : 0.02 * ch * Math.sin(Math.PI * c);
      const r = ARC + t;
      pos.push(nx * r, ny * r, z); uv.push(i / SS, c);
    }
  }
  for (let i = 0; i < SS; i++) for (let j = 0; j < CC; j++) {
    const a = i * (CC + 1) + j, b = a + CC + 1;
    if (top) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const CANOPY_TOP = canopyGeometry(true), CANOPY_BOTTOM = canopyGeometry(false);
const LINES = (() => {
  const pts: number[] = [];
  for (const s of [0.12, 0.34, 0.56, 0.76, 0.94]) for (const side of [-1, 1]) for (const c of [0.12, 0.45, 0.85]) {
    const th = s * side * THETA, ch = 2.8 * Math.sqrt(1 - 0.7 * s * s);
    pts.push(Math.sin(th) * ARC, Math.cos(th) * ARC, -0.42 * ch + c * ch, side * 0.22, 0.95, 0.05);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g;
})();
const PILOT = (() => {
  const harness = new THREE.CylinderGeometry(0.27, 0.22, 1.25, 10); harness.rotateX(-1.25); harness.translate(0, 0.1, 0.18);
  const pod = new THREE.ConeGeometry(0.24, 0.6, 10); pod.rotateX(-1.25 - Math.PI / 2); pod.translate(0, -0.16, 0.95);
  const back = new THREE.BoxGeometry(0.5, 0.4, 0.5); back.translate(0, 0.38, 0.2);
  return mergeGeometries([tint(harness, '#2a2f36'), tint(pod, '#3a414b'), tint(back, '#1f242b')])!;
})();
const STAND = (() => {
  const legs = new THREE.CylinderGeometry(0.16, 0.13, 0.95, 8); legs.translate(0, -0.55, 0);
  const torso = new THREE.CylinderGeometry(0.24, 0.2, 0.7, 10); torso.translate(0, 0.25, 0);
  const pack = new THREE.BoxGeometry(0.5, 0.65, 0.35); pack.translate(0, 0.2, 0.28);
  return mergeGeometries([tint(legs, '#2a2f36'), tint(torso, '#384150'), tint(pack, '#1f242b')])!;
})();
const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const lineMat = new THREE.LineBasicMaterial({ color: '#2b2f36', transparent: true, opacity: 0.55 });

function makeGlider(c1: string, c2: string, side: number): GliderView {
  const root = new THREE.Group(), wing = new THREE.Group(), body = new THREE.Group();
  const tex = wingTexture(c1, c2);
  const top = new THREE.Mesh(CANOPY_TOP, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }));
  const bottom = new THREE.Mesh(CANOPY_BOTTOM, new THREE.MeshStandardMaterial({ map: tex, color: '#9aa3ad', roughness: 0.7, side: THREE.DoubleSide }));
  wing.add(top, bottom, new THREE.LineSegments(LINES, lineMat));
  const seated = new THREE.Mesh(PILOT, bodyMat), standing = new THREE.Mesh(STAND, bodyMat);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), new THREE.MeshStandardMaterial({ color: c2 === '#0d1117' ? c1 : c2, roughness: 0.35 }));
  helmet.position.set(0, 0.62, -0.08);
  standing.visible = false; standing.name = 'stand'; seated.name = 'seat'; helmet.name = 'helmet';
  body.add(seated, standing, helmet);
  root.add(wing, body);
  return { root, wing, body, side };
}

// ------------------------------------------------------------------ trees and houses
function treeGeometries() {
  const pineC = new THREE.ConeGeometry(1, 0.82, 7); pineC.translate(0, 0.59, 0);
  const pineT = new THREE.CylinderGeometry(0.06, 0.09, 0.2, 5); pineT.translate(0, 0.1, 0);
  const pine = mergeGeometries([tint(pineC, '#ffffff'), tint(pineT, '#6b4f36')])!;
  const broadC = new THREE.IcosahedronGeometry(1, 1); broadC.scale(1, 0.72, 1); broadC.translate(0, 0.62, 0);
  const broadT = new THREE.CylinderGeometry(0.08, 0.12, 0.35, 5); broadT.translate(0, 0.17, 0);
  const broad = mergeGeometries([tint(broadC, '#ffffff'), tint(broadT, '#6b4f36')])!;
  const eucC = new THREE.IcosahedronGeometry(1, 1); eucC.scale(0.4, 0.42, 0.4); eucC.translate(0, 0.74, 0);
  const eucT = new THREE.CylinderGeometry(0.035, 0.05, 0.6, 5); eucT.translate(0, 0.3, 0);
  const euc = mergeGeometries([tint(eucC, '#ffffff'), tint(eucT, '#cfc4b4')])!;
  return { pine, broad, euc };
}

// ------------------------------------------------------------------ shaders
const CLOUD_VS = `
attribute vec3 iPos; attribute vec4 iData;
varying vec2 vUv; varying float vA; varying float vLy; varying float vDist; varying float vShade;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iData.z), s = sin(iData.z);
  vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  mv.xy += q * iData.x;
  vLy = q.y + 0.5; vDist = -mv.z; vA = iData.y; vShade = iData.w;
  gl_Position = projectionMatrix * mv;
}`;
const CLOUD_FS = `
uniform sampler2D uTex; uniform vec3 uFog; uniform float uDensity; uniform vec3 uLit; uniform vec3 uDark;
varying vec2 vUv; varying float vA; varying float vLy; varying float vDist; varying float vShade;
void main() {
  vec4 t = texture2D(uTex, vUv);
  vec3 col = mix(uDark, uLit, clamp(smoothstep(0.05, 0.9, vLy) * 0.75 + vShade * 0.35, 0.0, 1.0));
  float f = 1.0 - exp(-pow(vDist * uDensity, 2.0));
  col = mix(col, uFog, f * 0.85);
  float near = smoothstep(4.0, 60.0, vDist);
  float a = t.a * vA * (1.0 - f * 0.55) * near;
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
}`;
const SKY_VS = `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uHaze; uniform vec3 uSun; uniform vec3 uSunCol;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
  col = mix(uHaze, col, smoothstep(-0.08, 0.06, h));
  float d = max(0.0, dot(normalize(vDir), uSun));
  col += uSunCol * (pow(d, 900.0) * 1.6 + pow(d, 40.0) * 0.22 + pow(d, 6.0) * 0.08);
  gl_FragColor = vec4(col, 1.0);
}`;

interface Puff { x: number; y: number; z: number; size: number; a: number; rot: number; shade: number; d: number }

export class World {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(62, 1, 0.8, 52000);
  T: Terrain; g: Game;
  private TEX: number; private landCanvas: HTMLCanvasElement; private roughCanvas = canvas(ROUGH, ROUGH);
  private landTex: THREE.CanvasTexture; private roughTex: THREE.CanvasTexture;
  private job: { row: number; done: number; img: ImageData; rimg: ImageData; workers: Worker[] } | null;
  private apronMat: THREE.MeshStandardMaterial;
  private terrainMat: THREE.MeshStandardMaterial;
  private cloudU = Array.from({ length: 24 }, () => new THREE.Vector4());
  private camPos = new THREE.Vector3(); private camU: { value: THREE.Vector3 };
  private trees: { pine: THREE.InstancedMesh; broad: THREE.InstancedMesh; euc: THREE.InstancedMesh };
  private treeAt = { x: -1e9, y: -1e9 };
  private puffGeo: THREE.InstancedBufferGeometry; private puffPos: THREE.InstancedBufferAttribute; private puffData: THREE.InstancedBufferAttribute;
  private deco: Puff[] = [];
  private birds: THREE.InstancedMesh; private dust: THREE.Points; private dustMat: THREE.PointsMaterial;
  private gliders: GliderView[] = []; private shadows: THREE.Mesh[] = [];
  private tps: { cyl: THREE.Mesh; beacon: THREE.Mesh; label: THREE.Sprite }[] = [];
  private trail: THREE.Mesh; private trailGeo: THREE.BufferGeometry;
  private sky: THREE.Mesh; private sun: THREE.DirectionalLight;
  private yaw = 0; private pitch = 0;
  fog: THREE.FogExp2;
  ready = false;

  constructor(g: Game, private diff: number) {
    this.g = g; this.T = g.T;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const site = g.site, sky = site.sky;
    this.fog = new THREE.FogExp2(sky.haze, site.id === 'bir' ? 0.000055 : site.id === 'nandi' ? 0.00007 : 0.000075);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(sky.haze);
    // sky dome
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(48000, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color(sky.top) }, uHorizon: { value: new THREE.Color(sky.horizon) }, uHaze: { value: new THREE.Color(sky.haze) }, uSun: { value: SUN.clone() }, uSunCol: { value: new THREE.Color(sky.sun) } },
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.scene.add(new THREE.HemisphereLight('#dfeaff', '#5a5040', 1.05));
    this.sun = new THREE.DirectionalLight(sky.sun, 2.3); this.sun.position.copy(SUN).multiplyScalar(10000); this.scene.add(this.sun, this.sun.target);
    // the land texture: painted by background workers when the device has them, else a few rows a frame
    const cores = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)), workers: Worker[] = [];
    try { if (typeof Worker !== 'undefined') for (let k = 0; k < cores; k++) workers.push(new Worker(new URL('./paintWorker.ts', import.meta.url), { type: 'module' })); } catch { workers.length = 0; }
    this.TEX = workers.length ? 2048 : 1024;
    this.landCanvas = canvas(this.TEX, this.TEX);
    this.landTex = new THREE.CanvasTexture(this.landCanvas); this.landTex.colorSpace = THREE.SRGBColorSpace; this.landTex.anisotropy = 8;
    this.roughTex = new THREE.CanvasTexture(this.roughCanvas);
    const lg = this.landCanvas.getContext('2d')!, rg = this.roughCanvas.getContext('2d')!;
    this.job = { row: 0, done: 0, img: lg.createImageData(this.TEX, this.TEX), rimg: rg.createImageData(ROUGH, ROUGH), workers };
    lg.fillStyle = '#6f8a4a'; lg.fillRect(0, 0, this.TEX, this.TEX);
    if (workers.length) this.startWorkers();
    this.camU = { value: this.camPos };
    this.terrainMat = new THREE.MeshStandardMaterial({ map: this.landTex, roughnessMap: this.roughTex, roughness: 1, metalness: 0 });
    const detail = detailTexture(), clouds = this.cloudU;
    this.terrainMat.onBeforeCompile = (sh) => {
      sh.uniforms.uClouds = { value: clouds }; sh.uniforms.uDetail = { value: detail }; sh.uniforms.uCam = this.camU;
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWP;\nuniform vec4 uClouds[24];\nuniform sampler2D uDetail;\nuniform vec3 uCam;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float dd = distance(vWP, uCam);
        float df = 1.0 - smoothstep(200.0, 1600.0, dd);
        float det = texture2D(uDetail, vWP.xz / 37.0).r * 2.0 * texture2D(uDetail, vWP.xz / 6.1).r * 2.0;
        diffuseColor.rgb *= mix(1.0, det, df * 0.42) * mix(1.0, texture2D(uDetail, vWP.xz / 420.0).r * 2.0, 0.22);
        float sh = 1.0;
        for (int i = 0; i < 24; i++) { vec4 c = uClouds[i]; if (c.w > 0.0) { float d = length(vWP.xz - c.xy) / c.z; sh *= 1.0 - c.w * (1.0 - smoothstep(0.45, 1.0, d)); } }
        diffuseColor.rgb *= sh;`);
    };
    const ground = new THREE.Mesh(this.terrainGeometry(), this.terrainMat); ground.frustumCulled = false; this.scene.add(ground);
    this.apronMat = new THREE.MeshStandardMaterial({ color: '#7b8a5e', roughness: 1, metalness: 0 });
    const apron = new THREE.Mesh(this.apronGeometry(), this.apronMat); apron.frustumCulled = false; this.scene.add(apron);
    this.roads();
    this.villages();
    const tg = treeGeometries(), tm = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.trees = { pine: new THREE.InstancedMesh(tg.pine, tm, 7000), broad: new THREE.InstancedMesh(tg.broad, tm, 7000), euc: new THREE.InstancedMesh(tg.euc, tm, 5000) };
    for (const m of Object.values(this.trees)) { m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    // clouds
    const pg = new THREE.InstancedBufferGeometry(); pg.copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry);
    const MAXP = 640;
    this.puffPos = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3); this.puffData = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4);
    this.puffPos.setUsage(THREE.DynamicDrawUsage); this.puffData.setUsage(THREE.DynamicDrawUsage);
    pg.setAttribute('iPos', this.puffPos); pg.setAttribute('iData', this.puffData); pg.instanceCount = 0;
    this.puffGeo = pg;
    const cm = new THREE.ShaderMaterial({ vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false, uniforms: { uTex: { value: puffTexture() }, uFog: { value: new THREE.Color(sky.haze) }, uDensity: { value: this.fog.density * 0.8 }, uLit: { value: new THREE.Color('#ffffff') }, uDark: { value: new THREE.Color('#a9b4c2') } } });
    const cloudMesh = new THREE.Mesh(pg, cm); cloudMesh.frustumCulled = false; cloudMesh.renderOrder = 5; this.scene.add(cloudMesh);
    // a few fair-weather clouds over the horizon for scenery
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283 + hash(k, 3, 77), d = 11000 + hash(k, 4, 77) * 9000, cx = OX + Math.cos(a) * d, cy = OX + Math.sin(a) * d;
      for (let q = 0; q < 7; q++) this.deco.push({ x: cx + (hash(k, q, 78) - 0.5) * 1400, y: cy + (hash(k, q, 79) - 0.5) * 900, z: g.base + 150 + hash(k, q, 80) * 500, size: 500 + hash(k, q, 81) * 700, a: 0.85, rot: hash(k, q, 82) * 6, shade: hash(k, q, 83), d: 0 });
    }
    // birds and thermal dust
    const bird = new THREE.BufferGeometry();
    bird.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, -1.1, 0.18, 0.12, 0, 0, 0.35, 0, 0, -0.5, 0, 0, 0.35, 1.1, 0.18, 0.12, 0, 0, 0.2, -0.25, 0, 0.75, 0.25, 0, 0.75], 3));
    bird.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(bird, new THREE.MeshBasicMaterial({ color: '#3b2f25', side: THREE.DoubleSide }), 80); this.birds.count = 0; this.birds.frustumCulled = false; this.scene.add(this.birds);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1600 * 3), 3));
    this.dustMat = new THREE.PointsMaterial({ color: '#efe2c4', size: diff === 0 ? 3.2 : 2.2, sizeAttenuation: false, transparent: true, opacity: diff === 0 ? 0.75 : diff === 1 ? 0.4 : 0, depthWrite: false });
    this.dust = new THREE.Points(dg, this.dustMat); this.dust.frustumCulled = false; this.dust.visible = diff < 2; this.scene.add(this.dust);
    // gliders and their shadows
    const shadowGeo = new THREE.CircleGeometry(1, 20); shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    g.pilots.forEach((p, k) => {
      const gv = makeGlider(p.wing[0], p.wing[1], k % 2 ? 1 : -1); this.gliders.push(gv); this.scene.add(gv.root);
      const s = new THREE.Mesh(shadowGeo, shadowMat.clone()); s.scale.set(5.2, 1, 1.3); this.shadows.push(s); this.scene.add(s);
    });
    // turnpoints
    const alpha = gradientAlpha();
    g.tps.forEach((tp, k) => {
      const gz = height(this.T, tp.x, tp.y), H = g.base + 600 - gz;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(tp.r, tp.r, H + 300, 96, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, alphaMap: alpha, fog: false }));
      cyl.position.copy(v3(tp.x, tp.y, gz - 300 + (H + 300) / 2)); cyl.renderOrder = 4;
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 420, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd33d', transparent: true, opacity: 0.55, depthWrite: false }));
      beacon.position.copy(v3(tp.x, tp.y, gz + 210));
      const label = labelSprite(k === g.tps.length - 1 ? `GOAL · ${tp.name}` : `${k + 1} · ${tp.name}`, '#ffd33d');
      label.position.copy(v3(tp.x, tp.y, gz + 470));
      this.scene.add(cyl, beacon, label); this.tps.push({ cyl, beacon, label });
    });
    this.decor();
    // the climb trail behind your wing
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(520 * 3), 3));
    this.trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(520 * 3), 3));
    const ti: number[] = []; for (let k = 0; k < 259; k++) { const a = k * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.trailGeo.setIndex(ti); this.trailGeo.setDrawRange(0, 0);
    this.trail = new THREE.Mesh(this.trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.trail.frustumCulled = false; this.scene.add(this.trail);
  }

  // ---------------------------------------------------------------- building
  private terrainGeometry() {
    const T = this.T, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      pos[k * 3] = i * CELL - OX; pos[k * 3 + 1] = T.h[k]; pos[k * 3 + 2] = j * CELL - OX;
      uv[k * 2] = i / SEG; uv[k * 2 + 1] = 1 - j / SEG;
    }
    const idx = new Uint32Array(SEG * SEG * 6);
    let n = 0;
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
    return geo;
  }
  /** the land carries on past the map: each edge is stretched out to the horizon and sinks into the haze */
  private apronGeometry() {
    const T = this.T, ring: [number, number][] = [];
    for (let i = 0; i < SEG; i++) ring.push([i, 0]);
    for (let j = 0; j < SEG; j++) ring.push([SEG, j]);
    for (let i = SEG; i > 0; i--) ring.push([i, SEG]);
    for (let j = SEG; j > 0; j--) ring.push([0, j]);
    let low = 1e9;
    for (const [i, j] of ring) low = Math.min(low, T.h[j * N + i]);
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], R = ring.length;
    for (const [i, j] of ring) {
      const x = i * CELL, y = j * CELL, h = T.h[j * N + i];
      let ox = i === 0 ? -1 : i === SEG ? 1 : 0, oy = j === 0 ? -1 : j === SEG ? 1 : 0;
      const ol = Math.hypot(ox, oy); ox /= ol; oy /= ol;
      const w = 0.6 + 0.4 * noise(x / 1800, y / 1800, 12);
      const ring = [[x, y, h], [x + ox * 7000, y + oy * 7000, h * w + low * (1 - w)], [x + ox * 36000, y + oy * 36000, low - 200]];
      for (const [qx, qy, qz] of ring) { pos.push(qx - OX, qz, qy - OX); uv.push(qx / WORLD, 1 - qy / WORLD); }
    }
    for (let k = 0; k < R; k++) {
      const a = k * 3, b = ((k + 1) % R) * 3;
      for (let r = 0; r < 2; r++) idx.push(a + r, b + r, a + r + 1, b + r, b + r + 1, a + r + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
  /** roads and rivers as ribbons draped over the ground */
  private roads() {
    const T = this.T, parts: THREE.BufferGeometry[] = [];
    const ribbon = (pts: [number, number][], w: number, col: string, lift: number) => {
      const pos: number[] = [], idx: number[] = [], c = new THREE.Color(col), colA: number[] = [];
      const dense: [number, number][] = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 25));
        for (let q = 0; q < n; q++) dense.push([ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n]);
      }
      dense.push(pts[pts.length - 1]);
      dense.forEach(([x, y], k) => {
        const [px, py] = dense[Math.max(0, k - 1)], [nx, ny] = dense[Math.min(dense.length - 1, k + 1)], dl = Math.hypot(nx - px, ny - py) || 1;
        const sx = (-(ny - py) / dl) * w / 2, sy = ((nx - px) / dl) * w / 2;
        for (const s of [-1, 1]) { const qx = x + sx * s, qy = y + sy * s; pos.push(qx - OX, height(T, qx, qy) + lift, qy - OX); colA.push(c.r, c.g, c.b); }
        if (k > 0) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      parts.push(geo.toNonIndexed());
    };
    for (const r of this.g.site.roads) ribbon(r.pts, r.w, r.col, 0.6);
    if (parts.length) {
      const m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
      this.scene.add(m);
    }
  }
  private villages() {
    const T = this.T, walls: THREE.Matrix4[] = [], roofs: THREE.Matrix4[] = [], wc: THREE.Color[] = [], rc: THREE.Color[] = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const WALL = ['#e8e1d3', '#d9cdb5', '#efe8dc', '#cdb48f', '#d6c6a8'];
    for (const v of T.site.villages) {
      const ang = hash(Math.round(v.x), Math.round(v.y), 5) * 1.5;
      for (let gy = -v.r * 1.25; gy < v.r * 1.25; gy += 21) for (let gx = -v.r * 1.25; gx < v.r * 1.25; gx += 21) {
        const k1 = hash(Math.round(gx + v.x), Math.round(gy + v.y), 6);
        if (k1 > 0.62) continue;
        const x = v.x + gx * Math.cos(ang) - gy * Math.sin(ang) + (hash(Math.round(gx), Math.round(gy), 7) - 0.5) * 6, y = v.y + gx * Math.sin(ang) + gy * Math.cos(ang) + (hash(Math.round(gy), Math.round(gx), 8) - 0.5) * 6;
        if (landAt(T, x, y) !== L.VILLAGE) continue;
        const w = 6 + hash(Math.round(x), Math.round(y), 9) * 7, d = 6 + hash(Math.round(y), Math.round(x), 10) * 6, h = 3.2 + hash(Math.round(x + y), 2, 11) * (T.site.id === 'bir' ? 6 : 4);
        const z = height(T, x, y) - 0.5;
        e.set(0, -ang, 0); q.setFromEuler(e);
        walls.push(new THREE.Matrix4().compose(p.copy(v3(x, y, z)), q, sc.set(w, h, d)));
        roofs.push(new THREE.Matrix4().compose(p.copy(v3(x, y, z + h)), q, sc.set(w * 1.08, 1.6 + w * 0.12, d * 1.08)));
        wc.push(new THREE.Color(WALL[Math.floor(hash(Math.round(x), 3, 12) * WALL.length)]));
        rc.push(new THREE.Color(v.roof[Math.floor(hash(Math.round(y), 4, 13) * v.roof.length)]));
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const roof = new THREE.ConeGeometry(0.72, 1, 4); roof.rotateY(Math.PI / 4); roof.translate(0, 0.5, 0);
    const wm = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), Math.max(1, walls.length)), rm = new THREE.InstancedMesh(roof, new THREE.MeshLambertMaterial(), Math.max(1, roofs.length));
    walls.forEach((mm, k) => { wm.setMatrixAt(k, mm); wm.setColorAt(k, wc[k]); });
    roofs.forEach((mm, k) => { rm.setMatrixAt(k, mm); rm.setColorAt(k, rc[k]); });
    wm.count = walls.length; rm.count = roofs.length;
    this.scene.add(wm, rm);
    void m;
  }
  private decor() {
    const T = this.T, g = this.g;
    const sock = (x: number, y: number) => {
      const grp = new THREE.Group(), z = height(T, x, y);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6, 6), new THREE.MeshLambertMaterial({ color: '#c9d1d9' })); pole.position.y = 3;
      const sk = new THREE.Group(); sk.position.y = 5.8;
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 1, 10, 1, true), new THREE.MeshLambertMaterial({ color: '#f0883e', side: THREE.DoubleSide })); c1.rotation.x = Math.PI / 2; c1.position.z = 0.5;
      const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 1, 10, 1, true), new THREE.MeshLambertMaterial({ color: '#f6f8fa', side: THREE.DoubleSide })); c2.rotation.x = Math.PI / 2; c2.position.z = 1.5;
      sk.add(c1, c2);
      const droop = Math.max(0.1, 1 - g.wind.speed / 7);
      sk.rotation.set(-droop * 1.1, Math.atan2(g.wind.x, g.wind.y), 0, 'YXZ');
      grp.add(pole, sk); grp.position.copy(v3(x, y, z)); this.scene.add(grp);
    };
    const lt = T.launch;
    sock(lt.x - Math.sin(lt.hd) * 28, lt.y + Math.cos(lt.hd) * 28);
    sock(T.lz.x + 95, T.lz.y - 70);
    // the spot-landing target
    const c = canvas(256, 256), cg = c.getContext('2d')!;
    for (const [r, col] of [[128, '#f6f8fa'], [110, '#da3633'], [72, '#f6f8fa'], [44, '#da3633'], [18, '#f6f8fa'], [6, '#da3633']] as const) { cg.fillStyle = col; cg.beginPath(); cg.arc(128, 128, r, 0, 7); cg.fill(); }
    const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
    const target = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshLambertMaterial({ map: tt, polygonOffset: true, polygonOffsetFactor: -3 }));
    target.rotation.x = -Math.PI / 2; target.position.copy(v3(g.target.x, g.target.y, height(T, g.target.x, g.target.y) + 0.12)); this.scene.add(target);
    // prayer flags strung over Billing launch
    if (T.site.id === 'bir') {
      const COLS = ['#1f6feb', '#f6f8fa', '#da3633', '#2ea043', '#e3b341'], parts: THREE.BufferGeometry[] = [];
      for (let s = 0; s < 3; s++) {
        const ax = lt.x + Math.cos(lt.hd + 1.6) * (16 + s * 7) - Math.cos(lt.hd) * (8 + s * 6), ay = lt.y + Math.sin(lt.hd + 1.6) * (16 + s * 7) - Math.sin(lt.hd) * (8 + s * 6);
        const bx = ax + Math.cos(lt.hd + 0.4) * 26, by = ay + Math.sin(lt.hd + 0.4) * 26, za = height(T, ax, ay) + 5, zb = height(T, bx, by) + 5;
        for (let k = 0; k < 18; k++) {
          const t = (k + 0.5) / 18, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = za + (zb - za) * t - Math.sin(Math.PI * t) * 1.4;
          const f = new THREE.PlaneGeometry(0.55, 0.4); f.rotateY(-Math.atan2(by - ay, bx - ax)); f.translate(x - OX, z - 0.2, y - OX);
          parts.push(tint(f, COLS[k % 5]));
        }
        for (const [x, y, z] of [[ax, ay, za], [bx, by, zb]]) { const pl = new THREE.CylinderGeometry(0.05, 0.05, 5.4, 5); pl.translate(x - OX, z - 2.6, y - OX); parts.push(tint(pl, '#8b6f4e')); }
      }
      this.scene.add(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    }
  }

  // ---------------------------------------------------------------- per frame
  private startWorkers() {
    const j = this.job!, TEX = this.TEX, CH = 64, si = this.g.si;
    let next = 0;
    const feed = (w: Worker) => { if (next >= TEX) return; const r0 = next; next = Math.min(TEX, next + CH); w.postMessage({ si, r0, r1: next, tex: TEX }); };
    for (const w of j.workers) {
      w.onmessage = (e: MessageEvent<{ r0: number; r1: number; rgba: Uint8ClampedArray; rough: Uint8ClampedArray }>) => {
        if (this.job !== j) return;
        const { r0, r1, rgba, rough } = e.data;
        this.store(r0, r1, rgba, rough, 0);
        j.done += r1 - r0;
        feed(w);
      };
      w.onerror = () => { if (this.job === j) { j.workers.forEach((x) => x.terminate()); j.workers = []; j.row = j.done = 0; } };
      feed(w); feed(w);
    }
  }
  /** copy painted rows into the image, and a coarse copy of their roughness */
  private store(r0: number, r1: number, rgba: Uint8ClampedArray, rough: Uint8ClampedArray, off: number) {
    const j = this.job!, TEX = this.TEX, k = TEX / ROUGH;
    j.img.data.set(rgba.subarray(off, off + (r1 - r0) * TEX * 4), r0 * TEX * 4);
    for (let r = r0; r < r1; r++) {
      if (r % k) continue;
      const ry = r / k;
      for (let i = 0; i < ROUGH; i++) { const v = rough[((r - r0) * TEX + i * k) * 4 + off]; const o = (ry * ROUGH + i) * 4; j.rimg.data[o] = j.rimg.data[o + 1] = j.rimg.data[o + 2] = v; j.rimg.data[o + 3] = 255; }
    }
  }
  /** paint more of the land texture (or check on the workers); returns progress 0..1 */
  work(ms: number) {
    const j = this.job;
    if (!j) return 1;
    const TEX = this.TEX;
    if (j.workers.length) { if (j.done < TEX) return j.done / TEX; }
    else {
      const t0 = performance.now(), px = WORLD / TEX, row = new Uint8ClampedArray(TEX * 4), rr = new Uint8ClampedArray(TEX * 4);
      while (j.row < TEX && performance.now() - t0 < ms) {
        const y = (j.row + 0.5) * px;
        for (let i = 0; i < TEX; i++) paint(this.T, (i + 0.5) * px, y, row, i * 4, rr);
        this.store(j.row, j.row + 1, row, rr, 0);
        j.row++;
      }
      if (j.row < TEX) return j.row / TEX;
    }
    j.workers.forEach((w) => w.terminate());
    this.landCanvas.getContext('2d')!.putImageData(j.img, 0, 0); this.roughCanvas.getContext('2d')!.putImageData(j.rimg, 0, 0);
    this.landTex.needsUpdate = true; this.roughTex.needsUpdate = true; this.job = null; this.ready = true;
    // the land beyond the map: a soft, mirrored copy of the valley fading into the haze
    const far = canvas(256, 256); far.getContext('2d')!.drawImage(this.landCanvas, 0, 0, 256, 256);
    const ft = new THREE.CanvasTexture(far); ft.colorSpace = THREE.SRGBColorSpace; ft.wrapS = ft.wrapT = THREE.MirroredRepeatWrapping;
    this.apronMat.map = ft; this.apronMat.color.set('#ffffff'); this.apronMat.needsUpdate = true;
    return 1;
  }
  mapCanvas() { return this.ready ? this.landCanvas : null; }

  private placeTrees(cx: number, cy: number) {
    const T = this.T, R = 1150, C = 23, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const n = { pine: 0, broad: 0, euc: 0 };
    const i0 = Math.floor((cx - R) / C), i1 = Math.floor((cx + R) / C), j0 = Math.floor((cy - R) / C), j1 = Math.floor((cy + R) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.15 + hash(i, j, 21) * 0.7) * C, y = (j + 0.15 + hash(j, i, 22) * 0.7) * C, d = Math.hypot(x - cx, y - cy);
      if (d > R || x < 0 || y < 0 || x > WORLD || y > WORLD) continue;
      const land = landAt(T, x, y), k = hash(i, j, 23);
      let kind: 'pine' | 'broad' | 'euc' | null = null, dens = 0;
      if (land === L.PINE) { kind = 'pine'; dens = 0.8; }
      else if (land === L.FOREST) { kind = T.site.id === 'bir' && k < 0.3 ? 'pine' : 'broad'; dens = 0.75; }
      else if (land === L.GROVE) { kind = 'euc'; dens = 0.85; }
      else if (land === L.FIELD || land === L.PADDY || land === L.TEA || land === L.VILLAGE) { kind = T.site.id === 'nandi' && k < 0.4 ? 'euc' : 'broad'; dens = 0.05; }
      else if (land === L.SCRUB || land === L.MEADOW || land === L.DRY) { kind = 'broad'; dens = 0.07; }
      if (!kind || hash(j, i, 24) > dens || n[kind] >= this.trees[kind].count + 99999 || n[kind] >= (kind === 'euc' ? 5000 : 7000)) continue;
      const fade = 1 - Math.max(0, (d - R * 0.8) / (R * 0.2)), hgt = (kind === 'pine' ? 16 + k * 12 : kind === 'euc' ? 18 + k * 10 : 8 + k * 7) * fade, wid = kind === 'pine' ? hgt * 0.24 : kind === 'euc' ? hgt * 0.45 : hgt * 0.62;
      e.set(0, k * 6.283, 0); q.setFromEuler(e);
      m.compose(p.copy(v3(x, y, height(T, x, y) - 0.4)), q, s.set(wid, hgt, wid));
      const mesh = this.trees[kind];
      mesh.setMatrixAt(n[kind], m);
      const v = hash(i, j, 25);
      if (kind === 'pine') col.setRGB(0.12 + v * 0.06, 0.24 + v * 0.08, 0.14 + v * 0.05);
      else if (kind === 'euc') col.setRGB(0.22 + v * 0.08, 0.34 + v * 0.1, 0.22 + v * 0.05);
      else col.setRGB(0.2 + v * 0.1, 0.32 + v * 0.12, 0.13 + v * 0.06);
      mesh.setColorAt(n[kind], col);
      n[kind]++;
    }
    for (const kind of ['pine', 'broad', 'euc'] as const) { const mesh = this.trees[kind]; mesh.count = n[kind]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    this.treeAt = { x: cx, y: cy };
  }

  look(yaw: number, pitch: number) { this.yaw = yaw; this.pitch = pitch; }
  snap() { this.camInit = false; }
  resize(w: number, h: number) { this.renderer.setPixelRatio(sharp(w, h, window.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.fov = w < h ? 76 : 62; this.camera.updateProjectionMatrix(); }

  private camYaw = 0; private camInit = false; private camZ = 0;
  update(g: Game, t: number, dt: number, mode: CamMode) {
    this.g = g;
    const me = g.pilots[0], T = this.T;
    // camera
    const target = me.hd;
    if (!this.camInit) { this.camYaw = target; this.camZ = me.z; this.camInit = true; }
    let dy = target - this.camYaw; dy -= Math.PI * 2 * Math.floor((dy + Math.PI) / (Math.PI * 2));
    this.camYaw += dy * Math.min(1, dt * (mode === 'pilot' ? 6 : 1.8));
    this.camZ += (me.z - this.camZ) * Math.min(1, dt * 4);
    const yaw = this.camYaw + this.yaw, fx = Math.cos(yaw), fy = Math.sin(yaw);
    const cam = this.camera;
    if (mode === 'pilot' && me.state !== 'wait') {
      const head = v3(me.x, me.y, me.z + 0.75);
      cam.position.copy(head);
      const look = v3(me.x + fx * 50, me.y + fy * 50, me.z + 0.75 - 9 + this.pitch * 60);
      cam.up.set(0, 1, 0); cam.lookAt(look);
      cam.rotateZ(-me.bank * 0.85);
    } else {
      const far = mode === 'far', wait = me.state === 'wait', dist = (far ? 78 : 24) * (wait ? 1.3 : 1), up = (far ? 24 : 6.5) + this.pitch * 40;
      const cx = me.x - fx * dist, cy = me.y - fy * dist;
      let cz = this.camZ + up + (wait ? Math.max(14, height(T, cx, cy) - me.z + 12) : 0);
      cz = Math.max(cz, height(T, cx, cy) + 3);
      cam.position.copy(v3(cx, cy, cz));
      cam.up.set(0, 1, 0);
      cam.lookAt(v3(me.x + fx * 10, me.y + fy * 10, this.camZ + 4.5));
      if (!far) cam.rotateZ(-me.bank * 0.22);
    }
    this.camPos.copy(cam.position);
    this.sky.position.copy(cam.position);
    // trees around the camera
    const tx = Math.min(WORLD, Math.max(0, me.x + fx * 300)), ty = Math.min(WORLD, Math.max(0, me.y + fy * 300));
    if (Math.hypot(tx - this.treeAt.x, ty - this.treeAt.y) > 260) this.placeTrees(tx, ty);
    // gliders
    g.pilots.forEach((p, k) => this.pose(p, this.gliders[k], this.shadows[k], t, dt));
    // turnpoints: highlight the next one
    this.tps.forEach((o, k) => {
      const col = k < me.tp ? '#3fb950' : k === me.tp ? '#ffd33d' : '#c9d1d9';
      (o.cyl.material as THREE.MeshBasicMaterial).color.set(col); (o.beacon.material as THREE.MeshBasicMaterial).color.set(col);
      (o.cyl.material as THREE.MeshBasicMaterial).opacity = k === me.tp ? 0.3 : 0.13;
      o.label.visible = k >= me.tp;
    });
    this.clouds(g, cam.position);
    this.thermalLife(g, t);
    this.trailUpdate(me);
  }

  private pose(p: Pilot, gv: GliderView, shadow: THREE.Mesh, t: number, dt: number) {
    const T = this.T, root = gv.root;
    root.position.copy(v3(p.x, p.y, p.z + (p.state === 'fly' ? 0 : 1.0)));
    root.rotation.set(0, Math.atan2(-Math.cos(p.hd), -Math.sin(p.hd)), 0, 'YXZ');
    const stand = gv.body.getObjectByName('stand')!, seat = gv.body.getObjectByName('seat')!, helmet = gv.body.getObjectByName('helmet')!;
    const onGround = p.state !== 'fly';
    stand.visible = onGround; seat.visible = !onGround; helmet.position.set(0, onGround ? 0.82 : 0.62, onGround ? 0 : -0.08);
    if (p.state === 'wait') {
      // laid out behind the pilot, following the slope
      const bx = p.x - Math.cos(p.hd) * 6, by = p.y - Math.sin(p.hd) * 6, up = Math.atan2(height(T, bx, by) - height(T, p.x, p.y), 6);
      gv.wing.rotation.set(Math.PI / 2 - 0.1 - up, 0, 0); gv.wing.position.set(0, -0.85, 0.6);
    }
    else if (p.state === 'run') { const k = Math.min(1, p.runT / 1.3); gv.wing.rotation.set(1.42 * (1 - k * k), 0, 0); gv.wing.position.set(0, -1 * (1 - k), 0.6 * (1 - k)); }
    else if (p.state === 'landed') { gv.wing.rotation.x += (-1.35 - gv.wing.rotation.x) * Math.min(1, dt * 1.6); gv.wing.rotation.z += (0.25 * gv.side - gv.wing.rotation.z) * Math.min(1, dt * 1.6); gv.wing.position.set(0, -1, -0.4); }
    else {
      gv.wing.rotation.set(0, 0, 0); gv.wing.position.set(0, 0, 0);
      root.rotation.z = -p.bank;
      root.rotation.x = Math.max(-0.25, Math.min(0.3, (p.V - 10.4) * -0.035 + p.brake * 0.08 + Math.sin(t * 1.7 + p.id) * 0.01));
      if (p.ears) gv.wing.scale.set(0.82, 1, 1); else gv.wing.scale.set(1, 1, 1);
    }
    // the shadow falls along the sun onto the ground below
    const agl = Math.max(0, p.z - height(T, p.x, p.y)) + (p.state === 'fly' ? 6 : 0);
    const sx = p.x - (SUN.x / SUN.y) * agl, sy = p.y - (SUN.z / SUN.y) * agl;
    shadow.position.copy(v3(sx, sy, height(T, sx, sy) + 0.35));
    shadow.rotation.set(0, Math.atan2(-Math.cos(p.hd), -Math.sin(p.hd)), 0);
    const op = Math.max(0, 0.34 - agl / 1500);
    (shadow.material as THREE.MeshBasicMaterial).opacity = op; shadow.visible = op > 0.01 && p.state === 'fly';
  }

  private clouds(g: Game, cam: THREE.Vector3) {
    const puffs: Puff[] = [];
    let ci = 0;
    for (const th of g.thermals) {
      if (th.cloud <= 0.02) continue;
      const c = core(th, g.base), size = th.cloud, n = 13, big = 0.75 + (th.S / g.site.lift[1]) * 0.6;
      const dying = Math.max(0, (g.clock - th.t0 - th.life) / 170);
      for (let k = 0; k < n; k++) {
        const s = th.id * 31 + th.cycle * 7 + k, tier = k < 6 ? 0 : k < 10 ? 1 : 2;
        const ang = hash(s, 1, 51) * 6.283, rr = Math.sqrt(hash(s, 2, 51)) * (tier === 0 ? 260 : tier === 1 ? 160 : 90) * big;
        const shrink = 1 - dying * (0.5 + hash(s, 6, 51) * 0.5);
        const sz = (tier === 0 ? 340 : tier === 1 ? 330 : 280) * (0.72 + hash(s, 3, 51) * 0.5) * big * (0.35 + 0.65 * size) * Math.max(0.15, shrink);
        const z = g.base + (tier === 0 ? sz * 0.26 : tier === 1 ? 140 + sz * 0.26 : 270 + sz * 0.3) * (0.4 + 0.6 * size) * big;
        puffs.push({ x: c.x + Math.cos(ang) * rr, y: c.y + Math.sin(ang) * rr, z, size: sz, a: Math.min(1, size * 1.4) * (0.65 + 0.35 * shrink), rot: hash(s, 5, 51) * 6.283, shade: tier * 0.35 + hash(s, 7, 51) * 0.3, d: 0 });
      }
      // its shadow on the ground (sun-offset from the cloud)
      if (ci < 24) {
        const agl = g.base - height(this.T, c.x, c.y);
        const sx = c.x - (SUN.x / SUN.y) * agl, sy = c.y - (SUN.z / SUN.y) * agl;
        this.cloudU[ci++].set(sx - OX, sy - OX, 340 * big * (0.4 + 0.6 * size), 0.28 * Math.min(1, size * 1.3) * (1 - dying * 0.6));
      }
    }
    for (; ci < 24; ci++) this.cloudU[ci].set(0, 0, 1, 0);
    for (const d of this.deco) puffs.push(d);
    for (const p of puffs) p.d = (p.x - OX - cam.x) ** 2 + (p.z - cam.y) ** 2 + (p.y - OX - cam.z) ** 2;
    puffs.sort((a, b) => b.d - a.d);
    const n = Math.min(puffs.length, this.puffPos.count), P = this.puffPos.array as Float32Array, D = this.puffData.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const p = puffs[k];
      P[k * 3] = p.x - OX; P[k * 3 + 1] = p.z; P[k * 3 + 2] = p.y - OX;
      D[k * 4] = p.size; D[k * 4 + 1] = p.a; D[k * 4 + 2] = p.rot; D[k * 4 + 3] = p.shade;
    }
    this.puffGeo.instanceCount = n; this.puffPos.needsUpdate = true; this.puffData.needsUpdate = true;
  }

  private thermalLife(g: Game, t: number) {
    const me = g.pilots[0], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(2.4, 2.4, 2.4), p = new THREE.Vector3();
    let nb = 0;
    const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute, arr = pos.array as Float32Array;
    let nd = 0;
    const near = g.thermals.filter((th) => th.s > 0.3).map((th) => ({ th, d: Math.hypot(th.x - me.x, th.y - me.y) })).sort((a, b) => a.d - b.d).slice(0, 10);
    for (const { th, d } of near) {
      if (th.birds && d < 4000) for (let k = 0; k < th.birds && nb < 80; k++) {
        const span = g.base - th.h0, frac = ((t * 0.008 * th.S + k * 0.27 + th.id * 0.13) % 1) * 0.75 + 0.1, z = th.h0 + span * frac;
        const c = core(th, z), a = t * (0.42 + k * 0.05) * (k % 2 ? 1 : -1) + k * 2.1, r = 38 + k * 14;
        p.copy(v3(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, z));
        e.set(0, -a + (k % 2 ? 0 : Math.PI), (k % 2 ? 1 : -1) * 0.5, 'YXZ'); q.setFromEuler(e);
        m.compose(p, q, s); this.birds.setMatrixAt(nb++, m);
      }
      if (this.dust.visible && d < 2200) {
        const lim = this.diff === 0 ? g.base - th.h0 : 520;
        for (let k = 0; k < 140 && nd < 1600; k++) {
          const rise = (t * th.s * 9 + k * 53.7) % lim, z = th.h0 + 15 + rise, c = core(th, z);
          const a = k * 2.399 + t * (0.6 + (k % 5) * 0.08), r = th.R * 0.7 * Math.sqrt((k * 0.618) % 1);
          arr[nd * 3] = c.x + Math.cos(a) * r - OX; arr[nd * 3 + 1] = z; arr[nd * 3 + 2] = c.y + Math.sin(a) * r - OX; nd++;
        }
      }
    }
    this.birds.count = nb; this.birds.instanceMatrix.needsUpdate = true;
    pos.needsUpdate = true; this.dust.geometry.setDrawRange(0, nd);
  }

  private trailUpdate(me: Pilot) {
    const tr = me.trail.slice(0, Math.max(0, me.trail.length - 8)), n = Math.min(tr.length, 170);
    const pos = this.trailGeo.getAttribute('position') as THREE.BufferAttribute, col = this.trailGeo.getAttribute('color') as THREE.BufferAttribute;
    const P = pos.array as Float32Array, C = col.array as Float32Array, c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const a = tr[tr.length - n + k];
      P.set([a.x - OX, a.z + 0.4, a.y - OX, a.x - OX, a.z - 1.1, a.y - OX], k * 6);
      if (a.v > 2.5) c.set('#3fb950'); else if (a.v > 1) c.set('#a5d65a'); else if (a.v > 0) c.set('#e3b341'); else if (a.v > -1.5) c.set('#f0883e'); else c.set('#da3633');
      C.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    this.trailGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.trail.visible = this.diff < 2 && me.state === 'fly';
  }

  /** screen positions of the other pilots, for name tags */
  tags(w: number, h: number) {
    const out: { x: number; y: number; name: string; dz: number; col: string; far: number }[] = [], me = this.g.pilots[0], v = new THREE.Vector3();
    for (const p of this.g.pilots) {
      if (p === me || p.state === 'landed') continue;
      v.copy(v3(p.x, p.y, p.z + 8)).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      out.push({ x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, name: p.name, dz: Math.round(p.z - me.z), col: p.wing[0], far: Math.hypot(p.x - me.x, p.y - me.y) });
    }
    return out;
  }

  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.job?.workers.forEach((w) => w.terminate());
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose(); x.dispose(); });
    });
    this.renderer.dispose();
  }
}
