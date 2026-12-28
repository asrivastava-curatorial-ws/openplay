/** Snake Arena 3D drawing with three.js: themed gardens, a fence with a gate that swings open, trees,
 *  stumps, rocks, cacti, hedges and ponds, dark woods with watching eyes, a smooth tapering snake,
 *  fruit, mushrooms, stones, prizes, bees, dragonflies, the key and the friendly bird. */
import * as THREE from 'three';
import { SNAKES, SPACING, STEP, gate, type Bug, type Food, type Game, type Ob, type Prize, type Theme } from './engine';
import { sharp } from '../../kits/arcade';

const THEMES: Record<Theme, { sky: string; fog: string; ground: [string, string, string]; leaf: string[]; wood: string; sun: number; hemi: number }> = {
  meadow: { sky: '#9fd3f5', fog: '#cfe8f7', ground: ['#5c9e3c', '#6fb64a', '#4c8a30'], leaf: ['#3f8f2f', '#57a83c'], wood: '#8d6e63', sun: 2.4, hemi: 1.1 },
  forest: { sky: '#86b2c6', fog: '#a9c6cf', ground: ['#3f7530', '#4b8838', '#335f26'], leaf: ['#2e6b2a', '#3d7f31', '#255a23'], wood: '#6d4c41', sun: 1.9, hemi: 0.9 },
  desert: { sky: '#f4dba8', fog: '#f6e5c2', ground: ['#e0c27a', '#ead08e', '#cfae62'], leaf: ['#6b8e23'], wood: '#a1887f', sun: 2.8, hemi: 1.2 },
  autumn: { sky: '#f2c48d', fog: '#f3d6b0', ground: ['#8b8c3a', '#9c9a45', '#7a7a31'], leaf: ['#e07b24', '#c9401c', '#e8b93a'], wood: '#795548', sun: 2.2, hemi: 1.0 },
  night: { sky: '#0b1530', fog: '#0f1c38', ground: ['#1f3d2b', '#264a33', '#183223'], leaf: ['#1d4a2e', '#24573a'], wood: '#4e342e', sun: 0.7, hemi: 0.45 },
};
const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const shadow = <T extends THREE.Object3D>(m: T) => { m.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return m; };

function groundTexture(theme: Theme, w: number, h: number) {
  const c = document.createElement('canvas'), S = 1024; c.width = c.height = S;
  const g = c.getContext('2d')!, [a, b, d] = THEMES[theme].ground;
  g.fillStyle = a; g.fillRect(0, 0, S, S);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 60; k++) { const x = r() * S, y = r() * S, rr = 40 + r() * 120, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, k % 2 ? b : d); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.5; g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.globalAlpha = 1;
  for (let k = 0; k < 9000; k++) { g.fillStyle = r() < 0.5 ? b : d; const x = r() * S, y = r() * S; if (theme === 'desert') g.fillRect(x, y, 2, 2); else g.fillRect(x, y, 1.5, 4 + r() * 4); }
  const sx = S / (w + 8), sy = S / (h + 8);
  if (theme === 'meadow' || theme === 'night') for (let k = 0; k < 260; k++) { g.fillStyle = theme === 'night' ? 'rgba(180,200,255,.5)' : ['#fff59d', '#f8bbd0', '#ffffff', '#ce93d8'][k % 4]; g.beginPath(); g.arc(r() * S, r() * S, 2.4, 0, 7); g.fill(); }
  if (theme === 'autumn' || theme === 'forest') for (let k = 0; k < 500; k++) { g.fillStyle = theme === 'autumn' ? ['#e07b24', '#c9401c', '#e8b93a', '#8d5524'][k % 4] : '#6d5a3a'; g.save(); g.translate(r() * S, r() * S); g.rotate(r() * 7); g.fillRect(-3, -1.5, 6, 3); g.restore(); }
  if (theme === 'desert') for (let k = 0; k < 400; k++) { g.fillStyle = 'rgba(120,90,50,.35)'; g.beginPath(); g.ellipse(r() * S, r() * S, 3, 2, 0, 0, 7); g.fill(); }
  // a darker band outside the fence
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, S, 4 * sy); g.fillRect(0, S - 4 * sy, S, 4 * sy); g.fillRect(0, 0, 4 * sx, S); g.fillRect(S - 4 * sx, 0, 4 * sx, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.fillStyle = '#2f6b2a'; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 500; k++) { g.fillStyle = ['#3d8a35', '#24561f', '#4d9a40'][k % 3]; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 4, 2.4, Math.random() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

function obstacle(o: Ob, theme: Theme, rnd: () => number): THREE.Object3D {
  const th = THEMES[theme], grp = new THREE.Group();
  if (o.k === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.3, 8), mat(th.wood)); trunk.position.y = 0.65; grp.add(trunk);
    for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(o.r * (0.85 - k * 0.15), 1), mat(th.leaf[(k + Math.floor(rnd() * 3)) % th.leaf.length], { flatShading: true })); f.position.set((rnd() - 0.5) * 0.4, 1.5 + k * 0.45, (rnd() - 0.5) * 0.4); grp.add(f); }
  } else if (o.k === 'stump') {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 1.15, 0.5, 12), mat(th.wood)); s.position.y = 0.25; grp.add(s);
    const top = new THREE.Mesh(new THREE.CircleGeometry(o.r * 0.92, 16), mat('#d7b98e')); top.rotation.x = -Math.PI / 2; top.position.y = 0.51; grp.add(top);
    const ring = new THREE.Mesh(new THREE.RingGeometry(o.r * 0.45, o.r * 0.5, 16), mat('#a1825c')); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.515; grp.add(ring);
  } else if (o.k === 'rock') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), mat(theme === 'desert' ? '#b08b5b' : '#8d8d8d', { flatShading: true })); m.scale.set(1, 0.7, 1); m.rotation.set(rnd(), rnd() * 6, rnd()); m.position.y = o.r * 0.45; grp.add(m);
  } else if (o.k === 'cactus') {
    const g2 = mat('#5f8f3a', { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(o.r * 0.6, 1.1, 4, 10), g2); body.position.y = 0.85; grp.add(body);
    for (const sd of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(o.r * 0.38, 0.45, 4, 8), g2); arm.position.set(sd * o.r * 0.95, 1.0 + sd * 0.15, 0); grp.add(arm); }
  } else if (o.k === 'hedge') {
    const tex = leafTexture(); tex.repeat.set(o.w! / 1.5, 1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(o.w!, 1.0, o.h!), mat('#ffffff', { map: tex })); m.position.y = 0.5; grp.add(m);
  } else if (o.k === 'pond') {
    const w = new THREE.Mesh(new THREE.CircleGeometry(o.r, 32), mat('#3a8fd6', { roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.85 })); w.rotation.x = -Math.PI / 2; w.position.y = 0.03; grp.add(w);
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat('#9e9e9e', { flatShading: true })); st.position.set(Math.cos(a) * o.r, 0.1, Math.sin(a) * o.r); grp.add(st); }
    for (let k = 0; k < 3; k++) { const lp = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), mat('#4caf50')); lp.rotation.x = -Math.PI / 2; lp.position.set((rnd() - 0.5) * o.r, 0.05, (rnd() - 0.5) * o.r); grp.add(lp); }
  }
  grp.position.set(o.x, 0, o.y);
  return shadow(grp);
}
function foodMesh(k: Food['k']): THREE.Object3D {
  const g = new THREE.Group();
  if (k === 'mushroom') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 10), mat('#f5f5f0')); stem.position.y = 0.15; g.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e53935', { roughness: 0.45 })); cap.position.y = 0.28; g.add(cap);
    for (let i = 0; i < 6; i++) { const a = i * 1.05, sp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), mat('#ffffff')); sp.position.set(Math.cos(a) * 0.17, 0.42 + (i % 2) * 0.02, Math.sin(a) * 0.17); g.add(sp); }
  } else {
    const col = k === 'apple' ? '#e53935' : k === 'pear' ? '#c0ca33' : '#7b1fa2';
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), mat(col, { roughness: 0.35 })); body.position.y = 0.28; if (k === 'plum') body.scale.set(0.9, 1.05, 0.9); g.add(body);
    if (k === 'pear') { const top = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), mat(col, { roughness: 0.35 })); top.position.y = 0.5; g.add(top); }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.14, 5), mat('#5d4037')); stem.position.y = k === 'pear' ? 0.7 : 0.58; g.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat('#43a047')); leaf.scale.set(1.6, 0.3, 0.8); leaf.position.set(0.08, stem.position.y, 0); g.add(leaf);
  }
  return shadow(g);
}
function prizeMesh(k: Prize['k']): THREE.Object3D {
  const g = new THREE.Group();
  if (k === 'clock') {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 24), mat('#fafafa')); face.rotation.x = Math.PI / 2; g.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.05, 8, 24), mat('#1e88e5', { metalness: 0.5, roughness: 0.3 })); g.add(rim);
    for (const [l, a] of [[0.2, 0], [0.14, 2]] as const) { const hand = new THREE.Mesh(new THREE.BoxGeometry(0.03, l, 0.02), mat('#212121')); hand.position.set(Math.sin(a) * l / 2, Math.cos(a) * l / 2, 0.05); hand.rotation.z = -a; g.add(hand); }
  } else {
    const sh = new THREE.Shape();
    if (k === 'star') { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.14 : 0.34; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } }
    else { sh.moveTo(0, -0.3); sh.bezierCurveTo(-0.45, 0, -0.3, 0.32, 0, 0.14); sh.bezierCurveTo(0.3, 0.32, 0.45, 0, 0, -0.3); }
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), mat(k === 'star' ? '#ffca28' : '#e91e63', { emissive: k === 'star' ? '#6d4c00' : '#5c0a24', metalness: 0.3, roughness: 0.3 }));
    m.position.z = -0.05; g.add(m);
  }
  return shadow(g);
}
function bugMesh(b: Bug): { obj: THREE.Group; wings: THREE.Mesh[] } {
  const g = new THREE.Group(), wings: THREE.Mesh[] = [];
  const wingMat = new THREE.MeshStandardMaterial({ color: '#e3f2fd', transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.2 });
  if (b.k === 'bee') {
    [0, 1, 2].forEach((i) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.13 - i * 0.015, 10, 8), mat(i % 2 ? '#212121' : '#fbc02d')); s.position.x = 0.1 - i * 0.11; g.add(s); });
    for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), wingMat); w.position.set(0, 0.1, sd * 0.1); w.rotation.x = -Math.PI / 2; g.add(w); wings.push(w); }
  } else {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.7, 6), mat('#26a69a', { metalness: 0.4, roughness: 0.3 })); body.rotation.z = Math.PI / 2; body.position.x = -0.15; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#00695c')); head.position.x = 0.22; g.add(head);
    for (const off of [0.08, -0.05]) for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.42), wingMat); w.position.set(off, 0.03, sd * 0.22); w.rotation.x = -Math.PI / 2; g.add(w); wings.push(w); }
  }
  return { obj: g, wings };
}
function keyMesh() {
  const g = new THREE.Group(), gold = mat('#ffd54f', { metalness: 0.8, roughness: 0.25, emissive: '#5d4300' });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 18), gold); bow.position.x = -0.28; g.add(bow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), gold); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.07; g.add(shaft);
  for (const x of [0.2, 0.3]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), gold); t.position.set(x, -0.07, 0); g.add(t); }
  return shadow(g);
}
function birdMesh() {
  const g = new THREE.Group(), blue = mat('#1e88e5', { roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), blue); body.scale.set(1.4, 1, 1); g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), blue); head.position.set(0.38, 0.12, 0); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), mat('#ffb300')); beak.rotation.z = -Math.PI / 2; beak.position.set(0.58, 0.1, 0); g.add(beak);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat('#fff3e0')); belly.position.set(0.1, -0.1, 0); belly.scale.set(1.3, 0.8, 0.9); g.add(belly);
  const wings = [-1, 1].map((sd) => { const w = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.6), blue); w.position.set(0, 0.1, sd * 0.35); g.add(w); return w; });
  const key = keyMesh(); key.scale.setScalar(0.8); key.position.set(0, -0.35, 0); g.add(key);
  return { obj: shadow(g), wings, key };
}

export type CamMode = 0 | 1 | 2;
export const CAM_NAMES = ['Behind the snake', 'Garden view', 'From above'];
export class SnakeView {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  private level = new THREE.Group(); private dyn = new THREE.Group();
  private body: THREE.InstancedMesh; private head = new THREE.Group(); private tongue!: THREE.Mesh; private hood!: THREE.Mesh;
  private foods = new Map<object, THREE.Object3D>(); private stones = new Map<object, THREE.Object3D>(); private prizes = new Map<object, THREE.Object3D>(); private bugs = new Map<object, { obj: THREE.Group; wings: THREE.Mesh[] }>();
  private key = keyMesh(); private beam: THREE.Mesh; private bird = birdMesh(); private doors: THREE.Object3D[] = []; private lock!: THREE.Object3D; private eyes: THREE.Group[] = [];
  private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight; private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private built = ''; private kind = '';
  private fireflies: THREE.Points | null = null;
  mode: CamMode = 0;
  constructor(public el: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(this.renderer.domElement); this.renderer.domElement.style.display = 'block';
    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x3a5a2a, 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff4e0, 2.4); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target, this.level, this.dyn);
    this.body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), mat('#ffffff', { roughness: 0.4 }), 700);
    this.body.castShadow = true; this.body.receiveShadow = true; this.body.frustumCulled = false;
    this.dyn.add(this.body, this.head, this.key, this.bird.obj);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    this.dyn.add(this.beam);
  }
  private buildHead(kind: string) {
    this.head.clear();
    const [c0, , c2] = SNAKES[kind as keyof typeof SNAKES].colors;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), mat(c0, { roughness: 0.35 })); skull.scale.set(0.5, 0.34, 0.4); this.head.add(skull);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat(c0, { roughness: 0.35 })); snout.scale.set(0.3, 0.22, 0.28); snout.position.set(0.32, -0.04, 0); this.head.add(snout);
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat('#fffde7')); e.position.set(0.18, 0.2, sd * 0.2); this.head.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#111111')); p.position.set(0.25, 0.23, sd * 0.22); this.head.add(p);
    }
    this.tongue = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.05), mat('#e53935')); this.tongue.position.set(0.6, -0.08, 0); this.head.add(this.tongue);
    this.hood = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat(c2, { roughness: 0.5 })); this.hood.scale.set(0.18, 0.42, 0.62); this.hood.position.set(-0.32, 0.12, 0);
    this.hood.visible = kind === 'cobra'; this.head.add(this.hood);
    shadow(this.head);
  }
  private build(g: Game) {
    const lv = g.lv, th = THEMES[lv.theme];
    this.level.clear(); this.eyes = []; this.doors = [];
    let s = g.level * 31 + 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.scene.background = new THREE.Color(th.sky);
    this.scene.fog = new THREE.Fog(th.fog, 30, 90);
    this.hemi.intensity = th.hemi; this.sun.intensity = th.sun;
    this.sun.color.set(lv.theme === 'night' ? '#9fb7ff' : '#fff4e0');
    const R = Math.max(lv.w, lv.h);
    this.sun.position.set(lv.w * 0.2, 30, lv.h * 0.1); this.sun.target.position.set(lv.w / 2, 0, lv.h / 2);
    Object.assign(this.sun.shadow.camera, { left: -R * 0.8, right: R * 0.8, top: R * 0.8, bottom: -R * 0.8, near: 1, far: 80 }); this.sun.shadow.camera.updateProjectionMatrix();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(lv.w + 8, lv.h + 8), mat('#ffffff', { map: groundTexture(lv.theme, lv.w, lv.h), roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(lv.w / 2, 0, lv.h / 2); ground.receiveShadow = true; this.level.add(ground);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(th.ground[2], { roughness: 1 })); far.rotation.x = -Math.PI / 2; far.position.set(lv.w / 2, -0.02, lv.h / 2); this.level.add(far);
    // fence with a gap for the gate
    const gt = gate(lv), wood = mat(th.wood), posts: [number, number][] = [];
    const side = (x0: number, y0: number, x1: number, y1: number) => {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 1.6));
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; if (Math.hypot(x - gt.x, y - gt.y) > 1.5) posts.push([x, y]); }
      const parts: [number, number, number, number][] = [];
      const onSide = Math.abs((x1 - x0) * (gt.y - y0) - (y1 - y0) * (gt.x - x0)) < 1e-6;
      if (onSide) { const t = ((gt.x - x0) * (x1 - x0) + (gt.y - y0) * (y1 - y0)) / (L * L), c = 1.5 / L; parts.push([0, t - c, 0, 0], [t + c, 1, 0, 0]); } else parts.push([0, 1, 0, 0]);
      for (const [a, b] of parts) for (const hgt of [0.35, 0.7]) {
        const len = (b - a) * L, rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), wood);
        rail.position.set(x0 + (x1 - x0) * ((a + b) / 2), hgt, y0 + (y1 - y0) * ((a + b) / 2)); rail.rotation.y = -Math.atan2(y1 - y0, x1 - x0); this.level.add(shadow(rail));
      }
    };
    side(0, 0, lv.w, 0); side(lv.w, 0, lv.w, lv.h); side(lv.w, lv.h, 0, lv.h); side(0, lv.h, 0, 0);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), wood, posts.length);
    posts.forEach(([x, y], i) => pm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.47, y))); pm.castShadow = true; this.level.add(pm);
    // the gate: stone pillars, an arch and two doors that swing open
    const gateGrp = new THREE.Group(), stone = mat('#9e9a91', { roughness: 0.9 });
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.5), stone); p.position.set(0, 0.9, sd * 1.45); gateGrp.add(p); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.35, 4), stone); cap.position.set(0, 1.97, sd * 1.45); cap.rotation.y = Math.PI / 4; gateGrp.add(cap); }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 20, Math.PI), stone); arch.position.y = 1.75; arch.rotation.y = Math.PI / 2; gateGrp.add(arch);
    for (const sd of [-1, 1]) {
      const hinge = new THREE.Group(); hinge.position.set(0, 0, sd * 1.2);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 1.2), mat('#6d4c41')); door.position.set(0, 0.7, -sd * 0.6); hinge.add(door);
      for (const yy of [0.35, 1.05]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.22), mat('#37474f', { metalness: 0.6 })); band.position.set(0, yy, -sd * 0.6); hinge.add(band); }
      hinge.userData.sd = sd; gateGrp.add(hinge); this.doors.push(hinge);
    }
    const lock = new THREE.Group(); const lb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.22), mat('#ffd54f', { metalness: 0.8, roughness: 0.3, emissive: '#3e2f00' })); lock.add(lb);
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12, Math.PI), mat('#b0bec5', { metalness: 0.8 })); sh.position.y = 0.1; sh.rotation.y = Math.PI / 2; lock.add(sh);
    lock.position.set(0.12, 0.75, 0); gateGrp.add(lock); this.lock = lock;
    gateGrp.position.set(gt.x, 0, gt.y); gateGrp.rotation.y = -gt.a; this.level.add(shadow(gateGrp));
    for (const o of g.obs) this.level.add(obstacle(o, lv.theme, rnd));
    // dark woods: a shadowy patch ringed with dark bushes, and eyes that watch
    for (const [cx, cy, r] of lv.dark) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: '#05080a', transparent: true, opacity: 0.62, depthWrite: false })); d.rotation.x = -Math.PI / 2; d.position.set(cx, 0.02, cy); this.level.add(d);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + rnd() * 0.3, bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + rnd() * 0.3, 0), mat('#17311c', { flatShading: true })); bush.position.set(cx + Math.cos(a) * r, 0.35, cy + Math.sin(a) * r); bush.scale.y = 0.8; this.level.add(shadow(bush)); }
      const eyes = new THREE.Group();
      for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true })); e.scale.set(1.4, 0.7, 1); e.position.set(sd * 0.22, 0, 0); eyes.add(e); }
      eyes.position.set(cx, 0.6, cy); this.level.add(eyes); this.eyes.push(eyes);
    }
    if (this.fireflies) { this.scene.remove(this.fireflies); this.fireflies = null; }
    if (lv.theme === 'night') {
      const n = 80, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = rnd() * lv.w; pos[i * 3 + 1] = 0.4 + rnd() * 1.6; pos[i * 3 + 2] = rnd() * lv.h; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.fireflies = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#d4ff6b', size: 0.18, transparent: true, opacity: 0.9 })); this.scene.add(this.fireflies);
    }
  }
  /** keep the meshes for a list of things in step with the list */
  private syncSet<T extends object, M extends { obj?: THREE.Object3D } | THREE.Object3D>(map: Map<object, M>, list: T[], make: (t: T) => M, place: (m: M, t: T) => void) {
    const live = new Set<object>(list);
    for (const [k, m] of map) if (!live.has(k)) { this.dyn.remove((m as { obj?: THREE.Object3D }).obj ?? (m as THREE.Object3D)); map.delete(k); }
    for (const t of list) { let m = map.get(t); if (!m) { m = make(t); map.set(t, m); this.dyn.add((m as { obj?: THREE.Object3D }).obj ?? (m as THREE.Object3D)); } place(m, t); }
  }
  render(g: Game, t: number, dt: number) {
    const id = `${g.mode}:${g.level}`;
    if (this.built !== id) { this.built = id; this.build(g); this.camPos.set(0, 0, 0); }
    if (this.kind !== g.kind) { this.kind = g.kind; this.buildHead(g.kind); }
    const sn = SNAKES[g.kind], cols = sn.colors.map((c) => new THREE.Color(c));
    // body: spheres along the path, tapering to the tail, striped
    const fat = g.kind === 'python' ? 1.2 : 1, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    // two spheres per segment so the body reads as one smooth, tapering tube
    const n = Math.min(g.len * 2, 700), blink = g.safe > 0 && Math.sin(t * 30) < 0 && g.state === 'play', sore = new THREE.Color('#ef9a9a');
    for (let k = 0; k < n; k++) {
      const d = (k / 2 + 0.8) * SPACING, j = Math.min(Math.round(d / STEP), g.trail.length / 2 - 1) * 2, i = k >> 1;
      const r = (0.34 - (0.17 * k) / Math.max(1, n)) * fat;
      p.set(g.trail[j], r, g.trail[j + 1]); sc.setScalar(blink ? 0.001 : r);
      this.body.setMatrixAt(k, m4.compose(p, q, sc));
      this.body.setColorAt(k, i % 4 === 1 ? cols[1] : g.slow > 0 && i % 4 === 3 ? sore : i % 4 === 3 ? cols[2].clone().lerp(cols[0], 0.6) : cols[0]);
    }
    this.body.count = n; this.body.instanceMatrix.needsUpdate = true; if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
    const dying = g.state === 'dead';
    this.head.position.set(g.x, 0.36 * fat + (dying ? Math.min(0.6, g.stateT) : 0), g.y);
    this.head.rotation.set(dying ? Math.min(1.2, g.stateT * 2) : 0, -g.a, 0);
    this.head.scale.setScalar(fat * 1.12);
    this.head.visible = !blink;
    this.tongue.visible = Math.sin(t * 5) > 0.55; this.tongue.scale.x = 0.6 + 0.4 * Math.abs(Math.sin(t * 25));
    // food, stones, prizes, insects
    this.syncSet(this.foods, g.foods, (f) => foodMesh(f.k), (m, f) => { m.position.set(f.x, Math.sin(t * 3 + f.x) * 0.05, f.y); m.rotation.y = t * 0.8 + f.y; });
    this.syncSet(this.stones, g.stones, () => { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat(g.lv.theme === 'desert' ? '#7d6a55' : '#6f7376', { flatShading: true })); s.scale.y = 0.6; s.castShadow = true; return s; }, (m, s) => m.position.set(s.x, 0.12, s.y));
    this.syncSet(this.prizes, g.prizes, (pz) => prizeMesh(pz.k), (m, pz) => { m.position.set(pz.x, 0.75 + Math.sin(t * 2.5) * 0.12, pz.y); m.rotation.y = t * 2; m.visible = pz.t > 3 || Math.sin(t * 18) > 0; });
    this.syncSet(this.bugs, g.bugs, (b) => bugMesh(b), (m, b) => {
      m.obj.position.set(b.x, (b.k === 'bee' ? 0.7 : 1.0) + Math.sin(b.phase * 4) * 0.12, b.y); m.obj.rotation.y = -b.a;
      m.wings.forEach((w, i) => (w.rotation.z = Math.sin(t * 60 + i) * 0.6));
      let carry = m.obj.getObjectByName('carry');
      if (b.carry && !carry) { carry = foodMesh(b.carry.k); carry.name = 'carry'; carry.scale.setScalar(0.7); carry.position.y = -0.45; m.obj.add(carry); }
      if (!b.carry && carry) m.obj.remove(carry);
    });
    // key, its beam of light, and the bird bringing it
    this.key.visible = this.beam.visible = !!g.key;
    if (g.key) { this.key.position.set(g.key.x, 0.55 + Math.sin(t * 3) * 0.1, g.key.y); this.key.rotation.y = t * 2.4; this.beam.position.set(g.key.x, 3, g.key.y); (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.08 * Math.sin(t * 4); }
    this.bird.obj.visible = !!g.bird;
    if (g.bird) { const b = g.bird; this.bird.obj.position.set(b.x, 2.6 + Math.sin(b.t * 5) * 0.2, b.y); this.bird.obj.rotation.y = -Math.atan2(b.ty - b.y, b.tx - b.x); this.bird.wings.forEach((w, i) => (w.rotation.x = Math.sin(t * 18) * 0.7 * (i ? 1 : -1))); this.bird.key.visible = !b.out; }
    // gate doors swing open once the key is eaten
    for (const d of this.doors) { const target = g.open ? d.userData.sd * 1.6 : 0; d.rotation.y += (target - d.rotation.y) * Math.min(1, dt * 3); }
    this.lock.visible = !g.open;
    // the eyes in the dark woods watch when the snake comes close
    g.lv.dark.forEach(([cx, cy, r], i) => {
      const e = this.eyes[i]; if (!e) return;
      const near = Math.hypot(g.x - cx, g.y - cy) < r + 2.5, o = near ? Math.min(1, 0.4 + g.dark[i]) : 0;
      e.children.forEach((c) => { const mm = (c as THREE.Mesh).material as THREE.MeshBasicMaterial; mm.opacity = Math.sin(t * 0.7 + i) > 0.95 ? 0 : o; mm.color.set(g.dark[i] > 0.6 ? '#ff5252' : '#ffeb3b'); });
      e.lookAt(g.x, 0.6, g.y);
    });
    if (this.fireflies) { const a = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setY(i, 0.4 + ((Math.sin(t * 0.8 + i * 1.7) + 1) / 2) * 1.6); a.needsUpdate = true; (this.fireflies.material as THREE.PointsMaterial).opacity = 0.5 + 0.4 * Math.sin(t * 3); }
    // camera
    const el = this.el, w = el.clientWidth || 1, h = el.clientHeight || 1, aspect = w / h;
    this.renderer.setPixelRatio(sharp(w, h)); this.renderer.setSize(w, h, false);
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    const lv = g.lv, cx = lv.w / 2, cz = lv.h / 2, fov = (this.camera.fov * Math.PI) / 180;
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    if (this.mode === 0) { const dx = Math.cos(g.a), dz = Math.sin(g.a); want.set(g.x - dx * 6.5, 5.6, g.y - dz * 6.5); look.set(g.x + dx * 4, 0, g.y + dz * 4); }
    else {
      const fitH = lv.h / 2 / Math.tan(fov / 2), fitW = lv.w / 2 / Math.tan(fov / 2) / aspect, D = Math.max(fitH, fitW) * 1.08;
      if (this.mode === 1) { want.set(cx, D * 0.82, cz + D * 0.6); look.set(cx, 0, cz + 1); }
      else { want.set(cx, D, cz + 0.01); look.set(cx, 0, cz); }
    }
    if (this.camPos.lengthSq() === 0) { this.camPos.copy(want); this.camLook.copy(look); }
    const k = Math.min(1, dt * (this.mode === 0 ? 4 : 6));
    this.camPos.lerp(want, k); this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos); this.camera.up.set(0, 1, 0); this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
  }
  dispose() { this.renderer.dispose(); this.renderer.domElement.remove(); }
}
