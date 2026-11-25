/** Cover Drive — limited-overs cricket in a stadium. Pick your side and the overs, call the toss, then bat,
 *  bowl and chase against the computer. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { TEAMS, type BowlType, type Team } from './teams';
import { HALF, KINDS, KIND_NAME, NO_CTL, bowlerChoices, bowlerType, humanBats, humanBowls, newMatch, oversText, pickBowler, resume, startMatch, step, strikerIdx, winner, type Ctl, type Dir, type Kind, type Match } from './engine';
import type { Stadium } from './scene';

const SAVE = 'cover-drive:prefs', STEP = 1 / 120;
interface Rec { w: number; l: number; t: number }
interface Prefs { you: number; them: number; overs: number; watch: boolean; night: boolean; rec: Rec }
const OVERS = [1, 2, 5, 10, 20];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const SND: Record<string, [SfxName, number]> = {
  release: ['whoosh', 0.12], swing: ['whoosh', 0.07], crack: ['kick', 0.9], bat: ['kick', 0.55], edge: ['tick', 0.6],
  stumps: ['thud', 0.6], catch: ['pop', 0.45], drop: ['error', 0.3], misfield: ['error', 0.22], gather: ['tick', 0.18], throw: ['whoosh', 0.16],
  runDone: ['tick', 0.3], over: ['chime', 0.22], innings: ['chime', 0.4], four: ['cheer', 0.5], six: ['cheer', 0.85],
};
const TYPE_NAME: Record<BowlType, string> = { pace: 'Fast', medium: 'Medium', off: 'Off-spin', leg: 'Leg-spin' };
const LEFT = ['ArrowLeft', 'a', 'A'], RIGHT = ['ArrowRight', 'd', 'D'], UP = ['ArrowUp', 'w', 'W'], DOWN = ['ArrowDown', 's', 'S'];

/** shots are chosen as seen from behind the bowler: push towards where the ball should go */
function dirOf(dx: number, dy: number): Dir {
  if (dy > 0) return dx < 0 ? 'cover' : dx > 0 ? 'midwicket' : 'straight';
  if (dy < 0) return dx < 0 ? 'third' : dx > 0 ? 'fine' : 'block';
  return dx < 0 ? 'point' : dx > 0 ? 'square' : 'block';
}
const WEDGES: { dir: Dir; label: string }[] = [
  { dir: 'block', label: 'Block' }, { dir: 'fine', label: 'Fine' }, { dir: 'square', label: 'Square' }, { dir: 'midwicket', label: 'Midwkt' },
  { dir: 'straight', label: 'Straight' }, { dir: 'cover', label: 'Cover' }, { dir: 'point', label: 'Point' }, { dir: 'third', label: 'Third' },
];
function wedge(i: number) {
  const a0 = ((i - 0.5) * Math.PI) / 4 + 0.03, a1 = ((i + 0.5) * Math.PI) / 4 - 0.03, r0 = 19, r1 = 57;
  const p = (a: number, r: number) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  return `M${p(a0, r0)} L${p(a0, r1)} A${r1} ${r1} 0 0 1 ${p(a1, r1)} L${p(a1, r0)} A${r0} ${r0} 0 0 0 ${p(a0, r0)} Z`;
}
function Dial({ dir, loft, onShot, onLoft }: { dir: Dir | null; loft: boolean; onShot(d: Dir): void; onLoft(): void }) {
  const tap = (f: () => void) => (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); f(); };
  return (
    <svg class="cd-dial" viewBox="-60 -60 120 120">
      {WEDGES.map((w, i) => {
        const a = (i * Math.PI) / 4;
        return (
          <g key={w.dir} class={'cd-wedge' + (dir === w.dir && i ? ' on' : '')} onPointerDown={tap(() => onShot(w.dir))}>
            <path d={wedge(i)} /><text x={Math.sin(a) * 38} y={-Math.cos(a) * 38 + 3}>{w.label}</text>
          </g>
        );
      })}
      <g class={'cd-loft' + (loft ? ' on' : '')} onPointerDown={tap(onLoft)}><circle r="17" /><text y="3">LOFT</text></g>
    </svg>
  );
}

function Shirt({ t, size = 34 }: { t: Team; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M13 5 L8 7 L2 14 L7 19 L10 16 L10 36 L30 36 L30 16 L33 19 L38 14 L32 7 L27 5 Q20 10 13 5 Z" fill={t.kit[0]} stroke="#0d1117" stroke-width="1.2" />
      <path d="M13 5 Q20 10 27 5" fill="none" stroke={t.kit[1]} stroke-width="2.4" />
      <text x="20" y="28" text-anchor="middle" font-size="8.5" font-weight="800" font-family="JetBrains Mono, monospace" fill={t.kit[2] === '#ffffff' ? t.kit[1] : t.kit[2]}>{t.code}</text>
    </svg>
  );
}

function Card({ m, i }: { m: Match; i: number }) {
  const I = m.inn[i];
  if (!I) return null;
  const bt = m.teams[I.team], bw = m.teams[1 - I.team], live = m.cur === i && !m.result && m.phase !== 'break';
  const crease = new Set(live ? m.runners.map((r) => r.who) : []);
  const batted = bt.players.map((p, k) => ({ p, k, b: I.bat[k] })).filter(({ k }) => k < I.next);
  const dnb = bt.players.filter((_, k) => k >= I.next).map((p) => p.name);
  const bowlers = bw.players.map((p, k) => ({ p, k, o: I.bowl[k] })).filter(({ o }) => o.balls > 0);
  return (
    <div class="cd-card">
      <h3><span class="tt-dot" style={{ background: bt.kit[0] }} />{bt.name} <b>{I.runs}/{I.wkts}</b> <i>({oversText(I.balls)} ov)</i></h3>
      <table class="tt-table cd-table">
        <thead><tr><th>Batter</th><th /><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
        <tbody>
          {batted.map(({ p, k, b }) => (
            <tr key={k} class={crease.has(k) ? 'you' : ''}>
              <td>{p.name}{p.keeper ? ' †' : ''}</td><td class="how">{b.out ?? (crease.has(k) ? 'batting' : 'not out')}</td>
              <td><b>{b.runs}</b></td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td><td>{b.balls ? Math.round((b.runs / b.balls) * 100) : '–'}</td>
            </tr>
          ))}
          <tr><td>Extras</td><td class="how">(wd {I.extras})</td><td>{I.extras}</td><td colSpan={4} /></tr>
          <tr class="tot"><td>Total</td><td class="how">({I.wkts} wkt{I.wkts === 1 ? '' : 's'}, {oversText(I.balls)} ov)</td><td><b>{I.runs}</b></td><td colSpan={4} /></tr>
        </tbody>
      </table>
      {dnb.length > 0 && <p class="hb-small">Did not bat: {dnb.join(', ')}</p>}
      {I.fall.length > 0 && <p class="hb-small">Fall of wickets: {I.fall.join(', ')}</p>}
      {bowlers.length > 0 && (
        <table class="tt-table cd-table">
          <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
          <tbody>{bowlers.map(({ p, k, o }) => <tr key={k}><td>{p.name}</td><td>{oversText(o.balls)}</td><td>{o.maidens}</td><td>{o.runs}</td><td><b>{o.wkts}</b></td><td>{(o.runs / (o.balls / 6)).toFixed(1)}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}
function Cards({ m }: { m: Match }) {
  const [tab, setTab] = useState(Math.min(m.cur, m.inn.length - 1));
  return (
    <>
      {m.inn.length > 1 && m.inn[1].balls + m.inn[1].runs > 0 && <div class="seg cd-tabs">{m.inn.map((I, i) => <button key={i} class={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{m.teams[I.team].code} {I.runs}/{I.wkts}</button>)}</div>}
      <Card m={m} i={tab} />
    </>
  );
}

interface Hud {
  phase: string; bats: boolean; bowls: boolean; code: string; col: string; fg: string; runs: number; wkts: number; ov: string; overs: number;
  chase: null | { need: number; balls: number; rrr: number }; crr: number; target: number;
  batsmen: { name: string; r: number; b: number; on: boolean }[]; bowler: { name: string; fig: string };
  over: string[]; msg: string; big: boolean; timing: string; gun: string; kinds: Kind[]; kind: Kind; canChange: boolean; dir: Dir | null; result: string | null;
}
function makeHud(m: Match, dir: Dir | null): Hud | null {
  const I = m.inn[m.cur];
  if (!I) return null;
  const bt = m.teams[I.team], bw = m.teams[1 - I.team], si = strikerIdx(m), bo = I.bowl[Math.max(0, I.bowler)], left = m.overs * 6 - I.balls;
  const flying = m.phase === 'flight' || m.phase === 'play' || m.phase === 'dead';
  const msgOn = m.msg && m.t - m.msg.t < (m.msg.big ? 2.4 : 1.8);
  return {
    phase: m.phase, bats: humanBats(m), bowls: humanBowls(m), code: bt.code, col: bt.kit[0], fg: bt.kit[2] === '#ffffff' ? '#ffffff' : bt.kit[2],
    runs: I.runs, wkts: I.wkts, ov: oversText(I.balls), overs: m.overs, target: m.target,
    chase: m.cur === 1 ? { need: Math.max(0, m.target - I.runs), balls: left, rrr: left > 0 ? ((m.target - I.runs) / left) * 6 : 0 } : null,
    crr: I.balls ? (I.runs / I.balls) * 6 : 0,
    batsmen: m.runners.map((r) => ({ name: bt.players[r.who].name, r: I.bat[r.who].runs, b: I.bat[r.who].balls, on: r.who === si })).sort((a, b) => (a.on === b.on ? 0 : a.on ? -1 : 1)),
    bowler: { name: I.bowler >= 0 ? bw.players[I.bowler].name : '', fig: `${bo.wkts}-${bo.runs} (${oversText(bo.balls)})` },
    over: [...I.over], msg: msgOn ? m.msg!.text : '', big: !!(msgOn && m.msg!.big),
    timing: humanBats(m) && flying ? m.timing : '', gun: flying && m.del ? `${Math.round(m.del.speed * 3.6)} km/h · ${KIND_NAME[m.del.kind]}` : '',
    kinds: I.bowler >= 0 ? KINDS[bowlerType(m)] : [], kind: m.aim.kind,
    canChange: humanBowls(m) && (m.phase === 'setup' || m.phase === 'over') && I.over.length === 0, dir, result: m.result,
  };
}
const chip = (x: string) => (x === 'W' ? 'w' : x === 'wd' ? 'wd' : x === '4' ? 'four' : x === '6' ? 'six' : x === '•' ? 'dot' : '');

type Toss = { stage: 'call' | 'flip' | 'won' | 'lost' | 'auto' | 'done'; call?: 'H' | 'T' };
function Play({ prefs, level, seed, sfx, onDone, onAgain, onQuit }: { prefs: Prefs; level: number; seed: number; sfx: GameProps['sfx']; onDone(m: Match): void; onAgain(): void; onQuit(): void }) {
  const mRef = useRef<Match | null>(null);
  if (!mRef.current) { const mm = newMatch(prefs.you, prefs.them, prefs.overs, level - 1, seed); if (prefs.watch) mm.human = -1; mRef.current = mm; }
  const m = mRef.current;
  const coin: 'H' | 'T' = (Math.imul(seed + 3, 2654435761) >>> 0) % 2 ? 'H' : 'T';
  const cpuBats = (Math.imul(seed + 11, 40503) >>> 0) % 5 < 2;
  const box = useRef<HTMLDivElement>(null), meterRef = useRef<HTMLElement>(null);
  const world = useRef<Stadium | null>(null);
  const [noGL, setNoGL] = useState(false);
  const [paused, setPaused] = useState(false);
  const [toss, setToss] = useState<Toss>({ stage: prefs.watch ? 'auto' : 'call' });
  const [hud, setHud] = useState<Hud | null>(null);
  const [card, setCard] = useState(false);
  const [change, setChange] = useState(false);
  const [loft, setLoft] = useState(false);
  const [ended, setEnded] = useState(false);
  const [simming, setSimming] = useState(false);
  const st = useRef({ acc: 0, hudT: 0, press: null as null | { dir: Dir; loft: boolean }, run: false, stop: false, bowl: false, sim: null as null | { kind: 'over' | 'inn'; cur: number; balls: number; human: number }, endAt: 0, reported: false, drag: false, breakT: 0 }).current;
  const begin = (batFirst: number) => { startMatch(m, batFirst); setToss({ stage: 'done' }); world.current?.snap(); };
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e') && (window as any).__cd?.m !== m) (window as any).__cd = { m, begin, step: (sec: number, c: Partial<Ctl> = {}) => { for (let k = 0; k < sec * 120; k++) { step(m, STEP, { ...NO_CTL, ...c }); if (m.events.includes('stumps')) world.current?.stumpsHit(m.ball.z < 0 ? -1 : 1); m.events.length = 0; } }, snap: () => world.current?.snap(), cam: (c: number[] | null) => { if (world.current) world.current.debugCam = c; } };
  const held = () => { const k = keys.current, has = (l: string[]) => l.some((x) => k.has(x)); return { dx: (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0), dy: (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0) }; };
  const heldDir = () => { const h = held(); return dirOf(h.dx, h.dy); };
  const setKind = (k: Kind) => {
    const prev = m.aim.kind;
    m.aim.kind = k;
    if (k === 'yorker') m.aim.len = 0.9; else if (k === 'bouncer') m.aim.len = 10.5; else if (prev === 'yorker' || prev === 'bouncer') m.aim.len = k === 'flight' ? 3.6 : 5.5;
  };
  const playing = toss.stage === 'done' && !paused && !card && !change && !ended;
  const keys = useKeys((k) => {
    if (k === 'Escape' || k === 'p' || k === 'P') { setPaused((p) => !p); return; }
    if (toss.stage !== 'done') return;
    if (k === 'c' || k === 'C') { setCard((v) => !v); return; }
    if (humanBats(m)) {
      if (k === ' ' || k === 'j' || k === 'J') st.press = { dir: heldDir(), loft: false };
      else if (k === 'Enter' || k === 'l' || k === 'L' || k === 'k' || k === 'K') st.press = { dir: heldDir(), loft: true };
      else if (k === 'r' || k === 'R') st.run = true;
      else if (k === 'n' || k === 'N' || k === 'x' || k === 'X') st.stop = true;
    } else if (humanBowls(m)) {
      if (k === ' ' || k === 'j' || k === 'J' || k === 'Enter') st.bowl = true;
      else if (k >= '1' && k <= '6') { const ks = KINDS[bowlerType(m)], i = +k - 1; if (ks[i]) setKind(ks[i]); }
    }
  });

  useEffect(() => {
    let w: Stadium | null = null, ro: ResizeObserver | null = null, gone = false;
    import('./scene').then(({ Stadium }) => {
      if (gone) return;
      try { w = new Stadium({ night: prefs.night, assist: level === 1 && !prefs.watch }); } catch { setNoGL(true); return; }
      world.current = w;
      const el = box.current!;
      el.prepend(w.renderer.domElement);
      w.renderer.domElement.className = 'ud-gl';
      const fit = () => w!.resize(el.clientWidth || 300, el.clientHeight || 300);
      ro = new ResizeObserver(fit); ro.observe(el); fit();
    }).catch(() => setNoGL(true));
    return () => { gone = true; ro?.disconnect(); if (w) { w.renderer.domElement.remove(); w.dispose(); } world.current = null; };
  }, []);
  // watching: the toss settles itself
  useEffect(() => { if (toss.stage === 'auto') { const t = setTimeout(() => begin(coin === 'H' ? (cpuBats ? 0 : 1) : cpuBats ? 1 : 0), 2600); return () => clearTimeout(t); } }, [toss.stage]);

  const sim = (kind: 'over' | 'inn') => { if (m.result || m.phase === 'break' || st.sim) return; st.sim = { kind, cur: m.cur, balls: m.inn[m.cur].balls, human: m.human }; setSimming(true); };
  useLoop((dt, now) => {
    const w = world.current;
    if (!w) return;
    if (playing && !(window as any).__cd?.hold) {
      if (st.sim) {
        const s = st.sim;
        m.human = -1;
        for (let k = 0; k < 2400; k++) {
          step(m, STEP, NO_CTL); m.events.length = 0;
          if (m.result || m.phase === 'break' || m.cur !== s.cur || (s.kind === 'over' && m.phase === 'over' && m.inn[s.cur].balls > s.balls)) { m.human = s.human; st.sim = null; setSimming(false); w.snap(); break; }
        }
      } else {
        // the bowler's target moves with the keys
        if (humanBowls(m) && m.phase === 'setup') { const h = held(); m.aim.x = clamp(m.aim.x + h.dx * dt * 0.9, -1.3, 1.1); m.aim.len = clamp(m.aim.len + h.dy * dt * 4.5, 0.5, 12); }
        st.acc += dt;
        let n = 0;
        while (st.acc >= STEP && n++ < 24) {
          st.acc -= STEP;
          const p = st.press, c: Ctl = { dir: p ? p.dir : heldDir(), loft: p ? p.loft : false, press: !!p, run: st.run, stop: st.stop, bowl: st.bowl };
          step(m, STEP, c);
          st.press = null; st.run = st.stop = st.bowl = false;
        }
        for (const e of m.events) {
          if (e === 'stumps') w.stumpsHit(m.ball.z < 0 ? -1 : 1);
          if (e === 'wicket') sfx.play(humanBats(m) ? 'lose' : 'cheer', humanBats(m) ? 0.35 : 0.6);
          else { const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
        }
        m.events.length = 0;
      }
      if (m.phase === 'break' && prefs.watch) { st.breakT += dt; if (st.breakT > 6) { st.breakT = 0; resume(m); w.snap(); } }
      if (m.result && !st.reported) {
        if (!st.endAt) st.endAt = now + 2.2;
        if (now > st.endAt) { st.reported = true; setEnded(true); onDone(m); }
      }
    }
    if (meterRef.current) meterRef.current.style.left = `${50 + m.aim.meter * 50}%`;
    w.update(m, now, paused || card || change ? 0 : dt);
    w.render();
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.08; setHud(m.inn.length ? makeHud(m, humanBats(m) ? heldDir() : null) : null); }
  });

  // touch and mouse: tap the pitch to place the target when bowling
  const place = (e: PointerEvent) => {
    const w = world.current, el = box.current;
    if (!w || !el || !humanBowls(m) || m.phase !== 'setup') return;
    const r = el.getBoundingClientRect(), g = w.ground(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    if (g && Math.abs(g.x) < 3 && g.z > -HALF - 1 && g.z < HALF) { m.aim.x = clamp(g.x, -1.3, 1.1); m.aim.len = clamp(g.z + HALF, 0.5, 12); }
  };
  const stage = {
    onPointerDown: (e: PointerEvent) => { if ((e.target as HTMLElement).closest('button, .cd-dial, .panel')) return; st.drag = true; place(e); },
    onPointerMove: (e: PointerEvent) => { if (st.drag) place(e); },
    onPointerUp: () => { st.drag = false; }, onPointerCancel: () => { st.drag = false; },
  };
  const hold = (f: () => void) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); f(); }, onContextMenu: (e: Event) => e.preventDefault() });
  const h = hud, you = m.teams[0], them = m.teams[1];
  const inMatch = toss.stage === 'done' && !!h;
  const batting = inMatch && h!.bats && (h!.phase === 'setup' || h!.phase === 'runup' || h!.phase === 'flight');
  const running = inMatch && h!.bats && (h!.phase === 'play');
  const bowlingNow = inMatch && h!.bowls && h!.phase === 'setup';
  return (
    <>
      <div class="cg-hud cd-hud">
        <span class="cd-vs"><Shirt t={you} size={22} /> {you.code} <i>v</i> {them.code} <Shirt t={them} size={22} /></span>
        <span class="muted">{m.overs} over{m.overs > 1 ? 's' : ''}{prefs.watch ? ' · watching' : ''}</span>
        <span style={{ flex: 1 }} />
        {inMatch && !h!.result && h!.phase !== 'break' && (
          <>
            <button class="btn ghost" disabled={simming} onClick={() => sim('over')} title="Let the computer play out this over">Sim over</button>
            <button class="btn ghost" disabled={simming} onClick={() => sim('inn')} title="Let the computer play out this innings">Sim innings</button>
          </>
        )}
        {inMatch && <button class="btn ghost" onClick={() => setCard(true)}>Card</button>}
        <button class="btn ghost" onClick={() => setPaused(true)} aria-label="Pause">II</button>
      </div>
      <div class="cg-center ud-stage cd-stage" ref={box} {...stage}>
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics unavailable</h2><p class="muted">Cover Drive needs WebGL, which this device or browser does not offer.</p><button class="btn primary" onClick={onQuit}>Back</button></div></div>}
        {inMatch && h!.gun && <div class="cd-gun">{h!.gun}</div>}
        {inMatch && h!.msg && <div class={h!.big ? 'tt-big cd-big' : 'tt-banner cd-msg'}>{h!.msg}</div>}
        {inMatch && h!.timing && !h!.msg && <div class={'cd-timing ' + (h!.timing === 'Perfect' ? 'ok' : h!.timing.startsWith('Too') ? 'bad' : h!.timing.includes('dge') ? 'bad' : 'meh')}>{h!.timing}</div>}
        {simming && <div class="tt-banner cd-msg">Simulating…</div>}
        {inMatch && (
          <div class="cd-bottom">
            <div class="cd-controls">
              <div class="cd-left">{batting && <Dial dir={h!.dir} loft={loft} onShot={(d) => { st.press = { dir: d, loft }; setLoft(false); }} onLoft={() => setLoft((v) => !v)} />}</div>
              <div class="cd-mid">
                {bowlingNow && (
                  <div class="cd-bowl">
                    <div class="cd-kinds">{h!.kinds.map((k, i) => <button key={k} class={'btn' + (k === h!.kind ? ' on' : '')} onPointerDown={(e) => { e.stopPropagation(); setKind(k); }}><i>{i + 1}</i> {KIND_NAME[k]}</button>)}</div>
                    <div class="cd-meter"><i ref={meterRef} /></div>
                    <div class="row cd-bowlrow">
                      <button class="btn primary cd-go" {...hold(() => { st.bowl = true; })}>BOWL</button>
                      {h!.canChange && <button class="btn ghost" onClick={() => setChange(true)}>Change bowler</button>}
                    </div>
                  </div>
                )}
              </div>
              <div class="cd-right">
                {running && <><button class="btn primary cd-run" {...hold(() => { st.run = true; })}>RUN</button><button class="btn cd-run" {...hold(() => { st.stop = true; })}>STOP</button></>}
              </div>
            </div>
            <div class="cd-bug">
              <span class="cd-team" style={{ background: h!.col, color: h!.fg }}>{h!.code}</span>
              <span class="cd-score">{h!.runs}/{h!.wkts} <i>{h!.ov}</i></span>
              <span class="cd-need">{h!.chase ? (h!.chase.need > 0 ? `Need ${h!.chase.need} off ${h!.chase.balls}` : 'Won') : `RR ${h!.crr.toFixed(2)}`}</span>
              <span class="cd-bats">{h!.batsmen.map((b, i) => <span key={i} class={b.on ? 'on' : ''}>{b.on ? '▸ ' : ''}{b.name} <b>{b.r}</b><i>({b.b})</i></span>)}</span>
              <span class="cd-bowler">{h!.bowler.name} <b>{h!.bowler.fig}</b></span>
              <span class="cd-over">{h!.over.map((x, i) => <i key={i} class={'cd-chip ' + chip(x)}>{x === '•' ? '0' : x}</i>)}</span>
            </div>
          </div>
        )}
        {toss.stage !== 'done' && !noGL && (
          <div class="overlay"><div class="panel center tt-panel">
            <h2>The toss</h2>
            {toss.stage === 'call' && <><p>{you.name} v {them.name} · {m.overs} over{m.overs > 1 ? 's' : ''} a side</p><p class="muted">Call it in the air:</p><div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={() => { setToss({ stage: 'flip', call: 'H' }); setTimeout(() => setToss({ stage: coin === 'H' ? 'won' : 'lost', call: 'H' }), 1300); }}>Heads</button><button class="btn primary" onClick={() => { setToss({ stage: 'flip', call: 'T' }); setTimeout(() => setToss({ stage: coin === 'T' ? 'won' : 'lost', call: 'T' }), 1300); }}>Tails</button></div></>}
            {toss.stage === 'flip' && <><div class="cd-coin" /><p class="muted">You called {toss.call === 'H' ? 'heads' : 'tails'}…</p></>}
            {toss.stage === 'won' && <><div class={'cd-coin still ' + coin} /><p>It's {coin === 'H' ? 'heads' : 'tails'} — <b>you won the toss!</b></p><div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={() => begin(0)}>Bat first</button><button class="btn primary" onClick={() => begin(1)}>Bowl first</button></div></>}
            {toss.stage === 'lost' && <><div class={'cd-coin still ' + coin} /><p>It's {coin === 'H' ? 'heads' : 'tails'}. {them.name} won the toss and chose to <b>{cpuBats ? 'bat' : 'bowl'}</b>.</p><button class="btn primary" onClick={() => begin(cpuBats ? 1 : 0)}>{cpuBats ? 'Take the field' : 'Pad up'}</button></>}
            {toss.stage === 'auto' && <><div class="cd-coin" /><p>{(coin === 'H' ? you : them).name} won the toss and chose to {cpuBats ? 'bat' : 'bowl'}.</p></>}
          </div></div>
        )}
        {inMatch && h!.phase === 'break' && !card && (
          <div class="overlay"><div class="panel center tt-panel cd-panel">
            <h2>Innings break</h2>
            <Card m={m} i={0} />
            <p class="cd-target">{m.teams[m.inn[1].team].name} need <b>{m.target}</b> to win from {m.overs} over{m.overs > 1 ? 's' : ''} <i>(RRR {((m.target / (m.overs * 6)) * 6).toFixed(2)})</i></p>
            <button class="btn primary" onClick={() => { resume(m); world.current?.snap(); }}>{humanBats(m) ? 'Start the chase' : m.human < 0 ? 'Continue' : 'Take the field'}</button>
          </div></div>
        )}
        {change && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center tt-panel">
            <h3>Who bowls this over?</h3>
            <table class="tt-table cd-table">
              <thead><tr><th>Bowler</th><th>Style</th><th>O</th><th>W-R</th><th /></tr></thead>
              <tbody>{bowlerChoices(m).map((c) => { const o = m.inn[m.cur].bowl[c.k]; return <tr key={c.k} class={c.k === m.inn[m.cur].bowler ? 'you' : ''}><td>{c.p.name}</td><td>{c.p.type ? TYPE_NAME[c.p.type] : ''}</td><td>{oversText(o.balls)}</td><td>{o.wkts}-{o.runs}</td><td><button class="btn" disabled={!c.ok || c.k === m.inn[m.cur].bowler} onClick={() => { pickBowler(m, c.k); setChange(false); }}>Bowl</button></td></tr>; })}</tbody>
            </table>
            <p class="hb-small">A bowler may not bowl two overs in a row, nor more than {Math.max(1, Math.ceil(m.overs / 5))} over{Math.ceil(m.overs / 5) > 1 ? 's' : ''} in all.</p>
            <button class="btn ghost" onClick={() => setChange(false)}>Keep {m.inn[m.cur].bowler >= 0 ? m.teams[1 - m.inn[m.cur].team].players[m.inn[m.cur].bowler].name : ''}</button>
          </div></div>
        )}
        {card && inMatch && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center tt-panel cd-panel">
            <Cards m={m} />
            <button class="btn primary" onClick={() => setCard(false)}>Back to the game</button>
          </div></div>
        )}
        {ended && (
          <div class="overlay"><div class="panel center tt-panel cd-panel">
            <h2 style={{ color: winner(m) === 0 && !prefs.watch ? 'var(--ok)' : undefined }}>{m.result}</h2>
            <Cards m={m} />
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}><button class="btn primary" onClick={onAgain}>Play again</button><button class="btn ghost" onClick={onQuit}>Menu</button></div>
          </div></div>
        )}
        {paused && (
          <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn ghost" onClick={onQuit}>Leave the match</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}><b>Batting:</b> hold arrows or WASD towards where you want the ball to go as you see it (down = straight, down-left = cover, left = point, up-left = third man, up-right = fine leg, right = square leg, down-right = midwicket), then Space or J to play along the ground, Enter, L or K to loft · R run · N stop</p>
            <p class="hb-small"><b>Bowling:</b> 1–6 delivery · arrows or WASD (or tap the pitch) move the target · Space or J bowls — stop the needle in the middle · C scorecard · P pause</p>
          </div></div>
        )}
      </div>
    </>
  );
}

function Menu({ prefs, save, onPlay }: { prefs: Prefs; save(p: Prefs): void; onPlay(): void }) {
  const pick = (you: number) => save({ ...prefs, you, them: prefs.them === you ? (you + 1) % TEAMS.length : prefs.them });
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="tt-menu">
        <h1 class="tt-title cd-title">COVER<span>DRIVE</span></h1>
        <p class="muted">Limited-overs cricket: call the toss, then bat, bowl and chase.</p>
        <h3 class="cd-h">Your side</h3>
        <div class="cd-teams">{TEAMS.map((t, i) => <button key={t.code} class={'cd-teamb' + (prefs.you === i ? ' on' : '')} onClick={() => pick(i)}><Shirt t={t} size={40} /><span>{t.name}</span></button>)}</div>
        <h3 class="cd-h">Opponents</h3>
        <div class="cd-opps">{TEAMS.map((t, i) => <button key={t.code} class={'cd-opp' + (prefs.them === i ? ' on' : '')} disabled={i === prefs.you} title={t.name} onClick={() => save({ ...prefs, them: i })}><Shirt t={t} size={30} /></button>)}</div>
        <p class="muted" style={{ margin: 0 }}>{TEAMS[prefs.you].name} v {TEAMS[prefs.them].name}</p>
        <div class="field"><label>Overs a side</label><div class="seg">{OVERS.map((n) => <button key={n} class={prefs.overs === n ? 'on' : ''} onClick={() => save({ ...prefs, overs: n })}>{n}</button>)}</div></div>
        <div class="field"><label>Match</label><div class="seg"><button class={!prefs.night ? 'on' : ''} onClick={() => save({ ...prefs, night: false })}>Day</button><button class={prefs.night ? 'on' : ''} onClick={() => save({ ...prefs, night: true })}>Under the lights</button></div></div>
        <label class="tt-auto"><input type="checkbox" checked={prefs.watch} onChange={(e) => save({ ...prefs, watch: (e.target as HTMLInputElement).checked })} /> Just watch the computer play itself</label>
        <button class="btn primary big" onClick={onPlay}>Play</button>
        <p class="hb-small">Played {prefs.rec.w + prefs.rec.l + prefs.rec.t} · won {prefs.rec.w} · lost {prefs.rec.l}{prefs.rec.t ? ` · tied ${prefs.rec.t}` : ''}</p>
        <p class="hb-small">Batting: hold arrows or WASD towards where you want the ball to go and press Space to play along the ground or Enter to loft it · R run · N stop. Bowling: 1–6 choose the ball, arrows aim, Space bowls.</p>
      </div>
    </div>
  );
}

function CoverDrive({ sfx, onEnd, level, seed }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(() => {
    const p = { you: 0, them: 1, overs: 2, watch: false, night: true, rec: { w: 0, l: 0, t: 0 }, ...disk.get<Partial<Prefs>>(SAVE, {}) };
    if (p.them === p.you) p.them = (p.you + 1) % TEAMS.length;
    return p;
  });
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [run, setRun] = useState(0);
  const save = (p: Prefs) => { setPrefs(p); disk.set(SAVE, p); };
  const finished = (m: Match) => {
    if (prefs.watch) return;
    const w = winner(m), won = w === 0, tie = w === -2;
    const A = m.inn.find((I) => I.team === 0)!, B = m.inn.find((I) => I.team === 1)!;
    const rec = { ...prefs.rec };
    if (won) rec.w++; else if (tie) rec.t++; else rec.l++;
    save({ ...prefs, rec });
    onEnd({ won, draw: tie, score: A.runs * 10 + B.wkts * 40 + (won ? 500 : 0), text: `${m.result}. ${m.teams[0].code} ${A.runs}/${A.wkts} (${oversText(A.balls)}) v ${m.teams[1].code} ${B.runs}/${B.wkts} (${oversText(B.balls)}).` });
  };
  if (screen === 'play') return <Play key={run} prefs={prefs} level={level} seed={seed + run * 7919} sfx={sfx} onDone={finished} onAgain={() => setRun((n) => n + 1)} onQuit={() => setScreen('menu')} />;
  return <Menu prefs={prefs} save={save} onPlay={() => { setRun((n) => n + 1); setScreen('play'); }} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: CoverDrive,
  rules: `## Goal
Score more runs than the other side. Each side bats once, for the agreed number of overs (six balls each) or until ten of its batters are out. The side batting second chases the target: one more than the first side scored.

## Batting
The bowler runs in and you play your shot as the ball reaches you. **Timing** matters most — the feedback tells you whether you were early, late or perfect. Then pick a shot that suits the ball:
* **Straight, cover and midwicket** drives for full balls — at the stumps, outside off stump, or on your pads.
* **Point** (the cut) and **square** (the pull) for short balls — wide of off stump, or at your body.
* **Third man** (a late cut) and **fine leg** (a glance) steer the ball behind the wicket.
* **Block** to defend. To leave the ball alone, don't play at all.

A **lofted** shot goes over the fielders — and can be caught. Shots along the ground cannot be caught. The ball over the rope along the ground is **four**; over it on the full is **six**.

The batters run when there's a run to be had: press **Run** to go for another, **Stop** to hold back.

## Getting out
**Bowled** — the ball hits the stumps. **Caught** — a fielder catches it before it bounces. **LBW** — leg before wicket: the ball would have hit the stumps but hit your pads first. **Run out** — the fielders throw the ball back to the stumps while a batter is short of the crease.

## Bowling
Choose the delivery — fast, out-swinger, in-swinger, yorker, bouncer or slower ball; for spinners off-break, leg-break, arm ball or flighted — and move the yellow target to where the ball should pitch. Press **Bowl** as the needle passes the middle of the meter: the further from the centre, the more the ball strays. Full balls at the stumps and yorkers are hard to score from; short balls get pulled. A ball too wide or too high is a **wide**: one run, and it must be bowled again. A bowler may not bowl two overs running, nor more than a fifth of the overs. You can change the bowler before the first ball of each over.

## Controls
**Batting:** hold arrows or WASD towards where you want the ball to go, as you see it from behind the bowler — down for straight, down-left cover, left point, up-left third man, up-right fine leg, right square leg, down-right midwicket — and press Space or J for a shot along the ground, or Enter, L or K to loft it. R runs, N stops.

**Bowling:** 1–6 choose the delivery, arrows or WASD move the target, Space or J bowls.

C shows the scorecard and P pauses. **Sim over** and **Sim innings** let the computer play out the rest for you. On a touch screen use the shot dial (tap LOFT first to hit the next shot in the air), the RUN and STOP buttons, and tap the pitch to place the target when bowling. On the easy level a blue dot shows where each ball will pitch.`,
};
export default game;
