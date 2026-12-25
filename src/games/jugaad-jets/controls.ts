/** Jugaad Jets — hands on: keyboard with mouse, keyboard alone, gamepad, and two thumbs on a touch
 *  screen. All of them end up as the same Input the computer players use. */
import { clear } from './field';
import { GK } from './data';
import { REST, foes, handOf, smoky, type Game, type Input, type Robot } from './engine';

export type BtnId = 'bat' | 'toss' | 'swap' | 'dash' | 'pick' | 'reload' | 'gadget' | 'pause';
export interface Btn { id: BtnId; x: number; y: number; r: number }
export interface Pads { l: { x: number; y: number; r: number }; r: { x: number; y: number; r: number }; btns: Btn[] }
/** where the thumbs go, in CSS pixels; safe: room for notches and home bars */
export function pads(w: number, h: number, safe: [number, number, number, number]): Pads {
  const u = Math.max(0.78, Math.min(1.25, Math.min(w, h) / 400)), r = 58 * u, [st, sr, sb, sl] = safe, tall = h > w * 1.1, m = 26 * u, by = h - sb - m - r - (tall ? 26 * u : 0);
  const lx = sl + m + r, rx = w - sr - m - r;
  return {
    l: { x: lx, y: by, r }, r: { x: rx, y: by, r },
    btns: [
      { id: 'dash', x: lx + r * 1.72, y: by - r * 1.22, r: 26 * u }, { id: 'bat', x: rx - r * 1.62, y: by + r * 0.3, r: 27 * u }, { id: 'toss', x: rx - r * 1.38, y: by - r * 1.08, r: 27 * u }, { id: 'swap', x: rx + r * 0.1, y: by - r * 1.95, r: 24 * u },
      { id: 'reload', x: rx + r * 0.98, y: by - r * 1.5, r: 19 * u }, { id: 'gadget', x: rx - r * 1.05, y: by - r * 2.05, r: 18 * u }, { id: 'pick', x: w / 2, y: h - sb - (tall ? r * 3.5 : 74 * u), r: 27 * u }, { id: 'pause', x: w - sr - 26 * u, y: st + 26 * u, r: 18 * u },
    ],
  };
}
export interface Stick { id: number; x0: number; y0: number; x: number; y: number }
export type Device = 'mouse' | 'keys' | 'pad' | 'touch';

/** what the menus were used with, and where the mouse was last seen: a match starts with the right
 *  controls, and with the aiming cross under the pointer and not in a corner */
let last = '', seen: [number, number] | null = null;
export function watchPointer() {
  const f = (e: PointerEvent) => { if (e.type === 'pointerdown') last = e.pointerType; if (e.pointerType === 'mouse') seen = [e.clientX, e.clientY]; };
  addEventListener('pointermove', f, { passive: true }); addEventListener('pointerdown', f, { passive: true });
  return () => { removeEventListener('pointermove', f); removeEventListener('pointerdown', f); };
}

export class Controls {
  held = new Set<string>();
  /** presses that must not be missed even if they were shorter than a frame */
  private taps = new Set<string>();
  device: Device = 'mouse';
  mx = 0; my = 0; mouse = new Set<number>();
  /** do we know where the mouse is? */
  known = false;
  left: Stick | null = null; right: Stick | null = null; press = new Map<number, BtnId>();
  size: [number, number] = [800, 600]; safe: [number, number, number, number] = [0, 0, 0, 0];
  /** aim for the player: 0 off, 1 a little help with sticks, 2 always */
  assist = 1;
  aim = 0; private padStart = false; private off: (() => void)[] = [];
  /** is a match running? otherwise the menus get the keys */
  live = false;
  constructor(private el: HTMLElement, private onPause: () => void) {
    try { if (last ? last !== 'mouse' : matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) this.device = 'touch'; } catch { /* old browser */ }
    const on = (t: EventTarget, k: string, f: (e: any) => void, o?: any) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)); };
    on(window, 'keydown', (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.code || e.key;
      if (!this.live) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab', 'Quote', 'Slash'].includes(k) || (e.ctrlKey && k !== 'KeyC')) e.preventDefault();
      if (k === 'Escape' || k === 'KeyP') { if (!e.repeat) this.onPause(); return; }
      if (!e.repeat) this.taps.add(k);
      this.held.add(k);
      if (['KeyX', 'KeyJ', 'Numpad0', 'ControlRight'].includes(k)) this.device = 'keys';
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.held.delete(e.code || e.key));
    on(window, 'blur', () => this.clear());
    const at = (e: PointerEvent): [number, number] => { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    on(el, 'pointerdown', (e: PointerEvent) => {
      if (!this.live) return;
      const [x, y] = at(e);
      if (e.pointerType === 'mouse') { this.device = 'mouse'; this.mx = x; this.my = y; this.known = true; this.mouse.add(e.button); this.taps.add('M' + e.button); e.preventDefault(); return; }
      e.preventDefault(); this.device = 'touch';
      try { this.el.setPointerCapture(e.pointerId); } catch { /* not supported */ }
      const P = pads(this.size[0], this.size[1], this.safe), b = P.btns.filter((q) => Math.hypot(q.x - x, q.y - y) < q.r + 11).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
      if (b) { if (b.id === 'pause') { this.onPause(); return; } this.press.set(e.pointerId, b.id); this.taps.add('B' + b.id); return; }
      if (x < this.size[0] * 0.46) { if (!this.left) { const near = Math.hypot(x - P.l.x, y - P.l.y) < P.l.r * 1.1; this.left = { id: e.pointerId, x0: near ? P.l.x : x, y0: near ? P.l.y : y, x, y }; } }
      else if (!this.right) { const near = Math.hypot(x - P.r.x, y - P.r.y) < P.r.r * 1.1; this.right = { id: e.pointerId, x0: near ? P.r.x : x, y0: near ? P.r.y : y, x, y }; }
    });
    on(el, 'pointermove', (e: PointerEvent) => {
      const [x, y] = at(e);
      if (e.pointerType === 'mouse') { if (this.known && Math.hypot(x - this.mx, y - this.my) > 2 && this.live) this.device = 'mouse'; this.mx = x; this.my = y; this.known = true; return; }
      for (const s of [this.left, this.right]) if (s && s.id === e.pointerId) { s.x = x; s.y = y; const R = pads(this.size[0], this.size[1], this.safe).l.r, d = Math.hypot(x - s.x0, y - s.y0); if (d > R * 1.35) { const k = (d - R * 1.35) / d; s.x0 += (x - s.x0) * k; s.y0 += (y - s.y0) * k; } }
    });
    const up = (e: PointerEvent) => { if (e.pointerType === 'mouse') { this.mouse.delete(e.button); return; } this.press.delete(e.pointerId); if (this.left?.id === e.pointerId) this.left = null; if (this.right?.id === e.pointerId) this.right = null; };
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    on(el, 'contextmenu', (e: Event) => e.preventDefault());
    on(el, 'wheel', (e: WheelEvent) => { if (this.live && Math.abs(e.deltaY) > 4) { this.taps.add('wheel'); e.preventDefault(); } }, { passive: false });
    on(el, 'auxclick', (e: Event) => e.preventDefault());
  }
  clear() { this.held.clear(); this.mouse.clear(); this.taps.clear(); this.left = this.right = null; this.press.clear(); }
  dispose() { for (const f of this.off) f(); this.off = []; }

  private down(...k: string[]) { return k.some((q) => this.held.has(q) || this.taps.has(q)); }
  private btn(b: BtnId) { if (this.taps.has('B' + b)) return true; for (const q of this.press.values()) if (q === b) return true; return false; }
  /** one read for each step of the match; hand: where the robot's hand is on the screen */
  read(g: Game, me: Robot, hand: [number, number], reach: number): Input {
    const i: Input = { ...REST, aim: this.aim }, D = this.down.bind(this), gad = () => { const have = GK.filter((k) => me.gad[k] > 0); if (have.length) me.last = have[(have.indexOf(me.last) + 1) % have.length]; };
    i.mx = (D('KeyD', 'ArrowRight') ? 1 : 0) - (D('KeyA', 'ArrowLeft') ? 1 : 0);
    i.up = D('KeyW', 'ArrowUp', 'Space'); i.down = D('KeyS', 'ArrowDown');
    i.fire = this.mouse.has(0) || this.taps.has('M0') || D('KeyX', 'KeyJ', 'Numpad0', 'ControlRight'); i.bat = this.mouse.has(2) || this.taps.has('M2') || D('KeyC', 'KeyV', 'KeyK', 'NumpadDecimal'); i.toss = this.mouse.has(1) || this.taps.has('M1') || D('KeyG', 'KeyL', 'KeyZ');
    i.reload = D('KeyR'); i.swap = D('KeyQ', 'Tab', 'wheel'); i.pick = D('KeyE', 'KeyF', 'Enter'); i.dash = D('ShiftLeft', 'ShiftRight');
    if (this.taps.has('KeyT') || this.taps.has('KeyB')) gad();
    let stick = false, free = false;
    if (this.device === 'mouse') {
      if (!this.known && seen) { const r = this.el.getBoundingClientRect(); this.mx = seen[0] - r.left; this.my = seen[1] - r.top; this.known = true; }
      if (this.known) i.aim = Math.atan2(this.my - hand[1], this.mx - hand[0]); else free = true;
    }
    // gamepad
    const p = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q && q.connected) : null;
    if (p) {
      const ax = (n: number) => { const v = p.axes[n] || 0; return Math.abs(v) < 0.22 ? 0 : v; }, b = (n: number) => !!p.buttons[n]?.pressed || (p.buttons[n]?.value ?? 0) > 0.35;
      const any = p.buttons.some((q) => q.pressed) || [0, 1, 2, 3].some((n) => ax(n));
      if (any) this.device = 'pad';
      if (this.device === 'pad') {
        i.mx = ax(0) || (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || i.mx; i.up = i.up || b(0) || b(6) || ax(1) < -0.55 || b(12); i.down = i.down || ax(1) > 0.6 || b(13); i.fire = i.fire || b(7); i.bat = i.bat || b(1) || b(11); i.toss = i.toss || b(4); i.dash = i.dash || b(5) || b(10); i.reload = i.reload || b(2); i.pick = i.pick || b(2); i.swap = i.swap || b(3);
        if (b(8)) { if (!this.padStart) gad(); this.padStart = true; } else if (b(9)) { if (!this.padStart) this.onPause(); this.padStart = true; } else this.padStart = false;
        if (Math.hypot(ax(2), ax(3)) > 0.3) { i.aim = Math.atan2(ax(3), ax(2)); stick = true; } else free = true;
      }
    }
    if (this.device === 'touch') {
      const R = pads(this.size[0], this.size[1], this.safe).l.r;
      if (this.left) { const dx = (this.left.x - this.left.x0) / R, dy = (this.left.y - this.left.y0) / R; i.mx = Math.abs(dx) < 0.18 ? 0 : Math.max(-1, Math.min(1, dx * 1.35)); i.up = dy < -0.34; i.down = dy > 0.62; }
      if (this.right) { const dx = this.right.x - this.right.x0, dy = this.right.y - this.right.y0, q = Math.hypot(dx, dy) / R; if (q > 0.2) { i.aim = Math.atan2(dy, dx); stick = true; i.fire = q > 0.56; } } else free = true;
      i.bat = this.btn('bat'); i.toss = this.btn('toss'); i.swap = this.btn('swap'); i.dash = this.btn('dash'); i.pick = this.btn('pick'); i.reload = this.btn('reload');
      if (this.taps.has('Bgadget')) gad();
    }
    if (this.device === 'keys') free = true;
    // help with aiming: a nudge while a stick points close to somebody, or a hand when nothing points at all
    if (this.assist && (stick || free || this.assist === 2)) {
      const [hx, hy] = handOf(me), seen = [...g.crew.filter((o) => o.dead <= 0 && foes(g, me, o)).map((o) => ({ x: o.x, y: o.y - 4, vx: o.vx, vy: o.vy })), ...g.beasts.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy }))];
      let best = 0, bs = Infinity;
      const all = free || this.assist === 2;
      for (const o of seen) { const d = Math.hypot(o.x - hx, o.y - hy); if (d > reach || !clear(g.w.f, hx, hy, o.x, o.y) || smoky(g, hx, hy, o.x, o.y)) continue; const t = Math.min(0.5, d / 1100), a = Math.atan2(o.y + o.vy * t * 0.6 - hy, o.x + o.vx * t * 0.7 - hx), off = Math.abs(Math.atan2(Math.sin(a - i.aim), Math.cos(a - i.aim))), s = all ? d + off * 60 : off; if (!all && off > 0.24) continue; if (s < bs) { bs = s; best = a; } }
      if (bs < Infinity) { const q = Math.atan2(Math.sin(best - i.aim), Math.cos(best - i.aim)); i.aim += all ? q : q * 0.62; }
      else if (free) { const want = i.mx ? (i.mx > 0 ? 0 : Math.PI) : me.face > 0 ? 0 : Math.PI, q = Math.atan2(Math.sin(want - i.aim), Math.cos(want - i.aim)); i.aim += q * 0.2; }
    }
    this.aim = i.aim; this.taps.clear();
    return i;
  }
}
/** what to call a button on this device */
export const KEY: Record<Device, Record<string, string>> = {
  mouse: { move: 'A and D', fly: 'W or Space', drop: 'S', aim: 'the mouse', fire: 'left click', bat: 'right click', toss: 'G', swap: 'Q', dash: 'Shift', pick: 'E', reload: 'R', gadget: 'T' },
  keys: { move: '← and →', fly: '↑ or Space', drop: '↓', aim: 'nothing: it aims itself', fire: 'X', bat: 'C', toss: 'G', swap: 'Q', dash: 'Shift', pick: 'E', reload: 'R', gadget: 'T' },
  pad: { move: 'the left stick', fly: 'A or the left trigger', drop: 'the left stick down', aim: 'the right stick', fire: 'the right trigger', bat: 'B', toss: 'the left shoulder', swap: 'Y', dash: 'the right shoulder', pick: 'X', reload: 'X', gadget: 'Back' },
  touch: { move: 'your left thumb', fly: 'your left thumb upwards', drop: 'your left thumb down', aim: 'your right thumb', fire: 'your right thumb pushed further', bat: 'the bat button', toss: 'the bomb button', swap: 'the swap button', dash: 'the whistle button', pick: 'the hand button', reload: 'the reload button', gadget: 'the small gadget button' },
};
