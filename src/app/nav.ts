import { useEffect, useState } from 'preact/hooks';

export const route = () => decodeURIComponent(location.hash.slice(1)) || '/';

export function useRoute() {
  const [r, setR] = useState(route());
  useEffect(() => {
    const f = () => setR(route());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}

export const go = (path: string) => {
  if (route() !== path) location.hash = path;
};

export const back = () => {
  if (history.length > 1) history.back();
  else go('/');
};

export function queryParam(name: string): string | null {
  const h = location.hash;
  const i = h.indexOf('?');
  if (i < 0) return null;
  return new URLSearchParams(h.slice(i + 1)).get(name);
}
