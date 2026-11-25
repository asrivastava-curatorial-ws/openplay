/** Paints rows of the Updraft land texture off the main thread. */
import { SITES, WORLD, paint, terrain } from './terrain';

self.onmessage = (e: MessageEvent<{ si: number; r0: number; r1: number; tex: number }>) => {
  const { si, r0, r1, tex } = e.data, T = terrain(SITES[si]), px = WORLD / tex, n = (r1 - r0) * tex * 4;
  const rgba = new Uint8ClampedArray(n), rough = new Uint8ClampedArray(n);
  for (let j = r0; j < r1; j++) {
    const y = (j + 0.5) * px;
    for (let i = 0; i < tex; i++) paint(T, (i + 0.5) * px, y, rgba, ((j - r0) * tex + i) * 4, rough);
  }
  (self as unknown as Worker).postMessage({ r0, r1, rgba, rough }, [rgba.buffer, rough.buffer]);
};
