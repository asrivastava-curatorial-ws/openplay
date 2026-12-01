import { GAMES } from '../games/registry';
import { gamePacks } from '../core/gamepacks';
import { back } from './nav';
import { Logo } from './GameIcon';

declare const __APP_VERSION__: string;

export function About() {
  return (
    <div class="setup">
      <div class="head">
        <button class="btn icon" onClick={back} aria-label="Back">←</button>
        <div class="logo" style={{ width: '48px', height: '48px' }}><Logo /></div>
        <div class="grow">
          <h2 style={{ margin: 0 }}>OpenPlay {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : ''}</h2>
          <div class="muted">{GAMES.length} games{gamePacks.get().length ? ` + ${gamePacks.get().length} game pack${gamePacks.get().length === 1 ? '' : 's'}` : ''} · free and open source</div>
        </div>
      </div>
      <div class="box">
        <h3>About</h3>
        <p>OpenPlay is a free, offline collection of card, board, puzzle, word and arcade games. It has no ads, no accounts and no tracking — nothing leaves your device unless you host or join a WiFi game on your own network.</p>
        <p>Every game here is an original implementation. Names, artwork and sounds were made for OpenPlay; any resemblance in gameplay to other games concerns rules and mechanics only.</p>
        <p>Source code: <a href="https://github.com/asrivastava-curatorial-ws/openplay" target="_blank" rel="noreferrer">github.com/asrivastava-curatorial-ws/openplay</a></p>
      </div>
      <div class="box">
        <h3>Licence</h3>
        <p>Copyright © 2026 Abhisht Srivastava. OpenPlay is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License, version 3 or later. It comes with ABSOLUTELY NO WARRANTY.</p>
      </div>
      <div class="box">
        <h3>Built with</h3>
        <ul>
          <li>Stockfish (GPL-3.0) — chess engine</li>
          <li>Fairy-Stockfish (GPL-3.0) — shogi and xiangqi engine</li>
          <li>Tauri, Preact, Vite, three.js (MIT / Apache-2.0)</li>
          <li>JetBrains Mono, Noto Sans Devanagari, Noto Serif CJK, Noto Sans Symbols 2 (SIL Open Font License 1.1)</li>
          <li>SCOWL English word lists (Kevin Atkinson, permissive licence)</li>
          <li>WordNet 3.1 (Princeton University, WordNet licence) — crossword clues</li>
          <li>qrcode-generator (MIT) — WiFi join codes</li>
        </ul>
      </div>
    </div>
  );
}
