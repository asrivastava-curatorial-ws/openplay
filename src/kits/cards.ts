/** Playing cards. A card id is any non-negative integer; its face is id % 54:
 *  face = suit*13 + (rank-1), suits 0♣ 1♦ 2♥ 3♠, ranks 1(A)..13(K); 52 red joker, 53 black joker.
 *  Multi-deck games use ids >= 54 for extra copies. Faces are drawn here as SVG symbols. */
import type { Settings } from '../core/store';

export const SUITS = ['♣', '♦', '♥', '♠'];
export const SUIT_NAMES = ['Clubs', 'Diamonds', 'Hearts', 'Spades'];
export const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const face = (id: number) => id % 54;
export const isJoker = (id: number) => face(id) >= 52;
export const suit = (id: number) => (isJoker(id) ? -1 : Math.floor(face(id) / 13));
export const rank = (id: number) => (isJoker(id) ? 0 : (face(id) % 13) + 1);
/** ace-high rank 2..14 */
export const rankHi = (id: number) => (rank(id) === 1 ? 14 : rank(id));
export const isRed = (id: number) => (isJoker(id) ? face(id) === 52 : suit(id) === 1 || suit(id) === 2);
export const make = (s: number, r: number, copy = 0) => copy * 54 + s * 13 + (r - 1);
export const cardName = (id: number) => (isJoker(id) ? 'Joker' : RANKS[rank(id)] + SUITS[suit(id)]);
export const cid = (id: number) => 'c' + id;
export const fromCid = (s: string) => +s.slice(1);

/** standard 52 (+ jokers), `copies` decks */
export function deck(copies = 1, jokers = 0, filter?: (id: number) => boolean): number[] {
  const out: number[] = [];
  for (let c = 0; c < copies; c++) {
    for (let f = 0; f < 52; f++) { const id = c * 54 + f; if (!filter || filter(id)) out.push(id); }
    for (let j = 0; j < jokers; j++) out.push(c * 54 + 52 + (j % 2));
  }
  return out;
}

/** sort for display: by suit (alternating colours) then rank */
export function sortHand(h: number[], aceHigh = true, suitOrder = [3, 2, 0, 1]) {
  return h.slice().sort((a, b) => {
    if (isJoker(a) || isJoker(b)) return (isJoker(a) ? 1 : 0) - (isJoker(b) ? 1 : 0);
    const sa = suitOrder.indexOf(suit(a)), sb = suitOrder.indexOf(suit(b));
    if (sa !== sb) return sa - sb;
    return aceHigh ? rankHi(a) - rankHi(b) : rank(a) - rank(b);
  });
}

// ---------- SVG faces ----------

export const SUIT_PATH = [
  // club
  'M12 2.6a4.3 4.3 0 1 1 0 8.6a4.3 4.3 0 1 1 0-8.6zM6.9 9.6a4.3 4.3 0 1 1 0 8.6a4.3 4.3 0 1 1 0-8.6zM17.1 9.6a4.3 4.3 0 1 1 0 8.6a4.3 4.3 0 1 1 0-8.6zM11 12h2l1.4 9.6h-4.8z',
  // diamond
  'M12 1.5L20.5 12L12 22.5L3.5 12z',
  // heart
  'M12 21.5C12 21.5 2.5 14.8 2.5 8.4C2.5 5.2 4.9 3 7.8 3C9.7 3 11.2 4.1 12 5.6C12.8 4.1 14.3 3 16.2 3C19.1 3 21.5 5.2 21.5 8.4C21.5 14.8 12 21.5 12 21.5z',
  // spade
  'M12 1.8C12 1.8 2.8 8.6 2.8 13.7C2.8 17.2 5.8 19.3 8.8 18.4C9.9 18.1 10.7 17.5 11.2 16.8L10 22.2H14L12.8 16.8C13.3 17.5 14.1 18.1 15.2 18.4C18.2 19.3 21.2 17.2 21.2 13.7C21.2 8.6 12 1.8 12 1.8z',
];

export function suitColor(s: number, four: boolean) {
  if (four) return ['#1a7f37', '#0969da', '#cf222e', '#1f2328'][s];
  return s === 1 || s === 2 ? '#cf222e' : '#1f2328';
}

/** svg markup for a suit glyph centred at (cx, cy) with size sz */
export function suitSvg(s: number, cx: number, cy: number, sz: number, fill: string, flip = false) {
  const k = sz / 24;
  return `<path d="${SUIT_PATH[s]}" fill="${fill}" transform="translate(${cx} ${cy})${flip ? ' rotate(180)' : ''} scale(${k}) translate(-12 -12)"/>`;
}

const PIPS: Record<number, [number, number][]> = {
  2: [[50, 30], [50, 110]],
  3: [[50, 30], [50, 70], [50, 110]],
  4: [[32, 30], [68, 30], [32, 110], [68, 110]],
  5: [[32, 30], [68, 30], [50, 70], [32, 110], [68, 110]],
  6: [[32, 30], [68, 30], [32, 70], [68, 70], [32, 110], [68, 110]],
  7: [[32, 30], [68, 30], [50, 50], [32, 70], [68, 70], [32, 110], [68, 110]],
  8: [[32, 30], [68, 30], [50, 50], [32, 70], [68, 70], [50, 90], [32, 110], [68, 110]],
  9: [[32, 28], [68, 28], [32, 55], [68, 55], [50, 70], [32, 85], [68, 85], [32, 112], [68, 112]],
  10: [[32, 28], [68, 28], [50, 44], [32, 57], [68, 57], [32, 83], [68, 83], [50, 96], [32, 112], [68, 112]],
};

const EMBLEM: Record<number, string> = {
  13: 'M-15 5L-15-7L-8 0L0-11L8 0L15-7L15 5Z M-15 7H15V10H-15Z',
  12: 'M-14 6Q-14-3-7-3L0-10L7-3Q14-3 14 6Z M-2-14a2 2 0 1 0 4 0a2 2 0 1 0-4 0Z',
  11: 'M-15 6Q-13-8 3-8Q13-8 16 1L16 6Z M8-8Q14-18 20-16Q13-13 11-7Z',
};

function faceSvg(f: number, four: boolean): string {
  const W = 100, H = 140;
  let s = `<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="8" fill="#fbfbf8" stroke="#9aa4ae" stroke-width="1.5"/>`;
  if (f >= 52) {
    const col = f === 52 ? '#cf222e' : '#1f2328';
    s += `<text x="9" y="10" font-family="JetBrains Mono, monospace" font-size="12" font-weight="800" fill="${col}" writing-mode="tb" letter-spacing="-1">JOKER</text>`;
    s += `<g transform="translate(50 74)"><path d="M0-30L8-10L30-10L12 3L19 25L0 12L-19 25L-12 3L-30-10L-8-10Z" fill="${col}" opacity="0.9"/><circle r="6" fill="#fbfbf8"/></g>`;
    s += `<text x="50" y="128" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="${col}">JOKER</text>`;
    return s;
  }
  const su = Math.floor(f / 13), rk = (f % 13) + 1;
  const col = suitColor(su, four);
  const label = RANKS[rk];
  const idx = (flip: boolean) => {
    const g = flip ? ` transform="rotate(180 50 70)"` : '';
    return `<g${g}><text x="${label === '10' ? 3 : 7}" y="22" font-family="JetBrains Mono, monospace" font-size="${label === '10' ? 18 : 21}" font-weight="800" fill="${col}" letter-spacing="-1.5">${label}</text>${suitSvg(su, 13.5, 33, 13, col)}</g>`;
  };
  s += idx(false) + idx(true);
  if (rk === 1) {
    s += suitSvg(su, 50, 70, su === 3 ? 52 : 44, col);
    if (su === 3) s += `<circle cx="50" cy="70" r="5" fill="#fbfbf8"/>`;
  } else if (rk <= 10) {
    for (const [x, y] of PIPS[rk]) s += suitSvg(su, x, y, 19, col, y > 72);
  } else {
    const tint = su === 1 || su === 2 ? '#fde7e7' : '#e7ecf3';
    s += `<rect x="20" y="15" width="60" height="110" rx="4" fill="${tint}" stroke="${col}" stroke-width="1.2"/>`;
    const half = `<g><path d="${EMBLEM[rk]}" transform="translate(50 33)" fill="${col}"/>` +
      `<text x="50" y="65" text-anchor="middle" font-family="Georgia, 'Noto Serif', serif" font-size="24" font-weight="700" fill="${col}">${label}</text>` +
      `${suitSvg(su, 35, 56, 11, col)}${suitSvg(su, 65, 56, 11, col)}</g>`;
    s += half + `<g transform="rotate(180 50 70)">${half}</g>`;
    s += `<line x1="22" y1="70" x2="78" y2="70" stroke="${col}" stroke-width="0.8" opacity="0.6"/>`;
  }
  return s;
}

function backSvg(style: Settings['cardBack']): string {
  const frame = (fill: string, inner: string) =>
    `<rect x="0.75" y="0.75" width="98.5" height="138.5" rx="8" fill="#f4f4f0" stroke="#9aa4ae" stroke-width="1.5"/>` +
    `<rect x="5" y="5" width="90" height="130" rx="5" fill="${fill}"/>${inner}`;
  switch (style) {
    case 'rangoli': {
      let p = '';
      for (let i = 0; i < 8; i++) p += `<ellipse cx="50" cy="52" rx="6" ry="16" fill="#f0b429" opacity="0.85" transform="rotate(${i * 45} 50 70)"/>`;
      for (let i = 0; i < 8; i++) p += `<circle cx="${50 + Math.cos((i * Math.PI) / 4) * 30}" cy="${70 + Math.sin((i * Math.PI) / 4) * 30}" r="3.2" fill="#fde68a"/>`;
      return frame('#7a1f3d', `<g clip-path="inset(0)">${p}<circle cx="50" cy="70" r="7" fill="#fde68a"/><circle cx="50" cy="70" r="40" fill="none" stroke="#f0b429" stroke-width="1.5" stroke-dasharray="3 3"/></g>`);
    }
    case 'circuit': {
      let p = '';
      for (let i = 0; i < 9; i++) {
        const y = 14 + i * 14;
        p += `<path d="M10 ${y}H${30 + ((i * 17) % 40)}l8 8H90" fill="none" stroke="#3fb950" stroke-width="1.4" opacity="0.7"/><circle cx="${30 + ((i * 17) % 40)}" cy="${y}" r="2" fill="#3fb950"/>`;
      }
      return frame('#161b22', p + `<text x="50" y="75" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="15" font-weight="800" fill="#58a6ff">▶OP</text>`);
    }
    case 'plain':
      return frame('#1f6f78', `<rect x="12" y="12" width="76" height="116" rx="3" fill="none" stroke="#9ee6ee" stroke-width="1.5"/>`);
    default: {
      let p = '';
      for (let y = 5; y < 135; y += 10) for (let x = 5; x < 95; x += 10) p += `<path d="M${x + 5} ${y}l5 5l-5 5l-5-5z" fill="#2f5aa8" opacity="0.65"/>`;
      return frame('#1c3d7a', `<g>${p}</g><rect x="9" y="9" width="82" height="122" rx="3" fill="none" stroke="#cfdaf0" stroke-width="1.5"/>`);
    }
  }
}

let defsKey = '';

/** inject (once per style) the hidden <svg> that holds every card face and back as <symbol>s */
export function ensureCardDefs(st: Pick<Settings, 'cardBack' | 'fourColor'>) {
  if (typeof document === 'undefined') return;
  const key = st.cardBack + ':' + st.fourColor;
  if (key === defsKey && document.getElementById('op-card-defs')) return;
  defsKey = key;
  let el: Element | null = document.getElementById('op-card-defs');
  if (!el) {
    el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.id = 'op-card-defs';
    el.setAttribute('width', '0');
    el.setAttribute('height', '0');
    el.setAttribute('aria-hidden', 'true');
    (el as SVGSVGElement).style.position = 'absolute';
    document.body.prepend(el);
  }
  let m = '<defs>';
  for (let f = 0; f < 54; f++) m += `<symbol id="cf-${f}" viewBox="0 0 100 140">${faceSvg(f, st.fourColor)}</symbol>`;
  m += `<symbol id="cb" viewBox="0 0 100 140">${backSvg(st.cardBack)}</symbol>`;
  m += `<radialGradient id="g-stone-b" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#666"/><stop offset="1" stop-color="#0a0a0a"/></radialGradient>`;
  m += `<radialGradient id="g-stone-w" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c9c9c2"/></radialGradient>`;
  m += `<radialGradient id="g-shine" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  m += '</defs>';
  el.innerHTML = m;
}
