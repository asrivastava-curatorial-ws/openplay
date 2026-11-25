import { useEffect, useState } from 'preact/hooks';
import { discover, PORT } from './lan';
import { back, go } from '../app/nav';

export function JoinPage() {
  const [hosts, setHosts] = useState<{ ip: string; info: any }[]>([]);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<{ ip: string; port: number; title?: string } | null>(null);
  const [room, setRoom] = useState('');
  const [manual, setManual] = useState('');

  const scan = async () => {
    setBusy(true);
    try { setHosts(await discover(1800)); } catch { setHosts([]); }
    setBusy(false);
  };
  useEffect(() => { scan(); }, []);

  const join = (ip: string, port: number) => {
    if (!/^\d{4}$/.test(room)) return;
    go(`/remote?url=${encodeURIComponent(`ws://${ip}:${port}/ws`)}&room=${room}`);
  };
  const manualTarget = () => {
    const m = manual.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!m) return null;
    const [ip, port] = m.split(':');
    return { ip, port: port ? +port : PORT };
  };

  return (
    <div class="setup">
      <div class="head">
        <button class="btn icon" onClick={back} aria-label="Back">←</button>
        <div class="grow">
          <h2 style={{ margin: 0 }}>Join a WiFi game</h2>
          <div class="muted">Games hosted by OpenPlay on this network</div>
        </div>
        <button class="btn" disabled={busy} onClick={scan}>{busy ? 'Searching…' : 'Search again'}</button>
      </div>
      <div class="box">
        <h3>Found</h3>
        {!hosts.length && <p class="muted">{busy ? 'Looking for games…' : 'No games found. Make sure the host pressed “Host WiFi game” and both devices are on the same WiFi.'}</p>}
        <div class="list">
          {hosts.map((h) => (
            <div class="li" key={h.ip}>
              <div class="grow">
                <b>{h.info.title}</b> <span class="muted">hosted by {h.info.name}</span>
                <div class="muted">{h.ip}:{h.info.port} · {h.info.open} open seat{h.info.open === 1 ? '' : 's'}</div>
              </div>
              <button class="btn primary" onClick={() => setPick({ ip: h.ip, port: h.info.port, title: h.info.title })}>Join</button>
            </div>
          ))}
        </div>
      </div>
      <div class="box">
        <h3>Enter address</h3>
        <div class="row">
          <input type="text" placeholder="192.168.1.20" value={manual} onInput={(e) => setManual((e.target as HTMLInputElement).value)} />
          <button class="btn" onClick={() => { const t = manualTarget(); if (t) setPick(t); }}>Next</button>
        </div>
      </div>
      {pick && (
        <div class="modal-bg" onClick={(e) => e.target === e.currentTarget && setPick(null)}>
          <div class="panel">
            <h2>{pick.title || pick.ip}</h2>
            <p>Enter the 4-digit room code shown on the host's screen.</p>
            <div class="row">
              <input type="text" inputMode="numeric" maxLength={4} value={room} autoFocus onInput={(e) => setRoom((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && join(pick.ip, pick.port)} style={{ fontSize: '24px', width: '120px', letterSpacing: '.2em' }} />
              <button class="btn primary" disabled={room.length !== 4} onClick={() => join(pick.ip, pick.port)}>Join</button>
              <button class="btn" onClick={() => setPick(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
