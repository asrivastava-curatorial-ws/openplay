/** Mahjong and domino tile faces drawn as SVG <symbol>s (60×80 face).
 *  Mahjong face index: 0-8 characters, 9-17 circles, 18-26 bamboo, 27-30 winds E S W N,
 *  31-33 dragons red/green/white, 34-37 flowers, 38-41 seasons. */
export const TW = 60, TH = 80;
const NUM = '一二三四五六七八九';
const WIND = '東南西北';
const FLOWER = '梅蘭菊竹';
const SEASON = '春夏秋冬';
const CJK = "'OpenPlay CJK','Noto Serif CJK TC',serif";

export const mjSuit = (f: number) => (f < 9 ? 0 : f < 18 ? 1 : f < 27 ? 2 : f < 31 ? 3 : f < 34 ? 4 : f < 38 ? 5 : 6);
export const mjNum = (f: number) => (f < 27 ? (f % 9) + 1 : 0);
export const mjName = (f: number) => {
  if (f < 9) return `${f + 1} Characters`;
  if (f < 18) return `${f - 8} Circles`;
  if (f < 27) return `${f - 17} Bamboo`;
  if (f < 31) return ['East', 'South', 'West', 'North'][f - 27] + ' Wind';
  if (f < 34) return ['Red', 'Green', 'White'][f - 31] + ' Dragon';
  if (f < 38) return 'Flower ' + FLOWER[f - 34];
  return 'Season ' + SEASON[f - 38];
};

const circleXY: Record<number, [number, number][]> = {
  1: [[30, 40]], 2: [[30, 22], [30, 58]], 3: [[16, 18], [30, 40], [44, 62]], 4: [[18, 22], [42, 22], [18, 58], [42, 58]],
  5: [[18, 20], [42, 20], [30, 40], [18, 60], [42, 60]], 6: [[19, 16], [41, 16], [19, 40], [41, 40], [19, 64], [41, 64]],
  7: [[14, 14], [30, 22], [46, 30], [19, 50], [41, 50], [19, 68], [41, 68]],
  8: [[19, 12], [41, 12], [19, 31], [41, 31], [19, 50], [41, 50], [19, 69], [41, 69]],
  9: [[14, 16], [30, 16], [46, 16], [14, 40], [30, 40], [46, 40], [14, 64], [30, 64], [46, 64]],
};
const bambooXY: Record<number, [number, number][]> = {
  2: [[30, 22], [30, 58]], 3: [[30, 22], [18, 58], [42, 58]], 4: [[18, 22], [42, 22], [18, 58], [42, 58]],
  5: [[16, 22], [44, 22], [30, 40], [16, 58], [44, 58]], 6: [[14, 22], [30, 22], [46, 22], [14, 58], [30, 58], [46, 58]],
  7: [[30, 14], [14, 40], [30, 40], [46, 40], [14, 66], [30, 66], [46, 66]],
  8: [[12, 22], [24, 22], [36, 22], [48, 22], [12, 58], [24, 58], [36, 58], [48, 58]],
  9: [[14, 14], [30, 14], [46, 14], [14, 40], [30, 40], [46, 40], [14, 66], [30, 66], [46, 66]],
};

function faceArt(f: number): string {
  if (f < 9) return `<text x="30" y="34" text-anchor="middle" font-family="${CJK}" font-size="26" font-weight="800" fill="#1b3a8a">${NUM[f]}</text><text x="30" y="70" text-anchor="middle" font-family="${CJK}" font-size="28" font-weight="800" fill="#c62828">萬</text>`;
  if (f < 18) {
    const n = f - 8;
    const r = n === 1 ? 17 : n <= 4 ? 10 : n <= 6 ? 8.5 : 7.2;
    return circleXY[n].map(([x, y], i) => {
      const col = n === 1 ? '#c62828' : ['#1b3a8a', '#2e7d32', '#c62828'][(i + n) % 3];
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${col}" stroke-width="${r * 0.32}"/><circle cx="${x}" cy="${y}" r="${r * 0.38}" fill="${col}"/>`;
    }).join('');
  }
  if (f < 27) {
    const n = f - 17;
    if (n === 1) return `<path d="M30 14C40 18 44 30 38 40C46 44 48 56 40 64L30 70L20 64C12 56 14 44 22 40C16 30 20 18 30 14Z" fill="#2e7d32"/><circle cx="30" cy="28" r="4" fill="#c62828"/><path d="M26 44L34 44M24 54L36 54" stroke="#fde68a" stroke-width="2.5"/>`;
    return bambooXY[n].map(([x, y], i) => {
      const col = (n === 9 && i % 3 === 1) || (n === 7 && i === 0) || (n === 5 && i === 2) ? '#c62828' : n === 8 && i % 2 ? '#1b3a8a' : '#2e7d32';
      return `<rect x="${x - 3.5}" y="${y - 12}" width="7" height="24" rx="3" fill="${col}"/><path d="M${x - 3.5} ${y}H${x + 3.5}" stroke="#fbfbf3" stroke-width="1.6"/>`;
    }).join('');
  }
  if (f < 31) return `<text x="30" y="54" text-anchor="middle" font-family="${CJK}" font-size="38" font-weight="800" fill="#1f2328">${WIND[f - 27]}</text>`;
  if (f === 31) return `<text x="30" y="55" text-anchor="middle" font-family="${CJK}" font-size="40" font-weight="800" fill="#c62828">中</text>`;
  if (f === 32) return `<text x="30" y="55" text-anchor="middle" font-family="${CJK}" font-size="38" font-weight="800" fill="#2e7d32">發</text>`;
  if (f === 33) return `<rect x="12" y="14" width="36" height="52" rx="3" fill="none" stroke="#1b3a8a" stroke-width="4"/><rect x="18" y="20" width="24" height="40" rx="2" fill="none" stroke="#1b3a8a" stroke-width="1.5"/>`;
  const isF = f < 38;
  const ch = isF ? FLOWER[f - 34] : SEASON[f - 38];
  const col = isF ? ['#c2185b', '#7b1fa2', '#ef6c00', '#2e7d32'][f - 34] : ['#2e7d32', '#c62828', '#ef6c00', '#1b3a8a'][f - 38];
  let petals = '';
  for (let k = 0; k < 5; k++) petals += `<ellipse cx="30" cy="18" rx="4" ry="7" fill="${col}" opacity=".85" transform="rotate(${k * 72} 30 26)"/>`;
  return `${petals}<circle cx="30" cy="26" r="3.5" fill="#fde68a"/><text x="30" y="68" text-anchor="middle" font-family="${CJK}" font-size="24" font-weight="800" fill="${col}">${ch}</text><text x="50" y="14" text-anchor="middle" font-family="'JetBrains Mono',monospace" font-size="10" font-weight="800" fill="${col}">${(f - (isF ? 34 : 38)) + 1}</text>`;
}

const PIP: Record<number, [number, number][]> = {
  0: [], 1: [[0.5, 0.5]], 2: [[0.25, 0.25], [0.75, 0.75]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]],
  7: [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.5, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]],
  8: [[0.25, 0.18], [0.5, 0.18], [0.75, 0.18], [0.25, 0.5], [0.75, 0.5], [0.25, 0.82], [0.5, 0.82], [0.75, 0.82]],
  9: [[0.2, 0.2], [0.5, 0.2], [0.8, 0.2], [0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.8], [0.5, 0.8], [0.8, 0.8]],
};
const PIPCOL = ['#1f2328', '#1f2328', '#1b5e20', '#b71c1c', '#0d47a1', '#4a148c', '#e65100', '#006064', '#3e2723', '#880e4f'];

/** half of a domino (n pips) in a box at (x,y) size s */
export function pips(n: number, x: number, y: number, s: number, col?: string) {
  return (PIP[n] || []).map(([px, py]) => `<circle cx="${x + px * s}" cy="${y + py * s}" r="${s * 0.085}" fill="${col || PIPCOL[n]}"/>`).join('');
}

/** domino face drawn vertically in a 60×80 tile box, pips a (top) and b (bottom) */
function dominoArt(a: number, b: number) {
  return pips(a, 14, 6, 32) + `<line x1="10" y1="40" x2="50" y2="40" stroke="#57606a" stroke-width="1.6"/>` + pips(b, 14, 42, 32);
}

let done = false;
export function ensureTileDefs() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('width', '0');
  el.setAttribute('height', '0');
  el.setAttribute('aria-hidden', 'true');
  (el as any).style.position = 'absolute';
  let m = '<defs>';
  for (let f = 0; f < 42; f++) m += `<symbol id="mj-${f}" viewBox="0 0 60 80">${faceArt(f)}</symbol>`;
  for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) m += `<symbol id="dm-${a}-${b}" viewBox="0 0 60 80">${dominoArt(a, b)}</symbol>`;
  m += '</defs>';
  el.innerHTML = m;
  document.body.prepend(el);
}

/** a tile with a raised edge; `face` is a symbol id like "mj-5" or null for a face-down tile */
export function tileSvg(face: string | null, opts: { depth?: number; dim?: boolean; back?: string; w?: number; h?: number } = {}) {
  const d = opts.depth ?? 5, w = opts.w ?? TW, h = opts.h ?? TH;
  const edge = `<rect x="${-d}" y="${d}" width="${w}" height="${h}" rx="7" fill="#b9a27a"/><rect x="${-d * 0.5}" y="${d * 0.5}" width="${w}" height="${h}" rx="7" fill="#e8dcc0"/>`;
  const body = face
    ? `<rect width="${w}" height="${h}" rx="7" fill="#fbfbf3" stroke="#8a8a7a" stroke-width="1"/><use href="#${face}" width="${w}" height="${h}"/>`
    : `<rect width="${w}" height="${h}" rx="7" fill="${opts.back || '#2f8f5b'}" stroke="#1b5e3b" stroke-width="1"/>`;
  const dim = opts.dim ? `<rect width="${w}" height="${h}" rx="7" fill="#000" opacity=".28"/>` : '';
  return edge + body + dim;
}
