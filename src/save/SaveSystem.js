// IndexedDB save system: 3 manual slots + rotating autosaves, meta progress (unlocks, endings,
// achievements, archive), schema versioning with migrations, checksums, and graceful fallback.
import { fnv1a } from '../utils/math.js';
import { bus } from '../core/EventBus.js';

const DB = 'deadbutton', VERSION = 1, SAVE_VERSION = 2;
const MIGRATIONS = {
  // v1 → v2: trust became an object; observer gained hintsUsed.
  1: (s) => ({ ...s, trust: typeof s.trust === 'number' ? { oriel: s.trust, static: 50 } : s.trust, obs: { hintsUsed: 0, ...s.obs }, version: 2 }),
};

export class SaveSystem {
  constructor() { this.mem = new Map(); this.available = false; this.db = null; }

  async init() {
    try {
      if (!('indexedDB' in window)) throw new Error('no idb');
      this.db = await new Promise((res, rej) => {
        const req = indexedDB.open(DB, VERSION);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('saves')) db.createObjectStore('saves'); if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta'); };
        req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); req.onblocked = () => rej(new Error('blocked'));
        setTimeout(() => rej(new Error('timeout')), 4000);
      });
      this.available = true;
      navigator.storage?.persist?.().catch(() => {});
    } catch (err) {
      console.warn('[save] IndexedDB unavailable, using session memory', err);
      this.available = false;
      bus.emit('toast', { text: 'Saving is unavailable in this browser mode. Progress will last until you close the tab.', kind: 'warn' });
    }
  }

  #tx(store, mode, fn) {
    if (!this.available) return Promise.resolve(fn(null));
    return new Promise((res, rej) => {
      const tx = this.db.transaction(store, mode); const st = tx.objectStore(store);
      const r = fn(st); tx.oncomplete = () => res(r?.result ?? r); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  }
  async #get(store, key) {
    if (!this.available) return this.mem.get(`${store}:${key}`);
    return new Promise((res, rej) => { const r = this.db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async #put(store, key, val) {
    if (!this.available) { this.mem.set(`${store}:${key}`, structuredClone(val)); return; }
    await this.#tx(store, 'readwrite', (st) => st.put(val, key));
  }
  async #del(store, key) { if (!this.available) { this.mem.delete(`${store}:${key}`); return; } await this.#tx(store, 'readwrite', (st) => st.delete(key)); }

  pack(state, meta = {}) {
    const body = { ...structuredClone(state), version: SAVE_VERSION, savedAt: Date.now(), ...meta };
    delete body.checksum;
    body.checksum = fnv1a(JSON.stringify(body));
    return body;
  }
  verify(rec) {
    if (!rec || typeof rec !== 'object') return false;
    const { checksum, ...rest } = rec;
    return checksum === fnv1a(JSON.stringify({ ...rest }));
  }
  migrate(rec) {
    let r = rec;
    while ((r.version ?? 1) < SAVE_VERSION) { const m = MIGRATIONS[r.version ?? 1]; if (!m) throw new Error(`No migration from v${r.version}`); r = m(r); }
    return r;
  }

  /** slot: 'auto' | 1 | 2 | 3 */
  async save(slot, state, label) {
    try {
      const rec = this.pack(state, { slot, label: label || '' });
      if (slot === 'auto') { // rotate: keep previous autosave as a recovery point
        const prev = await this.#get('saves', 'auto');
        if (prev && this.verify(prev)) await this.#put('saves', 'auto.prev', prev);
      }
      await this.#put('saves', String(slot), rec);
      bus.emit('saved', { slot, ok: true });
      return true;
    } catch (err) {
      console.error('[save] failed', err);
      bus.emit('saved', { slot, ok: false });
      bus.emit('toast', { text: 'Save failed — storage may be full.', kind: 'warn' });
      return false;
    }
  }

  /** Returns { state, recovered } or null. Falls back to auto.prev if the autosave is corrupt. */
  async load(slot) {
    let rec = await this.#get('saves', String(slot));
    let recovered = false;
    if (rec && !this.verify(rec)) {
      console.warn('[save] checksum mismatch in slot', slot);
      if (slot === 'auto') { rec = await this.#get('saves', 'auto.prev'); recovered = true; }
      else rec = null;
      if (rec && !this.verify(rec)) rec = null;
    }
    if (!rec) return null;
    try { return { state: this.migrate(rec), recovered }; } catch (err) { console.error(err); return null; }
  }

  async list() {
    const out = [];
    for (const slot of ['auto', 1, 2, 3]) {
      const rec = await this.#get('saves', String(slot));
      out.push(rec ? { slot, ok: this.verify(rec), chapter: rec.chapter, savedAt: rec.savedAt, playTime: rec.playTime, label: rec.label, run: rec.run } : { slot, empty: true });
    }
    return out;
  }
  async remove(slot) { await this.#del('saves', String(slot)); }
  async hasContinue() { const r = await this.#get('saves', 'auto'); return !!r; }

  // ---- meta (cross-run progress) ----
  async getMeta() {
    const m = (await this.#get('meta', 'meta')) || {};
    return { chapters: ['ch01'], endings: [], achievements: [], archive: [], runs: 0, ...m };
  }
  async setMeta(m) { await this.#put('meta', 'meta', m); }
  async eraseAll() { for (const s of ['auto', 'auto.prev', 1, 2, 3]) await this.#del('saves', String(s)); await this.#del('meta', 'meta'); }
}
