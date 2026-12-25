/** Kismat — nothing here needs you: the hero travels, fights, shops and writes a diary alone, also while the
 *  game is closed. You are Fate, and may help, tease or whisper. Rules in engine.ts, words in text.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './style.css';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run } from '../../kits/chip';
import { COST, bagSize, birth, bless, catchUp, challenge, dayOf, doingWord, fx, moodWord, need, prank, randomName, revive, sane, tick, today, useWonder, weather, whisper, wonder, PACE, type Life, type Line } from './engine';
import { MEDALS, SLOTS, TOWNS } from './text';
import { LOOKS, Stage } from './view';

interface Past { name: string; lv: number; days: number; kills: number; quests: number }
interface Save { life: Life | null; pace: number; hall: Past[] }
const load = (): Save => { const q = disk.get<Partial<Save>>('kismat', {}); return { life: sane(q.life), pace: [30000, 12000, 4000].includes(q.pace as number) ? q.pace! : PACE, hall: Array.isArray(q.hall) ? q.hall : [] }; };
const SND: Record<string, () => void> = {
  foe: () => { hush(0.06, 1300, { vol: 0.14 }); blip(190, 0.06, { slide: 0.6, vol: 0.05, type: 'triangle' }); }, me: () => { hush(0.07, 500, { vol: 0.16 }); blip(120, 0.09, { slide: 0.6, vol: 0.07, type: 'triangle' }); }, bless: () => run([659, 880, 1109, 1319], 0.09, { type: 'sine', vol: 0.09 }), prank: () => { hush(0.35, 3200, { vol: 0.3, slide: 0.2 }); blip(1200, 0.25, { type: 'sawtooth', slide: 0.1, vol: 0.06 }); }, level: () => run([523, 659, 784, 1047, 1319], 0.09, { type: 'triangle', vol: 0.12 }), dead: () => run([392, 370, 349, 330], 0.2, { type: 'triangle', vol: 0.11 }), back: () => run([330, 440, 554, 659], 0.1, { type: 'sine', vol: 0.11 }),
  coins: () => run([988, 1319], 0.05, { vol: 0.03 }), brick: () => run([784, 988, 1175, 1568], 0.07, { type: 'triangle', vol: 0.1 }), quest: () => run([523, 659, 523, 784], 0.1, { type: 'triangle', vol: 0.1 }), say: () => run([1175, 1047], 0.12, { type: 'sine', vol: 0.05 }), pet: () => run([880, 1175, 880], 0.06, { type: 'triangle', vol: 0.07 }), heal: () => run([587, 784], 0.1, { type: 'sine', vol: 0.06 }), meet: () => run([196, 185], 0.12, { type: 'triangle', vol: 0.08 }),
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }), num = (n: number) => Math.round(n).toLocaleString('en-IN');

function Face({ look, on, pick }: { look: number; on: boolean; pick(): void }) {
  const ref = useRef<HTMLCanvasElement>(null), v = useMemo(() => new Stage(), []); useLoop((_, t) => { const c = ref.current?.getContext('2d'); if (!c) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 150, 190); c.translate(68, 172); c.scale(3.9, 3.9); v.person(c, LOOKS[look], t / 1000 + look, on ? 'walk' : 'stand', 0, null); }); return <button class={on ? 'on' : ''} aria-label={`look ${look + 1}`} onClick={pick}><canvas ref={ref} width={150} height={190} /></button>;
}
function Bar({ v, max, c, label }: { v: number; max: number; c: string; label: string }) { return <div class="km-bar"><span>{label}</span><div><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, background: c }} /></div><b>{num(v)}<small>/{num(max)}</small></b></div>; }

type Tab = 'diary' | 'hero' | 'bag' | 'paper';
function World({ sv, save, onRetire }: { sv: Save; save(q: Partial<Save>): void; onRetire(l: Life): void }) {
  const s = sv.life!, cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), stage = useMemo(() => new Stage(), []), [, upd] = useState(0), [tab, setTab] = useState<Tab>('diary'), [word, setWord] = useState(''), [sure, setSure] = useState(false), [words, setWords] = useState(false);
  const away = useMemo(() => { const mark = Date.now(), first = s.last, r = catchUp(s, mark); fx.length = 0; return r.n >= 25 ? { ...r, from: first, lines: s.log.filter((l) => l.k === 'big').slice(-7).reverse() } : null; }, []), [news, setNews] = useState(!!away), pace = useRef(sv.pace), next = useRef(Date.now() + sv.pace); pace.current = sv.pace;
  const show = () => { for (const k of new Set(fx.map((f) => f.k))) SND[k]?.(); stage.fx(fx, s); save({ life: s }); upd((n) => n + 1); }, act = (f: () => boolean) => { if (f()) show(); else blip(150, 0.12, { type: 'sawtooth', vol: 0.04 }); };
  useEffect(() => { save({ life: s }); const t = setInterval(() => { const now = Date.now(); let n = 0; while (now >= next.current && n < 400) { tick(s, Math.min(now, next.current)); next.current += pace.current; n++; } if (n > 30) fx.length = 0; if (now > next.current + pace.current) next.current = now + pace.current; if (n) show(); }, 500); return () => clearInterval(t); }, []);
  useEffect(() => { next.current = Date.now() + Math.min(2500, sv.pace); }, [sv.pace]);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  useLoop((dt) => { const c = cv.current, q = c?.getContext('2d'); if (!c || !q) return; const d = new Date(); stage.draw(q, c.width, c.height, s, Math.min(dt, 0.1), d.getHours() + d.getMinutes() / 60, true); });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__km = { s, stage, tick: (n: number) => { for (let i = 0; i < n; i++) tick(s, Date.now()); show(); }, show };
  const say = () => { const w = word.trim(); if (!w) return; act(() => whisper(s, w)); setWord(''); }, paper = today(dayOf(Date.now())), dead = s.doing === 'dead', odd = s.bag.map((i, k) => [i, k] as [string, number]).filter(([i]) => wonder.has(i)), plain = s.bag.filter((i) => !wonder.has(i)), age = Math.max(1, Math.ceil((Date.now() - s.born) / 86400000));
  const btn = (label: string, cost: number, f: () => boolean, cls = '', title = '', off = false) => <button class={cls} title={title} disabled={off || s.energy < cost} onClick={() => act(f)}>{label}{cost > 0 && <small>{cost}</small>}</button>;
  return <div class={'km km-' + tab}>
    <div class="km-stage" ref={box}><canvas ref={cv} /><div class="km-who"><b>{s.name}</b><span>level {s.lv} · {doingWord(s)}</span></div><div class="km-kos">{s.kos.toFixed(1)} kos<small>{TOWNS[TOWNS.reduce((b, [d], i) => (d <= s.kos + 0.01 ? i : b), 0)][1]} was the last town</small></div></div>
    <nav class="km-tabs">{(['diary', 'hero', 'bag', 'paper'] as Tab[]).map((k) => <button key={k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{{ diary: 'Diary', hero: 'Hero', bag: `Bag ${s.bag.length}`, paper: 'Paper' }[k]}</button>)}</nav>
    <section class="km-card km-p-hero"><h3>{s.name}</h3><p class="km-motto">“{s.motto}”</p><Bar v={s.hp} max={s.max} c="linear-gradient(#ff8a80,#e5383b)" label="Health" /><Bar v={s.xp} max={need(s.lv)} c="linear-gradient(#ffe08a,#e9a800)" label={`Level ${s.lv}`} />
      <dl><dt>Character</dt><dd>{moodWord(s.mood)}</dd><dt>Coins</dt><dd>{num(s.coins)}</dd><dt>On the road for</dt><dd>{age === 1 ? 'one day' : age + ' days'}</dd><dt>Beaten</dt><dd>{num(s.count.kills ?? 0)} monsters</dd><dt>Tasks done</dt><dd>{num(s.count.quests ?? 0)}</dd><dt>Died</dt><dd>{(s.count.deaths ?? 0) === 0 ? 'not yet' : (s.count.deaths === 1 ? 'once' : s.count.deaths + ' times')}</dd><dt>Pet</dt><dd>{s.pet ? `${s.pet.name}, ${s.pet.kind}, level ${s.pet.lv}${s.pet.hurt ? ' (hurt)' : ''}` : 'none yet'}</dd></dl>
      <h4>Monument to Fate</h4><Bar v={Math.min(100, s.count.bricks ?? 0)} max={100} c="linear-gradient(#ffd166,#c98f2c)" label="Bricks" />
      <h4>Wearing</h4><ul class="km-gear">{SLOTS.map((k) => <li key={k}><span>{s.gear[k].s}</span><b>+{s.gear[k].n}</b></li>)}</ul>{s.skills.length > 0 && <><h4>Can do</h4><ul class="km-gear">{s.skills.map((k) => <li key={k.s}><span>{k.s}</span><b>{'I'.repeat(Math.min(3, k.n)) || 'I'}{k.n > 3 ? '+' : ''}</b></li>)}</ul></>}
      <h4>Medals</h4><ul class="km-medals">{MEDALS.map(([name, k, st, what]) => { const m = s.medals[name] ?? 0; return <li key={name} class={'m' + m}><i /><span><b>{name}</b><small>{num(s.count[k] ?? 0)}{m < 3 ? ` of ${num(st[m])}` : ''} {what}</small></span></li>; })}</ul>
      <div class="km-row"><button class="sm" onClick={() => { if (!sure) { setSure(true); return; } onRetire(s); }}>{sure ? 'Really? There is no way back' : 'Let this hero retire'}</button>{sure && <button class="sm" onClick={() => setSure(false)}>No</button>}</div></section>
    <section class="km-card km-p-diary"><h3>Diary</h3><ol>{s.log.slice().reverse().map((l: Line, i) => <li key={s.n - i + l.s.slice(0, 12)} class={l.k}><time>{clock(l.t)}</time><span>{l.s}</span></li>)}</ol></section>
    <section class="km-card km-p-bag"><h3>Bag <small>{s.bag.length} of {bagSize(s)}</small></h3>{odd.length > 0 && <><h4>Things that do something</h4><ul>{odd.map(([i, k]) => <li key={i + k} class="odd"><span>{i}</span><button class="sm" disabled={s.energy < COST.wonder || dead} onClick={() => act(() => useWonder(s, k))}>Use <small>{COST.wonder}</small></button></li>)}</ul></>}<ul>{plain.map((i, k) => <li key={i + k}>{i}{i === paper.lucky && <em>wanted today!</em>}</li>)}</ul>{!s.bag.length && <p>Empty, except for a hole.</p>}</section>
    <section class="km-card km-p-paper"><h3>The Daily Omen</h3><p class="km-date">{new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · Price: one opinion</p><h2>{paper.news[0]}</h2><h5>{paper.news[1]}</h5><div class="km-cols"><div><b>WANTED</b>{paper.wanted}. Reward: one golden brick.</div><div><b>BUYING</b>Merchants pay six times the price for {paper.lucky}.</div><div><b>YOUR DAY</b>{paper.omen}</div></div></section>
    <section class="km-fate"><div class="km-task">{s.quest ? <><span>{s.quest.epic ? 'Great task' : 'Task'}: {s.quest.s}</span><div><i style={{ width: s.quest.p + '%' }} /></div></> : <span>Between tasks</span>}</div>
      <div class="km-energy"><Bar v={s.energy} max={100} c="linear-gradient(#c8a2ff,#7b2ff7)" label="Power of Fate" /></div>
      <div class="km-acts">{dead ? <button class="hot" onClick={() => act(() => revive(s))}>Back to life!</button> : <>{btn('Be kind', COST.bless, () => bless(s), 'kind', 'Heals, and makes your hero friendlier')}{btn('Play a trick', COST.prank, () => prank(s), 'trick', 'Lightning and banana skins; usually for the monster')}</>}{btn('Send a rival', COST.duel, () => challenge(s), '', 'A duel with another hero', !!s.foe || dead)}{btn(s.rain > 0 ? 'Stop the rain' : 'Make it rain', COST.rain, () => weather(s))}</div>
      <form onSubmit={(e) => { e.preventDefault(); say(); }}><input value={word} maxLength={60} placeholder="Whisper something…" aria-label="whisper" disabled={dead} onInput={(e: any) => setWord(e.currentTarget.value)} /><button type="submit" disabled={!word.trim() || dead || s.energy < COST.whisper}>Whisper<small>{COST.whisper}</small></button><button type="button" class={words ? 'on' : ''} aria-label="words that may work" onClick={() => setWords(!words)}>?</button></form>
      {words && <div class="km-words"><span>Words that may work:</span>{['hit', 'run', 'rest', 'dig', 'home', 'hurry', 'sing', 'brick', 'forget it', 'lado', 'bhago', 'khodo', 'ghar', 'jaldi'].map((w) => <button key={w} class="sm" onClick={() => setWord(w)}>{w}</button>)}</div>}
      <div class="km-pace"><span>Time passes</span>{([[30000, 'slowly'], [12000, 'normally'], [4000, 'quickly']] as [number, string][]).map(([p, n]) => <button key={p} class={'sm' + (sv.pace === p ? ' on' : '')} onClick={() => save({ pace: p })}>{n}</button>)}</div></section>
    {news && away && <div class="km-away"><div><h2>While you were away</h2><p>{s.name} lived through {away.n >= 300 ? `about ${Math.round(away.n / 300)} hour${Math.round(away.n / 300) === 1 ? '' : 's'}` : `${Math.round(away.n / 5)} minutes`} without you.</p><ul class="km-sum">{([[away.lv, away.lv === 1 ? 'new level' : 'new levels'], [away.kills, 'monsters beaten'], [away.quests, away.quests === 1 ? 'task done' : 'tasks done'], [away.coins, 'coins earned'], [away.bricks, 'golden bricks laid'], [away.deaths, away.deaths === 1 ? 'death' : 'deaths']] as [number, string][]).filter(([n]) => n > 0).map(([n, w]) => <li key={w}><b>{num(n)}</b>{w}</li>)}</ul><ol>{away.lines.map((l, i) => <li key={i} class="big"><time>{clock(l.t)}</time><span>{l.s}</span></li>)}</ol><button class="hot" autoFocus onClick={() => setNews(false)}>Read on</button></div></div>}
  </div>;
}

function Kismat({ onEnd }: GameProps) {
  const [sv, setSv] = useState(load), [look, setLook] = useState(() => Math.floor(Math.random() * LOOKS.length)), [name, setName] = useState(() => randomName(look)), save = (q: Partial<Save>) => setSv((o) => { const n = { ...o, ...q }; disk.set('kismat', n); return n; });
  if (sv.life) return <World key={sv.life.born} sv={sv} save={save} onRetire={(l) => { save({ life: null, hall: [...sv.hall, { name: l.name, lv: l.lv, days: Math.max(1, Math.ceil((Date.now() - l.born) / 86400000)), kills: l.count.kills ?? 0, quests: l.count.quests ?? 0 }].sort((a, b) => b.lv - a.lv).slice(0, 12) }); onEnd({ score: l.lv, won: true, quiet: true }); setName(randomName(look)); }} />;
  return <div class="km-new"><h1>Kismat</h1><p>Somewhere a hero is about to leave home, to find their own way, their own trouble and their own lunch, and to write everything down, also while this game is closed.</p><p>You are Fate. Be kind, be unfair, whisper into the wind. Your hero will notice, and may even listen.</p>
    <div class="km-faces">{LOOKS.map((_, i) => <Face key={i} look={i} on={look === i} pick={() => { setLook(i); setName(randomName(i)); }} />)}</div><form onSubmit={(e) => { e.preventDefault(); if (name.trim()) save({ life: birth(name, look, Date.now()) }); }}><input value={name} maxLength={32} aria-label="hero's name" onInput={(e: any) => setName(e.currentTarget.value)} /><button type="button" onClick={() => setName(randomName(look))}>Another name</button><button class="hot" type="submit" disabled={!name.trim()}>Leave home</button></form>
    {sv.hall.length > 0 && <div class="km-hall"><h3>They were heroes</h3><ol>{sv.hall.map((h, i) => <li key={i}><b>{h.name}</b> level {h.lv}, {h.days === 1 ? 'one day' : h.days + ' days'}, {num(h.kills)} monsters, {num(h.quests)} tasks</li>)}</ol></div>}</div>;
}

const game: ComponentGame = {
  kind: 'component', Component: Kismat,
  rules: `## Kismat

This game plays itself. Your hero walks the long road from Chaipur, fights, rests, does odd tasks, shops badly and writes a diary. Leave the game open in a corner, or close it: life goes on for up to twelve hours, and you can read what happened.

**You are Fate.** Your power refills slowly, and a little when a task is done.

- **Be kind** heals and gives heart. A kind Fate makes a friendly hero.
- **Play a trick** throws lightning and banana skins. In a fight they usually hit the monster. Too many tricks make a thorny hero.
- **Whisper** anything. Most of the time your hero only wonders about it, but some words work: *hit, run, rest, dig, home, hurry, sing, brick, forget it*, or in Hindi *lado, bhago, aaram, khodo, ghar, jaldi, gao*. The more your hero trusts you, the better the chances.
- **Send a rival** starts a duel with another hero. Nobody dies in a duel.
- **Special things** in the bag do something when you use them. Wait too long, and your hero will try them out alone.
- **When your hero dies**, bring them back to life. Otherwise they find a way themselves, but it costs time and money.

**Worth knowing**

- Whoever is *wanted* in the Daily Omen carries a golden brick. The merchants pay six times the price for the thing they are looking for.
- A hundred golden bricks finish the monument to Fate. They turn up from level four on.
- From level three on, a grateful animal may join the journey.
- The journey goes further with every level. The country changes five times before Last Stop, 120 kos away (a kos is about three kilometres).`,
};
export default game;
