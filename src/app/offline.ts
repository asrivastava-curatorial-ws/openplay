/** The web release of OpenPlay (GitHub Pages, or any https server) can be installed from the browser
 *  and keeps all games on the device. The native apps do not need any of this. */
import { store } from '../core/store';

export const WEB = import.meta.env.VITE_WEB === '1';
export interface Offline { state: 'off' | 'busy' | 'ready' | 'stopped'; done: number; all: number }
export const offline = store<Offline>(null, { state: 'off', done: 0, all: 0 });
/** opened from the Home Screen rather than in a browser tab? */
export const installed = () => { try { return matchMedia('(display-mode: standalone)').matches || !!(navigator as any).standalone; } catch { return false; } };
export const isIos = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export async function keepOffline() {
  if (!WEB || !('serviceWorker' in navigator) || !isSecureContext) return;
  try {
    navigator.serviceWorker.addEventListener('message', (e) => { const m = e.data; if (m?.t === 'offline') offline.set({ state: m.failed ? 'stopped' : m.done >= m.all ? 'ready' : 'busy', done: m.done, all: m.all }); });
    await navigator.serviceWorker.register('./sw.js');
    const r = await navigator.serviceWorker.ready;
    // let the first screen settle before fetching the rest
    setTimeout(() => r.active?.postMessage('fill'), 2500);
    (navigator as any).storage?.persist?.().catch(() => {});
  } catch (e) { console.warn('offline copy not available', e); }
}
