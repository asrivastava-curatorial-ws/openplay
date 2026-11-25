/** Building the stages: streets, buildings and props laid out in metres (y up) from frames that face one
 *  of the four directions, the boxes the bullets stop at, the things that break or explode, and the
 *  stops of the camera's rail with the gangsters at each. Pure data: the scene turns it into meshes. */
import { rayBox, type Box, type Choice, type Item, type Kind, type PK, type PropDef, type Shot, type Spawn, type Stage, type V3 } from './game';

export type Sky = 'day' | 'dusk' | 'night';
export interface Obj { k: string; p: V3; r: number; s: V3; c: string; v: number; o: Record<string, any> }
export interface StageDef extends Stage { sky: Sky; objs: Obj[]; title: string; boss: string; size: [number, number, number, number]; tags?: string[] }
export type Dir = 'l' | 'r' | 'f' | 'b';
export interface Frame { x: number; z: number; d: number }
export interface H { obj: Obj; box: Box; c: V3 }
type UV = [number, number] | [number, number, number];

export const FH = 3.2;        // storey height
export const RAIL = 1.05;     // parapet and railing height: a crouching man hides behind it
const FWD: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const RIGHT: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const rotY = (r: number, x: number, z: number): [number, number] => [x * Math.cos(r) + z * Math.sin(r), -x * Math.sin(r) + z * Math.cos(r)];
const centre = (b: Box): V3 => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];

/** the boxes (in the object's own space, front at +z) a kind of object stops bullets with */
function coverOf(k: string, s: V3, o: Record<string, any>): [V3, V3][] {
  const [w, h, d] = s, hw = w / 2, hd = d / 2;
  const full: [V3, V3] = [[-hw, 0, -hd], [hw, h, hd]];
  switch (k) {
    case 'shop': case 'house': case 'shed': {
      const out: [V3, V3][] = [];
      const gh = k === 'shed' ? h : FH;
      if (k !== 'shed') out.push([[-hw, FH, -hd], [hw, h, hd]]);
      if (o.recess) { const r = o.recess, ow = o.openW ?? w - 1, ox = o.openX ?? 0; out.push([[-hw, 0, -hd], [hw, gh, hd - r]], [[-hw, 0, hd - r], [ox - ow / 2, gh, hd]], [[ox + ow / 2, 0, hd - r], [hw, gh, hd]]); if (k === 'shed' && o.doorH) out.push([[ox - ow / 2, o.doorH, hd - r], [ox + ow / 2, gh, hd]]); }
      else out.push([[-hw, 0, -hd], [hw, gh, hd]]);
      if (!o.noParapet) { const t = 0.18; out.push([[-hw, h, hd - t], [hw, h + RAIL, hd]], [[-hw, h, -hd], [hw, h + RAIL, -hd + t]], [[-hw, h, -hd], [-hw + t, h + RAIL, hd]], [[hw - t, h, -hd], [hw, h + RAIL, hd]]); }
      for (const b of o.balc ?? []) { const y = b.floor * FH, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2; out.push([[x0, y - 0.18, hd], [x1, y, hd + 1.1]], [[x0, y, hd + 0.98], [x1, y + RAIL, hd + 1.1]], [[x0, y, hd], [x0 + 0.08, y + RAIL, hd + 1.1]], [[x1 - 0.08, y, hd], [x1, y + RAIL, hd + 1.1]]); }
      return out;
    }
    case 'car': case 'jeep': return [[[-hw, 0.22, -hd], [hw, 1.0, hd]], [[-hw + 0.1, 1.0, -1.25], [hw - 0.1, h, 0.95]]];
    case 'van': return [[[-hw, 0.2, -hd], [hw, h, hd]]];
    case 'auto': return [[[-hw, 0.15, -hd], [hw, h, hd]]];
    case 'truck': return [[[-hw, 0.3, hd - 2.2], [hw, h, hd]], [[-hw, 0.3, -hd], [hw, 1.25, hd - 2.3]], [[-hw, 1.25, -hd], [-hw + 0.1, 2.1, hd - 2.3]], [[hw - 0.1, 1.25, -hd], [hw, 2.1, hd - 2.3]], [[-hw, 1.25, -hd], [hw, 2.1, -hd + 0.1]]];
    case 'stall': return [[[-hw, 0, -hd], [hw, RAIL, hd]]];
    case 'cart': return [[[-hw, 0.2, -hd], [hw, RAIL + 0.05, hd]]];
    case 'pole': case 'lamp': return [[[-0.12, 0, -0.12], [0.12, h, 0.12]]];
    case 'tree': return [[[-0.22, 0, -0.22], [0.22, 2.6, 0.22]], [[-1.6, 3.2, -1.6], [1.6, h, 1.6]]];
    case 'tank': return [[[-hw, 0, -hd], [hw, h, hd]]];
    case 'bench': case 'scooter': case 'laundry': case 'bunting': case 'sign': case 'ladder': case 'wires': case 'stairs': case 'stone': case 'helipad': case 'plant': case 'rug': case 'road': case 'pave': case 'yard': case 'water': case 'floor': case 'helipad': case 'rug': return [];
    case 'clock': { const g = h - 3.6, e = 0.6; return [[[-hw, 0, -hd], [hw, g, hd]], [[-hw - e, g - 0.2, -hd - e], [hw + e, g, hd + e]], [[-hw - e, g, hd + e - 0.1], [hw + e, g + RAIL, hd + e]], [[-hw - e, g, -hd - e], [hw + e, g + RAIL, -hd - e + 0.1]], [[-hw - e, g, -hd - e], [-hw - e + 0.1, g + RAIL, hd + e]], [[hw + e - 0.1, g, -hd - e], [hw + e, g + RAIL, hd + e]], [[-hw + 0.3, g, -hd + 0.3], [hw - 0.3, h - 0.6, hd - 0.3]]]; }
    case 'gate': { const p = o.pillar ?? 1.2; return [[[-hw, 0, -hd], [-hw + p, h, hd]], [[hw - p, 0, -hd], [hw, h, hd]], [[-hw, h - 1.6, -hd], [hw, h, hd]], [[-hw, h, hd - 0.3], [hw, h + RAIL, hd]]]; }
    case 'crane': { const l = 0.6; return [[[-hw, 0, -hd], [-hw + l, h, -hd + l]], [[hw - l, 0, -hd], [hw, h, -hd + l]], [[-hw, 0, hd - l], [-hw + l, h, hd]], [[hw - l, 0, hd - l], [hw, h, hd]], [[-hw, h - 2, -hd], [hw, h, hd]]]; }
    case 'ship': { const deck = o.deck ?? 5; return [[[-hw, 0, -hd], [hw, deck, hd]], [[-hw, deck, -hd], [-hw + 0.2, deck + RAIL, hd]], [[hw - 0.2, deck, -hd], [hw, deck + RAIL, hd]]]; }
    case 'forklift': return [[[-hw, 0.1, -hd], [hw, 1.3, hd]], [[-hw, 1.3, hd - 0.3], [hw, h, hd]]];
    case 'room': return roomCovers(s, o);
    case 'hall': {
      const out = roomCovers(s, o), dh = o.doorH ?? 5, t = 0.3;
      for (const [side, gaps] of Object.entries((o.open ?? {}) as Record<string, [number, number][]>)) for (const [a, b] of gaps) {
        if (side === 'f') out.push([[a, dh, hd], [b, h, hd + t]]); else if (side === 'b') out.push([[a, dh, -hd - t], [b, h, -hd]]);
        else if (side === 'l') out.push([[-hw - t, dh, a], [-hw, h, b]]); else out.push([[hw, dh, a], [hw + t, h, b]]);
      }
      return out;
    }
    case 'tower': {
      // a glass tower over a lobby (and one office floor) that can be walked through; the rest is solid
      const L = o.lobby as { x: number; z0: number; h: number }, F = o.office as { y: number; h: number }, corr = o.corridor as [number, number] | undefined, t = 0.3;
      const out: [V3, V3][] = [];
      out.push([[-hw, 0, -hd], [-L.x - t, L.h + t, hd]]);
      if (corr) { out.push([[L.x + t, 0, -hd], [hw, L.h + t, corr[0]]], [[L.x + t, 0, corr[1]], [hw, L.h + t, hd]], [[L.x + t, 2.6, corr[0]], [hw, L.h + t, corr[1]]]); }
      else out.push([[L.x + t, 0, -hd], [hw, L.h + t, hd]]);
      out.push([[-L.x - t, 0, -hd], [L.x + t, L.h + t, L.z0 - t]]);
      out.push([[-L.x - t, 0, L.z0 - t], [-L.x, L.h, hd]], [[L.x, 0, L.z0 - t], [L.x + t, L.h, corr ? corr[0] : hd]]);
      if (corr) out.push([[L.x, 0, corr[1]], [L.x + t, L.h, hd]], [[L.x, 2.6, corr[0]], [L.x + t, L.h, corr[1]]]);
      out.push([[-L.x, L.h, L.z0], [L.x, L.h + t, hd]]);
      out.push([[-hw, L.h + t, -hd], [hw, F.y, hd]]);
      out.push([[-hw, F.y, -hd], [hw, F.y + F.h, -hd + t]], [[-hw, F.y, hd - t], [hw, F.y + F.h, hd]], [[-hw, F.y, -hd], [-hw + t, F.y + F.h, hd]], [[hw - t, F.y, -hd], [hw, F.y + F.h, hd]]);
      out.push([[-4, F.y, -4], [4, F.y + F.h, 4]]);
      out.push([[-hw, F.y + F.h, -hd], [hw, h, hd]]);
      out.push([[-hw, h, hd - t], [hw, h + RAIL, hd]], [[-hw, h, -hd], [hw, h + RAIL, -hd + t]], [[-hw, h, -hd], [-hw + t, h + RAIL, hd]], [[hw - t, h, -hd], [hw, h + RAIL, hd]]);
      return out;
    }
    case 'canopy': { const t = 0.35; return [[[-hw, h - t, -hd], [hw, h, hd]], [[-hw, h, hd - 0.25], [hw, h + RAIL, hd]], [[-hw, h, -hd], [-hw + 0.25, h + RAIL, hd]], [[hw - 0.25, h, -hd], [hw, h + RAIL, hd]], [[-hw, 0, hd - 0.6], [-hw + 0.6, h, hd]], [[hw - 0.6, 0, hd - 0.6], [hw, h, hd]]]; }
    case 'lifts': { const out: [V3, V3][] = [], doors = o.doors as number[], dw = 2, r = 1.2; let cur = -hw; for (const x of [...doors].sort((a, b) => a - b)) { out.push([[cur, 0, -hd], [x - dw / 2, h, hd]]); out.push([[x - dw / 2, 0, -hd], [x + dw / 2, h, hd - r]]); out.push([[x - dw / 2, 2.6, hd - r], [x + dw / 2, h, hd]]); cur = x + dw / 2; } out.push([[cur, 0, -hd], [hw, h, hd]]); return out; }
    case 'pillar': return [[[-hw, 0, -hd], [hw, h, hd]]];
    case 'sofa': return [[[-hw, 0, -hd], [hw, 0.8, hd]]];
    case 'cabinet': case 'cooler': case 'hut': case 'acunit': return [full];
    case 'firestairs': case 'mast': case 'flag': case 'planter2': return [];
    case 'catwalk': { const y = o.at ?? 4; return [[[-hw, y - 0.15, -hd], [hw, y, hd]], [[-hw, y, hd - 0.08], [hw, y + RAIL, hd]]]; }
    case 'fence': case 'boom': case 'bollard': case 'gangway': case 'quayedge': case 'water': case 'lamp2': case 'hanging': return [];
    case 'desk': case 'counter': return [[[-hw, 0, -hd], [hw, RAIL + 0.05, hd]]];
    case 'officedesk': return [[[-hw, 0, -hd], [hw, RAIL, hd]]];
    case 'partition': return [[[-hw, 0, -hd], [hw, h, hd]]];
    case 'heli': return [[[-1.2, 0.5, -2.2], [1.2, 2.6, 2.6]], [[-0.35, 1.3, -7.5], [0.35, 2.0, -2.2]]];
    case 'fountain': return [[[-hw, 0, -hd], [hw, 0.85, hd]], [[-0.7, 0, -0.7], [0.7, h, 0.7]]];
    case 'planter': return [[[-hw, 0, -hd], [hw, RAIL + 0.1, hd]]];
    case 'booth': return [full];
    default: return [full];
  }
}
/** a room seen from inside: floor, ceiling and four walls, with gaps where o.open says */
function roomCovers(s: V3, o: Record<string, any>): [V3, V3][] {
  const [w, h, d] = s, hw = w / 2, hd = d / 2, t = 0.3, out: [V3, V3][] = [[[-hw, h, -hd], [hw, h + t, hd]]];
  const open: Record<string, [number, number][]> = o.open ?? {};
  const wall = (side: string, a0: number, a1: number, mk: (a: number, b: number) => [V3, V3]) => {
    let cur = a0;
    for (const [g0, g1] of [...(open[side] ?? [])].sort((p, q) => p[0] - q[0])) { if (g0 > cur) out.push(mk(cur, g0)); cur = Math.max(cur, g1); }
    if (cur < a1) out.push(mk(cur, a1));
  };
  wall('f', -hw, hw, (a, b) => [[a, 0, hd], [b, h, hd + t]]);
  wall('b', -hw, hw, (a, b) => [[a, 0, -hd - t], [b, h, -hd]]);
  wall('l', -hd, hd, (a, b) => [[-hw - t, 0, a], [-hw, h, b]]);
  wall('r', -hd, hd, (a, b) => [[hw, 0, a], [hw + t, h, b]]);
  return out;
}

export class Builder {
  objs: Obj[] = []; covers: Box[] = []; tags: string[] = ['ground']; props: PropDef[] = []; shots: Shot[] = [];
  f: Frame = { x: 0, z: 0, d: 0 }; cam: V3 = [0, 1.6, 0]; si = 0; private vn = 1;
  constructor(public name: string, public title: string, public brief: string, public sky: Sky, public boss: string) {
    // the ground stops shots too
    this.covers.push({ min: [-2000, -1, -2000], max: [2000, 0, 2000] });
  }
  frame(x: number, z: number, d: number): Frame { return { x, z, d: ((d % 4) + 4) % 4 }; }
  /** a point in the current frame: u to the right, v ahead, y up */
  P(u: number, v: number, y = 0, f = this.f): V3 { const [rx, rz] = RIGHT[f.d], [fx, fz] = FWD[f.d]; return [f.x + u * rx + v * fx, y, f.z + u * rz + v * fz]; }
  Q(p: UV, y = 1.6): V3 { return this.P(p[0], p[1], p.length > 2 ? p[2]! : y); }
  yaw(dir: Dir, f = this.f) { const [du, dv] = ({ l: [-1, 0], r: [1, 0], f: [0, 1], b: [0, -1] } as const)[dir]; const [rx, rz] = RIGHT[f.d], [fx, fz] = FWD[f.d]; return Math.atan2(du * rx + dv * fx, du * rz + dv * fz); }
  /** a point in an object's own space (x across, z out of its front) */
  lp(h: H | Obj, x: number, y: number, z: number): V3 { const o = 'obj' in h ? h.obj : h, [wx, wz] = rotY(o.r, x, z); return [o.p[0] + wx, o.p[1] + y, o.p[2] + wz]; }
  wbox(o: Obj, a: V3, b: V3): Box {
    const xs: number[] = [], zs: number[] = [];
    for (const x of [a[0], b[0]]) for (const z of [a[2], b[2]]) { const [wx, wz] = rotY(o.r, x, z); xs.push(o.p[0] + wx); zs.push(o.p[2] + wz); }
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return { min: [r(Math.min(...xs)), r(o.p[1] + a[1]), r(Math.min(...zs))], max: [r(Math.max(...xs)), r(o.p[1] + b[1]), r(Math.max(...zs))] };
  }
  /** an object at (u, v) whose front faces `face`; its covers go in unless told otherwise */
  put(k: string, u: number, v: number, face: Dir, s: V3, opt: { y?: number; c?: string; o?: Record<string, any>; cover?: boolean } = {}): H {
    const obj: Obj = { k, p: this.P(u, v, opt.y ?? 0), r: this.yaw(face), s, c: opt.c ?? '', v: this.vn++, o: opt.o ?? {} };
    this.objs.push(obj);
    if (opt.cover !== false) this.recover(obj);
    return { obj, box: this.wbox(obj, [-s[0] / 2, 0, -s[2] / 2], [s[0] / 2, s[1], s[2] / 2]), c: this.lp(obj, 0, s[1] / 2, 0) };
  }
  private coverIdx = new Map<Obj, number[]>();
  /** (re)work out an object's covers after its options change (a balcony added, say) */
  recover(obj: Obj) {
    const old = this.coverIdx.get(obj);
    if (old) for (const i of old) this.covers[i] = { min: [0, -9, 0], max: [0, -9, 0] };
    const idx: number[] = [];
    for (const [a, b] of coverOf(obj.k, obj.s, obj.o)) { idx.push(this.covers.length); this.covers.push(this.wbox(obj, a, b)); this.tags.push(`${obj.k} at ${obj.p[0].toFixed(1)},${(-obj.p[2]).toFixed(1)}`); }
    this.coverIdx.set(obj, idx);
  }
  /** a building: a shop (open front) or a house (a door), so many floors high, front facing `face` */
  bldg(u: number, v: number, face: Dir, w: number, floors: number, opt: { d?: number; shop?: boolean; sign?: string; c?: string; doorX?: number; v?: number; tank?: number; plain?: boolean; glass?: boolean; noParapet?: boolean; back?: boolean; y?: number; noTank?: boolean } = {}): H {
    const d = opt.d ?? 10, shop = opt.shop ?? true;
    const o: Record<string, any> = { floors, shop, sign: opt.sign, balc: [], tank: opt.tank, plain: opt.plain, glass: opt.glass, noParapet: opt.noParapet, back: opt.back, noTank: opt.noTank };
    if (shop) { o.recess = 2.2; o.openW = w - 1.2; o.openX = 0; }
    else { o.recess = 1.0; o.openW = 1.3; o.openX = opt.doorX ?? 0; }
    return this.put('house', u, v, face, [w, floors * FH + 0.3, d], { c: opt.c, o, y: opt.y });
  }
  /** a gas cylinder, drum, glass pane, pot or gun crate: a thing that breaks */
  prop(k: PK, at: V3, size: V3, item?: Item): PropDef {
    const p: PropDef = { id: this.props.length, k, min: [at[0] - size[0] / 2, at[1], at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1], at[2] + size[2] / 2], item, shot: k === 'pickup' ? this.si : undefined };
    this.props.push(p);
    return p;
  }
  gas(u: number, v: number, y = 0) { return this.prop('gas', this.P(u, v, y), [0.34, 0.68, 0.34]); }
  drum(u: number, v: number, y = 0) { return this.prop('drum', this.P(u, v, y), [0.6, 0.9, 0.6]); }
  pots(u: number, v: number, y = 0) { return this.prop('pot', this.P(u, v, y), [0.5, 0.75, 0.5]); }
  pickup(u: number, v: number, y: number, item: Item) { return this.prop('pickup', this.P(u, v, y), [0.6, 0.45, 0.6], item); }
  /** a pane of glass across an object's front, from x0 to x1, y0 to y1, z out of its front */
  glass(h: H, x0: number, x1: number, y0: number, y1: number, z: number) {
    const a = this.lp(h, x0, y0, z), b = this.lp(h, x1, y1, z), t = 0.05;
    const min: V3 = [Math.min(a[0], b[0]), y0 + h.obj.p[1], Math.min(a[2], b[2])], max: V3 = [Math.max(a[0], b[0]), y1 + h.obj.p[1], Math.max(a[2], b[2])];
    for (const i of [0, 2]) if (max[i] - min[i] < t) { min[i] -= t; max[i] += t; }
    const p: PropDef = { id: this.props.length, k: 'glass', min, max };
    this.props.push(p);
    return p;
  }

  // ---------------------------------------------------------------- where gangsters appear
  /** behind a thing as seen from this stop's camera, towards one end (e from −1 to 1) */
  behind(h: H, e = 0, gap = 0.42, base?: number): V3 {
    const c = h.c, dx0 = c[0] - this.cam[0], dz0 = c[2] - this.cam[2], l = Math.hypot(dx0, dz0) || 1, D = [dx0 / l, dz0 / l], L = [-D[1], D[0]];
    const hx = (h.box.max[0] - h.box.min[0]) / 2, hz = (h.box.max[2] - h.box.min[2]) / 2, half = hx * Math.abs(L[0]) + hz * Math.abs(L[1]);
    const q = [c[0] + L[0] * e * Math.max(0, half - 0.38), c[2] + L[1] * e * Math.max(0, half - 0.38)];
    let t = Infinity;
    if (Math.abs(D[0]) > 1e-6) t = Math.min(t, ((D[0] > 0 ? h.box.max[0] : h.box.min[0]) - q[0]) / D[0]);
    if (Math.abs(D[1]) > 1e-6) t = Math.min(t, ((D[1] > 0 ? h.box.max[2] : h.box.min[2]) - q[1]) / D[1]);
    return [round(q[0] + D[0] * (t + gap)), base ?? h.box.min[1], round(q[1] + D[1] * (t + gap))];
  }
  /** pops up from behind a thing (a car, a stall, a parapet) */
  pop(h: H, e: number, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn { return { t, k, at: this.behind(h, e), how: 'pop', ...o }; }
  /** steps out from behind a thing (a wall, a container, a pillar) to one side, far enough to be seen */
  step(h: H, side: -1 | 1, t: number, k: Kind = 'thug', o: Partial<Spawn> & { out?: number } = {}): Spawn {
    const from = this.behind(h, side * 0.75, 0.5), dx = h.c[0] - this.cam[0], dz = h.c[2] - this.cam[2], l = Math.hypot(dx, dz) || 1;
    const { out, ...rest } = o;
    const at = (d: number): V3 => [round(from[0] - (dz / l) * side * d), from[1], round(from[2] + (dx / l) * side * d)];
    let d = out ?? 0.9;
    if (out === undefined) while (d < 3.2 && !this.seen(at(d))) d += 0.15;
    return { t, k, from, at: at(d), how: 'step', ...rest };
  }
  /** could a man standing here be shot from this stop's camera (head and chest clear of every cover)? */
  seen(p: V3) {
    const pts: V3[] = [[p[0], p[1] + 1.62, p[2]], [p[0], p[1] + 1.52, p[2]], [p[0], p[1] + 1.34, p[2]]];
    if (this.covers.some((c) => p[0] > c.min[0] && p[0] < c.max[0] && p[1] + 0.1 > c.min[1] && p[1] + 0.1 < c.max[1] && p[2] > c.min[2] && p[2] < c.max[2])) return false;
    return pts.every((q) => {
      const d: V3 = [q[0] - this.cam[0], q[1] - this.cam[1], q[2] - this.cam[2]], len = Math.hypot(...d), ray = { o: this.cam, d: [d[0] / len, d[1] / len, d[2] / len] as V3 };
      return !this.covers.some((c) => rayBox(ray, c.min, c.max) < len - 0.05);
    });
  }
  /** an invisible handle for part of something (a gate pillar, the end of a wall) to hide behind */
  zone(u: number, v: number, w: number, h: number, d: number, y = 0): H {
    const p = this.P(u, v, y), obj: Obj = { k: 'zone', p, r: 0, s: [w, h, d], c: '', v: 0, o: {} };
    const a = this.P(u - w / 2, v - d / 2, y), b = this.P(u + w / 2, v + d / 2, y);
    return { obj, box: { min: [Math.min(a[0], b[0]), y, Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), y + h, Math.max(a[2], b[2])] }, c: [p[0], y + h / 2, p[2]] };
  }
  /** comes out of a shop or a doorway */
  door(h: H, t: number, k: Kind = 'thug', o: Partial<Spawn> & { dx?: number; tx?: number; out?: number } = {}): Spawn {
    const ob = h.obj, hd = ob.s[2] / 2, x = (ob.o.openX ?? 0) + (o.dx ?? 0), r = ob.o.recess ?? 1;
    const { dx: _, tx, out, ...rest } = o;
    return { t, k, from: this.lp(h, x, 0, hd - r + 0.45), at: this.lp(h, x + (tx ?? 0), 0, hd + (out ?? 1.1)), how: 'step', ...rest };
  }
  /** a balcony on a building's front at this floor, centred at x */
  addBalc(h: H, floor: number, x: number, w = 2.6) { const list: any[] = h.obj.o.balc; if (!list.some((b) => b.floor === floor && Math.abs(b.x - x) < b.w / 2)) { list.push({ floor, x, w }); this.recover(h.obj); } return this.lp(h, x, floor * FH, h.obj.s[2] / 2 + 0.6); }
  /** on a balcony (added to the building if it has none there), up from behind the railing */
  balc(h: H, floor: number, x: number, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn {
    const ob = h.obj, list: any[] = ob.o.balc;
    if (!list.some((b) => b.floor === floor && Math.abs(b.x - x) < b.w / 2)) { list.push({ floor, x, w: 2.6 }); this.recover(ob); }
    return { t, k, at: this.lp(h, x, floor * FH, ob.s[2] / 2 + 0.74), how: 'pop', ...o };
  }
  /** on the roof, up from behind the front parapet */
  roof(h: H, x: number, t: number, k: Kind = 'thug', o: Partial<Spawn> & { back?: number } = {}): Spawn {
    const ob = h.obj, { back, ...rest } = o;
    return { t, k, at: this.lp(h, x, ob.s[1], ob.s[2] / 2 - (back ?? 0.33)), how: 'pop', ...rest };
  }
  /** steps out from a hiding place to a spot in the open, and back to hide between shots */
  peek(from: UV, to: UV, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn { return { t, k, from: this.Q(from, 0), at: this.Q(to, 0), how: 'step', ...o }; }
  run(from: UV, to: UV, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn { return { t, k, from: this.Q(from, 0), at: this.Q(to, 0), how: 'run', ...o }; }
  walk(from: UV, to: UV, t: number, o: Partial<Spawn> = {}): Spawn { return { t, k: 'civ', from: this.Q(from, 0), at: this.Q(to, 0), how: 'walk', ...o }; }
  stand(at: UV, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn { return { t, k, at: this.Q(at, 0), how: 'stand', ...o }; }
  drop(from: UV, to: UV, t: number, k: Kind = 'thug', o: Partial<Spawn> = {}): Spawn { return { t, k, from: this.Q(from, 0), at: this.Q(to, 0), how: 'drop', ...o }; }
  /** a gangster holding a bystander in front of him, his head and gun hand showing past hers */
  hostage(at: UV, t: number, o: Partial<Spawn> = {}): Spawn[] {
    const p = this.Q(at, 0), dx = this.cam[0] - p[0], dz = this.cam[2] - p[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l;
    return [{ t, k: 'thug', at: p, how: 'stand', wait: 1.5, ...o }, { t, k: 'civ', at: [round(p[0] + (dx / l) * 0.42 - sx * 0.24), p[1], round(p[2] + (dz / l) * 0.42 - sz * 0.24)], how: 'stand', hostage: true }];
  }

  // ---------------------------------------------------------------- the rail
  stop(o: { id?: string; at: UV; look: UV; via?: UV[]; travel?: number; hold?: number; title?: string; next?: string; cut?: boolean; choice?: { left: string; right: string; labels: [string, string]; at: [UV, UV] } }, spawns?: () => (Spawn | Spawn[])[]): Shot {
    const cam = this.Q(o.at), look = this.Q(o.look), via = o.via?.map((p) => this.Q(p));
    const prev = this.shots.length ? this.shots[this.shots.length - 1].cam : via?.[0] ?? cam;
    const pts = [prev, ...(via ?? []), cam];
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    const shot: Shot = { id: o.id, cam, look, via, travel: o.travel ?? (o.cut ? 1.2 : Math.max(1.4, len / 5.2)), spawns: [], hold: o.hold, title: o.title, next: o.next, cut: o.cut };
    if (o.choice) { const c: Choice = { left: o.choice.left, right: o.choice.right, labels: o.choice.labels, at: [this.Q(o.choice.at[0]), this.Q(o.choice.at[1])] }; shot.choice = c; }
    this.cam = cam; this.si = this.shots.length;
    this.shots.push(shot);
    if (spawns) shot.spawns = spawns().flat().sort((a, b) => a.t - b.t);
    return shot;
  }
  done(): StageDef {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const s of this.shots) { x0 = Math.min(x0, s.cam[0]); x1 = Math.max(x1, s.cam[0]); z0 = Math.min(z0, s.cam[2]); z1 = Math.max(z1, s.cam[2]); }
    const keep = this.covers.map((c) => c.min[1] > -5);
    return { name: this.name, title: this.title, brief: this.brief, sky: this.sky, boss: this.boss, shots: this.shots, covers: this.covers.filter((_, i) => keep[i]), tags: this.tags.filter((_, i) => keep[i]), props: this.props, objs: this.objs, size: [x0, z0, x1, z1] };
  }
}
const round = (n: number) => Math.round(n * 100) / 100;
