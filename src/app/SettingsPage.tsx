import { settings, stats, useStore, type Settings, defaultSettings } from '../core/store';
import { sfx } from '../core/audio';
import { GAMES } from '../games/registry';
import { back } from './nav';
import { ensureCardDefs } from '../kits/cards';
import { useRef, useState } from 'preact/hooks';
import { KINDS, addPack, packs, parsePack, removePack } from '../core/packs';
import { addGamePack, checkFiles, gamePacks, installGamePack, packGameId, removeGamePack, type PackFiles } from '../core/gamepacks';
import { GameIcon } from './GameIcon';
import { go } from './nav';
import { WEB, installed, isIos, offline } from './offline';

/** the example packs in packs/games/, bundled so they can be installed with one tap */
const SAMPLES = import.meta.glob('../../packs/games/*/*', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Settings → Game packs: install games written by anyone (a .zip or a folder), list and remove them */
function GamePacksBox() {
  const list = useStore(gamePacks);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }[]>([]);
  const zip = useRef<HTMLInputElement>(null), dir = useRef<HTMLInputElement>(null);
  const report = (out: { ok: boolean; text: string }[]) => { setMsg(out); sfx.play(out.every((m) => m.ok) ? 'chime' : 'error'); };
  const onZips = async (e: Event) => {
    const el = e.target as HTMLInputElement, out: { ok: boolean; text: string }[] = [];
    for (const f of Array.from(el.files || [])) {
      try { const p = await installGamePack(new Uint8Array(await f.arrayBuffer())); out.push({ ok: true, text: `Installed “${p.m.name}” ${p.m.version}. It is in the launcher under ${p.m.category} and Game packs.` }); }
      catch (err) { out.push({ ok: false, text: `${f.name}: ${(err as Error).message}` }); }
    }
    el.value = ''; report(out);
  };
  const onDir = async (e: Event) => {
    const el = e.target as HTMLInputElement, fs = Array.from(el.files || []);
    try {
      if (!fs.length) return;
      const files: PackFiles = {};
      for (const f of fs) files[(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name] = new Uint8Array(await f.arrayBuffer());
      const { m, files: checked } = checkFiles(files);
      const p = await addGamePack(m, checked);
      report([{ ok: true, text: `Installed “${p.m.name}” ${p.m.version} from the folder. Install it again after you change it.` }]);
    } catch (err) { report([{ ok: false, text: (err as Error).message }]); }
    el.value = '';
  };
  const samples = async () => {
    const byPack = new Map<string, PackFiles>();
    for (const [path, load] of Object.entries(SAMPLES)) {
      const m = path.match(/packs\/games\/([^/]+)\/(.+)$/);
      if (!m) continue;
      const files = byPack.get(m[1]) ?? {};
      files[m[2]] = new TextEncoder().encode(await load());
      byPack.set(m[1], files);
    }
    const out: { ok: boolean; text: string }[] = [];
    for (const files of byPack.values()) {
      try { const { m, files: f } = checkFiles(files); await addGamePack(m, f); out.push({ ok: true, text: `Installed the example “${m.name}”.` }); }
      catch (err) { out.push({ ok: false, text: (err as Error).message }); }
    }
    report(out);
  };
  return (
    <div class="box">
      <h3>Game packs</h3>
      <p class="muted" style={{ marginTop: 0 }}>Add games that anyone can write in JavaScript. A game pack is a <b>.zip</b> with an <code>openplay.json</code> and the game's scripts; how to make one is in <code>docs/GAME-PACKS.md</code>, with examples in <code>packs/games/</code>. Packs run in a sandbox with no internet and no access to your files or the rest of OpenPlay — still, only install packs from people you trust.</p>
      {list.length > 0 && (
        <div class="list gp-list">
          {list.map((p) => (
            <div key={p.m.id} class="gp-row">
              <GameIcon icon={{ m: 'pack', t: p.m.name[0]?.toUpperCase(), img: p.icon }} />
              <span class="grow"><b>{p.m.name}</b> <span class="muted">{p.m.version}{p.m.author ? ` · ${p.m.author}` : ''} · {kb(p.size)}</span><br /><span class="muted">{p.m.blurb}</span></span>
              <button class="btn" onClick={() => go('/play/' + packGameId(p.m.id))}>Play</button>
              <button class="btn ghost" onClick={() => removeGamePack(p.m.id)} aria-label={`Remove ${p.m.name}`}>Remove</button>
            </div>
          ))}
        </div>
      )}
      <div class="row" style={{ marginTop: '8px', flexWrap: 'wrap' }}>
        <button class="btn" onClick={() => zip.current?.click()}>Install a pack (.zip)…</button>
        <button class="btn" onClick={() => dir.current?.click()}>Install from a folder…</button>
        {!list.some((p) => p.m.id === 'star-catcher') && <button class="btn ghost" onClick={samples}>Add the example games</button>}
        <input ref={zip} type="file" accept=".zip,application/zip" multiple style={{ display: 'none' }} onChange={onZips} />
        <input ref={dir} type="file" {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} style={{ display: 'none' }} onChange={onDir} />
      </div>
      {msg.map((m, i) => <p key={i} style={{ color: m.ok ? 'var(--ok)' : '#ff7b72', margin: '6px 0 0' }}>{m.text}</p>)}
    </div>
  );
}

/** Settings → Puzzle packs: import, list and remove packs */
function PacksBox() {
  const list = useStore(packs);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const onFiles = async (e: Event) => {
    const el = e.target as HTMLInputElement, out: { ok: boolean; text: string }[] = [];
    for (const f of Array.from(el.files || [])) {
      try {
        if (f.size > 4_000_000) throw new Error('That file is too big for a pack (4 MB at most).');
        const p = parsePack(await f.text(), f.name), k = KINDS[p.kind];
        addPack(p);
        out.push({ ok: true, text: `Added “${p.name}”: ${p.items.length} ${k.unit}${p.items.length === 1 ? '' : 's'} for ${k.game}${p.skipped ? ` (${p.skipped} line${p.skipped === 1 ? '' : 's'} could not be used)` : ''}.` });
        sfx.play('chime');
      } catch (err) { out.push({ ok: false, text: `${f.name}: ${(err as Error).message}` }); sfx.play('error'); }
    }
    el.value = ''; setMsg(out);
  };
  return (
    <div class="box">
      <h3>Puzzle packs</h3>
      <p class="muted" style={{ marginTop: 0 }}>Add your own crossword words and clues (English or Hindi), Word Search themes, Cryptogram quotations, Sudoku grids and Nonogram pictures from a <b>.json</b> or <b>.txt</b> file. Packs are checked as they are added and stay on this device. The format and sample packs are in the <code>packs/</code> folder of the source.</p>
      {list.length > 0 && (
        <div class="list">
          {list.map((p) => (
            <div key={p.id} class="row" style={{ justifyContent: 'space-between', gap: '8px', padding: '4px 0', borderBottom: '1px dashed var(--bd)' }}>
              <span><b>{p.name}</b> <span class="muted">· {KINDS[p.kind].game} · {p.items.length} {KINDS[p.kind].unit}{p.items.length === 1 ? '' : 's'}</span></span>
              <button class="btn ghost" onClick={() => removePack(p.id)} aria-label={`Remove ${p.name}`}>Remove</button>
            </div>
          ))}
        </div>
      )}
      <div class="row" style={{ marginTop: '8px' }}>
        <button class="btn" onClick={() => input.current?.click()}>Import pack…</button>
        <input ref={input} type="file" accept=".json,.txt,application/json,text/plain" multiple style={{ display: 'none' }} onChange={onFiles} />
      </div>
      {msg.map((m, i) => <p key={i} style={{ color: m.ok ? 'var(--ok)' : '#ff7b72', margin: '6px 0 0' }}>{m.text}</p>)}
    </div>
  );
}

/** only in the web release: is everything on the device, and how to put it on the Home Screen */
function OfflineBox() {
  const o = useStore(offline);
  const how = isIos()
    ? <>On an iPhone or iPad, open this page in <b>Safari</b>, tap <b>Share</b> (the square with the arrow) and choose <b>Add to Home Screen</b>.</>
    : <>In Chrome or Edge, open the browser menu and choose <b>Install OpenPlay</b> or <b>Add to Home screen</b>.</>;
  return (
    <div class="box">
      <h3>On this device</h3>
      <p style={{ marginTop: 0 }}>{o.state === 'ready' ? 'All games are saved on this device and work without the internet.' : o.state === 'busy' ? `Saving the games for offline play: ${o.done} of ${o.all} files…` : o.state === 'stopped' ? `Saving stopped at ${o.done} of ${o.all} files. It goes on the next time you open OpenPlay with a connection.` : 'This browser does not keep the games for offline play here.'}</p>
      {!installed() && <p class="muted">{how} It then opens like an app, full screen.</p>}
      <p class="muted">A browser cannot join a WiFi game from here. Scan the code on the host's screen instead, or use the OpenPlay app.</p>
    </div>
  );
}

function Seg<T extends string | number | boolean>({ v, opts, on }: { v: T; opts: [T, string][]; on(v: T): void }) {
  return (
    <div class="seg">
      {opts.map(([val, label]) => <button key={String(val)} class={v === val ? 'on' : ''} onClick={() => on(val)}>{label}</button>)}
    </div>
  );
}

export function SettingsPage() {
  const s = useStore(settings);
  const all = useStore(stats);
  const set = (p: Partial<Settings>) => settings.set({ ...settings.get(), ...p });
  ensureCardDefs(s);
  const played = Object.values(all).reduce((n, x) => n + x.played, 0);
  const won = Object.values(all).reduce((n, x) => n + x.won, 0);
  const top = Object.entries(all).sort((a, b) => b[1].played - a[1].played).slice(0, 12);
  return (
    <div class="setup">
      <div class="head">
        <button class="btn icon" onClick={back} aria-label="Back">←</button>
        <h2 class="grow" style={{ margin: 0 }}>Settings</h2>
      </div>
      <div class="box">
        <h3>Look</h3>
        <div class="field"><label>Theme</label><Seg v={s.theme} opts={[['dark', 'Dark'], ['light', 'Light'], ['contrast', 'High contrast']]} on={(v) => set({ theme: v })} /></div>
        <div class="field"><label>Table colour</label><Seg v={s.table} opts={[['green', 'Green'], ['blue', 'Blue'], ['maroon', 'Maroon'], ['slate', 'Slate']]} on={(v) => set({ table: v })} /></div>
        <div class="field">
          <label>Card back</label>
          <Seg v={s.cardBack} opts={[['classic', 'Classic'], ['rangoli', 'Rangoli'], ['circuit', 'Circuit'], ['plain', 'Plain']]} on={(v) => set({ cardBack: v })} />
          <svg width="40" height="56" viewBox="0 0 100 140"><use href="#cb" width="100" height="140" /></svg>
        </div>
        <div class="field"><label>Four-colour suits</label><input type="checkbox" checked={s.fourColor} onChange={(e) => set({ fourColor: (e.target as HTMLInputElement).checked })} />
          <svg width="40" height="56" viewBox="0 0 100 140"><use href="#cf-1" width="100" height="140" /></svg></div>
        <div class="field"><label>Larger cards</label><input type="checkbox" checked={s.bigCards} onChange={(e) => set({ bigCards: (e.target as HTMLInputElement).checked })} /></div>
        <div class="field"><label>Animations</label><Seg v={s.anim} opts={[[0, 'Off'], [1, 'Normal'], [2, 'Fast']]} on={(v) => set({ anim: v })} /></div>
      </div>
      <div class="box">
        <h3>Sound</h3>
        <div class="field"><label>Sound effects</label><input type="checkbox" checked={s.sound} onChange={(e) => { set({ sound: (e.target as HTMLInputElement).checked }); sfx.play('chime'); }} /></div>
        <div class="field"><label>Volume</label><input type="range" min="0" max="1" step="0.05" value={s.volume} onChange={(e) => { set({ volume: +(e.target as HTMLInputElement).value }); sfx.play('coin'); }} /></div>
      </div>
      <div class="box">
        <h3>Play</h3>
        <div class="field"><label>Your name</label><input type="text" maxLength={14} value={s.name} onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} /></div>
        <div class="field"><label>Computer level</label><Seg v={s.level} opts={[[1, 'Easy'], [2, 'Medium'], [3, 'Hard']]} on={(v) => set({ level: v })} /></div>
        <div class="field"><label>Computer speed</label><Seg v={s.botSpeed} opts={[[950, 'Relaxed'], [550, 'Normal'], [180, 'Quick']]} on={(v) => set({ botSpeed: v })} /></div>
        <div class="field"><label>Hint button</label><input type="checkbox" checked={s.hints} onChange={(e) => set({ hints: (e.target as HTMLInputElement).checked })} /></div>
      </div>
      {WEB && <OfflineBox />}
      <GamePacksBox />
      <PacksBox />
      <div class="box">
        <h3>Statistics</h3>
        <p>{played} games played · {won} won</p>
        {top.length > 0 && (
          <div class="list">
            {top.map(([id, st]) => {
              const g = GAMES.find((x) => x.id === id);
              return (
                <div class="li" key={id}>
                  <span class="grow">{g?.name || id}</span>
                  <span class="muted">{st.played} played · {st.won} won{st.best != null ? ` · best ${st.best}` : ''}{st.bestStreak ? ` · streak ${st.bestStreak}` : ''}</span>
                </div>
              );
            })}
          </div>
        )}
        <div class="row" style={{ marginTop: '10px' }}>
          <button class="btn" onClick={() => confirm('Reset all statistics?') && stats.set({})}>Reset statistics</button>
          <button class="btn" onClick={() => settings.set({ ...defaultSettings, name: s.name })}>Restore default settings</button>
        </div>
      </div>
    </div>
  );
}
