/** Mutant City — a side-scrolling run-and-gun platformer in the spirit of the early-90s shareware
 *  action games. Dr. Vish has flooded the city with mutants: fight through the streets, the sewers
 *  and his laboratory, free a hostage in every level and destroy his Skull Tank. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { useKeys, useLoop } from '../../kits/arcade';
import { LEVELS, SECRET, levelBonus, newGame, step, type Game } from './engine';
import { Renderer, VH, preview } from './view';

const SAVE = 'mutant-city:progress', STEP = 1 / 120;
interface Prog { reached: number; best: number }
interface Carry { lives: number; score: number; grenades: number; secretFrom: number }
interface Inp { left: boolean; right: boolean; jump: boolean; fire: boolean; bomb: boolean; down: boolean }
const KEYMAP: Record<string, keyof Inp> = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'down', s: 'down', S: 'down',
  ArrowUp: 'jump', w: 'jump', W: 'jump', z: 'jump', Z: 'jump', ' ': 'jump',
  x: 'fire', X: 'fire', Control: 'fire', j: 'fire', J: 'fire',
  c: 'bomb', C: 'bomb', Enter: 'bomb', k: 'bomb', K: 'bomb',
};
const SND: Record<string, [SfxName, number]> = {
  jump: ['jump', 0.35], shoot: ['shoot', 0.3], plasma: ['zap', 0.45], hurt: ['hurt', 0.6], die: ['lose', 0.6], ping: ['tick', 0.35], kill: ['capture', 0.5], bossDie: ['boom', 1],
  hit: ['tick', 0.25], boom: ['boom', 0.6], crate: ['thud', 0.5], pick: ['coin', 0.45], shard: ['chime', 0.6], rescue: ['win', 0.6], locker: ['chime', 0.5], gate: ['whoosh', 0.6],
  mine: ['place', 0.5], throw: ['whoosh', 0.35], eshoot: ['pop', 0.2], hop: ['bounce', 0.2], exit: ['win', 0.7], secret: ['power', 0.7], over: ['lose', 0.7],
};
const COLOUR: Record<string, string> = { r: '#ff5555', g: '#55ff55', u: '#5555ff' };
const levelName = (i: number) => (i < 0 ? SECRET.name : LEVELS[i].name);

const snap = (g: Game) => ({ score: g.score, hp: Math.max(0, g.hero.hp), lives: g.lives, rapid: g.rapid, plasma: g.plasma, grenades: g.grenades, mines: g.mines, keys: g.keys, card: g.card, shard: g.shards.length > 0, gate: g.def.gate, boss: !!g.def.boss, secret: !!g.def.secret, power: g.hero.power });

function Icon({ k }: { k: 'gren' | 'mine' | 'key' | 'card' | 'shard' | 'life'; c?: string }) {
  const s = { verticalAlign: '-2px' };
  switch (k) {
    case 'gren': return <svg width="12" height="14" viewBox="0 0 12 14" style={s}><rect x="5" y="0" width="3" height="3" fill="#aaa" /><ellipse cx="6" cy="8.5" rx="4.5" ry="5" fill="#00aa00" /><path d="M3 6h6M3 9h6M3 12h6" stroke="#55ff55" /></svg>;
    case 'mine': return <svg width="14" height="10" viewBox="0 0 14 10" style={s}><rect x="6" y="0" width="2" height="2" fill="#ff5555" /><path d="M2 7 Q7 0 12 7Z" fill="#aaa" /><rect x="1" y="7" width="12" height="3" fill="#555" /></svg>;
    case 'key': return <svg width="16" height="10" viewBox="0 0 16 10" style={s}><circle cx="4" cy="5" r="3" fill="none" stroke="#ffff55" stroke-width="2" /><path d="M7 5h8M12 5v3M14 5v3" stroke="#ffff55" stroke-width="2" /></svg>;
    case 'card': return <svg width="16" height="12" viewBox="0 0 16 12" style={s}><rect x="0.5" y="0.5" width="15" height="11" rx="1.5" fill="#00aaaa" stroke="#55ffff" /><rect x="2" y="3" width="5" height="4" fill="#ffff55" /><path d="M9 4h5M9 7h4" stroke="#fff" /></svg>;
    case 'life': return <svg width="12" height="12" viewBox="0 0 12 12" style={s}><rect x="2" y="0" width="7" height="2" fill="#aa0000" /><rect x="3" y="2" width="5" height="5" fill="#ffbb88" /><rect x="4" y="3" width="4" height="1" fill="#000" /><rect x="1" y="8" width="9" height="4" fill="#0000aa" /></svg>;
    default: return null;
  }
}
function Shard({ c, on }: { c: string; on: boolean }) {
  return <svg width="10" height="14" viewBox="0 0 10 14" style={{ verticalAlign: '-2px', opacity: on ? 1 : 0.25 }}><path d="M5 0 L9 6 L5 14 L1 6Z" fill={COLOUR[c]} stroke="#fff" stroke-width="0.6" /></svg>;
}

function Play({ level, carry, sfx, onDone, onQuit, onRestart }: { level: number; carry?: Carry; sfx: GameProps['sfx']; onDone(how: 'exit' | 'secret' | 'dead', g: Game): void; onQuit(): void; onRestart(): void }) {
  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = newGame(level, carry);
  const g = gRef.current;
  const rRef = useRef<Renderer | null>(null);
  if (!rRef.current) rRef.current = new Renderer(g.def.theme);
  const r = rRef.current;
  const ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const touch = useRef<Inp>({ left: false, right: false, jump: false, fire: false, bomb: false, down: false });
  const st = useRef({ acc: 0, doneT: 0, reported: false, hudT: 0 }).current;
  const [paused, setPaused] = useState(false);
  const [dialog, setDialog] = useState('');
  const [hud, setHud] = useState(() => snap(g));
  const [msg, setMsg] = useState('');
  const [inset, setInset] = useState(0);
  const closeDialog = () => { g.dialog = ''; g.hero.jumpHeld = true; g.bombHeld = true; setDialog(''); };
  const keys = useKeys((k) => {
    if (g.dialog) { if (k === 'Enter' || k === ' ' || k === 'Escape') closeDialog(); return; }
    if (k === 'Escape' || k === 'p' || k === 'P') setPaused((p) => !p);
  });
  useEffect(() => {
    const c = ref.current!, el = box.current!;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 320, h = el.clientHeight || 240;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px';
      r.resize((w / h) * VH);
      setInset(Math.max(0, (h - VH * Math.min(w / r.vw, h / VH)) / 2));
    };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const input = (): Inp => {
    const o = { ...touch.current };
    for (const k of keys.current) { const a = KEYMAP[k]; if (a) o[a] = true; }
    return o;
  };
  useLoop((dt, now) => {
    const c = ref.current;
    if (!c) return;
    const frozen = paused || !!g.dialog;
    if (!frozen && !g.done) {
      st.acc += dt;
      const inp = input();
      while (st.acc >= STEP) { st.acc -= STEP; step(g, STEP, inp); if (g.done || g.dialog) { st.acc = 0; break; } }
    }
    if (g.dialog && !dialog) setDialog(g.dialog);
    const ctx = c.getContext('2d');
    if (ctx) r.draw(ctx, c.width, c.height, g, now, frozen ? 0 : dt);
    for (const e of g.events) { const s = SND[e]; if (s) sfx.play(s[0], s[1]); }
    g.events.length = 0;
    if (g.done && !st.reported) {
      st.doneT += dt;
      if (st.doneT > (g.done === 'dead' ? 0.6 : 1)) { st.reported = true; onDone(g.done, g); }
    }
    st.hudT -= dt;
    if (st.hudT <= 0) { st.hudT = 0.1; setHud(snap(g)); setMsg(g.msgT > 0 ? g.msg : ''); }
  });
  const hold = (k: keyof Inp) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); touch.current[k] = true; },
    onPointerUp: () => { touch.current[k] = false; },
    onPointerCancel: () => { touch.current[k] = false; },
    onContextMenu: (e: Event) => e.preventDefault(),
  });
  const weapon = hud.plasma > 0 ? <span class="mc-plasma">PLASMA {hud.plasma}</span> : hud.rapid > 0 ? <span class="mc-rapid">RAPID {hud.rapid}</span> : <span class="muted">PISTOL ∞</span>;
  return (
    <>
      <div class="cg-hud mc-hud">
        <span class="mc-lv">{level < 0 ? 'Secret' : `Level ${level + 1}`} · {levelName(level)}</span>
        <span>SCORE <b>{hud.score}</b></span>
        <span class="mc-hp" title="Health">{Array.from({ length: 8 }, (_, i) => <i key={i} class={i < hud.hp ? (hud.hp <= 2 ? 'lo' : hud.hp <= 4 ? 'mid' : 'on') : ''} />)}</span>
        <span><Icon k="life" /> {hud.lives}</span>
        {weapon}
        <span><Icon k="gren" /> {hud.grenades}</span>
        {hud.mines > 0 && <span><Icon k="mine" /> {hud.mines}</span>}
        {hud.keys > 0 && <span><Icon k="key" /> {hud.keys}</span>}
        {!hud.boss && !hud.secret && <span title="Crystal shard and keycard"><Shard c={hud.gate} on={hud.shard} /> {hud.card ? <Icon k="card" /> : <span style={{ opacity: 0.25 }}><Icon k="card" /></span>}</span>}
        {hud.power > 0 && <span class="mc-power">INVINCIBLE {Math.ceil(hud.power)}</span>}
      </div>
      <div class="cg-center mc-stage" ref={box}>
        <canvas ref={ref} class="cg-canvas mc-canvas" />
        {msg && !dialog && <div class="mc-msg" style={{ bottom: `${inset + 10}px` }}>{msg}</div>}
        {dialog && (
          <div class="overlay"><div class="panel center mc-dialog">
            <svg width="48" height="64" viewBox="0 0 12 16" style={{ imageRendering: 'pixelated' }}><rect x="3" y="0" width="6" height="2" fill="#000" /><rect x="3" y="2" width="6" height="5" fill="#ffbb88" /><rect x="3" y="3" width="2" height="1" fill="#aaa" /><rect x="6" y="3" width="2" height="1" fill="#aaa" /><rect x="2" y="7" width="8" height="9" fill="#fff" /><rect x="5" y="7" width="2" height="4" fill="#0000aa" /></svg>
            {dialog.split('\n\n').map((t, i) => <p key={i} style={i ? { color: '#ffff55' } : undefined}>{t}</p>)}
            <button class="btn primary" onClick={closeDialog}>Continue</button>
          </div></div>
        )}
        {paused && !dialog && (
          <div class="overlay"><div class="panel center">
            <h2>Paused</h2>
            <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}>
              <button class="btn primary" onClick={() => setPaused(false)}>Resume</button>
              <button class="btn" onClick={onRestart}>Restart level</button>
              <button class="btn ghost" onClick={onQuit}>Title screen</button>
            </div>
            <p class="hb-small" style={{ marginTop: '12px' }}>← → or A D run · ↑ W Z or Space jump · ↓ or S crouch (fire low at slugs and roaches; duck under shots) · X Ctrl or J fire · C Enter or K throws a grenade (mines first, when you have them) · P pause</p>
          </div></div>
        )}
      </div>
      <div class="pad mc-pad">
        <div class="mc-dir">
          <button class="btn" aria-label="left" {...hold('left')}>◀</button>
          <button class="btn" aria-label="crouch" {...hold('down')}>▼</button>
          <button class="btn" aria-label="right" {...hold('right')}>▶</button>
        </div>
        <button class="btn ghost" aria-label="Pause" onClick={() => setPaused(true)}>II</button>
        <div class="mc-act">
          <button class="btn" aria-label="bomb" {...hold('bomb')}>BOMB</button>
          <button class="btn" aria-label="fire" {...hold('fire')}>FIRE</button>
          <button class="btn primary" aria-label="jump" {...hold('jump')}>JUMP</button>
        </div>
      </div>
    </>
  );
}

function Title({ prog, onStart }: { prog: Prog; onStart(i: number): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current; if (c) preview(c, newGame(0)); }, []);
  return (
    <div class="cg-center" style={{ overflowY: 'auto', alignItems: 'flex-start' }}>
      <div class="mc-title">
        <h1>MUTANT CITY</h1>
        <canvas ref={ref} width={480} height={240} class="mc-shot" />
        <p class="muted">Dr. Vish has flooded the city with his mutants. Fight through the streets, the sewers and his laboratory, free the hostage held in every level, and destroy his Skull Tank.</p>
        <div class="row" style={{ justifyContent: 'center' }}>
          <button class="btn primary big" onClick={() => onStart(0)}>New game</button>
          {prog.reached > 0 && <button class="btn big" onClick={() => onStart(prog.reached)}>Continue — level {prog.reached + 1}</button>}
        </div>
        {prog.reached > 0 && (
          <div class="mc-levels">
            {LEVELS.map((l, i) => <button key={i} class="btn" disabled={i > prog.reached} onClick={() => onStart(i)}>{i + 1}. {i <= prog.reached ? l.name : '???'}</button>)}
          </div>
        )}
        {prog.best > 0 && <p class="hb-small">Best score: {prog.best}</p>}
        <p class="hb-small">Your pistol never runs out but fires slowly; rapid-fire rounds and plasma bolts are used up first. Find the crystal shard to shut down the laser gate, free the hostage for the exit keycard, and use gold keys on lockers.</p>
      </div>
    </div>
  );
}

interface Tally { kind: 'level' | 'secret' | 'found'; from: number; next: number; score: number; hp: number; rescued: number; all: boolean; bonus: number; carry: Carry }
function MutantCity({ sfx, onEnd }: GameProps) {
  const [prog, setProg] = useState<Prog>(() => ({ reached: 0, best: 0, ...disk.get<Partial<Prog>>(SAVE, {}) }));
  const [screen, setScreen] = useState<'title' | 'play' | 'tally' | 'over' | 'won'>('title');
  const [level, setLevel] = useState(0);
  const [carry, setCarry] = useState<Carry | undefined>(undefined);
  const [tally, setTally] = useState<Tally | null>(null);
  const [final, setFinal] = useState({ score: 0, level: 0 });
  const [run, setRun] = useState(0);
  const save = (p: Prog) => { setProg(p); disk.set(SAVE, p); };
  const start = (i: number, c?: Carry) => { setLevel(i); setCarry(c); setRun((n) => n + 1); setScreen('play'); sfx.play('click', 0.5); };
  const done = (how: 'exit' | 'secret' | 'dead', g: Game) => {
    const keep: Carry = { lives: g.lives, score: g.score, grenades: g.grenades, secretFrom: g.secretFrom };
    if (how === 'dead') {
      setFinal({ score: g.score, level }); setScreen('over');
      if (g.score > prog.best) save({ ...prog, best: g.score });
      onEnd({ won: false, score: g.score, text: `The mutants got you in ${levelName(level)}.` });
      return;
    }
    if (how === 'secret') { setTally({ kind: 'found', from: level, next: -1, score: g.score, hp: 0, rescued: 0, all: false, bonus: 0, carry: { ...keep, secretFrom: level } }); setScreen('tally'); return; }
    if (level < 0) { setTally({ kind: 'secret', from: level, next: g.secretFrom + 1, score: g.score, hp: 0, rescued: 0, all: false, bonus: 0, carry: keep }); setScreen('tally'); return; }
    const bonus = levelBonus(g), score = g.score + bonus;
    const last = level === LEVELS.length - 1;
    const p = { reached: Math.max(prog.reached, Math.min(LEVELS.length - 1, level + 1)), best: Math.max(prog.best, score) };
    save(p);
    if (last) { setFinal({ score, level }); setScreen('won'); onEnd({ won: true, score, text: 'The Skull Tank is scrap and Dr. Vish is behind bars. Mutant City is safe again!' }); return; }
    setTally({ kind: 'level', from: level, next: level + 1, score, hp: g.hero.hp, rescued: g.rescued, all: g.ents.every((e) => e.dead), bonus, carry: { ...keep, score } });
    setScreen('tally');
  };
  if (screen === 'play') return <Play key={run} level={level} carry={carry} sfx={sfx} onDone={done} onQuit={() => setScreen('title')} onRestart={() => start(level, carry)} />;
  if (screen === 'tally' && tally) {
    const t = tally;
    return (
      <div class="cg-center"><div class="panel center mc-panel">
        {t.kind === 'found' && <><h2 style={{ color: '#ff55ff' }}>A secret passage!</h2><p class="muted">It leads straight into Dr. Vish's treasure vault — grab what you can, then find the way out.</p></>}
        {t.kind === 'secret' && <><h2 style={{ color: '#ff55ff' }}>Secret Stash looted</h2><p class="muted">The passage comes out further on, in {levelName(t.next)}.</p></>}
        {t.kind === 'level' && (
          <>
            <h2 style={{ color: 'var(--ok)' }}>{levelName(t.from)} cleared!</h2>
            <table class="mc-tally"><tbody>
              <tr><td>Health left</td><td>{t.hp} × 100</td><td>{t.hp * 100}</td></tr>
              <tr><td>Hostage freed</td><td>{t.rescued} × 1000</td><td>{t.rescued * 1000}</td></tr>
              <tr><td>Every mutant destroyed</td><td>{t.all ? 'yes' : 'no'}</td><td>{t.all ? 2000 : 0}</td></tr>
              <tr><th colSpan={2}>Score</th><th>{t.score}</th></tr>
            </tbody></table>
          </>
        )}
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          <button class="btn primary" onClick={() => start(t.next, t.carry)}>{t.kind === 'found' ? 'Enter the vault' : `On to ${levelName(t.next)}`}</button>
          <button class="btn ghost" onClick={() => setScreen('title')}>Title screen</button>
        </div>
      </div></div>
    );
  }
  if (screen === 'over' || screen === 'won') {
    const won = screen === 'won';
    return (
      <div class="cg-center"><div class="panel center mc-panel">
        <h2 style={{ color: won ? 'var(--ok)' : '#ff5555' }}>{won ? 'Mutant City is saved!' : 'Game over'}</h2>
        <p class="muted">{won ? 'The Skull Tank is scrap and Dr. Vish is behind bars.' : `You fell in ${levelName(final.level)}.`}</p>
        <p style={{ fontSize: '20px' }}>Score <b>{final.score}</b></p>
        <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
          {!won && final.level >= 0 && <button class="btn primary" onClick={() => start(final.level, { lives: 3, score: 0, grenades: 3, secretFrom: 0 })}>Try this level again</button>}
          <button class={`btn${won ? ' primary' : ''}`} onClick={() => start(0)}>New game</button>
          <button class="btn ghost" onClick={() => setScreen('title')}>Title screen</button>
        </div>
      </div></div>
    );
  }
  return <Title prog={prog} onStart={(i) => start(i)} />;
}

const game: ComponentGame = {
  kind: 'component',
  Component: MutantCity,
  rules: `## Goal
Fight through seven levels — the streets, the sewers and Dr. Vish's laboratory — and destroy the Skull Tank in the last one.

## Every level
* A **laser gate** blocks the way. Find the **crystal shard** of the same colour somewhere before it and the gate shuts down.
* Behind the gate a **hostage** waits. Touch them to free them: they give you the **keycard** that unlocks the exit, and often a useful tip.
* Reach the **EXIT** door with the keycard to finish the level. You score a bonus for the health you have left, for the hostage and for destroying every mutant.
* **Gold keys** open **lockers**, which hold gems, ammunition, extra lives and more. **Crates** break when you shoot or blow them up — some hide goodies.
* Touching a **checkpoint flag** means you come back there when you lose a life.
* Green slime and spikes hurt. Falling off the bottom of the map costs a life.
* Some levels hide a secret way out…

## Weapons
* **Crouch** with **↓** to fire low: standing shots fly over the small slugs and roaches. Crouching also ducks under the mech guards' fire, and a grenade thrown while crouching rolls along the floor.
* Your **pistol** never runs out but fires slowly.
* **Rapid-fire rounds** and **plasma bolts** are used up first; plasma goes through mutants and hurts armour.
* **Grenades** bounce and explode; **land mines** wait for a mutant to step on them. The bomb key drops a mine when you have one, otherwise it throws a grenade.
* Gun turrets, mech guards and the Skull Tank are **armoured**: bullets bounce off them. Use plasma, grenades or mines.

## Pick-ups
Gems (100 and 500 points), first-aid kits (+4 health), rapid fire, plasma, grenades, mines, invincibility for 10 seconds, extra lives and gold keys.

## Controls
**← →** or **A D** run · **↑ W Z** or **Space** jump (hold for a higher jump) · **↓** or **S** crouch · **X Ctrl** or **J** fire · **C Enter** or **K** grenade or mine · **P** pause. On touch screens use the buttons under the picture.`,
};
export default game;
