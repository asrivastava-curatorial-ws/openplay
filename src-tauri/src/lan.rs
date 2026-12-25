//! WiFi play hub.
//!
//! The device that hosts a game runs a small HTTP + WebSocket server on the local network:
//!   GET /              -> the OpenPlay web app itself (so phones can join from any browser)
//!   GET /openplay.json -> discovery info
//!   GET /ws            -> WebSocket used by players (app or browser)
//! All game rules run in the host's web view; this module only relays messages, so the
//! host stays authoritative and every player only receives what their seat may see.
//! A UDP responder on port 47801 answers "OPENPLAY?" broadcasts for quick discovery.

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State as AxState,
    },
    http::{header, HeaderValue, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::get,
    serve::ListenerExt,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::{
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{AppHandle, Emitter, State};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream, UdpSocket},
    sync::{mpsc, oneshot},
};

pub const HTTP_PORT: u16 = 47800;
pub const UDP_PORT: u16 = 47801;
const PROBE: &[u8] = b"OPENPLAY?";

/// The queue of messages waiting for one player, and how many are still in it.
struct Out {
    tx: mpsc::UnboundedSender<Option<String>>,
    waiting: Arc<AtomicUsize>,
}

impl Out {
    fn push(&self, msg: String) -> bool {
        self.waiting.fetch_add(1, Ordering::Relaxed);
        self.tx.send(Some(msg)).is_ok()
    }
}

type Outbox = Arc<Mutex<HashMap<u64, Out>>>;

/// Real-time games send many small pictures of the match. A phone that cannot keep up skips some
/// instead of falling further and further behind.
const MAX_WAITING: usize = 6;

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
pub struct Info {
    pub app: String,
    pub version: String,
    pub name: String,
    pub game: String,
    pub title: String,
    pub players: u32,
    pub open: u32,
    pub port: u16,
}

struct HostHandle {
    shutdown: Option<oneshot::Sender<()>>,
    outbox: Outbox,
    info: Arc<Mutex<Info>>,
    udp_stop: Arc<AtomicBool>,
}

struct ClientHandle {
    tx: mpsc::UnboundedSender<Option<String>>,
}

#[derive(Default)]
pub struct Lan {
    host: Mutex<Option<HostHandle>>,
    client: Mutex<Option<ClientHandle>>,
}

#[derive(Clone, Serialize)]
struct HostEvent {
    kind: &'static str,
    client: u64,
    data: Option<String>,
}

#[derive(Clone, Serialize)]
struct ClientEvent {
    kind: &'static str,
    data: Option<String>,
}

#[derive(Serialize)]
pub struct HostStarted {
    port: u16,
    addrs: Vec<String>,
}

#[derive(Clone)]
struct Ctx {
    app: AppHandle,
    outbox: Outbox,
    next: Arc<AtomicU64>,
    info: Arc<Mutex<Info>>,
}

/// Private IPv4 addresses of this device, most likely WiFi/LAN first.
fn local_ipv4() -> Vec<Ipv4Addr> {
    let mut v: Vec<(u8, Ipv4Addr)> = Vec::new();
    if let Ok(ifs) = if_addrs::get_if_addrs() {
        for i in ifs {
            if i.is_loopback() {
                continue;
            }
            if let IpAddr::V4(ip) = i.ip() {
                if !ip.is_private() {
                    continue;
                }
                let name = i.name.to_lowercase();
                let o = ip.octets();
                // prefer real WiFi/Ethernet over virtual bridges (docker, vbox, wsl)
                let virt = name.contains("docker") || name.contains("br-") || name.contains("veth") || name.contains("vbox") || name.contains("vmnet") || name.contains("virbr") || name.contains("wsl") || name.contains("vethernet");
                let rank = if virt { 3 } else if o[0] == 192 && o[1] == 168 { 0 } else if o[0] == 10 { 1 } else { 2 };
                v.push((rank, ip));
            }
        }
    }
    v.sort_by_key(|x| x.0);
    v.into_iter().map(|x| x.1).collect()
}

#[tauri::command]
pub fn lan_addrs() -> Vec<String> {
    local_ipv4().iter().map(|i| i.to_string()).collect()
}

fn mime_for(path: &str) -> &'static str {
    let ext = path.rsplit('.').next().unwrap_or("");
    match ext {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

async fn serve_asset(uri: Uri, AxState(ctx): AxState<Ctx>) -> Response {
    let mut path = uri.path().trim_start_matches('/').to_string();
    if path.is_empty() || path.ends_with('/') {
        path.push_str("index.html");
    }
    if path.contains("..") {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let found = ctx.app.asset_resolver().get(path.clone());
    match found {
        Some(asset) => {
            let mime = if asset.mime_type.is_empty() { mime_for(&path).to_string() } else { asset.mime_type.clone() };
            let mut res = (StatusCode::OK, asset.bytes.clone()).into_response();
            let h = res.headers_mut();
            h.insert(header::CONTENT_TYPE, HeaderValue::from_str(&mime).unwrap_or(HeaderValue::from_static("application/octet-stream")));
            h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
            res
        }
        None => (StatusCode::NOT_FOUND, "not found").into_response(),
    }
}

async fn serve_info(AxState(ctx): AxState<Ctx>) -> Response {
    let info = ctx.info.lock().unwrap().clone();
    let mut res = axum::Json(info).into_response();
    res.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, HeaderValue::from_static("*"));
    res
}

async fn ws_upgrade(ws: WebSocketUpgrade, AxState(ctx): AxState<Ctx>) -> Response {
    ws.max_message_size(1 << 20).on_upgrade(move |s| client_loop(s, ctx))
}

async fn client_loop(socket: WebSocket, ctx: Ctx) {
    let id = ctx.next.fetch_add(1, Ordering::SeqCst);
    let (tx, mut rx) = mpsc::unbounded_channel::<Option<String>>();
    let waiting = Arc::new(AtomicUsize::new(0));
    ctx.outbox.lock().unwrap().insert(id, Out { tx, waiting: waiting.clone() });
    let _ = ctx.app.emit("lan-host", HostEvent { kind: "join", client: id, data: None });
    let (mut sink, mut stream) = socket.split();
    let writer = tokio::spawn(async move {
        while let Some(m) = rx.recv().await {
            match m {
                Some(text) => {
                    let sent = sink.send(Message::Text(text.into())).await;
                    waiting.fetch_sub(1, Ordering::Relaxed);
                    if sent.is_err() {
                        break;
                    }
                }
                None => break,
            }
        }
        let _ = sink.close().await;
    });
    loop {
        let next = tokio::time::timeout(Duration::from_secs(90), stream.next()).await;
        match next {
            Ok(Some(Ok(Message::Text(t)))) => {
                let _ = ctx.app.emit("lan-host", HostEvent { kind: "msg", client: id, data: Some(t.to_string()) });
            }
            Ok(Some(Ok(Message::Close(_)))) | Ok(None) | Ok(Some(Err(_))) | Err(_) => break,
            _ => {}
        }
    }
    ctx.outbox.lock().unwrap().remove(&id);
    writer.abort();
    let _ = ctx.app.emit("lan-host", HostEvent { kind: "leave", client: id, data: None });
}

async fn udp_responder(info: Arc<Mutex<Info>>, stop: Arc<AtomicBool>) {
    let sock = match UdpSocket::bind(("0.0.0.0", UDP_PORT)).await {
        Ok(s) => s,
        Err(_) => return, // another host on this device already answers; HTTP discovery still works
    };
    let mut buf = [0u8; 64];
    while !stop.load(Ordering::Relaxed) {
        if let Ok(Ok((n, from))) = tokio::time::timeout(Duration::from_millis(500), sock.recv_from(&mut buf)).await {
            if &buf[..n] == PROBE {
                let body = serde_json::to_vec(&*info.lock().unwrap()).unwrap_or_default();
                let _ = sock.send_to(&body, from).await;
            }
        }
    }
}

#[tauri::command]
pub async fn lan_host_start(app: AppHandle, state: State<'_, Lan>, name: String, game: String, title: String, players: u32, open: u32) -> Result<HostStarted, String> {
    stop_host(&state);
    let mut listener = None;
    let mut port = HTTP_PORT;
    for p in [HTTP_PORT, 47810, 47820, 47830, 47840] {
        if let Ok(l) = TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], p))).await {
            listener = Some(l);
            port = p;
            break;
        }
    }
    // small messages must leave at once: no waiting to fill a packet
    let listener = listener.ok_or("Could not open a network port for WiFi play.")?.tap_io(|s| {
        let _ = s.set_nodelay(true);
    });
    let info = Arc::new(Mutex::new(Info { app: "openplay".into(), version: env!("CARGO_PKG_VERSION").into(), name, game, title, players, open, port }));
    let outbox: Outbox = Arc::new(Mutex::new(HashMap::new()));
    let ctx = Ctx { app: app.clone(), outbox: outbox.clone(), next: Arc::new(AtomicU64::new(1)), info: info.clone() };
    let router = Router::new()
        .route("/ws", get(ws_upgrade))
        .route("/openplay.json", get(serve_info))
        .fallback(get(serve_asset))
        .with_state(ctx);
    let (tx, rx) = oneshot::channel::<()>();
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(listener, router).with_graceful_shutdown(async move { let _ = rx.await; }).await;
    });
    let udp_stop = Arc::new(AtomicBool::new(false));
    tauri::async_runtime::spawn(udp_responder(info.clone(), udp_stop.clone()));
    *state.host.lock().unwrap() = Some(HostHandle { shutdown: Some(tx), outbox, info, udp_stop });
    Ok(HostStarted { port, addrs: lan_addrs() })
}

fn stop_host(state: &Lan) {
    if let Some(mut h) = state.host.lock().unwrap().take() {
        h.udp_stop.store(true, Ordering::Relaxed);
        for (_, out) in h.outbox.lock().unwrap().drain() {
            let _ = out.tx.send(None);
        }
        if let Some(s) = h.shutdown.take() {
            let _ = s.send(());
        }
    }
}

#[tauri::command]
pub fn lan_host_stop(state: State<'_, Lan>) {
    stop_host(&state);
}

#[tauri::command]
pub fn lan_host_info(state: State<'_, Lan>, players: u32, open: u32, title: Option<String>) {
    if let Some(h) = state.host.lock().unwrap().as_ref() {
        let mut i = h.info.lock().unwrap();
        i.players = players;
        i.open = open;
        if let Some(t) = title {
            i.title = t;
        }
    }
}

#[tauri::command]
pub fn lan_send(state: State<'_, Lan>, client: u64, msg: String) -> bool {
    if let Some(h) = state.host.lock().unwrap().as_ref() {
        if let Some(out) = h.outbox.lock().unwrap().get(&client) {
            return out.push(msg);
        }
    }
    false
}

/// One message to several players. `lossy` messages are skipped for anybody who is behind.
#[tauri::command]
pub fn lan_cast(state: State<'_, Lan>, clients: Vec<u64>, msg: String, lossy: bool) {
    if let Some(h) = state.host.lock().unwrap().as_ref() {
        let outbox = h.outbox.lock().unwrap();
        for id in clients {
            if let Some(out) = outbox.get(&id) {
                if lossy && out.waiting.load(Ordering::Relaxed) > MAX_WAITING {
                    continue;
                }
                out.push(msg.clone());
            }
        }
    }
}

#[tauri::command]
pub fn lan_kick(state: State<'_, Lan>, client: u64) {
    if let Some(h) = state.host.lock().unwrap().as_ref() {
        if let Some(out) = h.outbox.lock().unwrap().remove(&client) {
            let _ = out.tx.send(None);
        }
    }
}

#[tauri::command]
pub async fn lan_client_connect(app: AppHandle, state: State<'_, Lan>, url: String) -> Result<(), String> {
    if let Some(old) = state.client.lock().unwrap().take() {
        let _ = old.tx.send(None);
    }
    let (ws, _) = tokio::time::timeout(Duration::from_secs(6), tokio_tungstenite::connect_async_with_config(url.as_str(), None, true))
        .await
        .map_err(|_| "Timed out connecting to the host.".to_string())?
        .map_err(|e| format!("Could not connect: {e}"))?;
    let (mut sink, mut stream) = ws.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Option<String>>();
    *state.client.lock().unwrap() = Some(ClientHandle { tx });
    tauri::async_runtime::spawn(async move {
        while let Some(m) = rx.recv().await {
            match m {
                Some(t) => {
                    if sink.send(tokio_tungstenite::tungstenite::Message::Text(t.into())).await.is_err() {
                        break;
                    }
                }
                None => break,
            }
        }
        let _ = sink.close().await;
    });
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = app2.emit("lan-client", ClientEvent { kind: "open", data: None });
        while let Some(m) = stream.next().await {
            match m {
                Ok(tokio_tungstenite::tungstenite::Message::Text(t)) => {
                    let _ = app2.emit("lan-client", ClientEvent { kind: "msg", data: Some(t.to_string()) });
                }
                Ok(tokio_tungstenite::tungstenite::Message::Close(_)) | Err(_) => break,
                _ => {}
            }
        }
        let _ = app2.emit("lan-client", ClientEvent { kind: "close", data: None });
    });
    Ok(())
}

#[tauri::command]
pub fn lan_client_send(state: State<'_, Lan>, msg: String) -> bool {
    if let Some(c) = state.client.lock().unwrap().as_ref() {
        return c.tx.send(Some(msg)).is_ok();
    }
    false
}

#[tauri::command]
pub fn lan_client_close(state: State<'_, Lan>) {
    if let Some(c) = state.client.lock().unwrap().take() {
        let _ = c.tx.send(None);
    }
}

#[derive(Serialize, Clone, Debug)]
pub struct Found {
    ip: String,
    info: Info,
}

async fn http_probe(ip: Ipv4Addr, port: u16) -> Option<Info> {
    let mut s = tokio::time::timeout(Duration::from_millis(350), TcpStream::connect((ip, port))).await.ok()?.ok()?;
    let req = format!("GET /openplay.json HTTP/1.0\r\nHost: {ip}\r\n\r\n");
    tokio::time::timeout(Duration::from_millis(400), s.write_all(req.as_bytes())).await.ok()?.ok()?;
    let mut buf = Vec::new();
    tokio::time::timeout(Duration::from_millis(900), s.read_to_end(&mut buf)).await.ok()?.ok()?;
    let text = String::from_utf8_lossy(&buf);
    let body = text.split("\r\n\r\n").nth(1)?;
    let info: Info = serde_json::from_str(body).ok()?;
    if info.app == "openplay" { Some(info) } else { None }
}

/// Finds hosts on the local network: UDP broadcast, plus a quick scan of this /24 subnet
/// (works even where routers or phones drop broadcast packets).
#[tauri::command]
pub async fn lan_discover(ms: Option<u64>) -> Vec<Found> {
    let wait = Duration::from_millis(ms.unwrap_or(1800).clamp(300, 6000));
    let mine = local_ipv4();
    let results: Arc<Mutex<HashMap<String, Info>>> = Arc::new(Mutex::new(HashMap::new()));

    let udp_res = results.clone();
    let mine_udp = mine.clone();
    let udp = tokio::spawn(async move {
        if let Ok(sock) = UdpSocket::bind(("0.0.0.0", 0)).await {
            let _ = sock.set_broadcast(true);
            let _ = sock.send_to(PROBE, (Ipv4Addr::BROADCAST, UDP_PORT)).await;
            for ip in &mine_udp {
                let o = ip.octets();
                let _ = sock.send_to(PROBE, (Ipv4Addr::new(o[0], o[1], o[2], 255), UDP_PORT)).await;
            }
            let mut buf = vec![0u8; 2048];
            let end = tokio::time::Instant::now() + wait;
            while let Ok(Ok((n, from))) = tokio::time::timeout_at(end, sock.recv_from(&mut buf)).await {
                if let Ok(info) = serde_json::from_slice::<Info>(&buf[..n]) {
                    if info.app == "openplay" {
                        udp_res.lock().unwrap().insert(from.ip().to_string(), info);
                    }
                }
            }
        }
    });

    let mut scans = Vec::new();
    for ip in mine.iter().take(2) {
        let o = ip.octets();
        for last in 1..=254u8 {
            let target = Ipv4Addr::new(o[0], o[1], o[2], last);
            let res = results.clone();
            scans.push(tokio::spawn(async move {
                for port in [HTTP_PORT, 47810] {
                    if let Some(info) = http_probe(target, port).await {
                        res.lock().unwrap().insert(target.to_string(), info);
                        break;
                    }
                }
            }));
        }
    }
    for s in scans {
        let _ = s.await;
    }
    let _ = udp.await;
    let map = results.lock().unwrap().clone();
    let mut out: Vec<Found> = map.into_iter().map(|(ip, info)| Found { ip, info }).collect();
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}
