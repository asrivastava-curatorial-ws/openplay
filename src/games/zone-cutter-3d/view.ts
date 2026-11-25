/** Zone Cutter 3D scene: the field as instanced blocks, an animated sea, the hovering cutter, monsters,
 *  floating bonus icons, particles and per-world scenery — all built in code with three.js. */
import * as THREE from 'three';
import { BONUS_INFO, GH, GW, LAND, TRAIL, type BonusK, type Game } from './engine';
import { MON_INFO, THEMES, type MonK, type Theme } from './levels';

export type CamMode = 'overview' | 'chase' | 'top' | 'orbit';
const CX = GW / 2 - 0.5, CZ = GH / 2 - 0.5, LAND_H = 0.9;

function gradientTex(top: string, bottom: string) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function seaTex(th: Theme) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = th.sea; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = th.seaLine; g.globalAlpha = 0.28; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62);
  g.globalAlpha = 0.1; g.fillStyle = th.seaLine; g.fillRect(20, 20, 24, 24);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(GW, GH); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function shimmerTex(col: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 70; k++) { g.fillStyle = col; g.globalAlpha = 0.05 + Math.random() * 0.12; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 20, 1.5 + Math.random() * 3, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(GW / 10, GH / 10); return t;
}
function iconTex(k: BonusK) {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d')!, col = BONUS_INFO[k].col;
  g.fillStyle = '#0d1117'; g.beginPath(); g.arc(48, 48, 44, 0, 7); g.fill();
  g.lineWidth = 6; g.strokeStyle = col; g.stroke();
  g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (k) {
    case 'life': g.beginPath(); g.moveTo(48, 72); g.bezierCurveTo(14, 50, 22, 18, 48, 34); g.bezierCurveTo(74, 18, 82, 50, 48, 72); g.fill(); break;
    case 'time': g.lineWidth = 6; g.beginPath(); g.arc(48, 50, 24, 0, 7); g.stroke(); g.beginPath(); g.moveTo(48, 50); g.lineTo(48, 34); g.moveTo(48, 50); g.lineTo(60, 56); g.stroke(); g.fillRect(42, 18, 12, 6); break;
    case 'money': g.beginPath(); g.arc(48, 48, 28, 0, 7); g.fill(); g.fillStyle = '#0d1117'; g.font = "800 34px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('₹', 48, 50); break;
    case 'slow': g.font = "800 40px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('½', 48, 50); break;
    case 'speed': g.beginPath(); g.moveTo(54, 14); g.lineTo(28, 54); g.lineTo(46, 54); g.lineTo(40, 82); g.lineTo(68, 40); g.lineTo(50, 40); g.closePath(); g.fill(); break;
    case 'freeze': g.lineWidth = 5; for (let a = 0; a < 6; a++) { const x = Math.cos((a * Math.PI) / 3), y = Math.sin((a * Math.PI) / 3); g.beginPath(); g.moveTo(48, 48); g.lineTo(48 + x * 28, 48 + y * 28); g.moveTo(48 + x * 18, 48 + y * 18); g.lineTo(48 + x * 18 + y * 8, 48 + y * 18 - x * 8); g.moveTo(48 + x * 18, 48 + y * 18); g.lineTo(48 + x * 18 - y * 8, 48 + y * 18 + x * 8); g.stroke(); } break;
    case 'surprise': g.font = "800 50px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 48, 52); break;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });

function monster(k: MonK, th: Theme): THREE.Group {
  const g = new THREE.Group(), info = MON_INFO[k], col = k === 'ball' && th.ball ? th.ball : info.col, r = info.r;
  const glow = { emissive: new THREE.Color(col), emissiveIntensity: 0.35 };
  if (k === 'ball' || k === 'fast' || k === 'big') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), std(col, { roughness: 0.2, metalness: 0.25, ...glow }));
    m.name = 'body'; g.add(m);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    hi.position.set(-r * 0.4, r * 0.45, r * 0.4); m.add(hi);
  } else if (k === 'eater') {
    const mat = std(col, { roughness: 0.35, ...glow });
    const top = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat); top.name = 'jawTop';
    const bot = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat); bot.name = 'jawBot';
    const inside = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 16, 10), new THREE.MeshBasicMaterial({ color: 0x3b0a0a }));
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * 0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(sx * r * 0.38, r * 0.62, r * 0.55); top.add(e); const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0x000000 })); p.position.set(0, 0, r * 0.16); e.add(p); }
    const body = new THREE.Group(); body.name = 'body'; body.add(inside, top, bot); g.add(body);
  } else {
    const body = new THREE.Group(); body.name = 'body';
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.8, 1), std(k === 'mine' ? '#3d444d' : col, { metalness: 0.6, roughness: 0.3, ...(k === 'hunter' ? glow : {}) })));
    const spike = new THREE.ConeGeometry(r * 0.16, r * 0.7, 8), smat = std(k === 'mine' ? '#8b949e' : '#d2a8ff', { metalness: 0.7, roughness: 0.25 });
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]];
    for (const d of dirs) { const v = new THREE.Vector3(...(d as [number, number, number])).normalize(); const s = new THREE.Mesh(spike, smat); s.position.copy(v.clone().multiplyScalar(r * 0.85)); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); body.add(s); }
    const light = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 10, 8), new THREE.MeshBasicMaterial({ color: k === 'mine' ? 0xff3b30 : 0xffffff })); light.name = 'light'; light.position.set(0, r * 0.55, r * 0.55); body.add(light);
    g.add(body);
  }
  const sh = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.name = 'shadow'; g.add(sh);
  g.scale.setScalar(1.12);
  return g;
}

function craft(): THREE.Group {
  const g = new THREE.Group(), body = new THREE.Group(); body.name = 'body';
  body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.62, 0.2, 28), std('#c9d1d9', { metalness: 0.75, roughness: 0.25 })));
  const under = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.3, 0.14, 28), std('#6e7681', { metalness: 0.7, roughness: 0.35 })); under.position.y = -0.16; body.add(under);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: 0x58a6ff })); rim.rotation.x = Math.PI / 2; rim.name = 'rim'; body.add(rim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#79c0ff', transparent: true, opacity: 0.75, roughness: 0.05, metalness: 0.2, emissive: new THREE.Color('#1f6feb'), emissiveIntensity: 0.4 }));
  dome.position.y = 0.1; body.add(dome);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffd166 : 0xff7b72 })); l.position.set(Math.cos(a) * 0.5, -0.02, Math.sin(a) * 0.5); body.add(l); }
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x58a6ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  jet.rotation.x = Math.PI; jet.position.y = -0.55; jet.name = 'jet'; body.add(jet);
  body.scale.setScalar(1.45);
  g.add(body);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.name = 'shadow'; g.add(sh);
  return g;
}

function decor(th: Theme, f: () => number): THREE.Group {
  const g = new THREE.Group(), around = (min: number, max: number) => {
    for (;;) {
      const x = CX + (f() - 0.5) * (GW + max * 2), z = CZ + (f() - 0.5) * (GH + max * 2);
      const dx = Math.max(0, Math.abs(x - CX) - GW / 2), dz = Math.max(0, Math.abs(z - CZ) - GH / 2);
      if (Math.max(dx, dz) > min) return [x, z] as const;
    }
  };
  const add = (m: THREE.Object3D, x: number, z: number, y = -1) => { m.position.set(x, y, z); g.add(m); return m; };
  const N = 70;
  switch (th.decor) {
    case 'ice': for (let k = 0; k < N; k++) { const [x, z] = around(3, 34), h = 2 + f() * 6; const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), std('#cfe8ff', { transparent: true, opacity: 0.85, roughness: 0.05, metalness: 0.1, emissive: new THREE.Color('#2f81f7'), emissiveIntensity: 0.15 })); m.scale.set(0.6 + f(), h, 0.6 + f()); m.rotation.y = f() * 3; add(m, x, z, -1 + h * 0.5); } break;
    case 'dunes': for (let k = 0; k < N; k++) { const [x, z] = around(4, 40); if (f() < 0.6) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(th.ground, { roughness: 0.95 })); m.scale.set(4 + f() * 8, 1 + f() * 3, 3 + f() * 6); add(m, x, z); } else { const c = new THREE.Group(), mat = std('#2f7d32'); c.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 3, 10), mat)); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 8), mat); arm.position.set(0.5, 0.4, 0); c.add(arm); c.children[0].position.y = 0.5; add(c, x, z, 0.5); } } break;
    case 'rocks': for (let k = 0; k < N; k++) { const [x, z] = around(3, 36); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + f() * 2.5, 0), std('#2a2220', { roughness: 0.9 })); m.scale.y = 0.6 + f(); m.rotation.set(f(), f(), f()); add(m, x, z, -0.5); if (f() < 0.35) { const lv = new THREE.Mesh(new THREE.SphereGeometry(0.5 + f() * 0.8, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff7b00' })); add(lv, x + 2, z + 1, -0.8); } } break;
    case 'space': {
      const pts = new Float32Array(1500 * 3);
      for (let k = 0; k < 1500; k++) { const v = new THREE.Vector3(f() - 0.5, f() * 0.8 - 0.1, f() - 0.5).normalize().multiplyScalar(220); pts.set([CX + v.x, v.y, CZ + v.z], k * 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, sizeAttenuation: true })));
      const planet = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 20), std('#7a5cc7', { roughness: 0.8, emissive: new THREE.Color('#2a1a5e'), emissiveIntensity: 0.5 })); add(planet, CX - 70, CZ - 110, 30);
      const ring = new THREE.Mesh(new THREE.RingGeometry(21, 30, 48), new THREE.MeshBasicMaterial({ color: '#d2a8ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide })); ring.rotation.x = 1.2; ring.rotation.y = 0.3; add(ring, CX - 70, CZ - 110, 30);
      for (let k = 0; k < 18; k++) { const [x, z] = around(5, 30); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + f() * 1.6, 0), std('#6e7681', { roughness: 0.9 })); m.rotation.set(f(), f(), f()); add(m, x, z, -2 + f() * 8); }
      break;
    }
    case 'trees': for (let k = 0; k < N; k++) { const [x, z] = around(3, 34), t = new THREE.Group(), h = 2 + f() * 3; const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, h * 0.4, 8), std('#5d4037')); trunk.position.y = h * 0.2; t.add(trunk); for (let j = 0; j < 3; j++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.2 - j * 0.3, h * 0.45, 10), std(j % 2 ? '#2e7d32' : '#1b5e20')); c.position.y = h * (0.45 + j * 0.2); t.add(c); } add(t, x, z); } break;
    case 'palms': for (let k = 0; k < 45; k++) { const [x, z] = around(3, 32), t = new THREE.Group(), h = 3 + f() * 2.5; const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 8), std('#8d6e63')); trunk.position.y = h / 2; trunk.rotation.z = (f() - 0.5) * 0.4; t.add(trunk); for (let j = 0; j < 6; j++) { const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.2, 6), std('#2e9d4a')); leaf.position.set(Math.cos(j) * 0.8, h, Math.sin(j) * 0.8); leaf.rotation.set(Math.sin(j) * 1.2, 0, -Math.cos(j) * 1.2); t.add(leaf); } add(t, x, z); } break;
    case 'towers': for (let k = 0; k < 45; k++) { const [x, z] = around(6, 40), h = 3 + f() * 14; const m = new THREE.Mesh(new THREE.BoxGeometry(1.5 + f() * 2, h, 1.5 + f() * 2), std('#120a22', { roughness: 0.3, metalness: 0.5 })); add(m, x, z, -1 + h / 2); const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: f() < 0.5 ? '#ff2bd6' : '#00e5ff' })); edge.position.copy(m.position); g.add(edge); } break;
    case 'columns': for (let k = 0; k < 50; k++) { const [x, z] = around(3, 30), h = 1 + f() * 5; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, h, 14), std('#d6c7a1', { roughness: 0.8 })); add(c, x, z, -1 + h / 2); if (f() < 0.4) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 1.4), std('#c2b28f')); add(b, x, z, -1 + h + 0.2); } } break;
  }
  return g;
}

interface Burst { pts: THREE.Points; v: Float32Array; t: number }

export class View {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
  private land: THREE.InstancedMesh; private trail: THREE.InstancedMesh; private sea: THREE.Mesh; private shimmer: THREE.Mesh; private base: THREE.Mesh; private ground: THREE.Mesh;
  private craft = craft(); private mons = new Map<number, THREE.Group>(); private bonuses = new Map<number, THREE.Sprite>(); private icons = new Map<BonusK, THREE.Texture>();
  private decor: THREE.Group | null = null; private themeIdx = -1; private th: Theme = THEMES[0]; private bursts: Burst[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private glow: THREE.PointLight;
  private seen = -1; private animUntil = 0; private camPos = new THREE.Vector3(CX, 40, CZ + 40); private camLook = new THREE.Vector3(CX, 0, CZ); private m4 = new THREE.Matrix4(); private col = new THREE.Color();
  mode: CamMode = 'overview'; private orbitA = 0; private lastDir = 0;
  /** true when the field is turned a quarter for a tall screen: screen up is then grid −x */
  rot = false;
  constructor(public el: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.hemi = new THREE.HemisphereLight(0xdde8ff, 0x202830, 1.2); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.2); this.sun.position.set(-25, 45, 30); this.scene.add(this.sun);
    this.glow = new THREE.PointLight(0x58a6ff, 2.2, 6, 1.6); this.scene.add(this.glow);
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.land = new THREE.InstancedMesh(box, std('#ffffff', { roughness: 0.6 }), GW * GH); this.land.frustumCulled = false;
    this.trail = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.8 }), GW * GH); this.trail.frustumCulled = false;
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.3 }));
    this.sea.rotation.x = -Math.PI / 2; this.sea.position.set(CX, 0.01, CZ);
    this.shimmer = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.shimmer.rotation.x = -Math.PI / 2; this.shimmer.position.set(CX, 0.03, CZ);
    this.base = new THREE.Mesh(new THREE.BoxGeometry(GW + 1.2, 1.4, GH + 1.2), std('#444c56', { roughness: 0.7 })); this.base.position.set(CX, -0.71, CZ);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), std('#30363d', { roughness: 1 })); this.ground.rotation.x = -Math.PI / 2; this.ground.position.set(CX, -1.01, CZ);
    this.scene.add(this.land, this.trail, this.sea, this.shimmer, this.base, this.ground, this.craft);
    for (const k of Object.keys(BONUS_INFO) as BonusK[]) this.icons.set(k, iconTex(k));
  }
  setTheme(i: number) {
    if (i === this.themeIdx) return;
    this.themeIdx = i; const th = (this.th = THEMES[i % THEMES.length]);
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.scene.background = gradientTex(th.sky[0], th.sky[1]);
    this.scene.fog = new THREE.Fog(th.fog, 70, th.decor === 'space' ? 400 : 190);
    const sm = this.sea.material as THREE.MeshStandardMaterial;
    sm.map?.dispose(); sm.map = seaTex(th); sm.emissive = new THREE.Color(th.sea); sm.emissiveIntensity = th.glow; sm.needsUpdate = true;
    const sh = this.shimmer.material as THREE.MeshBasicMaterial; sh.map?.dispose(); sh.map = shimmerTex(th.seaLine); sh.needsUpdate = true;
    (this.base.material as THREE.MeshStandardMaterial).color.set(th.frame);
    (this.ground.material as THREE.MeshStandardMaterial).color.set(th.ground);
    this.ground.visible = th.decor !== 'space';
    const tm = this.trail.material as THREE.MeshStandardMaterial; tm.color.set(th.trail); tm.emissive.set(th.trail);
    this.hemi.intensity = th.light; this.sun.intensity = th.light * 0.9;
    ((this.craft.getObjectByName('rim') as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(th.trail);
    if (this.decor) { this.scene.remove(this.decor); this.decor.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material)?.dispose?.(); }); }
    let s = 1234 + i * 99; const f = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.decor = decor(th, f); this.scene.add(this.decor);
    for (const [id, m] of this.mons) { this.scene.remove(m); this.mons.delete(id); }
    this.seen = -1;
  }
  burst(x: number, y: number, z: number, color: string, n = 40, speed = 6) {
    const pos = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { pos.set([x, y, z], k * 3); const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, s = speed * (0.3 + Math.random()); v.set([Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s], k * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.28, transparent: true, opacity: 1, depthWrite: false }));
    this.scene.add(pts); this.bursts.push({ pts, v, t: 1 });
  }
  /** world position of a grid cell's top */
  top(g: Game, x: number, y: number) { return g.grid[Math.round(y) * GW + Math.round(x)] === LAND ? LAND_H : 0; }
  private rebuild(g: Game) {
    const th = this.th;
    let a = 0, b = 0, anim = false;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = y * GW + x, v = g.grid[i];
      if (v === LAND) {
        const age = g.t - g.born[i];
        let h = LAND_H;
        if (age < 0) h = 0.02; else if (age < 0.4) { const p = age / 0.4; h = LAND_H * (1 + 0.25 * Math.sin(p * Math.PI)) * Math.min(1, p * 1.6); anim = true; }
        if (age < 0) anim = true;
        this.m4.makeScale(1, Math.max(0.02, h), 1).setPosition(x, h / 2, y);
        this.land.setMatrixAt(a, this.m4);
        this.col.set((x + y) % 2 ? th.land : th.land2);
        if (x < 2 || y < 2 || x >= GW - 2 || y >= GH - 2) this.col.multiplyScalar(0.86);
        this.land.setColorAt(a, this.col);
        a++;
      } else if (v === TRAIL) { this.m4.makeScale(0.78, 0.14, 0.78).setPosition(x, 0.08, y); this.trail.setMatrixAt(b++, this.m4); }
    }
    this.land.count = a; this.trail.count = b;
    this.land.instanceMatrix.needsUpdate = true; this.trail.instanceMatrix.needsUpdate = true;
    if (this.land.instanceColor) this.land.instanceColor.needsUpdate = true;
    return anim;
  }
  sync(g: Game, dt: number, now: number) {
    this.setTheme(g.def.theme);
    if (g.dirty !== this.seen || now < this.animUntil) { const anim = this.rebuild(g); this.seen = g.dirty; if (anim) this.animUntil = now + 0.1; }
    (this.trail.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + 0.5 * Math.sin(now * 9);
    const sm = (this.shimmer.material as THREE.MeshBasicMaterial).map; if (sm) { sm.offset.x = now * 0.02; sm.offset.y = now * 0.013; }
    // the cutter
    const stepT = 1 / (12 * (g.fx.speed > 0 ? 1.4 : 1)), k = Math.min(1, g.acc / stepT);
    const moving = g.dir[0] || g.dir[1];
    const x = moving ? g.prev[0] + (g.px - g.prev[0]) * k : g.px, z = moving ? g.prev[1] + (g.py - g.prev[1]) * k : g.py;
    const ground = this.top(g, g.px, g.py), hover = ground + 0.75 + Math.sin(now * 4) * 0.06;
    const c = this.craft, body = c.getObjectByName('body')!;
    c.position.x += (x - c.position.x) * Math.min(1, dt * 30); c.position.z += (z - c.position.z) * Math.min(1, dt * 30);
    if (Math.abs(c.position.x - x) > 3 || Math.abs(c.position.z - z) > 3) c.position.set(x, hover, z);
    body.position.y += (hover - body.position.y) * Math.min(1, dt * 8);
    const shadow = c.getObjectByName('shadow')!; shadow.position.y = ground + 0.02;
    if (moving) this.lastDir = Math.atan2(g.dir[0], g.dir[1]);
    body.rotation.y += dt * 2.2;
    body.rotation.x += ((moving ? g.dir[1] * 0.28 : 0) - body.rotation.x) * Math.min(1, dt * 6);
    body.rotation.z += ((moving ? -g.dir[0] * 0.28 : 0) - body.rotation.z) * Math.min(1, dt * 6);
    c.visible = g.state !== 'dying' && g.state !== 'over' && (g.safe <= 0 || Math.floor(now * 10) % 2 === 0);
    const jet = c.getObjectByName('jet') as THREE.Mesh; (jet.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.15 * Math.sin(now * 30) + (g.fx.speed > 0 ? 0.2 : 0);
    this.glow.position.set(c.position.x, body.position.y - 0.3, c.position.z); this.glow.color.set(this.th.trail);
    // monsters
    const alive = new Set<number>();
    for (const m of g.mons) {
      alive.add(m.id);
      let o = this.mons.get(m.id);
      if (!o) { o = monster(m.k, this.th); this.scene.add(o); this.mons.set(m.id, o); o.position.set(m.x, 0, m.y); }
      const base = m.land ? LAND_H : 0, b = o.getObjectByName('body')!;
      o.position.x = m.x; o.position.z = m.y; o.position.y = base;
      const frozen = g.fx.freeze > 0;
      if (m.k === 'ball' || m.k === 'fast' || m.k === 'big') { b.position.y = m.r + (frozen ? 0 : Math.abs(Math.sin(now * (m.k === 'fast' ? 7 : 4.5) + m.id)) * (m.k === 'big' ? 0.3 : 0.7)); if (!frozen) { b.rotation.x += m.vy * dt * 5; b.rotation.z -= m.vx * dt * 5; } }
      else if (m.k === 'eater') { b.position.y = m.r + 0.1; b.rotation.y = Math.atan2(m.vx, m.vy); const open = frozen ? 0.1 : 0.25 + 0.25 * Math.sin(now * 12 + m.id); (b.getObjectByName('jawTop')!).rotation.x = -open; (b.getObjectByName('jawBot')!).rotation.x = open * 0.6; }
      else { b.position.y = m.r + 0.08; if (!frozen) { b.rotation.y += dt * (m.k === 'hunter' ? 1.5 : 3); b.rotation.x += dt * 1.3; } const l = b.getObjectByName('light') as THREE.Mesh; l.visible = Math.floor(now * 3 + m.id) % 2 === 0; }
      const sh = o.getObjectByName('shadow')!; sh.position.y = 0.02; const sc = 1 - Math.min(0.5, (b.position.y - m.r) * 0.5); sh.scale.setScalar(sc);
      o.traverse((q) => { const mm = (q as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm && 'emissiveIntensity' in mm && mm.emissive) mm.emissiveIntensity = frozen ? 0.05 : g.fx.slow > 0 ? 0.15 : 0.35; });
    }
    for (const [id, o] of this.mons) if (!alive.has(id)) { this.scene.remove(o); this.mons.delete(id); }
    // bonuses
    const live = new Set<number>();
    for (const b of g.bonuses) {
      live.add(b.id);
      let s = this.bonuses.get(b.id);
      if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.icons.get(b.k)!, transparent: true, depthWrite: false })); s.scale.set(1.5, 1.5, 1); this.scene.add(s); this.bonuses.set(b.id, s); }
      s.position.set(b.x, 1.1 + Math.sin(now * 3 + b.id) * 0.25, b.y);
      s.visible = b.t > 3 || Math.floor(now * 8) % 2 === 0;
      const p = 1.4 + Math.sin(now * 5 + b.id) * 0.12; s.scale.set(p, p, 1);
    }
    for (const [id, s] of this.bonuses) if (!live.has(id)) { this.scene.remove(s); s.material.dispose(); this.bonuses.delete(id); }
    // particles
    for (const bu of this.bursts) {
      bu.t -= dt;
      const a = bu.pts.geometry.getAttribute('position') as THREE.BufferAttribute, arr = a.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) { bu.v[i + 1] -= 12 * dt; arr[i] += bu.v[i] * dt; arr[i + 1] = Math.max(0.05, arr[i + 1] + bu.v[i + 1] * dt); arr[i + 2] += bu.v[i + 2] * dt; }
      a.needsUpdate = true; (bu.pts.material as THREE.PointsMaterial).opacity = Math.max(0, bu.t);
    }
    for (const bu of this.bursts.filter((q) => q.t <= 0)) { this.scene.remove(bu.pts); bu.pts.geometry.dispose(); (bu.pts.material as THREE.Material).dispose(); }
    this.bursts = this.bursts.filter((q) => q.t > 0);
    this.updateCamera(dt, c.position);
  }
  private updateCamera(dt: number, p: THREE.Vector3) {
    const rot = this.rot, tall = this.camera.aspect < 0.9;
    // offsets are worked out for a wide screen, then turned a quarter on tall ones
    const turn = (ox: number, oz: number): [number, number] => (rot ? [oz, -ox] : [ox, oz]);
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    if (this.mode === 'chase') {
      const tx = Math.max(10, Math.min(GW - 11, p.x)), tz = Math.max(6, Math.min(GH - 7, p.z));
      const [lx, lz] = turn(0, -1), [ox, oz] = turn(0, 15);
      look.set(tx + lx, 0, tz + lz); pos.set(tx + ox, 19, tz + oz);
      this.camera.fov = tall && !rot ? 60 : 50;
    } else if (this.mode === 'top') {
      look.set(CX, 0, CZ); pos.set(CX + (rot ? 0.01 : 0), rot ? GW * 1.12 : tall ? GW * 1.75 : GH * 1.45, CZ + (rot ? 0 : 0.01));
      this.camera.fov = 45;
    } else if (this.mode === 'orbit') {
      this.orbitA += dt * 0.12;
      look.set(CX, 0, CZ); pos.set(CX + Math.sin(this.orbitA) * 52, 30, CZ + Math.cos(this.orbitA) * 52);
      this.camera.fov = 46;
    } else {
      const [lx, lz] = turn(0, 1.5), [ox, oz] = turn(0, rot ? GW * 0.8 : GH * 0.8);
      look.set(CX + lx, 0, CZ + lz); pos.set(CX + ox, rot ? GW * 1.02 : GH * 0.98, CZ + oz);
      this.camera.fov = rot ? 50 : 42;
    }
    const kk = 1 - Math.exp(-dt * 5);
    this.camPos.lerp(pos, kk); this.camLook.lerp(look, kk);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook); this.camera.updateProjectionMatrix();
  }
  snapCamera() { this.updateCamera(10, this.craft.position); }
  resize() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 300;
    this.renderer.setSize(w, h, false); const d = this.renderer.domElement; d.style.width = w + 'px'; d.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.rot = w / h < 0.9;
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.(); });
    for (const t of this.icons.values()) t.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
