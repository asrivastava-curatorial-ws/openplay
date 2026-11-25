/** Gulal — the courtyard is splashed with coloured powder. Throw a colour from the top-left corner: the
 *  patch you hold turns that colour and takes in every touching square of it. Turn the whole courtyard
 *  one colour within the throws you have. */

export interface Board { n: number; k: number; cells: Uint8Array }
export function make(n: number, k: number, seed: number): Board {
  let s = (Math.imul(seed + 17, 2654435761) | 1) >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const cells = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) cells[i] = Math.floor(r() * k);
  return { n, k, cells };
}
/** the squares joined to the corner by the corner's colour */
export function region(b: Board, cells = b.cells) {
  const n = b.n, own = new Uint8Array(n * n), q = [0], c = cells[0];
  own[0] = 1;
  for (let i = 0; i < q.length; i++) {
    const p = q[i], x = p % n, y = (p - x) / n;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const t = ny * n + nx;
      if (!own[t] && cells[t] === c) { own[t] = 1; q.push(t); }
    }
  }
  return { own, size: q.length, order: q };
}
/** throw a colour: the held patch takes it, and with it every touching square of that colour */
export function play(b: Board, color: number, cells = b.cells) {
  const out = cells.slice(), { own } = region(b, cells);
  for (let i = 0; i < out.length; i++) if (own[i]) out[i] = color;
  return out;
}
export const done = (b: Board, cells = b.cells) => cells.every((c) => c === cells[0]);
/** how many throws a careful player needs: look two throws ahead, take the colour that holds most */
export function par(b: Board) {
  let cells = b.cells, moves = 0;
  while (!done(b, cells) && moves < 200) {
    let best = -1, bs = -1;
    const cur = cells[0];
    for (let c = 0; c < b.k; c++) {
      if (c === cur) continue;
      const a = play(b, c, cells), s1 = region(b, a).size;
      if (done(b, a)) { best = c; bs = Infinity; break; }
      let s2 = s1;
      for (let d = 0; d < b.k; d++) if (d !== c) s2 = Math.max(s2, region(b, play(b, d, a)).size);
      const sc = s2 * 10 + s1;
      if (sc > bs) { bs = sc; best = c; }
    }
    cells = play(b, best, cells); moves++;
  }
  return moves;
}
