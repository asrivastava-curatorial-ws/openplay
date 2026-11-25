import { useEffect, useMemo, useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import type { GameMeta, Level, SeatCfg, TurnGame } from '../core/types';
import type { Session } from '../core/session';
import { LanHost } from './lan';
import { PCOL } from '../core/scene';
import { BOT_NAMES } from '../app/GameScreen';

export function QR({ text }: { text: string }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [text]);
  return <div class="qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

interface Props {
  meta: GameMeta;
  game: TurnGame;
  cfg: { players: number; seats: SeatCfg[]; options: Record<string, any> };
  onCancel(): void;
  onStart(s: Session): void;
}

export function HostLobby({ meta, game, cfg, onCancel, onStart }: Props) {
  const host = useMemo(() => {
    // by default every seat except the host's becomes a WiFi seat
    const seats: SeatCfg[] = cfg.seats.map((s, i) => (i === 0 ? { ...s, kind: 'human' } : { kind: 'remote', name: 'WiFi player' }));
    return new LanHost(meta, game, cfg.players, cfg.options, seats);
  }, []);
  const [, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [addrIdx, setAddrIdx] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const un = host.onChange(() => setTick((t) => t + 1));
    host.start().catch((e) => setErr(String(e)));
    return () => {
      un();
      if (!host.session) host.stop();
    };
  }, []);

  const url = host.addrs.length ? host.joinUrl(host.addrs[addrIdx] || host.addrs[0]) : '';
  const joined = host.seats.filter((s) => s.kind === 'remote' && s.client != null).length;
  const waiting = host.seats.filter((s) => s.kind === 'remote' && s.client == null).length;

  const start = () => {
    setStarted(true);
    const s = host.startGame();
    (s as any).lan = host;
    onStart(s);
  };

  return (
    <div class="setup">
      <div class="head">
        <button class="btn icon" onClick={() => { host.stop(); onCancel(); }} aria-label="Back">←</button>
        <div class="grow">
          <h2 style={{ margin: 0 }}>Host {meta.name} on WiFi</h2>
          <div class="muted">Everyone must be on the same WiFi network.</div>
        </div>
      </div>
      {err && <div class="box" style={{ borderColor: 'var(--bad)' }}>Could not start WiFi hosting: {err}</div>}
      {!err && !host.addrs.length && <div class="box muted">Starting… If nothing appears, check that WiFi is turned on.</div>}
      {url && (
        <div class="box">
          <div class="row" style={{ alignItems: 'flex-start', gap: '18px' }}>
            <QR text={url} />
            <div class="grow" style={{ minWidth: '200px' }}>
              <h3>Room code</h3>
              <div class="code">{host.room}</div>
              <p><b>Phones:</b> scan the code with the camera, or open <b>http://{host.addrs[addrIdx]}:{host.port}</b> in a browser.</p>
              <p><b>Computers or phones with OpenPlay:</b> tap <b>Join WiFi game</b> and enter the room code.</p>
              {host.addrs.length > 1 && (
                <div class="field">
                  <label>Network</label>
                  <select value={addrIdx} onChange={(e) => setAddrIdx(+(e.target as HTMLSelectElement).value)}>
                    {host.addrs.map((a, i) => <option key={a} value={i}>{a}</option>)}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <div class="box">
        <h3>Seats</h3>
        {host.seats.map((s, i) => (
          <div class="seat" key={i}>
            <span class="dot" style={{ background: PCOL[i % PCOL.length] }} />
            <span style={{ minWidth: '120px', fontWeight: 700 }}>{s.kind === 'remote' && s.client == null ? <span class="muted">waiting…</span> : s.name}</span>
            {i === 0 ? (
              <span class="muted">you (host)</span>
            ) : (
              <select value={s.kind === 'bot' ? 'bot' + (s.level || 2) : s.kind} onChange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                if (v === 'remote') host.setSeat(i, { kind: 'remote', name: 'WiFi player', client: undefined });
                else if (v === 'human') host.setSeat(i, { kind: 'human', name: 'Player ' + (i + 1) });
                else host.setSeat(i, { kind: 'bot', level: +v.slice(3) as Level, name: BOT_NAMES[(i - 1) % BOT_NAMES.length] });
              }}>
                <option value="remote">WiFi player</option>
                <option value="human">Player on this device</option>
                {meta.ai && <option value="bot1">Computer · Easy</option>}
                {meta.ai && <option value="bot2">Computer · Medium</option>}
                {meta.ai && <option value="bot3">Computer · Hard</option>}
              </select>
            )}
            {s.kind === 'remote' && s.client != null && <button class="btn" onClick={() => host.kick(s.client!)}>Remove</button>}
          </div>
        ))}
        <p class="muted">{joined} joined{waiting ? ` · ${waiting} WiFi seat${waiting > 1 ? 's' : ''} still open — ${meta.ai ? 'the computer plays any seat nobody takes' : 'open seats become players on this device'}` : ''}.</p>
      </div>
      <div class="row">
        <button class="btn primary big" disabled={started || !!err} onClick={start}>Start game</button>
        <button class="btn big" onClick={() => { host.stop(); onCancel(); }}>Cancel</button>
      </div>
    </div>
  );
}
