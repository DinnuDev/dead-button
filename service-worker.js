/* DEAD BUTTON service worker.
   - Precaches the core game (shell + Chapter 1) on install; caches later chapters right after.
   - Versioned caches: a new asset-manifest version installs side by side, old caches are removed on activate.
   - Cache-first for game files, network fallback; navigation falls back to the cached shell offline. */
const PREFIX = 'deadbutton-';
let VERSION = null;

async function manifest() {
  const res = await fetch('./asset-manifest.json', { cache: 'no-store' });
  return res.json();
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const m = await manifest(); VERSION = m.version;
    const cache = await caches.open(PREFIX + m.version);
    await cache.addAll(m.core.map((u) => new Request(u, { cache: 'reload' })));
    // Campaign files: best effort, so a flaky connection never blocks Chapter 1 from working offline.
    await Promise.allSettled(m.campaign.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
    await cache.put('./asset-manifest.json', new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const m = await manifest().catch(() => null);
    const keep = m ? PREFIX + m.version : null;
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && keep && k !== keep) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.endsWith('asset-manifest.json')) { event.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true }))); return; }
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) { const keys = (await caches.keys()).filter((k) => k.startsWith(PREFIX)); if (keys.length) (await caches.open(keys.at(-1))).put(req, res.clone()); }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await caches.match('./index.html')) || (await caches.match('./'));
      throw err;
    }
  })());
});
