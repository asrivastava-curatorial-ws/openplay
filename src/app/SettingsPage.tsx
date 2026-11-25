import { settings, stats, useStore, type Settings, defaultSettings } from '../core/store';
import { sfx } from '../core/audio';
import { GAMES } from '../games/registry';
import { back } from './nav';
import { ensureCardDefs } from '../kits/cards';
import { useRef, useState } from 'preact/hooks';
import { KINDS, addPack, packs, parsePack, removePack } from '../core/packs';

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
