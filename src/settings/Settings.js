// Lightweight preferences live in localStorage (campaign data lives in IndexedDB).
import { bus } from '../core/EventBus.js';

const KEY = 'deadbutton.settings.v1';
export const DEFAULT_BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'], interact: ['KeyE', 'Enter'],
  pause: ['Escape', 'KeyP'], archive: ['Tab', 'KeyI'], hint: ['KeyH'], objective: ['KeyO'],
};
export const DEFAULTS = {
  master: 0.8, music: 0.6, score: 0.7, sfx: 0.8, dialogue: 0.9,
  brightness: 1.0, textSize: 1.0, sensitivity: 1.0, invertY: false,
  reducedMotion: false, subtitles: true, subtitleSize: 1.0, subtitleBackdrop: true,
  quality: 'auto', fov: 70, showFps: false, hints: true, voiceTexture: true,
  touchLayout: 'auto', touchScale: 1.0, bindings: DEFAULT_BINDINGS,
};

class SettingsStore {
  constructor() {
    this.values = structuredClone(DEFAULTS);
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.values = { ...this.values, ...parsed, bindings: { ...DEFAULT_BINDINGS, ...(parsed.bindings || {}) } };
      }
    } catch { /* storage unavailable: defaults in memory */ }
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches && !localStorage.getItem(KEY)) this.values.reducedMotion = true;
  }
  get(k) { return this.values[k]; }
  set(k, v) {
    this.values[k] = v;
    this.persist();
    this.apply();
    bus.emit('settings', { key: k, value: v });
  }
  resetBindings() { this.set('bindings', structuredClone(DEFAULT_BINDINGS)); }
  resetAll() { this.values = structuredClone(DEFAULTS); this.persist(); this.apply(); bus.emit('settings', { key: '*' }); }
  persist() { try { localStorage.setItem(KEY, JSON.stringify(this.values)); } catch { /* ignore */ } }
  apply() {
    const r = document.documentElement;
    r.style.setProperty('--text-scale', this.values.textSize);
    r.style.setProperty('--sub-scale', this.values.subtitleSize);
    r.style.setProperty('--brightness', this.values.brightness);
    r.classList.toggle('reduced-motion', !!this.values.reducedMotion);
    r.classList.toggle('no-sub-backdrop', !this.values.subtitleBackdrop);
  }
}
export const settings = new SettingsStore();
