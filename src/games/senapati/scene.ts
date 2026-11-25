/** Senapati in 3D: a grassy clearing in the forest seen from above at an angle, the buildings, walls
 *  that join up, troops that walk, swing and fall, shots in flight, smoke and fire, and an overlay for
 *  health bars, timers and the stores waiting to be collected. The camera pans and zooms. */
import * as THREE from 'three';
import { B, MAP, type BKind } from './data';
import { Kit, WALL_CAP, WALL_COL, WALL_H, buildingModel, foundation, rubble, scaffold, troopParts, TROOP_SCALE, vcMat, type Model, type Part } from './models';
import type { Battle } from './battle';

export interface VBld { id: number; kind: BKind; lvl: number; x: number; y: number; state: 'ok' | 'build' | 'up' | 'rubble' | 'hidden'; fill?: number }
interface BV { id: number; kind: BKind; size: number; key: string; root: THREE.Group; model?: Model; extra?: THREE.Object3D; x: number; y: number }

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const hash = (a: number, b: number) => { let h = Math.imul(a + 7, 0x9e3779b1) ^ Math.imul(b + 13, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function grassTex() {
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#6aa84f'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) { const x = hash(i, 1) * 1024, y = hash(i, 2) * 1024, r = 20 + hash(i, 3) * 70; const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = hash(i, 4) < 0.5 ? '80,150,60' : '120,170,70'; gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = hash(i, 5) < 0.5 ? 'rgba(40,90,30,.25)' : 'rgba(170,210,110,.22)'; g.fillRect(hash(i, 6) * 1024, hash(i, 7) * 1024, 2, 3); }
  });
}
function glowTex() { return canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }); }

const FX_COL: Record<string, string> = { boom: '#ffb347', smoke: '#8c8680', dust: '#b59a72', spark: '#fff1a8', fire: '#ff6a1a', drum: '#ffd43b' };

export class Scene {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  sun = new THREE.DirectionalLight('#fff3d6', 1.65); el: HTMLElement; overlay: HTMLCanvasElement; o2: CanvasRenderingContext2D;
  target = new THREE.Vector2(MAP / 2, MAP / 2); zoom = 26; w = 1; h = 1; dpr = 1;
  private bv = new Map<number, BV>(); private wallKey = ''; private walls: THREE.InstancedMesh[] = [];
  private troopMeshes = new Map<string, { parts: Part[]; meshes: THREE.InstancedMesh[]; cap: number }>();
  private shotMeshes = new Map<string, THREE.InstancedMesh>(); private sprites: THREE.Sprite[] = []; private flames: THREE.Sprite[] = []; private rings: THREE.Mesh[] = [];
  private glow = glowTex(); private zone: THREE.Mesh | null = null; private zoneT = 0;
  private ghost: THREE.Group | null = null; private ghostKey = ''; private foot: THREE.Mesh; private grid: THREE.LineSegments; private sel: THREE.Mesh;
  private tmpM = new THREE.Matrix4(); private tmpQ = new THREE.Quaternion(); private tmpV = new THREE.Vector3(); private tmpS = new THREE.Vector3();
  private ray = new THREE.Raycaster(); private ground: THREE.Mesh;
  private baseM = new THREE.Matrix4(); private localM = new THREE.Matrix4(); private eul = new THREE.Euler(); private zAxis = new THREE.Vector3(0, 0, 1);

  constructor(el: HTMLElement) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.dpr = Math.min(window.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2, devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.overlay = document.createElement('canvas'); this.overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    el.appendChild(this.overlay); this.o2 = this.overlay.getContext('2d')!;
    this.scene.background = new THREE.Color('#87b8d8');
    this.scene.add(new THREE.HemisphereLight('#dceeff', '#5f7f3d', 1.25));
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    // the ground: the clearing, and the forest round it
    const gt = grassTex(); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(5, 5);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP + 44, MAP + 44), new THREE.MeshLambertMaterial({ map: gt, color: '#d8ecc0' }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.set(MAP / 2, 0, MAP / 2); this.ground.receiveShadow = true; this.scene.add(this.ground);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(MAP, MAP), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (g) => { const gr = g.createRadialGradient(128, 128, 60, 128, 128, 182); gr.addColorStop(0, 'rgba(255,255,220,.14)'); gr.addColorStop(0.75, 'rgba(255,255,220,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(70,90,40,.35)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 253, 253); }), transparent: true, depthWrite: false }));
    edge.rotation.x = -Math.PI / 2; edge.position.set(MAP / 2, 0.01, MAP / 2); this.scene.add(edge);
    this.scene.add(this.forest());
    // the grid shown while moving or placing a building
    const gp: number[] = [];
    for (let i = 2; i <= MAP - 2; i++) { gp.push(i, 0.02, 2, i, 0.02, MAP - 2, 2, 0.02, i, MAP - 2, 0.02, i); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    this.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22 })); this.grid.visible = false; this.scene.add(this.grid);
    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#3fb950', transparent: true, opacity: 0.45, depthWrite: false })); this.foot.rotation.x = -Math.PI / 2; this.foot.visible = false; this.scene.add(this.foot);
    const sg = new THREE.RingGeometry(0.92, 1, 4, 1); sg.rotateZ(Math.PI / 4);
    this.sel = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.9, depthWrite: false })); this.sel.rotation.x = -Math.PI / 2; this.sel.visible = false; this.scene.add(this.sel);
    // the shots
    const shot = (geo: THREE.BufferGeometry, col: string, glow = false) => { const m = new THREE.InstancedMesh(geo, glow ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col }), 96); m.count = 0; m.frustumCulled = false; this.scene.add(m); return m; };
    const arrow = (len: number) => { const g = new THREE.BoxGeometry(0.04, 0.04, len); return g; };
    this.shotMeshes.set('ball', shot(new THREE.SphereGeometry(0.13, 8, 6), '#2b2b2b'));
    this.shotMeshes.set('arrow', shot(arrow(0.55), '#e8dcc0'));
    this.shotMeshes.set('tarrow', shot(arrow(0.4), '#f2ead7'));
    this.shotMeshes.set('bolt', shot(arrow(0.9), '#c9ced6'));
    this.shotMeshes.set('shell', shot(new THREE.SphereGeometry(0.2, 8, 6), '#1d1d1d'));
    this.shotMeshes.set('flame', shot(new THREE.SphereGeometry(0.22, 8, 6), '#ff7a18', true));
    this.shotMeshes.set('pot', shot(new THREE.SphereGeometry(0.16, 8, 6), '#7a3a22'));
    this.resize();
  }

  private forest() {
    const k = new Kit();
    for (let i = 0; i < 260; i++) {
      const a = hash(i, 11) * Math.PI * 2, d = MAP / 2 + 3 + hash(i, 12) * 18, x = MAP / 2 + Math.cos(a) * d * 1.05, z = MAP / 2 + Math.sin(a) * d * 1.05;
      if (x > -1 && x < MAP + 1 && z > -1 && z < MAP + 1) continue;
      const s = 0.8 + hash(i, 13) * 0.9, col = ['#2f7a35', '#3f8f3a', '#357a32', '#4e9a43'][i % 4];
      if (hash(i, 14) < 0.55) { k.cyl(0.12 * s, 0.18 * s, 0.9 * s, '#6b4a2b', [x, 0.45 * s, z], 5); k.ball(0.85 * s, col, [x, 1.4 * s, z], [1, 0.9, 1], 6); }
      else { k.cyl(0.1 * s, 0.14 * s, 0.6 * s, '#5d4026', [x, 0.3 * s, z], 5); k.cone(0.75 * s, 1.9 * s, '#2d6b36', [x, 1.45 * s, z], 7); }
    }
    for (let i = 0; i < 40; i++) { const a = hash(i, 21) * Math.PI * 2, d = MAP / 2 + 2 + hash(i, 22) * 16, x = MAP / 2 + Math.cos(a) * d, z = MAP / 2 + Math.sin(a) * d; if (x > -1 && x < MAP + 1 && z > -1 && z < MAP + 1) continue; k.rock(0.4 + hash(i, 23) * 0.5, '#8a8780', [x, 0.2, z], [1.2, 0.7, 1], [hash(i, 24), hash(i, 25), 0]); }
    const m = new THREE.Mesh(k.build(), vcMat); m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  resize() {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 600;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.overlay.width = Math.round(w * this.dpr); this.overlay.height = Math.round(h * this.dpr);
    this.placeCamera();
  }
  placeCamera() {
    const asp = this.w / this.h, half = this.zoom / 2;
    this.camera.left = -half * asp; this.camera.right = half * asp; this.camera.top = half; this.camera.bottom = -half;
    const t = this.target, dir = new THREE.Vector3(1, 1.2, 1).normalize();
    this.camera.position.set(t.x + dir.x * 80, dir.y * 80, t.y + dir.z * 80);
    this.camera.lookAt(t.x, 0, t.y);
    this.camera.updateProjectionMatrix();
    // the sun follows the view so its shadows stay sharp where you look
    const span = this.zoom * Math.max(1, asp) * 0.85;
    this.sun.position.set(t.x - 22, 34, t.y + 8); this.sun.target.position.set(t.x, 0, t.y);
    const sc = this.sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix();
  }
  pan(dx: number, dy: number) {
    // screen pixels to ground: right is +x −z, up is −x −z
    const k = this.zoom / this.h, rx = dx * k, ry = dy * k * 1.3;
    this.target.x -= (rx - ry) * Math.SQRT1_2; this.target.y -= (-rx - ry) * Math.SQRT1_2;
    this.target.x = Math.max(-2, Math.min(MAP + 2, this.target.x)); this.target.y = Math.max(-2, Math.min(MAP + 2, this.target.y));
    this.placeCamera();
  }
  zoomBy(f: number) { this.zoom = Math.max(9, Math.min(46, this.zoom * f)); this.placeCamera(); }
  fit(portrait: boolean) { this.zoom = portrait ? 38 : 23; this.target.set(MAP / 2, MAP / 2); this.placeCamera(); }
  /** the tile under a point on the screen */
  pick(sx: number, sy: number) {
    const v = new THREE.Vector2((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? { x: p.x, y: p.z } : null;
  }
  screenOf(x: number, y: number, h = 0) { const v = this.tmpV.set(x, h, y).project(this.camera); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h }; }

  // ------------------------------------------------------------------ buildings
  sync(list: VBld[]) {
    const seen = new Set<number>(), walls: VBld[] = [];
    for (const b of list) {
      if (b.kind === 'wall') { walls.push(b); continue; }
      seen.add(b.id);
      const key = `${b.kind}:${b.lvl}:${b.state}`;
      let v = this.bv.get(b.id);
      if (v && v.key !== key) { this.drop(v); v = undefined; }
      if (!v) { v = this.make(b, key); this.bv.set(b.id, v); }
      const s = B[b.kind].size;
      if (v.x !== b.x || v.y !== b.y) { v.root.position.set(b.x + s / 2, 0, b.y + s / 2); v.x = b.x; v.y = b.y; }
      const fill = v.model?.fill;
      if (fill) { fill.visible = (b.fill ?? 0) > 0.05; fill.scale.y = 0.3 + 0.7 * (b.fill ?? 0); }
    }
    for (const [id, v] of this.bv) if (!seen.has(id)) { this.drop(v); this.bv.delete(id); }
    this.syncWalls(walls);
  }
  private make(b: VBld, key: string): BV {
    const s = B[b.kind].size, root = new THREE.Group();
    root.position.set(b.x + s / 2, 0, b.y + s / 2);
    const v: BV = { id: b.id, kind: b.kind, size: s, key, root, x: b.x, y: b.y };
    if (b.state === 'rubble') { root.add(rubble(s, b.id)); }
    else if (b.state === 'hidden') { /* a trap the raiders can't see */ }
    else if (b.state === 'build' && b.lvl < 1) { root.add(foundation(s)); root.add(scaffold(s)); }
    else {
      const m = buildingModel(b.kind, Math.max(1, b.lvl)); v.model = m;
      root.add(m.mesh); if (m.turret) root.add(m.turret); if (m.glow) root.add(m.glow); if (m.fill) root.add(m.fill);
      if (b.state === 'up') { const sc = scaffold(s); root.add(sc); v.extra = sc; }
    }
    this.scene.add(root);
    return v;
  }
  private drop(v: BV) { this.scene.remove(v.root); v.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); }
  private syncWalls(walls: VBld[]) {
    const key = walls.map((w) => `${w.x},${w.y},${w.lvl},${w.state}`).sort().join('|');
    if (key === this.wallKey) return;
    this.wallKey = key;
    for (const m of this.walls) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.walls = [];
    const live = new Map<string, VBld>();
    for (const w of walls) if (w.state !== 'rubble') live.set(`${w.x},${w.y}`, w);
    const posts: [number, number, number, string, string][] = [], links: { x: number; y: number; h: number; across: boolean; col: string }[] = [];
    for (const w of live.values()) {
      const L = Math.max(1, w.lvl) - 1, h = WALL_H[L];
      posts.push([w.x + 0.5, w.y + 0.5, h, WALL_COL[L], WALL_CAP[L]]);
      for (const [dx, dy] of [[1, 0], [0, 1]]) { const n = live.get(`${w.x + dx},${w.y + dy}`); if (n) links.push({ x: w.x + 0.5 + dx / 2, y: w.y + 0.5 + dy / 2, h: Math.min(h, WALL_H[Math.max(1, n.lvl) - 1]) * 0.86, across: dx === 1, col: WALL_COL[L] }); }
    }
    const rub = walls.filter((w) => w.state === 'rubble');
    const make = (geo: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), Math.max(1, n)); m.castShadow = true; m.receiveShadow = true; m.count = n; this.scene.add(m); this.walls.push(m); return m; };
    const post = make(new THREE.BoxGeometry(0.56, 1, 0.56), posts.length), cap = make(new THREE.BoxGeometry(0.66, 0.12, 0.66), posts.length);
    const link = make(new THREE.BoxGeometry(1, 1, 0.42), links.length), stones = make(new THREE.DodecahedronGeometry(0.16, 0), rub.length * 3);
    const c = new THREE.Color();
    posts.forEach(([x, y, h, col, capc], i) => {
      this.tmpM.compose(this.tmpV.set(x, h / 2, y), this.tmpQ.identity(), this.tmpS.set(1, h, 1)); post.setMatrixAt(i, this.tmpM); post.setColorAt(i, c.set(col));
      this.tmpM.compose(this.tmpV.set(x, h + 0.06, y), this.tmpQ.identity(), this.tmpS.set(1, 1, 1)); cap.setMatrixAt(i, this.tmpM); cap.setColorAt(i, c.set(capc));
    });
    links.forEach((l, i) => {
      this.tmpQ.setFromAxisAngle(this.tmpV.set(0, 1, 0), l.across ? 0 : Math.PI / 2);
      this.tmpM.compose(this.tmpV.set(l.x, l.h / 2, l.y), this.tmpQ, this.tmpS.set(1, l.h, 1)); link.setMatrixAt(i, this.tmpM); link.setColorAt(i, c.set(l.col));
    });
    rub.forEach((w, i) => { for (let k = 0; k < 3; k++) { this.tmpQ.setFromEuler(new THREE.Euler(hash(i, k), hash(k, i), 0)); this.tmpM.compose(this.tmpV.set(w.x + 0.25 + hash(w.x, k) * 0.5, 0.06, w.y + 0.25 + hash(w.y, k + 3) * 0.5), this.tmpQ, this.tmpS.set(1, 0.6, 1)); stones.setMatrixAt(i * 3 + k, this.tmpM); stones.setColorAt(i * 3 + k, c.set(WALL_COL[Math.max(1, w.lvl) - 1]).multiplyScalar(0.7)); } });
    for (const m of this.walls) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  /** the outline of a building being placed or moved, green where it fits and red where it doesn't */
  setGhost(g: { kind: BKind; lvl: number; x: number; y: number; ok: boolean } | null) {
    this.grid.visible = !!g; this.foot.visible = !!g;
    if (!g) { if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; this.ghostKey = ''; } return; }
    const s = B[g.kind].size, key = `${g.kind}:${g.lvl}`;
    if (key !== this.ghostKey) {
      if (this.ghost) this.scene.remove(this.ghost);
      this.ghost = new THREE.Group(); this.ghostKey = key;
      if (g.kind === 'wall') { const k = new Kit(); k.box(0.56, WALL_H[g.lvl - 1], 0.56, WALL_COL[g.lvl - 1], [0, WALL_H[g.lvl - 1] / 2, 0]); this.ghost.add(new THREE.Mesh(k.build(), vcMat)); }
      else { const m = buildingModel(g.kind, Math.max(1, g.lvl)); this.ghost.add(m.mesh); if (m.turret) this.ghost.add(m.turret); }
      this.scene.add(this.ghost);
    }
    this.ghost.position.set(g.x + s / 2, 0.12, g.y + s / 2);
    this.foot.scale.set(s, s, 1); this.foot.position.set(g.x + s / 2, 0.03, g.y + s / 2);
    (this.foot.material as THREE.MeshBasicMaterial).color.set(g.ok ? '#3fb950' : '#f85149');
  }
  setSelected(b: { kind: BKind; x: number; y: number } | null) {
    this.sel.visible = !!b;
    if (!b) return;
    const s = B[b.kind].size;
    this.sel.scale.set(s * 0.72, s * 0.72, 1); this.sel.position.set(b.x + s / 2, 0.04, b.y + s / 2);
  }
  /** the red zone where troops can't land, shown for a moment */
  showZone(bt: Battle, flash = true) {
    if (!this.zone) {
      const S = 16, zone = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP && bt.noLand[y * MAP + x] === 1;
      const tex = canvasTex(MAP * S, MAP * S, (g) => {
        g.fillStyle = 'rgba(248,81,73,.26)';
        for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) if (zone(x, y)) g.fillRect(x * S, y * S, S, S);
        // a dashed line round the edge of the zone
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5; g.setLineDash([6, 5]); g.beginPath();
        for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
          if (!zone(x, y)) continue;
          if (!zone(x, y - 1)) { g.moveTo(x * S, y * S); g.lineTo(x * S + S, y * S); }
          if (!zone(x, y + 1)) { g.moveTo(x * S, y * S + S); g.lineTo(x * S + S, y * S + S); }
          if (!zone(x - 1, y)) { g.moveTo(x * S, y * S); g.lineTo(x * S, y * S + S); }
          if (!zone(x + 1, y)) { g.moveTo(x * S + S, y * S); g.lineTo(x * S + S, y * S + S); }
        }
        g.stroke();
      });
      this.zone = new THREE.Mesh(new THREE.PlaneGeometry(MAP, MAP), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      this.zone.rotation.x = -Math.PI / 2; this.zone.position.set(MAP / 2, 0.025, MAP / 2); this.scene.add(this.zone);
    }
    this.zoneT = flash ? 1.6 : 99;
  }
  fadeZone() { if (this.zoneT > 1.2) this.zoneT = 1.2; }
  clearZone() { if (this.zone) { this.scene.remove(this.zone); this.zone.geometry.dispose(); const m = this.zone.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.zone = null; } }

  // ------------------------------------------------------------------ battle
  private troopKit(kind: string) {
    let t = this.troopMeshes.get(kind);
    if (!t) {
      const parts = troopParts(kind), cap = kind === 'hero' ? 2 : kind === 'hathi' || kind === 'carpet' ? 50 : 230;
      const meshes = parts.map((p) => { const m = new THREE.InstancedMesh(p.geo, new THREE.MeshLambertMaterial({ color: p.col, flatShading: true }), cap); m.castShadow = true; m.count = 0; m.frustumCulled = false; this.scene.add(m); return m; });
      t = { parts, meshes, cap }; this.troopMeshes.set(kind, t);
    }
    return t;
  }
  /** move everything in the battle to where it is now */
  battle(bt: Battle | null, dt: number, time: number) {
    const counts = new Map<string, number>();
    for (const t of this.troopMeshes.values()) for (const m of t.meshes) m.count = 0;
    if (bt) {
      for (const u of bt.u) {
        if (u.dead && u.deadT > 1.4) continue;
        const tk = this.troopKit(u.kind), n = counts.get(u.kind) ?? 0;
        if (n >= tk.cap) continue;
        counts.set(u.kind, n + 1);
        const sc = TROOP_SCALE[u.kind] * (u.dead ? Math.max(0, 1 - Math.max(0, u.deadT - 0.6) / 0.8) : 1);
        const fly = u.air ? 2.3 + Math.sin(time * 2 + u.id) * 0.12 : 0;
        const fall = u.dead ? Math.min(1, u.deadT / 0.3) * (Math.PI / 2) : 0;
        const walk = u.st === 'walk' && !u.dead, ph = u.anim * (u.kind === 'hathi' ? 5 : u.kind === 'hero' ? 9 : 11);
        const bob = walk && !u.air ? Math.abs(Math.sin(ph)) * 0.04 : 0;
        const swingK = Math.max(0, 1 - u.swing / 0.35), strike = swingK > 0 ? Math.sin(swingK * Math.PI) : 0;
        const base = this.baseM.compose(this.tmpV.set(u.x, fly + bob, u.y), this.tmpQ.setFromEuler(this.eul.set(0, Math.PI / 2 - u.face, 0)), this.tmpS.set(sc, sc, sc));
        if (fall) base.multiply(this.localM.makeRotationZ(fall));
        tk.parts.forEach((p, i) => {
          let rx = 0, rz = 0, ry = 0;
          if (p.kind === 'legL') rx = walk ? Math.sin(ph) * 0.6 : 0;
          if (p.kind === 'legR') rx = walk ? -Math.sin(ph) * 0.6 : 0;
          if (p.kind === 'armL') rx = walk ? -Math.sin(ph) * 0.5 : -0.3;
          if (p.kind === 'armR' || p.kind === 'weapon') rx = u.kind === 'archer' ? -1.3 : u.kind === 'sapper' ? -2.6 : walk ? Math.sin(ph) * 0.5 : -0.4 - strike * 1.6;
          if (p.kind === 'trunk') rx = Math.sin(time * 2 + u.id) * 0.25 - strike * 0.9;
          if (p.kind === 'tail') rz = Math.sin(time * 3 + u.id) * 0.3;
          if (p.kind === 'carpet') { rz = Math.sin(time * 3 + u.id) * 0.05; rx = Math.cos(time * 2.4 + u.id) * 0.05; }
          const local = this.localM.compose(this.tmpV.set(p.at[0], p.at[1], p.at[2]), this.tmpQ.setFromEuler(this.eul.set(rx, ry, rz)), this.tmpS.set(1, 1, 1));
          tk.meshes[i].setMatrixAt(n, this.tmpM.multiplyMatrices(base, local));
        });
      }
      for (const [k, n] of counts) { const t = this.troopMeshes.get(k)!; for (const m of t.meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; } }
      // shots in flight
      const sc = new Map<string, number>();
      for (const m of this.shotMeshes.values()) m.count = 0;
      for (const s of bt.shots) {
        const m = this.shotMeshes.get(s.k)!, n = sc.get(s.k) ?? 0;
        if (n >= 96) continue;
        sc.set(s.k, n + 1);
        const u = Math.min(1, s.t / s.dur), arc = s.k === 'shell' ? 6 : s.k === 'pot' ? 0 : s.k === 'flame' ? 1.4 : s.k === 'ball' ? 0.7 : 0.5;
        const h1 = s.k === 'pot' ? 0 : 0.45;
        const p = (q: number) => this.tmpV.set(s.x0 + (s.x1 - s.x0) * q, s.k === 'pot' ? s.h0 * (1 - q * q) : s.h0 + (h1 - s.h0) * q + arc * 4 * q * (1 - q), s.y0 + (s.y1 - s.y0) * q).clone();
        const a = p(u), d = p(Math.min(1, u + 0.02)).sub(a);
        if (d.lengthSq() < 1e-9) d.set(0, 0, 1);
        this.tmpQ.setFromUnitVectors(this.zAxis, d.normalize());
        m.setMatrixAt(n, this.tmpM.compose(a, this.tmpQ, this.tmpS.set(1, 1, 1)));
      }
      for (const m of this.shotMeshes.values()) m.instanceMatrix.needsUpdate = true;
      // turrets turn to aim, broken buildings burn
      let fl = 0;
      for (const s of bt.b) {
        const v = this.bv.get(s.id);
        if (!v || s.dead) continue;
        if (v.model?.turret) v.model.turret.rotation.y = Math.PI / 2 - s.aim;
        if (s.cat !== 'wall' && s.cat !== 'trap' && s.hp < s.max * 0.5) {
          const n = s.hp < s.max * 0.25 ? 2 : 1;
          for (let k = 0; k < n; k++) { const f = this.flame(fl++); f.position.set(s.cx + (k ? 0.4 : -0.3), (v.model?.height ?? 1) * 0.6 + Math.sin(time * 9 + k + s.i) * 0.08, s.cy + (k ? -0.3 : 0.2)); const z = 0.7 + Math.sin(time * 13 + s.i * 3 + k) * 0.15; f.scale.set(z, z * 1.3, 1); }
        }
      }
      for (let i = fl; i < this.flames.length; i++) this.flames[i].visible = false;
      this.fx(bt);
    } else {
      for (const m of this.shotMeshes.values()) m.count = 0;
      for (const f of this.flames) f.visible = false;
      this.fx(null);
    }
    if (this.zone) { this.zoneT -= dt; const m = this.zone.material as THREE.MeshBasicMaterial; m.opacity = Math.max(0, Math.min(1, this.zoneT)); this.zone.visible = m.opacity > 0.01; }
    // camps glow, fire towers flicker
    for (const v of this.bv.values()) if (v.model?.glow) { const s = 0.85 + Math.sin(time * 11 + v.id) * 0.15; v.model.glow.scale.set(s, 0.8 + Math.sin(time * 7 + v.id * 2) * 0.25, s); }
    (this.sel.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(time * 5) * 0.3;
  }
  private flame(i: number) {
    while (this.flames.length <= i) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: '#ff6a1a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.scene.add(sp); this.flames.push(sp); }
    const f = this.flames[i]; f.visible = true; return f;
  }
  private fx(bt: Battle | null) {
    const list = bt ? bt.fx : [];
    let si = 0, ri = 0;
    for (const f of list) {
      const k = f.t / f.life;
      if (f.k === 'drum') {
        while (this.rings.length <= ri) { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; this.scene.add(m); this.rings.push(m); }
        const m = this.rings[ri++]; m.visible = true; m.position.set(f.x, 0.06, f.y); const s = f.r * (0.3 + k * 0.7); m.scale.set(s, s, 1); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        continue;
      }
      while (this.sprites.length <= si) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, depthWrite: false })); this.scene.add(sp); this.sprites.push(sp); }
      const sp = this.sprites[si++], mat = sp.material as THREE.SpriteMaterial;
      sp.visible = true; mat.color.set(FX_COL[f.k]);
      mat.blending = f.k === 'smoke' || f.k === 'dust' ? THREE.NormalBlending : THREE.AdditiveBlending;
      const size = f.k === 'smoke' ? f.r * (1.5 + k * 2.5) : f.k === 'boom' ? f.r * (1 + k * 2.2) + 0.5 : f.k === 'spark' ? 0.6 : f.r * (1.2 + k * 1.5) + 0.4;
      sp.scale.set(size, size, 1);
      sp.position.set(f.x, (f.k === 'smoke' ? 1 + k * 2.5 : 0.5 + k * 0.6), f.y);
      mat.opacity = (f.k === 'smoke' ? 0.55 : 0.95) * (1 - k);
    }
    for (let i = si; i < this.sprites.length; i++) this.sprites[i].visible = false;
    for (let i = ri; i < this.rings.length; i++) this.rings[i].visible = false;
  }

  render() { this.renderer.render(this.scene, this.camera); }
  /** height of the top of a building, for bars and labels */
  topOf(id: number) { return this.bv.get(id)?.model?.height ?? 1.2; }
  clearOverlay() { const g = this.o2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.overlay.width, this.overlay.height); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); return g; }
  dispose() {
    for (const v of this.bv.values()) this.drop(v);
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { if (x !== vcMat) { for (const val of Object.values(x)) if (val instanceof THREE.Texture) val.dispose(); x.dispose(); } }); });
    this.glow.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
  }
}
