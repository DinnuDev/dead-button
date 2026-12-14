// Main menu, pause menu, settings, save slots, chapter select, credits.
import { h, panel, confirmDialog } from './Screens.js';
import { settings, DEFAULT_BINDINGS } from '../settings/Settings.js';
import { bus } from '../core/EventBus.js';
import { CHAPTERS } from '../chapters/index.js';
import { fmtTime } from '../utils/math.js';
import { offlineStatus, buildInfo, updateNow } from '../core/Offline.js';

const prettyKey = (c) => c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow(\w+)/, '$1 arrow').replace(/(Left|Right)$/, (m) => ` (${m.toLowerCase()})`).replace(/^Shift \(/, 'Shift (').trim();
const BIND_LABELS = { forward: 'Move forward', back: 'Move back', left: 'Strafe left', right: 'Strafe right', run: 'Run (hold)', crouch: 'Crouch (toggle)', interact: 'Interact / press', pause: 'Pause', archive: 'Archive', hint: 'Puzzle hint', objective: 'Show objective' };

export class Menus {
  constructor(game) { this.g = game; this.stack = game.screens; }

  // ---------------- MAIN MENU ----------------
  async main() {
    const g = this.g;
    const meta = await g.saves.getMeta();
    const hasSave = await g.saves.hasContinue();
    const chaptersUnlocked = meta.chapters.length > 1;
    const item = (label, sub, fn, dis) => h('button', { class: 'menu-item', disabled: !!dis, onclick: () => { bus.emit('sfx', { name: 'ui' }); fn(); } }, label, sub ? h('small', {}, sub) : null);
    const list = h('div', { class: 'menu-list', role: 'menu' },
      hasSave ? item('Continue', '', () => g.continueGame()) : null,
      item('New Game', meta.endings.length ? `Run ${12 + meta.runs}` : '', () => this.newGame(hasSave)),
      item('Load', '', () => this.slots('load')),
      item('Chapter Select', chaptersUnlocked ? `${meta.chapters.length} unlocked` : 'locked', () => this.chapterSelect(meta), !chaptersUnlocked),
      item('Archive', `${meta.archive.length} found`, () => g.archive.open({ meta: true }), !meta.archive.length),
      item('Settings', '', () => this.settings()),
      g.installPrompt ? item('Install', 'play offline, landscape', () => g.install()) : null,
      item('Credits', '', () => this.credits()),
    );
    const foot = h('div', { class: 'menu-foot' }, `${meta.endings.length}/4 endings · ${meta.achievements.length} achievements · v${g.version}`);
    offlineStatus().then((o) => { if (o.supported && o.version) foot.append(o.all ? ' · offline ready' : o.core ? ' · Chapter 1 offline ready, caching the rest' : ' · caching for offline…'); });
    // Build number and update check (also works in the installed app).
    buildInfo().then(({ live, running }) => {
      if (!running) return;
      foot.append(` · build ${running}`);
      if (live && live !== running) {
        const btn = h('button', { class: 'btn update-now', onclick: () => { btn.textContent = 'Updating…'; btn.disabled = true; updateNow(); } }, 'Update now');
        foot.append(' · ', btn);
      } else if (live) foot.append(' · up to date');
    });
    const el = h('div', { class: 'menu-main' }, h('div', { class: 'menu-bg' }),
      h('div', { class: 'menu-col' },
        h('div', {}, h('h1', { class: 'logo', html: 'DEAD<br><b>BUTTON</b>' }), h('div', { class: 'logo-sub' }, 'Lantern Deep · Project Assent')),
        list,
        foot));
    this.stack.clear();
    this.stack.push(el, { closable: false });
  }

  async newGame(hasSave) {
    if (hasSave && !(await confirmDialog(this.stack, 'Start a new run? Your autosave will be replaced. Manual save slots are kept.', { yes: 'New game', danger: true }))) return;
    this.g.newGame();
  }

  // ---------------- PAUSE ----------------
  pause() {
    const g = this.g;
    const item = (label, fn) => h('button', { class: 'menu-item', onclick: () => { bus.emit('sfx', { name: 'ui' }); fn(); } }, label);
    const ch = CHAPTERS.find((c) => c.id === g.state.data.chapter);
    const el = h('div', {}, h('div', { class: 'menu-col', style: 'margin:auto;width:min(420px,100%)' },
      h('div', { class: 'logo-sub' }, `Paused · Chapter ${ch?.num ?? ''} — ${ch?.title ?? ''}`),
      h('div', { class: 'obj-text' }, g.state.data.objectives.main ? `Objective: ${g.state.data.objectives.main}` : ''),
      h('div', { class: 'menu-list' },
        item('Resume', () => this.stack.pop()),
        item('Archive', () => g.archive.open()),
        item('Save game', () => this.slots('save')),
        item('Load', () => this.slots('load')),
        item('Restart checkpoint', async () => { if (await confirmDialog(this.stack, 'Return to the last checkpoint? Progress since then will be lost.', { yes: 'Restart' })) { this.stack.clear(); g.restartCheckpoint(); } }),
        item('Settings', () => this.settings()),
        item('Main menu', async () => { if (await confirmDialog(this.stack, 'Return to the main menu? Progress since the last autosave will be lost.', { yes: 'Main menu' })) g.toMenu(); })),
      h('div', { class: 'menu-foot' }, `Play time ${fmtTime(g.state.data.playTime)} · ${g.saves.available ? 'Autosave on' : 'Saves unavailable in this browser mode'}`)));
    this.stack.push(el, { onClose: () => g.resume() });
  }

  // ---------------- SAVE SLOTS ----------------
  async slots(mode) {
    const g = this.g;
    const list = await g.saves.list();
    const body = h('div', { class: 'panel-body' });
    const render = (rows) => {
      body.innerHTML = '';
      const wrap = h('div', { class: 'slots' });
      for (const r of rows) {
        const ch = CHAPTERS.find((c) => c.id === r.chapter);
        const label = r.slot === 'auto' ? 'AUTO' : `SLOT ${r.slot}`;
        const disabled = (mode === 'load' && (r.empty)) || (mode === 'save' && r.slot === 'auto');
        const main = r.empty ? 'Empty' : !r.ok ? 'Damaged save — will try recovery' : `Ch. ${ch?.num ?? '?'} — ${ch?.title ?? r.chapter}`;
        const metaTxt = r.empty ? '' : `${new Date(r.savedAt).toLocaleString()} · ${fmtTime(r.playTime || 0)} · Run ${r.run ?? 12}`;
        const b = h('button', { class: `slot ${!r.ok && !r.empty ? 'corrupt' : ''}`, disabled, onclick: async () => {
          if (mode === 'save') {
            if (!r.empty && !(await confirmDialog(this.stack, `Overwrite ${label}?`, { yes: 'Overwrite' }))) return;
            await g.saves.save(r.slot, g.snapshot(), ''); render(await g.saves.list());
          } else { this.stack.clear(); g.loadSlot(r.slot); }
        } }, h('span', { class: 's-id' }, label), h('span', {}, h('div', { class: 's-main' }, main), h('div', { class: 's-meta' }, metaTxt)), h('span', { class: 's-meta' }, mode === 'save' && r.slot !== 'auto' ? 'SAVE' : mode === 'load' && !r.empty ? 'LOAD' : ''));
        wrap.appendChild(b);
      }
      body.appendChild(wrap);
      if (!g.saves.available) body.appendChild(h('p', { class: 'dim' }, 'Storage is unavailable (private browsing or blocked). Saves last until this tab closes.'));
    };
    render(list);
    this.stack.push(panel(mode === 'save' ? 'Save game' : 'Load game', body, { onClose: () => this.stack.pop() }));
  }

  // ---------------- CHAPTER SELECT ----------------
  chapterSelect(meta) {
    const grid = h('div', { class: 'chapters' });
    for (const c of CHAPTERS) {
      const unlocked = meta.chapters.includes(c.id);
      grid.appendChild(h('button', { class: 'chap', disabled: !unlocked || !c.playable, onclick: async () => {
        if (await confirmDialog(this.stack, `Replay Chapter ${c.num}? This starts a separate replay; your campaign autosave is not changed until you save.`, { yes: 'Replay' })) { this.stack.clear(); this.g.startChapter(c.id, { replay: true }); }
      } }, h('span', { class: 'c-num' }, `CHAPTER ${String(c.num).padStart(2, '0')}`), h('span', { class: 'c-title' }, unlocked ? c.title : '— — —'), h('span', { class: 'dim', style: 'font-size:var(--fs-xs)' }, !c.playable ? 'in development' : unlocked ? c.location : 'locked')));
    }
    this.stack.push(panel('Chapter select', h('div', { class: 'panel-body' }, grid), { onClose: () => this.stack.pop() }));
  }

  // ---------------- CREDITS ----------------
  credits() {
    const body = h('div', { class: 'panel-body' }, h('div', { class: 'credits' },
      h('h3', {}, 'DEAD BUTTON'), h('div', {}, 'An original game. All story, characters, code, geometry, textures and sound are original and generated procedurally at runtime.'),
      h('h3', {}, 'Built with'), h('div', {}, 'three.js (MIT) · Web Audio API · IndexedDB · Service Workers'),
      h('h3', {}, 'Privacy'), h('div', {}, 'ORIEL watches what you do inside the game — and nothing else. No camera, microphone, location, or device data is ever read, and nothing leaves your device.'),
      h('h3', {}, 'In memory of'), h('div', {}, 'Teodor Lusk · Priya Mannering · Noor Adeyemi'), h('div', { class: 'dim' }, '(fictional)')));
    this.stack.push(panel('Credits', body, { onClose: () => this.stack.pop() }));
  }

  // ---------------- SETTINGS ----------------
  settings() {
    const tabs = ['Audio', 'Video', 'Controls', 'Accessibility', 'Data'];
    let cur = 'Audio';
    const body = h('div', { class: 'panel-body' });
    const tabBar = h('div', { class: 'tabs', role: 'tablist' });
    const draw = () => {
      tabBar.innerHTML = '';
      for (const t of tabs) tabBar.appendChild(h('button', { class: `tab ${t === cur ? 'is-on' : ''}`, role: 'tab', 'aria-selected': String(t === cur), onclick: () => { cur = t; draw(); } }, t));
      body.innerHTML = ''; body.appendChild(this.#settingsTab(cur, draw));
    };
    draw();
    const el = panel('Settings', h('div', { style: 'display:flex;flex-direction:column;min-height:0;flex:1' }, tabBar, body), { onClose: () => this.stack.pop() });
    this.stack.push(el);
  }

  #settingsTab(tab, redraw) {
    const grid = h('div', { class: 'set-grid' });
    const slider = (key, label, min, max, step, fmt = (v) => `${Math.round(v * 100)}%`) => {
      const val = h('span', { class: 'val' }, fmt(settings.get(key)));
      const inp = h('input', { type: 'range', min, max, step, value: settings.get(key), 'aria-label': label });
      inp.addEventListener('input', () => { settings.set(key, parseFloat(inp.value)); val.textContent = fmt(parseFloat(inp.value)); });
      grid.append(h('label', {}, label), h('div', { class: 'set-row' }, inp, val));
    };
    const toggle = (key, label) => {
      const b = h('button', { class: 'toggle', role: 'switch', 'aria-checked': String(!!settings.get(key)), 'aria-label': label });
      b.addEventListener('click', () => { settings.set(key, !settings.get(key)); b.setAttribute('aria-checked', String(!!settings.get(key))); bus.emit('sfx', { name: 'tick' }); });
      grid.append(h('label', {}, label), h('div', { class: 'set-row' }, b));
    };
    const seg = (key, label, opts, note) => {
      const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
      for (const [v, l] of opts) wrap.appendChild(h('button', { class: settings.get(key) === v ? 'is-on' : '', role: 'radio', 'aria-checked': String(settings.get(key) === v), onclick: () => { settings.set(key, v); redraw(); } }, l));
      grid.append(h('label', {}, label), h('div', { class: 'set-row' }, wrap, note ? h('span', { class: 'dim', style: 'font-size:var(--fs-xs)' }, note) : null));
    };
    const head = (t) => grid.appendChild(h('div', { class: 'set-h' }, t));
    if (tab === 'Audio') {
      slider('master', 'Master volume', 0, 1, 0.05); slider('score', 'Music', 0, 1, 0.05); slider('music', 'Ambience', 0, 1, 0.05);
      slider('sfx', 'Sound effects', 0, 1, 0.05); slider('dialogue', 'Dialogue', 0, 1, 0.05);
      toggle('voiceTexture', 'Voice texture (abstract)');
      grid.appendChild(h('p', { class: 'dim', style: 'grid-column:1/-1;font-size:var(--fs-xs)' }, 'Characters are not voice-acted. Each voice has a synthesised texture; every word is always shown as text.'));
    } else if (tab === 'Video') {
      seg('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'applies on reload');
      slider('brightness', 'Brightness', 0.6, 1.6, 0.05);
      slider('fov', 'Field of view', 55, 95, 1, (v) => `${Math.round(v)}°`);
      toggle('showFps', 'Show frame rate');
      const fsBtn = h('button', { class: 'btn', onclick: () => this.g.layout.toggleFullscreen() }, document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
      grid.append(h('label', {}, 'Fullscreen'), h('div', { class: 'set-row' }, fsBtn));
    } else if (tab === 'Controls') {
      slider('sensitivity', 'Look sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2));
      toggle('invertY', 'Invert look Y');
      slider('touchScale', 'Touch control size', 0.8, 1.4, 0.05);
      seg('touchLayout', 'Touch controls', [['auto', 'Auto'], ['on', 'Always'], ['off', 'Off']]);
      head('Keyboard bindings');
      const binds = settings.get('bindings');
      for (const [act, label] of Object.entries(BIND_LABELS)) {
        const b = h('button', { class: 'bind' }, (binds[act] || []).map(prettyKey).join(' / ') || '—');
        b.addEventListener('click', () => {
          b.classList.add('is-wait'); b.textContent = 'Press a key…';
          this.g.input.captureNextKey((code) => {
            if (code !== 'Escape') { const next = structuredClone(settings.get('bindings')); for (const k of Object.keys(next)) next[k] = next[k].filter((c) => c !== code); next[act] = [code, ...(DEFAULT_BINDINGS[act].filter((c) => c !== code && c.startsWith('Arrow')))]; settings.set('bindings', next); }
            redraw();
          });
        });
        grid.append(h('label', {}, label), h('div', { class: 'set-row' }, b));
      }
      grid.append(h('label', {}, ''), h('div', { class: 'set-row' }, h('button', { class: 'btn ghost', onclick: () => { settings.resetBindings(); redraw(); } }, 'Reset bindings')));
      grid.appendChild(h('p', { class: 'dim', style: 'grid-column:1/-1;font-size:var(--fs-xs)' }, 'Gamepad: left stick move · right stick look · A interact · B crouch/back · X hint · Y archive · Start pause · LT or L3 run.'));
    } else if (tab === 'Accessibility') {
      slider('textSize', 'Text size', 0.85, 1.5, 0.05);
      toggle('subtitles', 'Sound captions');
      slider('subtitleSize', 'Subtitle size', 0.8, 1.8, 0.05);
      toggle('subtitleBackdrop', 'Subtitle backdrop');
      toggle('reducedMotion', 'Reduced motion');
      toggle('hints', 'Offer puzzle hints');
      grid.appendChild(h('p', { class: 'dim', style: 'grid-column:1/-1;font-size:var(--fs-xs)' }, 'Reduced motion removes head bob, screen distortion, flicker and film grain. No puzzle relies on colour alone; every important sound also appears as a caption.'));
    } else if (tab === 'Data') {
      grid.append(h('label', {}, 'Reset settings'), h('div', { class: 'set-row' }, h('button', { class: 'btn', onclick: () => { settings.resetAll(); redraw(); } }, 'Restore defaults')));
      grid.append(h('label', {}, 'Erase all saves'), h('div', { class: 'set-row' }, h('button', { class: 'btn primary', onclick: async () => { if (await confirmDialog(this.stack, 'Erase every save slot, unlocked chapter, ending and archive entry? This cannot be undone.', { yes: 'Erase everything', danger: true })) { await this.g.saves.eraseAll(); bus.emit('toast', { text: 'All progress erased.' }); } } }, 'Erase')));
      grid.appendChild(h('p', { class: 'dim', style: 'grid-column:1/-1;font-size:var(--fs-xs)' }, 'Saves are stored only on this device (IndexedDB). Behaviour tracking covers in-game actions only — see PRIVACY.md.'));
    }
    return grid;
  }
}
