/* OpenPlay web app: keeps every file on the device, so all games work without the internet.
 * Also adds the two headers GitHub Pages cannot send, which the stronger chess engines need.
 * scripts/web-release.mjs puts the version in and writes offline.json, the list of files. */
const CACHE = 'openplay-__VERSION__';

const isolated = (r) => {
  if (!r || r.type === 'opaque' || r.type === 'error') return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};

// 'reload': straight from the server, so that a new version never starts with the old start page
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './offline.json'].map((u) => new Request(u, { cache: 'reload' }))))));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('openplay-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && u.href.startsWith(self.registration.scope)) e.respondWith(answer(e.request));
});

async function answer(req) {
  const c = await caches.open(CACHE), page = req.mode === 'navigate', hit = await c.match(page ? './' : req, { ignoreSearch: true });
  if (hit) return isolated(hit);
  try {
    const r = await fetch(req);
    if (r.status === 200) await c.put(req, r.clone());
    return isolated(r);
  } catch (err) {
    const home = page && (await c.match('./'));
    return home ? isolated(home) : Response.error();
  }
}

/** the page asks for this once it is running: fetch what is not here yet, a few files at a time */
self.addEventListener('message', (e) => { if (e.data === 'fill') e.waitUntil(fill(e.source)); });

async function fill(page) {
  const c = await caches.open(CACHE), { files } = await (await c.match('./offline.json')).json(), at = (f) => new URL(f, self.registration.scope).href;
  const have = new Set((await c.keys()).map((r) => r.url)), left = files.filter((f) => !have.has(at(f)));
  let done = files.length - left.length, failed = false;
  const tell = () => page && page.postMessage({ t: 'offline', done, all: files.length, failed });
  tell();
  const work = async () => {
    while (left.length && !failed) {
      const f = left.shift();
      try { const r = await fetch(at(f), { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); await c.put(at(f), r); done++; if (done % 15 === 0) tell(); } catch (err) { failed = true; }
    }
  };
  await Promise.all([work(), work(), work(), work(), work()]);
  tell();
}
