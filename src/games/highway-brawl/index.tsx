/** Highway Brawl — a motorbike road-fighting race in the spirit of the early-1990s classics.
 *  Big Game: pick a rider, race two tracks over five levels, win prize money, buy bikes, pay police
 *  fines and repair bills. Thrash: one quick race on any track, level and bike. Everything here
 *  (riders, bikes, tracks, art and sound) is OpenPlay's own. */
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { engineLoop, type LoopSound } from '../../core/audio';
import { useCanvas, useKeys, useLoop } from '../../kits/arcade';
import { BIKES, GOSSIP, LEVELS, PURSE, RIDERS, TRACKS, type Bike, type Track } from './data';
import { CHEATS, CHEAT_WORDS, H, SEG, W, autopilot, cheat, draw, newRace, ordinal, topSpeed, update, type Input, type Race } from './race';

const SAVE = 'highway-brawl:career', PREFS = 'highway-brawl:prefs';
const money = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const bikeOf = (id: string) => BIKES.find((b) => b.id === id) || BIKES[0];
const meter = (v: number, lo: number, hi: number) => { const n = Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4))); return '●'.repeat(n) + '○'.repeat(5 - n); };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

interface Career { rider: number; cash: number; bike: string; dmg: number; level: number; qual: Record<string, boolean>; races: number; wins: number; earned: number }
interface Prefs { auto: boolean; track: number; level: number; bike: string; rider: number }
interface RaceCfg { track: Track; level: number; bike: Bike; rider: number; dmg: number; thrash: boolean; seed: number }
interface Outcome {
  cfg: RaceCfg; over: Race['over'] | 'quit'; place: number; order: { name: string; you: boolean; dnf: boolean }[]; time: number; knocks: number;
  prize: number; bill: number; billKind: '' | 'fine' | 'repair'; broke: boolean; qualified: boolean; levelUp: boolean; champion: boolean; cash: number;
}
type Screen = 'title' | 'riders' | 'hub' | 'shop' | 'thrash' | 'race' | 'result' | 'cheats';

/** the old cheat words, listed: in a race each one is a button; on the title screen they are just explained */
function CheatList({ on, use }: { on?: boolean; use?: (w: string) => void }) {
  return (
    <div class="hb-cheats">
      {CHEATS.map((c) => (
        <button key={c.word} class={`hb-cheat${c.word === 'xyzzy' ? ' first' : ''}${on && c.word === 'xyzzy' ? ' done' : ''}`} disabled={!use} onClick={() => use?.(c.word)}>
          <code>{c.word}</code><span>{c.what}</span>
        </button>
      ))}
    </div>
  );
}

function Demo() {
  const { ref, cv } = useCanvas(W, H);
  const st = useRef<{ r: Race; t: number; n: number } | null>(null);
  const make = (n: number) => {
    const r = newRace(TRACKS[n % 2], 1 + (n % 3), BIKES[3 + (n % 4)], { hp: 9999, punch: 1, weapon: '', seed: 1234 + n * 77 });
    r.cheats.bribed = true; r.count = 0; r.p.z += SEG * 60; r.p.v = topSpeed(r) * 0.8;
    for (const x of r.racers) if (!x.cop) { x.z += SEG * 60; x.v = x.bike.top * 40; }
    return { r, t: 0, n };
  };
  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    if (!st.current) st.current = make(Math.floor(Math.random() * 6));
    const s = st.current;
    for (let left = dt; left > 1e-4; left -= 1 / 60) update(s.r, autopilot(s.r), Math.min(1 / 60, left));
    s.r.events.length = 0; s.r.msgT = 0; s.t += dt;
    if (s.r.over || s.t > 50) st.current = make(s.n + 1);
    draw(c.g, s.r, { name: '', jacket: '#e5534b' }, { hud: false });
  });
  return <canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%' }} />;
}

function RaceView({ cfg, sfx, diff, auto, onAuto, onDone }: { cfg: RaceCfg; sfx: GameProps['sfx']; diff: number; auto: boolean; onAuto(v: boolean): void; onDone(r: Race, quit: boolean): void }) {
  const [cheats, setCheats] = useState(false);
  const { ref, cv } = useCanvas(W, H);
  const rd = RIDERS[cfg.rider];
  const box = useRef<Race | null>(null);
  if (!box.current) box.current = newRace(cfg.track, cfg.level, cfg.bike, { hp: rd.hp, punch: rd.punch, weapon: rd.weapon, seed: cfg.seed, damage: cfg.dmg, diff });
  const r = box.current;
  const [paused, setPaused] = useState(false);
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const pz = useRef(false);
  pz.current = paused;
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const pend = useRef({ hit: 0, kick: false, nitro: false, lastUp: 0 });
  const touch = useRef(new Set<string>());
  const typed = useRef('');
  const eng = useRef<LoopSound | null>(null);
  const ended = useRef(0);
  useEffect(() => {
    eng.current = engineLoop();
    const blur = () => setPaused(true);
    addEventListener('blur', blur);
    return () => { eng.current?.stop(); removeEventListener('blur', blur); };
  }, []);
  const word = (w: string) => { const m = cheat(r, w); if (m) { r.msg = m; r.msgT = 1.8; sfx.play('chime', 0.6); } return m; };
  const keys = useKeys((k, e) => {
    // typing one of the old words should not fire off punches and nitro on the way
    let typing = false;
    if (k.length === 1) {
      const t = (typed.current = (typed.current + k.toLowerCase()).slice(-16));
      typing = CHEAT_WORDS.some((w) => { for (let n = 2; n <= Math.min(w.length, t.length); n++) if (w.startsWith(t.slice(-n))) return true; return false; });
      const w = CHEAT_WORDS.find((x) => t.endsWith(x));
      if (w) { word(w); typed.current = ''; }
    }
    if (k === 'Escape') { setPaused((v) => !v); return; }
    if (pz.current || r.count > 0 || typing) return;
    const P = pend.current;
    if (k === 'z' || k === 'Z') { P.hit = -1; P.kick = e.shiftKey; }
    else if (k === 'x' || k === 'X') { P.hit = 1; P.kick = e.shiftKey; }
    else if (k === ' ' || k === 'n' || k === 'N') P.nitro = true;
    else if (k === 'ArrowUp') { const t = performance.now(); if (t - P.lastUp < 260) P.nitro = true; P.lastUp = t; }
  });
  const play = (e: string) => {
    const m: Record<string, [Parameters<typeof sfx.play>[0], number]> = {
      tick: ['tick', 0.8], go: ['chime', 0.6], swing: ['whoosh', 0.22], hit: ['thud', 0.9], hurt: ['thud', 0.55], boom: ['boom', 0.6],
      coin: ['coin', 0.6], nitro: ['whoosh', 0.9], siren: ['siren', 0.45], win: ['win', 0.7], lose: ['lose', 0.6], scrape: ['thud', 0.35], land: ['thud', 0.7],
    };
    if (m[e]) sfx.play(m[e][0], m[e][1]);
  };
  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    if (!pz.current) {
      const ks = keys.current, t = touch.current, P = pend.current, brake = ks.has('ArrowDown') || t.has('brake');
      const inp: Input = {
        left: ks.has('ArrowLeft') || t.has('left'), right: ks.has('ArrowRight') || t.has('right'),
        gas: autoRef.current ? !brake : ks.has('ArrowUp') || t.has('gas'), brake, hit: P.hit, kick: P.kick, nitro: P.nitro,
      };
      P.hit = 0; P.kick = false; P.nitro = false;
      for (let left = dt; left > 1e-4; left -= 1 / 60) { update(r, inp, Math.min(1 / 60, left)); inp.hit = 0; inp.nitro = false; }
      for (const e of r.events) play(e);
      r.events.length = 0;
      eng.current?.set(r.count > 0 ? 0.1 : r.p.v / topSpeed(r), r.p.down > 0 ? 0.3 : 1);
      if (r.over && !ended.current) ended.current = performance.now();
      if (ended.current > 0 && performance.now() - ended.current > 2800) { ended.current = -1; eng.current?.stop(); onDone(r, false); }
    } else eng.current?.set(0, 0);
    draw(c.g, r, { name: rd.name, jacket: rd.col });
  });
  const hold = (id: string) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* old browsers */ } touch.current.add(id); },
    onPointerUp: () => touch.current.delete(id),
    onPointerCancel: () => touch.current.delete(id),
    onLostPointerCapture: () => touch.current.delete(id),
  });
  const tap = (f: () => void) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); if (!pz.current && r.count <= 0) f(); } });
  const hit = (side: number, kick = false) => { pend.current.hit = side; pend.current.kick = kick; };
  const quit = () => { ended.current = -1; eng.current?.stop(); onDone(r, true); };
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__hb = { r, pause: setPaused, cheats: setCheats }; } catch { /* storage may be off */ }
  return (
    <>
      <div class="cg-center" style={{ position: 'relative' }}>
        <canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%' }} />
        {paused && (
          <div class="overlay">
            <div class="panel hb-panel" style={{ maxWidth: '470px' }}>
              <h2>Paused</h2>
              <div class="row" style={{ marginTop: '8px' }}>
                <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
                <button class="btn" onClick={quit}>Quit race</button>
              </div>
              <label class="row" style={{ marginTop: '12px' }}>
                <input type="checkbox" checked={auto} onChange={(e) => onAuto(e.currentTarget.checked)} /> Automatic throttle (brake to slow down)
              </label>
              <details class="hb-cheatbox" open={cheats} onToggle={(e) => setCheats((e.currentTarget as HTMLDetailsElement).open)}>
                <summary>Cheat codes {r.cheats.on ? <span class="hb-on">cheat mode on</span> : null}</summary>
                <p class="hb-small">Switch cheat mode on with <code>xyzzy</code> first, then use any other code. Tap a code below, enter it in the box — or just type the word on the keyboard while you race.</p>
                <form class="row" style={{ marginTop: '8px' }} onSubmit={(e) => { e.preventDefault(); const m = word(code); setNote(m || (r.cheats.on ? 'Nothing happens.' : 'Nothing happens — switch cheat mode on with xyzzy first.')); setCode(''); }}>
                  <input type="text" value={code} placeholder="Enter a cheat code…" autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setCode(e.currentTarget.value)} style={{ flex: 1 }} />
                  <button class="btn" type="submit">Use</button>
                </form>
                {note && <p class="muted" style={{ marginTop: '6px' }}>{note}</p>}
                <CheatList on={r.cheats.on} use={(w) => { const m = word(w); setNote(m || 'Switch cheat mode on with xyzzy first.'); }} />
              </details>
              <p class="hb-small" style={{ marginTop: '12px' }}>← → steer · ↑ gas · ↓ brake · Z / X punch left / right · Shift + Z / X kick · Space, N or ↑↑ nitro · Esc pause and cheat codes</p>
            </div>
          </div>
        )}
      </div>
      <div class="pad hb-pad">
        <button class="btn" aria-label="Steer left" {...hold('left')}>◀</button>
        <button class="btn" aria-label="Steer right" {...hold('right')}>▶</button>
        <span class="gap" />
        <button class="btn" {...tap(() => hit(-1))}>Hit ◀</button>
        <button class="btn" {...tap(() => hit(r.target ? Math.sign(r.target.x - r.p.x) || 1 : 1, true))}>Kick</button>
        <button class="btn" {...tap(() => hit(1))}>Hit ▶</button>
        <span class="gap" />
        <button class="btn" {...hold('brake')}>Brake</button>
        {!auto && <button class="btn primary" {...hold('gas')}>Gas</button>}
        <button class="btn" {...tap(() => { pend.current.nitro = true; })}>Nitro</button>
        <button class="btn" onClick={() => { setCheats(true); setPaused(true); }}>Cheats</button>
        <button class="btn" aria-label="Pause" onClick={() => { setCheats(false); setPaused(true); }}>II</button>
      </div>
    </>
  );
}

function HighwayBrawl({ sfx, onEnd, level, seed }: GameProps) {
  const [screen, setScreen] = useState<Screen>('title');
  const [career, setCareer] = useState<Career | null>(() => disk.get<Career | null>(SAVE, null));
  const [prefs, setPrefs] = useState<Prefs>(() => ({ auto: false, track: 0, level: 1, bike: 'kestrel', rider: 0, ...disk.get<Partial<Prefs>>(PREFS, {}) }));
  const [cfg, setCfg] = useState<RaceCfg | null>(null);
  const [out, setOut] = useState<Outcome | null>(null);
  const [tip, setTip] = useState(() => Math.floor(Math.random() * GOSSIP.length));
  const runs = useRef(0);
  const diff = [0.96, 1, 1.04][level - 1] ?? 1;
  const save = (c: Career | null) => { setCareer(c); disk.set(SAVE, c ?? undefined); };
  const setPref = (p: Partial<Prefs>) => setPrefs((o) => { const n = { ...o, ...p }; disk.set(PREFS, n); return n; });
  const go = (s: Screen) => { sfx.play('click', 0.5); setScreen(s); };
  const race = (c: Omit<RaceCfg, 'seed'>) => { runs.current++; setCfg({ ...c, seed: (seed + runs.current * 7919) >>> 0 }); setScreen('race'); };

  const finish = (r: Race, quit: boolean) => {
    const c = cfg!, lv = LEVELS[c.level - 1], me = RIDERS[c.rider].name, over: Outcome['over'] = quit ? 'quit' : r.over;
    const place = over === 'finished' ? r.place : 0;
    const order: Outcome['order'] = r.order.map((n) => ({ name: n || me, you: !n, dnf: false }));
    r.racers.filter((x) => !x.cop && !x.done).sort((a, b) => b.z - a.z).forEach((x) => order.push({ name: x.name, you: false, dnf: false }));
    if (over !== 'finished') order.push({ name: me, you: true, dnf: true });
    const prize = over === 'finished' && place <= PURSE.length ? Math.round(lv.prize * PURSE[place - 1]) : 0;
    const bill = over === 'wrecked' ? lv.repair : over === 'busted' ? lv.fine : 0, billKind = over === 'wrecked' ? 'repair' : over === 'busted' ? 'fine' : '';
    let broke = false, qualified = false, levelUp = false, champion = false, cash = 0;
    if (!c.thrash && career) {
      const k: Career = { ...career, qual: { ...career.qual }, races: career.races + (quit ? 0 : 1) };
      k.cash += prize; k.earned += prize;
      if (place === 1) k.wins++;
      k.dmg = over === 'wrecked' ? 0 : Math.round(r.p.dmg);
      if (bill) { if (k.cash >= bill) k.cash -= bill; else broke = true; }
      if (over === 'finished' && place <= 3) { qualified = !k.qual[c.track.id]; k.qual[c.track.id] = true; }
      if (!broke && TRACKS.every((t) => k.qual[t.id])) {
        if (k.level >= LEVELS.length) champion = true;
        else { k.level++; k.qual = {}; levelUp = true; }
      }
      cash = k.cash;
      save(broke || champion ? null : k);
      if (broke) onEnd({ won: false, score: k.earned, text: billKind === 'fine' ? `Busted with no money for the fine — the season ends in a police cell. You reached level ${k.level}.` : `Wrecked with no money for repairs — the season is over. You reached level ${k.level}.` });
      else if (champion) onEnd({ won: true, score: k.cash, text: `Champion of the highway! ${k.wins} wins and ${money(k.earned)} in prize money.` });
    } else if (c.thrash && !quit) {
      onEnd({ won: over === 'finished' && place <= 3, score: Math.round(prize / 10) + r.knocks * 25, text: over === 'finished' ? `${ordinal(place)} on ${c.track.name}, level ${c.level}, in ${clock(r.finishedAt)}.` : over === 'wrecked' ? 'Wrecked!' : 'Busted!' });
    }
    setOut({ cfg: c, over, place, order, time: over === 'finished' ? r.finishedAt : r.time, knocks: r.knocks, prize, bill, billKind, broke, qualified, levelUp, champion, cash });
    setScreen('result');
  };

  if (screen === 'race' && cfg) return <RaceView key={cfg.seed} cfg={cfg} sfx={sfx} diff={diff} auto={prefs.auto} onAuto={(v) => setPref({ auto: v })} onDone={finish} />;

  let panel = null;
  if (screen === 'title') {
    panel = (
      <div class="panel hb-panel center">
        <div class="hb-logo">HIGHWAY BRAWL</div>
        <div class="hb-sub">race · fight · run from the cops</div>
        <p class="muted">Twelve riders, two roads and no rules. Win races, knock rivals off their bikes, grab their weapons and stay clear of the police.</p>
        <div class="list" style={{ marginTop: '14px' }}>
          {career && <button class="btn primary big" onClick={() => go('hub')}>Continue the Big Game · level {career.level} · {money(career.cash)}</button>}
          <button class={`btn big${career ? '' : ' primary'}`} onClick={() => go('riders')}>{career ? 'New Big Game' : 'The Big Game'}</button>
          <button class="btn big" onClick={() => go('thrash')}>Thrash · one quick race</button>
        </div>
        <label class="row" style={{ marginTop: '14px', justifyContent: 'center' }}>
          <input type="checkbox" checked={prefs.auto} onChange={(e) => setPref({ auto: e.currentTarget.checked })} /> Automatic throttle
        </label>
        <div class="row" style={{ marginTop: '6px', justifyContent: 'center' }}><button class="btn ghost" onClick={() => go('cheats')}>Cheat codes</button></div>
      </div>
    );
  } else if (screen === 'cheats') {
    panel = (
      <div class="panel hb-panel">
        <h2>Cheat codes</h2>
        <p class="muted">The old riders' secret words still work, during any race:</p>
        <ol class="hb-steps">
          <li>Start a race. On a keyboard, simply <b>type the word</b> while you ride — nothing else to press.</li>
          <li>Or press <b>Esc</b> (or the <b>Cheats</b> button on touch screens), open <b>Cheat codes</b> and tap a code or enter it in the box.</li>
          <li>Always start with <code>xyzzy</code>: it switches cheat mode on. A purple <b>CHEATS</b> tag appears next to your health. <code>plugh</code> switches it off.</li>
        </ol>
        <CheatList />
        <div class="row" style={{ marginTop: '12px' }}><button class="btn primary" onClick={() => go('title')}>Back</button></div>
      </div>
    );
  } else if (screen === 'riders') {
    panel = (
      <div class="panel hb-panel">
        <h2>Choose your rider</h2>
        {career && <p class="hb-small">Starting a new Big Game replaces the one you have saved.</p>}
        <div class="list" style={{ marginTop: '10px' }}>
          {RIDERS.map((x, i) => (
            <button key={x.name} class="li hb-pick" onClick={() => { save({ rider: i, cash: x.cash, bike: x.bike, dmg: 0, level: 1, qual: {}, races: 0, wins: 0, earned: 0 }); setTip(Math.floor(Math.random() * GOSSIP.length)); go('hub'); }}>
              <span class="hb-dot" style={{ background: x.col }} />
              <span style={{ flex: 1 }}><b>{x.name} “{x.nick}”</b><br /><span class="hb-small">{x.bio}</span></span>
              <span style={{ textAlign: 'right', fontSize: '12px' }}>{money(x.cash)}<br /><span class="muted">{bikeOf(x.bike).name}{x.weapon ? ` · ${x.weapon}` : ''}</span></span>
            </button>
          ))}
        </div>
        <div class="row" style={{ marginTop: '10px' }}><button class="btn ghost" onClick={() => go('title')}>Back</button></div>
      </div>
    );
  } else if ((screen === 'hub' || screen === 'shop') && career) {
    const c = career, who = RIDERS[c.rider], bk = bikeOf(c.bike), lv = LEVELS[c.level - 1], cond = Math.round(100 - (c.dmg / bk.tough) * 100);
    if (screen === 'hub') {
      panel = (
        <div class="panel hb-panel">
          <div class="row" style={{ justifyContent: 'space-between' }}><h2>Chai Adda · level {c.level}</h2><b style={{ color: 'var(--ok)', fontSize: '18px' }}>{money(c.cash)}</b></div>
          <p class="muted">{who.name} “{who.nick}” on a {bk.name} · bike {cond}%{who.weapon ? ` · carries a ${who.weapon}` : ''}</p>
          <div class="list" style={{ marginTop: '10px' }}>
            {TRACKS.map((t) => (
              <div class="li" key={t.id}>
                <span style={{ flex: 1 }}>
                  <b>{t.name}</b> {c.qual[t.id] ? <span class="tag wifi">qualified</span> : <span class="tag">top 3 to qualify</span>}<br />
                  <span class="hb-small">{t.blurb} {lv.km} km · first prize {money(lv.prize)}</span>
                </span>
                <button class="btn primary" onClick={() => race({ track: t, level: c.level, bike: bk, rider: c.rider, dmg: c.dmg, thrash: false })}>Race</button>
              </div>
            ))}
          </div>
          <div class="li" style={{ marginTop: '10px' }}>
            <span>☕</span><i style={{ flex: 1 }}>“{GOSSIP[tip]}”</i>
            <button class="btn ghost" onClick={() => setTip((t) => (t + 1) % GOSSIP.length)}>More gossip</button>
          </div>
          <div class="row" style={{ marginTop: '10px' }}>
            <button class="btn" onClick={() => go('shop')}>Bike shop</button>
            <button class="btn ghost" onClick={() => go('title')}>Main menu</button>
          </div>
          <p class="hb-small" style={{ marginTop: '8px' }}>Races {c.races} · wins {c.wins} · prize money {money(c.earned)}. At this level a police fine is {money(lv.fine)} and a wrecked bike costs {money(lv.repair)} to fix. Finish in the top three on both tracks to move up.</p>
        </div>
      );
    } else {
      const trade = Math.round(bk.price * 0.6 * (1 - c.dmg / bk.tough / 2)), fix = Math.round((c.dmg / bk.tough) * lv.repair * 0.8);
      panel = (
        <div class="panel hb-panel">
          <div class="row" style={{ justifyContent: 'space-between' }}><h2>Bike shop</h2><b style={{ color: 'var(--ok)', fontSize: '18px' }}>{money(c.cash)}</b></div>
          <p class="hb-small">Your {bk.name} is worth {money(trade)} as a trade-in. {c.dmg > 0 ? `It is at ${cond}%.` : 'It is in perfect shape.'}</p>
          {c.dmg > 0 && <button class="btn" style={{ marginTop: '6px' }} disabled={c.cash < fix} onClick={() => { save({ ...c, cash: c.cash - fix, dmg: 0 }); sfx.play('coin'); }}>Repair it · {money(fix)}</button>}
          {(['Rat', 'Sport', 'Super'] as const).map((cls) => (
            <Fragment key={cls}>
              <div class="hb-cls">{cls} bikes</div>
              <div class="list">
                {BIKES.filter((b) => b.cls === cls).map((b) => {
                  const mine = b.id === c.bike, cost = b.price - trade;
                  return (
                    <div class="li" key={b.id}>
                      <span class="hb-dot" style={{ background: b.col }} />
                      <span style={{ flex: 1 }}><b>{b.name}</b> <span class="hb-small">{money(b.price)}</span><br /><span class="hb-small">{b.top} km/h · pickup {meter(b.accel, 0.75, 1.26)} · grip {meter(b.grip, 0.8, 0.92)} · tough {meter(b.tough, 110, 175)}{b.nitro ? ` · nitro ×${b.nitro}` : ''}</span></span>
                      {mine ? <span class="tag wifi">yours</span> : <button class="btn" disabled={c.cash < cost} onClick={() => { save({ ...c, cash: c.cash - cost, bike: b.id, dmg: 0 }); sfx.play('coin'); }}>{cost >= 0 ? `Buy · ${money(cost)}` : `Swap · +${money(-cost)}`}</button>}
                    </div>
                  );
                })}
              </div>
            </Fragment>
          ))}
          <div class="row" style={{ marginTop: '12px' }}><button class="btn primary" onClick={() => go('hub')}>Back to the adda</button></div>
        </div>
      );
    }
  } else if (screen === 'thrash') {
    panel = (
      <div class="panel hb-panel">
        <h2>Thrash</h2>
        <p class="muted">One race on any road with any bike. No prize money, no fines.</p>
        <div class="field"><label>Track</label><div class="seg">{TRACKS.map((t, i) => <button key={t.id} class={prefs.track === i ? 'on' : ''} onClick={() => setPref({ track: i })}>{t.name}</button>)}</div></div>
        <div class="field"><label>Level</label><div class="seg">{LEVELS.map((_, i) => <button key={i} class={prefs.level === i + 1 ? 'on' : ''} onClick={() => setPref({ level: i + 1 })}>{i + 1}</button>)}</div></div>
        <div class="field"><label>Rider</label><select value={prefs.rider} onChange={(e) => setPref({ rider: +e.currentTarget.value })}>{RIDERS.map((x, i) => <option key={x.name} value={i}>{x.name} “{x.nick}”</option>)}</select></div>
        <div class="field"><label>Bike</label><select value={prefs.bike} onChange={(e) => setPref({ bike: e.currentTarget.value })}>{BIKES.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.cls} · {b.top} km/h</option>)}</select></div>
        <div class="row" style={{ marginTop: '12px' }}>
          <button class="btn primary big" onClick={() => race({ track: TRACKS[prefs.track] || TRACKS[0], level: prefs.level, bike: bikeOf(prefs.bike), rider: prefs.rider, dmg: 0, thrash: true })}>Race</button>
          <button class="btn ghost" onClick={() => go('title')}>Back</button>
        </div>
      </div>
    );
  } else if (screen === 'result' && out) {
    const o = out, head = o.over === 'finished' ? `Finished ${ordinal(o.place)}` : o.over === 'wrecked' ? 'Wrecked!' : o.over === 'busted' ? 'Busted!' : 'You left the race';
    const col = o.over === 'finished' ? (o.place <= 3 ? 'var(--ok)' : 'var(--fg)') : o.over === 'busted' ? '#58a6ff' : '#f85149';
    panel = (
      <div class="panel hb-panel">
        <h2 style={{ color: col }}>{head}</h2>
        <p class="muted">{o.cfg.track.name} · level {o.cfg.level} · {clock(o.time)}{o.knocks ? ` · knocked off ${o.knocks} rider${o.knocks > 1 ? 's' : ''}` : ''}</p>
        <div class="hb-order">
          {o.order.slice(0, 12).map((x, i) => <span key={i} class={x.you ? 'you' : ''}>{x.dnf ? 'DNF' : ordinal(i + 1)} · {x.name}</span>)}
        </div>
        {o.prize > 0 && <p>Prize money: <b>{money(o.prize)}</b></p>}
        {o.bill > 0 && <p>{o.billKind === 'fine' ? 'Police fine' : 'The mechanic’s bill'}: <b>{money(o.bill)}</b>{o.broke ? ' — and you cannot pay it.' : ''}</p>}
        {!o.cfg.thrash && !o.broke && !o.champion && <p>Cash: <b>{money(o.cash)}</b></p>}
        {o.qualified && !o.levelUp && <p style={{ color: 'var(--ok)' }}>You qualified on {o.cfg.track.name}.</p>}
        {o.levelUp && <p style={{ color: 'var(--ok)' }}><b>Level {o.cfg.level + 1}!</b> Longer races, faster rivals, more police — and bigger prizes.</p>}
        {o.champion && <p style={{ color: 'var(--ok)' }}><b>You are the champion of the highway!</b></p>}
        {o.broke && <p>Your Big Game is over.</p>}
        <div class="row" style={{ marginTop: '12px' }}>
          {o.cfg.thrash ? (
            <>
              <button class="btn primary" onClick={() => race({ ...o.cfg })}>Race again</button>
              <button class="btn" onClick={() => go('thrash')}>Change race</button>
            </>
          ) : !o.broke && !o.champion ? <button class="btn primary" onClick={() => { setTip(Math.floor(Math.random() * GOSSIP.length)); go('hub'); }}>Back to the adda</button> : null}
          <button class="btn ghost" onClick={() => go('title')}>Main menu</button>
        </div>
      </div>
    );
  } else panel = <div class="panel hb-panel center"><button class="btn primary" onClick={() => go('title')}>Main menu</button></div>;

  return (
    <div class="cg-center" style={{ position: 'relative', padding: 0 }}>
      <Demo />
      <div class="overlay" style={{ background: 'rgba(1,4,9,.45)' }}>{panel}</div>
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: HighwayBrawl,
  rules: `## Goal
Win motorbike races on open public roads — and fight the other riders off their bikes while you do it.

## The Big Game
Pick one of eight riders. Each starts with a different bike, some cash and sometimes a weapon. Race the **City Circuit** (traffic, junctions, zebra crossings and lots of police) and the **Ghat Highway** (hairpin bends, hills, forest and cows). Finish in the **top three on both** to move up a level. There are five levels; every level is longer, with faster rivals, more traffic and more police.

* The first five places win prize money. Spend it in the **bike shop** — rat bikes are slow but tough, sport bikes are fast, super bikes carry **nitro**. Your old bike is traded in.
* Crash too often and the bike is **wrecked**: you pay the mechanic. Get knocked off near a police rider and you are **busted**: you pay a fine. If you cannot pay, the Big Game is over.
* Your bike's damage carries over between races; fix it in the shop.

## Thrash
One race on any track, level and bike.

## Fighting
Ride alongside a rival and punch left or right. Kicks are slower but hit harder. Hit someone while they swing a club or chain and you take it from them; knock an armed rider off and the weapon is yours. Riders who knock you off take your weapon. Police carry lathis.

## Traffic and spills
We ride on the left. Oncoming traffic uses the right-hand lanes. Clip the edge of a car and you scrape past; hit one square on — or run into the back of a slow one — and you are thrown off. Head-on crashes hurt most. Grass slows you down; walls, trees and lamp posts stop you dead (at walking pace you only bump them). Cows have right of way.

When you come off, the bike skids and you tumble up the road, then run back and climb on again: the faster you were going, the longer that takes. Every spill dents the bike a little — the bike meter shows how much it can still take.

Hill crests at full speed throw you into the air. You cannot steer while flying, but a good jump clears cars and cows.

## Controls
← → steer · ↑ gas · ↓ brake · **Z / X** punch left / right · **Shift + Z / X** kick · **Space** or **N** (or ↑ twice) nitro · **Esc** pause. On touch screens use the buttons; *Automatic throttle* keeps the gas on for you.

## Cheat codes
The old cheat words still work. During a race, **type the word on the keyboard**, or press **Esc** / the **Cheats** button and pick it from the list. First use **xyzzy** to switch cheat mode on (a purple CHEATS tag appears), then: **spoon!** nitro · **k'thunk!** a club · **thwack!** a chain · **bribe** the police look away · **yes,occifer** no more police · **pioneer** higher top speed · **drip!drip!** drip oil behind you · **overkill** one hit knocks a rider off. **plugh** switches cheat mode off.`,
};
export default game;
