import type { TurnGame } from '../../core/types';
import { rng } from '../../core/rng';
import { deck, rankHi } from '../../kits/cards';
import { badge, C, CW, CH, TABLE, type Item } from '../../core/scene';

interface S { seed: number; piles: number[][]; table: { p: number; c: number; up: boolean }[]; flipped: boolean[]; phase: 'flip' | 'show' | 'war' | 'over'; battles: number; limit: number; msg: string }

function resolve(s: S) {
  const ups = [0, 1].map((p) => [...s.table].reverse().find((t) => t.p === p && t.up)!);
  const a = rankHi(ups[0].c), b = rankHi(ups[1].c);
  if (a === b) { s.phase = 'war'; s.msg = 'War!'; return; }
  const w = a > b ? 0 : 1;
  s.piles[w].unshift(...s.table.map((t) => t.c));
  s.msg = `${w === 0 ? 'Bottom' : 'Top'} takes ${s.table.length} cards`;
  s.table = [];
  s.flipped = [false, false];
  s.battles++;
  s.phase = !s.piles[0].length || !s.piles[1].length || s.battles >= s.limit ? 'over' : 'flip';
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Win all the cards.

## Play
- Each player turns over their top card. The higher card (Ace high) takes both.
- If the cards are equal it's **war**: each player puts three cards face down and one face up. The higher face-up card takes everything.
- With the round limit on, the player with more cards when the limit is reached wins.`,
  options: [{ key: 'limit', label: 'Round limit', type: 'select', default: 200, choices: [{ value: 100, label: '100' }, { value: 200, label: '200' }, { value: 100000, label: 'None' }] }],
  engine: {
    setup: (o) => {
      const s: S = { seed: o.seed, piles: [[], []], table: [], flipped: [false, false], phase: 'flip', battles: 0, limit: o.options.limit || 200, msg: '' };
      const d = rng(s).shuffle(deck());
      s.piles = [d.slice(0, 26), d.slice(26)];
      return s;
    },
    toAct: (s) => (s.phase === 'flip' ? [0, 1].filter((p) => !s.flipped[p]) : []),
    legal: (s, p) => (s.phase === 'flip' && !s.flipped[p] ? [{ k: 'flip', path: ['@flip'], label: 'Turn over' }] : []),
    apply: (s0, _a, p) => {
      const s: S = structuredClone(s0);
      s.table.push({ p, c: s.piles[p].pop()!, up: true });
      s.flipped[p] = true;
      if (s.flipped[0] && s.flipped[1]) s.phase = 'show';
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'show') resolve(s);
      else if (s.phase === 'war') {
        const placed = [false, false];
        for (const p of [0, 1]) {
          const n = Math.min(3, Math.max(0, s.piles[p].length - 1));
          for (let i = 0; i < n; i++) s.table.push({ p, c: s.piles[p].pop()!, up: false });
          if (s.piles[p].length) { s.table.push({ p, c: s.piles[p].pop()!, up: true }); placed[p] = true; }
        }
        if (!placed[0] || !placed[1]) {
          // a player who cannot finish the war loses it
          const w = placed[0] ? 0 : 1;
          s.piles[w].unshift(...s.table.map((t) => t.c));
          s.table = [];
          s.phase = 'over';
        } else resolve(s);
      }
      return s;
    },
    pause: (s) => (s.phase === 'war' ? 1300 : 900),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const a = s.piles[0].length, b = s.piles[1].length;
      return a === b ? { winners: [], draw: true } : { winners: [a > b ? 0 : 1], scores: [a, b] };
    },
    bot: () => ({ k: 'flip', path: ['@flip'], label: 'Turn over' }),
  },
  scene: (s, ctx) => {
    const W = 900, H = 760;
    const me = ctx.seat === 1 ? 1 : 0;
    const items: Item[] = [];
    const yOf = (p: number) => (p === me ? H - CH - 60 : 60);
    for (const p of [0, 1]) {
      const n = s.piles[p].length;
      for (let i = 0; i < Math.min(n, 10); i++) items.push({ k: 'card', id: `p${p}_${i}`, v: null, x: 120 - i * 1.5, y: yOf(p) - i * 1.5, still: true });
      items.push({ k: 'text', x: 170, y: yOf(p) + CH + 28, t: `${n} cards`, size: 18, fill: C.fg });
      items.push(...badge(170, p === me ? yOf(p) - 30 : yOf(p) + CH + 60, ctx.names[p], ctx.acting.includes(p)));
    }
    s.table.forEach((t, i) => {
      const k = s.table.filter((x, j) => x.p === t.p && j < i).length;
      items.push({ k: 'card', id: 'c' + t.c, v: t.up ? t.c : null, x: W / 2 - CW / 2 + k * 36, y: t.p === me ? H / 2 + 10 : H / 2 - CH - 10, z: 10 + i, from: { x: 120, y: yOf(t.p) } });
    });
    if (s.msg) items.push({ k: 'text', x: W - 40, y: H / 2 + 8, t: s.msg, size: 24, anchor: 'end', fill: s.phase === 'war' ? C.gold : C.fg });
    return { w: W, h: H, bg: TABLE[ctx.settings.table], items };
  },
};
export default game;
