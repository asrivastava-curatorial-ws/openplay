import type { IconSpec } from '../core/types';
import { SUIT_PATH } from '../kits/cards';

const suitIdx: Record<string, number> = { '♣': 0, '♦': 1, '♥': 2, '♠': 3 };
const FONT_SYM = "'OpenPlay Symbols','Noto Sans Symbols 2','DejaVu Sans',sans-serif";
const FONT_CJK = "'OpenPlay CJK','Noto Serif CJK TC',serif";
const FONT_MONO = "'JetBrains Mono',monospace";

function suit(ch: string, x: number, y: number, sz: number, fill: string) {
  const i = suitIdx[ch] ?? 3;
  return <path d={SUIT_PATH[i]} fill={fill} transform={`translate(${x} ${y}) scale(${sz / 24}) translate(-12 -12)`} />;
}

function motif(s: IconSpec) {
  const c = s.c || '#58a6ff';
  const c2 = s.c2 || '#e6edf3';
  const t = s.t || '';
  switch (s.m) {
    case 'cards': {
      const red = t === '♥' || t === '♦';
      return (
        <>
          <rect x="14" y="14" width="26" height="36" rx="4" fill="#fbfbf8" stroke="#9aa4ae" transform="rotate(-14 27 32)" />
          <rect x="24" y="12" width="26" height="36" rx="4" fill="#fbfbf8" stroke="#9aa4ae" transform="rotate(10 37 30)" />
          {suit(t || '♠', 37, 30, 16, red ? '#cf222e' : '#1f2328')}
        </>
      );
    }
    case 'card':
      return (
        <>
          <rect x="18" y="10" width="28" height="42" rx="4" fill="#fbfbf8" stroke="#9aa4ae" />
          <text x="32" y="38" text-anchor="middle" font-size={t.length > 2 ? 11 : 17} font-weight="800" font-family={FONT_MONO} fill={c}>{t}</text>
        </>
      );
    case 'solitaire':
      return (
        <>
          {[0, 1, 2, 3].map((i) => <rect key={i} x={8 + i * 12} y={12 + i * 5} width="16" height="22" rx="2.5" fill={i % 2 ? '#fbfbf8' : '#2f5aa8'} stroke="#9aa4ae" />)}
          {suit(t || '♥', 50, 44, 12, '#cf222e')}
        </>
      );
    case 'piece':
      return <text x="32" y="47" text-anchor="middle" font-size="40" font-family={FONT_SYM} fill={c2} stroke="#000" stroke-width="1">{t}</text>;
    case 'cjk':
      return (
        <>
          <circle cx="32" cy="32" r="20" fill="#f3d9a4" stroke="#8a5a1f" stroke-width="2.5" />
          <text x="32" y="41" text-anchor="middle" font-size="24" font-weight="800" font-family={FONT_CJK} fill={c}>{t}</text>
        </>
      );
    case 'shogi':
      return (
        <>
          <path d="M32 9L46 16L48 54H16L18 16Z" fill="#f3d9a4" stroke="#8a5a1f" stroke-width="2" />
          <text x="32" y="44" text-anchor="middle" font-size="22" font-weight="800" font-family={FONT_CJK} fill="#222">{t}</text>
        </>
      );
    case 'stones':
      return (
        <>
          <path d="M12 20H52M12 32H52M12 44H52M20 12V52M32 12V52M44 12V52" stroke="#5a4520" stroke-width="1.5" />
          <circle cx="20" cy="32" r="6" fill="#111" /><circle cx="32" cy="20" r="6" fill="#f2f2ee" stroke="#999" />
          <circle cx="44" cy="44" r="6" fill="#111" /><circle cx="32" cy="44" r="6" fill="#f2f2ee" stroke="#999" />
        </>
      );
    case 'board': {
      const sq = [];
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) if ((r + q) % 2) sq.push(<rect key={r * 4 + q} x={12 + q * 10} y={12 + r * 10} width="10" height="10" fill="#7a4f2a" />);
      return (
        <>
          <rect x="12" y="12" width="40" height="40" fill="#e8c99a" />{sq}
          <circle cx="27" cy="27" r="4" fill={c} stroke="#000" /><circle cx="37" cy="37" r="4" fill={c2} stroke="#000" />
        </>
      );
    }
    case 'discs':
      return (
        <>
          <rect x="10" y="10" width="44" height="44" rx="4" fill={s.c2 || '#1d5c3a'} />
          {[[24, 24, '#111'], [40, 24, '#eee'], [24, 40, '#eee'], [40, 40, '#111']].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r="7" fill={f as string} stroke="#000" stroke-width=".8" />)}
        </>
      );
    case 'grid4':
      return (
        <>
          <rect x="10" y="12" width="44" height="40" rx="4" fill="#1f6feb" />
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => <circle key={r * 4 + q} cx={16 + q * 10.5} cy={18 + r * 9.5} r="3.6" fill={(r * 4 + q) % 3 === 0 ? '#e5534b' : (r * 4 + q) % 5 === 0 ? '#e3b341' : '#0d1117'} />))}
        </>
      );
    case 'grid': {
      const cells = [];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) cells.push(<rect key={r * 3 + q} x={12 + q * 13.3} y={12 + r * 13.3} width="13.3" height="13.3" fill="none" stroke={c2} stroke-width="1" />);
      return (
        <>
          <rect x="12" y="12" width="40" height="40" fill="none" stroke={c2} stroke-width="2.5" />{cells}
          {t.split('').slice(0, 9).map((ch, i) => <text key={i} x={18.6 + (i % 3) * 13.3} y={23 + Math.floor(i / 3) * 13.3} text-anchor="middle" font-size="10" font-weight="800" font-family={FONT_MONO} fill={c}>{ch === '.' ? '' : ch}</text>)}
        </>
      );
    }
    case 'dice':
      return (
        <>
          <rect x="10" y="16" width="26" height="26" rx="5" fill="#fbfbf8" stroke="#57606a" transform="rotate(-12 23 29)" />
          <rect x="30" y="24" width="26" height="26" rx="5" fill={c} stroke="#000" transform="rotate(10 43 37)" />
          <circle cx="17" cy="23" r="2.4" fill="#1f2328" /><circle cx="23" cy="29" r="2.4" fill="#1f2328" /><circle cx="29" cy="35" r="2.4" fill="#1f2328" />
          <circle cx="38" cy="31" r="2.4" fill="#fff" /><circle cx="48" cy="43" r="2.4" fill="#fff" />
        </>
      );
    case 'tiles': {
      const L = (t || 'ABC').slice(0, 4).split('');
      const w = 44 / L.length;
      return (
        <>
          {L.map((ch, i) => (
            <g key={i}>
              <rect x={10 + i * w + 1} y="22" width={w - 2} height={w - 2} rx="3" fill={s.c2 || '#f3d9a4'} stroke="#8a5a1f" />
              <text x={10 + i * w + w / 2} y={22 + w * 0.68} text-anchor="middle" font-size={w * 0.62} font-weight="800" font-family={FONT_MONO} fill={c}>{ch}</text>
            </g>
          ))}
        </>
      );
    }
    case 'race':
      return (
        <>
          <rect x="26" y="8" width="12" height="48" fill="#fbfbf8" stroke="#888" /><rect x="8" y="26" width="48" height="12" fill="#fbfbf8" stroke="#888" />
          <rect x="8" y="8" width="16" height="16" fill="#e5534b" /><rect x="40" y="8" width="16" height="16" fill="#3fb950" />
          <rect x="8" y="40" width="16" height="16" fill="#4493f8" /><rect x="40" y="40" width="16" height="16" fill="#e3b341" />
          <polygon points="26,26 38,26 32,32" fill="#3fb950" /><polygon points="26,38 38,38 32,32" fill="#4493f8" />
        </>
      );
    case 'text':
      return <text x="32" y={t.length > 3 ? 39 : 43} text-anchor="middle" font-size={t.length > 4 ? 13 : t.length > 3 ? 17 : t.length > 2 ? 21 : 30} font-weight="800" font-family={FONT_MONO} fill={c2}>{t}</text>;
    case 'deva':
      return <text x="32" y="43" text-anchor="middle" font-size="28" font-weight="700" font-family="'Noto Sans Devanagari',sans-serif" fill={c2}>{t}</text>;
    case 'blocks':
      return (
        <>
          {[[16, 36, '#e5534b'], [26, 36, '#e5534b'], [26, 26, '#e5534b'], [36, 36, '#4493f8'], [46, 36, '#4493f8'], [46, 26, '#4493f8'], [46, 16, '#4493f8'], [16, 46, '#3fb950'], [26, 46, '#3fb950'], [36, 46, '#e3b341'], [46, 46, '#e3b341']].map(([x, y, f], i) => (
            <rect key={i} x={(x as number) - 5} y={(y as number) - 5} width="10" height="10" rx="1.5" fill={f as string} stroke="#0d1117" />
          ))}
        </>
      );
    case 'bricks':
      return (
        <>
          {[0, 1, 2].map((r) => [0, 1, 2, 3].map((q) => <rect key={r * 4 + q} x={10 + q * 11} y={12 + r * 7} width="10" height="6" rx="1" fill={['#e5534b', '#e3b341', '#3fb950'][r]} />))}
          <circle cx="36" cy="40" r="3.5" fill="#fff" /><rect x="22" y="49" width="20" height="4" rx="2" fill={c} />
        </>
      );
    case 'snake':
      return (
        <>
          <path d="M14 46 Q14 34 26 34 H38 Q50 34 50 22 Q50 14 42 14" fill="none" stroke={c} stroke-width="7" stroke-linecap="round" />
          <circle cx="42" cy="14" r="5" fill={c} /><circle cx="44" cy="12.5" r="1.4" fill="#000" /><circle cx="18" cy="52" r="3.5" fill="#e5534b" />
        </>
      );
    case 'hex':
      return (
        <>
          {[[32, 20], [21, 32], [43, 32], [32, 44]].map(([x, y], i) => (
            <polygon key={i} points={Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${x + Math.cos(a) * 9.5},${y + Math.sin(a) * 9.5}`; }).join(' ')} fill={[c, '#3fb950', '#e3b341', '#bc8cff'][i]} stroke="#0d1117" stroke-width="1.5" />
          ))}
        </>
      );
    case 'mahjong':
      return (
        <>
          <rect x="16" y="10" width="32" height="44" rx="5" fill="#2f8f5b" /><rect x="14" y="8" width="32" height="44" rx="5" fill="#fbfbf3" stroke="#8a8a7a" />
          <text x="30" y="40" text-anchor="middle" font-size="22" font-weight="800" font-family={FONT_CJK} fill={c}>{t}</text>
        </>
      );
    case 'domino':
      return (
        <>
          <rect x="20" y="8" width="24" height="48" rx="5" fill="#fbfbf8" stroke="#57606a" transform="rotate(20 32 32)" />
          <g transform="rotate(20 32 32)">
            <line x1="22" y1="32" x2="42" y2="32" stroke="#57606a" />
            <circle cx="27" cy="16" r="2.4" fill="#1f2328" /><circle cx="37" cy="24" r="2.4" fill="#1f2328" /><circle cx="32" cy="20" r="2.4" fill="#1f2328" />
            <circle cx="27" cy="40" r="2.4" fill="#1f2328" /><circle cx="37" cy="48" r="2.4" fill="#1f2328" />
          </g>
        </>
      );
    case 'bubbles':
      return (
        <>
          {[[20, 18, '#e5534b'], [32, 18, '#4493f8'], [44, 18, '#3fb950'], [26, 28, '#e3b341'], [38, 28, '#e5534b']].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r="6" fill={f as string} />)}
          <path d="M32 54 L32 40" stroke="#e6edf3" stroke-width="2.5" /><circle cx="32" cy="40" r="6" fill="#bc8cff" />
        </>
      );
    case 'cube':
      return (
        <>
          <polygon points="32,10 52,21 32,32 12,21" fill="#f2f2f2" stroke="#111" />
          <polygon points="12,21 32,32 32,54 12,43" fill="#e5534b" stroke="#111" />
          <polygon points="52,21 32,32 32,54 52,43" fill="#4493f8" stroke="#111" />
          <path d="M18.7 24.7L38.7 13.7M25.3 28.3L45.3 17.3M12 28.3L32 39.3M12 35.7L32 46.7M52 28.3L32 39.3M52 35.7L32 46.7M18.7 24.7V46.7M25.3 28.3V50.3M45.3 24.7V46.7M38.7 28.3V50.3" stroke="#111" stroke-width="1" />
        </>
      );
    case 'road':
      return (
        <>
          <polygon points="28,12 36,12 56,54 8,54" fill="#3d444d" /><path d="M32 16V22M32 28V36M32 42V52" stroke="#fff" stroke-width="2" />
          <circle cx="20" cy="46" r="4" fill={c} /><rect x="16" y="40" width="8" height="6" rx="2" fill={c} />
        </>
      );
    case 'runner':
      return (
        <>
          <polygon points="26,10 38,10 54,54 10,54" fill="#a0522d" /><path d="M22 30H42M17 42H47" stroke="#e3b341" stroke-width="2" />
          <circle cx="32" cy="24" r="4" fill={c} /><path d="M32 28L30 38L26 44M30 38L36 44M31 31L37 34M31 31L25 33" stroke={c} stroke-width="2.5" stroke-linecap="round" />
        </>
      );
    case 'pinball':
      return (
        <>
          <rect x="14" y="8" width="36" height="48" rx="12" fill="#21262d" stroke={c} stroke-width="2" />
          <circle cx="26" cy="22" r="5" fill="#e5534b" /><circle cx="38" cy="22" r="5" fill="#e3b341" /><circle cx="32" cy="32" r="5" fill="#3fb950" />
          <path d="M20 48L29 51M44 48L35 51" stroke="#e6edf3" stroke-width="3" stroke-linecap="round" /><circle cx="34" cy="42" r="2.6" fill="#fff" />
        </>
      );
    case 'gem':
      return (
        <>
          <polygon points="20,18 44,18 54,28 32,54 10,28" fill={c} stroke="#fff" stroke-width="1.2" />
          <path d="M10 28H54M20 18L26 28L32 54L38 28L44 18M26 28L32 18L38 28" stroke="#fff" stroke-width="1" fill="none" opacity=".7" />
        </>
      );
    case 'mine':
      return (
        <>
          {[0, 45, 90, 135].map((a) => <line key={a} x1="32" y1="14" x2="32" y2="50" stroke="#e6edf3" stroke-width="3" transform={`rotate(${a} 32 32)`} />)}
          <circle cx="32" cy="32" r="12" fill="#1f2328" stroke="#e6edf3" stroke-width="2" /><circle cx="28" cy="28" r="3" fill="#fff" />
        </>
      );
    case 'jigsaw':
      return <path d="M14 18H26A5 5 0 1 1 36 18H48V30A5 5 0 1 0 48 40V52H36A5 5 0 1 1 26 52H14V40A5 5 0 1 0 14 30Z" fill={c} stroke="#fff" stroke-width="1.5" />;
    case 'rail':
      return (
        <>
          <path d="M12 46 Q24 14 52 18" fill="none" stroke="#8b949e" stroke-width="9" />
          <path d="M12 46 Q24 14 52 18" fill="none" stroke={c} stroke-width="6" stroke-dasharray="5 2" />
          <circle cx="12" cy="46" r="5" fill="#e6edf3" /><circle cx="52" cy="18" r="5" fill="#e6edf3" />
        </>
      );
    case 'map':
      return (
        <>
          <path d="M10 22Q18 12 28 18T44 14Q54 18 52 30Q46 34 50 44Q38 54 30 46Q20 50 14 42Q8 34 10 22Z" fill={c} stroke="#e6edf3" stroke-width="1.5" />
          <path d="M26 20L30 34L44 30M30 34L22 44" stroke="#0d1117" stroke-width="1.5" fill="none" />
        </>
      );
    case 'hockey':
      return (
        <>
          <rect x="14" y="8" width="36" height="48" rx="6" fill="#cfe8ff" stroke="#58a6ff" /><line x1="14" y1="32" x2="50" y2="32" stroke="#e5534b" stroke-width="1.5" />
          <circle cx="32" cy="18" r="6" fill="#4493f8" /><circle cx="32" cy="46" r="6" fill="#e5534b" /><circle cx="38" cy="32" r="3" fill="#111" />
        </>
      );
    case 'carrom':
      return (
        <>
          <rect x="10" y="10" width="44" height="44" rx="3" fill="#e8c99a" stroke="#7a4f2a" stroke-width="3" />
          {[[13, 13], [51, 13], [13, 51], [51, 51]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill="#222" />)}
          <circle cx="32" cy="32" r="4.5" fill="#db61a2" /><circle cx="25" cy="27" r="3.6" fill="#f5f5f5" stroke="#999" /><circle cx="39" cy="37" r="3.6" fill="#333" /><circle cx="32" cy="46" r="4.8" fill="#58a6ff" />
        </>
      );
    case 'bingo':
      return (
        <>
          <rect x="10" y="10" width="44" height="44" rx="4" fill="#fbfbf8" />
          {[0, 1, 2].map((r) => [0, 1, 2].map((q) => <text key={r * 3 + q} x={18 + q * 14} y={24 + r * 13} text-anchor="middle" font-size="9" font-weight="800" font-family={FONT_MONO} fill="#1f2328">{(r * 3 + q) * 7 + 3}</text>))}
          <circle cx="32" cy="33" r="7" fill={c} opacity=".75" />
        </>
      );
    case 'morris': {
      const sq = (k: number) => <rect key={k} x={12 + k * 7} y={12 + k * 7} width={40 - k * 14} height={40 - k * 14} fill="none" stroke="#e8c99a" stroke-width="2" />;
      const rings = t === '3' ? 0 : t === '6' ? 2 : 3;
      if (!rings) return (
        <>
          <path d="M14 14H50V50H14ZM32 14V50M14 32H50M14 14L50 50M50 14L14 50" stroke="#e8c99a" stroke-width="2" fill="none" />
          <circle cx="14" cy="14" r="5" fill="#111" stroke="#888" /><circle cx="32" cy="32" r="5" fill="#f2f2ee" /><circle cx="50" cy="50" r="5" fill="#111" stroke="#888" /><circle cx="50" cy="14" r="5" fill="#f2f2ee" />
        </>
      );
      return (
        <>
          {Array.from({ length: rings }, (_, k) => sq(k))}
          <path d={`M32 12V${12 + (rings - 1) * 7}M32 52V${52 - (rings - 1) * 7}M12 32H${12 + (rings - 1) * 7}M52 32H${52 - (rings - 1) * 7}`} stroke="#e8c99a" stroke-width="2" />
          {t === '12' && <path d="M12 12L26 26M52 12L38 26M12 52L26 38M52 52L38 38" stroke="#e8c99a" stroke-width="2" />}
          <circle cx="12" cy="12" r="5" fill="#111" stroke="#888" /><circle cx="32" cy="12" r="5" fill="#111" stroke="#888" /><circle cx="52" cy="32" r="5" fill="#f2f2ee" /><circle cx="19" cy="45" r="5" fill="#f2f2ee" />
        </>
      );
    }
    case 'twist':
      return (
        <>
          {[[11, 11], [33, 11], [11, 33], [33, 33]].map(([x, y], i) => <rect key={i} x={x} y={y} width="20" height="20" rx="4" fill="#8e2a25" />)}
          {[[17, 17, '#111'], [27, 17, '#eee'], [39, 27, '#111'], [17, 39, '#eee'], [27, 49, '#111'], [49, 39, '#eee']].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r="3.6" fill={f as string} />)}
          <path d="M44 6a10 10 0 0 1 12 12" stroke="#e6edf3" stroke-width="2" fill="none" /><path d="M56 18l1-6-6 2" fill="#e6edf3" />
        </>
      );
    case 'dots':
      return (
        <>
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => <circle key={r * 4 + q} cx={14 + q * 12} cy={14 + r * 12} r="2.6" fill="#e6edf3" />))}
          <rect x="14" y="14" width="12" height="12" fill="#e5534b" opacity=".6" /><rect x="38" y="26" width="12" height="12" fill="#4493f8" opacity=".6" />
          <path d="M14 14H26V26H14ZM38 26H50V38H38ZM26 38H38" stroke="#e6edf3" stroke-width="2" fill="none" />
        </>
      );
    case 'hexboard':
      return (
        <>
          {[0, 1, 2].map((r) => [0, 1, 2].map((q) => {
            const x = 18 + q * 11 + r * 5.5, y = 20 + r * 9.5;
            const f = (r === 1 && q === 1) || (r === 0 && q === 1) ? '#e5534b' : (r === 2 && q === 0) || (r === 1 && q === 2) ? '#4493f8' : '#e9dcc0';
            return <polygon key={r * 3 + q} points={Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${x + Math.cos(a) * 6},${y + Math.sin(a) * 6}`; }).join(' ')} fill={f} stroke="#0d1117" stroke-width="1" />;
          }))}
          <path d="M12 10H50" stroke="#e5534b" stroke-width="3" /><path d="M10 14L22 46" stroke="#4493f8" stroke-width="3" />
        </>
      );
    case 'pits':
      return (
        <>
          <rect x="6" y="18" width="52" height="28" rx="14" fill="#7a4a24" />
          {[0, 1, 2].map((q) => [0, 1].map((r) => <circle key={q * 2 + r} cx={22 + q * 10} cy={26 + r * 12} r="4.4" fill="#4d2c12" />))}
          <ellipse cx="11.5" cy="32" rx="4" ry="9" fill="#4d2c12" /><ellipse cx="52.5" cy="32" rx="4" ry="9" fill="#4d2c12" />
          {[[21, 25], [23, 27], [32, 38], [42, 25], [52, 30], [52, 34]].map(([x, y], i) => <circle key={'s' + i} cx={x} cy={y} r="1.7" fill={c || '#e8c07a'} />)}
        </>
      );
    case 'star': {
      const pts = Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6 - Math.PI / 2, rr = k % 2 ? 13 : 24; return `${32 + rr * Math.cos(a)},${32 + rr * Math.sin(a)}`; }).join(' ');
      return (
        <>
          <polygon points={pts} fill="#d9b77e" stroke="#8a6a3a" stroke-width="1.5" />
          {[[32, 14, '#e5534b'], [32, 50, '#4493f8'], [17, 23, '#3fb950'], [47, 41, '#e3b341'], [32, 32, '#bc8cff'], [24, 37, '#fff'], [40, 27, '#fff']].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r="3.4" fill={f as string} stroke="#0003" />)}
        </>
      );
    }
    case 'bg':
      return (
        <>
          <rect x="8" y="10" width="48" height="44" rx="4" fill="#1e4d33" stroke="#5a3a1e" stroke-width="3" />
          {[0, 1, 2, 3, 4].map((k) => <polygon key={k} points={`${10 + k * 9},10 ${18 + k * 9},10 ${14 + k * 9},28`} fill={k % 2 ? '#c9a46a' : '#8c3b2a'} />)}
          {[0, 1, 2, 3, 4].map((k) => <polygon key={'b' + k} points={`${10 + k * 9},54 ${18 + k * 9},54 ${14 + k * 9},36`} fill={k % 2 ? '#8c3b2a' : '#c9a46a'} />)}
          <circle cx="14" cy="49" r="4" fill="#f1eadb" /><circle cx="14" cy="41" r="4" fill="#f1eadb" /><circle cx="41" cy="15" r="4" fill="#b3261e" />
        </>
      );
    case 'snakes':
      return (
        <>
          <rect x="10" y="10" width="44" height="44" rx="4" fill="#f6e7c1" />
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => ((r + q) % 2 ? <rect key={r * 4 + q} x={10 + q * 11} y={10 + r * 11} width="11" height="11" fill="#e8f0d8" /> : null)))}
          <path d="M18 46L30 18M26 48L38 20" stroke="#8a5a1f" stroke-width="2.5" />
          {[0, 1, 2, 3].map((k) => <path key={'r' + k} d={`M${20 + k * 3} ${41 - k * 7}L${28 + k * 3} ${43 - k * 7}`} stroke="#8a5a1f" stroke-width="2" />)}
          <path d="M46 16C30 22 54 34 40 48" stroke="#2da44e" stroke-width="4.5" fill="none" stroke-linecap="round" /><circle cx="46" cy="16" r="3.6" fill="#2da44e" />
        </>
      );
    case 'cross':
      return (
        <>
          <rect x="26" y="6" width="12" height="52" fill="#f1dfb8" stroke="#8a5a33" /><rect x="6" y="26" width="52" height="12" fill="#f1dfb8" stroke="#8a5a33" />
          <rect x="26" y="26" width="12" height="12" fill="#c98f4f" />
          <circle cx="32" cy="50" r="3.4" fill="#d73a2f" /><circle cx="50" cy="32" r="3.4" fill="#2f9a4a" /><circle cx="32" cy="14" r="3.4" fill="#e3b341" /><circle cx="14" cy="32" r="3.4" fill="#2b2b2b" />
        </>
      );
    case 'grid5':
      return (
        <>
          <rect x="9" y="9" width="46" height="46" fill="#f3e4c6" stroke="#6e4a2a" stroke-width="2" />
          {[1, 2, 3, 4].map((k) => <path key={k} d={`M${9 + k * 9.2} 9V55M9 ${9 + k * 9.2}H55`} stroke="#6e4a2a" stroke-width="1" />)}
          <path d="M28 46l8 8M36 46l-8 8M28 9l8 8M36 9l-8 8M9 28l8 8M17 28l-8 8M46 28l8 8M54 28l-8 8M28 28l8 8M36 28l-8 8" stroke="#a4683f" stroke-width="1.4" />
          {[[22, 50, '#e5534b'], [50, 22, '#3fb950'], [41, 14, '#e3b341'], [14, 41, '#4493f8']].map(([x, y, f], i) => <circle key={'p' + i} cx={x as number} cy={y as number} r="3.6" fill={f as string} stroke="#0006" />)}
        </>
      );
    case 'sea':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="6" fill="#1b5e86" />
          {[1, 2, 3].map((k) => <path key={k} d={`M8 ${8 + k * 12}H56M${8 + k * 12} 8V56`} stroke="#0b3d5c" stroke-width="1.5" />)}
          <rect x="11" y="23" width="34" height="8" rx="4" fill="#a8b3bd" /><circle cx="49" cy="15" r="4" fill="#e5534b" /><circle cx="27" cy="45" r="2.5" fill="#8fb9d6" />
        </>
      );
    case 'pegs':
      return (
        <>
          <rect x="10" y="8" width="44" height="48" rx="6" fill="#3a2a1a" />
          {[0, 1, 2].map((r) => [0, 1, 2, 3].map((q) => <circle key={r * 4 + q} cx={18 + q * 9} cy={18 + r * 14} r="3.6" fill={['#e5534b', '#3fb950', '#4493f8', '#e3b341', '#bc8cff', '#f0883e'][(r * 3 + q * 2) % 6]} />))}
          {[0, 1, 2].map((r) => <circle key={'k' + r} cx="51" cy={18 + r * 14} r="2" fill={r ? '#f4f4f0' : '#111'} />)}
        </>
      );
    case 'towers':
      return (
        <>
          <rect x="8" y="40" width="48" height="12" rx="3" fill="#5d8a46" />
          <rect x="12" y="30" width="16" height="10" fill="#e9e4d8" stroke="#8f8672" /><rect x="34" y="22" width="18" height="18" fill="#d3ccbb" stroke="#8f8672" />
          <rect x="37" y="14" width="12" height="8" fill="#bdb5a2" stroke="#8f8672" /><path d="M37 14a6 6 0 0 1 12 0Z" fill="#1f6feb" />
          <circle cx="20" cy="24" r="5" fill="#e5534b" stroke="#000" />
        </>
      );
    case 'walls':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="5" fill="#4a2f1a" />
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((q) => <rect key={r * 4 + q} x={11 + q * 11.3} y={11 + r * 11.3} width="9" height="9" rx="1.5" fill="#c69a6d" />))}
          <rect x="10" y="30.5" width="22" height="2.6" fill="#f0e2c6" /><rect x="42.6" y="11" width="2.6" height="22" fill="#f0e2c6" />
          <circle cx="37.5" cy="49" r="3.5" fill="#e5534b" /><circle cx="26" cy="15" r="3.5" fill="#4493f8" />
        </>
      );
    case 'ranks':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="5" fill="#3e6b35" /><rect x="20" y="28" width="10" height="8" fill="#2d6fa3" /><rect x="36" y="28" width="10" height="8" fill="#2d6fa3" />
          <rect x="12" y="40" width="12" height="12" rx="2" fill="#c0392b" /><text x="18" y="50" text-anchor="middle" font-size="9" font-weight="800" font-family={FONT_MONO} fill="#fff">9</text>
          <rect x="40" y="12" width="12" height="12" rx="2" fill="#2c6fbb" /><rect x="26" y="40" width="12" height="12" rx="2" fill="#c0392b" /><text x="32" y="50" text-anchor="middle" font-size="9" font-weight="800" font-family={FONT_MONO} fill="#fff">F</text>
        </>
      );
    case 'polyo':
      return (
        <>
          {[[10, 10, '#4493f8'], [19, 10, '#4493f8'], [10, 19, '#4493f8'], [28, 19, '#e3b341'], [37, 19, '#e3b341'], [37, 28, '#e3b341'], [19, 37, '#e5534b'], [28, 37, '#e5534b'], [28, 46, '#e5534b'], [46, 37, '#3fb950'], [46, 46, '#3fb950'], [10, 46, '#3fb950']].map(([x, y, f], i) => <rect key={i} x={x as number} y={y as number} width="8" height="8" rx="1.5" fill={f as string} />)}
        </>
      );
    case 'shapes':
      return (
        <>
          {[[10, 10], [33, 10], [10, 33], [33, 33]].map(([x, y], i) => <rect key={i} x={x} y={y} width="21" height="21" rx="4" fill="#0d1117" stroke="#30363d" />)}
          <circle cx="20.5" cy="20.5" r="6.5" fill="#e5534b" /><rect x="37" y="14" width="13" height="13" fill="#e5534b" />
          <path d="M20.5 36L27 43.5L20.5 51L14 43.5Z" fill="#3fb950" /><path d="M43.5 36l2.2 5.3 5.3 2.2-5.3 2.2-2.2 5.3-2.2-5.3-5.3-2.2 5.3-2.2Z" fill="#4493f8" />
        </>
      );
    case 'rangoli':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="5" fill="#161b22" />
          {[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((q) => <rect key={r * 5 + q} x={11 + q * 9} y={11 + r * 9} width="7.4" height="7.4" rx="1.6" fill={['#1f6feb', '#e3b341', '#e5534b', '#6e7681', '#3fb950'][(q - r + 5) % 5]} opacity={(r * 7 + q * 3) % 4 ? 0.25 : 1} />))}
        </>
      );
    case 'kingdom':
      return (
        <>
          <rect x="8" y="8" width="24" height="24" fill="#7fb24f" /><rect x="32" y="8" width="24" height="24" fill="#7fb24f" /><rect x="8" y="32" width="24" height="24" fill="#7fb24f" /><rect x="32" y="32" width="24" height="24" fill="#7fb24f" />
          <path d="M8 8H32Q20 18 8 32Z" fill="#c98a4b" stroke="#6b4421" stroke-width="1.5" /><path d="M8 44H56" stroke="#f3ead2" stroke-width="4" /><path d="M44 32V56" stroke="#f3ead2" stroke-width="4" />
          <rect x="37" y="13" width="14" height="11" fill="#efe6d2" /><path d="M35 14L44 6L53 14Z" fill="#b3261e" />
          <path d="M18 48l-3 6h3l2-3 2 3h3l-3-6 4-1-2-3-4 1 1-4a3 3 0 1 0-4 0l1 4-4-1-2 3Z" fill="#e5534b" stroke="#000" stroke-width=".6" />
        </>
      );
    case 'bugs':
      return (
        <>
          {[[32, 18, '#f2ead8', 'Q', '#e3b341'], [21, 37, '#2d2a26', 'A', '#4493f8'], [43, 37, '#f2ead8', 'B', '#a371f7']].map(([x, y, f, t2, col], i) => (
            <g key={i}>
              <polygon points={Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${(x as number) + Math.cos(a) * 11.5},${(y as number) + Math.sin(a) * 11.5}`; }).join(' ')} fill={f as string} stroke="#000" stroke-width="1.5" />
              <circle cx={x as number} cy={y as number} r="6" fill={col as string} />
              <text x={x as number} y={(y as number) + 3.5} text-anchor="middle" font-size="8" font-weight="900" font-family={FONT_MONO} fill="#0d1117">{t2 as string}</text>
            </g>
          ))}
        </>
      );
    case 'chip':
      return (
        <>
          <circle cx="32" cy="32" r="23" fill={c} />
          <circle cx="32" cy="32" r="23" fill="none" stroke="#fbfbf8" stroke-width="6" stroke-dasharray="9 9.06" />
          <circle cx="32" cy="32" r="15.5" fill="#0d1117" stroke="#fbfbf8" stroke-width="1.5" stroke-dasharray="3 2" />
          <text x="32" y={t.length > 2 ? 36 : 38} text-anchor="middle" font-size={t.length > 2 ? 11 : 16} font-weight="800" font-family={FONT_MONO} fill="#fbfbf8">{t}</text>
        </>
      );
    case 'hanoi': {
      const cols = ['#e5534b', '#e3b341', '#3fb950', '#4493f8'];
      return (
        <>
          <rect x="7" y="48" width="50" height="6" rx="2" fill="#9a7550" />
          {[16, 32, 48].map((x) => <rect key={x} x={x - 1.5} y="18" width="3" height="31" rx="1.5" fill="#c4a57f" />)}
          {[0, 1, 2, 3].map((k) => <rect key={k} x={16 - 12 + k * 2.4} y={42 - k * 6.4} width={24 - k * 4.8} height="5.6" rx="2.8" fill={cols[k]} stroke="#0d1117" stroke-width=".8" />)}
          <rect x="44" y="42" width="8" height="5.6" rx="2.8" fill="#bc8cff" stroke="#0d1117" stroke-width=".8" />
        </>
      );
    }
    case 'lights':
      return (
        <>
          {[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((q) => { const on = [1, 5, 6, 7, 11, 13, 17, 18, 23].includes(r * 5 + q); return <rect key={r * 5 + q} x={10 + q * 9} y={10 + r * 9} width="7.4" height="7.4" rx="1.8" fill={on ? '#e3b341' : '#0d1117'} stroke={on ? '#fff1b8' : '#30363d'} stroke-width=".8" />; }))}
        </>
      );
    case 'magic':
      return (
        <>
          {[2, 7, 6, 9, 5, 1, 4, 3, 8].map((v, i) => <g key={i}><rect x={11 + (i % 3) * 13.6} y={11 + Math.floor(i / 3) * 13.6} width="12.4" height="12.4" rx="2" fill="#21262d" stroke="#444c56" stroke-width=".8" /><text x={17.2 + (i % 3) * 13.6} y={20.6 + Math.floor(i / 3) * 13.6} text-anchor="middle" font-size="8.5" font-weight="800" font-family={FONT_MONO} fill={c2}>{v}</text></g>)}
          <path d="M10 10L54 54" stroke={c} stroke-width="1.2" opacity=".7" stroke-dasharray="2 2" />
        </>
      );
    case 'slide':
      return (
        <>
          <rect x="9" y="9" width="46" height="46" rx="5" fill="#0d1117" stroke="#30363d" />
          {[1, 2, 3, 4, 5, 6, 7, 8, 0].map((v, i) => v ? <g key={i}><rect x={11 + (i % 3) * 14.3} y={11 + Math.floor(i / 3) * 14.3} width="13" height="13" rx="2.4" fill={i === 7 ? '#1f6feb' : '#2d333b'} stroke="#444c56" stroke-width=".8" /><text x={17.5 + (i % 3) * 14.3} y={21 + Math.floor(i / 3) * 14.3} text-anchor="middle" font-size="8" font-weight="800" font-family={FONT_MONO} fill={c2}>{v}</text></g> : null)}
        </>
      );
    case 'pegsol': {
      const holes: [number, number][] = [];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 7; q++) if ((r >= 2 && r <= 4) || (q >= 2 && q <= 4)) holes.push([r, q]);
      return (
        <>
          <circle cx="32" cy="32" r="25" fill="#5c3d24" />
          {holes.map(([r, q]) => <circle key={r * 7 + q} cx={14 + q * 6} cy={14 + r * 6} r={r === 3 && q === 3 ? 1.4 : 2.4} fill={r === 3 && q === 3 ? '#1a0f07' : '#58a6ff'} />)}
        </>
      );
    }
    case 'nono': {
      const pic = ['..x..', '.xxx.', 'xxxxx', '.x.x.', '.x.x.'];
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="5" fill="#161b22" />
          {['1', '3', '5', '1 1', '1 1'].map((t2, r) => <text key={'r' + r} x="23" y={30.5 + r * 5.6} text-anchor="end" font-size="4.4" font-weight="700" font-family={FONT_MONO} fill="#8b949e">{t2}</text>)}
          {['1', '4', '3', '4', '1'].map((t2, q) => <text key={'q' + q} x={27.8 + q * 5.6} y="24" text-anchor="middle" font-size="4.4" font-weight="700" font-family={FONT_MONO} fill="#8b949e">{t2}</text>)}
          {pic.map((row, r) => row.split('').map((ch, q) => <rect key={r * 5 + q} x={25.2 + q * 5.6} y={26.6 + r * 5.6} width="5" height="5" rx=".8" fill={ch === 'x' ? c : '#0d1117'} stroke="#30363d" stroke-width=".4" />))}
        </>
      );
    }
    case 'kakuro': {
      const blk = [0, 1, 2, 3, 4, 8, 12, 15];
      const sums: Record<number, [string, string]> = { 1: ['', '11'], 2: ['', '18'], 3: ['', '9'], 4: ['6', ''], 8: ['18', ''], 12: ['14', ''] };
      return (
        <>
          {[...Array(16).keys()].map((i) => { const x = 10 + (i % 4) * 11, y = 10 + Math.floor(i / 4) * 11, b = blk.includes(i), sm = sums[i]; return (
            <g key={i}>
              <rect x={x} y={y} width="10.4" height="10.4" rx="1" fill={b ? '#21262d' : '#0d1117'} stroke="#30363d" stroke-width=".6" />
              {b && sm && <path d={`M${x + .6} ${y + .6}L${x + 9.8} ${y + 9.8}`} stroke="#545d68" stroke-width=".6" />}
              {b && sm && sm[0] && <text x={x + 7.4} y={y + 4.6} text-anchor="middle" font-size="3.6" font-weight="700" font-family={FONT_MONO} fill={c}>{sm[0]}</text>}
              {b && sm && sm[1] && <text x={x + 3.2} y={y + 9.4} text-anchor="middle" font-size="3.6" font-weight="700" font-family={FONT_MONO} fill={c}>{sm[1]}</text>}
            </g>); })}
          {[[5, '1'], [6, '3'], [9, '2'], [10, '9'], [13, '8']].map(([i, d]) => <text key={'d' + i} x={15.2 + (+i % 4) * 11} y={18.4 + Math.floor(+i / 4) * 11} text-anchor="middle" font-size="7" font-weight="800" font-family={FONT_MONO} fill={c2}>{d}</text>)}
        </>
      );
    }
    case 't2048':
      return (
        <>
          <rect x="9" y="9" width="46" height="46" rx="6" fill="#161b22" />
          {[[2, '#30363d'], [4, '#3d444d'], [8, '#9e6a03'], [16, '#bd561d'], [32, '#da3633'], [64, '#e5534b'], [128, '#d29922'], [2048, '#a371f7'], [512, '#3fb950']].map(([v, col], i) => (
            <g key={i}><rect x={11 + (i % 3) * 14.3} y={11 + Math.floor(i / 3) * 14.3} width="13" height="13" rx="2.4" fill={col as string} />
              <text x={17.5 + (i % 3) * 14.3} y={19.6 + Math.floor(i / 3) * 14.3} text-anchor="middle" font-size={String(v).length > 2 ? 4.6 : 6.5} font-weight="800" font-family={FONT_MONO} fill="#fff">{v}</text></g>
          ))}
        </>
      );
    case 'xword': case 'hxword': {
      const hi = s.m === 'hxword', pat = ['##.##', '#.#.#', '#####', '#.#..', '###..'];
      const ch = hi ? ['क', 'म', '', 'ल', 'घ', '', 'र', '', 'ता', '', 'ना', 'दी', 'ज', 'ल', 'प', '', 'की', '', '', '', 'या', 'द', 'व', '', ''] : ['C', 'A', '', 'T', 'O', 'L', '', 'R', '', 'W', 'E', 'X', 'I', 'S', 'T', 'A', '', 'L', '', '', 'P', 'E', 'N', '', ''];
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="4" fill="#0d1117" />
          {pat.join('').split('').map((x, i) => x === '#' ? <g key={i}><rect x={9.5 + (i % 5) * 9} y={9.5 + Math.floor(i / 5) * 9} width="8.4" height="8.4" fill="#e6edf3" /><text x={13.7 + (i % 5) * 9} y={16.4 + Math.floor(i / 5) * 9} text-anchor="middle" font-size={hi ? 5.4 : 6.4} font-weight="800" font-family={hi ? "'Noto Sans Devanagari',sans-serif" : FONT_MONO} fill="#0d1117">{ch[i]}</text></g> : null)}
          <rect x="9.5" y="9.5" width="8.4" height="8.4" fill="#ffd33d" opacity=".6" />
        </>
      );
    }
    case 'wguess': {
      const rows = [['W', 'O', 'R', 'D', 'S'], ['S', 'W', 'O', 'R', 'E'], ['', '', '', '', '']];
      const col = [['#30363d', '#bb8009', '#30363d', '#30363d', '#bb8009'], ['#2ea043', '#2ea043', '#2ea043', '#2ea043', '#2ea043']];
      return (
        <>
          {rows.map((r, y) => r.map((l, x) => <g key={y * 5 + x}><rect x={8.5 + x * 9.6} y={16 + y * 11} width="8.6" height="9.6" rx="1.4" fill={y < 2 ? col[y][x] : 'none'} stroke={y < 2 ? 'none' : '#484f58'} stroke-width=".8" />
            <text x={12.8 + x * 9.6} y={23.2 + y * 11} text-anchor="middle" font-size="6.4" font-weight="800" font-family={FONT_MONO} fill="#fff">{y === 1 ? 'GREAT'[x] : l}</text></g>))}
        </>
      );
    }
    case 'knots':
      return (
        <>
          {['L', 'K', 'O', 'T', 'N'].map((l, i) => <g key={i}><rect x={8 + i * 10} y="14" width="9" height="11" rx="2" fill="#d29922" /><text x={12.5 + i * 10} y="22.6" text-anchor="middle" font-size="7.4" font-weight="800" font-family={FONT_MONO} fill="#0d1117">{l}</text></g>)}
          {['K', 'N', 'O', 'T', 'S'].map((l, i) => <g key={'s' + i}><rect x={8 + i * 10} y="34" width="9" height="11" rx={i === 1 || i === 3 ? 4.5 : 2} fill="none" stroke={i === 1 || i === 3 ? '#d29922' : '#8b949e'} stroke-width="1.2" /><text x={12.5 + i * 10} y="42.6" text-anchor="middle" font-size="7.4" font-weight="800" font-family={FONT_MONO} fill={c2}>{i < 3 ? l : ''}</text></g>)}
        </>
      );
    case 'wsearch': {
      const L = 'TIGERAXMOQNLIONRBPVEDOGUH';
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="5" fill="#161b22" />
          <line x1="14" y1="14" x2="50" y2="14" stroke="#3fb950" stroke-width="7" stroke-linecap="round" opacity=".45" />
          <line x1="14" y1="23" x2="41" y2="50" stroke="#58a6ff" stroke-width="7" stroke-linecap="round" opacity=".45" />
          {L.split('').map((l, i) => <text key={i} x={14 + (i % 5) * 9} y={16.6 + Math.floor(i / 5) * 9} text-anchor="middle" font-size="6.8" font-weight="700" font-family={FONT_MONO} fill="#e6edf3">{l}</text>)}
        </>
      );
    }
    case 'hang':
      return (
        <>
          <g stroke="#8b949e" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M12 52H34M18 52V12H40V18" /></g>
          <g stroke="#e6edf3" stroke-width="2.2" stroke-linecap="round" fill="none"><circle cx="40" cy="23" r="5" /><path d="M40 28V40M40 31L34 36M40 31L46 36M40 40L35 48M40 40L45 48" /></g>
          {[0, 1, 2, 3].map((i) => <line key={i} x1={36 + i * 6} y1="56" x2={40 + i * 6} y2="56" stroke="#8b949e" stroke-width="1.6" />)}
        </>
      );
    case 'crypto':
      return (
        <>
          {['Q', 'X', 'Z', 'B'].map((l, i) => <g key={i}><text x={13 + i * 12.6} y="30" text-anchor="middle" font-size="11" font-weight="800" font-family={FONT_MONO} fill={i < 2 ? '#d29922' : c2}>{'CODE'[i]}</text><line x1={8 + i * 12.6} y1="34" x2={18 + i * 12.6} y2="34" stroke="#8b949e" stroke-width="1.2" /><text x={13 + i * 12.6} y="42" text-anchor="middle" font-size="6.4" font-family={FONT_MONO} fill="#8b949e">{l}</text></g>)}
        </>
      );
    case 'wtiles':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="5" fill="#3b2f22" />
          {[[1, 1, '#b62324'], [3, 3, '#1158c7'], [1, 3, '#1b7c83'], [3, 1, '#a8326e']].map(([x, y, col], i) => <rect key={'p' + i} x={9 + (x as number) * 11.6} y={9 + (y as number) * 11.6} width="10.6" height="10.6" rx="1.5" fill={col as string} />)}
          {[['W', 0, 2], ['O', 1, 2], ['R', 2, 2], ['D', 3, 2], ['A', 2, 0], ['T', 2, 1]].map(([l, x, y], i) => (
            <g key={i}><rect x={9 + (x as number) * 11.6} y={9 + (y as number) * 11.6} width="10.6" height="10.6" rx="1.5" fill="#f3e2bf" /><text x={14.3 + (x as number) * 11.6} y={17.4 + (y as number) * 11.6} text-anchor="middle" font-size="7.6" font-weight="800" font-family={FONT_MONO} fill="#24292f">{l}</text></g>
          ))}
        </>
      );
    case 'mithai':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="8" fill="#3a2a1a" />
          <circle cx="22" cy="22" r="9" fill="#f0a020" /><circle cx="19" cy="19" r="2.4" fill="#ffd27a" opacity=".8" />
          {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={22 + Math.cos(k) * 5} cy={22 + Math.sin(k * 1.7) * 5} r="1" fill="#a05000" opacity=".6" />)}
          <path d="M42 22m-7 0a7 7 0 1 0 14 0a5 5 0 1 0 -10 0a3 3 0 1 0 6 0" fill="none" stroke="#ff8c1a" stroke-width="2.6" stroke-linecap="round" />
          <rect x="15" y="35" width="13" height="13" rx="2" fill="#7cc47a" transform="rotate(45 21.5 41.5)" /><rect x="18.5" y="38.5" width="6" height="6" fill="#e8eef2" transform="rotate(45 21.5 41.5)" />
          <circle cx="42" cy="42" r="8" fill="#5a2410" /><ellipse cx="39.5" cy="39" rx="2.6" ry="1.3" fill="#fff" opacity=".5" />
        </>
      );
    case 'mutant':
      return (
        <g shape-rendering="crispEdges">
          <rect x="7" y="7" width="50" height="50" rx="5" fill="#0000aa" />
          {[[8, 22, 9], [18, 16, 8], [27, 26, 7], [35, 12, 10], [46, 20, 10]].map(([x, y, w], i) => <rect key={i} x={x} y={y} width={w} height={46 - y} fill="#000" />)}
          {[[10, 26], [20, 20], [21, 28], [37, 16], [40, 24], [48, 24], [51, 32], [29, 30]].map(([x, y], i) => <rect key={'w' + i} x={x} y={y} width="2" height="2" fill="#ffff55" />)}
          <rect x="7" y="46" width="50" height="11" fill="#aa0000" /><rect x="7" y="46" width="50" height="2" fill="#aaaaaa" />
          <rect x="15" y="31" width="5" height="2" fill="#aa0000" /><rect x="15" y="33" width="5" height="4" fill="#ffbb88" /><rect x="16" y="34" width="4" height="1" fill="#000" />
          <rect x="14" y="37" width="6" height="5" fill="#0000aa" stroke="#5555ff" stroke-width=".6" /><rect x="15" y="42" width="2" height="4" fill="#555" /><rect x="18" y="42" width="2" height="4" fill="#555" />
          <rect x="19" y="38" width="7" height="2" fill="#555" /><rect x="29" y="38.5" width="5" height="1.5" fill="#ffff55" />
          <rect x="38" y="38" width="14" height="8" rx="3" fill="#aa00aa" /><rect x="40" y="36" width="9" height="3" rx="1.5" fill="#ff55ff" />
          <rect x="39" y="31" width="1.5" height="6" fill="#aa00aa" /><rect x="42" y="30" width="1.5" height="7" fill="#aa00aa" />
          <rect x="38" y="29.5" width="3" height="3" fill="#ffff55" /><rect x="41.5" y="28.5" width="3" height="3" fill="#ffff55" />
        </g>
      );
    case 'jets':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#e4572e" />
          {Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2, b = a + 0.35; return <path key={i} d={`M32 34L${32 + Math.cos(a) * 44} ${34 + Math.sin(a) * 44}L${32 + Math.cos(b) * 44} ${34 + Math.sin(b) * 44}Z`} fill="#f7b538" clip-path="inset(0)" opacity=".85" />; })}
          <path d="M0 0H64V64H0Z M13 7H51Q57 7 57 13V51Q57 57 51 57H13Q7 57 7 51V13Q7 7 13 7Z" fill="#21262d" fill-rule="evenodd" />
          {[[17, 47, 4], [13, 52, 3], [22, 51, 3]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" stroke="#1d1128" stroke-width="1" />)}
          <g stroke="#1d1128" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" transform="rotate(-9 33 32)">
            <rect x="14" y="25" width="8" height="14" rx="3" fill="#8c96a5" /><path d="M14 39h8l2 5H12z" fill="#3b3148" />
            <path d="M29 44h7v5h-9zM38 44h7l2 5h-9z" fill="#ffd166" />
            <path d="M22 28h25v9q0 8-8 8H30q-8 0-8-8z" fill="#d7263d" /><path d="M23 27q1-9 11.500-9t11.500 9z" fill="#dfe7ee" /><rect x="21" y="25.500" width="27" height="3.500" rx="1.700" fill="#c3ced8" />
            <path d="M32 18v-3h5v3z" fill="#ffd166" /><circle cx="37" cy="25" r="4.300" fill="#fff" /><circle cx="44" cy="25" r="4.100" fill="#fff" />
            <path d="M31 34h20v4.500H37l-1.500 5h-3.500z" fill="#2a9d8f" /><rect x="51" y="34.700" width="5" height="3" fill="#e2a72e" />
          </g>
          <circle cx="37.500" cy="24" r="2" fill="#1d1128" /><circle cx="44.500" cy="23" r="2" fill="#1d1128" />
        </>
      );
    case 'shmup':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#050a1e" />
          {[[14, 14], [46, 12], [22, 30], [50, 34], [12, 44], [38, 22], [30, 48]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 0.7 : 1.1} fill="#c9d1ff" />)}
          <ellipse cx="25" cy="16" rx="6" ry="2.6" fill="rgba(200,240,255,.55)" transform="rotate(-20 25 16)" /><ellipse cx="39" cy="16" rx="6" ry="2.6" fill="rgba(200,240,255,.55)" transform="rotate(20 39 16)" />
          <ellipse cx="32" cy="13" rx="4" ry="6" fill="#ffd23f" /><rect x="28" y="10" width="8" height="1.6" fill="#1a1208" /><rect x="28" y="13.5" width="8" height="1.6" fill="#1a1208" />
          <circle cx="32" cy="21" r="3.4" fill="#ffb000" /><circle cx="30.6" cy="21.6" r="1" fill="#ff3355" /><circle cx="33.4" cy="21.6" r="1" fill="#ff3355" />
          <rect x="30.5" y="28" width="1.4" height="7" fill="#fffbe6" /><rect x="33.5" y="31" width="1.4" height="7" fill="#fffbe6" />
          <path d="M32 38 L42 50 L36 49 L32 52 L28 49 L22 50 Z" fill="#4f8ff7" /><path d="M32 37 L35 47 L32 50 L29 47 Z" fill="#eef3f8" /><ellipse cx="32" cy="43" rx="1.3" ry="2.6" fill="#1d8fd1" />
          <path d="M29.5 51 L31 56 L32.5 51 Z M31.5 51 L33 56 L34.5 51 Z" fill="#ff9f1c" />
        </>
      );
    case 'racer':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#3e8c38" />
          <path d="M18 50 C10 36 12 18 26 14 C40 10 54 18 50 32 C47 42 34 38 30 46 C27 52 22 54 18 50Z" fill="none" stroke="#f2f2f2" stroke-width="12" stroke-linejoin="round" />
          <path d="M18 50 C10 36 12 18 26 14 C40 10 54 18 50 32 C47 42 34 38 30 46 C27 52 22 54 18 50Z" fill="none" stroke="#d63a3a" stroke-width="12" stroke-dasharray="3 3" />
          <path d="M18 50 C10 36 12 18 26 14 C40 10 54 18 50 32 C47 42 34 38 30 46 C27 52 22 54 18 50Z" fill="none" stroke="#4a4d53" stroke-width="9" />
          <g transform="translate(37 14) rotate(12)"><rect x="-6" y="-3.4" width="12" height="6.8" rx="2" fill="#e5534b" /><rect x="0.5" y="-2.6" width="2.5" height="5.2" fill="#16202c" /></g>
          <g transform="translate(16 32) rotate(-80)"><rect x="-6" y="-3.4" width="12" height="6.8" rx="2" fill="#58a6ff" /><rect x="0.5" y="-2.6" width="2.5" height="5.2" fill="#16202c" /></g>
        </>
      );
    case 'football':
      return (
        <>
          <rect x="7" y="12" width="50" height="40" rx="3" fill="#2f8a3a" />
          <rect x="7" y="12" width="50" height="40" rx="3" fill="none" stroke="#fff" stroke-width="1.6" />
          <path d="M32 12V52" stroke="#fff" stroke-width="1.4" /><circle cx="32" cy="32" r="7" fill="none" stroke="#fff" stroke-width="1.4" />
          <rect x="4" y="25" width="4" height="14" fill="none" stroke="#fff" stroke-width="1.4" /><rect x="56" y="25" width="4" height="14" fill="none" stroke="#fff" stroke-width="1.4" />
          <circle cx="22" cy="24" r="3.4" fill="#2f6fda" /><circle cx="42" cy="40" r="3.4" fill="#d93a3a" /><circle cx="44" cy="22" r="3.4" fill="#d93a3a" />
          <circle cx="29" cy="37" r="4.2" fill="#fff" /><circle cx="29" cy="37" r="1.5" fill="#1f2328" />
        </>
      );
    case 'badminton':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#1b2338" />
          <rect x="7" y="44" width="50" height="13" fill="#2f7d4a" /><rect x="31" y="30" width="2" height="14" fill="#e6edf3" />
          <path d="M31 30h2" stroke="#fff" stroke-width="2" />
          <g transform="translate(40 18) rotate(35)"><path d="M0 -3 L-9 -6 L-9 6 L0 3Z" fill="#fff" stroke="#8b949e" stroke-width=".8" /><circle cx="1" cy="0" r="3.2" fill="#f5f0e6" stroke="#b09060" stroke-width=".8" /></g>
          <g transform="translate(19 30) rotate(-30)"><rect x="-1" y="0" width="2" height="12" fill="#30363d" /><ellipse cx="0" cy="-6" rx="5" ry="7" fill="rgba(255,255,255,.15)" stroke="#e3b341" stroke-width="1.6" /></g>
        </>
      );
    case 'volley':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#5aa9e6" />
          <rect x="7" y="36" width="50" height="8" fill="#1d6fa3" /><rect x="7" y="44" width="50" height="13" fill="#f1d79a" />
          <circle cx="48" cy="16" r="5" fill="#fff6c2" />
          <rect x="31" y="26" width="2" height="22" fill="#e6edf3" /><rect x="29" y="26" width="6" height="7" fill="rgba(20,25,30,.35)" stroke="#fff" stroke-width=".8" />
          <circle cx="22" cy="20" r="6" fill="#f7f3e8" /><path d="M18 16 Q22 20 18 25" stroke="#f2cc0c" stroke-width="2.4" fill="none" /><path d="M26 15 Q22 20 26 25" stroke="#2f6fda" stroke-width="2.4" fill="none" />
        </>
      );
    case 'tennis':
      return (
        <>
          <path d="M20 10 H44 L56 54 H8 Z" fill="#2f5f9e" stroke="#f4f6f8" stroke-width="1.6" />
          <path d="M24 10 L13 54 M40 10 L51 54 M16 40 H48 M22 20 H42 M32 20 V40" stroke="#f4f6f8" stroke-width="1.2" fill="none" />
          <path d="M11 29 H53" stroke="#e6edf3" stroke-width="2.4" /><path d="M11 29 H53 V32 H11Z" fill="rgba(15,20,25,.4)" />
          <circle cx="40" cy="22" r="3.6" fill="#d4e157" stroke="#9fb51c" stroke-width=".8" />
        </>
      );
    case 'hoops':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#1a2030" />
          <rect x="7" y="46" width="50" height="11" fill="#c8935a" />
          <rect x="42" y="12" width="3" height="20" fill="#e6edf3" /><path d="M30 22 H42" stroke="#f0883e" stroke-width="2.4" />
          <path d="M31 22 L33 30 M36 22 V30 M41 22 L39 30 M32 26 H40" stroke="#fff" stroke-width="1" />
          <circle cx="22" cy="20" r="6.5" fill="#e07b2a" /><path d="M15.5 20 H28.5 M22 13.5 V26.5" stroke="#3b1a05" stroke-width="1" /><path d="M17 15 Q22 20 17 25 M27 15 Q22 20 27 25" stroke="#3b1a05" stroke-width="1" fill="none" />
        </>
      );
    case 'kayak':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#3f7d3a" />
          <path d="M22 7 C14 22 30 32 22 57 H42 C50 32 34 22 42 7Z" fill="#1d5f73" />
          <path d="M26 16 l3 5 M36 26 l2 6 M28 40 l3 5" stroke="rgba(255,255,255,.7)" stroke-width="1.4" stroke-linecap="round" />
          <circle cx="38" cy="18" r="1.8" fill="#2da44e" /><circle cx="44" cy="18" r="1.8" fill="#2da44e" /><path d="M36 18 H46" stroke="#111" stroke-width=".8" />
          <g transform="translate(31 34) rotate(18)"><path d="M0 -10 Q3 0 0 10 Q-3 0 0 -10Z" fill="#e5534b" /><path d="M-9 -2 L9 2" stroke="#30363d" stroke-width="1.4" /><ellipse cx="-9" cy="-2" rx="1.4" ry="2.6" fill="#e3b341" /><ellipse cx="9" cy="2" rx="1.4" ry="2.6" fill="#e3b341" /><circle cx="0" cy="0" r="2" fill="#ffd33d" /></g>
        </>
      );
    case 'para':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#3d7cc9" />
          <path d="M7 46 L18 33 L26 39 L38 24 L48 34 L57 28 V57 H7Z" fill="#2f5a3a" /><path d="M38 24 L42 29 L35 29Z" fill="#f0f6fc" />
          <ellipse cx="44" cy="15" rx="8" ry="3.4" fill="#fff" opacity=".9" /><ellipse cx="38" cy="16" rx="5" ry="2.6" fill="#fff" opacity=".9" />
          <path d="M15 22 Q27 12 39 22 L37 24 Q27 16 17 24Z" fill="#f0883e" /><path d="M21 17.5 Q27 15 33 17.5" stroke="#fff" stroke-width="1.2" fill="none" />
          <path d="M17 24 L27 35 M37 24 L27 35 M22 20 L27 35 M32 20 L27 35" stroke="#0d1117" stroke-width=".6" opacity=".7" />
          <circle cx="27" cy="36" r="1.8" fill="#0d1117" />
        </>
      );
    case 'orient':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#ffffff" />
          <path d="M7 34 Q20 26 30 34 T57 30 V57 H7Z" fill="#8bff74" /><path d="M7 14 H22 Q30 18 26 26 Q18 24 7 28Z" fill="#ffba35" />
          {[7, 12, 17].map((r) => <ellipse key={r} cx="38" cy="22" rx={r * 1.3} ry={r * 0.7} fill="none" stroke="#c55a11" stroke-width=".9" />)}
          <path d="M9 52 Q24 42 36 48 T56 40" stroke="#111" stroke-width="1.4" stroke-dasharray="3 1.6" fill="none" />
          <circle cx="44" cy="44" r="6" fill="none" stroke="#c8379a" stroke-width="1.8" /><path d="M14 12 L19 21 L9 21Z" fill="none" stroke="#c8379a" stroke-width="1.8" />
          <path d="M44 44 L40 47 L40 41Z" fill="#ff6a00" />
        </>
      );
    case 'cricket':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#2f7d32" />
          <path d="M7 7 H57 V20 Q32 12 7 20Z" fill="#14315e" /><circle cx="15" cy="12" r="1.6" fill="#fffbe6" /><circle cx="49" cy="12" r="1.6" fill="#fffbe6" />
          <path d="M27 20 H37 L42 57 H22Z" fill="#c9b27c" /><path d="M24.6 40 H39.4 M25.6 31 H38.4" stroke="#fff" stroke-width="1" />
          <path d="M29.5 24 V31 M32 24 V31 M34.5 24 V31" stroke="#f2e7c9" stroke-width="1.3" /><path d="M29 23.6 H35" stroke="#e8d9b0" stroke-width="1" />
          <g transform="translate(40 30) rotate(38)"><rect x="-2.6" y="-3" width="5.2" height="17" rx="1.4" fill="#e8d3a0" stroke="#8a6d3b" stroke-width=".6" /><rect x="-.9" y="-10" width="1.8" height="7.5" fill="#222" /></g>
          <circle cx="22" cy="30" r="3" fill="#ffffff" /><path d="M20 28.2 Q22 30 20 31.8" stroke="#da3633" stroke-width=".7" fill="none" />
        </>
      );
    case 'maze':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#120a06" />
          <path d="M12 12 H52 V52 H12Z M20 20 H30 V28 H20Z M34 20 H44 V28 H34Z M20 36 H44 V44 H20Z" fill="none" stroke="#fdba74" stroke-width="1.6" />
          <circle cx="16" cy="32" r="1.4" fill="#f9a03f" /><circle cx="24" cy="32" r="1.4" fill="#f9a03f" /><circle cx="48" cy="32" r="1.4" fill="#f9a03f" /><circle cx="48" cy="16" r="2.4" fill="#ffd43b" />
          <circle cx="32" cy="32" r="5.2" fill="#ffd23f" /><circle cx="30" cy="30.6" r="1" fill="#1b1b2f" /><circle cx="34" cy="30.6" r="1" fill="#1b1b2f" /><ellipse cx="32" cy="34.4" rx="2" ry="1.3" fill="#7a1022" />
          <path d="M37 50 V44 A5 5 0 0 1 47 44 V50 L45.4 48.4 L43.7 50 L42 48.4 L40.3 50 L38.6 48.4Z" fill="#ff5a4f" /><circle cx="40.2" cy="44.4" r="1.3" fill="#fff" /><circle cx="43.8" cy="44.4" r="1.3" fill="#fff" />
        </>
      );
    case 'fort':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#d6b16f" />
          <path d="M7 40 H22 V18 H40 V30 H57" fill="none" stroke="#8f6538" stroke-width="8" stroke-linejoin="round" /><path d="M7 40 H22 V18 H40 V30 H57" fill="none" stroke="#b98a52" stroke-width="6" stroke-linejoin="round" />
          <rect x="44" y="20" width="10" height="20" fill="#c98b4e" /><circle cx="49" cy="20" r="4.5" fill="#b5773e" /><circle cx="49" cy="40" r="4.5" fill="#b5773e" /><rect x="44" y="27" width="4" height="6" fill="#6b3d1c" />
          <path d="M50 15 V7" stroke="#3d2817" stroke-width="1" /><path d="M50 7 L56 9 L50 11Z" fill="#ff7f11" />
          <rect x="26" y="34" width="10" height="10" rx="2" fill="#9c8f80" /><circle cx="31" cy="39" r="3" fill="#868e96" /><path d="M31 39 L37 35" stroke="#343a40" stroke-width="2.4" />
          <circle cx="12" cy="40" r="2.6" fill="#9b2226" /><circle cx="12" cy="38.2" r="1.4" fill="#ee9b00" /><circle cx="17" cy="40" r="2.6" fill="#264653" /><circle cx="18.6" cy="40" r="1.6" fill="#c9a227" />
        </>
      );
    case 'sling':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#bfe3f7" />
          <rect x="7" y="47" width="50" height="10" fill="#6aa84f" />
          <path d="M16 47 V36 L12 28 M16 36 L20 28" stroke="#7f5539" stroke-width="3" fill="none" stroke-linecap="round" />
          <path d="M12 28 L15 33 L20 28" stroke="#3d2210" stroke-width="1.2" fill="none" /><circle cx="15" cy="33" r="2.6" fill="#8b5e3c" />
          <path d="M22 26 Q30 14 38 24" stroke="#fff" stroke-width="1" stroke-dasharray="1.5 2" fill="none" />
          <rect x="38" y="31" width="2.4" height="16" fill="#c9b458" /><rect x="50" y="31" width="2.4" height="16" fill="#c9b458" /><rect x="36.5" y="28.5" width="17.5" height="2.6" fill="#c9b458" />
          <circle cx="45.2" cy="43" r="3.6" fill="#16161a" /><circle cx="43.6" cy="42" r="0.9" fill="#fff" /><path d="M41.8 42.5 L39.6 43.2 L41.8 43.9Z" fill="#495057" />
          <circle cx="45.2" cy="25" r="3.2" fill="#16161a" /><circle cx="43.8" cy="24.2" r="0.8" fill="#fff" />
        </>
      );
    case 'marbles':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#c28a55" />
          <path d="M13 50 C13 20 51 20 51 36 C51 48 30 50 30 38" fill="none" stroke="#5c3d22" stroke-width="8" stroke-linecap="round" />
          {[['#e5534b', 13, 46], ['#e5534b', 14, 36], ['#4c8dff', 18, 27], ['#3fb950', 26, 22], ['#3fb950', 35, 21], ['#f2c94c', 44, 25], ['#4c8dff', 50, 32]].map(([c, x, y], i) => <circle key={i} cx={x as number} cy={y as number} r="3.6" fill={c as string} />)}
          <circle cx="32" cy="40" r="7" fill="#7d5a3a" /><circle cx="32" cy="40" r="5" fill="#5e4027" />
          <path d="M32 33.5 V46.5 M25.5 40 H38.5 M27.4 35.4 L36.6 44.6 M36.6 35.4 L27.4 44.6" stroke="#b88c5c" stroke-width="1" /><circle cx="32" cy="40" r="1.6" fill="#c99a66" />
        </>
      );
    case 'senapati':
      return (
        <>
          <rect x="6" y="6" width="52" height="52" rx="8" fill="#6aa84f" />
          <path d="M32 12 L54 24 L32 36 L10 24 Z" fill="#7cbc5c" />
          <path d="M14 30 L14 40 L32 50 L50 40 L50 30" fill="none" stroke="#a6503a" stroke-width="3.2" stroke-linejoin="round" />
          <rect x="24" y="18" width="16" height="13" fill="#d4a46a" />
          <path d="M24 18 h16 v2.4 h-16 z" fill="#a7633a" />
          <path d="M26.5 18 Q26.5 9.5 32 7.5 Q37.5 9.5 37.5 18 Z" fill="#f4efe4" stroke="#c9b99a" stroke-width=".6" />
          <path d="M32 7.5 V4.5" stroke="#e3b341" stroke-width="1.2" /><circle cx="32" cy="4.3" r="1.1" fill="#e3b341" />
          <rect x="30" y="24" width="4" height="7" rx="2" fill="#3b2a1e" />
          <path d="M42 46 L48 33 M45.5 34.5 L50.5 36.5" stroke="#e6edf3" stroke-width="2" stroke-linecap="round" />
          <circle cx="18" cy="46" r="3.4" fill="#c68a5e" /><path d="M14.6 45.6 Q18 40.6 21.4 45.6 Z" fill="#f08a24" />
        </>
      );
    case 'traffic':
      return (
        <>
          <rect x="6" y="6" width="52" height="52" rx="7" fill="#c9b99a" />
          <rect x="10" y="10" width="44" height="44" rx="4" fill="#3b3f45" />
          <rect x="50" y="25" width="8" height="14" fill="#3b3f45" />
          <rect x="12" y="12" width="7" height="20" rx="3" fill="#2e86de" /><rect x="21" y="12" width="21" height="7" rx="3" fill="#d7263d" />
          <rect x="43" y="12" width="7" height="27" rx="3" fill="#e67e22" /><rect x="12" y="41" width="21" height="7" rx="3" fill="#1b998b" />
          <rect x="35" y="41" width="7" height="12" rx="3" fill="#8e44ad" />
          <path d="M21 27.5 Q20 32 21 36.5 L35 36.5 Q40 32 35 27.5 Z" fill="#f5c518" stroke="#2b2b2b" stroke-width="1" /><rect x="22" y="28.5" width="7" height="7" rx="2" fill="#232323" />
        </>
      );
    case 'pipes':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#2a221b" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => <rect key={k} x={9 + (k % 3) * 15.6} y={9 + Math.floor(k / 3) * 15.6} width="14.6" height="14.6" rx="2.5" fill="#4a3f35" />)}
          <path d="M16.3 16.3 H32 V47.5 M32 32 H47.7 V16.3 M16.3 47.5 H32" fill="none" stroke="#1f2328" stroke-width="7" />
          <path d="M16.3 16.3 H32 V47.5 M32 32 H47.7 V16.3 M16.3 47.5 H32" fill="none" stroke="#8c959f" stroke-width="5" />
          <path d="M16.3 16.3 H32 V47.5 M32 32 H47.7" fill="none" stroke="#3fa9f5" stroke-width="2.4" />
          <circle cx="32" cy="32" r="6.5" fill="#1b1f24" /><circle cx="32" cy="32" r="2.6" fill="#3fa9f5" />
          <path d="M43 13 L47.7 9.5 L52.4 13 Z" fill="#c0392b" />
        </>
      );
    case 'jodi':
      return (
        <>
          <rect x="9" y="13" width="20" height="26" rx="3" fill="#1d3b6e" stroke="#e3b341" stroke-width="1.2" transform="rotate(-10 19 26)" />
          <rect x="22" y="10" width="20" height="26" rx="3" fill="#fbf7ea" stroke="#c9b99a" stroke-width="1.2" />
          <path d="M32 15 C40 15 42 24 39 29 C36 34 28 34 26 29 C24 24 25 15 32 15 Z" fill="#f6a623" /><path d="M31 15.5 C30 12.5 27.5 11.5 25.5 12 C26.5 14.5 29 15.5 31 15.5 Z" fill="#3fa34d" />
          <rect x="35" y="26" width="20" height="26" rx="3" fill="#fbf7ea" stroke="#c9b99a" stroke-width="1.2" transform="rotate(9 45 39)" />
          <g transform="rotate(9 45 39)"><path d="M45 31 C53 31 55 40 52 45 C49 50 41 50 39 45 C37 40 38 31 45 31 Z" fill="#f6a623" /><path d="M44 31.5 C43 28.5 40.5 27.5 38.5 28 C39.5 30.5 42 31.5 44 31.5 Z" fill="#3fa34d" /></g>
          <rect x="12" y="40" width="20" height="16" rx="3" fill="#1d3b6e" stroke="#e3b341" stroke-width="1.2" />
        </>
      );
    case 'wordgrid':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="8" fill="#1d3b6e" />
          {['W', 'O', 'R', 'D', 'E', 'G', 'A', 'S', 'N'].map((ch, k) => <g key={k}><rect x={10.5 + (k % 3) * 14.5} y={10.5 + Math.floor(k / 3) * 14.5} width="13" height="13" rx="2.6" fill={[0, 1, 2, 3].includes(k) ? '#8ccaf7' : '#fbf7ea'} /><text x={17 + (k % 3) * 14.5} y={21 + Math.floor(k / 3) * 14.5} text-anchor="middle" font-size="9.5" font-weight="900" font-family={FONT_MONO} fill="#1f2328">{ch}</text></g>)}
          <path d="M17 17 L31.5 17 L46 17 L17 31.5" fill="none" stroke="rgba(31,111,235,.75)" stroke-width="2.2" stroke-linecap="round" />
        </>
      );
    case 'gulal': {
      const cols = ['#e8368f', '#f08a24', '#f5c518', '#3fb950', '#2e86de', '#8e44ad'], g = [0, 0, 0, 2, 4, 0, 0, 3, 5, 1, 0, 2, 4, 4, 1, 3, 2, 5, 5, 0, 1, 3, 2, 4, 3];
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#c9b99a" />
          {g.map((c, k) => <rect key={k} x={10 + (k % 5) * 8.8} y={10 + Math.floor(k / 5) * 8.8} width="9" height="9" fill={cols[c]} />)}
        </>
      );
    }
    case 'dotlink':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="6" fill="#0d1117" stroke="#30363d" />
          <path d="M15 15 V31 H31" fill="none" stroke="#e5534b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M49 15 H39 V40 H49 V49" fill="none" stroke="#4c8dff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M15 40 V49 H31" fill="none" stroke="#3fb950" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          {[[15, 15, '#e5534b'], [31, 31, '#e5534b'], [49, 15, '#4c8dff'], [49, 49, '#4c8dff'], [15, 40, '#3fb950'], [31, 49, '#3fb950'], [23, 23, '#f5c518']].map(([x, y, c], i) => i < 6 ? <circle key={i} cx={x as number} cy={y as number} r="5" fill={c as string} /> : null)}
        </>
      );
    case 'pack':
      // a game pack without its own icon: a parcel with the game's initial
      return (
        <>
          <path d="M10 22 L32 12 L54 22 L54 46 L32 56 L10 46 Z" fill="#8957e5" />
          <path d="M10 22 L32 32 L54 22 M32 32 L32 56" stroke="#d2a8ff" stroke-width="2" fill="none" />
          <path d="M21 17 L43 27" stroke="#e6edf3" stroke-width="3" />
          <text x="22" y="47" text-anchor="middle" font-size="13" font-weight="800" font-family={FONT_MONO} fill="#fff">{t}</text>
        </>
      );
    case 'railgun':
      return (
        <>
          <rect x="4" y="4" width="56" height="56" rx="7" fill="#3a2f2a" />
          <rect x="4" y="38" width="56" height="22" rx="0" fill="#5a4a3e" />
          <rect x="8" y="10" width="16" height="30" fill="#e8a87c" /><rect x="11" y="15" width="5" height="6" fill="#22313f" /><rect x="17" y="15" width="5" height="6" fill="#22313f" /><rect x="8" y="26" width="16" height="4" fill="#b71c1c" />
          <rect x="44" y="12" width="14" height="28" fill="#a8d5ba" /><rect x="47" y="17" width="4" height="6" fill="#22313f" /><rect x="52" y="17" width="4" height="6" fill="#22313f" />
          <circle cx="33" cy="23" r="4.4" fill="#c68642" /><path d="M28.8 21 Q33 15.5 37.2 21 Z" fill="#1b1209" /><rect x="29.4" y="22.4" width="7.2" height="1.6" fill="#111" />
          <path d="M26.5 45 L27.5 30 Q33 27.5 38.5 30 L39.5 45 Z" fill="#8b1e1e" /><path d="M38 31 L45 27.5 L46 29.5 L39.5 33.5 Z" fill="#8b1e1e" /><rect x="44.5" y="25.5" width="6" height="2.6" rx="0.6" fill="#1c1c1c" />
          <path d="M27 45 L28 56 H32 L33 46 L34 56 H38 L39 45 Z" fill="#1f2a44" />
          <circle cx="33" cy="33" r="14" fill="none" stroke="#e3b341" stroke-width="3" />
          <path d="M33 15 V21 M33 45 V51 M15 33 H21 M45 33 H51" stroke="#e3b341" stroke-width="3" stroke-linecap="round" />
          <path d="M33 12.5 L29.5 8 H36.5 Z" fill="#f85149" />
        </>
      );
    case 'godown':
      return (
        <>
          <rect x="7" y="7" width="50" height="50" rx="5" fill="#6f675b" />
          <path d="M7 7 H57 V19 H19 V57 H7 Z" fill="#9c4a32" />
          <path d="M7 11 H57 M7 15 H57 M7 19 H19 M7 23 H19 M7 27 H19 M7 31 H19 M7 35 H19 M7 39 H19 M7 43 H19 M7 47 H19 M7 51 H19" stroke="#6e2c1c" stroke-width="1" />
          <rect x="36" y="36" width="17" height="17" rx="2.5" fill="none" stroke="#e3b341" stroke-width="2" stroke-dasharray="4 3" />
          <path d="M27 31 Q26 44 31 46 Q36 47.5 41 46 Q46 44 45 31 Q44 26 39 25.5 L33 25.5 Q28 26 27 31 Z" fill="#c79c5d" stroke="#5e4020" stroke-width="1.2" />
          <ellipse cx="36" cy="25.5" rx="4.5" ry="2.4" fill="#b58b52" stroke="#5e4020" stroke-width="1" />
          <circle cx="27" cy="44" r="5.2" fill="#d93a2b" /><circle cx="27" cy="43" r="3.6" fill="#b9784f" />
        </>
      );
    case 'business':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="3" fill="#d8ecd8" stroke="#2d6a4f" stroke-width="1.5" />
          {['#8b5a2b', '#58a6ff', '#db61a2', '#f0883e', '#e5534b', '#e3b341', '#3fb950', '#1f6feb'].map((col, i) => {
            const side = Math.floor(i / 2), k = i % 2;
            const pos = [[17 + k * 14, 9, 10, 5], [50, 17 + k * 14, 5, 10], [37 - k * 14, 50, 10, 5], [9, 37 - k * 14, 5, 10]][side];
            return <rect key={i} x={pos[0]} y={pos[1]} width={pos[2]} height={pos[3]} fill={col} />;
          })}
          <rect x="17" y="17" width="30" height="30" fill="#eef7ee" stroke="#9fc5a8" />
          <path d="M22 36 L28 30 L34 36 V42 H22Z" fill="#2da44e" /><rect x="26.5" y="37" width="3" height="5" fill="#eef7ee" />
          <rect x="35" y="22" width="9" height="9" rx="2" fill="#fff" stroke="#57606a" /><circle cx="37.5" cy="24.5" r="1" fill="#24292f" /><circle cx="41.5" cy="28.5" r="1" fill="#24292f" /><circle cx="39.5" cy="26.5" r="1" fill="#24292f" />
          <text x="38" y="44" text-anchor="middle" font-size="8" font-weight="800" font-family={FONT_MONO} fill="#2d6a4f">₹</text>
        </>
      );
    case 'zone':
      return (
        <>
          <rect x="8" y="8" width="48" height="48" rx="4" fill="#0b2a4a" />
          <path d="M8 8H56V24H34V40H8Z" fill="#1f6feb" opacity=".85" />
          <path d="M34 24V40H8" fill="none" stroke="#e3b341" stroke-width="2" stroke-dasharray="3 2" />
          <circle cx="44" cy="44" r="5" fill="#e5534b" /><circle cx="22" cy="49" r="3.5" fill="#db61a2" />
          <path d="M34 36l4 4-4 4-4-4z" fill="#3fb950" />
        </>
      );
    case 'cages': {
      // Killer Sudoku / Calcudoku: dashed cages with corner labels
      const labs = t.split('|');
      const cells = [];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) cells.push(<rect key={r * 3 + q} x={12 + q * 13.33} y={12 + r * 13.33} width="13.33" height="13.33" fill="none" stroke="#484f58" stroke-width="0.8" />);
      const cage = { fill: 'none', stroke: c, 'stroke-width': 1.3, 'stroke-dasharray': '2.2 1.6' };
      return (
        <>
          <rect x="12" y="12" width="40" height="40" fill="#0d1117" stroke={c2} stroke-width="2" />{cells}
          <rect x="13.8" y="13.8" width="22.9" height="9.7" {...cage} />
          <rect x="13.8" y="27.1" width="9.7" height="23.1" {...cage} />
          <rect x="40.4" y="13.8" width="9.8" height="23" {...cage} />
          <path d="M27.1 27.1H36.8V40.4H50.2V50.2H27.1Z" {...cage} />
          {[[15, 18.6], [15, 31.9], [41.6, 18.6], [28.3, 31.9]].map(([x, y], i) => labs[i] && <text key={i} x={x} y={y} font-size="4.6" font-weight="800" font-family={FONT_MONO} fill={c}>{labs[i]}</text>)}
          <text x="31.9" y="23" text-anchor="middle" font-size="8" font-weight="800" font-family={FONT_MONO} fill={c2}>{s.c2 ? '' : '3'}</text>
          <text x="18.6" y="47" text-anchor="middle" font-size="8" font-weight="800" font-family={FONT_MONO} fill={c2}>1</text>
        </>
      );
    }
    case 'ineq': {
      // Futoshiki: separate squares with chevrons between them
      const sq = [];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) sq.push(<rect key={r * 3 + q} x={12 + q * 15} y={12 + r * 15} width="10" height="10" rx="1.5" fill="#0d1117" stroke={c2} stroke-width="1.2" />);
      const digits: [number, number, string][] = [[0, 0, '2'], [1, 2, '3'], [2, 1, '1']];
      const ch = (x: number, y: number, dir: 'l' | 'r' | 'u' | 'd') => {
        const u = dir === 'l' || dir === 'u' ? -1 : 1;
        const d = dir === 'l' || dir === 'r' ? `M${x - 1.6 * u} ${y - 2.6}L${x + 1.6 * u} ${y}L${x - 1.6 * u} ${y + 2.6}` : `M${x - 2.6} ${y - 1.6 * u}L${x} ${y + 1.6 * u}L${x + 2.6} ${y - 1.6 * u}`;
        return <path d={d} fill="none" stroke={c} stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />;
      };
      return (
        <>
          {sq}
          {digits.map(([r, q, v]) => <text key={v} x={17 + q * 15} y={20.4 + r * 15} text-anchor="middle" font-size="7.5" font-weight="800" font-family={FONT_MONO} fill={c2}>{v}</text>)}
          {ch(24.5, 17, 'r')}{ch(39.5, 32, 'l')}{ch(17, 24.5, 'd')}{ch(47, 39.5, 'u')}{ch(24.5, 47, 'l')}
        </>
      );
    }
    case 'surang':
      return (
        <>
          <rect x="6" y="6" width="52" height="52" rx="8" fill="#0b0e14" />
          {[0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1].map((j) => (i === 2 && j === 0 ? null : <rect key={i + '-' + j} x={8 + i * 8.1} y={41 + j * 8} width="7" height="6.6" rx="1" fill={j ? '#9c3f1f' : '#c9532b'} />)))}
          <path d="M44 14V41M51 14V41M44 19H51M44 25H51M44 31H51M44 37H51" stroke="#ece4d0" stroke-width="2.2" stroke-linecap="round" />
          <path d="M8 14H44" stroke="#8a7a5a" stroke-width="1.6" /><rect x="10" y="34" width="8" height="6.5" rx="1.4" fill="#ffd23f" /><path d="M10 36.6H18" stroke="#b8860b" stroke-width="1" />
          <circle cx="32" cy="21.5" r="3.6" fill="#f0c9a0" /><path d="M32 25V32M32 32L27.5 39.5M32 32L37 39M32 27L26 30M32 27L37.5 29.5" stroke="#58c4ff" stroke-width="3" stroke-linecap="round" fill="none" />
        </>
      );
    case 'topchi':
      return (
        <>
          <path d="M4 60V44Q14 34 24 43T44 47T60 38V60Z" fill="#4f8f4a" /><path d="M4 60V50Q18 42 30 51T60 47V60Z" fill="#3a6e3a" />
          <path d="M21 32Q32 4 48 27" fill="none" stroke="#ffd166" stroke-width="2" stroke-dasharray="1 4" stroke-linecap="round" /><path d="M48 24l2.4 5 5.4.6-4 3.8 1.1 5.4-4.9-2.7-4.9 2.7 1.1-5.4-4-3.8 5.4-.6z" fill="#ff7b3d" stroke="#7a2a10" stroke-width="1" />
          <g transform="rotate(-42 16 37)"><rect x="13" y="32.6" width="20" height="8" rx="3" fill="#3d4757" stroke="#11151d" stroke-width="1.6" /><rect x="29" y="31.4" width="4" height="10.4" rx="1.6" fill="#d9a441" /></g><circle cx="16" cy="40" r="7.4" fill="#b5652b" stroke="#3a1d0c" stroke-width="1.8" /><path d="M16 33V47M9 40H23M11 35L21 45M21 35L11 45" stroke="#3a1d0c" stroke-width="1.3" /><circle cx="16" cy="40" r="2" fill="#ffd166" />
        </>
      );
    case 'ulka':
      return (
        <>
          {[[12, 12], [50, 18], [54, 50], [24, 8], [8, 42], [36, 56]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1" fill="#8b949e" />)}
          <path d="M42 8l10 3 4 9-6 9-11 1-7-7 2-10z" fill="#5b6472" stroke="#dfe6ee" stroke-width="1.6" stroke-linejoin="round" /><circle cx="42" cy="17" r="2.6" fill="#3f4752" /><circle cx="49" cy="23" r="1.8" fill="#3f4752" /><path d="M10 22l6-3 6 3 1 6-5 4-7-2z" fill="#5b6472" stroke="#dfe6ee" stroke-width="1.4" stroke-linejoin="round" />
          <circle cx="33" cy="33" r="1.7" fill="#ffd23f" /><circle cx="37.5" cy="28.4" r="1.7" fill="#ffd23f" /><g transform="rotate(43 23 45)"><path d="M23 33L32 56L23 51L14 56Z" fill="#0d1117" stroke="#58c4ff" stroke-width="2.6" stroke-linejoin="round" /><path d="M20 54L23 62L26 54" fill="#ff8c3d" /></g>
        </>
      );
    case 'sheep':
      return (
        <>
          <rect x="6" y="6" width="52" height="52" rx="8" fill="#7cc4ea" /><path d="M6 44H40V52Q40 58 34 58H14Q6 58 6 50Z" fill="#8a5a32" /><path d="M6 42H41V46H6Z" fill="#62b04a" />
          <path d="M41 24Q41 14 49 14T57 24Q55 22.4 53 24Q51 22.4 49 24Q47 22.4 45 24Q43 22.4 41 24Z" fill="#e5534b" stroke="#6e1f1b" stroke-width="1.2" /><path d="M49 23V31" stroke="#5b4030" stroke-width="1.6" />
          {[[17, 35, 1], [49, 36.5, 0.86]].map(([x, y, k]) => <g key={x} transform={`translate(${x} ${y}) scale(${k})`}><path d="M-5 4V8M-1 5V8M4 5V8" stroke="#20242c" stroke-width="2" stroke-linecap="round" /><circle cx="-5" cy="0" r="4.6" fill="#fffdf5" /><circle cx="0" cy="-2.6" r="5" fill="#fffdf5" /><circle cx="0" cy="2" r="5" fill="#fffdf5" /><circle cx="4" cy="0" r="4" fill="#fffdf5" /><ellipse cx="8.4" cy="-1.6" rx="3.6" ry="3.2" fill="#2b2f38" /><circle cx="9.4" cy="-2.4" r=".9" fill="#fff" /></g>)}
        </>
      );
    case 'kalpurza':
      return (
        <>
          <g transform="translate(42 21)">{[0, 45, 90, 135].map((a) => <rect key={a} x="-3" y="-14.5" width="6" height="29" rx="1.6" fill="#e3b341" transform={`rotate(${a})`} />)}<circle r="10.4" fill="#e3b341" /><circle r="4.6" fill="#21262d" /></g>
          <rect x="6" y="28" width="30" height="5" rx="1.6" fill="#c98d4c" stroke="#5a3515" stroke-width="1.2" transform="rotate(19 21 30)" /><circle cx="13" cy="19" r="6" fill="#d4232f" stroke="#5e0d14" stroke-width="1.2" /><path d="M11 13.4Q14.6 19 11.6 24.7M14.4 13.2Q18 19 15 24.6" stroke="#fff3e0" stroke-width="1" fill="none" />
          <path d="M34 43H56L53 58H37Z" fill="#b9793c" stroke="#5a3515" stroke-width="1.4" /><path d="M35 48H55M36 53H54M40 43L42 58M45 43V58M50 43L48 58" stroke="#5a3515" stroke-width="1" /><rect x="32.5" y="40.6" width="25" height="4.4" rx="2" fill="#f0c27e" stroke="#5a3515" stroke-width="1.2" /><path d="M12 58V47M12 47Q8 43 12 38Q16 43 12 47" stroke="#8a5a2a" stroke-width="1.6" fill="#ffb52e" /><path d="M6 56H18L16 60H8Z" fill="#b8552b" />
        </>
      );
    case 'kismat':
      return (
        <>
          <path d="M32 20Q22 13 9 16V52Q22 49 32 55Q42 49 55 52V16Q42 13 32 20Z" fill="#fbf4e4" stroke="#8a6f8f" stroke-width="1.6" stroke-linejoin="round" /><path d="M32 20V55" stroke="#cbb9a5" stroke-width="1.6" /><path d="M14 24Q21 22.6 27 26M14 30Q21 28.6 27 32M14 36Q21 34.6 27 38M14 42Q21 40.6 27 44" stroke="#8b7a94" stroke-width="1.5" fill="none" stroke-linecap="round" />
          <path d="M44 23l2.6 6 6.4.6-4.8 4.3 1.4 6.3-5.6-3.3-5.6 3.3 1.4-6.3-4.8-4.3 6.4-.6z" fill="#7b2ff7" /><circle cx="44" cy="45.5" r="1.4" fill="#ffb703" /><circle cx="38.6" cy="44" r="1" fill="#ffb703" /><circle cx="49.4" cy="44" r="1" fill="#ffb703" /><path d="M32 4V13M24 6L28 13M40 6L36 13" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round" />
        </>
      );
    case 'tilism':
      return (
        <>
          <path d="M8 58V24Q8 12 20 9Q28 8 32 4Q36 8 44 9Q56 12 56 24V58Z" fill="#1d2650" stroke="#d9b45a" stroke-width="2" /><circle cx="43" cy="20" r="6" fill="#fff1c0" /><circle cx="45.6" cy="18.2" r="5" fill="#1d2650" /><path d="M8 46H21V58H8ZM44 46H56V58H44Z" fill="#8d9bca" /><path d="M8 44.6H22V47.6H8ZM43 44.6H56V47.6H43Z" fill="#eef2ff" />
          <circle cx="33.6" cy="22.6" r="3.5" fill="#d39a6a" /><path d="M30.4 21Q24 21 20.4 26.4" stroke="#1a1018" stroke-width="2.4" fill="none" stroke-linecap="round" /><path d="M32.6 26L30.4 34" stroke="#1fb5ad" stroke-width="5.4" stroke-linecap="round" /><path d="M32 28L39.6 25.4M32 28L25.6 31" stroke="#d39a6a" stroke-width="2.3" stroke-linecap="round" /><path d="M30.6 35.6L39.6 37.6L45.4 41.8M30 35.6L22.4 37L16.4 34.8" stroke="#f7eed8" stroke-width="3.7" fill="none" stroke-linecap="round" stroke-linejoin="round" /><path d="M29.4 34Q24 32.4 18.6 41" stroke="#ef476f" stroke-width="2.1" fill="none" stroke-linecap="round" />
        </>
      );
    default:
      return <text x="32" y="42" text-anchor="middle" font-size="26" font-weight="800" font-family={FONT_MONO} fill={c2}>{t || '?'}</text>;
  }
}

let clipN = 0;
export function GameIcon({ icon, cls = 'ic' }: { icon: IconSpec; cls?: string }) {
  if (icon.img) {
    // a game pack's own picture, in the same rounded tile
    const id = `gi${++clipN}`;
    return (
      <svg class={cls} viewBox="0 0 64 64" aria-hidden="true">
        <defs><clipPath id={id}><rect width="64" height="64" rx="14" /></clipPath></defs>
        <rect width="64" height="64" rx="14" fill="#21262d" />
        <image href={icon.img} width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path={`url(#${id})`} />
        <rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="2" />
      </svg>
    );
  }
  const bg = icon.m === 'piece' || icon.m === 'text' || icon.m === 'deva' ? icon.c || '#1f6feb' : '#21262d';
  return (
    <svg class={cls} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill={bg} />
      <rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="2" />
      {motif(icon)}
    </svg>
  );
}

export function Logo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#161b22" stroke="#30363d" stroke-width="2" />
      <path d="M24 16L50 32L24 48Z" fill="#3fb950" />
      <circle cx="16" cy="18" r="4" fill="#58a6ff" /><circle cx="16" cy="32" r="4" fill="#e3b341" /><circle cx="16" cy="46" r="4" fill="#e5534b" />
    </svg>
  );
}
