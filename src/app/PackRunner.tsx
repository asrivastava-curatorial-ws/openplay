/** Runs a game pack. The pack's scripts execute in an iframe with sandbox="allow-scripts" only: an
 *  opaque origin, so no access to the app, its storage, cookies or the Tauri bridge; no pop-ups,
 *  forms or navigation of the app; and a Content-Security-Policy with no network at all. The pack
 *  talks to the app through a handful of postMessage calls, each checked here. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, EndInfo, GameProps } from '../core/types';
import { SFX_NAMES, type SfxName } from '../core/audio';
import type { PackFiles, PackInfo } from '../core/gamepacks';
import RUNTIME from './pack-runtime.js?raw';

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline' blob:; img-src blob: data:; media-src blob: data:; font-src blob: data:; connect-src blob: data:; worker-src blob:";
export const PACK_DOC = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;overflow:hidden;background:var(--bg,#0d1117);color:var(--fg,#e6edf3);font:14px/1.4 'JetBrains Mono',ui-monospace,'DejaVu Sans Mono',monospace;-webkit-user-select:none;user-select:none}#game{position:fixed;inset:0;overflow:hidden}</style>
</head><body><div id="game"></div><script>${RUNTIME.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;

const SOUNDS = new Set<string>(SFX_NAMES);
const DATA_LIMIT = 512 * 1024;
const THEME_VARS = ['bg', 'bg2', 'bg3', 'bd', 'fg', 'mu', 'ac', 'ok', 'bad', 'warn'];
function themeNow(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement), out: Record<string, string> = {};
  for (const k of THEME_VARS) out[k] = cs.getPropertyValue('--' + k).trim() || '';
  return out;
}
const dataKey = (id: string) => 'openplay:packdata:' + id;
function readData(id: string): Record<string, string> { try { return JSON.parse(localStorage.getItem(dataKey(id)) || '{}'); } catch { return {}; } }

function PackFrame({ p, files, g }: { p: PackInfo; files: PackFiles; g: GameProps }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [err, setErr] = useState('');
  const [started, setStarted] = useState(false);
  const live = useRef(g);
  live.current = g;
  useEffect(() => {
    const frame = ref.current!;
    let ended = false, booted = false;
    const post = (m: unknown, transfer: Transferable[] = []) => frame.contentWindow?.postMessage(m, '*', transfer);
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
      const d = e.data as Record<string, any>, P = live.current;
      switch (d.t) {
        case 'hello': {
          if (booted) break;
          booted = true;
          // copies of the files: the frame gets its own, the app keeps the originals
          const out: Record<string, ArrayBuffer> = {}, transfer: ArrayBuffer[] = [];
          for (const [path, b] of Object.entries(files)) { const c = b.slice().buffer as ArrayBuffer; out[path] = c; transfer.push(c); }
          post({
            t: 'boot', manifest: p.m, files: out, scripts: [...(p.m.scripts || []), p.m.entry],
            props: { seed: P.seed, level: P.level, players: P.players, humans: P.humans, options: P.options, settings: { theme: P.settings.theme, sound: P.settings.sound, volume: P.settings.volume }, theme: themeNow() },
          }, transfer);
          break;
        }
        case 'started': setStarted(true); frame.focus(); break;
        case 'end': {
          if (ended) break;
          ended = true;
          const r: EndInfo = {};
          if (typeof d.won === 'boolean') r.won = d.won;
          if (d.draw) r.draw = true;
          if (typeof d.score === 'number' && Number.isFinite(d.score)) r.score = d.score;
          if (d.lowIsBetter) r.lowIsBetter = true;
          if (typeof d.time === 'number' && Number.isFinite(d.time)) r.time = d.time;
          if (typeof d.text === 'string') r.text = d.text.slice(0, 300);
          P.onEnd(r);
          break;
        }
        case 'sfx': if (SOUNDS.has(d.name)) P.sfx.play(d.name as SfxName, Math.max(0, Math.min(1, Number(d.vol) || 0))); break;
        case 'save': {
          if (typeof d.key !== 'string' || d.key.length > 64) break;
          const all = readData(p.m.id);
          if (d.value == null) delete all[d.key]; else if (typeof d.value === 'string') all[d.key] = d.value;
          const json = JSON.stringify(all);
          if (json.length > DATA_LIMIT) { setErr('This pack tried to save more than 512 KB on this device.'); break; }
          try { localStorage.setItem(dataKey(p.m.id), json); } catch { /* storage full or off */ }
          break;
        }
        case 'load': if (typeof d.key === 'string') post({ t: 'loaded', id: d.id, value: readData(p.m.id)[d.key] ?? null }); break;
        case 'error': setErr(String(d.message || 'Unknown error').slice(0, 2000)); break;
      }
    };
    addEventListener('message', onMsg);
    const vis = () => post({ t: 'event', name: document.hidden ? 'pause' : 'resume' });
    document.addEventListener('visibilitychange', vis);
    const mo = new MutationObserver(() => post({ t: 'event', name: 'theme', data: themeNow() }));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // only now load the page, so its first message cannot arrive before we listen
    frame.srcdoc = PACK_DOC;
    return () => { removeEventListener('message', onMsg); document.removeEventListener('visibilitychange', vis); mo.disconnect(); };
  }, []);
  return (
    <div class="pack-stage">
      <iframe ref={ref} class="pack-frame" title={p.m.name} sandbox="allow-scripts" allow="autoplay" />
      {!started && !err && <div class="pack-load muted">Starting {p.m.name}…</div>}
      {err && (
        <div class="pack-err" role="alert">
          <b>{started ? 'The game pack reported an error' : 'The game pack could not start'}</b>
          <pre>{err}</pre>
          <button class="btn" onClick={() => setErr('')}>Dismiss</button>
        </div>
      )}
    </div>
  );
}

export function packRules(p: PackInfo) {
  const m = p.m, by = [m.author && `by **${m.author}**`, `version ${m.version}`, m.license && `licence ${m.license}`].filter(Boolean).join(' · ');
  return `${p.rules || m.description || m.blurb}\n\n---\n*${m.name} is a game pack ${by}. It runs in a sandbox: it cannot reach the internet, your files or the rest of OpenPlay.*${m.homepage ? `\n\nMore about it: ${m.homepage}` : ''}`;
}

/** the ComponentGame the app shows for an installed pack */
export function packGame(p: PackInfo, files: PackFiles): ComponentGame {
  return {
    kind: 'component',
    Component: (g: GameProps) => <PackFrame p={p} files={files} g={g} />,
    options: p.m.options,
    rules: packRules(p),
    localPlayers: p.m.players[1] > 1,
  };
}
