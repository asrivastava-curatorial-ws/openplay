/** Pictures drawn in code for the sliding puzzle and jigsaw: seeded landscapes, mandalas, night cities
 *  and seascapes, returned as SVG markup on a size×size canvas. */
import { rng } from '../core/rng';

export const PICTURE_KINDS = ['hills', 'mandala', 'city', 'sea'] as const;
export type PictureKind = (typeof PICTURE_KINDS)[number];

const PALETTES = [
  ['#1b2a4a', '#f0883e', '#e3b341', '#a5d6a7', '#2e7d32', '#1b5e20', '#0d3b13'],
  ['#2a1b3d', '#e5534b', '#f2a65a', '#9ccc65', '#558b2f', '#33691e', '#1a3310'],
  ['#0f2d3f', '#ff8a65', '#ffd54f', '#80cbc4', '#00897b', '#00695c', '#003d33'],
  ['#3b1f2b', '#ec407a', '#ffca28', '#aed581', '#7cb342', '#4e7d22', '#2b4a12'],
];
const RANGOLI = [
  ['#7b1fa2', '#e91e63', '#ff9800', '#ffeb3b', '#4caf50', '#03a9f4', '#fafafa'],
  ['#b71c1c', '#ff5722', '#ffc107', '#8bc34a', '#00bcd4', '#3f51b5', '#fff8e1'],
  ['#004d40', '#26a69a', '#ffee58', '#ff7043', '#ab47bc', '#ec407a', '#fffde7'],
];

const f1 = (x: number) => x.toFixed(1);

function ridge(f: () => number, S: number, base: number, amp: number, bumps: number) {
  const pts: string[] = [`M0 ${S}`];
  const ph = f() * 6.28, ph2 = f() * 6.28;
  for (let k = 0; k <= 48; k++) {
    const x = (k / 48) * S;
    const y = base + Math.sin((k / 48) * bumps * 3.14 + ph) * amp + Math.sin((k / 48) * bumps * 7.3 + ph2) * amp * 0.35;
    pts.push(`L${f1(x)} ${f1(y)}`);
  }
  pts.push(`L${S} ${S}Z`);
  return pts.join('');
}

function hills(f: () => number, S: number, id: string) {
  const P = PALETTES[Math.floor(f() * PALETTES.length)];
  const sunX = S * (0.25 + f() * 0.5), sunY = S * (0.25 + f() * 0.12);
  let s = `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P[0]}"/><stop offset=".62" stop-color="${P[1]}"/><stop offset="1" stop-color="${P[2]}"/></linearGradient></defs>`;
  s += `<rect width="${S}" height="${S}" fill="url(#${id}s)"/>`;
  s += `<circle cx="${f1(sunX)}" cy="${f1(sunY)}" r="${f1(S * 0.11)}" fill="#fff3c4" opacity=".95"/><circle cx="${f1(sunX)}" cy="${f1(sunY)}" r="${f1(S * 0.16)}" fill="#fff3c4" opacity=".18"/>`;
  for (let k = 0; k < 5; k++) { const bx = f() * S, by = S * (0.12 + f() * 0.25); s += `<path d="M${f1(bx - 9)} ${f1(by - 4)}Q${f1(bx - 4)} ${f1(by - 7)} ${f1(bx)} ${f1(by)}Q${f1(bx + 4)} ${f1(by - 7)} ${f1(bx + 9)} ${f1(by - 4)}" fill="none" stroke="#1d1d1d" stroke-width="2" opacity=".7"/>`; }
  const layers = 4;
  for (let k = 0; k < layers; k++) s += `<path d="${ridge(f, S, S * (0.5 + k * 0.12), S * (0.06 - k * 0.008), 1.5 + f() * 2)}" fill="${P[3 + k]}"/>`;
  // trees on the nearest ridges
  for (let k = 0; k < 9; k++) {
    const x = f() * S, y = S * (0.78 + f() * 0.16), h = S * (0.06 + f() * 0.05);
    s += `<rect x="${f1(x - 2)}" y="${f1(y)}" width="4" height="${f1(h * 0.3)}" fill="#3e2723"/><path d="M${f1(x)} ${f1(y - h)}L${f1(x + h * 0.36)} ${f1(y + 2)}L${f1(x - h * 0.36)} ${f1(y + 2)}Z" fill="${P[6]}" stroke="#0b1f08" stroke-width="1"/>`;
  }
  // a winding river
  const rx = S * (0.3 + f() * 0.4);
  s += `<path d="M${f1(rx)} ${f1(S * 0.62)}C${f1(rx + 60)} ${f1(S * 0.72)} ${f1(rx - 90)} ${f1(S * 0.84)} ${f1(rx + 20)} ${S}L${f1(rx + 90)} ${S}C${f1(rx - 20)} ${f1(S * 0.86)} ${f1(rx + 70)} ${f1(S * 0.72)} ${f1(rx + 8)} ${f1(S * 0.62)}Z" fill="#64b5f6" opacity=".85"/>`;
  return s;
}

function mandala(f: () => number, S: number) {
  const P = RANGOLI[Math.floor(f() * RANGOLI.length)], c = S / 2;
  let s = `<rect width="${S}" height="${S}" fill="${P[0]}"/>`;
  // corner motifs
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) s += `<circle cx="${x}" cy="${y}" r="${f1(S * 0.2)}" fill="${P[5]}" opacity=".7"/><circle cx="${x}" cy="${y}" r="${f1(S * 0.12)}" fill="${P[2]}" opacity=".8"/>`;
  const rings = 6;
  for (let k = rings; k >= 1; k--) {
    const R = (S * 0.46 * k) / rings, petals = 6 + k * 4, col = P[1 + (k % 5)];
    const pw = (Math.PI * R) / petals;
    s += `<g transform="translate(${c} ${c})">`;
    for (let j = 0; j < petals; j++) {
      const a = (j / petals) * 360 + (k % 2) * (180 / petals);
      s += `<ellipse cx="0" cy="${f1(-R + pw * 0.9)}" rx="${f1(pw * 0.55)}" ry="${f1(pw * 1.1)}" fill="${col}" transform="rotate(${f1(a)})" stroke="${P[6]}" stroke-width="1.2"/>`;
    }
    s += `</g><circle cx="${c}" cy="${c}" r="${f1(R - pw * 1.6)}" fill="${P[(k + 3) % 6]}" opacity=".9"/>`;
  }
  for (let j = 0; j < 24; j++) { const a = (j / 24) * Math.PI * 2; s += `<circle cx="${f1(c + Math.cos(a) * S * 0.48)}" cy="${f1(c + Math.sin(a) * S * 0.48)}" r="4" fill="${P[6]}"/>`; }
  s += `<circle cx="${c}" cy="${c}" r="${f1(S * 0.04)}" fill="${P[6]}"/>`;
  return s;
}

function city(f: () => number, S: number, id: string) {
  let s = `<defs><linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset=".7" stop-color="#2b2f77"/><stop offset="1" stop-color="#7a4b94"/></linearGradient></defs><rect width="${S}" height="${S}" fill="url(#${id}n)"/>`;
  for (let k = 0; k < 70; k++) s += `<circle cx="${f1(f() * S)}" cy="${f1(f() * S * 0.55)}" r="${f1(0.6 + f() * 1.6)}" fill="#fff" opacity="${f1(0.4 + f() * 0.6)}"/>`;
  const mx = S * (0.15 + f() * 0.7), my = S * (0.15 + f() * 0.12);
  s += `<circle cx="${f1(mx)}" cy="${f1(my)}" r="${f1(S * 0.07)}" fill="#fdf6d8"/><circle cx="${f1(mx + S * 0.03)}" cy="${f1(my - S * 0.015)}" r="${f1(S * 0.065)}" fill="url(#${id}n)"/>`;
  for (const [layer, col, hmin] of [[0, '#151a3a', 0.25], [1, '#0d1024', 0.15]] as const) {
    let x = -10;
    while (x < S) {
      const w = S * (0.07 + f() * 0.08), h = S * (hmin + f() * 0.3), y = S - h;
      s += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${col}"/>`;
      if (layer === 1 && f() < 0.4) s += `<path d="M${f1(x)} ${f1(y)}L${f1(x + w / 2)} ${f1(y - S * 0.05)}L${f1(x + w)} ${f1(y)}Z" fill="${col}"/>`;
      for (let wy = y + 10; wy < S - 12; wy += 16) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (f() < (layer ? 0.45 : 0.25)) s += `<rect x="${f1(wx)}" y="${f1(wy)}" width="6" height="8" fill="${f() < 0.5 ? '#ffd54f' : '#ffe082'}" opacity="${layer ? 0.95 : 0.6}"/>`;
      x += w + (layer ? 2 : 6);
    }
  }
  return s;
}

function sea(f: () => number, S: number, id: string) {
  const warm = f() < 0.5;
  let s = `<defs><linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${warm ? '#ff7043' : '#4fc3f7'}"/><stop offset="1" stop-color="${warm ? '#ffe082' : '#e1f5fe'}"/></linearGradient><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0277bd"/><stop offset="1" stop-color="#01295f"/></linearGradient></defs>`;
  s += `<rect width="${S}" height="${S}" fill="url(#${id}k)"/>`;
  const sx = S * (0.2 + f() * 0.6);
  s += `<circle cx="${f1(sx)}" cy="${f1(S * 0.5)}" r="${f1(S * 0.12)}" fill="${warm ? '#fff3e0' : '#fffde7'}"/>`;
  for (let k = 0; k < 4; k++) { const cx = f() * S, cy = S * (0.1 + f() * 0.25); s += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(S * 0.09)}" ry="${f1(S * 0.03)}" fill="#fff" opacity=".8"/><ellipse cx="${f1(cx + 25)}" cy="${f1(cy - 10)}" rx="${f1(S * 0.06)}" ry="${f1(S * 0.03)}" fill="#fff" opacity=".8"/>`; }
  s += `<rect y="${f1(S * 0.52)}" width="${S}" height="${f1(S * 0.48)}" fill="url(#${id}w)"/>`;
  for (let k = 0; k < 9; k++) {
    const y = S * (0.56 + k * 0.05), amp = 3 + k * 1.2;
    let d = `M0 ${f1(y)}`;
    for (let x = 0; x <= S; x += 30) d += `Q${f1(x + 15)} ${f1(y - amp)} ${f1(x + 30)} ${f1(y)}`;
    s += `<path d="${d}" fill="none" stroke="#b3e5fc" stroke-width="${f1(1 + k * 0.3)}" opacity="${f1(0.35 + k * 0.06)}"/>`;
  }
  // a sail boat
  const bx = S * (0.15 + f() * 0.6), by = S * 0.66;
  s += `<path d="M${f1(bx - 50)} ${f1(by)}L${f1(bx + 50)} ${f1(by)}L${f1(bx + 34)} ${f1(by + 20)}L${f1(bx - 36)} ${f1(by + 20)}Z" fill="#5d4037"/><path d="M${f1(bx)} ${f1(by - 2)}L${f1(bx)} ${f1(by - 110)}L${f1(bx + 52)} ${f1(by - 8)}Z" fill="#fafafa"/><path d="M${f1(bx - 4)} ${f1(by - 8)}L${f1(bx - 4)} ${f1(by - 80)}L${f1(bx - 40)} ${f1(by - 8)}Z" fill="#ef5350"/>`;
  // birds and a lighthouse on a rock
  s += `<path d="M${f1(S * 0.82)} ${f1(S * 0.55)}L${f1(S * 0.96)} ${f1(S * 0.55)}L${f1(S)} ${f1(S * 0.6)}L${f1(S * 0.78)} ${f1(S * 0.6)}Z" fill="#37474f"/><rect x="${f1(S * 0.86)}" y="${f1(S * 0.36)}" width="${f1(S * 0.05)}" height="${f1(S * 0.19)}" fill="#fafafa"/><rect x="${f1(S * 0.86)}" y="${f1(S * 0.42)}" width="${f1(S * 0.05)}" height="${f1(S * 0.03)}" fill="#e53935"/><rect x="${f1(S * 0.86)}" y="${f1(S * 0.49)}" width="${f1(S * 0.05)}" height="${f1(S * 0.03)}" fill="#e53935"/><path d="M${f1(S * 0.855)} ${f1(S * 0.36)}L${f1(S * 0.885)} ${f1(S * 0.33)}L${f1(S * 0.915)} ${f1(S * 0.36)}Z" fill="#e53935"/>`;
  return s;
}

/** SVG content (no outer <svg>) for a seeded picture; `id` keeps gradient ids unique on the page */
export function picture(kind: PictureKind, seed: number, S = 600, id = 'pic' + seed): string {
  const f = rng({ seed: seed * 7919 + 17 }).f;
  if (kind === 'mandala') return mandala(f, S);
  if (kind === 'city') return city(f, S, id);
  if (kind === 'sea') return sea(f, S, id);
  return hills(f, S, id);
}

export const pictureKind = (seed: number): PictureKind => PICTURE_KINDS[Math.abs(seed) % PICTURE_KINDS.length];
