// Asset availability: tells the game which chapters are fully cached for offline play.
export async function offlineStatus() {
  if (!('caches' in window)) return { supported: false };
  try {
    const m = await (await fetch('./asset-manifest.json', { cache: 'no-store' }).catch(() => caches.match('./asset-manifest.json'))).json();
    const has = async (list) => (await Promise.all(list.map((u) => caches.match(u, { ignoreSearch: true })))).every(Boolean);
    const core = await has(m.core.filter((u) => u !== './'));
    const byChapter = {};
    for (const f of m.campaign) { const id = f.match(/ch\d\d/)?.[0]; (byChapter[id] ||= []).push(f); }
    const chapters = { ch01: core };
    for (const [id, list] of Object.entries(byChapter)) chapters[id] = await has(list);
    return { supported: true, version: m.version, core, chapters, all: core && Object.values(chapters).every(Boolean) };
  } catch { return { supported: true, core: false, chapters: {}, all: false }; }
}

/** The build this page is running (from the service worker) and the live build on the server. */
export async function buildInfo() {
  const live = await fetch('./asset-manifest.json', { cache: 'no-store' }).then((r) => r.json()).then((m) => m.version).catch(() => null);
  const sw = navigator.serviceWorker?.controller;
  const running = sw ? await new Promise((resolve) => {
    const ch = new MessageChannel(); const t = setTimeout(() => resolve(null), 1500);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data?.build || null); };
    sw.postMessage('build', [ch.port2]);
  }) : null;
  return { live, running };
}

/** Fetch the newest version now and switch to it. Saves and settings are kept (separate storage). */
export async function updateNow() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) { location.reload(); return; }
  const changed = new Promise((r) => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 15000); });
  const timeout = (ms) => new Promise((r) => setTimeout(r, ms));
  await Promise.race([reg.update().catch(() => {}), timeout(10000)]);
  if (reg.installing || reg.waiting) await changed;
  location.reload();   // at worst the browser finishes the update in the background and the next launch has it
}
