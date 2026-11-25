/** Operation Bichhu in 3D: the stage built from its objects (merged into a few meshes per patch), a sky
 *  for the time of day, the people posed from the rules every frame, gas cylinders and crates of guns,
 *  sparks, bullet holes, fireballs, smoke and broken glass, and the camera riding the rail. */
import * as THREE from 'three';
import { Kit } from '../../kits/kit3d';
import type { StageDef } from './world';
import type { Actor, Game, Ray, V3 } from './game';
import { Atlas, addObj, GROUND, GROUND_SCALE, SKIES, skyTexture, propModel, person, lookFor, reach, HIP, type Rig, type M } from './models';

const glowTex = (() => { let t: THREE.Texture | null = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); return t; }; })();
const smokeTex = (() => { let t: THREE.Texture | null = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; for (let i = 0; i < 9; i++) { const x = 20 + Math.random() * 24, y = 20 + Math.random() * 24, r = 10 + Math.random() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); } t = new THREE.CanvasTexture(c); return t; }; })();
const holeTex = (() => { let t: THREE.Texture | null = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(10,8,6,1)'); gr.addColorStop(0.45, 'rgba(25,20,15,.9)'); gr.addColorStop(0.7, 'rgba(60,50,40,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); t = new THREE.CanvasTexture(c); return t; }; })();

interface Part { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; g: number }
/** a pool of little points that fly, fall and fade (sparks, chips of stone, glass) */
class Points {
  geo = new THREE.BufferGeometry(); pts: THREE.Points; parts: Part[] = []; pos: Float32Array; col: Float32Array; base: THREE.Color;
  constructor(scene: THREE.Scene, public max: number, color: string, size: number, additive: boolean) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.base = new THREE.Color(color);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.pts = new THREE.Points(this.geo, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, map: additive ? glowTex() : null, sizeAttenuation: true }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  burst(at: V3, n: number, speed: number, up: number, life: number, grav = 9.8, spread = 1) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.max) this.parts.shift();
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * spread;
      this.parts.push({ p: new THREE.Vector3(...at), v: new THREE.Vector3(Math.cos(a) * speed * (0.4 + Math.random()), up * (0.5 + Math.random()) + e * speed, Math.sin(a) * speed * (0.4 + Math.random())), life: life * (0.6 + Math.random() * 0.6), max: life, g: grav });
    }
  }
  update(dt: number) {
    this.parts = this.parts.filter((q) => (q.life -= dt) > 0);
    for (let i = 0; i < this.max; i++) {
      const q = this.parts[i];
      if (!q) { this.pos[i * 3 + 1] = -999; continue; }
      q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
      if (q.p.y < 0.02) { q.p.y = 0.02; q.v.multiplyScalar(0.4); q.v.y = Math.abs(q.v.y) * 0.3; }
      this.pos[i * 3] = q.p.x; this.pos[i * 3 + 1] = q.p.y; this.pos[i * 3 + 2] = q.p.z;
      const k = Math.min(1, q.life / q.max * 1.6); this.col[i * 3] = this.base.r * k; this.col[i * 3 + 1] = this.base.g * k; this.col[i * 3 + 2] = this.base.b * k;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}
interface Puff { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; grow: number; o: number }

export class Scene {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 600);
  el: HTMLElement; w = 1; h = 1; dpr = 1; atlas = new Atlas();
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; private flash: THREE.PointLight;
  private rigs = new Map<number, Rig>(); private propObjs: (THREE.Object3D | null)[] = [];
  private sparks: Points; private chips: Points; private glassP: Points; private embers: Points;
  private puffs: Puff[] = []; private holes: THREE.Sprite[] = []; private holeAt = 0; private seenFx = new WeakSet<object>();
  private bombs: THREE.Group[] = []; private flyGuns: { m: THREE.Object3D; v: THREE.Vector3; r: THREE.Vector3; t: number }[] = [];
  private muzzles: THREE.Sprite[] = []; private signs: THREE.Group[] = []; private stage: StageDef; private time = 0;
  private sunDir: THREE.Vector3; private tmp = new THREE.Vector3(); private water: THREE.Texture | null = null; private era = 0; private rotors: THREE.Object3D[] = []; private lamp: THREE.PointLight | null = null;

  constructor(el: HTMLElement, stage: StageDef) {
    this.el = el; this.stage = stage;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.dpr = Math.min(window.matchMedia?.('(pointer: coarse)').matches ? 1.5 : 2, devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    const sky = SKIES[stage.sky], night = stage.sky === 'night';
    this.era = stage.sky === 'day' ? 0 : stage.sky === 'dusk' ? 1 : 2;
    this.scene.fog = new THREE.Fog(sky.fog, sky.near, sky.far);
    this.scene.background = new THREE.Color(sky.fog);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 12), new THREE.MeshBasicMaterial({ map: skyTexture(stage.sky), side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.name = 'sky'; dome.renderOrder = -1; this.scene.add(dome);
    this.hemi = new THREE.HemisphereLight(sky.hemi[0], sky.hemi[1], sky.hemi[2]); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(sky.sun, sky.sunI); this.sunDir = new THREE.Vector3(...sky.sunDir).normalize();
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
    this.scene.add(this.sun, this.sun.target);
    if (stage.sky !== 'night') { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: stage.sky === 'dusk' ? '#ffb070' : '#fff6dd', fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })); s.scale.setScalar(stage.sky === 'dusk' ? 90 : 60); s.name = 'sundisc'; this.scene.add(s); }
    this.flash = new THREE.PointLight('#ffb347', 0, 16, 1.6); this.scene.add(this.flash);
    this.build(night);
    if (night) { this.lamp = new THREE.PointLight('#ffe6c0', 14, 26, 1.3); this.scene.add(this.lamp); }
    this.sparks = new Points(this.scene, 160, '#ffe08a', 0.09, true);
    this.chips = new Points(this.scene, 200, '#8a7d6b', 0.06, false);
    this.glassP = new Points(this.scene, 160, '#cfe9f5', 0.07, false);
    this.embers = new Points(this.scene, 200, '#ff8a2a', 0.14, true);
    for (let i = 0; i < 48; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); s.scale.setScalar(0.09); s.visible = false; this.scene.add(s); this.holes.push(s); }
    for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffe9a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; this.scene.add(s); this.muzzles.push(s); }
    this.resize();
  }

  /** the stage: ground patches, the merged meshes of every object, the breakables, a far skyline */
  private build(night: boolean) {
    const st = this.stage, chunks = new Map<string, M>();
    const base = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ map: this.groundTex('dirt', 900, 900) }));
    base.rotation.x = -Math.PI / 2; base.position.y = -0.02; base.receiveShadow = true; this.scene.add(base);
    for (const o of st.objs) {
      if (o.k in GROUND) {
        const [w, h, d] = o.s, sw = Math.abs(Math.sin(o.r)) > 0.5, gw = sw ? d : w, gd = sw ? w : d;
        const map = this.groundTex(o.k, w, d);
        const mat = o.k === 'water' ? new THREE.MeshPhongMaterial({ map, shininess: 90, specular: new THREE.Color(st.sky === 'dusk' ? '#ffb070' : '#9fb6ff'), color: '#d8e8ec' }) : new THREE.MeshLambertMaterial({ map });
        if (o.k === 'water') this.water = map;
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); pl.rotation.set(-Math.PI / 2, 0, o.r); pl.position.set(o.p[0], o.p[1] + h + 0.004 + (o.k === 'road' ? 0.002 : o.k === 'stone' ? 0.003 : 0), o.p[2]); pl.receiveShadow = o.k !== 'water'; this.scene.add(pl);
        if (h > 0.05) { const k = new Kit(); k.box(gw + 0.04, h, gd, '#8f8676', [0, h / 2, 0]); const m = new THREE.Mesh(k.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(o.p[0], 0, o.p[2]); m.receiveShadow = true; this.scene.add(m); }
        continue;
      }
      if (o.k === 'heli') { const r = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: '#1b1b1b' }); for (const a of [0, Math.PI / 2]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 10.5), mat); bl.rotation.y = a; r.add(bl); } r.position.set(o.p[0], o.p[1] + 2.98, o.p[2]); this.scene.add(r); this.rotors.push(r); }
      const key = `${Math.floor(o.p[0] / 40)},${Math.floor(o.p[2] / 40)}`;
      let m = chunks.get(key); if (!m) { m = { s: new Kit(), g: new Kit(), t: new Kit(), atlas: this.atlas, night }; chunks.set(key, m); }
      addObj(m, o);
    }
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const text = night ? new THREE.MeshBasicMaterial({ map: this.atlas.tex, color: '#d8d8d8' }) : new THREE.MeshLambertMaterial({ map: this.atlas.tex });
    for (const m of chunks.values()) {
      if (!m.s.empty) { const mesh = new THREE.Mesh(m.s.build(), solid); mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh); }
      if (!m.g.empty) this.scene.add(new THREE.Mesh(m.g.build(), glow));
      if (!m.t.empty) { const mesh = new THREE.Mesh(m.t.build(), text); mesh.receiveShadow = true; this.scene.add(mesh); }
    }
    // the breakable things
    this.propObjs = st.props.map((p) => {
      if (p.k === 'glass') {
        const g = new THREE.Mesh(new THREE.BoxGeometry(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]), new THREE.MeshPhongMaterial({ color: '#a9d2e3', transparent: true, opacity: 0.32, shininess: 120, specular: '#ffffff', depthWrite: false }));
        g.position.set((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2); this.scene.add(g); return g;
      }
      const o = propModel(p.k, p.item, this.atlas); o.position.set((p.min[0] + p.max[0]) / 2, p.min[1], (p.min[2] + p.max[2]) / 2); this.scene.add(o);
      if (p.k === 'pickup') o.visible = false;
      return o;
    });
    // a far skyline all round, so the street never ends in nothing: blocks with rows of windows, hazy with distance
    const [x0, z0, x1, z1] = st.size, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = Math.max(x1 - x0, z1 - z0) / 2 + 150;
    const k = new Kit(), kg = new Kit(), tone = night ? ['#1b2236', '#20283f', '#161c2e'] : st.sky === 'dusk' ? ['#7b6074', '#6e5670', '#866a78'] : ['#b9c3c9', '#aeb9c1', '#c4ccd0', '#a9b4bb'];
    const win = night ? '#ffd88a' : st.sky === 'dusk' ? '#5a4258' : '#8e9aa3';
    for (let i = 0; i < 70; i++) {
      const a = (i + (i % 3) * 0.3) / 70 * Math.PI * 2, r = rad + Math.sin(i * 7.3) * 30, w = 16 + (i * 37 % 18), h = 14 + (i * 53 % 30) + (i % 7 === 0 ? 25 : 0);
      const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r, rot = -a + Math.PI / 2, col = tone[i % tone.length];
      k.box(w, h, 14, col, [px, h / 2, pz], [0, rot, 0]);
      if (i % 4 === 1) k.box(3, 3, 3, '#3a3f44', [px, h + 1.5, pz], [0, rot, 0]);
      const fx = -Math.cos(a), fz = -Math.sin(a), lit = night ? kg : k;
      for (let y = 3; y < h - 2; y += 3.4) for (let c = -w / 2 + 2; c < w / 2 - 1.5; c += 3) if (!night || Math.sin(i * 13 + y * 3 + c * 7) > 0.15) lit.box(1.4, 1.5, 0.3, win, [px + fx * 7.05 + Math.cos(rot) * c, y, pz + fz * 7.05 - Math.sin(rot) * c], [0, rot, 0]);
    }
    this.scene.add(new THREE.Mesh(k.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })));
    if (night) this.scene.add(new THREE.Mesh(kg.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  }
  private groundTex(k: string, w: number, d: number) { const t = GROUND[k](); const s = GROUND_SCALE[k]; t.repeat.set(Math.max(1, w / s), Math.max(1, d / s)); return t; }

  resize() {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 600;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** a ray from the camera through a point on the screen (css pixels in the view) */
  ray(sx: number, sy: number): Ray {
    const v = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return { o: [this.camera.position.x, this.camera.position.y, this.camera.position.z], d: [v.x, v.y, v.z] };
  }
  /** where a point in the world falls on the screen (css pixels), and whether it is in front */
  project(p: V3) { const v = this.tmp.set(p[0], p[1], p[2]).project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, front: v.z < 1 && v.z > -1 }; }
  /** how many pixels a metre is at this distance */
  pxPerM(p: V3) { const d = this.tmp.set(p[0], p[1], p[2]).distanceTo(this.camera.position); return this.h / (2 * Math.tan((this.camera.fov / 2) * Math.PI / 180) * Math.max(0.5, d)); }

  /** bring the 3D world in line with the game */
  sync(g: Game, dt: number) {
    this.time += dt;
    // the camera, with a shake when hit or near a blast
    const sh = g.shake * 0.07, t = this.time;
    this.camera.position.set(g.cam[0] + Math.sin(t * 61) * sh, g.cam[1] + Math.sin(t * 47) * sh * 0.7, g.cam[2] + Math.cos(t * 53) * sh);
    this.camera.lookAt(g.look[0], g.look[1], g.look[2]);
    // the sun keeps its shadows sharp where the camera looks
    const fx = g.look[0] - g.cam[0], fz = g.look[2] - g.cam[2], fl = Math.hypot(fx, fz) || 1;
    const tx = g.cam[0] + fx / fl * 16, tz = g.cam[2] + fz / fl * 16;
    this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx + this.sunDir.x * 70, this.sunDir.y * 70, tz + this.sunDir.z * 70);
    const disc = this.scene.getObjectByName('sundisc'); if (disc) disc.position.set(g.cam[0] + this.sunDir.x * 400, g.cam[1] + this.sunDir.y * 400, g.cam[2] + this.sunDir.z * 400);
    const sky = this.scene.getObjectByName('sky'); if (sky) sky.position.set(g.cam[0], 0, g.cam[2]);
    if (this.water) { this.water.offset.x = this.time * 0.006; this.water.offset.y = Math.sin(this.time * 0.3) * 0.01; }
    for (const r of this.rotors) r.rotation.y += dt * (g.boss && g.boss.st !== 'dead' ? 9 : 2.5);
    if (this.lamp) this.lamp.position.set(g.cam[0], g.cam[1] + 0.6, g.cam[2]);
    this.people(g, dt);
    this.updateProps(g, dt);
    this.updateFx(g, dt);
    this.renderer.render(this.scene, this.camera);
  }

  // ---------------------------------------------------------------- people
  private people(g: Game, dt: number) {
    const alive = new Set<number>();
    for (const a of g.actors) {
      alive.add(a.id);
      let r = this.rigs.get(a.id);
      if (!r) { r = person(lookFor(a.k, a.v, a.name, this.era)); r.root.rotation.order = 'YXZ'; this.scene.add(r.root); this.rigs.set(a.id, r); }
      this.pose(r, a, g);
    }
    for (const [id, r] of this.rigs) if (!alive.has(id)) { this.scene.remove(r.root); r.mat.dispose(); this.rigs.delete(id); }
    let mi = 0;
    for (const a of g.actors) {
      const r = this.rigs.get(a.id);
      if (!r?.muzzle || a.st !== 'fire' || a.t > 0.09) continue;
      const s = this.muzzles[mi++]; if (!s) break;
      r.muzzle.getWorldPosition(s.position); s.visible = true; s.scale.setScalar(a.k === 'boss' ? 0.9 : 0.6); (s.material as THREE.SpriteMaterial).rotation = Math.random() * 6;
    }
    for (; mi < this.muzzles.length; mi++) this.muzzles[mi].visible = false;
  }

  private pose(r: Rig, a: Actor, g: Game) {
    const R = r, T = this.time;
    R.root.position.set(a.x, a.y, a.z); R.root.rotation.set(0, a.face, 0);
    R.hips.position.set(0, HIP, 0); R.hips.rotation.set(0, 0, 0); R.torso.rotation.set(0, 0, 0); R.head.rotation.set(0, 0, 0);
    for (const l of [...R.leg, ...R.shin]) l.rotation.set(0, 0, 0);
    if (R.gun) R.gun.visible = a.armed;
    let fade = a.fade;
    const longGun = R.look.gun !== 'pistol';
    const gunAim: V3 = longGun ? [0.13, 0.31, 0.3] : [0.11, 0.4, 0.43];
    const support: V3 = longGun ? [0.02, 0.33, 0.56] : [0.05, 0.37, 0.38];
    const aim = (recoil = 0) => { reach(R, 0, [gunAim[0], gunAim[1] + recoil * 0.05, gunAim[2] - recoil * 0.07], [1, -1, -0.6]); if (R.look.gun !== 'none') reach(R, 1, [support[0], support[1] + recoil * 0.05, support[2] - recoil * 0.07], [-1, -1, -0.6]); else reach(R, 1, [-0.24, -0.1, 0.05], [-0.3, 0, -1]); };
    const crouch = (c: number) => {
      if (c <= 0) return;
      R.hips.position.y = HIP - 0.56 * c;
      R.leg[0].rotation.x = R.leg[1].rotation.x = -1.55 * c; R.shin[0].rotation.x = R.shin[1].rotation.x = 2.35 * c;
      R.leg[0].rotation.z = -0.14 * c; R.leg[1].rotation.z = 0.14 * c;
      R.torso.rotation.x = 0.5 * c; R.head.rotation.x = -0.35 * c;
      // sit back on the heels, so the head stays over the spot (and behind the cover)
      R.root.position.x -= Math.sin(a.face) * 0.3 * c; R.root.position.z -= Math.cos(a.face) * 0.3 * c;
    };
    const run = (speed: number, carry: boolean) => {
      const walk = speed < 2, ph = a.anim * (walk ? 6 : 10.5), amp = walk ? 0.45 : 0.8, s = Math.sin(ph);
      R.leg[0].rotation.x = -s * amp; R.leg[1].rotation.x = s * amp;
      R.shin[0].rotation.x = 0.15 + Math.max(0, Math.sin(ph + 1.2)) * (walk ? 0.6 : 1.4); R.shin[1].rotation.x = 0.15 + Math.max(0, -Math.sin(ph + 1.2)) * (walk ? 0.6 : 1.4);
      R.hips.position.y = HIP + Math.abs(Math.cos(ph)) * (walk ? 0.02 : 0.06) - (walk ? 0 : 0.04);
      R.torso.rotation.x = walk ? 0.04 : 0.18; R.torso.rotation.y = s * (walk ? 0.06 : 0.12);
      if (carry) { reach(R, 0, [0.16, 0.34, 0.24], [1, -1, -0.4]); if (R.look.gun !== 'pistol' && R.look.gun !== 'none') reach(R, 1, [0.0, 0.3, 0.42], [-1, -1, -0.4]); else { R.arm[1].quaternion.setFromEuler(new THREE.Euler(s * amp * 1.1, 0, -0.1)); R.fore[1].quaternion.setFromEuler(new THREE.Euler(-0.9, 0, 0)); } }
      else { R.arm[0].quaternion.setFromEuler(new THREE.Euler(s * amp * 1.1, 0, 0.1)); R.arm[1].quaternion.setFromEuler(new THREE.Euler(-s * amp * 1.1, 0, -0.1)); R.fore[0].quaternion.setFromEuler(new THREE.Euler(-0.9, 0, 0)); R.fore[1].quaternion.setFromEuler(new THREE.Euler(-0.9, 0, 0)); }
    };
    const handsUp = (shake = 0) => { const j = Math.sin(T * 18) * shake; reach(R, 0, [0.22 + j, 0.78, 0.05], [1, 0, -1]); reach(R, 1, [-0.22 - j, 0.78, 0.05], [-1, 0, -1]); };
    if (a.st === 'dead') {
      const k = Math.min(1, a.deadT * (a.boomed ? 3.2 : 2.6)), fall = (a.boomed ? 1.6 : 1.5) * (k < 1 ? k * k : 1) - (k >= 1 ? Math.max(0, Math.sin(Math.min(1, (a.deadT - 1 / 2.6) * 6) * Math.PI) * 0.08) : 0);
      R.root.rotation.x = -fall; R.root.rotation.z = a.fall * 0.15 * k;
      if (a.boomed) { const back = Math.min(1.6, a.deadT * 4); R.root.position.x -= Math.sin(a.face) * back; R.root.position.z -= Math.cos(a.face) * back; }
      R.arm[0].quaternion.setFromEuler(new THREE.Euler(-2.4 * k, 0, 0.4)); R.arm[1].quaternion.setFromEuler(new THREE.Euler(-2.2 * k, 0, -0.5));
      R.fore[0].quaternion.identity(); R.fore[1].quaternion.identity();
      R.leg[0].rotation.x = -0.3 * k; R.leg[1].rotation.x = 0.1 * k; R.shin[0].rotation.x = 0.4 * k;
      fade = Math.max(0, (a.deadT - 2.3) / 0.8);
      if (R.gun && a.deadT > 0.15) R.gun.visible = false;
    } else if (a.st === 'disarmed') {
      handsUp(0.02); R.torso.rotation.x = -0.1;
    } else if (a.k === 'civ') {
      if (a.st === 'hide' && a.hostage) { handsUp(0.03); R.torso.rotation.z = Math.sin(T * 9) * 0.04; }
      else if (a.st === 'hide') { crouch(0.62); reach(R, 0, [0.1, 0.66, 0.1], [1, 0.3, 1]); reach(R, 1, [-0.1, 0.66, 0.1], [-1, 0.3, 1]); }
      else run(a.moving > 0 ? a.moving : 3.5, false);
    } else if (a.moving > 0 && a.how !== 'step') {
      run(a.moving, true);
      if (a.st === 'hide') crouch(a.crouch * 0.6);
    } else {
      if (a.k === 'bomber' && a.st === 'aim') {
        const k = Math.min(1, a.t / (a.wait * 0.55));
        const tgt: V3 = k < 0.8 ? [0.24, 0.32 + k * 0.4, 0.2 - k * 0.6] : [0.2, 0.6, -0.28 + (k - 0.8) * 3.6];
        reach(R, 0, tgt, [1, -0.5, -1]); reach(R, 1, [-0.12, 0.4, 0.42], [-1, -1, 0]);
        R.torso.rotation.y = k < 0.8 ? -0.35 * k : -0.28 + (k - 0.8) * 2.5;
      } else aim(a.st === 'fire' && a.t < 0.1 ? 1 : 0);
      if (a.how === 'step' && a.moving > 0) { const ph = a.anim * 9; R.leg[0].rotation.z = -0.15 - Math.max(0, Math.sin(ph)) * 0.25; R.leg[1].rotation.z = 0.15 + Math.max(0, -Math.sin(ph)) * 0.25; }
      else { R.leg[0].rotation.z = -0.08; R.leg[1].rotation.z = 0.08; R.leg[0].rotation.x = -0.1; R.shin[0].rotation.x = 0.12; }
      crouch(a.crouch);
      if (a.crouch > 0.5) { reach(R, 0, [0.12, 0.2 + (1 - a.crouch) * 0.3, 0.3], [1, -1, 0]); if (R.look.gun !== 'none') reach(R, 1, [0.03, 0.2, 0.38], [-1, -1, 0]); }
    }
    if (a.flinch > 0) { R.torso.rotation.x -= a.flinch * 0.35; R.head.rotation.x -= a.flinch * 0.3; R.root.rotation.z += Math.sin(a.flinch * 9) * 0.05; }
    // fading out (dead bodies, the ones who slip away)
    const m = R.mat;
    if (fade > 0) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } m.opacity = 1 - fade; R.root.traverse((o) => { (o as THREE.Mesh).castShadow = fade < 0.5; }); }
    else if (m.transparent) { m.transparent = false; m.opacity = 1; m.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- breakables and pickups
  private updateProps(g: Game, dt: number) {
    this.stage.props.forEach((p, i) => {
      const o = this.propObjs[i]; if (!o) return;
      if (!g.props[i]) {
        const c: V3 = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
        if (p.k === 'glass') this.glassP.burst(c, 70, 1.8, 1.2, 1.4, 9.8, 0.6);
        else if (p.k === 'pot') this.chips.burst(c, 30, 2, 2, 1.2);
        else if (p.k === 'pickup') this.sparks.burst(c, 30, 3, 2.5, 0.6, 3);
        this.scene.remove(o); this.propObjs[i] = null; return;
      }
      if (p.k === 'pickup') {
        o.visible = p.shot === g.si && (g.phase === 'fight' || g.phase === 'travel');
        o.rotation.y += dt * 1.8; o.position.y = p.min[1] + 0.1 + Math.sin(this.time * 3) * 0.06;
        const ring = o.getObjectByName('ring'); if (ring) { ring.scale.setScalar(1 + Math.sin(this.time * 5) * 0.08); ring.position.y = -o.position.y + p.min[1] + 0.03; }
      }
    });
    void dt;
  }

  // ---------------------------------------------------------------- effects
  private puff(at: V3, color: string, size: number, life: number, v: V3, grow: number, additive: boolean, opacity = 0.9) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: additive ? glowTex() : smokeTex(), color, transparent: true, depthWrite: false, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.set(...at); s.scale.setScalar(size); (s.material as THREE.SpriteMaterial).rotation = Math.random() * 6; this.scene.add(s);
    this.puffs.push({ s, v: new THREE.Vector3(...v), life, max: life, grow, o: opacity });
  }
  private updateFx(g: Game, dt: number) {
    for (const f of g.fx) {
      if (this.seenFx.has(f)) continue;
      this.seenFx.add(f);
      const at: V3 = [f.x, f.y, f.z];
      if (f.k === 'spark') { this.sparks.burst(at, 7, 2.2, 1.5, 0.35, 6); this.chips.burst(at, 4, 1.2, 1.2, 0.6); }
      else if (f.k === 'hole') { const s = this.holes[this.holeAt++ % this.holes.length]; s.position.set(f.x, f.y, f.z); s.visible = true; s.userData.t = 0; (s.material as THREE.SpriteMaterial).opacity = 0.9; }
      else if (f.k === 'boom') {
        this.puff(at, '#fff3c4', 1.2, 0.25, [0, 0, 0], 14, true, 1);
        for (let i = 0; i < 7; i++) this.puff([f.x + (Math.random() - 0.5) * 0.8, f.y + Math.random() * 0.6, f.z + (Math.random() - 0.5) * 0.8], i % 2 ? '#ff8a2a' : '#ffc14d', 1.2 + Math.random(), 0.5 + Math.random() * 0.3, [(Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2], 3, true, 0.95);
        for (let i = 0; i < 8; i++) this.puff([f.x + (Math.random() - 0.5), f.y + 0.4 + Math.random(), f.z + (Math.random() - 0.5)], i % 2 ? '#5a5550' : '#3c3a38', 1.5 + Math.random(), 1.8 + Math.random(), [(Math.random() - 0.5) * 1.2, 1.2 + Math.random(), (Math.random() - 0.5) * 1.2], 1.6, false, 0.75);
        this.embers.burst(at, 40, 5, 4, 1.1, 7); this.chips.burst(at, 24, 4, 3.5, 1.3);
        this.flash.position.set(f.x, f.y + 1, f.z); this.flash.intensity = 60;
      }
      else if (f.k === 'smoke') for (let i = 0; i < 5; i++) this.puff([f.x, f.y + i * 0.3, f.z], '#4a4744', 1.2, 2.6, [0, 1, 0], 1.2, false, 0.6);
      else if (f.k === 'glass') this.glassP.burst(at, 30, 1.5, 1, 1);
      else if (f.k === 'gun') { const m = this.gunMesh(); m.position.set(...at); this.scene.add(m); this.flyGuns.push({ m, v: new THREE.Vector3(f.nx ?? 0, 3.5, f.nz ?? 0), r: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), t: 0 }); this.sparks.burst(at, 10, 2, 1.5, 0.3, 4); }
      else if (f.k === 'pot') this.chips.burst(at, 30, 2, 2, 1);
    }
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 220);
    this.puffs = this.puffs.filter((p) => {
      p.life -= dt; if (p.life <= 0) { this.scene.remove(p.s); p.s.material.dispose(); return false; }
      const k = 1 - p.life / p.max; p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 1.5);
      p.s.scale.setScalar(p.s.scale.x + p.grow * dt); (p.s.material as THREE.SpriteMaterial).opacity = p.o * (1 - k * k);
      return true;
    });
    for (const s of this.holes) if (s.visible) { s.userData.t = (s.userData.t ?? 0) + dt; if (s.userData.t > 3) (s.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.9 - (s.userData.t - 3)); if (s.userData.t > 4) s.visible = false; }
    this.flyGuns = this.flyGuns.filter((q) => { q.t += dt; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.r.x * dt; q.m.rotation.y += q.r.y * dt; if (q.m.position.y < 0.05) { q.m.position.y = 0.05; q.v.set(q.v.x * 0.5, Math.abs(q.v.y) * 0.3, q.v.z * 0.5); q.r.multiplyScalar(0.5); } if (q.t > 1.6) { this.scene.remove(q.m); return false; } return true; });
    // bombs in flight, fizzing
    while (this.bombs.length < g.thrown.length) { const b = new THREE.Group(); const k = new Kit(); k.ball(0.13, '#2a2a2a', [0, 0, 0], undefined, 10); k.cyl(0.02, 0.02, 0.14, '#c8b48a', [0, 0.15, 0], 5); b.add(new THREE.Mesh(k.build(), new THREE.MeshLambertMaterial({ vertexColors: true }))); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffcc55', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.y = 0.24; s.scale.setScalar(0.3); b.add(s); this.scene.add(b); this.bombs.push(b); }
    this.bombs.forEach((b, i) => { const t = g.thrown[i]; b.visible = !!t; if (t) { b.position.set(t.x, t.y, t.z); b.rotation.set(t.t * 7 + t.spin, t.t * 5, 0); (b.children[1] as THREE.Sprite).scale.setScalar(0.22 + Math.random() * 0.18); if (Math.random() < 0.5) this.sparks.burst([t.x, t.y + 0.2, t.z], 1, 0.6, 0.6, 0.25, 2); } });
    this.sparks.update(dt); this.chips.update(dt); this.glassP.update(dt); this.embers.update(dt);
  }
  private gunMesh() { const k = new Kit(); k.box(0.04, 0.06, 0.22, '#1c1c1c', [0, 0, 0]); k.box(0.035, 0.12, 0.05, '#2a2a2a', [0, -0.07, -0.06]); return new THREE.Mesh(k.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); }

  /** the two route signs glow while a choice is waiting */
  highlight(on: boolean) { void on; void this.signs; }

  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { for (const val of Object.values(x)) if (val instanceof THREE.Texture) val.dispose(); x.dispose(); }); });
    this.atlas.tex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
