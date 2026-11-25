/** stacked tile layouts (positions in half-tile units: [x, y, layer]) */
import { rect, type P } from './tilematch';

const at = (c: number, r: number, z: number): P => [c * 2, r * 2, z];

export function classic(): P[] {
  const out: P[] = [];
  const rows: [number, number][] = [[1, 12], [3, 8], [2, 10], [1, 12], [1, 12], [2, 10], [3, 8], [1, 12]];
  rows.forEach(([start, len], r) => { for (let c = 0; c < len; c++) out.push(at(start + c, r, 0)); });
  out.push([0, 7, 0], [26, 7, 0], [28, 7, 0]);
  out.push(...rect(6, 6, 1, 8, 2), ...rect(4, 4, 2, 10, 4), ...rect(2, 2, 3, 12, 6));
  out.push([13, 7, 4]);
  return out;
}

export const pyramid = (): P[] => [...rect(10, 7, 0, 0, 0), ...rect(8, 5, 1, 2, 2), ...rect(6, 3, 2, 4, 4), ...rect(4, 2, 3, 6, 5), ...rect(2, 1, 4, 8, 6)];

export function lotus(): P[] {
  const out: P[] = [];
  const diamond = (lens: number[], z: number, top: number) => lens.forEach((len, r) => { for (let c = 0; c < len; c++) out.push([10 - len + c * 2, (top + r) * 2, z]); });
  diamond([2, 4, 6, 8, 10, 8, 6, 4, 2], 0, 0);
  diamond([2, 4, 6, 8, 6, 4, 2], 1, 1);
  diamond([2, 4, 6, 4, 2], 2, 2);
  diamond([2, 4, 2], 3, 3);
  diamond([2], 4, 4);
  return out;
}

export const bridge = (): P[] => [
  ...rect(4, 6, 0, 0, 0), ...rect(4, 6, 0, 20, 0), ...rect(6, 2, 0, 8, 4),
  ...rect(4, 4, 1, 0, 2), ...rect(4, 4, 1, 20, 2), ...rect(6, 1, 1, 8, 5),
  ...rect(2, 2, 2, 2, 4), ...rect(2, 2, 2, 22, 4), ...rect(10, 1, 2, 4, 5),
];

export function fort(): P[] {
  const out: P[] = [];
  for (let c = 0; c < 12; c++) { out.push(at(c, 0, 0), at(c, 7, 0)); }
  for (let r = 1; r < 7; r++) { out.push(at(0, r, 0), at(11, r, 0)); }
  out.push(...rect(6, 4, 0, 6, 4));
  for (const [c, r] of [[0, 0], [10, 0], [0, 6], [10, 6]]) out.push(...rect(2, 2, 1, c * 2, r * 2), ...rect(1, 1, 2, c * 2 + 1, r * 2 + 1));
  out.push(...rect(4, 2, 1, 8, 6), ...rect(2, 1, 2, 10, 7));
  return out;
}

export function butterfly(): P[] {
  const out: P[] = [];
  const wing = (dir: number) => {
    const lens = [3, 5, 6, 6, 5, 3];
    lens.forEach((len, r) => { for (let c = 0; c < len; c++) out.push([14 + dir * (2 + c * 2) - (dir < 0 ? 2 : 0), r * 2 + (r > 2 ? 2 : 0), 0]); });
  };
  wing(-1); wing(1);
  out.push(...rect(1, 7, 0, 13, 0));
  out.push(...rect(2, 2, 1, 6, 2), ...rect(2, 2, 1, 18, 2), ...rect(2, 2, 1, 6, 8), ...rect(2, 2, 1, 18, 8), ...rect(1, 5, 1, 13, 2));
  out.push(...rect(1, 3, 2, 13, 4));
  return out;
}

/** make sure the count is even by dropping the last position if needed */
export const even = (p: P[]) => (p.length % 2 ? p.slice(0, -1) : p);
