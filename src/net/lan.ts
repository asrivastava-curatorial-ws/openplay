import type { Action, GameMeta, Result, SeatCfg, TurnGame } from '../core/types';
import { Session } from '../core/session';
import { newSeed } from '../core/rng';
import { isTauri } from '../core/util';

/** ---------- protocol (JSON text frames) ----------
 * client → host: hello{room,name,token?} · act{seat,a} · ping
 * host → client: welcome{token,seat} · deny{reason} · lobby{...} · start{game,players,options,names,seat} · state{...} · end{reason} · pong */
export interface StateMsg {
  t: 'state';
  seq: number;
  seat: number;
  view: any;
  legal: Action[];
  acting: number[];
  status: string;
  result: Result | null;
  names: string[];
  thinking: number;
  players: number;
  local: boolean[];
}

export interface LobbySeat { name: string; kind: SeatCfg['kind']; taken: boolean }
export interface LobbyMsg { t: 'lobby'; game: string; title: string; host: string; seats: LobbySeat[]; seat: number }

export const PORT = 47800;

// ---------- transports ----------
type HostEv = { kind: 'join' | 'leave' | 'msg'; client: number; data?: string };
type CliEv = { kind: 'open' | 'close' | 'msg'; data?: string };

async function tauri() {
  const core = await import('@tauri-apps/api/core');
  const ev = await import('@tauri-apps/api/event');
  return { invoke: core.invoke, listen: ev.listen };
}

export interface ClientTransport {
  connect(url: string): Promise<void>;
  send(m: any): void;
  close(): void;
  on(f: (e: CliEv) => void): void;
}

/** native WebSocket — used by phones/PCs that opened the host's address in a browser */
export class WsClient implements ClientTransport {
  ws: WebSocket | null = null;
  f: (e: CliEv) => void = () => {};
  on(f: (e: CliEv) => void) { this.f = f; }
  connect(url: string) {
    return new Promise<void>((res, rej) => {
      try {
        const ws = new WebSocket(url);
        this.ws = ws;
        let opened = false;
        ws.onopen = () => { opened = true; this.f({ kind: 'open' }); res(); };
        ws.onmessage = (e) => this.f({ kind: 'msg', data: String(e.data) });
        ws.onclose = () => { this.f({ kind: 'close' }); if (!opened) rej(new Error('Could not reach the host.')); };
        ws.onerror = () => { if (!opened) rej(new Error('Could not reach the host.')); };
      } catch (e) { rej(e); }
    });
  }
  send(m: any) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { try { this.ws?.close(); } catch { /* ignore */ } this.ws = null; }
}

/** inside the OpenPlay app the Rust side holds the socket (avoids web view mixed-content rules) */
export class TauriClient implements ClientTransport {
  f: (e: CliEv) => void = () => {};
  un: (() => void) | null = null;
  on(f: (e: CliEv) => void) { this.f = f; }
  async connect(url: string) {
    const t = await tauri();
    this.un?.();
    this.un = await t.listen<CliEv>('lan-client', (e) => this.f(e.payload));
    await t.invoke('lan_client_connect', { url });
  }
  send(m: any) { tauri().then((t) => t.invoke('lan_client_send', { msg: JSON.stringify(m) })); }
  close() { this.un?.(); this.un = null; tauri().then((t) => t.invoke('lan_client_close')).catch(() => {}); }
}

export const makeClient = (): ClientTransport => (isTauri() ? new TauriClient() : new WsClient());

export async function discover(ms = 1800): Promise<{ ip: string; info: any }[]> {
  if (!isTauri()) return [];
  const t = await tauri();
  return (await t.invoke('lan_discover', { ms })) as any;
}

// ---------- host ----------
interface Peer { name: string; token: string; seat: number; online: boolean }

const randToken = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
export const randRoom = () => String(1000 + Math.floor(Math.random() * 9000));

/** The host keeps the only real game state; each WiFi player gets their own redacted view. */
export class LanHost {
  room = randRoom();
  peers = new Map<number, Peer>();
  seats: SeatCfg[];
  session: Session | null = null;
  port = PORT;
  addrs: string[] = [];
  listeners = new Set<() => void>();
  private un: (() => void) | null = null;
  private seq = 0;
  private stopped = false;

  constructor(public meta: GameMeta, public game: TurnGame, public players: number, public options: Record<string, any>, seats: SeatCfg[]) {
    this.seats = seats.map((s) => ({ ...s }));
  }

  onChange(f: () => void) { this.listeners.add(f); return () => this.listeners.delete(f); }
  private emit() { this.listeners.forEach((f) => f()); }

  async start() {
    const t = await tauri();
    this.un = await t.listen<HostEv>('lan-host', (e) => this.handle(e.payload));
    const r: any = await t.invoke('lan_host_start', { name: this.seats[0]?.name || 'Host', game: this.meta.id, title: this.meta.name, players: this.players, open: this.openSeats() });
    this.port = r.port;
    this.addrs = r.addrs;
    this.emit();
    return r;
  }

  joinUrl(addr = this.addrs[0]) {
    return `http://${addr}:${this.port}/#/remote?room=${this.room}`;
  }

  /** the WiFi players and whether each is connected right now (for the host's game screen) */
  wifiSeats() {
    return this.seats.map((s, seat) => ({ seat, name: s.name, remote: s.kind === 'remote' })).filter((x) => x.remote)
      .map((x) => ({ ...x, online: [...this.peers.values()].some((p) => p.seat === x.seat && p.online) }));
  }

  openSeats() { return this.seats.filter((s) => s.kind === 'remote' && s.client == null).length; }

  private send(client: number, m: any) {
    tauri().then((t) => t.invoke('lan_send', { client, msg: JSON.stringify(m) })).catch(() => {});
  }

  setSeat(i: number, s: Partial<SeatCfg>) {
    const cur = this.seats[i];
    if (cur.client != null && s.kind && s.kind !== 'remote') {
      const p = this.peers.get(cur.client);
      if (p) { p.seat = -1; this.send(cur.client, { t: 'deny', reason: 'The host changed your seat.' }); }
      cur.client = undefined;
    }
    this.seats[i] = { ...cur, ...s };
    this.pushLobby();
  }

  kick(client: number) {
    const p = this.peers.get(client);
    if (p && p.seat >= 0) this.seats[p.seat].client = undefined;
    this.peers.delete(client);
    tauri().then((t) => t.invoke('lan_kick', { client }));
    this.pushLobby();
  }

  private handle(e: HostEv) {
    if (this.stopped) return;
    if (e.kind === 'join') { this.peers.set(e.client, { name: '', token: '', seat: -1, online: false }); return; }
    if (e.kind === 'leave') {
      const p = this.peers.get(e.client);
      if (p) {
        p.online = false;
        if (!this.session && p.seat >= 0) { this.seats[p.seat].client = undefined; this.seats[p.seat].name = 'WiFi player'; p.seat = -1; this.peers.delete(e.client); }
      }
      this.pushLobby(); this.emit();
      return;
    }
    let m: any;
    try { m = JSON.parse(e.data || ''); } catch { return; }
    const p = this.peers.get(e.client);
    if (!p) return;
    if (m.t === 'ping') return this.send(e.client, { t: 'pong' });
    if (m.t === 'hello') return this.hello(e.client, p, m);
    if (m.t === 'act' && this.session && p.online && p.seat >= 0 && m.seat === p.seat) this.session.act(p.seat, m.a);
  }

  private hello(id: number, p: Peer, m: any) {
    if (String(m.room) !== this.room) { this.send(id, { t: 'deny', reason: 'Wrong room code.' }); return; }
    const name = String(m.name || 'Guest').slice(0, 14);
    // reconnect: same token takes its old seat back
    if (m.token) {
      for (const [cid, q] of this.peers) {
        if (cid !== id && q.token === m.token && q.seat >= 0) {
          p.token = q.token; p.seat = q.seat; p.name = q.name; p.online = true;
          this.peers.delete(cid);
          this.seats[p.seat].client = id;
          this.send(id, { t: 'welcome', token: p.token, seat: p.seat });
          if (this.session) { this.session.seats[p.seat].client = id; this.sendStart(id); this.sendState(id); }
          this.pushLobby(); this.emit();
          return;
        }
      }
    }
    let seat = this.seats.findIndex((s) => s.kind === 'remote' && s.client == null);
    if (seat < 0 && !this.session) seat = this.seats.findIndex((s) => s.kind === 'bot');
    if (seat < 0 || this.session) { this.send(id, { t: 'deny', reason: this.session ? 'The game has already started.' : 'The game is full.' }); return; }
    p.name = name; p.token = randToken(); p.seat = seat; p.online = true;
    this.seats[seat] = { kind: 'remote', name, client: id };
    this.send(id, { t: 'welcome', token: p.token, seat });
    this.pushLobby();
  }

  private pushLobby() {
    tauri().then((t) => t.invoke('lan_host_info', { players: this.players, open: this.openSeats(), title: this.meta.name })).catch(() => {});
    if (!this.session) {
      for (const [cid, p] of this.peers) {
        if (!p.online) continue;
        const msg: LobbyMsg = { t: 'lobby', game: this.meta.id, title: this.meta.name, host: this.seats[0]?.name || 'Host', seat: p.seat, seats: this.seats.map((s) => ({ name: s.name, kind: s.kind, taken: s.kind !== 'remote' || s.client != null })) };
        this.send(cid, msg);
      }
    }
    this.emit();
  }

  startGame(): Session {
    const seats = this.seats.map((s) => (s.kind === 'remote' && s.client == null ? { kind: 'bot' as const, name: s.name === 'WiFi player' ? 'Computer' : s.name, level: 2 as const } : { ...s }));
    this.seats = seats;
    const s = new Session({ meta: this.meta, game: this.game, players: this.players, seed: newSeed(), options: this.options, seats });
    this.session = s;
    s.net = { changed: () => this.broadcastState(), stop: () => this.stop(), host: this };
    for (const [cid, p] of this.peers) if (p.online && p.seat >= 0) this.sendStart(cid);
    this.emit();
    return s;
  }

  private sendStart(cid: number) {
    const s = this.session!;
    const p = this.peers.get(cid)!;
    this.send(cid, { t: 'start', game: this.meta.id, players: s.players, options: s.options, names: s.seats.map((x) => x.name), seat: p.seat });
  }

  private sendState(cid: number) {
    const s = this.session;
    const p = this.peers.get(cid);
    if (!s || !p || p.seat < 0) return;
    const seat = p.seat;
    const msg: StateMsg = {
      t: 'state', seq: this.seq, seat, view: s.view(seat), legal: s.legal(seat), acting: s.acting(), status: s.status(seat),
      result: s.result, names: s.seats.map((x) => x.name), thinking: s.thinking, players: s.players, local: s.seats.map((_, i) => i === seat),
    };
    this.send(cid, msg);
  }

  broadcastState() {
    this.seq++;
    for (const [cid, p] of this.peers) if (p.online && p.seat >= 0) this.sendState(cid);
    this.emit();
  }

  offlineSeats(): number[] {
    if (!this.session) return [];
    return this.session.seats.map((s, i) => (s.kind === 'remote' && !(s.client != null && this.peers.get(s.client)?.online) ? i : -1)).filter((i) => i >= 0);
  }

  async stop() {
    if (this.stopped) return;
    this.stopped = true;
    for (const [cid, p] of this.peers) if (p.online) this.send(cid, { t: 'end', reason: 'The host closed the game.' });
    this.un?.();
    setTimeout(() => tauri().then((t) => t.invoke('lan_host_stop')).catch(() => {}), 300);
  }
}
