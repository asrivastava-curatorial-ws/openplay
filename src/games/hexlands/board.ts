/** Geometry of the Hexlands island: 19 land hexes, 54 corners (vertices), 72 sides (edges) and 9 harbours. */
export const HEXES: [number, number][] = [];
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) HEXES.push([q, r]);
export const SIZE = 64;
export const hexCenter = ([q, r]: [number, number]) => ({ x: SIZE * Math.sqrt(3) * (q + r / 2), y: SIZE * 1.5 * r });
const corner = (h: [number, number], k: number) => { const c = hexCenter(h), a = (Math.PI / 180) * (60 * k - 90); return { x: c.x + SIZE * Math.cos(a), y: c.y + SIZE * Math.sin(a) }; };

export const VERTS: { x: number; y: number }[] = [];
export const HEX_VERTS: number[][] = [];
const vkey = (p: { x: number; y: number }) => `${Math.round(p.x)}_${Math.round(p.y)}`;
const vindex = new Map<string, number>();
for (const h of HEXES) {
  const vs: number[] = [];
  for (let k = 0; k < 6; k++) {
    const p = corner(h, k), key = vkey(p);
    if (!vindex.has(key)) { vindex.set(key, VERTS.length); VERTS.push(p); }
    vs.push(vindex.get(key)!);
  }
  HEX_VERTS.push(vs);
}
export const EDGES: [number, number][] = [];
const ekey = new Map<string, number>();
HEX_VERTS.forEach((vs) => vs.forEach((v, k) => {
  const w = vs[(k + 1) % 6], key = v < w ? `${v}_${w}` : `${w}_${v}`;
  if (!ekey.has(key)) { ekey.set(key, EDGES.length); EDGES.push([Math.min(v, w), Math.max(v, w)]); }
}));
export const VERT_EDGES: number[][] = VERTS.map(() => []);
EDGES.forEach(([a, b], i) => { VERT_EDGES[a].push(i); VERT_EDGES[b].push(i); });
export const VERT_HEXES: number[][] = VERTS.map(() => []);
HEX_VERTS.forEach((vs, h) => vs.forEach((v) => VERT_HEXES[v].push(h)));
export const NEIGHBOURS: number[][] = VERTS.map((_, v) => VERT_EDGES[v].map((e) => (EDGES[e][0] === v ? EDGES[e][1] : EDGES[e][0])));

/** coastal edges (belonging to one hex only), ordered around the island */
const edgeHexCount = EDGES.map(() => 0);
HEX_VERTS.forEach((vs) => vs.forEach((v, k) => { const w = vs[(k + 1) % 6]; edgeHexCount[ekey.get(v < w ? `${v}_${w}` : `${w}_${v}`)!]++; }));
const coast = EDGES.map((_, i) => i).filter((i) => edgeHexCount[i] === 1);
const mid = (i: number) => { const [a, b] = EDGES[i]; return { x: (VERTS[a].x + VERTS[b].x) / 2, y: (VERTS[a].y + VERTS[b].y) / 2 }; };
coast.sort((a, b) => Math.atan2(mid(a).y, mid(a).x) - Math.atan2(mid(b).y, mid(b).x));
/** nine harbours spread around the coast: kind 5 = 3:1 any, 0..4 = 2:1 of one resource */
export const PORTS: { edge: number; kind: number }[] = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((k, i) => ({ edge: coast[k % coast.length], kind: [5, 0, 5, 1, 2, 5, 3, 5, 4][i] }));
export const edgeMid = mid;
