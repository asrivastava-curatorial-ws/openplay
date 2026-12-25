# Playing over WiFi

Games marked **WiFi** can be played by several people on the same network: card and board games turn by
turn, and Jugaad Jets in real time. One device runs the OpenPlay app and *hosts*; everyone else joins from the OpenPlay app or from any
web browser — a phone does not need anything installed.

## Hosting

1. Open a WiFi game, choose its options and press **Host WiFi game**.
2. The lobby shows a four-digit room code, the address to open and a QR code. Every seat but
   yours starts as a **WiFi player**; switch any of them to a computer player if you like.
3. As players join, their names fill the seats (**Remove** sends someone back out). Press
   **Start game** when you are ready; in games with a computer player, it takes any WiFi seat
   nobody has claimed.

**Jugaad Jets** has its own set-up page: choose *With friends on WiFi* on its title screen, or *Host on
WiFi* while setting up a match. Up to seven others can join, before the match or in the middle of it; the
computer plays the robots nobody has taken.

**Topchi** is played turn by turn from the usual lobby, but everybody sees every shot fly and every hole it
makes on their own screen.

During the game a strip under the title bar shows each WiFi player with a green dot while they
are connected and a blinking red one if they drop out. Their seat is kept while they reconnect.

## Joining

- **From a browser:** scan the QR code, or open the address shown by the host
  (for example `http://192.168.1.20:47800`), type the room code and your name.
- **From the OpenPlay app:** choose **Join WiFi game** on the home screen. Hosts on the network
  are found automatically; pick one and enter the room code.

If a phone's connection drops in the middle of a game it keeps showing the table and retries for
about half a minute, then takes its seat back.

## How it works

The host's app starts a small server on the local network (`src-tauri/src/lan.rs`):

| port | what |
|---|---|
| TCP 47800 | HTTP: serves the OpenPlay web app to browsers, `/openplay.json` for discovery, and `/ws`, the WebSocket every player uses |
| UDP 47801 | answers `OPENPLAY?` broadcasts so apps can find hosts without typing an address |

All rules run in the host's app; the Rust side only passes messages along. The host is the
referee: players send the action they chose, the host checks it is legal, applies it and sends
each player **only what their seat may see**, so nobody can peek at other hands.

Messages are small JSON objects:

- player → host: `hello {room, name, token?}` · `act {seat, a}` · `ping`
- host → player: `welcome {token, seat}` · `deny {reason}` · `lobby {…}` · `start {game, players, options, names, seat}` · `state {view, legal, status, result, seq …}` · `end {reason}` · `pong`

Real-time games (`src/net/live.ts`) use the same connection with two more messages, `start {live: true}`
and `live {d}`, where `d` is up to the game. In Jugaad Jets a guest sends the buttons it presses sixty
times a second in small bundles, and the host answers with a picture of the match twenty to thirty times a
second (about 40 KB a second for each guest). A guest moves its own robot at once and corrects it when the
host's answer comes, so the controls feel the same as on the host.

The token from `welcome` is kept by the browser for the session; sending it again in `hello`
gives a reconnecting player their old seat.

## Privacy and safety

- Everything stays on your network. Nothing goes to the internet and there are no accounts.
- The server only runs while you are hosting and stops when the game is closed.
- The room code keeps out people who merely see the host on the network; anyone who can reach
  the host and knows the code can join an open seat. Host on networks you trust.

## If players cannot connect

- Everyone must be on the **same network**. Guest networks and some public hotspots keep devices
  apart ("client isolation") — use a home network or a phone hotspot instead.
- Allow OpenPlay through the firewall on the host. On Windows, accept the prompt the first time
  you host (Private networks). On Linux with ufw:
  ```
  sudo ufw allow 47800/tcp
  sudo ufw allow 47801/udp
  ```
- If discovery does not find the host, type the address shown in the lobby.
- Mobile data must be off or the phone must prefer WiFi, otherwise the address cannot be reached.
