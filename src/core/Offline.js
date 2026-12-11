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
