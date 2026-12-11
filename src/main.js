// Bootstrap: error boundary, WebGL check, service worker registration, game start.
import { Game } from './core/Game.js';
import { bus } from './core/EventBus.js';

const app = document.getElementById('app');
const boot = document.createElement('div');
boot.className = 'boot'; boot.innerHTML = '<div><span class="dot"></span>LANTERN DEEP · INITIALISING</div>';
app.appendChild(boot);

function fatal(msg) {
  boot.remove();
  const el = document.createElement('div');
  el.className = 'fatal';
  el.innerHTML = `<div><p style="letter-spacing:.3em">DEAD BUTTON</p><p>${msg}</p></div>`;
  document.body.appendChild(el);
}

window.addEventListener('error', (e) => console.error('[uncaught]', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => console.error('[unhandled]', e.reason));

async function start() {
  let game;
  try {
    game = new Game();
  } catch (err) {
    console.error(err);
    if (String(err.message).includes('WEBGL')) fatal('This game needs WebGL, which is unavailable or disabled in this browser. Try enabling hardware acceleration or a different browser.');
    else fatal('Something went wrong while starting. Please reload.');
    return;
  }
  window.__game = game; // handy for debugging and automated QA
  await game.init();
  app.classList.remove('is-booting');
  boot.classList.add('out'); setTimeout(() => boot.remove(), 600);
  registerSW();
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./service-worker.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) bus.emit('toast', { title: 'Update ready', text: 'A new version is downloaded. It will load next time you open the game.', ms: 7000 });
      });
    });
  }).catch((err) => console.warn('[sw] registration failed', err));
}

start();
