import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findGame } from '../games/catalog';
import type { Action, ComponentGame, CustomViewProps, EndInfo, GameImpl, GameMeta, Level, OptionDef, SeatCfg, TurnGame } from '../core/types';
import type { FunctionComponent } from 'preact';
import { Session } from '../core/session';
import { SceneView } from '../ui/SceneView';
import { disk, recordResult, saves, settings, touchRecent, useStore } from '../core/store';
import { sfx } from '../core/audio';
import { newSeed } from '../core/rng';
import { PCOL } from '../core/scene';
import { isTauri } from '../core/util';
import { GameIcon } from './GameIcon';
import { Modal, RulesText } from './Rules';
import { go } from './nav';
import { HostLobby } from '../net/HostLobby';
import { LanHost } from '../net/lan';

/** for a game hosted over WiFi: who is connected right now */
function WifiStrip({ host }: { host: LanHost }) {
  const [, bump] = useState(0);
  useEffect(() => host.onChange(() => bump((n) => n + 1)), [host]);
  const seats = host.wifiSeats();
  if (!seats.length) return null;
  return (
    <div class="net-strip" aria-label="WiFi players">
      <span class="muted">WiFi</span>
      {seats.map((x) => <span key={x.seat} class={x.online ? 'on' : 'off'} title={x.online ? 'Connected' : 'Disconnected — their seat is kept while they reconnect'}><i />{x.name}{x.online ? '' : ' · reconnecting'}</span>)}
    </div>
  );
}

export const BOT_NAMES = ['Asha', 'Ravi', 'Meera', 'Kabir', 'Zoya', 'Arjun', 'Isha', 'Dev'];
const LEVELS = ['', 'Easy', 'Medium', 'Hard'];

export function defaultOptions(defs?: OptionDef[]) {
  const o: Record<string, any> = {};
  defs?.forEach((d) => (o[d.key] = d.default));
  return o;
}

export function makeSeats(meta: GameMeta, n: number, prev?: SeatCfg[]): SeatCfg[] {
  const st = settings.get();
  return Array.from({ length: n }, (_, i) => {
    if (prev && prev[i] && prev[i].kind !== 'remote') return prev[i];
    if (i === 0) return { kind: 'human', name: st.name || 'You' };
    if (meta.ai) return { kind: 'bot', name: BOT_NAMES[(i - 1) % BOT_NAMES.length], level: st.level };
    return { kind: 'human', name: 'Player ' + (i + 1) };
  });
}

export function GameScreen({ id }: { id: string }) {
  const meta = findGame(id);
  const [impl, setImpl] = useState<GameImpl | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!meta) return;
    touchRecent(id);
    meta.load().then((m) => setImpl(m.default)).catch((e) => setErr(String(e)));
  }, [id]);
  if (!meta) return <div class="setup"><p>Unknown game.</p><button class="btn" onClick={() => go('/')}>Home</button></div>;
  if (err) return <div class="setup"><p>Could not load {meta.name}: {err}</p><button class="btn" onClick={() => go('/')}>Home</button></div>;
  if (!impl) return <div class="setup"><p class="muted">Loading {meta.name}…</p></div>;
  return impl.kind === 'turn' ? <TurnScreen meta={meta} game={impl} /> : <ComponentScreen meta={meta} game={impl} />;
}

function OptionsBox({ defs, value, onChange }: { defs?: OptionDef[]; value: Record<string, any>; onChange(o: Record<string, any>): void }) {
  const shown = (defs || []).filter((d) => !d.when || d.when(value));
  if (!shown.length) return null;
  return (
    <div class="box">
      <h3>Options</h3>
      {shown.map((d) => (
        <div class="field" key={d.key}>
          <label>{d.label}</label>
          {d.type === 'toggle' ? (
            <input type="checkbox" checked={!!value[d.key]} onChange={(e) => onChange({ ...value, [d.key]: (e.target as HTMLInputElement).checked })} />
          ) : d.type === 'number' ? (
            <input type="number" min={d.min} max={d.max} value={value[d.key]} onChange={(e) => onChange({ ...value, [d.key]: +(e.target as HTMLInputElement).value })} style={{ width: '90px' }} />
          ) : (d.choices || []).length <= 4 ? (
            <div class="seg">
              {d.choices!.map((c) => <button key={String(c.value)} class={value[d.key] === c.value ? 'on' : ''} onClick={() => onChange({ ...value, [d.key]: c.value })}>{c.label}</button>)}
            </div>
          ) : (
            <select value={String(value[d.key])} onChange={(e) => { const c = d.choices!.find((c) => String(c.value) === (e.target as HTMLSelectElement).value); onChange({ ...value, [d.key]: c ? c.value : value[d.key] }); }}>
              {d.choices!.map((c) => <option key={String(c.value)} value={String(c.value)}>{c.label}</option>)}
            </select>
          )}
        </div>
      ))}
    </div>
  );
}

function Header({ meta, onRules, onBack }: { meta: GameMeta; onRules(): void; onBack(): void }) {
  return (
    <div class="head">
      <button class="btn icon" onClick={onBack} aria-label="Back">←</button>
      <GameIcon icon={meta.icon} />
      <div class="grow">
        <h2 style={{ margin: 0 }}>{meta.name}</h2>
        <div class="muted">{meta.blurb}</div>
      </div>
      <button class="btn" onClick={onRules}>How to play</button>
    </div>
  );
}

interface Cfg { players: number; seats: SeatCfg[]; options: Record<string, any> }

function TurnScreen({ meta, game }: { meta: GameMeta; game: TurnGame }) {
  const [Custom, setCustom] = useState<FunctionComponent<CustomViewProps> | null>(null);
  useEffect(() => { let on = true; game.custom?.load().then((m) => { if (on) setCustom(() => m.default); }).catch(() => {}); return () => { on = false; }; }, [game]);
  const st = useStore(settings);
  const [cfg, setCfg] = useState<Cfg>(() => {
    const prev = disk.get<Cfg | null>('cfg:' + meta.id, null);
    const players = prev?.players ?? meta.defPlayers ?? meta.players[0];
    const options = { ...defaultOptions(game.options), ...(prev?.options || {}) };
    return { players, seats: makeSeats(meta, players, prev?.seats), options };
  });
  const [sess, setSess] = useState<Session | null>(null);
  const [lobby, setLobby] = useState(false);
  const [rules, setRules] = useState(false);
  const [saved, setSaved] = useState(() => saves.get(meta.id));
  const [, setTick] = useState(0);
  const [hint, setHint] = useState<Action | null>(null);
  const [revealed, setRevealed] = useState(-1);
  const [portrait, setPortrait] = useState(innerHeight > innerWidth);
  const [dismissed, setDismissed] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const recorded = useRef<Session | null>(null);
  const lastViewer = useRef(0);
  const lastMoves = useRef(0);

  useEffect(() => (sess ? sess.sub(() => setTick((t) => t + 1)) : undefined), [sess]);
  useEffect(() => () => sess?.stop(), [sess]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setPortrait(el.clientHeight > el.clientWidth * 1.05));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sess]);

  const setPlayers = (n: number) => setCfg((c) => ({ ...c, players: n, seats: makeSeats(meta, n, c.seats) }));
  const setSeat = (i: number, s: Partial<SeatCfg>) => setCfg((c) => ({ ...c, seats: c.seats.map((x, j) => (j === i ? { ...x, ...s } : x)) }));

  const begin = (s: Session) => {
    sess?.stop();
    recorded.current = null;
    lastMoves.current = 0;
    setDismissed(false);
    setHint(null);
    setRevealed(-1);
    setSess(s);
    s.start();
  };
  const startLocal = (c: Cfg = cfg) => {
    disk.set('cfg:' + meta.id, { ...c, seats: c.seats.map((s) => (s.kind === 'remote' ? { ...s, kind: 'bot' } : s)) });
    begin(new Session({ meta, game, players: c.players, seed: newSeed(), options: c.options, seats: c.seats }));
  };
  const resume = () => {
    const sv = saves.get(meta.id);
    if (!sv) return;
    try {
      begin(new Session({ meta, game, players: sv.players, seed: sv.seed, options: sv.options, seats: sv.seats, state: sv.state }));
    } catch {
      saves.clear(meta.id);
      setSaved(null);
    }
  };

  // persist + stats + sounds
  if (sess) {
    if (sess.moves !== lastMoves.current) {
      lastMoves.current = sess.moves;
      if (hint) setTimeout(() => setHint(null));
      const a = sess.last?.a;
      if (a) {
        const snd = game.sound ? game.sound(a) : meta.cat === 'cards' || meta.cat === 'solitaire' || meta.cat === 'casino' ? 'card' : 'move';
        if (snd) sfx.play(snd, 0.8);
      }
      if (!sess.result && !sess.hasRemote()) saves.set(meta.id, sess.save());
    }
    if (sess.result && recorded.current !== sess) {
      recorded.current = sess;
      saves.clear(meta.id);
      const humans = sess.humanSeats();
      const r = sess.result;
      if (humans.length === 1) {
        const h = humans[0];
        const won = r.winners.includes(h);
        recordResult(meta.id, { won: r.draw ? undefined : won, draw: r.draw, score: r.scores?.[h], lowIsBetter: r.low, time: r.time });
        sfx.play(r.draw ? 'chime' : won ? 'win' : 'lose');
      } else {
        recordResult(meta.id, { draw: r.draw });
        sfx.play('win');
      }
    }
  }

  if (lobby)
    return (
      <HostLobby meta={meta} game={game} cfg={cfg} onCancel={() => setLobby(false)}
        onStart={(s: Session) => { setLobby(false); begin(s); }} />
    );

  if (!sess) {
    const [mn, mx] = meta.players;
    const labels = game.seatLabels ? game.seatLabels(cfg.options, cfg.players) : [];
    return (
      <div class="setup">
        <Header meta={meta} onRules={() => setRules(true)} onBack={() => go('/')} />
        {saved && (
          <div class="box row">
            <span class="grow">You have an unfinished game.</span>
            <button class="btn primary" onClick={resume}>Resume</button>
            <button class="btn" onClick={() => { saves.clear(meta.id); setSaved(null); }}>Discard</button>
          </div>
        )}
        {mx > 1 && (
          <div class="box">
            <h3>Players</h3>
            {mn !== mx && (
              <div class="field">
                <label>Number of players</label>
                <div class="seg">
                  {(meta.counts || Array.from({ length: mx - mn + 1 }, (_, i) => mn + i)).map((n) => <button key={n} class={cfg.players === n ? 'on' : ''} onClick={() => setPlayers(n)}>{n}</button>)}
                </div>
              </div>
            )}
            {cfg.seats.map((s, i) => (
              <div class="seat" key={i}>
                <span class="dot" style={{ background: PCOL[i % PCOL.length] }} />
                {labels[i] && <span class="role">{labels[i]}</span>}
                <input type="text" value={s.name} maxLength={14} onInput={(e) => setSeat(i, { name: (e.target as HTMLInputElement).value })} aria-label={`Seat ${i + 1} name`} />
                <select value={s.kind === 'bot' ? 'bot' + (s.level || 2) : s.kind} onChange={(e) => {
                  const v = (e.target as HTMLSelectElement).value;
                  if (v.startsWith('bot')) setSeat(i, { kind: 'bot', level: +v.slice(3) as Level, name: s.kind === 'bot' ? s.name : BOT_NAMES[(i + 7) % BOT_NAMES.length] });
                  else setSeat(i, { kind: 'human', name: s.kind === 'human' ? s.name : i === 0 ? st.name : 'Player ' + (i + 1) });
                }}>
                  <option value="human">Player on this device</option>
                  {meta.ai && <option value="bot1">Computer · Easy</option>}
                  {meta.ai && <option value="bot2">Computer · Medium</option>}
                  {meta.ai && <option value="bot3">Computer · Hard</option>}
                </select>
              </div>
            ))}
            {cfg.players === 2 && <div class="row"><button class="btn" onClick={() => setCfg((c) => ({ ...c, seats: [c.seats[1], c.seats[0]] }))}>⇅ Swap seats</button></div>}
          </div>
        )}
        <OptionsBox defs={game.options} value={cfg.options} onChange={(o) => setCfg((c) => ({ ...c, options: o }))} />
        <div class="row" style={{ marginTop: '14px' }}>
          <button class="btn primary big" onClick={() => startLocal()}>Play</button>
          {meta.lan && isTauri() && <button class="btn big" onClick={() => setLobby(true)}>Host WiFi game</button>}
        </div>
        {meta.lan && !isTauri() && <p class="muted">WiFi games can be hosted from the OpenPlay app. Phones can join from a browser.</p>}
        {rules && <Modal title={`How to play ${meta.name}`} onClose={() => setRules(false)}><RulesText text={game.rules} /></Modal>}
      </div>
    );
  }

  // ---------- playing ----------
  const humans = sess.humanSeats();
  const acting = sess.acting();
  const actingHumans = acting.filter((s) => humans.includes(s));
  let viewer = humans.length ? humans[0] : 0;
  if (humans.length > 1) viewer = actingHumans.length ? actingHumans[0] : lastViewer.current;
  lastViewer.current = viewer;
  const hiddenHotseat = !!sess.engine.hidden && humans.length > 1;
  const curtain = hiddenHotseat && actingHumans.includes(viewer) && revealed !== viewer && !sess.result;
  const legal = curtain ? [] : sess.legal(viewer);
  const names = sess.seats.map((s) => s.name);
  let scene;
  let sceneErr = '';
  try {
    scene = game.scene(sess.view(viewer), { seat: viewer, legal, names, portrait, players: sess.players, local: sess.seats.map((s) => s.kind === 'human'), settings: st, acting });
  } catch (e) {
    console.error(e);
    sceneErr = String(e);
  }
  let status = sess.status(viewer);
  if (!status) {
    if (sess.result) status = '';
    else if (actingHumans.includes(viewer)) status = humans.length > 1 ? `${names[viewer]}'s turn` : 'Your turn';
    else if (sess.thinking >= 0) status = `${names[sess.thinking]} is thinking…`;
    else if (acting.length) status = `Waiting for ${acting.map((a) => names[a]).join(', ')}`;
  }
  const r = sess.result;
  let title = '';
  if (r) {
    if (r.draw) title = 'Draw';
    else if (!r.winners.length) title = 'Game over';
    else if (humans.length === 1) title = r.winners.includes(humans[0]) ? 'You win!' : `${r.winners.map((w) => names[w]).join(' & ')} won`;
    else title = `${r.winners.map((w) => names[w]).join(' & ')} won!`;
  }
  const doHint = async () => {
    const a = await sess.hint(viewer);
    if (a) setHint(a);
  };

  return (
    <div class="screen">
      <div class="gbar">
        <button class="btn icon" onClick={() => { sess.stop(); setSess(null); setSaved(saves.get(meta.id)); }} aria-label="Back to setup">←</button>
        <span class="title hide-sm">{meta.name}</span>
        <span class="status">{status}</span>
        {st.hints && actingHumans.includes(viewer) && !sess.hasRemote() && <button class="btn" onClick={doHint}>Hint</button>}
        {sess.canUndo() && <button class="btn" onClick={() => sess.undo()}>Undo</button>}
        {!sess.hasRemote() && <button class="btn hide-sm" onClick={() => startLocal({ players: sess.players, seats: sess.seats, options: sess.options })}>New</button>}
        <button class="btn icon" onClick={() => setRules(true)} aria-label="How to play">?</button>
      </div>
      {sess.net?.host instanceof LanHost && <WifiStrip host={sess.net.host} />}
      <div class="stage" ref={stageRef}>
        {Custom && game.custom!.when(sess.options) ? <Custom view={sess.view(viewer)} legal={legal} interactive={!curtain && legal.length > 0} seat={viewer} names={names} hint={hint} onAction={(a) => sess.act(viewer, a)} local={sess.seats.map((s) => s.kind === 'human')} />
          : scene && <SceneView scene={scene} legal={legal} interactive={!curtain && legal.length > 0} onAction={(a) => sess.act(viewer, a)} hint={hint} />}
        {sceneErr && <div class="empty">Display error: {sceneErr}</div>}
        {curtain && (
          <div class="overlay">
            <div class="panel center">
              <h2>Pass to {names[viewer]}</h2>
              <p class="muted">Other players, please look away.</p>
              <button class="btn primary big" onClick={() => setRevealed(viewer)}>I'm {names[viewer]} — show my turn</button>
            </div>
          </div>
        )}
        {r && !dismissed && (
          <div class="overlay">
            <div class="panel center">
              <h2>{title}</h2>
              {r.text && <p>{r.text}</p>}
              {r.scores && (
                <div class="result-scores">
                  {r.scores.map((s, i) => <div key={i}><span>{names[i]}</span><b>{s}</b></div>)}
                </div>
              )}
              <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
                {!sess.hasRemote() && <button class="btn primary" onClick={() => startLocal({ players: sess.players, seats: sess.seats, options: sess.options })}>Play again</button>}
                <button class="btn" onClick={() => setDismissed(true)}>View board</button>
                <button class="btn" onClick={() => { sess.stop(); setSess(null); }}>Setup</button>
                <button class="btn" onClick={() => go('/')}>Home</button>
              </div>
            </div>
          </div>
        )}
      </div>
      {rules && <Modal title={`How to play ${meta.name}`} onClose={() => setRules(false)}><RulesText text={game.rules} /></Modal>}
    </div>
  );
}

function ComponentScreen({ meta, game }: { meta: GameMeta; game: ComponentGame }) {
  const st = useStore(settings);
  const needsSetup = !!(game.options?.length || game.localPlayers);
  const [opts, setOpts] = useState<Record<string, any>>(() => ({ ...defaultOptions(game.options), ...disk.get('opts:' + meta.id, {}) }));
  const [players, setPlayers] = useState(() => disk.get('players:' + meta.id, meta.defPlayers ?? meta.players[0]));
  const [humans, setHumans] = useState<boolean[]>(() => disk.get('humans:' + meta.id, [true, false, false, false]));
  const [run, setRun] = useState(needsSetup ? 0 : 1);
  const [end, setEnd] = useState<EndInfo | null>(null);
  const [rules, setRules] = useState(false);
  const seed = useMemo(() => newSeed(), [run]);
  const start = () => {
    disk.set('opts:' + meta.id, opts);
    disk.set('players:' + meta.id, players);
    disk.set('humans:' + meta.id, humans);
    setEnd(null);
    setRun((r) => r + 1);
  };
  const onEnd = (e: EndInfo) => {
    recordResult(meta.id, e);
    if (e.quiet) return;
    sfx.play(e.won ? 'win' : e.draw ? 'chime' : 'lose');
    setEnd(e);
  };

  if (run === 0) {
    const [mn, mx] = meta.players;
    return (
      <div class="setup">
        <Header meta={meta} onRules={() => setRules(true)} onBack={() => go('/')} />
        {game.localPlayers && mx > 1 && (
          <div class="box">
            <h3>Players</h3>
            {mn !== mx && (
              <div class="field">
                <label>Number of players</label>
                <div class="seg">{(meta.counts || Array.from({ length: mx - mn + 1 }, (_, i) => mn + i)).map((n) => <button key={n} class={players === n ? 'on' : ''} onClick={() => setPlayers(n)}>{n}</button>)}</div>
              </div>
            )}
            {Array.from({ length: players }, (_, i) => (
              <div class="seat" key={i}>
                <span class="dot" style={{ background: PCOL[i] }} />
                <span style={{ minWidth: '90px' }}>Player {i + 1}</span>
                <div class="seg">
                  <button class={humans[i] ? 'on' : ''} onClick={() => setHumans((h) => h.map((x, j) => (j === i ? true : x)))}>Human</button>
                  <button class={!humans[i] ? 'on' : ''} disabled={!meta.ai} onClick={() => setHumans((h) => h.map((x, j) => (j === i ? false : x)))}>Computer</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <OptionsBox defs={game.options} value={opts} onChange={setOpts} />
        <div class="row" style={{ marginTop: '14px' }}><button class="btn primary big" onClick={start}>Play</button></div>
        {rules && <Modal title={`How to play ${meta.name}`} onClose={() => setRules(false)}><RulesText text={game.rules} /></Modal>}
      </div>
    );
  }

  const C = game.Component;
  return (
    <div class="screen">
      <div class="gbar">
        <button class="btn icon" onClick={() => (needsSetup ? setRun(0) : go('/'))} aria-label="Back">←</button>
        <span class="title">{meta.name}</span>
        <span class="status" />
        <button class="btn" onClick={start}>New</button>
        <button class="btn icon" onClick={() => setRules(true)} aria-label="How to play">?</button>
      </div>
      <div class="stage">
        <div class="comp">
          <C key={run} options={opts} seed={seed} settings={st} sfx={sfx} players={players} humans={humans.slice(0, players)} level={st.level} onEnd={onEnd} newGame={run} />
        </div>
        {end && (
          <div class="overlay">
            <div class="panel center">
              <h2>{end.won ? 'You win!' : end.draw ? 'Draw' : end.text && end.won === undefined ? 'Game over' : 'Game over'}</h2>
              {end.text && <p>{end.text}</p>}
              {typeof end.score === 'number' && <p>Score: <b>{end.score}</b></p>}
              <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
                <button class="btn primary" onClick={start}>Play again</button>
                <button class="btn" onClick={() => setEnd(null)}>Close</button>
                <button class="btn" onClick={() => go('/')}>Home</button>
              </div>
            </div>
          </div>
        )}
      </div>
      {rules && <Modal title={`How to play ${meta.name}`} onClose={() => setRules(false)}><RulesText text={game.rules} /></Modal>}
    </div>
  );
}
