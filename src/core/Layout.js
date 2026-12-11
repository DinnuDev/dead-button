// Landscape-first presentation.
// 1) On the first user gesture (Start/Continue), request fullscreen and then try
//    screen.orientation.lock('landscape'). This works on Android Chrome/Edge/Samsung and
//    in installed PWAs; the manifest also declares landscape for the installed app.
// 2) Where locking is not permitted (iOS Safari, most desktops), we never ask the player
//    to rotate. In portrait we keep a landscape-composed 16:9 stage on top and lay out the
//    touch controls in the space below — fully playable either way.
import { bus } from './EventBus.js';
import { settings } from '../settings/Settings.js';

export class Layout {
  constructor() {
    this.root = document.documentElement;
    this.stage = document.getElementById('stage');
    this.onResize = null;
    const update = () => this.update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    screen.orientation?.addEventListener?.('change', update);
    bus.on('settings', (e) => { if (e.key === 'touchLayout' || e.key === 'touchScale' || e.key === '*') update(); });
    this.update();
  }

  get isTouch() {
    const pref = settings.get('touchLayout');
    if (pref === 'on') return true; if (pref === 'off') return false;
    return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
  }

  update() {
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const portrait = vh > vw * 1.05;
    this.root.classList.toggle('layout-portrait', portrait);
    this.root.classList.toggle('touch', this.isTouch);
    this.root.style.setProperty('--touch-scale', settings.get('touchScale'));
    requestAnimationFrame(() => {
      const r = this.stage.getBoundingClientRect();
      this.size = { w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) };
      this.onResize?.(this.size.w, this.size.h);
    });
  }

  /** Call inside a user gesture. Best effort; failures are expected on some platforms. */
  async enterLandscape() {
    if (!this.isTouch) return;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch { /* fullscreen not allowed (e.g. iOS Safari) */ }
    try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported or not permitted */ }
    this.update();
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else { await document.documentElement.requestFullscreen(); try { await screen.orientation?.lock?.('landscape'); } catch { /* ignore */ } }
    } catch { bus.emit('toast', { text: 'Fullscreen is not available in this browser. Installing the app gives a full-screen view.', kind: 'warn' }); }
  }
}
