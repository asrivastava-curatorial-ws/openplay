import { settings, stats, useStore, type Settings, defaultSettings } from '../core/store';
import { sfx } from '../core/audio';
import { GAMES } from '../games/registry';
import { back } from './nav';
import { ensureCardDefs } from '../kits/cards';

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
