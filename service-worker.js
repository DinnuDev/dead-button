/* DEAD BUTTON service worker.
   - Precaches the core game (shell + Chapter 1) on install; caches later chapters right after.
   - Versioned caches: a new asset-manifest version installs side by side, old caches are removed on activate.
   - Cache-first for game files, network fallback; navigation falls back to the cached shell offline. */
const PREFIX = 'deadbutton-';
// Rewritten by tools/build-asset-manifest.mjs on every build. Browsers only look for an update
// when this file's bytes change, so without it players would keep the first version forever.
const BUILD = '4d6c95961962';
const CACHE = PREFIX + BUILD;   // this version's own cache; every other game cache is deleted on activate

async function manifest() {
  const res = await fetch('./asset-manifest.json', { cache: 'no-store' });
  return res.json();
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const m = await manifest();
    const cache = await caches.open(CACHE);
    await cache.addAll(m.core.map((u) => new Request(u, { cache: 'reload' })));
    // Campaign files: best effort, so a flaky connection never blocks Chapter 1 from working offline.
    await Promise.allSettled(m.campaign.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
    await cache.put('./asset-manifest.json', new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } }));
    // Take over as soon as the new version is cached instead of waiting for every tab to close
    // (which on phones may never happen). The page decides when to reload into it (see main.js).
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Clear the old version's files. Saves (IndexedDB) and settings (localStorage) are separate
    // storage and are never touched here.
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// The page asks which build is running (shown on the main menu next to the update check).
self.addEventListener('message', (event) => {
  if (event.data === 'build' && event.ports[0]) event.ports[0].postMessage({ build: BUILD });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.endsWith('asset-manifest.json')) { event.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true }))); return; }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });   // only this version's files, never a mix
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('./index.html')) || (await cache.match('./'));
      throw err;
    }
  })());
});
