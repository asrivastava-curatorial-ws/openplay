/** Small pixel pictures and a 5×7 letter set for games with an old home-computer look. */
const G: Record<string, string> = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrlhhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv', 0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '-': '000v000', '.': '00000cc', ':': '0cc0cc0', '!': '4444404', '?': 'eh12404', "'": '4480000', '/': '01248g0', '+': '044v440', ',': '00000c4', '%': 'p2448jj', '(': '2488842', ')': '8422248', '*': '0a4v4a0', '<': '248g842', '>': '8421248', '=': '00v0v00' };
export const pixWidth = (s: string, k = 1) => s.length * 6 * k - k;
export function pixText(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, k = 1, align: 'left' | 'center' | 'right' = 'left') {
  if (align !== 'left') x -= Math.round(align === 'center' ? pixWidth(s, k) / 2 : pixWidth(s, k));
  g.fillStyle = col;
  for (const ch of s.toUpperCase()) { const r = G[ch]; if (r) for (let j = 0; j < 7; j++) { const b = parseInt(r[j], 32); for (let i = 0; i < 5; i++) if (b & (16 >> i)) g.fillRect(x + i * k, y + j * k, k, k); } x += 6 * k; }
}
export type Pic = string[];
export const pic = (s: string): Pic => s.trim().split('\n').map((r) => r.trim());
export const flip = (p: Pic): Pic => p.map((r) => [...r].reverse().join(''));
/** doubles a pixel picture and rounds its corners (the Scale2x rule) */
export function smooth(p: Pic): Pic {
  const at = (x: number, y: number) => p[y]?.[x] ?? '.', out: Pic = [];
  for (let y = 0; y < p.length; y++) { let a = '', b = ''; for (let x = 0; x < p[0].length; x++) { const e = at(x, y), n = at(x, y - 1), w = at(x - 1, y), o = at(x + 1, y), s = at(x, y + 1), k = n !== s && w !== o; a += (k && w === n ? w : e) + (k && n === o ? o : e); b += (k && w === s ? w : e) + (k && s === o ? o : e); } out.push(a, b); }
  return out;
}
/** paints a pixel picture on a canvas of its own; edge: colour of an outline one pixel wide */
export function stamp(p: Pic, pal: Record<string, string>, k = 1, edge = ''): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const m = edge ? 1 : 0, w = p[0].length + m * 2, h = p.length + m * 2, e = document.createElement('canvas'); e.width = w * k; e.height = h * k; const g = e.getContext('2d'); if (!g) return null;
  const on = (x: number, y: number) => { const c = p[y]?.[x]; return !!c && c !== '.'; };
  if (edge) { g.fillStyle = edge; for (let y = -1; y <= p.length; y++) for (let x = -1; x <= p[0].length; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect((x + 1) * k, (y + 1) * k, k, k); }
  p.forEach((r, y) => [...r].forEach((c, x) => { const col = pal[c]; if (col) { g.fillStyle = col; g.fillRect((x + m) * k, (y + m) * k, k, k); } }));
  return e;
}
