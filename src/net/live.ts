/** WiFi for real-time games. The turn-based hub in lan.ts sends each player what their seat may see;
 *  here the game itself decides what goes over the wire. This part only looks after the room code,
 *  who is in, reconnecting, and passing messages. The host's app runs the match.
 *
 *  Extra messages on top of the ones in lan.ts:
 *  host → guest: start{game,live,seat} · live{d}      guest → host: live{d} */
import { PORT, randRoom, type LobbyMsg } from './lan';

export type HostEv = { kind: 'join' | 'leave' | 'msg'; client: number; data?: string };
/** what the host needs from the outside world; tests bring their own */
export interface HostBridge {
  start(info: { name: string; game: string; title: string; players: number; open: number }): Promise<{ port: number; addrs: string[] }>;
  listen(f: (e: HostEv) => void): Promise<() => void>;
  info(o: { players: number; open: number; title: string }): void;
  /** lossy: may be skipped for a player whose connection is behind */
  send(clients: number[], msg: string, lossy: boolean): void;
  kick(client: number): void;
  stop(): void;
}
export async function tauriBridge(): Promise<HostBridge> {
  const { invoke } = await import('@tauri-apps/api/core'), { listen } = await import('@tauri-apps/api/event'), quiet = (p: Promise<unknown>) => { p.catch(() => {}); };
  return {
    start: (info) => invoke('lan_host_start', info),
    listen: (f) => listen<HostEv>('lan-host', (e) => f(e.payload)),
    info: (o) => quiet(invoke('lan_host_info', o)),
    send: (clients, msg, lossy) => { if (clients.length) quiet(invoke('lan_cast', { clients, msg, lossy })); },
    kick: (client) => quiet(invoke('lan_kick', { client })),
    stop: () => quiet(invoke('lan_host_stop')),
  };
}

export interface LivePeer { id: number; name: string; token: string; client: number; online: boolean }

const token = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);

export class LiveHost {
  room = randRoom(); port = PORT; addrs: string[] = []; peers: LivePeer[] = []; error = '';
  onJoin: (p: LivePeer, back: boolean) => void = () => {};
  onLeave: (p: LivePeer) => void = () => {};
  onMsg: (p: LivePeer, d: any) => void = () => {};
  private subs = new Set<() => void>(); private b: HostBridge | null = null; private un: (() => void) | null = null; private ids = 0; private dead = false;
  /** sockets that are open but have not given the room code yet */
  private known = new Set<number>();
  constructor(public meta: { id: string; name: string }, public hostName: string, public max: number) {}
  sub(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private tell() { for (const f of this.subs) f(); }

  async start(bridge?: HostBridge) {
    try {
      this.b = bridge ?? (await tauriBridge());
      if (this.dead) return;
      this.un = await this.b.listen((e) => this.handle(e));
      const r = await this.b.start({ name: this.hostName, game: this.meta.id, title: this.meta.name, players: this.max, open: this.max - 1 });
      this.port = r.port; this.addrs = r.addrs;
      if (this.dead) this.b.stop();
    } catch (e) { this.error = String(e); }
    this.tell();
  }
  joinUrl(addr = this.addrs[0]) { return `http://${addr}:${this.port}/#/remote?room=${this.room}`; }
  online() { return this.peers.filter((p) => p.online); }
  private raw(clients: number[], m: any, lossy = false) { this.b?.send(clients, JSON.stringify(m), lossy); }
  send(p: LivePeer, d: any) { if (p.online) this.raw([p.client], { t: 'live', d }); }
  /** to everybody who is in. text: already JSON, to save doing it twice */
  cast(d: any, lossy = false) { const to = this.online().map((p) => p.client); if (to.length) this.b?.send(to, `{"t":"live","d":${typeof d === 'string' ? d : JSON.stringify(d)}}`, lossy); }
  kick(p: LivePeer) { this.raw([p.client], { t: 'deny', reason: 'The host removed you from the game.' }); const c = p.client; p.online = false; p.token = ''; this.peers = this.peers.filter((q) => q !== p); setTimeout(() => this.b?.kick(c), 250); this.onLeave(p); this.status(); }
  private status() { this.b?.info({ players: this.max, open: Math.max(0, this.max - 1 - this.online().length), title: this.meta.name }); this.tell(); }

  private handle(e: HostEv) {
    if (this.dead) return;
    if (e.kind === 'join') { this.known.add(e.client); return; }
    const p = this.peers.find((q) => q.client === e.client);
    if (e.kind === 'leave') { this.known.delete(e.client); if (p?.online) { p.online = false; this.onLeave(p); this.status(); } return; }
    let m: any; try { m = JSON.parse(e.data || ''); } catch { return; }
    if (m.t === 'ping') { this.raw([e.client], { t: 'pong' }); return; }
    if (m.t === 'live') { if (p?.online) this.onMsg(p, m.d); return; }
    if (m.t === 'hello' && this.known.has(e.client)) this.hello(e.client, m);
  }
  private hello(client: number, m: any) {
    if (String(m.room) !== this.room) { this.raw([client], { t: 'deny', reason: 'Wrong room code.' }); return; }
    if (this.peers.some((q) => q.online && q.client === client)) return;
    let p = m.token ? this.peers.find((q) => q.token === m.token) : undefined;
    const back = !!p;
    if (p) { if (p.online && p.client !== client) this.b?.kick(p.client); p.client = client; p.online = true; }
    else {
      if (this.online().length >= this.max - 1) { this.raw([client], { t: 'deny', reason: 'The game is full.' }); return; }
      p = { id: ++this.ids, name: String(m.name || 'Guest').trim().slice(0, 14) || 'Guest', token: token(), client, online: true };
      this.peers.push(p);
    }
    this.raw([client], { t: 'welcome', token: p.token, seat: p.id });
    const names = [this.hostName, ...this.online().map((q) => q.name)], lobby: LobbyMsg = { t: 'lobby', game: this.meta.id, title: this.meta.name, host: this.hostName, seat: names.length - 1, seats: names.map((name, i) => ({ name, kind: i ? 'remote' : 'human', taken: true })) };
    this.raw([client], lobby);
    this.raw([client], { t: 'start', live: true, game: this.meta.id, players: this.max, options: {}, names, seat: p.id });
    this.onJoin(p, back); this.status();
  }
  stop(reason = 'The host closed the game.') {
    if (this.dead) return; this.dead = true;
    this.raw(this.online().map((p) => p.client), { t: 'end', reason }); this.un?.();
    setTimeout(() => this.b?.stop(), 300);
  }
}

/** the guest's end of the line, handed to a game's Remote view */
export interface LiveConn {
  id: number; name: string;
  send(d: any): void;
  on(f: (d: any) => void): () => void;
  /** true while the connection is being picked up again */
  lost: boolean;
  leave(): void;
}
