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
  resumeAfterUpdate(game);
}

// After an update installed at the end of a chapter, offer to carry straight on. A tap is needed
// anyway: browsers only start audio and fullscreen from a user gesture.
function resumeAfterUpdate(game) {
  let flag = null;
  try { flag = sessionStorage.getItem('deadbutton.resumeAfterUpdate'); sessionStorage.removeItem('deadbutton.resumeAfterUpdate'); } catch { /* */ }
  if (!flag) return;
  const el = document.createElement('button');
  el.className = 'update-resume';
  el.innerHTML = '<span>UPDATED TO THE LATEST VERSION</span><b>Tap to continue</b><small>Your progress is saved.</small>';
  el.addEventListener('click', () => { el.remove(); game.continueGame(); }, { once: true });
  document.body.appendChild(el);
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // A new version has taken over (its cache replaced the old one). Switch to it at a safe moment:
  // right away on the main menu, otherwise at the end of the chapter or when returning to the menu
  // (both right after a save). Opening the game always loads the newest version.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const game = window.__game;
    if (!hadController || !game) return;
    game.updateReady = true;
    if (game.mode === 'menu') game.applyUpdate();
    else bus.emit('toast', { title: 'Update downloaded', text: 'It will install at the end of this chapter or when you return to the menu. Your progress is kept.', ms: 7000 });
  });
  navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' }).then((reg) => {
    // Ask for the new version ourselves when the live build differs from the cached one; browsers
    // may postpone their own update check for a long time on a busy page or an installed app.
    const check = async () => {
      try {
        const live = (await (await fetch('./asset-manifest.json', { cache: 'no-store' })).json()).version;
        const cached = (await caches.keys()).includes(`deadbutton-${live}`);
        if (!cached && !reg.installing && !reg.waiting) await reg.update();
      } catch { /* offline: try again later */ }
    };
    setTimeout(check, 3000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }).catch((err) => console.warn('[sw] registration failed', err));
}

start();
