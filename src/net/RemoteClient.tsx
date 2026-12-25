import { useEffect, useRef, useState } from 'preact/hooks';
import { GAMES } from '../games/registry';
import type { FunctionComponent } from 'preact';
import type { ComponentGame, CustomViewProps, TurnGame } from '../core/types';
import type { LiveConn } from './live';
import { settings, useStore } from '../core/store';
import { SceneView } from '../ui/SceneView';
import { sfx } from '../core/audio';
import { makeClient, type ClientTransport, type LobbyMsg, type StateMsg } from './lan';
import { go, queryParam } from '../app/nav';
import { isTauri } from '../core/util';
import { PCOL } from '../core/scene';
import { Modal, RulesText } from '../app/Rules';

type Phase = 'form' | 'connecting' | 'lobby' | 'game' | 'reconnecting' | 'error' | 'ended';

export function RemoteClient() {
  const st = useStore(settings);
  const url = queryParam('url') || `ws://${queryParam('host') || location.host}/ws`;
  const [room, setRoom] = useState(queryParam('room') || '');
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('openplay:remote-name') || (st.name !== 'You' ? st.name : ''); } catch { return ''; }
  });
  const [phase, setPhase] = useState<Phase>('form');
  const [msg, setMsg] = useState('');
  const [lobby, setLobby] = useState<LobbyMsg | null>(null);
  const [game, setGame] = useState<TurnGame | null>(null);
  const [Custom, setCustom] = useState<FunctionComponent<CustomViewProps> | null>(null);
  /** a real-time game draws its own view and talks over this line */
  const [live, setLive] = useState<ComponentGame | null>(null);
  const line = useRef<(LiveConn & { feed(d: any): void }) | null>(null);
  const [title, setTitle] = useState('');
  const [state, setState] = useState<StateMsg | null>(null);
  const [portrait, setPortrait] = useState(innerHeight > innerWidth);
  const [rules, setRules] = useState(false);
  const client = useRef<ClientTransport | null>(null);
  const phaseRef = useRef<Phase>('form');
  const lastSeq = useRef(-1);
  const tries = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  const tokenKey = () => 'openplay:token:' + url + ':' + room;

  const handle = async (m: any) => {
    switch (m.t) {
      case 'welcome':
        try { sessionStorage.setItem(tokenKey(), m.token); } catch { /* ignore */ }
        if (phaseRef.current !== 'game') setP('lobby');
        break;
      case 'deny':
        setMsg(m.reason);
        setP('error');
        client.current?.close();
        break;
      case 'lobby':
        setLobby(m);
        setTitle(m.title);
        break;
      case 'start': {
        const meta = GAMES.find((g) => g.id === m.game);
        if (!meta) { setMsg('This game is not available in this version of OpenPlay.'); setP('error'); return; }
        setTitle(meta.name);
        // messages can arrive while the game is still loading: keep them
        if (m.live && !line.current) {
          const subs = new Set<(d: any) => void>(), early: any[] = [];
          line.current = {
            id: m.seat, name: name.trim(), lost: false,
            send: (d) => client.current?.send({ t: 'live', d }),
            on: (f) => { subs.add(f); for (const d of early.splice(0)) f(d); return () => { subs.delete(f); }; },
            feed: (d) => { if (subs.size) subs.forEach((f) => f(d)); else if (early.length < 400) early.push(d); },
            leave: () => leave(),
          };
        }
        const impl = (await meta.load()).default;
        if (impl.kind !== 'turn') {
          if (!m.live || !impl.Remote) { setMsg('This game cannot be played over WiFi in this version of OpenPlay.'); setP('error'); return; }
          if (line.current) line.current.lost = false;
          setLive(impl);
          setP('game');
          break;
        }
        setGame(impl);
        if (impl.custom?.remote && impl.custom.when(m.options ?? {})) impl.custom.load().then((c) => setCustom(() => c.default)).catch(() => {}); else setCustom(null);
        setP('game');
        sfx.play('chime');
        break;
      }
      case 'state':
        if (m.seq !== lastSeq.current) {
          lastSeq.current = m.seq;
          sfx.play('card', 0.6);
          if (m.result) sfx.play(m.result.winners.includes(m.seat) ? 'win' : 'lose');
          else if (m.legal?.length) sfx.play('turn', 0.6);
        }
        setState(m);
        break;
      case 'live':
        line.current?.feed(m.d);
        break;
      case 'end':
        line.current = null;
        setLive(null);
        setMsg(m.reason || 'The game has ended.');
        setP('ended');
        break;
    }
  };

  /** a dropped connection during a game is retried for about half a minute; the host keeps the seat */
  const retry = () => {
    if (tries.current >= 12) { setMsg('Connection to the host was lost.'); setP('error'); return; }
    tries.current++;
    if (line.current) line.current.lost = true;
    if (phaseRef.current !== 'reconnecting') setP('reconnecting');
    setMsg(`Connection lost — reconnecting (${tries.current})…`);
    setTimeout(() => { if (phaseRef.current === 'reconnecting') connect(true); }, 2500);
  };
  const connect = async (again = false) => {
    if (!/^\d{4}$/.test(room) || !name.trim()) return;
    try { localStorage.setItem('openplay:remote-name', name.trim()); } catch { /* ignore */ }
    const old = client.current;
    const c = makeClient();
    client.current = c;
    old?.close();
    c.on((e) => {
      if (client.current !== c) return;
      if (e.kind === 'msg') { tries.current = 0; try { handle(JSON.parse(e.data!)); } catch { /* ignore */ } }
      if (e.kind === 'close' && phaseRef.current !== 'ended' && phaseRef.current !== 'error') {
        if (['game', 'lobby', 'reconnecting'].includes(phaseRef.current)) retry();
        else { setMsg('Connection to the host was lost.'); setP('error'); }
      }
    });
    if (!again) setP('connecting');
    try {
      await c.connect(url);
      let token = '';
      try { token = sessionStorage.getItem(tokenKey()) || ''; } catch { /* ignore */ }
      c.send({ t: 'hello', room, name: name.trim(), token });
    } catch (e: any) {
      if (again && client.current === c) { retry(); return; }
      setMsg(e?.message || 'Could not reach the host.');
      setP('error');
    }
  };

  useEffect(() => {
    if (room && name) connect();
    const ping = setInterval(() => client.current?.send({ t: 'ping' }), 20000);
    return () => { clearInterval(ping); client.current?.close(); };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setPortrait(el.clientHeight > el.clientWidth * 1.05));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const leave = () => { client.current?.close(); line.current = null; setLive(null); setMsg('You left the game.'); setP('ended'); if (isTauri()) go('/'); };

  if ((phase === 'game' || phase === 'reconnecting') && live?.Remote && line.current) {
    const V = live.Remote;
    return (
      <div class="screen">
        <div class="stage">
          {phase === 'reconnecting' && <div class="net-banner">{msg}</div>}
          <div class="comp"><V conn={line.current} settings={st} sfx={sfx} /></div>
        </div>
      </div>
    );
  }

  if ((phase === 'game' || phase === 'reconnecting') && game && state) {
    let scene, err = '';
    try {
      scene = game.scene(state.view, { seat: state.seat, legal: state.legal, names: state.names, portrait, players: state.players, local: state.local, settings: st, acting: state.acting });
    } catch (e) { err = String(e); }
    const r = state.result;
    const mine = state.legal.length > 0;
    const status = state.status || (r ? '' : mine ? 'Your turn' : state.thinking >= 0 ? `${state.names[state.thinking]} is thinking…` : `Waiting for ${state.acting.map((a) => state.names[a]).join(', ')}`);
    return (
      <div class="screen">
        <div class="gbar">
          <button class="btn icon" onClick={leave} aria-label="Leave">←</button>
          <span class="title hide-sm">{title}</span>
          <span class="status"><b style={{ color: PCOL[state.seat % PCOL.length] }}>●</b> {status}</span>
          <button class="btn icon" onClick={() => setRules(true)} aria-label="How to play">?</button>
        </div>
        <div class="stage" ref={stageRef}>
          {phase === 'reconnecting' && <div class="net-banner">{msg}</div>}
          {Custom ? <Custom view={state.view} legal={state.legal} interactive={mine && !r && phase === 'game'} seat={state.seat} names={state.names} hint={null} onAction={(a) => client.current?.send({ t: 'act', seat: state.seat, a })} local={state.names.map((_: string, i: number) => i === state.seat)} /> : scene && <SceneView scene={scene} legal={state.legal} interactive={mine && !r && phase === 'game'} onAction={(a) => client.current?.send({ t: 'act', seat: state.seat, a })} />}
          {err && <div class="empty">{err}</div>}
          {r && (
            <div class="overlay" style={{ pointerEvents: 'none' }}>
              <div class="panel center" style={{ pointerEvents: 'auto' }}>
                <h2>{r.draw ? 'Draw' : !r.winners.length ? 'Game over' : r.winners.includes(state.seat) ? 'You win!' : `${r.winners.map((w) => state.names[w]).join(' & ')} won`}</h2>
                {r.text && <p>{r.text}</p>}
                {r.scores && <div class="result-scores">{r.scores.map((s, i) => <div key={i}><span>{state.names[i]}</span><b>{s}</b></div>)}</div>}
                <p class="muted">Waiting for the host to start another game…</p>
              </div>
            </div>
          )}
        </div>
        {rules && <Modal title={`How to play ${title}`} onClose={() => setRules(false)}><RulesText text={game.rules} /></Modal>}
      </div>
    );
  }

  return (
    <div class="setup">
      <div class="head">
        {isTauri() && <button class="btn icon" onClick={() => { client.current?.close(); go('/join'); }} aria-label="Back">←</button>}
        <div class="grow">
          <h2 style={{ margin: 0 }}>OpenPlay · WiFi game</h2>
          <div class="muted">{title || 'Join a game hosted on this network'}</div>
        </div>
      </div>
      {phase === 'form' && (
        <div class="box">
          <div class="field"><label>Your name</label><input type="text" maxLength={14} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
          <div class="field"><label>Room code</label><input type="text" inputMode="numeric" maxLength={4} value={room} onInput={(e) => setRoom((e.target as HTMLInputElement).value.replace(/\D/g, ''))} style={{ width: '110px', letterSpacing: '.2em' }} /></div>
          <button class="btn primary big" disabled={!name.trim() || room.length !== 4} onClick={() => { tries.current = 0; connect(); }}>Join game</button>
        </div>
      )}
      {phase === 'connecting' && <div class="box">Connecting…</div>}
      {phase === 'lobby' && (
        <div class="box">
          <h3>You're in!</h3>
          {lobby ? (
            <>
              <p><b>{lobby.title}</b> hosted by {lobby.host}. Waiting for the host to start…</p>
              <div class="list">
                {lobby.seats.map((s, i) => (
                  <div class="li" key={i}>
                    <span class="dot" style={{ width: '12px', height: '12px', borderRadius: '50%', background: PCOL[i % PCOL.length], display: 'inline-block' }} />
                    <span class="grow">{s.kind === 'remote' && !s.taken ? <span class="muted">open seat</span> : s.name}{i === lobby.seat ? ' (you)' : ''}</span>
                    <span class="muted">{s.kind === 'bot' ? 'computer' : s.kind === 'remote' ? 'WiFi' : 'host device'}</span>
                  </div>
                ))}
              </div>
            </>
          ) : <p>Waiting for the host…</p>}
        </div>
      )}
      {(phase === 'error' || phase === 'ended') && (
        <div class="box">
          <p>{msg}</p>
          <div class="row">
            <button class="btn primary" onClick={() => { tries.current = 0; connect(); }}>Rejoin</button>
            <button class="btn" onClick={() => setP('form')}>Change name or code</button>
          </div>
        </div>
      )}
    </div>
  );
}
