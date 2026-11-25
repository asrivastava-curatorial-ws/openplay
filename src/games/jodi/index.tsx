/** Jodi — the memory game: turn two cards at a time and find the pairs. Alone, against the computer, or
 *  passing the screen round. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtMs } from '../../kits/puzzle';
import { PICS } from './pics';

interface Card { pic: number; up: boolean; owner: number }
const COLS: Record<number, [number, number]> = { 6: [4, 3], 8: [4, 4], 12: [6, 4], 18: [6, 6] };
const PCOL = ['#58a6ff', '#f0883e', '#3fb950', '#db61a2'];
const MEMORY = [0.45, 0.75, 0.95];

function Back() {
  return (
    <svg viewBox="0 0 100 100" class="jd-art">
      <rect x="4" y="4" width="92" height="92" rx="8" fill="none" stroke="#e3b341" stroke-width="2" />
      {[...Array(8).keys()].map((k) => <ellipse key={k} cx="50" cy="30" rx="7" ry="16" fill="none" stroke="#e3b341" stroke-width="2" transform={`rotate(${k * 45} 50 50)`} />)}
      <circle cx="50" cy="50" r="9" fill="#e3b341" /><circle cx="50" cy="50" r="4" fill="#1d3b6e" />
      {[[14, 14], [86, 14], [14, 86], [86, 86]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="#e3b341" />)}
    </svg>
  );
}

function Jodi({ options, seed, sfx, players, humans, level, onEnd }: GameProps) {
  const pairs = +options.pairs || 8, [cols, rows] = COLS[pairs] ?? [4, 4];
  const np = Math.max(1, Math.min(4, players || 1));
  const names = useMemo(() => [...Array(np).keys()].map((p) => (humans[p] ? (humans.filter(Boolean).length === 1 ? 'You' : `Player ${p + 1}`) : np - humans.filter(Boolean).length > 1 ? `Computer ${p + 1}` : 'Computer')), [np, humans]);
  const deal = () => {
    const f = rng({ seed }).f, picks = [...PICS.keys()];
    for (let i = picks.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [picks[i], picks[j]] = [picks[j], picks[i]]; }
    const cards: Card[] = picks.slice(0, pairs).flatMap((p) => [{ pic: p, up: false, owner: -1 }, { pic: p, up: false, owner: -1 }]);
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    return cards;
  };
  const [cards, setCards] = useState<Card[]>(deal);
  const [turn, setTurn] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [scores, setScores] = useState<number[]>(() => Array(np).fill(0));
  const [flips, setFlips] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const memory = useRef<Map<number, number>[]>([...Array(np)].map(() => new Map()));
  const t0 = useRef(Date.now()), [clock, setClock] = useState(0);
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState({ w: 600, h: 600 });
  const st = useRef({ cards, turn, picked, scores, busy, done, flips }); st.current = { cards, turn, picked, scores, busy, done, flips };
  const r = useRef(rng({ seed: seed + 99 }).f);

  useEffect(() => { const el = box.current!; const ro = new ResizeObserver(() => setFit({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); setFit({ w: el.clientWidth, h: el.clientHeight }); return () => ro.disconnect(); }, []);
  useEffect(() => { if (done) return; const id = setInterval(() => setClock(Date.now() - t0.current), 1000); return () => clearInterval(id); }, [done]);

  // every player who is watching may remember what turns up
  const see = (i: number, pic: number) => { memory.current.forEach((m, p) => { if (!humans[p] && r.current() < MEMORY[(level ?? 2) - 1]) m.set(i, pic); }); };
  const flip = (i: number) => {
    const s = st.current;
    if (s.busy || s.done || s.cards[i].up || s.picked.length >= 2) return;
    const cards2 = s.cards.map((c, k) => (k === i ? { ...c, up: true } : c)), pk = [...s.picked, i];
    setCards(cards2); setPicked(pk); setFlips((n) => n + 1); st.current.flips++; see(i, cards2[i].pic);
    sfx.play('flip', 0.4);
    if (pk.length < 2) return;
    const [a, b] = pk;
    if (cards2[a].pic === cards2[b].pic) {
      // a pair: it's yours, and you go again
      setTimeout(() => {
        const c3 = st.current.cards.map((c, k) => (k === a || k === b ? { ...c, owner: s.turn } : c)), sc = st.current.scores.slice(); sc[s.turn]++;
        memory.current.forEach((m) => { m.delete(a); m.delete(b); });
        setCards(c3); setScores(sc); setPicked([]); sfx.play('chime', 0.5);
        if (c3.every((c) => c.owner >= 0)) finish(sc);
      }, 420);
    } else {
      setBusy(true);
      setTimeout(() => { setCards(st.current.cards.map((c, k) => (k === a || k === b ? { ...c, up: false } : c))); setPicked([]); setBusy(false); setTurn((t) => (t + 1) % np); }, 1000);
    }
  };
  const finish = (sc: number[]) => {
    setDone(true);
    const time = Date.now() - t0.current;
    setTimeout(() => sfx.play('win', 0.6), 200);
    const turned = st.current.flips;
    if (np === 1) { setTimeout(() => onEnd({ won: true, score: turned, lowIsBetter: true, time, text: `All ${pairs} pairs in ${turned} cards turned (the fewest possible is ${pairs * 2}) · ${fmtMs(time)}` }), 1400); return; }
    const top = Math.max(...sc), win = sc.map((v, p) => (v === top ? p : -1)).filter((p) => p >= 0);
    const text = win.length > 1 ? `A tie — ${win.map((p) => names[p]).join(' and ')} with ${top} pairs each` : `${names[win[0]]} ${names[win[0]] === 'You' ? 'win' : 'wins'} with ${top} pairs`;
    setTimeout(() => onEnd({ won: win.length === 1 && humans[win[0]], draw: win.length > 1, score: humans.findIndex(Boolean) >= 0 ? sc[humans.findIndex(Boolean)] : top, text }), 1400);
  };
  // the computer's turn
  useEffect(() => {
    if (done || busy || humans[turn] || picked.length >= 2) return;
    const id = setTimeout(() => {
      const s = st.current, mem = memory.current[turn], down = s.cards.map((c, i) => (!c.up && c.owner < 0 ? i : -1)).filter((i) => i >= 0);
      if (!down.length) return;
      if (s.picked.length === 0) {
        // a pair it knows
        const byPic = new Map<number, number[]>();
        for (const [i, p] of mem) if (down.includes(i)) (byPic.get(p) ?? byPic.set(p, []).get(p)!).push(i);
        const known = [...byPic.values()].find((l) => l.length >= 2);
        if (known) { flip(known[0]); return; }
        const unknown = down.filter((i) => !mem.has(i));
        flip((unknown.length ? unknown : down)[Math.floor(r.current() * (unknown.length ? unknown.length : down.length))]);
      } else {
        const first = s.picked[0], pic = s.cards[first].pic;
        const match = [...mem.entries()].find(([i, p]) => p === pic && i !== first && down.includes(i));
        if (match) { flip(match[0]); return; }
        const unknown = down.filter((i) => !mem.has(i) && i !== first), pool = unknown.length ? unknown : down.filter((i) => i !== first);
        flip(pool[Math.floor(r.current() * pool.length)]);
      }
    }, picked.length ? 650 : 850);
    return () => clearTimeout(id);
  }, [turn, picked, busy, done, cards]);

  // the biggest cards that fit
  const gap = 8, cw = Math.max(40, Math.min((fit.w - gap * (cols - 1) - 24) / cols, ((fit.h - gap * (rows - 1) - 24) / rows) * 0.78));
  return (
    <>
      <div class="cg-hud jd-hud">
        {np === 1 ? <><span>Pairs <b>{scores[0]}</b><i>/{pairs}</i></span><span>Cards turned <b>{flips}</b></span><span>{fmtMs(clock)}</span></>
          : names.map((n, p) => <span key={p} class={'jd-player' + (p === turn && !done ? ' on' : '')} style={{ borderColor: PCOL[p] }}><i style={{ background: PCOL[p] }} />{n} <b>{scores[p]}</b></span>)}
      </div>
      <div class="cg-center jd-stage" ref={box}>
        <div class="jd-grid" style={{ gridTemplateColumns: `repeat(${cols}, ${cw}px)`, gap: `${gap}px` }}>
          {cards.map((c, i) => (
            <button key={i} class={'jd-card' + (c.up || c.owner >= 0 ? ' up' : '') + (c.owner >= 0 ? ' won' : '')} style={{ width: `${cw}px`, height: `${cw / 0.78}px`, '--own': c.owner >= 0 ? PCOL[c.owner] : 'transparent' } as any} onClick={() => humans[turn] && flip(i)} aria-label={c.up || c.owner >= 0 ? PICS[c.pic].name : 'Face-down card'}>
              <span class="jd-inner">
                <span class="jd-face jd-back"><Back /></span>
                <span class="jd-face jd-front"><svg viewBox="0 0 100 100" class="jd-art">{PICS[c.pic].draw()}</svg>{cw >= 76 && <em>{PICS[c.pic].name}</em>}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {np > 1 && !done && <p class="hb-small jd-turn" style={{ color: PCOL[turn] }}>{humans[turn] ? `${names[turn]}${names[turn] === 'You' ? ' — your' : "'s"} turn` : `${names[turn]} is thinking…`}</p>}
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Jodi,
  localPlayers: true,
  options: [{ key: 'pairs', label: 'Cards', type: 'select', default: 8, choices: [[6, '12 cards'], [8, '16 cards'], [12, '24 cards'], [18, '36 cards']].map(([v, l]) => ({ value: v, label: l as string })) }],
  rules: `## Goal
Find the pairs. The cards lie face down; every picture is on exactly two of them.

## Playing
* Turn over any two cards.
* If they match, they're yours — and you turn two more.
* If not, they turn back over, and it's the next player's turn. Try to remember where everything was!

## Playing alone
Find every pair turning over as few cards as you can.

## With others
Play against the computer or pass the screen round. The computer's memory is a little better at each level. Whoever finds the most pairs wins.`,
};
export default game;
