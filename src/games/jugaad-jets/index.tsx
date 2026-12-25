/** Jugaad Jets — scrap robots on steam jets. An original arena shooter for one to eight players:
 *  against the computer, together against it, or over WiFi. Screens live here; the match itself in
 *  engine.ts, what you see in view.ts, WiFi in net.ts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import '@fontsource/modak/400.css';
import '@fontsource/baloo-2/800.css';
import './style.css';
import type { ComponentGame, GameProps, RemoteProps } from '../../core/types';
import { disk, recordResult, settings, useStore } from '../../core/store';
import { isTauri } from '../../core/util';
import { go } from '../../app/nav';
import { QR } from '../../net/HostLobby';
import { LiveHost } from '../../net/live';
import { CREATURES, GADGETS, GK, LAUNCHERS, LK, MODES, PAINTS, ROBOTS, RULES, TAPES, TEAM, TK, CK, type LauncherK, type ModeK, type Rules } from './data';
import { newGame, titles, type Game, type Seat } from './engine';
import { MAPS, mapById } from './maps';
import { watchPointer } from './controls';
import { Match } from './match';
import { Guest, HostNet } from './net';
import { Pic, ItemPic, MapPic, RobotPic, fontsReady } from './pics';
import { creature, type C } from './art';
import { Sound } from './sound';
import { Title } from './title';

// ------------------------------------------------------------------ what is remembered
interface Prefs { look: number; paint: number; mode: Exclude<ModeK, 'workshop'>; map: string; players: number; level: 1 | 2 | 3; teams: boolean; target: number; minutes: number; kite: number; gravity: number; steam: number; damage: number; crates: number; start: LauncherK; tapes: boolean; batsOnly: boolean; friendly: boolean; music: boolean; musicVol: number; assist: number; shake: boolean; taught: boolean; best: number }
const BASE: Prefs = { look: 0, paint: 0, mode: 'dangal', map: 'chhat', players: 6, level: 2, teams: false, target: 15, minutes: 5, kite: 60, gravity: 1, steam: 1, damage: 1, crates: 1, start: 'goti', tapes: true, batsOnly: false, friendly: false, music: true, musicVol: 0.6, assist: 1, shake: true, taught: false, best: 0 };
/** the saved choices, without anything this version does not know */
const load = (): Prefs => {
  const q: Prefs = { ...BASE, ...disk.get<Partial<Prefs>>('jugaad-jets', {}) };
  if (!MODES[q.mode] || (q.mode as string) === 'workshop') q.mode = BASE.mode;
  if (!MAPS.some((m) => m.id === q.map)) q.map = BASE.map;
  if (!LAUNCHERS[q.start]) q.start = BASE.start;
  if (!ROBOTS[q.look]) q.look = 0;
  if (!PAINTS[q.paint]) q.paint = 0;
  return q;
};
const BOTS = ['Bijli', 'Chintu', 'Golu', 'Munni', 'Tiku', 'Babli', 'Guddu', 'Chutki'];
const TIPS = ['Steam comes back faster when you stand still — and fastest of all under water.', 'A cricket bat sends bombs and marbles straight back. A knockout that way is a SIXER.', 'Every tape changes every launcher. A Soda Popper with a Spring clears a room.', 'Dash with the whistle: ramming somebody hurts them, not you.', 'The Diwali Rocket hurts you too. Aim it at their feet, not at yours.', 'Smoke from a Dhuan pot hides you from the computer players as well.', 'Listen for the bell at Jhumri Junction. The express does not brake.', 'Shoot the gong in Taara Bagh and everybody flies.', 'You drop your best launcher when you go down. So do they.', 'Hold the Long Pichkari to see further.'];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rulesOf = (p: Prefs): Partial<Rules> => ({ mode: p.mode, map: p.map, teams: p.mode !== 'siege' && p.teams, target: p.mode === 'patang' ? p.kite : p.target, minutes: p.minutes, gravity: p.gravity, steam: p.steam, damage: p.damage, crates: p.crates, start: p.start, tapes: p.tapes, batsOnly: p.batsOnly, friendly: p.friendly });
const myName = () => { const n = settings.get().name.trim(); return !n || n === 'You' ? 'You' : n.slice(0, 14); };

// ------------------------------------------------------------------ small parts
const Big = ({ children, onClick, hot, disabled, cls = '' }: { children: any; onClick(): void; hot?: boolean; disabled?: boolean; cls?: string }) => <button class={`jj-btn${hot ? ' hot' : ''} ${cls}`} disabled={disabled} onClick={onClick}>{children}</button>;
function Seg<T extends string | number | boolean>({ label, value, set, of, note }: { label: string; value: T; set(v: T): void; of: [T, string][]; note?: string }) {
  return <div class="jj-row"><span class="jj-lab">{label}{note && <small>{note}</small>}</span><div class="jj-seg" role="group" aria-label={label}>{of.map(([v, t]) => <button key={String(v)} class={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => set(v)}>{t}</button>)}</div></div>;
}
const YES: [boolean, string][] = [[true, 'On'], [false, 'Off']];
const Page = ({ title, onBack, children, foot }: { title: string; onBack(): void; children: any; foot?: any }) => <div class="jj-page"><div class="jj-head"><button class="jj-btn small" onClick={onBack}>← Back</button><h2>{title}</h2></div><div class="jj-scroll">{children}</div>{foot && <div class="jj-foot">{foot}</div>}</div>;

function RobotShop({ look, paint, set }: { look: number; paint: number; set(look: number, paint: number): void }) {
  const r = ROBOTS[look];
  return (
    <div class="jj-shop">
      <div class="jj-card jj-show"><RobotPic look={look} paint={paint} size={190} live pose={{ hail: true, mood: 'glad' }} /><h3>{r.name}</h3><p class="jj-made">built from a {r.made}</p><p>{r.blurb}</p><p class="jj-trait">{r.trait.text}</p></div>
      <div class="jj-grow">
        <div class="jj-robots">{ROBOTS.map((q, i) => <button key={q.id} class={`jj-tile${i === look ? ' on' : ''}`} aria-pressed={i === look} onClick={() => set(i, paint)}><RobotPic look={i} paint={paint} size={92} /><b>{q.name}</b></button>)}</div>
        <h4>Paint</h4>
        <div class="jj-paints">{PAINTS.map((q, i) => <button key={q.name} class={i === paint ? 'on' : ''} title={q.name} aria-label={q.name} aria-pressed={i === paint} style={{ background: `linear-gradient(135deg, ${q.a} 0 58%, ${q.b} 58%)` }} onClick={() => set(look, i)} />)}<span>{PAINTS[paint].name}</span></div>
      </div>
    </div>
  );
}
function Options({ p, set, sound }: { p: Prefs; set(q: Partial<Prefs>): void; sound: Sound }) {
  return (
    <>
      <Seg label="Music" value={p.music} set={(v) => { set({ music: v }); sound.setMusic(v); }} of={YES} />
      <Seg label="Music volume" value={p.musicVol} set={(v) => { set({ musicVol: v }); sound.musicVol = v; sound.level(); }} of={[[0.3, 'Low'], [0.6, 'Medium'], [1, 'High']]} />
      <Seg label="Help with aiming" note="for thumbs, sticks and keyboard only" value={p.assist} set={(v) => set({ assist: v })} of={[[0, 'None'], [1, 'Some'], [2, 'Aims for me']]} />
      <Seg label="Screen shake" value={p.shake} set={(v) => set({ shake: v })} of={YES} />
    </>
  );
}
function PartsList() {
  return (
    <div class="jj-parts">
      <h3>Launchers</h3>
      <div class="jj-grid">{LK.map((k) => { const l = LAUNCHERS[k]; return <div class="jj-card" key={k}><ItemPic it={{ t: 'launcher', k, tape: null }} size={104} /><b>{l.name}</b><p>{l.blurb}</p><small>{l.spare < 0 ? 'endless' : `${l.mag} + ${l.spare}`} shots · {l.tier === 2 ? 'special' : l.tier ? 'common' : 'you start with it'}</small></div>; })}</div>
      <h3>Tapes</h3><p>Tape one onto any launcher. Each launcher changes in its own way.</p>
      <div class="jj-grid">{TK.map((k) => <div class="jj-card" key={k}><ItemPic it={{ t: 'tape', k }} size={62} /><b>{TAPES[k].name}</b><p>{TAPES[k].blurb}</p></div>)}</div>
      <h3>Gadgets and crates</h3>
      <div class="jj-grid">{GK.map((k) => <div class="jj-card" key={k}><ItemPic it={{ t: 'gadget', k, n: 2 }} size={62} /><b>{GADGETS[k].name}</b><p>{GADGETS[k].blurb}</p></div>)}<div class="jj-card"><ItemPic it={{ t: 'oil' }} size={62} /><b>Oil can</b><p>mends 55 points of damage</p></div><div class="jj-card"><ItemPic it={{ t: 'steam' }} size={62} /><b>Steam bottle</b><p>endless steam for nine seconds</p></div><div class="jj-card"><ItemPic it={{ t: 'tawa' }} size={62} /><b>Iron tawa</b><p>soaks up 60 points of damage</p></div></div>
      <h3>What comes at night</h3>
      <div class="jj-grid">{CK.map((k) => <div class="jj-card" key={k}><Pic w={110} h={84} f={(c: C) => { c.translate(k === 'haathi' ? 46 : 52, k === 'haathi' ? 58 : 46); const s = k === 'haathi' ? 0.44 : 1.5; c.scale(s, s); creature(c, k, 1.1, 1, 1); }} /><b>{CREATURES[k].name}</b><p>{CREATURES[k].blurb}</p></div>)}</div>
    </div>
  );
}

// ------------------------------------------------------------------ a match on the screen
interface StageProps { g: Game; me: number; run: number; host?: HostNet | null; guest?: Guest | null; p: Prefs; set(q: Partial<Prefs>): void; sound: Sound; onOver(): void; onLeave(): void; onRestart?: () => void }
function Stage({ g, me, run, host, guest, p, set, sound, onOver, onLeave, onRestart }: StageProps) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), probe = useRef<HTMLDivElement>(null), m = useRef<Match | null>(null);
  const [part, setPart] = useState(0), [paused, setPaused] = useState(false), tip = useMemo(() => pick(TIPS), [run]), over = useRef(onOver); over.current = onOver;
  useEffect(() => {
    const el = box.current, canvas = cv.current; if (!el || !canvas) return; document.body.classList.add('jj-bare');
    const k = new Match({ canvas, sound, host, guest, assist: p.assist, shake: p.shake, onPause: () => setPaused((v) => !v), onOver: () => over.current() }); m.current = k;
    let raf = 0, last = 0, alive = true, shown = -1;
    const size = () => { const s = probe.current ? getComputedStyle(probe.current) : null, n = (v?: string) => parseFloat(v || '0') || 0; k.resize(Math.max(200, el.clientWidth), Math.max(160, el.clientHeight), Math.min(2, devicePixelRatio || 1), [n(s?.paddingTop), n(s?.paddingRight), n(s?.paddingBottom), n(s?.paddingLeft)]); };
    const loop = (t: number) => { if (!alive) return; const dt = last ? (t - last) / 1000 : 1 / 60; last = t; if (!document.hidden) { try { k.frame(dt); } catch (e) { console.error(e); alive = false; return; } const q = Math.floor(k.ready * 20); if (q !== shown) { shown = q; setPart(k.ready); } } raf = requestAnimationFrame(loop); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => size()) : null; size(); ro?.observe(el);
    fontsReady().then(() => { if (!alive) return; k.start(g, me); raf = requestAnimationFrame(loop); });
    const hide = () => { if (document.hidden && !guest && !host?.people.length) setPaused(true); }; document.addEventListener('visibilitychange', hide);
    try { if (localStorage.getItem('openplay:e2e')) (window as any).__jj = { m: k, get g() { return k.g; } }; } catch { /* no storage */ }
    return () => { alive = false; cancelAnimationFrame(raf); ro?.disconnect(); document.removeEventListener('visibilitychange', hide); k.dispose(); m.current = null; document.body.classList.remove('jj-bare'); };
  }, [run]);
  useEffect(() => { if (m.current) { m.current.paused = paused; m.current.ctl.live = !paused; if (paused) m.current.ctl.clear(); } }, [paused]);
  useEffect(() => { if (m.current) { m.current.ctl.assist = p.assist; m.current.view.calm = !p.shake; } }, [p.assist, p.shake]);
  const net = !!guest || !!host?.people.length;
  return (
    <div class="jj-stage" ref={box}>
      <div class="jj-probe" ref={probe} />
      <canvas ref={cv} class={paused || part < 1 ? '' : 'jj-aim'} />
      {part < 1 && <div class="jj-load"><MapPic id={g.w.def.id} w={300} h={150} /><h2>{g.w.def.name}</h2><div class="jj-bar"><i style={{ width: `${Math.round(part * 100)}%` }} /></div><p>{tip}</p></div>}
      {paused && part >= 1 && (
        <div class="jj-over"><div class="jj-panel">
          <h2>{net ? 'The match goes on…' : 'Tea break'}</h2>
          <Options p={p} set={set} sound={sound} />
          <div class="jj-btns"><Big hot onClick={() => { sound.ui('start'); setPaused(false); }}>Back to it</Big>{onRestart && !net && <Big onClick={onRestart}>Start again</Big>}<Big onClick={onLeave}>{guest ? 'Leave' : 'Leave match'}</Big></div>
        </div></div>
      )}
    </div>
  );
}

function Results({ g, me, best, children }: { g: Game; me: number; best?: number; children: any }) {
  const siege = g.rules.mode === 'siege', won = g.win.includes(me), list = [...g.crew].filter((r) => r.ai >= 0 && !r.gone).sort((a, b) => (g.rules.teams ? g.team[b.team] - g.team[a.team] : 0) || b.score - a.score || b.kos - a.kos), T = titles(g), draw = !siege && g.win.length > 1 && !g.rules.teams;
  const head = siege ? `You held out for ${g.wave} wave${g.wave === 1 ? '' : 's'}` : g.rules.teams ? (g.team[0] === g.team[1] ? 'Honours even' : `${TEAM[g.team[0] > g.team[1] ? 0 : 1].name} wins`) : draw && won ? 'A shared win' : won ? 'You win!' : draw ? `${g.win.map((i) => g.crew[i]?.name).join(' and ')} share it` : `${g.crew[g.win[0]]?.name ?? 'Nobody'} wins`;
  return (
    <div class="jj-over"><div class="jj-panel wide">
      <h2 class={won || siege ? 'good' : ''}>{head}</h2>
      {siege && <p>{g.points} points together{best !== undefined && ` · your best is wave ${Math.max(best, g.wave)}`}</p>}
      {g.rules.teams && <p class="jj-teams"><b style={{ background: TEAM[0].col }}>{g.team[0]}</b> – <b style={{ background: TEAM[1].col }}>{g.team[1]}</b></p>}
      <div class="jj-table">
        <div class="h"><span /><span>Robot</span><span>{siege ? 'Points' : g.rules.mode === 'patang' ? 'Seconds' : 'Score'}</span><span>K.O.</span><span>Out</span><span>Helped</span></div>
        {list.map((r) => <div key={r.id} class={r.id === me ? 'me' : ''} style={g.rules.teams ? { borderLeft: `7px solid ${TEAM[r.team]?.col}` } : undefined}><RobotPic look={r.look} paint={r.paint} size={38} /><span>{r.name}</span><b>{Math.floor(r.score)}</b><span>{r.kos}</span><span>{r.outs}</span><span>{r.assists}</span></div>)}
      </div>
      {!!T.length && <div class="jj-titles">{T.slice(0, 6).map((t) => <div key={t.name}><RobotPic look={g.crew[t.id].look} paint={g.crew[t.id].paint} size={40} pose={{ mood: 'glad' }} /><span><b>{t.name}</b> {g.crew[t.id].name}<small>{t.text}</small></span></div>)}</div>}
      <div class="jj-btns">{children}</div>
    </div></div>
  );
}

// ------------------------------------------------------------------ the game
type Scr = 'title' | 'setup' | 'robot' | 'parts' | 'options' | 'match' | 'results';
function JugaadJets({ seed }: GameProps) {
  const [p, setP] = useState(load), [scr, setScr] = useState<Scr>('title'), [run, setRun] = useState(0), [, tick] = useState(0), st = useStore(settings);
  const sound = useMemo(() => { const s = new Sound(), q = load(); s.musicOn = q.music; s.musicVol = q.musicVol; return s; }, []);
  const g = useRef<Game | null>(null), net = useRef<HostNet | null>(null), pr = useRef(p); pr.current = p;
  const set = (q: Partial<Prefs>) => { const n = { ...pr.current, ...q }; pr.current = n; setP(n); disk.set('jugaad-jets', n); };
  const show = (s: Scr) => { sound.ui(s === 'title' ? 'back' : 'tap'); setScr(s); };
  useEffect(() => { const off = watchPointer(); return () => { off(); sound.stop(); net.current?.live.stop(); }; }, []);
  useEffect(() => { if (scr !== 'match' && scr !== 'results') sound.tune('title'); }, [scr === 'match' || scr === 'results']);
  // guests see what is being chosen
  useEffect(() => { const h = net.current; if (h && scr !== 'match') { h.me = { name: myName(), look: p.look, paint: p.paint }; h.lobby({ host: myName(), map: p.map, text: `${MODES[p.mode].name}${p.teams && p.mode !== 'siege' ? ' in teams' : ''} at ${mapById(p.map).name}` }); } }, [p, scr, st.name]);

  const hostWifi = () => {
    if (net.current) return; const live = new LiveHost({ id: 'jugaad-jets', name: 'Jugaad Jets' }, myName(), 8), h = new HostNet(live, { name: myName(), look: p.look, paint: p.paint });
    net.current = h; h.onChange = () => tick((n) => n + 1); live.sub(() => tick((n) => n + 1)); live.start(); tick((n) => n + 1);
  };
  const stopWifi = () => { net.current?.live.stop(); net.current = null; tick((n) => n + 1); };
  const start = (lesson = false) => {
    sound.ui('start'); const h = lesson ? null : net.current, name = myName();
    if (lesson) { if (net.current) stopWifi(); g.current = newGame({ ...RULES, mode: 'workshop', map: 'chhat' }, [{ name, ai: 0, look: p.look, paint: p.paint }], seed); const me = g.current.crew[0]; me.x = 1500; me.y = 1400; }
    else {
      const people: Seat[] = [{ name, ai: 0, look: p.look, paint: p.paint, team: 0 }, ...(h?.seats() ?? [])], n = Math.max(people.length, Math.min(8, p.players)), used = new Set(people.map((q) => q.look)), looks = ROBOTS.map((_, i) => i).filter((i) => !used.has(i)), names = BOTS.filter((b) => !people.some((q) => q.name === b)).sort(() => Math.random() - 0.5);
      const reds = () => seats.filter((s) => s.team === 0).length, seats = [...people]; for (let i = people.length; i < n; i++) { const look = looks.length ? looks.splice(Math.floor(Math.random() * looks.length), 1)[0] : i % 8; seats.push({ name: names[i % names.length], ai: p.level, look, paint: ROBOTS[look].paint, team: reds() <= seats.length - reds() ? 0 : 1 }); }
      g.current = newGame(rulesOf(p), seats, Math.floor(Math.random() * 1e9)); h?.begin(g.current);
    }
    setRun((r) => r + 1); setScr('match');
  };
  const over = () => {
    const q = g.current!, me = q.crew[0]; if (q.lesson) { set({ taught: true }); g.current = null; setScr('title'); return; }
    const siege = q.rules.mode === 'siege', won = siege ? q.wave >= 5 : q.win.includes(0); recordResult('jugaad-jets', { won, score: siege ? q.points : Math.floor(me.score) }); if (siege && q.wave > p.best) set({ best: q.wave }); setScr('results');
  };
  const leave = () => { net.current?.end(); g.current = null; show(net.current ? 'setup' : 'title'); };

  if ((scr === 'match' || scr === 'results') && g.current) {
    return (
      <div class="jj">
        <Stage key={run} run={run} g={g.current} me={0} host={net.current} p={p} set={set} sound={sound} onOver={over} onLeave={leave} onRestart={() => start(!!g.current?.lesson)} />
        {scr === 'results' && <Results g={g.current} me={0} best={p.best}><Big hot onClick={() => start()}>Play again</Big><Big onClick={() => { net.current?.end(); g.current = null; show('setup'); }}>Change the match</Big><Big onClick={() => { net.current?.end(); g.current = null; show('title'); }}>Menu</Big></Results>}
      </div>
    );
  }
  if (scr === 'robot') return <div class="jj paper"><Page title="Robot workshop" onBack={() => show('title')}><RobotShop look={p.look} paint={p.paint} set={(look, paint) => { sound.ui('tick'); set({ look, paint }); }} /><label class="jj-row"><span class="jj-lab">Your name</span><input type="text" maxLength={14} value={st.name} onInput={(e) => settings.set((s) => ({ ...s, name: (e.target as HTMLInputElement).value }))} /></label></Page></div>;
  if (scr === 'parts') return <div class="jj paper"><Page title="Parts list" onBack={() => show('title')}><PartsList /></Page></div>;
  if (scr === 'options') return <div class="jj paper"><Page title="Settings" onBack={() => show('title')}><Options p={p} set={set} sound={sound} /></Page></div>;
  if (scr === 'setup') return <div class="jj paper"><SetupPage p={p} set={set} sound={sound} net={net.current} hostWifi={hostWifi} stopWifi={stopWifi} onBack={() => show('title')} onStart={() => start()} /></div>;
  return <div class="jj"><TitlePage p={p} onPlay={() => show('setup')} onWifi={() => { show('setup'); if (isTauri()) hostWifi(); }} onLearn={() => start(true)} onRobot={() => show('robot')} onParts={() => show('parts')} onOptions={() => show('options')} /></div>;
}

function TitlePage({ p, onPlay, onWifi, onLearn, onRobot, onParts, onOptions }: { p: Prefs; onPlay(): void; onWifi(): void; onLearn(): void; onRobot(): void; onParts(): void; onOptions(): void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = cv.current, el = box.current, c = e?.getContext('2d') as C | null | undefined; if (!e || !el || !c) return; const T = new Title(); let raf = 0, last = 0, on = true;
    const loop = (t: number) => { if (!on) return; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t; const w = el.clientWidth, h = el.clientHeight, k = Math.min(1.75, devicePixelRatio || 1); if (e.width !== Math.round(w * k) || e.height !== Math.round(h * k)) { e.width = Math.round(w * k); e.height = Math.round(h * k); } if (w && h && !document.hidden) { const tall = h > w * 0.95; try { T.draw(c, dt, w, h, k, p.look, p.paint, { x: w / 2, y: h * (tall ? 0.25 : 0.29), s: Math.min(w / 560, h / (tall ? 640 : 480), 1.45) }); } catch (err) { console.error(err); return; } } raf = requestAnimationFrame(loop); };
    fontsReady().then(() => { if (on) raf = requestAnimationFrame(loop); }); return () => { on = false; cancelAnimationFrame(raf); };
  }, [p.look, p.paint]);
  return (
    <div class="jj-title" ref={box}>
      <canvas ref={cv} aria-label="Jugaad Jets" />
      <div class="jj-menu">
        <Big hot onClick={onPlay} cls="wide">Play</Big>
        <Big onClick={onWifi}>With friends on WiFi</Big>
        <Big onClick={onLearn} cls={p.taught ? '' : 'new'}>Learn to fly</Big>
        <Big onClick={onRobot}>My robot</Big>
        <Big onClick={onParts}>Parts list</Big>
        <Big onClick={onOptions}>Settings</Big>
        <Big onClick={() => go('/')}>Leave</Big>
      </div>
    </div>
  );
}

function SetupPage({ p, set, sound, net, hostWifi, stopWifi, onBack, onStart }: { p: Prefs; set(q: Partial<Prefs>): void; sound: Sound; net: HostNet | null; hostWifi(): void; stopWifi(): void; onBack(): void; onStart(): void }) {
  const [more, setMore] = useState(false), [addr, setAddr] = useState(0), live = net?.live, humans = 1 + (net?.people.filter((q) => q.peer.online).length ?? 0), put = (q: Partial<Prefs>) => { sound.ui('tick'); set(q); }, siege = p.mode === 'siege', kite = p.mode === 'patang', url = live?.addrs.length ? live.joinUrl(live.addrs[addr] || live.addrs[0]) : '', total = Math.max(humans, p.players);
  const odd = p.gravity !== 1 || p.steam !== 1 || p.damage !== 1 || p.crates !== 1 || p.start !== 'goti' || !p.tapes || p.batsOnly || p.friendly;
  return (
    <Page title="Set up a match" onBack={onBack} foot={<><span class="jj-sum">{MODES[p.mode].name} · {mapById(p.map).name} · {humans > 1 ? `${humans} people` : 'you'}{total > humans ? ` + ${total - humans} computer` : ''}</span><Big hot onClick={onStart}>Start</Big></>}>
      <div class="jj-modes">{(['dangal', 'patang', 'siege'] as const).map((k) => <button key={k} class={`jj-tile mode ${k}${p.mode === k ? ' on' : ''}`} aria-pressed={p.mode === k} onClick={() => put({ mode: k })}><b>{MODES[k].name}</b><i>{MODES[k].tag}</i><span>{MODES[k].text}</span>{k === 'siege' && p.best > 0 && <em>best: wave {p.best}</em>}</button>)}</div>
      <h4>Arena</h4>
      <div class="jj-maps">{MAPS.map((m) => <button key={m.id} class={`jj-tile${p.map === m.id ? ' on' : ''}`} aria-pressed={p.map === m.id} onClick={() => put({ map: m.id })}><MapPic id={m.id} /><b>{m.name}</b></button>)}</div>
      <p class="jj-blurb">{mapById(p.map).blurb}</p>
      <div class="jj-cols">
        <div class="jj-card">
          <h4>Who plays</h4>
          <Seg label="Robots in all" value={p.players} set={(v) => put({ players: v })} of={(siege ? [1, 2, 3, 4, 5, 6] : [2, 3, 4, 5, 6, 8]).map((n) => [n, String(n)])} />
          <Seg label="Computer players" value={p.level} set={(v) => put({ level: v })} of={[[1, 'Learner'], [2, 'Regular'], [3, 'Ustad']]} />
          {!siege && <Seg label="Teams" value={p.teams} set={(v) => put({ teams: v })} of={[[false, 'All for themselves'], [true, 'Red against Blue']]} />}
          {!siege && !kite && <Seg label="First to" value={p.target} set={(v) => put({ target: v })} of={[[10, '10'], [15, '15'], [25, '25'], [0, 'No limit']]} />}
          {kite && <Seg label="Hold the kite for" value={p.kite} set={(v) => put({ kite: v })} of={[[40, '40 s'], [60, '60 s'], [90, '90 s']]} />}
          {!siege && <Seg label="Time" value={p.minutes} set={(v) => put({ minutes: v })} of={[[3, '3 min'], [5, '5 min'], [8, '8 min'], [0, 'No limit']]} />}
        </div>
        <div class="jj-card">
          <h4>WiFi</h4>
          {!isTauri() ? <p>To let others join over WiFi, open this game in the OpenPlay app on one device. Everybody else can join from the app or from a browser.</p> : !live ? <><p>Up to eight can play. One device hosts; phones and computers on the same WiFi join from the app or a browser.</p><div class="jj-btns left"><Big onClick={hostWifi}>Host on WiFi</Big><Big onClick={() => go('/join')}>Join a game</Big></div></> : live.error ? <><p>Could not start WiFi hosting: {live.error}</p><Big onClick={stopWifi}>Close</Big></> : !url ? <p>Starting… If nothing appears, check that WiFi is on.</p> : (
            <>
              <div class="jj-wifi"><QR text={url} /><div><span class="jj-made">Room code</span><div class="jj-code">{live.room}</div><p>Scan the code, open <b>http://{live.addrs[addr] || live.addrs[0]}:{live.port}</b>, or choose “Join WiFi game” in OpenPlay.</p>{live.addrs.length > 1 && <select value={addr} onChange={(e) => setAddr(+(e.target as HTMLSelectElement).value)} aria-label="Network">{live.addrs.map((a, i) => <option key={a} value={i}>{a}</option>)}</select>}</div></div>
              <div class="jj-people"><div><RobotPic look={p.look} paint={p.paint} size={36} /><span>{myName()} (host)</span>{p.teams && !siege && <i style={{ background: TEAM[0].col }}>{TEAM[0].name}</i>}</div>{net!.people.filter((q) => q.peer.online).map((q) => <div key={q.peer.id}><RobotPic look={q.look} paint={q.paint} size={36} /><span>{q.peer.name}</span>{p.teams && !siege && <button class="jj-side" style={{ background: TEAM[q.team].col }} onClick={() => { q.team = q.team ? 0 : 1; net!.onChange(); }}>{TEAM[q.team].name}</button>}<button class="jj-btn small" onClick={() => live.kick(q.peer)}>Remove</button></div>)}</div>
              <p class="jj-made">{humans === 1 ? 'Nobody has joined yet. You can also start now: people can join during the match.' : 'More can join, even during the match.'}</p><Big onClick={stopWifi} cls="small">Stop hosting</Big>
            </>
          )}
        </div>
      </div>
      <button class="jj-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? '▾' : '▸'} House rules{odd && <em>changed</em>}</button>
      {more && (
        <div class="jj-card">
          <Seg label="Gravity" value={p.gravity} set={(v) => put({ gravity: v })} of={[[0.45, 'Moon'], [1, 'Normal'], [1.35, 'Heavy']]} />
          <Seg label="Steam" value={p.steam} set={(v) => put({ steam: v })} of={[[0.6, 'Little'], [1, 'Normal'], [1.6, 'Lots'], [0, 'Endless']]} />
          <Seg label="Damage" value={p.damage} set={(v) => put({ damage: v })} of={[[0.6, 'Soft'], [1, 'Normal'], [2, 'Double']]} />
          <Seg label="Crates" value={p.crates} set={(v) => put({ crates: v })} of={[[0.4, 'Few'], [1, 'Normal'], [2.4, 'Everywhere']]} />
          <Seg label="Tapes" value={p.tapes} set={(v) => put({ tapes: v })} of={YES} />
          <Seg label="Cricket bats only" value={p.batsOnly} set={(v) => put({ batsOnly: v })} of={YES} />
          {(p.teams || siege) && <Seg label="Friends can be hurt" value={p.friendly} set={(v) => put({ friendly: v })} of={YES} />}
          {!p.batsOnly && <label class="jj-row"><span class="jj-lab">Everybody starts with</span><select value={p.start} onChange={(e) => put({ start: (e.target as HTMLSelectElement).value as LauncherK })}>{LK.map((k) => <option key={k} value={k}>{LAUNCHERS[k].name}</option>)}</select></label>}
          {odd && <Big cls="small" onClick={() => put({ gravity: 1, steam: 1, damage: 1, crates: 1, start: 'goti', tapes: true, batsOnly: false, friendly: false })}>Back to normal</Big>}
        </div>
      )}
    </Page>
  );
}

// ------------------------------------------------------------------ a guest on WiFi
function Remote({ conn }: RemoteProps) {
  const [p, setP] = useState(load), [, tick] = useState(0), [run, setRun] = useState(0), [done, setDone] = useState(false), sound = useMemo(() => { const s = new Sound(), q = load(); s.musicOn = q.music; s.musicVol = q.musicVol; return s; }, []);
  const set = (q: Partial<Prefs>) => setP((o) => { const n = { ...o, ...q }; disk.set('jugaad-jets', n); return n; });
  const guest = useMemo(() => new Guest(conn), []), shown = useRef<Game | null>(null);
  useEffect(() => {
    guest.onChange = () => { if (guest.g !== shown.current) { shown.current = guest.g; setDone(false); if (guest.g) setRun((r) => r + 1); } tick((n) => n + 1); };
    guest.onChange(); guest.wish(p.look, p.paint); const off = watchPointer(); return () => { off(); guest.dispose(); sound.stop(); };
  }, []);
  const g = guest.g;
  if (g && guest.me >= 0) {
    return (
      <div class="jj">
        <Stage key={run} run={run} g={g} me={guest.me} guest={guest} p={p} set={set} sound={sound} onOver={() => setDone(true)} onLeave={() => conn.leave()} />
        {done && guest.done && <Results g={g} me={guest.me}><p>Waiting for the host to start the next match…</p><Big onClick={() => conn.leave()}>Leave</Big></Results>}
      </div>
    );
  }
  const r = guest.room;
  return (
    <div class="jj paper"><Page title="Jugaad Jets on WiFi" onBack={() => conn.leave()}>
      <p class="jj-blurb">{r ? <><b>{r.host}</b> is setting up: {r.text}. Choose your robot while you wait.</> : 'Joining…'}</p>
      <RobotShop look={p.look} paint={p.paint} set={(look, paint) => { sound.ui('tick'); set({ look, paint }); guest.wish(look, paint); }} />
      {r && <><h4>In the yard</h4><div class="jj-people">{r.people.map((q, i) => <div key={i}><RobotPic look={q.look} paint={q.paint} size={36} /><span>{q.name}{i === 0 ? ' (host)' : ''}</span></div>)}</div></>}
    </Page></div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: JugaadJets,
  Remote,
  rules: `Robots built from a pressure cooker, a tiffin box, a table fan and other good things fly about on steam and knock each other to pieces. Nobody is hurt: they are put back together in a few seconds.

## Flying
- Hold **fly** to rise. Your steam runs down while you fly and comes back when you stand; under water it comes back fastest.
- **Dash** with the whistle costs a quarter of a tank and rams whoever is in the way.
- Press **down** to drop through a ledge, or to dive.

## Fighting
- You carry two **launchers**. The Goti Popper never runs out; the others come out of crates. Knocked-out robots drop theirs.
- **Tape** changes a launcher: Spring makes shots bounce, Magnet bends them, Phataka makes them bang, Kulfi slows whoever is hit, Double Tape fires two at once, Chashma sees and shoots further, Big Dabba holds more.
- The **cricket bat** hits hard and sends bombs and shots back. A knockout that way is a SIXER.
- **Gadgets**: sutli bombs bounce and bang, an anaar sticks and waits, a Dhuan pot makes smoke.
- Keep out of trouble for a few seconds and dents mend themselves. Oil cans mend at once.

## Ways to play
- **Dangal** — everybody for themselves or Red against Blue. The first to the target wins.
- **Catch the Kite** — a point for every second you hold the golden kite. It slows you down, and everybody can see where you are.
- **Night Siege** — together against waves of scrap creatures. Every fifth wave brings the elephant.
- **House rules** change gravity, steam, damage, crates and more, or leave you with cricket bats only.

## Arenas
Purani Chhat has a chimney that lifts you. In Gehri Baoli the water slows you and fills your tank. Ride the crane's magnet at Kabaadkhana and the trolleys at Chai Bagaan. At Jhumri Junction the express runs over whoever is on the track. In Taara Bagh, shoot the gong.

## Controls
**Keyboard and mouse:** A D run · W or Space fly · S down · mouse aims · left button shoots · right button bat · G gadget · T other gadget · Q other launcher · R reload · E take · Shift dash · P pause.
**Keyboard only:** arrow keys fly · X shoots and aims by itself · C bat.
**Gamepad:** left stick · A or left trigger flies · right stick aims · right trigger shoots · B bat · left shoulder gadget · right shoulder dash · Y other launcher · X reload or take.
**Touch:** left thumb flies, right thumb aims and shoots when pushed further out; buttons for the rest.

## WiFi
One device with the OpenPlay app hosts (Play → Host on WiFi). Up to seven more join from the app or a browser with the room code, before or during the match.`,
};
export default game;
